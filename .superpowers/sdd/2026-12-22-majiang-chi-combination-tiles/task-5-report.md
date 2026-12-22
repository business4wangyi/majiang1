# Task 5 报告：牌组视觉 · 目标张高亮 · 「过」可读

## 状态

完成。未提交。只改 `docs/majiang/web-ui-prototype/styles.css`。未改 JS / HTML / 测试 / core。未自批 MJ-MAN-*。

## 实现

规格 SSOT：`docs/superpowers/specs/2026-12-22-majiang-chi-combination-tiles-design.md` §5。CSS 片段按任务简报原文落入。

```mermaid
flowchart LR
  Hu["胡"] --> Peng["碰"]
  Peng --> Gang["杠"]
  Gang --> Combo["牌组0到2"]
  Combo --> Pass["过 16px 44px 暗底"]
```

1. **牌组规则**  
   追加在 `.action-seal-bar` 之后：`.chi-combination-choices` 横排可换行；整组按钮浅金细边；小牌 `44×60`（约手牌六到七成）；图集 `34×46`、SVG 回退 `28×38`；`.chi-combination-tile--called` 金边轻抬 `-3px`；`:focus-visible` 用 `var(--gold-2)` 金边，不用网页蓝框。`max-width: 720px` 时动作条换行、牌组占满一行。未给 `.action-pass` 加 `display: none`。

2. **桌面「过」**  
   第一块 pass 规则改为 `font-size: 16px`、`min-height: 44px`、`min-width: 72px`、`color: #e8eef6`，暗底线性渐变，保留 `margin-inline-start: 20px`，无 `var(--gold-1)`。

3. **防御块**  
   `.action-pass.action-main-path` / `.action-primary` 同步 16px / 44px / `#e8eef6`，背景仍暗底，无镀金。

4. **窄屏「过」**  
   `@media (max-width: 820px)` 内从 13px / 36px 提到 16px / 44px，颜色 `#e8eef6`，无金色主填。

胡 / 碰 / 杠印章未改圆形。吃组仍在动作条内，未叠到手牌上方。未新增动效库或依赖。

## 测试

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

改前：29 passing，3 failing（过钮可读下限、吃组浅金细边、既有副露高度）。

改后：**31 passing，1 failing**。

| 用例 | 结果 |
|------|------|
| 过钮印章样式合同（选择器、无 `--gold-1`、`margin-inline-start`） | 绿 |
| 过钮可读下限（首块 16px / 44px、无 `--gold-1`） | 绿（本任务） |
| 吃组浅金细边且焦点不用网页蓝框 | 绿（本任务） |
| 其余 Task 1 吃 / 过 / GD-CONV 合同 | 绿 |
| 副露牌面给出确定高度 | 红（既有 grouped selector，按指示不修） |

## 样式抽检（非人工验收）

无对局夹具时，打开原型桌页、注入两组牌并调用已有 `applyTileVisual`，读计算样式：

| 项 | 桌面 1280 | 窄屏 390 |
|----|-----------|----------|
| 过字号 / 高度 | 16px / 44px | 16px / 44px |
| 过颜色 | `rgb(232, 238, 246)` | 同左 |
| 过背景 | 暗绿黑渐变，非金色 | 同左 |
| 过可见 | 是 | 是（换行后仍在） |
| 小牌 | 44×60 | 44×60 |
| 焦点描边 | `2px solid rgb(216, 159, 64)`（`--gold-2`） | 同左 |
| 被吃张 | 金边 + `translateY(-3px)` | 同左 |

画面上牌组浅金细边、目标张金边轻抬、「过」暗底可读。自动化 / 抽检 ≠ 视觉冲顶 ≠ 人工验收通过。

## 改动文件

| 文件 | 说明 |
|------|------|
| `docs/majiang/web-ui-prototype/styles.css` | 本任务实现 |
| `.superpowers/sdd/2026-12-22-majiang-chi-combination-tiles/task-5-report.md` | 本报告 |

## 自审

- 未改 `src/majiang/core/`、`app.js`、HTML、Task 1 测试。
- 「过」三处规则均无 `var(--gold-1)`。
- 第一块 pass 仍含选择器与 `margin-inline-start`。
- 窄屏未隐藏 `.action-pass`。
- 未把胡碰杠过改成圆形浮钮。
- 未提交。

## 人工范围提示（Agent 不代签）

改动命中 `docs/majiang/web-ui-prototype/`：**MJ-MAN-02 / 03 / 04 / 05 / 08**。须真人按 `docs/testing/manual-test-checklist.md` 签字。Agent 不得写成通过。

## 关注点

- 既有用例「副露牌面给出确定高度」仍红，本分支与 develop 同源，未修。
- 窄屏碰 / 杠印仍是 14px / 40px；「过」按合同提到 16px / 44px，窄屏上「过」会略大于碰杠。这是简报要求，不是镀金。
- 牌组换行断点按简报为 720px；桌面局内窄屏布局主断点是 820px。720～820 之间动作条默认不强制换行，但牌组容器自身 `flex-wrap: wrap`。
- 默认牌面是 PNG 图集壳，吃组小牌外层仍保留简报规定的奶油底与细边，可能出现双层边。未偏离简报 CSS。
- 浏览器抽检用注入 DOM，不是完整对局旅程；MJ-MAN 未执行。
- 工作区另有 Task 1–4 未提交改动；本任务只动了 `styles.css`。
