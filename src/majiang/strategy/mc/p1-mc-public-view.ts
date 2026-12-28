import { Game } from '../../core/game';
import { GhostIdentity } from '../../core/ghost';
import { TileSet } from '../../core/rule-types';
import { Tile } from '../../core/tile';

export interface McSeatPublic {
  handCount: number;
  discards: Tile[];
  melds: TileSet[];
}

export interface McPublicView {
  selfIndex: number;
  selfHand: Tile[];
  seats: McSeatPublic[];
  remainingTiles: number;
  ghost: GhostIdentity | null;
  ghostIndicator: Tile | null;
  currentPlayerIndex: number;
  lastDiscardedTile: Tile | null;
  enableGhost: boolean;
}

function cloneTiles(tiles: Tile[] | undefined): Tile[] {
  return (tiles ?? []).map((t) => t.clone());
}

/** 副露与现引擎交给 AI 的可见范围一致：暗杠牌面也算已见。 */
function cloneMelds(melds: TileSet[] | undefined): TileSet[] {
  return (melds ?? []).map((set) => ({
    type: set.type,
    tiles: cloneTiles(set.tiles),
    source: set.source,
  }));
}

/**
 * 从当前局抽出公开信息。
 * 对手只保留手牌张数；不读别人手牌内容，不读真实牌山顺序。
 */
export function buildMcPublicView(game: Game, selfIndex: number): McPublicView {
  const self = game.getPlayerByIndex(selfIndex);
  const seats: McSeatPublic[] = game.getAllPlayers().map((player) => ({
    // 只取张数；seats[selfIndex] 也不放自己的牌，自己的牌只在 selfHand
    handCount: player.handTiles.length,
    discards: cloneTiles(player.discardedTiles),
    melds: cloneMelds(player.revealedSets),
  }));

  return {
    selfIndex,
    selfHand: cloneTiles(self.handTiles),
    seats,
    remainingTiles: game.getRemainingTiles(),
    ghost: game.ghostTile ? { ...game.ghostTile } : null,
    ghostIndicator: game.ghostIndicator ? game.ghostIndicator.clone() : null,
    currentPlayerIndex: game.currentPlayerIndex,
    lastDiscardedTile: game.lastDiscardedTile ? game.lastDiscardedTile.clone() : null,
    enableGhost: game.enableGhost,
  };
}
