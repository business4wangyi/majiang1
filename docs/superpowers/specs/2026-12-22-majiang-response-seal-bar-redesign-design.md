# 麻将响应动作条重设计：圆形印章钮

- 日期：2026-12-22
- 范围：`docs/majiang/web-ui-prototype/`（纯 UI 层，不改 `src/majiang/core/`）
- 状态：设计已获用户确认，待书面审阅

## 1. 问题

响应窗口（他家打牌后可碰 / 杠 / 吃 / 胡）的动作条观感差：

| 问题 | 原因 |
|---|---|
| 碰与过主次不清 | 碰（深绿底细金边）与过（深底）视觉几乎相同 |
| 「可」徽章是噪音 | `renderSeatActionSignal` 渲染的 `seat-win-badge` 未识别动作时只显示「可」，且落在按钮之间 |
| 网页按钮感 | 小圆角矩形 + 16px 字，与手牌分量不匹配 |
| 悬空 | 动作条与手牌上沿间距过大 |
| 配对手牌不明显 | 已有 `tile--response-match` 类，但描边过淡 |

## 2. 方案：圆形印章钮

```mermaid
graph LR
  A["胡 纯金 84px 呼吸光"] --> B["碰杠吃 主路径 翡翠绿 双金边 72px"]
  B --> C["碰杠吃 次要 60px 细金边"]
  C --> D["过 灰墨 48px 左侧留 24px"]
```

| 角色 | 直径 | 字号 | 外观 |
|---|---|---|---|
| 胡（主路径 `action-main-path`） | 84px | 34px | `--gold-1`→`--gold-2` 渐变，深棕字，外圈暖光呼吸动画 |
| 碰/杠/吃 主路径 | 72px | 30px | 暗翡翠绿径向渐变，外细内粗双层金边，金白字，淡金光晕 |
| 碰/杠/吃 非主路径 | 60px | 24px | 同色系，单层细金边，无光晕 |
| 过 | 48px | 18px | 半透明灰墨底，细银边，灰白字，`margin-inline-start: 24px`，不得用 `--gold-1` |

交互：

- 出现：自下而上淡入 + 位移，约 150ms。
- 悬停：`scale(1.06)` + 提亮；按下：`scale(0.94)` + 内阴影。
- `prefers-reduced-motion: reduce` 时关闭呼吸与入场动画。
- 键盘焦点：保留可见 `:focus-visible` 金色外环。

布局：

- 动作条下移贴近手牌上沿（调整 `.action-bar` 的 `margin-top` / `margin-bottom`），按钮底对齐。
- 手机端断点：尺寸整体 ×0.8，可点区域不低于 44px。

## 3. 去掉「可」徽章

`renderSeatActionSignal` 不再创建 `seat-win-badge`，信号节点恒隐藏。`getResponseActionLabel` 仅被徽章使用，一并删除。

## 4. 配对手牌高亮

响应窗口中 `renderHand` 已为与目标牌相同的手牌加 `tile--response-match`。只改 CSS：

- `translateY(-8px)` 上浮；
- 金色描边加强（约 2px 实色金边 + 外发光）。

## 5. 不变项（约束）

- 显隐与主路径仍由 `getPhasePrimaryActionId`、`getResponseVisibleActionIds` 决定，不改判定。
- DOM 顺序保持 胡 → 碰 → 杠 → 吃 → 过。
- `tests/majiang/web-table-v3.test.ts` 现有合同保持通过：过块不含 `var(--gold-1)`、过有 `margin-inline-start`。
- 吃法选择 `chiCombinationChoices` 与确认/取消钮不在本次范围，仅保证不被新样式破坏。

## 6. 验证

- 单测：`web-table-v3.test.ts` 新增一条——`renderSeatActionSignal` 不再出现 `seat-win-badge`。
- 运行 `tests/majiang` 相关单测 + `npm run majiang:web:e2e` 冒烟。
- 截图对比：碰、杠、胡、仅过 四种响应窗口。
- 自动化通过 ≠ 视觉验收通过，最终需人工验收。
