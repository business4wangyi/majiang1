import { expect } from 'chai';
import { WinConditions } from '../../../src/majiang/core/win-conditions';
import { Tile, TileType } from '../../../src/majiang/core/tile';
import { Player, PlayerType } from '../../../src/majiang/core/player';
import { HuType, TileSet } from '../../../src/majiang/core/rule-types';

function tiles(type: TileType, values: number[], startId: number): Tile[] {
  return values.map((v, i) => new Tile(type, v, startId + i));
}

function playerWith(handTiles: Tile[], revealedSets: TileSet[] = []): Player {
  const p = new Player(1, '测试', PlayerType.HUMAN);
  p.handTiles = handTiles;
  p.revealedSets = revealedSets;
  return p;
}

describe('混一色作为加番替代鸡胡', () => {
  it('万子 + 字牌的和牌判为混一色（不再是鸡胡）', () => {
    // 111万 234万 567万 99万 + 南南南：4 面子 1 将，全部是万子和字牌
    const hand = [
      ...tiles(TileType.WAN, [1, 1, 1, 2, 3, 4, 5, 6, 7, 9, 9], 1),
      ...tiles(TileType.FENG, [1, 1, 1], 20),
    ];
    const player = playerWith(hand);

    const result = WinConditions.canHu(player, null, { isDrawn: true });
    expect(result.canHu).to.equal(true);
    expect(result.huType).to.equal(HuType.HALF_FLUSH);
    expect(WinConditions.calculateScore(player, { isDrawn: true }).description).to.equal('混一色');
  });

  it('只有 5 个对子的非和牌即使是万子 + 字牌也不能和牌', () => {
    const hand = [
      ...tiles(TileType.WAN, [1, 1, 3, 5, 7, 9], 1),
      ...tiles(TileType.FENG, [1, 1, 2, 2, 3, 3, 4, 4], 10),
    ];
    const result = WinConditions.canHu(playerWith(hand), null, {});
    expect(result.canHu).to.equal(false);
  });
});
