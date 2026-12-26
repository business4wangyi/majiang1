import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { pickDiscardIndex } from '../../src/majiang/strategy/heuristics/discard-ranker';
import { DEFAULT_P1_PARAMS } from '../../src/majiang/strategy/heuristics/p1-params';
import {
  compareMathKernelEvCandidates,
  dealInProbability,
  mathKernelDanger,
  pickDiscardIndexByMathKernelEv,
  scoreMathKernelEvCandidates,
  turnFromDiscards,
  unseenTileCount,
  winProbability,
} from '../../src/majiang/strategy/heuristics/p1-math-kernel-ev';
import { AIPlayer } from '../../src/majiang/strategy/agents/ai-player';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import { Player, PlayerType } from '../../src/majiang/core/player';

const W = TileType.WAN, S = TileType.TIAO, P = TileType.TONG, F = TileType.FENG, J = TileType.JIAN;
let nextId = 1;
const tiles = (spec: Array<[TileType, number]>) => spec.map(([t, v]) => new Tile(t, v, nextId++));
const key = (t: Tile) => `${t.type}-${t.value}`;

/** 打 5万 可听牌但 5万 是中张；打南风更安全，但打出后向听更差。 */
function saferWorseShantenHand(): Tile[] {
  nextId = 1;
  return tiles([
    [W, 1], [W, 1], [W, 1],
    [S, 2], [S, 3], [S, 4],
    [P, 2], [P, 3], [P, 4],
    [F, 2], [F, 2], [F, 2],
    [W, 5], [W, 9],
  ]);
}

function afterDiscard(hand: Tile[], index: number): Player {
  const player = new Player(0, 'probe', PlayerType.AI);
  player.handTiles = hand.filter((_, i) => i !== index).map((tile) => tile.clone());
  return player;
}

describe('p1-math-kernel-ev · 公式', () => {
  it('未见牌总数按每种牌最多 4 张扣减', () => {
    const seen = new Map<string, number>([[key(new Tile(W, 1, 1)), 4], [key(new Tile(W, 2, 2)), 1]]);
    expect(unseenTileCount(seen)).to.equal(136 - 4 - 1);
  });

  it('巡目由全场弃牌张数推算', () => {
    expect(turnFromDiscards([])).to.equal(1);
    expect(turnFromDiscards(tiles([[W, 1], [W, 2], [W, 3]]))).to.equal(1);
    expect(turnFromDiscards(tiles([[W, 1], [W, 2], [W, 3], [W, 4]]))).to.equal(2);
  });

  it('四张都已明面出现的牌，危险度为 0', () => {
    nextId = 1;
    const five = new Tile(P, 5, nextId++);
    const visibleDiscards = tiles([[P, 5], [P, 5], [P, 5]]);
    const ctx = { handTiles: [five], revealedSets: [], visibleDiscards };
    expect(mathKernelDanger(five, ctx, 1)).to.equal(0);
  });

  it('桌上只出现过一次、仍有剩余的数牌，危险度大于 0', () => {
    nextId = 1;
    const five = new Tile(P, 5, nextId++);
    const ctx = { handTiles: [five], revealedSets: [], visibleDiscards: [new Tile(P, 5, nextId++)] };
    expect(mathKernelDanger(five, ctx, 1)).to.be.above(0);
  });

  it('中张基础危险度与剩余张数折扣', () => {
    nextId = 1;
    const five = new Tile(P, 5, nextId++);
    const ctx = { handTiles: [five], revealedSets: [], visibleDiscards: [] };
    expect(mathKernelDanger(five, ctx, 1)).to.equal(0.55 * 0.95);
  });

  it('字牌按场上已见张数衰减，不含自己手里未打出的张', () => {
    nextId = 1;
    const east = new Tile(F, 1, nextId++);
    const inHandOnly = { handTiles: [east, new Tile(F, 1, nextId++)], revealedSets: [], visibleDiscards: [] };
    const oneOnTable = { handTiles: [east], revealedSets: [], visibleDiscards: [new Tile(F, 1, nextId++)] };
    expect(mathKernelDanger(east, inHandOnly, 1)).to.equal(0.20 * 0.80);
    expect(mathKernelDanger(east, oneOnTable, 1)).to.equal(0.20 * 0.80 * 0.75);
  });

  it('巡目大于 6 时危险度抬升，并限制在 0 到 1', () => {
    nextId = 1;
    const five = new Tile(P, 5, nextId++);
    const ctx = { handTiles: [five], revealedSets: [], visibleDiscards: [] };
    expect(mathKernelDanger(five, ctx, 7)).to.equal(Math.min(1, 0.55 * 0.95 * 1.1));
  });

  it('三家点炮概率按互不影响合并', () => {
    expect(dealInProbability(0, 1)).to.equal(0);
    expect(dealInProbability(0.55, 1)).to.equal(1 - Math.pow(1 - 0.55 * 0.10, 3));
  });

  it('已和牌的胡牌概率为 1，有效牌为 0 时为 0', () => {
    expect(winProbability(-1, 4, 40, 80)).to.equal(1);
    expect(winProbability(0, 0, 40, 80)).to.equal(0);
  });

  it('听牌后每巡回用待牌张数命中，分母用未见牌数', () => {
    expect(winProbability(0, 4, 40, 80)).to.equal(1 - Math.pow(0.95, 10));
  });

  it('牌墙已空时不再增加胡牌概率', () => {
    expect(winProbability(0, 4, 0, 80)).to.equal(0);
  });

  it('多面听的胡牌概率高于高进张但未听牌的一手', () => {
    expect(winProbability(0, 8, 56, 122)).to.be.above(winProbability(1, 27, 56, 122));
  });

  it('1 向听高进张不得把未听牌估成过半会胡', () => {
    expect(winProbability(1, 27, 56, 122)).to.be.below(0.4);
  });
});

