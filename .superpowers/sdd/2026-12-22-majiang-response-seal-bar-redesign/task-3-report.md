# Task 3 报告：动作条贴手牌 + 配对手牌高亮 + 手机断点

状态：DONE_WITH_CONCERNS（完成，但有遗留点）。未做任何 git add / commit。

## 实现

- `styles.css` 配对手牌规则：按任务书替换（上浮 8px、2px 实色金边、光晕），并**追加选择器** `.hand-tiles .tile.has-tile-atlas.tile--response-match`。
- `styles.css` `.action-bar` 桌面：`padding: 6px 8px 0; margin-top: -28px; margin-bottom: -12px;`
- `styles.css` `@media (max-width: 820px)`：印章尺寸按任务书原样替换（胡67 主58 次48 过44）。
- `styles.css` 同一断点 `.hand-tiles`：`padding: 4px 6px 6px` 改为 `10px 6px 6px`。
- `tests/majiang/web-table-v3.test.ts`：同一 describe 内追加任务书的 `it`。

### 与任务书的偏差（3 处）

| 偏差 | 原因（浏览器实测） |
|---|---|
| 金边规则多加一个高优先级选择器 | 原文 `.tile.tile--response-match` (0,2,0) 被 `.hand-tiles .tile.has-tile-atlas` 的 box-shadow 与 `.tile.has-tile-atlas` 的 `border-color: transparent` 压掉，只剩上浮、没有金边。测试能过但画面不对 |
| 手机 `.hand-tiles` 顶部内边距 4px→10px | 横滚容器把上浮的牌顶和金边裁掉 |
| 桌面 margin 用 -28 / -12（非 -40 / -6） | 见下节 |

## TDD 证据

命令：`npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`

RED（只加测试后）：
```
28 passing, 2 failing
2) 配对手牌上浮 8px 且金边加粗；手机断点过钮不低于 44px:
   AssertionError: expected '.tile.tile--response-match {\n  borde…' to match /translateY\(-8px\)/
```

GREEN（最终）：
```
29 passing (28ms)
1 failing
1) 副露牌面给出确定高度，避免图集百分比高度塌成空白   ← 改动前就失败，按要求未修
```

## 桌面 margin 校准（1440×900，单位 px）

| margin-top / bottom | 圆钮底到常规手牌顶 | 胡在场时压南家座位 | 无胡时压南家座位 |
|---|---|---|---|
| -40 / -6（任务书） | 33 | 风位 10、名字 8 | 风位 19、名字 14、分数 3 |
| -40 / -12 | 27 | 同上 | 同上 |
| -48 / -12 | 27 | 风位 18、名字 14 | 头像 8、风位 19、名字 14、分数 11 |
| **-28 / -12（采用）** | **27** | **无** | 风位 10、名字 8 |

- -12 是窗口内能达到的最小间距。
- -28 是窗口内让头像、分数不被压的最好值。
- 任务书 Step 4 未回写（按指示不改计划/任务书）。

## 截图（/tmp/majiang-seal-bar/）

用 `?acceptance=1&prototypeDemo=1`，五钮与配对牌是脚本强制显示的（演示局里没有自然出现的配对牌，`.tile--response-match` 实时数量为 0）。

- `task3-desktop-live.png`、`task3-desktop-hu.png`、`task3-desktop-nohu.png`、`task3-desktop-match-crop.png`
- `task3-mobile-live.png`、`task3-mobile-hu.png`、`task3-mobile-nohu.png`、`task3-mobile-match-crop.png`

观察：
- 桌面：胡最大；金边与上浮清晰；按钮不压手牌、不压牌河。无胡时「碰/杠」仍盖住南家名字的一部分。
- 手机 390×844：五钮一行；胡67、过44；按钮不压手牌；金边完整。「查看结算」（非五钮之一）折到第二行。无横向溢出。

静态服务已关闭，8080 端口空闲。

## 改动文件

- `docs/majiang/web-ui-prototype/styles.css`
- `tests/majiang/web-table-v3.test.ts`

未碰 `src/majiang/core/`、`index.html`、`app.js`、`.superpowers/sdd/.gitignore`。

## 自查

- 任务书要求的数值除上述偏差外均原样使用。
- 手机非圆钮规则（`.action-btn`、`.action-main-path`、`.action-secondary`）保留。
- 手机主路径覆盖选择器与桌面 (0,6,0) 规则一致，实测主钮 58px 生效。

## 遗留点

1. 「圆钮底离手牌上沿 4–8px」**未达成**，实测约 27px（手机约 30px 以上）。中间隔着手牌标题行和 `.hand-tiles` 的 18px 顶部内边距，仅靠动作条 margin 做不到。要达成需另改手牌区布局。
2. 桌面无胡时仍压住南家风位/名字 8–10px。
3. 配对牌若同时处于选中态，响应窗内以配对样式为准（优先级更高）。
4. 桌面页 `scrollWidth` 为 1469（视口 1440）。本次只改纵向间距与高亮，未排查。
5. 视觉效果仍需人工验收。
