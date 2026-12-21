# Final fix wave review package

## game-session applyAction hosting reject (context)
115-/**
116- * 无头对局会话（CAP-ENG-SESSION … CAP-WEB-BRIDGE）。
117- * auto：4 AI；api：1 人 + 3 AI，applyAction 后 AI 续走到人类决策点或终局。
118- */
119-export class GameSession {
120-  readonly game: Game;
121-  readonly mode: GameSessionMode;
122-  readonly gameId: string;
123-  readonly fixture?: SessionFixtureId;
124-  private readonly handler: GameEventHandler;
125-  private started = false;
126-  /** 关键节点复盘（开局/出牌/吃碰杠过/胡/流局）；不记每摸 */
127-  private readonly replayTimeline: TableReplayEntry[] = [];
128-  private replaySeq = 0;
129-  private replayEndedLogged = false;
130:  private autoHost = false;
131-
132-  private constructor(
133-    game: Game,
134-    handler: GameEventHandler,
135-    mode: GameSessionMode,
136-    gameId: string,
137-    fixture?: SessionFixtureId
138-  ) {
139-    this.game = game;
140-    this.handler = handler;
141-    this.mode = mode;
142-    this.gameId = gameId;
143-    this.fixture = fixture;
144-  }
145-
--
220-    if (this.mode !== 'api') {
221-      throw new Error('GameSession.applyAction only supported in api mode');
222-    }
223-    if (!this.started) {
224-      throw new SessionActionError('game not started');
225-    }
226-    if (!action || typeof action.id !== 'string' || !action.id) {
227-      throw new SessionActionError('action.id required');
228-    }
229-
230-    if (action.id === 'auto_host') {
231-      return this.applyAutoHostMeta(action.enabled);
232-    }
233-
234-    // 托管代打：开着时拒绝人手吃碰杠出牌/胡/过；关托管仍走上方元动作分支
235:    if (this.autoHost) {
236:      throw new SessionActionError('托管中请先关闭托管');
237-    }
238-
239-    const before = this.fingerprint();
240-    const snapshot = this.getTableSnapshot();
241-    const allowed = snapshot.availableActions.find((a) => a.id === action.id && a.available);
242-    if (!allowed) {
243-      throw new SessionActionError(`action not available: ${action.id}`);
244-    }
245-
246-    if (this.game.state === GameState.WAITING_ACTION) {
247-      await this.applyHumanResponse(action);
248-    } else if (action.id === 'discard') {
249-      await this.applyHumanDiscard(action.tileIndex);
250-    } else if (action.id === 'hu') {
251-      await this.applyHumanTsumoHu();
--
297-  }
298-
299-  /** CAP-ENG-SNAP：引擎权威快照，可供 createTableViewModelFromSnapshot */
300-  getTableSnapshot(options?: BuildTableSnapshotOptions): TableSnapshot {
301-    // nextTurn/currentPlayerDraw 自摸后可能已 ENDED 但未走 markWinnerStats；快照出口幂等补结算
302-    if (this.game.state === GameState.ENDED) {
303-      this.handler.settleEndedRound();
304-      this.appendReplayEndIfNeeded();
305-    }
306-    const defaults: BuildTableSnapshotOptions = {
307-      gameId: this.gameId,
308-      ...(this.mode === 'api' ? { selfSeatId: 'east' as const } : {}),
309-      resultTypeHint: this.handler.getLastWinKind() ?? undefined,
310-      winPresentation: this.handler.getLastWinPresentation() ?? undefined,
311-      replay: { timeline: this.replayTimeline },

## test additions vs after-task-4
--- .superpowers/sdd/2026-12-18-majiang-auto-host/snapshots/after-task-4/auto-host.test.ts	2026-12-18 12:17:58
+++ tests/majiang/auto-host.test.ts	2026-12-18 12:24:19
@@ -175,6 +175,36 @@
     expect(session.fingerprint()).to.equal(fp);
   });
 
+  it('托管中拒绝人手 peng/discard；关托管仍可关', async () => {
+    const session = GameSession.create({
+      mode: 'api',
+      gameId: 'ah-reject-manual',
+      fixture: 'ting-off-ready',
+    });
+    session.start();
+    const on = await session.applyAction({ id: 'auto_host', enabled: true });
+    expect(on.autoHost).to.equal(true);
+    expect(session.getState()).to.not.equal(GameState.ENDED);
+
+    const fp = session.fingerprint();
+    for (const id of ['peng', 'discard'] as const) {
+      let err: unknown;
+      try {
+        await session.applyAction({ id });
+      } catch (e) {
+        err = e;
+      }
+      expect(err).to.be.instanceOf(SessionActionError);
+      expect((err as SessionActionError).statusCode).to.equal(400);
+      expect((err as SessionActionError).message).to.match(/托管中/);
+    }
+    expect(session.fingerprint()).to.equal(fp);
+    expect(session.getTableSnapshot().autoHost).to.equal(true);
+
+    const off = await session.applyAction({ id: 'auto_host', enabled: false });
+    expect(off.autoHost).to.equal(false);
+  });
+
   it('ting-peng-ready：托管中响应窗不能胡 → 自动过，未形成人类碰', async () => {
     const session = GameSession.create({
       mode: 'api',
@@ -208,4 +238,15 @@
     expect(on.autoHost).to.equal(true);
     expect(on.canEnableAutoHost).to.equal(true);
   });
+
+  it('api-bridge：auto_host 请求体包含 enabled', () => {
+    const fs = require('fs');
+    const path = require('path');
+    const bridge = fs.readFileSync(
+      path.join(__dirname, '../../docs/majiang/web-ui-prototype/api-bridge.js'),
+      'utf8'
+    );
+    expect(bridge).to.match(/auto_host/);
+    expect(bridge).to.match(/enabled/);
+  });
 });

## applyAction region vs after-task-4
3-@@ -231,6 +231,11 @@
4-       return this.applyAutoHostMeta(action.enabled);
5-     }
6- 
7-+    // 托管代打：开着时拒绝人手吃碰杠出牌/胡/过；关托管仍走上方元动作分支
8:+    if (this.autoHost) {
9:+      throw new SessionActionError('托管中请先关闭托管');
10-+    }
11-+
12-     const before = this.fingerprint();
13-     const snapshot = this.getTableSnapshot();
14-     const allowed = snapshot.availableActions.find((a) => a.id === action.id && a.available);
