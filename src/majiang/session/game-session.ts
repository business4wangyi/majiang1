import { Game, GameState } from '../core/game';
import { Player, PlayerState, PlayerType } from '../core/player';
import { PlayerAction } from '../core/rule-types';
import { RuleEngine } from '../core/rule-engine';
import { FengValue, Tile, TileType } from '../core/tile';
import { TileManager } from '../core/tile-manager';
import { GameEventHandler } from '../ui/game-event-handler';
import * as input from '../ui/input';
import { AUTO_PLAY_MODE, setAutoPlayMode } from '../config/runtime-state';
import { AIPlayer, resolveDiscardStrategy } from '../strategy/agents/ai-player';
import {
  AdviceOpponentInput,
  AiProfileId,
  TableAiAdvice,
  buildAiAdvice,
  getAiProfileConfig,
  pickDiscardIndex,
  resolveAiProfileFromStrategy,
  shouldTakeRon,
} from '../strategy/heuristics';
import { AutoTrainPlayerStat, AutoTrainResult } from './auto-train-result';
import {
  BuildTableSnapshotOptions,
  ReplaySeatId,
  TableDiscardTingHint,
  TableReplayEntry,
  TableReplayMarker,
  TableSnapshot,
  TableTingWait,
  buildReplayBoard,
  buildReplaySeatSummary,
  buildTableSnapshotFromGame,
} from './table-snapshot';
import { tuidaohuGhostEntry, tuidaohuNoGhostEntry } from '../core/tuidaohu-non-goals';

const REPLAY_SEAT_IDS = ['east', 'south', 'west', 'north'] as const;

export type GameSessionMode = 'auto' | 'api';

/** 测试/显式 API：会话夹具 id（含后续 catalog）；默认对局勿传 */
export type SessionFixtureId =
  | 'peng-ready'
  | 'chi-ready'
  | 'chi-multi-ready'
  | 'hu-ready'
  | 'pass-ready'
  | 'gang-ready'
  | 'tsumo-ready'
  | 'draw-ready'
  | 'discard-ready'
  | 'angang-ready'
  | 'ting-discard-ready'
  | 'ting-peng-ready'
  | 'ting-off-ready';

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
  'ting-discard-ready',
  'ting-peng-ready',
  'ting-off-ready',
] as const;

export const SESSION_FIXTURE_IDS = MELD_FIXTURE_IDS;

export interface GameSessionOptions {
  mode?: GameSessionMode;
  /** api 模式：稳定对局 id，写入快照 gameId */
  gameId?: string;
  /** 仅测试/显式：开局后装入响应窗/决策点夹具 */
  fixture?: SessionFixtureId;
  /**
   * 推倒胡入口：是否鬼牌局。
   * true → tuidaohuGhostEntry；false/未传 → tuidaohuNoGhostEntry（关错误字牌当花）。
   */
  enableGhost?: boolean;
  /** 续局继承：按玩家名传入的初始累计积分 */
  initialScores?: Record<string, number>;
  /** api 模式人类决策限时（毫秒）；0 关闭；默认 DEFAULT_TURN_TIMEOUT_MS */
  turnTimeoutMs?: number;
  /** 本局 AI 策略档位（传入时同步应用到所有 AIPlayer 对手与顾问建议） */
  aiProfile?: AiProfileId;
  /** 是否开启局内 AI 辅助指引（默认 false） */
  enableAiAssist?: boolean;
}

export const DEFAULT_TURN_TIMEOUT_MS = 15000;
/** 客户端倒计时与服务端时钟的容差：剩余 ≤ 此值即接受 timeout */
const TURN_TIMEOUT_GRACE_MS = 1000;

export function parseTurnTimeoutMs(raw: unknown): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) {
    throw new SessionActionError('invalid turnTimeoutMs: expected non-negative number');
  }
  return raw;
}

/** CAP-API-GAME / CAP-WEB-BRIDGE：客户端提交的动作（状态机仍在服务端 Session） */
export interface SessionActionInput {
  id: string;
  tileIndex?: number;
  /** 仅 id='chi'：吃法下标（0 起），对应快照 chi 动作 chiCombinations 的顺序；多组时必填，单组可省略 */
  chiCombinationIndex?: number;
  /** 仅 id='auto_host' | 'ai_assist'：开/关 */
  enabled?: boolean;
}

export class SessionActionError extends Error {
  readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = 'SessionActionError';
  }
}

export function parseMeldFixture(raw: unknown): SessionFixtureId | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw !== 'string') {
    throw new SessionActionError(`invalid fixture: ${String(raw)}`);
  }
  if ((MELD_FIXTURE_IDS as readonly string[]).includes(raw)) {
    return raw as SessionFixtureId;
  }
  throw new SessionActionError(`unknown fixture: ${raw}`);
}

export function parseInitialScores(raw: unknown): Record<string, number> | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new SessionActionError('invalid initialScores: expected object');
  }
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new SessionActionError(`invalid initialScores value for "${k}"`);
    }
    out[k] = v;
  }
  return out;
}

const ACTION_ID_TO_ENUM: Record<string, PlayerAction> = {
  hu: PlayerAction.HU,
  pass: PlayerAction.PASS,
  peng: PlayerAction.PENG,
  gang: PlayerAction.GANG,
  chi: PlayerAction.CHI,
};

/**
 * 无头对局会话（CAP-ENG-SESSION … CAP-WEB-BRIDGE）。
 * auto：4 AI；api：1 人 + 3 AI，applyAction 后 AI 续走到人类决策点或终局。
 */
export class GameSession {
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
  private autoHost = false;
  private aiProfile: AiProfileId = 'p1_enhanced';
  private aiAssistEnabled = false;
  private turnTimeoutMs = DEFAULT_TURN_TIMEOUT_MS;
  /** 人类决策点截止时间；按局面指纹在首次出快照时起算 */
  private turnDeadline: { key: string; at: number } | null = null;
  private tingCache: {
    key: string;
    tingWaits: TableTingWait[];
    discardTingHints: TableDiscardTingHint[];
  } | null = null;
  private adviceCache: { key: string; advice: TableAiAdvice | null } | null = null;

  private constructor(
    game: Game,
    handler: GameEventHandler,
    mode: GameSessionMode,
    gameId: string,
    fixture?: SessionFixtureId
  ) {
    this.game = game;
    this.handler = handler;
    this.mode = mode;
    this.gameId = gameId;
    this.fixture = fixture;
  }

  static create(options: GameSessionOptions = {}): GameSession {
    const mode: GameSessionMode = options.mode ?? 'auto';
    if (mode !== 'auto' && mode !== 'api') {
      throw new Error(`GameSession: unsupported mode "${mode}"`);
    }
    if (options.fixture && mode !== 'api') {
      throw new Error('GameSession: fixture only supported in api mode');
    }

    const gameId = options.gameId ?? `session-${Date.now()}`;
    const game = new Game();
    // 大厅双入口合同：须走 applyTuidaohuRules，禁止 UI 自算鬼规则
    game.applyTuidaohuRules(
      options.enableGhost === true ? tuidaohuGhostEntry() : tuidaohuNoGhostEntry()
    );
    if (mode === 'auto') {
      setAutoPlayMode(true);
      game.setupPlayers(true);
    } else {
      setAutoPlayMode(false);
      game.setupPlayers(false);
    }

    const players = game.getAllPlayers();
    if (options.aiProfile) {
      const cfg = getAiProfileConfig(options.aiProfile);
      for (const player of players) {
        if (player instanceof AIPlayer) {
          player.setDiscardStrategy(cfg.strategy);
          player.setP1Params(cfg.p1Params);
        }
      }
    }

    if (options.initialScores) {
      for (const player of players) {
        const inherited = options.initialScores[player.name];
        if (typeof inherited === 'number' && Number.isFinite(inherited)) {
          player.score = inherited;
        }
      }
    }

    const handler = new GameEventHandler(game, TileManager.getInstance());
    handler.externalRoundControl = true;
    handler.sessionDrivesHuman = mode === 'api';
    const session = new GameSession(game, handler, mode, gameId, options.fixture);
    const firstAi = players.find((p): p is AIPlayer => p instanceof AIPlayer);
    session.aiProfile =
      options.aiProfile ??
      resolveAiProfileFromStrategy(
        firstAi ? firstAi.getDiscardStrategy() : resolveDiscardStrategy()
      );
    session.aiAssistEnabled = options.enableAiAssist === true;
    if (options.turnTimeoutMs !== undefined) session.turnTimeoutMs = options.turnTimeoutMs;
    return session;
  }

