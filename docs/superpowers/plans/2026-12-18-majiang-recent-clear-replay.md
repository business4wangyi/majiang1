# 最近对局 / 清空累计 / 复盘 实现计划（F-06 · F-09 · F-27 · F-28）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 结算后把对局写进「最近对局」（最多 5 局）、清空累计可真用（二次确认）、复盘改为「牌谱 + 当时桌面 + 本家手牌」可步进，并能从最近对局打开。

**Architecture:** 会话层 `GameSession.appendReplay` 每记一步就用 `buildReplayBoard` 拍下当时牌面（只含本家手牌）塞进 `TableReplayEntry.board`；前端用 `view-model-adapter.js` 的三个纯函数拼最近对局条目，`app.js` 只负责渲染与交互，复盘弹窗由 `appState.replayView` 驱动。

**Tech Stack:** TypeScript（会话层）、原生 JS/HTML/CSS（Web 原型）、mocha + chai + sinon（`npm test`）、Playwright 验收脚本（`npm run majiang:web:acceptance`）。

## Global Constraints

- 已批依据：PRD §5.1（F-06 / F-09 / F-27 / F-28）、`ui/replay-hifi.html`、`ui/lobby-hifi.html`、`ui/result-hifi.html`、规格 `docs/superpowers/specs/2026-12-18-majiang-recent-clear-replay-design.md`。
- 全部只在内存：禁止 `localStorage` / `sessionStorage`；关页清零。
- 复盘只亮**本家**手牌；他家只给张数（`seatSummary.handCount`），快照里不得出现他家手牌明文。
- UI 不改 core 判定：不动 `src/majiang/core/`。
- 最近对局最多 **5** 局，最新在上；abort 局不入累计、不入最近对局。
- 动态文本一律 `textContent` / `createElement`，不得把局内文字拼进 `innerHTML`（XSS 基线）。
- 好友房 F-07 保持「未接入」，不在本轮。
- 提交：默认不主动提交；用户授权后用中文提交说明，提交后推送。

## 文件地图

| 文件 | 改动 |
|------|------|
| `src/majiang/session/table-snapshot.ts` | 新类型 `ReplaySeatId` / `TableReplayBoard`；`TableReplayEntry.board?`；新函数 `buildReplayBoard` |
| `src/majiang/session/game-session.ts` | 私有 `selfSeatId()`；`appendReplay` 写 `board` 与本地时间 |
| `src/majiang/session/index.ts` | 导出 `buildReplayBoard`、`TableReplayBoard` |
| `docs/majiang/web-ui-prototype/view-model-adapter.js` | `buildRecentGameEntry` / `pushRecentGame` / `formatReplaySeatLine` |
| `docs/majiang/web-ui-prototype/ui-copy.js` | 清空与复盘文案；删「未接入」清空文案 |
| `docs/majiang/web-ui-prototype/index.html` | 最近对局 `<ol>`、清空确认行、复盘弹窗三区 |
| `docs/majiang/web-ui-prototype/app.js` | 最近对局渲染/入列、清空流程、复盘渲染/步进/键盘、mock 正序 |
| `docs/majiang/web-ui-prototype/styles.css` | 最近对局、清空确认、复盘三区样式 |
| `scripts/test/majiang-webui-acceptance.js` | 复盘检查改为新结构 |
| `tests/majiang/replay-timeline.test.ts` | 扩：board / 本地时间 |
| `tests/majiang/web-recent-replay.test.ts` | 新：纯函数 + DOM 契约 |
| `tests/majiang/web-lobby.test.ts` | 清空从「未接入」改为真接通 |
| `docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/human-verify-ledger.md` | 登记 HV-UI / HV-UX / HV-DATA |

```mermaid
graph LR
  T1["任务1 会话层 board"] --> T4["任务4 复盘弹窗"]
  T2["任务2 前端纯函数与文案"] --> T3["任务3 大厅 最近对局与清空"]
  T2 --> T4
  T3 --> T4
  T4 --> T5["任务5 门禁与人验登记"]
```

---

### Task 1: 会话层——每步复盘带当时牌面 + 本地时间

**Files:**
- Modify: `src/majiang/session/table-snapshot.ts`（类型区约 64–86 行；`buildDiscardRiver` 之后加函数）
- Modify: `src/majiang/session/game-session.ts`（import 12–19 行；`getTableSnapshot` 300–316 行；`appendReplay` 1365–1382 行）
- Modify: `src/majiang/session/index.ts:15-29`
- Test: `tests/majiang/replay-timeline.test.ts`

**Interfaces:**
- Produces:
  - `export type ReplaySeatId = 'east' | 'south' | 'west' | 'north'`
  - `export interface TableReplayBoard { wallCount: number; discardRiver: Record<ReplaySeatId, string[]>; meldGroups: Record<ReplaySeatId, string[][]>; selfHand: string[] }`
  - `TableReplayEntry.board?: TableReplayBoard`
  - `export function buildReplayBoard(game: Game, selfSeatId: ReplaySeatId): TableReplayBoard`

- [ ] **Step 1: 写失败测试**——在 `tests/majiang/replay-timeline.test.ts` 末尾 `});` 之前追加：

