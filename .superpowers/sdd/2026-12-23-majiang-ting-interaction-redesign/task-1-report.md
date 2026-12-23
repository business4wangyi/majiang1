# Task 1 报告：core `RuleEngine.getWaitingTiles`

**Status:** DONE
**Commit:** `11fb6cc feat(majiang): 新增 RuleEngine.getWaitingTiles 返回听口牌，isTing 复用`（已 `git push -u origin feat/majiang-ting-interaction`）

## 实现内容
- `src/majiang/core/rule-engine.ts`：新增 `static getWaitingTiles(player, ghost = null): Tile[]`，按 `createFullTileSet` 顺序对 34 种牌去重，每种取首张代表牌，经 `canHu(player, candidate, {}, { ghost })` 判定（鬼可代用）。`isTing` 改为 `getWaitingTiles(...).length > 0`，行为不变（原实现提前返回，现实现跑满 34 种，结果等价）。注释与 ponytail 文案按 brief 原文替换。
- `tests/majiang/ting-waits.test.ts`（新建）：brief 中 5 个用例原样落地。

## 改动文件
- `src/majiang/core/rule-engine.ts`（+79/-5 合计含测试）
- `tests/majiang/ting-waits.test.ts`（新建）

## TDD 证据
### RED
`npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts`
- 首次输出为 `ERR_MODULE_NOT_FOUND ... src/majiang/core/player`。原因：ts-node 默认做类型检查，`getWaitingTiles` 不存在导致 TS 编译报错，mocha 的 require 失败后回退到 ESM loader，从而报出误导性的模块找不到。同命令跑既有 `ghost-discard.test.ts` 正常（8 passing），排除环境问题。
- 用 `TS_NODE_TRANSPILE_ONLY=1 npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts` 复跑：5 个用例全部失败，`TypeError: rule_engine_1.RuleEngine.getWaitingTiles is not a function` —— 与 brief 预期一致。

### GREEN
`npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts tests/majiang/ting-ghost-and-discard-guard.test.ts tests/majiang/ghost-discard.test.ts tests/majiang/discard-ranker.test.ts`
→ `20 passing`

## 全量
`npm test` → `3554 passing, 1 failing`（基线 3549 + 新增 5）。唯一失败为预存的 `tests/majiang/web-table-v3.test.ts`「副露牌面给出确定高度，避免图集百分比高度塌成空白」，与本任务无关，未处理。

## 自审
- 完整性：接口签名、去重、顺序、isTing 复用均符合 brief。
- YAGNI：未加缓存（brief 注明由后续 Session 任务按局面指纹缓存）。
- 风格：沿用原 isTing 的循环/注释写法；仅 core 改动，无 UI 侧规则重写。
- 只暂存了 brief 列出的 2 个文件；`.superpowers/` 未暂存。

## 关注点
- 无功能性问题。仅提示：在 ts-node 类型检查模式下，测试文件的 TS 类型错误会表现为误导性的 `ERR_MODULE_NOT_FOUND`，后续任务做 RED 步骤时可用 `TS_NODE_TRANSPILE_ONLY=1` 看到真实失败原因。
