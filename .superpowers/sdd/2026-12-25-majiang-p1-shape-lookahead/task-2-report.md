# Task 2 报告：好形分计算与排序接入

**状态**：DONE_WITH_CONCERNS（仅涉及测试命令写法，代码无问题）
**提交**：`72101b1 feat(majiang): P1 出牌排序接入 1 向听二步进张好形分`（已推送 origin/develop，e248ffb..72101b1）

## 做了什么

严格按 brief 原文实现，期望值 232 / 253 未改动且一次通过。

- `src/majiang/strategy/heuristics/discard-ranker.ts`
  - `DiscardCandidateScore` 增加可选字段 `shapeScore`
  - 在 `countUkeireForHand` 之后新增内部函数 `shapeScoreForHand`（二步进张：对每张能把手牌推进到听牌的进张，按剩余张数 × 摸进后最佳听牌的可胡张数累加）
  - `compareDiscardCandidates`：同向听且非防守、双方都有好形分时，好形分高者优先；更新函数注释
  - `scoreDiscardCandidates`：按牌种缓存里加入 `shapeScore`，只在 `shapeLookahead === 1` 且打出后 1 向听时计算
- `tests/majiang/p1-params.test.ts`：import 增加 `scoreDiscardCandidates`；末尾新增 `describe('p1-shape · 1 向听好形分（二步进张）')`，共 3 个用例

未改动 `src/majiang/core/` 和 `call-evaluator.ts`；没有 stage `.superpowers/sdd/.gitignore`。

## TDD 证据

### RED

1. 默认的 ts-node 类型检查模式：编译失败，报 `TS2339/TS2353: Property 'shapeScore' does not exist on type 'DiscardCandidateScore'`
2. 只转译模式（`TS_NODE_TRANSPILE_ONLY=1`），用来看运行时断言：
```
✔ 开关关闭：不算好形分，仍按有效牌打 7万
1) 开关打开：… AssertionError: expected undefined to equal 232
2) 防守模式忽略好形分… AssertionError: expected -2 to be above +0
12 passing, 2 failing
```
与 brief 的预期完全一致（「开关关闭」通过，另外两个在各自第一条断言处失败）。

### GREEN

- `p1-params.test.ts` + `discard-ranker.test.ts`：**22 passing**
- `npm run test:unit`：**3504 passing**，0 failing
- `tests/majiang/integration/selfplay-harness.test.ts`：**1 passing**

## 问题说明

- **brief 里的测试命令跑不起来**：`npx mocha -r ts-node/register <file>` 在本仓会报 `ERR_MODULE_NOT_FOUND`（mocha 用 ESM 的 import() 加载 .ts 文件）。我改成和 `scripts/test/run-mocha-cjs.js` 相同的 CommonJS 加载方式运行：
  `node -e "require('ts-node/register');const M=require('mocha');const m=new M();process.argv.slice(1).forEach(f=>m.addFile(require('path').resolve(f)));m.run(f=>process.exitCode=f?1:0)" <files>`
  后续任务的 brief 最好统一改用这种写法（或者新增一个可以指定文件的 npm 脚本）。
- 性能：好形分只在开关打开且候选为 1 向听时计算（每个进张最多尝试 14 种打法 × 34 种进张），harness 集成测试 4 秒跑完，暂无影响。默认 `shapeLookahead=0`，现有行为不变。
