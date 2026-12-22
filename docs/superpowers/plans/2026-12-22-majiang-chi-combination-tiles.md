# 响应窗吃法改为实体牌组直选 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 响应窗能吃时直接摊开 1～3 组实体小牌，点一组立刻提交；取消「先点吃再选文字吃法」；「过」恢复可读；正式对局主桌面不露 GD-CONV 调试字。

**Architecture:** 只动原型层（动作条 DOM / 渲染 / 提交与键盘 / 样式）+ 源码合同挂测 + E2E（端到端）旅程。吃组数据只读快照里该次 `chi` 的 `chiCombinations`，回传 `chiCombinationIndex`。不改 `src/majiang/core/`，不在前端重算能不能吃。

**Tech Stack:** 静态原型 HTML/CSS/JS；Mocha + Chai 源码合同（`tests/majiang/web-table-v3.test.ts`）；核心夹具回归（`tests/majiang/meld-fixture.test.ts`）；Playwright E2E（`scripts/test/majiang-web-e2e.js`）

## Global Constraints

- 规格 SSOT（唯一事实来源）：`docs/superpowers/specs/2026-12-22-majiang-chi-combination-tiles-design.md`（设计已人批方案 A）
- **禁止**改核心层吃/碰/杠/胡判定或吃法枚举
- **禁止**把胡/碰/杠/过改成圆形浮钮（已否决方案 B）
- **禁止**把吃组叠在手牌上方（已否决方案 C）
- **禁止**本轮重做整桌、手牌、牌河、结算、大厅
- **禁止**有多组吃时用 Enter 擅自选定其中一组
- **禁止**新增动效库或依赖
- UI（用户界面）只展示核心层透传的 `chiCombinations`，回传 `chiCombinationIndex`；禁止前端自造吃法或改组内牌序凑高亮
- 「过」永不带金色主填；胡/碰/杠印章合同维持 `docs/superpowers/specs/2026-12-16-majiang-action-seal-buttons-design.md`
- 牌组牌面必须调用原型已有 `applyTileVisual`，禁止另做一套文字牌
- 提交说明中文；**仅当用户明确要求 commit 才提交**
- 工作区若已有无关 diff，**不要**并入本计划改动或同一提交
- 自动化通过 ≠ 人工验收通过；Agent 不得自批 `MJ-MAN-*`

---

## 对人说明（先人话）

现在响应窗里，能吃时要先点一颗「吃」小印，再从「吃法1：4筒 5筒 6筒」这种文字条里挑一组，跟桌上实体牌不是同一套语言。

做完后：能吃就直接看见 1～3 组小牌，点哪组就吃哪组；只有一组时旁边仍有能看清的「过」。能胡时「胡」仍最大最前。正式对局桌面上不再出现「待人验」调试字。

```mermaid
flowchart TB
  Open["响应窗打开"] --> CanChi{"能吃?"}
  CanChi -->|"否"| Seals["只出可执行印章加过"]
  CanChi -->|"是"| Groups["立刻摊开实体牌组 隐藏吃钮"]
  Groups --> Pri{"能胡碰杠?"}
  Pri -->|"是"| HuFirst["胡或碰杠仍最前 吃组靠后"]
  Pri -->|"否"| ChiMain["吃组是主选择 过在右"]
  HuFirst --> Click{"玩家点什么"}
  ChiMain --> Click
  Click -->|"某一组牌"| Submit["提交吃 带该组编号"]
  Click -->|"过"| Pass["放弃响应"]
  Click -->|"胡碰杠"| Other["走原印章"]
  Submit --> Ok{"核心层接受?"}
  Ok -->|"接受"| Next["进入出牌"]
  Ok -->|"拒绝"| Keep["牌组仍在 可重选"]
```

## File Structure

