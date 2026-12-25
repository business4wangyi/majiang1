# 麻将 P1 好形质量（1 向听二步进张）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 给 P1 出牌排序加「好形分」（1 向听时看二步进张后的听牌宽度），由新参数 `shapeLookahead` 开关，默认关闭且与现版逐局一致；评测通过再把默认值改为开启。

**Architecture:** 只改 `strategy/heuristics` 层：`p1-params` 加参数，`discard-ranker` 的 `scoreDiscardCandidates` 在开关打开且候选打出后为 1 向听时计算 `shapeScore`，`compareDiscardCandidates` 在非防守、同向听时先比 `shapeScore`。评测复用已有自我对弈脚本（`evaluate` + `challengerWinRate`），通过临时脚本传入开关参数。

**Tech Stack:** TypeScript、mocha 11 + chai、ts-node 10.9（`--transpile-only`）、自我对弈评测 `scripts/training/majiang/selfplay/`。

设计文档：`docs/superpowers/specs/2026-12-24-majiang-p1-shape-lookahead-design.md`

## Global Constraints

- `P1Params.shapeLookahead`：0 = 关闭（默认），1 = 开启；`P1_PARAM_SPACE` 范围 `{ min: 0, max: 1, step: 1 }`。
- 默认值 0 时，P1 出牌与现版逐局一致：默认参数 200 种子（800 局）逐局胜者 100% 一致（`record-winners.ts`）。
- 好形分仅在 `shapeLookahead = 1` 且 `shantenAfter === 1` 时计算；`n = max(0, 4 − seen[X])`；算 `w` 时 `seen[X] + 1`，`w` 复用 `countUkeireForHand(rest13, meldCount, 0, seen', ghost)`。
- 防守模式（硬防守、软防守）忽略 `shapeScore`。
- 不改：`call-evaluator.ts`、防守逻辑、`src/majiang/core/`。
- 速度：开关打开时 1000 局耗时 ≤ 关闭时的 2 倍；超出则加 `ponytail:` 注释写明上限与优化方向。
- 晋级：对 3 个现版 P1 的 95% 置信区间下限 > 25%，且对 3 个旧版 AI ≥ 41.77% − 2 个百分点（即 ≥ 39.77%），两条都满足才把默认值改为 1。
- 提交说明用中文；本仓默认不主动提交，执行到提交步骤先征得用户授权，提交后必须推送。

## 任务总览

```mermaid
graph LR
  T1["任务1 新参数 默认关闭"] --> T2["任务2 好形分与排序接入"]
  T2 --> T3["任务3 等价 速度 效果门禁"]
  T3 --> D{"两条晋级门槛都过"}
  D -->|"是"| P["默认值改为1"]
  D -->|"否"| K["保持0 记录结果"]
```

## 文件结构

| 文件 | 职责 | 任务 |
|---|---|---|
| `src/majiang/strategy/heuristics/p1-params.ts` | 参数类型与搜索范围 | 1 |
| `src/majiang/strategy/heuristics/p1-default-params.ts` | 默认值 | 1、3 |
| `src/majiang/strategy/heuristics/discard-ranker.ts` | 好形分计算、排序接入 | 2 |
| `tests/majiang/p1-params.test.ts` | 参数与排序单元测试 | 1、2、3 |
| `/tmp/majiang-shape/eval-shape.ts` | 临时评测脚本，不入库 | 3 |

---

### Task 0: 改动前先导出逐局胜者基准

改动前在当前 `develop`（`50b093a` 或更新的不含本计划改动的提交）上导出基准，任务 3 拿来比对。

- [ ] **Step 1: 确认工作区没有本计划的源码改动**

Run: `git status --short src/majiang`
Expected: 无输出。

- [ ] **Step 2: 导出基准**

Run:
```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/record-winners.ts 1 200 p1 /tmp/majiang-selfplay/before-shape-800.json 8
```
Expected: `写入 800 局，用时 … 秒 → /tmp/majiang-selfplay/before-shape-800.json`

---

### Task 1: 新增参数 `shapeLookahead`（默认关闭）

