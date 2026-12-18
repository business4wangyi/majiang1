import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import vm from 'vm';

/** F-06 / F-09 / F-27 / F-28：最近对局、清空、复盘纯函数与 DOM 契约 */
describe('F-06/F-27 最近对局与复盘纯函数', () => {
  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
  const adapterJs = fs.readFileSync(path.join(protoRoot, 'view-model-adapter.js'), 'utf8');

  type Entry = {
    gameId: string;
    gameIndex: number;
    enableGhost: boolean;
    outcomeText: string;
    selfDelta: number;
    seats: Array<{ id: string; name: string }>;
    selfSeatId: string;
    timeline: unknown[];
  };
  type Api = {
    buildRecentGameEntry: (model: unknown, gameIndex: number, selfName: string) => Entry;
    pushRecentGame: (list: Entry[], entry: Entry, max?: number) => Entry[];
    formatReplaySeatLine: (s: unknown, name: string) => string;
  };

  function loadAdapter(): Api {
    const sandbox: { window: Record<string, unknown> } = { window: {} };
    vm.runInNewContext(adapterJs, sandbox);
    return sandbox.window.MajiangViewModelAdapter as Api;
  }

  function model(type: string, rows: Array<{ player: string; delta: string; role: string }>) {
    return {
      gameId: 'g-1',
      enableGhost: true,
      selfSeatId: 'south',
      seats: [
        { id: 'south', name: '你', score: 124 },
        { id: 'west', name: '玩家2', score: 92 },
      ],
      resultSummary: { type, rows },
      replay: { timeline: [{ id: 'r-1', ts: '14:02:11', text: '开局发牌', marker: 'start' }] },
    };
  }

  it('buildRecentGameEntry：自摸 / 点炮 / 他家胡 / 流局文案与本局分', () => {
    const api = loadAdapter();
    const tsumo = api.buildRecentGameEntry(
      model('tsumo', [
        { player: '你', delta: '+24', role: '胡牌者' },
        { player: '玩家2', delta: '-8', role: '旁家' },
      ]),
      2,
      '你'
    );
    expect(tsumo.outcomeText).to.equal('你自摸');
    expect(tsumo.selfDelta).to.equal(24);
    expect(tsumo.gameIndex).to.equal(2);
    expect(tsumo.enableGhost).to.equal(true);
    expect(tsumo.seats).to.deep.equal([
      { id: 'south', name: '你' },
      { id: 'west', name: '玩家2' },
    ]);
    expect(tsumo.timeline).to.have.length(1);

    const dealIn = api.buildRecentGameEntry(
      model('ron', [
        { player: '玩家2', delta: '+8', role: '胡牌者' },
        { player: '你', delta: '-8', role: '点炮方' },
      ]),
      3,
      '你'
    );
    expect(dealIn.outcomeText).to.equal('你点炮');
    expect(dealIn.selfDelta).to.equal(-8);

    const otherWin = api.buildRecentGameEntry(
      model('tsumo', [
        { player: '玩家2', delta: '+24', role: '胡牌者' },
        { player: '你', delta: '-8', role: '旁家' },
      ]),
      4,
      '你'
    );
    expect(otherWin.outcomeText).to.equal('玩家2胡牌');

    const draw = api.buildRecentGameEntry(
      model('draw', [{ player: '你', delta: '0', role: '流局' }]),
      5,
      '你'
    );
    expect(draw.outcomeText).to.equal('流局');
    expect(draw.selfDelta).to.equal(0);
  });

  it('buildRecentGameEntry 拷贝 timeline：之后改原数组不影响条目', () => {
    const api = loadAdapter();
    const m = model('draw', [{ player: '你', delta: '0', role: '流局' }]);
    const entry = api.buildRecentGameEntry(m, 1, '你');
    m.replay.timeline.push({ id: 'r-2', ts: '', text: 'x', marker: '' });
    expect(entry.timeline).to.have.length(1);
  });

  it('pushRecentGame：新条目置顶、同 gameId 去重、截断到 5', () => {
    const api = loadAdapter();
    const mk = (id: string) => ({ gameId: id } as Entry);
    let list: Entry[] = [];
    ['a', 'b', 'c', 'd', 'e', 'f'].forEach((id) => {
      list = api.pushRecentGame(list, mk(id));
    });
    expect(list.map((g) => g.gameId)).to.deep.equal(['f', 'e', 'd', 'c', 'b']);
    list = api.pushRecentGame(list, mk('d'));
    expect(list.map((g) => g.gameId)).to.deep.equal(['d', 'f', 'e', 'c', 'b']);
  });

  it('formatReplaySeatLine：中文摘要；「等待」不展示', () => {
    const api = loadAdapter();
    expect(
      api.formatReplaySeatLine({ score: 100, handCount: 13, latestAction: '打出 东风' }, '东家')
    ).to.equal('东家 100 分 · 手牌 13 张 · 打出 东风');
    expect(
      api.formatReplaySeatLine({ score: 92, handCount: 13, latestAction: '等待' }, '西家')
    ).to.equal('西家 92 分 · 手牌 13 张');
    expect(api.formatReplaySeatLine(undefined, '北家')).to.equal('北家 0 分 · 手牌 0 张');
  });
});

