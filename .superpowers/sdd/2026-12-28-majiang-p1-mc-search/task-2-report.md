# Task 2 Report: 抽出公开信息（不带别人手牌、不带真实牌山）

## Status

DONE_WITH_CONCERNS

## What I implemented

在策略层新增 `buildMcPublicView(game, selfIndex)`，只从 `Game` 公开字段抽出蒙特卡洛补全所需的公开信息。未调用 `Game.capture()`，未读别人手牌内容，未读真实牌山顺序。

- 自己手牌 clone 到 `selfHand`。
- 四家座位只填 `handCount`（`handTiles.length`）、弃牌 clone、副露 clone。`seats[selfIndex]` 也不放自己的牌。
- `remainingTiles` 只取 `game.getRemainingTiles()`。
- 鬼身份复用现有 `GhostIdentity`：`game.ghostTile` 浅拷贝；指示牌、最近弃牌 clone。
- 副露可见范围与现引擎交给 AI 的范围一致（含 `collectOpponentMeldTiles` 已暴露的暗杠牌面）。

未做后续任务：determinize、候选、搜索。大厅默认仍是 `p1_enhanced`。未改上一代默认路径。

## Tests and results

聚焦测试：

```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-mc-public-view.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```

结果：`1 passing (17ms)`，exit 0。

全量单元：

```bash
npm run test:unit
```

结果：`3545 passing (1s)`，exit 0。比 Task 1 的 3544 多 1 条，即本任务新用例。

`DEFAULT_AI_PROFILE` 仍为 `'p1_enhanced'`。

## TDD Evidence

### RED

命令：同上聚焦 mocha。

输出：

```
TSError: ⨯ Unable to compile TypeScript:
tests/majiang/p1-mc-public-view.test.ts(4,35): error TS2307: Cannot find module '../../src/majiang/strategy/mc/p1-mc-public-view' or its corresponding type declarations.
tests/majiang/p1-mc-public-view.test.ts(14,31): error TS7006: Parameter 't' implicitly has an 'any' type.
```

exit 1。

为何符合预期：brief 预期 FAIL，模块不存在。本仓 `ts-node` 会做类型检查，因此缺模块先在编译期失败（TS2307），而不是运行到 `Cannot find module`。失败原因是功能尚未实现，不是用例写错。

### GREEN

同一命令，实现后输出：

```
  p1_mc 公开信息
    ✔ 视图不含对手手牌内容，只含张数

  1 passing (17ms)
```

exit 0。提交前再次跑同一命令，仍为 `1 passing`。

## Files changed

- `src/majiang/strategy/mc/p1-mc-public-view.ts` — `McSeatPublic` / `McPublicView` 与 `buildMcPublicView`
- `tests/majiang/p1-mc-public-view.test.ts` — brief 规定的用例（原文落地）
- `.superpowers/sdd/2026-12-28-majiang-p1-mc-search/task-2-report.md` — 本报告

## Self-review

- 完整性：brief 列出的接口与字段均已落地。视图不含 `wallTiles`，座位不含 `handTiles`。
- 信息边界：实现里对所有座位只读 `handTiles.length`；自己的牌只经 `self.handTiles` clone 进 `selfHand`。未调用 `game.getTileManager()`。
- 质量：手牌、弃牌、副露、指示牌、最近弃牌均 clone；鬼身份 `{ ...ghostTile }`，避免视图与活局共享引用。
- YAGNI：未加 determinize / 搜索 / AI 接线。
- 范围：未改 core 判定、快照 API、默认策略路径。
- 测试：brief 要求原样使用测试文件，因此没有另加 clone 隔离、弃牌/副露、鬼牌字段的断言。

## Concerns

1. **RED 形态**：brief 写 Expected FAIL，模块不存在；实际是 TS2307 编译失败。语义相同（模块不存在），但不是运行期 mocha 加载失败。
2. **用例覆盖偏窄**：brief 指定用例只断言自己手牌 id、对手张数、无 `wallTiles`/`handTiles`、JSON 不含对手牌 id 90。弃牌/副露 clone、鬼与指示牌、余牌数、clone 隔离，要等后续任务或补测才能钉死。
3. **`setupPlayers(true)` 会打日志**：brief 用例未 stub `console.log`，聚焦跑测时输出较吵；与现有 `p1-mc-snapshot` 用例同类。
4. **未做独立 typecheck**：`npx tsc --noEmit` 按 Task 1 记录仍有既有他游错误；本任务以 ts-node/mocha 与 `npm run test:unit` 为准。