| 路径 | 职责 |
|------|------|
| `docs/majiang/web-ui-prototype/index.html` | `#chiCombinationChoices` 挪到「吃」与「过」之间；容器改成牌组槽 |
| `docs/majiang/web-ui-prototype/app.js` | 能吃即渲染牌组；隐藏吃钮；点组带下标；Enter / 数字键；正式对局隐藏调试注 |
| `docs/majiang/web-ui-prototype/styles.css` | 牌组、目标张高亮、金边焦点、「过」可读尺寸、窄屏换行 |
| `docs/majiang/web-ui-prototype/ui-copy.js` | 调试句可留，正式对局不得露出 |
| `tests/majiang/web-table-v3.test.ts` | 更新吃钮/两步选组合同；补牌组直选、「过」不镀金、无正式调试字 |
| `tests/majiang/meld-fixture.test.ts` | **不改断言语义**；确认核心层透传与按下标提交仍绿 |
| `scripts/test/majiang-web-e2e.js` | E07 单组吃、E18 多组吃、随机局多组吃：改为开窗即见牌组，点组才 POST |
| `scripts/test/majiang-web-e2e-catalog.js` | E18 标题改为「多组吃牌组直选」 |
| `docs/superpowers/specs/2026-11-18-majiang-web-e2e-catalog-design.md` | E18 一行与旅程说明对齐直选（不改场景 id） |

不新建业务文件。`view-model-adapter.js` / `api-bridge.js` 已透传 `chiCombinations` 与 `chiCombinationIndex`，本计划不改。

```mermaid
flowchart TB
  T1["Task1 源码合同先红"] --> T2["Task2 DOM槽位与调试注"]
  T2 --> T3["Task3 开窗摊牌组并提交"]
  T3 --> T4["Task4 Enter与数字键"]
  T4 --> T5["Task5 牌组与过钮样式"]
  T5 --> T6["Task6 E2E旅程改直选"]
  T6 --> T7["Task7 门禁与人工待验"]
```

| 迭代 | 交付 | 风险 | 回滚 |
|------|------|------|------|
| 本轮一次做完 T1–T7 | 响应窗吃牌组直选可演示 | 中：E2E 旧两步旅程会红；视觉金标可能因「过」变大而漂 | 还原上述文件；核心层未改，规则无回滚面 |

---

### Task 1: 源码合同 · 牌组直选与调试注先红

**Files:**
- Modify: `tests/majiang/web-table-v3.test.ts`
- Test: 同文件（读 HTML/CSS/JS 字符串合同）

**Interfaces:**
- Consumes: 规格 §4.1 出现规则、§4.2 主路径、§5 视觉合同、§6 调试说明、§8 验收 1～5
- Produces: 失败断言，驱动 Task 2–5；既有「胡钮主路径」「过不镀金」「可见序胡碰杠吃过」必须继续存在

- [ ] **Step 1: 改 DOM 序合同，并新增牌组/吃钮/调试注用例**

把现有用例 `印章条 DOM 视觉序：过在吃之后（过靠右）` **整段替换**为：

```typescript
  it('印章条 DOM 视觉序：胡碰杠之后是吃组槽，过仍靠右', () => {
    const bar = html.match(/action-seal-bar[\s\S]*?<\/section>/);
    expect(bar, '须有 action-seal-bar').to.exist;
    const hu = bar![0].search(/data-action-id=["']hu["']/);
    const peng = bar![0].search(/data-action-id=["']peng["']/);
    const gang = bar![0].search(/data-action-id=["']gang["']/);
    const chi = bar![0].search(/data-action-id=["']chi["']/);
    const chiSlot = bar![0].search(/id=["']chiCombinationChoices["']/);
    const pass = bar![0].search(/data-action-id=["']pass["']/);
    expect(hu).to.be.lessThan(peng);
    expect(peng).to.be.lessThan(gang);
    expect(gang).to.be.lessThan(chi);
    expect(chi).to.be.lessThan(chiSlot);
    expect(chiSlot).to.be.lessThan(pass);
    expect(bar![0]).to.match(/id=["']chiCombinationChoices["'][^>]*aria-label=["']吃法牌组["']/);
  });
```

在同一 `describe('CAP-T3 / MJ-T3-CENTER-01 / MJ-T3-TILE-01'` 内、过钮样式合同之后追加：

