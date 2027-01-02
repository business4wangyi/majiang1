# 麻将不完全信息蒙特卡洛搜索（`p1_mc`）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 做成可开关的测试档 `p1_mc`：在看不见别人手牌和真实牌山的前提下，把每个合法动作模拟到局终，选自己平均净得分最高的一手；网页能试打；正式评测 1 家新算法对 3 家上一代；未过线不改大厅默认。

**Architecture:** 核心规则层只加快照与恢复，不改胡、吃、碰、杠、结算判定。策略层新建 `p1-mc-*` 模块：只从公开信息补全暗牌，复用现有 `GameEventHandler` 把一局打完。模拟陪练固定上一代 `p1_enhanced`。超时、补牌矛盾、模拟抛错一律回退上一代当场选择。评测复用现有复式对局与 `judgeNetScore`。

**Tech Stack:** TypeScript、Mocha + Chai（`npm test`）、ts-node 评测（`scripts/training/majiang/selfplay/`）、现有 Web 原型大厅档位。

设计文档：`docs/superpowers/specs/2026-12-28-majiang-p1-mc-search-design.md`

术语：蒙特卡洛搜索（Monte Carlo，对看不见的牌多次随机补全后模拟到局终再取平均）；公开信息（自己手牌、弃牌、副露、鬼牌、余牌数、各家手牌张数）；测试档（可选手动试用，不是大厅默认）。

```mermaid
flowchart TB
  subgraph CORE["核心规则层"]
    Snap["快照与恢复 不改判定"]
  end
  subgraph MC["策略层 p1_mc"]
    View["抽出公开信息"]
    Fill["随机补全暗牌"]
    Cand["列出合法候选"]
    Roll["上一代打到局终"]
    Pick["平均净得分最高"]
    Fall["超时或失败回退"]
  end
  subgraph RUN["对局"]
    Eval["1 家新算法 对 3 家上一代"]
    Web["网页可选试打"]
  end
  View --> Fill --> Cand --> Roll --> Pick
  Pick --> Fall
  Snap --> Roll
  Fall --> Eval
  Fall --> Web
```

## Global Constraints

- 大厅默认仍是 `p1_enhanced` + `DEFAULT_P1_PARAMS`。`DEFAULT_AI_PROFILE` 保持 `'p1_enhanced'`。
- 上一代参数不动。不改 `discard-ranker.ts`、`call-evaluator.ts`、`defense-mode.ts`、`p1-math-kernel-ev.ts` 的默认路径。
- 核心规则层只允许增加快照和恢复；禁止改胡、吃、碰、杠、胜负、结算公式。
- 搜索只用公开信息：自己手牌、全场弃牌、副露、鬼牌、指示牌、牌墙剩余张数、各家手牌张数。禁止读别人手牌内容和真实牌山顺序。
- 自摸能胡就胡、抢杠能抢就抢，不纳入搜索。
- 模拟中四家都用上一代 `p1` + `DEFAULT_P1_PARAMS`，禁止在模拟里再次搜索。
- 宁可变回上一代，也不能卡死或乱出牌。合法动作为空时走现有出牌或过牌保底。
- 本期不做：军师人话理由、把 `p1_mc` 写成大厅默认、神经网络、启用 `src/majiang/strategy/ai-alphazero/`、继续微调上一代启发式当主路线。
- 网页选 `p1_mc` 时：对手可暂用新档只为看思考快不快；军师理由仍按 `p1_enhanced` 生成。棋力结论只认评测桌「1 家 `p1_mc` 对 3 家上一代」。
- 主指标：新算法每局净得分；按种子分簇的 95% 下限必须大于 0，判定沿用 `judgeNetScore` 的 `promote-candidate`。
- 样本：种子 1~2500，每个种子 4 个座位，无鬼、鬼牌分开，各 1 万局。
- 速度：网页单步思考目标约 2 秒内（现在出牌等待大约 0.8 到 2 秒）。具体模拟次数实现后用实测标定。
- 单测命令沿用本仓既有写法（`npx mocha -r ts-node/register` 会失败）：
  `node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('<file>')); m.run(f=>process.exitCode=f?1:0)"`
- 全量：`npm test` / `npm run test:unit`。
- 不提交，除非用户明确授权；提交说明用中文，提交后必须 `git push`。
- 评测正式 1 万局耗时长，同时最多跑 2 组（无鬼与鬼牌可排队，不要并行开很多进程把机器打满）。`silenceForBatch` 禁止在 mocha 里调用。

## File Structure

