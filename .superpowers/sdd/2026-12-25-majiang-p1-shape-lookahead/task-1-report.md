# Task 1 报告：新增参数 `shapeLookahead`（默认关闭）

**Status:** DONE
**Commit:** `e248ffb` feat(majiang): P1 参数新增好形二步进张开关（默认关闭）（已推送到 origin/develop）

## 做了什么
- `src/majiang/strategy/heuristics/p1-params.ts`：`P1Params` 接口末尾加 `shapeLookahead: number`（含注释「1 向听候选算二步进张好形分：0 关，1 开」）；`P1_PARAM_SPACE` 末尾加 `shapeLookahead: { min: 0, max: 1, step: 1 }`。
- `src/majiang/strategy/heuristics/p1-default-params.ts`：末尾加 `shapeLookahead: 0`。
- `tests/majiang/p1-params.test.ts`：默认值与搜索范围两条期望各加一行。

## TDD 证据
RED — `npx mocha -r ts-node/register tests/majiang/p1-params.test.ts`：
- 「默认值与改造前写死的数一致」失败：`+ "shapeLookahead": 0`（期望有、实际无）
- 「搜索范围与设计文档一致…」失败：`+ "shapeLookahead": { "max": 1, "min": 0, "step": 1 }`

GREEN — `npx mocha -r ts-node/register tests/majiang/p1-params.test.ts tests/majiang/selfplay-tuning.test.ts`：`21 passing`（含「写回默认参数：生成文件与 p1-default-params.ts 逐字一致」）。

全量 — `npm run test:unit`：`3501 passing`，无失败。

## 文件
仅暂存上述 3 个文件；`.superpowers/sdd/.gitignore` 的既有改动未暂存。未触碰 `src/majiang/core/`。

## 顾虑
无。测试中 `P1Params` 字面量（4 档危险度用例）用 `...DEFAULT_P1_PARAMS` 展开，类型检查不受新必填字段影响。
