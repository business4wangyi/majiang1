import { expect } from 'chai';
import { createFullTileSet, shuffleTiles } from '../../src/majiang/core/tile';
import { TileManager } from '../../src/majiang/core/tile-manager';
import { mulberry32 } from '../../scripts/training/majiang/selfplay/rng';

describe('selfplay · 可复现洗牌', () => {
  const order = (seed: number) =>
    shuffleTiles(createFullTileSet(), mulberry32(seed)).map((t) => t.id).join(',');

  it('同一种子两次洗牌顺序一致，不同种子不一致', () => {
    expect(order(7)).to.equal(order(7));
    expect(order(7)).to.not.equal(order(8));
  });

  it('不传随机源时仍正常洗牌（线上默认 Math.random）', () => {
    expect(shuffleTiles(createFullTileSet())).to.have.length(createFullTileSet().length);
  });

  it('TileManager 设随机源后牌山可复现，恢复后不影响默认', () => {
    const tm = TileManager.getInstance();
    const draw13 = (seed: number) => {
      tm.setRandomSource(mulberry32(seed));
      tm.reset();
      return Array.from({ length: 13 }, () => tm.drawTile()!.id).join(',');
    };
    try {
      expect(draw13(3)).to.equal(draw13(3));
    } finally {
      tm.setRandomSource();
      tm.reset();
    }
  });
});
