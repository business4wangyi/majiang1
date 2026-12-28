import { expect } from 'chai';
import { Game } from '../../src/majiang/core/game';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { buildMcPublicView } from '../../src/majiang/strategy/mc/p1-mc-public-view';

describe('p1_mc 公开信息', () => {
  it('视图不含对手手牌内容，只含张数', () => {
    const game = new Game();
    game.setupPlayers(true);
    const opp = game.getPlayerByIndex(1);
    opp.handTiles = [new Tile(TileType.WAN, 9, 90), new Tile(TileType.WAN, 8, 91)];
    game.getPlayerByIndex(0).handTiles = [new Tile(TileType.TONG, 1, 1)];
    const view = buildMcPublicView(game, 0);
    expect(view.selfHand.map((t) => t.id)).to.deep.equal([1]);
    expect(view.seats[1].handCount).to.equal(2);
    expect((view as any).wallTiles).to.equal(undefined);
    expect((view.seats[1] as any).handTiles).to.equal(undefined);
    const dumped = JSON.stringify(view);
    expect(dumped.includes('"id":90')).to.equal(false);
  });
});
