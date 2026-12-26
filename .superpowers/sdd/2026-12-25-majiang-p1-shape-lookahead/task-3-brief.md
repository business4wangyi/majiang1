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
