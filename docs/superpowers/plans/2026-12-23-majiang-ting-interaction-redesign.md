# 听牌交互重设计（听口条 + 出牌听提示 + 托管入口）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 用「听口条 + 托管按钮 + 出牌听角标」替换现有勾选框 / 「已听牌」角标，听口与剩余张数全部由 Session 快照下发。

**Architecture:** core 新增 `RuleEngine.getWaitingTiles` 返回能胡的牌；session 用它算 `tingWaits`（13 张态）与 `discardTingHints`（14 张出牌态），并把 `canEnableAutoHost` 改为「`tingWaits` 非空且未终局」；UI 只读快照渲染，不自算听口 / 剩余 / 向听。

**Tech Stack:** TypeScript（core / session）、原生 JS + HTML + CSS（`docs/majiang/web-ui-prototype`）、mocha + chai（`npm test`）、Playwright e2e（`scripts/test/majiang-web-e2e.js`）。

**规格：** [`docs/superpowers/specs/2026-12-22-majiang-ting-interaction-redesign-design.md`](../specs/2026-12-22-majiang-ting-interaction-redesign-design.md)

## Global Constraints

- UI 不算听口、不算剩余、不重写 core 胡牌判定（硬边界：UI 不重写 `src/*/core/`）。
- 听口前缀用「听」；「立直」「荣和」仍禁用。
- 文案逐字：听口条 `听 5条 剩3 · 8条 剩2`；出牌浮层 `打出后 听 5条 剩3 · 8条 剩2`；手牌角标 `听`；托管按钮 `托管` / `托管中 · 取消`；首次提示 `已听牌，可点托管自动胡牌`。
- 剩余张数 = 4 −（自己手牌 + 四家牌河 + 四家明副露）中该牌数量；他家暗杠不计；最小为 0。
- 试打按牌种去重，同种牌所有 `tileIndex` 共享结果；按 `fingerprint()` 缓存，同局面只算一次。
- 托管环语义不变；不做托管逐步播放、复盘时间线改动、视觉冲顶。
- 自动化通过 ≠ 视觉通过 ≠ 人工验收通过；Agent 不得自批人工验收。
- 提交说明格式 `type(scope): 中文说明`（仓库钩子校验，scope 用 `majiang` / `majiang-ui`）；本仓默认不主动提交；**用户已授权本计划每个任务完成后提交并推送**（2026-12-23）。

## 规划时实测发现（影响任务拆分）

```mermaid
graph LR
  A["新口径 canEnableAutoHost 等于 tingWaits 非空"] --> B["ting-peng-ready 与 ting-off-ready 实测真实听口为空"]
  A --> C["14 张态 tingWaits 恒为空"]
  B --> D["Task 2 先把两个夹具换成真听牌手牌"]
  C --> E["Task 3 改写依赖 14 张开托管的两条测试"]
```

| 发现 | 证据 | 处理 |
|------|------|------|
| `ting-peng-ready` / `ting-off-ready` 不是真听牌 | 手牌 `111 234万 455条 789筒 东`，`calculateShanten` 误判 0，`canHu` 枚举 34 种牌全不胡 | Task 2 换成 `111 234 567万 55条 78筒`（实测听 6筒 / 9筒，碰 5条 不胡，向听 0） |
| `tsumo-ready` / `ting-discard-ready` 为 14 张态 | 规格 §6：`tingWaits` 只在自己不需出牌时有值 | 两者 `canEnableAutoHost` 变 `false`；托管环代打 / 自摸覆盖改为测试内直接驱动 `runAutoHostLoop` |
| 被碰 / 杠的那张牌仍留在出牌者 `discardedTiles` | `Player.peng` 不从对方牌河移除 | 统计可见牌时按 `tile.id` 去重 |

## 文件结构

| 文件 | 动作 | 职责 |
|------|------|------|
| `src/majiang/core/rule-engine.ts` | 改 | 新增 `getWaitingTiles`；`isTing` 复用 |
| `src/majiang/session/table-snapshot.ts` | 改 | 新增 `TableTingWait` / `TableDiscardTingHint` 类型与快照字段 |
| `src/majiang/session/game-session.ts` | 改 | `computeTingInfo`（含剩余、试打、缓存）；`canEnableAutoHost` 新口径；两个夹具换手牌 |
| `tests/majiang/ting-waits.test.ts` | 建 | core `getWaitingTiles` + session 快照字段 |
| `tests/majiang/auto-host.test.ts` | 改 | 14 张态不可开托管；环覆盖改直驱 |
| `docs/majiang/web-ui-prototype/index.html` | 改 | 删勾选框与角标；加听口条、托管按钮、出牌浮层 |
| `docs/majiang/web-ui-prototype/view-model-adapter.js` | 改 | 透传 `tingWaits` / `discardTingHints` |
| `docs/majiang/web-ui-prototype/app.js` | 改 | `renderTingBar` / `renderDiscardTingTip` / 手牌角标 / 按钮绑定 |
| `docs/majiang/web-ui-prototype/styles.css` | 改 | 删 `.auto-host-toggle*` `.ting-badge*`；加听口条 / 角标 / 浮层样式 |
| `tests/majiang/web-table-v3.test.ts` | 改 | 重写「自动托管 Web 开关贴槽」为「听口条与托管入口」 |
| `scripts/test/majiang-web-e2e.js` + `-catalog.js` | 改 | 新增 E20 浏览器用例 |
| `tests/majiang/web-e2e-catalog.test.ts` | 改 | 目录数 19 → 20 |
| PRD `prd.md` + `ui/README.md` | 改 | 术语：允许「听」作听口文案 |

---

### Task 0: 前置——先落库规格与 §8 已修缺陷

工作区已有未提交改动：`app.js` / `styles.css` / `web-table-v3.test.ts`（规格 §8 的 `submitAutoHost` 终局弹结算修复）与规格文件本身。先单独提交，避免与本计划改动混在一起。

- [ ] **Step 1: 确认 §8 回归测试通过**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`
Expected: PASS（含「开托管后服务端打到终局，须清空选牌并弹结算」）

- [ ] **Step 2: Commit（须用户授权）**

```bash
git add docs/majiang/web-ui-prototype/app.js docs/majiang/web-ui-prototype/styles.css tests/majiang/web-table-v3.test.ts docs/superpowers/specs/2026-12-22-majiang-ting-interaction-redesign-design.md docs/superpowers/plans/2026-12-23-majiang-ting-interaction-redesign.md
git commit -m "fix(majiang-ui): 托管打到终局后弹结算并清空选牌，新增听牌交互重设计规格与计划"
git push
```

---

### Task 1: core `RuleEngine.getWaitingTiles`

**Files:**
- Modify: `src/majiang/core/rule-engine.ts:465-479`
- Test: `tests/majiang/ting-waits.test.ts`（新建）

**Interfaces:**
- Produces: `static getWaitingTiles(player: Player, ghost: GhostIdentity | null = null): Tile[]` —— 按 34 种牌去重，每种返回一张代表牌（`createFullTileSet` 中的首张），顺序同 `createFullTileSet`；`isTing(player, ghost)` 行为不变 = 结果非空。

- [ ] **Step 1: 写失败测试**

新建 `tests/majiang/ting-waits.test.ts`：

```ts
import { expect } from 'chai';
import { Player, PlayerType } from '../../src/majiang/core/player';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import { TileSet } from '../../src/majiang/core/rule-types';
import { Tile, TileType } from '../../src/majiang/core/tile';

