### Task 4: Enter 与数字键 · 牌组计入可见序

**Files:**
- Modify: `docs/majiang/web-ui-prototype/app.js`（`getVisibleActionButtons`、`getPrimaryActionForPhase`、`handleKeyboardShortcut`）
- Test: `tests/majiang/web-table-v3.test.ts`

**Interfaces:**
- Consumes: Task 3 的 `getChiCombinations(model)`；可见印章仍用 `[data-action-id]`；牌组按钮用 `[data-chi-combination-index]`
- Produces:
  - `getVisibleActionButtons()` 返回从左到右可见控件：胡/碰/杠印章 → 吃组按钮 → 过；不含隐藏吃钮
  - 响应窗 Enter：胡/碰/杠仍点对应主路径印章；不能胡碰杠且仅 1 组吃则 `submitAction("chi", 0)`；2～3 组则只读屏「先选一组牌」且不提交；过永不作为 Enter 主路径

- [ ] **Step 1: 扩展可见控件收集**

把 `getVisibleActionButtons` 换成：

```javascript
function getVisibleActionButtons() {
  const bar = document.querySelector("#tablePage .action-bar");
  if (!bar) return [];
  return Array.from(bar.querySelectorAll("[data-action-id], [data-chi-combination-index]")).filter((btn) => {
    if (btn.hidden) return false;
    if (btn.classList.contains("hidden-by-phase")) return false;
    if (btn.closest(".chi-combination-choices.hidden")) return false;
    return true;
  });
}
```

数字键分支已用 `getVisibleActionButtons()`，吃组会自动进入 `1`～`9` 序列。禁用时读屏不要只用 `target.textContent`（牌组几乎无字），改为：

```javascript
        announceForScreenReader(`${target.getAttribute("aria-label") || target.textContent} 当前不可用`);
```

- [ ] **Step 2: 改 Enter 主路径，避免隐藏吃钮被点、避免多组被 Enter 误吃**

把 `getPrimaryActionForPhase` 保持「有 `.action-main-path` 就用它」。`getPhasePrimaryActionId` 在仅能吃时仍可返回 `"chi"`，但吃钮已隐藏，所以 `visibleAvailable.find(...action-main-path)` 会落空。Enter 分支在 `getPrimaryActionForPhase` 之前插入：

```javascript
      if (model.phase === "response_window") {
        const actionMap = new Map((model.availableActions || []).map((a) => [a.id, a]));
        const hu = actionMap.get("hu");
        const peng = actionMap.get("peng");
        const gang = actionMap.get("gang");
        if (!(hu && hu.available) && !(peng && peng.available) && !(gang && gang.available)) {
          const combos = getChiCombinations(model);
          if (combos.length === 1) {
            submitAction("chi", 0);
            event.preventDefault();
            return;
          }
          if (combos.length > 1) {
            announceForScreenReader("先选一组牌");
            event.preventDefault();
            return;
          }
        }
      }
```

仅能过时：`combos.length === 0`，上面不提交；随后 `getPrimaryActionForPhase` 若找不到主路径按钮，保持现有「当前阶段没有可执行主动作」，**不要**把「过」当成 Enter。

- [ ] **Step 3: 跑挂测**

Run:

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: `多组吃时 Enter 不得擅自选定一组` 转绿。CSS 合同可仍红。

- [ ] **Step 4: Commit（仅当用户明确要求时）**

```bash
git add docs/majiang/web-ui-prototype/app.js
git commit -m "$(cat <<'EOF'
feat: 响应窗 Enter 与数字键按吃牌组直选合同处理

EOF
)"
```

---

