# 麻将 AI · P1 吃碰杠决策 + 后期防守（路线 B）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让 P1 只在鸣牌能降向听（杠：不升向听）时才吃 / 碰 / 杠，并在牌墙将尽、对手副露多、自己离听牌远时改为安全度优先出牌，使 `1×P1 vs 3×legacy` 1000 局胜局占比从 38.45% 提到 ≥ 40%。

**Architecture:** 策略层新建两个纯函数文件：`call-evaluator.ts`（模拟鸣牌后的向听）与 `defense-mode.ts`（危险模式开关）；`discard-ranker.ts` 加一个可选 `defense` 排序分支；`AIPlayer` 新增 `decideCall` 与 `setTableInfo`。流程层 `game-event-handler.ts` 只在 AI 分支「问一句要不要做」，拒绝即视为该座位过；合法性判定、人类分支、胡牌分支都不改。分两步交付，每步各跑一次 1000 局闸门。

**Tech Stack:** TypeScript、Mocha + Chai + Sinon（`npx mocha -r ts-node/register`）、现有对战脚本 `scripts/training/majiang/battle-p1-vs-legacy-1000.ts`

## Global Constraints

- 规格 SSOT：`docs/superpowers/specs/2026-12-24-majiang-ai-route-b-calls-defense-design.md`
- 只改 P1：legacy、P2、人类托管（`game-session.ts` 的 `pickDiscardIndex` 调用）行为不变；默认对局 AI 仍为 legacy
- 不改 `src/majiang/core/` 的胡 / 吃 / 碰 / 杠合法性判定、UI 展示、Session 行为
- 不引入新依赖；不做模拟对局 / 强化学习（路线 C）；不做对手听牌概率推断、不细化危险度分级
- 危险模式阈值一次定死、验收前后不调：`tilesLeft ≤ 24`、任一对手 `revealedSets.length ≥ 2`、`ownShanten ≥ 2`（三条同时满足）
- 危险度沿用 `scoreDanger`（现物 0、字牌 1、其余 2），不另造
- `defense-mode.ts` 必须带 `ponytail:` 注释（只看副露数与牌墙，不读对手弃牌节奏；升级路径为按对手弃牌推断听牌概率）
- 闸门：第一步 1000 局 `p1WinRateAmongDecidedPct` ≥ **36.95**；第二步 ≥ 第一步实测值 − 1.5 且合计 ≥ **40** 达标；低于门槛停下排查根因，不调参、不改评测脚本计数口径；第二步做完仍 < 40 带数据回用户
- 提交说明中文；**仅当用户明确要求 commit 才提交**（计划内 Commit 步骤默认跳过，除非用户下令）

---

## File Structure

| 路径 | 职责 | 所属步骤 |
|------|------|----------|
| `src/majiang/strategy/heuristics/call-evaluator.ts`（新建） | 纯函数：`shouldPeng` / `bestChiIndex` / `shouldGang` | 第一步 |
| `src/majiang/strategy/agents/ai-player.ts` | 新增 `decideCall`（第一步）；新增 `setTableInfo` 与 P1 填 `defense`（第二步） | 两步 |
| `src/majiang/ui/game-event-handler.ts` | AI 鸣牌 / 自杠分支先问 `decideCall`（第一步）；新增窄 API `collectTableInfo`（第二步） | 两步 |
| `src/majiang/strategy/heuristics/defense-mode.ts`（新建） | 纯函数：`isDefenseMode` | 第二步 |
| `src/majiang/strategy/heuristics/discard-ranker.ts` | `DiscardRankContext.defense?`，危险模式下危险度排第一 | 第二步 |
| `tests/majiang/call-evaluator.test.ts`（新建） | 鸣牌评估纯函数 + `decideCall` 单测 | 第一步 |
| `tests/majiang/p1-call-flow.test.ts`（新建） | 流程接入：P1 拒碰后下家仍可吃、吃传组合下标、拒暗杠 | 第一步 |
| `tests/majiang/defense-mode.test.ts`（新建） | 危险模式开关、排序分支、`AIPlayer` 接入 | 第二步 |
| `models/majiang/battle-p1-vs-legacy-1000-route-b-calls.json` | 第一步评测产物（运行生成） | 第一步 |
| `models/majiang/battle-p1-vs-legacy-1000-route-b-defense.json` | 第二步评测产物（运行生成） | 第二步 |

```mermaid
graph TB
  subgraph FLOW["流程层 game-event-handler.ts"]
    RESP["checkOtherPlayersResponse 杠 碰 吃"]
    SELF["checkSpecialActions 自杠"]
    TI["collectTableInfo 牌墙 对手副露数"]
  end
  subgraph AGENT["AIPlayer"]
    DC["decideCall 非P1一律做"]
    MV["getAIMove P1 填 defense"]
  end
  subgraph HEUR["strategy heuristics"]
    CE["call-evaluator.ts"]
    DM["defense-mode.ts"]
    DR["discard-ranker.ts"]
  end
  subgraph CORE["core 不改"]
    SH["shanten.ts calculateShanten"]
    RE["RuleEngine findChiCombinations"]
  end
  RESP --> DC
  SELF --> DC
  DC --> CE
  CE --> SH
  CE --> RE
  TI --> MV
  MV --> DM
  MV --> DR
```

### 向听口径（为何可以直接比较）

鸣牌前后都换算成「13 张等价」再比：碰 / 吃后还要打一张，所以取「打出后最小向听」；杠不含补摸。

| 动作 | 当前 `cur` | 动作后 `after` | 做的条件 |
|------|-----------|---------------|---------|
| 碰 | 13 张手牌，副露 m | 移出 2 张 → 11 张，副露 m+1，再枚举打一张取最小 | `after < cur` |
| 吃 | 同上 | 每种组合移出 2 张，副露 m+1，再枚举打一张取最小 | 取 `after` 最小的组合，且 `< cur` |
| 明杠 | 13 张，副露 m | 移出 3 张 → 10 张，副露 m+1 | `after ≤ cur` |
| 暗杠 | 14 张，副露 m | 移出 4 张 → 10 张，副露 m+1 | `after ≤ cur` |
| 补杠 | 14 张，副露 m | 移出 1 张 → 13 张，副露数不变 | `after ≤ cur` |

