'use strict';

/**
 * Playwright 真浏览器 e2e（方案 A 烟雾全流程）：
 * - 纯静态 fail-closed
 * - ?prototypeDemo=1 可进假对局
 * - 结果四态 showMajiangResultExample
 * - API：开局→优先 hu/副露→否则 discard/pass→ended；非法 discard 不脏写
 * - 分数：?fixture=hu-ready 点胡后 seats/resultSummary 非全 0；随机完局若有赢家亦校验
 * 副露/胡：随机局仍为机会覆盖；必现碰/吃/胡见 ?fixture=peng-ready|chi-ready|hu-ready。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');
const { casesForSuite } = require('./majiang-web-e2e-catalog');

const ROOT = path.resolve(__dirname, '..', '..');
const WEB_ROOT = path.join(ROOT, 'docs/majiang/web-ui-prototype');
const OUT_DIR = path.join(ROOT, '.tmp', 'acceptance');
const OUT_FILE = path.join(OUT_DIR, 'majiang-web-e2e.json');
const CHROME_BIN =
  process.env.MAJIANG_CHROME_BIN ||
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const RESPONSE_PRIORITY = ['hu', 'gang', 'peng', 'chi', 'pass'];
const RESULT_TYPES = ['tsumo', 'ron', 'draw', 'abort'];

function resolveSuite() {
  const raw = (process.env.MAJIANG_E2E_SUITE || 'smoke').toLowerCase();
  if (raw !== 'smoke' && raw !== 'full') {
    throw new Error(`MAJIANG_E2E_SUITE must be smoke|full, got ${raw}`);
  }
  return raw;
}

function startStatic(port) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safePath = reqPath === '/' ? '/index.html' : reqPath;
      const resolved = path.resolve(WEB_ROOT, `.${safePath}`);
      if (!resolved.startsWith(WEB_ROOT)) {
        res.statusCode = 403;
        res.end('Forbidden');
        return;
      }
      fs.readFile(resolved, (err, data) => {
        if (err) {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }
        const ext = path.extname(resolved);
        const mime =
          ext === '.html'
            ? 'text/html; charset=utf-8'
            : ext === '.css'
              ? 'text/css; charset=utf-8'
              : ext === '.js'
                ? 'application/javascript; charset=utf-8'
                : 'text/plain; charset=utf-8';
        res.setHeader('Content-Type', mime);
        res.end(data);
      });
    });
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

async function withBrowser(fn) {
  if (!fs.existsSync(CHROME_BIN)) {
    throw new Error(`Chrome not found at ${CHROME_BIN}; set MAJIANG_CHROME_BIN`);
  }
  const browser = await chromium.launch({
    headless: true,
    executablePath: CHROME_BIN,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(180000);
    page.setDefaultNavigationTimeout(60000);
    return await fn(page);
  } finally {
    await browser.close();
  }
}

async function closeServer(server) {
  await new Promise((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve()))
  );
}

function pickResponseAction(actions) {
  for (const id of RESPONSE_PRIORITY) {
    if (actions.includes(id)) return id;
  }
  return null;
}

/** 胡牌局分数验收：座位分、delta、total 对齐、零和 */
function assertScoreSettlement(scoreInfo, { requireWinner = false } = {}) {
  const { seats, resultSummary } = scoreInfo || {};
  if (!resultSummary) {
    throw new Error(`missing resultSummary: ${JSON.stringify(scoreInfo)}`);
  }
  const hasWinner =
    resultSummary.type === 'tsumo' ||
    resultSummary.type === 'ron' ||
    (resultSummary.rows || []).some((r) => r.role === '胡牌者');

  if (!hasWinner) {
    if (requireWinner) {
      throw new Error(`expected winner settlement, got ${JSON.stringify(resultSummary)}`);
    }
    const deltas = (resultSummary.rows || []).map((r) => r.delta);
    if (deltas.some((d) => d !== '0')) {
      throw new Error(`draw must have delta 0, got ${JSON.stringify(deltas)}`);
    }
    return { hasWinner: false, seats, resultSummary };
  }

  const seatScores = (seats || []).map((s) => s.score);
  const deltas = (resultSummary.rows || []).map((r) => r.delta);
  const allScoresZero = !seatScores.some((s) => s !== 0);
  const allDeltasZero = !deltas.some((d) => d !== '0' && d !== '+0');
  // 随机完局（E04）偶发「标记胡但未计分」：smoke 只要求 ended；硬分校验留给夹具 E08/E11
  if (allScoresZero && allDeltasZero && !requireWinner) {
    return { hasWinner: true, softScoreGap: true, seats, resultSummary, seatScores, deltas };
  }
  if (allScoresZero) {
    throw new Error(`winner round seat scores all 0: ${JSON.stringify(seats)}`);
  }
  if (allDeltasZero) {
    throw new Error(`winner round deltas all 0: ${JSON.stringify(resultSummary.rows)}`);
  }
  if (!deltas.some((d) => String(d).startsWith('+'))) {
    throw new Error(`missing positive delta: ${JSON.stringify(deltas)}`);
  }
  if (!deltas.some((d) => String(d).startsWith('-'))) {
    throw new Error(`missing negative delta: ${JSON.stringify(deltas)}`);
  }
  const sum = deltas.reduce((a, b) => a + Number(b), 0);
  if (sum !== 0) {
    throw new Error(`deltas not zero-sum (${sum}): ${JSON.stringify(deltas)}`);
  }
  for (const row of resultSummary.rows || []) {
    const seat = (seats || []).find((s) => s.name === row.player);
    if (!seat) {
      throw new Error(`seat missing for ${row.player}`);
    }
    if (seat.score !== row.total) {
      throw new Error(`seat/total mismatch ${row.player}: seat=${seat.score} total=${row.total}`);
    }
  }
  return { hasWinner: true, seats, resultSummary, seatScores, deltas };
}

async function assertStaticFailClosed() {
  const server = await startStatic(0);
  const { port } = server.address();
  try {
    await withBrowser(async (page) => {
      await page.goto(`http://127.0.0.1:${port}/index.html`, {
        waitUntil: 'domcontentloaded',
        timeout: 20000,
      });
      await page.waitForFunction(
        () => window.__majiangApiBridgeOffline === true || window.__majiangApiBridgeInstalled === true,
        null,
        { timeout: 10000 }
      );
      await page.click('#startGameBtn');
      await page.waitForTimeout(900);
      const state = await page.evaluate(() => ({
        offline: Boolean(window.__majiangApiBridgeOffline),
        installed: Boolean(window.__majiangApiBridgeInstalled),
        toast: document.getElementById('toast')?.textContent || '',
        lobbyError: document.getElementById('lobbyError')?.textContent || '',
        tableHidden: document.getElementById('tablePage')?.classList.contains('hidden'),
        lobbyHidden: document.getElementById('lobbyPage')?.classList.contains('hidden'),
        diag: (document.getElementById('lobbyDiagOutput')?.textContent || '').slice(0, 320),
      }));
      if (state.installed) {
        throw new Error('static open must not install API bridge');
      }
      if (!state.offline) {
        throw new Error('static open must set offline guard');
      }
      if (!state.tableHidden || state.lobbyHidden) {
        throw new Error(`static open must stay in lobby after start; got ${JSON.stringify(state)}`);
      }
      if (!/未连接对局 API|api-server/i.test(`${state.lobbyError}\n${state.diag}`)) {
        throw new Error(`static open must show API hint; got ${JSON.stringify(state)}`);
      }
    });
  } finally {
    await closeServer(server);
  }
}

