# Final review package — majiang auto-host
MERGE_BASE: 7bf41401aa2c0ce1d9726f1da819efe530629c66
HEAD: WORKING_TREE (no commits per policy)

## Status
## feat/majiang-auto-host
 M docs/majiang/web-ui-prototype/api-bridge.js
 M docs/majiang/web-ui-prototype/app.js
 M docs/majiang/web-ui-prototype/index.html
 M docs/majiang/web-ui-prototype/styles.css
 M docs/majiang/web-ui-prototype/view-model-adapter.js
 M src/majiang/session/game-session.ts
 M src/majiang/session/table-snapshot.ts
 M tests/majiang/web-table-v3.test.ts
?? .codegraph/
?? docs/superpowers/plans/2026-12-18-majiang-auto-host.md
?? docs/superpowers/specs/2026-12-18-majiang-auto-host-design.md
?? tests/majiang/auto-host.test.ts

## Diff stat (tracked)
 docs/majiang/web-ui-prototype/api-bridge.js        |   6 +
 docs/majiang/web-ui-prototype/app.js               |  74 +++++-
 docs/majiang/web-ui-prototype/index.html           |   9 +-
 docs/majiang/web-ui-prototype/styles.css           |  32 ++-
 .../majiang/web-ui-prototype/view-model-adapter.js |   2 +
 src/majiang/session/game-session.ts                | 279 ++++++++++++++++++++-
 src/majiang/session/table-snapshot.ts              |   8 +
 tests/majiang/web-table-v3.test.ts                 |  21 ++
 8 files changed, 414 insertions(+), 17 deletions(-)

## Untracked tests
-rw-r--r--  1 felix  staff  8746 Dec 18 12:18 tests/majiang/auto-host.test.ts

## Full tracked diff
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
diff --git a/src/majiang/session/game-session.ts b/src/majiang/session/game-session.ts
index cb3d059..1a2b32b 100644
--- a/src/majiang/session/game-session.ts
+++ b/src/majiang/session/game-session.ts
@@ -2,16 +2,17 @@ import { Game, GameState } from '../core/game';
 import { Player, PlayerState, PlayerType } from '../core/player';
 import { PlayerAction } from '../core/rule-types';
 import { RuleEngine } from '../core/rule-engine';
 import { FengValue, Tile, TileType } from '../core/tile';
 import { TileManager } from '../core/tile-manager';
 import { GameEventHandler } from '../ui/game-event-handler';
 import * as input from '../ui/input';
 import { AUTO_PLAY_MODE, setAutoPlayMode } from '../config/runtime-state';
