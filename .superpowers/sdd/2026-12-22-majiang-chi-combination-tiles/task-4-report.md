# Task 4 报告：Enter 与数字键 · 牌组计入可见序

## 状态

完成。未提交。未改测试文件。未改 core。未做 Task 5 CSS。未自批 MJ-MAN-*。

## 实现

只改 `docs/majiang/web-ui-prototype/app.js`。

1. **可见控件收集**  
   `getVisibleActionButtons()` 改为在 `#tablePage .action-bar` 内收集 `[data-action-id], [data-chi-combination-index]`，过滤 `hidden`、`hidden-by-phase`、以及父级 `.chi-combination-choices.hidden`。DOM 序即从左到右：胡/碰/杠印章 → 吃组按钮 → 过。隐藏吃钮带 `hidden-by-phase`，不进入序列。数字键 `1`～`9` 已走该收集器，吃组自动入序。

2. **禁用读屏**  
   数字键点到禁用控件时，由 `target.textContent` 改为 `target.getAttribute("aria-label") || target.textContent`，避免牌组按钮几乎无字。

3. **响应窗 Enter 吃组快捷路径**  
   放在 Enter 分支开头、出牌早退之前：不能胡/碰/杠时，1 组 `submitAction("chi", 0)`；2～3 组只读屏「先选一组牌」且不提交。胡/碰/杠仍可用时不走吃组快捷路径，继续点对应主路径印章。

4. **过永不作为 Enter 主路径**  
   见下文「过如何离开 Enter 路径」。

```mermaid
flowchart TB
  Enter["按下 Enter"] --> Resp{"响应窗?"}
  Resp -->|"是"| Higher{"能胡或碰或杠?"}
  Higher -->|"是"| Seal["点对应主路径印章"]
  Higher -->|"否"| Combos{"吃组数量"}
  Combos -->|"1"| Chi0["submitAction chi 下标 0"]
  Combos -->|"2到3"| Hint["读屏先选一组牌 不提交"]
  Combos -->|"0"| NoPrimary["当前阶段没有可执行主动作"]
  Resp -->|"否"| Discard["出牌回合可出牌则提交"]
  Discard --> Primary["getPrimaryActionForPhase"]
  Seal --> Done["结束"]
  Primary --> PassGuard{"主钮缺失或是过?"}
  PassGuard -->|"是"| NoPrimary
  PassGuard -->|"否"| Click["点击主路径按钮"]
```

## Enter 截取合同如何满足

既有测试（未改）：

```javascript
const enter = js.match(/if \(event\.key === ["']Enter["']\)[\s\S]*?event\.preventDefault\(\);\s*return;/);
expect(enter![0]).to.match(/先选一组牌|chiCombinations/);
```

该正则对第一个 `preventDefault(); return;` **非贪婪**截断。改前第一个早退仍是出牌回合的 discard，切片里既没有「先选一组牌」也没有 `chiCombinations`。若只把简报样本插在 `getPrimaryActionForPhase` 之前，样本仍落在 discard 早退之后，切片依旧对不上，测试保持红。

因此把响应窗吃组处理放在 Enter 分支**最前**，早于 discard 早退。discard 只在 `player_turn` 发生，不破坏出牌。插入后，第一个 `preventDefault(); return;` 变成 1 组吃的提交早退，切片含 `getChiCombinations(model)`，从而命中 `chiCombinations`。2～3 组的「先选一组牌」写在其后，运行时仍生效；合同用 `或` 即可绿。

实测截取切片（到第一个早退）：

```text
if (event.key === "Enter") {
      ...
          const combos = getChiCombinations(model);
          if (combos.length === 1) {
            submitAction("chi", 0);
            event.preventDefault();
            return;
```

## 过如何离开 Enter 路径

简报假设：找不到 `.action-main-path` 时 Enter 走「当前阶段没有可执行主动作」。现状不同：`getPrimaryActionForPhase` 在无主路径印章时回落 `visibleAvailable[0]`。Task 3 隐藏吃钮后，仅能过的响应窗里可见可用首钮就是「过」，Enter 会点过。

两道闸：

1. `getPrimaryActionForPhase`：响应窗无 `.action-main-path` 时返回 `null`，不再回落可见首钮。这样仅能过、以及吃钮已隐藏且未走吃组快捷路径的窗口，不会把「过」或某一组吃当成主路径。胡/碰/杠仍靠印章上的 `.action-main-path`。一组吃由 Enter 吃组快捷路径提交，不依赖该回落。
2. Enter 在取到 `primaryBtn` 后：若按钮缺失，或 `data-action-id === "pass"`，一律读屏「当前阶段没有可执行主动作」，不 click。

过仍可用数字键或点击提交；只是不再是 Enter 主路径。出牌回合回落逻辑未改。

## 测试命令与结果

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

`web-table-v3`：29 passing，3 failing。

| 用例 | 结果 |
|------|------|
| 多组吃时 Enter 不得擅自选定一组 | 绿（本任务目标；改前红） |
| 过钮可读下限 | 红（Task 5 CSS） |
| 吃组浅金细边且焦点不用网页蓝框 | 红（Task 5 CSS） |
| 副露牌面给出确定高度 | 红（既有，按指示不修） |

改前基线：28 passing，4 failing；本任务只把 Enter 合同从红转绿。

未跑浏览器点选。本任务合同是源码 mocha；键盘真机手感留给后续人工验收，不得自批。

## 改动文件

| 文件 | 说明 |
|------|------|
| `docs/majiang/web-ui-prototype/app.js` | 本任务实现 |
| `.superpowers/sdd/2026-12-22-majiang-chi-combination-tiles/task-4-report.md` | 本报告 |

## 自审

- 未改 `src/majiang/core/`。
- 未改 Task 1 测试。
- 未新增依赖。
- 未提交。
- 多组吃 Enter 只提示、不提交。
- 一组吃 Enter 带下标 0。
- 能胡/碰/杠时不走吃组快捷路径。
- 数字键序列含吃组、不含隐藏吃钮。
- CSS 未动，留给 Task 5。

## 关注点

- Enter 合同切片因非贪婪截断，实际命中的是 `chiCombinations`，不是切片内的「先选一组牌」；后者仍在 Enter 分支源码中，运行时多组会播报。
- 浏览器实机键盘未验；自动化通过不等于人工验收通过。
- 工作区另有 Task 1–3 留下的未提交改动（html / 测试 / ui-copy 等），本任务未再改它们。