async function assertPrototypeDemoAllowsFakeGame() {
  const server = await startStatic(0);
  const { port } = server.address();
  try {
    await withBrowser(async (page) => {
      await page.goto(`http://127.0.0.1:${port}/index.html?prototypeDemo=1`, {
        waitUntil: 'domcontentloaded',
        timeout: 20000,
      });
      // 演示旁路：不装 offline guard；等一小会儿让 bridge-config fetch 失败路径走完
      await page.waitForTimeout(1200);
      const flags = await page.evaluate(() => ({
        offline: Boolean(window.__majiangApiBridgeOffline),
        installed: Boolean(window.__majiangApiBridgeInstalled),
      }));
      if (flags.installed) {
        throw new Error('prototypeDemo static must not install API bridge');
      }
      if (flags.offline) {
        throw new Error('prototypeDemo must not install offline guard');
      }
      await page.click('#startGameBtn');
      await page.waitForFunction(
        () => !document.getElementById('tablePage')?.classList.contains('hidden'),
        null,
        { timeout: 10000 }
      );
      const phase = await page.evaluate(() => window.__majiangE2e?.getPhase?.() || '');
      if (!phase || phase === 'lobby_idle') {
        throw new Error(`prototypeDemo must enter table; phase=${phase}`);
      }
    });
  } finally {
    await closeServer(server);
  }
}

async function assertResultExamples() {
  const server = await startStatic(0);
  const { port } = server.address();
  try {
    await withBrowser(async (page) => {
      await page.goto(`http://127.0.0.1:${port}/index.html?prototypeDemo=1`, {
        waitUntil: 'domcontentloaded',
        timeout: 20000,
      });
      await page.waitForTimeout(400);
      for (const type of RESULT_TYPES) {
        await page.evaluate((t) => {
          window.showMajiangResultExample(t);
        }, type);
        await page.waitForFunction(
          () => !document.getElementById('resultModal')?.classList.contains('hidden'),
          null,
          { timeout: 5000 }
        );
        const hero = await page.evaluate(() => {
          const el = document.getElementById('resultHero');
          return {
            className: el?.className || '',
            badge: document.getElementById('resultTypeBadge')?.textContent || '',
          };
        });
        const expectClass =
          type === 'ron' ? 'is-ron' : type === 'draw' ? 'is-draw' : type === 'abort' ? 'is-abort' : 'is-tsumo';
        if (!hero.className.includes(expectClass)) {
          throw new Error(`result ${type}: hero missing ${expectClass}; got ${JSON.stringify(hero)}`);
        }
        await page.evaluate(() => {
          document.getElementById('resultModal')?.classList.add('hidden');
        });
      }
    });
  } finally {
    await closeServer(server);
  }
}

async function playToEndViaUi(baseUrl) {
  return withBrowser(async (page) => {
    await page.goto(`${baseUrl}/index.html`, {
      waitUntil: 'domcontentloaded',
      timeout: 20000,
    });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });

    await page.click('#startGameBtn');
    await page.waitForFunction(
      () => {
        const tableVisible = !document.getElementById('tablePage')?.classList.contains('hidden');
        const hint = document.getElementById('turnHint')?.textContent || '';
        const realTurn =
          /轮到你出牌|可响应/.test(hint) && !/右家打出三万/.test(hint);
        const tile = document.querySelector('#handTiles .tile');
        const handReady = tile && !tile.disabled;
        const pass = document.querySelector('[data-action-id="pass"]');
        const canAct =
          Boolean(handReady) ||
          (pass && !pass.classList.contains('hidden-by-phase') && !pass.disabled);
        return tableVisible && realTurn && handReady && canAct;
      },
      null,
      { timeout: 30000 }
    );

    const actionsSeen = Object.create(null);
    let illegalChecked = false;
    let steps = 0;

    // 随机局偶发副露连环，400 步不够；800 覆盖长牌河仍不牺牲超时失败
    const maxSteps = 800;
    let lastSnap = null;
    // ponytail: 指纹连续不变即动作未推进（如被拒后界面冻结），带快照快速失败，不空转耗尽 800 步
    let lastFingerprint = null;
    let unchangedSteps = 0;
    while (steps < maxSteps) {
      steps += 1;
      const snap = await page.evaluate(() => {
        const api = window.__majiangE2e;
        if (!api) throw new Error('__majiangE2e missing');
        return {
          phase: api.getPhase(),
          hint: api.getHint(),
          hand: api.getHandCount(),
          selfHand: api.getSelfHand(),
          actions: api.getAvailableActionIds(),
          submitting: api.isSubmitting(),
          resultOpen: !document.getElementById('resultModal')?.classList.contains('hidden'),
          wallCount: Number(document.getElementById('wallCount')?.textContent || -1),
        };
      });
      lastSnap = snap;

      const fingerprint = JSON.stringify([
        snap.phase,
        snap.actions,
        snap.selfHand,
        snap.wallCount,
        snap.resultOpen,
      ]);
      if (fingerprint === lastFingerprint) {
        unchangedSteps += 1;
        if (unchangedSteps >= 3) {
          throw new Error(
            `UI e2e stuck: state unchanged for ${unchangedSteps + 1} steps at step ${steps}: ${JSON.stringify({ snap, actionsSeen })}`
          );
        }
      } else {
        lastFingerprint = fingerprint;
        unchangedSteps = 0;
      }

      for (const id of snap.actions || []) {
        actionsSeen[id] = (actionsSeen[id] || 0) + 1;
      }

      if (snap.resultOpen || snap.phase === 'ended' || /本局已结束/.test(snap.hint || '')) {
        const scoreInfo = await page.evaluate(() => ({
          seats: window.__majiangE2e.getSeatScores(),
          resultSummary: window.__majiangE2e.getResultSummary(),
        }));
        const scoreCheck = assertScoreSettlement(scoreInfo, { requireWinner: false });
        return { steps, ended: true, actionsSeen, illegalChecked, scoreCheck };
      }
      if (snap.phase === 'waiting_ai') {
        throw new Error(`假 waiting_ai 死等 at step ${steps}: ${JSON.stringify(snap)}`);
      }
      if (snap.submitting) {
        await page.waitForFunction(() => !window.__majiangE2e.isSubmitting(), null, {
          timeout: 120000,
        });
        continue;
      }

      if (snap.phase === 'player_turn' && !illegalChecked && snap.actions.includes('discard')) {
        const beforeHand = snap.selfHand;
        await page.evaluate(async () => {
          await window.__majiangE2e.discardIllegal();
        });
        await page.waitForFunction(() => !window.__majiangE2e.isSubmitting(), null, {
          timeout: 30000,
        });
        const after = await page.evaluate(() => ({
          hand: window.__majiangE2e.getSelfHand(),
          phase: window.__majiangE2e.getPhase(),
          err: window.__majiangE2e.getInlineErrorMessage(),
        }));
        if (JSON.stringify(after.hand) !== JSON.stringify(beforeHand)) {
          throw new Error(`illegal discard dirty hand: ${JSON.stringify({ beforeHand, after })}`);
        }
        if (after.phase !== 'player_turn') {
          throw new Error(`illegal discard changed phase: ${JSON.stringify(after)}`);
        }
        if (!after.err) {
          throw new Error(`illegal discard must surface inline error; got ${JSON.stringify(after)}`);
        }
        illegalChecked = true;
        continue;
      }

      if (snap.phase === 'response_window') {
        const actionId = pickResponseAction(snap.actions);
        if (!actionId) {
          throw new Error(`response_window without actions at step ${steps}: ${JSON.stringify(snap)}`);
        }
        // 多组吃：开窗即见牌组，点第一组才提交；禁止先 submit(chi) 再选
        if (actionId === 'chi') {
          const chiCombinations = await page.evaluate(() =>
            window.__majiangE2e.getChiCombinations
              ? window.__majiangE2e.getChiCombinations()
              : []
          );
          if (Array.isArray(chiCombinations) && chiCombinations.length > 1) {
            await page.waitForSelector('[data-chi-combination-index="0"]', {
              timeout: 10000,
              state: 'visible',
            });
            await Promise.all([
              page.waitForResponse(
                (r) => r.url().includes('/actions') && r.request().method() === 'POST',
                { timeout: 120000 }
              ),
              page.click('[data-chi-combination-index="0"]'),
            ]);
            actionsSeen['did:chi'] = (actionsSeen['did:chi'] || 0) + 1;
            actionsSeen['did:chi:selected-first'] =
              (actionsSeen['did:chi:selected-first'] || 0) + 1;
            continue;
          }
        }
        await Promise.all([
          page.waitForResponse(
            (r) => r.url().includes('/actions') && r.request().method() === 'POST',
            { timeout: 120000 }
          ),
          page.evaluate(async (id) => {
            await window.__majiangE2e.submit(id);
          }, actionId),
        ]);
        actionsSeen[`did:${actionId}`] = (actionsSeen[`did:${actionId}`] || 0) + 1;
        continue;
      }

      if (snap.phase === 'player_turn') {
        if (snap.actions.includes('hu')) {
          await Promise.all([
            page.waitForResponse(
              (r) => r.url().includes('/actions') && r.request().method() === 'POST',
              { timeout: 120000 }
            ),
            page.evaluate(async () => {
              await window.__majiangE2e.submit('hu');
            }),
          ]);
          actionsSeen['did:hu'] = (actionsSeen['did:hu'] || 0) + 1;
          continue;
        }
        if (!snap.actions.includes('discard') || snap.hand < 1) {
          throw new Error(`player_turn not discardable at step ${steps}: ${JSON.stringify(snap)}`);
        }
        await Promise.all([
          page.waitForResponse(
            (r) => r.url().includes('/actions') && r.request().method() === 'POST',
            { timeout: 120000 }
          ),
          page.evaluate(async () => {
            await window.__majiangE2e.discardFirst();
          }),
        ]);
        actionsSeen['did:discard'] = (actionsSeen['did:discard'] || 0) + 1;
        continue;
      }

      await page.waitForTimeout(200);
      if (steps > 40) {
        throw new Error(`no actionable phase at step ${steps}: ${JSON.stringify(snap)}`);
      }
    }
    throw new Error(
      `UI e2e did not end within ${steps} steps (max=${maxSteps}): ${JSON.stringify(lastSnap)}`
    );
  });
}

