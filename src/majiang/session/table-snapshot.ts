import { Game, GameState } from '../core/game';
import { GhostIdentity } from '../core/ghost';
import { Player, PlayerState } from '../core/player';
import { ROBBING_KONG_PRODUCT_LABEL } from '../core/robbing-kong';
import { RuleEngine } from '../core/rule-engine';
import { PlayerAction } from '../core/rule-types';
import { Tile } from '../core/tile';
import { AiProfileId, TableAiAdvice } from '../strategy/heuristics';

/** 与 web-ui-prototype view-model-adapter 对齐的桌面阶段 */
export type TablePhase =
  | 'table_loading'
  | 'player_turn'
  | 'response_window'
  | 'waiting_ai'
  | 'ended';

export interface TableActionView {
  id: string;
  label: string;
  available: boolean;
  reasonText: string;
  isPrimaryPath?: boolean;
  /** 仅吃动作：core 计算的全部吃法（每组三张牌面文字），下标即提交时的 chiCombinationIndex */
  chiCombinations?: string[][];
}

export interface TableSeatView {
  id: string;
  name: string;
  windLabel: string;
  score: number;
  handCount: number;
  meldGroups: string[][];
  latestAction: string;
}

export interface TableResultSummaryRow {
  player: string;
  delta: string;
  total: number;
  role: string;
  reason: string;
}

export interface TableResultFanLine {
  name: string;
  mul: string;
}

export interface TableResultSummary {
  type: string;
  title: string;
  reason: string;
  rows: TableResultSummaryRow[];
  /** 胡牌牌面（手牌+副露）；流局/中止省略 */
  winningTiles?: string[];
  /** 进张/自摸张 */
  winningTile?: string | null;
  /** 权威番型行（会话透传，UI 不重算） */
  fanLines?: TableResultFanLine[];
  isRobbingKong?: boolean;
}

/** 复盘关键节点标记（与 Web 原型 replayModal 对齐） */
export type TableReplayMarker =
  | 'start'
  | 'first_response'
  | 'hu'
  | 'draw'
  | 'error'
  | '';

export interface TableReplaySeatSummary {
  score: number;
  handCount: number;
  latestAction: string;
}

export type ReplaySeatId = 'east' | 'south' | 'west' | 'north';

/** 复盘某一步的桌面；只含本家手牌，他家手牌不进快照 */
export interface TableReplayBoard {
  wallCount: number;
  discardRiver: Record<ReplaySeatId, string[]>;
  meldGroups: Record<ReplaySeatId, string[][]>;
  selfHand: string[];
}

export interface TableReplayEntry {
  id: string;
  ts: string;
  text: string;
  marker: TableReplayMarker | string;
  seatSummary: Record<string, TableReplaySeatSummary>;
  /** 旧夹具可缺；缺时 UI 显示「该步无牌面记录」 */
  board?: TableReplayBoard;
}

