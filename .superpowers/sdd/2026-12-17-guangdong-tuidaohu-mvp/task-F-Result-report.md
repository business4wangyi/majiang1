# Task F-Result Report：结算与再来

**Status:** PASS  
**Date:** 2026-12-17  
**Commits:** `472b120` feat(result): 结算单列信息链与会话累计再来（F-Result）

## 1. 验收对照

| 项 | 结果 |
|----|------|
| 单列信息链：谁赢 → 英雄分 → 胡牌牌面 → 番型/四家分 → 会话累计 → 再来主/回大厅次 | 通过：`resultModal` 单列 grid；英雄分 `#resultHeroScore`；番型 `#resultFanList`；会话条 `#resultSessionBar` |
| 可区分鬼/无鬼；无买马区已生效 | 通过：`#resultModeBadge` / `#resultModeLine` 随 `enableGhost`；无马分区节点 |
| 再来同模式、累计不丢；关页后累计清零（F-26） | 通过：`restart→createGame({lobby})` 沿用 `enableGhost`；回大厅不清 `sessionScore`；仅内存、无 localStorage |

## 2. 主要改动

```mermaid
graph LR
  End["整局结算"] --> Apply["applyResultToSessionScore"]
  Apply --> Bar["结算会话条 + 大厅 sessionChip"]
  Bar --> Again["再来一局 同 enableGhost"]
  Again --> Keep["累计保留"]
  Bar --> Lobby["回大厅"]
  Lobby --> Keep
  Keep --> Close["关页"]
  Close --> Zero["内存清零"]
```

- `view-model-adapter`：`applyResultToSessionScore` / `formatSessionResultLine`；`fanLines`；`rob_kong` 演示摘要；abort 不计分
- Web 结算：单列信息链 DOM/CSS；鬼/无鬼角标；会话条；无马分区
- `app.js`：`applySessionFromResult`（同 `gameId` 防重入）；再来清空 `sessionAppliedGameId` 但保留累计

## 3. 测试

```bash
node scripts/test/run-mocha-cjs.js \
  tests/majiang/web-result.test.ts \
  tests/majiang/web-table-v3.test.ts
```

说明：runner 实际装载全量测例；末行 **`3484 passing`**，失败 0。

## 4. Concerns

1. 会话 `playerTotal` 依赖结算行玩家名与座位名对齐；错名时回退首行（演示/本机人机足够）。
2. 未宣称视觉冲顶；结构对齐 result-hifi。
3. 任务要求 **不 push**；与本仓「提交后必须推送」覆盖冲突时，以本任务 brief 为准。

## 5. Out of scope（已遵守）

- 买马已生效、累计持久、联机  
- UI 重写 core 番型计算  
- 视觉冲顶毕业  

---

## Fix Round 1/5（Important：实机 `TableResultSummary` 缺 fanLines/winningTiles）

**Status:** PASS  
**Commits:** `001682c` fix(result): 实机结算透传番型与胡牌牌面（F-Result fix1）

### 变更

- `GameEventHandler`：胡时写入 `lastWinningTileLabel` / `lastWinIsRobbingKong` / 胡时明细；`settleEndedRound` 用 `WinConditions.calculateScore` 权威结果覆盖 `lastWinFanLines`；`getLastWinPresentation()` 只读透传
- `TableResultSummary` 增 `winningTiles` / `winningTile` / `fanLines` / `isRobbingKong`；`buildResultSummary` 从赢家牌面拼胡牌牌面，从 `winPresentation` 填番型
- `GameSession.getTableSnapshot` 注入 `winPresentation`
- 番型名渲染改 `textContent`（防注入）

### 测试

```bash
node scripts/test/run-mocha-cjs.js \
  tests/majiang/score-settlement.test.ts \
  tests/majiang/table-snapshot.test.ts \
  tests/majiang/web-result.test.ts
```

**输出：** `3484 passing`，失败 0。覆盖：`hu-ready`/`tsumo-ready` 断言 `winningTiles`+`fanLines` 非空。
