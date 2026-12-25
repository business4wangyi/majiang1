# 麻将 P1 好形权重 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把好形二步进张从开关改为整数权重，并在 1 向听非防守排序中用「有效牌 + 权重 × 平均听牌张数」替代有效牌，再用 1 万局评测决定是否晋级默认值。

**Architecture:** 好形分计算（`shapeScoreForHand`）保持不变，仅改触发条件（权重大于 0）。排序侧新增一个小函数 `attackUkeire`，把排序链中的有效牌替换为综合进攻分；防守模式仍用原始有效牌。权重为 0 时综合分等于有效牌，排序与现版逐局一致。

**Tech Stack:** TypeScript、mocha + chai（`npm run test:unit`）、ts-node 评测脚本（`scripts/training/majiang/selfplay/`）。

## Global Constraints

- 不改 `src/majiang/core/`、`call-evaluator.ts`、`defense-mode.ts`。
- `p1-default-params.ts` 在晋级判定通过并获用户确认前保持 `shapeLookahead: 0`。
- 测试入口只用 `npm run test:unit`（`npx mocha -r ts-node/register` 在本仓会报 ERR_MODULE_NOT_FOUND）。
- 临时评测脚本 `/tmp/majiang-shape/eval-shape.ts` 不入库；必须在仓库根目录运行，并设置 `TS_NODE_PROJECT=tsconfig.json`。
- 不提交，除非用户明确授权；提交说明用中文，提交后必须 `git push`。
- `.superpowers/sdd/.gitignore` 的既有未提交改动保持不动。

---

## File Structure

| 文件 | 动作 | 职责 |
|---|---|---|
| `src/majiang/strategy/heuristics/p1-params.ts` | 修改 | `shapeLookahead` 注释与搜索范围改为整数 0~4 |
| `src/majiang/strategy/heuristics/discard-ranker.ts` | 修改 | 触发条件改为权重大于 0；新增 `attackUkeire`；`compareDiscardCandidates` 用综合分 |
| `tests/majiang/p1-params.test.ts` | 修改 | 更新搜索范围断言；重写好形相关排序测试 |
| `docs/superpowers/specs/2026-12-25-majiang-p1-shape-weight-design.md` | 修改 | 回填 §4 评测结果 |

---

### Task 1: 参数语义与搜索范围

**Files:**
- Modify: `src/majiang/strategy/heuristics/p1-params.ts:18-20` 与 `:38`
- Test: `tests/majiang/p1-params.test.ts:43`

**Interfaces:**
- Consumes: 无
- Produces: `P1Params.shapeLookahead: number`，取值为整数 0~4，0 表示关闭；`P1_PARAM_SPACE.shapeLookahead = { min: 0, max: 4, step: 1 }`

- [ ] **Step 1: 更新搜索范围测试（先改测试，应失败）**

把 `tests/majiang/p1-params.test.ts` 第 43 行改为：

```ts
      shapeLookahead: { min: 0, max: 4, step: 1 },
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `npm run test:unit`
Expected: `搜索范围与设计文档一致` 失败，实际值为 `{ min: 0, max: 1, step: 1 }`。

- [ ] **Step 3: 修改参数定义**

在 `src/majiang/strategy/heuristics/p1-params.ts` 中，把第 18~20 行的注释与字段改为：

```ts
  /** 1 向听候选的好形权重：0 关，1~4 为综合进攻分中平均听牌张数的权重 */
  shapeLookahead: number;
```

把第 38 行改为：

```ts
  shapeLookahead: { min: 0, max: 4, step: 1 },
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `npm run test:unit`
Expected: 全部通过（`默认值与改造前写死的数一致` 仍为 0，通过）。

- [ ] **Step 5: 暂不提交**

本任务与 Task 2 合并提交，提交须经用户授权。

---

### Task 2: 排序接入综合进攻分

**Files:**
- Modify: `src/majiang/strategy/heuristics/discard-ranker.ts:30`、`:176`、`:133-152`（`compareDiscardCandidates` 及其上方注释）
- Test: `tests/majiang/p1-params.test.ts`（`describe('p1-shape · ...')` 块，约 176~212 行）

