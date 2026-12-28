# Task 3 Report: 按公开张数补全暗牌

## Status

DONE_WITH_CONCERNS

## What I implemented

在策略层新增 `unseenPool` 与 `determinizeMcWorld`，只用公开信息补全看不见的牌。未读别人手牌内容，未读真实 `TileManager` 牌山顺序。未做后续候选 / 搜索 / AI 接线。大厅默认仍是 `p1_enhanced`。

- 未见池：`createFullTileSet()` 按 `type+value+id` 对账，用同一 `id` 去掉自己手牌、全场弃牌、全场副露、鬼牌指示牌（若有）。
- 洗牌：传入的 `random` + 现有 `shuffleTiles`（Fisher–Yates）。
- 发牌：`hands[selfIndex]` 为 `selfHand` 的 clone；其余座位按 `handCount` 从洗匀后的未见池切片；剩余当作 `wall`。
- 张数对不上（未见池长度 ≠ 三家手牌张数之和 + `remainingTiles`）返回 `null`。

## Tests and results

聚焦测试：

```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-mc-determinize.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```

结果：`5 passing (18ms)`，exit 0。

全量单元：

```bash
npm run test:unit
```

结果：`3550 passing (1s)`，exit 0。比 Task 2 的 3545 多 5 条，即本任务用例。

`DEFAULT_AI_PROFILE` 仍为 `'p1_enhanced'`。

## TDD Evidence

### RED（Step 1–2）

命令：同上聚焦 mocha。Step 1 用例按 brief 原文落地。

输出：

```
TSError: ⨯ Unable to compile TypeScript:
tests/majiang/p1-mc-determinize.test.ts(3,48): error TS2307: Cannot find module '../../src/majiang/strategy/mc/p1-mc-determinize' or its corresponding type declarations.
tests/majiang/p1-mc-determinize.test.ts(34,33): error TS7006: Parameter 't' implicitly has an 'any' type.
```

exit 1。

为何符合预期：brief 预期 FAIL，模块不存在。本仓 `ts-node` 会做类型检查，因此缺模块先在编译期失败（TS2307），而不是运行到 `Cannot find module`。失败原因是功能尚未实现，不是用例写错。

### GREEN（Step 3–4）

同一命令，实现后输出：

```
  p1_mc 补全
    ✔ 未见牌数量等于三家手牌加牌墙
    ✔ 补全后自己手牌不变，三家张数与牌墙张数对得上
    ✔ 公开张数矛盾时返回 null

  3 passing (5ms)
```

exit 0。

### Step 5

按控制器决议：保留 Step 1 原文；Step 5 补真实断言，不用「wall 不必等于 liveIds」这种无法失败的检查。

追加两条：

1. `unseenPool` 多重集合只由公开已见牌决定（自己手牌、全场弃牌、全场副露、鬼牌指示牌）。改 `remainingTiles` / `handCount` 不改变未见池。
2. 可构造 `TileManager.reset()` 后的 `liveIds`，但 `determinizeMcWorld` 只用固定 `random`，不用真实墙生成世界。断言：自己手牌 id 不变、他家张数等于 `handCount`、牌墙张数等于 `remainingTiles`、发出的牌都来自未见池、自己手牌 + 他家手牌 + 牌墙 + 非手牌已见牌共 136 张且 id 不重复。

Step 5 首次跑失败两次，都是用例算术/去重写错（余牌数把自手算重；`allIds` 把自手又加进 `seenIds`），不是实现读了真实牌山。修正用例后 5 条通过。

提交前再跑聚焦命令，仍为 `5 passing`。

## Files changed

- `src/majiang/strategy/mc/p1-mc-determinize.ts` — `McDeterminizedWorld`、`unseenPool`、`determinizeMcWorld`
- `tests/majiang/p1-mc-determinize.test.ts` — brief Step 1 原文 + Step 5 真实断言
- `.superpowers/sdd/2026-12-28-majiang-p1-mc-search/task-3-report.md` — 本报告

未改 `.superpowers/sdd/.gitignore`，未提交 `node_modules`。

## Self-review

- 完整性：brief 列出的接口均已落地。自己手牌不重发；三家按座位发 `handCount`；剩余为墙。
- 信息边界：生产代码不引用 `TileManager`，不读对手 `handTiles`。Step 5 测试里构造 live 墙只为证明测试自己拿得到真实顺序，生成世界不读它。
- 质量：未见池来自新的 `createFullTileSet()`；自手 clone，避免世界与视图共享引用。洗牌复用 `shuffleTiles`。
- YAGNI：未加候选、rollout、搜索、默认策略接线。
- 范围：未改 core 判定、公开视图、默认策略路径。

## Concerns

1. **RED 形态**：brief 写 Expected FAIL，模块不存在；实际是 TS2307 编译失败。语义相同（模块不存在），但不是运行期 mocha 加载失败。
2. **`lastDiscardedTile` 未单独计入已见**：brief 规则只列自己手牌、全场弃牌、全场副露、鬼牌指示牌。正常对局里最近弃牌已在弃牌堆；若视图把最近弃牌只放在 `lastDiscardedTile`、未写入 `discards`，该牌仍会进未见池。
3. **`type+value` 对不上时不剔除**：id 在 136 张里但对不上花色点数时，该 id 仍留在未见池。brief 要求按三元组对账；畸形视图可能让张数对不上并返回 `null`。
4. **Step 5 仍断言 `liveIds.length === 136`**：这能失败，但主要钉的是测试自己构造了真实墙；真正约束补全的是未见池来源、张数、去重。未断言 `world.wall` 必须不等于 `liveIds`（固定 `random` 下偶发相等也不该让测试挂）。
5. **`TileManager.reset()` 会打日志**：Step 5 构造 live 墙时聚焦跑测输出较吵；与现有 snapshot 用例同类。
6. **未做独立 typecheck**：`npx tsc --noEmit` 按前序任务记录仍有既有他游错误；本任务以 ts-node/mocha 与 `npm run test:unit` 为准。