```ts
  it('每个节点带 board：四家牌河/副露齐全，本家手牌张数与当步一致，无他家手牌字段', () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'replay-board',
      fixture: 'discard-ready',
    });
    session.start();
    const snap = session.getTableSnapshot();
    const self = snap.selfSeatId;
    for (const entry of snap.replay.timeline) {
      expect(entry.board, `节点 ${entry.text} 缺 board`).to.be.an('object');
      const board = entry.board!;
      expect(Object.keys(board).sort()).to.deep.equal(
        ['discardRiver', 'meldGroups', 'selfHand', 'wallCount']
      );
      expect(Object.keys(board.discardRiver)).to.have.members(['east', 'south', 'west', 'north']);
      expect(Object.keys(board.meldGroups)).to.have.members(['east', 'south', 'west', 'north']);
      const selfSummary = entry.seatSummary[self] as { handCount: number };
      expect(board.selfHand.length).to.equal(selfSummary.handCount);
    }
  });

  it('碰后该步 board 的本家副露出现碰组', async () => {
    const peng = GameSession.create({ mode: 'api', gameId: 'replay-board-peng', fixture: 'peng-ready' });
    peng.start();
    await peng.applyAction({ id: 'peng' });
    const snap = peng.getTableSnapshot();
    const self = snap.selfSeatId;
    const hasMeld = snap.replay.timeline.some(
      (e) => (e.board?.meldGroups[self] || []).length > 0
    );
    expect(hasMeld).to.equal(true);
  });

  it('ts 为本地时间 HH:MM:SS（不是 UTC）', () => {
    const clock = sinon.useFakeTimers({ now: new Date(2026, 11, 18, 15, 30, 5), toFake: ['Date'] });
    try {
      const session = GameSession.create({ mode: 'api', gameId: 'replay-ts', fixture: 'discard-ready' });
      session.start();
      expect(session.getTableSnapshot().replay.timeline[0].ts).to.equal('15:30:05');
    } finally {
      clock.restore();
    }
  });
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/replay-timeline.test.ts`（注意：`npm test -- --grep` 不生效，会跑全量）
Expected: 新增 3 条 FAIL（`board` 为 undefined；ts 为 `07:30:05`）。

- [ ] **Step 3: 加类型与 `buildReplayBoard`**——`table-snapshot.ts` 在 `TableReplaySeatSummary` 之后：

```ts
export type ReplaySeatId = 'east' | 'south' | 'west' | 'north';

/** 复盘某一步的桌面；只含本家手牌，他家手牌不进快照 */
export interface TableReplayBoard {
  wallCount: number;
  discardRiver: Record<ReplaySeatId, string[]>;
  meldGroups: Record<ReplaySeatId, string[][]>;
  selfHand: string[];
}
```

`TableReplayEntry` 末尾加一行：

```ts
  /** 旧夹具可缺；缺时 UI 显示「该步无牌面记录」 */
  board?: TableReplayBoard;
```

`buildDiscardRiver` 函数之后加：

```ts
export function buildReplayBoard(game: Game, selfSeatId: ReplaySeatId): TableReplayBoard {
  const players = game.getAllPlayers();
  const meldGroups: Record<ReplaySeatId, string[][]> = { east: [], south: [], west: [], north: [] };
  buildSeats(players).forEach((seat) => {
    meldGroups[seat.id as ReplaySeatId] = seat.meldGroups;
  });
  const self = players[SEAT_IDS.indexOf(selfSeatId)];
  return {
    wallCount: game.getRemainingTiles(),
    discardRiver: buildDiscardRiver(players),
    meldGroups,
    selfHand: self ? self.handTiles.map((t) => t.toString()) : [],
  };
}
```

- [ ] **Step 4: 会话层写入**——`game-session.ts`：

import 块加 `ReplaySeatId,` 与 `buildReplayBoard,`。

在 `seatIdOf` 之前加：

```ts
  /** 视角座位：api 模式人类坐东，其余与原型一致坐南 */
  private selfSeatId(): ReplaySeatId {
    return this.mode === 'api' ? 'east' : 'south';
  }
```

`getTableSnapshot` 的 defaults 中把
`...(this.mode === 'api' ? { selfSeatId: 'east' as const } : {}),`
替换为
`selfSeatId: this.selfSeatId(),`

`appendReplay` 里 push 的对象改为：

```ts
    this.replayTimeline.push({
      id: `r-${++this.replaySeq}`,
      ts: new Date().toTimeString().slice(0, 8),
      text,
      marker,
      seatSummary: buildReplaySeatSummary(this.game, highlight),
      board: buildReplayBoard(this.game, this.selfSeatId()),
    });
```

`index.ts` 导出列表加 `buildReplayBoard,`（函数区）与 `TableReplayBoard,`、`ReplaySeatId,`（类型区）。

- [ ] **Step 5: 跑测试确认通过**

Run: 同 Step 2
Expected: 全部 PASS（含原 4 条）。

- [ ] **Step 6: 类型检查**

Run: `npx tsc --noEmit -p .`
Expected: 无新增错误。

- [ ] **Step 7: 提交（用户授权后）**

```bash
git add src/majiang/session tests/majiang/replay-timeline.test.ts
git commit -m "feat(majiang-session): 复盘每步记录当时牌面并改用本地时间"
git push
```

---

### Task 2: 前端纯函数与文案

**Files:**
- Modify: `docs/majiang/web-ui-prototype/view-model-adapter.js`（`formatSessionResultLine` 之后；导出对象 343–357 行）
- Modify: `docs/majiang/web-ui-prototype/ui-copy.js:40-56`、`:83-92`
- Test: `tests/majiang/web-recent-replay.test.ts`（新）