**Interfaces:**
- Consumes: `P1Params.shapeLookahead`（Task 1）；`DiscardCandidateScore.shapeScore?: number`（已存在）
- Produces: `attackUkeire(c: DiscardCandidateScore, params: P1Params): number`（模块内私有，不导出）；`compareDiscardCandidates` 签名不变

- [ ] **Step 1: 重写好形测试（先写失败测试）**

把 `tests/majiang/p1-params.test.ts` 中 `describe('p1-shape · 1 向听好形分（二步进张）', ...)` 块内，从 `it('防守模式忽略好形分；好形分相等时回落到有效牌', ...)` 开始到块结束，整体替换为下面 5 条用例（前两条 `开关关闭` 与 `开关打开` 保留不动）：

```ts
  it('好形权重为 1~4 时，有效牌相同的 5筒 都优先于 7万', () => {
    for (const w of [1, 2, 3, 4]) {
      const scores = scoreDiscardCandidates({ handTiles: tiles(), revealedSets: [], params: { ...on, shapeLookahead: w } });
      expect([scores[0].tile.type, scores[0].tile.value], `权重 ${w}`).to.deep.equal([P, 5]);
    }
  });

  it('好形权重为 0 时好形分不影响排序；权重大于 0 时好形高者胜', () => {
    const tile = new Tile(W, 5, nextId++);
    const a: DiscardCandidateScore = { index: 0, tile, shantenAfter: 1, ukeire: 20, danger: 0, legacyValue: 0, shapeScore: 100 };
    const b: DiscardCandidateScore = { index: 1, tile, shantenAfter: 1, ukeire: 20, danger: 0, legacyValue: 0, shapeScore: 120 };
    expect(compareDiscardCandidates(a, b, false, { ...on, shapeLookahead: 0 })).to.be.below(0);
    expect(compareDiscardCandidates(a, b, false, on)).to.be.above(0);
  });

  it('有效牌差距大时不被好形压过：综合分 44 胜过 34', () => {
    const tile = new Tile(W, 5, nextId++);
    const a: DiscardCandidateScore = { index: 0, tile, shantenAfter: 1, ukeire: 40, danger: 0, legacyValue: 0, shapeScore: 160 };
    const b: DiscardCandidateScore = { index: 1, tile, shantenAfter: 1, ukeire: 26, danger: 0, legacyValue: 0, shapeScore: 208 };
    expect(compareDiscardCandidates(a, b, false, on)).to.be.below(0);
  });

  it('综合分差距在容差内时先比危险度', () => {
    const tile = new Tile(W, 5, nextId++);
    const a: DiscardCandidateScore = { index: 0, tile, shantenAfter: 1, ukeire: 20, danger: 2, legacyValue: 0, shapeScore: 100 };
    const b: DiscardCandidateScore = { index: 1, tile, shantenAfter: 1, ukeire: 20, danger: 0, legacyValue: 0, shapeScore: 80 };
    expect(compareDiscardCandidates(a, b, false, { ...on, ukeireTolerance: 1 })).to.be.above(0);
  });

  it('防守模式忽略好形分；综合分与有效牌都相等时回落到下标', () => {
    const tile = new Tile(W, 5, nextId++);
    const a: DiscardCandidateScore = { index: 0, tile, shantenAfter: 1, ukeire: 20, danger: 0, legacyValue: 0, shapeScore: 100 };
    const b: DiscardCandidateScore = { index: 1, tile, shantenAfter: 1, ukeire: 18, danger: 0, legacyValue: 0, shapeScore: 120 };
    expect(compareDiscardCandidates(a, b, true, on)).to.be.below(0);
    expect(compareDiscardCandidates(a, b, true, { ...on, defenseDangerWeight: 2 })).to.be.below(0);
    expect(compareDiscardCandidates(a, { ...a, index: 1 }, false, on)).to.be.below(0);
  });
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `npm run test:unit`
Expected: `好形权重为 0 时好形分不影响排序` 与 `有效牌差距大时不被好形压过` 失败（当前实现仍按好形分直接比较，且开关只认 1）。

- [ ] **Step 3: 修改好形分触发条件与注释**

在 `src/majiang/strategy/heuristics/discard-ranker.ts`：

把第 30 行注释改为：

```ts
  /** 仅好形权重大于 0 且打出后 1 向听时有值：Σ 有效牌剩余张数 × 摸进后最佳听牌的可胡张数 */
