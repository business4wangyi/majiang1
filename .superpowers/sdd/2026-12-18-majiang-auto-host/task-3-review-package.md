# Review package — Task 3 (delta vs after-task-2)

## Diff stat
game-session.ts:
      95
auto-host.test.ts:
      32

## game-session.ts
--- .superpowers/sdd/2026-12-18-majiang-auto-host/snapshots/after-task-2/game-session.ts	2026-12-18 12:09:10
+++ src/majiang/session/game-session.ts	2026-12-18 12:10:47
@@ -1,19 +1,20 @@
 import { Game, GameState } from '../core/game';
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
 } from './table-snapshot';
 import { tuidaohuGhostEntry, tuidaohuNoGhostEntry } from '../core/tuidaohu-non-goals';
@@ -308,21 +309,21 @@
   /** Session 元动作：开/关自动托管；不查 availableActions，不跑 fingerprint 无变化断言 */
   private async applyAutoHostMeta(enabled: unknown): Promise<TableSnapshot> {
     if (typeof enabled !== 'boolean') {
       throw new SessionActionError('auto_host.enabled must be boolean');
     }
     if (enabled) {
       if (!this.computeCanEnableAutoHost()) {
         throw new SessionActionError('auto_host requires shanten 0 and not ended');
       }
       this.autoHost = true;
-      // Task 3：await this.runAutoHostLoop();
+      await this.runAutoHostLoop();
       return this.getTableSnapshot();
     }
     if (!this.autoHost) {
       throw new SessionActionError('auto_host already off');
     }
     this.autoHost = false;
     return this.getTableSnapshot();
   }
 
   /** 用于非法动作后断言「未脏写」 */
@@ -602,22 +603,89 @@
 
     if (this.handler.checkGameEnd() || this.game.getRemainingTiles() <= 0) {
       this.game.setState(GameState.ENDED);
       this.markWinnerStats();
       return true;
     }
 
     if (this.getState() !== GameState.PLAYING && this.getState() !== GameState.WAITING_ACTION) {
       this.markWinnerStats();
       return true;
+    }
+
+    return false;
+  }
+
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
     }
 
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
     return false;
   }
 
   private async advanceAiUntilHumanOrEnd(): Promise<void> {
     const prevAuto = AUTO_PLAY_MODE;
     setAutoPlayMode(true);
     try {
       let guard = 0;
       while (this.game.state === GameState.PLAYING) {
         guard += 1;

## auto-host.test.ts
--- .superpowers/sdd/2026-12-18-majiang-auto-host/snapshots/after-task-2/auto-host.test.ts	2026-12-18 12:09:10
+++ tests/majiang/auto-host.test.ts	2026-12-18 12:10:12
@@ -95,11 +95,36 @@
     // 若 Task 3 已合并，本用例改为「开后立刻终局」见 Task 3/4
     const on = await session.applyAction({ id: 'auto_host', enabled: true });
     expect(on.autoHost).to.equal(true);
 
     // 若环已接通且已终局，关托管应 400 或不可关——Task 4 用未终局夹具覆盖「可关」
     if (session.getState() !== GameState.ENDED) {
       const off = await session.applyAction({ id: 'auto_host', enabled: false });
       expect(off.autoHost).to.equal(false);
     }
   });
+
+  it('tsumo-ready：开托管后无需人手 hu，对局进入 ended', async () => {
+    const session = GameSession.create({
+      mode: 'api',
+      gameId: 'ah-auto-tsumo',
+      fixture: 'tsumo-ready',
+    });
+    session.start();
+    const snap = await session.applyAction({ id: 'auto_host', enabled: true });
+    expect(snap.autoHost).to.equal(true);
+    expect(snap.phase).to.equal('ended');
+    expect(session.getState()).to.equal(GameState.ENDED);
+  });
+
+  it('hu-ready：开托管后响应窗自动荣和至 ended', async () => {
+    const session = GameSession.create({
+      mode: 'api',
+      gameId: 'ah-auto-ron',
+      fixture: 'hu-ready',
+    });
+    session.start();
+    const snap = await session.applyAction({ id: 'auto_host', enabled: true });
+    expect(snap.phase).to.equal('ended');
+    expect(session.getState()).to.equal(GameState.ENDED);
+  });
 });
