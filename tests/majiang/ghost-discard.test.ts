import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { Player, PlayerType } from '../../src/majiang/core/player';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import { AIPlayer } from '../../src/majiang/strategy/agents/ai-player';
import { pickDiscardIndex } from '../../src/majiang/strategy/heuristics/discard-ranker';
import { pickDiscardIndexByEv } from '../../src/majiang/strategy/heuristics/ev-discard-evaluator';

let nextId = 1;
function t(type: TileType, value: number): Tile {
  return new Tile(type, value, nextId++);
}

/** 鬼 = 东风。13 张听牌形再加一张西风，共 14 张。 */
const GHOST_EAST = { type: TileType.FENG, value: 1 };

function tingPlusJunk(): Tile[] {
  nextId = 1;
  return [
    t(TileType.WAN, 1), t(TileType.WAN, 2), t(TileType.WAN, 3),
    t(TileType.WAN, 4), t(TileType.WAN, 5), t(TileType.WAN, 6),
    t(TileType.WAN, 7), t(TileType.WAN, 8), t(TileType.WAN, 9),
    t(TileType.TONG, 1), t(TileType.TONG, 2),
    t(TileType.FENG, 1), t(TileType.FENG, 2),
    t(TileType.FENG, 3),
  ];
}

/** 刻子手 + 孤张 3 筒。默认电脑当前会把 3 筒打出。 */
function pungsWithIsolatedThreeTong(): Tile[] {
  nextId = 1;
  return [
    t(TileType.WAN, 1), t(TileType.WAN, 1), t(TileType.WAN, 1),
    t(TileType.WAN, 9), t(TileType.WAN, 9), t(TileType.WAN, 9),
    t(TileType.TIAO, 1), t(TileType.TIAO, 1), t(TileType.TIAO, 1),
    t(TileType.TIAO, 9), t(TileType.TIAO, 9),
    t(TileType.FENG, 1),
    t(TileType.TONG, 3),
    t(TileType.FENG, 2),
  ];
}

function afterDiscard(hand: Tile[], index: number): Player {
  const player = new Player(0, 'probe', PlayerType.AI);
  player.handTiles = hand.filter((_, i) => i !== index).map((tile) => tile.clone());
  return player;
}

describe('鬼牌局出牌 · 留鬼', () => {
  it('向听排序在鬼是东风时，不应打出东风', () => {
    const handTiles = tingPlusJunk();
    const idx = pickDiscardIndex({ handTiles, revealedSets: [], ghost: GHOST_EAST });
    expect(handTiles[idx].type === TileType.FENG && handTiles[idx].value === 1).to.equal(false);
  });

  it('期望值排序在鬼是东风时，不应打出东风', () => {
    const handTiles = tingPlusJunk();
    const idx = pickDiscardIndexByEv({ handTiles, revealedSets: [], ghost: GHOST_EAST });
    expect(handTiles[idx].type === TileType.FENG && handTiles[idx].value === 1).to.equal(false);
  });

  it('默认电脑在鬼是 3 筒且 3 筒落单时，不应打出 3 筒', () => {
    const ai = new AIPlayer('测鬼');
    ai.handTiles = pungsWithIsolatedThreeTong();
    ai.setGhostTile({ type: TileType.TONG, value: 3 });
    const idx = ai.getAIMove();
    const picked = ai.handTiles[idx];
    expect(picked.type === TileType.TONG && picked.value === 3).to.equal(false);
  });

  it('P1 电脑在鬼是东风时，不应打出东风', () => {
    const ai = new AIPlayer('测P1鬼', 'p1');
    ai.handTiles = tingPlusJunk();
    ai.setGhostTile(GHOST_EAST);
    const picked = ai.handTiles[ai.getAIMove()];
    expect(picked.type === TileType.FENG && picked.value === 1).to.equal(false);
  });

  it('P2 电脑在鬼是东风时，不应打出东风', () => {
    const ai = new AIPlayer('测P2鬼', 'p2');
    ai.handTiles = tingPlusJunk();
    ai.setGhostTile(GHOST_EAST);
    const picked = ai.handTiles[ai.getAIMove()];
    expect(picked.type === TileType.FENG && picked.value === 1).to.equal(false);
  });
});

describe('鬼牌局出牌 · 认鬼听牌', () => {
  it('鬼是东风时，应打出仍能听牌的非鬼，而不是拆掉鬼', () => {
    const handTiles = tingPlusJunk();
    const idx = pickDiscardIndex({ handTiles, revealedSets: [], ghost: GHOST_EAST });
    const picked = handTiles[idx];
    expect(picked.type === TileType.FENG && (picked.value === 2 || picked.value === 3)).to.equal(true);
    expect(RuleEngine.isTing(afterDiscard(handTiles, idx), GHOST_EAST)).to.equal(true);
  });
});

describe('鬼牌局出牌 · 边界', () => {
  it('无鬼局仍可按原排序打出孤张东风', () => {
    const handTiles = tingPlusJunk();
    const idx = pickDiscardIndex({ handTiles, revealedSets: [] });
    expect(handTiles[idx].type).to.equal(TileType.FENG);
    expect(handTiles[idx].value).to.equal(1);
  });

  it('手牌全是鬼时，允许打出鬼', () => {
    nextId = 1;
    const handTiles = [
      t(TileType.TONG, 3), t(TileType.TONG, 3), t(TileType.TONG, 3), t(TileType.TONG, 3),
    ];
    const idx = pickDiscardIndex({
      handTiles,
      revealedSets: [],
      ghost: { type: TileType.TONG, value: 3 },
    });
    expect(idx).to.be.at.least(0);
    expect(handTiles[idx].type).to.equal(TileType.TONG);
    expect(handTiles[idx].value).to.equal(3);
  });
});