let nextId = 6000;
const t = (type: TileType, value: number) => new Tile(type, value, nextId++);
const W = TileType.WAN;
const S = TileType.TIAO;
const P = TileType.TONG;
const F = TileType.FENG;
const GHOST_EAST = { type: F, value: 1 };

function mk(handTiles: Tile[], revealedSets: TileSet[] = []): Player {
  const p = new Player(0, '测试', PlayerType.HUMAN);
  p.handTiles = handTiles;
  p.revealedSets = revealedSets;
  return p;
}

const labels = (tiles: Tile[]) => tiles.map((x) => x.toString());

describe('RuleEngine.getWaitingTiles 听口', () => {
  it('门清多面听：111 234 567万 55条 78筒 → 听 6筒 9筒', () => {
    const p = mk([
      t(W, 1), t(W, 1), t(W, 1), t(W, 2), t(W, 3), t(W, 4),
      t(W, 5), t(W, 6), t(W, 7), t(S, 5), t(S, 5), t(P, 7), t(P, 8),
    ]);
    expect(labels(RuleEngine.getWaitingTiles(p, null))).to.deep.equal(['6筒', '9筒']);
  });

  it('单钓：111 234万 345条 789筒 东 → 只听 东风', () => {
    const p = mk([
      t(W, 1), t(W, 1), t(W, 1), t(W, 2), t(W, 3), t(W, 4),
      t(S, 3), t(S, 4), t(S, 5), t(P, 7), t(P, 8), t(P, 9), t(F, 1),
    ]);
    expect(labels(RuleEngine.getWaitingTiles(p, null))).to.deep.equal(['东风']);
  });

  it('带副露对倒：碰 9万 碰 东 + 44万 66万 567条 → 听 4万 6万', () => {
    const p = mk(
      [t(W, 4), t(W, 4), t(W, 6), t(W, 6), t(S, 5), t(S, 6), t(S, 7)],
      [
        { type: 'PENG', tiles: [t(W, 9), t(W, 9), t(W, 9)] },
        { type: 'PENG', tiles: [t(F, 1), t(F, 1), t(F, 1)] },
      ] as TileSet[]
    );
    expect(labels(RuleEngine.getWaitingTiles(p, null))).to.deep.equal(['4万', '6万']);
  });

  it('鬼代用：无鬼不听；鬼=东风时听口含 3筒', () => {
    const p = mk([
      t(W, 1), t(W, 2), t(W, 3), t(W, 4), t(W, 5), t(W, 6), t(W, 7), t(W, 8), t(W, 9),
      t(P, 1), t(P, 2), t(F, 1), t(F, 2),
    ]);
    expect(RuleEngine.getWaitingTiles(p, null)).to.have.length(0);
    expect(labels(RuleEngine.getWaitingTiles(p, GHOST_EAST))).to.include('3筒');
  });

  it('isTing 与 getWaitingTiles 非空一致（散牌不听）', () => {
    const p = mk([
      t(W, 1), t(W, 4), t(W, 7), t(S, 1), t(S, 4), t(S, 7),
      t(P, 1), t(P, 4), t(P, 7), t(F, 1), t(F, 2), t(F, 3), t(F, 4),
    ]);
    expect(RuleEngine.getWaitingTiles(p, null)).to.have.length(0);
    expect(RuleEngine.isTing(p, null)).to.equal(false);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts`
Expected: FAIL，`RuleEngine.getWaitingTiles is not a function`

- [ ] **Step 3: 最小实现**

把 `rule-engine.ts` 中 `isTing` 整段（含上方注释）替换为：

```ts
  /**
   * 听口：13 张暗牌再摸（或打入）哪些牌即可和，经 canHu 判定，故鬼可代用。
   * 向听数不认鬼，所以托管/听牌提示不能只看 calculateShanten。
   * ponytail: 每次调用枚举 34 种牌各跑一次 canHu；Session 按局面指纹缓存。
   */
  static getWaitingTiles(player: Player, ghost: GhostIdentity | null = null): Tile[] {
    const seen = new Set<string>();
    const waits: Tile[] = [];
    for (const candidate of createFullTileSet()) {
      const key = `${candidate.type}-${candidate.value}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (this.canHu(player, candidate, {}, { ghost })) waits.push(candidate);
    }
    return waits;
  }

  static isTing(player: Player, ghost: GhostIdentity | null = null): boolean {
    return this.getWaitingTiles(player, ghost).length > 0;
  }
```

- [ ] **Step 4: 跑测试确认通过，且旧听牌用例不回退**

Run: `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts tests/majiang/ting-ghost-and-discard-guard.test.ts tests/majiang/ghost-discard.test.ts tests/majiang/discard-ranker.test.ts`
Expected: 全部 PASS

- [ ] **Step 5: Commit（须用户授权）**

```bash
git add src/majiang/core/rule-engine.ts tests/majiang/ting-waits.test.ts
git commit -m "feat(majiang): 新增 RuleEngine.getWaitingTiles 返回听口牌，isTing 复用"
git push
```

---

### Task 2: 托管夹具换成真听牌手牌

**Files:**
- Modify: `src/majiang/session/game-session.ts:1139-1153`（`installTingPengReadyFixture` 手牌）
- Modify: `src/majiang/session/game-session.ts:1196-1210`（`installTingOffReadyFixture` 手牌）
- Test: `tests/majiang/ting-waits.test.ts`

**Interfaces:**
- Consumes: `RuleEngine.getWaitingTiles`（Task 1）
- Produces: `ting-peng-ready` / `ting-off-ready` 人类手牌 = `111 234 567万 55条 78筒`，真实听口 `['6筒', '9筒']`，碰 5条 不胡。

- [ ] **Step 1: 写失败测试**

在 `tests/majiang/ting-waits.test.ts` 顶部 import 区追加：

```ts
import sinon from 'sinon';
import { GameSession } from '../../src/majiang/session/game-session';
import * as input from '../../src/majiang/ui/input';
import { setAutoPlayMode } from '../../src/majiang/config/runtime-state';
```

文件末尾追加：

```ts
describe('托管夹具为真听牌', function () {
  this.timeout(60000);
  let logStub: sinon.SinonStub;
  let askStub: sinon.SinonStub;
  beforeEach(() => {
    logStub = sinon.stub(console, 'log');
    askStub = sinon.stub(input, 'askQuestion').resolves('n');
    setAutoPlayMode(false);
  });
  afterEach(() => {
    logStub.restore();
    askStub.restore();
  });

  for (const fixture of ['ting-peng-ready', 'ting-off-ready'] as const) {
    it(`${fixture}：人类 13 张手牌 canHu 真听 6筒 9筒`, () => {
      const session = GameSession.create({ mode: 'api', gameId: `tw-${fixture}`, fixture });
      session.start();
      const human = session.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN)!;
      expect(labels(RuleEngine.getWaitingTiles(human, session.game.ghostTile))).to.deep.equal([
        '6筒',
        '9筒',
      ]);
    });
  }
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts`
Expected: FAIL，实际听口为 `[]`

- [ ] **Step 3: 换手牌**

`installTingPengReadyFixture` 中 `human.handTiles = [...]` 整段替换为：

```ts
    human.handTiles = [
      new Tile(TileType.WAN, 1, 9901),
      new Tile(TileType.WAN, 1, 9902),
      new Tile(TileType.WAN, 1, 9903),
      new Tile(TileType.WAN, 2, 9904),
      new Tile(TileType.WAN, 3, 9905),
      new Tile(TileType.WAN, 4, 9906),
      new Tile(TileType.WAN, 5, 9907),
      new Tile(TileType.WAN, 6, 9908),
      new Tile(TileType.WAN, 7, 9909),
      new Tile(TileType.TIAO, 5, 9910),
      new Tile(TileType.TIAO, 5, 9911),
      new Tile(TileType.TONG, 7, 9912),
      new Tile(TileType.TONG, 8, 9913),
    ];
```

同时把该方法上方注释里的 `ponytail: brief 的 55+孤张 向听≠0；改为 455 条（仍两张 5 条）以过安装断言，不改 core。` 改为：

```ts
   * 手牌 111 234 567万 55条 78筒：真听 6筒/9筒，碰 5条 不胡。
```

`installTingOffReadyFixture` 中 `human.handTiles = [...]` 整段替换为（id 9921 起）：

```ts
    human.handTiles = [
      new Tile(TileType.WAN, 1, 9921),
      new Tile(TileType.WAN, 1, 9922),
      new Tile(TileType.WAN, 1, 9923),
      new Tile(TileType.WAN, 2, 9924),
      new Tile(TileType.WAN, 3, 9925),
      new Tile(TileType.WAN, 4, 9926),
      new Tile(TileType.WAN, 5, 9927),
      new Tile(TileType.WAN, 6, 9928),
      new Tile(TileType.WAN, 7, 9929),
      new Tile(TileType.TIAO, 5, 9930),
      new Tile(TileType.TIAO, 5, 9931),
      new Tile(TileType.TONG, 7, 9932),
      new Tile(TileType.TONG, 8, 9933),
    ];
```

两个夹具原有「向听 0」「需可碰不可胡」安装断言保留不动。

- [ ] **Step 4: 跑测试确认通过，托管用例不回退**

Run: `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts tests/majiang/auto-host.test.ts`
Expected: 全部 PASS

- [ ] **Step 5: Commit（须用户授权）**

```bash
git add src/majiang/session/game-session.ts tests/majiang/ting-waits.test.ts
git commit -m "fix(majiang): ting-peng-ready 与 ting-off-ready 夹具改为真听牌手牌"
git push
```

---

### Task 3: session 快照字段 `tingWaits` / `discardTingHints` 与 `canEnableAutoHost` 新口径

**Files:**
- Modify: `src/majiang/session/table-snapshot.ts:138-160`（接口）、`:503-505`（返回值）
- Modify: `src/majiang/session/game-session.ts:313-350`（快照出口、`computeCanEnableAutoHost`、报错文案）
- Test: `tests/majiang/ting-waits.test.ts`、`tests/majiang/auto-host.test.ts`

**Interfaces:**
- Consumes: `RuleEngine.getWaitingTiles`（Task 1）；Task 2 夹具
- Produces（`table-snapshot.ts` 导出）：

```ts
export interface TableTingWait { tile: string; remaining: number }
export interface TableDiscardTingHint { tileIndex: number; waits: TableTingWait[] }
// TableSnapshot 新增：tingWaits: TableTingWait[]; discardTingHints: TableDiscardTingHint[];
// BuildTableSnapshotOptions 新增：tingWaits?: TableTingWait[]; discardTingHints?: TableDiscardTingHint[];
```

  `tile` 为 `Tile.toString()`（如 `6筒`、`东风`），与 `selfHand` 同口径；`tileIndex` 为 `selfHand` 下标。

- [ ] **Step 1: 写失败测试（session 快照）**

`tests/majiang/ting-waits.test.ts` 末尾追加：

```ts
describe('Session 快照听口字段', function () {
  this.timeout(60000);
  let logStub: sinon.SinonStub;
  let askStub: sinon.SinonStub;
  beforeEach(() => {
    logStub = sinon.stub(console, 'log');
    askStub = sinon.stub(input, 'askQuestion').resolves('n');
    setAutoPlayMode(false);
  });
  afterEach(() => {
    logStub.restore();
    askStub.restore();
  });

  it('ting-peng-ready：13 张态 tingWaits 有值、discardTingHints 为空、canEnableAutoHost 一致', () => {
    const session = GameSession.create({ mode: 'api', gameId: 'tw-snap-peng', fixture: 'ting-peng-ready' });
    session.start();
    const snap = session.getTableSnapshot();
    expect(snap.tingWaits.map((w) => w.tile)).to.deep.equal(['6筒', '9筒']);
    for (const w of snap.tingWaits) expect(w.remaining).to.be.within(0, 4);
    expect(snap.discardTingHints).to.deep.equal([]);
    expect(snap.canEnableAutoHost).to.equal(snap.tingWaits.length > 0);
  });

  it('ting-discard-ready：14 张出牌态 discardTingHints 非空且索引合法，tingWaits 为空，不可开托管', () => {
    const session = GameSession.create({ mode: 'api', gameId: 'tw-snap-discard', fixture: 'ting-discard-ready' });
    session.start();
    const snap = session.getTableSnapshot();
    expect(snap.tingWaits).to.deep.equal([]);
    expect(snap.canEnableAutoHost).to.equal(false);
    expect(snap.discardTingHints.length).to.be.greaterThan(0);
    for (const h of snap.discardTingHints) {
      expect(h.tileIndex).to.be.within(0, snap.selfHand.length - 1);
      expect(h.waits.length).to.be.greaterThan(0);
    }
    const byTile = Object.fromEntries(
      snap.discardTingHints.map((h) => [snap.selfHand[h.tileIndex], h.waits.map((w) => w.tile)])
    );
    expect(byTile['1筒']).to.deep.equal(['东风']);
    expect(byTile['东风']).to.deep.equal(['1筒']);
  });

  it('剩余张数：手牌+牌河+明副露，被碰那张只计一次，最小为 0', () => {
    const session = GameSession.create({ mode: 'api', gameId: 'tw-remaining' });
    session.start();
    expect(session.game.ghostTile).to.equal(null);
    const players = session.game.getAllPlayers();
    const human = players.find((p) => p.type === PlayerType.HUMAN)!;
    const [other, third] = players.filter((p) => p !== human);
    for (const p of players) {
      p.discardedTiles = [];
      p.revealedSets = [];
    }
    human.handTiles = [
      t(W, 1), t(W, 1), t(W, 1), t(W, 2), t(W, 3), t(W, 4),
      t(W, 5), t(W, 6), t(W, 7), t(S, 5), t(S, 5), t(P, 7), t(P, 8),
    ];
    const claimed = t(P, 6);
    other.discardedTiles.push(t(P, 6), claimed);
    third.revealedSets = [{ type: 'PENG', tiles: [claimed, t(P, 6), t(P, 6)] } as TileSet];
    expect(session.getTableSnapshot().tingWaits).to.deep.equal([
      { tile: '6筒', remaining: 0 },
      { tile: '9筒', remaining: 4 },
    ]);
  });

  it('他家暗杠不计入剩余张数', () => {
    const session = GameSession.create({ mode: 'api', gameId: 'tw-angang' });
    session.start();
    const players = session.game.getAllPlayers();
    const human = players.find((p) => p.type === PlayerType.HUMAN)!;
    const other = players.find((p) => p !== human)!;
    for (const p of players) {
      p.discardedTiles = [];
      p.revealedSets = [];
    }
    human.handTiles = [
      t(W, 1), t(W, 1), t(W, 1), t(W, 2), t(W, 3), t(W, 4),
      t(W, 5), t(W, 6), t(W, 7), t(S, 5), t(S, 5), t(P, 7), t(P, 8),
    ];
    other.revealedSets = [
      { type: 'GANG', source: 'an', tiles: [t(P, 9), t(P, 9), t(P, 9), t(P, 9)] } as TileSet,
    ];
    const nine = session.getTableSnapshot().tingWaits.find((w) => w.tile === '9筒');
    expect(nine?.remaining).to.equal(4);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts`
Expected: FAIL，`snap.tingWaits` 为 `undefined`

- [ ] **Step 3: 快照类型与字段（`table-snapshot.ts`）**

在 `export interface BuildTableSnapshotOptions` 之前加：

```ts
export interface TableTingWait {
  tile: string;
  remaining: number;
}

export interface TableDiscardTingHint {
  /** selfHand 下标 */
  tileIndex: number;
  waits: TableTingWait[];
}
```

`TableSnapshot` 中把

```ts
  /** 向听=0 且未终局时可开（UI 灰显/隐藏依据；禁止 UI 自算向听） */
  canEnableAutoHost: boolean;
```

替换为：

```ts
  /** tingWaits 非空且未终局时可开（UI 灰显依据；禁止 UI 自算向听） */
  canEnableAutoHost: boolean;
  /** 13 张态听口与剩余张数（Session 权威；UI 只读） */
  tingWaits: TableTingWait[];
  /** 14 张出牌态：打出后能听的手牌（Session 权威；UI 只读） */
  discardTingHints: TableDiscardTingHint[];
```

`BuildTableSnapshotOptions` 中 `canEnableAutoHost?: boolean;` 下方加：

```ts
  tingWaits?: TableTingWait[];
  discardTingHints?: TableDiscardTingHint[];
```

`buildTableSnapshotFromGame` 返回对象末尾 `canEnableAutoHost: options.canEnableAutoHost ?? false,` 下方加：

```ts
    tingWaits: options.tingWaits ?? [],
    discardTingHints: options.discardTingHints ?? [],
```

- [ ] **Step 4: Session 计算（`game-session.ts`）**

import 区：`from './table-snapshot'` 的花括号内加 `TableDiscardTingHint,` 与 `TableTingWait,`。

`getTableSnapshot` 的 `defaults` 改为：

```ts
    const ting = this.computeTingInfo();
    const defaults: BuildTableSnapshotOptions = {
      gameId: this.gameId,
      selfSeatId: this.selfSeatId(),
      resultTypeHint: this.handler.getLastWinKind() ?? undefined,
      winPresentation: this.handler.getLastWinPresentation() ?? undefined,
      replay: { timeline: this.replayTimeline },
      autoHost: this.autoHost,
      canEnableAutoHost: this.computeCanEnableAutoHost(),
      tingWaits: ting.tingWaits,
      discardTingHints: ting.discardTingHints,
    };
```

把整个 `computeCanEnableAutoHost` 替换为下面三段（字段 `tingCache` 放在类的其他 private 字段旁）：

```ts
  private tingCache: {
    key: string;
    tingWaits: TableTingWait[];
    discardTingHints: TableDiscardTingHint[];
  } | null = null;

  private computeCanEnableAutoHost(): boolean {
    return this.computeTingInfo().tingWaits.length > 0;
  }

  /** 听口与出牌听提示；只调 core getWaitingTiles，不改胡牌公式。按局面指纹缓存。 */
  private computeTingInfo(): { tingWaits: TableTingWait[]; discardTingHints: TableDiscardTingHint[] } {
    const empty = { tingWaits: [], discardTingHints: [] };
    if (this.game.state === GameState.ENDED) return empty;
    // auto 模式无人类：不算听口（避免 getHumanPlayer 抛错打断快照出口）
    const human = this.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN);
    if (!human) return empty;
    const key = this.fingerprint();
    if (this.tingCache?.key === key) return this.tingCache;

    const ghost = this.game.ghostTile;
    const visible = this.visibleTileCounts(human);
    const toWaits = (p: Player): TableTingWait[] =>
      RuleEngine.getWaitingTiles(p, ghost).map((w) => {
        const tile = w.toString();
        return { tile, remaining: Math.max(0, 4 - (visible.get(tile) ?? 0)) };
      });

    let tingWaits: TableTingWait[] = [];
    const discardTingHints: TableDiscardTingHint[] = [];
    if (!human.needsToDiscard()) {
      tingWaits = toWaits(human);
    } else if (this.game.getCurrentPlayer()?.id === human.id) {
      const indicesByTile = new Map<string, number[]>();
      human.handTiles.forEach((tile, i) => {
        const k = tile.toString();
        indicesByTile.set(k, [...(indicesByTile.get(k) ?? []), i]);
      });
      for (const indices of indicesByTile.values()) {
        const probe = new Player(human.id, 'probe', PlayerType.AI);
        probe.handTiles = human.handTiles.filter((_, i) => i !== indices[0]);
        probe.revealedSets = human.revealedSets;
        const waits = toWaits(probe);
        if (waits.length === 0) continue;
        for (const tileIndex of indices) discardTingHints.push({ tileIndex, waits });
      }
      discardTingHints.sort((a, b) => a.tileIndex - b.tileIndex);
    }
    this.tingCache = { key, tingWaits, discardTingHints };
    return this.tingCache;
  }

  /** 自己手牌 + 四家牌河 + 四家副露（他家暗杠为牌背不计）；被碰/杠的牌仍在出牌者牌河，按 id 去重 */
  private visibleTileCounts(human: Player): Map<string, number> {
    const seenIds = new Set<number>();
    const counts = new Map<string, number>();
    const add = (tile: Tile) => {
      if (seenIds.has(tile.id)) return;
      seenIds.add(tile.id);
      const k = tile.toString();
      counts.set(k, (counts.get(k) ?? 0) + 1);
    };
    human.handTiles.forEach(add);
    for (const p of this.game.getAllPlayers()) {
      (p.discardedTiles || []).forEach(add);
      for (const set of p.revealedSets || []) {
        if (set.source === 'an' && p !== human) continue;
        set.tiles.forEach(add);
      }
    }
    return counts;
  }
```

`applyAutoHostMeta` 中报错文案改为：

```ts
        throw new SessionActionError('auto_host requires ting waits and not ended');
```

- [ ] **Step 5: 跑新测试确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts`
Expected: 全部 PASS

- [ ] **Step 6: 跑托管测试，确认两条 14 张态用例按预期失败**

Run: `npx mocha -r ts-node/register tests/majiang/auto-host.test.ts`
Expected: 恰好这 4 条 FAIL——「tsumo-ready：可开托管…」「已听时可开关」「tsumo-ready：开托管后无需人手 hu」「ting-discard-ready：开托管后无需人手 discard」（`canEnableAutoHost` 期望 true 实为 false，或 `auto_host` 抛 400）。若有其他用例失败，先停下排查，不要改断言。

- [ ] **Step 7: 改写 `auto-host.test.ts` 中依赖 14 张开托管的用例**

`'tsumo-ready：可开托管；未开时能胡不自动终局'` 改为：

```ts
  it('tsumo-ready：14 张态不可开托管（先胡或出牌）；未开时能胡不自动终局', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-no-auto-hu',
      fixture: 'tsumo-ready',
    });
    session.start();
    const before = session.getTableSnapshot();
    expect(before.canEnableAutoHost).to.equal(false);
    expect(before.tingWaits).to.deep.equal([]);
    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(true);
    expect(before.phase).to.equal('player_turn');
    expect(session.getState()).to.not.equal(GameState.ENDED);
  });
```

`'已听时可开关：enabled true → autoHost true；再 false → 关闭'` 的夹具由 `'tsumo-ready'` 改为 `'ting-off-ready'`，并删掉其中两行「Task 2 阶段 / Task 3 已合并」过时注释。

`'tsumo-ready：开托管后无需人手 hu，对局进入 ended'` 改为（托管环自摸覆盖保留，入口校验绕过）：

```ts
  it('托管环：14 张能自摸时代胡至 ended（直驱环，入口已不允许 14 张开托管）', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-auto-tsumo',
      fixture: 'tsumo-ready',
    });
    session.start();
    const s = session as unknown as { autoHost: boolean; runAutoHostLoop(): Promise<void> };
    s.autoHost = true;
    await s.runAutoHostLoop();
    expect(session.getState()).to.equal(GameState.ENDED);
  });
