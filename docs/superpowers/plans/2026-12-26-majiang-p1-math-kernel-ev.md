# 麻将 P1 接入 mahjong-math-kernel 期望值选牌 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 给 P1（第一档启发式电脑）增加可关闭的期望值选牌：开关打开后按胡牌概率减点炮概率选牌，允许为了安全打出更差向听的牌；默认关闭，且默认参数下与现版逐局一致。

**Architecture:** 新建纯 TypeScript 模块 `p1-math-kernel-ev.ts`，只移植开源库 [ququdu/mahjong-math-kernel](https://github.com/ququdu/mahjong-math-kernel)（MIT）里广东推倒和的简化公式。向听和有效牌继续调用本仓现有函数。`AIPlayer` 仅在 `evDiscard === 1` 且牌墙剩余已知时走新路径；否则仍走现版 `pickDiscardIndex`。试用策略 `p2` 的 `ev-discard-evaluator.ts` 不动。

**Tech Stack:** TypeScript、mocha + chai（`npm test`）、ts-node 评测（`scripts/training/majiang/selfplay/`，只读引用）。

设计文档：`docs/superpowers/specs/2026-12-26-majiang-p1-math-kernel-ev-design.md`

## Global Constraints

- `P1Params.evDiscard` 取整数 0 或 1；`P1_PARAM_SPACE.evDiscard = { min: 0, max: 1, step: 1 }`；`DEFAULT_P1_PARAMS.evDiscard = 0`。
- 本轮评测只对比关闭和打开，不做多档扫描。`shapeLookahead` 与 `ukeireTolerance` 保持默认 0。
- 打开后，防守阈值、危险度三档、容差、好形权重都不再参与这一手出牌。吃、碰、杠仍走现有判断。
- 不改 `src/majiang/core/`、`call-evaluator.ts`、`defense-mode.ts`、`ev-discard-evaluator.ts`。
- 不把 `evDiscard` 纳入本轮自对弈爬山；本轮禁止启动 `selfplay-loop.ts`。
- `scripts/training/` 默认不改。若新增参数字段导致现有快照测试失败，先停下来说明，经用户同意后再改训练脚本里的渲染。
- `p1-default-params.ts` 在效果通过并获用户确认前保持 `evDiscard: 0`。
- 默认参数下，种子 1~200 共 800 局，逐局胜者与改动前一致。
- 速度：`evDiscard = 1` 时，种子 1~500 共 2000 局，耗时不超过关闭时的 2 倍。超出则加 `ponytail:` 注释写明上限与优化方向，不靠牺牲正确性换速度。
- 晋级门槛：对 3 个现版 P1 的 95% 置信区间下限 > 25%，且对 3 个旧版 AI 胜率 ≥ 39.77%。若对 P1 的下限刚过线且不超过 25.10%，再用种子 2501~5000 复测 1 万局。
- 评测脚本放在临时目录，不入库。同时最多跑 2 个评测进程。
- 全量测试用 `npm test` / `npm run test:unit`。单文件用下面这条命令；`npx mocha -r ts-node/register` 会报 ERR_MODULE_NOT_FOUND，`npm run test:unit -- --grep` 也不会过滤用例：
  `node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('<file>')); m.run(f=>process.exitCode=f?1:0)"`
- 不提交，除非用户明确授权；提交说明用中文，提交后必须 `git push`。
- `.superpowers/sdd/.gitignore` 的既有未提交改动保持不动。

公式来源与接入位置：

```mermaid
graph TB
  A["P1 准备出牌"] --> B{"evDiscard 是否为 1"}
  B -->|否| C["现版向听排序与防守"]
  B -->|是| D{"牌墙剩余是否已知"}
  D -->|否| C
  D -->|是| E["逐张计算胡牌概率与点炮概率"]
  E --> F["期望值等于胡牌收益减点炮损失"]
  F --> G["期望值 向听 有效牌 下标依次比较"]
  G --> H["现有鬼牌过滤"]
  C --> H
```

## File Structure

| 文件 | 动作 | 职责 |
|---|---|---|
| `src/majiang/strategy/heuristics/p1-params.ts` | 修改 | 增加 `evDiscard` 字段与搜索范围 |
| `src/majiang/strategy/heuristics/p1-default-params.ts` | 修改 | 默认值增加 `evDiscard: 0`，键顺序与 `P1_PARAM_SPACE` 一致 |
| `src/majiang/strategy/heuristics/p1-math-kernel-ev.ts` | 新建 | 危险度、胡牌概率、点炮概率、期望值、选牌；文件头注明来源与 MIT |
| `src/majiang/strategy/heuristics/index.ts` | 修改 | 导出新模块的公开函数与类型 |
| `src/majiang/strategy/agents/ai-player.ts` | 修改 | 开关打开且牌墙已知时改走新选牌 |
| `tests/majiang/p1-params.test.ts` | 修改 | 默认值与搜索范围断言补上 `evDiscard` |
| `tests/majiang/p1-math-kernel-ev.test.ts` | 新建 | 规格 §3 的 6 条单元测试，外加公式定点 |
| `docs/superpowers/specs/2026-12-26-majiang-p1-math-kernel-ev-design.md` | 修改 | 评测跑完后补记结果 |
| `/tmp/majiang-ev/eval-ev.ts` | 新建（不入库） | 开关打开后的速度与效果评测 |

不改：`discard-ranker.ts`、`ev-discard-evaluator.ts`、`call-evaluator.ts`、`defense-mode.ts`、`src/majiang/core/`、`scripts/training/`。

---

### Task 0: 录制改动前 800 局基准

**Files:**
- Create（临时，不入库）: `/tmp/majiang-selfplay/before-ev-800.json`

**Interfaces:**
- Consumes: `scripts/training/majiang/selfplay/record-winners.ts`（挑战者固定为当前默认参数 P1）
- Produces: 800 局逐局胜者 JSON，供 Task 4 对比

- [ ] **Step 1: 确认工作区没有本计划的源码改动**

Run: `git status --short src/majiang tests/majiang`
Expected: 无本计划相关输出。`.superpowers/sdd/.gitignore` 的既有改动忽略。

- [ ] **Step 2: 导出基准**

Run:
```bash
mkdir -p /tmp/majiang-selfplay
npx ts-node --transpile-only scripts/training/majiang/selfplay/record-winners.ts 1 200 p1 /tmp/majiang-selfplay/before-ev-800.json 2
```
Expected: `写入 800 局，用时 … 秒 → /tmp/majiang-selfplay/before-ev-800.json`

本步必须在任何 `src/majiang` 改动之前完成。

---

### Task 1: 新增参数 `evDiscard`（默认关闭）

**Files:**
- Modify: `src/majiang/strategy/heuristics/p1-params.ts`
- Modify: `src/majiang/strategy/heuristics/p1-default-params.ts`
- Test: `tests/majiang/p1-params.test.ts`
- Test: `tests/majiang/selfplay-tuning.test.ts`（只跑，不改）

**Interfaces:**
- Produces: `P1Params.evDiscard: number`，取值 0 或 1；`P1_PARAM_SPACE.evDiscard = { min: 0, max: 1, step: 1 }`；`DEFAULT_P1_PARAMS.evDiscard = 0`

- [ ] **Step 1: 先改测试期望**

在 `tests/majiang/p1-params.test.ts` 的「默认值与改造前写死的数一致」里，`shapeLookahead: 0,` 后加一行：

```ts
      evDiscard: 0,
```

在「搜索范围与设计文档一致」里，`shapeLookahead: { min: 0, max: 4, step: 1 },` 后加一行：

```ts
      evDiscard: { min: 0, max: 1, step: 1 },
```

- [ ] **Step 2: 运行单测，确认失败**

Run:
```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-params.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```
Expected: FAIL（默认值对象与搜索范围对象缺少 `evDiscard`）。

- [ ] **Step 3: 写入参数定义**

`src/majiang/strategy/heuristics/p1-params.ts` 的 `P1Params` 在 `shapeLookahead` 后增加：

```ts
  /** 是否用期望值选牌：0 关闭（默认），1 打开。打开后本手不再走防守阈值、三档危险度、容差、好形权重 */
  evDiscard: number;
```

`P1_PARAM_SPACE` 在 `shapeLookahead` 后增加：

```ts
  evDiscard: { min: 0, max: 1, step: 1 },
```

`src/majiang/strategy/heuristics/p1-default-params.ts` 在 `shapeLookahead: 0,` 后增加：

```ts
  evDiscard: 0,
```

键顺序必须与 `Object.keys(P1_PARAM_SPACE)` 一致，因为 `renderDefaultParamsFile` 按该顺序渲染默认文件。

- [ ] **Step 4: 再跑参数单测与快照测试**

Run:
```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-params.test.ts')); m.addFile(require('path').resolve('tests/majiang/selfplay-tuning.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```
Expected: PASS。

若 `selfplay · 写回默认参数` 失败，立即停下，把失败 diff 交给用户，经同意后再改 `scripts/training/majiang/selfplay/report.ts`。本步不得自行改训练脚本。

- [ ] **Step 5: 跑一遍现有 P1 相关单测，确认默认关闭时行为未变**

Run:
```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); ['tests/majiang/p1-params.test.ts','tests/majiang/discard-ranker.test.ts','tests/majiang/defense-mode.test.ts','tests/majiang/ghost-discard.test.ts'].forEach(f=>m.addFile(require('path').resolve(f))); m.run(f=>process.exitCode=f?1:0)"
```
Expected: PASS。此时出牌路径尚未接入新模块，默认行为必须与改动前相同。

---

### Task 2: 实现期望值公式模块

**Files:**
- Create: `src/majiang/strategy/heuristics/p1-math-kernel-ev.ts`
- Create: `tests/majiang/p1-math-kernel-ev.test.ts`
- Modify: `src/majiang/strategy/heuristics/index.ts`

**Interfaces:**
- Consumes: `calculateShanten(handTiles, meldCount, ghost)`（`src/majiang/core/shanten.ts`）；`countUkeireForHand(rest, meldCount, base, seen, ghost)`（`discard-ranker.ts`）；`DiscardRankContext`；`chooseDiscardIndexRespectingGhost`
- Produces:
  - `MathKernelEvContext extends DiscardRankContext { tilesLeft: number }`
  - `MathKernelEvScore { index, tile, shantenAfter, ukeire, danger, winProb, dealProb, ev }`
  - `unseenTileCount(seen: Map<string, number>): number`
  - `turnFromDiscards(visibleDiscards?: Tile[]): number`
  - `mathKernelDanger(tile: Tile, ctx: DiscardRankContext, turn: number): number`
  - `dealInProbability(danger: number, turn: number): number`
  - `winProbability(shantenAfter: number, ukeire: number, tilesLeft: number, unseen: number): number`
  - `expectedValue(winProb: number, dealProb: number): number`
  - `compareMathKernelEvCandidates(a: MathKernelEvScore, b: MathKernelEvScore): number`
  - `scoreMathKernelEvCandidates(ctx: MathKernelEvContext): MathKernelEvScore[]`
  - `pickDiscardIndexByMathKernelEv(ctx: MathKernelEvContext): number`

- [ ] **Step 1: 先写公式与选牌失败测试**

新建 `tests/majiang/p1-math-kernel-ev.test.ts`：

```ts
import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { pickDiscardIndex } from '../../src/majiang/strategy/heuristics/discard-ranker';
import { DEFAULT_P1_PARAMS } from '../../src/majiang/strategy/heuristics/p1-params';
import {
  compareMathKernelEvCandidates,
  dealInProbability,
  mathKernelDanger,
  pickDiscardIndexByMathKernelEv,
  scoreMathKernelEvCandidates,
  turnFromDiscards,
  unseenTileCount,
  winProbability,
} from '../../src/majiang/strategy/heuristics/p1-math-kernel-ev';
import { AIPlayer } from '../../src/majiang/strategy/agents/ai-player';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import { Player, PlayerType } from '../../src/majiang/core/player';

const W = TileType.WAN, S = TileType.TIAO, P = TileType.TONG, F = TileType.FENG, J = TileType.JIAN;
let nextId = 1;
const tiles = (spec: Array<[TileType, number]>) => spec.map(([t, v]) => new Tile(t, v, nextId++));
const key = (t: Tile) => `${t.type}-${t.value}`;

/** 打 5万 可听牌但 5万 是中张；打南风更安全，但打出后向听更差。 */
function saferWorseShantenHand(): Tile[] {
  nextId = 1;
  return tiles([
    [W, 1], [W, 1], [W, 1],
    [S, 2], [S, 3], [S, 4],
    [P, 2], [P, 3], [P, 4],
    [F, 2], [F, 2], [F, 2],
    [W, 5], [W, 9],
  ]);
}

function afterDiscard(hand: Tile[], index: number): Player {
  const player = new Player(0, 'probe', PlayerType.AI);
  player.handTiles = hand.filter((_, i) => i !== index).map((tile) => tile.clone());
  return player;
}

describe('p1-math-kernel-ev · 公式', () => {
  it('未见牌总数按每种牌最多 4 张扣减', () => {
    const seen = new Map<string, number>([[key(new Tile(W, 1, 1)), 4], [key(new Tile(W, 2, 2)), 1]]);
    expect(unseenTileCount(seen)).to.equal(136 - 4 - 1);
  });

  it('巡目由全场弃牌张数推算', () => {
    expect(turnFromDiscards([])).to.equal(1);
    expect(turnFromDiscards(tiles([[W, 1], [W, 2], [W, 3]]))).to.equal(1);
    expect(turnFromDiscards(tiles([[W, 1], [W, 2], [W, 3], [W, 4]]))).to.equal(2);
  });

  it('四张都已明面出现的牌，危险度为 0', () => {
    nextId = 1;
    const five = new Tile(P, 5, nextId++);
    const visibleDiscards = tiles([[P, 5], [P, 5], [P, 5]]);
    const ctx = { handTiles: [five], revealedSets: [], visibleDiscards };
    expect(mathKernelDanger(five, ctx, 1)).to.equal(0);
  });

  it('桌上只出现过一次、仍有剩余的数牌，危险度大于 0', () => {
    nextId = 1;
    const five = new Tile(P, 5, nextId++);
    const ctx = { handTiles: [five], revealedSets: [], visibleDiscards: [new Tile(P, 5, nextId++)] };
    expect(mathKernelDanger(five, ctx, 1)).to.be.above(0);
  });

  it('中张基础危险度与剩余张数折扣', () => {
    nextId = 1;
    const five = new Tile(P, 5, nextId++);
    const ctx = { handTiles: [five], revealedSets: [], visibleDiscards: [] };
    expect(mathKernelDanger(five, ctx, 1)).to.equal(0.55 * 0.95);
  });

  it('字牌按场上已见张数衰减，不含自己手里未打出的张', () => {
    nextId = 1;
    const east = new Tile(F, 1, nextId++);
    const inHandOnly = { handTiles: [east, new Tile(F, 1, nextId++)], revealedSets: [], visibleDiscards: [] };
    const oneOnTable = { handTiles: [east], revealedSets: [], visibleDiscards: [new Tile(F, 1, nextId++)] };
    expect(mathKernelDanger(east, inHandOnly, 1)).to.equal(0.20 * 0.80);
    expect(mathKernelDanger(east, oneOnTable, 1)).to.equal(0.20 * 0.80 * 0.75);
  });

  it('巡目大于 6 时危险度抬升，并限制在 0 到 1', () => {
    nextId = 1;
    const five = new Tile(P, 5, nextId++);
    const ctx = { handTiles: [five], revealedSets: [], visibleDiscards: [] };
    expect(mathKernelDanger(five, ctx, 7)).to.equal(Math.min(1, 0.55 * 0.95 * 1.1));
  });

  it('三家点炮概率按互不影响合并', () => {
    expect(dealInProbability(0, 1)).to.equal(0);
    expect(dealInProbability(0.55, 1)).to.equal(1 - Math.pow(1 - 0.55 * 0.10, 3));
  });

  it('已和牌的胡牌概率为 1，有效牌为 0 时为 0', () => {
    expect(winProbability(-1, 4, 40, 80)).to.equal(1);
    expect(winProbability(0, 0, 40, 80)).to.equal(0);
  });

  it('听牌后每巡回用待牌张数命中，分母用未见牌数', () => {
    expect(winProbability(0, 4, 40, 80)).to.equal(1 - Math.pow(0.95, 10));
  });

  it('牌墙已空时不再增加胡牌概率', () => {
    expect(winProbability(0, 4, 0, 80)).to.equal(0);
  });
});

describe('p1-math-kernel-ev · 选牌', () => {
  it('evDiscard = 0 时，同一手牌的出牌选择与现版一致', () => {
    const handTiles = saferWorseShantenHand();
    const current = pickDiscardIndex({ handTiles, revealedSets: [], visibleDiscards: [] });
    const withOff = pickDiscardIndex({
      handTiles,
      revealedSets: [],
      visibleDiscards: [],
      params: { ...DEFAULT_P1_PARAMS, evDiscard: 0 },
    });
    expect(withOff).to.equal(current);
    expect(handTiles[current].type).to.equal(W);
    expect(handTiles[current].value).to.equal(5);
  });

  it('开关打开时，选更安全但向听更差的南风，而不是听牌却更危险的 5万', () => {
    const handTiles = saferWorseShantenHand();
    const ctx = {
      handTiles,
      revealedSets: [],
      visibleDiscards: [] as Tile[],
      tilesLeft: 56,
      params: { ...DEFAULT_P1_PARAMS, evDiscard: 1 },
    };
    const scores = scoreMathKernelEvCandidates(ctx);
    const five = scores.find((s) => s.tile.type === W && s.tile.value === 5)!;
    const south = scores.find((s) => s.tile.type === F && s.tile.value === 2)!;
    expect(five.shantenAfter).to.equal(0);
    expect(south.shantenAfter).to.equal(1);
    expect(south.danger).to.be.below(five.danger);
    expect(south.ev).to.be.above(five.ev);
    const idx = pickDiscardIndexByMathKernelEv(ctx);
    expect(handTiles[idx].type).to.equal(F);
    expect(handTiles[idx].value).to.equal(2);
  });

  it('期望值相同的两张牌，按向听、有效牌、下标决胜', () => {
    const tile = new Tile(W, 5, 1);
    const a = { index: 3, tile, shantenAfter: 1, ukeire: 8, danger: 0.2, winProb: 0.3, dealProb: 0.1, ev: 0.8 };
    const b = { index: 1, tile, shantenAfter: 0, ukeire: 4, danger: 0.2, winProb: 0.3, dealProb: 0.1, ev: 0.8 };
    const c = { index: 2, tile, shantenAfter: 0, ukeire: 6, danger: 0.2, winProb: 0.3, dealProb: 0.1, ev: 0.8 };
    const d = { index: 0, tile, shantenAfter: 0, ukeire: 6, danger: 0.2, winProb: 0.3, dealProb: 0.1, ev: 0.8 };
    expect(compareMathKernelEvCandidates(a, b)).to.be.above(0);
    expect(compareMathKernelEvCandidates(b, c)).to.be.above(0);
    expect(compareMathKernelEvCandidates(c, d)).to.be.above(0);
    const closeA = { ...a, shantenAfter: 0, ukeire: 6, index: 4, ev: 0.8000000000000002 };
    const closeB = { ...d, ev: 0.8 };
    expect(compareMathKernelEvCandidates(closeA, closeB)).to.be.below(0);
  });
});

describe('p1-math-kernel-ev · 鬼牌', () => {
  const GHOST_EAST = { type: TileType.FENG, value: 1 };
  function tingPlusJunk(): Tile[] {
    nextId = 1;
    return tiles([
      [W, 1], [W, 2], [W, 3],
      [W, 4], [W, 5], [W, 6],
      [W, 7], [W, 8], [W, 9],
      [P, 1], [P, 2],
      [F, 1], [F, 2],
      [F, 3],
    ]);
  }

  it('有鬼时，仍不优先打鬼', () => {
    const handTiles = tingPlusJunk();
    const idx = pickDiscardIndexByMathKernelEv({
      handTiles,
      revealedSets: [],
      visibleDiscards: [],
      ghost: GHOST_EAST,
      tilesLeft: 56,
      params: { ...DEFAULT_P1_PARAMS, evDiscard: 1 },
    });
    expect(handTiles[idx].type === F && handTiles[idx].value === 1).to.equal(false);
  });

  it('鬼局里优先选打出后仍听的张', () => {
    const handTiles = tingPlusJunk();
    const idx = pickDiscardIndexByMathKernelEv({
      handTiles,
      revealedSets: [],
      visibleDiscards: [],
      ghost: GHOST_EAST,
      tilesLeft: 56,
      params: { ...DEFAULT_P1_PARAMS, evDiscard: 1 },
    });
    expect(RuleEngine.isTing(afterDiscard(handTiles, idx), GHOST_EAST)).to.equal(true);
  });
});

describe('AIPlayer · 期望值开关接入', () => {
  it('默认参数下 P1 仍打 5万', () => {
    const ai = new AIPlayer('P1关', 'p1');
    ai.handTiles = saferWorseShantenHand();
    ai.setTableInfo({ tilesLeft: 56, opponentMeldCounts: [0, 0, 0] });
    const picked = ai.handTiles[ai.getAIMove()];
    expect(picked.type).to.equal(W);
    expect(picked.value).to.equal(5);
  });

  it('打开开关且牌墙已知时改打南风', () => {
    const ai = new AIPlayer('P1开', 'p1');
    ai.handTiles = saferWorseShantenHand();
    ai.setP1Params({ ...DEFAULT_P1_PARAMS, evDiscard: 1 });
    ai.setTableInfo({ tilesLeft: 56, opponentMeldCounts: [0, 0, 0] });
    const picked = ai.handTiles[ai.getAIMove()];
    expect(picked.type).to.equal(F);
    expect(picked.value).to.equal(2);
  });

  it('打开开关但牌墙未知时退回现版 P1', () => {
    const ai = new AIPlayer('P1回退', 'p1');
    ai.handTiles = saferWorseShantenHand();
    ai.setP1Params({ ...DEFAULT_P1_PARAMS, evDiscard: 1 });
    const picked = ai.handTiles[ai.getAIMove()];
    expect(picked.type).to.equal(W);
    expect(picked.value).to.equal(5);
  });
});
```

- [ ] **Step 2: 运行新测试，确认失败**

Run:
```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-math-kernel-ev.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```
Expected: FAIL，报错找不到 `p1-math-kernel-ev` 模块。

- [ ] **Step 3: 写入公式与选牌模块**

新建 `src/majiang/strategy/heuristics/p1-math-kernel-ev.ts`，全文如下。公式来自 mahjong-math-kernel 的 `safety.tile_danger`、`strategy.candidate_win_prob`、`probability.win_probability_curve`、`strategy.deal_probability`；本仓不跑完整进张链，听牌级固定 10 张待牌，胡牌分与点炮分都取 4。

```ts
/**
 * P1 期望值选牌。公式移植自 ququdu/mahjong-math-kernel（MIT）：
 * https://github.com/ququdu/mahjong-math-kernel
 * 本文件只实现广东推倒和的简化逐巡模型，不依赖界面，不改核心规则层。
 */
import { Tile, TileType } from '../../core/tile';
import { calculateShanten } from '../../core/shanten';
import {
  DiscardRankContext,
  chooseDiscardIndexRespectingGhost,
  countUkeireForHand,
} from './discard-ranker';

export interface MathKernelEvContext extends DiscardRankContext {
  /** 牌墙剩余张数；调用方保证已知 */
  tilesLeft: number;
}

export interface MathKernelEvScore {
  index: number;
  tile: Tile;
  shantenAfter: number;
  ukeire: number;
  danger: number;
  winProb: number;
  dealProb: number;
  ev: number;
}

const WIN_POINTS = 4;
const DEAL_POINTS = 4;
const ASSUMED_TENPAI_WAITS = 10;
const TENPAI_BASE = 0.10;
const TENPAI_GROWTH = 0.05;
const TENPAI_CAP = 0.85;
const LEFT_DISCOUNT: Record<number, number> = { 1: 0.55, 2: 0.80, 3: 0.95, 4: 1 };

const ALL_KINDS: Array<[TileType, number]> = [
  ...[TileType.WAN, TileType.TIAO, TileType.TONG].flatMap((type) =>
    Array.from({ length: 9 }, (_, i) => [type, i + 1] as [TileType, number])
  ),
  ...Array.from({ length: 4 }, (_, i) => [TileType.FENG, i + 1] as [TileType, number]),
  ...Array.from({ length: 3 }, (_, i) => [TileType.JIAN, i + 1] as [TileType, number]),
];

function tileKey(t: Tile): string {
  return `${t.type}-${t.value}`;
}

function isHonor(tile: Tile): boolean {
  return tile.type === TileType.FENG || tile.type === TileType.JIAN;
}

function addSeen(seen: Map<string, number>, tiles: Tile[] | undefined): void {
  for (const t of tiles ?? []) seen.set(tileKey(t), (seen.get(tileKey(t)) ?? 0) + 1);
}

/** 已见：自己手牌、自己副露、全场弃牌、对手副露。打出前的 14 张都算已见，与现版有效牌扣减一致。 */
export function countSeenIncludingHand(ctx: DiscardRankContext): Map<string, number> {
  const seen = new Map<string, number>();
  addSeen(seen, ctx.handTiles);
  addSeen(seen, ctx.revealedSets.flatMap((s) => s.tiles));
  addSeen(seen, ctx.visibleDiscards);
  addSeen(seen, ctx.visibleMelds);
  return seen;
}

export function unseenTileCount(seen: Map<string, number>): number {
  let total = 0;
  for (const [type, value] of ALL_KINDS) {
    total += Math.max(0, 4 - (seen.get(`${type}-${value}`) ?? 0));
  }
  return total;
}

export function turnFromDiscards(visibleDiscards?: Tile[]): number {
  return Math.floor((visibleDiscards?.length ?? 0) / 4) + 1;
}

function tableSeenCount(tile: Tile, ctx: DiscardRankContext): number {
  const key = tileKey(tile);
  const table = [
    ...ctx.revealedSets.flatMap((s) => s.tiles),
    ...(ctx.visibleDiscards ?? []),
    ...(ctx.visibleMelds ?? []),
  ];
  return table.filter((t) => tileKey(t) === key).length;
}

function baseDanger(tile: Tile): number {
  if (isHonor(tile)) return 0.20;
  if (tile.value === 1 || tile.value === 9) return 0.22;
  if (tile.value === 2 || tile.value === 8) return 0.34;
  if (tile.value === 3 || tile.value === 7) return 0.44;
  return 0.55;
}

export function mathKernelDanger(tile: Tile, ctx: DiscardRankContext, turn: number): number {
  const seen = countSeenIncludingHand(ctx);
  const left = Math.max(0, 4 - (seen.get(tileKey(tile)) ?? 0));
  if (left <= 0) return 0;
  let danger = baseDanger(tile) * (LEFT_DISCOUNT[left] ?? 1);
  if (isHonor(tile)) danger *= Math.pow(0.75, tableSeenCount(tile, ctx));
  if (turn > 6) danger *= 1 + 0.10 * (turn - 6);
  return Math.min(1, Math.max(0, danger));
}

export function opponentTenpaiRate(turn: number): number {
  return Math.min(TENPAI_CAP, TENPAI_BASE + TENPAI_GROWTH * Math.max(0, turn - 1));
}

export function dealInProbability(danger: number, turn: number): number {
  const one = danger * opponentTenpaiRate(turn);
  return 1 - Math.pow(1 - one, 3);
}

export function winProbability(
  shantenAfter: number,
  ukeire: number,
  tilesLeft: number,
  unseen: number
): number {
  if (shantenAfter < 0) return 1;
  if (ukeire <= 0) return 0;
  const rounds = Math.max(3, Math.floor(tilesLeft / 4));
  const levels = shantenAfter <= 0
    ? [ukeire]
    : [...Array(shantenAfter).fill(ukeire), ASSUMED_TENPAI_WAITS];
  const denom = unseen > 0 ? unseen : 1;
  const n = levels.length;
  let state = Array(n).fill(0);
  state[0] = 1;
  let cumWin = 0;
  for (let r = 1; r <= rounds; r++) {
    const remaining = tilesLeft - (r - 1) * 4;
    if (remaining <= 0) continue;
    const next = Array(n).fill(0);
    let pWinNow = 0;
    for (let lv = 0; lv < n; lv++) {
      const pHere = state[lv];
      if (pHere <= 0) continue;
      const k = levels[lv];
      if (k <= 0) {
        next[lv] += pHere;
        continue;
      }
      const pHit = Math.min(1, k / denom);
      if (lv === n - 1) {
        pWinNow += pHere * pHit;
        next[lv] += pHere * (1 - pHit);
      } else {
        next[lv] += pHere * (1 - pHit);
        next[lv + 1] += pHere * pHit;
      }
    }
    state = next;
    cumWin += pWinNow;
  }
  return Math.min(1, cumWin);
}

export function expectedValue(winProb: number, dealProb: number): number {
  return winProb * WIN_POINTS - dealProb * DEAL_POINTS;
}

export function compareMathKernelEvCandidates(a: MathKernelEvScore, b: MathKernelEvScore): number {
  if (a.ev !== b.ev) return b.ev - a.ev;
  if (a.shantenAfter !== b.shantenAfter) return a.shantenAfter - b.shantenAfter;
  if (a.ukeire !== b.ukeire) return b.ukeire - a.ukeire;
  return a.index - b.index;
}

export function scoreMathKernelEvCandidates(ctx: MathKernelEvContext): MathKernelEvScore[] {
  const ghost = ctx.ghost ?? null;
  const seen = countSeenIncludingHand(ctx);
  const unseen = unseenTileCount(seen);
  const turn = turnFromDiscards(ctx.visibleDiscards);
  const meldCount = ctx.revealedSets.length;
  const byKind = new Map<string, { shantenAfter: number; ukeire: number }>();
  const scores = ctx.handTiles.map((tile, index) => {
    const key = tileKey(tile);
    let cached = byKind.get(key);
    if (!cached) {
      const rest = ctx.handTiles.filter((_, i) => i !== index);
      const shantenAfter = calculateShanten(rest, meldCount, ghost);
      cached = {
        shantenAfter,
        ukeire: countUkeireForHand(rest, meldCount, shantenAfter, seen, ghost),
      };
      byKind.set(key, cached);
    }
    const danger = mathKernelDanger(tile, ctx, turn);
    const winProb = winProbability(cached.shantenAfter, cached.ukeire, ctx.tilesLeft, unseen);
    const dealProb = dealInProbability(danger, turn);
    return {
      index,
      tile,
      shantenAfter: cached.shantenAfter,
      ukeire: cached.ukeire,
      danger,
      winProb,
      dealProb,
      ev: expectedValue(winProb, dealProb),
    };
  });
  scores.sort(compareMathKernelEvCandidates);
  return scores;
}

export function pickDiscardIndexByMathKernelEv(ctx: MathKernelEvContext): number {
  if (ctx.handTiles.length === 0) return -1;
  const ordered = scoreMathKernelEvCandidates(ctx).map((s) => s.index);
  return chooseDiscardIndexRespectingGhost(ctx, ordered);
}
```

在 `src/majiang/strategy/heuristics/index.ts` 末尾追加：

```ts
export {
  pickDiscardIndexByMathKernelEv,
  scoreMathKernelEvCandidates,
  compareMathKernelEvCandidates,
  mathKernelDanger,
  dealInProbability,
  winProbability,
  expectedValue,
  unseenTileCount,
  turnFromDiscards,
  MathKernelEvContext,
  MathKernelEvScore,
} from './p1-math-kernel-ev';
```

- [ ] **Step 4: 运行新测试，确认公式与选牌用例通过**

Run:
```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-math-kernel-ev.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```
Expected: `p1-math-kernel-ev · 公式`、`选牌`、`鬼牌` PASS。`AIPlayer · 期望值开关接入` 仍 FAIL，留给 Task 3。

若「开关打开时选南风」失败，先打印该手 `scoreMathKernelEvCandidates` 的 `ev / shantenAfter / danger`，按规格公式核对，不得改测试去迁就错误实现。

---

### Task 3: 把开关接到 P1 出牌

**Files:**
- Modify: `src/majiang/strategy/agents/ai-player.ts:7-8` 与 `:343-350`
- Test: `tests/majiang/p1-math-kernel-ev.test.ts` 中 `AIPlayer · 期望值开关接入`

**Interfaces:**
- Consumes: `pickDiscardIndexByMathKernelEv(ctx: MathKernelEvContext): number`；`this.p1Params.evDiscard`；`this.tableInfo.tilesLeft`
- Produces: P1 在 `evDiscard === 1` 且 `tableInfo !== null` 时走新选牌；否则保持现版路径

- [ ] **Step 1: 运行接入测试，确认失败**

Run:
```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-math-kernel-ev.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```
Expected: FAIL。「打开开关且牌墙已知时改打南风」仍打出 5万。

- [ ] **Step 2: 修改 `AIPlayer.getAIMove` 的 P1 分支**

在 `src/majiang/strategy/agents/ai-player.ts` 增加导入：

```ts
import { pickDiscardIndexByMathKernelEv } from '../heuristics/p1-math-kernel-ev';
```

把 P1 出牌段：

```ts
      const defense = this.tableInfo !== null && isDefenseMode({
        ...this.tableInfo,
        ownShanten: RuleEngine.calculateShanten(this, this.ghostTile),
      }, this.p1Params);
      const index = pickDiscardIndex(
        { ...ctx, defense, params: this.p1Params },
        (i, tile) => this.evaluateTileValue(tile, i)
      );
```

换成：

```ts
      if (this.p1Params.evDiscard === 1 && this.tableInfo !== null) {
        const index = pickDiscardIndexByMathKernelEv({
          ...ctx,
          tilesLeft: this.tableInfo.tilesLeft,
          params: this.p1Params,
        });
        if (index >= 0 && index < this.handTiles.length) {
          debugLog(`AI P1期望值选择索引 ${index}: ${this.handTiles[index].toString()}`);
          return index;
        }
        return this.pickFallbackDiscardIndex();
      }

      const defense = this.tableInfo !== null && isDefenseMode({
        ...this.tableInfo,
        ownShanten: RuleEngine.calculateShanten(this, this.ghostTile),
      }, this.p1Params);
      const index = pickDiscardIndex(
        { ...ctx, defense, params: this.p1Params },
        (i, tile) => this.evaluateTileValue(tile, i)
      );
```

关闭开关时不得调用 `scoreMathKernelEvCandidates`。`p2` 分支保持 `pickDiscardIndexByEv`。

- [ ] **Step 3: 运行接入测试与鬼牌 P1 测试**

Run:
```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-math-kernel-ev.test.ts')); m.addFile(require('path').resolve('tests/majiang/ghost-discard.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```
Expected: PASS。默认参数仍打 5万；打开且有牌墙信息时打南风；无牌墙信息时退回 5万。

- [ ] **Step 4: 运行单元测试全量**

Run: `npm run test:unit`
Expected: PASS。若 `selfplay-tuning.test.ts` 快照失败，按 Task 1 Step 4 停下询问用户。

---

### Task 4: 默认等价、速度、效果门禁

**Files:**
- Create（临时，不入库）: `/tmp/majiang-ev/eval-ev.ts`
- Modify: `docs/superpowers/specs/2026-12-26-majiang-p1-math-kernel-ev-design.md`（补记评测结果）
- Possibly modify: `src/majiang/strategy/heuristics/p1-math-kernel-ev.ts`（仅速度超标时加 `ponytail:` 注释）
- Possibly modify: `src/majiang/strategy/heuristics/p1-default-params.ts`、`tests/majiang/p1-params.test.ts`（仅晋级且用户确认后）

**Interfaces:**
- Consumes: Task 0 的 `/tmp/majiang-selfplay/before-ev-800.json`；`evaluate(job, workers)`、`seedRange`；`challengerWinRate`；`PlayerSpec = { strategy: 'legacy' } | { strategy: 'p1'; params?: P1Params }`
- Produces: 等价结论、速度比、对 P1 / 旧版 AI 的胜率与 95% 置信区间、是否复测、最终默认值结论

- [ ] **Step 1: 默认等价（800 局逐局胜者）**

Run:
```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/record-winners.ts 1 200 p1 /tmp/majiang-selfplay/after-ev-800.json 2
cmp /tmp/majiang-selfplay/before-ev-800.json /tmp/majiang-selfplay/after-ev-800.json && echo 逐局一致
```
Expected: `逐局一致`。不一致则停下排查：默认参数下是否误入了期望值路径。

- [ ] **Step 2: 写临时评测脚本**

新建 `/tmp/majiang-ev/eval-ev.ts`（必须在仓库根目录运行）：

```ts
/**
 * 用法（仓库根目录）:
 * TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-ev/eval-ev.ts <起始种子> <结束种子> <p1|legacy> <evDiscard 0|1>
 */
const ROOT = '/Users/felix/Desktop/AIUse/majiang/majiang1';
const { evaluate, seedRange } = require(`${ROOT}/scripts/training/majiang/selfplay/evaluate`);
const { challengerWinRate } = require(`${ROOT}/scripts/training/majiang/selfplay/stats`);
const { DEFAULT_P1_PARAMS } = require(`${ROOT}/src/majiang/strategy/heuristics/p1-params`);

const [from, to, opponent, ev] = process.argv.slice(2);
(async () => {
  const t0 = Date.now();
  const outcomes = await evaluate(
    {
      seeds: seedRange(Number(from), Number(to)),
      challenger: { strategy: 'p1', params: { ...DEFAULT_P1_PARAMS, evDiscard: Number(ev) } },
      opponent: opponent === 'legacy' ? { strategy: 'legacy' } : { strategy: 'p1' },
    },
    2
  );
  const wr = challengerWinRate(outcomes);
  console.log(JSON.stringify({
    opponent,
    evDiscard: Number(ev),
    seconds: Math.round((Date.now() - t0) / 1000),
    ...wr,
  }));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
```

- [ ] **Step 3: 速度门禁（种子 1~500，共 2000 局）**

两次必须串行，不可并行：

```bash
TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-ev/eval-ev.ts 1 500 p1 0
TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-ev/eval-ev.ts 1 500 p1 1
```

Expected: 第二次 `seconds` ≤ 第一次的 2 倍。超出则在 `scoreMathKernelEvCandidates` 旁加注释，例如：

```ts
// ponytail: 每张候选都重算未见牌与逐巡链，2000 局约为关闭时的 N 倍；升级路径为按牌种缓存胡牌概率，并复用已见牌计数。
```

不得为了速度改公式或改排序。记下两次秒数，供回填规格。

- [ ] **Step 4: 效果评测（种子 1~2500，各 1 万局）**

两次必须串行：

```bash
TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-ev/eval-ev.ts 1 2500 p1 1
TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-ev/eval-ev.ts 1 2500 legacy 1
```

记下 `rate`、`lower`、`upper`、`games`、`decided`、`softFails`。

- [ ] **Step 5: 按门禁判定，必要时复测**

同时满足才算效果通过：
- 对 3 个现版 P1：`lower > 0.25`
- 对 3 个旧版 AI：`rate >= 0.3977`

若对 P1 满足 `0.25 < lower <= 0.2510`，再串行复测：

```bash
TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-ev/eval-ev.ts 2501 5000 p1 1
```

复测仍 `lower > 0.25`，才算对 P1 通过。任一条失败：默认保持 `evDiscard = 0`，跳到 Step 7。

- [ ] **Step 6: 全量单元测试与集成测试**

Run: `npm test`
Expected: PASS。

- [ ] **Step 7: 回填设计文档**

在 `docs/superpowers/specs/2026-12-26-majiang-p1-math-kernel-ev-design.md` 第 4 节之后追加「评测结果」，写入：默认等价结论、速度秒数与倍数、对 P1 / 旧版 AI 的胜率与置信区间、是否复测、最终结论（效果通过但默认仍为 0，等待用户确认；或未通过，默认保持 0）。不得预先填写。

- [ ] **Step 8: 晋级默认值（仅效果通过且用户确认后）**

未获用户确认前，禁止改 `DEFAULT_P1_PARAMS.evDiscard`。确认后改为 `1`，同步 `tests/majiang/p1-params.test.ts` 的默认值断言，再跑 `npm run test:unit`。

- [ ] **Step 9: 提交（需用户授权）**

提交前向用户说明改动文件与评测结论，等待授权。授权后执行：

```bash
git add src/majiang/strategy/heuristics/p1-params.ts src/majiang/strategy/heuristics/p1-default-params.ts src/majiang/strategy/heuristics/p1-math-kernel-ev.ts src/majiang/strategy/heuristics/index.ts src/majiang/strategy/agents/ai-player.ts tests/majiang/p1-params.test.ts tests/majiang/p1-math-kernel-ev.test.ts docs/superpowers/specs/2026-12-26-majiang-p1-math-kernel-ev-design.md docs/superpowers/plans/2026-12-26-majiang-p1-math-kernel-ev.md
git commit -m "为麻将 P1 增加可关闭的期望值选牌"
git push
```

Expected: 提交说明为中文；推送成功。默认值未改时不要把「已晋级」写进提交说明。

---

## Self-Review

1. **规格覆盖：**
   - §2.1 开关、默认 0、本轮不扫描好形/容差 → Task 1
   - §2.2 胡牌概率、点炮概率、期望值公式 → Task 2
   - §2.3 排序键、鬼牌过滤、向听不再第一键 → Task 2 选牌测试
   - §2.4 新模块、传入牌墙、关闭不算 EV、p2 不动、MIT 注释 → Task 2 / Task 3
   - §2.5 默认等价 → Task 0 / Task 4 Step 1
   - §2.6 不改范围、快照失败先停 → Global Constraints 与 Task 1 Step 4
   - §3 六条单测、800 局、速度、1 万局、复测、全量测试、用户确认默认值 → Task 2 / Task 4
   - §4 风险不在本轮改公式；评测后回填 → Task 4 Step 7
2. **占位检查：** 无 TBD/TODO；评测数字由 Task 4 实测后回填，不是计划占位。
3. **类型一致：** 全计划统一使用 `evDiscard`、`MathKernelEvContext.tilesLeft`、`pickDiscardIndexByMathKernelEv`、`scoreMathKernelEvCandidates`、`compareMathKernelEvCandidates`。关闭路径仍调用现有 `pickDiscardIndex`。