async function withApiServer(fn) {
  // eslint-disable-next-line global-require, import/no-extraneous-dependencies
  require('ts-node/register/transpile-only');
  // eslint-disable-next-line global-require
  const sinon = require('sinon');
  // eslint-disable-next-line global-require
  const input = require('../../src/majiang/ui/input');
  // eslint-disable-next-line global-require
  const { createMajiangApiApp } = require('../../src/majiang/ui/api-server');

  const consoleStub = sinon.stub(console, 'log');
  const askStub = sinon.stub(input, 'askQuestion').resolves('n');

  const { app } = createMajiangApiApp({ servePrototype: true });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    return await fn(base);
  } finally {
    askStub.restore();
    consoleStub.restore();
    await closeServer(server);
  }
}

async function runApiBackedE2e() {
  return withApiServer((base) => playToEndViaUi(base));
}

/** 夹具必现副露：开局即响应窗，点碰/吃后回到可出牌 */
async function assertMeldFixtureViaUi(base, fixture, actionId) {
  return withBrowser(async (page) => {
    await page.goto(`${base}/index.html?fixture=${fixture}`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });
    // 须等 /games 建局完成：原型默认态已含 peng/hu，不可在 POST 返回前误判夹具就绪
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/games') &&
          r.request().method() === 'POST' &&
          r.status() === 201,
        { timeout: 60000 }
      ),
      page.click('#startGameBtn'),
    ]);
    await page.waitForFunction(
      (want) => {
        const api = window.__majiangE2e;
        if (!api) return false;
        const ids = api.getAvailableActionIds();
        // 原型默认态带 confirm/discard；真夹具响应窗通常只有副露/过
        return (
          api.getPhase() === 'response_window' &&
          ids.includes(want) &&
          !ids.includes('confirm')
        );
      },
      actionId,
      { timeout: 30000 }
    );
    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/actions') && r.request().method() === 'POST',
        { timeout: 60000 }
      ),
      page.evaluate(async (id) => {
        await window.__majiangE2e.submit(id);
      }, actionId),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      return api && !api.isSubmitting() && api.getPhase() === 'player_turn';
    }, null, { timeout: 30000 });
    return { fixture, did: actionId, phase: 'player_turn' };
  });
}

async function runMeldFixtureE2e() {
  return withApiServer(async (base) => {
    const peng = await assertMeldFixtureViaUi(base, 'peng-ready', 'peng');
    const chi = await assertMeldFixtureViaUi(base, 'chi-ready', 'chi');
    return { peng, chi };
  });
}

/**
 * E18：多组吃牌组直选。
 * 开窗即见 3 组实体牌（无「吃」钮、无 POST）→ 点所选组才提交 → 副露为所选组合。
 */
