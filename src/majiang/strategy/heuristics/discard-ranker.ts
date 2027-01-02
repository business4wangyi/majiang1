import { Player, PlayerType } from '../../core/player';
import { Tile, TileType } from '../../core/tile';
import { TileSet } from '../../core/rule-types';
import { RuleEngine } from '../../core/rule-engine';
import { WinConditions } from '../../core/win-conditions/win-conditions-main';
import { calculateShanten } from '../../core/shanten';
import { GhostIdentity, isGhostTile } from '../../core/ghost';
import { DEFAULT_P1_PARAMS, P1Params } from './p1-params';
import {
  assessOpponentThreat,
  OpponentSnapshot,
  scoreDiscreteOpponentDanger,
  scoreOpponentDanger,
  shouldMidGameFold,
} from './opponent-defense';

export interface DiscardRankContext {
  handTiles: Tile[];
  revealedSets: TileSet[];
  visibleDiscards?: Tile[];
  /** 其他对手已亮出的副露明牌（只计入已见牌扣减，不作为熟张弃牌） */
  visibleMelds?: Tile[];
  /** 分家对手快照（每家独立弃牌与副露，仅 opponentDefenseModel > 0 启用） */
  opponentSnapshots?: OpponentSnapshot[];
  /** 牌墙剩余张数（仅 opponentDefenseModel > 0 启用） */
  tilesLeft?: number;
  /** 本局鬼；有值时优先留鬼，并用认鬼听牌结果挑选弃牌 */
  ghost?: GhostIdentity | null;
  /** 后期防守：true 时危险度排第一（见 defense-mode.ts） */
  defense?: boolean;
  /** P1 可调参数；不传用默认值 */
  params?: P1Params;
}

export interface DiscardCandidateScore {
  index: number;
  tile: Tile;
  shantenAfter: number;
  ukeire: number;
  danger: number;
  legacyValue: number;
  /** 仅好形权重大于 0 且打出后 1 向听时有值：Σ 有效牌剩余张数 × 摸进后最佳听牌的可胡张数 */
  shapeScore?: number;
  /** 仅 waitEaseWeight > 0 且打出后听牌（或 1 向听全量模式）时有值：按本仓真实被打出概率加权的待牌分 */
  waitEaseScore?: number;
  /** 仅 waitTurnsScale > 0 且打出后听牌时有值：听期望按剩余巡数折成的命中期望 */
  waitTurnScore?: number;
  /** 仅 oneShantenWaitLookahead > 0 且打出后 1 向听时有值：有效牌摸进后最佳听口听期望按剩余张数加权 */
  waitLookaheadScore?: number;
  /** 仅 earlyShapeTiebreak > 0 时有值：手牌活邻张联络、搭子质量与缺一门潜质（越高越好） */
  shapeQuality?: number;
  /** 仅 opponentDefenseModel > 0 时有值：按分家现物+副露威胁算出的放铳危险度（越低越安全） */
  oppDanger?: number;
}

const SUIT_MAX: Partial<Record<TileType, number>> = {
  [TileType.WAN]: 9,
  [TileType.TIAO]: 9,
  [TileType.TONG]: 9,
  [TileType.FENG]: 4,
  [TileType.JIAN]: 3
};

function cloneProbe(handTiles: Tile[], revealedSets: TileSet[], dropIndex: number): Player {
  const p = new Player(0, 'probe', PlayerType.AI);
  p.handTiles = handTiles.filter((_, i) => i !== dropIndex).map(t => t.clone());
  p.revealedSets = revealedSets.map(s => ({
    type: s.type,
    tiles: s.tiles.map(t => t.clone()),
    source: s.source
  }));
  return p;
}

function countSeen(ctx: DiscardRankContext): Map<string, number> {
  const seen = new Map<string, number>();
  const all = [
    ...ctx.handTiles,
    ...ctx.revealedSets.flatMap((s) => s.tiles),
    ...(ctx.visibleDiscards ?? []),
    ...(ctx.visibleMelds ?? []),
  ];
  for (const t of all) seen.set(tileKey(t), (seen.get(tileKey(t)) ?? 0) + 1);
  return seen;
}

