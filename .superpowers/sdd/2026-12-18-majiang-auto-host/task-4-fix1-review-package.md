# Review package — Task 4 fix round 1
FIX_BASE: after-task-3 (full Task4+fix delta; prior review saw Task4 initial)

## game-session.ts
--- .superpowers/sdd/2026-12-18-majiang-auto-host/snapshots/after-task-3/game-session.ts	2026-12-18 12:12:04
+++ src/majiang/session/game-session.ts	2026-12-18 12:17:01
@@ -29,33 +29,39 @@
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
@@ -192,16 +198,22 @@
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
@@ -1024,17 +1036,177 @@
       new Tile(TileType.TONG, 9, 9612),
       new Tile(TileType.FENG, FengValue.DONG, 9613),
       new Tile(TileType.FENG, FengValue.DONG, 9614),
     ];
     human.sortHand();
 
     if (!RuleEngine.canHu(human, null, { isDrawn: true }, { ghost: this.game.ghostTile })) {
       throw new Error('fixture tsumo-ready: HU not available');
+    }
+  }
+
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
     }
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
   }
 
   /**
    * 固定响应窗：南家打出东风，人类听东风 → 能胡（荣和）。
    * ponytail: 只改手牌/河牌/pending，不改 core 判定。
    */
   private installHuReadyFixture(): void {
     const players = this.game.getAllPlayers();

## auto-host.test.ts
--- .superpowers/sdd/2026-12-18-majiang-auto-host/snapshots/after-task-3/auto-host.test.ts	2026-12-18 12:12:04
+++ tests/majiang/auto-host.test.ts	2026-12-18 12:17:04
@@ -54,23 +54,34 @@
   it('向听不为 0 时 enabled:true → SessionActionError 400，autoHost 仍为 false', async () => {
     const session = GameSession.create({
       mode: 'api',
       gameId: 'ah-reject',
       fixture: 'discard-ready',
     });
     session.start();
     const human = session.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN)!;
-    // discard-ready 手牌随机，多数非听；若偶发听牌则本用例改用强制改手牌
-    if (RuleEngine.calculateShanten(human) === 0) {
-      human.handTiles = human.handTiles.slice(0, 14);
-      // 打散成明显非听：保留前 14 张已足够随机；若仍为 0，换成全一万不成牌型
-      const { Tile, TileType } = await import('../../src/majiang/core/tile');
-      human.handTiles = Array.from({ length: 14 }, (_, i) => new Tile(TileType.WAN, 1, 8000 + i));
-    }
+    // discard-ready 手牌随机；一律换成高向听散牌，避免偶发听牌与「14 一万→向听 0」陷阱
+    const { Tile, TileType, FengValue } = await import('../../src/majiang/core/tile');
+    human.handTiles = [
+      new Tile(TileType.WAN, 1, 8001),
+      new Tile(TileType.WAN, 4, 8002),
+      new Tile(TileType.WAN, 7, 8003),
+      new Tile(TileType.TIAO, 1, 8004),
+      new Tile(TileType.TIAO, 4, 8005),
+      new Tile(TileType.TIAO, 7, 8006),
+      new Tile(TileType.TONG, 1, 8007),
+      new Tile(TileType.TONG, 4, 8008),
+      new Tile(TileType.TONG, 7, 8009),
+      new Tile(TileType.FENG, FengValue.DONG, 8010),
+      new Tile(TileType.FENG, FengValue.NAN, 8011),
+      new Tile(TileType.FENG, FengValue.XI, 8012),
+      new Tile(TileType.FENG, FengValue.BEI, 8013),
+      new Tile(TileType.WAN, 2, 8014),
+    ];
     expect(RuleEngine.calculateShanten(human)).to.not.equal(0);
     expect(session.getTableSnapshot().canEnableAutoHost).to.equal(false);
 
     const fp = session.fingerprint();
     let err: unknown;
     try {
       await session.applyAction({ id: 'auto_host', enabled: true });
     } catch (e) {
@@ -122,9 +133,79 @@
       gameId: 'ah-auto-ron',
       fixture: 'hu-ready',
     });
     session.start();
     const snap = await session.applyAction({ id: 'auto_host', enabled: true });
     expect(snap.phase).to.equal('ended');
     expect(session.getState()).to.equal(GameState.ENDED);
   });
+
+  it('ting-discard-ready：开托管后无需人手 discard，推进至 ended（流局或胡）', async () => {
+    const session = GameSession.create({
+      mode: 'api',
+      gameId: 'ah-ting-discard',
+      fixture: 'ting-discard-ready',
+    });
+    session.start();
+    const before = session.getTableSnapshot();
+    expect(before.canEnableAutoHost).to.equal(true);
+    expect(before.availableActions.some((a) => a.id === 'discard' && a.available)).to.equal(true);
+    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(false);
+
+    const snap = await session.applyAction({ id: 'auto_host', enabled: true });
+    expect(snap.phase).to.equal('ended');
+  });
+
+  it('关托管：enabled false 后 autoHost=false，且不再自动执行', async () => {
+    const session = GameSession.create({
+      mode: 'api',
+      gameId: 'ah-off-meta',
+      fixture: 'ting-off-ready',
+    });
+    session.start();
+    const on = await session.applyAction({ id: 'auto_host', enabled: true });
+    expect(on.phase).to.not.equal('ended');
+    expect(session.getState()).to.not.equal(GameState.ENDED);
+    expect(on.autoHost).to.equal(true);
+
+    const off = await session.applyAction({ id: 'auto_host', enabled: false });
+    expect(off.autoHost).to.equal(false);
+    expect(off.phase).to.not.equal('ended');
+    const fp = session.fingerprint();
+    await new Promise((r) => setTimeout(r, 20));
+    expect(session.fingerprint()).to.equal(fp);
+  });
+
+  it('ting-peng-ready：托管中响应窗不能胡 → 自动过，未形成人类碰', async () => {
+    const session = GameSession.create({
+      mode: 'api',
+      gameId: 'ah-auto-pass',
+      fixture: 'ting-peng-ready',
+    });
+    session.start();
+    const before = session.getTableSnapshot();
+    expect(before.phase).to.equal('response_window');
+    expect(before.canEnableAutoHost).to.equal(true);
+    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(false);
+    expect(before.availableActions.some((a) => a.id === 'peng' && a.available)).to.equal(true);
+
+    const after = await session.applyAction({ id: 'auto_host', enabled: true });
+    const human = session.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN)!;
+    expect(human.revealedSets.some((s) => s.type === 'PENG')).to.equal(false);
+    expect(after.phase).to.not.equal('response_window');
+  });
+
+  it('快照 autoHost 与 canEnableAutoHost 与开关一致', async () => {
+    const session = GameSession.create({
+      mode: 'api',
+      gameId: 'ah-fields',
+      fixture: 'ting-off-ready',
+    });
+    session.start();
+    expect(session.getTableSnapshot().autoHost).to.equal(false);
+    expect(session.getTableSnapshot().canEnableAutoHost).to.equal(true);
+    const on = await session.applyAction({ id: 'auto_host', enabled: true });
+    expect(on.phase).to.not.equal('ended');
+    expect(on.autoHost).to.equal(true);
+    expect(on.canEnableAutoHost).to.equal(true);
+  });
 });