**Files:**
- Modify: `src/majiang/strategy/heuristics/p1-params.ts`
- Modify: `src/majiang/strategy/heuristics/p1-default-params.ts`
- Test: `tests/majiang/p1-params.test.ts:18-47`

**Interfaces:**
- Produces: `P1Params.shapeLookahead: number`；`P1_PARAM_SPACE.shapeLookahead = { min: 0, max: 1, step: 1 }`；`DEFAULT_P1_PARAMS.shapeLookahead = 0`。

- [ ] **Step 1: 改测试期望（先失败）**

`tests/majiang/p1-params.test.ts` 的「默认值与改造前写死的数一致」，在 `defenseDangerWeight: 0,` 后加一行：

```ts
      shapeLookahead: 0,
```

「搜索范围与设计文档一致」，在 `defenseDangerWeight: { min: 0, max: 6, step: 1 },` 后加一行：

```ts
      shapeLookahead: { min: 0, max: 1, step: 1 },
```

- [ ] **Step 2: 运行，确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/p1-params.test.ts`
Expected: 上述两条 FAIL（缺少 `shapeLookahead`）。

- [ ] **Step 3: 加参数**

`p1-params.ts` 接口末尾（`defenseDangerWeight` 之后）：

```ts
  /** 1 向听候选算二步进张好形分：0 关，1 开 */
  shapeLookahead: number;
```

`P1_PARAM_SPACE` 末尾：

```ts
  shapeLookahead: { min: 0, max: 1, step: 1 },
```

`p1-default-params.ts` 末尾（`defenseDangerWeight: 0,` 之后）：

```ts
  shapeLookahead: 0,
```

- [ ] **Step 4: 运行相关测试，确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/p1-params.test.ts tests/majiang/selfplay-tuning.test.ts`
Expected: 全部 PASS（`selfplay-tuning.test.ts` 的变异器与默认参数写回测试按参数表遍历，会自动覆盖新参数）。

- [ ] **Step 5: 提交并推送（先征得用户授权）**

```bash
git add src/majiang/strategy/heuristics/p1-params.ts src/majiang/strategy/heuristics/p1-default-params.ts tests/majiang/p1-params.test.ts
git commit -m "feat(majiang): P1 参数新增好形二步进张开关（默认关闭）"
git push
```

---

### Task 2: 好形分计算与排序接入

**Files:**
- Modify: `src/majiang/strategy/heuristics/discard-ranker.ts:23-30`（`DiscardCandidateScore`）、`:97-121`（`compareDiscardCandidates`）、`:123-154`（`scoreDiscardCandidates`）
- Test: `tests/majiang/p1-params.test.ts`（文件末尾新增 `describe`）

**Interfaces:**
- Consumes: `P1Params.shapeLookahead`（任务 1）；已有 `countUkeireForHand(rest, meldCount, base, seen, ghost): number`、`ALL_KINDS`、`tileKey`。
- Produces: `DiscardCandidateScore.shapeScore?: number`；内部函数 `shapeScoreForHand(rest: Tile[], meldCount: number, seen: Map<string, number>, ghost: GhostIdentity | null): number`。

测试手牌已用与本实现相同的算法离线核算：6万 7万7万 1条1条1条 2条 3条 2筒 3筒 4筒 5筒5筒 6筒。现版打 7万；打 7万 与打 5筒 都是 1 向听、有效牌都是 26，好形分分别为 232 与 253（打 5筒 在所有 1 向听候选中最高）。

- [ ] **Step 1: 写失败测试**

`tests/majiang/p1-params.test.ts` 顶部 import 改为同时引入 `scoreDiscardCandidates`：

```ts
import {
  compareDiscardCandidates,
  DiscardCandidateScore,
  pickDiscardIndex,
  scoreDiscardCandidates,
} from '../../src/majiang/strategy/heuristics/discard-ranker';
```

文件末尾追加：

