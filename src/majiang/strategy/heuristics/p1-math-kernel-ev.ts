/**
 * P1 期望值选牌。公式移植自 ququdu/mahjong-math-kernel（MIT）：
 * https://github.com/ququdu/mahjong-math-kernel
 * 本文件只实现广东推倒和的简化逐巡模型，不依赖界面，不改核心规则层。
 */
import { Tile, TileType } from '../../core/tile';
import { calculateShanten } from '../../core/shanten';
import {
  DiscardRankContext,
  chooseDiscardIndexRespectingGhost,
  countUkeireForHand,
} from './discard-ranker';

export interface MathKernelEvContext extends DiscardRankContext {
  /** 牌墙剩余张数；调用方保证已知 */
  tilesLeft: number;
}

export interface MathKernelEvScore {
  index: number;
  tile: Tile;
  shantenAfter: number;
  ukeire: number;
  danger: number;
  winProb: number;
  dealProb: number;
  ev: number;
}

const WIN_POINTS = 4;
const DEAL_POINTS = 4;
/** 本仓实测听牌后待牌多在 4~5 张；沿用开源库的 10 会把未听牌估得比听牌更容易胡。 */
const ASSUMED_TENPAI_WAITS = 5;
const TENPAI_BASE = 0.10;
const TENPAI_GROWTH = 0.05;
const TENPAI_CAP = 0.85;
const LEFT_DISCOUNT: Record<number, number> = { 1: 0.55, 2: 0.80, 3: 0.95, 4: 1 };

const ALL_KINDS: Array<[TileType, number]> = [
  ...[TileType.WAN, TileType.TIAO, TileType.TONG].flatMap((type) =>
    Array.from({ length: 9 }, (_, i) => [type, i + 1] as [TileType, number])
  ),
  ...Array.from({ length: 4 }, (_, i) => [TileType.FENG, i + 1] as [TileType, number]),
  ...Array.from({ length: 3 }, (_, i) => [TileType.JIAN, i + 1] as [TileType, number]),
];

function tileKey(t: Tile): string {
  return `${t.type}-${t.value}`;
}

function isHonor(tile: Tile): boolean {
  return tile.type === TileType.FENG || tile.type === TileType.JIAN;
}

function addSeen(seen: Map<string, number>, tiles: Tile[] | undefined): void {
  for (const t of tiles ?? []) seen.set(tileKey(t), (seen.get(tileKey(t)) ?? 0) + 1);
}

/** 已见：自己手牌、自己副露、全场弃牌、对手副露。打出前的 14 张都算已见，与现版有效牌扣减一致。 */
export function countSeenIncludingHand(ctx: DiscardRankContext): Map<string, number> {
  const seen = new Map<string, number>();
  addSeen(seen, ctx.handTiles);
  addSeen(seen, ctx.revealedSets.flatMap((s) => s.tiles));
  addSeen(seen, ctx.visibleDiscards);
  addSeen(seen, ctx.visibleMelds);
  return seen;
}

export function unseenTileCount(seen: Map<string, number>): number {
  let total = 0;
  for (const [type, value] of ALL_KINDS) {
    total += Math.max(0, 4 - (seen.get(`${type}-${value}`) ?? 0));
  }
  return total;
}

export function turnFromDiscards(visibleDiscards?: Tile[]): number {
  return Math.floor((visibleDiscards?.length ?? 0) / 4) + 1;
}

function tableSeenCount(tile: Tile, ctx: DiscardRankContext): number {
  const key = tileKey(tile);
  const table = [
    ...ctx.revealedSets.flatMap((s) => s.tiles),
    ...(ctx.visibleDiscards ?? []),
    ...(ctx.visibleMelds ?? []),
  ];
  return table.filter((t) => tileKey(t) === key).length;
}

function baseDanger(tile: Tile): number {
  if (isHonor(tile)) return 0.20;
  if (tile.value === 1 || tile.value === 9) return 0.22;
  if (tile.value === 2 || tile.value === 8) return 0.34;
  if (tile.value === 3 || tile.value === 7) return 0.44;
  return 0.55;
}

export function mathKernelDanger(tile: Tile, ctx: DiscardRankContext, turn: number): number {
  const seen = countSeenIncludingHand(ctx);
  const left = Math.max(0, 4 - (seen.get(tileKey(tile)) ?? 0));
  if (left <= 0) return 0;
  let danger = baseDanger(tile) * (LEFT_DISCOUNT[left] ?? 1);
  if (isHonor(tile)) danger *= Math.pow(0.75, tableSeenCount(tile, ctx));
  if (turn > 6) danger *= 1 + 0.10 * (turn - 6);
  return Math.min(1, Math.max(0, danger));
}