**Interfaces:**
- Consumes: 结算 view model 字段 `gameId / enableGhost / seats[{id,name}] / selfSeatId / resultSummary{type,rows[{player,delta,role}]} / replay.timeline`
- Produces（挂在 `window.MajiangViewModelAdapter`）：
  - `buildRecentGameEntry(model, gameIndex: number, selfName: string) → { gameId, gameIndex, enableGhost, outcomeText, selfDelta: number, seats: {id,name}[], selfSeatId, timeline }`
  - `pushRecentGame(list, entry, max = 5) → entry[]`
  - `formatReplaySeatLine(seatSummary: {score, handCount, latestAction}, seatName: string) → string`
- Produces（`window.MajiangUiCopy`）：`lobby.clearSession`、`lobby.clearConfirm`、`lobby.clearYes`、`lobby.clearNo`、`lobby.clearDone`、`replay.empty`、`replay.noBoard`、`replay.titleCurrent`

- [ ] **Step 1: 写失败测试**——新建 `tests/majiang/web-recent-replay.test.ts`：

```ts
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
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/web-recent-replay.test.ts`
Expected: FAIL，`buildRecentGameEntry is not a function`。

- [ ] **Step 3: 实现纯函数**——`view-model-adapter.js` 在 `formatSessionResultLine` 函数之后加：

```js
  /** F-06：由结算 model 生成最近对局条目；seats / timeline 为拷贝，供 F-28 回看 */
  function buildRecentGameEntry(model, gameIndex, selfName) {
    const summary = (model && model.resultSummary) || {};
    const rows = Array.isArray(summary.rows) ? summary.rows : [];
    const selfRow = rows.find((r) => r.player === selfName) || rows[0] || {};
    const winnerRow = rows.find((r) => r.role === "胡牌者");
    let outcomeText = "流局";
    if (winnerRow) {
      if (winnerRow === selfRow) outcomeText = summary.type === "ron" ? "你胡牌" : "你自摸";
      else if (selfRow.role === "点炮方") outcomeText = "你点炮";
      else outcomeText = `${winnerRow.player}胡牌`;
    }
    return {
      gameId: model.gameId,
      gameIndex,
      enableGhost: Boolean(model.enableGhost),
      outcomeText,
      selfDelta: parseScoreDelta(selfRow.delta),
      seats: (model.seats || []).map((s) => ({ id: s.id, name: s.name })),
      selfSeatId: model.selfSeatId || "south",
      timeline: ((model.replay && model.replay.timeline) || []).slice(),
    };
  }

  /** 最新在上；同 gameId 去重；最多 max 局（仅内存） */
  function pushRecentGame(list, entry, max) {
    return [entry]
      .concat((list || []).filter((g) => g.gameId !== entry.gameId))
      .slice(0, max || 5);
  }

  /** 复盘桌面座位行：「东家 100 分 · 手牌 13 张 · 打出 东风」 */
  function formatReplaySeatLine(seatSummary, seatName) {
    const s = seatSummary || {};
    const line = `${seatName} ${Number(s.score) || 0} 分 · 手牌 ${Number(s.handCount) || 0} 张`;
    return s.latestAction && s.latestAction !== "等待" ? `${line} · ${s.latestAction}` : line;
  }
```

导出对象 `formatSessionResultLine,` 之后加：

```js
    buildRecentGameEntry,
    pushRecentGame,
    formatReplaySeatLine,
```

- [ ] **Step 4: 文案**——`ui-copy.js` 的 `lobby` 对象删去 `clearSessionUnwiredFeatureId` 与 `clearSessionUnwired` 两行，改为：

```js
    clearSession: "清空本会话累计",
    clearConfirm: "确认清空累计分和最近对局？",
    clearYes: "清空",
    clearNo: "取消",
    clearDone: "已清空本会话累计",
```

`result` 对象之后加：

```js
  const replay = {
    titleCurrent: "复盘 · 本局",
    empty: "本局没有可复盘的记录",
    noBoard: "该步无牌面记录",
  };
```

返回对象 `result,` 之后加 `replay,`。