```ts
describe('p1-shape · 1 向听好形分（二步进张）', () => {
  // 打 7万 与打 5筒 都是 1 向听、有效牌都是 26；好形分 7万=232，5筒=253
  const tiles = () => hand([
    [W, 6], [W, 7], [W, 7],
    [S, 1], [S, 1], [S, 1], [S, 2], [S, 3],
    [P, 2], [P, 3], [P, 4], [P, 5], [P, 5], [P, 6],
  ]);
  const off: P1Params = { ...DEFAULT_P1_PARAMS, shapeLookahead: 0 };
  const on: P1Params = { ...DEFAULT_P1_PARAMS, shapeLookahead: 1 };
  const find = (scores: DiscardCandidateScore[], type: TileType, value: number) =>
    scores.find((s) => s.tile.type === type && s.tile.value === value)!;

  it('开关关闭：不算好形分，仍按有效牌打 7万', () => {
    const scores = scoreDiscardCandidates({ handTiles: tiles(), revealedSets: [], params: off });
    expect(scores.every((s) => s.shapeScore === undefined)).to.equal(true);
    expect([scores[0].tile.type, scores[0].tile.value]).to.deep.equal([W, 7]);
  });

  it('开关打开：同有效牌时选好形分高的 5筒，非 1 向听候选不算分', () => {
    const scores = scoreDiscardCandidates({ handTiles: tiles(), revealedSets: [], params: on });
    expect(find(scores, W, 7).ukeire).to.equal(find(scores, P, 5).ukeire);
    expect(find(scores, W, 7).shapeScore).to.equal(232);
    expect(find(scores, P, 5).shapeScore).to.equal(253);
    expect(scores.filter((s) => s.shantenAfter !== 1).every((s) => s.shapeScore === undefined)).to.equal(true);
    expect([scores[0].tile.type, scores[0].tile.value]).to.deep.equal([P, 5]);
  });

  it('防守模式忽略好形分；好形分相等时回落到有效牌', () => {
    const tile = new Tile(W, 5, nextId++);
    const a: DiscardCandidateScore = { index: 0, tile, shantenAfter: 1, ukeire: 20, danger: 0, legacyValue: 0, shapeScore: 100 };
    const b: DiscardCandidateScore = { index: 1, tile, shantenAfter: 1, ukeire: 18, danger: 0, legacyValue: 0, shapeScore: 120 };
    expect(compareDiscardCandidates(a, b, false, on)).to.be.above(0);
    expect(compareDiscardCandidates(a, b, true, on)).to.be.below(0);
    expect(compareDiscardCandidates(a, b, true, { ...on, defenseDangerWeight: 2 })).to.be.below(0);
    expect(compareDiscardCandidates(a, { ...b, shapeScore: 100 }, false, on)).to.be.below(0);
  });
});
```

- [ ] **Step 2: 运行，确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/p1-params.test.ts`
Expected: 「开关打开」与「防守模式忽略好形分」的第一条断言 FAIL（还没有 `shapeScore`）；「开关关闭」PASS。

- [ ] **Step 3: 实现**

`discard-ranker.ts` 的 `DiscardCandidateScore` 末尾加：

```ts
  /** 仅 shapeLookahead=1 且打出后 1 向听时有值：Σ 有效牌剩余张数 × 摸进后最佳听牌的可胡张数 */
  shapeScore?: number;
```

在 `countUkeireForHand` 之后新增：

```ts
function shapeScoreForHand(
  rest: Tile[],
  meldCount: number,
  seen: Map<string, number>,
  ghost: GhostIdentity | null
): number {
  let total = 0;
  const trial = [...rest, ALL_KINDS[0]];
  for (const drawn of ALL_KINDS) {
    trial[rest.length] = drawn;
    const key = tileKey(drawn);
    const left = Math.max(0, 4 - (seen.get(key) ?? 0));
    if (left === 0 || calculateShanten(trial, meldCount, ghost) >= 1) continue;
    const seenAfter = new Map(seen).set(key, (seen.get(key) ?? 0) + 1);
    let best = 0;
    const tried = new Set<string>();
    for (let j = 0; j < trial.length; j++) {
      const dropKey = tileKey(trial[j]);
      if (tried.has(dropKey)) continue;
      tried.add(dropKey);
      const tenpai = trial.filter((_, i) => i !== j);
      if (calculateShanten(tenpai, meldCount, ghost) !== 0) continue;
      best = Math.max(best, countUkeireForHand(tenpai, meldCount, 0, seenAfter, ghost));
    }
    total += left * best;
  }
  return total;
}
```

`compareDiscardCandidates` 在 `if (a.shantenAfter !== b.shantenAfter) …` 之后插入：

```ts
  if (!defense && a.shapeScore !== undefined && b.shapeScore !== undefined && a.shapeScore !== b.shapeScore) {
    return b.shapeScore - a.shapeScore;
  }
