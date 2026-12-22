### Task 3: 开窗摊牌组 · 隐藏吃钮 · 点组带下标提交

**Files:**
- Modify: `docs/majiang/web-ui-prototype/app.js`（`getPhasePrimaryActionId` 附近新增辅助函数；替换 `renderActionBar` 里旧选组块；改 `submitAction`；`appState.chiChoices` 可删）
- Test: `tests/majiang/web-table-v3.test.ts`、`tests/majiang/meld-fixture.test.ts`

**Interfaces:**
- Consumes: 快照 `availableActions` 中 `id === "chi"` 的 `chiCombinations: string[][]`；`model.responseContext.tile`；已有 `applyTileVisual(container, label, options)`、`normalizeTileLabel(label)`、`submitAction(actionId, chiCombinationIndex)`
- Produces:
  - `getChiCombinations(model) -> string[][]`（无吃或非数组则 `[]`）
  - `renderChiCombinationChoices(model, lockAllActions) -> void`
  - 能吃时吃钮 `hidden-by-phase` 且 `disabled`
  - 点第 `n` 组调用 `submitAction("chi", n)`；一组也传 `0`
  - 不再使用 `appState.chiChoices` 作为展开开关

- [ ] **Step 1: 在 `getResponseVisibleActionIds` 之后加入辅助函数与渲染函数**

```javascript
function getChiCombinations(model) {
  const chi = ((model && model.availableActions) || []).find((action) => action && action.id === "chi" && action.available);
  if (!chi || !Array.isArray(chi.chiCombinations)) return [];
  return chi.chiCombinations.filter((combo) => Array.isArray(combo) && combo.length === 3).map((combo) => combo.slice());
}

function renderChiCombinationChoices(model, lockAllActions) {
  const chiChoicesEl = document.getElementById("chiCombinationChoices");
  if (!chiChoicesEl) return;
  chiChoicesEl.innerHTML = "";
  const inResponse = model && model.phase === "response_window";
  const combos = inResponse ? getChiCombinations(model) : [];
  chiChoicesEl.classList.toggle("hidden", combos.length === 0);
  if (!combos.length) return;

  const calledTile = normalizeTileLabel(
    (model.responseContext && model.responseContext.tile) || (model.latestEvent && model.latestEvent.tile) || ""
  );
  const locked = Boolean(lockAllActions || model.submitting || appState.submitting);

  combos.forEach((combo, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chi-combination-btn";
    btn.setAttribute("data-chi-combination-index", String(idx));
    btn.setAttribute("aria-label", `吃 ${combo.join(" ")}`);
    btn.disabled = locked;

    let calledMarked = false;
    combo.forEach((tileLabel) => {
      const tileNode = document.createElement("span");
      tileNode.className = "chi-combination-tile";
      applyTileVisual(tileNode, tileLabel, { assetClassName: "tile-asset tile-asset--chi-choice" });
      if (!calledMarked && calledTile && normalizeTileLabel(tileLabel) === calledTile) {
        tileNode.classList.add("chi-combination-tile--called");
        calledMarked = true;
      }
      btn.appendChild(tileNode);
    });

    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      submitAction("chi", idx);
    });
    chiChoicesEl.appendChild(btn);
  });
}
```

匹配失败时整组仍可点，不加 `--called`，禁止改 `combo` 顺序。

- [ ] **Step 2: 替换 `renderActionBar` 旧选组块，并在能吃时隐藏吃钮**

删掉「多组吃选组入口」整段（当前约 1091–1109 行，以 `appState.chiChoices` 为开关、按钮文案 `吃法${idx + 1}` 的那段），改为：

```javascript
  renderChiCombinationChoices(model, lockAllActions);
```

在 `shouldShowByPriority` 的 `scope === "response"` 分支里，能吃且已有牌组时不要再露出吃钮：

```javascript
    if (scope === "response") {
      if (actionId === "chi" && getChiCombinations(model).length > 0) return false;
      return responseVisibleActionIds.includes(actionId);
    }
```

`getResponseVisibleActionIds` 仍返回含 `chi` 的序，供「能吃」判断；可见控件改由牌组承担，对应 GD-CONV-04。

- [ ] **Step 3: 改 `submitAction`，取消两步展开**

把 `submitAction` 开头「点吃且多组则先展开」整段（约 1916–1929 行）替换为：

```javascript
  if (actionId === "chi" && !Number.isInteger(chiCombinationIndex)) {
    const currentModel = getCurrentViewModel();
    const combos = getChiCombinations(currentModel);
    if (combos.length === 1) {
      chiCombinationIndex = 0;
    } else if (combos.length > 1) {
      announceForScreenReader("先选一组牌");
      return;
    }
  }
```

其后所有 `appState.chiChoices = null` 删除。`appState` 初始值、`resetMajiangPrototype` 里的 `chiChoices` 一并删除。提交失败分支不得假装已吃；不要在失败时清掉响应窗快照里的 `chiCombinations`（现有「拒绝时采纳服务端快照」可保留，牌组由下一次 `renderChiCombinationChoices` 按新快照重画）。

`submitAction` 在真正发出请求前已有 `appState.submitting = true; rerender();`，牌组按钮会随 `locked` 禁用，满足「提交中全部锁定」。

- [ ] **Step 4: 跑挂测与核心夹具**

Run:

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
npx mocha -r ts-node/register tests/majiang/meld-fixture.test.ts
```

Expected:

- `web-table-v3`：`吃组开窗即渲染实体牌`、`响应窗能吃时隐藏吃钮` 转绿；Enter / CSS 合同可仍红
- `meld-fixture`：全绿。核心层仍接受「单组吃不带下标」；UI 侧一组也会带 `0`。禁止为迁就 UI 去改 core 测试语义

- [ ] **Step 5: Commit（仅当用户明确要求时）**

```bash
git add docs/majiang/web-ui-prototype/app.js
git commit -m "$(cat <<'EOF'
feat: 响应窗能吃即摊开实体牌组并按下标提交

EOF
)"
```

---