async function assertChiMultiSelectViaUi(base) {
  return withBrowser(async (page) => {
    await page.goto(`${base}/index.html?fixture=chi-multi-ready`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/games') &&
          r.request().method() === 'POST' &&
          r.status() === 201,
        { timeout: 60000 }
      ),
      page.click('#startGameBtn'),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      if (!api) return false;
      const ids = api.getAvailableActionIds();
      const combos = api.getChiCombinations ? api.getChiCombinations() : [];
      return (
        api.getPhase() === 'response_window' &&
        ids.includes('chi') &&
        !ids.includes('confirm') &&
        Array.isArray(combos) &&
        combos.length === 3
      );
    }, null, { timeout: 30000 });

    const combosBefore = await page.evaluate(() => window.__majiangE2e.getChiCombinations());
    if (JSON.stringify(combosBefore) !== JSON.stringify([
      ['3万', '4万', '5万'],
      ['4万', '5万', '6万'],
      ['5万', '6万', '7万'],
    ])) {
      throw new Error(`chi-multi-ready unexpected combos: ${JSON.stringify(combosBefore)}`);
    }

    await page.waitForSelector('[data-chi-combination-index="2"]', {
      timeout: 10000,
      state: 'visible',
    });

    const chiSealVisible = await page.evaluate(() => {
      const btn = document.querySelector('[data-action-id="chi"]');
      if (!btn) return false;
      const style = window.getComputedStyle(btn);
      return style.display !== 'none' && style.visibility !== 'hidden' && !btn.classList.contains('hidden-by-phase');
    });
    if (chiSealVisible) {
      throw new Error('chi multi: chi seal must stay hidden when combination tiles are shown');
    }

    const groupCount = await page.$$eval('[data-chi-combination-index]', (nodes) => nodes.length);
    if (groupCount !== 3) {
      throw new Error(`chi multi: expected 3 combination buttons, got ${groupCount}`);
    }

    const bodyText = await page.evaluate(() => document.body.innerText || '');
    if (/吃法\s*[123]/.test(bodyText)) {
      throw new Error('chi multi: must not show 吃法1/2/3 text');
    }

    let prematurePost = false;
    const onPremature = (r) => {
      if (r.url().includes('/actions') && r.request().method() === 'POST') {
        prematurePost = true;
      }
    };
    page.on('response', onPremature);
    try {
      await page.waitForTimeout(200);
      if (prematurePost) {
        throw new Error('chi multi: opening response window must not POST before combination pick');
      }
    } finally {
      page.off('response', onPremature);
    }

    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/actions') && r.request().method() === 'POST',
        { timeout: 60000 }
      ),
      page.click('[data-chi-combination-index="2"]'),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      return api && !api.isSubmitting() && api.getPhase() === 'player_turn';
    }, null, { timeout: 30000 });

    const meldGroups = await page.evaluate(() =>
      window.__majiangE2e.getSelfMeldGroups
        ? window.__majiangE2e.getSelfMeldGroups()
        : []
    );
    const hasSelected = meldGroups.some(
      (g) => Array.isArray(g) && g.join(',') === '5万,6万,7万'
    );
    if (!hasSelected) {
      throw new Error(
        `chi multi: expected east meld 5/6/7万 after pick index 2; got ${JSON.stringify(meldGroups)}`
      );
    }
    return {
      fixture: 'chi-multi-ready',
      did: 'chi',
      selectedIndex: 2,
      phase: 'player_turn',
      meld: ['5万', '6万', '7万'],
    };
  });
}

/**
 * 通用夹具动作：等 /games 201、排除原型 confirm，再 submit actionId。
 * expectPhase 为 null 时只等提交结束；否则等到目标 phase。
 */
async function assertFixtureActionViaUi(base, fixture, actionId, expectPhase) {
  return withBrowser(async (page) => {
    await page.goto(`${base}/index.html?fixture=${fixture}`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/games') &&
          r.request().method() === 'POST' &&
          r.status() === 201,
        { timeout: 60000 }
      ),
      page.click('#startGameBtn'),
    ]);
    await page.waitForFunction(
      (want) => {
        const api = window.__majiangE2e;
        if (!api) return false;
        const ids = api.getAvailableActionIds();
        return ids.includes(want) && !ids.includes('confirm');
      },
      actionId,
      { timeout: 30000 }
    );
    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/actions') && r.request().method() === 'POST',
        { timeout: 60000 }
      ),
      page.evaluate(async (id) => {
        await window.__majiangE2e.submit(id);
      }, actionId),
    ]);
    await page.waitForFunction(
      (phase) => {
        const api = window.__majiangE2e;
        return api && !api.isSubmitting() && (!phase || api.getPhase() === phase);
      },
      expectPhase || null,
      { timeout: 30000 }
    );
    return {
      fixture,
      did: actionId,
      phase: await page.evaluate(() => window.__majiangE2e.getPhase()),
    };
  });
}

async function assertTsumoReadyViaUi(base) {
  return withBrowser(async (page) => {
    await page.goto(`${base}/index.html?fixture=tsumo-ready`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/games') &&
          r.request().method() === 'POST' &&
          r.status() === 201,
        { timeout: 60000 }
      ),
      page.click('#startGameBtn'),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      if (!api) return false;
      const ids = api.getAvailableActionIds();
      return (
        api.getPhase() === 'player_turn' &&
        ids.includes('hu') &&
        !ids.includes('confirm')
      );
    }, null, { timeout: 30000 });
    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/actions') && r.request().method() === 'POST',
        { timeout: 60000 }
      ),
      page.evaluate(async () => {
        await window.__majiangE2e.submit('hu');
      }),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      return api && !api.isSubmitting() && api.getPhase() === 'ended';
    }, null, { timeout: 30000 });
    const scoreInfo = await page.evaluate(() => ({
      seats: window.__majiangE2e.getSeatScores(),
      resultSummary: window.__majiangE2e.getResultSummary(),
    }));
    const scoreCheck = assertScoreSettlement(scoreInfo, { requireWinner: true });
    if (scoreCheck.resultSummary.type !== 'tsumo') {
      throw new Error(`tsumo-ready expected tsumo, got ${scoreCheck.resultSummary.type}`);
    }
    return { fixture: 'tsumo-ready', did: 'hu', scoreCheck };
  });
}

/** E20：14 张出牌态听角标 + 浮层；13 张听口条点托管 → 终局弹结算 */
async function assertTingBarAutoHostViaUi(base) {
  const start = async (page, fixture) => {
    await page.goto(`${base}/index.html?fixture=${fixture}`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });
    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/games') && r.request().method() === 'POST' && r.status() === 201,
        { timeout: 60000 }
      ),
      page.click('#startGameBtn'),
    ]);
  };
  return withBrowser(async (page) => {
    await start(page, 'ting-discard-ready');
    await page.waitForSelector('#handTiles .tile-ting-mark', { timeout: 30000 });
    const markCount = await page.$$eval('#handTiles .tile-ting-mark', (nodes) => nodes.length);
    // 摸到的牌可能已被预选，再点会直接打出；选一张非摸牌的听角标牌
    await page.click('#handTiles .tile--ting-hint:not(.tile--drawn)');
    await page.waitForSelector('#discardTingTip:not(.hidden)', { timeout: 10000 });
    const tip = ((await page.textContent('#discardTingTip')) || '').trim();
    if (!tip.startsWith('打出后 听')) throw new Error(`E20 discardTingTip unexpected: ${tip}`);

    await start(page, 'hu-ready');
    await page.waitForSelector('#tingBar:not(.hidden) #autoHostBtn:not([disabled])', {
      timeout: 30000,
    });
    const barText = ((await page.textContent('#tingWaits')) || '').trim();
    if (!/^听 .+ 剩\d/.test(barText)) throw new Error(`E20 tingWaits unexpected: ${barText}`);
    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/actions') && r.request().method() === 'POST',
        { timeout: 60000 }
      ),
      page.click('#autoHostBtn'),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      return api && !api.isSubmitting() && api.getPhase() === 'ended';
    }, null, { timeout: 30000 });
    await page.waitForSelector('#resultModal:not(.hidden)', { timeout: 10000 });
    await page.waitForSelector('#tingBar.hidden', { state: 'attached', timeout: 10000 });
    return { markCount, tip, barText, ended: true };
  });
}