```

并把函数上方注释第二行改为：

```ts
 * 否则向听 → 好形分（双方都有时）→ 有效牌（差距在容差内跳过）→ 危险度 → 有效牌 → 旧权重 → 下标。
```

`scoreDiscardCandidates` 的缓存改为：

```ts
  const byKind = new Map<string, { shantenAfter: number; ukeire: number; shapeScore?: number }>();
  const scores: DiscardCandidateScore[] = handTiles.map((tile, index) => {
    let cached = byKind.get(tileKey(tile));
    if (!cached) {
      const rest = handTiles.filter((_, i) => i !== index);
      const shantenAfter = calculateShanten(rest, meldCount, ghost);
      cached = {
        shantenAfter,
        ukeire: countUkeireForHand(rest, meldCount, shantenAfter, seen, ghost),
        shapeScore:
          params.shapeLookahead === 1 && shantenAfter === 1
            ? shapeScoreForHand(rest, meldCount, seen, ghost)
            : undefined,
      };
      byKind.set(tileKey(tile), cached);
    }
    const { shantenAfter, ukeire, shapeScore } = cached;
    return {
      index,
      tile,
      shantenAfter,
      ukeire,
      danger: scoreDanger(tile, ctx.visibleDiscards, params),
      legacyValue: legacyValueAt(index, tile),
      shapeScore
    };
  });
```

- [ ] **Step 4: 运行，确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/p1-params.test.ts tests/majiang/discard-ranker.test.ts`
Expected: 全部 PASS。

- [ ] **Step 5: 全量单元测试 + harness 集成测试**

Run: `npm run test:unit && npx mocha -r ts-node/register tests/majiang/integration/selfplay-harness.test.ts`
Expected: 全部 PASS。

- [ ] **Step 6: 提交并推送（先征得用户授权）**

```bash
git add src/majiang/strategy/heuristics/discard-ranker.ts tests/majiang/p1-params.test.ts
git commit -m "feat(majiang): P1 出牌排序接入 1 向听二步进张好形分"
git push
```

---

### Task 3: 等价、速度、效果门禁与默认值决策

**Files:**
- Create（临时，不入库）: `/tmp/majiang-shape/eval-shape.ts`
- Possibly modify: `src/majiang/strategy/heuristics/p1-default-params.ts`、`tests/majiang/p1-params.test.ts`（仅晋级时）
- Possibly modify: `src/majiang/strategy/heuristics/discard-ranker.ts`（仅速度超标时加 `ponytail:` 注释）
- Modify: `docs/superpowers/specs/2026-12-24-majiang-p1-shape-lookahead-design.md`（末尾追加评测结果）

**Interfaces:**
- Consumes: `evaluate(job, workers)`、`seedRange(from, to)`（`scripts/training/majiang/selfplay/evaluate.ts`）；`challengerWinRate(outcomes): WinRate`（`stats.ts`，字段 `rate / lower / upper / games / decided / seeds / softFails`）；`PlayerSpec = { strategy: 'legacy' } | { strategy: 'p1'; params?: P1Params }`。

- [ ] **Step 1: 默认等价（800 局逐局胜者）**

Run:
```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/record-winners.ts 1 200 p1 /tmp/majiang-selfplay/after-shape-800.json 8
cmp /tmp/majiang-selfplay/before-shape-800.json /tmp/majiang-selfplay/after-shape-800.json && echo 逐局一致
```
Expected: `逐局一致`。不一致则停下，按 superpowers:systematic-debugging 排查（重点：默认参数下是否误算了 `shapeScore`）。

- [ ] **Step 2: 写临时评测脚本**

新建 `/tmp/majiang-shape/eval-shape.ts`：