用例里的向听数已用 `core/shanten.ts` 现有实现逐一跑过核对。

---

## 第一步：P1 吃碰杠决策

### Task 1: strategy · 鸣牌评估纯函数 `call-evaluator.ts`

**Files:**
- Create: `src/majiang/strategy/heuristics/call-evaluator.ts`
- Create: `tests/majiang/call-evaluator.test.ts`

**Interfaces:**
- Consumes: `calculateShanten(handTiles: Tile[], meldCount: number, ghost?: GhostIdentity | null): number`（`src/majiang/core/shanten.ts`）；`RuleEngine.findChiCombinations(handTiles: Tile[], tile: Tile): Tile[][]`
- Produces（Task 2 依赖）：
  - `shouldPeng(hand: Tile[], sets: TileSet[], tile: Tile, ghost: GhostIdentity | null): boolean`
  - `bestChiIndex(hand: Tile[], sets: TileSet[], tile: Tile, ghost: GhostIdentity | null): number`（组合下标，与 `findChiCombinations` 顺序一致；都不降向听返回 `-1`）
  - `shouldGang(hand: Tile[], sets: TileSet[], tile: Tile, ghost: GhostIdentity | null): boolean`（`tile` 为被杠的牌：明杠传别家弃牌，暗杠 / 补杠传 `canGang().tiles[0]`）

- [ ] **Step 1: 写失败测试 `tests/majiang/call-evaluator.test.ts`**

```ts
import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { TileSet } from '../../src/majiang/core/rule-types';
import {
  bestChiIndex,
  shouldGang,
  shouldPeng,
} from '../../src/majiang/strategy/heuristics/call-evaluator';

const W = TileType.WAN;
const S = TileType.TIAO;
const P = TileType.TONG;
const F = TileType.FENG;

let nextId = 1;
function hand(spec: Array<[TileType, number]>): Tile[] {
  return spec.map(([type, value]) => new Tile(type, value, nextId++));
}
const tile = (type: TileType, value: number): Tile => new Tile(type, value, nextId++);

describe('call-evaluator · 碰', () => {
  it('降向听才碰：一向听碰南后听牌', () => {
    // 123万 456条 79筒 东东 南南 西：cur = 1；碰南打西 → 0
    const h = hand([
      [W, 1], [W, 2], [W, 3], [S, 4], [S, 5], [S, 6],
      [P, 7], [P, 9], [F, 1], [F, 1], [F, 2], [F, 2], [F, 3],
    ]);
    expect(shouldPeng(h, [], tile(F, 2), null)).to.equal(true);
  });

  it('不降不碰：已听牌（对倒）碰后仍是听牌', () => {
    // 123万 456条 789筒 东东 南南：cur = 0；碰南后仍 0
    const h = hand([
      [W, 1], [W, 2], [W, 3], [S, 4], [S, 5], [S, 6],
      [P, 7], [P, 8], [P, 9], [F, 1], [F, 1], [F, 2], [F, 2],
    ]);
    expect(shouldPeng(h, [], tile(F, 2), null)).to.equal(false);
  });
});

describe('call-evaluator · 吃', () => {
  it('多种吃法选最优：吃 3万 用 2-4 万（下标 1），不用 1-2 万（下标 0）', () => {
    // 11万 2万 4万 789条 123筒 东东 北：cur = 1
    // 下标 0 [1,2,3]：剩 1万 4万 孤张 → 1（不降）；下标 1 [2,3,4]：剩 11万 作搭子 → 0
    const h = hand([
      [W, 1], [W, 1], [W, 2], [W, 4], [S, 7], [S, 8], [S, 9],
      [P, 1], [P, 2], [P, 3], [F, 1], [F, 1], [F, 4],
    ]);
    expect(bestChiIndex(h, [], tile(W, 3), null)).to.equal(1);
  });

  it('不降不吃：已听牌时吃 3万 返回 -1', () => {
    // 12万 789条 123筒 456筒 东东：cur = 0
    const h = hand([
      [W, 1], [W, 2], [S, 7], [S, 8], [S, 9], [P, 1], [P, 2],
      [P, 3], [P, 4], [P, 5], [P, 6], [F, 1], [F, 1],
    ]);
    expect(bestChiIndex(h, [], tile(W, 3), null)).to.equal(-1);
  });
});

describe('call-evaluator · 杠', () => {
  it('明杠不升向听才杠：111万 已作刻子，杠后仍听牌', () => {
    // 111万 456条 789筒 东东 南南：cur = 0，杠后 0
    const h = hand([
      [W, 1], [W, 1], [W, 1], [S, 4], [S, 5], [S, 6],
      [P, 7], [P, 8], [P, 9], [F, 1], [F, 1], [F, 2], [F, 2],
    ]);
    expect(shouldGang(h, [], tile(W, 1), null)).to.equal(true);
  });

  it('明杠升向听不杠：七对子一向听，杠 1万 后 2 向听', () => {
    // 111万 33万 55条 77条 99筒 东东：cur = 1（七对子）；杠后失去七对子 → 2
    const h = hand([
      [W, 1], [W, 1], [W, 1], [W, 3], [W, 3], [S, 5], [S, 5],
      [S, 7], [S, 7], [P, 9], [P, 9], [F, 1], [F, 1],
    ]);
    expect(shouldGang(h, [], tile(W, 1), null)).to.equal(false);
  });

  it('暗杠升向听不杠：1111万 拆成 111+123，杠后 1 向听', () => {
    // 1111万 23万 456条 789筒 东 南（14 张）：cur = 0；杠后 23万 搭子无将 → 1
    const h = hand([
      [W, 1], [W, 1], [W, 1], [W, 1], [W, 2], [W, 3], [S, 4],
      [S, 5], [S, 6], [P, 7], [P, 8], [P, 9], [F, 1], [F, 2],
    ]);
    expect(shouldGang(h, [], h[0], null)).to.equal(false);
  });

  it('补杠：碰过的东摸到第 4 张，杠后向听不变 → 杠', () => {
    // 副露 东东东；手牌 123万 456条 789筒 南 东（11 张）：cur = 0；补杠后 10 张 + 1 副露仍 0
    const h = hand([
      [W, 1], [W, 2], [W, 3], [S, 4], [S, 5], [S, 6],
      [P, 7], [P, 8], [P, 9], [F, 2], [F, 1],
    ]);
    const sets: TileSet[] = [{ type: 'PENG', tiles: hand([[F, 1], [F, 1], [F, 1]]) }];
    expect(shouldGang(h, sets, h[10], null)).to.equal(true);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/call-evaluator.test.ts --timeout 10000`
