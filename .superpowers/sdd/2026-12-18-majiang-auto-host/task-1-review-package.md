# Review package — Task 1 (uncommitted working tree)
BASE: 7bf41401aa2c0ce1d9726f1da819efe530629c66
HEAD: WORKING_TREE (no commits per policy)

## Status / files
## feat/majiang-auto-host
 M src/majiang/session/game-session.ts
 M src/majiang/session/table-snapshot.ts
?? .codegraph/
?? docs/superpowers/plans/2026-12-18-majiang-auto-host.md
?? docs/superpowers/specs/2026-12-18-majiang-auto-host-design.md
?? tests/majiang/auto-host.test.ts

## Diff stat
 src/majiang/session/game-session.ts   | 11 +++++++++++
 src/majiang/session/table-snapshot.ts |  8 ++++++++
 2 files changed, 19 insertions(+)

## Full diff
diff --git a/src/majiang/session/game-session.ts b/src/majiang/session/game-session.ts
index cb3d059..6fbd47b 100644
--- a/src/majiang/session/game-session.ts
+++ b/src/majiang/session/game-session.ts
@@ -111,20 +111,21 @@ export class GameSession {
   readonly game: Game;
   readonly mode: GameSessionMode;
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
     this.game = game;
     this.handler = handler;
@@ -277,24 +278,34 @@ export class GameSession {
     if (this.game.state === GameState.ENDED) {
       this.handler.settleEndedRound();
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
   /** 用于非法动作后断言「未脏写」 */
   fingerprint(): string {
     const players = this.game.getAllPlayers();
     const hands = players.map((p) => p.handTiles.map((t) => t.toString()).join(',')).join('|');
     const rivers = players
       .map((p) => (p.discardedTiles || []).map((t) => t.toString()).join(','))
       .join('|');
     return `${this.game.state}:${this.game.currentPlayerIndex}:${hands}:${rivers}`;
   }
 
diff --git a/src/majiang/session/table-snapshot.ts b/src/majiang/session/table-snapshot.ts
index 4d4eced..7d95dde 100644
--- a/src/majiang/session/table-snapshot.ts
+++ b/src/majiang/session/table-snapshot.ts
@@ -116,36 +116,42 @@ export interface TableSnapshot {
     tile: string;
     target: string;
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
 const WIND_LABELS = ['东', '南', '西', '北'] as const;
 
@@ -447,12 +453,14 @@ export function buildTableSnapshotFromGame(
       tile: lastTile ? lastTile.toString() : '',
       target: selfSeatId,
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

## Untracked: tests/majiang/auto-host.test.ts
diff --git a/tests/majiang/auto-host.test.ts b/tests/majiang/auto-host.test.ts
new file mode 100644
index 0000000..48800ba
--- /dev/null
+++ b/tests/majiang/auto-host.test.ts
@@ -0,0 +1,39 @@
+import { expect } from 'chai';
+import sinon from 'sinon';
+import { GameState } from '../../src/majiang/core/game';
+import { PlayerType } from '../../src/majiang/core/player';
+import { RuleEngine } from '../../src/majiang/core/rule-engine';
+import { GameSession, SessionActionError } from '../../src/majiang/session/game-session';
+import * as input from '../../src/majiang/ui/input';
+import { setAutoPlayMode } from '../../src/majiang/config/runtime-state';
+
+describe('自动托管 auto-host（Session 托管环）', function () {
+  this.timeout(60000);
+
+  let consoleLogStub: sinon.SinonStub;
+  let askQuestionStub: sinon.SinonStub;
+
+  beforeEach(() => {
+    consoleLogStub = sinon.stub(console, 'log');
+    askQuestionStub = sinon.stub(input, 'askQuestion').resolves('n');
+    setAutoPlayMode(false);
+  });
+
+  afterEach(() => {
+    consoleLogStub.restore();
+    askQuestionStub.restore();
+  });
+
+  it('快照默认 autoHost=false，且含 canEnableAutoHost 布尔字段', () => {
+    const session = GameSession.create({
+      mode: 'api',
+      gameId: 'ah-snap-default',
+      fixture: 'discard-ready',
+    });
+    session.start();
+    const snap = session.getTableSnapshot();
+    expect(snap).to.have.property('autoHost', false);
+    expect(snap).to.have.property('canEnableAutoHost');
+    expect(snap.canEnableAutoHost).to.be.a('boolean');
+  });
+});
