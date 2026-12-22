# Task 2 报告：DOM 槽位 · 牌组在过之前，正式对局藏调试注

**状态**：DONE  
**提交**：无（按人裁定跳过 brief Step 4，未执行 `git commit`）

## 实现内容

按 `task-2-brief.md` 原文落地，未做牌组渲染、未藏吃钮、未改 Enter/数字键、未改 CSS。

1. **动作条 DOM 顺序**（`docs/majiang/web-ui-prototype/index.html`）  
   `#chiCombinationChoices` 从「过」之后挪到 `[data-action-id="chi"]` 与 `[data-action-id="pass"]` 之间。  
   `aria-label` 改为 `"吃法牌组"`。  
   「吃」按钮节点仍留在 DOM，供后续任务在能吃时加 `hidden-by-phase`。

2. **正式对局隐藏调试注**（`docs/majiang/web-ui-prototype/app.js`）  
   `renderActionBar` 中：

   ```javascript
   const showConventionNote = IS_ACCEPTANCE_MODE && scope === "response";
   conventionNote.classList.toggle("hidden", !showConventionNote);
   ```

   `IS_ACCEPTANCE_MODE` 沿用文件已有常量（`PAGE_PARAMS.get("acceptance") === "1"`）。

3. **文案注释**（`docs/majiang/web-ui-prototype/ui-copy.js`）  
   `responseConventionNote` 字符串保留给验收模式；上一行注释改为「验收模式可显示；正式对局必须隐藏」。

## 测试

命令：

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

结果：exit code 6；**26 passing / 6 failing**。

| 用例 | 本任务期望 | 实际 |
|------|------------|------|
| 印章条 DOM 视觉序：胡碰杠之后是吃组槽，过仍靠右 | 转绿 | ✔ 绿 |
| 牌山空可读；正式对局不露 GD-CONV 调试注 | 转绿 | ✔ 绿 |
| 吃组开窗即渲染实体牌，禁止吃法文字两步 | 仍红 | ✔ 仍红 |
| 响应窗能吃时隐藏吃钮，且一组吃也必须带下标 0 | 仍红 | ✔ 仍红 |
| 多组吃时 Enter 不得擅自选定一组 | 仍红 | ✔ 仍红 |
| 过钮可读下限：字号不低于兄弟印 16px，高度接近碰杠 | 仍红 | ✔ 仍红 |
| 吃组浅金细边且焦点不用网页蓝框 | 仍红 | ✔ 仍红 |
| 副露牌面给出确定高度（预存在红测，本任务范围外） | 不修 | ✔ 仍红，未修 |

## 改动文件

- `docs/majiang/web-ui-prototype/index.html`
- `docs/majiang/web-ui-prototype/app.js`
- `docs/majiang/web-ui-prototype/ui-copy.js`

未改：`tests/majiang/web-table-v3.test.ts`（Task 1 合同保持原样）、`src/majiang/core/`、CSS、`.superpowers/sdd/.gitignore`。

工作区既有无关 diff（Task 1 测试、`.gitignore`、未跟踪 spec/plan）未并入本任务改动。

## 自审

- 简报中的 HTML/JS 片段按字面使用。
- 吃钮节点保留，未从 DOM 删除。
- 未实现后续任务：牌组 `applyTileVisual` 渲染、隐藏吃钮、Enter/数字键、CSS。
- 核心层吃/碰/杠/胡判定未动。
- 「过」仍无金色主填；本任务未改样式。
- 合同测试仍读源码文本：HTML 序与 `aria-label`、以及禁止 `conventionNote.classList.toggle("hidden", scope !== "response")` 的旧写法，均已对齐。

## 关注点

- 本轮源码合同通过不等于浏览器人工验收通过；正式对局是否真的看不见 GD-CONV 注，仍须人看截图（MJ-MAN-*，Agent 不自批）。
- 当前吃组槽仍渲染空容器且默认 `hidden`；能吃时摊开牌组是后续任务。
- 正式对局隐藏调试注目前只改了 `classList.toggle`；节点文本仍含 GD-CONV 句，验收模式仍可显示。这符合本任务范围。

## 提交

未创建任何 commit。