  /** CAP-API-GAME：开局发牌，进入可出牌态（权威在服务端） */
  start(): void {
    if (this.mode !== 'api') {
      throw new Error('GameSession.start only supported in api mode');
    }
    if (this.started) {
      throw new Error('GameSession: already started');
    }
    this.handler.startGame();
    this.started = true;
    this.appendReplay('开局发牌', 'start');
    if (this.fixture === 'peng-ready') {
      this.installPengReadyFixture();
    } else if (this.fixture === 'chi-ready') {
      this.installChiReadyFixture();
    } else if (this.fixture === 'chi-multi-ready') {
      this.installChiMultiReadyFixture();
    } else if (this.fixture === 'hu-ready') {
      this.installHuReadyFixture();
    } else if (this.fixture === 'pass-ready') {
      this.installPassReadyFixture();
    } else if (this.fixture === 'gang-ready') {
      this.installGangReadyFixture();
    } else if (this.fixture === 'tsumo-ready') {
      this.installTsumoReadyFixture();
    } else if (this.fixture === 'draw-ready') {
      this.installDrawReadyFixture();
    } else if (this.fixture === 'discard-ready') {
      this.installDiscardReadyFixture();
    } else if (this.fixture === 'angang-ready') {
      this.installAngangReadyFixture();
    } else if (this.fixture === 'ting-discard-ready') {
      this.installTingDiscardReadyFixture();
    } else if (this.fixture === 'ting-peng-ready') {
      this.installTingPengReadyFixture();
    } else if (this.fixture === 'ting-off-ready') {
      this.installTingOffReadyFixture();
    }
  }

  /**
   * CAP-WEB-BRIDGE：应用客户端动作；非法则抛 SessionActionError 且不脏写。
   * 出牌后 AI 续走直至轮到人类、响应窗或终局（禁止假 waiting_ai 死等）。
   */
  async applyAction(action: SessionActionInput): Promise<TableSnapshot> {
    // api 模式创建时全局开关为 false；人类出牌后的 AI 吃碰杠响应不经过 advanceAi，须在此统一切到快速档
    // ponytail: 全局开关临时切换，同进程多会话并发时会互相影响；上限是单人 API 对局，升级路径是把延迟档位挂到会话实例
    const prevAuto = AUTO_PLAY_MODE;
    setAutoPlayMode(true);
    try {
      return await this.applyActionInner(action);
    } finally {
      setAutoPlayMode(prevAuto);
    }
  }

  private async applyActionInner(action: SessionActionInput): Promise<TableSnapshot> {
    if (this.mode !== 'api') {
      throw new Error('GameSession.applyAction only supported in api mode');
    }
    if (!this.started) {
      throw new SessionActionError('game not started');
    }
    if (!action || typeof action.id !== 'string' || !action.id) {
      throw new SessionActionError('action.id required');
    }

    if (action.id === 'auto_host') {
      return this.applyAutoHostMeta(action.enabled);
    }
    if (action.id === 'ai_assist') {
      return this.applyAiAssistMeta(action.enabled);
    }

    // 托管代打：开着时拒绝人手吃碰杠出牌/胡/过；关托管仍走上方元动作分支
    if (this.autoHost) {
      throw new SessionActionError('托管中请先关闭托管');
    }

    if (action.id === 'timeout') {
      action = this.resolveTimeoutAction();
    }

    const before = this.fingerprint();
    const snapshot = this.getTableSnapshot();
    const allowed = snapshot.availableActions.find((a) => a.id === action.id && a.available);
    if (!allowed) {
      throw new SessionActionError(`action not available: ${action.id}`);
    }

    if (this.game.state === GameState.WAITING_ACTION) {
      await this.applyHumanResponse(action);
    } else if (action.id === 'discard') {
      await this.applyHumanDiscard(action.tileIndex);
    } else if (action.id === 'hu') {
      await this.applyHumanTsumoHu();
    } else if (action.id === 'gang') {
      await this.applyHumanTurnGang();
    } else {
      throw new SessionActionError(`unsupported action: ${action.id}`);
    }

    const after = this.getTableSnapshot();
    if (this.fingerprint() === before) {
      throw new SessionActionError('action produced no state change');
    }
    return after;
  }

  async runFullRound(): Promise<void> {
    await this.runRounds(1);
  }

  /** CAP-CLI-TRAIN：同 Session 内连续 N 局（reset 保统计累加） */
  async runRounds(rounds: number): Promise<AutoTrainResult> {
    if (this.mode !== 'auto') {
      throw new Error('GameSession.runRounds only supported in auto mode');
    }
    if (!Number.isInteger(rounds) || rounds < 1) {
      throw new Error(`GameSession: rounds must be integer >= 1, got ${rounds}`);
    }
    if (this.started) {
      throw new Error('GameSession: runRounds/runFullRound already called');
    }
    this.started = true;

    for (let i = 0; i < rounds; i++) {
      await this.handler.safeStartGameAndEnd();
      if (this.game.state !== GameState.ENDED) {
        this.game.setState(GameState.ENDED);
      }
      if (i < rounds - 1) {
        this.game.reset();
      }
    }

    return this.collectAutoTrainResult(rounds);
  }

  getState(): GameState {
    return this.game.state;
  }

  /** CAP-ENG-SNAP：引擎权威快照，可供 createTableViewModelFromSnapshot */
  getTableSnapshot(options?: BuildTableSnapshotOptions): TableSnapshot {
    // nextTurn/currentPlayerDraw 自摸后可能已 ENDED 但未走 markWinnerStats；快照出口幂等补结算
    if (this.game.state === GameState.ENDED) {
      this.handler.settleEndedRound();
      this.appendReplayEndIfNeeded();
    }
    const ting = this.computeTingInfo();
    const defaults: BuildTableSnapshotOptions = {
      gameId: this.gameId,
      selfSeatId: this.selfSeatId(),
      resultTypeHint: this.handler.getLastWinKind() ?? undefined,
      winPresentation: this.handler.getLastWinPresentation() ?? undefined,
      replay: { timeline: this.replayTimeline },
      autoHost: this.autoHost,
      canEnableAutoHost: this.computeCanEnableAutoHost(),
      tingWaits: ting.tingWaits,
      discardTingHints: ting.discardTingHints,
      aiProfile: this.aiProfile,
      aiAssistEnabled: this.aiAssistEnabled,
      aiAdvice: null,
    };
    const snapshot = buildTableSnapshotFromGame(this.game, { ...defaults, ...options });
    snapshot.responseContext.remainingMs = this.turnRemainingMs(snapshot.phase);
    if (options?.aiAdvice === undefined) {
      snapshot.aiAdvice = this.computeAiAdvice(snapshot, ting);
    }
    return snapshot;
  }

  /** 人类决策点剩余毫秒；非决策点 / 托管 / 关闭限时为 null */
  private turnRemainingMs(phase: string): number | null {
    const deciding = phase === 'player_turn' || phase === 'response_window';
    if (this.mode !== 'api' || this.turnTimeoutMs <= 0 || this.autoHost || !deciding) {
      this.turnDeadline = null;
      return null;
    }
    const key = this.fingerprint();
    if (this.turnDeadline?.key !== key) {
      this.turnDeadline = { key, at: Date.now() + this.turnTimeoutMs };
    }
    return Math.max(0, this.turnDeadline.at - Date.now());
  }

  /** 超时默认动作：响应窗 = 过；出牌 = 打出刚摸的牌（无摸牌则最右一张） */
  private resolveTimeoutAction(): SessionActionInput {
    const snap = this.getTableSnapshot();
    const remaining = snap.responseContext.remainingMs;
    if (remaining === null) {
      throw new SessionActionError('timeout not applicable');
    }
    if (remaining > TURN_TIMEOUT_GRACE_MS) {
      throw new SessionActionError('turn not timed out yet');
    }
    if (snap.phase === 'response_window') {
      return { id: 'pass' };
    }
    return { id: 'discard', tileIndex: snap.drawnTileIndex ?? snap.selfHand.length - 1 };
  }

  private computeCanEnableAutoHost(): boolean {
    const ting = this.computeTingInfo();
    return ting.tingWaits.length > 0 || ting.discardTingHints.length > 0;
  }

