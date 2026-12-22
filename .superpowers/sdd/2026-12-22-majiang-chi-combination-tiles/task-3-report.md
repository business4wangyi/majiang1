# Task 3 报告：开窗摊牌组 · 隐藏吃钮 · 点组带下标提交

## 状态

完成。未提交。未改测试文件。未改 core。未实现 Task 4（Enter / 数字键）与 Task 5（CSS）。

## 实现

只改 `docs/majiang/web-ui-prototype/app.js`。

1. **开窗即摊牌组**  
   新增 `getChiCombinations(model)`：只读快照里 `id === "chi"` 且 `available` 的 `chiCombinations`，过滤长度为 3 的组并 `slice()` 拷贝，不改组内顺序。  
   新增 `renderChiCombinationChoices(model, lockAllActions)`：响应窗有组就画实体牌；每张牌走已有 `applyTileVisual`；`aria-label` 为 `吃 ${combo.join(" ")}`；点第 `n` 组调用 `submitAction("chi", idx)`。目标张匹配失败时整组仍可点，不加 `--called`。

2. **隐藏吃钮**  
   `shouldShowByPriority` 在响应窗且已有牌组时对 `chi` 返回 `false`（简报口径）。  
   `renderActionBar` 旧「吃法文字两步」块改为 `renderChiCombinationChoices(model, lockAllActions)`。

3. **提交**  
   `submitAction` 取消两步展开。一组吃且未带下标时补 `chiCombinationIndex = 0`；多组且未带下标时读屏「先选一组牌」并 return。删除全部 `appState.chiChoices`。失败分支仍采纳服务端快照，不假装已吃；牌组由下一次渲染按新快照重画。

```mermaid
flowchart TB
  Snap["响应窗快照"] --> Combos["getChiCombinations"]
  Combos --> Has{"有牌组?"}
  Has -->|"否"| Seals["照常显示可执行印章"]
  Has -->|"是"| Draw["renderChiCombinationChoices 画实体牌"]
  Draw --> Hide["吃钮 hidden-by-phase 且 disabled"]
  Draw --> Click["点第 n 组"]
  Click --> Submit["submitAction chi 带下标 n"]
  Submit --> One["无下标且仅一组则补 0"]
  Submit --> Many["无下标且多组则提示先选一组牌"]
```

## 隐藏吃钮邻近合同如何满足

Task 1 合同（未改测试）：

`/actionId === ["']chi["'][\s\S]{0,200}hidden-by-phase|chiCombinations[\s\S]{0,400}hidden-by-phase/`

简报样本只在 `shouldShowByPriority` 里 `return false`，`hidden-by-phase` 要到后面的按钮循环才加上，距离超过 200 字。因此在保留简报行为的同时，于 `renderActionBar` 按钮循环里增加最小真实隐藏（不是注释凑字）：

```javascript
if (actionId === "chi" && getChiCombinations(model).length > 0) {
  btn.classList.add("hidden-by-phase");
  btn.disabled = true;
  return;
}
```

这段使 `actionId === "chi"` 与 `hidden-by-phase` 落在 200 字窗口内，同时真正隐藏并禁用吃钮。`shouldShowByPriority` 的 `return false` 仍保留作第二道闸。

## 测试命令与结果

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
npx mocha -r ts-node/register tests/majiang/meld-fixture.test.ts
```

`web-table-v3`：28 passing，4 failing。

| 用例 | 结果 |
|------|------|
| 吃组开窗即渲染实体牌，禁止吃法文字两步 | 绿（本任务目标） |
| 响应窗能吃时隐藏吃钮，且一组吃也必须带下标 0 | 绿（本任务目标） |
| 多组吃时 Enter 不得擅自选定一组 | 红（Task 4；`先选一组牌` 已出现，Enter 分支尚未含该句或 `chiCombinations`） |
| 过钮可读下限 | 红（Task 5 CSS） |
| 吃组浅金细边且焦点不用网页蓝框 | 红（Task 5 CSS） |
| 副露牌面给出确定高度 | 红（既有，按指示不修） |

`meld-fixture`：10 passing，全绿。单组吃不带下标仍成功；未改 core 测试语义。

基线（改前）：`吃组开窗…` 与 `响应窗能吃…` 均为红。

## 改动文件

| 文件 | 说明 |
|------|------|
| `docs/majiang/web-ui-prototype/app.js` | 本任务实现 |
| `.superpowers/sdd/2026-12-22-majiang-chi-combination-tiles/task-3-report.md` | 本报告 |

未改：`tests/majiang/web-table-v3.test.ts`、`tests/majiang/meld-fixture.test.ts`、`src/majiang/core/`、CSS、Enter/数字键。

工作区另有 Task 1/2 与文档的既有 diff（测试、`index.html`、`ui-copy.js`、specs/plans、`.superpowers/sdd/.gitignore`），未并入本任务改动。

## 自审

- 牌组数据只来自快照 `chiCombinations`，回传下标；未前端自造吃法、未改组内顺序凑高亮。
- 牌面调用 `applyTileVisual`，无「吃法1 / 吃法${」文字条。
- 一组吃：点组带 `idx`（含 0）；无下标提交时补 `chiCombinationIndex = 0`。
- `appState.chiChoices` 已删。
- 提交失败不假装成功。
- 未把胡/碰/杠/过改成圆形浮钮；未叠手牌上方；未新增依赖。
- 「过」主路径逻辑未改。
- 未自批 `MJ-MAN-*`。本改动触及 `docs/majiang/web-ui-prototype/`，按触发表提示：MJ-MAN-02、03、04、05、08（未执行、未签字）。
- 自动化通过 ≠ 视觉冲顶 ≠ 人工验收。本任务未做浏览器实桌验收；CSS 牌组样式属 Task 5。

## 顾虑

1. **Enter / 数字键尚未改（Task 4）**：吃钮隐藏后，仅能吃时 Enter 可能落到可见的「过」或提示没有主动作；数字键序列也还不含牌组按钮。多组吃时 `submitAction("chi")` 已会提示「先选一组牌」，但 Enter 合同仍红。
2. **牌组视觉未落地（Task 5）**：按钮已用 `chi-combination-btn` / `chi-combination-tile`，样式合同仍红，开窗牌组可能尚未达到浅金细边与金边焦点。
3. **调试 API `window.__majiangE2e.getChiCombinations`** 仍是旧实现（不要求 `available`、不过滤长度 3）。本任务未改该钩子，以免超出简报。

## 提交

无。按指示跳过 commit。
