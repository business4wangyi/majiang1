import { Tile, createFullTileSet, shuffleTiles } from '../../core/tile';
import type { McPublicView } from './p1-mc-public-view';

export interface McDeterminizedWorld {
  hands: Tile[][];
  wall: Tile[];
}

function addSeenId(seen: Set<number>, byId: Map<number, Tile>, tile: Tile | null | undefined): void {
  if (!tile) return;
  const canonical = byId.get(tile.id);
  // 按 type+value+id 对账；id 对得上才从未见池剔除
  if (canonical && canonical.type === tile.type && canonical.value === tile.value) {
    seen.add(tile.id);
  }
}

function collectSeenIds(view: McPublicView, byId: Map<number, Tile>): Set<number> {
  const seen = new Set<number>();
  for (const tile of view.selfHand) addSeenId(seen, byId, tile);
  for (const seat of view.seats) {
    for (const tile of seat.discards) addSeenId(seen, byId, tile);
    for (const meld of seat.melds) {
      for (const tile of meld.tiles) addSeenId(seen, byId, tile);
    }
  }
  addSeenId(seen, byId, view.ghostIndicator);
  return seen;
}

/** 从 136 张里去掉公开已见牌，剩下的就是可补全的未见池。 */
export function unseenPool(view: McPublicView): Tile[] {
  const full = createFullTileSet();
  const byId = new Map(full.map((tile) => [tile.id, tile]));
  const seen = collectSeenIds(view, byId);
  return full.filter((tile) => !seen.has(tile.id));
}

function otherHandTotal(view: McPublicView): number {
  return view.seats.reduce(
    (sum, seat, index) => (index === view.selfIndex ? sum : sum + seat.handCount),
    0
  );
}

/**
 * 用未见池随机补全三家暗牌和牌山。
 * 只读公开张数；不读别人手牌内容，不读真实牌山顺序。
 */
export function determinizeMcWorld(
  view: McPublicView,
  random: () => number
): McDeterminizedWorld | null {
  const pool = shuffleTiles(unseenPool(view), random);
  const needHands = otherHandTotal(view);
  if (pool.length !== needHands + view.remainingTiles) {
    return null;
  }

  const hands: Tile[][] = view.seats.map(() => []);
  hands[view.selfIndex] = view.selfHand.map((tile) => tile.clone());

  let cursor = 0;
  for (let i = 0; i < view.seats.length; i++) {
    if (i === view.selfIndex) continue;
    const count = view.seats[i].handCount;
    if (count < 0 || cursor + count > pool.length) return null;
    hands[i] = pool.slice(cursor, cursor + count);
    cursor += count;
  }

  const wall = pool.slice(cursor);
  if (wall.length !== view.remainingTiles) return null;
  return { hands, wall };
}