  /** 听口与出牌听提示；只调 core getWaitingTiles，不改胡牌公式。按局面指纹缓存。 */
  private computeTingInfo(): { tingWaits: TableTingWait[]; discardTingHints: TableDiscardTingHint[] } {
    const empty = { tingWaits: [], discardTingHints: [] };
    if (this.game.state === GameState.ENDED) return empty;
    // auto 模式无人类：不算听口（避免 getHumanPlayer 抛错打断快照出口）
    const human = this.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN);
    if (!human) return empty;
    const key = `${this.fingerprint()}|${this.game.getAllPlayers().map((p) => (p.revealedSets || []).length).join(',')}`;
    if (this.tingCache?.key === key) return this.tingCache;

    const ghost = this.game.ghostTile;
    const visible = this.visibleTileCounts(human);
    const toWaits = (p: Player): TableTingWait[] =>
      RuleEngine.getWaitingTiles(p, ghost).map((w) => {
        const tile = w.toString();
        return { tile, remaining: Math.max(0, 4 - (visible.get(tile) ?? 0)) };
      });

    let tingWaits: TableTingWait[] = [];
    const discardTingHints: TableDiscardTingHint[] = [];
    if (!human.needsToDiscard()) {
      tingWaits = toWaits(human);
    } else if (this.game.getCurrentPlayer()?.id === human.id) {
      const indicesByTile = new Map<string, number[]>();
      human.handTiles.forEach((tile, i) => {
        const k = tile.toString();
        indicesByTile.set(k, [...(indicesByTile.get(k) ?? []), i]);
      });
      for (const indices of indicesByTile.values()) {
        const probe = new Player(human.id, 'probe', PlayerType.AI);
        probe.handTiles = human.handTiles.filter((_, i) => i !== indices[0]);
        probe.revealedSets = human.revealedSets;
        const waits = toWaits(probe);
        if (waits.length === 0) continue;
        for (const tileIndex of indices) discardTingHints.push({ tileIndex, waits });
      }
      discardTingHints.sort((a, b) => a.tileIndex - b.tileIndex);
    }
    this.tingCache = { key, tingWaits, discardTingHints };
    return this.tingCache;
  }

  /** 自己手牌 + 四家牌河 + 四家副露（他家暗杠为牌背不计）；被碰/杠的牌仍在出牌者牌河，按 id 去重 */
  private visibleTileCounts(human: Player): Map<string, number> {
    const seenIds = new Set<number>();
    const counts = new Map<string, number>();
    const add = (tile: Tile) => {
      if (seenIds.has(tile.id)) return;
      seenIds.add(tile.id);
      const k = tile.toString();
      counts.set(k, (counts.get(k) ?? 0) + 1);
    };
    human.handTiles.forEach(add);
    for (const p of this.game.getAllPlayers()) {
      (p.discardedTiles || []).forEach(add);
      for (const set of p.revealedSets || []) {
        if (set.source === 'an' && p !== human) continue;
        set.tiles.forEach(add);
      }
    }
    return counts;
  }

  /** Session 元动作：开/关自动托管；不查 availableActions，不跑 fingerprint 无变化断言 */
  private async applyAutoHostMeta(enabled: unknown): Promise<TableSnapshot> {
    if (typeof enabled !== 'boolean') {
      throw new SessionActionError('auto_host.enabled must be boolean');
    }
    if (enabled) {
      if (!this.computeCanEnableAutoHost()) {
        throw new SessionActionError('auto_host requires ting waits and not ended');
      }
      this.autoHost = true;
      await this.runAutoHostLoop();
      return this.getTableSnapshot();
    }
    if (!this.autoHost) {
      throw new SessionActionError('auto_host already off');
    }
    this.autoHost = false;
    return this.getTableSnapshot();
  }

  /** Session 元动作：开/关 AI 辅助指引；不记复盘，非法或终局拒绝且不脏写 */
  private applyAiAssistMeta(enabled: unknown): TableSnapshot {
    if (typeof enabled !== 'boolean') {
      throw new SessionActionError('ai_assist.enabled must be boolean');
    }
    if (this.game.state === GameState.ENDED) {
      throw new SessionActionError('ai_assist cannot be toggled after game ended');
    }
    this.aiAssistEnabled = enabled;
    return this.getTableSnapshot();
  }

  /** 计算当前人类决策点的 AI 辅助建议；关闭/托管/非人类决策态返回 null，按局面指纹缓存 */
  private computeAiAdvice(
    snapshot: TableSnapshot,
    ting: { tingWaits: TableTingWait[]; discardTingHints: TableDiscardTingHint[] }
  ): TableAiAdvice | null {
    if (
      !snapshot.aiAssistEnabled ||
      this.autoHost ||
      (snapshot.phase !== 'player_turn' && snapshot.phase !== 'response_window')
    ) {
      return null;
    }
    const players = this.game.getAllPlayers();
    const humanIdx = players.findIndex((p) => p.type === PlayerType.HUMAN);
    if (humanIdx < 0) return null;
    const human = players[humanIdx];

    const pendingTile = this.game.pendingAction?.tile ?? null;
    const cacheKey = `${this.fingerprint()}:${snapshot.phase}:${snapshot.isRobbingKong}:${this.aiProfile}:${pendingTile ? pendingTile.toString() : ''}`;
    if (this.adviceCache?.key === cacheKey) {
      return this.adviceCache.advice;
    }

    const relativeSeats: Array<{ offset: number; label: string }> = [
      { offset: 1, label: '下家' },
      { offset: 2, label: '对家' },
      { offset: 3, label: '上家' },
    ];
    const opponents: AdviceOpponentInput[] = [];
    for (const { offset, label } of relativeSeats) {
      const opp = players[(humanIdx + offset) % players.length];
      if (!opp || opp === human) continue;
      const sets = opp.revealedSets ?? [];
      opponents.push({
        seatLabel: label,
        discards: opp.discardedTiles ?? [],
        meldCount: sets.length,
        melds: sets.filter((s) => s.source !== 'an'),
      });
    }

    const visibleDiscards: Tile[] = [];
    const visibleMelds: Tile[] = [];
    for (const p of players) {
      for (const t of p.discardedTiles ?? []) {
        visibleDiscards.push(t);
      }
      if (p !== human) {
        for (const set of p.revealedSets ?? []) {
          if (set.source === 'an') continue;
          for (const t of set.tiles ?? []) {
            visibleMelds.push(t);
          }
        }
      }
    }

    const availableActionIds = snapshot.availableActions
      .filter((a) => a.available)
      .map((a) => a.id);
    if (
      snapshot.phase === 'player_turn' &&
      human.needsToDiscard() &&
      !availableActionIds.includes('discard')
    ) {
      availableActionIds.push('discard');
    }

    const advice = buildAiAdvice({
      profileId: this.aiProfile === 'p1_mc' ? 'p1_enhanced' : this.aiProfile,
      phase: snapshot.phase,
      handTiles: human.handTiles,
      revealedSets: human.revealedSets ?? [],
      visibleDiscards,
      visibleMelds,
      opponents,
      tilesLeft: this.game.getRemainingTiles(),
      ghost: this.game.ghostTile,
      availableActionIds,
      responseTile: snapshot.phase === 'response_window' ? pendingTile : null,
      isRobbingKong: snapshot.isRobbingKong,
      discardTingIndexes: new Set(ting.discardTingHints.map((h) => h.tileIndex)),
      lastDrawnTile: human.lastDrawnTile ?? null,
    });
    this.adviceCache = { key: cacheKey, advice };
    return advice;
  }

  /** 用于非法动作后断言「未脏写」 */
  fingerprint(): string {
    const players = this.game.getAllPlayers();
    const hands = players.map((p) => p.handTiles.map((t) => t.toString()).join(',')).join('|');
    const rivers = players
      .map((p) => (p.discardedTiles || []).map((t) => t.toString()).join(','))
      .join('|');
    return `${this.game.state}:${this.game.currentPlayerIndex}:${hands}:${rivers}`;
  }

  /**
   * 自摸胡：仅人类自己回合；tile=null 走 handler 自摸分支（lastWinBySelfDrawn）。
   * 不可把已在手的自摸张再传入，否则会被当成荣和并重复入牌。
   */
  private async applyHumanTsumoHu(): Promise<void> {
    const human = this.getHumanPlayer();
    const current = this.game.getCurrentPlayer();
    if (!current || current.id !== human.id) {
      throw new SessionActionError('tsumo hu only on human turn');
    }
    if (!RuleEngine.canHu(human, null, { isDrawn: true }, { ghost: this.game.ghostTile })) {
      throw new SessionActionError('tsumo hu not available');
    }
    this.handler.handlePlayerHu(human, null);
    this.appendReplay(`${human.name} 自摸胡`, '', this.seatIdOf(human), '自摸胡');
    this.markWinnerStats();
  }

  /**
   * 回合内暗杠/补杠：tile=null 走 RuleEngine.canGang → handleGang。
   * 补杠可被抢时停在 WAITING_ACTION（isRobbingKong）；人类 requirePlayerToDiscard 仅提示。
   */
  private async applyHumanTurnGang(): Promise<void> {
    const human = this.getHumanPlayer();
    const current = this.game.getCurrentPlayer();
    if (!current || current.id !== human.id) {
      throw new SessionActionError('turn gang only on human turn');
    }
    const allPlayers = this.game.getAllPlayers();
    if (
      !RuleEngine.canGang(human, null, { currentPlayer: human, allPlayers }).canGang
    ) {
      throw new SessionActionError('turn gang not available');
    }
    const ok = await this.handler.handleGang(human, null);
    if (!ok) throw new SessionActionError('gang failed');
    this.appendReplay(`${human.name} 杠`, '', this.seatIdOf(human), '杠');
    if (this.game.pendingAction?.isRobbingKong) {
      await this.autoResolveRobKongIfNoHuman();
      return;
    }
    if (this.game.state !== GameState.ENDED) {
      this.game.setState(GameState.PLAYING);
    }
  }

  /**
   * 抢杠窗：人类在 waitingPlayers 则暂停；仅 AI 可抢则自动抢杠胡。
   */
  private async autoResolveRobKongIfNoHuman(): Promise<void> {
    const pending = this.game.pendingAction;
    if (!pending?.isRobbingKong || !pending.tile) return;
    const players = this.game.getAllPlayers();
    const human = this.getHumanPlayer();
    const humanWaiting = pending.waitingPlayers.some((i) => players[i]?.id === human.id);
    if (humanWaiting) return;

    const robber = players[pending.waitingPlayers[0]];
    if (!robber) {
      this.clearResponseWindow();
      return;
    }
    const ok = await this.handler.handleQiangGang(robber, [pending.tile]);
    this.clearResponseWindow();
    if (ok || this.game.state === GameState.ENDED) {
      this.markWinnerStats();
    }
  }

  private async applyHumanDiscard(tileIndex: number | undefined): Promise<void> {
    const current = this.game.getCurrentPlayer();
    if (!current || current.type !== PlayerType.HUMAN) {
      throw new SessionActionError('discard only when human is current player');
    }
    if (!Number.isInteger(tileIndex) || tileIndex! < 0 || tileIndex! >= current.handTiles.length) {
      throw new SessionActionError(
        `invalid tileIndex: ${String(tileIndex)} (hand=${current.handTiles.length})`
      );
    }
    const discarded = this.handler.currentPlayerDiscard(tileIndex!);
    this.appendReplay(
      `${current.name} 打出 ${discarded.toString()}`,
      '',
      this.seatIdOf(current),
      `打出 ${discarded.toString()}`
    );
    const stop = await this.resolveAfterDiscard(discarded);
    if (stop) return;
    this.handler.nextTurn();
    await this.advanceAiUntilHumanOrEnd();
  }

  private async applyHumanResponse(action: SessionActionInput): Promise<void> {
    const actionId = action.id;
    const pending = this.game.pendingAction;
    if (!pending || !pending.tile) {
      throw new SessionActionError('no pending response');
    }
    const human = this.getHumanPlayer();
    const enumAction = ACTION_ID_TO_ENUM[actionId];
    if (!enumAction || !pending.allowedActions.includes(enumAction)) {
      throw new SessionActionError(`action not available: ${actionId}`);
    }

    const tile = pending.tile;

    // 失败原子性：先校验再执行，响应窗只在动作成功后关闭；失败时手牌/响应窗零脏写
    let chiCombinationIndex: number | undefined;
    if (enumAction === PlayerAction.CHI) {
      const combinations = RuleEngine.findChiCombinations(human.handTiles, tile);
      if (combinations.length === 0) {
        throw new SessionActionError('chi not available');
      }
      if (action.chiCombinationIndex !== undefined) {
        if (
          !Number.isInteger(action.chiCombinationIndex) ||
          action.chiCombinationIndex < 0 ||
          action.chiCombinationIndex >= combinations.length
        ) {
          throw new SessionActionError(
            `invalid chiCombinationIndex: ${String(action.chiCombinationIndex)} (combinations=${combinations.length})`
          );
        }
        chiCombinationIndex = action.chiCombinationIndex;
      } else if (combinations.length > 1) {
        throw new SessionActionError(
          `chi combination selection required: ${combinations.length} combinations available`
        );
      } else {
        chiCombinationIndex = 0;
      }
    }
    if (enumAction === PlayerAction.HU && !RuleEngine.canHu(human, tile, {}, { ghost: this.game.ghostTile })) {
      throw new SessionActionError('hu not available');
    }

    if (enumAction === PlayerAction.PASS) {
      this.appendReplay(`${human.name} 选择过`, '', this.seatIdOf(human), '过');
      if (pending.isRobbingKong) {
        // 过：补杠落地（commitDespiteRobbers）；抢杠窗关闭
        const declarer = this.game.getAllPlayers().find((p) => p.id === pending.fromPlayerId);
        if (!declarer) throw new SessionActionError('rob kong declarer missing');
        this.clearResponseWindow();
        const ok = await this.handler.handleBuGang(declarer, { commitDespiteRobbers: true });
        if (!ok) throw new SessionActionError('bu gang after pass failed');
        if (this.game.state === GameState.ENDED) {
          this.markWinnerStats();
          return;
        }
        this.game.setState(GameState.PLAYING);
        // 补杠路径内已要求杠家出牌；AI 出完后须 nextTurn 再续走，避免二次 forceDiscard
        const cur = this.game.getCurrentPlayer();
        if (cur?.type === PlayerType.AI && !cur.needsToDiscard()) {
          this.handler.nextTurn();
        }
        if (this.game.getCurrentPlayer()?.type === PlayerType.AI) {
          await this.advanceAiUntilHumanOrEnd();
        }
        return;
      }
      await this.withHumanAutoPass(async () => {
        await this.handler.checkOtherPlayersResponse(tile);
      });
      this.clearResponseWindow();
      if (this.handler.checkGameEnd() || this.game.getRemainingTiles() <= 0) {
        this.game.setState(GameState.ENDED);
        this.markWinnerStats();
        return;
      }
      // 若响应流程内已胡牌结束
      if (this.getState() !== GameState.PLAYING && this.getState() !== GameState.WAITING_ACTION) {
        this.markWinnerStats();
        return;
      }
      this.handler.nextTurn();
      await this.advanceAiUntilHumanOrEnd();
      return;
    }

    if (enumAction === PlayerAction.HU) {
      if (pending.isRobbingKong) {
        const ok = await this.handler.handleQiangGang(human, [tile]);
        this.clearResponseWindow();
        if (!ok) throw new SessionActionError('qiang gang hu failed');
        this.appendReplay(`${human.name} 抢杠胡`, '', this.seatIdOf(human), '抢杠胡');
        this.markWinnerStats();
        return;
      }
      this.handler.handlePlayerHu(human, tile);
      this.clearResponseWindow();
      this.appendReplay(
        `${human.name} 胡 ${tile.toString()}`,
        '',
        this.seatIdOf(human),
        `胡 ${tile.toString()}`
      );
      this.markWinnerStats();
      return;
    }

    if (enumAction === PlayerAction.PENG) {
      const ok = await this.handler.handlePeng(human, tile);
      if (!ok) throw new SessionActionError('peng failed');
      this.clearResponseWindow();
      this.appendReplay(
        `${human.name} 碰 ${tile.toString()}`,
        '',
        this.seatIdOf(human),
        `碰 ${tile.toString()}`
      );
      this.game.setState(GameState.PLAYING);
      return;
    }

    if (enumAction === PlayerAction.GANG) {
      const ok = await this.handler.handleGang(human, tile);
      if (!ok) throw new SessionActionError('gang failed');
      this.clearResponseWindow();
      this.appendReplay(
        `${human.name} 杠 ${tile.toString()}`,
        '',
        this.seatIdOf(human),
        `杠 ${tile.toString()}`
      );
      this.game.setState(GameState.PLAYING);
      return;
    }

    if (enumAction === PlayerAction.CHI) {
      const ok = await this.handler.handleChi(human, tile, chiCombinationIndex);
      if (!ok) throw new SessionActionError('chi failed');
      this.clearResponseWindow();
      this.appendReplay(
        `${human.name} 吃 ${tile.toString()}`,
        '',
        this.seatIdOf(human),
        `吃 ${tile.toString()}`
      );
      this.game.setState(GameState.PLAYING);
      return;
    }

    throw new SessionActionError(`unsupported response: ${actionId}`);
  }

  /**
   * 处理弃牌后的响应。返回 true = 已停在响应窗/终局，调用方勿再 nextTurn。
   */
  private async resolveAfterDiscard(discarded: Tile): Promise<boolean> {
    if (await this.tryResolveAiHu(discarded)) {
      this.markWinnerStats();
      return true;
    }

    const humanActions = this.listHumanResponseActions(discarded);
    const discarder = this.game.getCurrentPlayer();
    if (discarder.type === PlayerType.AI && humanActions.length > 0) {
      this.openResponseWindow(discarded, humanActions);
      return true;
    }

    await this.withHumanAutoPass(async () => {
      await this.handler.checkOtherPlayersResponse(discarded);
    });

    if (this.handler.checkGameEnd() || this.game.getRemainingTiles() <= 0) {
      this.game.setState(GameState.ENDED);
      this.markWinnerStats();
      return true;
    }

    if (this.getState() !== GameState.PLAYING && this.getState() !== GameState.WAITING_ACTION) {
      this.markWinnerStats();
      return true;
    }

    return false;
  }

  /**
   * 托管环：AI 推进至人类决策点 → 代胡/代过/保听代出 →（apply* 内已续 AI）再检查。
   * 方案 A：tryAutoHostOneStep 调用的 apply* 末尾只 advanceAi，不重入本环。
   */
  private async runAutoHostLoop(): Promise<void> {
    let guard = 0;
    while (this.autoHost && this.game.state !== GameState.ENDED) {
      guard += 1;
      if (guard > 500) {
        throw new Error('GameSession: auto-host loop exceeded guard');
      }
      // 若已在人类决策点（开托管当下），先别空转 AI
      const atHumanDecision =
        this.game.state === GameState.WAITING_ACTION ||
        (this.game.state === GameState.PLAYING &&
          this.game.getCurrentPlayer()?.type === PlayerType.HUMAN);
      if (!atHumanDecision) {
        await this.advanceAiUntilHumanOrEnd();
        // 显式断言打破 while(state!==ENDED) 收窄（否则 TS2367）
        if ((this.game.state as GameState) === GameState.ENDED || !this.autoHost) return;
      }
      const stepped = await this.tryAutoHostOneStep();
      if (!stepped) return;
      // apply* 内部已 advanceAi；下一轮 while 检查是否仍停在人类点
    }
  }

  /** 执行一步托管动作；执行了返回 true。暗杠不代做，优先胡再出牌。 */
  private async tryAutoHostOneStep(): Promise<boolean> {
    if (!this.autoHost || (this.game.state as GameState) === GameState.ENDED) return false;

    const snap = this.getTableSnapshot();
    const has = (id: string) => snap.availableActions.some((a) => a.id === id && a.available);

    if (this.game.state === GameState.WAITING_ACTION) {
      if (has('hu')) {
        const pending = this.game.pendingAction;
        const human = this.getHumanPlayer();
        const passForTsumo =
          has('pass') &&
          !pending?.isRobbingKong &&
          Boolean(pending?.tile) &&
          this.aiProfile !== 'legacy' &&
          !shouldTakeRon({
            handTiles: human.handTiles,
            revealedSets: human.revealedSets ?? [],
            responseTile: pending!.tile!,
            visibleTiles: [
              ...this.handler.collectVisibleDiscards(),
              ...this.handler.collectOpponentMeldTiles(human),
            ],
            ghost: this.game.ghostTile,
            tilesLeft: this.game.getRemainingTiles(),
            opponentMeldCounts: this.handler.collectTableInfo(human).opponentMeldCounts,
            isRobbingKong: Boolean(pending?.isRobbingKong),
          });
        await this.applyHumanResponse({ id: passForTsumo ? 'pass' : 'hu' });
        return true;
      }
      if (has('pass')) {
        await this.applyHumanResponse({ id: 'pass' });
        return true;
      }
      return false;
    }

    // player_turn
    if (has('hu')) {
      await this.applyHumanTsumoHu();
      return true;
    }
    if (has('discard')) {
      const human = this.getHumanPlayer();
      const tileIndex = pickDiscardIndex({
        handTiles: human.handTiles,
        revealedSets: human.revealedSets,
        visibleDiscards: this.game
          .getAllPlayers()
          .flatMap((p) => p.discardedTiles || []),
        ghost: this.game.ghostTile,
      });
      if (tileIndex < 0) return false;
      await this.applyHumanDiscard(tileIndex);
      return true;
    }
    return false;
  }

  private async advanceAiUntilHumanOrEnd(): Promise<void> {
    const prevAuto = AUTO_PLAY_MODE;
    setAutoPlayMode(true);
    try {
      let guard = 0;
      while (this.game.state === GameState.PLAYING) {
        guard += 1;
        if (guard > 500) {
          throw new Error('GameSession: AI advance exceeded turn guard');
        }

        if (this.game.getRemainingTiles() <= 0 || this.handler.checkGameEnd()) {
          this.game.setState(GameState.ENDED);
          this.markWinnerStats();
          break;
        }

        const current = this.game.getCurrentPlayer();
        if (!current) break;

        if (current.type === PlayerType.HUMAN) {
          current.state = PlayerState.ACTING;
          return;
        }

        const special = await this.handler.checkSpecialActions(current);
        // 补杠开抢杠窗：停给人类，或仅 AI 可抢则自动结算
        if ((this.game.state as GameState) === GameState.WAITING_ACTION) {
          await this.autoResolveRobKongIfNoHuman();
          if ((this.game.state as GameState) === GameState.WAITING_ACTION) {
            return;
          }
          if ((this.game.state as GameState) === GameState.ENDED) {
            this.markWinnerStats();
            return;
          }
        }
        if (this.handler.checkGameEnd() || this.game.getRemainingTiles() <= 0) {
          this.game.setState(GameState.ENDED);
          this.markWinnerStats();
          return;
        }

        if (!special) {
          await this.handler.forceAIPlayerDiscard();
          const tile = this.game.getLastDiscardedTile();
          if (!tile) {
            throw new Error('GameSession: AI discard produced no tile');
          }
          this.appendReplay(
            `${current.name} 打出 ${tile.toString()}`,
            '',
            this.seatIdOf(current),
            `打出 ${tile.toString()}`
          );
          const stop = await this.resolveAfterDiscard(tile);
          if (stop) return;
        }

        this.handler.nextTurn();
        // currentPlayerDraw 可能已自摸终局；勿静默退出 while 而不结算
        // 显式断言打破 while(state===PLAYING) 收窄（否则 TS2367）
        if ((this.game.state as GameState) === GameState.ENDED) {
          this.markWinnerStats();
          return;
        }
        if ((this.game.state as GameState) === GameState.WAITING_ACTION) {
          await this.autoResolveRobKongIfNoHuman();
          if ((this.game.state as GameState) === GameState.WAITING_ACTION) {
            return;
          }
        }
      }
    } finally {
      setAutoPlayMode(prevAuto);
    }
  }

  private listHumanResponseActions(tile: Tile): PlayerAction[] {
    const human = this.getHumanPlayer();
    const discarder = this.game.getCurrentPlayer();
    const allPlayers = this.game.getAllPlayers();
    const actions: PlayerAction[] = [];

    if (RuleEngine.canHu(human, tile, {}, { ghost: this.game.ghostTile })) {
      actions.push(PlayerAction.HU);
    }
    if (
      RuleEngine.canGang(human, tile, {
        currentPlayer: discarder,
        allPlayers,
        ghost: this.game.ghostTile,
      }).canGang
    ) {
      actions.push(PlayerAction.GANG);
    }
    if (RuleEngine.canPeng(human, tile, this.game.ghostTile)) {
      actions.push(PlayerAction.PENG);
    }
    const nextIndex = (this.game.currentPlayerIndex + 1) % allPlayers.length;
    if (allPlayers[nextIndex] === human && RuleEngine.canChi(human, tile)) {
      actions.push(PlayerAction.CHI);
    }

    if (actions.length === 0) return [];
    actions.push(PlayerAction.PASS);
    return actions;
  }

  private async tryResolveAiHu(tile: Tile): Promise<boolean> {
    const discarder = this.game.getCurrentPlayer();
    const ais: Player[] = [];
    for (const p of this.game.getAllPlayers()) {
      if (p.id === discarder.id || p.type !== PlayerType.AI) continue;
      if (!RuleEngine.canHu(p, tile, {}, { ghost: this.game.ghostTile })) continue;
      if (await this.handler.aiDeclinesRon(p, tile)) continue;
      ais.push(p);
    }
    if (ais.length === 0) return false;
    this.handler.handlePlayerHu(ais[0], tile);
    this.appendReplay(
      `${ais[0].name} 胡 ${tile.toString()}`,
      '',
      this.seatIdOf(ais[0]),
      `胡 ${tile.toString()}`
    );
    return this.getState() !== GameState.PLAYING;
  }

  private openResponseWindow(tile: Tile, actions: PlayerAction[]): void {
    const human = this.getHumanPlayer();
    const discarder = this.game.getCurrentPlayer();
    const humanIndex = this.game.getAllPlayers().findIndex((p) => p.id === human.id);
    this.game.setState(GameState.WAITING_ACTION);
    this.game.setPendingAction({
      tile,
      fromPlayerId: discarder.id,
      allowedActions: actions,
      waitingPlayers: humanIndex >= 0 ? [humanIndex] : [],
    });
    this.appendReplay(
      `${discarder.name} 打出 ${tile.toString()}，触发响应窗口`,
      'first_response',
      this.seatIdOf(discarder),
      `打出 ${tile.toString()}`
    );
  }

  /**
   * 开局即真流局：无赢家 → ENDED + settleEndedRound 流局分支（delta 全 0）。
   * ponytail: 不改 core 流局判定，只装可观察态；升级可改为抽空牌山 + pass 真路径。
   */
  private installDrawReadyFixture(): void {
    this.clearResponseWindow();
    this.game.setLastDiscardedTile(null);
    this.game.setState(GameState.ENDED);
    this.markWinnerStats();
  }

  /**
   * 合法出牌决策点：人类为当前玩家，14 张须出牌，无响应窗。
   * ponytail: 抽空牌山，避免 discard 后 AI 续走再摸回 14 张导致断言漂；升级可固定牌面种子。
   */
  private installDiscardReadyFixture(): void {
    const human = this.getHumanPlayer();
    this.game.setCurrentPlayerIndex(0);
    this.game.setState(GameState.PLAYING);
    this.game.setLastDiscardedTile(null);
    this.clearResponseWindow();
    this.normalizeHumanHandSize(human, 14);
    human.sortHand();
    if (!human.lastDrawnTile && human.handTiles.length) {
      human.lastDrawnTile = human.handTiles[human.handTiles.length - 1];
    }
    const wall = TileManager.getInstance();
    while (wall.getRemainingTiles() > 0) {
      wall.drawTile();
    }
  }

  /**
   * 暗杠决策点：人类回合 14 张含四张东风 → canGang(null) 为真。
   * ponytail: 抽空牌山，避免杠后摸牌/杠上开花把断言漂到 ended；升级可保留墙并断言杠后出牌。
   */
  private installAngangReadyFixture(): void {
    const players = this.game.getAllPlayers();
    const human = this.getHumanPlayer();
    this.game.setCurrentPlayerIndex(0);
    this.game.setState(GameState.PLAYING);
    this.game.setLastDiscardedTile(null);
    this.clearResponseWindow();

    const type = TileType.FENG;
    const value = FengValue.DONG;
    for (const p of players) {
      p.handTiles = p.handTiles.filter((t) => !(t.type === type && t.value === value));
    }

    human.handTiles = [
      new Tile(type, value, 9701),
      new Tile(type, value, 9702),
      new Tile(type, value, 9703),
      new Tile(type, value, 9704),
      new Tile(TileType.WAN, 1, 9705),
      new Tile(TileType.WAN, 2, 9706),
      new Tile(TileType.WAN, 3, 9707),
      new Tile(TileType.WAN, 4, 9708),
      new Tile(TileType.TIAO, 5, 9709),
      new Tile(TileType.TIAO, 6, 9710),
      new Tile(TileType.TIAO, 7, 9711),
      new Tile(TileType.TONG, 2, 9712),
      new Tile(TileType.TONG, 3, 9713),
      new Tile(TileType.TONG, 4, 9714),
    ];
    human.sortHand();

    const wall = TileManager.getInstance();
    while (wall.getRemainingTiles() > 0) {
      wall.drawTile();
    }

    if (
      !RuleEngine.canGang(human, null, {
        currentPlayer: human,
        allPlayers: players,
      }).canGang
    ) {
      throw new Error('fixture angang-ready: GANG not available');
    }
  }

  /**
   * 必现过：同 peng 牌面开窗，确保 pass 可选。
   * ponytail: peng 过滤后 AI 手牌张数可能不连贯，pass 后 nextTurn 摸牌会炸；
   * 抽空牌山让 apply pass 走流局结束。升级：正规化各家 13 张并控墙，再续走至 human turn。
   */
  private installPassReadyFixture(): void {
    this.installPengReadyFixture();
    const pending = this.game.pendingAction;
    if (!pending || !pending.allowedActions.includes(PlayerAction.PASS)) {
      throw new Error('fixture pass-ready: PASS not available');
    }
    const wall = TileManager.getInstance();
    while (wall.getRemainingTiles() > 0) {
      wall.drawTile();
    }
  }

  /**
   * 固定响应窗：南家打出东风，人类手握三张东风 → 能明杠（风牌，避免误出吃）。
   * ponytail: 只改手牌/河牌/pending，不改 core 判定；升级可换成整山种子。
   */
  private installGangReadyFixture(): void {
    const players = this.game.getAllPlayers();
    const human = this.getHumanPlayer();
    const discarderIndex = 1; // 南家 AI
    this.game.setCurrentPlayerIndex(discarderIndex);
    const discarder = players[discarderIndex];

    const type = TileType.FENG;
    const value = FengValue.DONG;
    for (const p of players) {
      p.handTiles = p.handTiles.filter((t) => !(t.type === type && t.value === value));
    }
    this.normalizeHumanHandSize(human, 13);
    human.handTiles[0] = new Tile(type, value, 9501);
    human.handTiles[1] = new Tile(type, value, 9502);
    human.handTiles[2] = new Tile(type, value, 9503);
    human.sortHand();

    const discarded = new Tile(type, value, 9504);
    discarder.discardedTiles.push(discarded);
    this.game.setLastDiscardedTile(discarded);

    const actions = this.listHumanResponseActions(discarded);
    if (!actions.includes(PlayerAction.GANG)) {
      throw new Error('fixture gang-ready: GANG not available');
    }
    this.openResponseWindow(discarded, actions);
  }

  /**
   * 固定响应窗：南家打出东风，人类手牌必有一对东风 → 能碰（风牌，避免误出吃）。
   * ponytail: 只改手牌/河牌/pending，不改 core 判定；升级可换成整山种子。
   */
  private installPengReadyFixture(): void {
    const players = this.game.getAllPlayers();
    const human = this.getHumanPlayer();
    const discarderIndex = 1; // 南家 AI
    this.game.setCurrentPlayerIndex(discarderIndex);
    const discarder = players[discarderIndex];

    const type = TileType.FENG;
    const value = FengValue.DONG;
    for (const p of players) {
      p.handTiles = p.handTiles.filter((t) => !(t.type === type && t.value === value));
    }
    this.normalizeHumanHandSize(human, 13);
    human.handTiles[0] = new Tile(type, value, 9101);
    human.handTiles[1] = new Tile(type, value, 9102);
    human.sortHand();

    const discarded = new Tile(type, value, 9103);
    discarder.discardedTiles.push(discarded);
    this.game.setLastDiscardedTile(discarded);

    const actions = this.listHumanResponseActions(discarded);
    if (!actions.includes(PlayerAction.PENG)) {
      throw new Error('fixture peng-ready: PENG not available');
    }
    this.openResponseWindow(discarded, actions);
  }

  /**
   * 自摸决策点：人类为当前玩家，14 张听成牌，可点 hu。
   * 牌面 = hu-ready 13 张听东风 + 自摸东风；PLAYING，无响应窗。
   */
  private installTsumoReadyFixture(): void {
    const players = this.game.getAllPlayers();
    const human = this.getHumanPlayer();
    this.game.setCurrentPlayerIndex(0);
    this.game.setState(GameState.PLAYING);
    this.game.setLastDiscardedTile(null);
    this.clearResponseWindow();

    for (const p of players) {
      p.handTiles = p.handTiles.filter(
        (t) => !(t.type === TileType.FENG && t.value === FengValue.DONG)
      );
    }

    human.handTiles = [
      new Tile(TileType.WAN, 1, 9601),
      new Tile(TileType.WAN, 1, 9602),
      new Tile(TileType.WAN, 1, 9603),
      new Tile(TileType.WAN, 2, 9604),
      new Tile(TileType.WAN, 3, 9605),
      new Tile(TileType.WAN, 4, 9606),
      new Tile(TileType.TIAO, 3, 9607),
      new Tile(TileType.TIAO, 4, 9608),
      new Tile(TileType.TIAO, 5, 9609),
      new Tile(TileType.TONG, 7, 9610),
      new Tile(TileType.TONG, 8, 9611),
      new Tile(TileType.TONG, 9, 9612),
      new Tile(TileType.FENG, FengValue.DONG, 9613),
      new Tile(TileType.FENG, FengValue.DONG, 9614),
    ];
    human.sortHand();

    if (!RuleEngine.canHu(human, null, { isDrawn: true }, { ghost: this.game.ghostTile })) {
      throw new Error('fixture tsumo-ready: HU not available');
    }
  }

  /**
   * 听牌须出：14 张已听、不能自摸胡；抽空牌山，代出后易流局。
   * ponytail: 基于 tsumo-ready，末张换废牌 1筒；向听断言为准，不改 core。
   */
  private installTingDiscardReadyFixture(): void {
    const players = this.game.getAllPlayers();
    const human = this.getHumanPlayer();
    this.game.setCurrentPlayerIndex(0);
    this.game.setState(GameState.PLAYING);
    this.game.setLastDiscardedTile(null);
    this.clearResponseWindow();

    for (const p of players) {
      p.handTiles = p.handTiles.filter(
        (t) => !(t.type === TileType.FENG && t.value === FengValue.DONG)
      );
    }

    human.handTiles = [
      new Tile(TileType.WAN, 1, 9801),
      new Tile(TileType.WAN, 1, 9802),
      new Tile(TileType.WAN, 1, 9803),
      new Tile(TileType.WAN, 2, 9804),
      new Tile(TileType.WAN, 3, 9805),
      new Tile(TileType.WAN, 4, 9806),
      new Tile(TileType.TIAO, 3, 9807),
      new Tile(TileType.TIAO, 4, 9808),
      new Tile(TileType.TIAO, 5, 9809),
      new Tile(TileType.TONG, 7, 9810),
      new Tile(TileType.TONG, 8, 9811),
      new Tile(TileType.TONG, 9, 9812),
      new Tile(TileType.FENG, FengValue.DONG, 9813),
      new Tile(TileType.TONG, 1, 9814), // 废牌
    ];
    human.sortHand();
    human.lastDrawnTile =
      human.handTiles.find((t) => t.id === 9814) ?? human.handTiles[human.handTiles.length - 1];

    if (RuleEngine.calculateShanten(human) !== 0) {
      throw new Error('fixture ting-discard-ready: expected shanten 0');
    }
    if (RuleEngine.canHu(human, null, { isDrawn: true }, { ghost: this.game.ghostTile })) {
      throw new Error('fixture ting-discard-ready: must not be winning hand');
    }

    const wall = TileManager.getInstance();
    while (wall.getRemainingTiles() > 0) {
      wall.drawTile();
    }
  }

  /**
   * 听牌响应窗：可碰不可胡 → 托管应自动过。
   * 手牌 111 234 567万 55条 78筒：真听 6筒/9筒，碰 5条 不胡。
   */
  private installTingPengReadyFixture(): void {
    const players = this.game.getAllPlayers();
    const human = this.getHumanPlayer();
    const discarderIndex = 1;
    this.game.setCurrentPlayerIndex(discarderIndex);
    const discarder = players[discarderIndex];

    for (const p of players) {
      p.handTiles = p.handTiles.filter(
        (t) =>
          !(t.type === TileType.FENG && t.value === FengValue.DONG) &&
          !(t.type === TileType.TIAO && t.value === 5)
      );
    }

    human.handTiles = [
      new Tile(TileType.WAN, 1, 9901),
      new Tile(TileType.WAN, 1, 9902),
      new Tile(TileType.WAN, 1, 9903),
      new Tile(TileType.WAN, 2, 9904),
      new Tile(TileType.WAN, 3, 9905),
      new Tile(TileType.WAN, 4, 9906),
      new Tile(TileType.WAN, 5, 9907),
      new Tile(TileType.WAN, 6, 9908),
      new Tile(TileType.WAN, 7, 9909),
      new Tile(TileType.TIAO, 5, 9910),
      new Tile(TileType.TIAO, 5, 9911),
      new Tile(TileType.TONG, 7, 9912),
      new Tile(TileType.TONG, 8, 9913),
    ];
    human.sortHand();

    if (RuleEngine.calculateShanten(human) !== 0) {
      throw new Error('fixture ting-peng-ready: expected shanten 0');
    }

    const discarded = new Tile(TileType.TIAO, 5, 9914);
    discarder.discardedTiles.push(discarded);
    this.game.setLastDiscardedTile(discarded);

    const actions = this.listHumanResponseActions(discarded);
    if (!actions.includes(PlayerAction.PENG) || actions.includes(PlayerAction.HU)) {
      throw new Error('fixture ting-peng-ready: need PENG without HU');
    }
    this.openResponseWindow(discarded, actions);

    const wall = TileManager.getInstance();
    while (wall.getRemainingTiles() > 0) {
      wall.drawTile();
    }
  }

  /**
   * 关托管验收：听牌响应窗可碰不可胡，但故意不给 pass。
   * 开托管后环无法代步 → 停在未终局决策点，便于断言 enabled:false。
   * ponytail: 不抽空牌山；升级可改为「代过一步后真停在人类出牌点」。
   */
  private installTingOffReadyFixture(): void {
    const players = this.game.getAllPlayers();
    const human = this.getHumanPlayer();
    const discarderIndex = 1;
    this.game.setCurrentPlayerIndex(discarderIndex);
    const discarder = players[discarderIndex];

    for (const p of players) {
      p.handTiles = p.handTiles.filter(
        (t) =>
          !(t.type === TileType.FENG && t.value === FengValue.DONG) &&
          !(t.type === TileType.TIAO && t.value === 5)
      );
    }

    human.handTiles = [
      new Tile(TileType.WAN, 1, 9921),
      new Tile(TileType.WAN, 1, 9922),
      new Tile(TileType.WAN, 1, 9923),
      new Tile(TileType.WAN, 2, 9924),
      new Tile(TileType.WAN, 3, 9925),
      new Tile(TileType.WAN, 4, 9926),
      new Tile(TileType.WAN, 5, 9927),
      new Tile(TileType.WAN, 6, 9928),
      new Tile(TileType.WAN, 7, 9929),
      new Tile(TileType.TIAO, 5, 9930),
      new Tile(TileType.TIAO, 5, 9931),
      new Tile(TileType.TONG, 7, 9932),
      new Tile(TileType.TONG, 8, 9933),
    ];
    human.sortHand();

    if (RuleEngine.calculateShanten(human) !== 0) {
      throw new Error('fixture ting-off-ready: expected shanten 0');
    }

    const discarded = new Tile(TileType.TIAO, 5, 9934);
    discarder.discardedTiles.push(discarded);
    this.game.setLastDiscardedTile(discarded);

    const actions = this.listHumanResponseActions(discarded);
    if (!actions.includes(PlayerAction.PENG) || actions.includes(PlayerAction.HU)) {
      throw new Error('fixture ting-off-ready: need PENG without HU');
    }
    // 故意不给 pass：托管环无法代步，开托管后仍停在响应窗
    this.openResponseWindow(discarded, [PlayerAction.PENG]);
  }

  /**
   * 固定响应窗：南家打出东风，人类听东风 → 能胡（荣和）。
   * ponytail: 只改手牌/河牌/pending，不改 core 判定。
   */
  private installHuReadyFixture(): void {
    const players = this.game.getAllPlayers();
    const human = this.getHumanPlayer();
    const discarderIndex = 1; // 南家 AI
    this.game.setCurrentPlayerIndex(discarderIndex);
    const discarder = players[discarderIndex];

    const winTile = new Tile(TileType.FENG, FengValue.DONG, 9400);
    for (const p of players) {
      p.handTiles = p.handTiles.filter(
        (t) => !(t.type === winTile.type && t.value === winTile.value)
      );
    }
    human.handTiles = [
      new Tile(TileType.WAN, 1, 9401),
      new Tile(TileType.WAN, 1, 9402),
      new Tile(TileType.WAN, 1, 9403),
      new Tile(TileType.WAN, 2, 9404),
      new Tile(TileType.WAN, 3, 9405),
      new Tile(TileType.WAN, 4, 9406),
      new Tile(TileType.TIAO, 3, 9407),
      new Tile(TileType.TIAO, 4, 9408),
      new Tile(TileType.TIAO, 5, 9409),
      new Tile(TileType.TONG, 7, 9410),
      new Tile(TileType.TONG, 8, 9411),
      new Tile(TileType.TONG, 9, 9412),
      new Tile(TileType.FENG, FengValue.DONG, 9413),
    ];
    human.sortHand();

    const discarded = new Tile(TileType.FENG, FengValue.DONG, 9414);
    discarder.discardedTiles.push(discarded);
    this.game.setLastDiscardedTile(discarded);

    const actions = this.listHumanResponseActions(discarded);
    if (!actions.includes(PlayerAction.HU)) {
      throw new Error('fixture hu-ready: HU not available');
    }
    this.openResponseWindow(discarded, actions);
  }

  /**
   * 固定响应窗：北家打出 5万，人类为下家且手握 4万+6万 → 能吃。
   * 清掉 3/7 万保证唯一组合，守单组无选择路径；多组吃见 chi-multi-ready。
   */
  private installChiReadyFixture(): void {
    this.installChiResponseFixture({
      handValues: [4, 6],
      tileIds: [9201, 9202, 9203],
      expectComboCount: 1,
      label: 'chi-ready',
    });
  }

  /**
   * 固定响应窗：北家打出 5万，人类手握 3/4/6/7万 → 三组吃法，须 chiCombinationIndex 选组。
   * ponytail: 只改手牌/河牌/pending，不改 core 判定；升级可换成整山种子。
   */
  private installChiMultiReadyFixture(): void {
    this.installChiResponseFixture({
      handValues: [3, 4, 6, 7],
      tileIds: [9261, 9262, 9263, 9264, 9265],
      expectComboCount: 3,
      label: 'chi-multi-ready',
    });
  }

  private installChiResponseFixture(opts: {
    handValues: number[];
    tileIds: number[];
    expectComboCount: number;
    label: string;
  }): void {
    const players = this.game.getAllPlayers();
    const human = this.getHumanPlayer();
    const discarderIndex = 3; // 北家 AI；下家即东家人类
    this.game.setCurrentPlayerIndex(discarderIndex);
    const discarder = players[discarderIndex];

    const type = TileType.WAN;
    // 5万可吃组合涉及 3–7；先清场再植入目标手牌
    const stripValues = new Set([3, 4, 5, 6, 7]);
    for (const p of players) {
      p.handTiles = p.handTiles.filter(
        (t) => !(t.type === type && stripValues.has(t.value))
      );
    }
    this.normalizeHumanHandSize(human, 13);
    if (opts.tileIds.length !== opts.handValues.length + 1) {
      throw new Error(`fixture ${opts.label}: tileIds must cover hand + discard`);
    }
    opts.handValues.forEach((value, i) => {
      human.handTiles[i] = new Tile(type, value, opts.tileIds[i]);
    });
    human.sortHand();

    const discarded = new Tile(type, 5, opts.tileIds[opts.tileIds.length - 1]);
    discarder.discardedTiles.push(discarded);
    this.game.setLastDiscardedTile(discarded);

    const actions = this.listHumanResponseActions(discarded);
    if (!actions.includes(PlayerAction.CHI)) {
      throw new Error(`fixture ${opts.label}: CHI not available`);
    }
    const combos = RuleEngine.findChiCombinations(human.handTiles, discarded);
    if (combos.length !== opts.expectComboCount) {
      throw new Error(
        `fixture ${opts.label}: expected ${opts.expectComboCount} chi combos, got ${combos.length}`
      );
    }
    this.openResponseWindow(discarded, actions);
  }

  private normalizeHumanHandSize(human: Player, size: number): void {
    while (human.handTiles.length > size) {
      human.handTiles.pop();
    }
    let id = 9300;
    while (human.handTiles.length < size) {
      human.handTiles.push(new Tile(TileType.TIAO, 9, id++));
    }
  }

  private clearResponseWindow(): void {
    this.game.setPendingAction(null);
    if (this.game.state === GameState.WAITING_ACTION) {
      this.game.setState(GameState.PLAYING);
    }
  }

  private getHumanPlayer(): Player {
    const human = this.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN);
    if (!human) {
      throw new SessionActionError('no human player in api session');
    }
    return human;
  }

  private markWinnerStats(): void {
    // 与 CLI handleGameEnd 共用结算：改 score / lastRoundDelta / 胜负统计
    this.handler.settleEndedRound();
    this.appendReplayEndIfNeeded();
  }

  /** 视角座位：api 模式人类坐东，其余与原型一致坐南 */
  private selfSeatId(): ReplaySeatId {
    return this.mode === 'api' ? 'east' : 'south';
  }

  private seatIdOf(player: Player): (typeof REPLAY_SEAT_IDS)[number] {
    const idx = this.game.getAllPlayers().findIndex((p) => p.id === player.id);
    return REPLAY_SEAT_IDS[((idx % 4) + 4) % 4];
  }

  private appendReplay(
    text: string,
    marker: TableReplayMarker | string = '',
    actorSeatId?: string,
    actorLatestAction?: string
  ): void {
    const highlight =
      actorSeatId && actorLatestAction
        ? { seatId: actorSeatId, latestAction: actorLatestAction }
        : undefined;
    this.replayTimeline.push({
      id: `r-${++this.replaySeq}`,
      ts: new Date().toTimeString().slice(0, 8),
      text,
      marker,
      seatSummary: buildReplaySeatSummary(this.game, highlight),
      board: buildReplayBoard(this.game, this.selfSeatId()),
    });
  }

  /** 终局只记一次：有赢家 → hu；否则 draw */
  private appendReplayEndIfNeeded(): void {
    if (this.replayEndedLogged || this.game.state !== GameState.ENDED) return;
    this.replayEndedLogged = true;
    const winner = this.game
      .getAllPlayers()
      .find((p) => p.winCount > 0 || p.state === PlayerState.WON);
    if (winner) {
      this.appendReplay(`${winner.name} 胡牌结算`, 'hu', this.seatIdOf(winner), '胡牌');
    } else {
      this.appendReplay('流局', 'draw');
    }
  }

  /**
   * 响应检查里若误触人类 askQuestion，自动「过」，避免 API 线程挂死。
   * ponytail: 真暂停靠 openResponseWindow；此处仅兜底。
   */
  private async withHumanAutoPass<T>(fn: () => Promise<T>): Promise<T> {
    const original = input.askQuestion;
    const stub = (async () => 'n') as typeof input.askQuestion;
    (input as { askQuestion: typeof input.askQuestion }).askQuestion = stub;
    try {
      return await fn();
    } finally {
      (input as { askQuestion: typeof input.askQuestion }).askQuestion = original;
    }
  }

  private collectAutoTrainResult(rounds: number): AutoTrainResult {
    const players: AutoTrainPlayerStat[] = this.game
      .getAllPlayers()
      .filter((p) => p.type === PlayerType.AI)
      .map((ai) => {
        const winRate = ai.totalGames > 0 ? ai.winCount / ai.totalGames : 0;
        const avgScore = ai.totalGames > 0 ? ai.score / ai.totalGames : 0;
        return {
          name: ai.name,
          totalGames: ai.totalGames,
          winCount: ai.winCount,
          drawCount: ai.drawCount,
          score: ai.score,
          winRate,
          avgScore,
        };
      });
    return { rounds, players };
  }
}
