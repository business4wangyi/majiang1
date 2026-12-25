import { Player, PlayerType } from '../../core/player';
import { Tile, TileType } from '../../core/tile';
import { TileSet } from '../../core/rule-types';
import { RuleEngine } from '../../core/rule-engine';
import { calculateShanten } from '../../core/shanten';
import { GhostIdentity, isGhostTile } from '../../core/ghost';
import { DEFAULT_P1_PARAMS, P1Params } from './p1-params';

export interface DiscardRankContext {
  handTiles: Tile[];
  revealedSets: TileSet[];
  visibleDiscards?: Tile[];
  /** 其他对手已亮出的副露明牌（只计入已见牌扣减，不作为熟张弃牌） */
  visibleMelds?: Tile[];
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

/** 非防守时的排序用有效牌：有好形分则为 有效牌 + 权重 × 平均听牌张数，否则就是有效牌 */
function attackUkeire(c: DiscardCandidateScore, params: P1Params): number {
  if (c.shapeScore === undefined || c.ukeire === 0) return c.ukeire;
  return c.ukeire + params.shapeLookahead * (c.shapeScore / c.ukeire);
}

/**
 * 候选排序：硬防守（defenseDangerWeight=0）时危险度第一；软防守（>0）时先保向听，同向听按 ukeire - danger*w 折算；
 * 否则向听 → 综合进攻分（有效牌 + 好形权重折算，双方都有好形分时）→ 差距在容差内则危险度 → 综合进攻分 → 旧权重 → 下标。
 * ponytail: 容差比较不满足传递性，排序结果依赖输入顺序但仍确定；需要严格全序时改为按有效牌分桶。
 */
export function compareDiscardCandidates(
  a: DiscardCandidateScore,
  b: DiscardCandidateScore,
  defense: boolean,
  params: P1Params
): number {
  if (defense && params.defenseDangerWeight === 0 && a.danger !== b.danger) return a.danger - b.danger;
  if (a.shantenAfter !== b.shantenAfter) return a.shantenAfter - b.shantenAfter;
  const ua = defense ? a.ukeire : attackUkeire(a, params);
  const ub = defense ? b.ukeire : attackUkeire(b, params);
  if (defense && params.defenseDangerWeight > 0) {
    const scoreA = a.ukeire - a.danger * params.defenseDangerWeight;
    const scoreB = b.ukeire - b.danger * params.defenseDangerWeight;
    if (scoreA !== scoreB) return scoreB - scoreA;
  } else if (Math.abs(ua - ub) > params.ukeireTolerance) {
    return ub - ua;
  }
  if (a.danger !== b.danger) return a.danger - b.danger;
  if (ua !== ub) return ub - ua;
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
  const meldCount = revealedSets.length;
  const byKind = new Map<string, { shantenAfter: number; ukeire: number; shapeScore?: number }>();
  const scores: DiscardCandidateScore[] = handTiles.map((tile, index) => {
    let cached = byKind.get(tileKey(tile));
    if (!cached) {
      const rest = handTiles.filter((_, i) => i !== index);
      const shantenAfter = calculateShanten(rest, meldCount, ghost);
      cached = {
        shantenAfter,
        ukeire: countUkeireForHand(rest, meldCount, shantenAfter, seen, ghost),
        shapeScore:
          params.shapeLookahead > 0 && shantenAfter === 1
            ? shapeScoreForHand(rest, meldCount, seen, ghost)
            : undefined,
      };
      byKind.set(tileKey(tile), cached);
    }
    const { shantenAfter, ukeire, shapeScore } = cached;
    return {
      index,
      tile,
      shantenAfter,
      ukeire,
      danger: scoreDanger(tile, ctx.visibleDiscards, params),
      legacyValue: legacyValueAt(index, tile),
      shapeScore
    };
  });

  scores.sort((a, b) => compareDiscardCandidates(a, b, Boolean(ctx.defense), params));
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