export function opponentTenpaiRate(turn: number): number {
  return Math.min(TENPAI_CAP, TENPAI_BASE + TENPAI_GROWTH * Math.max(0, turn - 1));
}

export function dealInProbability(danger: number, turn: number): number {
  const one = danger * opponentTenpaiRate(turn);
  return 1 - Math.pow(1 - one, 3);
}

export function winProbability(
  shantenAfter: number,
  ukeire: number,
  tilesLeft: number,
  unseen: number
): number {
  if (shantenAfter < 0) return 1;
  if (ukeire <= 0) return 0;
  const rounds = Math.max(3, Math.floor(tilesLeft / 4));
  const levels = shantenAfter <= 0
    ? [ukeire]
    : [...Array(shantenAfter).fill(ukeire), ASSUMED_TENPAI_WAITS];
  const denom = unseen > 0 ? unseen : 1;
  const n = levels.length;
  let state = Array(n).fill(0);
  state[0] = 1;
  for (let r = 1; r <= rounds; r++) {
    const remaining = tilesLeft - (r - 1) * 4;
    if (remaining <= 0) continue;
    const next = Array(n).fill(0);
    for (let lv = 0; lv < n; lv++) {
      const pHere = state[lv];
      if (pHere <= 0) continue;
      const k = levels[lv];
      if (k <= 0) {
        next[lv] += pHere;
        continue;
      }
      const pHit = Math.min(1, k / denom);
      if (lv === n - 1) {
        next[lv] += pHere * (1 - pHit);
      } else {
        next[lv] += pHere * (1 - pHit);
        next[lv + 1] += pHere * pHit;
      }
    }
    state = next;
  }
  // 累积和与 1−剩余未胡质量 数学等价；后者与闭合式 1−(1−p)^n 浮点一致
  const stillUnwon = state.reduce((sum, p) => sum + p, 0);
  return Math.min(1, Math.max(0, 1 - stillUnwon));
}

export function expectedValue(winProb: number, dealProb: number): number {
  return winProb * WIN_POINTS - dealProb * DEAL_POINTS;
}

export function compareMathKernelEvCandidates(a: MathKernelEvScore, b: MathKernelEvScore): number {
  // 完整期望值允许拆向听，对阵现版 P1 时胜率会崩溃。先保向听和有效牌，接近时再用期望值。
  if (a.shantenAfter !== b.shantenAfter) return a.shantenAfter - b.shantenAfter;
  if (a.ukeire !== b.ukeire) return b.ukeire - a.ukeire;
  if (a.ev !== b.ev) return b.ev - a.ev;
  return a.index - b.index;
}

export function scoreMathKernelEvCandidates(ctx: MathKernelEvContext): MathKernelEvScore[] {
  const ghost = ctx.ghost ?? null;
  const seen = countSeenIncludingHand(ctx);
  const unseen = unseenTileCount(seen);
  const turn = turnFromDiscards(ctx.visibleDiscards);
  const meldCount = ctx.revealedSets.length;
  const byKind = new Map<string, { shantenAfter: number; ukeire: number }>();
  const scores = ctx.handTiles.map((tile, index) => {
    const key = tileKey(tile);
    let cached = byKind.get(key);
    if (!cached) {
      const rest = ctx.handTiles.filter((_, i) => i !== index);
      const shantenAfter = calculateShanten(rest, meldCount, ghost);
      cached = {
        shantenAfter,
        ukeire: countUkeireForHand(rest, meldCount, shantenAfter, seen, ghost),
      };
      byKind.set(key, cached);
    }
    const danger = mathKernelDanger(tile, ctx, turn);
    const winProb = winProbability(cached.shantenAfter, cached.ukeire, ctx.tilesLeft, unseen);
    const dealProb = dealInProbability(danger, turn);
    return {
      index,
      tile,
      shantenAfter: cached.shantenAfter,
      ukeire: cached.ukeire,
      danger,
      winProb,
      dealProb,
      ev: expectedValue(winProb, dealProb),
    };
  });
  const params = ctx.params ?? undefined;
  const hardDefense = Boolean(ctx.defense) && (params?.defenseDangerWeight ?? 0) === 0;
  scores.sort((a, b) => {
    if (hardDefense && a.danger !== b.danger) return a.danger - b.danger;
    return compareMathKernelEvCandidates(a, b);
  });
  return scores;
}

export function pickDiscardIndexByMathKernelEv(ctx: MathKernelEvContext): number {
  if (ctx.handTiles.length === 0) return -1;
  const ordered = scoreMathKernelEvCandidates(ctx).map((s) => s.index);
  return chooseDiscardIndexRespectingGhost(ctx, ordered);
}
