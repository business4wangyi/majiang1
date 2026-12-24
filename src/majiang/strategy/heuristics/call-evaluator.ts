import { Tile } from '../../core/tile';
import { TileSet } from '../../core/rule-types';
import { RuleEngine } from '../../core/rule-engine';
import { GhostIdentity } from '../../core/ghost';
import { calculateShanten } from '../../core/shanten';

type Ghost = GhostIdentity | null;

const sameKind = (a: Tile, b: Tile): boolean => a.type === b.type && a.value === b.value;

/** 鸣牌后还要打一张：取打出后的最小向听 */
function bestAfterDiscard(hand: Tile[], meldCount: number, ghost: Ghost): number {
  let best = Infinity;
  for (let i = 0; i < hand.length; i++) {
    best = Math.min(best, calculateShanten(hand.filter((_, j) => j !== i), meldCount, ghost));
  }
  return best;
}

/** 碰：碰后打一张的最优向听严格小于当前才碰 */
export function shouldPeng(hand: Tile[], sets: TileSet[], tile: Tile, ghost: Ghost): boolean {
  const used = hand.filter((t) => sameKind(t, tile)).slice(0, 2);
  if (used.length < 2) return false;
  const rest = hand.filter((t) => !used.includes(t));
  return bestAfterDiscard(rest, sets.length + 1, ghost) < calculateShanten(hand, sets.length, ghost);
}

/** 吃：返回降向听最多的组合下标（与 RuleEngine.findChiCombinations 同序）；都不降返回 -1 */
export function bestChiIndex(hand: Tile[], sets: TileSet[], tile: Tile, ghost: Ghost): number {
  let best = calculateShanten(hand, sets.length, ghost);
  let bestIndex = -1;
  RuleEngine.findChiCombinations(hand, tile).forEach((combo, index) => {
    const after = bestAfterDiscard(hand.filter((t) => !combo.includes(t)), sets.length + 1, ghost);
    if (after < best) {
      best = after;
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
