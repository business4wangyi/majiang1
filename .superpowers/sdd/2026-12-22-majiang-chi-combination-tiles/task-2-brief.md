### Task 2: DOM 槽位 · 牌组在过之前，正式对局藏调试注

**Files:**
- Modify: `docs/majiang/web-ui-prototype/index.html:291-298`
- Modify: `docs/majiang/web-ui-prototype/app.js:1181-1187`
- Modify: `docs/majiang/web-ui-prototype/ui-copy.js:69-70`（注释即可）
- Test: `tests/majiang/web-table-v3.test.ts`

**Interfaces:**
- Consumes: Task 1 的 DOM 序与调试注合同
- Produces: `#chiCombinationChoices` 位于 `[data-action-id="chi"]` 与 `[data-action-id="pass"]` 之间；`aria-label="吃法牌组"`；`renderActionBar` 仅在 `IS_ACCEPTANCE_MODE && scope === "response"` 时显示 `#responseConventionNote`

- [ ] **Step 1: 调整动作条 DOM 顺序**

把 `index.html` 动作条这一段：

```html
          <button type="button" class="action-btn action-seal action-secondary-choice" data-action-id="chi" data-phase-scope="response">吃</button>
          <button type="button" class="action-btn action-seal action-pass" data-action-id="pass" data-phase-scope="response">过</button>
          <div id="chiCombinationChoices" class="chi-combination-choices hidden" role="group" aria-label="吃法选择"></div>
```

改成：

```html
          <button type="button" class="action-btn action-seal action-secondary-choice" data-action-id="chi" data-phase-scope="response">吃</button>
          <div id="chiCombinationChoices" class="chi-combination-choices hidden" role="group" aria-label="吃法牌组"></div>
          <button type="button" class="action-btn action-seal action-pass" data-action-id="pass" data-phase-scope="response">过</button>
```

「吃」按钮节点保留在 DOM，后续由 JS 在能吃时加上 `hidden-by-phase`。

- [ ] **Step 2: 正式对局隐藏调试注**

把 `renderActionBar` 里调试注这段：

```javascript
    conventionNote.classList.toggle("hidden", scope !== "response");
```

改成：

```javascript
    const showConventionNote = IS_ACCEPTANCE_MODE && scope === "response";
    conventionNote.classList.toggle("hidden", !showConventionNote);
```

`ui-copy.js` 的 `responseConventionNote` 字符串可保留给验收模式；把上一行注释改成「验收模式可显示；正式对局必须隐藏」。

- [ ] **Step 3: 跑挂测**

Run:

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: `印章条 DOM 视觉序` 与 `正式对局不露 GD-CONV` 转绿。牌组渲染、隐藏吃钮、Enter、样式合同仍红。

- [ ] **Step 4: Commit（仅当用户明确要求时）**

```bash
git add docs/majiang/web-ui-prototype/index.html docs/majiang/web-ui-prototype/app.js docs/majiang/web-ui-prototype/ui-copy.js
git commit -m "$(cat <<'EOF'
fix: 吃组槽挪到过之前，正式对局隐藏响应窗调试注

EOF
)"
```

---