Expected: FAIL — `Cannot find module '../../src/majiang/strategy/heuristics/call-evaluator'`

- [ ] **Step 3: 新建 `src/majiang/strategy/heuristics/call-evaluator.ts`**

```ts
import { Tile } from '../../core/tile';
import { TileSet } from '../../core/rule-types';
import { RuleEngine } from '../../core/rule-engine';
import { GhostIdentity } from '../../core/ghost';
import { calculateShanten } from '../../core/shanten';

type Ghost = GhostIdentity | null;

const sameKind = (a: Tile, b: Tile): boolean => a.type === b.type && a.value === b.value;

/** 鸣牌后还要打一张：取打出后的最小向听 */
function bestAfterDiscard(hand: Tile[], meldCount: number, ghost: Ghost): number {
  let best = Infinity;
  for (let i = 0; i < hand.length; i++) {
    best = Math.min(best, calculateShanten(hand.filter((_, j) => j !== i), meldCount, ghost));
  }
  return best;
}

/** 碰：碰后打一张的最优向听严格小于当前才碰 */
export function shouldPeng(hand: Tile[], sets: TileSet[], tile: Tile, ghost: Ghost): boolean {
  const used = hand.filter((t) => sameKind(t, tile)).slice(0, 2);
  if (used.length < 2) return false;
  const rest = hand.filter((t) => !used.includes(t));
  return bestAfterDiscard(rest, sets.length + 1, ghost) < calculateShanten(hand, sets.length, ghost);
}

/** 吃：返回降向听最多的组合下标（与 RuleEngine.findChiCombinations 同序）；都不降返回 -1 */
export function bestChiIndex(hand: Tile[], sets: TileSet[], tile: Tile, ghost: Ghost): number {
  let best = calculateShanten(hand, sets.length, ghost);
  let bestIndex = -1;
  RuleEngine.findChiCombinations(hand, tile).forEach((combo, index) => {
    const after = bestAfterDiscard(hand.filter((t) => !combo.includes(t)), sets.length + 1, ghost);
    if (after < best) {
      best = after;
      bestIndex = index;
    }
  });
  return bestIndex;
}

/** 杠（明 / 暗 / 补）：杠后（不含补摸）向听不升才杠 */
export function shouldGang(hand: Tile[], sets: TileSet[], tile: Tile, ghost: Ghost): boolean {
  const cur = calculateShanten(hand, sets.length, ghost);
  const inHand = hand.filter((t) => sameKind(t, tile));
  const isBu = sets.some((s) => s.type === 'PENG' && sameKind(s.tiles[0], tile));
  if (isBu) {
    return calculateShanten(hand.filter((t) => t !== inHand[0]), sets.length, ghost) <= cur;
  }
  if (inHand.length < 3) return true;
  return calculateShanten(hand.filter((t) => !inHand.includes(t)), sets.length + 1, ghost) <= cur;
}
```

`inHand.length < 3` 时（如抢杠类型）不属于本评估范围，返回 `true` 保持原行为。

- [ ] **Step 4: 运行确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/call-evaluator.test.ts --timeout 10000`
Expected: 8 passing

- [ ] **Step 5: Commit（用户要求提交后再执行）**

```bash
git add src/majiang/strategy/heuristics/call-evaluator.ts tests/majiang/call-evaluator.test.ts
git commit -m "$(cat <<'EOF'
feat(majiang): 新增 P1 鸣牌评估（降向听才吃碰，不升向听才杠）

EOF
)"
```

---

### Task 2: AIPlayer.decideCall + 流程接入

**Files:**
- Modify: `src/majiang/strategy/agents/ai-player.ts`（import 区第 7-9 行；第 41-43 行 `getDiscardStrategy` 之后新增方法）
- Modify: `src/majiang/ui/game-event-handler.ts`（第 68-71 行 `getGhostTile` 之后新增私有方法；第 1118-1121 行、第 1137-1139 行 `checkSpecialActions`；第 1400-1406 行杠段、第 1432-1438 行碰段、第 1462-1468 行吃段）
- Modify: `tests/majiang/call-evaluator.test.ts`（追加 `decideCall` 测例）
- Create: `tests/majiang/p1-call-flow.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `shouldPeng` / `bestChiIndex` / `shouldGang`
- Produces:
  - `AIPlayer.decideCall(action: 'peng' | 'gang', tile: Tile): boolean`
  - `AIPlayer.decideCall(action: 'chi', tile: Tile): number | undefined`（P1：组合下标或 `-1` 表示不吃；非 P1：`undefined` 表示沿用 `handleChi` 原选组逻辑）
  - `GameEventHandler` 私有 `aiDeclinesCall(player: Player, action: 'peng' | 'gang', tile: Tile): boolean`

- [ ] **Step 1: 在 `tests/majiang/call-evaluator.test.ts` 末尾追加 `decideCall` 失败测试**

文件顶部 import 区追加：

```ts
import { AIPlayer } from '../../src/majiang/strategy/agents/ai-player';
```

文件末尾追加：