| 文件 | 动作 | 职责 |
|---|---|---|
| `src/majiang/core/tile-manager.ts` | 修改 | 牌山快照与恢复；可装入补全后的剩余牌，不改摸牌规则 |
| `src/majiang/core/game.ts` | 修改 | 整局快照与恢复；不改 `getAvailableActions` 判定 |
| `src/majiang/strategy/mc/p1-mc-config.ts` | 新建 | `worlds`、`timeLimitMs`、搜索随机种子入口 |
| `src/majiang/strategy/mc/p1-mc-public-view.ts` | 新建 | 从当前局抽出公开信息；对手只留手牌张数 |
| `src/majiang/strategy/mc/p1-mc-determinize.ts` | 新建 | 按公开张数补全三家手牌和牌山 |
| `src/majiang/strategy/mc/p1-mc-candidates.ts` | 新建 | 出牌按牌种去重；吃碰杠胡过的候选表 |
| `src/majiang/strategy/mc/p1-mc-rollout.ts` | 新建 | 装入补全局、执行候选、上一代打到局终、读净得分 |
| `src/majiang/strategy/mc/p1-mc-search.ts` | 新建 | 多局面平均分、并列跟上一代、超时回退 |
| `src/majiang/strategy/agents/ai-player.ts` | 修改 | `p1_mc` 走搜索；失败走现版 `p1` |
| `src/majiang/ui/game-event-handler.ts` | 修改 | 决策前把当前局交给 `p1_mc`；自摸和抢杠路径不动 |
| `src/majiang/strategy/heuristics/ai-profiles.ts` | 修改 | 增加可选档 `p1_mc`，默认档不变 |
| `src/majiang/session/game-session.ts` | 修改 | 按档位设置策略；军师在 `p1_mc` 时仍用上一代 |
| `src/majiang/strategy/heuristics/index.ts` | 修改 | 导出搜索公开类型（若测试需要） |
| `docs/majiang/web-ui-prototype/{index.html,app.js,ui-copy.js,view-model-adapter.js,api-bridge.js}` | 修改 | 大厅增加试打档，默认仍选「新 AI」 |
| `scripts/training/majiang/selfplay/harness.ts` | 修改 | `PlayerSpec` 允许 `p1_mc` |
| `scripts/training/majiang/selfplay/eval-comprehensive.ts` | 修改 | `--challenger p1_mc` |
| `tests/majiang/p1-mc-snapshot.test.ts` | 新建 | 快照恢复后局面与牌山一致 |
| `tests/majiang/p1-mc-public-view.test.ts` | 新建 | 不偷看暗牌、不用真实牌山顺序 |
| `tests/majiang/p1-mc-determinize.test.ts` | 新建 | 补全张数一致；矛盾则丢弃 |
| `tests/majiang/p1-mc-candidates.test.ts` | 新建 | 去重与例外（自摸、抢杠不进搜索） |
| `tests/majiang/p1-mc-search.test.ts` | 新建 | 超时回退、并列跟上一代、模拟不重入搜索 |
| `tests/majiang/ai-profiles.test.ts` | 修改 | 档位表增加 `p1_mc`，默认仍是 `p1_enhanced` |
| `tests/majiang/integration/api-ai-assist.test.ts` | 修改 | `p1_mc` 可开局；军师仍走上一代口径 |
| `docs/superpowers/specs/2026-12-28-majiang-p1-mc-search-design.md` | 修改 | 评测跑完后补记结果 |

不改：胡牌判定文件、`score-calculator.ts`、`ai-advisor.ts` 的理由生成主路径（只改会话传入的军师档位）、AlphaZero 目录。

任务依赖：

```mermaid
flowchart LR
  T1["Task1 快照"] --> T2["Task2 公开信息"]
  T2 --> T3["Task3 补全暗牌"]
  T3 --> T4["Task4 候选"]
  T1 --> T5["Task5 模拟到局终"]
  T4 --> T5
  T5 --> T6["Task6 搜索与回退"]
  T6 --> T7["Task7 接入出牌鸣牌"]
  T7 --> T8["Task8 档位与军师"]
  T8 --> T9["Task9 评测脚本"]
  T8 --> T10["Task10 网页试打"]
  T9 --> T11["Task11 冒烟与标定"]
  T10 --> T11
  T11 --> T12["Task12 一万局正式对比"]
```

---

### Task 1: 牌山与整局快照（只加恢复，不改判定）

**Files:**
- Modify: `src/majiang/core/tile-manager.ts`
- Modify: `src/majiang/core/game.ts`
- Test: `tests/majiang/p1-mc-snapshot.test.ts`

**Interfaces:**
- Produces:
  - `TileManager.capture(): TileManagerSnapshot`
  - `TileManager.restore(snap: TileManagerSnapshot): void`
  - `TileManager.loadRemaining(tiles: Tile[]): void`（把剩余牌装成「下一张 `pop` 到的是 `tiles[tiles.length-1]`」，与现 `drawTile` 一致）
  - `Game.capture(): GameSnapshot`
  - `Game.restore(snap: GameSnapshot): void`
  - `TileManagerSnapshot = { tiles: Tile[]; remainingTiles: number; totalTiles: number }`
  - `GameSnapshot` 含：`state`、`currentPlayerIndex`、`lastDiscardedTile`、`pendingAction`、`bankerIndex`、`windRound`、`drawCount`、`lastDrawCount`、`enableGhost`、`enableHonorAsFlower`、`ghostIndicator`、`ghostTile`、四家手牌/弃牌/副露/状态/分数相关字段、以及 `wall: TileManagerSnapshot`

- [ ] **Step 1: 写失败测试**

创建 `tests/majiang/p1-mc-snapshot.test.ts`：

```ts
import { expect } from 'chai';
import { Game } from '../../src/majiang/core/game';
import { TileManager } from '../../src/majiang/core/tile-manager';
import { Tile, TileType } from '../../src/majiang/core/tile';

describe('p1_mc 快照恢复', () => {
  it('牌山 capture 后再摸牌并 restore，剩余张数和下一张与快照时一致', () => {
    const tm = TileManager.getInstance();
    tm.reset();
    const snap = tm.capture();
    const first = tm.drawTile();
    tm.restore(snap);
    expect(tm.getRemainingTiles()).to.equal(snap.remainingTiles);
    const again = tm.drawTile();
    expect(again?.id).to.equal(first?.id);
  });

  it('Game restore 后当前玩家手牌张数与快照一致', () => {
    const game = new Game();
    game.setupPlayers(true);
    game.reset();
    const p0 = game.getPlayerByIndex(0);
    p0.handTiles = [new Tile(TileType.WAN, 1, 1), new Tile(TileType.WAN, 2, 2)];
    const snap = game.capture();
    p0.handTiles = [];
    game.restore(snap);
    expect(game.getPlayerByIndex(0).handTiles.map((t) => t.id)).to.deep.equal([1, 2]);
  });
});
```

- [ ] **Step 2: 跑测试，确认失败**

Run:
```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-mc-snapshot.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```
Expected: FAIL，`capture` 不是函数。

- [ ] **Step 3: 最小实现**