```

`'ting-discard-ready：开托管后无需人手 discard，推进至 ended（流局或胡）'` 改为：

```ts
  it('ting-discard-ready：14 张态不可开托管；直驱托管环可代打至 ended', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-ting-discard',
      fixture: 'ting-discard-ready',
    });
    session.start();
    const before = session.getTableSnapshot();
    expect(before.canEnableAutoHost).to.equal(false);
    expect(before.discardTingHints.length).to.be.greaterThan(0);
    expect(before.availableActions.some((a) => a.id === 'discard' && a.available)).to.equal(true);
    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(false);

    const s = session as unknown as { autoHost: boolean; runAutoHostLoop(): Promise<void> };
    s.autoHost = true;
    await s.runAutoHostLoop();
    expect(session.getState()).to.equal(GameState.ENDED);
  });
```

`'向听不为 0 时 enabled:true → SessionActionError 400…'` 标题改为 `'不听时 enabled:true → SessionActionError 400，autoHost 仍为 false'`（断言不变）。

- [ ] **Step 8: 跑 session 相关全集**

Run: `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts tests/majiang/auto-host.test.ts tests/majiang/rob-kong-session.test.ts`
Expected: 全部 PASS

- [ ] **Step 9: Commit（须用户授权）**

```bash
git add src/majiang/session/table-snapshot.ts src/majiang/session/game-session.ts tests/majiang/ting-waits.test.ts tests/majiang/auto-host.test.ts
git commit -m "feat(majiang): 快照下发听口 tingWaits 与出牌听提示 discardTingHints，可开托管改为听口非空"
git push
```

---

### Task 4: UI 听口条 + 托管按钮，删除旧勾选框与「已听牌」角标

**Files:**
- Modify: `docs/majiang/web-ui-prototype/index.html:300-314`
- Modify: `docs/majiang/web-ui-prototype/view-model-adapter.js:121-122`
- Modify: `docs/majiang/web-ui-prototype/app.js:1065-1122`（`renderAutoHostToggle` / `bindAutoHostToggle` / `submitAutoHost`）、`:1740`（`rerender`）、`:2045`（`bindEvents`）
- Modify: `docs/majiang/web-ui-prototype/styles.css:2609-2644`
- Test: `tests/majiang/web-table-v3.test.ts:350-383`

**Interfaces:**
- Consumes: 快照 `tingWaits` / `canEnableAutoHost` / `autoHost`（Task 3）
- Produces（Task 5 复用）：`app.js` 中 `function appendTingWaits(container, waits)` —— 往 `container` 追加 `<span class="ting-wait">6筒 剩4</span>`，项间插入文本 ` · `，`remaining === 0` 加 `is-exhausted`；全部用 `textContent`，不拼 HTML。

- [ ] **Step 1: 写失败测试**

`tests/majiang/web-table-v3.test.ts` 中把整个 `describe('自动托管 Web 开关贴槽', …)` 替换为：

```ts
describe('听口条与托管入口', () => {
  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
  const html = fs.readFileSync(path.join(protoRoot, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(protoRoot, 'styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');
  const adapter = fs.readFileSync(path.join(protoRoot, 'view-model-adapter.js'), 'utf8');

  it('删除旧勾选框与已听牌角标；听口条末尾为托管按钮', () => {
    expect(html).to.not.match(/id="autoHostToggle"/);
    expect(html).to.not.match(/id="tingBadge"/);
    expect(html).to.match(/id="tingBar"[\s\S]*?id="tingWaits"[\s\S]*?id="autoHostBtn"/);
    expect(html).to.not.match(/立直/);
  });

  it('适配层透传听口字段；app.js 只读快照，不自算听口', () => {
    expect(adapter).to.match(/tingWaits/);
    expect(js).to.match(/model\.tingWaits/);
    expect(js).to.match(/托管中 · 取消/);
    expect(js).to.match(/剩\$\{/);
    expect(js).to.not.match(/getWaitingTiles|calculateShanten|canHu/);
  });

  it('app.js：托管中禁止手牌出牌点击', () => {
    expect(js).to.match(/canEnableAutoHost/);
    expect(js).to.match(/autoHost[\s\S]{0,200}return/);
  });

  it('app.js：开托管后服务端打到终局，须清空选牌并弹结算（否则卡死在终局桌面）', () => {
    const body = js.match(/async function submitAutoHost[\s\S]*?\n}\n/)?.[0] || '';
    expect(body, '须能截取 submitAutoHost').to.not.equal('');
    expect(body).to.match(/selectedTileIndex\s*=\s*null/);
    expect(body).to.match(/openResult[\s\S]{0,120}resultModal/);
    expect(body).to.not.match(/autoHostToggle/);
  });

  it('首次听牌提示一次：终局 / 加载中 / 托管中不提示', () => {
    const body = js.match(/function renderTingBar[\s\S]*?\n}\n/)?.[0] || '';
    expect(body, '须能截取 renderTingBar').to.not.equal('');
    expect(body).to.match(/已听牌，可点托管自动胡牌/);
    expect(body).to.match(/lastTingHint/);
    expect(body).to.match(/ended/);
    expect(body).to.match(/table_loading/);
  });

  it('样式：剩 0 灰显、托管态换色；旧角标样式已删', () => {
    expect(css).to.match(/\.ting-wait\.is-exhausted/);
    expect(css).to.match(/\.ting-bar\.is-hosting/);
    expect(css).to.not.match(/\.ting-badge/);
    expect(css).to.not.match(/\.auto-host-toggle/);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`
Expected: FAIL（仍有 `autoHostToggle`、无 `tingBar`）

- [ ] **Step 3: `index.html`**

`hand-head` 中删除整个 `<label class="auto-host-toggle" …>…</label>` 与 `<span id="tingBadge" …>已听牌</span>`，结果为：

```html
          <div class="hand-head">
            <span>你的手牌</span>
            <span id="actionReason" class="action-reason"></span>
          </div>
          <div id="tingBar" class="ting-bar hidden">
            <span id="tingWaits" class="ting-bar__waits" role="status" aria-live="polite"></span>
            <button id="autoHostBtn" type="button" class="ting-bar__host">托管</button>
          </div>
```

- [ ] **Step 4: `view-model-adapter.js`**

`canEnableAutoHost: Boolean(source.canEnableAutoHost),` 下方加：

```js
      tingWaits: Array.isArray(source.tingWaits) ? source.tingWaits : [],
      discardTingHints: Array.isArray(source.discardTingHints) ? source.discardTingHints : [],
```

- [ ] **Step 5: `app.js`**

把 `renderAutoHostToggle` 与 `bindAutoHostToggle` 两个函数整体替换为：

```js
function appendTingWaits(container, waits) {
  waits.forEach((w, i) => {
    if (i > 0) container.appendChild(document.createTextNode(" · "));
    const item = document.createElement("span");
    item.className = w.remaining === 0 ? "ting-wait is-exhausted" : "ting-wait";
    item.textContent = `${w.tile} 剩${w.remaining}`;
    container.appendChild(item);
  });
}

function renderTingBar(model) {
  const bar = document.getElementById("tingBar");
  const waitsEl = document.getElementById("tingWaits");
  const btn = document.getElementById("autoHostBtn");
  if (!bar || !waitsEl || !btn) return;
  const waits = model.tingWaits || [];
  const hosting = Boolean(model.autoHost);
  const hasWaits = waits.length > 0;
  // 托管中即使听口为空也要留着「取消」入口
  bar.classList.toggle("hidden", !hasWaits && !hosting);
  bar.classList.toggle("is-hosting", hosting);
  waitsEl.textContent = hasWaits ? "听 " : "";
  appendTingWaits(waitsEl, waits);
  btn.textContent = hosting ? "托管中 · 取消" : "托管";
  btn.disabled = appState.submitting || (!hosting && !model.canEnableAutoHost);
  btn.setAttribute("aria-pressed", hosting ? "true" : "false");
  // 只在「刚进入听牌」时提示一次（听口来自快照，UI 不算向听）
  const quiet = model.phase === "ended" || appState.phase === "table_loading" || hosting;
  if (hasWaits && !appState.lastTingHint && !quiet) showToast("已听牌，可点托管自动胡牌");
  appState.lastTingHint = hasWaits;
}

function bindAutoHostBtn() {
  const btn = document.getElementById("autoHostBtn");
  if (!btn || btn.dataset.bound === "1") return;
  btn.dataset.bound = "1";
  btn.addEventListener("click", () => {
    submitAutoHost(!(appState.tableSnapshot && appState.tableSnapshot.autoHost));
  });
}
```

`submitAutoHost` 失败分支删除下面三行（按钮由快照重渲染，无需手动回滚）：

```js
      // 恢复 checkbox
      const el = document.getElementById("autoHostToggle");
      if (el) el.checked = Boolean(appState.tableSnapshot && appState.tableSnapshot.autoHost);
```

`rerender()` 中 `renderAutoHostToggle(model);` 改为 `renderTingBar(model);`；`bindEvents()` 中 `bindAutoHostToggle();` 改为 `bindAutoHostBtn();`。

- [ ] **Step 6: `styles.css`**

删除 `.auto-host-toggle {` 到 `.ting-badge.hidden { display: none; }`（含 `@keyframes ting-hint-pulse` 与其 `prefers-reduced-motion` 块）整段，原位置替换为：

```css
.ting-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  width: fit-content;
  margin: 0 auto 6px;
  padding: 3px 4px 3px 14px;
  border-radius: 999px;
  font-size: 0.9rem;
  color: #ffe6b0;
  background: rgba(20, 14, 6, 0.62);
  box-shadow: 0 0 0 1px rgba(232, 180, 76, 0.55);
}
.ting-bar.hidden { display: none; }
.ting-wait.is-exhausted {
  opacity: 0.4;
  text-decoration: line-through;
}
.ting-bar__host {
  padding: 3px 14px;
  border: none;
  border-radius: 999px;
  font-weight: 700;
  color: #1d1408;
  background: linear-gradient(180deg, #ffd978, #e8b44c);
  cursor: pointer;
}
.ting-bar__host:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.ting-bar.is-hosting {
  background: rgba(30, 72, 112, 0.78);
  box-shadow: 0 0 0 1px rgba(120, 190, 255, 0.8);
}
.ting-bar.is-hosting .ting-bar__host {
  color: #eaf4ff;
  background: rgba(120, 190, 255, 0.28);
  box-shadow: 0 0 0 1px rgba(120, 190, 255, 0.8);
}
```

- [ ] **Step 7: 跑测试确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts tests/majiang/auto-host.test.ts`
Expected: 全部 PASS

- [ ] **Step 8: Commit（须用户授权）**

```bash
git add docs/majiang/web-ui-prototype/index.html docs/majiang/web-ui-prototype/view-model-adapter.js docs/majiang/web-ui-prototype/app.js docs/majiang/web-ui-prototype/styles.css tests/majiang/web-table-v3.test.ts
git commit -m "feat(majiang-ui): 手牌上方听口条与托管按钮，移除托管勾选框与已听牌角标"
git push
```

---

### Task 5: 出牌听角标 + 「打出后 听 …」浮层

**Files:**
- Modify: `docs/majiang/web-ui-prototype/index.html`（`tingBar` 之后）
- Modify: `docs/majiang/web-ui-prototype/app.js`（`renderHand`、新增 `renderDiscardTingTip`、`rerender`）
- Modify: `docs/majiang/web-ui-prototype/styles.css`（Task 4 新增样式之后）
- Test: `tests/majiang/web-table-v3.test.ts`（「听口条与托管入口」describe 内追加）

**Interfaces:**
- Consumes: 快照 `discardTingHints`（Task 3）；`appendTingWaits`（Task 4）；`appState.selectedTileIndex`（现有）

- [ ] **Step 1: 写失败测试**

在「听口条与托管入口」describe 内追加：

```ts
  it('14 张出牌态：带听角标，选中浮出「打出后 听 …」', () => {
    expect(html).to.match(/id="discardTingTip"/);
    expect(js).to.match(/discardTingHints/);
    expect(js).to.match(/tile-ting-mark/);
    expect(js).to.match(/打出后 听 /);
    const body = js.match(/function renderDiscardTingTip[\s\S]*?\n}\n/)?.[0] || '';
    expect(body, '须能截取 renderDiscardTingTip').to.match(/selectedTileIndex/);
    expect(body).to.match(/appendTingWaits/);
    expect(css).to.match(/\.tile-ting-mark/);
    expect(css).to.match(/\.discard-ting-tip/);
  });
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`
Expected: FAIL（无 `discardTingTip`）

- [ ] **Step 3: `index.html`**

在 Task 4 加的 `tingBar` 闭合 `</div>` 之后加：

```html
          <p id="discardTingTip" class="discard-ting-tip hidden" role="status" aria-live="polite"></p>
```

- [ ] **Step 4: `app.js`**

`renderHand` 中 `const huReady = …;` 下方加：

```js
  const tingHintIndexes = new Set((model.discardTingHints || []).map((h) => h.tileIndex));
```

同函数里把

```js
    applyTileVisual(btn, tile, { assetClassName: "tile-asset tile-asset--hand" });
    const ghostMark = isGhostHandTile(tile, model) ? "，鬼" : "";
    btn.setAttribute("aria-label", `手牌 ${tile}${ghostMark}${appState.selectedTileIndex === idx ? "，已选中" : ""}`);
```

替换为：

```js
    applyTileVisual(btn, tile, { assetClassName: "tile-asset tile-asset--hand" });
    const tingHint = tingHintIndexes.has(idx);
    if (tingHint) {
      btn.classList.add("tile--ting-hint");
      const mark = document.createElement("span");
      mark.className = "tile-ting-mark";
      mark.textContent = "听";
      mark.setAttribute("aria-hidden", "true");
      btn.appendChild(mark);
    }
    const ghostMark = isGhostHandTile(tile, model) ? "，鬼" : "";
    const tingMark = tingHint ? "，打出可听" : "";
    btn.setAttribute("aria-label", `手牌 ${tile}${ghostMark}${tingMark}${appState.selectedTileIndex === idx ? "，已选中" : ""}`);
```

在 `renderTingBar` 之后新增：

```js
function renderDiscardTingTip(model) {
  const tip = document.getElementById("discardTingTip");
  if (!tip) return;
  const hint = (model.discardTingHints || []).find((h) => h.tileIndex === appState.selectedTileIndex);
  tip.classList.toggle("hidden", !hint);
  tip.textContent = hint ? "打出后 听 " : "";
  if (hint) appendTingWaits(tip, hint.waits);
}
```

`rerender()` 中 `renderTingBar(model);` 下方加 `renderDiscardTingTip(model);`。

- [ ] **Step 5: `styles.css`**

在 Task 4 新增的 `.ting-bar.is-hosting .ting-bar__host { … }` 之后加（角标放左上，避开鬼牌右上「鬼」角标）：

```css
.discard-ting-tip {
  width: fit-content;
  margin: 0 auto 6px;
  padding: 2px 12px;
  border-radius: 999px;
  font-size: 0.85rem;
  color: #ffe6b0;
  background: rgba(20, 14, 6, 0.55);
}
.discard-ting-tip.hidden { display: none; }
.hand-tiles .tile .tile-ting-mark {
  position: absolute;
  top: 2px;
  left: 2px;
  padding: 0 5px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  line-height: 16px;
  color: #1d1408;
  background: linear-gradient(180deg, #ffd978, #e8b44c);
  pointer-events: none;
  z-index: 2;
}
```

- [ ] **Step 6: 跑测试确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`
Expected: 全部 PASS

- [ ] **Step 7: Commit（须用户授权）**

```bash
git add docs/majiang/web-ui-prototype/index.html docs/majiang/web-ui-prototype/app.js docs/majiang/web-ui-prototype/styles.css tests/majiang/web-table-v3.test.ts
git commit -m "feat(majiang-ui): 14 张出牌态听角标与打出后听口浮层"
git push
```

---

### Task 6: 浏览器 e2e E20「听口条与托管终局」

**Files:**
- Modify: `scripts/test/majiang-web-e2e-catalog.js`（`CASES` 末尾）
- Modify: `scripts/test/majiang-web-e2e.js`（新增断言函数 + runner 映射）
- Test: `tests/majiang/web-e2e-catalog.test.ts`

**Interfaces:**
- Consumes: DOM `#tingBar` / `#autoHostBtn` / `#handTiles .tile-ting-mark` / `.tile--ting-hint` / `#discardTingTip` / `#resultModal`（Task 4、5）；现有 `withBrowser` / `withApiServer` / `window.__majiangE2e.getPhase()` / `isSubmitting()`

- [ ] **Step 1: 改目录测试（先失败）**

`tests/majiang/web-e2e-catalog.test.ts`：标题 `'E01–E19 齐全且 id 唯一'` 改为 `'E01–E20 齐全且 id 唯一'`，`length: 19` 改为 `length: 20`；`expect(full).to.have.length(19);` 改为 `20`；在第三个 `it` 末尾加：

```ts
    expect(byId.E20.runner).to.equal('tingBarAutoHost');
    expect(byId.E20.tier).to.equal('full');
```

Run: `npx mocha -r ts-node/register tests/majiang/web-e2e-catalog.test.ts`
Expected: FAIL（只有 19 条）

- [ ] **Step 2: 目录加 E20**

`majiang-web-e2e-catalog.js` 的 `CASES` 数组 E19 之后加：

```js
  {
    id: 'E20',
    title: '听口条与托管终局',
    tier: 'full',
    runner: 'tingBarAutoHost',
    fixture: 'hu-ready',
  },
```

Run: `npx mocha -r ts-node/register tests/majiang/web-e2e-catalog.test.ts`
Expected: PASS

- [ ] **Step 3: 写 runner**

`majiang-web-e2e.js` 中 `assertTsumoReadyViaUi` 之后新增：

```js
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
    return { markCount, tip, barText, ended: true };
  });
}
```

runner 映射对象中 `replayAndRecent: …` 之后加：

```js
    tingBarAutoHost: () => withApiServer((base) => assertTingBarAutoHostViaUi(base)),
```

- [ ] **Step 4: 跑浏览器 e2e**

Run: `npm run majiang:web:e2e:full`
Expected: E20 PASS，E01–E19 结果与改动前一致（E17 仍 defer）

- [ ] **Step 5: Commit（须用户授权）**

```bash
git add scripts/test/majiang-web-e2e-catalog.js scripts/test/majiang-web-e2e.js tests/majiang/web-e2e-catalog.test.ts
git commit -m "test(majiang): 新增 E20 听口条、出牌听角标与托管终局弹结算浏览器用例"
git push
```

---

### Task 7: PRD 术语同步 + 全量回归 + 人工验收交接

**Files:**
- Modify: `docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/prd.md:40`
- Modify: `docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/ui/README.md:19`
- Modify: `docs/superpowers/specs/2026-12-22-majiang-ting-interaction-redesign-design.md:3`（状态行）

- [ ] **Step 1: PRD 术语**

`prd.md` 第 40 行改为：

```markdown
| 日式术语抢主文案 | 胡/碰/杠/吃/过/抢杠胡；听口文案允许用「听」（如「听 5条 剩3」）；无荣和/立直主文案 |
```

`ui/README.md` 第 19 行改为：

```markdown
6. 术语广东化：胡/碰/杠/吃/过/抢杠胡；听口文案允许用「听」；无荣和/立直主文案。
```

规格状态行改为：

```markdown
> **状态**：设计已人批；实施计划见 [2026-12-23 计划](../plans/2026-12-23-majiang-ting-interaction-redesign.md)
```

- [ ] **Step 2: 全量单测**

Run: `npm test`
Expected: 0 failing

- [ ] **Step 3: Web 回归（含视觉金标）**

Run: `npm run regression:web`
Expected: e2e full 全绿；visual 金标若因手牌区新增元素超阈值——金标准备态是「可胡响应」示例数据（不含 `tingWaits`），听口条应隐藏，**预期不变**。若确实变化，停下报告差异图，不要擅自 `MAJIANG_VISUAL_UPDATE=1` 重写金标。

- [ ] **Step 4: 人工验收清单（交给用户，Agent 不自批）**

| 项 | 怎么看 | 通过标准 |
|----|--------|----------|
| 听口条 | `?fixture=ting-peng-ready` 开局 | 手牌上方「听 6筒 剩N · 9筒 剩N」+ 末尾「托管」，位置与字号像正式产品 |
| 剩 0 灰显 | 局中某听口被看光 | 该项灰色加删除线 |
| 出牌角标 | `?fixture=ting-discard-ready` | 1筒、东风 左上有「听」；选中东风浮出「打出后 听 1筒 剩N」 |
| 托管态 | `?fixture=ting-off-ready` 点托管 | 整条变蓝，按钮「托管中 · 取消」，手牌不可点；点取消恢复 |
| 托管终局 | `?fixture=hu-ready` 点托管 | 直接弹结算，无残留「已选」 |
| 提示时机 | 上述各局 | 只在首次进入听牌时一次「已听牌，可点托管自动胡牌」；终局、托管中不弹 |

- [ ] **Step 5: Commit（须用户授权）**

```bash
git add docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/prd.md docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/ui/README.md docs/superpowers/specs/2026-12-22-majiang-ting-interaction-redesign-design.md
git commit -m "docs(majiang): PRD 术语允许听口用「听」，规格状态指向实施计划"
git push
```

---

## 规格覆盖自检

| 规格条目 | 任务 |
|----------|------|
| §2 听口条常驻、剩 0 灰显、实时更新 | Task 3（数据）、Task 4（渲染，每次 `rerender` 读快照） |
| §2 出牌听提示（角标 + 浮层） | Task 3、Task 5 |
| §2 托管入口、托管色、「托管中 · 取消」 | Task 4 |
| §2 文案统一、删勾选框与角标 | Task 4 |
| §2 提示时机 | Task 4 `renderTingBar` |
| §2 口径一致 可开托管 ⇔ 听口非空 | Task 3 `computeCanEnableAutoHost` |
| §2 分层 UI 不自算 | Task 4 测试断言 app.js 不含 `getWaitingTiles/calculateShanten/canHu` |
| §3.3 终局立即弹结算并清选牌 | Task 0（§8 已修）+ Task 4 回归断言 |
| §4 PRD 同步 | Task 7 |
| §5 core `getWaitingTiles`、`isTing` 复用 | Task 1 |
| §6 三个快照字段、剩余公式、试打去重、指纹缓存 | Task 3 |
| §7 core / session / web 单测 / 浏览器 / 人工 | Task 1、2、3、4、5、6、7 |
