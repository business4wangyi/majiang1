# Task F-Table Report：局内桌心与响应

**Status:** PASS  
**Date:** 2026-12-17  
**Commits:**`fe6f3cd` feat(table): 局内桌心鬼标与抢杠胡响应（F-Table）

## 1. 验收对照

| 项 | 结果 |
|----|------|
| 四方桌：手牌底栏、弃牌车道不压桌心盘、座位不压牌 | 通过：沿用既有 CAP-T3 / GD-CONV 布局合同；本任务未回退 |
| 鬼局：翻鬼展示 +「本局鬼」常驻；无鬼局无鬼 UI | 通过：快照透传 `ghostTileLabel`/`ghostIndicatorLabel`；桌心 `#ghostPill` 仅 `enableGhost && ghostTileLabel` 显示 |
| 抬牌；吃碰杠胡过仅可执行可见；抢杠胡+过 | 通过：抬牌/GD-CONV-04；补杠可抢经 `handleBuGang` 开窗（胡+过）；见 Fix Round 1 |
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

1. **翻鬼开局短动画**：一期以桌心「本局鬼」常驻为准，未做竞品级翻指示牌动画；不宣称视觉冲顶。
2. **GD-CONV / 响应窗排布**：自动化合同绿 ≠ 人验通过；`responseConventionNote` 已诚实标注待人验。
3. 任务要求 **不 push**；与本仓「提交后必须推送」覆盖冲突时，以本任务 brief 为准。

## 5. Out of scope（已遵守）

- F-Result 结算页、买马、联机好友房  
- 材质/庭院冲顶毕业  

---

## Fix Round 1/5（Spec ❌ → 接通抢杠胡真路径）
**Commits:** `1e55b8e`

**Status:** PASS  
**Date:** 2026-12-17  
**Finding:** Critical — `handleBuGang` 不得直接 `handleQiangGang` 自动胡；须开 `WAITING_ACTION` + `isRobbingKong`，仅胡/过；过则补杠落地。

### 改动

- `handleBuGang`：可抢时只开窗（`allowedActions=[胡,过]`，`isRobbingKong:true`）；`commitDespiteRobbers` 才落地补杠
- `GameSession.applyHumanResponse`：胡 → `handleQiangGang`；过 → `handleBuGang(..., { commitDespiteRobbers: true })`
- AI 续走遇抢杠窗：人类可抢则暂停；仅 AI 可抢则自动抢

### 覆盖测试

| 测例 | 文件 |
|------|------|
| 可抢只开窗、再 `handleQiangGang` 抢成 | `tests/majiang/robbing-kong-semantics.test.ts` |
| `commitDespiteRobbers` 补杠落地 | 同上 |
| session：开窗 + 快照仅胡/过文案抢杠胡 | `tests/majiang/rob-kong-session.test.ts` |
| session：选胡抢成 / 选过落地 | 同上 |

### 命令与输出

```bash
node scripts/test/run-mocha-cjs.js \
  tests/majiang/robbing-kong-semantics.test.ts \
  tests/majiang/rob-kong-session.test.ts
```

末行：**`3479 passing`**，失败 0。