在 `TileManager` 增加（牌数组按现有 `pop` 语义原样拷贝）：

```ts
export interface TileManagerSnapshot {
  tiles: Tile[];
  remainingTiles: number;
  totalTiles: number;
}

public capture(): TileManagerSnapshot {
  return {
    tiles: this.tiles.map((t) => t.clone()),
    remainingTiles: this.remainingTiles,
    totalTiles: this.totalTiles,
  };
}

public restore(snap: TileManagerSnapshot): void {
  this.tiles = snap.tiles.map((t) => t.clone());
  this.remainingTiles = snap.remainingTiles;
  this.totalTiles = snap.totalTiles;
}

public loadRemaining(tiles: Tile[]): void {
  this.tiles = tiles.map((t) => t.clone());
  this.remainingTiles = this.tiles.length;
}
```

在 `Game` 增加 `capture` / `restore`：拷贝本类公开字段；四家 `handTiles`、`discardedTiles`、`revealedSets`、`flowerTiles`、`state`、`lastDrawnTile`、`score`、`lastRoundDelta`、`winCount`、`loseCount`、`totalGames`、`drawCount`、`tianHuFlag`、`diHuFlag` 全部 clone；牌山走 `tileManager.capture()`。`restore` 写回同一批字段。不要改 `getAvailableActions`、`reset` 的规则语义。

- [ ] **Step 4: 再跑测试，确认通过**

Run: 同 Step 2。Expected: PASS。

- [ ] **Step 5: 回归既有核心单测**

Run: `npm run test:unit`
Expected: 与改前同样通过（允许本新文件一并跑过）。

---

### Task 2: 抽出公开信息（不带别人手牌、不带真实牌山）

**Files:**
- Create: `src/majiang/strategy/mc/p1-mc-public-view.ts`
- Test: `tests/majiang/p1-mc-public-view.test.ts`

**Interfaces:**
- Consumes: `Game.capture()` 不是必须；公开视图从 `Game` 只读公开字段
- Produces:
```ts
export interface McSeatPublic {
  handCount: number;
  discards: Tile[];
  melds: TileSet[];
}
export interface McPublicView {
  selfIndex: number;
  selfHand: Tile[];
  seats: McSeatPublic[];
  remainingTiles: number;
  ghost: GhostIdentity | null;
  ghostIndicator: Tile | null;
  currentPlayerIndex: number;
  lastDiscardedTile: Tile | null;
  enableGhost: boolean;
}
export function buildMcPublicView(game: Game, selfIndex: number): McPublicView;
```
`seats[selfIndex]` 仍只填 `handCount`，自己的牌只出现在 `selfHand`。`McPublicView` 不得包含 `wallTiles` 或对手 `handTiles`。

- [ ] **Step 1: 写失败测试**

```ts
import { expect } from 'chai';
import { Game } from '../../src/majiang/core/game';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { buildMcPublicView } from '../../src/majiang/strategy/mc/p1-mc-public-view';

describe('p1_mc 公开信息', () => {
  it('视图不含对手手牌内容，只含张数', () => {
    const game = new Game();
    game.setupPlayers(true);
    const opp = game.getPlayerByIndex(1);
    opp.handTiles = [new Tile(TileType.WAN, 9, 90), new Tile(TileType.WAN, 8, 91)];
    game.getPlayerByIndex(0).handTiles = [new Tile(TileType.TONG, 1, 1)];
    const view = buildMcPublicView(game, 0);
    expect(view.selfHand.map((t) => t.id)).to.deep.equal([1]);
    expect(view.seats[1].handCount).to.equal(2);
    expect((view as any).wallTiles).to.equal(undefined);
    expect((view.seats[1] as any).handTiles).to.equal(undefined);
    const dumped = JSON.stringify(view);
    expect(dumped.includes('"id":90')).to.equal(false);
  });
});
```

- [ ] **Step 2: 跑测试，确认失败**

Run:
```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-mc-public-view.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```
Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现 `buildMcPublicView`**

只 clone：自己手牌、各家 `handTiles.length`、各家弃牌、各家副露、`game.getRemainingTiles()`、鬼与指示牌、当前座位、最近弃牌。禁止读取 `game.getTileManager()` 里剩余牌的身份，禁止读取 `seats[i!==self].handTiles[j]`。

说明：本仓现有 `collectOpponentMeldTiles` 已把对手暗杠牌面交给 AI。公开视图的副露与现引擎可见范围保持一致，这些牌算已见，不重新洗进未见池。

- [ ] **Step 4: 再跑测试，确认通过**

Expected: PASS。

---

### Task 3: 按公开张数补全暗牌

**Files:**
- Create: `src/majiang/strategy/mc/p1-mc-determinize.ts`
- Test: `tests/majiang/p1-mc-determinize.test.ts`

**Interfaces:**
- Consumes: `McPublicView`、`createFullTileSet()`
- Produces:
```ts
export interface McDeterminizedWorld {
  hands: Tile[][];
  wall: Tile[];
}
export function unseenPool(view: McPublicView): Tile[];
export function determinizeMcWorld(
  view: McPublicView,
  random: () => number
): McDeterminizedWorld | null;
```
规则：从 136 张里去掉自己手牌、全场弃牌、全场副露、鬼牌指示牌（若有）。剩下的牌洗匀后，按座位发给非自己的三家，张数必须等于 `handCount`；剩余当作牌山，张数必须等于 `remainingTiles`。对不上返回 `null`。自己的手牌保持 `selfHand`，不重发。

- [ ] **Step 1: 写失败测试**

