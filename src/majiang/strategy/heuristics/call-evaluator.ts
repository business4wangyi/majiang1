import { Tile } from '../../core/tile';
import { TileSet } from '../../core/rule-types';
import { RuleEngine } from '../../core/rule-engine';
import { GhostIdentity } from '../../core/ghost';
import { calculateShanten } from '../../core/shanten';
import { countUkeireForHand } from './discard-ranker';

type Ghost = GhostIdentity | null;

const sameKind = (a: Tile, b: Tile): boolean => a.type === b.type && a.value === b.value;
const tileKey = (t: Tile): string => `${t.type}-${t.value}`;

function buildSeen(hand: Tile[], sets: TileSet[], tile: Tile, visibleTiles?: Tile[]): Map<string, number> {
  const seen = new Map<string, number>();
  const all = [
    ...hand,
    ...sets.flatMap((s) => s.tiles),
    tile,
    ...(visibleTiles ?? []),
  ];
  for (const t of all) seen.set(tileKey(t), (seen.get(tileKey(t)) ?? 0) + 1);
  return seen;
}

/** 鸣牌后还要打一张：返回打出后的最小向听，以及该最小向听下的最大有效牌数 */
function bestAfterDiscard(
  hand: Tile[],
  meldCount: number,
  ghost: Ghost,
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
  return { shanten: bestShanten, ukeire: bestUkeire };
}

/** 碰：碰后打一张的最优向听严格小于当前，且剩余有效牌 > 0 才碰 */
export function shouldPeng(
  hand: Tile[],
  sets: TileSet[],
  tile: Tile,
  ghost: Ghost,
  visibleTiles?: Tile[]
): boolean {
  const used = hand.filter((t) => sameKind(t, tile)).slice(0, 2);
  if (used.length < 2) return false;
  const rest = hand.filter((t) => !used.includes(t));
  const seen = buildSeen(hand, sets, tile, visibleTiles);
  const after = bestAfterDiscard(rest, sets.length + 1, ghost, seen);
  return after.shanten < calculateShanten(hand, sets.length, ghost) && after.ukeire > 0;
}

/** 吃：返回降向听最多、同向听下有效牌最多的组合下标（要求有效牌 > 0）；都不满足返回 -1 */
export function bestChiIndex(
  hand: Tile[],
  sets: TileSet[],
  tile: Tile,
  ghost: Ghost,
  visibleTiles?: Tile[]
): number {
  const baseShanten = calculateShanten(hand, sets.length, ghost);
  const seen = buildSeen(hand, sets, tile, visibleTiles);
  let bestShanten = baseShanten;
  let bestUkeire = 0;
  let bestIndex = -1;
  RuleEngine.findChiCombinations(hand, tile).forEach((combo, index) => {
    const rest = hand.filter((t) => !combo.includes(t));
    const after = bestAfterDiscard(rest, sets.length + 1, ghost, seen);
    if (after.shanten >= baseShanten || after.ukeire <= 0) return;
    if (after.shanten < bestShanten || (after.shanten === bestShanten && after.ukeire > bestUkeire)) {
      bestShanten = after.shanten;
      bestUkeire = after.ukeire;
      bestIndex = index;
    }
  });
  return bestIndex;
}

/** 杠（明 / 暗 / 补）：杠后（不含补摸）向听不升才杠 */
export function shouldGang(hand: Tile[], sets: TileSet[], tile: Tile, ghost: Ghost): boolean {
  const cur = calculateShanten(hand, sets.length, ghost);
  const inHand = hand.filter((t) => sameKind(t, tile));
  const isBu = sets.some((s) => s.type === 'PENG' && sameKind(s.tiles[0], tile));
  if (isBu) {
    // 手中无第四张不成补杠形（防御分支，core 不会产出），保持原「AI 一律杠」
    if (!inHand[0]) return true;
    return calculateShanten(hand.filter((t) => t !== inHand[0]), sets.length, ghost) <= cur;
  }
  // 非明/暗/补杠形（如 core 返回的抢杠 QIANG：抢家手中不足三张）保持原「AI 一律杠」，勿改 false
  if (inHand.length < 3) return true;
  return calculateShanten(hand.filter((t) => !inHand.includes(t)), sets.length + 1, ghost) <= cur;
}