```ts
/**
 * 用法（必须在仓库根目录执行，/tmp 下读不到项目 tsconfig）:
 * TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-shape/eval-shape.ts <起始种子> <结束种子> <p1|legacy> <shapeLookahead 0|1>
 */
const ROOT = '/Users/felix/Desktop/AIUse/majiang/majiang1';
const { evaluate, seedRange } = require(`${ROOT}/scripts/training/majiang/selfplay/evaluate`);
const { challengerWinRate } = require(`${ROOT}/scripts/training/majiang/selfplay/stats`);
const { DEFAULT_P1_PARAMS } = require(`${ROOT}/src/majiang/strategy/heuristics/p1-params`);

const [from, to, opponent, shape] = process.argv.slice(2);
(async () => {
  const t0 = Date.now();
  const outcomes = await evaluate(
    {
      seeds: seedRange(Number(from), Number(to)),
      challenger: { strategy: 'p1', params: { ...DEFAULT_P1_PARAMS, shapeLookahead: Number(shape) } },
      opponent: opponent === 'legacy' ? { strategy: 'legacy' } : { strategy: 'p1' },
    },
    8
  );
  const wr = challengerWinRate(outcomes);
  console.log(JSON.stringify({ opponent, shape, seconds: Math.round((Date.now() - t0) / 1000), ...wr }));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
```

- [ ] **Step 3: 速度门禁（1000 局 = 250 种子）**

Run:
```bash
E="TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-shape/eval-shape.ts"
eval $E 1 250 p1 0
eval $E 1 250 p1 1
```
Expected: 开关为 1 时的 `seconds` ≤ 开关为 0 时的 2 倍。

超标时在 `shapeScoreForHand` 上方加注释（数字替换为实测值），不做额外优化：

```ts
// ponytail: 每个 1 向听候选约 34×14 次向听计算，实测开启后评测耗时为关闭时的 X 倍；超限时先按有效牌数初筛，只对有效牌最高的几个候选算好形分。
```

- [ ] **Step 4: 效果评测（种子 1~2500，各 1 万局）**

Run:
```bash
E="TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-shape/eval-shape.ts"
eval $E 1 2500 p1 1
eval $E 1 2500 legacy 1
```
判定（两条都满足才晋级）：
- 对 3 个现版 P1：`lower > 0.25`；
- 对 3 个旧版 AI：`rate ≥ 0.3977`。

- [ ] **Step 5: 晋级时改默认值（不晋级跳过本步）**

`p1-default-params.ts` 把 `shapeLookahead: 0,` 改为 `shapeLookahead: 1,`；`tests/majiang/p1-params.test.ts`「默认值与改造前写死的数一致」里同样改为 `shapeLookahead: 1,`。

Run: `npm run test:unit && npx mocha -r ts-node/register tests/majiang/integration/selfplay-harness.test.ts`
Expected: 全部 PASS（任务 2 的测试显式传 `off` / `on`，不受默认值影响）。

- [ ] **Step 6: 设计文档追加评测结果**

在设计文档末尾追加（数值替换为实测值）：

```markdown
## 4. 评测结果（2026-12-25）

| 项目 | 结果 |
|---|---|
| 默认等价（800 局逐局胜者） | 一致 |
| 速度（1000 局，关 → 开） | X 秒 → Y 秒（Z 倍） |
| 对 3 个现版 P1（开，1 万局） | R%（95% 置信区间 L%~U%） |
| 对 3 个旧版 AI（开，1 万局） | R%（闸门 ≥ 39.77%） |
| 结论 | 晋级，默认值改为 1 / 未晋级，默认值保持 0 |
```

- [ ] **Step 7: 提交并推送（先征得用户授权）**

```bash
git add docs/superpowers/specs/2026-12-24-majiang-p1-shape-lookahead-design.md src/majiang/strategy/heuristics/p1-default-params.ts src/majiang/strategy/heuristics/discard-ranker.ts tests/majiang/p1-params.test.ts
git commit -m "chore(majiang): 记录好形二步进张评测结果并更新默认开关"
git push
```
（未晋级且无 `ponytail:` 注释时只提交设计文档，提交说明改为「记录好形二步进张评测结果（未晋级）」。）