```ts
import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { determinizeMcWorld, unseenPool } from '../../src/majiang/strategy/mc/p1-mc-determinize';
import type { McPublicView } from '../../src/majiang/strategy/mc/p1-mc-public-view';

function view(): McPublicView {
  return {
    selfIndex: 0,
    selfHand: [new Tile(TileType.WAN, 1, 0)],
    seats: [
      { handCount: 1, discards: [], melds: [] },
      { handCount: 1, discards: [], melds: [] },
      { handCount: 1, discards: [], melds: [] },
      { handCount: 1, discards: [], melds: [] },
    ],
    remainingTiles: 132,
    ghost: null,
    ghostIndicator: null,
    currentPlayerIndex: 0,
    lastDiscardedTile: null,
    enableGhost: false,
  };
}

describe('p1_mc 补全', () => {
  it('未见牌数量等于三家手牌加牌墙', () => {
    const v = view();
    expect(unseenPool(v).length).to.equal(3 + 132);
  });

  it('补全后自己手牌不变，三家张数与牌墙张数对得上', () => {
    const world = determinizeMcWorld(view(), () => 0.3);
    expect(world).to.not.equal(null);
    expect(world!.hands[0].map((t) => t.id)).to.deep.equal([0]);
    expect(world!.hands[1].length).to.equal(1);
    expect(world!.wall.length).to.equal(132);
  });

  it('公开张数矛盾时返回 null', () => {
    const v = view();
    v.remainingTiles = 10;
    expect(determinizeMcWorld(v, () => 0.1)).to.equal(null);
  });
});
```

- [ ] **Step 2: 跑测试，确认失败**

Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现补全**

用 `createFullTileSet()` 按 `type+value+id` 对账。已见牌用同一 `id` 剔除。洗牌用传入的 `random`，Fisher–Yates。`hands[selfIndex] = view.selfHand.map(clone)`。禁止读取真实 `TileManager` 顺序。

- [ ] **Step 4: 再跑测试，确认通过**

Expected: PASS。

- [ ] **Step 5: 加一条「补全结果不跟真实牌山走」测试**

在同一文件追加：构造真实 `TileManager.reset()` 后的剩余顺序 `liveIds`；`determinizeMcWorld` 用固定 `random`；断言 `world.wall.map(id)` 不要求等于 `liveIds`（实现上：测试自己不要去读真实墙来生成 world）。再断言 `unseenPool` 的多重集合只由公开已见牌决定。

---

### Task 4: 合法候选（出牌按牌种去重）

**Files:**
- Create: `src/majiang/strategy/mc/p1-mc-candidates.ts`
- Test: `tests/majiang/p1-mc-candidates.test.ts`

**Interfaces:**
- Consumes: `RuleEngine.canChi/canPeng/canGang/canHu`、`RuleEngine.findChiCombinations`
- Produces:
```ts
export type McAction =
  | { type: 'discard'; tileKey: string; handIndex: number }
  | { type: 'chi'; comboIndex: number }
  | { type: 'peng' }
  | { type: 'gang' }
  | { type: 'ron' }
  | { type: 'pass' };

export function tileKey(tile: Tile): string; // `${tile.type}:${tile.value}`

export function listDiscardCandidates(hand: Tile[]): McAction[];
export function listResponseCandidates(game: Game, selfIndex: number, opts: {
  isRobbingKong: boolean;
}): McAction[];
export function listSelfGangCandidates(game: Game, selfIndex: number): McAction[];
```
例外：自摸可胡、抢杠可胡时，这两张表返回空数组，调用方必须直接胡，不搜索。出牌并列比较时用 `handIndex` 找回具体那张；同一 `tileKey` 只保留最小 `handIndex`。

- [ ] **Step 1: 写失败测试**

```ts
import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { listDiscardCandidates } from '../../src/majiang/strategy/mc/p1-mc-candidates';

describe('p1_mc 候选', () => {
  it('同种牌只保留一个出牌候选', () => {
    const hand = [
      new Tile(TileType.WAN, 1, 1),
      new Tile(TileType.WAN, 1, 2),
      new Tile(TileType.TONG, 3, 3),
    ];
    const acts = listDiscardCandidates(hand);
    expect(acts.map((a) => (a as any).tileKey).sort()).to.deep.equal(['筒:3', '万:1']);
  });
});
```

- [ ] **Step 2: 跑测试，确认失败**

Expected: FAIL。

- [ ] **Step 3: 实现候选表**

`listResponseCandidates`：若 `isRobbingKong` 且可胡，返回 `[]`。否则可胡则加入 `ron` 与 `pass`；可明杠则 `gang`+`pass`；可碰则 `peng`+`pass`；可吃则每一种 `findChiCombinations` 下标加 `pass`。多种动作同时合法时按现有响应优先级仍由处理器决定谁先问；本表只列出**当前这家此刻被问到的那一类**（由调用方传入 phase：出牌 / 响应窗 / 自己回合暗杠补杠）。`listSelfGangCandidates`：能暗杠或补杠则 `gang`+`pass`。

- [ ] **Step 4: 再跑测试，确认通过**

再补两条：`isRobbingKong=true` 且可胡时响应候选为空；自己回合 `RuleEngine.canHu(player,null)` 为真时调用方不调用搜索（本任务用注释 + Task 7 单测锁死）。

---

### Task 5: 装入补全局并让上一代打到局终

**Files:**
- Create: `src/majiang/strategy/mc/p1-mc-rollout.ts`
- Modify: `src/majiang/ui/game-event-handler.ts`（仅当必须导出模拟所需窄方法；优先复用已有 `public` 方法）
- Test: `tests/majiang/p1-mc-search.test.ts`（本任务先写 rollout 段）

