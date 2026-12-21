# Review package — Task 2 (delta vs after-task-1 snapshot)
BASE: after-task-1 snapshot (Task 1 complete, uncommitted)
HEAD: WORKING_TREE

## Diff stat
 game-session.ts |   26 ++++++++++++++++++++++++++
 1 file changed, 26 insertions(+)

## game-session.ts
--- .superpowers/sdd/2026-12-18-majiang-auto-host/snapshots/after-task-1/game-session.ts	2026-12-18 12:06:10
+++ src/majiang/session/game-session.ts	2026-12-18 12:07:51
@@ -66,20 +66,22 @@
    */
   enableGhost?: boolean;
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
   }
 }
@@ -203,20 +205,24 @@
    */
   async applyAction(action: SessionActionInput): Promise<TableSnapshot> {
     if (this.mode !== 'api') {
       throw new Error('GameSession.applyAction only supported in api mode');
     }
     if (!this.started) {
       throw new SessionActionError('game not started');
     }
     if (!action || typeof action.id !== 'string' || !action.id) {
       throw new SessionActionError('action.id required');
+    }
+
+    if (action.id === 'auto_host') {
+      return this.applyAutoHostMeta(action.enabled);
     }
 
     const before = this.fingerprint();
     const snapshot = this.getTableSnapshot();
     const allowed = snapshot.availableActions.find((a) => a.id === action.id && a.available);
     if (!allowed) {
       throw new SessionActionError(`action not available: ${action.id}`);
     }
 
     if (this.game.state === GameState.WAITING_ACTION) {
@@ -290,20 +296,40 @@
     };
     return buildTableSnapshotFromGame(this.game, { ...defaults, ...options });
   }
 
   private computeCanEnableAutoHost(): boolean {
     if (this.game.state === GameState.ENDED) return false;
     // auto 模式无人类：不可开托管（避免 getHumanPlayer 抛错打断快照出口）
     const human = this.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN);
     if (!human) return false;
     return RuleEngine.calculateShanten(human) === 0;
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
+      // Task 3：await this.runAutoHostLoop();
+      return this.getTableSnapshot();
+    }
+    if (!this.autoHost) {
+      throw new SessionActionError('auto_host already off');
+    }
+    this.autoHost = false;
+    return this.getTableSnapshot();
   }
 
   /** 用于非法动作后断言「未脏写」 */
   fingerprint(): string {
     const players = this.game.getAllPlayers();
     const hands = players.map((p) => p.handTiles.map((t) => t.toString()).join(',')).join('|');
     const rivers = players
       .map((p) => (p.discardedTiles || []).map((t) => t.toString()).join(','))
       .join('|');
     return `${this.game.state}:${this.game.currentPlayerIndex}:${hands}:${rivers}`;

## auto-host.test.ts
--- .superpowers/sdd/2026-12-18-majiang-auto-host/snapshots/after-task-1/auto-host.test.ts	2026-12-18 12:06:10
+++ tests/majiang/auto-host.test.ts	2026-12-18 12:07:30
@@ -29,11 +29,77 @@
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
+
+  it('tsumo-ready：可开托管；未开时能胡不自动终局', async () => {
+    const session = GameSession.create({
+      mode: 'api',
+      gameId: 'ah-no-auto-hu',
+      fixture: 'tsumo-ready',
+    });
+    session.start();
+    const before = session.getTableSnapshot();
+    expect(before.canEnableAutoHost).to.equal(true);
+    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(true);
+    expect(before.phase).to.equal('player_turn');
+    expect(session.getState()).to.not.equal(GameState.ENDED);
+  });
+
+  it('向听不为 0 时 enabled:true → SessionActionError 400，autoHost 仍为 false', async () => {
+    const session = GameSession.create({
+      mode: 'api',
+      gameId: 'ah-reject',
+      fixture: 'discard-ready',
+    });
+    session.start();
+    const human = session.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN)!;
+    // discard-ready 手牌随机，多数非听；若偶发听牌则本用例改用强制改手牌
+    if (RuleEngine.calculateShanten(human) === 0) {
+      human.handTiles = human.handTiles.slice(0, 14);
+      // 打散成明显非听：保留前 14 张已足够随机；若仍为 0，换成全一万不成牌型
+      const { Tile, TileType } = await import('../../src/majiang/core/tile');
+      human.handTiles = Array.from({ length: 14 }, (_, i) => new Tile(TileType.WAN, 1, 8000 + i));
+    }
+    expect(RuleEngine.calculateShanten(human)).to.not.equal(0);
+    expect(session.getTableSnapshot().canEnableAutoHost).to.equal(false);
+
+    const fp = session.fingerprint();
+    let err: unknown;
+    try {
+      await session.applyAction({ id: 'auto_host', enabled: true });
+    } catch (e) {
+      err = e;
+    }
+    expect(err).to.be.instanceOf(SessionActionError);
+    expect((err as SessionActionError).statusCode).to.equal(400);
+    expect(session.getTableSnapshot().autoHost).to.equal(false);
+    expect(session.fingerprint()).to.equal(fp);
+  });
+
+  it('已听时可开关：enabled true → autoHost true；再 false → 关闭', async () => {
+    const session = GameSession.create({
+      mode: 'api',
+      gameId: 'ah-toggle',
+      fixture: 'tsumo-ready',
+    });
+    session.start();
+    expect(session.getTableSnapshot().canEnableAutoHost).to.equal(true);
+
+    // Task 2 阶段：开托管只改标志（Task 3 前环未接，不会自动胡）
+    // 若 Task 3 已合并，本用例改为「开后立刻终局」见 Task 3/4
+    const on = await session.applyAction({ id: 'auto_host', enabled: true });
+    expect(on.autoHost).to.equal(true);
+
+    // 若环已接通且已终局，关托管应 400 或不可关——Task 4 用未终局夹具覆盖「可关」
+    if (session.getState() !== GameState.ENDED) {
+      const off = await session.applyAction({ id: 'auto_host', enabled: false });
+      expect(off.autoHost).to.equal(false);
+    }
+  });
 });

## table-snapshot.ts (expect empty)