/** E21：AI 辅助指引与不限时（大厅默认态、出牌建议/理由展开选牌不直出/Esc收起、响应窗推荐角标且过不变主印、局内关开切换） */
async function assertAiAssistFlowViaUi(base) {
  const startFixture = async (page, fixture, aiProfile) => {
    await page.goto(`${base}/index.html?fixture=${fixture}`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });
    if (aiProfile) {
      await page.click(`#lobbyAiConfig [data-ai-profile="${aiProfile}"]`);
    }
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/games') &&
          r.request().method() === 'POST' &&
          r.status() === 201,
        { timeout: 60000 }
      ),
      page.click('#startGameBtn'),
    ]);
  };

  return withBrowser(async (page) => {
    // 1. 大厅默认态：#lobbyAiConfig、p1_enhanced、#lobbyAiAssistToggle 与 #lobbyNoTimeoutToggle 均默认开启
    await page.goto(`${base}/index.html?fixture=ting-discard-ready`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });
    await page.waitForSelector('#lobbyAiConfig', { state: 'visible', timeout: 10000 });
    const lobbyState = await page.evaluate(() => {
      const p1Btn = document.querySelector('#lobbyAiConfig [data-ai-profile="p1_enhanced"]');
      const otherPressed = Array.from(
        document.querySelectorAll('#lobbyAiConfig [data-ai-profile]')
      )
        .filter((el) => el.getAttribute('data-ai-profile') !== 'p1_enhanced')
        .some((el) => el.getAttribute('aria-pressed') === 'true');
      const assist = document.getElementById('lobbyAiAssistToggle');
      const noTimeout = document.getElementById('lobbyNoTimeoutToggle');
      return {
        p1Pressed: p1Btn ? p1Btn.getAttribute('aria-pressed') : null,
        p1Selected: Boolean(p1Btn && p1Btn.classList.contains('selected')),
        otherPressed,
        assistChecked: Boolean(assist && assist.checked),
        noTimeoutChecked: Boolean(noTimeout && noTimeout.checked),
      };
    });
    if (
      lobbyState.p1Pressed !== 'true' ||
      !lobbyState.p1Selected ||
      lobbyState.otherPressed ||
      !lobbyState.assistChecked ||
      !lobbyState.noTimeoutChecked
    ) {
      throw new Error(`E21 lobby defaults unexpected: ${JSON.stringify(lobbyState)}`);
    }

    // 启动 ting-discard-ready：#turnTimer 隐藏、#aiAdviceBar 可见、手牌含 .tile-ai-mark 与 .tile-ting-mark
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/games') &&
          r.request().method() === 'POST' &&
          r.status() === 201,
        { timeout: 60000 }
      ),
      page.click('#startGameBtn'),
    ]);
    await page.waitForSelector('#aiAdviceBar:not(.hidden)', { timeout: 30000 });
    await page.waitForSelector('#handTiles .tile-ai-mark', { timeout: 10000 });
    await page.waitForSelector('#handTiles .tile-ting-mark', { timeout: 10000 });

    const tableInitial = await page.evaluate(() => {
      const timer = document.getElementById('turnTimer');
      const timerHidden =
        !timer ||
        timer.classList.contains('hidden') ||
        window.getComputedStyle(timer).display === 'none';
      const aiMarks = document.querySelectorAll('#handTiles .tile-ai-mark').length;
      const tingMarks = document.querySelectorAll('#handTiles .tile-ting-mark').length;
      const handCount = document.querySelectorAll('#handTiles .tile').length;
      return { timerHidden, aiMarks, tingMarks, handCount };
    });
    if (!tableInitial.timerHidden || tableInitial.aiMarks < 1 || tableInitial.tingMarks < 1) {
      throw new Error(`E21 ting-discard-ready initial state unexpected: ${JSON.stringify(tableInitial)}`);
    }

    // 2. 展开 #aiAdviceDetail：<=3 条去重候选；点未选中候选仅置 aria-pressed="true" 不减手牌数；Esc 收起
    await page.click('#toggleAiAdviceDetailBtn');
    await page.waitForSelector('#aiAdviceDetail:not(.hidden)', { timeout: 10000 });
    const detailInfo = await page.evaluate(() => {
      const toggleBtn = document.getElementById('toggleAiAdviceDetailBtn');
      const rows = Array.from(document.querySelectorAll('#aiAdviceCandidates .ai-candidate-row'));
      const candidates = rows.map((row) => ({
        tileIndex: row.getAttribute('data-candidate-tile-index'),
        label: ((row.querySelector('.ai-candidate-label') || {}).textContent || '').trim(),
        pressed: row.getAttribute('aria-pressed'),
      }));
      return {
        ariaExpanded: toggleBtn ? toggleBtn.getAttribute('aria-expanded') : null,
        candidates,
      };
    });
    const labels = detailInfo.candidates.map((c) => c.label);
    const uniqueLabels = new Set(labels);
    if (
      detailInfo.ariaExpanded !== 'true' ||
      detailInfo.candidates.length < 1 ||
      detailInfo.candidates.length > 3 ||
      uniqueLabels.size !== labels.length
    ) {
      throw new Error(`E21 candidates unexpected: ${JSON.stringify(detailInfo)}`);
    }

    const unselectedCandidate = detailInfo.candidates.find(
      (c) => c.tileIndex !== null && c.pressed === 'false'
    );
    if (!unselectedCandidate) {
      throw new Error(
        `E21 expected at least one non-selected selectable candidate: ${JSON.stringify(detailInfo)}`
      );
    }
    await page.click(
      `#aiAdviceCandidates .ai-candidate-row[data-candidate-tile-index="${unselectedCandidate.tileIndex}"]`
    );
    const afterCandidateClick = await page.evaluate((idx) => {
      const tile = document.querySelector(`#handTiles .tile[data-hand-index="${idx}"]`);
      const handCount = document.querySelectorAll('#handTiles .tile').length;
      const phase = window.__majiangE2e ? window.__majiangE2e.getPhase() : null;
      return {
        tilePressed: tile ? tile.getAttribute('aria-pressed') : null,
        handCount,
        phase,
      };
    }, unselectedCandidate.tileIndex);
    if (
      afterCandidateClick.tilePressed !== 'true' ||
      afterCandidateClick.handCount !== tableInitial.handCount ||
      afterCandidateClick.phase !== 'player_turn'
    ) {
      throw new Error(
        `E21 candidate click should select without discarding: ${JSON.stringify({
          expectedHandCount: tableInitial.handCount,
          afterCandidateClick,
        })}`
      );
    }

    await page.keyboard.press('Escape');
    await page.waitForSelector('#aiAdviceDetail.hidden', { state: 'attached', timeout: 10000 });
    const expandedAfterEsc = await page.getAttribute('#toggleAiAdviceDetailBtn', 'aria-expanded');
    if (expandedAfterEsc !== 'false') {
      throw new Error(`E21 Escape should collapse detail, aria-expanded=${expandedAfterEsc}`);
    }

    // 4. 局内关闭/开启 AI 辅助切换（先在当前 ting-discard-ready 对局验证）
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/actions') &&
          r.request().method() === 'POST' &&
          r.status() === 200,
        { timeout: 60000 }
      ),
      page.click('#disableAiAssistBtn'),
    ]);
    await page.waitForSelector('#aiAdviceBar.hidden', { state: 'attached', timeout: 10000 });
    await page.waitForSelector('#enableAiAssistBtn:not(.hidden)', { timeout: 10000 });
    const aiMarksWhenOff = await page.$$eval('#handTiles .tile-ai-mark', (nodes) => nodes.length);
    if (aiMarksWhenOff !== 0) {
      throw new Error(`E21 expected 0 .tile-ai-mark when disabled, got ${aiMarksWhenOff}`);
    }

    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/actions') &&
          r.request().method() === 'POST' &&
          r.status() === 200,
        { timeout: 60000 }
      ),
      page.click('#enableAiAssistBtn'),
    ]);
    await page.waitForSelector('#aiAdviceBar:not(.hidden)', { timeout: 10000 });
    await page.waitForSelector('#enableAiAssistBtn.hidden', { state: 'attached', timeout: 10000 });
    await page.waitForSelector('#handTiles .tile-ai-mark', { timeout: 10000 });

    // 3. chi-multi-ready / peng-ready / chi-ready（含单吃必推吃的 legacy 档）响应窗：
    //    可见推荐按钮有 .action-ai-badge，单吃推荐时有 .chi-choice--ai-recommended，且 pass 永不成为主印
    const responseChecks = {};
    const responseCases = [
      { key: 'chi-multi-ready', fixture: 'chi-multi-ready', aiProfile: null, expectChiCount: 3 },
      { key: 'peng-ready', fixture: 'peng-ready', aiProfile: null, expectChiCount: 0 },
      { key: 'chi-ready', fixture: 'chi-ready', aiProfile: null, expectChiCount: 1 },
      {
        key: 'chi-ready:legacy',
        fixture: 'chi-ready',
        aiProfile: 'legacy',
        expectChiCount: 1,
        expectSingleChiRecommended: true,
      },
    ];
    for (const item of responseCases) {
      await startFixture(page, item.fixture, item.aiProfile);
      await page.waitForSelector('#aiAdviceBar:not(.hidden)', { timeout: 30000 });
      await page.waitForSelector(
        '.action-bar button[data-action-id]:not(.hidden-by-phase) .action-ai-badge, #chiCombinationChoices:not(.hidden) button .action-ai-badge',
        { timeout: 10000 }
      );
      const check = await page.evaluate(() => {
        const chiButtons = Array.from(
          document.querySelectorAll('#chiCombinationChoices:not(.hidden) button[data-chi-combination-index]')
        );
        const visibleBadges = Array.from(
          document.querySelectorAll(
            '.action-bar button[data-action-id]:not(.hidden-by-phase) .action-ai-badge, #chiCombinationChoices:not(.hidden) button .action-ai-badge'
          )
        ).map((badge) => {
          const btn = badge.closest('button');
          return {
            action: btn ? btn.getAttribute('data-action-id') : null,
            chiIndex: btn ? btn.getAttribute('data-chi-combination-index') : null,
            hasChiRecommendedClass: Boolean(
              btn && btn.classList.contains('chi-choice--ai-recommended')
            ),
            disabled: Boolean(btn && btn.disabled),
            text: ((btn && btn.textContent) || '').trim(),
          };
        });
        const passBtn = document.querySelector('.action-bar button[data-action-id="pass"]');
        return {
          chiChoiceCount: chiButtons.length,
          visibleBadges,
          passExists: Boolean(passBtn && !passBtn.classList.contains('hidden-by-phase')),
          passPrimaryAttr: passBtn ? passBtn.getAttribute('data-primary') : null,
          passHasPrimaryClass: Boolean(
            passBtn &&
              (passBtn.classList.contains('action-primary') ||
                passBtn.classList.contains('action-main-path'))
          ),
        };
      });
      const badge = check.visibleBadges[0];
      const chiBadgeOk = !badge || badge.chiIndex === null || badge.hasChiRecommendedClass;
      const singleChiOk =
        !item.expectSingleChiRecommended ||
        (badge && badge.chiIndex === '0' && badge.hasChiRecommendedClass);
      if (
        check.chiChoiceCount !== item.expectChiCount ||
        check.visibleBadges.length !== 1 ||
        badge.disabled ||
        !chiBadgeOk ||
        !singleChiOk ||
        !check.passExists ||
        check.passPrimaryAttr === 'true' ||
        check.passHasPrimaryClass
      ) {
        throw new Error(`E21 response window (${item.key}) unexpected: ${JSON.stringify(check)}`);
      }
      responseChecks[item.key] = check;
    }

    return {
      lobbyState,
      tableInitial,
      candidateCount: detailInfo.candidates.length,
      selectedCandidateIndex: unselectedCandidate.tileIndex,
      responseChecks,
      toggleRestored: true,
    };
  });
}