- [ ] **Step 5: 跑测试确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/web-recent-replay.test.ts`
Expected: 4 条 PASS。（`web-lobby.test.ts` 的清空「未接入」断言会在 Task 3 改，此刻失败属预期。）

- [ ] **Step 6: 提交（用户授权后）**

```bash
git add docs/majiang/web-ui-prototype/view-model-adapter.js docs/majiang/web-ui-prototype/ui-copy.js tests/majiang/web-recent-replay.test.ts
git commit -m "feat(majiang-web): 最近对局条目与复盘座位摘要纯函数"
git push
```

---

### Task 3: 大厅——最近对局可点 + 清空二次确认

**Files:**
- Modify: `docs/majiang/web-ui-prototype/index.html:75-82`
- Modify: `docs/majiang/web-ui-prototype/app.js`（解构 1–12 行；`appState` 45–60 行；`renderLobby` 586–613 行；`applySessionFromResult` 1221–1241 行；`createGame` 1650 行；事件绑定 1762–1768 行；`resetMajiangPrototype` 2177 行起）
- Modify: `docs/majiang/web-ui-prototype/styles.css`（`.lobby-linkish` 363 行附近追加）
- Test: `tests/majiang/web-lobby.test.ts:71-98`、`tests/majiang/web-recent-replay.test.ts`

**Interfaces:**
- Consumes: Task 2 的 `buildRecentGameEntry` / `pushRecentGame` / `UiCopy.lobby.clear*`
- Produces: `appState.clearConfirmOpen: boolean`；`appState.lobby.recentGames: Entry[]`；`openReplayView(view, opener)` 与 `replayViewFromRecent(entry)` 的**调用点**（函数本体在 Task 4 定义；本任务先放最小桩，见 Step 4）

- [ ] **Step 1: 改大厅测试为「真接通」（先失败）**——`web-lobby.test.ts`：

把用例标题 `'会话累计有局才显；好友房/清空为未接入且不与主 CTA 同级'` 改为 `'会话累计有局才显；好友房未接入；清空真接通且不与主 CTA 同级'`，并把其中 3 行：

```ts
    expect(html).to.match(/清空本会话累计\s*·\s*未接入/);
    ...
    expect(uiCopyJs).to.match(/clearSessionUnwiredFeatureId:\s*["']F-09["']/);
```

替换为：

```ts
    expect(html, '清空不再标未接入').to.not.match(/清空本会话累计\s*·\s*未接入/);
    expect(html).to.match(/id=["']clearSessionBtn["'][^>]*disabled/);
    expect(html).to.match(/id=["']clearSessionConfirm["'][^>]*class=["'][^"']*\bhidden\b/);
    expect(html).to.match(/id=["']clearSessionYes["']/);
    expect(html).to.match(/id=["']clearSessionNo["']/);
    expect(uiCopyJs).to.match(/clearConfirm:\s*["']确认清空累计分和最近对局？["']/);
```

`web-recent-replay.test.ts` 末尾（最外层 `describe` 之后）追加：

```ts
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

  it('全程不落本地存储', () => {
    expect(appJs).to.not.match(/localStorage|sessionStorage/);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/web-lobby.test.ts tests/majiang/web-recent-replay.test.ts`
Expected: FAIL（DOM 无 `clearSessionConfirm`；app.js 仍有「进行中」）。

- [ ] **Step 3: HTML**——`index.html` 第 75–82 行替换为：

```html
                <p id="recentGamesEmpty">还没有最近对局，开始一局后会在这里显示</p>
                <ol id="recentGamesList" class="recent-games hidden" aria-label="最近对局"></ol>
                <p id="lobbyFriendsPlaceholder" class="lobby-unwired" data-feature-id="F-07">
                  好友房：<em class="lobby-unwired-em">未接入</em>（F-07）
                </p>
                <div class="clear-row">
                  <button type="button" class="lobby-linkish" id="clearSessionBtn" data-feature-id="F-09" disabled>
                    清空本会话累计
                  </button>
                  <span id="clearSessionConfirm" class="clear-confirm hidden">
                    确认清空累计分和最近对局？
                    <button type="button" class="lobby-linkish is-danger" id="clearSessionYes">清空</button>
                    <button type="button" class="lobby-linkish" id="clearSessionNo">取消</button>
                  </span>
                </div>
```

- [ ] **Step 4: app.js**

(a) 解构加 `buildRecentGameEntry, pushRecentGame, formatReplaySeatLine,`（`formatReplaySeatLine` 在 Task 4 用）。

(b) `appState` 在 `sessionAppliedGameId: null,` 后加：

```js
  /** F-09：清空二次确认是否展开 */
  clearConfirmOpen: false,
  /** F-27：复盘弹窗数据 { timeline, seats, selfSeatId, title, meta, index } */
  replayView: null,
```

(c) `renderLobby` 中最近对局段（586–601 行）替换为：

```js
  const recentEmpty = document.getElementById("recentGamesEmpty");
  const recentList = document.getElementById("recentGamesList");
  const recentGames = appState.lobby.recentGames;
  recentEmpty.textContent = UiCopy.lobby.emptyRecent;
  recentEmpty.classList.toggle("hidden", recentGames.length > 0);
  recentList.classList.toggle("hidden", recentGames.length === 0);
  // 列表不变时不重建，关闭复盘后焦点能回到原按钮
  const recentKey = recentGames.map((g) => g.gameId).join("|");
  if (recentList.dataset.key !== recentKey) {
    recentList.dataset.key = recentKey;
    recentList.innerHTML = "";
    recentGames.forEach((g) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "recent-item";
      const label = document.createElement("span");
      label.textContent = `第 ${g.gameIndex} 局 · ${g.enableGhost ? UiCopy.result.modeGhost : UiCopy.result.modePlain}`;
      const outcome = document.createElement("span");
      outcome.textContent = g.outcomeText;
      const delta = document.createElement("strong");
      delta.textContent = formatSessionScoreDisplay(g.selfDelta);
      if (g.selfDelta > 0) delta.className = "up";
      else if (g.selfDelta < 0) delta.className = "down";
      btn.append(label, outcome, delta);
      btn.addEventListener("click", () => openReplayView(replayViewFromRecent(g), btn));
      li.appendChild(btn);
      recentList.appendChild(li);
    });
  }
```

清空按钮段（609–613 行）替换为：

```js
  const clearBtn = document.getElementById("clearSessionBtn");
  const clearConfirm = document.getElementById("clearSessionConfirm");
  if (clearBtn && clearConfirm) {
    clearBtn.textContent = UiCopy.lobby.clearSession;
    clearBtn.disabled = !(appState.sessionScore.gamesPlayed > 0 || recentGames.length > 0);
    clearBtn.classList.toggle("hidden", appState.clearConfirmOpen);
    clearConfirm.classList.toggle("hidden", !appState.clearConfirmOpen);
  }
```

(d) `applySessionFromResult`：把末尾

```js
  if (summary.type !== "abort") {
    appState.sessionAppliedGameId = gameId;
  }
```

改为

```js
  if (summary.type !== "abort") {
    appState.sessionAppliedGameId = gameId;
    appState.lobby.recentGames = pushRecentGame(
      appState.lobby.recentGames,
      buildRecentGameEntry(model, appState.sessionScore.gamesPlayed, selfName)
    );
  }
```

(e) `createGame` 删除这一行：

```js
    appState.lobby.recentGames = [{ id: appState.tableSnapshot.gameId, result: "进行中" }];
```

(f) 事件绑定：原 `clearSessionBtn` 的 click（弹「未接入」toast）整段替换为：

```js
  const clearSessionBtn = document.getElementById("clearSessionBtn");
  clearSessionBtn.addEventListener("click", () => {
    appState.clearConfirmOpen = true;
    rerender();
    document.getElementById("clearSessionNo").focus();
  });
  document.getElementById("clearSessionNo").addEventListener("click", () => {
    appState.clearConfirmOpen = false;
    rerender();
    clearSessionBtn.focus();
  });
  document.getElementById("clearSessionYes").addEventListener("click", () => {
    appState.sessionScore = createDefaultSessionScore();
    appState.lobby.recentGames = [];
    appState.clearConfirmOpen = false;
    rerender();
    document.getElementById("startGameBtn").focus();
    showToast(UiCopy.lobby.clearDone, "normal");
  });
```

（`sessionAppliedGameId` 故意保留，避免当前已结算局被再次计入。）

(g) `resetMajiangPrototype` 中 `appState.sessionAppliedGameId = null;` 之后加：

```js
  appState.clearConfirmOpen = false;
  appState.replayView = null;
```

(h) 最小桩（Task 4 会替换为完整实现），放在 `renderReplay` 函数之前：

```js
function replayViewFromRecent(g) {
  return {
    timeline: g.timeline,
    seats: g.seats,
    selfSeatId: g.selfSeatId,
    title: `复盘 · 第 ${g.gameIndex} 局`,
    meta: `${g.enableGhost ? UiCopy.result.modeGhost : UiCopy.result.modePlain} · ${g.outcomeText} ${formatSessionScoreDisplay(g.selfDelta)}`,
    index: 0,
  };
}

function openReplayView(view, opener) {
  appState.replayView = view;
  appState.lastFocusedElement = opener || document.activeElement;
  document.getElementById("replayModal").classList.remove("hidden");
}
```

- [ ] **Step 5: CSS**——`styles.css` 在 `.lobby-linkish` 规则块之后追加（取自 `ui/lobby-hifi.html` 352–376 行，类名已对齐本页）：

```css
.recent-games { list-style: none; margin: 4px 0 8px; padding: 0; display: grid; gap: 4px; }
.recent-item {
  width: 100%;
  display: grid;
  grid-template-columns: 1fr auto auto;
  gap: 10px;
  align-items: center;
  padding: 6px 10px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.18);
  color: inherit;
  font: inherit;
  font-size: 0.82rem;
  text-align: left;
  cursor: pointer;
}
.recent-item:hover { border-color: rgba(255, 194, 74, 0.6); }
.recent-item:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
.recent-item strong { font-variant-numeric: tabular-nums; }
.recent-item strong.up { color: #ffc24a; }
.recent-item strong.down { color: #ffb4a8; }
.clear-confirm { font-size: 0.78rem; color: rgba(232, 242, 238, 0.8); }
.clear-confirm .lobby-linkish { margin-left: 8px; }
.lobby-linkish.is-danger { color: #ffb4a8; }
.lobby-linkish:disabled { opacity: 0.45; cursor: not-allowed; }
```

- [ ] **Step 6: 跑测试确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/web-lobby.test.ts tests/majiang/web-recent-replay.test.ts`
Expected: 全 PASS。

- [ ] **Step 7: 提交（用户授权后）**

```bash
git add docs/majiang/web-ui-prototype tests/majiang/web-lobby.test.ts tests/majiang/web-recent-replay.test.ts
git commit -m "feat(majiang-web): 最近对局结算入列可点开，清空本会话累计二次确认接通"
git push
```

---

### Task 4: 复盘弹窗——三区 + 步进 + 键盘 + mock 正序

**Files:**
- Modify: `docs/majiang/web-ui-prototype/index.html:389-400`
- Modify: `docs/majiang/web-ui-prototype/app.js`（`hasOpenOverlay` 350 行；`renderReplay` 1416–1433 行；`rerender` 1467 行；mock `addEvent` 1565–1568 行；`openReplay`/`closeReplay`/遮罩点击/Esc 1878–1919 行；键盘 1942 行之前）
- Modify: `docs/majiang/web-ui-prototype/styles.css`（替换 2532 行 `.replay-timeline` 与 3558–3580 行 `.replay-layout` / `.replay-timeline li*` / `.replay-detail`）
- Modify: `scripts/test/majiang-webui-acceptance.js:208-214`、`:270`
- Test: `tests/majiang/web-recent-replay.test.ts`

**Interfaces:**
- Consumes: Task 1 `entry.board{wallCount, discardRiver, meldGroups, selfHand}`；Task 2 `formatReplaySeatLine`、`UiCopy.replay.*`；Task 3 `appState.replayView`、`replayViewFromRecent`、`openReplayView`
- Produces: DOM id `replayTitle / replayMeta / replayTimeline / replayBoard / replaySelfHand / replayProgress / replayPrev / replayNext / closeReplay`；`.replay-step[aria-current="step"]`、`.replay-seat[data-pos]`

- [ ] **Step 1: 写失败测试**——`web-recent-replay.test.ts` 末尾追加：

```ts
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
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/web-recent-replay.test.ts`
Expected: FAIL（无 `replayBoard` 等）。

- [ ] **Step 3: HTML**——`index.html` 的整个 `replayModal`（389–400 行）替换为（`<div id="replayModal"` 须保持 id 为第一个属性，`web-result` / `web-table-v3` 的截段正则依赖它）：

```html
    <div id="replayModal" class="modal hidden" role="dialog" aria-modal="true" aria-labelledby="replayTitle">
      <div class="modal-content replay-panel" tabindex="-1">
        <header class="replay-head">
          <div>
            <h2 id="replayTitle">复盘</h2>
            <div id="replayMeta" class="replay-meta"></div>
          </div>
          <button id="closeReplay" type="button" class="action-btn action-secondary">关闭复盘</button>
        </header>
        <div class="replay-body">
          <ol id="replayTimeline" class="replay-timeline" aria-label="牌谱"></ol>
          <div class="replay-board-wrap">
            <div id="replayBoard" class="replay-board" aria-live="polite"></div>
            <div class="replay-self-hand">
              <h3>你的手牌（当时）</h3>
              <div id="replaySelfHand" class="replay-hand"></div>
            </div>
          </div>
        </div>
        <footer class="replay-foot">
          <div>
            <div id="replayProgress" class="replay-progress"></div>
            <div class="replay-hint">键盘 ← → 也可切换</div>
          </div>
          <div class="replay-steppers">
            <button id="replayPrev" type="button" class="action-btn action-secondary">上一步</button>
            <button id="replayNext" type="button" class="action-btn action-secondary">下一步</button>
          </div>
        </footer>
      </div>
    </div>
```

- [ ] **Step 4: app.js 渲染**——删除旧 `renderReplay(model)`（1416–1433 行）与 Task 3 的 `openReplayView` 桩，在原位置写入（`replayViewFromRecent` 保留）：

```js
const REPLAY_SEAL = { start: "开", first_response: "应", hu: "胡", draw: "荒" };

function replayViewFromModel(model) {
  return {
    timeline: (model.replay && model.replay.timeline) || [],
    seats: (model.seats || []).map((s) => ({ id: s.id, name: s.name })),
    selfSeatId: model.selfSeatId || "south",
    title: UiCopy.replay.titleCurrent,
    meta: model.enableGhost ? UiCopy.result.modeLineGhost : UiCopy.result.modeLinePlain,
    index: 0,
  };
}

function openReplayView(view, opener) {
  appState.replayView = view;
  appState.lastFocusedElement = opener || document.activeElement;
  document.getElementById("replayModal").classList.remove("hidden");
  renderReplay();
  document.querySelector("#replayModal .modal-content").focus();
}

function stepReplay(delta) {
  const view = appState.replayView;
  if (!view || !view.timeline.length) return;
  view.index = Math.min(view.timeline.length - 1, Math.max(0, view.index + delta));
  renderReplay();
}

function replayTile(label) {
  const el = document.createElement("span");
  el.className = "tile replay-tile";
  applyTileVisual(el, label);
  return el;
}

function renderReplayBoard(entry, view, boardEl, handEl) {
  const board = entry.board;
  if (!board) {
    boardEl.textContent = UiCopy.replay.noBoard;
    return;
  }
  ["south", "west", "north", "east"].forEach((visualId) => {
    const seatId = seatIdAtVisual(visualId, view.selfSeatId);
    const seat = (view.seats || []).find((s) => s.id === seatId) || { name: seatId };
    const summary = (entry.seatSummary || {})[seatId] || {};
    const seatEl = document.createElement("div");
    seatEl.className = "replay-seat";
    seatEl.dataset.pos = visualId;
    if (summary.latestAction && summary.latestAction !== "等待") seatEl.classList.add("is-actor");
    const line = document.createElement("div");
    line.className = "replay-seat-line";
    line.textContent = formatReplaySeatLine(summary, seat.name);
    const melds = document.createElement("div");
    melds.className = "replay-melds";
    (board.meldGroups[seatId] || []).forEach((group) => {
      const g = document.createElement("span");
      g.className = "replay-meld";
      group.forEach((t) => g.appendChild(replayTile(t)));
      melds.appendChild(g);
    });
    const river = document.createElement("div");
    river.className = "replay-river";
    river.setAttribute("aria-label", `${seat.name} 弃牌`);
    (board.discardRiver[seatId] || []).forEach((t) => river.appendChild(replayTile(t)));
    seatEl.append(line, melds, river);
    boardEl.appendChild(seatEl);
  });
  const center = document.createElement("div");
  center.className = "replay-center";
  center.textContent = `牌山剩 ${board.wallCount} 张`;
  boardEl.appendChild(center);
  (board.selfHand || []).forEach((t) => handEl.appendChild(replayTile(t)));
}

function renderReplay() {
  const view = appState.replayView;
  if (!view) return;
  const list = document.getElementById("replayTimeline");
  const boardEl = document.getElementById("replayBoard");
  const handEl = document.getElementById("replaySelfHand");
  const timeline = view.timeline || [];
  const total = timeline.length;
  document.getElementById("replayTitle").textContent = view.title;
  document.getElementById("replayMeta").textContent = view.meta;
  document.getElementById("replayPrev").disabled = view.index <= 0;
  document.getElementById("replayNext").disabled = view.index >= total - 1;
  list.innerHTML = "";
  boardEl.innerHTML = "";
  handEl.innerHTML = "";
  if (!total) {
    document.getElementById("replayProgress").textContent = UiCopy.replay.empty;
    return;
  }
  document.getElementById("replayProgress").textContent = `第 ${view.index + 1} / ${total} 步`;
  timeline.forEach((entry, i) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "replay-step";
    if (i === view.index) btn.setAttribute("aria-current", "step");
    const no = document.createElement("span");
    no.className = "replay-no";
    no.textContent = String(i + 1);
    const text = document.createElement("span");
    text.textContent = entry.text;
    const when = document.createElement("span");
    when.className = "replay-when";
    when.textContent = entry.ts;
    text.appendChild(when);
    btn.append(no, text);
    const seal = REPLAY_SEAL[entry.marker];
    if (seal) {
      const s = document.createElement("span");
      s.className = "replay-seal";
      s.setAttribute("aria-label", "关键节点");
      s.textContent = seal;
      btn.appendChild(s);
    }
    btn.addEventListener("click", () => {
      view.index = i;
      renderReplay();
    });
    li.appendChild(btn);
    list.appendChild(li);
  });
  const current = list.querySelector('[aria-current="step"]');
  if (current && current.scrollIntoView) current.scrollIntoView({ block: "nearest" });
  renderReplayBoard(timeline[view.index], view, boardEl, handEl);
}
```

`rerender()` 中删除 `renderReplay(model);`（1467 行）。

- [ ] **Step 5: app.js 交互**

`openReplay` 的 click 整段替换为：

```js
  document.getElementById("openReplay").addEventListener("click", (event) => {
    const model = getCurrentViewModel();
    const entry = appState.lobby.recentGames.find((g) => g.gameId === model.gameId);
    openReplayView(entry ? replayViewFromRecent(entry) : replayViewFromModel(model), event.currentTarget);
  });
  document.getElementById("replayPrev").addEventListener("click", () => stepReplay(-1));
  document.getElementById("replayNext").addEventListener("click", () => stepReplay(1));
```

把三处 `closeOverlay("replayModal", "openReplay")`（关闭按钮、遮罩点击、Esc）都改为 `closeOverlay("replayModal")`，让焦点回到打开它的那颗按钮（结算页「查看复盘」或大厅那条最近对局）。

键盘：在 `handleKeyboardShortcut` 的 Escape 分支结束（`return;\n    }` 1940 行）之后、`if (hasOpenOverlay() ...` 之前插入：

```js
    const replayOpen = !document.getElementById("replayModal").classList.contains("hidden");
    if (replayOpen && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      stepReplay(event.key === "ArrowLeft" ? -1 : 1);
      event.preventDefault();
      return;
    }
```

- [ ] **Step 6: mock 正序 + board**——`defaultActionHandler` 中 `addEvent` 改为：

```js
  const addEvent = (text, marker, scoreDelta, seatSummary) => {
    next.eventTimeline.unshift({ id: `e-${Date.now()}`, ts, text, marker, scoreDelta, seatSummary });
    next.replay.timeline.push({
      id: `r-${Date.now()}`,
      ts,
      text,
      marker,
      seatSummary: seatSummary || {},
      board: {
        wallCount: next.wallCount,
        discardRiver: structuredClone(next.discardRiver),
        meldGroups: Object.fromEntries((next.seats || []).map((s) => [s.id, s.meldGroups || []])),
        selfHand: next.selfHand.slice(),
      },
    });
  };
```

（`eventTimeline` 是局内事件面板，保持最新在上，不动。）

- [ ] **Step 7: CSS**——`styles.css`：删除 2532 行起的 `.replay-timeline { … }` 与 3558 行起的 `.replay-layout`、`.replay-timeline li`、`.replay-timeline li.key`、`.replay-detail` 四个规则块；在原 3558 行位置写入从 `ui/replay-hifi.html` 第 42–224 行移植的样式，按下表改选择器，并把 `.replay` 的定位/尺寸写到 `#replayModal .replay-panel`（宽 `min(1100px, 100vw - 32px)`、`max-height: calc(100dvh - 32px)`、`overflow-y: auto`）：

| 稿面选择器 | 本页选择器 |
|-----------|-----------|
| `.replay` | `#replayModal .replay-panel` |
| `.replay-head` / `.replay-head .meta` | `.replay-head` / `.replay-meta` |
| `.replay-body` | `.replay-body` |
| `.score-sheet` / `.step` / `.step .no` / `.step .when` / `.step[aria-current]` | `.replay-timeline` / `.replay-step` / `.replay-no` / `.replay-when` / `.replay-step[aria-current="step"]` |
| `.seal` | `.replay-seal` |
| `.board-wrap` / `.board` | `.replay-board-wrap` / `.replay-board` |
| `.seat` / `.seat[data-pos=…]` / `.seat.is-actor` | `.replay-seat` / `.replay-seat[data-pos=…]` / `.replay-seat.is-actor` |
| `.seat-name` + `.seat-act` | `.replay-seat-line`（合成一行） |
| `.melds` / `.meld` / `.river` | `.replay-melds` / `.replay-meld` / `.replay-river` |
| `.center` | `.replay-center` |
| `.self-hand` / `.hand` | `.replay-self-hand` / `.replay-hand` |
| `.mj`（稿面牌） | `.replay-tile`（尺寸照稿，牌面由 `applyTileVisual` 填） |
| `.replay-foot` / `.progress` / `.hint` / `.steppers` | `.replay-foot` / `.replay-progress` / `.replay-hint` / `.replay-steppers` |
| `@media (max-width: …) .replay-body { grid-template-columns: 1fr; }` | 原样保留（窄屏堆叠） |

稿面的 `.big-seal`、`.demo-bar` 不移植（YAGNI：大印章仅稿面演示，牌谱里已有朱印）。

- [ ] **Step 8: 验收脚本跟新结构**——`scripts/test/majiang-webui-acceptance.js`：

208–214 行替换为：

```js
      const openReplay = byId("openReplay");
      if (openReplay) openReplay.click();
      const progressBefore = byId("replayProgress")?.textContent || "";
      fire("ArrowRight");
      await wait(50);
      const progressAfter = byId("replayProgress")?.textContent || "";
      out.checks.replayRendered = /第 \d+ \/ \d+ 步|没有可复盘/.test(progressBefore);
      out.checks.replayArrowSteps =
        /没有可复盘/.test(progressBefore) || byId("replayNext").disabled || progressAfter !== progressBefore;
      out.details.replayProgress = `${progressBefore} → ${progressAfter}`;
      out.details.replaySeats = document.querySelectorAll("#replayBoard .replay-seat").length;
```

270 行：

```js
    await page.locator("#replayTimeline .replay-step").first().click().catch(() => {});
```

脚本里若有汇总判定引用 `replayFourSeats`，同步改为 `replayRendered` 与 `replayArrowSteps`（`rg replayFourSeats scripts/test` 确认）。

- [ ] **Step 9: 跑测试**

Run: `npx mocha -r ts-node/register tests/majiang/web-recent-replay.test.ts tests/majiang/web-lobby.test.ts tests/majiang/web-result.test.ts tests/majiang/web-table-v3.test.ts tests/majiang/replay-timeline.test.ts`
Expected: 全 PASS。

Run: `npm run majiang:web:acceptance`
Expected: `replayEscFocusBack`、`replayRendered`、`replayArrowSteps` 为 true。

- [ ] **Step 10: 浏览器自看一遍**（不等于人验）

Run: `npm run majiang:web:static`，打开 `http://localhost:8080/`：开局 → 打到结算 → 「查看复盘」→ ←/→ 步进 → Esc 回到按钮 → 回大厅看最近对局 → 点该条打开复盘 → 清空 → 取消 / 清空。截图存 `docs/majiang/acceptance/2026-12-18-recent-clear-replay/`。

- [ ] **Step 11: 提交（用户授权后）**

```bash
git add docs/majiang/web-ui-prototype scripts/test/majiang-webui-acceptance.js tests/majiang/web-recent-replay.test.ts docs/majiang/acceptance/2026-12-18-recent-clear-replay
git commit -m "feat(majiang-web): 复盘改为牌谱+当时桌面+本家手牌并支持步进与方向键"
git push
```

---

### Task 5: 门禁与人验登记

**Files:**
- Modify: `docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/human-verify-ledger.md`（登记表末尾）

- [ ] **Step 1: 全量门禁**

Run: `npm run test:gate`
Expected: 全绿。不绿则按 superpowers:systematic-debugging 查根因，不跳过。

- [ ] **Step 2: 登记待人验**——登记表末尾追加 3 行（Agent 只登记，不核销）：

```markdown
| 2026-12-18 | feat 最近对局/清空/复盘 | replay | F-27 F-28 | HV-UI | | 待人验 | 复盘弹窗三区布局对照 `ui/replay-hifi.html`；窄屏（≤ 760px）堆叠不裁切；截图 `docs/majiang/acceptance/2026-12-18-recent-clear-replay/` | | |
| 2026-12-18 | feat 最近对局/清空/复盘 | lobby→replay | F-09 F-27 F-28 | HV-UX | | 待人验 | ←/→ 步进、Esc 关闭后焦点回到打开按钮；清空确认焦点落「取消」 | | |
| 2026-12-18 | feat 最近对局/清空/复盘 | lobby(+result) | F-06 F-09 F-27 F-28 | HV-DATA | MJ-MAN-07 | 待人验 | 真接口连打 ≥2 局：最近对局条数/局序/本局分与结算一致；复盘每步本家手牌与当时一致、他家不露牌；清空后再开局从第 1 局计 | | |
```

- [ ] **Step 3: 提交（用户授权后）**

```bash
git add docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/human-verify-ledger.md
git commit -m "docs(majiang): 登记最近对局/清空/复盘待人验项"
git push
```

---

## 规格覆盖自查

| 规格条目 | 任务 |
|---------|------|
| §2.1 `board` / `buildReplayBoard` / 本地时间 / `selfSeatId()` | Task 1 |
| §2.2 三个纯函数 | Task 2 |
| §2.3 最近对局入列、删「进行中」、条目可点 | Task 3 |
| §2.3 清空：原地确认、焦点落取消、保留防重 id、无局置灰、toast | Task 3 |
| §2.3 复盘三区、`replayView`、默认第 1 步、←/→、Esc | Task 4 |
| §2.3 mock 正序 + 最小 board；旧数据无 board 兜底 | Task 4 |
| §3 timeline 为空 / abort 不入列 / 重复渲染去重 / 清空后从第 1 局 | Task 4（空）、Task 3（abort 走 `summary.type !== "abort"` 分支；去重靠 `sessionAppliedGameId` + `pushRecentGame`；局序取 `gamesPlayed`） |
| §4 测试与门禁、人验登记 | Task 1–5 |