const ALL_KINDS: Tile[] = Object.values(TileType).flatMap((type, t) =>
  Array.from({ length: SUIT_MAX[type] ?? 0 }, (_, v) => new Tile(type, v + 1, 10_000 + t * 10 + v))
);

export function countUkeireForHand(
  rest: Tile[],
  meldCount: number,
  base: number,
  seen: Map<string, number>,
  ghost: GhostIdentity | null
): number {
  let total = 0;
  const trial = [...rest, ALL_KINDS[0]];
  for (const drawn of ALL_KINDS) {
    trial[rest.length] = drawn;
    if (calculateShanten(trial, meldCount, ghost) < base) {
      total += Math.max(0, 4 - (seen.get(tileKey(drawn)) ?? 0));
    }
  }
  return total;
}

function shapeScoreForHand(
  rest: Tile[],
  meldCount: number,
  seen: Map<string, number>,
  ghost: GhostIdentity | null
): number {
  let total = 0;
  const trial = [...rest, ALL_KINDS[0]];
  for (const drawn of ALL_KINDS) {
    trial[rest.length] = drawn;
    const key = tileKey(drawn);
    const left = Math.max(0, 4 - (seen.get(key) ?? 0));
    if (left === 0 || calculateShanten(trial, meldCount, ghost) >= 1) continue;
    const seenAfter = new Map(seen).set(key, (seen.get(key) ?? 0) + 1);
    let best = 0;
    const tried = new Set<string>();
    for (let j = 0; j < trial.length; j++) {
      const dropKey = tileKey(trial[j]);
      if (tried.has(dropKey)) continue;
      tried.add(dropKey);
      const tenpai = trial.filter((_, i) => i !== j);
      if (calculateShanten(tenpai, meldCount, ghost) !== 0) continue;
      best = Math.max(best, countUkeireForHand(tenpai, meldCount, 0, seenAfter, ghost));
    }
    total += left * best;
  }
  return total;
}

/** 1 向听残手：对每种有效牌，摸进后取听期望最高的听牌打法，按剩余张数加权。听口质量用 countWaitEaseForHand，不是听牌张数。 */
function waitLookaheadScoreForHand(
  rest: Tile[],
  revealedSets: TileSet[],
  meldCount: number,
  seen: Map<string, number>,
  discardSeen: Map<string, number>,
  ghost: GhostIdentity | null,
  waitEaseWeight: number
): number {
  let total = 0;
  const trial = [...rest, ALL_KINDS[0]];
  for (const drawn of ALL_KINDS) {
    trial[rest.length] = drawn;
    const key = tileKey(drawn);
    const left = Math.max(0, 4 - (seen.get(key) ?? 0));
    if (left === 0 || calculateShanten(trial, meldCount, ghost) >= 1) continue;
    const seenAfter = new Map(seen).set(key, (seen.get(key) ?? 0) + 1);
    let best = 0;
    const tried = new Set<string>();
    for (let j = 0; j < trial.length; j++) {
      const dropKey = tileKey(trial[j]);
      if (tried.has(dropKey)) continue;
      tried.add(dropKey);
      const tenpai = trial.filter((_, i) => i !== j);
      if (calculateShanten(tenpai, meldCount, ghost) !== 0) continue;
      best = Math.max(
        best,
        countWaitEaseForHand(
          tenpai,
          revealedSets,
          meldCount,
          0,
          seenAfter,
          discardSeen,
          ghost,
          waitEaseWeight
        )
      );
    }
    total += left * best;
  }
  return total;
}

function tileKey(t: Tile): string {
  return `${t.type}-${t.value}`;
}

function scoreDanger(tile: Tile, visibleDiscards: Tile[] | undefined, params: P1Params): number {
  const seen = new Set((visibleDiscards ?? []).map(tileKey));
  if (seen.has(tileKey(tile))) return 0;
  if (tile.type === TileType.FENG || tile.type === TileType.JIAN) return params.dangerHonor;
  if (tile.value === 1 || tile.value === 9) return params.dangerSuit;
  return params.dangerMiddle;
}