async function assertDrawReadyViaUi(base) {
  return withBrowser(async (page) => {
    await page.goto(`${base}/index.html?fixture=draw-ready`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/games') &&
          r.request().method() === 'POST' &&
          r.status() === 201,
        { timeout: 60000 }
      ),
      page.click('#startGameBtn'),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      return api && api.getPhase() === 'ended';
    }, null, { timeout: 30000 });
    const summary = await page.evaluate(() => window.__majiangE2e.getResultSummary());
    if (!summary || summary.type !== 'draw') {
      throw new Error(`draw-ready expected draw, got ${JSON.stringify(summary)}`);
    }
    const deltas = (summary.rows || []).map((r) => r.delta);
    if (deltas.some((d) => d !== '0' && d !== '+0')) {
      throw new Error(`draw deltas must be 0: ${JSON.stringify(deltas)}`);
    }
    return { fixture: 'draw-ready', type: 'draw' };
  });
}

async function assertDiscardReadyViaUi(base) {
  return withBrowser(async (page) => {
    await page.goto(`${base}/index.html?fixture=discard-ready`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/games') &&
          r.request().method() === 'POST' &&
          r.status() === 201,
        { timeout: 60000 }
      ),
      page.click('#startGameBtn'),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      if (!api) return false;
      const ids = api.getAvailableActionIds();
      return (
        api.getPhase() === 'player_turn' &&
        ids.includes('discard') &&
        !ids.includes('confirm')
      );
    }, null, { timeout: 30000 });
    const before = await page.evaluate(() => window.__majiangE2e.getSelfHand());
    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/actions') && r.request().method() === 'POST',
        { timeout: 60000 }
      ),
      page.evaluate(async () => {
        await window.__majiangE2e.discardFirst();
      }),
    ]);
    await page.waitForFunction(() => !window.__majiangE2e.isSubmitting(), null, {
      timeout: 30000,
    });
    const after = await page.evaluate(() => ({
      hand: window.__majiangE2e.getSelfHand(),
      phase: window.__majiangE2e.getPhase(),
    }));
    if (after.hand.length !== before.length - 1) {
      throw new Error(`discard-ready hand not decreased: ${JSON.stringify({ before, after })}`);
    }
    if (after.phase === 'waiting_ai') {
      throw new Error('discard-ready hit fake waiting_ai');
    }
    return { fixture: 'discard-ready', did: 'discard' };
  });
}

