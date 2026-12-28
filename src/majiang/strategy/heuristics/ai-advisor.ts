import { Tile, TileType } from '../../core/tile';
import { TileSet } from '../../core/rule-types';
import { RuleEngine } from '../../core/rule-engine';
import { GhostIdentity, isGhostTile } from '../../core/ghost';
import { calculateShanten, sevenPairsShanten } from '../../core/shanten';
import { AiProfileConfig, AiProfileId, getAiProfileConfig } from './ai-profiles';
import {
  chooseDiscardIndexRespectingGhost,
  countUkeireForHand,
  DiscardCandidateScore,
  DiscardRankContext,
  scoreDiscardCandidates,
} from './discard-ranker';
import {
  MathKernelEvScore,
  scoreMathKernelEvCandidates,
} from './p1-math-kernel-ev';
import { bestChiIndex, CallEvalOptions, evaluateRonVsTsumo, shouldGang, shouldPeng } from './call-evaluator';
import { isDefenseMode } from './defense-mode';
import {
  assessOpponentThreat,
  OpponentSnapshot,
  OpponentThreatSummary,
  scoreOpponentDanger,
  shouldMidGameFold,
} from './opponent-defense';

export type AiAdviceStance = 'attack' | 'cautious' | 'defense';
export type AiRiskLevel = 'safe' | 'medium' | 'high';

export interface TableAiAdviceCandidate {
  /** 候选类型：打牌或响应动作 */
  kind: 'discard' | 'hu' | 'gang' | 'peng' | 'chi' | 'pass';
  /** 展示名，如「三万」「碰」「过」「吃（二万·三万·四万）」 */
  label: string;
  /** 打牌候选对应 selfHand 下标（同牌种去重时取最右下标） */
  tileIndex?: number;
  /** 牌面文字（用于前端小牌渲染，如「三万」） */
  tileLabel?: string;
  /** 吃牌多组合下标 */
  chiCombinationIndex?: number;
  /** 是否为首推项 */
  isRecommended: boolean;
  /** 执行后向听数（0=听牌，-1=胡牌，部分旧策略可省略） */
  shantenAfter?: number;
  /** 有效进张数（总张数） */
  ukeire?: number;
  /** 放炮风险等级（人话翻译） */
  riskLevel?: AiRiskLevel;
  /** 仅 p1_ev 档位有值：综合期望值分数（保留两位小数） */
  evScore?: number;
  /** 1~2 个简短亮点标签，如 ["对手现物", "进张最多", "易胡度高"] */
  tags: string[];
  /** 一句简短中文对比说明 */
  reason: string;
}

export interface TableAiAdvice {
  /** 生成该建议所用的策略档位与展示名 */
  profileId: AiProfileId;
  profileLabel: string;
  /** 当前决策阶段 */
  decisionPhase: 'player_turn' | 'response_window';
  /** 首推动作 */
  recommendedAction: 'discard' | 'hu' | 'gang' | 'peng' | 'chi' | 'pass';
  /** 首推打牌的 selfHand 下标（非打牌时为 null） */
  recommendedTileIndex: number | null;
  /** 首推多吃法下标（非吃或单组时为 null） */
  recommendedChiIndex: number | null;
  /** 当前向听步数（0 = 已听牌） */
  currentShanten: number;
  /** 攻守态势 */
  stance: AiAdviceStance;
  /** 攻守判断人话说明，如「对家已 2 副露且余牌较少，优先防放炮」 */
  stanceReason: string;
  /** 一句话主结论（用于默认收起态的单行军师条） */
  summary: string;
  /** 额外提示（例如自己回合可暗杠/补杠但 AI 暂不建议时的说明） */
  extraNote: string | null;
  /** 候选对比列表（出牌态最多 3 条且按牌种去重；响应态为可行鸣牌与「过」对比） */
  candidates: TableAiAdviceCandidate[];
}

export interface AdviceOpponentInput {
  seatLabel: string;
  discards: Tile[];
  meldCount: number;
  melds?: TileSet[];
}

export interface BuildAiAdviceInput {
  profileId: AiProfileId;
  phase: 'player_turn' | 'response_window';
  handTiles: Tile[];
  revealedSets: TileSet[];
  visibleDiscards: Tile[];
  visibleMelds: Tile[];
  opponents: AdviceOpponentInput[];
  tilesLeft: number;
  ghost: GhostIdentity | null;
  availableActionIds: string[];
  responseTile?: Tile | null;
  isRobbingKong: boolean;
  discardTingIndexes?: Set<number>;
  lastDrawnTile?: Tile | null;
}

const CN_DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const FENG_LABELS: Record<number, string> = {
  1: '东风',
  2: '南风',
  3: '西风',
  4: '北风',
};
const JIAN_LABELS: Record<number, string> = {
  1: '红中',
  2: '发财',
  3: '白板',
};

const LEGACY_WEIGHTS = {
  PAIR: 10,
  TRIPLET: 25,
  SEQUENCE: 8,
  NEAR_COMPLETE: 5,
  DOMINANT_TYPE: 5,
  EDGE_TILE: -3,
  MIDDLE_TILE: 2,
  LAST_DRAWN: -2,
  HONOR_TRIPLET: 30,
  HONOR_PAIR: 20,
  HONOR_SINGLE_PAIR: 8,
  HONOR_ISOLATED: -5,
} as const;

const tileKey = (t: Tile): string => `${t.type}-${t.value}`;
const sameKind = (a: Tile, b: Tile): boolean => a.type === b.type && a.value === b.value;
const isSuit = (t: Tile): boolean =>
  t.type === TileType.WAN || t.type === TileType.TIAO || t.type === TileType.TONG;
const isMiddleSuit = (t: Tile): boolean => isSuit(t) && t.value >= 2 && t.value <= 8;

function formatTileLabel(tile: Tile): string {
  if (tile.type === TileType.FENG) {
    return FENG_LABELS[tile.value] ?? tile.toString();
  }
  if (tile.type === TileType.JIAN) {
    return JIAN_LABELS[tile.value] ?? tile.toString();
  }
  const digit = CN_DIGITS[tile.value];
  return digit ? `${digit}${tile.type}` : tile.toString();
}

function roundTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

