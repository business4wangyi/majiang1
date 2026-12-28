import { expect } from 'chai';
import { Game } from '../../src/majiang/core/game';
import { TileManager } from '../../src/majiang/core/tile-manager';
import { Tile, TileType } from '../../src/majiang/core/tile';

describe('p1_mc 快照恢复', () => {
  it('牌山 capture 后再摸牌并 restore，剩余张数和下一张与快照时一致', () => {
    const tm = TileManager.getInstance();
    tm.reset();
    const snap = tm.capture();
    const first = tm.drawTile();
    tm.restore(snap);
    expect(tm.getRemainingTiles()).to.equal(snap.remainingTiles);
    const again = tm.drawTile();
    expect(again?.id).to.equal(first?.id);
  });

  it('Game restore 后当前玩家手牌张数与快照一致', () => {
    const game = new Game();
    game.setupPlayers(true);
    game.reset();
    const p0 = game.getPlayerByIndex(0);
    p0.handTiles = [new Tile(TileType.WAN, 1, 1), new Tile(TileType.WAN, 2, 2)];
    const snap = game.capture();
    p0.handTiles = [];
    game.restore(snap);
    expect(game.getPlayerByIndex(0).handTiles.map((t) => t.id)).to.deep.equal([1, 2]);
  });
});
