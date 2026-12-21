# Review package — Task 6

## git status proto + tests
## feat/majiang-auto-host
 M docs/majiang/web-ui-prototype/api-bridge.js
 M docs/majiang/web-ui-prototype/app.js
 M docs/majiang/web-ui-prototype/index.html
 M docs/majiang/web-ui-prototype/styles.css
 M docs/majiang/web-ui-prototype/view-model-adapter.js
 M tests/majiang/web-table-v3.test.ts

## Diffs
diff --git a/docs/majiang/web-ui-prototype/api-bridge.js b/docs/majiang/web-ui-prototype/api-bridge.js
index d210a73..dedc549 100644
--- a/docs/majiang/web-ui-prototype/api-bridge.js
+++ b/docs/majiang/web-ui-prototype/api-bridge.js
@@ -67,16 +67,22 @@
       if (payload == null || !Number.isInteger(payload.selectedTileIndex)) {
         return { ok: false, error: makeError("请先点选手牌再出牌") };
       }
       body.tileIndex = payload.selectedTileIndex;
     }
     if (actionId === "chi" && payload && Number.isInteger(payload.chiCombinationIndex)) {
       body.chiCombinationIndex = payload.chiCombinationIndex;
     }
+    if (actionId === "auto_host") {
+      if (payload == null || typeof payload.enabled !== "boolean") {
+        return { ok: false, error: makeError("托管开关缺少 enabled") };
+      }
+      body.enabled = payload.enabled;
+    }
 
     const result = await requestJson("POST", `/games/${gameId}/actions`, body);
     if (!result.ok) {
       // 被拒时把服务端最新快照随结果带回，界面须采纳它恢复（不得停留在旧态冻结）
       const serverSnapshot = result.json && result.json.snapshot;
       return {
         ok: false,
         error: makeError((result.json && result.json.error) || `动作被拒 (${result.status})`, {
diff --git a/docs/majiang/web-ui-prototype/app.js b/docs/majiang/web-ui-prototype/app.js
index b4fdb32..6f189be 100644
--- a/docs/majiang/web-ui-prototype/app.js
+++ b/docs/majiang/web-ui-prototype/app.js
@@ -919,47 +919,102 @@ function isGhostHandTile(tile, model) {
   if (!model || !model.enableGhost || !model.ghostTileLabel) return false;
   return normalizeTileLabel(tile) === normalizeTileLabel(model.ghostTileLabel);
 }
 
 function renderHand(model) {
   const hand = document.getElementById("handTiles");
   hand.innerHTML = "";
   const lockHand = model.phase === "ended" || appState.phase === "table_loading" || appState.submitting;
-  const canDiscard = model.phase === "player_turn" && (model.availableActions || []).some((a) => a.id === "discard" && a.available);
+  const hosting = Boolean(model.autoHost);
+  const canDiscard =
+    !hosting &&
+    model.phase === "player_turn" &&
+    (model.availableActions || []).some((a) => a.id === "discard" && a.available);
   const huReady = (model.availableActions || []).some((a) => a.id === "hu" && a.available);
   handDisplayOrder(model).forEach((idx) => {
     const tile = model.selfHand[idx];
     const btn = document.createElement("button");
     btn.type = "button";
     btn.className = "tile";
     btn.dataset.handIndex = String(idx);
     if (idx === model.drawnTileIndex) btn.classList.add("tile--drawn");
     if (isGhostHandTile(tile, model)) btn.classList.add("tile--ghost");
     if (model.phase === "response_window" && tile === model.responseContext.tile) btn.classList.add("tile--response-match");
     if (appState.selectedTileIndex === idx && model.phase === "response_window") btn.classList.add("tile--response-focus");
     if (appState.selectedTileIndex === idx) btn.classList.add("selected");
     applyTileVisual(btn, tile, { assetClassName: "tile-asset tile-asset--hand" });
     const ghostMark = isGhostHandTile(tile, model) ? "，鬼" : "";
     btn.setAttribute("aria-label", `手牌 ${tile}${ghostMark}${appState.selectedTileIndex === idx ? "，已选中" : ""}`);
     btn.setAttribute("aria-pressed", appState.selectedTileIndex === idx ? "true" : "false");
-    btn.disabled = lockHand;
+    btn.disabled = lockHand || hosting;
+    if (hosting) btn.setAttribute("aria-disabled", "true");
     btn.addEventListener("click", () => {
       appState.inlineError = null;
+      // 托管中禁选手牌出牌（只读快照 autoHost，不在 UI 算向听）
+      if (model.autoHost) return;
       if (canDiscard && appState.selectedTileIndex === idx && !huReady) {
         submitAction("discard");
         return;
       }
       appState.selectedTileIndex = idx;
       rerender();
     });
     hand.appendChild(btn);
   });
 }
 
+function renderAutoHostToggle(model) {
+  const el = document.getElementById("autoHostToggle");
+  if (!el) return;
+  el.checked = Boolean(model.autoHost);
+  const canOn = Boolean(model.canEnableAutoHost);
+  // 已开时可关；未开时仅 canEnable 可点
+  el.disabled = model.autoHost ? false : !canOn;
+  el.setAttribute("aria-disabled", el.disabled ? "true" : "false");
+  el.parentElement && el.parentElement.classList.toggle("is-disabled", el.disabled);
+}
+
+function bindAutoHostToggle() {
+  const el = document.getElementById("autoHostToggle");
+  if (!el || el.dataset.bound === "1") return;
+  el.dataset.bound = "1";
+  el.addEventListener("change", () => {
+    const enabled = Boolean(el.checked);
+    submitAutoHost(enabled);
+  });
+}
+
+async function submitAutoHost(enabled) {
+  const handler = appState.actionHandler || defaultActionHandler;
+  appState.submitting = true;
+  rerender();
+  try {
+    const result = await handler({
+      actionId: "auto_host",
+      payload: { enabled },
+      model: getCurrentViewModel(),
+    });
+    if (!result.ok) {
+      // 恢复 checkbox
+      const el = document.getElementById("autoHostToggle");
+      if (el) el.checked = Boolean(appState.tableSnapshot && appState.tableSnapshot.autoHost);
+      showToast((result.error && result.error.message) || "托管切换失败", "error");
+      if (result.snapshot || result.nextModel) {
+        appState.tableSnapshot = result.snapshot || result.nextModel;
+      }
+      return;
+    }
+    appState.tableSnapshot = result.nextModel;
+  } finally {
+    appState.submitting = false;
+    rerender();
+  }
+}
+
 function renderActionBar(model) {
   const sortedActions = [...model.availableActions].sort((a, b) => ACTION_ORDER.indexOf(a.id) - ACTION_ORDER.indexOf(b.id));
   const actionMap = new Map(sortedActions.map((a) => [a.id, a]));
   const availableReasonList = document.getElementById("availableActionReasons");
   const actionStageSummary = document.getElementById("actionStageSummary");
   const disabledReasons = [];
   availableReasonList.innerHTML = "";
 
@@ -1399,16 +1454,17 @@ function rerender() {
   tablePage.classList.toggle("is-response-window", model.phase === "response_window");
   setGlobalSyncError(model.globalError);
   setInlineError(appState.inlineError);
   renderStatus(model);
   renderFeedback(model);
   renderSeats(model);
   renderRiver(model);
   renderHand(model);
+  renderAutoHostToggle(model);
   renderActionBar(model);
   renderTimeline(model);
   renderDiagnostics(model);
   renderResult(model);
   renderReplay(model);
   renderResponseBeam(model);
   renderResponseCallout(model);
   const secondary = document.getElementById("secondaryContext");
@@ -1496,26 +1552,31 @@ async function defaultGameCreationHandler({ lobby } = {}) {
         timeline: [
           { id: "r0", ts: nowTag(), text: "开局发牌", marker: "start", seatSummary: { south: { score: 100, handCount: 14 }, north: { score: 100 }, west: { score: 100 }, east: { score: 100 } } },
         ],
       },
     },
   };
 }
 
-async function defaultActionHandler({ actionId, model }) {
+async function defaultActionHandler({ actionId, payload, model }) {
   await new Promise((resolve) => setTimeout(resolve, 420));
   const next = structuredClone(model);
   const ts = nowTag();
 
   const addEvent = (text, marker, scoreDelta, seatSummary) => {
     next.eventTimeline.unshift({ id: `e-${Date.now()}`, ts, text, marker, scoreDelta, seatSummary });
     next.replay.timeline.unshift({ id: `r-${Date.now()}`, ts, text, marker, seatSummary: seatSummary || {} });
   };
 
+  if (actionId === "auto_host") {
+    next.autoHost = Boolean(payload && payload.enabled);
+    return { ok: true, nextModel: next };
+  }
+
   if (actionId === "cancel") {
     addEvent("你 取消当前选择", "", "", { south: { selected: false } });
     next.phase = "player_turn";
     return { ok: true, nextModel: next };
   }
 
   if (actionId === "confirm") {
     addEvent("你 确认本次动作", "", "", { south: { confirmed: true } });
@@ -1679,16 +1740,17 @@ async function submitAction(actionId, chiCombinationIndex) {
     showToast("状态同步失败", "error");
   } finally {
     appState.submitting = false;
     rerender();
   }
 }
 
 function bindEvents() {
+  bindAutoHostToggle();
   document.getElementById("startGameBtn").addEventListener("click", createGame);
   const lobbyErrorRetry = document.getElementById("lobbyErrorRetry");
   if (lobbyErrorRetry) {
     lobbyErrorRetry.addEventListener("click", createGame);
   }
   const modeGhost = document.getElementById("modeGhost");
   const modePlain = document.getElementById("modePlain");
   if (modeGhost) {
@@ -1887,17 +1949,21 @@ function bindEvents() {
       appState.selectedTileIndex = nextIndex;
       announceForScreenReader(`已选中手牌 ${model.selfHand[nextIndex]}`);
       event.preventDefault();
       rerender();
       return;
     }
 
     if (event.key === "Enter") {
-      const canDiscard = model.phase === "player_turn" && (model.availableActions || []).some((a) => a.id === "discard" && a.available);
+      const hosting = Boolean(model.autoHost);
+      const canDiscard =
+        !hosting &&
+        model.phase === "player_turn" &&
+        (model.availableActions || []).some((a) => a.id === "discard" && a.available);
       const huReady = (model.availableActions || []).some((a) => a.id === "hu" && a.available);
       if (canDiscard && !huReady && appState.selectedTileIndex !== null) {
         submitAction("discard");
         event.preventDefault();
         return;
       }
       const primaryBtn = getPrimaryActionForPhase(model);
       if (!primaryBtn) {
diff --git a/docs/majiang/web-ui-prototype/index.html b/docs/majiang/web-ui-prototype/index.html
index 0bbf3e4..9201ca0 100644
--- a/docs/majiang/web-ui-prototype/index.html
+++ b/docs/majiang/web-ui-prototype/index.html
@@ -286,17 +286,24 @@
           <div id="chiCombinationChoices" class="chi-combination-choices hidden" role="group" aria-label="吃法选择"></div>
           <button type="button" class="action-btn action-seal action-confirm-cancel" data-action-id="confirm" data-phase-scope="turn" hidden>确认</button>
           <button type="button" class="action-btn action-seal action-confirm-cancel" data-action-id="cancel" data-phase-scope="turn" hidden>取消</button>
           <button id="openResult" type="button" class="action-btn action-seal action-secondary action-btn-aux">查看结算</button>
         </section>
         <p id="responseConventionNote" class="response-convention-note hidden" role="note">响应条按 GD-CONV 暂定排布 · 缺真机静帧 · 待人验</p>
 
         <section class="hand-panel">
-          <div class="hand-head"><span>你的手牌</span><span id="actionReason" class="action-reason"></span></div>
+          <div class="hand-head">
+            <span>你的手牌</span>
+            <label class="auto-host-toggle" title="听牌后可托管">
+              <input id="autoHostToggle" type="checkbox" />
+              <span>托管</span>
+            </label>
+            <span id="actionReason" class="action-reason"></span>
+          </div>
           <div class="hand-row">
             <div id="selfMeldList" class="meld-list meld-list--self hidden" aria-label="己方副露"></div>
             <div id="handTiles" class="hand-tiles" role="group" aria-label="手牌区，可用左右方向键选择"></div>
           </div>
         </section>
         </section>
       </div>
       <div id="responseBeam" class="response-beam hidden" aria-hidden="true"><span class="response-beam-head"></span></div>
diff --git a/docs/majiang/web-ui-prototype/styles.css b/docs/majiang/web-ui-prototype/styles.css
index 1ca58f9..fafef16 100644
--- a/docs/majiang/web-ui-prototype/styles.css
+++ b/docs/majiang/web-ui-prototype/styles.css
@@ -2576,25 +2576,35 @@ body {
   background: transparent;
   box-shadow: none;
   padding: 2px 8px 10px;
   position: relative;
   z-index: 1;
 }
 
 .hand-head {
-  position: absolute;
-  width: 1px;
-  height: 1px;
-  padding: 0;
-  margin: -1px;
-  overflow: hidden;
-  clip: rect(0, 0, 0, 0);
-  white-space: nowrap;
-  border: 0;
+  display: flex;
+  align-items: center;
+  gap: 0.35rem;
+  margin: 0 0 4px;
+  padding: 0 4px;
+  font-size: 0.85rem;
+  color: rgba(255, 230, 176, 0.72);
+}
+
+.auto-host-toggle {
+  display: inline-flex;
+  align-items: center;
+  gap: 0.35rem;
+  margin-left: 0.75rem;
+  font-size: 0.85rem;
+  user-select: none;
+}
+.auto-host-toggle.is-disabled {
+  opacity: 0.45;
 }
 
 .action-reason {
   color: rgba(255, 230, 176, 0.55);
   font-weight: 600;
   font-size: 10px;
   letter-spacing: 0.02em;
 }
@@ -3935,19 +3945,19 @@ td {
 
   .hand-panel {
     margin-top: 0;
     padding: 2px 6px 8px;
     border-radius: 10px 10px 0 0;
     width: 100%;
   }
 
-  /* 竞品/W8-A 移动：手牌单排近大透视，禁止 7×2 说明书网格 */
+  /* 竞品/W8-A 移动：手牌单排近大透视，禁止 7×2 说明书网格；保留托管开关行 */
   .hand-head {
-    display: none;
+    display: flex;
   }
 
   .hand-tiles {
     display: flex;
     flex-wrap: nowrap;
     justify-content: center;
     align-items: flex-end;
     gap: 0;
diff --git a/docs/majiang/web-ui-prototype/view-model-adapter.js b/docs/majiang/web-ui-prototype/view-model-adapter.js
index 72e7814..5a32f60 100644
--- a/docs/majiang/web-ui-prototype/view-model-adapter.js
+++ b/docs/majiang/web-ui-prototype/view-model-adapter.js
@@ -113,16 +113,18 @@
       resultSummary: source.resultSummary || null,
       diagnostics: source.diagnostics || {},
       replay: source.replay || { timeline: [] },
       globalError: modelError,
       submitting: Boolean(source.submitting),
       recoverable,
       retryAction,
       diagnosticContext,
+      autoHost: Boolean(source.autoHost),
+      canEnableAutoHost: Boolean(source.canEnableAutoHost),
     };
   }
 
   function createDefaultLobbyState() {
     return {
       players: 4,
       aiType: "RuleBased + AlphaZero Adapter",
       ruleSet: "广东推倒胡",
diff --git a/tests/majiang/web-table-v3.test.ts b/tests/majiang/web-table-v3.test.ts
index e031273..bf196bc 100644
--- a/tests/majiang/web-table-v3.test.ts
+++ b/tests/majiang/web-table-v3.test.ts
@@ -299,8 +299,29 @@ describe('ResultModal 广东结算范式合同', () => {
     expect(css).to.match(/restartBtn|result-restart|#restartBtn/);
     // 禁止四列同级大按钮宫格继续绑在结算操作区
     const actions = css.match(/#resultModal[\s\S]{0,1200}\.modal-actions\s*\{[^}]+\}|\.result-modal-actions\s*\{[^}]+\}/);
     if (actions) {
       expect(actions[0]).to.not.match(/grid-template-columns:\s*repeat\(\s*4/);
     }
   });
 });
+
+describe('自动托管 Web 开关贴槽', () => {
+  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
+  const html = fs.readFileSync(path.join(protoRoot, 'index.html'), 'utf8');
+
+  it('手牌标题旁有托管开关，文案为托管且不含立直', () => {
+    expect(html).to.match(/id="autoHostToggle"/);
+    expect(html).to.match(/托管/);
+    expect(html).to.not.match(/立直/);
+    const head = html.match(/class="hand-head"[\s\S]*?<\/div>/);
+    expect(head?.[0] || '').to.match(/autoHostToggle/);
+  });
+
+  it('app.js：托管中禁止手牌出牌点击', () => {
+    const js = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');
+    expect(js).to.match(/autoHost/);
+    expect(js).to.match(/canEnableAutoHost/);
+    // 点击手牌路径须读取 autoHost 并 early-return
+    expect(js).to.match(/autoHost[\s\S]{0,200}return/);
+  });
+});