/** 纯函数复现旧版 AIPlayer.evaluateTileValue 权重，避免引入 UI/运行态依赖或循环引用 */
function evaluateLegacyTileValue(
  handTiles: Tile[],
  tile: Tile,
  lastDrawnTile?: Tile | null
): number {
  let value = 0;

  if (tile.type === TileType.FENG || tile.type === TileType.JIAN) {
    const sameTypeCount = handTiles.filter((t) => sameKind(t, tile)).length;
    if (sameTypeCount >= 3) value += LEGACY_WEIGHTS.HONOR_TRIPLET;
    else if (sameTypeCount >= 2) value += LEGACY_WEIGHTS.HONOR_PAIR;
    else if (sameTypeCount === 1) value += LEGACY_WEIGHTS.HONOR_SINGLE_PAIR;
    else value += LEGACY_WEIGHTS.HONOR_ISOLATED;
  } else {
    const sameCount = handTiles.filter((t) => sameKind(t, tile)).length;
    if (sameCount >= 3) value += LEGACY_WEIGHTS.TRIPLET;
    if (sameCount === 2) value += LEGACY_WEIGHTS.PAIR;

    // 顺子贡献与接近完成的顺子
    const tv = tile.value;
    for (let i = Math.max(1, tv - 2); i <= Math.min(9, tv + 2); i++) {
      if (i === tv) continue;
      if (handTiles.some((t) => t.type === tile.type && t.value === i)) {
        value += LEGACY_WEIGHTS.SEQUENCE - Math.abs(tv - i);
      }
    }

    const possibleSequences: Array<{ start: number; count: number }> = [];
    if (tv <= 7) {
      let count = 1;
      for (let i = 1; i <= 2; i++) {
        if (handTiles.some((t) => t.type === tile.type && t.value === tv + i)) count++;
      }
      if (count > 1) possibleSequences.push({ start: tv, count });
    }
    if (tv >= 2 && tv <= 8) {
      let count = 1;
      if (handTiles.some((t) => t.type === tile.type && t.value === tv - 1)) count++;
      if (handTiles.some((t) => t.type === tile.type && t.value === tv + 1)) count++;
      if (count > 1) possibleSequences.push({ start: tv - 1, count });
    }
    if (tv >= 3) {
      let count = 1;
      for (let i = 1; i <= 2; i++) {
        if (handTiles.some((t) => t.type === tile.type && t.value === tv - i)) count++;
      }
      if (count > 1) possibleSequences.push({ start: tv - 2, count });
    }
    if (possibleSequences.length > 0) {
      value += possibleSequences.length * 3;
      const almostComplete = possibleSequences.filter((s) => s.count >= 2).length;
      value += almostComplete * LEGACY_WEIGHTS.NEAR_COMPLETE;
    }

    // 主导花色
    const typeCounts = new Map<TileType, number>();
    for (const h of handTiles) {
      typeCounts.set(h.type, (typeCounts.get(h.type) ?? 0) + 1);
    }
    let maxCount = 0;
    let dominantType = TileType.WAN;
    typeCounts.forEach((count, type) => {
      if (count > maxCount) {
        maxCount = count;
        dominantType = type;
      }
    });
    if (tile.type === dominantType) {
      value += LEGACY_WEIGHTS.DOMINANT_TYPE;
    }

    // 边张孤张惩罚
    const hasAdjacent =
      (tv === 1 && handTiles.some((t) => t.type === tile.type && t.value === 2)) ||
      (tv === 9 && handTiles.some((t) => t.type === tile.type && t.value === 8)) ||
      (tv > 1 &&
        tv < 9 &&
        handTiles.some((t) => t.type === tile.type && (t.value === tv - 1 || t.value === tv + 1)));
    if ((tv === 1 || tv === 9) && !hasAdjacent) {
      value += LEGACY_WEIGHTS.EDGE_TILE;
    }

    if (tv >= 4 && tv <= 6) {
      value += LEGACY_WEIGHTS.MIDDLE_TILE;
    }
  }

  if (lastDrawnTile && tile.id === lastDrawnTile.id) {
    value += LEGACY_WEIGHTS.LAST_DRAWN;
  }

  return value;
}

function toOpponentSnapshots(opponents: AdviceOpponentInput[]): OpponentSnapshot[] {
  return opponents.map((opp) => {
    const count = Math.max(0, opp.meldCount, opp.melds?.length ?? 0);
    const melds: TileSet[] =
      opp.melds && opp.melds.length >= count
        ? opp.melds
        : Array.from({ length: count }, (_, idx) => opp.melds?.[idx] ?? { type: 'PENG', tiles: [] });
    return {
      discards: opp.discards ?? [],
      melds,
    };
  });
}

function findTopThreatOpponent(opponents: AdviceOpponentInput[]): AdviceOpponentInput | null {
  let best: AdviceOpponentInput | null = null;
  let bestMelds = 0;
  for (const opp of opponents) {
    const melds = Math.max(opp.meldCount, opp.melds?.length ?? 0);
    if (melds > bestMelds) {
      bestMelds = melds;
      best = { ...opp, meldCount: melds };
    }
  }
  return best;
}

