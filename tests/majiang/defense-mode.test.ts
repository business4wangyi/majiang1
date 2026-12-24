import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { isDefenseMode } from '../../src/majiang/strategy/heuristics/defense-mode';
import { pickDiscardIndex } from '../../src/majiang/strategy/heuristics/discard-ranker';
import { AIPlayer } from '../../src/majiang/strategy/agents/ai-player';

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

describe('AIPlayer · 后期防守接入', () => {
  const late = { tilesLeft: 20, opponentMeldCounts: [2, 0, 0] };

  it('P1 危险模式下打现物东', () => {
    const ai = new AIPlayer('P1', 'p1');
    ai.handTiles = scatteredHand();
    ai.setVisibleDiscards([new Tile(F, 1, nextId++)]);
    ai.setTableInfo(late);
    const idx = ai.getAIMove();
    expect(ai.handTiles[idx].type).to.equal(F);
    expect(ai.handTiles[idx].value).to.equal(1);
  });

  it('P1 未设置桌面信息时退化为原排序（不打东）', () => {
    const ai = new AIPlayer('P1', 'p1');
    ai.handTiles = scatteredHand();
    ai.setVisibleDiscards([new Tile(F, 1, nextId++)]);
    const idx = ai.getAIMove();
    expect(ai.handTiles[idx].type === F && ai.handTiles[idx].value === 1).to.equal(false);
  });

  it('P1 牌墙还多时不进危险模式（不打东）', () => {
    const ai = new AIPlayer('P1', 'p1');
    ai.handTiles = scatteredHand();
    ai.setVisibleDiscards([new Tile(F, 1, nextId++)]);
    ai.setTableInfo({ ...late, tilesLeft: 60 });
    const idx = ai.getAIMove();
    expect(ai.handTiles[idx].type === F && ai.handTiles[idx].value === 1).to.equal(false);
  });
});