**Interfaces:**
- Consumes: `Game.capture/restore`、`TileManager.restore/loadRemaining`、`GameEventHandler`、`AIPlayer.setDiscardStrategy('p1')`、`settleEndedRound`
- Produces:
```ts
export async function rolloutMcAction(opts: {
  liveGame: Game;
  liveHandler: GameEventHandler;
  selfIndex: number;
  world: McDeterminizedWorld;
  action: McAction;
}): Promise<number>;
```
返回挑战者 `selfIndex` 的本局 `lastRoundDelta`。过程：
1. `liveSnap = liveGame.capture()`，并记下 handler 终局标记（若 handler 尚无快照，给 `GameEventHandler` 加 `captureRoundFlags` / `restoreRoundFlags`，只拷贝 `afterKongDrawPlayerId`、`roundSettled`、`lastWin*`、`lastLoserIndex` 等，不改流程）。
2. 把 `world.hands` 写进四家，自己手牌用 world 里的自己手牌；`loadRemaining(world.wall)`。
3. 四家若是 `AIPlayer`，全部 `setDiscardStrategy('p1')`、`setP1Params(DEFAULT_P1_PARAMS)`，并设 `AIPlayer.rolloutLock = true`（Task 6 使用）。
4. 执行 `action`（出牌调用现有出牌；鸣牌调用现有 `handleChi/handlePeng/handleGang`；过则保持响应窗结果；点炮胡调用现有胡牌）。
5. 用与 `scripts/training/majiang/selfplay/harness.ts` 里 `playUntilEnd` 相同的循环打到 `ENDED`，然后 `settleEndedRound()`。
6. 读 `lastRoundDelta`。
7. `finally` 里恢复 live 快照、handler 标记、四家策略，并 `AIPlayer.rolloutLock = false`。

`ponytail:` 牌山是进程内单例，模拟必须占用并在 `finally` 恢复；同一时刻只允许一次搜索。升级路径：以后若要并行模拟再拆非单例牌山。

- [ ] **Step 1: 写失败测试**

在 `tests/majiang/p1-mc-search.test.ts`：

```ts
import { expect } from 'chai';
import { GameSession } from '../../src/majiang/session/game-session';
import { buildMcPublicView } from '../../src/majiang/strategy/mc/p1-mc-public-view';
import { determinizeMcWorld } from '../../src/majiang/strategy/mc/p1-mc-determinize';
import { listDiscardCandidates } from '../../src/majiang/strategy/mc/p1-mc-candidates';
import { rolloutMcAction } from '../../src/majiang/strategy/mc/p1-mc-rollout';

describe('p1_mc 模拟', () => {
  it('模拟结束后现场牌山剩余张数与模拟前一致', async () => {
    const session = GameSession.create({ mode: 'api', enableGhost: false });
    session.start();
    const game = (session as any).game;
    const handler = (session as any).handler;
    const before = game.getRemainingTiles();
    const view = buildMcPublicView(game, game.currentPlayerIndex);
    const world = determinizeMcWorld(view, () => 0.2)!;
    const action = listDiscardCandidates(view.selfHand)[0];
    const delta = await rolloutMcAction({
      liveGame: game,
      liveHandler: handler,
      selfIndex: view.selfIndex,
      world,
      action,
    });
    expect(Number.isFinite(delta)).to.equal(true);
    expect(game.getRemainingTiles()).to.equal(before);
  });
});
```

- [ ] **Step 2: 跑测试，确认失败**

Expected: FAIL，`rolloutMcAction` 不存在。注意：`GameSession.create({ mode: 'api' })` 后需确认 `session.game` 可访问；若是 private，测试改为 `(session as any).game`。

- [ ] **Step 3: 实现 rollout，并在 finally 恢复现场**

模拟循环从 `game-event-handler` 已有 `checkSpecialActions`、`handleCurrentPlayerDiscard`、`nextTurn`、`checkGameEnd` 走，不新写胡牌判定。模拟期间可临时 `setAutoPlayMode(true)`，结束后恢复原值。

- [ ] **Step 4: 再跑测试，确认通过**

Expected: PASS，且现场剩余张数不变。若单局模拟超过 5 秒，先把测试局改成更接近流局的短墙再查，不要为了快去改规则。

---

### Task 6: 搜索选择、并列与超时回退

**Files:**
- Create: `src/majiang/strategy/mc/p1-mc-config.ts`
- Create: `src/majiang/strategy/mc/p1-mc-search.ts`
- Modify: `src/majiang/strategy/agents/ai-player.ts`（只加 `rolloutLock` 静态开关）
- Test: `tests/majiang/p1-mc-search.test.ts`

**Interfaces:**
- Produces:
```ts
export const DEFAULT_P1_MC_CONFIG = { worlds: 2, timeLimitMs: 1500 };
export interface P1McConfig { worlds: number; timeLimitMs: number; random?: () => number; now?: () => number }

export async function searchMcAction(opts: {
  game: Game;
  handler: GameEventHandler;
  selfIndex: number;
  candidates: McAction[];
  fallback: McAction;
  config?: P1McConfig;
}): Promise<McAction>;
```
算法按设计 §3.3：同一批补全世界上每个候选都试；某次补全失败则丢弃该世界；某候选抛错则该候选记失败；超时立刻返回 `fallback`；全部失败返回 `fallback`；平均分并列采用 `fallback`（上一代当场选择）。`candidates` 为空则返回 `fallback`。

- [ ] **Step 1: 写失败测试**

```ts
it('timeLimitMs 为 0 时立刻返回上一代动作', async () => {
  const fallback = { type: 'pass' } as const;
  const chosen = await searchMcAction({
    game: dummyGame,
    handler: dummyHandler,
    selfIndex: 0,
    candidates: [{ type: 'peng' }, { type: 'pass' }],
    fallback,
    config: { worlds: 8, timeLimitMs: 0, now: () => 1 },
  });
  expect(chosen).to.deep.equal(fallback);
});
```

`dummyGame` / `dummyHandler` 用 Task 5 同款 `GameSession` 即可。再写：`rolloutLock === true` 时 `AIPlayer.getAIMove` 必须走 `p1` 而不是再次 `searchMcAction`。