export interface TableSnapshot {
  gameId: string;
  phase: TablePhase;
  currentPlayerId: string;
  /** 视角座位（api 模式为人类座位） */
  selfSeatId: 'east' | 'south' | 'west' | 'north';
  /** 本局是否鬼牌局（来自 core.enableGhost，UI 只读） */
  enableGhost: boolean;
  /** 本局鬼牌面文字；无鬼局为 null（UI 只展示，不自算） */
  ghostTileLabel: string | null;
  /** 翻开的指示牌文字；无鬼局为 null */
  ghostIndicatorLabel: string | null;
  /** 当前响应是否抢杠胡（来自 pendingAction，UI 只改文案） */
  isRobbingKong: boolean;
  wallCount: number;
  roundInfo: string;
  turnHint: string;
  seats: TableSeatView[];
  selfHand: string[];
  /** 刚摸进手牌的下标；没有刚摸牌时为 null。界面用来把这张牌隔在手牌右侧。 */
  drawnTileIndex: number | null;
  discardRiver: Record<'east' | 'south' | 'west' | 'north', string[]>;
  availableActions: TableActionView[];
  resultSummary: TableResultSummary | null;
  /** 关键节点复盘（Session 权威；UI 只读） */
  replay: { timeline: TableReplayEntry[] };
  latestEvent: {
    actor: string;
    verb: string;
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
  /** 当前是否开着托管（Session 权威；UI 只读） */
  autoHost: boolean;
  /** tingWaits 非空且未终局时可开（UI 灰显依据；禁止 UI 自算向听） */
  canEnableAutoHost: boolean;
  /** 13 张态听口与剩余张数（Session 权威；UI 只读） */
  tingWaits: TableTingWait[];
  /** 14 张出牌态：打出后能听的手牌（Session 权威；UI 只读） */
  discardTingHints: TableDiscardTingHint[];
  /** 本局 AI 策略档位（Session 权威；UI 只读） */
  aiProfile: AiProfileId;
  /** 局内 AI 辅助指引开关（Session 权威；UI 只读） */
  aiAssistEnabled: boolean;
  /** 当前决策点 AI 出牌/鸣牌建议；关闭/托管/非人类决策态为 null */
  aiAdvice: TableAiAdvice | null;
}

export interface TableTingWait {
  tile: string;
  remaining: number;
}

export interface TableDiscardTingHint {
  /** selfHand 下标 */
  tileIndex: number;
  waits: TableTingWait[];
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
  autoHost?: boolean;
  canEnableAutoHost?: boolean;
  tingWaits?: TableTingWait[];
  discardTingHints?: TableDiscardTingHint[];
  aiProfile?: AiProfileId;
  aiAssistEnabled?: boolean;
  aiAdvice?: TableAiAdvice | null;
}

function formatScoreDelta(delta: number): string {
  if (!Number.isFinite(delta) || delta === 0) return '0';
  return delta > 0 ? `+${delta}` : String(delta);
}

const SEAT_IDS = ['east', 'south', 'west', 'north'] as const;
const WIND_LABELS = ['东', '南', '西', '北'] as const;

const ACTION_META: Record<string, { id: string; label: string }> = {
  [PlayerAction.HU]: { id: 'hu', label: '胡' },
  [PlayerAction.PASS]: { id: 'pass', label: '过' },
  [PlayerAction.PENG]: { id: 'peng', label: '碰' },
  [PlayerAction.GANG]: { id: 'gang', label: '杠' },
  [PlayerAction.CHI]: { id: 'chi', label: '吃' },
};

/** GhostIdentity → 与手牌/牌河相同的 toString 口径 */
function ghostIdentityLabel(ghost: GhostIdentity | null): string | null {
  if (!ghost) return null;
  return new Tile(ghost.type, ghost.value, -1).toString();
}

export function mapGameStateToPhase(state: GameState): TablePhase {
  switch (state) {
    case GameState.ENDED:
      return 'ended';
    case GameState.WAITING_ACTION:
      return 'response_window';
    case GameState.PLAYING:
      return 'player_turn';
    case GameState.DEALING:
    case GameState.INIT:
    default:
      return 'table_loading';
  }
}

function seatIdAt(index: number): (typeof SEAT_IDS)[number] {
  return SEAT_IDS[((index % 4) + 4) % 4];
}

function pushActionView(
  actions: TableActionView[],
  seen: Set<string>,
  action: PlayerAction,
  reasonText: string
): void {
  const meta = ACTION_META[action];
  if (!meta || seen.has(meta.id)) return;
  seen.add(meta.id);
  actions.push({
    id: meta.id,
    label: meta.label,
    available: true,
    reasonText,
    isPrimaryPath: meta.id === 'hu' || meta.id === 'discard',
  });
}

function mapEngineActions(game: Game, phase: TablePhase): TableActionView[] {
  const actions: TableActionView[] = [];
  const seen = new Set<string>();

  for (const action of game.getAvailableActions()) {
    pushActionView(actions, seen, action, `引擎允许：${ACTION_META[action]?.label ?? action}`);
  }

  // 出牌义务 / 自摸胡：Game.getAvailableActions 在 PLAYING 恒为空，须走 RuleEngine
  const current = game.getCurrentPlayer();
  if (phase === 'player_turn' && current) {
    for (const action of RuleEngine.getAvailableActions(current, null, game.ghostTile)) {
      pushActionView(actions, seen, action, `引擎允许：${ACTION_META[action]?.label ?? action}`);
    }
    if (current.needsToDiscard() && !seen.has('discard')) {
      actions.push({
        id: 'discard',
        label: '出牌',
        available: true,
        reasonText: '引擎：当前须出牌',
        isPrimaryPath: true,
      });
    }
  }

  return actions;
}

export const CONCEALED_TILE_LABEL = 'BACK';

function buildSeats(
  players: Player[],
  selfSeatId: 'east' | 'south' | 'west' | 'north'
): TableSeatView[] {
  return players.slice(0, 4).map((player, index) => {
    const id = seatIdAt(index);
    const hideConcealedKong = id !== selfSeatId;
    return {
      id,
      name: player.name,
      windLabel: WIND_LABELS[index] || '',
      score: Number.isFinite(player.score) ? player.score : 0,
      handCount: player.handTiles.length,
      meldGroups: (player.revealedSets || []).map((set) => {
        const tiles = set.tiles || [];
        if (hideConcealedKong && set.type === 'GANG' && set.source === 'an') {
          return tiles.map(() => CONCEALED_TILE_LABEL);
        }
        return tiles.map((t) => t.toString());
      }),
      latestAction: '等待中',
    };
  });
}

/** 复盘节点用的四家摘要（分数/手牌数/最近动作）；不含整副手牌明文 */
export function buildReplaySeatSummary(
  game: Game,
  highlight?: { seatId: string; latestAction: string }
): Record<string, TableReplaySeatSummary> {
  const summary: Record<string, TableReplaySeatSummary> = {};
  game
    .getAllPlayers()
    .slice(0, 4)
    .forEach((player, index) => {
      const seatId = seatIdAt(index);
      summary[seatId] = {
        score: Number.isFinite(player.score) ? player.score : 0,
        handCount: player.handTiles.length,
        latestAction:
          highlight && highlight.seatId === seatId
            ? highlight.latestAction
            : '等待',
      };
    });
  return summary;
}

function buildDiscardRiver(
  players: Player[]
): Record<'east' | 'south' | 'west' | 'north', string[]> {
  const river: Record<'east' | 'south' | 'west' | 'north', string[]> = {
    east: [],
    south: [],
    west: [],
    north: [],
  };
  players.slice(0, 4).forEach((player, index) => {
    river[seatIdAt(index)] = (player.discardedTiles || []).map((t) => t.toString());
  });
  return river;
}

export function buildReplayBoard(game: Game, selfSeatId: ReplaySeatId): TableReplayBoard {
  const players = game.getAllPlayers();
  const meldGroups: Record<ReplaySeatId, string[][]> = { east: [], south: [], west: [], north: [] };
  buildSeats(players, selfSeatId).forEach((seat) => {
    meldGroups[seat.id as ReplaySeatId] = seat.meldGroups;
  });
  const self = players[SEAT_IDS.indexOf(selfSeatId)];
  return {
    wallCount: game.getRemainingTiles(),
    discardRiver: buildDiscardRiver(players),
    meldGroups,
    selfHand: self ? self.handTiles.map((t) => t.toString()) : [],
  };
}

/** 赢家牌面：副露 + 手牌（引擎权威牌面，不自造） */
function buildWinningTileLabels(winner: Player): string[] {
  const melds = (winner.revealedSets || []).flatMap((set) =>
    (set.tiles || []).map((t) => t.toString())
  );
  const hand = (winner.handTiles || []).map((t) => t.toString());
  return melds.concat(hand);
}

function buildResultSummary(
  game: Game,
  phase: TablePhase,
  resultTypeHint?: 'tsumo' | 'ron',
  winPresentation?: BuildTableSnapshotOptions['winPresentation']
): TableResultSummary | null {
  if (phase !== 'ended') return null;

  const players = game.getAllPlayers();
  const winner = players.find((p) => p.winCount > 0 || p.state === PlayerState.WON);
  const rows: TableResultSummaryRow[] = players.map((p) => ({
    player: p.name,
    delta: formatScoreDelta(p.lastRoundDelta),
    total: Number.isFinite(p.score) ? p.score : 0,
    role: winner && p.id === winner.id ? '胡牌者' : winner ? '旁家' : '流局',
    reason: winner && p.id === winner.id ? '本局胡牌' : winner ? '未胡' : '流局',
  }));

  if (winner) {
    const type = resultTypeHint === 'ron' ? 'ron' : 'tsumo';
    const isRob =
      winPresentation?.isRobbingKong === true ||
      false;
    if (type === 'ron') {
      // Web 结算条用 role===点炮方 显示放炮人；负 delta 即点炮支付方
      const discarder = rows.find((r) => String(r.delta).startsWith('-'));
      if (discarder) {
        discarder.role = '点炮方';
        discarder.reason = isRob ? '被抢杠支付' : '放炮支付';
      }
    }
    const winningTiles = buildWinningTileLabels(winner);
    const winningTile =
      (winPresentation && winPresentation.winningTile) ||
      (type === 'tsumo' && winner.lastDrawnTile
        ? winner.lastDrawnTile.toString()
        : null);
    const fanLines = Array.isArray(winPresentation?.fanLines)
      ? winPresentation!.fanLines!.slice()
      : [];
    return {
      type,
      title: isRob ? '抢杠胡' : '胡牌',
      reason: isRob
        ? `${winner.name} 抢杠胡`
        : `${winner.name} 本局胡牌`,
      rows,
      winningTiles,
      winningTile,
      fanLines,
      isRobbingKong: isRob,
    };
  }

  return {
    type: 'draw',
    title: '流局',
    reason: '本局流局或未记录胡牌方',
    rows,
    fanLines: [],
  };
}

/**
 * 从引擎 Game 构建可喂 createTableViewModelFromSnapshot 的快照。
 * availableActions：响应窗用 Game.getAvailableActions；player_turn 用 RuleEngine + needsToDiscard。
 */
export function buildTableSnapshotFromGame(
  game: Game,
  options: BuildTableSnapshotOptions = {}
): TableSnapshot {
  const selfSeatId = options.selfSeatId ?? 'south';
  const phase = mapGameStateToPhase(game.state);
  const players = game.getAllPlayers();
  const seats = buildSeats(players, selfSeatId);
  const selfIndex = SEAT_IDS.indexOf(selfSeatId);
  const selfPlayer = players[selfIndex] || players[0];
  const current = game.getCurrentPlayer();
  const currentPlayerId = current
    ? seatIdAt(players.indexOf(current))
    : selfSeatId;

  const availableActions = mapEngineActions(game, phase);
  const lastTile = game.getLastDiscardedTile();
  const pending = game.pendingAction;
  const isRobbingKong = Boolean(pending?.isRobbingKong);
  // 吃法明细只透传 core 计算结果，会话/界面不自造判定
  if (phase === 'response_window' && pending?.tile && selfPlayer) {
    const chiAction = availableActions.find((a) => a.id === 'chi' && a.available);
    if (chiAction) {
      const combos = RuleEngine.findChiCombinations(selfPlayer.handTiles, pending.tile);
      if (combos.length > 0) {
        chiAction.chiCombinations = combos.map((combo) =>
          combo.map((t) => t.toString())
        );
      }
    }
  }
  if (isRobbingKong) {
    const huAction = availableActions.find((a) => a.id === 'hu' && a.available);
    if (huAction) {
      huAction.label = ROBBING_KONG_PRODUCT_LABEL;
      huAction.reasonText = '引擎：可抢杠胡';
    }
  }
  const wallCount = game.getRemainingTiles();
  const turnHint =
    phase === 'ended'
      ? game.getAllPlayers().some((p) => p.winCount > 0 || p.state === PlayerState.WON)
        ? '本局已结束'
        : '流局：无人胡牌'
      : phase === 'response_window'
        ? isRobbingKong
          ? '可响应：抢杠胡或过'
          : '可响应：选择胡/碰/杠或过'
        : phase === 'player_turn'
          ? wallCount === 0
            ? '牌山已空：打完手中牌后将流局'
            : '轮到你出牌：先选手牌再点出牌'
          : '等待状态更新';

  return {
    gameId: options.gameId ?? `session-${Date.now()}`,
    phase,
    currentPlayerId,
    selfSeatId,
    enableGhost: Boolean(game.enableGhost),
    ghostTileLabel: game.enableGhost ? ghostIdentityLabel(game.ghostTile) : null,
    ghostIndicatorLabel:
      game.enableGhost && game.ghostIndicator ? game.ghostIndicator.toString() : null,
    isRobbingKong,
    wallCount,
    roundInfo: `风圈${game.windRound}`,
    turnHint,
    seats,
    selfHand: selfPlayer ? selfPlayer.handTiles.map((t) => t.toString()) : [],
    drawnTileIndex: (() => {
      if (!selfPlayer || !selfPlayer.lastDrawnTile) return null;
      const idx = selfPlayer.handTiles.findIndex((t) => t.id === selfPlayer.lastDrawnTile!.id);
      return idx >= 0 ? idx : null;
    })(),
    discardRiver: buildDiscardRiver(players),
    availableActions,
    resultSummary: buildResultSummary(
      game,
      phase,
      options.resultTypeHint,
      options.winPresentation
    ),
    replay: options.replay
      ? { timeline: options.replay.timeline.slice() }
      : { timeline: [] },
    latestEvent: {
      actor: pending ? seatIdAt(pending.fromPlayerId) : '系统',
      verb: lastTile ? '打出' : '等待',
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
    autoHost: options.autoHost ?? false,
    canEnableAutoHost: options.canEnableAutoHost ?? false,
    tingWaits: options.tingWaits ?? [],
    discardTingHints: options.discardTingHints ?? [],
    aiProfile: options.aiProfile ?? 'p1_enhanced',
    aiAssistEnabled: Boolean(options.aiAssistEnabled),
    aiAdvice: options.aiAdvice ?? null,
  };
}
