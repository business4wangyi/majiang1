# Task 1 报告：strategy · 鸣牌评估纯函数 `call-evaluator.ts`

**状态**：DONE_WITH_CONCERNS（仅关于测试命令，代码与用例按 brief 原样落地）

## 实现内容
- `src/majiang/strategy/heuristics/call-evaluator.ts`（新建，按 brief 原文）
  - `shouldPeng`：碰后打一张的最优向听 < 当前向听才碰
  - `bestChiIndex`：返回降向听最多的吃法下标（与 `RuleEngine.findChiCombinations` 同序），都不降返回 -1
  - `shouldGang`：明 / 暗 / 补杠，杠后（不含补摸）向听不升才杠；手里同种 < 3 张且非补杠时返回 true
- `tests/majiang/call-evaluator.test.ts`（新建，8 个用例，按 brief 原文）
- 未改 `src/majiang/core/`，无新依赖，未改 `heuristics/index.ts` 导出（brief 未要求）。

## TDD 证据

### 测试命令说明
brief 给的命令 `npx mocha -r ts-node/register tests/majiang/call-evaluator.test.ts` 在本仓直接失败（与任务无关）：
```
Error: Cannot find module '.../src/majiang/core/tile' imported from .../tests/majiang/call-evaluator.test.ts
code: 'ERR_MODULE_NOT_FOUND'
```
原因：mocha 以 ESM 方式 import `.ts` 文件，绕过 ts-node 的 CJS 钩子。本仓 `npm test` 用 `scripts/test/run-mocha-cjs.js`（程序化 Mocha + `require('ts-node/register')`）。单文件运行等价命令：
```
node -e "require('ts-node/register');const M=require('mocha');const m=new M({timeout:10000});m.addFile(require('path').resolve('tests/majiang/call-evaluator.test.ts'));m.run(f=>process.exitCode=f?1:0)"
```

### RED（实现前）
```
TSError: ⨯ Unable to compile TypeScript:
tests/majiang/call-evaluator.test.ts(8,8): error TS2307: Cannot find module '../../src/majiang/strategy/heuristics/call-evaluator'
```

### GREEN（实现后）
```
  call-evaluator · 碰
    ✔ 降向听才碰：一向听碰南后听牌
    ✔ 不降不碰：已听牌（对倒）碰后仍是听牌
  call-evaluator · 吃
    ✔ 多种吃法选最优：吃 3万 用 2-4 万（下标 1），不用 1-2 万（下标 0）
    ✔ 不降不吃：已听牌时吃 3万 返回 -1
  call-evaluator · 杠
    ✔ 明杠不升向听才杠：111万 已作刻子，杠后仍听牌
    ✔ 明杠升向听不杠：七对子一向听，杠 1万 后 2 向听
    ✔ 暗杠升向听不杠：1111万 拆成 111+123，杠后 1 向听
    ✔ 补杠：碰过的东摸到第 4 张，杠后向听不变 → 杠
  8 passing (10ms)
```
所有期望向听值与真实 `calculateShanten` 一致，未调整用例或实现。

## 变更文件 / 提交
- 提交 `4f4b3e5 feat(majiang): 新增 P1 鸣牌评估（降向听才吃碰，不升向听才杠）`
- 已推送：`d17eb1e..4f4b3e5 feature/majiang-shanten-fix -> feature/majiang-shanten-fix`
- 仅 add 了上述两个文件；未提交计划文件与 `.superpowers/`。

## 自审
- 纯函数、无副作用；按 Tile 引用（`includes`）移除牌，与 `findChiCombinations` 返回的手牌对象一致。
- `bestChiIndex` 用严格 `<`，平局保留较小下标，结果确定。
- 未跑全量 `npm test`（只新增文件、无现有代码改动）。

## 关注点
1. brief 的单文件 mocha 命令在本仓不可用，后续任务 brief 宜改用上面的 CJS 等价命令或 `npm test`。
2. 工作区存在非本任务改动 `M .superpowers/sdd/.gitignore`（非我修改，未提交）。
3. `shouldGang` 补杠分支假定 `inHand[0]` 存在；若调用方传入手中无该牌的 tile，`filter(t => t !== undefined)` 会不移除任何牌——Task 2 接线时应保证传 `canGang().tiles[0]`。