- [ ] **Step 2: 跑测试，确认失败**

Expected: FAIL。

- [ ] **Step 3: 实现搜索**

```ts
const started = (config.now ?? Date.now)();
const limit = config.timeLimitMs;
if (limit <= 0) return fallback;
const scores = candidates.map(() => ({ sum: 0, n: 0, failed: false }));
for (let w = 0; w < config.worlds; w++) {
  if ((config.now ?? Date.now)() - started >= limit) return fallback;
  const world = determinizeMcWorld(view, config.random ?? Math.random);
  if (!world) continue;
  for (let i = 0; i < candidates.length; i++) {
    if ((config.now ?? Date.now)() - started >= limit) return fallback;
    try {
      const delta = await rolloutMcAction(...);
      scores[i].sum += delta;
      scores[i].n += 1;
    } catch {
      scores[i].failed = true;
    }
  }
}
```

在有效候选里取平均分最高者；并列或全无有效样本则 `fallback`。搜索开始设 `rolloutLock`，结束清除。

- [ ] **Step 4: 再跑测试，确认通过**

另加：构造 `rolloutMcAction` 的测试替身不现实时，用 `timeLimitMs: 0` 锁回退；用一次 `worlds: 1` 的真模拟锁「能返回某个 candidate 或 fallback，且现场被恢复」。

---

### Task 7: 接入 AI 出牌、鸣牌、点炮胡

**Files:**
- Modify: `src/majiang/strategy/agents/ai-player.ts`
- Modify: `src/majiang/ui/game-event-handler.ts`
- Test: `tests/majiang/p1-mc-search.test.ts`
- Test: 既有 `tests/majiang/call-evaluator.test.ts`、`tests/majiang/ai-advisor.test.ts`（只跑，确认上一代行为）

**Interfaces:**
- Consumes: `searchMcAction`、现有 `getAIMove` / `decideCall` / `decideRon`
- Produces:
  - `DiscardStrategy = 'p1' | 'legacy' | 'p1_mc'`
  - `resolveDiscardStrategy` 接受 `'p1_mc'`
  - `AIPlayer.setMcTable(game, handler)`：处理器在决策前注入当前局
  - `AIPlayer.chooseDiscardIndexMc(): Promise<number>`
  - `AIPlayer.decideCallMc(action, tile): Promise<boolean | number | undefined>`
  - `AIPlayer.decideRonMc(tile, isRobbingKong?): Promise<boolean>`
  - `p1_mc` 时：`handleDiscard` 走 `await chooseDiscardIndexMc()`；处理器对鸣牌/点炮走 `await decideCallMc` / `await decideRonMc`。三者都先算上一代结果当 fallback 再搜索。`rolloutLock` 为真时 `getAIMove` / `decideCall` / `decideRon` 完全走现在的 `p1` 分支
  - `decideRon(..., isRobbingKong=true)` 仍直接 `true`
  - `checkSpecialActions` 里自摸 `PlayerAction.HU` 仍直接胡，不调用搜索

- [ ] **Step 1: 写失败测试**

在 `tests/majiang/p1-mc-search.test.ts` 补上 `AIPlayer`、`Tile`、`TileType` 的 import 后追加：

```ts
it('p1_mc 在 rolloutLock 时出牌与 p1 相同', () => {
  const hand = [
    new Tile(TileType.WAN, 1, 1), new Tile(TileType.WAN, 2, 2), new Tile(TileType.WAN, 3, 3),
    new Tile(TileType.WAN, 4, 4), new Tile(TileType.WAN, 5, 5), new Tile(TileType.WAN, 6, 6),
    new Tile(TileType.TIAO, 2, 7), new Tile(TileType.TIAO, 3, 8), new Tile(TileType.TIAO, 4, 9),
    new Tile(TileType.TONG, 7, 10), new Tile(TileType.TONG, 8, 11), new Tile(TileType.TONG, 9, 12),
    new Tile(TileType.FENG, 2, 13), new Tile(TileType.JIAN, 1, 14),
  ];
  const p1 = new AIPlayer('a', 'p1');
  const mc = new AIPlayer('b', 'p1_mc');
  p1.handTiles = hand.map((t) => t.clone());
  mc.handTiles = hand.map((t) => t.clone());
  p1.setVisibleDiscards([new Tile(TileType.JIAN, 1, 15)]);
  mc.setVisibleDiscards([new Tile(TileType.JIAN, 1, 15)]);
  AIPlayer.rolloutLock = true;
  expect(mc.getAIMove()).to.equal(p1.getAIMove());
  AIPlayer.rolloutLock = false;
});

it('抢杠时 p1_mc 仍直接胡', () => {
  const mc = new AIPlayer('b', 'p1_mc');
  expect(mc.decideRon(new Tile(TileType.WAN, 5, 20), true)).to.equal(true);
});
```

- [ ] **Step 2: 跑测试，确认失败**

Expected: FAIL，构造函数还不接受 `'p1_mc'`。

- [ ] **Step 3: 接线**

`handleDiscard`、`aiDeclinesCall`、`aiDeclinesRon`、吃牌询问处，在现有 `setVisibleDiscards` 之后增加：若策略是 `p1_mc`，调用 `setMcTable(this.game, this)`。

硬约束：不要把同步的 `getAIMove` 改成忙等。正确接法：
- `handleDiscard` 在 `p1_mc` 时 `await` 搜索得到下标。
- `decideCall` / `decideRon` 目前是同步。把处理器里对 `p1_mc` 的调用改成 `await player.decideCallMc(...)` / `await player.decideRonMc(...)`；同步旧方法保持给 `p1`/`legacy` 和现有单测。
- 搜索失败或未注入 `game/handler` 时用上一代同步结果。