```ts
describe('AIPlayer.decideCall', () => {
  const tenpaiShanpon = (): Tile[] => hand([
    [W, 1], [W, 2], [W, 3], [S, 4], [S, 5], [S, 6],
    [P, 7], [P, 8], [P, 9], [F, 1], [F, 1], [F, 2], [F, 2],
  ]);

  it('P1：已听牌不碰', () => {
    const ai = new AIPlayer('P1', 'p1');
    ai.handTiles = tenpaiShanpon();
    expect(ai.decideCall('peng', tile(F, 2))).to.equal(false);
  });

  it('legacy：一律做（碰 / 杠 true，吃 undefined）', () => {
    const ai = new AIPlayer('legacy', 'legacy');
    ai.handTiles = tenpaiShanpon();
    expect(ai.decideCall('peng', tile(F, 2))).to.equal(true);
    expect(ai.decideCall('gang', tile(F, 2))).to.equal(true);
    expect(ai.decideCall('chi', tile(W, 4))).to.equal(undefined);
  });

  it('P1：吃返回最优组合下标', () => {
    const ai = new AIPlayer('P1', 'p1');
    ai.handTiles = hand([
      [W, 1], [W, 1], [W, 2], [W, 4], [S, 7], [S, 8], [S, 9],
      [P, 1], [P, 2], [P, 3], [F, 1], [F, 1], [F, 4],
    ]);
    expect(ai.decideCall('chi', tile(W, 3))).to.equal(1);
  });
});
```

- [ ] **Step 2: 写流程失败测试 `tests/majiang/p1-call-flow.test.ts`**

```ts
import { expect } from 'chai';
import sinon from 'sinon';
import { Game } from '../../src/majiang/core/game';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { TileManager } from '../../src/majiang/core/tile-manager';
import { AIPlayer } from '../../src/majiang/strategy/agents/ai-player';
import { GameEventHandler } from '../../src/majiang/ui/game-event-handler';

const W = TileType.WAN;
const S = TileType.TIAO;
const P = TileType.TONG;
const F = TileType.FENG;
const J = TileType.JIAN;

let nextId = 1;
function hand(spec: Array<[TileType, number]>): Tile[] {
  return spec.map(([type, value]) => new Tile(type, value, nextId++));
}
/** 13 张互不成对、不能对 3万 / 南 作任何响应的散牌 */
const junk = (): Tile[] => hand([
  [S, 1], [S, 4], [S, 7], [P, 2], [P, 5], [P, 8], [F, 3],
  [F, 4], [J, 1], [J, 2], [J, 3], [S, 9], [P, 9],
]);

/** 0 号座位出牌；p1Seat 为 P1，其余 legacy */
function table(hands: Tile[][], p1Seat: number) {
  const game = new Game();
  hands.forEach((h, i) => {
    const p = new AIPlayer(`AI${i}`, i === p1Seat ? 'p1' : 'legacy');
    p.handTiles = h;
    game.addPlayer(p);
  });
  game.setCurrentPlayerIndex(0);
  const players = game.getAllPlayers();
  const handler = new GameEventHandler(game, TileManager.getInstance(), players);
  return { handler, players };
}

describe('P1 鸣牌流程接入', () => {
  afterEach(() => sinon.restore());

  it('P1 一向听可碰南 → 调用 handlePeng', async () => {
    const p1Hand = hand([
      [W, 1], [W, 2], [W, 3], [S, 4], [S, 5], [S, 6],
      [P, 7], [P, 9], [F, 1], [F, 1], [F, 2], [F, 2], [F, 3],
    ]);
    const { handler, players } = table([junk(), junk(), p1Hand, junk()], 2);
    const peng = sinon.stub(handler, 'handlePeng').resolves(true);
    const handled = await handler.checkOtherPlayersResponse(new Tile(F, 2, nextId++));
    expect(handled).to.equal(true);
    expect(peng.calledOnceWith(players[2])).to.equal(true);
  });

  it('P1 拒碰 3万 后，下家 legacy 仍可吃', async () => {
    // P1：33万 456条 789筒 123筒 56万，听 4万/7万，碰 3万 不降向听
    const p1Hand = hand([
      [W, 3], [W, 3], [S, 4], [S, 5], [S, 6], [P, 7], [P, 8],
      [P, 9], [P, 1], [P, 2], [P, 3], [W, 5], [W, 6],
    ]);
    const nextHand = hand([
      [W, 1], [W, 2], [S, 1], [S, 4], [S, 7], [P, 2], [P, 5],
      [P, 8], [F, 3], [F, 4], [J, 1], [J, 2], [J, 3],
    ]);
    const { handler, players } = table([junk(), nextHand, p1Hand, junk()], 2);
    const peng = sinon.stub(handler, 'handlePeng').resolves(true);
    const chi = sinon.stub(handler, 'handleChi').resolves(true);
    const handled = await handler.checkOtherPlayersResponse(new Tile(W, 3, nextId++));
    expect(handled).to.equal(true);
    expect(peng.called).to.equal(false);
    expect(chi.calledOnce).to.equal(true);
    expect(chi.firstCall.args[0]).to.equal(players[1]);
    expect(chi.firstCall.args[2]).to.equal(undefined);
  });

  it('P1 作下家吃 3万：把最优组合下标传给 handleChi', async () => {
    const p1Hand = hand([
      [W, 1], [W, 1], [W, 2], [W, 4], [S, 7], [S, 8], [S, 9],
      [P, 1], [P, 2], [P, 3], [F, 1], [F, 1], [F, 4],
    ]);
    const { handler, players } = table([junk(), p1Hand, junk(), junk()], 1);
    const chi = sinon.stub(handler, 'handleChi').resolves(true);
    await handler.checkOtherPlayersResponse(new Tile(W, 3, nextId++));
    expect(chi.calledOnce).to.equal(true);
    expect(chi.firstCall.args[0]).to.equal(players[1]);
    expect(chi.firstCall.args[2]).to.equal(1);
  });

  it('P1 暗杠会升向听 → checkSpecialActions 不杠', async () => {
    const p1Hand = hand([
      [W, 1], [W, 1], [W, 1], [W, 1], [W, 2], [W, 3], [S, 4],
      [S, 5], [S, 6], [P, 7], [P, 8], [P, 9], [F, 1], [F, 2],
    ]);
    const { handler, players } = table([p1Hand, junk(), junk(), junk()], 0);
    players[0].lastDrawnTile = p1Hand[13];
    const gang = sinon.stub(handler, 'handleGang').resolves(true);
    const handled = await handler.checkSpecialActions(players[0]);
    expect(handled).to.equal(false);
    expect(gang.called).to.equal(false);
  });
});
```