+import { pickDiscardIndex } from '../strategy/heuristics';
 import { AutoTrainPlayerStat, AutoTrainResult } from './auto-train-result';
 import {
   BuildTableSnapshotOptions,
   TableReplayEntry,
   TableReplayMarker,
   TableSnapshot,
   buildReplaySeatSummary,
   buildTableSnapshotFromGame,
@@ -28,33 +29,39 @@ export type SessionFixtureId =
   | 'chi-ready'
   | 'chi-multi-ready'
   | 'hu-ready'
   | 'pass-ready'
   | 'gang-ready'
   | 'tsumo-ready'
   | 'draw-ready'
   | 'discard-ready'
-  | 'angang-ready';
+  | 'angang-ready'
+  | 'ting-discard-ready'
+  | 'ting-peng-ready'
+  | 'ting-off-ready';
 
 /** 兼容别名：避免一次改爆调用方 */
 export type MeldFixtureId = SessionFixtureId;
 
 /** 已安装夹具白名单；未装 ID 不列入，避免 catalog 误用 */
 export const MELD_FIXTURE_IDS: readonly SessionFixtureId[] = [
   'peng-ready',
   'chi-ready',
   'chi-multi-ready',
   'hu-ready',
   'pass-ready',
   'gang-ready',
   'tsumo-ready',
   'draw-ready',
   'discard-ready',
   'angang-ready',
+  'ting-discard-ready',
+  'ting-peng-ready',
+  'ting-off-ready',
 ] as const;
 
 export const SESSION_FIXTURE_IDS = MELD_FIXTURE_IDS;
 
 export interface GameSessionOptions {
   mode?: GameSessionMode;
   /** api 模式：稳定对局 id，写入快照 gameId */
   gameId?: string;
@@ -68,16 +75,18 @@ export interface GameSessionOptions {
 }
 
 /** CAP-API-GAME / CAP-WEB-BRIDGE：客户端提交的动作（状态机仍在服务端 Session） */
 export interface SessionActionInput {
   id: string;
   tileIndex?: number;
   /** 仅 id='chi'：吃法下标（0 起），对应快照 chi 动作 chiCombinations 的顺序；多组时必填，单组可省略 */
   chiCombinationIndex?: number;
+  /** 仅 id='auto_host'：开/关 */
+  enabled?: boolean;
 }
 
 export class SessionActionError extends Error {
   readonly statusCode = 400;
 
   constructor(message: string) {
     super(message);
     this.name = 'SessionActionError';
@@ -113,16 +122,17 @@ export class GameSession {
   readonly gameId: string;
   readonly fixture?: SessionFixtureId;
   private readonly handler: GameEventHandler;
   private started = false;
   /** 关键节点复盘（开局/出牌/吃碰杠过/胡/流局）；不记每摸 */
   private readonly replayTimeline: TableReplayEntry[] = [];
   private replaySeq = 0;
   private replayEndedLogged = false;
+  private autoHost = false;
 
   private constructor(
     game: Game,
     handler: GameEventHandler,
     mode: GameSessionMode,
     gameId: string,
     fixture?: SessionFixtureId
   ) {
@@ -188,16 +198,22 @@ export class GameSession {
     } else if (this.fixture === 'tsumo-ready') {
       this.installTsumoReadyFixture();
     } else if (this.fixture === 'draw-ready') {
       this.installDrawReadyFixture();
     } else if (this.fixture === 'discard-ready') {
       this.installDiscardReadyFixture();
     } else if (this.fixture === 'angang-ready') {
       this.installAngangReadyFixture();
+    } else if (this.fixture === 'ting-discard-ready') {
+      this.installTingDiscardReadyFixture();
+    } else if (this.fixture === 'ting-peng-ready') {
+      this.installTingPengReadyFixture();
+    } else if (this.fixture === 'ting-off-ready') {
+      this.installTingOffReadyFixture();
     }
   }
 
   /**
    * CAP-WEB-BRIDGE：应用客户端动作；非法则抛 SessionActionError 且不脏写。
    * 出牌后 AI 续走直至轮到人类、响应窗或终局（禁止假 waiting_ai 死等）。
    */
   async applyAction(action: SessionActionInput): Promise<TableSnapshot> {
@@ -206,16 +222,20 @@ export class GameSession {
     }
     if (!this.started) {
       throw new SessionActionError('game not started');
     }
     if (!action || typeof action.id !== 'string' || !action.id) {
       throw new SessionActionError('action.id required');
     }
 
+    if (action.id === 'auto_host') {
+      return this.applyAutoHostMeta(action.enabled);
+    }
+
     const before = this.fingerprint();
     const snapshot = this.getTableSnapshot();
     const allowed = snapshot.availableActions.find((a) => a.id === action.id && a.available);
     if (!allowed) {
       throw new SessionActionError(`action not available: ${action.id}`);
     }
 
     if (this.game.state === GameState.WAITING_ACTION) {
@@ -279,20 +299,50 @@ export class GameSession {
       this.appendReplayEndIfNeeded();
     }
     const defaults: BuildTableSnapshotOptions = {
       gameId: this.gameId,
       ...(this.mode === 'api' ? { selfSeatId: 'east' as const } : {}),
       resultTypeHint: this.handler.getLastWinKind() ?? undefined,
       winPresentation: this.handler.getLastWinPresentation() ?? undefined,
       replay: { timeline: this.replayTimeline },
+      autoHost: this.autoHost,
+      canEnableAutoHost: this.computeCanEnableAutoHost(),
     };
     return buildTableSnapshotFromGame(this.game, { ...defaults, ...options });
   }
 
+  private computeCanEnableAutoHost(): boolean {
+    if (this.game.state === GameState.ENDED) return false;
+    // auto 模式无人类：不可开托管（避免 getHumanPlayer 抛错打断快照出口）
+    const human = this.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN);
+    if (!human) return false;
+    return RuleEngine.calculateShanten(human) === 0;
+  }
+
+  /** Session 元动作：开/关自动托管；不查 availableActions，不跑 fingerprint 无变化断言 */
+  private async applyAutoHostMeta(enabled: unknown): Promise<TableSnapshot> {
+    if (typeof enabled !== 'boolean') {
+      throw new SessionActionError('auto_host.enabled must be boolean');
+    }
+    if (enabled) {
+      if (!this.computeCanEnableAutoHost()) {
+        throw new SessionActionError('auto_host requires shanten 0 and not ended');
+      }
+      this.autoHost = true;
+      await this.runAutoHostLoop();
+      return this.getTableSnapshot();
+    }
+    if (!this.autoHost) {
+      throw new SessionActionError('auto_host already off');
+    }
+    this.autoHost = false;
+    return this.getTableSnapshot();
+  }
+
   /** 用于非法动作后断言「未脏写」 */
   fingerprint(): string {
     const players = this.game.getAllPlayers();
     const hands = players.map((p) => p.handTiles.map((t) => t.toString()).join(',')).join('|');
     const rivers = players
       .map((p) => (p.discardedTiles || []).map((t) => t.toString()).join(','))
       .join('|');
     return `${this.game.state}:${this.game.currentPlayerIndex}:${hands}:${rivers}`;
@@ -572,16 +622,83 @@ export class GameSession {
     if (this.getState() !== GameState.PLAYING && this.getState() !== GameState.WAITING_ACTION) {
       this.markWinnerStats();
       return true;
     }
 
     return false;
   }
 
+  /**
+   * 托管环：AI 推进至人类决策点 → 代胡/代过/保听代出 →（apply* 内已续 AI）再检查。
+   * 方案 A：tryAutoHostOneStep 调用的 apply* 末尾只 advanceAi，不重入本环。
+   */
+  private async runAutoHostLoop(): Promise<void> {
+    let guard = 0;
+    while (this.autoHost && this.game.state !== GameState.ENDED) {
+      guard += 1;
+      if (guard > 500) {
+        throw new Error('GameSession: auto-host loop exceeded guard');
+      }
+      // 若已在人类决策点（开托管当下），先别空转 AI
+      const atHumanDecision =
+        this.game.state === GameState.WAITING_ACTION ||
+        (this.game.state === GameState.PLAYING &&
+          this.game.getCurrentPlayer()?.type === PlayerType.HUMAN);
+      if (!atHumanDecision) {
+        await this.advanceAiUntilHumanOrEnd();
+        // 显式断言打破 while(state!==ENDED) 收窄（否则 TS2367）
+        if ((this.game.state as GameState) === GameState.ENDED || !this.autoHost) return;
+      }
+      const stepped = await this.tryAutoHostOneStep();
+      if (!stepped) return;
+      // apply* 内部已 advanceAi；下一轮 while 检查是否仍停在人类点
+    }
+  }
+
+  /** 执行一步托管动作；执行了返回 true。暗杠不代做，优先胡再出牌。 */
+  private async tryAutoHostOneStep(): Promise<boolean> {
+    if (!this.autoHost || (this.game.state as GameState) === GameState.ENDED) return false;
+
+    const snap = this.getTableSnapshot();
+    const has = (id: string) => snap.availableActions.some((a) => a.id === id && a.available);
+
+    if (this.game.state === GameState.WAITING_ACTION) {
+      if (has('hu')) {
+        await this.applyHumanResponse({ id: 'hu' });
+        return true;
+      }
+      if (has('pass')) {
+        await this.applyHumanResponse({ id: 'pass' });
+        return true;
+      }
+      return false;
+    }
+
+    // player_turn
+    if (has('hu')) {
+      await this.applyHumanTsumoHu();
+      return true;
+    }
+    if (has('discard')) {
+      const human = this.getHumanPlayer();
+      const tileIndex = pickDiscardIndex({
+        handTiles: human.handTiles,
+        revealedSets: human.revealedSets,
+        visibleDiscards: this.game
+          .getAllPlayers()
+          .flatMap((p) => p.discardedTiles || []),
+      });
+      if (tileIndex < 0) return false;
+      await this.applyHumanDiscard(tileIndex);
+      return true;
+    }
+    return false;
+  }
+
   private async advanceAiUntilHumanOrEnd(): Promise<void> {
     const prevAuto = AUTO_PLAY_MODE;
     setAutoPlayMode(true);
     try {
       let guard = 0;
       while (this.game.state === GameState.PLAYING) {
         guard += 1;
         if (guard > 500) {
@@ -922,16 +1039,176 @@ export class GameSession {
     ];
     human.sortHand();
 
     if (!RuleEngine.canHu(human, null, { isDrawn: true }, { ghost: this.game.ghostTile })) {
       throw new Error('fixture tsumo-ready: HU not available');
     }
   }
 
+  /**
+   * 听牌须出：14 张已听、不能自摸胡；抽空牌山，代出后易流局。
+   * ponytail: 基于 tsumo-ready，末张换废牌 1筒；向听断言为准，不改 core。
+   */
+  private installTingDiscardReadyFixture(): void {
+    const players = this.game.getAllPlayers();
+    const human = this.getHumanPlayer();
+    this.game.setCurrentPlayerIndex(0);
+    this.game.setState(GameState.PLAYING);
+    this.game.setLastDiscardedTile(null);
+    this.clearResponseWindow();
+
+    for (const p of players) {
+      p.handTiles = p.handTiles.filter(
+        (t) => !(t.type === TileType.FENG && t.value === FengValue.DONG)
+      );
+    }
+
+    human.handTiles = [
+      new Tile(TileType.WAN, 1, 9801),
+      new Tile(TileType.WAN, 1, 9802),
+      new Tile(TileType.WAN, 1, 9803),
+      new Tile(TileType.WAN, 2, 9804),
+      new Tile(TileType.WAN, 3, 9805),
+      new Tile(TileType.WAN, 4, 9806),
+      new Tile(TileType.TIAO, 3, 9807),
+      new Tile(TileType.TIAO, 4, 9808),
+      new Tile(TileType.TIAO, 5, 9809),
+      new Tile(TileType.TONG, 7, 9810),
+      new Tile(TileType.TONG, 8, 9811),
+      new Tile(TileType.TONG, 9, 9812),
+      new Tile(TileType.FENG, FengValue.DONG, 9813),
+      new Tile(TileType.TONG, 1, 9814), // 废牌
+    ];
+    human.sortHand();
+    human.lastDrawnTile =
+      human.handTiles.find((t) => t.id === 9814) ?? human.handTiles[human.handTiles.length - 1];
+
+    if (RuleEngine.calculateShanten(human) !== 0) {
+      throw new Error('fixture ting-discard-ready: expected shanten 0');
+    }
+    if (RuleEngine.canHu(human, null, { isDrawn: true }, { ghost: this.game.ghostTile })) {
+      throw new Error('fixture ting-discard-ready: must not be winning hand');
+    }
+
+    const wall = TileManager.getInstance();
+    while (wall.getRemainingTiles() > 0) {
+      wall.drawTile();
+    }
+  }
+
+  /**
+   * 听牌响应窗：可碰不可胡 → 托管应自动过。
+   * ponytail: brief 的 55+孤张 向听≠0；改为 455 条（仍两张 5 条）以过安装断言，不改 core。
+   */
+  private installTingPengReadyFixture(): void {
+    const players = this.game.getAllPlayers();
+    const human = this.getHumanPlayer();
+    const discarderIndex = 1;
+    this.game.setCurrentPlayerIndex(discarderIndex);
+    const discarder = players[discarderIndex];
+
+    for (const p of players) {
+      p.handTiles = p.handTiles.filter(
+        (t) =>
+          !(t.type === TileType.FENG && t.value === FengValue.DONG) &&
+          !(t.type === TileType.TIAO && t.value === 5)
+      );
+    }
+
+    human.handTiles = [
+      new Tile(TileType.WAN, 1, 9901),
+      new Tile(TileType.WAN, 1, 9902),
+      new Tile(TileType.WAN, 1, 9903),
+      new Tile(TileType.WAN, 2, 9904),
+      new Tile(TileType.WAN, 3, 9905),
+      new Tile(TileType.WAN, 4, 9906),
+      new Tile(TileType.TIAO, 4, 9907),
+      new Tile(TileType.TIAO, 5, 9908),
+      new Tile(TileType.TIAO, 5, 9909),
+      new Tile(TileType.TONG, 7, 9910),
+      new Tile(TileType.TONG, 8, 9911),
+      new Tile(TileType.TONG, 9, 9912),
+      new Tile(TileType.FENG, FengValue.DONG, 9913),
+    ];
+    human.sortHand();
+
+    if (RuleEngine.calculateShanten(human) !== 0) {
+      throw new Error('fixture ting-peng-ready: expected shanten 0');
+    }
+
+    const discarded = new Tile(TileType.TIAO, 5, 9914);
+    discarder.discardedTiles.push(discarded);
+    this.game.setLastDiscardedTile(discarded);
+
+    const actions = this.listHumanResponseActions(discarded);
+    if (!actions.includes(PlayerAction.PENG) || actions.includes(PlayerAction.HU)) {
+      throw new Error('fixture ting-peng-ready: need PENG without HU');
+    }
+    this.openResponseWindow(discarded, actions);
+
+    const wall = TileManager.getInstance();
+    while (wall.getRemainingTiles() > 0) {
+      wall.drawTile();
+    }
+  }
+
+  /**
+   * 关托管验收：听牌响应窗可碰不可胡，但故意不给 pass。
+   * 开托管后环无法代步 → 停在未终局决策点，便于断言 enabled:false。
+   * ponytail: 不抽空牌山；升级可改为「代过一步后真停在人类出牌点」。
+   */
+  private installTingOffReadyFixture(): void {
+    const players = this.game.getAllPlayers();
+    const human = this.getHumanPlayer();
+    const discarderIndex = 1;
+    this.game.setCurrentPlayerIndex(discarderIndex);
+    const discarder = players[discarderIndex];
+
+    for (const p of players) {
+      p.handTiles = p.handTiles.filter(
+        (t) =>
+          !(t.type === TileType.FENG && t.value === FengValue.DONG) &&
+          !(t.type === TileType.TIAO && t.value === 5)
+      );
+    }
+
+    human.handTiles = [
+      new Tile(TileType.WAN, 1, 9921),
+      new Tile(TileType.WAN, 1, 9922),
+      new Tile(TileType.WAN, 1, 9923),
+      new Tile(TileType.WAN, 2, 9924),
+      new Tile(TileType.WAN, 3, 9925),
+      new Tile(TileType.WAN, 4, 9926),
+      new Tile(TileType.TIAO, 4, 9927),
+      new Tile(TileType.TIAO, 5, 9928),
+      new Tile(TileType.TIAO, 5, 9929),
+      new Tile(TileType.TONG, 7, 9930),
+      new Tile(TileType.TONG, 8, 9931),
+      new Tile(TileType.TONG, 9, 9932),
+      new Tile(TileType.FENG, FengValue.DONG, 9933),
+    ];
+    human.sortHand();
+
+    if (RuleEngine.calculateShanten(human) !== 0) {
+      throw new Error('fixture ting-off-ready: expected shanten 0');
+    }
+
+    const discarded = new Tile(TileType.TIAO, 5, 9934);
+    discarder.discardedTiles.push(discarded);
+    this.game.setLastDiscardedTile(discarded);
+
+    const actions = this.listHumanResponseActions(discarded);
+    if (!actions.includes(PlayerAction.PENG) || actions.includes(PlayerAction.HU)) {
+      throw new Error('fixture ting-off-ready: need PENG without HU');
+    }
+    // 故意不给 pass：托管环无法代步，开托管后仍停在响应窗
+    this.openResponseWindow(discarded, [PlayerAction.PENG]);
+  }
+
   /**
    * 固定响应窗：南家打出东风，人类听东风 → 能胡（荣和）。
    * ponytail: 只改手牌/河牌/pending，不改 core 判定。
    */
   private installHuReadyFixture(): void {
     const players = this.game.getAllPlayers();
     const human = this.getHumanPlayer();
     const discarderIndex = 1; // 南家 AI
diff --git a/src/majiang/session/table-snapshot.ts b/src/majiang/session/table-snapshot.ts
index 4d4eced..7d95dde 100644
--- a/src/majiang/session/table-snapshot.ts
+++ b/src/majiang/session/table-snapshot.ts
@@ -118,32 +118,38 @@ export interface TableSnapshot {
     responseHint: string;
   };
   responseContext: {
     sourcePlayerId: string;
     tile: string;
     highlightedRiverSeatId: string;
     remainingMs: number | null;
   };
+  /** 当前是否开着托管（Session 权威；UI 只读） */
+  autoHost: boolean;
+  /** 向听=0 且未终局时可开（UI 灰显/隐藏依据；禁止 UI 自算向听） */
+  canEnableAutoHost: boolean;
 }
 
 export interface BuildTableSnapshotOptions {
   gameId?: string;
   /** 视角座位，默认 south（与原型一致） */
   selfSeatId?: 'east' | 'south' | 'west' | 'north';
   /** 胡牌形态提示（自摸/荣和）；缺省时有赢家则按 tsumo */
   resultTypeHint?: 'tsumo' | 'ron';
   /** 胡时/结算写入的展示字段；禁止 UI 自造番型 */
   winPresentation?: {
     winningTile?: string | null;
     isRobbingKong?: boolean;
     fanLines?: TableResultFanLine[];
   };
   /** Session 记事时间线；缺省空数组 */
   replay?: { timeline: TableReplayEntry[] };
+  autoHost?: boolean;
+  canEnableAutoHost?: boolean;
 }
 
 function formatScoreDelta(delta: number): string {
   if (!Number.isFinite(delta) || delta === 0) return '0';
   return delta > 0 ? `+${delta}` : String(delta);
 }
 
 const SEAT_IDS = ['east', 'south', 'west', 'north'] as const;
@@ -449,10 +455,12 @@ export function buildTableSnapshotFromGame(
       responseHint: '',
     },
     responseContext: {
       sourcePlayerId: pending ? seatIdAt(pending.fromPlayerId) : '',
       tile: pending?.tile ? pending.tile.toString() : lastTile ? lastTile.toString() : '',
       highlightedRiverSeatId: pending ? seatIdAt(pending.fromPlayerId) : '',
       remainingMs: null,
     },
+    autoHost: options.autoHost ?? false,
+    canEnableAutoHost: options.canEnableAutoHost ?? false,
   };
 }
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

## Untracked auto-host.test.ts (full)
import { expect } from 'chai';
import sinon from 'sinon';
import { GameState } from '../../src/majiang/core/game';
import { PlayerType } from '../../src/majiang/core/player';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import { GameSession, SessionActionError } from '../../src/majiang/session/game-session';
import * as input from '../../src/majiang/ui/input';
import { setAutoPlayMode } from '../../src/majiang/config/runtime-state';

describe('自动托管 auto-host（Session 托管环）', function () {
  this.timeout(60000);

  let consoleLogStub: sinon.SinonStub;
  let askQuestionStub: sinon.SinonStub;

  beforeEach(() => {
    consoleLogStub = sinon.stub(console, 'log');
    askQuestionStub = sinon.stub(input, 'askQuestion').resolves('n');
    setAutoPlayMode(false);
  });

  afterEach(() => {
    consoleLogStub.restore();
    askQuestionStub.restore();
  });

  it('快照默认 autoHost=false，且含 canEnableAutoHost 布尔字段', () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-snap-default',
      fixture: 'discard-ready',
    });
    session.start();
    const snap = session.getTableSnapshot();
    expect(snap).to.have.property('autoHost', false);
    expect(snap).to.have.property('canEnableAutoHost');
    expect(snap.canEnableAutoHost).to.be.a('boolean');
  });

  it('tsumo-ready：可开托管；未开时能胡不自动终局', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-no-auto-hu',
      fixture: 'tsumo-ready',
    });
    session.start();
    const before = session.getTableSnapshot();
    expect(before.canEnableAutoHost).to.equal(true);
    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(true);
    expect(before.phase).to.equal('player_turn');
    expect(session.getState()).to.not.equal(GameState.ENDED);
  });

  it('向听不为 0 时 enabled:true → SessionActionError 400，autoHost 仍为 false', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-reject',
      fixture: 'discard-ready',
    });
    session.start();
    const human = session.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN)!;
    // discard-ready 手牌随机；一律换成高向听散牌，避免偶发听牌与「14 一万→向听 0」陷阱
    const { Tile, TileType, FengValue } = await import('../../src/majiang/core/tile');
    human.handTiles = [
      new Tile(TileType.WAN, 1, 8001),
      new Tile(TileType.WAN, 4, 8002),
      new Tile(TileType.WAN, 7, 8003),
      new Tile(TileType.TIAO, 1, 8004),
      new Tile(TileType.TIAO, 4, 8005),
      new Tile(TileType.TIAO, 7, 8006),
      new Tile(TileType.TONG, 1, 8007),
      new Tile(TileType.TONG, 4, 8008),
      new Tile(TileType.TONG, 7, 8009),
      new Tile(TileType.FENG, FengValue.DONG, 8010),
      new Tile(TileType.FENG, FengValue.NAN, 8011),
      new Tile(TileType.FENG, FengValue.XI, 8012),
      new Tile(TileType.FENG, FengValue.BEI, 8013),
      new Tile(TileType.WAN, 2, 8014),
    ];
    expect(RuleEngine.calculateShanten(human)).to.not.equal(0);
    expect(session.getTableSnapshot().canEnableAutoHost).to.equal(false);

    const fp = session.fingerprint();
    let err: unknown;
    try {
      await session.applyAction({ id: 'auto_host', enabled: true });
    } catch (e) {
      err = e;
    }
    expect(err).to.be.instanceOf(SessionActionError);
    expect((err as SessionActionError).statusCode).to.equal(400);
    expect(session.getTableSnapshot().autoHost).to.equal(false);
    expect(session.fingerprint()).to.equal(fp);
  });

  it('已听时可开关：enabled true → autoHost true；再 false → 关闭', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-toggle',
      fixture: 'tsumo-ready',
    });
    session.start();
    expect(session.getTableSnapshot().canEnableAutoHost).to.equal(true);

    // Task 2 阶段：开托管只改标志（Task 3 前环未接，不会自动胡）
    // 若 Task 3 已合并，本用例改为「开后立刻终局」见 Task 3/4
    const on = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(on.autoHost).to.equal(true);

    // 若环已接通且已终局，关托管应 400 或不可关——Task 4 用未终局夹具覆盖「可关」
    if (session.getState() !== GameState.ENDED) {
      const off = await session.applyAction({ id: 'auto_host', enabled: false });
      expect(off.autoHost).to.equal(false);
    }
  });

  it('tsumo-ready：开托管后无需人手 hu，对局进入 ended', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-auto-tsumo',
      fixture: 'tsumo-ready',
    });
    session.start();
    const snap = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(snap.autoHost).to.equal(true);
    expect(snap.phase).to.equal('ended');
    expect(session.getState()).to.equal(GameState.ENDED);
  });

  it('hu-ready：开托管后响应窗自动荣和至 ended', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-auto-ron',
      fixture: 'hu-ready',
    });
    session.start();
    const snap = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(snap.phase).to.equal('ended');
    expect(session.getState()).to.equal(GameState.ENDED);
  });

  it('ting-discard-ready：开托管后无需人手 discard，推进至 ended（流局或胡）', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-ting-discard',
      fixture: 'ting-discard-ready',
    });
    session.start();
    const before = session.getTableSnapshot();
    expect(before.canEnableAutoHost).to.equal(true);
    expect(before.availableActions.some((a) => a.id === 'discard' && a.available)).to.equal(true);
    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(false);

    const snap = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(snap.phase).to.equal('ended');
  });

  it('关托管：enabled false 后 autoHost=false，且不再自动执行', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-off-meta',
      fixture: 'ting-off-ready',
    });
    session.start();
    const on = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(on.phase).to.not.equal('ended');
    expect(session.getState()).to.not.equal(GameState.ENDED);
    expect(on.autoHost).to.equal(true);

    const off = await session.applyAction({ id: 'auto_host', enabled: false });
    expect(off.autoHost).to.equal(false);
    expect(off.phase).to.not.equal('ended');
    const fp = session.fingerprint();
    await new Promise((r) => setTimeout(r, 20));
    expect(session.fingerprint()).to.equal(fp);
  });

  it('ting-peng-ready：托管中响应窗不能胡 → 自动过，未形成人类碰', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-auto-pass',
      fixture: 'ting-peng-ready',
    });
    session.start();
    const before = session.getTableSnapshot();
    expect(before.phase).to.equal('response_window');
    expect(before.canEnableAutoHost).to.equal(true);
    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(false);
    expect(before.availableActions.some((a) => a.id === 'peng' && a.available)).to.equal(true);

    const after = await session.applyAction({ id: 'auto_host', enabled: true });
    const human = session.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN)!;
    expect(human.revealedSets.some((s) => s.type === 'PENG')).to.equal(false);
    expect(after.phase).to.not.equal('response_window');
  });

  it('快照 autoHost 与 canEnableAutoHost 与开关一致', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-fields',
      fixture: 'ting-off-ready',
    });
    session.start();
    expect(session.getTableSnapshot().autoHost).to.equal(false);
    expect(session.getTableSnapshot().canEnableAutoHost).to.equal(true);
    const on = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(on.phase).to.not.equal('ended');
    expect(on.autoHost).to.equal(true);
    expect(on.canEnableAutoHost).to.equal(true);
  });

  it('api-bridge：auto_host 请求体包含 enabled', () => {
    const fs = require('fs');
    const path = require('path');
    const bridge = fs.readFileSync(
      path.join(__dirname, '../../docs/majiang/web-ui-prototype/api-bridge.js'),
      'utf8'
    );
    expect(bridge).to.match(/auto_host/);
    expect(bridge).to.match(/enabled/);
  });
});
