# Task 5 报告：AIPlayer.setTableInfo + 流程取桌面信息

**状态：** DONE
**提交：** `9506297` feat(majiang): P1 出牌时按牌墙与对手副露判定后期防守（已推送到 origin/feature/majiang-shanten-fix）

## 实现
- `src/majiang/ui/game-event-handler.ts`：在 `getGhostTile` 之后新增 `collectTableInfo(self)`，返回 `{ tilesLeft: game.getRemainingTiles(), opponentMeldCounts: 其余玩家 revealedSets.length }`。
- `src/majiang/strategy/agents/ai-player.ts`：
  - 新增 import `RuleEngine`（原文件未导入，无重复）与 `isDefenseMode`。
  - 字段 `tableInfo`（默认 null）+ `setTableInfo(info)`（复制数组）。
  - `handleDiscard` 中 `setVisibleDiscards(...)` 之后调用 `this.setTableInfo(gameEventHandler.collectTableInfo(this))`。
  - 仅 `getAIMove` 的 P1 分支：`defense = tableInfo !== null && isDefenseMode({...tableInfo, ownShanten: RuleEngine.calculateShanten(this, ghostTile)})`，调用 `pickDiscardIndex({ ...ctx, defense }, 同一 fallback 评分)`。
  - legacy / P2 分支、`pickFallbackDiscardIndex`、`game-session.ts` 未改动。
- `tests/majiang/defense-mode.test.ts`：按 brief 逐字追加 import 与 `AIPlayer · 后期防守接入` 三个测例。

## TDD
- RED：`node -e "require('ts-node/register');...['tests/majiang/defense-mode.test.ts']..."`
  → `TS2339: Property 'setTableInfo' does not exist on type 'AIPlayer'`（第 72、90 行），符合预期。
- GREEN：同形式运行 defense-mode / discard-ranker / ai-player-p2 / ting-ghost-and-discard-guard / p1-call-flow 五个文件 → `25 passing`，退出码 0；新增 3 测例全部通过。
- 全量：`npm test` → `3615 passing`，0 failing，退出码 0。

## 改动文件
- src/majiang/ui/game-event-handler.ts（+11）
- src/majiang/strategy/agents/ai-player.ts（+14/−1）
- tests/majiang/defense-mode.test.ts（+32）

## 适配
- brief 行号已漂移，按代码内容定位；P1 分支 `ctx` 结构与 brief 假设一致，直接替换。
- 测试命令按 global-constraints 改用 `node -e` 形式。

## 自查
- 阈值、断言未改；未暴露整局 Game（窄 API）。
- 未 add `.superpowers/` 与未跟踪计划文件；`.superpowers/sdd/.gitignore` 修改保持原样未提交。

## 顾虑
- 无。仅注意：`calculateShanten` 每次 P1 出牌（有 tableInfo 时）多算一次向听，性能影响在全量测试中不可见。