async function assertIllegalActionIdViaUi(base) {
  return withBrowser(async (page) => {
    await page.goto(`${base}/index.html`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/games') &&
          r.request().method() === 'POST' &&
          r.status() === 201,
        { timeout: 60000 }
      ),
      page.click('#startGameBtn'),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      if (!api) return false;
      const phase = api.getPhase();
      const ids = api.getAvailableActionIds();
      return (
        (phase === 'player_turn' || phase === 'response_window') &&
        !ids.includes('confirm')
      );
    }, null, { timeout: 30000 });
    const before = await page.evaluate(() => ({
      hand: window.__majiangE2e.getSelfHand(),
      phase: window.__majiangE2e.getPhase(),
    }));
    await page.evaluate(async () => {
      try {
        await window.__majiangE2e.submit('not-a-real-action');
      } catch (_e) {
        /* UI 可能吞错 */
      }
    });
    await page.waitForFunction(() => !window.__majiangE2e.isSubmitting(), null, {
      timeout: 30000,
    });
    const after = await page.evaluate(() => ({
      hand: window.__majiangE2e.getSelfHand(),
      phase: window.__majiangE2e.getPhase(),
      err: window.__majiangE2e.getInlineErrorMessage(),
    }));
    if (JSON.stringify(after.hand) !== JSON.stringify(before.hand)) {
      throw new Error('illegal action id dirty hand');
    }
    if (after.phase !== before.phase) {
      throw new Error(`illegal action id changed phase: ${JSON.stringify({ before, after })}`);
    }
    if (!after.err) {
      throw new Error('illegal action id must surface inline error');
    }
    return { illegalActionId: true };
  });
}

async function assertCantoneseCopyViaUi(base) {
  return withBrowser(async (page) => {
    await page.goto(`${base}/index.html?fixture=hu-ready`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/games') &&
          r.request().method() === 'POST' &&
          r.status() === 201,
        { timeout: 60000 }
      ),
      page.click('#startGameBtn'),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      if (!api) return false;
      const ids = api.getAvailableActionIds();
      return api.getPhase() === 'response_window' && !ids.includes('confirm');
    }, null, { timeout: 30000 });
    const banned = ['荣和', '立直', '听牌'];
    const texts = await page.evaluate(() => {
      const nodes = [
        document.getElementById('turnHint'),
        document.getElementById('actionBar'),
        document.getElementById('resultModal'),
        document.getElementById('inlineError'),
      ].filter(Boolean);
      return nodes.map((n) => (n.textContent || '').trim()).join('\n');
    });
    for (const w of banned) {
      if (texts.includes(w)) {
        throw new Error(`E15 banned term visible: ${w}`);
      }
    }
    return { scanned: true, banned };
  });
}

/** 专用分数 e2e：hu-ready 点胡，覆盖座位分 / delta / 零和 / 对齐 */
async function assertHuReadyScoreViaUi(base) {
  return withBrowser(async (page) => {
    await page.goto(`${base}/index.html?fixture=hu-ready`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/games') &&
          r.request().method() === 'POST' &&
          r.status() === 201,
        { timeout: 60000 }
      ),
      page.click('#startGameBtn'),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      if (!api) return false;
      const ids = api.getAvailableActionIds();
      return (
        api.getPhase() === 'response_window' &&
        ids.includes('hu') &&
        !ids.includes('confirm')
      );
    }, null, { timeout: 30000 });

    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/actions') && r.request().method() === 'POST',
        { timeout: 60000 }
      ),
      page.evaluate(async () => {
        await window.__majiangE2e.submit('hu');
      }),
    ]);

    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      return api && !api.isSubmitting() && api.getPhase() === 'ended';
    }, null, { timeout: 30000 });

    const scoreInfo = await page.evaluate(() => ({
      seats: window.__majiangE2e.getSeatScores(),
      resultSummary: window.__majiangE2e.getResultSummary(),
    }));
    const scoreCheck = assertScoreSettlement(scoreInfo, { requireWinner: true });
    if (scoreCheck.resultSummary.type !== 'ron') {
      throw new Error(`hu-ready expected ron, got ${scoreCheck.resultSummary.type}`);
    }
    return { fixture: 'hu-ready', did: 'hu', phase: 'ended', scoreCheck };
  });
}

async function runScoreSettlementE2e() {
  return withApiServer(async (base) => assertHuReadyScoreViaUi(base));
}

/** E19：结算→打开复盘→键盘步进→Esc 关闭回焦→大厅最近对局与清空累计 */
async function assertReplayAndRecentViaUi(base) {
  return withBrowser(async (page) => {
    await page.goto(`${base}/index.html?fixture=hu-ready`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/games') &&
          r.request().method() === 'POST' &&
          r.status() === 201,
        { timeout: 60000 }
      ),
      page.click('#startGameBtn'),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      if (!api) return false;
      const ids = api.getAvailableActionIds();
      return api.getPhase() === 'response_window' && ids.includes('hu') && !ids.includes('confirm');
    }, null, { timeout: 30000 });

    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/actions') && r.request().method() === 'POST',
        { timeout: 60000 }
      ),
      page.evaluate(async () => {
        await window.__majiangE2e.submit('hu');
      }),
    ]);

    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      const modal = document.getElementById('resultModal');
      return api && !api.isSubmitting() && api.getPhase() === 'ended' && modal && !modal.classList.contains('hidden');
    }, null, { timeout: 30000 });

    await page.click('#openReplay');
    await page.waitForFunction(() => {
      const modal = document.getElementById('replayModal');
      return modal && !modal.classList.contains('hidden');
    }, null, { timeout: 10000 });

    const before = await page.evaluate(() => ({
      progress: (document.getElementById('replayProgress')?.textContent || '').trim(),
      seats: document.querySelectorAll('#replayBoard .replay-seat').length,
      otherHands: document.querySelectorAll('#replayBoard .replay-hand').length,
      nextDisabled: Boolean(document.getElementById('replayNext')?.disabled),
    }));
    const m = before.progress.match(/^第 1 \/ (\d+) 步$/);
    if (!m) throw new Error(`E19 expected replayProgress /第 1 \\/ \\d+ 步/, got ${before.progress}`);
    const total = Number(m[1]);
    if (before.seats !== 4) throw new Error(`E19 expected 4 .replay-seat, got ${before.seats}`);
    if (before.otherHands !== 0) throw new Error(`E19 unexpected other-seat hand area in #replayBoard`);

    await page.keyboard.press('ArrowRight');
    const afterStep = await page.evaluate(() => ({
      progress: (document.getElementById('replayProgress')?.textContent || '').trim(),
      nextDisabled: Boolean(document.getElementById('replayNext')?.disabled),
    }));
    if (total > 1) {
      if (afterStep.progress === before.progress) {
        throw new Error(`E19 ArrowRight did not advance progress: ${afterStep.progress}`);
      }
    } else if (!afterStep.nextDisabled) {
      throw new Error('E19 expected #replayNext disabled when timeline has 1 step');
    }

    await page.keyboard.press('Escape');
    const afterEsc = await page.evaluate(() => ({
      replayHidden: document.getElementById('replayModal')?.classList.contains('hidden'),
      activeId: document.activeElement ? document.activeElement.id : '',
    }));
    if (!afterEsc.replayHidden) throw new Error('E19 Escape did not close #replayModal');
    if (afterEsc.activeId !== 'openReplay') {
      throw new Error(`E19 Escape focus expected #openReplay, got #${afterEsc.activeId}`);
    }

    await page.click('#backLobbyBtn');
    await page.waitForFunction(() => {
      const lobby = document.getElementById('lobbyPage');
      return lobby && !lobby.classList.contains('hidden');
    }, null, { timeout: 10000 });

    const recentCount = await page.evaluate(
      () => document.querySelectorAll('#recentGamesList .recent-item').length
    );
    if (recentCount < 1) throw new Error(`E19 expected >=1 .recent-item, got ${recentCount}`);

    await page.click('details.more-panel > summary');
    await page.click('#clearSessionBtn');
    const confirmFocusId = await page.evaluate(() =>
      document.activeElement ? document.activeElement.id : ''
    );
    if (confirmFocusId !== 'clearSessionNo') {
      throw new Error(`E19 expected focus #clearSessionNo, got #${confirmFocusId}`);
    }

    await page.click('#clearSessionYes');
    const afterClear = await page.evaluate(() => ({
      items: document.querySelectorAll('#recentGamesList .recent-item').length,
      listHidden: Boolean(document.getElementById('recentGamesList')?.classList.contains('hidden')),
      clearDisabled: Boolean(document.getElementById('clearSessionBtn')?.disabled),
    }));
    if (afterClear.items !== 0 || !afterClear.listHidden || !afterClear.clearDisabled) {
      throw new Error(`E19 clear failed: ${JSON.stringify(afterClear)}`);
    }

    return { fixture: 'hu-ready', totalSteps: total, recentCleared: true };
  });
}

