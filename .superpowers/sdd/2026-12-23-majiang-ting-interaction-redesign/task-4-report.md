# Task 4 报告：UI 听口条 + 托管按钮

**状态：DONE**
**提交：** `9eda12d feat(majiang-ui): 手牌上方听口条与托管按钮，移除托管勾选框与已听牌角标`（已推送到 `origin/feat/majiang-ting-interaction`）

## 实现内容（按 brief 逐字落地）

| 文件 | 改动 |
|---|---|
| `docs/majiang/web-ui-prototype/index.html` | `hand-head` 删除 `<label class="auto-host-toggle">`（含 `#autoHostToggle`）与 `#tingBadge`；其后新增 `#tingBar > #tingWaits(role=status, aria-live=polite) + button#autoHostBtn` |
| `docs/majiang/web-ui-prototype/view-model-adapter.js` | `canEnableAutoHost` 下透传 `tingWaits`、`discardTingHints`（非数组兜底 `[]`） |
| `docs/majiang/web-ui-prototype/app.js` | `renderAutoHostToggle`/`bindAutoHostToggle` 替换为 `appendTingWaits(container, waits)`（Task 5 复用，签名不变）、`renderTingBar(model)`、`bindAutoHostBtn()`；`submitAutoHost` 失败分支删掉 checkbox 回滚三行；`rerender` → `renderTingBar(model)`；`bindEvents` → `bindAutoHostBtn()` |
| `docs/majiang/web-ui-prototype/styles.css` | 删除 `.auto-host-toggle*`、`@keyframes ting-hint-pulse`、其 reduced-motion 块、`.ting-badge*`；原位替换为 `.ting-bar` 系列样式。`.hand-head` 媒体查询（~4387 行）未动 |
| `tests/majiang/web-table-v3.test.ts` | `describe('自动托管 Web 开关贴槽')` 整体替换为 `describe('听口条与托管入口')`（6 条用例） |

代码块均从 brief 中程序化提取后写入，保证逐字一致；DOM 全部用 `createElement` / `textContent` / `createTextNode`，无 innerHTML；UI 只读 `model.tingWaits` / `canEnableAutoHost` / `autoHost`，不自算听口。

## TDD 证据

RED（改测试后、改实现前）：
```
$ npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
  37 passing
  6 failing   # 1 条既有失败（副露牌面…）+ 5 条新用例失败（听口条与托管入口）
```

GREEN：
```
$ npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts tests/majiang/auto-host.test.ts
  55 passing
  1 failing   # 仅既有失败「副露牌面给出确定高度，避免图集百分比高度塌成空白」
```

全量：
```
$ npm test
  3562 passing
  1 failing   # 同上既有失败，无新增失败（基线 3560 passing + 本次净增 2 条用例）
```

语法检查：
```
$ node --check docs/majiang/web-ui-prototype/app.js && node --check docs/majiang/web-ui-prototype/view-model-adapter.js
（无输出，通过）
```

残留扫描：`rg "autoHostToggle|tingBadge|ting-badge|auto-host-toggle|is-ting-hint" docs/majiang/web-ui-prototype` 无结果。

## 自审

- 完整性：brief Step 1–8 全部完成；`git add` 仅 5 个改动文件，未触碰 `.superpowers/`。
- YAGNI / 风格：无额外抽象；注释只保留 brief 中两条约束性注释。
- 无障碍：`#tingWaits` 带 `role="status" aria-live="polite"`；按钮 `type="button"`，`aria-pressed` 随托管态切换，`disabled` 原生属性控制。
- 确认 `model.phase`（快照字段）与 `appState.phase`（含 `table_loading`）均为现有字段。

## 关注点

- `appState.lastTingHint` 未在 `appState` 初始声明，沿用旧代码依赖 undefined 为假值（按指示保留）。
- 仅自动化静态检查通过；未做浏览器视觉验收（自动化通过 ≠ 视觉/人工验收）。
