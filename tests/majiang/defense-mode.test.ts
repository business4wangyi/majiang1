import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { isDefenseMode } from '../../src/majiang/strategy/heuristics/defense-mode';
import { pickDiscardIndex } from '../../src/majiang/strategy/heuristics/discard-ranker';

const W = TileType.WAN;
const S = TileType.TIAO;
const P = TileType.TONG;
const F = TileType.FENG;
const J = TileType.JIAN;

let nextId = 1;
function hand(spec: Array<[TileType, number]>): Tile[] {
  return spec.map(([type, value]) => new Tile(type, value, nextId++));
}

/** 14 张散牌：向听 6（十三幺路线）；东是唯一现物 */
function scatteredHand(): Tile[] {
  return hand([
    [W, 1], [W, 4], [W, 7], [S, 2], [S, 5], [S, 8], [P, 3],
    [P, 6], [P, 9], [F, 1], [F, 2], [F, 3], [F, 4], [J, 1],
  ]);
}

describe('defense-mode · 开关条件', () => {
  const on = { tilesLeft: 24, opponentMeldCounts: [2, 0, 0], ownShanten: 2 };

  it('三条同时满足（含边界值）→ true', () => {
    expect(isDefenseMode(on)).to.equal(true);
  });

  it('牌墙还多 → false', () => {
    expect(isDefenseMode({ ...on, tilesLeft: 25 })).to.equal(false);
  });

  it('对手副露都不足两组 → false', () => {
    expect(isDefenseMode({ ...on, opponentMeldCounts: [1, 1, 1] })).to.equal(false);
  });

  it('自己一向听 → false（接近听牌继续进攻）', () => {
    expect(isDefenseMode({ ...on, ownShanten: 1 })).to.equal(false);
  });
});

describe('discard-ranker · 危险模式排序', () => {
  it('defense=true 时现物优先，即使打出后向听变差', () => {
    const handTiles = scatteredHand();
    const visibleDiscards = [new Tile(F, 1, nextId++)];
    const idx = pickDiscardIndex({ handTiles, revealedSets: [], visibleDiscards, defense: true });
    expect(handTiles[idx].type).to.equal(F);
    expect(handTiles[idx].value).to.equal(1);
  });

  it('defense 未开 / 为 false 时排序不变：不打会拆十三幺的东', () => {
    const handTiles = scatteredHand();
    const visibleDiscards = [new Tile(F, 1, nextId++)];
    const base = pickDiscardIndex({ handTiles, revealedSets: [], visibleDiscards });
    const off = pickDiscardIndex({ handTiles, revealedSets: [], visibleDiscards, defense: false });
    expect(off).to.equal(base);
    expect(handTiles[base].type === F && handTiles[base].value === 1).to.equal(false);
  });
});