`handleDiscard` 在 `p1_mc` 且搜索耗时已接近或超过现有思考延迟时，跳过额外的 `pauseForThinking` 长等待，避免总等待明显超过 2 秒。现有随机 0.8~2 秒停顿对 `p1` 保持不变。

- [ ] **Step 4: 跑新测试 + 上一代相关单测**

Run:
```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); ['tests/majiang/p1-mc-search.test.ts','tests/majiang/call-evaluator.test.ts','tests/majiang/ai-advisor.test.ts','tests/majiang/discard-ranker.test.ts'].forEach(f=>m.addFile(require('path').resolve(f))); m.run(f=>process.exitCode=f?1:0)"
```
Expected: PASS。`p1` 默认出牌、过牌搏自摸口径不变。

---

### Task 8: 测试档 `p1_mc`，默认与军师不动

**Files:**
- Modify: `src/majiang/strategy/heuristics/ai-profiles.ts`
- Modify: `src/majiang/session/game-session.ts`
- Modify: `src/majiang/strategy/agents/ai-player.ts`（`resolveAiProfileFromStrategy` 映射）
- Test: `tests/majiang/ai-profiles.test.ts`
- Test: `tests/majiang/integration/api-ai-assist.test.ts`

**Interfaces:**
- Produces:
  - `AiProfileId = 'p1_enhanced' | 'legacy' | 'p1_mc'`
  - `AI_PROFILE_IDS = ['p1_enhanced', 'legacy', 'p1_mc']`
  - `p1_mc` 档：`strategy: 'p1_mc'`，`p1Params: DEFAULT_P1_PARAMS`，文案「搜索试打」
  - `DEFAULT_AI_PROFILE` 仍为 `'p1_enhanced'`
  - `resolveAiProfileFromStrategy('p1_mc') === 'p1_mc'`
  - `GameSession.computeAiAdvice`：当 `this.aiProfile === 'p1_mc'` 时，传给 `buildAiAdvice` 的 `profileId` 改为 `'p1_enhanced'`

- [ ] **Step 1: 先改档位测试期望**

`tests/majiang/ai-profiles.test.ts`：
- `AI_PROFILE_IDS` 期望改为 `['p1_enhanced', 'legacy', 'p1_mc']`
- 新增：`parseAiProfile('p1_mc') === 'p1_mc'`
- 保持：`parseAiProfile('p1_ev')` 仍抛错
- 保持：`DEFAULT_AI_PROFILE === 'p1_enhanced'`
- `getAiProfileConfig('p1_mc').strategy === 'p1_mc'`

- [ ] **Step 2: 跑测试，确认失败**

Expected: FAIL。

- [ ] **Step 3: 改档位表与会话军师映射**

`parseAiProfile` 继续拒绝未登记档。`GameSession.create` 已按 `cfg.strategy` 设置三家 AI，无需另写规则。

- [ ] **Step 4: 补集成断言**

在 `tests/majiang/integration/api-ai-assist.test.ts` 增加：`POST` 或 `GameSession.create({ aiProfile: 'p1_mc' })` 后三家 `getDiscardStrategy() === 'p1_mc'`；打开辅助时 `aiAdvice` 仍能生成（走 `p1_enhanced` 理由，不要求解释搜索分数）。

- [ ] **Step 5: 跑档位与集成测试**

Expected: PASS。默认开局不传 `aiProfile` 仍是 `p1_enhanced`。

---

### Task 9: 评测允许挑战者为 `p1_mc`

**Files:**
- Modify: `scripts/training/majiang/selfplay/harness.ts`
- Modify: `scripts/training/majiang/selfplay/eval-comprehensive.ts`
- Test: `tests/majiang/selfplay-tuning.test.ts` 只跑，确认旧挑战者口径不被破坏

**Interfaces:**
- Consumes: `applySpec`
- Produces:
```ts
export type PlayerSpec =
  | { strategy: 'legacy' }
  | { strategy: 'p1'; params?: P1Params }
  | { strategy: 'p1_mc' };
```
`applySpec`：`p1_mc` 时 `setDiscardStrategy('p1_mc')` + `setP1Params(DEFAULT_P1_PARAMS)`。对手默认仍是 `{ strategy: 'p1', params: DEFAULT_P1_PARAMS }`。

`eval-comprehensive.ts` 增加 `--challenger p1|p1_mc`，默认 `p1`。`--challenger p1_mc` 时忽略把挑战者当成普通参数网格的误解：挑战者 spec 为 `{ strategy: 'p1_mc' }`。

- [ ] **Step 1: 改 `PlayerSpec` 与 `applySpec`**

- [ ] **Step 2: 改命令行**

用法补一行注释：
```
npx ts-node --transpile-only scripts/training/majiang/selfplay/eval-comprehensive.ts --from 1 --to 2 --opponent p1 --challenger p1_mc --workers 1
```

- [ ] **Step 3: 冒烟 2 个种子**

Run:
```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/eval-comprehensive.ts --from 1 --to 2 --opponent p1 --challenger p1_mc --workers 1
```
Expected: 打完 8 局，`softFails=0`，进程不崩。此时 `worlds` 仍是默认 2，只验证接线。

- [ ] **Step 4: 确认旧命令仍能跑**

Run:
```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/eval-comprehensive.ts --from 1 --to 1 --opponent p1 --workers 1
```
Expected: 挑战者仍是默认参数 `p1`，`softFails=0`。

---

### Task 10: 网页可选手动试打

**Files:**
- Modify: `docs/majiang/web-ui-prototype/index.html`
- Modify: `docs/majiang/web-ui-prototype/app.js`
- Modify: `docs/majiang/web-ui-prototype/ui-copy.js`
- Modify: `docs/majiang/web-ui-prototype/view-model-adapter.js`
- Modify: `docs/majiang/web-ui-prototype/api-bridge.js`

