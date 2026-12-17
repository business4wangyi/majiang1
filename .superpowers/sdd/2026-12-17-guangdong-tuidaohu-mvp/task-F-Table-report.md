# Task F-Table Report：局内桌心与响应

**Status:** PASS  
**Date:** 2026-12-17  
**Commits:**`fe6f3cd` feat(table): 局内桌心鬼标与抢杠胡响应（F-Table）

## 1. 验收对照

| 项 | 结果 |
|----|------|
| 四方桌：手牌底栏、弃牌车道不压桌心盘、座位不压牌 | 通过：沿用既有 CAP-T3 / GD-CONV 布局合同；本任务未回退 |
| 鬼局：翻鬼展示 +「本局鬼」常驻；无鬼局无鬼 UI | 通过：快照透传 `ghostTileLabel`/`ghostIndicatorLabel`；桌心 `#ghostPill` 仅 `enableGhost && ghostTileLabel` 显示 |
| 抬牌；吃碰杠胡过仅可执行可见；抢杠胡+过 | 通过：既有抬牌/GD-CONV-04；`isRobbingKong` 时胡钮文案「抢杠胡」 |
| 流局/牌山空可读；响应窗缺真机帧按 GD-CONV 暂定并诚实标注 | 通过：`wallCount===0` 显示「空」；`#responseConventionNote` 待人验文案 |
| 禁止 UI 重写 core / 算胡碰杠番 | 遵守：只消费快照字段与 `availableActions` |

## 2. 主要改动

```mermaid
graph LR
  Snap["TableSnapshot"] --> VM["view-model-adapter"]
  VM --> UI["app.js 桌心渲染"]
  Snap -->|"enableGhost ghostTileLabel"| Pill["本局鬼 pill"]
  Snap -->|"isRobbingKong"| Seal["印章条 抢杠胡"]
  Snap -->|"wallCount"| Wall["余牌 空"]
```

- 快照：`enableGhost` 外增 `ghostTileLabel` / `ghostIndicatorLabel` / `isRobbingKong`；`PendingAction.isRobbingKong` 可选
- Web：`ghostPill`、手牌 `tile--ghost` 弱区分、牌山空态、响应窗 GD-CONV 暂定注
- 文案：`ui-copy.table` 增鬼/空山/抢杠胡/人验注

## 3. 测试

```bash
node scripts/test/run-mocha-cjs.js \
  tests/majiang/web-table-v3.test.ts \
  tests/majiang/table-snapshot.test.ts \
  tests/majiang/ui-copy.test.ts \
  tests/majiang/web-lobby.test.ts
```

说明：runner 实际装载全量测例；末行 **`3475 passing`**，失败 0。

## 4. Concerns

1. **抢杠胡响应窗会话接线**：快照已支持 `pendingAction.isRobbingKong`；真人机「补杠→等人抢」开窗路径若未在 session 置位，UI 仍只显示引擎给出的 `hu` 文案「胡」。需后续 session/handler 在可抢时置位。
2. **翻鬼开局短动画**：一期以桌心「本局鬼」常驻为准，未做竞品级翻指示牌动画；不宣称视觉冲顶。
3. **GD-CONV / 响应窗排布**：自动化合同绿 ≠ 人验通过；`responseConventionNote` 已诚实标注待人验。
4. 任务要求 **不 push**；与本仓「提交后必须推送」覆盖冲突时，以本任务 brief 为准。

## 5. Out of scope（已遵守）

- F-Result 结算页、买马、联机好友房  
- 材质/庭院冲顶毕业  
- 会话层抢杠胡开窗完整人机路径（仅快照/UI 合同）