function buildSeenMap(
  hand: Tile[],
  sets: TileSet[],
  visibleDiscards: Tile[],
  visibleMelds: Tile[],
  extraTile?: Tile | null
): Map<string, number> {
  const seen = new Map<string, number>();
  const seenIds = new Set<number>();
  const all: Tile[] = [
    ...hand,
    ...sets.flatMap((s) => s.tiles),
    ...visibleDiscards,
    ...visibleMelds,
    ...(extraTile ? [extraTile] : []),
  ];
  for (const t of all) {
    if (typeof t.id === 'number' && t.id >= 0) {
      if (seenIds.has(t.id)) continue;
      seenIds.add(t.id);
    }
    const key = tileKey(t);
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  return seen;
}

function countTableSeen(
  tile: Tile,
  sets: TileSet[],
  visibleDiscards: Tile[],
  visibleMelds: Tile[]
): number {
  const key = tileKey(tile);
  const seenIds = new Set<number>();
  let count = 0;
  const check = (t: Tile): void => {
    if (typeof t.id === 'number' && t.id >= 0) {
      if (seenIds.has(t.id)) return;
      seenIds.add(t.id);
    }
    if (tileKey(t) === key) count++;
  };
  for (const s of sets) {
    for (const t of s.tiles) check(t);
  }
  for (const t of visibleDiscards) check(t);
  for (const t of visibleMelds) check(t);
  return count;
}

function isGenbutsuForThreatOpponents(
  tile: Tile,
  opponents: AdviceOpponentInput[]
): { allHighThreat: boolean; anyOpponent: boolean; matchedSeatLabel?: string } {
  const key = tileKey(tile);
  const highThreats = opponents.filter((o) => Math.max(o.meldCount, o.melds?.length ?? 0) >= 2);
  let matchedSeatLabel: string | undefined;
  let anyOpponent = false;
  for (const opp of opponents) {
    const oppMelds = Math.max(opp.meldCount, opp.melds?.length ?? 0);
    if ((opp.discards ?? []).some((d) => tileKey(d) === key)) {
      anyOpponent = true;
      if (!matchedSeatLabel || oppMelds >= 2) {
        matchedSeatLabel = opp.seatLabel;
      }
    }
  }
  if (highThreats.length > 0) {
    const allHighThreat = highThreats.every((o) =>
      (o.discards ?? []).some((d) => tileKey(d) === key)
    );
    return { allHighThreat, anyOpponent, matchedSeatLabel };
  }
  return { allHighThreat: false, anyOpponent, matchedSeatLabel };
}

function bestAfterDiscard(
  hand: Tile[],
  meldCount: number,
  ghost: GhostIdentity | null,
  seen: Map<string, number>
): { shanten: number; ukeire: number } {
  let bestShanten = Infinity;
  let bestUkeire = 0;
  for (let i = 0; i < hand.length; i++) {
    const rest = hand.filter((_, j) => j !== i);
    const sh = calculateShanten(rest, meldCount, ghost);
    if (sh > bestShanten) continue;
    const uk = countUkeireForHand(rest, meldCount, sh, seen, ghost);
    if (sh < bestShanten || uk > bestUkeire) {
      bestShanten = sh;
      bestUkeire = uk;
    }
  }
  return {
    shanten: Number.isFinite(bestShanten) ? bestShanten : calculateShanten(hand, meldCount, ghost),
    ukeire: bestUkeire,
  };
}

function countSuits(tiles: Tile[], sets: TileSet[]): Set<TileType> {
  const suits = new Set<TileType>();
  for (const t of tiles) if (isSuit(t)) suits.add(t.type);
  for (const s of sets) for (const t of s.tiles) if (isSuit(t)) suits.add(t.type);
  return suits;
}

function resolveStance(params: {
  defenseActive: boolean;
  midGameFold: boolean;
  currentShanten: number;
  tilesLeft: number;
  threat: OpponentThreatSummary;
  topThreatOpp: AdviceOpponentInput | null;
}): { stance: AiAdviceStance; stanceReason: string } {
  const { defenseActive, midGameFold, currentShanten, tilesLeft, threat, topThreatOpp } = params;

  if (defenseActive || midGameFold) {
    const stanceReason = topThreatOpp
      ? `${topThreatOpp.seatLabel}已 ${topThreatOpp.meldCount} 副露且余牌仅 ${tilesLeft} 张，进入防守避炮`
      : `余牌仅 ${tilesLeft} 张且离听牌较远，优先防守避炮`;
    return { stance: 'defense', stanceReason };
  }

  if (threat.maxMelds >= 2) {
    const stanceReason = topThreatOpp
      ? `${topThreatOpp.seatLabel}已 ${topThreatOpp.meldCount} 副露，出牌需留意其危险张`
      : '对手已多副露，出牌需留意危险张';
    return { stance: 'cautious', stanceReason };
  }

  if (currentShanten <= 0) {
    return { stance: 'attack', stanceReason: '已听牌，优先保持最优听口' };
  }
  if (currentShanten === 1) {
    return { stance: 'attack', stanceReason: '距听牌仅差一步，优先推进听牌' };
  }
  return { stance: 'attack', stanceReason: '牌局平稳，优先提速降向听与扩进张' };
}

function classifyRiskLevel(params: {
  profileId: AiProfileId;
  tile: Tile;
  danger: number;
  oppDanger?: number;
  tableSeen: number;
  threat: OpponentThreatSummary;
  genbutsuAllHighThreat: boolean;
  stance: AiAdviceStance;
}): AiRiskLevel {
  const {
    profileId,
    tile,
    danger,
    oppDanger,
    tableSeen,
    threat,
    genbutsuAllHighThreat,
    stance,
  } = params;

  if (genbutsuAllHighThreat || tableSeen >= 3) return 'safe';

  if (profileId === 'p1_ev') {
    if (danger <= 0.15) return 'safe';
    if (danger >= 0.45 || (threat.maxMelds >= 2 && isMiddleSuit(tile) && tableSeen === 0)) {
      return 'high';
    }
    return 'medium';
  }

  if (danger <= 0) return 'safe';
  if (
    (oppDanger !== undefined && oppDanger >= 1.8) ||
    (threat.maxMelds >= 2 && isMiddleSuit(tile) && tableSeen === 0) ||
    (threat.maxMelds >= 2 && danger >= 2) ||
    (stance === 'defense' && danger >= 2)
  ) {
    return 'high';
  }
  return 'medium';
}

interface InternalDiscardOption {
  tile: Tile;
  rightmostIndex: number;
  allIndexes: number[];
  shantenAfter: number;
  ukeire: number;
  danger: number;
  oppDanger?: number;
  waitEaseScore?: number;
  shapeQuality?: number;
  evScore?: number;
  legacyValue?: number;
}

function findPlayerTurnGangCandidates(
  handTiles: Tile[],
  revealedSets: TileSet[],
  ghost: GhostIdentity | null
): Array<{ tile: Tile; gangKind: 'an' | 'bu' }> {
  const results: Array<{ tile: Tile; gangKind: 'an' | 'bu' }> = [];
  const addedKeys = new Set<string>();

  // 1. 暗杠：手牌 4 张同牌（非鬼）
  const counts = new Map<string, Tile[]>();
  for (const t of handTiles) {
    if (isGhostTile(t, ghost)) continue;
    const key = tileKey(t);
    const arr = counts.get(key) ?? [];
    arr.push(t);
    counts.set(key, arr);
  }
  counts.forEach((tiles, key) => {
    if (tiles.length === 4 && !addedKeys.has(key)) {
      addedKeys.add(key);
      results.push({ tile: tiles[0], gangKind: 'an' });
    }
  });

  // 2. 补杠：已有碰副露且手牌中有第 4 张（非鬼）
  for (const set of revealedSets) {
    if (set.type !== 'PENG' || set.tiles.length === 0) continue;
    const match = handTiles.find((t) => sameKind(t, set.tiles[0]) && !isGhostTile(t, ghost));
    if (match) {
      const key = tileKey(match);
      if (!addedKeys.has(key)) {
        addedKeys.add(key);
        results.push({ tile: match, gangKind: 'bu' });
      }
    }
  }

  return results;
}

function buildPlayerTurnAdvice(
  input: BuildAiAdviceInput,
  profile: AiProfileConfig,
  currentShanten: number,
  opponentSnapshots: OpponentSnapshot[],
  opponentMeldCounts: number[],
  threat: OpponentThreatSummary,
  topThreatOpp: AdviceOpponentInput | null
): TableAiAdvice {
  const { handTiles, revealedSets, visibleDiscards, visibleMelds, ghost, tilesLeft } = input;
  const available = new Set(input.availableActionIds);
  const tingIndexes = input.discardTingIndexes ?? new Set<number>();

  // 1. 最高优先级：可自摸胡
  if (available.has('hu')) {
    const { stance, stanceReason } = resolveStance({
      defenseActive: false,
      midGameFold: false,
      currentShanten: -1,
      tilesLeft,
      threat,
      topThreatOpp,
    });
    return {
      profileId: profile.id,
      profileLabel: profile.label,
      decisionPhase: 'player_turn',
      recommendedAction: 'hu',
      recommendedTileIndex: null,
      recommendedChiIndex: null,
      currentShanten,
      stance,
      stanceReason,
      summary: '建议自摸胡 · 已凑齐胡牌，直接得分',
      extraNote: null,
      candidates: [
        {
          kind: 'hu',
          label: '自摸胡',
          isRecommended: true,
          shantenAfter: -1,
          tags: ['自摸得分'],
          reason: '当前已凑齐胡牌条件，直接自摸得分',
        },
      ],
    };
  }

  // 2. 构建基础排序上下文与防守态
  const defenseActive = isDefenseMode(
    { tilesLeft, opponentMeldCounts, ownShanten: currentShanten },
    profile.p1Params
  );
  const rankCtx: DiscardRankContext = {
    handTiles,
    revealedSets,
    visibleDiscards,
    visibleMelds,
    opponentSnapshots,
    tilesLeft,
    ghost,
    defense: defenseActive,
    params: profile.p1Params,
  };

  // 构建同牌种的所有下标与最右下标映射
  const indexesByKind = new Map<string, number[]>();
  handTiles.forEach((tile, index) => {
    const key = tileKey(tile);
    const list = indexesByKind.get(key) ?? [];
    list.push(index);
    indexesByKind.set(key, list);
  });
  const rightmostIndexOf = (tile: Tile): number => {
    const list = indexesByKind.get(tileKey(tile))!;
    return list[list.length - 1];
  };

  const seenAll = buildSeenMap(handTiles, revealedSets, visibleDiscards, visibleMelds);
  const hasGhostInHand = Boolean(ghost && handTiles.some((t) => isGhostTile(t, ghost)));

  let midGameFold = false;
  let orderedRawIndexes: number[] = [];
  const rawByKind = new Map<string, InternalDiscardOption>();
  const kindOrder: string[] = [];

  if (profile.id === 'p1_ev') {
    const evScores: MathKernelEvScore[] = scoreMathKernelEvCandidates({
      ...rankCtx,
      tilesLeft,
    });
    orderedRawIndexes = evScores.map((s) => s.index);

    for (const s of evScores) {
      const key = tileKey(s.tile);
      if (rawByKind.has(key)) continue;
      kindOrder.push(key);
      rawByKind.set(key, {
        tile: s.tile,
        rightmostIndex: rightmostIndexOf(s.tile),
        allIndexes: indexesByKind.get(key)!,
        shantenAfter: s.shantenAfter,
        ukeire: s.ukeire,
        danger: s.danger,
        oppDanger:
          opponentSnapshots.length > 0
            ? scoreOpponentDanger(s.tile, opponentSnapshots, seenAll, tilesLeft, threat)
            : undefined,
        evScore: roundTwo(s.ev),
      });
    }
  } else if (profile.id === 'legacy') {
    const legacyScores = handTiles.map((tile, index) => ({
      index,
      tile,
      value: evaluateLegacyTileValue(handTiles, tile, input.lastDrawnTile),
    }));
    legacyScores.sort((a, b) => {
      if (a.value !== b.value) return a.value - b.value;
      return a.index - b.index;
    });
    orderedRawIndexes = legacyScores.map((s) => s.index);

    const visibleKeySet = new Set(visibleDiscards.map(tileKey));
    for (const s of legacyScores) {
      const key = tileKey(s.tile);
      if (rawByKind.has(key)) continue;
      kindOrder.push(key);
      const rest = handTiles.filter((_, idx) => idx !== s.index);
      const shantenAfter = calculateShanten(rest, revealedSets.length, ghost);
      const ukeire = countUkeireForHand(rest, revealedSets.length, shantenAfter, seenAll, ghost);
      const danger = visibleKeySet.has(key)
        ? 0
        : s.tile.type === TileType.FENG || s.tile.type === TileType.JIAN
          ? profile.p1Params.dangerHonor
          : s.tile.value === 1 || s.tile.value === 9
            ? profile.p1Params.dangerSuit
            : profile.p1Params.dangerMiddle;
      rawByKind.set(key, {
        tile: s.tile,
        rightmostIndex: rightmostIndexOf(s.tile),
        allIndexes: indexesByKind.get(key)!,
        shantenAfter,
        ukeire,
        danger,
        oppDanger:
          opponentSnapshots.length > 0
            ? scoreOpponentDanger(s.tile, opponentSnapshots, seenAll, tilesLeft, threat)
            : undefined,
        legacyValue: s.value,
      });
    }
  } else {
    // p1_enhanced
    const scores: DiscardCandidateScore[] = scoreDiscardCandidates(
      rankCtx,
      (_i, tile) => evaluateLegacyTileValue(handTiles, tile, input.lastDrawnTile)
    );
    if (
      profile.p1Params.opponentDefenseModel >= 2 &&
      opponentSnapshots.length > 0 &&
      scores.length > 0
    ) {
      let minSh = Infinity;
      let bestUkAtMin = 0;
      let bestAtMin = scores[0];
      let hasFullGenbutsu = false;
      for (const s of scores) {
        if (s.danger === 0) hasFullGenbutsu = true;
        if (s.shantenAfter < minSh) {
          minSh = s.shantenAfter;
          bestUkAtMin = s.ukeire;
          bestAtMin = s;
        } else if (
          s.shantenAfter === minSh &&
          (s.ukeire > bestUkAtMin || (s.ukeire === bestUkAtMin && s.danger < bestAtMin.danger))
        ) {
          bestUkAtMin = s.ukeire;
          bestAtMin = s;
        }
      }
      midGameFold = shouldMidGameFold(
        profile.p1Params.opponentDefenseModel,
        minSh,
        bestUkAtMin,
        threat,
        tilesLeft,
        hasFullGenbutsu,
        bestAtMin.danger > 0.5
      );
    }
    orderedRawIndexes = scores.map((s) => s.index);

    for (const s of scores) {
      const key = tileKey(s.tile);
      if (rawByKind.has(key)) continue;
      kindOrder.push(key);
      rawByKind.set(key, {
        tile: s.tile,
        rightmostIndex: rightmostIndexOf(s.tile),
        allIndexes: indexesByKind.get(key)!,
        shantenAfter: s.shantenAfter,
        ukeire: s.ukeire,
        danger: s.danger,
        oppDanger: s.oppDanger,
        waitEaseScore: s.waitEaseScore,
        shapeQuality: s.shapeQuality,
        legacyValue: s.legacyValue,
      });
    }
  }

  // 3. 落实留鬼保护与最优选牌一致性
  let dedupedOptions = kindOrder.map((k) => rawByKind.get(k)!);
  if (ghost) {
    const nonGhostOpts = dedupedOptions.filter((o) => !isGhostTile(o.tile, ghost));
    const ghostOpts = dedupedOptions.filter((o) => isGhostTile(o.tile, ghost));
    dedupedOptions = [...nonGhostOpts, ...ghostOpts];

    const bestIdx = chooseDiscardIndexRespectingGhost(rankCtx, orderedRawIndexes);
    if (bestIdx >= 0 && bestIdx < handTiles.length) {
      const bestKey = tileKey(handTiles[bestIdx]);
      const pos = dedupedOptions.findIndex((o) => tileKey(o.tile) === bestKey);
      if (pos > 0) {
        const [picked] = dedupedOptions.splice(pos, 1);
        dedupedOptions.unshift(picked);
      }
    }
  }

  const topOptions = dedupedOptions.slice(0, 3);
  const { stance, stanceReason } = resolveStance({
    defenseActive,
    midGameFold,
    currentShanten,
    tilesLeft,
    threat,
    topThreatOpp,
  });

  // 4. 构造 Top-3 出牌候选
  const maxUkeire = Math.max(0, ...topOptions.map((o) => o.ukeire));
  const maxWaitEase = Math.max(
    -Infinity,
    ...topOptions.map((o) => o.waitEaseScore ?? -Infinity)
  );
  const maxShapeQuality = Math.max(
    -Infinity,
    ...topOptions.map((o) => o.shapeQuality ?? -Infinity)
  );
  const maxEv = Math.max(-Infinity, ...topOptions.map((o) => o.evScore ?? -Infinity));
  const bestOption = topOptions[0];

  const discardCandidates: TableAiAdviceCandidate[] = topOptions.map((opt, idx) => {
    const tileLabel = formatTileLabel(opt.tile);
    const tableSeen = countTableSeen(opt.tile, revealedSets, visibleDiscards, visibleMelds);
    const genbutsu = isGenbutsuForThreatOpponents(opt.tile, input.opponents);
    const riskLevel = classifyRiskLevel({
      profileId: profile.id,
      tile: opt.tile,
      danger: opt.danger,
      oppDanger: opt.oppDanger,
      tableSeen,
      threat,
      genbutsuAllHighThreat: genbutsu.allHighThreat,
      stance,
    });
    const isTingAfter =
      opt.shantenAfter === 0 || opt.allIndexes.some((handIdx) => tingIndexes.has(handIdx));

    const tags: string[] = [];
    if (isTingAfter) tags.push('打出即听');
    if (profile.id === 'p1_ev' && opt.evScore !== undefined && opt.evScore === maxEv) {
      tags.push('期望值最高');
    }
    if (genbutsu.allHighThreat || (genbutsu.anyOpponent && threat.maxMelds >= 1)) {
      tags.push('对手现物');
    } else if (stance !== 'attack' && riskLevel === 'safe') {
      tags.push('防放炮');
    }
    if (opt.shantenAfter > 0 && opt.ukeire === maxUkeire && opt.ukeire > 0) {
      tags.push('进张最多');
    }
    if (
      opt.shantenAfter === 0 &&
      opt.waitEaseScore !== undefined &&
      opt.waitEaseScore === maxWaitEase
    ) {
      tags.push('易胡度高');
    }
    if (
      opt.shapeQuality !== undefined &&
      opt.shapeQuality === maxShapeQuality &&
      opt.shapeQuality > 0
    ) {
      tags.push('好形联络');
    }
    if (hasGhostInHand && !isGhostTile(opt.tile, ghost)) {
      tags.push('留鬼优先');
    }
    if (tags.length === 0) {
      tags.push('不拆好形');
    }

    const riskPhrase =
      genbutsu.allHighThreat && genbutsu.matchedSeatLabel
        ? `，为${genbutsu.matchedSeatLabel}现物较安全`
        : riskLevel === 'safe'
          ? '，放炮风险低'
          : riskLevel === 'high'
            ? '，注意生张放炮风险'
            : '';

    let reason: string;
    if (profile.id === 'legacy') {
      reason = isTingAfter
        ? `按旧版单牌价值最易拆出，打出即听（听口 ${opt.ukeire} 张）`
        : `按旧版单牌价值优先拆出，打出后 ${opt.shantenAfter} 向听、进张 ${opt.ukeire} 张`;
    } else if (profile.id === 'p1_ev' && opt.evScore !== undefined) {
      const evStr = opt.evScore >= 0 ? `+${opt.evScore.toFixed(2)}` : opt.evScore.toFixed(2);
      reason = isTingAfter
        ? `打出即听，有效听口 ${opt.ukeire} 张，综合期望 ${evStr}${riskPhrase}`
        : `打出后 ${opt.shantenAfter} 向听、进张 ${opt.ukeire} 张，综合期望 ${evStr}${riskPhrase}`;
    } else if (idx > 0 && opt.shantenAfter > bestOption.shantenAfter) {
      reason = `打出后退至 ${opt.shantenAfter} 向听（有效进张 ${opt.ukeire} 张），效率逊于首推${riskPhrase}`;
    } else if (isTingAfter) {
      reason = `打出后即听牌，有效听口 ${opt.ukeire} 张${riskPhrase}`;
    } else {
      reason = `打出后 ${opt.shantenAfter} 向听，有效进张 ${opt.ukeire} 张${riskPhrase}`;
    }

    return {
      kind: 'discard',
      label: tileLabel,
      tileIndex: opt.rightmostIndex,
      tileLabel,
      isRecommended: idx === 0,
      shantenAfter: opt.shantenAfter,
      ukeire: opt.ukeire,
      riskLevel,
      ...(profile.id === 'p1_ev' && opt.evScore !== undefined ? { evScore: opt.evScore } : {}),
      tags: tags.slice(0, 2),
      reason,
    };
  });

  // 5. 检查可暗杠 / 补杠
  let extraNote: string | null = null;
  if (available.has('gang')) {
    const gangCandidates = findPlayerTurnGangCandidates(handTiles, revealedSets, ghost);
    if (gangCandidates.length > 0) {
      const visibleTiles = [...visibleDiscards, ...visibleMelds];
      const callOptions: CallEvalOptions = {
        callQualityGate: profile.p1Params.callQualityGate,
        opponentDefenseModel: profile.p1Params.opponentDefenseModel,
        tableInfo: { tilesLeft, opponentMeldCounts },
      };

      const passedGang = gangCandidates.find((cand) =>
        profile.id === 'legacy'
          ? true
          : shouldGang(handTiles, revealedSets, cand.tile, ghost, visibleTiles, callOptions)
      );

      if (passedGang) {
        const gangTileLabel = formatTileLabel(passedGang.tile);
        const gangName = passedGang.gangKind === 'an' ? '暗杠' : '补杠';
        const afterHand =
          passedGang.gangKind === 'an'
            ? handTiles.filter((t) => !sameKind(t, passedGang.tile))
            : (() => {
                let removed = false;
                return handTiles.filter((t) => {
                  if (!removed && sameKind(t, passedGang.tile)) {
                    removed = true;
                    return false;
                  }
                  return true;
                });
              })();
        const afterMelds =
          passedGang.gangKind === 'an' ? revealedSets.length + 1 : revealedSets.length;
        const afterShanten = calculateShanten(afterHand, afterMelds, ghost);
        const afterUkeire = countUkeireForHand(afterHand, afterMelds, afterShanten, seenAll, ghost);

        const gangCandidate: TableAiAdviceCandidate = {
          kind: 'gang',
          label: `${gangName}（${gangTileLabel}）`,
          tileLabel: gangTileLabel,
          isRecommended: true,
          shantenAfter: afterShanten,
          ukeire: afterUkeire,
          tags: ['不拆好形'],
          reason: `${gangName}后保持 ${afterShanten} 向听且有效进张 ${afterUkeire} 张，可加番并补摸一张`,
        };

        const altDiscards = discardCandidates.slice(0, 2).map((c) => ({
          ...c,
          isRecommended: false,
        }));

        return {
          profileId: profile.id,
          profileLabel: profile.label,
          decisionPhase: 'player_turn',
          recommendedAction: 'gang',
          recommendedTileIndex: null,
          recommendedChiIndex: null,
          currentShanten,
          stance,
          stanceReason,
          summary: `建议${gangName} ${gangTileLabel} · 杠后保形并加番补摸`,
          extraNote: null,
          candidates: [gangCandidate, ...altDiscards],
        };
      }

      const firstRejected = gangCandidates[0];
      extraNote =
        firstRejected.gangKind === 'bu'
          ? '当前可补杠，但 AI 评估可能拆好形或存在抢杠风险，暂不建议'
          : '当前可暗杠/补杠，但 AI 评估可能拆好形或有抢杠风险，暂不建议';
    }
  }

  // 6. 汇总主结论（打牌首推）
  const top = discardCandidates[0];
  let summary: string;
  if (stance === 'defense' && top.riskLevel === 'safe') {
    summary = topThreatOpp
      ? `建议打出 ${top.tileLabel} · 防守避炮，优先打安全牌防${topThreatOpp.seatLabel}`
      : `建议打出 ${top.tileLabel} · 进入防守，优先打安全牌避炮`;
  } else if (top.tags.includes('打出即听')) {
    summary = `建议打出 ${top.tileLabel} · 打出即听，有效听口 ${top.ukeire ?? 0} 张`;
  } else if (profile.id === 'p1_ev' && top.evScore !== undefined) {
    const evStr = top.evScore >= 0 ? `+${top.evScore.toFixed(2)}` : top.evScore.toFixed(2);
    const evLabel =
      top.evScore === maxEv ? '综合期望最高' : `综合期望 ${evStr}`;
    summary = `建议打出 ${top.tileLabel} · ${top.shantenAfter} 向听、进张 ${top.ukeire ?? 0} 张，${evLabel}`;
  } else {
    summary = `建议打出 ${top.tileLabel} · 保持 ${top.shantenAfter ?? currentShanten} 向听，有效进张 ${top.ukeire ?? 0} 张`;
  }

  return {
    profileId: profile.id,
    profileLabel: profile.label,
    decisionPhase: 'player_turn',
    recommendedAction: 'discard',
    recommendedTileIndex: top.tileIndex ?? null,
    recommendedChiIndex: null,
    currentShanten,
    stance,
    stanceReason,
    summary,
    extraNote,
    candidates: discardCandidates,
  };
}

function formatCallPassReason(
  verb: '碰' | '吃',
  beforeShanten: number,
  afterShanten: number,
  afterUkeire: number
): string {
  if (afterShanten === 0) {
    return `${verb}后打一即可听牌，有效听口 ${afterUkeire} 张`;
  }
  if (afterShanten < beforeShanten) {
    return `${verb}后向听从 ${beforeShanten} 降至 ${afterShanten}，有效进张 ${afterUkeire} 张`;
  }
  if (afterShanten === beforeShanten) {
    return `${verb}后仍为 ${afterShanten} 向听，有效进张 ${afterUkeire} 张`;
  }
  return `${verb}后为 ${afterShanten} 向听（旧策略默认鸣牌），有效进张 ${afterUkeire} 张`;
}

function formatCallSummaryProgress(
  verb: '碰' | '吃',
  beforeShanten: number,
  afterShanten: number | undefined,
  afterUkeire: number
): string {
  if (afterShanten === 0) {
    return `${verb}后即听牌，有效进张 ${afterUkeire} 张`;
  }
  if (afterShanten !== undefined && afterShanten < beforeShanten) {
    return `向听降至 ${afterShanten} 步，有效进张 ${afterUkeire} 张`;
  }
  if (afterShanten !== undefined && afterShanten === beforeShanten) {
    return `维持 ${afterShanten} 向听，有效进张 ${afterUkeire} 张`;
  }
  return `鸣牌后 ${afterShanten ?? beforeShanten} 向听，有效进张 ${afterUkeire} 张`;
}

function diagnoseRejectedCallReason(params: {
  kind: 'peng' | 'chi' | 'gang';
  baseShanten: number;
  afterShanten: number;
  afterUkeire: number;
  beforeUkeire: number;
  handTiles: Tile[];
  revealedSets: TileSet[];
  restAfterCall: Tile[];
  tile: Tile;
  ghost: GhostIdentity | null;
  tilesLeft: number;
  maxOppMelds: number;
  defenseLevel: number;
}): string {
  const {
    kind,
    baseShanten,
    afterShanten,
    afterUkeire,
    beforeUkeire,
    handTiles,
    revealedSets,
    restAfterCall,
    tile,
    ghost,
    tilesLeft,
    maxOppMelds,
    defenseLevel,
  } = params;
  const verb = kind === 'peng' ? '碰' : kind === 'chi' ? '吃' : '杠';

  if (kind === 'gang') {
    if (afterShanten > baseShanten) return '明杠后向听退步且拆散好形，过牌更稳';
    if (afterUkeire <= 0) return '明杠后没有有效进张，过牌更稳';
    return '明杠后有效进张大幅缩水，过牌更稳';
  }

  if (afterShanten >= baseShanten) {
    return `${verb}后向听数并未减少，反而少留安全牌，过牌更稳`;
  }
  if (afterUkeire <= 0) {
    return `${verb}后缺少有效进张，过牌更稳`;
  }
  if (
    defenseLevel >= 2 &&
    baseShanten >= 2 &&
    afterShanten >= 1 &&
    ((maxOppMelds >= 3 && tilesLeft <= 60) || (maxOppMelds >= 2 && tilesLeft <= 50))
  ) {
    return `对手已多副露，中盘不宜盲目露牌，过牌防守更稳`;
  }
  if (
    revealedSets.length === 0 &&
    !ghost &&
    tilesLeft > 24 &&
    sevenPairsShanten(handTiles) <= 1
  ) {
    return `手牌接近七对子大牌，${verb}牌会破门清，过牌更稳`;
  }
  const otherSuits = countSuits(restAfterCall, revealedSets);
  const breaksVoidSuit = isSuit(tile) && !otherSuits.has(tile.type) && otherSuits.size >= 2;
  if (breaksVoidSuit && afterShanten >= 1 && tilesLeft > 28) {
    return `${verb}牌会锁死第三门花色，不利于保缺一门大牌，过牌更稳`;
  }
  if (afterUkeire < beforeUkeire) {
    return `${verb}后拆好形且有效进张反减，过牌更稳`;
  }
  return `${verb}后牌型收益不足，过牌更稳`;
}

function buildResponseWindowAdvice(
  input: BuildAiAdviceInput,
  profile: AiProfileConfig,
  currentShanten: number,
  opponentSnapshots: OpponentSnapshot[],
  opponentMeldCounts: number[],
  threat: OpponentThreatSummary,
  topThreatOpp: AdviceOpponentInput | null
): TableAiAdvice | null {
  const { handTiles, revealedSets, visibleDiscards, visibleMelds, ghost, tilesLeft } = input;
  const available = new Set(input.availableActionIds);
  const responseTile = input.responseTile ?? null;

  const seenBase = buildSeenMap(handTiles, revealedSets, visibleDiscards, visibleMelds, responseTile);
  const baseUkeire = countUkeireForHand(
    handTiles,
    revealedSets.length,
    currentShanten,
    seenBase,
    ghost
  );
  const defenseActive = isDefenseMode(
    { tilesLeft, opponentMeldCounts, ownShanten: currentShanten },
    profile.p1Params
  );
  const midGameFold =
    profile.p1Params.opponentDefenseModel >= 2 && opponentSnapshots.length > 0
      ? shouldMidGameFold(
          profile.p1Params.opponentDefenseModel,
          currentShanten,
          baseUkeire,
          threat,
          tilesLeft
        )
      : false;

  const { stance, stanceReason } = resolveStance({
    defenseActive,
    midGameFold,
    currentShanten,
    tilesLeft,
    threat,
    topThreatOpp,
  });

  // 1. 最高优先级：可胡 / 可抢杠胡（非抢杠且可过时，P1 档位评估点炮胡 vs 过牌搏自摸）
  if (available.has('hu')) {
    const targetLabel = responseTile ? formatTileLabel(responseTile) : undefined;
    const ronEval =
      !input.isRobbingKong &&
      available.has('pass') &&
      responseTile &&
      profile.id !== 'legacy'
        ? evaluateRonVsTsumo({
            handTiles,
            revealedSets,
            responseTile,
            visibleTiles: [...visibleDiscards, ...visibleMelds],
            ghost,
            tilesLeft,
            opponentMeldCounts,
            isRobbingKong: input.isRobbingKong,
          })
        : null;

    if (ronEval && !ronEval.shouldTakeRon) {
      const tsumoPct = Math.round(ronEval.tsumoProbability * 100);
      const avgTsumoText = Number.isInteger(ronEval.avgTsumoTotalScore)
        ? String(ronEval.avgTsumoTotalScore)
        : ronEval.avgTsumoTotalScore.toFixed(1);
      const passEvText = ronEval.passExpectedScore.toFixed(1);
      const summary =
        ronEval.ghostCount > 0
          ? `建议过牌 · 手握 ${ronEval.ghostCount} 张鬼牌且听 ${ronEval.waitKindCount} 口（${ronEval.liveWaitCount} 张），优先搏自摸（3倍分）`
          : `建议过牌 · 听 ${ronEval.waitKindCount} 口（${ronEval.liveWaitCount} 张）且余牌充足，优先搏自摸（3倍分）`;
      const candidates: TableAiAdviceCandidate[] = [
        {
          kind: 'pass',
          label: '过',
          isRecommended: true,
          shantenAfter: 0,
          ukeire: ronEval.liveWaitCount,
          tags: [ronEval.ghostCount > 0 ? '留鬼搏自摸' : '宽听搏自摸', '自摸3倍'],
          reason: `余牌 ${tilesLeft} 张、有效听张 ${ronEval.liveWaitCount} 张，估算自摸率约 ${tsumoPct}%（自摸三家付均约 +${avgTsumoText} 分，期望 +${passEvText} 分高于点炮 +${ronEval.ronScore} 分）`,
        },
        {
          kind: 'hu',
          label: '胡',
          ...(targetLabel ? { tileLabel: targetLabel } : {}),
          isRecommended: false,
          shantenAfter: -1,
          tags: ['保底得分'],
          reason: `直接点炮仅 1 家支付（+${ronEval.ronScore} 分），当前宽听搏自摸期望更高`,
        },
      ];
      return {
        profileId: profile.id,
        profileLabel: profile.label,
        decisionPhase: 'response_window',
        recommendedAction: 'pass',
        recommendedTileIndex: null,
        recommendedChiIndex: null,
        currentShanten,
        stance,
        stanceReason,
        summary,
        extraNote: null,
        candidates,
      };
    }

    const summary = input.isRobbingKong
      ? '建议抢杠胡 · 直接截胡得分'
      : '建议胡牌 · 直接点炮胡得分';
    const candidates: TableAiAdviceCandidate[] = [
      {
        kind: 'hu',
        label: input.isRobbingKong ? '抢杠胡' : '胡',
        ...(targetLabel ? { tileLabel: targetLabel } : {}),
        isRecommended: true,
        shantenAfter: -1,
        tags: [input.isRobbingKong ? '抢杠截胡' : '直接得分'],
        reason: input.isRobbingKong
          ? '对手补杠触发抢杠胡，直接截胡得分'
          : '已满足胡牌条件，直接点炮胡得分',
      },
    ];
    if (available.has('pass')) {
      candidates.push({
        kind: 'pass',
        label: '过',
        isRecommended: false,
        shantenAfter: currentShanten,
        ukeire: baseUkeire,
        tags: [],
        reason: '放弃本次直接胡牌机会，不推荐',
      });
    }
    return {
      profileId: profile.id,
      profileLabel: profile.label,
      decisionPhase: 'response_window',
      recommendedAction: 'hu',
      recommendedTileIndex: null,
      recommendedChiIndex: null,
      currentShanten,
      stance,
      stanceReason,
      summary,
      extraNote: null,
      candidates,
    };
  }

  // 2. 鸣牌评估（杠 > 碰 > 吃 vs 过）
  if (!responseTile) {
    if (!available.has('pass')) return null;
    return {
      profileId: profile.id,
      profileLabel: profile.label,
      decisionPhase: 'response_window',
      recommendedAction: 'pass',
      recommendedTileIndex: null,
      recommendedChiIndex: null,
      currentShanten,
      stance,
      stanceReason,
      summary: '建议过牌 · 保持当前手牌节奏',
      extraNote: null,
      candidates: [
        {
          kind: 'pass',
          label: '过',
          isRecommended: true,
          shantenAfter: currentShanten,
          ukeire: baseUkeire,
          tags: ['不拆好形'],
          reason: `保持 ${currentShanten} 向听，有效进张 ${baseUkeire} 张`,
        },
      ],
    };
  }

  const visibleTiles = [...visibleDiscards, ...visibleMelds];
  const callOptions: CallEvalOptions = {
    callQualityGate: profile.p1Params.callQualityGate,
    opponentDefenseModel: profile.p1Params.opponentDefenseModel,
    tableInfo: { tilesLeft, opponentMeldCounts },
  };
  const targetLabel = formatTileLabel(responseTile);

  interface EvaluatedCall {
    kind: 'gang' | 'peng' | 'chi';
    passed: boolean;
    candidate: TableAiAdviceCandidate;
    chiIndex: number | null;
    chiComboCount: number;
    rejectReason: string;
  }

  const evaluatedCalls: EvaluatedCall[] = [];

  // 2.1 明杠
  if (available.has('gang')) {
    const passed =
      profile.id === 'legacy'
        ? true
        : shouldGang(handTiles, revealedSets, responseTile, ghost, visibleTiles, callOptions);
    const inHand = handTiles.filter((t) => sameKind(t, responseTile));
    const afterHand = handTiles.filter((t) => !inHand.includes(t));
    const afterMelds = revealedSets.length + 1;
    const afterShanten = calculateShanten(afterHand, afterMelds, ghost);
    const afterUkeire = countUkeireForHand(afterHand, afterMelds, afterShanten, seenBase, ghost);
    const rejectReason = diagnoseRejectedCallReason({
      kind: 'gang',
      baseShanten: currentShanten,
      afterShanten,
      afterUkeire,
      beforeUkeire: baseUkeire,
      handTiles,
      revealedSets,
      restAfterCall: afterHand,
      tile: responseTile,
      ghost,
      tilesLeft,
      maxOppMelds: threat.maxMelds,
      defenseLevel: profile.p1Params.opponentDefenseModel,
    });
    evaluatedCalls.push({
      kind: 'gang',
      passed,
      chiIndex: null,
      chiComboCount: 0,
      rejectReason,
      candidate: {
        kind: 'gang',
        label: `杠（${targetLabel}）`,
        tileLabel: targetLabel,
        isRecommended: false,
        shantenAfter: afterShanten,
        ukeire: afterUkeire,
        tags: passed ? ['不拆好形'] : [],
        reason: passed
          ? `明杠后保持 ${afterShanten} 向听且有效进张 ${afterUkeire} 张，可加番并补摸`
          : rejectReason,
      },
    });
  }

  // 2.2 碰
  if (available.has('peng')) {
    const used = handTiles.filter((t) => sameKind(t, responseTile)).slice(0, 2);
    const rest = handTiles.filter((t) => !used.includes(t));
    const after = bestAfterDiscard(rest, revealedSets.length + 1, ghost, seenBase);
    const passed =
      profile.id === 'legacy'
        ? used.length >= 2
        : shouldPeng(handTiles, revealedSets, responseTile, ghost, visibleTiles, callOptions);
    const rejectReason = diagnoseRejectedCallReason({
      kind: 'peng',
      baseShanten: currentShanten,
      afterShanten: after.shanten,
      afterUkeire: after.ukeire,
      beforeUkeire: baseUkeire,
      handTiles,
      revealedSets,
      restAfterCall: rest,
      tile: responseTile,
      ghost,
      tilesLeft,
      maxOppMelds: threat.maxMelds,
      defenseLevel: profile.p1Params.opponentDefenseModel,
    });
    evaluatedCalls.push({
      kind: 'peng',
      passed,
      chiIndex: null,
      chiComboCount: 0,
      rejectReason,
      candidate: {
        kind: 'peng',
        label: `碰（${targetLabel}）`,
        tileLabel: targetLabel,
        isRecommended: false,
        shantenAfter: after.shanten,
        ukeire: after.ukeire,
        tags: passed
          ? [after.shanten === 0 ? '打出即听' : '进张最多']
          : [],
        reason: passed
          ? formatCallPassReason('碰', currentShanten, after.shanten, after.ukeire)
          : rejectReason,
      },
    });
  }

  // 2.3 吃
  if (available.has('chi')) {
    const combos = RuleEngine.findChiCombinations(handTiles, responseTile);
    if (combos.length > 0) {
      const chosenIdx =
        profile.id === 'legacy'
          ? 0
          : bestChiIndex(handTiles, revealedSets, responseTile, ghost, visibleTiles, callOptions);
      const passed = chosenIdx >= 0 && chosenIdx < combos.length;
      const displayIdx = passed ? chosenIdx : 0;
      const combo = combos[displayIdx];
      const rest = handTiles.filter((t) => !combo.includes(t));
      const after = bestAfterDiscard(rest, revealedSets.length + 1, ghost, seenBase);
      const comboText = combo.map(formatTileLabel).join('·');
      const rejectReason = diagnoseRejectedCallReason({
        kind: 'chi',
        baseShanten: currentShanten,
        afterShanten: after.shanten,
        afterUkeire: after.ukeire,
        beforeUkeire: baseUkeire,
        handTiles,
        revealedSets,
        restAfterCall: rest,
        tile: responseTile,
        ghost,
        tilesLeft,
        maxOppMelds: threat.maxMelds,
        defenseLevel: profile.p1Params.opponentDefenseModel,
      });

      evaluatedCalls.push({
        kind: 'chi',
        passed,
        chiIndex: passed && combos.length > 1 ? chosenIdx : null,
        chiComboCount: combos.length,
        rejectReason,
        candidate: {
          kind: 'chi',
          label: `吃（${comboText}）`,
          tileLabel: targetLabel,
          ...(combos.length > 1 && passed ? { chiCombinationIndex: chosenIdx } : {}),
          isRecommended: false,
          shantenAfter: after.shanten,
          ukeire: after.ukeire,
          tags: passed
            ? [after.shanten === 0 ? '打出即听' : '好形联络']
            : [],
          reason: passed
            ? formatCallPassReason('吃', currentShanten, after.shanten, after.ukeire)
            : rejectReason,
        },
      });
    }
  }

  const winner = evaluatedCalls.find((c) => c.passed);
  if (winner) {
    winner.candidate.isRecommended = true;
    const passCandidate: TableAiAdviceCandidate = {
      kind: 'pass',
      label: '过',
      isRecommended: false,
      shantenAfter: currentShanten,
      ukeire: baseUkeire,
      tags: ['不拆好形'],
      reason: `若过牌则维持 ${currentShanten} 向听，有效进张 ${baseUkeire} 张`,
    };
    const otherCalls = evaluatedCalls
      .filter((c) => c !== winner)
      .map((c) => c.candidate);

    const summary =
      winner.kind === 'gang'
        ? `建议明杠 ${targetLabel} · 杠后保形并加番补摸`
        : winner.kind === 'peng'
          ? `建议碰 ${targetLabel} · ${formatCallSummaryProgress('碰', currentShanten, winner.candidate.shantenAfter, winner.candidate.ukeire ?? 0)}`
          : `建议${winner.candidate.label} · ${formatCallSummaryProgress('吃', currentShanten, winner.candidate.shantenAfter, winner.candidate.ukeire ?? 0)}`;

    return {
      profileId: profile.id,
      profileLabel: profile.label,
      decisionPhase: 'response_window',
      recommendedAction: winner.kind,
      recommendedTileIndex: null,
      recommendedChiIndex: winner.kind === 'chi' ? winner.chiIndex : null,
      currentShanten,
      stance,
      stanceReason,
      summary,
      extraNote: null,
      candidates: [winner.candidate, ...otherCalls, passCandidate],
    };
  }

  // 所有鸣牌均未通过门控 → 首推「过」
  const primaryRejectReason =
    evaluatedCalls[0]?.rejectReason ?? '当前手牌更适合稳步推进，过牌更稳';
  const passCandidate: TableAiAdviceCandidate = {
    kind: 'pass',
    label: '过',
    isRecommended: true,
    shantenAfter: currentShanten,
    ukeire: baseUkeire,
    tags: [stance === 'defense' ? '防放炮' : '不拆好形'],
    reason: primaryRejectReason,
  };

  return {
    profileId: profile.id,
    profileLabel: profile.label,
    decisionPhase: 'response_window',
    recommendedAction: 'pass',
    recommendedTileIndex: null,
    recommendedChiIndex: null,
    currentShanten,
    stance,
    stanceReason,
    summary: `建议过牌 · ${primaryRejectReason}`,
    extraNote: null,
    candidates: [passCandidate, ...evaluatedCalls.map((c) => c.candidate)],
  };
}

/**
 * 纯函数 AI 顾问：基于现有启发式模块输出中文可解释的出牌与鸣牌建议。
 * Fail-Safe：空手牌或异常输入一律返回 null，绝不抛错影响主流程。
 */
export function buildAiAdvice(input: BuildAiAdviceInput): TableAiAdvice | null {
  try {
    if (!input || !Array.isArray(input.handTiles) || input.handTiles.length === 0) {
      return null;
    }
    const profile = getAiProfileConfig(input.profileId);
    if (!profile) return null;

    const opponents = Array.isArray(input.opponents) ? input.opponents : [];
    const revealedSets = Array.isArray(input.revealedSets) ? input.revealedSets : [];
    const normalizedInput: BuildAiAdviceInput = {
      ...input,
      revealedSets,
      visibleDiscards: Array.isArray(input.visibleDiscards) ? input.visibleDiscards : [],
      visibleMelds: Array.isArray(input.visibleMelds) ? input.visibleMelds : [],
      opponents,
      availableActionIds: Array.isArray(input.availableActionIds) ? input.availableActionIds : [],
    };
    const opponentSnapshots = toOpponentSnapshots(opponents);
    const opponentMeldCounts = opponents.map((o) => Math.max(0, o.meldCount, o.melds?.length ?? 0));
    const threat = assessOpponentThreat(opponentSnapshots, normalizedInput.tilesLeft);
    const topThreatOpp = findTopThreatOpponent(opponents);
    const currentShanten = calculateShanten(
      normalizedInput.handTiles,
      revealedSets.length,
      normalizedInput.ghost
    );

    if (normalizedInput.phase === 'player_turn') {
      return buildPlayerTurnAdvice(
        normalizedInput,
        profile,
        currentShanten,
        opponentSnapshots,
        opponentMeldCounts,
        threat,
        topThreatOpp
      );
    }

    if (normalizedInput.phase === 'response_window') {
      return buildResponseWindowAdvice(
        normalizedInput,
        profile,
        currentShanten,
        opponentSnapshots,
        opponentMeldCounts,
        threat,
        topThreatOpp
      );
    }

    return null;
  } catch {
    return null;
  }
}