```typescript
  it('吃组开窗即渲染实体牌，禁止吃法文字两步', () => {
    expect(js).to.match(/function renderChiCombinationChoices/);
    expect(js).to.match(/applyTileVisual\(/);
    expect(js).to.match(/chiCombinations/);
    expect(js).to.match(/aria-label["'\s,]+[`'"]吃 /);
    expect(js).to.not.match(/吃法\$\{/);
    expect(js).to.not.match(/吃法1/);
    expect(js).to.match(/submitAction\(\s*["']chi["']\s*,\s*idx\s*\)/);
  });

  it('响应窗能吃时隐藏吃钮，且一组吃也必须带下标 0', () => {
    expect(js).to.match(/actionId === ["']chi["'][\s\S]{0,200}hidden-by-phase|chiCombinations[\s\S]{0,400}hidden-by-phase/);
    expect(js).to.match(/chiCombinationIndex\s*=\s*0|submitAction\(\s*["']chi["']\s*,\s*0\s*\)/);
  });

  it('多组吃时 Enter 不得擅自选定一组', () => {
    expect(js).to.match(/先选一组牌/);
    const enter = js.match(/if \(event\.key === ["']Enter["']\)[\s\S]*?event\.preventDefault\(\);\s*return;/);
    expect(enter, '须能截取 Enter 分支').to.exist;
    expect(enter![0]).to.match(/先选一组牌|chiCombinations/);
  });

  it('过钮可读下限：字号不低于兄弟印 16px，高度接近碰杠', () => {
    const passBlock = css.match(/\.action-btn\.action-seal(?:\.action-pass|\[data-action-id=["']pass["']\])[^{]*\{[^}]+\}/);
    expect(passBlock, '须有 pass 印章覆盖规则').to.exist;
    expect(passBlock![0]).to.match(/font-size:\s*16px/);
    expect(passBlock![0]).to.match(/min-height:\s*44px/);
    expect(passBlock![0]).to.not.match(/var\(--gold-1\)/);
  });

  it('吃组浅金细边且焦点不用网页蓝框', () => {
    expect(css).to.match(/\.chi-combination-btn/);
    expect(css).to.match(/\.chi-combination-tile--called/);
    expect(css).to.match(/\.chi-combination-btn:focus-visible/);
    expect(css).to.match(/\.chi-combination-btn:focus-visible[\s\S]{0,180}(gold|--gold)/);
    expect(css).to.not.match(/\.chi-combination-btn:focus[^{]*\{[^}]*outline:\s*[^;]*blue/i);
  });
```

把 `F-Table` 里现有用例 `牌山空可读；响应窗 GD-CONV 暂定注诚实标注` **整段替换**为：

```typescript
  it('牌山空可读；正式对局不露 GD-CONV 调试注', () => {
    expect(js).to.match(/wallEmptyLabel|is-wall-empty/);
    expect(js).to.match(/wallCount\)\s*===\s*0|Number\(model\.wallCount\)\s*===\s*0/);
    expect(html).to.match(/id=["']responseConventionNote["']/);
    expect(css).to.match(/\.response-convention-note/);
    expect(js).to.match(/responseConventionNote/);
    expect(js).to.match(/IS_ACCEPTANCE_MODE/);
    expect(js).to.match(/conventionNote\.classList\.toggle\(\s*["']hidden["']\s*,/);
    expect(js).to.not.match(/conventionNote\.classList\.toggle\(\s*["']hidden["']\s*,\s*scope !== ["']response["']\s*\)/);
  });
```

- [ ] **Step 2: 跑挂测，确认新合同为红**

Run:

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: FAIL。至少这些新/改用例红：`印章条 DOM 视觉序`、`吃组开窗即渲染实体牌`、`响应窗能吃时隐藏吃钮`、`多组吃时 Enter`、`过钮可读下限`、`吃组浅金细边`、`正式对局不露 GD-CONV`。既有胡主路径、过不镀金、可见序用例应仍绿。

- [ ] **Step 3: Commit（仅当用户明确要求时）**

```bash
git add tests/majiang/web-table-v3.test.ts
git commit -m "$(cat <<'EOF'
test: 先锁定响应窗吃牌组直选与过钮可读合同

EOF
)"
```

---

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

### Task 5: 牌组视觉 · 目标张高亮 · 「过」可读

**Files:**
- Modify: `docs/majiang/web-ui-prototype/styles.css`（`.action-seal-bar` 后追加牌组规则；改「过」桌面与窄屏块）
- Test: `tests/majiang/web-table-v3.test.ts`

**Interfaces:**
- Consumes: Task 3 产出的 class：`chi-combination-btn`、`chi-combination-tile`、`chi-combination-tile--called`、`tile-asset--chi-choice`
- Produces: 浅金细边整组按钮；小牌约为手牌六到七成；被吃张金边轻抬；`:focus-visible` 金边；「过」`font-size: 16px`、`min-height: 44px`，仍非金色主填

手牌现状：`.tile` 宽 `clamp(58px, 4.2vw, 76px)`、`min-height: 88px`；手牌图集 `.tile-asset--hand .tile-atlas` 为 `52×70`。六到七成取宽 `44px`、高 `60px`，图集 `34×46`。

- [ ] **Step 1: 在 `.action-seal-bar { ... }` 规则块之后追加**

```css
.chi-combination-choices {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: center;
  gap: 8px;
}

.chi-combination-choices.hidden {
  display: none !important;
}

.chi-combination-btn {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  padding: 4px 6px 6px;
  border-radius: 8px;
  border: 1px solid rgba(232, 197, 122, 0.72);
  background: rgba(12, 22, 18, 0.35);
  cursor: pointer;
}

.chi-combination-btn:hover:not(:disabled) {
  transform: translateY(-2px);
}

.chi-combination-btn:focus-visible {
  outline: 2px solid var(--gold-2);
  outline-offset: 2px;
}

.chi-combination-btn:disabled {
  cursor: default;
  opacity: 0.7;
}

.chi-combination-tile {
  position: relative;
  width: 44px;
  min-height: 60px;
  border-radius: 6px 6px 4px 4px;
  border: 1px solid #c8b894;
  background: linear-gradient(180deg, var(--tile-face-cream) 0%, #f4e7cd 68%, var(--tile-face-base) 100%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 3px 2px 6px;
}

.chi-combination-tile .tile-text-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
}

.tile-asset--chi-choice .tile-atlas {
  width: 34px;
  height: 46px;
}

.tile-asset--chi-choice .tile-sprite {
  width: 28px;
  height: 38px;
}

.chi-combination-tile--called {
  border-color: rgba(232, 186, 72, 0.95);
  box-shadow: 0 0 0 1px rgba(232, 186, 72, 0.7);
  transform: translateY(-3px);
}

@media (max-width: 720px) {
  .action-seal-bar {
    flex-wrap: wrap;
  }

  .chi-combination-choices {
    flex-basis: 100%;
  }
}
```

窄屏「过」必须仍可见：不要给 `.action-pass` 加 `display: none`。

- [ ] **Step 2: 放大「过」，仍禁止镀金**

把桌面「过」规则：

```css
.action-btn.action-seal.action-pass,
.action-btn.action-seal[data-action-id="pass"] {
  --seal-h: 40px;
  --seal-min-w: 56px;
  min-height: 40px;
  min-width: 56px;
  max-width: 64px;
  padding: 0 10px;
  font-size: 14px;
  ...
  color: #c8d0dc;
```

改为：

```css
.action-btn.action-seal.action-pass,
.action-btn.action-seal[data-action-id="pass"] {
  --seal-h: 44px;
  --seal-min-w: 72px;
  min-height: 44px;
  min-width: 72px;
  max-width: none;
  padding: 0 14px;
  font-size: 16px;
  margin-inline-start: 20px;
  color: #e8eef6;
  background: linear-gradient(180deg, #15201c, #0a1210);
  border: 1px solid rgba(160, 175, 190, 0.45);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.04),
    0 4px 10px rgba(0, 0, 0, 0.4);
  text-shadow: none;
}
```

同步改防御块 `.action-pass.action-main-path` / `.action-primary`，尺寸与字号与上面一致，背景仍用暗底，**不得**写入 `var(--gold-1)`。

窄屏（约 4368 行）「过」从 `font-size: 13px; min-height: 36px` 提到 `font-size: 16px; min-height: 44px`，颜色同样改成 `#e8eef6`。

- [ ] **Step 3: 跑挂测，确认 Task 1 合同全绿**

Run:

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: PASS（含既有胡主路径、过不镀金、可见序）。

- [ ] **Step 4: Commit（仅当用户明确要求时）**

```bash
git add docs/majiang/web-ui-prototype/styles.css
git commit -m "$(cat <<'EOF'
style: 吃牌组浅金细边，过钮恢复可读且不镀金

EOF
)"
```

---

### Task 6: E2E 旅程改为开窗直选牌组

**Files:**
- Modify: `scripts/test/majiang-web-e2e.js`（随机局多组吃约 412–434 行；`assertChiMultiSelectViaUi` 约 583–688 行）
- Modify: `scripts/test/majiang-web-e2e-catalog.js:43-47`
- Modify: `docs/superpowers/specs/2026-11-18-majiang-web-e2e-catalog-design.md` E18 那一行
- Test: E07 smoke（`chi-ready`）、E18 full（`chi-multi-ready`）

**Interfaces:**
- Consumes: 开窗即出现 `[data-chi-combination-index]`；`window.__majiangE2e.getChiCombinations()`；一组吃时 `submit("chi")` 仍可由 Task 3 补下标 `0`（E07 现走 helper，应继续绿）
- Produces: 多组吃 E2E 不再先 `submit("chi")` 等展开；开窗后直接点组；点组前不得 POST `/actions`

- [ ] **Step 1: 改随机局多组吃分支**

把 `playToEndViaUi` 里：

```javascript
        // 多组吃：点「吃」只打开选组界面（无 POST），须在选组界面点第一组才提交
        if (actionId === 'chi') {
          const chiCombinations = await page.evaluate(() =>
            window.__majiangE2e.getChiCombinations
              ? window.__majiangE2e.getChiCombinations()
              : []
          );
          if (Array.isArray(chiCombinations) && chiCombinations.length > 1) {
            await page.evaluate(async () => {
              await window.__majiangE2e.submit('chi');
            });
            await Promise.all([
              page.waitForResponse(
                (r) => r.url().includes('/actions') && r.request().method() === 'POST',
                { timeout: 120000 }
              ),
              page.click('[data-chi-combination-index="0"]'),
            ]);
```

改成：

```javascript
        // 多组吃：开窗即见牌组，点第一组才提交；禁止先 submit(chi) 再选
        if (actionId === 'chi') {
          const chiCombinations = await page.evaluate(() =>
            window.__majiangE2e.getChiCombinations
              ? window.__majiangE2e.getChiCombinations()
              : []
          );
          if (Array.isArray(chiCombinations) && chiCombinations.length > 1) {
            await page.waitForSelector('[data-chi-combination-index="0"]', {
              timeout: 10000,
              state: 'visible',
            });
            await Promise.all([
              page.waitForResponse(
                (r) => r.url().includes('/actions') && r.request().method() === 'POST',
                { timeout: 120000 }
              ),
              page.click('[data-chi-combination-index="0"]'),
            ]);
```

- [ ] **Step 2: 重写 E18 `assertChiMultiSelectViaUi`**

把函数注释与「点吃只展开」整段换成：

```javascript
/**
 * E18：多组吃牌组直选。
 * 开窗即见 3 组实体牌（无「吃」钮、无 POST）→ 点所选组才提交 → 副露为所选组合。
 */
async function assertChiMultiSelectViaUi(base) {
  return withBrowser(async (page) => {
    await page.goto(`${base}/index.html?fixture=chi-multi-ready`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/games') &&
          r.request().method() === 'POST' &&
          r.status() === 201,
        { timeout: 60000 }
      ),
      page.click('#startGameBtn'),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      if (!api) return false;
      const ids = api.getAvailableActionIds();
      const combos = api.getChiCombinations ? api.getChiCombinations() : [];
      return (
        api.getPhase() === 'response_window' &&
        ids.includes('chi') &&
        !ids.includes('confirm') &&
        Array.isArray(combos) &&
        combos.length === 3
      );
    }, null, { timeout: 30000 });

    const combosBefore = await page.evaluate(() => window.__majiangE2e.getChiCombinations());
    if (JSON.stringify(combosBefore) !== JSON.stringify([
      ['3万', '4万', '5万'],
      ['4万', '5万', '6万'],
      ['5万', '6万', '7万'],
    ])) {
      throw new Error(`chi-multi-ready unexpected combos: ${JSON.stringify(combosBefore)}`);
    }

    await page.waitForSelector('[data-chi-combination-index="2"]', {
      timeout: 10000,
      state: 'visible',
    });

    const chiSealVisible = await page.evaluate(() => {
      const btn = document.querySelector('[data-action-id="chi"]');
      if (!btn) return false;
      const style = window.getComputedStyle(btn);
      return style.display !== 'none' && style.visibility !== 'hidden' && !btn.classList.contains('hidden-by-phase');
    });
    if (chiSealVisible) {
      throw new Error('chi multi: chi seal must stay hidden when combination tiles are shown');
    }

    const groupCount = await page.$$eval('[data-chi-combination-index]', (nodes) => nodes.length);
    if (groupCount !== 3) {
      throw new Error(`chi multi: expected 3 combination buttons, got ${groupCount}`);
    }

    const bodyText = await page.evaluate(() => document.body.innerText || '');
    if (/吃法\s*[123]/.test(bodyText)) {
      throw new Error('chi multi: must not show 吃法1/2/3 text');
    }

    let prematurePost = false;
    const onPremature = (r) => {
      if (r.url().includes('/actions') && r.request().method() === 'POST') {
        prematurePost = true;
      }
    };
    page.on('response', onPremature);
    try {
      await page.waitForTimeout(200);
      if (prematurePost) {
        throw new Error('chi multi: opening response window must not POST before combination pick');
      }
    } finally {
      page.off('response', onPremature);
    }

    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/actions') && r.request().method() === 'POST',
        { timeout: 60000 }
      ),
      page.click('[data-chi-combination-index="2"]'),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      return api && !api.isSubmitting() && api.getPhase() === 'player_turn';
    }, null, { timeout: 30000 });

    const meldGroups = await page.evaluate(() =>
      window.__majiangE2e.getSelfMeldGroups
        ? window.__majiangE2e.getSelfMeldGroups()
        : []
    );
    const hasSelected = meldGroups.some(
      (g) => Array.isArray(g) && g.join(',') === '5万,6万,7万'
    );
    if (!hasSelected) {
      throw new Error(
        `chi multi: expected east meld 5/6/7万 after pick index 2; got ${JSON.stringify(meldGroups)}`
      );
    }
    return {
      fixture: 'chi-multi-ready',
      did: 'chi',
      selectedIndex: 2,
      phase: 'player_turn',
      meld: ['5万', '6万', '7万'],
    };
  });
}
```

E07 `assertMeldFixtureViaUi(..., 'chi-ready', 'chi')` 继续 `submit('chi')`：Task 3 在仅一组时补 `chiCombinationIndex = 0`。若 E07 红，先查提交是否带了下标，不要改 core。

- [ ] **Step 3: 同步目录文案**

`scripts/test/majiang-web-e2e-catalog.js`：

```javascript
    title: '多组吃牌组直选',
```

`docs/superpowers/specs/2026-11-18-majiang-web-e2e-catalog-design.md` E18 行改为：

```markdown
| E18 | 多组吃牌组直选 | `chi-multi-ready` | 开窗即见 3 组实体牌；点所选组后副露为该组 | full |
```

人读矩阵 `.cursor/rules/91-majiang-web-e2e-matrix.mdc` 是生成投影，本计划不手改；若后续同步规则源，把 E18 标题一并改掉。

- [ ] **Step 4: 跑 smoke 与 E18**

Run:

```bash
npm run majiang:web:e2e
MAJIANG_E2E_SUITE=full node scripts/test/majiang-web-e2e.js
```

若 full 太久，至少保证 E07（smoke 内 `chi-ready`）与 E18 绿。Expected: E07 / E18 PASS。随机局若抽到多组吃，不得再因「先 submit chi」失败。

- [ ] **Step 5: Commit（仅当用户明确要求时）**

```bash
git add scripts/test/majiang-web-e2e.js scripts/test/majiang-web-e2e-catalog.js docs/superpowers/specs/2026-11-18-majiang-web-e2e-catalog-design.md
git commit -m "$(cat <<'EOF'
test: 多组吃 E2E 改为开窗直选实体牌组

EOF
)"
```

---

### Task 7: 门禁回归 · 人工待验（不代签）

**Files:**
- Test only；不改产品代码，除非前序任务漏网
- 人工清单：`docs/testing/manual-test-checklist.md`（只提示编号，不改签字栏）

**Interfaces:**
- Consumes: Task 1–6 全部完成
- Produces: 自动化证据；人工验收表留给真人。Agent 不得把 MJ-MAN 写成通过

- [ ] **Step 1: 跑合并门禁与相关自动化**

Run:

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts tests/majiang/meld-fixture.test.ts
npm run test:gate
npm run majiang:web:e2e
```

Expected: 上述命令 PASS。`test:gate` 若因环境缺服务失败，记录真实失败原因，禁止假绿。

有桌面 Chrome 时再跑：

```bash
npm run majiang:web:e2e:full
```

视觉金标：本轮改了「过」尺寸，`npm run majiang:web:visual` **可能**像素漂移。visual 失败 ≠ 功能失败；禁止擅自 `MAJIANG_VISUAL_UPDATE=1`。把差异截图留给人复核。visual / e2e 通过 ≠ 视觉冲顶。

- [ ] **Step 2: 启动可玩入口，按规格验收 1～5 做人工对照（等人签字）**

```bash
npm run majiang:api-server
```

打开 `http://localhost:4100/`。夹具可用 `?fixture=chi-multi-ready` / `?fixture=chi-ready`（以服务端实际支持为准）。

| 规格验收 | 须看见 |
|----------|--------|
| 1 三组吃 | 三组实体牌；点中间一组吃成对应顺子；无「吃」钮、无「吃法1」 |
| 2 一组吃 | 一组牌可点；旁边「过」能看清 |
| 3 能胡又能吃 | 「胡」最大最前；「过」最右且非金色主钮 |
| 4 提交失败 | 牌组仍在，可重选或点「过」（若现场难造失败，记阻塞，不代签） |
| 5 正式对局 | 主桌面无「GD-CONV / 待人验」 |

- [ ] **Step 3: 提示人工编号，不代签**

本轮改 `docs/majiang/web-ui-prototype/`，按触发表提示：`MJ-MAN-02`、`MJ-MAN-03`、`MJ-MAN-04`、`MJ-MAN-05`、`MJ-MAN-08`（按实际改动裁剪）。可跑：

```bash
bash scripts/test/check_manual_test_scope.sh docs/majiang/web-ui-prototype/app.js docs/majiang/web-ui-prototype/index.html docs/majiang/web-ui-prototype/styles.css
```

结论写「自动化已跑、待人验」，不得写「人工验收通过」。

- [ ] **Step 4: 人批通过后，可将本规格文首改为「实现完成，待视觉人批归档」；Agent 不得自行宣称视觉冲顶通过**

---

## Self-Review（写计划时已核对）

| 规格条款 | 对应任务 |
|----------|----------|
| §2 直选 / 一组也直选 / 取消两步 / 胡优先 / 过可读 / 无调试字 / 不改 core | T2–T5 + T7；Global Constraints |
| §3 硬不做 | Global Constraints |
| §4.1 出现规则、隐藏吃钮、按下标含 0 | T3 |
| §4.2 Enter 与数字键 | T4 |
| §5 视觉合同、读屏 aria-label、目标张匹配失败不改序 | T3 + T5 |
| §6 提交中锁定、失败可重选、离窗清空（随快照重渲）、调试注 | T2 + T3 |
| §7 改动落点 | File Structure；adapter/bridge 已具备故不改 |
| §8 验收 1～6 | T6 自动化 + T7 人工 |
| §9 范围边界 | 无整桌/移动端/改规则任务 |
| E2E 旧两步旅程（规格未单列但现状必红） | T6 |

无 TBD /「类似 Task N」占位。函数名统一为 `getChiCombinations` / `renderChiCombinationChoices` / `submitAction("chi", idx)`。`meld-fixture` 单组不带下标仍成功，与 UI 一组带 `0` 并存，不把 UI 判定写进 core 测试。
