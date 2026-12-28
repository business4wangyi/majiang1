# Task 1 Report: 牌山与整局快照（只加恢复，不改判定）

## Status

DONE_WITH_CONCERNS

## What I implemented

在核心规则层只增加快照 / 恢复，未改胡、吃、碰、杠、胜负、结算，也未改 `getAvailableActions` / `reset`。

- `TileManager.capture()` / `restore()` / `loadRemaining()`：按 brief 原样拷贝牌数组；`pop` 语义下下一张仍是 `tiles[tiles.length-1]`。
- `Game.capture()` / `restore()`：拷贝本类公开字段；四家 `handTiles`、`discardedTiles`、`revealedSets`、`flowerTiles`、`state`、`lastDrawnTile`、`score`、`lastRoundDelta`、`winCount`、`loseCount`、`totalGames`、`drawCount`、`tianHuFlag`、`diHuFlag` 全部 clone；牌山走 `tileManager.capture()` / `restore()`。恢复时写回现有 `Player` 实例，不换对象引用。
- `remainingTiles` 仍由 `TileManager` 读取，`Game` 不重复存墙。
- `Tile.clone()` 复用既有方法。

未做后续任务：公开视图、determinize、搜索、AI 接线。大厅默认仍是 `p1_enhanced`。

## Tests and results

聚焦测试：

```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-mc-snapshot.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```

结果：`2 passing (20ms)`，exit 0。

全量单元：

```bash
npm run test:unit
```

结果：`3544 passing (1s)`，exit 0。新文件 `p1-mc-snapshot.test.ts` 两条均通过。

## TDD Evidence

### RED

命令：同上聚焦 mocha。

输出（摘要）：

```
TSError: Unable to compile TypeScript:
tests/majiang/p1-mc-snapshot.test.ts(10,21): error TS2339: Property 'capture' does not exist on type 'TileManager'.
tests/majiang/p1-mc-snapshot.test.ts(12,8): error TS2339: Property 'restore' does not exist on type 'TileManager'.
tests/majiang/p1-mc-snapshot.test.ts(24,23): error TS2339: Property 'capture' does not exist on type 'Game'.
tests/majiang/p1-mc-snapshot.test.ts(26,10): error TS2339: Property 'restore' does not exist on type 'Game'.
```

exit 1。

为何符合预期：brief 预期 FAIL，`capture` 不是函数。本仓 `ts-node` 会做类型检查，因此缺方法先在编译期失败，而不是运行到 `tm.capture is not a function`。失败原因是功能尚未实现，不是用例写错。

### GREEN

同一命令，实现后输出：

```
  p1_mc 快照恢复
    ✔ 牌山 capture 后再摸牌并 restore，剩余张数和下一张与快照时一致
    ✔ Game restore 后当前玩家手牌张数与快照一致

  2 passing (20ms)
```

exit 0。

## Files changed

- `src/majiang/core/tile-manager.ts` — `TileManagerSnapshot` 与 capture / restore / loadRemaining
- `src/majiang/core/game.ts` — `GameSnapshot` / `PlayerSnapshot` 与 capture / restore
- `tests/majiang/p1-mc-snapshot.test.ts` — brief 规定的两条用例（原文落地）
- `.superpowers/sdd/2026-12-28-majiang-p1-mc-search/task-1-report.md` — 本报告

## Self-review

- 完整性：brief 列出的接口与字段均已落地；墙状态只经 `TileManager` 恢复。
- 质量：牌与副露均 clone，避免快照与活局面共享引用。测试在 `p0.handTiles = []` 后再 restore，断言手牌 id 回到 `[1, 2]`，能抓住引用共享。
- YAGNI：未加后续任务文件或公开视图。
- 范围：未改 `getAvailableActions`、`reset`、规则判定、默认策略路径。
- 测试：brief 要求原样使用测试文件，因此没有另加 `loadRemaining` / 弃牌 / 副露 / 牌山顺序的断言。

## Concerns

1. **RED 形态**：brief 写 Expected FAIL，`capture` 不是函数；实际是 TS2339 编译失败。语义相同（方法不存在），但不是运行期 TypeError。
2. **用例覆盖偏窄**：brief 指定的 Game 测试只断言手牌 id。`loadRemaining`、弃牌/副露/分数、restore 后下一张牌，要等后续任务或补测才能钉死。
3. **`loadRemaining` 不改 `totalTiles`**：按 brief 方法体原样实现。后续若用它装「剩余墙」，`getTotalTiles()` 可能仍是上一局总数。
4. **`pendingAction.timeoutId` 不进快照**：恢复后不会带回运行时定时器，避免把活局 timeout 句柄复制进模拟。若后续模拟依赖该字段，需要另议。
5. **`npx tsc --noEmit`** 仍有既有错误：`src/tic-tac-toe/strategy/trainers/train-qlearning-logged.ts`，与本任务无关，未改。