```

把第 176 行 `params.shapeLookahead === 1 && shantenAfter === 1` 改为：

```ts
          params.shapeLookahead > 0 && shantenAfter === 1
```

- [ ] **Step 4: 替换排序函数**

把 `compareDiscardCandidates` 上方的注释（第 128~130 行附近）与函数体（第 133~152 行）整体替换为：

```ts
/** 非防守时的排序用有效牌：有好形分则为 有效牌 + 权重 × 平均听牌张数，否则就是有效牌 */
function attackUkeire(c: DiscardCandidateScore, params: P1Params): number {
  if (c.shapeScore === undefined || c.ukeire === 0) return c.ukeire;
  return c.ukeire + params.shapeLookahead * (c.shapeScore / c.ukeire);
}

/**
 * 候选排序：硬防守（defenseDangerWeight=0）时危险度第一；软防守（>0）时先保向听，同向听按 ukeire - danger*w 折算；
 * 否则向听 → 综合进攻分（有效牌 + 好形权重折算，双方都有好形分时）→ 差距在容差内则危险度 → 综合进攻分 → 旧权重 → 下标。
 * ponytail: 容差比较不满足传递性，排序结果依赖输入顺序但仍确定；需要严格全序时改为按有效牌分桶。
 */
export function compareDiscardCandidates(
  a: DiscardCandidateScore,
  b: DiscardCandidateScore,
  defense: boolean,
  params: P1Params
): number {
  if (defense && params.defenseDangerWeight === 0 && a.danger !== b.danger) return a.danger - b.danger;
  if (a.shantenAfter !== b.shantenAfter) return a.shantenAfter - b.shantenAfter;
  const ua = defense ? a.ukeire : attackUkeire(a, params);
  const ub = defense ? b.ukeire : attackUkeire(b, params);
  if (defense && params.defenseDangerWeight > 0) {
    const scoreA = a.ukeire - a.danger * params.defenseDangerWeight;
    const scoreB = b.ukeire - b.danger * params.defenseDangerWeight;
    if (scoreA !== scoreB) return scoreB - scoreA;
  } else if (Math.abs(ua - ub) > params.ukeireTolerance) {
    return ub - ua;
  }
  if (a.danger !== b.danger) return a.danger - b.danger;
  if (ua !== ub) return ub - ua;
  if (a.legacyValue !== b.legacyValue) return a.legacyValue - b.legacyValue;
  return a.index - b.index;
}
```

- [ ] **Step 5: 运行测试，确认通过**

Run: `npm run test:unit`
Expected: 全部通过。特别确认：`开关打开：同有效牌时选好形分高的 5筒`（权重 1 下综合分 5筒约 35.7、7万约 34.9）仍通过；`开关关闭` 仍通过。

- [ ] **Step 6: 检查类型与默认等价的理论前提**

权重为 0 时 `shapeScore` 为 `undefined`，`attackUkeire` 直接返回 `ukeire`，`ua`/`ub` 与原有效牌相同，排序链与现版一致。这一点由 Task 3 的逐局对比验证。

- [ ] **Step 7: 暂不提交**

---

### Task 3: 验证与评测

**Files:**
- 不改源码。结果回填 `docs/superpowers/specs/2026-12-25-majiang-p1-shape-weight-design.md` §4。

**Interfaces:**
- Consumes: Task 1、Task 2 的改动
- Produces: 默认等价结论、速度比、各权重的胜率与置信区间

- [ ] **Step 1: 全量单元测试与集成测试**

Run: `npm run test:unit` 然后 `npm run test:integration`
Expected: 两者全部通过。

- [ ] **Step 2: 默认等价（逐局胜者对比）**

改动前的基准文件需要在改动前生成。若 Task 2 已改完，用 `git stash` 暂存改动后在原提交上生成基准：

```bash
git stash
npx ts-node --transpile-only scripts/training/majiang/selfplay/record-winners.ts 1 200 p1 /tmp/majiang-selfplay/base.json 8
git stash pop
npx ts-node --transpile-only scripts/training/majiang/selfplay/record-winners.ts 1 200 p1 /tmp/majiang-selfplay/after.json 8
diff /tmp/majiang-selfplay/base.json /tmp/majiang-selfplay/after.json && echo SAME
```

Expected: 输出 `SAME`，即 800 局逐局胜者一致。

- [ ] **Step 3: 速度（权重大于 0 时）**

用临时脚本 `/tmp/majiang-shape/eval-shape.ts` 分别跑权重 0 与 2，各 1000 局，记录耗时：

```bash
time TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-shape/eval-shape.ts 1 500 p1 0
time TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-shape/eval-shape.ts 1 500 p1 2
```

Expected: 权重 2 的耗时不超过权重 0 的 2 倍。超出则在 `shapeScoreForHand` 上方加 `ponytail:` 注释写明上限与优化方向（如只对有效牌数前 N 的候选算好形分），并回到 Step 1 复测。

注意：脚本第 4 个参数须能接受整数 2；若脚本只识别 0/1，把其中解析参数的代码改为 `Number(arg)` 再运行。

- [ ] **Step 4: 效果评测（种子 1~2500，各 1 万局）**

对权重 1、2、3、4 各跑两组，共 8 次：

```bash
TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-shape/eval-shape.ts 1 2500 p1 <权重>
TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-shape/eval-shape.ts 1 2500 legacy <权重>
```

每次结果记下胜率与 95% 置信区间。单次运行耗时长，可分批后台运行，逐个汇总。

- [ ] **Step 5: 按门禁判定**

晋级条件（两条同时满足才晋级）：
- 对 3 个现版 P1 的 95% 置信区间下限 > 25%；
- 对 3 个旧版 AI 的胜率 ≥ 39.77%。

若有多个权重满足，取对现版 P1 胜率最高者。若都不满足，不改默认值，直接进入 Step 7。

- [ ] **Step 6: 晋级（仅在通过且用户确认后）**

把 `src/majiang/strategy/heuristics/p1-default-params.ts` 的 `shapeLookahead` 改为最优权重，重新运行 Task 3 Step 1 的 `npm run test:unit`，并在设计文档 §4 注明已晋级。这一步必须先征得用户同意。

- [ ] **Step 7: 回填设计文档 §4**

把 Task 3 Step 2~5 的实际数字写入 `docs/superpowers/specs/2026-12-25-majiang-p1-shape-weight-design.md` 的 §4，包括默认等价结论、速度比、每个权重的胜率与置信区间、最终结论（晋级或未晋级）。

- [ ] **Step 8: 提交（需用户授权）**

提交前向用户说明改动文件与评测结论，等待授权。授权后执行：

```bash
git add src/majiang/strategy/heuristics/p1-params.ts src/majiang/strategy/heuristics/discard-ranker.ts tests/majiang/p1-params.test.ts docs/superpowers/specs/2026-12-25-majiang-p1-shape-weight-design.md docs/superpowers/plans/2026-12-25-majiang-p1-shape-weight.md
git commit -m "调整麻将 P1 好形权重：综合进攻分替代有效牌排序"
git push
```

Expected: 提交说明为中文；推送成功。若晋级，还需把 `p1-default-params.ts` 一并加入。

---

## Self-Review

1. **设计覆盖：** 设计 §2.1（参数语义、整数范围）→ Task 1；§2.2（综合分）与 §2.3（排序接入）→ Task 2；§2.4（默认等价）→ Task 2 Step 6 与 Task 3 Step 2；§3 验证门禁 → Task 2 与 Task 3；§4 风险中的速度与评测成本 → Task 3 Step 3、4。无遗漏。
2. **占位检查：** 无 TBD/TODO；评测结果由 Task 3 产生，属于执行时填入的实际数据，不是计划占位。
3. **类型一致：** `attackUkeire(c, params)` 在 Task 2 定义并使用；`shapeLookahead` 在 Task 1 定义为 `number`，Task 2 与 Task 3 均按整数使用；`compareDiscardCandidates` 签名未变。