describe('p1-math-kernel-ev · 选牌', () => {
  it('evDiscard = 0 时，同一手牌的出牌选择与现版一致', () => {
    const handTiles = saferWorseShantenHand();
    const current = pickDiscardIndex({ handTiles, revealedSets: [], visibleDiscards: [] });
    const withOff = pickDiscardIndex({
      handTiles,
      revealedSets: [],
      visibleDiscards: [],
      params: { ...DEFAULT_P1_PARAMS, evDiscard: 0 },
    });
    expect(withOff).to.equal(current);
    expect(handTiles[current].type).to.equal(W);
    expect(handTiles[current].value).to.equal(5);
  });

  it('开关打开时，仍先保听牌，不因南风更安全就拆成 1 向听', () => {
    const handTiles = saferWorseShantenHand();
    const ctx = {
      handTiles,
      revealedSets: [],
      visibleDiscards: [] as Tile[],
      tilesLeft: 56,
      params: { ...DEFAULT_P1_PARAMS, evDiscard: 1 },
    };
    const scores = scoreMathKernelEvCandidates(ctx);
    const five = scores.find((s) => s.tile.type === W && s.tile.value === 5)!;
    const nine = scores.find((s) => s.tile.type === W && s.tile.value === 9)!;
    const south = scores.find((s) => s.tile.type === F && s.tile.value === 2)!;
    expect(five.shantenAfter).to.equal(0);
    expect(nine.shantenAfter).to.equal(0);
    expect(south.shantenAfter).to.equal(1);
    expect(south.danger).to.be.below(five.danger);
    const idx = pickDiscardIndexByMathKernelEv(ctx);
    expect(handTiles[idx].type).to.equal(W);
    expect([5, 9]).to.include(handTiles[idx].value);
  });

  it('同向听时，有效牌差超过容差则仍先比有效牌，不因更安全就少留进张', () => {
    const tile = new Tile(W, 5, 1);
    const saferFewer = { index: 1, tile, shantenAfter: 1, ukeire: 8, danger: 0.1, winProb: 0.2, dealProb: 0.05, ev: 0.9 };
    const riskierMore = { index: 2, tile, shantenAfter: 1, ukeire: 14, danger: 0.5, winProb: 0.3, dealProb: 0.2, ev: 0.4 };
    expect(compareMathKernelEvCandidates(riskierMore, saferFewer)).to.be.below(0);
  });

  it('同向听且有效牌相同时，期望值高者优先，再比下标', () => {
    const tile = new Tile(W, 5, 1);
    const a = { index: 3, tile, shantenAfter: 1, ukeire: 8, danger: 0.2, winProb: 0.3, dealProb: 0.1, ev: 0.8 };
    const b = { index: 1, tile, shantenAfter: 0, ukeire: 4, danger: 0.2, winProb: 0.3, dealProb: 0.1, ev: 0.8 };
    const c = { index: 2, tile, shantenAfter: 0, ukeire: 6, danger: 0.2, winProb: 0.3, dealProb: 0.1, ev: 0.8 };
    const d = { index: 0, tile, shantenAfter: 0, ukeire: 6, danger: 0.2, winProb: 0.3, dealProb: 0.1, ev: 0.8 };
    expect(compareMathKernelEvCandidates(a, b)).to.be.above(0);
    expect(compareMathKernelEvCandidates(b, c)).to.be.above(0);
    expect(compareMathKernelEvCandidates(c, d)).to.be.above(0);
    const safer = { ...d, index: 4, ev: 0.9, dealProb: 0.05 };
    expect(compareMathKernelEvCandidates(safer, d)).to.be.below(0);
  });
});

