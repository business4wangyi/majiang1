# Task F-Lobby Report：大厅双入口与会话条

**Status:** PASS  
**Date:** 2026-12-17  
**Commits:** `f14f1b7` feat(lobby): 大厅双入口与会话条接线 enableGhost（F-Lobby）

## 1. 验收对照

| 项 | 结果 |
|----|------|
| 品牌 + 主 CTA 鬼牌局 + 次入口无鬼局；开局带 `enableGhost` | 通过：大厅双入口；POST `/games` + `GameSession.applyTuidaohuRules` |
| 忙态/失败+重试；规则只读随入口；最近对局空态诚实 | 通过 |
| 会话累计有局才显；好友房/清空未接入且不与主 CTA 同级 | 通过（F-07/F-09 折叠占位） |
| 第一屏不被说明书文案占满（结构对齐 hifi） | 通过（`.lobby-mode-blurb { display:none }`） |
| 禁止 UI 重写 core / 视觉冲顶宣称 | 遵守 |

## 2. 主要改动

- Web 大厅：`docs/majiang/web-ui-prototype/{index.html,styles.css,app.js,ui-copy.js,view-model-adapter.js,api-bridge.js}`
- 开局链路：`GameSession` / `api-server` 接收 `enableGhost`，走 `tuidaohuGhostEntry` / `tuidaohuNoGhostEntry`
- 快照只读字段：`TableSnapshot.enableGhost`
- 会话条：内存 `sessionScore`，`gamesPlayed>0` 才显；无 localStorage
- 附带修复：`game-session` 内 TS2367 收窄（阻塞 mocha 编译）

## 3. 测试

```bash
node scripts/test/run-mocha-cjs.js \
  tests/majiang/web-lobby.test.ts \
  tests/majiang/api-game.test.ts \
  tests/majiang/ui-copy.test.ts \
  tests/majiang/tuidaohu-non-goals.test.ts \
  tests/majiang/ghost.test.ts \
  tests/majiang/table-snapshot.test.ts \
  tests/majiang/web-bridge.test.ts
```

说明：runner 实际装载全量测例；末行 **`3468 passing`**，失败 0。

## 4. Concerns

1. 会话累计写入结算页（F-25/F-26）尚未接；大厅仅展示钩子，完局后需 F-Result 写入 `appState.sessionScore`。
2. 清空会话（F-09）仅为未接入占位，点击 toast，不真清空。
3. 未宣称视觉冲顶；材质/庭院氛围以结构对齐为准。
4. 任务要求 **不 push**；与本仓「提交后必须推送」覆盖冲突时，以本任务 brief 为准。

## 5. Out of scope（已遵守）

- 买马已生效、累计持久、联机好友房真接通  
- F-Table / F-Result 页实现  
- 视觉冲顶毕业  