function countDiscardSeen(visibleDiscards?: Tile[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of visibleDiscards ?? []) {
    const k = tileKey(t);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

/**
 * 基于本仓 P1 自对弈 2,552 次听牌期真实弃牌按单张未现牌校准的被打出相对倍率：
 * 幺九(1.35) ≈ 风(1.30) ≈ 箭(1.28) > 2/8(1.06) > 3/7(0.80) ≈ 4/5/6(0.78)。
 */
function tileKindWaitEase(tile: Tile): number {
  if (tile.type === TileType.FENG) return 1.3;
  if (tile.type === TileType.JIAN) return 1.28;
  if (tile.value === 1 || tile.value === 9) return 1.35;
  if (tile.value === 2 || tile.value === 8) return 1.06;
  if (tile.value === 3 || tile.value === 7) return 0.8;
  return 0.78;
}

/** 牌河已现熟张更容易再被对手当作安全牌打出（阻尼后防与牌种因子双重计数） */
function discardSeenWaitEase(publicDiscardCount: number): number {
  if (publicDiscardCount <= 0) return 0.85;
  if (publicDiscardCount === 1) return 1.15;
  if (publicDiscardCount === 2) return 1.25;
  return 1.45;
}

/** 只读复用权威 WinConditions.calculateScore 评估听牌残手的最高单胡番分与期望得分（用于选牌与鸣牌择优） */
export function evaluateTenpaiAuthoritativeEV(
  rest: Tile[],
  revealedSets: TileSet[],
  meldCount: number,
  seen: Map<string, number>,
  ghost: GhostIdentity | null
): { maxScore: number; evScore: number } {
  let maxScore = 0;
  let evScore = 0;
  const trial = [...rest, ALL_KINDS[0]];
  const probe = new Player(0, 'tenpai-ev', PlayerType.AI);
  probe.revealedSets = revealedSets;
  for (const drawn of ALL_KINDS) {
    trial[rest.length] = drawn;
    if (calculateShanten(trial, meldCount, ghost) < 0) {
      const left = Math.max(0, 4 - (seen.get(tileKey(drawn)) ?? 0));
      if (left <= 0) continue;
      probe.handTiles = trial;
      const winScore = Math.max(
        2,
        WinConditions.calculateScore(probe, { isDrawn: false }, { ghost }).score
      );
      if (winScore > maxScore) maxScore = winScore;
      evScore += left * Math.pow(winScore / 2, 0.75);
    }
  }
  return { maxScore, evScore };
}

/** 听牌（base=0）或 1 向听（base=1）的易胡度与权威番分加权有效牌分：听牌期直接只读复用权威 WinConditions.calculateScore */
export function countWaitEaseForHand(
  rest: Tile[],
  revealedSets: TileSet[],
  meldCount: number,
  base: number,
  seen: Map<string, number>,
  discardSeen: Map<string, number>,
  ghost: GhostIdentity | null,
  waitEaseWeight: number,
  discardDanger = 0
): number {
  let total = 0;
  const trial = [...rest, ALL_KINDS[0]];
  let probe: Player | null = null;
  if (base === 0) {
    probe = new Player(0, 'ev-probe', PlayerType.AI);
    probe.revealedSets = revealedSets;
  }
  for (const drawn of ALL_KINDS) {
    trial[rest.length] = drawn;
    if (calculateShanten(trial, meldCount, ghost) < base) {
      const key = tileKey(drawn);
      const left = Math.max(0, 4 - (seen.get(key) ?? 0));
      if (left <= 0) continue;
      // 自摸占总和牌得分约 50%（自摸率 ~27% × 3倍），因此易胡度按 50% 自摸等权 + 50% 点炮易胡倍率加权
      const rawEase = 0.5 + 0.5 * tileKindWaitEase(drawn) * discardSeenWaitEase(discardSeen.get(key) ?? 0);
      const blend = base === 0 ? (waitEaseWeight >= 2 ? 0.85 : 0.5) : 0.2;
      let scoreMul = 1;
      if (base === 0 && probe !== null) {
        probe.handTiles = trial;
        const winScore = Math.max(
          2,
          WinConditions.calculateScore(probe, { isDrawn: false }, { ghost }).score
        );
        // waitEaseWeight=1 温和加权兼顾胡牌速度；waitEaseWeight=2 按真实分值线性期望
        scoreMul = waitEaseWeight >= 2 ? winScore / 2 : Math.pow(winScore / 2, 0.75);
      }
      total += left * (1 - blend + blend * rawEase) * scoreMul;
    }
  }
  // 听牌选张避免为微小易胡度差而切出生张危险中张点炮
  if (base === 0 && total > 0 && discardDanger > 0) {
    total = Math.max(0.01, total - 0.3 * discardDanger);
  }
  return total;
}

/**
 * 中前盘手牌形状与改良质量分（越高越值得保留）：
 * 严格分层标尺，避免孤张联络压过对子/搭子：
 * - 孤立字牌(~1) < 孤立幺九(~3.5) < 孤立2/8(~5) < 孤立3~7(~6.5)
 * - 边张(+11) < 嵌张(+14) < 对子(+20) < 两面(+24) < 刻子(+45)
 * - 复合延展邻张（手内已有相邻张）额外加分保护 3455/3456 等好形；
 * - 温和奖励缺一门(+3) / 单花色(+7)，仅在近乎同形时引导向高番收敛而不损速度。
 */
export function scoreHandShapeQuality(
  rest: Tile[],
  revealedSets: TileSet[],
  seen: Map<string, number>
): number {
  let score = 0;
  const rem = (type: TileType, value: number): number => Math.max(0, 4 - (seen.get(`${type}-${value}`) ?? 0));

  const suitCounts: Record<string, number[]> = {
    [TileType.WAN]: new Array(10).fill(0),
    [TileType.TIAO]: new Array(10).fill(0),
    [TileType.TONG]: new Array(10).fill(0),
  };
  const presentSuits = new Set<TileType>();
  for (const s of revealedSets) {
    for (const t of s.tiles) {
      if (t.type === TileType.WAN || t.type === TileType.TIAO || t.type === TileType.TONG) {
        presentSuits.add(t.type);
      }
    }
  }
  for (const t of rest) {
    const counts = suitCounts[t.type];
    if (!counts) continue;
    presentSuits.add(t.type);
    counts[t.value] += 1;
  }

  for (const t of rest) {
    if (t.type === TileType.FENG || t.type === TileType.JIAN) {
      score += 0.25 * rem(t.type, t.value);
      continue;
    }
    const counts = suitCounts[t.type];
    if (!counts) continue;
    // 未现活牌改良潜质（缩放至 0~6.5，绝不压过对子/搭子）+ 手内相邻张复合好形保护
    let conn = 0.25 * rem(t.type, t.value);
    if (t.value > 1) conn += 0.5 * rem(t.type, t.value - 1) + 2.5 * counts[t.value - 1];
    if (t.value < 9) conn += 0.5 * rem(t.type, t.value + 1) + 2.5 * counts[t.value + 1];
    if (t.value > 2) conn += 0.25 * rem(t.type, t.value - 2) + 1.0 * counts[t.value - 2];
    if (t.value < 8) conn += 0.25 * rem(t.type, t.value + 2) + 1.0 * counts[t.value + 2];
    if (t.value >= 3 && t.value <= 7) conn += 0.5;
    else if (t.value === 2 || t.value === 8) conn += 0.25;
    score += conn;
  }

  // 字牌对子/刻子奖励（远高于单张孤立中张，防止拆字牌对子）
  const honorCounts = new Map<string, number>();
  for (const t of rest) {
    if (t.type === TileType.FENG || t.type === TileType.JIAN) {
      const k = tileKey(t);
      honorCounts.set(k, (honorCounts.get(k) ?? 0) + 1);
    }
  }
  for (const cnt of honorCounts.values()) {
    if (cnt >= 3) score += 45;
    else if (cnt === 2) score += 20;
  }

  // 数牌两面/嵌张/边张/对子/刻子质量
  for (const counts of Object.values(suitCounts)) {
    for (let v = 1; v <= 9; v++) {
      if (counts[v] >= 3) score += 45;
      else if (counts[v] === 2) score += 20;
      if (v <= 8 && counts[v] > 0 && counts[v + 1] > 0) {
        score += v >= 2 && v <= 7 ? 24 : 11;
      }
      if (v <= 7 && counts[v] > 0 && counts[v + 2] > 0) {
        score += 14;
      }
    }
  }

  if (presentSuits.size === 1) score += 7;
  else if (presentSuits.size === 2) score += 3;
  return score;
}

/** 未见牌数：全部牌种 Σ max(0, 4 − 已见)，至少为 1 */
function countUnseenTiles(seen: Map<string, number>): number {
  let total = 0;
  for (const t of ALL_KINDS) total += Math.max(0, 4 - (seen.get(tileKey(t)) ?? 0));
  return Math.max(1, total);
}

/** 听期望按剩余巡数折成命中期望；有效听张为 0 时为 0 */
function scaleWaitByTurns(waitEase: number, liveWait: number, tilesLeft: number, unseen: number): number {
  if (liveWait <= 0) return 0;
  const turns = Math.max(1, Math.floor(tilesLeft / 4));
  const hit = 1 - Math.pow(1 - Math.min(liveWait, unseen) / unseen, turns);
  return hit * (waitEase / liveWait);
}

/** 非防守时的排序用有效牌：有折算分用折算分，否则有易胡度分用易胡度分；有好形分则再加权重 × 平均听牌张数 */
function attackUkeire(c: DiscardCandidateScore, params: P1Params): number {
  const base =
    c.waitTurnScore !== undefined ? c.waitTurnScore : c.waitEaseScore !== undefined ? c.waitEaseScore : c.ukeire;
  if (c.shapeScore === undefined || c.ukeire === 0) return base;
  return base + params.shapeLookahead * (c.shapeScore / c.ukeire);
}

/** 听期望接近：绝对差 ≤ 1 或相对差 ≤ 0.1；双方为 0 视为接近。始终用未折算听期望。 */
function waitEaseClose(a: number, b: number): boolean {
  const delta = Math.abs(a - b);
  if (delta <= 1) return true;
  const scale = Math.max(Math.abs(a), Math.abs(b));
  return scale === 0 || delta / scale <= 0.1;
}

/**
 * 候选排序：硬防守（defenseDangerWeight=0）时危险度第一；软防守（>0）时先保向听，同向听按 ukeire - danger*w 折算；
 * 否则向听 →（tenpaiNearSafe 且双方听牌、听期望接近则先比危险度）→（oneShantenWaitLookahead 且双方 1 向听、有效牌差 ≤ 1 则先比前瞻听口）→ 综合进攻分（有效牌 / 易胡度 + 好形权重折算）→ 差距在容差内则危险度（earlyShapeTiebreak=2 在 2~3 向听时先比联络）→ 综合进攻分 → 联络/旧权重 → 下标。
 * ponytail: 容差比较不满足传递性，排序结果依赖输入顺序但仍确定；需要严格全序时改为按有效牌分桶。
 */
export function compareDiscardCandidates(
  a: DiscardCandidateScore,
  b: DiscardCandidateScore,
  defense: boolean,
  params: P1Params,
  midGameFold = false
): number {
  if (midGameFold && a.oppDanger !== undefined && b.oppDanger !== undefined) {
    if (Math.abs(a.oppDanger - b.oppDanger) > 1e-9) return a.oppDanger - b.oppDanger;
    if (a.shantenAfter !== b.shantenAfter) return a.shantenAfter - b.shantenAfter;
    if (a.ukeire !== b.ukeire) return b.ukeire - a.ukeire;
    return a.index - b.index;
  }
  if (defense && params.defenseDangerWeight === 0 && a.danger !== b.danger) return a.danger - b.danger;
  if (a.shantenAfter !== b.shantenAfter) return a.shantenAfter - b.shantenAfter;
  if (
    !defense &&
    !midGameFold &&
    params.tenpaiNearSafe &&
    a.shantenAfter === 0 &&
    b.shantenAfter === 0 &&
    a.waitEaseScore !== undefined &&
    b.waitEaseScore !== undefined &&
    waitEaseClose(a.waitEaseScore, b.waitEaseScore) &&
    a.danger !== b.danger
  ) {
    return a.danger - b.danger;
  }
  if (
    !defense &&
    params.oneShantenWaitLookahead &&
    a.shantenAfter === 1 &&
    b.shantenAfter === 1 &&
    Math.abs(a.ukeire - b.ukeire) <= 1 &&
    a.waitLookaheadScore !== undefined &&
    b.waitLookaheadScore !== undefined &&
    a.waitLookaheadScore !== b.waitLookaheadScore
  ) {
    return b.waitLookaheadScore - a.waitLookaheadScore;
  }
  const ua = defense ? a.ukeire : attackUkeire(a, params);
  const ub = defense ? b.ukeire : attackUkeire(b, params);
  if (defense && params.defenseDangerWeight > 0) {
    const scoreA = a.ukeire - a.danger * params.defenseDangerWeight;
    const scoreB = b.ukeire - b.danger * params.defenseDangerWeight;
    if (scoreA !== scoreB) return scoreB - scoreA;
  } else if (Math.abs(ua - ub) > params.ukeireTolerance) {
    return ub - ua;
  }
  if (!defense && params.earlyShapeTiebreak >= 2 && a.shantenAfter >= 2) {
    const qa = a.shapeQuality ?? 0;
    const qb = b.shapeQuality ?? 0;
    if (qa !== qb) return qb - qa;
  }
  if (a.danger !== b.danger) return a.danger - b.danger;
  if (ua !== ub) return ub - ua;
  if (params.earlyShapeTiebreak >= 1) {
    const qa = a.shapeQuality ?? 0;
    const qb = b.shapeQuality ?? 0;
    if (qa !== qb) return qb - qa;
  }
  if (a.legacyValue !== b.legacyValue) return a.legacyValue - b.legacyValue;
  return a.index - b.index;
}

export function scoreDiscardCandidates(
  ctx: DiscardRankContext,
  legacyValueAt: (index: number, tile: Tile) => number = () => 0
): DiscardCandidateScore[] {
  const params = ctx.params ?? DEFAULT_P1_PARAMS;
  const { handTiles, revealedSets } = ctx;
  const ghost = ctx.ghost ?? null;
  const seen = countSeen(ctx);
  const discardSeen =
    params.waitEaseWeight > 0 || params.oneShantenWaitLookahead > 0
      ? countDiscardSeen(ctx.visibleDiscards)
      : null;
  const useOppModel =
    params.opponentDefenseModel > 0 &&
    Array.isArray(ctx.opponentSnapshots) &&
    ctx.opponentSnapshots.length > 0;
  const tilesLeft = ctx.tilesLeft ?? 50;
  const unseen = countUnseenTiles(seen);
  const oppThreat = useOppModel
    ? assessOpponentThreat(ctx.opponentSnapshots!, tilesLeft)
    : undefined;
  const meldCount = revealedSets.length;
  const byKind = new Map<
    string,
    {
      shantenAfter: number;
      ukeire: number;
      danger: number;
      shapeScore?: number;
      waitEaseScore?: number;
      waitTurnScore?: number;
      waitLookaheadScore?: number;
      shapeQuality?: number;
      oppDanger?: number;
    }
  >();
  const scores: DiscardCandidateScore[] = handTiles.map((tile, index) => {
    let cached = byKind.get(tileKey(tile));
    if (!cached) {
      const rest = handTiles.filter((_, i) => i !== index);
      const shantenAfter = calculateShanten(rest, meldCount, ghost);
      const ukeire = countUkeireForHand(rest, meldCount, shantenAfter, seen, ghost);
      const discardDanger = useOppModel
        ? scoreDiscreteOpponentDanger(
            tile,
            ctx.opponentSnapshots!,
            ctx.visibleDiscards,
            tilesLeft,
            params.dangerHonor,
            params.dangerSuit,
            params.dangerMiddle
          )
        : scoreDanger(tile, ctx.visibleDiscards, params);
      const waitEaseScore =
        params.waitEaseWeight > 0 &&
        discardSeen !== null &&
        (shantenAfter === 0 || (params.waitEaseWeight >= 2 && shantenAfter === 1))
          ? countWaitEaseForHand(
              rest,
              revealedSets,
              meldCount,
              shantenAfter,
              seen,
              discardSeen,
              ghost,
              params.waitEaseWeight,
              discardDanger
            )
          : undefined;
      cached = {
        shantenAfter,
        ukeire,
        danger: discardDanger,
        shapeScore:
          params.shapeLookahead > 0 && shantenAfter === 1
            ? shapeScoreForHand(rest, meldCount, seen, ghost)
            : undefined,
        waitEaseScore,
        waitTurnScore:
          params.waitTurnsScale > 0 && shantenAfter === 0 && waitEaseScore !== undefined
            ? scaleWaitByTurns(waitEaseScore, ukeire, tilesLeft, unseen)
            : undefined,
        waitLookaheadScore:
          params.oneShantenWaitLookahead > 0 && shantenAfter === 1 && discardSeen !== null
            ? waitLookaheadScoreForHand(
                rest,
                revealedSets,
                meldCount,
                seen,
                discardSeen,
                ghost,
                params.waitEaseWeight
              )
            : undefined,
        shapeQuality:
          params.earlyShapeTiebreak > 0 ? scoreHandShapeQuality(rest, revealedSets, seen) : undefined,
        oppDanger: useOppModel
          ? scoreOpponentDanger(tile, ctx.opponentSnapshots!, seen, tilesLeft, oppThreat)
          : undefined,
      };
      byKind.set(tileKey(tile), cached);
    }
    const {
      shantenAfter,
      ukeire,
      danger,
      shapeScore,
      waitEaseScore,
      waitTurnScore,
      waitLookaheadScore,
      shapeQuality,
      oppDanger,
    } = cached;
    return {
      index,
      tile,
      shantenAfter,
      ukeire,
      danger,
      legacyValue: legacyValueAt(index, tile),
      shapeScore,
      waitEaseScore,
      waitTurnScore,
      waitLookaheadScore,
      shapeQuality,
      oppDanger,
    };
  });

  let midGameFold = false;
  if (useOppModel && oppThreat && params.opponentDefenseModel >= 2 && scores.length > 0) {
    let minSh = Infinity;
    let bestUkAtMin = 0;
    let bestAtMin: DiscardCandidateScore = scores[0];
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
      params.opponentDefenseModel,
      minSh,
      bestUkAtMin,
      oppThreat,
      tilesLeft,
      hasFullGenbutsu,
      bestAtMin.danger > 0.5
    );
  }

  scores.sort((a, b) =>
    compareDiscardCandidates(a, b, Boolean(ctx.defense), params, midGameFold)
  );
  return scores;
}

function discardKeepsTing(
  ctx: DiscardRankContext,
  dropIndex: number,
  ghost: GhostIdentity
): boolean {
  const probe = cloneProbe(ctx.handTiles, ctx.revealedSets, dropIndex);
  return RuleEngine.isTing(probe, ghost);
}

/**
 * 在已按策略排好的候选里落实鬼牌规则：
 * 有非鬼时不打鬼；鬼局里优先选打出后仍听的张。
 */
export function chooseDiscardIndexRespectingGhost(
  ctx: DiscardRankContext,
  orderedBestFirst: number[]
): number {
  if (orderedBestFirst.length === 0) return -1;
  const ghost = ctx.ghost ?? null;
  if (!ghost) return orderedBestFirst[0];

  const nonGhost = orderedBestFirst.filter((index) => {
    const tile = ctx.handTiles[index];
    return Boolean(tile) && !isGhostTile(tile, ghost);
  });
  const pool = nonGhost.length > 0 ? nonGhost : orderedBestFirst;
  const tingByKind = new Map<string, boolean>();
  const ting = pool.find((index) => {
    const key = tileKey(ctx.handTiles[index]);
    if (!tingByKind.has(key)) tingByKind.set(key, discardKeepsTing(ctx, index, ghost));
    return tingByKind.get(key);
  });
  return ting ?? pool[0];
}

export function pickDiscardIndex(
  ctx: DiscardRankContext,
  legacyValueAt?: (index: number, tile: Tile) => number
): number {
  if (ctx.handTiles.length === 0) return -1;
  const ordered = scoreDiscardCandidates(ctx, legacyValueAt).map((s) => s.index);
  return chooseDiscardIndexRespectingGhost(ctx, ordered);
}