**Interfaces:**
- Consumes: 后端已接受 `aiProfile=p1_mc`
- Produces: 大厅第三档「搜索试打」；默认选中仍是「新 AI」；提示改为「试打档只换对手算法；军师理由仍按新 AI」

- [ ] **Step 1: 大厅加按钮**

在 `#aiProfileGroup` 现有两档后增加：
```html
<button type="button" class="ai-profile-btn" data-ai-profile="p1_mc" aria-pressed="false">搜索试打</button>
```

- [ ] **Step 2: 前端白名单**

`VALID_AI_PROFILES` 改为 `["p1_enhanced", "legacy", "p1_mc"]`。`ui-copy.js` 的 `profiles` 增加 `p1_mc: "搜索试打"`。`view-model-adapter.js` 与 `api-bridge.js` 继续透传，缺省仍 `"p1_enhanced"`。

- [ ] **Step 3: 跑现有 Web e2e smoke**

Run: `npm run majiang:web:e2e`
Expected: 大厅默认态仍判定 `p1_enhanced` 选中；新增按钮不得让默认态变成选中 `p1_mc`。

- [ ] **Step 4: 人工看速度（不代签）**

提示验收编号 `MJ-MAN-06`（AI 节奏 / 等待提示）。步骤：大厅选「搜索试打」，无鬼与鬼牌各打几手，看单步是否大约 2 秒内出牌、会不会卡死。Agent 只提示，不签字。

本任务不把 `p1_mc` 画成已取代默认。

---

### Task 11: 小样本冒烟与模拟次数标定

**Files:**
- Modify: `src/majiang/strategy/mc/p1-mc-config.ts`
- Modify: `docs/superpowers/specs/2026-12-28-majiang-p1-mc-search-design.md`（只追加标定记录，不改成功线）

**Interfaces:**
- Consumes: Task 9 命令、网页试打
- Produces: 写死的 `DEFAULT_P1_MC_CONFIG.worlds` 与 `timeLimitMs`

- [ ] **Step 1: 无鬼冒烟**

Run:
```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/eval-comprehensive.ts --from 1 --to 5 --opponent p1 --challenger p1_mc --workers 1 --label mc-smoke
```
Expected: `softFails=0`。记录总耗时与大约每局秒数。

- [ ] **Step 2: 鬼牌冒烟**

同上，加 `--ghost`。Expected: `softFails=0`。

- [ ] **Step 3: 标定**

若网页单步经常超过约 2 秒：先把 `worlds` 降到 1，仍超时则保持 `timeLimitMs` 回退，并在配置旁加 `ponytail:` 写明上限（回退会让棋力接近上一代）和升级路径（减候选、复用模拟、或以后再拆牌山单例）。若明显快于 0.8 秒且冒烟稳定，可把 `worlds` 升到 3 或 4，但网页中位等待仍须落在约 2 秒内。把最终数字写进 `p1-mc-config.ts` 和设计文档「标定记录」。

- [ ] **Step 4: 再跑 Task 6/7 单测**

Expected: 超时回退测试仍通过。

---

### Task 12: 正式对比 1 万局，未过线不改默认

**Files:**
- Modify: `docs/superpowers/specs/2026-12-28-majiang-p1-mc-search-design.md`（补记评测结果）

**Interfaces:**
- Consumes: `eval-comprehensive.ts --challenger p1_mc`、`judgeNetScore`
- Produces: 无鬼、鬼牌两行净得分与是否 `promote-candidate`

- [ ] **Step 1: 无鬼 1 万局**

Run:
```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/eval-comprehensive.ts --from 1 --to 2500 --opponent p1 --challenger p1_mc --workers 2 --label mc-no-ghost
```
Expected: 10000 局量级（2500 种子 × 4 座位），记录 `netScore` 均值与 95% 区间、`softFails`、判定。

- [ ] **Step 2: 鬼牌 1 万局**

同上加 `--ghost --label mc-ghost`。

- [ ] **Step 3: 按设计过线**

两边 `netVerdict` 都是 `promote-candidate`（净得分 95% 下限大于 0）才算有明显优势。任一不过：停在测试档，不改 `DEFAULT_AI_PROFILE`，不改大厅默认选中。把失败原因（速度回退过多、净得分不正、软失败）写进设计文档。

- [ ] **Step 4: 回归**

Run: `npm test`
Expected: 全绿。默认档测试仍要求 `p1_enhanced`。

- [ ] **Step 5: 人工验收提示**

若 Task 10 已改网页，继续提示 `MJ-MAN-06`。自动化通过不等于人工验收通过。Agent 不代签，不把 `p1_mc` 写成交付默认。

---

## Self-Review

对照设计文档：

| 设计条目 | 任务 |
|---|---|
| 测试档 `p1_mc`，不改默认，不改军师理由 | Task 8、10 |
| 决策范围：出牌、吃、碰、杠、过牌搏自摸 | Task 4、7 |
| 自摸和抢杠直接胡 | Task 4、7 |
| 公开信息与禁止偷看 | Task 2、3 |
| 补全张数一致，矛盾丢弃 | Task 3 |
| 模拟陪练固定上一代 | Task 5 |
| 真实结算净得分，并列跟上一代 | Task 5、6 |
| 超时和失败回退 | Task 6、7 |
| 核心层只加快照 | Task 1 |
| 评测 1 对 3、`judgeNetScore`、无鬼和鬼牌各 1 万局 | Task 9、12 |
| 网页可试速度 | Task 10、11 |
| 单测五条 | Task 2、3、6、7、8 |
| 小样本冒烟 | Task 11 |
| 本期不做清单 | Global Constraints |

占位符扫描：无 TBD。类型名以 Task 1–6 的 Interfaces 为准，后序任务不得改名。Task 7 异步入口名固定为 `chooseDiscardIndexMc`、`decideCallMc`、`decideRonMc`。