- [ ] **Step 3: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/call-evaluator.test.ts tests/majiang/p1-call-flow.test.ts --timeout 20000`
Expected: FAIL — ts-node 报 `Property 'decideCall' does not exist on type 'AIPlayer'`

- [ ] **Step 4: `ai-player.ts` 新增 `decideCall`**

import 区第 9 行之后追加：

```ts
import { bestChiIndex, shouldGang, shouldPeng } from '../heuristics/call-evaluator';
```

第 41-43 行 `getDiscardStrategy` 方法之后追加：

```ts
  /** 鸣牌意愿：P1 按向听评估；其他策略一律做（吃返回 undefined 即沿用原选组） */
  public decideCall(action: 'peng' | 'gang', tile: Tile): boolean;
  public decideCall(action: 'chi', tile: Tile): number | undefined;
  public decideCall(action: 'peng' | 'gang' | 'chi', tile: Tile): boolean | number | undefined {
    if (this.discardStrategy !== 'p1') return action === 'chi' ? undefined : true;
    const sets = this.revealedSets ?? [];
    if (action === 'chi') return bestChiIndex(this.handTiles, sets, tile, this.ghostTile);
    if (action === 'peng') return shouldPeng(this.handTiles, sets, tile, this.ghostTile);
    return shouldGang(this.handTiles, sets, tile, this.ghostTile);
  }
```

- [ ] **Step 5: `game-event-handler.ts` 新增私有判定方法**

第 68-71 行 `getGhostTile` 之后追加：

```ts
  /** P1 评估后不碰 / 不杠时返回 true；人类与其他策略一律 false（照旧执行） */
  private aiDeclinesCall(player: Player, action: 'peng' | 'gang', tile: Tile): boolean {
    if (!(player instanceof AIPlayer)) return false;
    player.setGhostTile(this.game.ghostTile);
    return !player.decideCall(action, tile);
  }
```

- [ ] **Step 6: `checkSpecialActions` 自杠分支接入**

第 1118-1121 行替换为：

```ts
    // 检查是否可以杠牌
    const selfGang = RuleEngine.canGang(player, null, { currentPlayer: player, allPlayers: this.game.getAllPlayers() });
    if (selfGang.canGang) {
      possibleActions.push(PlayerAction.GANG);
    }