describe('p1-math-kernel-ev · 鬼牌', () => {
  const GHOST_EAST = { type: TileType.FENG, value: 1 };
  function tingPlusJunk(): Tile[] {
    nextId = 1;
    return tiles([
      [W, 1], [W, 2], [W, 3],
      [W, 4], [W, 5], [W, 6],
      [W, 7], [W, 8], [W, 9],
      [P, 1], [P, 2],
      [F, 1], [F, 2],
      [F, 3],
    ]);
  }

  it('有鬼时，仍不优先打鬼', () => {
    const handTiles = tingPlusJunk();
    const idx = pickDiscardIndexByMathKernelEv({
      handTiles,
      revealedSets: [],
      visibleDiscards: [],
      ghost: GHOST_EAST,
      tilesLeft: 56,
      params: { ...DEFAULT_P1_PARAMS, evDiscard: 1 },
    });
    expect(handTiles[idx].type === F && handTiles[idx].value === 1).to.equal(false);
  });

  it('鬼局里优先选打出后仍听的张', () => {
    const handTiles = tingPlusJunk();
    const idx = pickDiscardIndexByMathKernelEv({
      handTiles,
      revealedSets: [],
      visibleDiscards: [],
      ghost: GHOST_EAST,
      tilesLeft: 56,
      params: { ...DEFAULT_P1_PARAMS, evDiscard: 1 },
    });
    expect(RuleEngine.isTing(afterDiscard(handTiles, idx), GHOST_EAST)).to.equal(true);
  });
});

describe('AIPlayer · 期望值开关接入', () => {
  it('默认参数下 P1 开启听牌易胡度与权威番分 EV，优先打 5万 留易胡 9万', () => {
    const ai = new AIPlayer('P1关', 'p1');
    ai.handTiles = saferWorseShantenHand();
    ai.setTableInfo({ tilesLeft: 56, opponentMeldCounts: [0, 0, 0] });
    const picked = ai.handTiles[ai.getAIMove()];
    expect(picked.type).to.equal(W);
    expect(picked.value).to.equal(5);
  });

  it('打开开关且牌墙已知时仍先保听，不改打南风', () => {
    const ai = new AIPlayer('P1开', 'p1');
    ai.handTiles = saferWorseShantenHand();
    ai.setP1Params({ ...DEFAULT_P1_PARAMS, evDiscard: 1 });
    ai.setTableInfo({ tilesLeft: 56, opponentMeldCounts: [0, 0, 0] });
    const picked = ai.handTiles[ai.getAIMove()];
    expect(picked.type).to.equal(W);
    expect([5, 9]).to.include(picked.value);
  });

  it('打开开关但牌墙未知时退回现版 P1', () => {
    const ai = new AIPlayer('P1回退', 'p1');
    ai.handTiles = saferWorseShantenHand();
    ai.setP1Params({ ...DEFAULT_P1_PARAMS, evDiscard: 1 });
    const picked = ai.handTiles[ai.getAIMove()];
    expect(picked.type).to.equal(W);
    expect(picked.value).to.equal(5);
  });
});
