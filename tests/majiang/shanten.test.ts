import { expect } from 'chai';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import { Player, PlayerType } from '../../src/majiang/core/player';
import { Tile, TileType } from '../../src/majiang/core/tile';

const W = TileType.WAN;
const S = TileType.TIAO;
const P = TileType.TONG;
const F = TileType.FENG;
const J = TileType.JIAN;

let nextId = 1;
function hand(spec: Array<[TileType, number]>): Tile[] {
  return spec.map(([type, value]) => new Tile(type, value, nextId++));
}
function player(spec: Array<[TileType, number]>): Player {
  const p = new Player(0, '测', PlayerType.AI);
  p.handTiles = hand(spec);
  return p;
}

describe('shanten · 精确向听', () => {
  it('完整和牌 = -1', () => {
    const p = player([
      [W, 1], [W, 1], [W, 1], [W, 2], [W, 3], [W, 4],
      [S, 2], [S, 3], [S, 4], [P, 7], [P, 8], [P, 9], [F, 1], [F, 1],
    ]);
    expect(RuleEngine.calculateShanten(p)).to.equal(-1);
  });

  it('听牌 = 0（两面 + 将）', () => {
    const p = player([
      [W, 1], [W, 1], [W, 1], [W, 2], [W, 3], [W, 4],
      [S, 2], [S, 3], [S, 4], [P, 7], [P, 8], [F, 1], [F, 1],
    ]);
    expect(RuleEngine.calculateShanten(p)).to.equal(0);
  });

  it('一向听 = 1（三面子 + 嵌张 + 两孤张，无将）', () => {
    const p = player([
      [W, 1], [W, 2], [W, 3], [W, 4], [W, 5], [W, 6],
      [S, 2], [S, 3], [S, 4], [P, 7], [P, 9], [F, 1], [F, 2],
    ]);
    expect(RuleEngine.calculateShanten(p)).to.equal(1);
  });

  it('刻子与顺子不得共用同一张牌（11123万 只能拆一种）', () => {
    const p = player([
      [W, 1], [W, 1], [W, 1], [W, 2], [W, 3],
      [S, 4], [S, 5], [S, 6], [P, 7], [P, 8], [P, 9], [F, 1], [F, 2],
    ]);
    expect(RuleEngine.calculateShanten(p)).to.equal(1);
  });

  it('清一色需穷举拆法：1112345678999万 = 0', () => {
    const p = player([
      [W, 1], [W, 1], [W, 1], [W, 2], [W, 3], [W, 4], [W, 5],
      [W, 6], [W, 7], [W, 8], [W, 9], [W, 9], [W, 9],
    ]);
    expect(RuleEngine.calculateShanten(p)).to.equal(0);
  });

  it('删除硬编码：111万 555条 999筒 东南西北 = 2（旧实现返回 0）', () => {
    const p = player([
      [W, 1], [W, 1], [W, 1], [S, 5], [S, 5], [S, 5],
      [P, 9], [P, 9], [P, 9], [F, 1], [F, 2], [F, 3], [F, 4],
    ]);
    expect(RuleEngine.calculateShanten(p)).to.equal(2);
  });

  it('七对子：六对 + 单张 = 0，且优于普通牌型', () => {
    const p = player([
      [W, 1], [W, 1], [W, 5], [W, 5], [W, 9], [W, 9],
      [S, 2], [S, 2], [S, 6], [S, 6], [F, 1], [F, 1], [J, 3],
    ]);
    expect(RuleEngine.calculateSevenPairsShanten(p.handTiles)).to.equal(0);
    expect(RuleEngine.calculateShanten(p)).to.equal(0);
  });

  it('十三幺：十二种 + 一对 = 0（旧硬编码返回 1）', () => {
    const tiles = hand([
      [W, 1], [W, 9], [S, 1], [S, 9], [P, 1], [P, 9],
      [F, 1], [F, 2], [F, 3], [F, 4], [J, 1], [J, 2], [W, 1],
    ]);
    expect(RuleEngine.calculateThirteenOrphansShanten(tiles)).to.equal(0);
  });

  it('有副露时七对子 / 十三幺不参与', () => {
    const p = player([[W, 1], [W, 1], [W, 5], [W, 5], [W, 9], [W, 9], [S, 2]]);
    p.revealedSets = [
      { type: 'PENG', tiles: hand([[F, 1], [F, 1], [F, 1]]) },
      { type: 'PENG', tiles: hand([[F, 2], [F, 2], [F, 2]]) },
    ];
    // 2 副露 + 3 对子（一将两搭子）→ 8 - 4 - 2 - 1 = 1
    expect(RuleEngine.calculateShanten(p)).to.equal(1);
  });
});

describe('shanten · 鬼牌代用', () => {
  const GHOST_EAST = { type: TileType.FENG, value: 1 };

  it('鬼代用：123456789万 12筒 东(鬼) 南，不传鬼 = 1，传鬼 = 0', () => {
    const p = player([
      [W, 1], [W, 2], [W, 3], [W, 4], [W, 5], [W, 6], [W, 7], [W, 8], [W, 9],
      [P, 1], [P, 2], [F, 1], [F, 2],
    ]);
    expect(RuleEngine.calculateShanten(p)).to.equal(1);
    expect(RuleEngine.calculateShanten(p, GHOST_EAST)).to.equal(0);
  });

  it('13 张手牌认鬼后不低于 0（防止调用方除零）', () => {
    const p = player([
      [W, 1], [W, 2], [W, 3], [W, 4], [W, 5], [W, 6], [W, 7], [W, 8], [W, 9],
      [P, 1], [P, 2], [F, 1], [F, 1],
    ]);
    expect(RuleEngine.calculateShanten(p, GHOST_EAST)).to.equal(0);
  });

  it('14 张手牌靠鬼凑成和牌 = -1', () => {
    const p = player([
      [W, 1], [W, 2], [W, 3], [W, 4], [W, 5], [W, 6], [W, 7], [W, 8], [W, 9],
      [P, 1], [P, 2], [S, 5], [S, 5], [F, 1],
    ]);
    expect(RuleEngine.calculateShanten(p, GHOST_EAST)).to.equal(-1);
  });
});