```

第 1137-1139 行替换为：

```ts
      } else if (
        possibleActions.includes(PlayerAction.GANG) &&
        !this.aiDeclinesCall(player, 'gang', selfGang.tiles![0])
      ) {
        selectedAction = PlayerAction.GANG;
```

（暗杠 / 补杠时 `canGang` 必带 `tiles`；`handleGang(player, null)` 按同一顺序先暗杠后补杠，目标一致。）

- [ ] **Step 7: `checkOtherPlayersResponse` 杠 / 碰 / 吃三段接入**

第 1400-1406 行（杠段 AI 分支）替换为：

```ts
      if (gangPlayer.type === PlayerType.AI) {
        if (this.aiDeclinesCall(gangPlayer, 'gang', discardedTile)) {
          debugLog(`AI玩家 ${gangPlayer.name} 评估后不杠`);
        } else {
          // AI玩家自动杠牌
          debugLog(`AI玩家 ${gangPlayer.name} 自动选择杠牌`);
          const gangSuccess = await this.handleGang(gangPlayer, discardedTile);
          if (gangSuccess) {
            return true;
          }
        }
```

第 1432-1438 行（碰段 AI 分支）替换为：

```ts
      if (pengPlayer.type === PlayerType.AI) {
        if (this.aiDeclinesCall(pengPlayer, 'peng', discardedTile)) {
          debugLog(`AI玩家 ${pengPlayer.name} 评估后不碰`);
        } else {
          // AI玩家自动碰牌
          debugLog(`AI玩家 ${pengPlayer.name} 自动选择碰牌`);
          const pengSuccess = await this.handlePeng(pengPlayer, discardedTile);
          if (pengSuccess) {
            return true;
          }
        }
```

第 1462-1468 行（吃段 AI 分支）替换为：

```ts
      if (nextPlayer.type === PlayerType.AI) {
        let chiIndex: number | undefined;
        if (nextPlayer instanceof AIPlayer) {
          nextPlayer.setGhostTile(this.game.ghostTile);
          chiIndex = nextPlayer.decideCall('chi', discardedTile);
        }
        if (chiIndex === -1) {
          debugLog(`AI玩家 ${nextPlayer.name} 评估后不吃`);
        } else {
          // AI玩家自动吃牌
          debugLog(`AI玩家 ${nextPlayer.name} 自动选择吃牌`);
          const chiSuccess = await this.handleChi(nextPlayer, discardedTile, chiIndex);
          if (chiSuccess) {
            return true;
          }
        }
```

三段的 `} else {` 人类分支保持原样。替换前先 Read 对应行确认行号未漂移（Step 5、6 会使后续行号下移约 6~8 行）。

- [ ] **Step 8: 运行确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/call-evaluator.test.ts tests/majiang/p1-call-flow.test.ts tests/majiang/discard-ranker.test.ts tests/majiang/api-game.test.ts tests/majiang/rob-kong-session.test.ts --timeout 30000`
Expected: 全部 PASS

- [ ] **Step 9: Commit（用户要求提交后再执行）**

```bash
git add src/majiang/strategy/agents/ai-player.ts src/majiang/ui/game-event-handler.ts \
  tests/majiang/call-evaluator.test.ts tests/majiang/p1-call-flow.test.ts
git commit -m "$(cat <<'EOF'
feat(majiang): P1 吃碰杠前先评估向听，拒绝时视为该座位过

EOF
)"
```

---

### Task 3: 第一步回归 + 1000 局闸门

**Files:**
- Create（运行生成）：`models/majiang/battle-p1-vs-legacy-1000-route-b-calls.json`
- Modify: `docs/superpowers/specs/2026-12-24-majiang-ai-route-b-calls-defense-design.md`（末尾追加「§6 结果」第一步行）

**Interfaces:**
- Consumes: Task 1-2 全部改动；评测输出 `matchup.p1WinRateAmongDecidedPct`、`matchup.decided`、`failed`
- Produces: 第一步实测胜局占比 `R1`（第二步闸门 = `R1 − 1.5`）

- [ ] **Step 1: 全量测试**

Run: `npm test`
Expected: 0 failing

- [ ] **Step 2: 冒烟 20 局，观察耗时**

Run: `time npx ts-node scripts/training/majiang/battle-p1-vs-legacy-1000.ts 20 /tmp/battle-route-b-calls-smoke-20.json`
Expected: 正常结束、`failed` 为 0；记录耗时，与路线 A 冒烟耗时对比，明显变慢（> 2 倍）先查 `bestAfterDiscard` 是否被异常高频调用

- [ ] **Step 3: 正式 1000 局**

Run: `npx ts-node scripts/training/majiang/battle-p1-vs-legacy-1000.ts 1000 models/majiang/battle-p1-vs-legacy-1000-route-b-calls.json`
Expected: 读取 `matchup.p1WinRateAmongDecidedPct`（记为 `R1`）、`matchup.decided`、`failed`

- [ ] **Step 4: 闸门判定（不调参、不改脚本口径）**

| `R1` | 动作 |
|------|------|
| ≥ 36.95 | 通过，进入 Step 5，再做第二步 |
| < 36.95 | 停下，用 superpowers:systematic-debugging 抽查 P1 实际鸣 / 不鸣（在 `aiDeclinesCall` 与吃段临时加 debugLog 统计），带数据回用户 |

- [ ] **Step 5: 规格末尾追加结果**

```markdown
## 6. 结果

| 步骤 | P1 胜局占比（1000 局） | 决出胜负局数 | 失败局数 | 闸门 | 产物 |
|------|----------------------|-------------|---------|------|------|
| 路线 A 基线 | 38.45% | — | — | — | `models/majiang/battle-p1-vs-legacy-1000-shanten-fix.json` |
| 第一步 吃碰杠决策 | <R1>% | <decided> | <failed> | ≥ 36.95 <通过 / 未通过> | `models/majiang/battle-p1-vs-legacy-1000-route-b-calls.json` |
```

- [ ] **Step 6: Commit（用户要求提交后再执行）**

```bash
git add docs/superpowers/specs/2026-12-24-majiang-ai-route-b-calls-defense-design.md \
  models/majiang/battle-p1-vs-legacy-1000-route-b-calls.json
git commit -m "$(cat <<'EOF'
docs(majiang): 记录路线 B 第一步（吃碰杠决策）1000 局胜率

EOF
)"
```

---

## 第二步：P1 后期防守

### Task 4: strategy · 危险模式判定 + 排序分支

**Files:**
- Create: `src/majiang/strategy/heuristics/defense-mode.ts`
- Modify: `src/majiang/strategy/heuristics/discard-ranker.ts:7-13`（`DiscardRankContext`）、`:113-119`（排序）
- Create: `tests/majiang/defense-mode.test.ts`

**Interfaces:**
- Consumes: 现有 `scoreDanger`（`discard-ranker.ts` 内部，不改）
- Produces（Task 5 依赖）：
  - `interface DefenseModeInput { tilesLeft: number; opponentMeldCounts: number[]; ownShanten: number }`
  - `isDefenseMode(input: DefenseModeInput): boolean`
  - `DiscardRankContext.defense?: boolean`

- [ ] **Step 1: 写失败测试 `tests/majiang/defense-mode.test.ts`**

```ts
import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { isDefenseMode } from '../../src/majiang/strategy/heuristics/defense-mode';
import { pickDiscardIndex } from '../../src/majiang/strategy/heuristics/discard-ranker';

const W = TileType.WAN;
const S = TileType.TIAO;
const P = TileType.TONG;
const F = TileType.FENG;
const J = TileType.JIAN;

let nextId = 1;
function hand(spec: Array<[TileType, number]>): Tile[] {
  return spec.map(([type, value]) => new Tile(type, value, nextId++));
}

/** 14 张散牌：向听 6（十三幺路线）；东是唯一现物 */
function scatteredHand(): Tile[] {
  return hand([
    [W, 1], [W, 4], [W, 7], [S, 2], [S, 5], [S, 8], [P, 3],
    [P, 6], [P, 9], [F, 1], [F, 2], [F, 3], [F, 4], [J, 1],
  ]);
}

describe('defense-mode · 开关条件', () => {
  const on = { tilesLeft: 24, opponentMeldCounts: [2, 0, 0], ownShanten: 2 };

  it('三条同时满足（含边界值）→ true', () => {
    expect(isDefenseMode(on)).to.equal(true);
  });

  it('牌墙还多 → false', () => {
    expect(isDefenseMode({ ...on, tilesLeft: 25 })).to.equal(false);
  });

  it('对手副露都不足两组 → false', () => {
    expect(isDefenseMode({ ...on, opponentMeldCounts: [1, 1, 1] })).to.equal(false);
  });

  it('自己一向听 → false（接近听牌继续进攻）', () => {
    expect(isDefenseMode({ ...on, ownShanten: 1 })).to.equal(false);
  });
});

describe('discard-ranker · 危险模式排序', () => {
  it('defense=true 时现物优先，即使打出后向听变差', () => {
    const handTiles = scatteredHand();
    const visibleDiscards = [new Tile(F, 1, nextId++)];
    const idx = pickDiscardIndex({ handTiles, revealedSets: [], visibleDiscards, defense: true });
    expect(handTiles[idx].type).to.equal(F);
    expect(handTiles[idx].value).to.equal(1);
  });

  it('defense 未开 / 为 false 时排序不变：不打会拆十三幺的东', () => {
    const handTiles = scatteredHand();
    const visibleDiscards = [new Tile(F, 1, nextId++)];
    const base = pickDiscardIndex({ handTiles, revealedSets: [], visibleDiscards });
    const off = pickDiscardIndex({ handTiles, revealedSets: [], visibleDiscards, defense: false });
    expect(off).to.equal(base);
    expect(handTiles[base].type === F && handTiles[base].value === 1).to.equal(false);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/defense-mode.test.ts --timeout 10000`
Expected: FAIL — `Cannot find module '../../src/majiang/strategy/heuristics/defense-mode'`

- [ ] **Step 3: 新建 `src/majiang/strategy/heuristics/defense-mode.ts`**

```ts
export interface DefenseModeInput {
  /** 牌墙剩余张数 */
  tilesLeft: number;
  /** 各对手副露组数（revealedSets.length） */
  opponentMeldCounts: number[];
  /** 自己出牌前（含刚摸的牌）的向听，已认本局鬼 */
  ownShanten: number;
}

/**
 * 后期防守开关：牌墙将尽 + 有对手已鸣两组 + 自己离听牌还远。
 * ponytail: 只看副露数与牌墙，不读对手弃牌节奏；升级路径为按对手弃牌推断听牌概率。
 */
export function isDefenseMode({ tilesLeft, opponentMeldCounts, ownShanten }: DefenseModeInput): boolean {
  return tilesLeft <= 24 && opponentMeldCounts.some((n) => n >= 2) && ownShanten >= 2;
}
```

- [ ] **Step 4: `discard-ranker.ts` 加 `defense` 分支**

第 11-12 行（`ghost?` 字段）之后追加字段：

```ts
  /** 后期防守：true 时危险度排第一（见 defense-mode.ts） */
  defense?: boolean;
```

排序（原第 113-119 行）的第一行之前插入一行，其余不动：

```ts
  scores.sort((a, b) => {
    if (ctx.defense && a.danger !== b.danger) return a.danger - b.danger;
    if (a.shantenAfter !== b.shantenAfter) return a.shantenAfter - b.shantenAfter;
    if (a.ukeire !== b.ukeire) return b.ukeire - a.ukeire;
    if (a.danger !== b.danger) return a.danger - b.danger;
    if (a.legacyValue !== b.legacyValue) return a.legacyValue - b.legacyValue;
    return a.index - b.index;
  });
```

- [ ] **Step 5: 运行确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/defense-mode.test.ts tests/majiang/discard-ranker.test.ts --timeout 20000`
Expected: 全部 PASS

- [ ] **Step 6: Commit（用户要求提交后再执行）**

```bash
git add src/majiang/strategy/heuristics/defense-mode.ts \
  src/majiang/strategy/heuristics/discard-ranker.ts tests/majiang/defense-mode.test.ts
git commit -m "$(cat <<'EOF'
feat(majiang): 新增后期危险模式判定，危险模式下出牌安全度优先

EOF
)"
```

---

### Task 5: AIPlayer.setTableInfo + 流程取桌面信息

**Files:**
- Modify: `src/majiang/ui/game-event-handler.ts`（第 69-71 行 `getGhostTile` 之后新增公开方法）
- Modify: `src/majiang/strategy/agents/ai-player.ts`（import 区；第 25-35 行字段与 setter；第 169 行 `handleDiscard`；第 308-311 行 P1 分支）
- Modify: `tests/majiang/defense-mode.test.ts`（追加测例）

**Interfaces:**
- Consumes: Task 4 的 `isDefenseMode`、`DiscardRankContext.defense`；`RuleEngine.calculateShanten(player: Player, ghost?: GhostIdentity | null): number`；`Game.getRemainingTiles(): number`
- Produces:
  - `GameEventHandler.collectTableInfo(self: Player): { tilesLeft: number; opponentMeldCounts: number[] }`
  - `AIPlayer.setTableInfo(info: { tilesLeft: number; opponentMeldCounts: number[] }): void`

- [ ] **Step 1: 在 `tests/majiang/defense-mode.test.ts` 追加失败测试**

文件顶部 import 区追加：

```ts
import { AIPlayer } from '../../src/majiang/strategy/agents/ai-player';
```

文件末尾追加：

```ts
describe('AIPlayer · 后期防守接入', () => {
  const late = { tilesLeft: 20, opponentMeldCounts: [2, 0, 0] };

  it('P1 危险模式下打现物东', () => {
    const ai = new AIPlayer('P1', 'p1');
    ai.handTiles = scatteredHand();
    ai.setVisibleDiscards([new Tile(F, 1, nextId++)]);
    ai.setTableInfo(late);
    const idx = ai.getAIMove();
    expect(ai.handTiles[idx].type).to.equal(F);
    expect(ai.handTiles[idx].value).to.equal(1);
  });

  it('P1 未设置桌面信息时退化为原排序（不打东）', () => {
    const ai = new AIPlayer('P1', 'p1');
    ai.handTiles = scatteredHand();
    ai.setVisibleDiscards([new Tile(F, 1, nextId++)]);
    const idx = ai.getAIMove();
    expect(ai.handTiles[idx].type === F && ai.handTiles[idx].value === 1).to.equal(false);
  });

  it('P1 牌墙还多时不进危险模式（不打东）', () => {
    const ai = new AIPlayer('P1', 'p1');
    ai.handTiles = scatteredHand();
    ai.setVisibleDiscards([new Tile(F, 1, nextId++)]);
    ai.setTableInfo({ ...late, tilesLeft: 60 });
    const idx = ai.getAIMove();
    expect(ai.handTiles[idx].type === F && ai.handTiles[idx].value === 1).to.equal(false);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/defense-mode.test.ts --timeout 10000`
Expected: FAIL — ts-node 报 `Property 'setTableInfo' does not exist on type 'AIPlayer'`

- [ ] **Step 3: `game-event-handler.ts` 新增窄 API**

第 69-71 行 `getGhostTile` 之后追加：

```ts
  /** 牌墙剩余张数与各对手副露组数，供 AI 判定后期防守；窄 API，不暴露整局 Game */
  public collectTableInfo(self: Player): { tilesLeft: number; opponentMeldCounts: number[] } {
    return {
      tilesLeft: this.game.getRemainingTiles(),
      opponentMeldCounts: this.game
        .getAllPlayers()
        .filter((p) => p.id !== self.id)
        .map((p) => p.revealedSets?.length ?? 0),
    };
  }
```

- [ ] **Step 4: `ai-player.ts` 接入**

import 区追加：

```ts
import { RuleEngine } from '../../core/rule-engine';
import { isDefenseMode } from '../heuristics/defense-mode';
```

第 27 行 `private ghostTile ...` 之后追加字段：

```ts
  private tableInfo: { tilesLeft: number; opponentMeldCounts: number[] } | null = null;
```

第 33-35 行 `setGhostTile` 之后追加：

```ts
  public setTableInfo(info: { tilesLeft: number; opponentMeldCounts: number[] }): void {
    this.tableInfo = { tilesLeft: info.tilesLeft, opponentMeldCounts: [...info.opponentMeldCounts] };
  }
```

`handleDiscard` 第 169 行 `this.setVisibleDiscards(...)` 之后追加：

```ts
    this.setTableInfo(gameEventHandler.collectTableInfo(this));
```

`getAIMove` P1 分支（原第 308-311 行 `const index = pickDiscardIndex(ctx, ...)`）替换为：

```ts
      const defense = this.tableInfo !== null && isDefenseMode({
        ...this.tableInfo,
        ownShanten: RuleEngine.calculateShanten(this, this.ghostTile),
      });
      const index = pickDiscardIndex(
        { ...ctx, defense },
        (i, tile) => this.evaluateTileValue(tile, i)
      );
```

legacy / P2 分支与 `pickFallbackDiscardIndex` 不传 `defense`。

- [ ] **Step 5: 运行确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/defense-mode.test.ts tests/majiang/discard-ranker.test.ts tests/majiang/ai-player-p2.test.ts tests/majiang/ting-ghost-and-discard-guard.test.ts tests/majiang/p1-call-flow.test.ts --timeout 30000`
Expected: 全部 PASS

- [ ] **Step 6: Commit（用户要求提交后再执行）**

```bash
git add src/majiang/ui/game-event-handler.ts src/majiang/strategy/agents/ai-player.ts \
  tests/majiang/defense-mode.test.ts
git commit -m "$(cat <<'EOF'
feat(majiang): P1 出牌时按牌墙与对手副露判定后期防守

EOF
)"
```

---

### Task 6: 第二步回归 + 1000 局闸门 + 回写规格

**Files:**
- Create（运行生成）：`models/majiang/battle-p1-vs-legacy-1000-route-b-defense.json`
- Modify: `docs/superpowers/specs/2026-12-24-majiang-ai-route-b-calls-defense-design.md`（顶部「状态」行；§6 结果表追加第二步行）

**Interfaces:**
- Consumes: Task 1-5 全部改动；Task 3 的 `R1`
- Produces: 第二步实测 `R2` + 最终闸门结论（交用户）

- [ ] **Step 1: 全量测试**

Run: `npm test`
Expected: 0 failing

- [ ] **Step 2: 冒烟 20 局**

Run: `time npx ts-node scripts/training/majiang/battle-p1-vs-legacy-1000.ts 20 /tmp/battle-route-b-defense-smoke-20.json`
Expected: 正常结束、`failed` 为 0；耗时与 Task 3 冒烟相近

- [ ] **Step 3: 正式 1000 局**

Run: `npx ts-node scripts/training/majiang/battle-p1-vs-legacy-1000.ts 1000 models/majiang/battle-p1-vs-legacy-1000-route-b-defense.json`
Expected: 读取 `matchup.p1WinRateAmongDecidedPct`（记为 `R2`）、`matchup.decided`、`failed`

- [ ] **Step 4: 闸门判定（不调参、不改阈值、不改脚本口径）**

| 条件 | 动作 |
|------|------|
| `R2 ≥ R1 − 1.5` 且 `R2 ≥ 40` | 达标，进入 Step 5 |
| `R2 ≥ R1 − 1.5` 但 `R2 < 40` | 进入 Step 5 记录数据，停下带数据回用户决定（如路线 C） |
| `R2 < R1 − 1.5` | 停下，用 superpowers:systematic-debugging 抽查危险模式触发频率与该模式下的放铳局，带数据回用户 |

- [ ] **Step 5: 回写规格**

顶部状态行改为（按实测填写）：

```markdown
> **状态**：已实施（2026-12-24）；第一步 <R1>%，第二步 <R2>%（闸门：<达标 / 待用户决定 / 继续排查>）
```

§6 结果表追加一行：

```markdown
| 第二步 后期防守 | <R2>% | <decided> | <failed> | ≥ <R1 − 1.5> 且 ≥ 40 <达标 / 未达标> | `models/majiang/battle-p1-vs-legacy-1000-route-b-defense.json` |
```

- [ ] **Step 6: Commit（用户要求提交后再执行）**

```bash
git add docs/superpowers/specs/2026-12-24-majiang-ai-route-b-calls-defense-design.md \
  docs/superpowers/plans/2026-12-24-majiang-ai-route-b-calls-defense-plan.md \
  models/majiang/battle-p1-vs-legacy-1000-route-b-defense.json
git commit -m "$(cat <<'EOF'
docs(majiang): 记录路线 B 第二步（后期防守）1000 局胜率

EOF
)"
```

---

## 规格覆盖核对

| 规格条目 | 落在 |
|---------|------|
| §3.1 碰 / 吃降向听才鸣、多吃法选最优、杠不升向听 | Task 1 |
| §3.2 `isDefenseMode` 三条件 + `ponytail:` 注释 | Task 4 |
| §3.3 `defense?` 排序分支、非危险模式不变 | Task 4 |
| §3.4 `setTableInfo`、P1 填 `defense`、`decideCall` | Task 2、Task 5 |
| §3.5 杠 / 碰 / 吃 / 自杠 AI 分支接入、吃传组合下标、人类与胡分支不改 | Task 2 |
| §3.6 legacy / P2 / 人类托管不变 | Task 2（`decideCall` 非 P1 一律做）、Task 5（只 P1 分支传 `defense`） |
| §4 拒碰后下家仍可吃；`getAIMove` 直调无桌面信息退化 | Task 2 流程测例、Task 5「未设置桌面信息」测例 |
| §4 性能观察 | Task 3、Task 6 冒烟计时 |
| §2 两步闸门 36.95 / `R1 − 1.5` 且 40 | Task 3、Task 6 |