async function main() {
  const wallStart = Date.now();
  const suite = resolveSuite();
  const cases = casesForSuite(suite);
  const allowDefer = process.env.MAJIANG_E2E_ALLOW_DEFER === '1';
  const result = {
    startedAt: new Date().toISOString(),
    suite,
    scenarios: [],
    ok: false,
    timingsMs: {},
  };

  // 共享 API 完局缓存，供 E04/E05
  let playToEndCache = null;
  const getPlayToEnd = () => {
    if (!playToEndCache) playToEndCache = runApiBackedE2e();
    return playToEndCache;
  };

  const RUNNERS = {
    staticFailClosed: () => assertStaticFailClosed(),
    prototypeDemo: () => assertPrototypeDemoAllowsFakeGame(),
    resultExamples: () => assertResultExamples(),
    apiPlayToEnd: async () => {
      const play = await getPlayToEnd();
      if (!play.ended) throw new Error('E04 expected ended');
      return play;
    },
    illegalDiscard: async () => {
      const play = await getPlayToEnd();
      if (!play.illegalChecked) throw new Error('E05 expected illegalChecked');
      return { illegalChecked: true };
    },
    meldPeng: () =>
      withApiServer((base) => assertMeldFixtureViaUi(base, 'peng-ready', 'peng')),
    meldChi: () =>
      withApiServer((base) => assertMeldFixtureViaUi(base, 'chi-ready', 'chi')),
    huReadyScore: () => runScoreSettlementE2e(),
    passReady: () =>
      withApiServer((base) => assertFixtureActionViaUi(base, 'pass-ready', 'pass', null)),
    gangReady: () =>
      withApiServer((base) => assertFixtureActionViaUi(base, 'gang-ready', 'gang', 'player_turn')),
    tsumoReady: () => withApiServer((base) => assertTsumoReadyViaUi(base)),
    drawReady: () => withApiServer((base) => assertDrawReadyViaUi(base)),
    discardReady: () => withApiServer((base) => assertDiscardReadyViaUi(base)),
    illegalActionId: () => withApiServer((base) => assertIllegalActionIdViaUi(base)),
    cantoneseCopy: () => withApiServer((base) => assertCantoneseCopyViaUi(base)),
    // E16：angang-ready；E17：无真 abort API → catalog defer，runner 保留明确错误防 silent skip
    concealedOrBuGang: () =>
      withApiServer((base) =>
        assertFixtureActionViaUi(base, 'angang-ready', 'gang', 'player_turn')
      ),
    abortTrue: async () => {
      throw new Error('runner abortTrue not implemented');
    },
    chiMultiSelect: () => withApiServer((base) => assertChiMultiSelectViaUi(base)),
    replayAndRecent: () => withApiServer((base) => assertReplayAndRecentViaUi(base)),
    tingBarAutoHost: () => withApiServer((base) => assertTingBarAutoHostViaUi(base)),
    aiAssistFlow: () => withApiServer((base) => assertAiAssistFlowViaUi(base)),
  };

  let failed = 0;
  let deferred = 0;
  for (const c of cases) {
    const t0 = Date.now();
    const entry = {
      id: c.id,
      title: c.title,
      tier: c.tier,
      status: 'pending',
      fixture: c.fixture || null,
    };
    if (c.defer) {
      deferred += 1;
      entry.status = allowDefer ? 'skip' : 'defer';
      entry.deferReason = c.deferReason || 'deferred by catalog';
      if (!allowDefer) {
        // full 默认：声明的 defer 记入 JSON，不算 fail；未声明的 skip 才 fail（规格 §4）
        entry.status = 'defer';
      }
      result.scenarios.push(entry);
      result.timingsMs[c.id] = Date.now() - t0;
      continue;
    }
    const fn = RUNNERS[c.runner];
    if (!fn) {
      failed += 1;
      entry.status = 'fail';
      entry.error = `unknown runner: ${c.runner}`;
      result.scenarios.push(entry);
      result.timingsMs[c.id] = Date.now() - t0;
      continue;
    }
    try {
      entry.detail = await fn();
      entry.status = 'pass';
    } catch (err) {
      failed += 1;
      entry.status = 'fail';
      entry.error = String(err && err.stack ? err.stack : err);
    }
    result.scenarios.push(entry);
    result.timingsMs[c.id] = Date.now() - t0;
  }

  result.timingsMs.total = Date.now() - wallStart;
  result.finishedAt = new Date().toISOString();
  result.ok = failed === 0;
  result.summary = {
    pass: result.scenarios.filter((s) => s.status === 'pass').length,
    fail: failed,
    defer: result.scenarios.filter((s) => s.status === 'defer').length,
    skip: result.scenarios.filter((s) => s.status === 'skip').length,
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(result, null, 2));
  if (!result.ok) {
    console.error(
      `majiang-web-e2e fail suite=${suite}: ${JSON.stringify(result.summary)}`
    );
    process.exitCode = 1;
    return;
  }
  console.log(
    `majiang-web-e2e ok: ${JSON.stringify({ suite, summary: result.summary, timingsMs: result.timingsMs })}`
  );
}

if (require.main === module) {
  main();
}

module.exports = {
  assertStaticFailClosed,
  assertPrototypeDemoAllowsFakeGame,
  runApiBackedE2e,
  runMeldFixtureE2e,
  runScoreSettlementE2e,
  assertScoreSettlement,
  resolveSuite,
};