describe('F-06/F-09 大厅最近对局与清空 DOM 契约', () => {
  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
  const html = fs.readFileSync(path.join(protoRoot, 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');

  it('最近对局为有序列表；结算才入列；开局不再写「进行中」', () => {
    expect(html).to.match(/<ol[^>]*id=["']recentGamesList["'][^>]*aria-label=["']最近对局["']/);
    expect(appJs).to.match(/pushRecentGame\(/);
    expect(appJs).to.match(/buildRecentGameEntry\(/);
    expect(appJs, '开局不得写进行中').to.not.match(/result:\s*["']进行中["']/);
  });

  it('清空：确认后重置累计与最近对局，保留防重 gameId，焦点落取消', () => {
    expect(appJs).to.match(/clearSessionNo["']\)\.focus\(\)/);
    const yes = appJs.match(/clearSessionYes["']\)\.addEventListener\([\s\S]*?\}\);/);
    expect(yes, '须绑定清空确认').to.exist;
    expect(yes![0]).to.match(/sessionScore\s*=\s*createDefaultSessionScore\(\)/);
    expect(yes![0]).to.match(/recentGames\s*=\s*\[\]/);
    expect(yes![0], '不得清掉防重 gameId').to.not.match(/sessionAppliedGameId/);
  });

  it('列表缓存 key 含局号；演示开局每局唯一 gameId', () => {
    expect(appJs).to.match(/recentKey\s*=\s*recentGames\.map\(\(g\)\s*=>\s*`\$\{g\.gameId\}#\$\{g\.gameIndex\}`\)/);
    const demo = appJs.match(/function defaultGameCreationHandler[\s\S]*?\n\}/);
    expect(demo, '须有演示开局函数').to.exist;
    expect(demo![0]).to.match(/gameId:\s*`demo-round-\$\{Date\.now\(\)\}`/);
  });

  it('清空确认条：读屏分组 + 文案来自 UiCopy；开局收起确认', () => {
    expect(html).to.match(
      /id=["']clearSessionConfirm["'][^>]*role=["']group["'][^>]*aria-labelledby=["']clearSessionConfirmText["']/
    );
    expect(html).to.match(/id=["']clearSessionConfirmText["']/);
    expect(appJs).to.match(/clearSessionConfirmText["']\)\.textContent\s*=\s*UiCopy\.lobby\.clearConfirm/);
    expect(appJs).to.match(/clearSessionYes["']\)\.textContent\s*=\s*UiCopy\.lobby\.clearYes/);
    expect(appJs).to.match(/clearSessionNo["']\)\.textContent\s*=\s*UiCopy\.lobby\.clearNo/);
    const create = appJs.match(/async function createGame\(\)[\s\S]*?\n\}/);
    expect(create![0]).to.match(/clearConfirmOpen\s*=\s*false/);
  });

  it('全程不落本地存储', () => {
    expect(appJs).to.not.match(/localStorage|sessionStorage/);
  });
});

describe('F-27/F-28 复盘弹窗 DOM 契约', () => {
  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
  const html = fs.readFileSync(path.join(protoRoot, 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');

  function replayBlock() {
    const m = html.match(/<div id=["']replayModal["'][\s\S]*?<\/footer>/);
    expect(m, '须能截取 replayModal 段').to.exist;
    return m![0];
  }

  it('三区：牌谱 / 当时桌面 / 本家手牌，加步进条', () => {
    const block = replayBlock();
    expect(block).to.match(/aria-labelledby=["']replayTitle["']/);
    ['replayTitle', 'replayMeta', 'replayTimeline', 'replayBoard', 'replaySelfHand',
      'replayProgress', 'replayPrev', 'replayNext', 'closeReplay'].forEach((id) => {
      expect(block, id).to.match(new RegExp(`id=["']${id}["']`));
    });
    expect(block).to.match(/<ol[^>]*id=["']replayTimeline["'][^>]*aria-label=["']牌谱["']/);
    expect(block, '旧 JSON 详情区须移除').to.not.match(/replayStateDetail/);
  });

  it('步进、←/→、默认第 1 步；他家不渲染手牌；无 board 有兜底', () => {
    expect(appJs).to.match(/function stepReplay\(/);
    expect(appJs).to.match(/replayModal[\s\S]{0,200}ArrowLeft|ArrowLeft[\s\S]{0,200}stepReplay/);
    expect(appJs).to.match(/aria-current["'],\s*["']step["']/);
    expect(appJs).to.match(/UiCopy\.replay\.noBoard/);
    expect(appJs).to.match(/UiCopy\.replay\.empty/);
    expect(appJs).to.match(/formatReplaySeatLine\(/);
  });

  it('mock 复盘为正序 push，且带 board', () => {
    expect(appJs).to.match(/next\.replay\.timeline\.push\(/);
    expect(appJs).to.not.match(/next\.replay\.timeline\.unshift\(/);
  });
});
