import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { TileSet } from '../../src/majiang/core/rule-types';
import {
  bestChiIndex,
  shouldGang,
  shouldPeng,
} from '../../src/majiang/strategy/heuristics/call-evaluator';
import { AIPlayer } from '../../src/majiang/strategy/agents/ai-player';
import { DEFAULT_P1_PARAMS } from '../../src/majiang/strategy/heuristics/p1-params';

const W = TileType.WAN;
const S = TileType.TIAO;
const P = TileType.TONG;
const F = TileType.FENG;

let nextId = 1;
function hand(spec: Array<[TileType, number]>): Tile[] {
  return spec.map(([type, value]) => new Tile(type, value, nextId++));
}
const tile = (type: TileType, value: number): Tile => new Tile(type, value, nextId++);

describe('call-evaluator · 碰', () => {
  it('降向听才碰：一向听碰南后听牌', () => {
    // 123万 456条 79筒 东东 南南 西：cur = 1；碰南打西 → 0
    const h = hand([
      [W, 1], [W, 2], [W, 3], [S, 4], [S, 5], [S, 6],
      [P, 7], [P, 9], [F, 1], [F, 1], [F, 2], [F, 2], [F, 3],
    ]);
    expect(shouldPeng(h, [], tile(F, 2), null)).to.equal(true);
  });

  it('不降不碰：已听牌（对倒）碰后仍是听牌', () => {
    // 123万 456条 789筒 东东 南南：cur = 0；碰南后仍 0
    const h = hand([
      [W, 1], [W, 2], [W, 3], [S, 4], [S, 5], [S, 6],
      [P, 7], [P, 8], [P, 9], [F, 1], [F, 1], [F, 2], [F, 2],
    ]);
    expect(shouldPeng(h, [], tile(F, 2), null)).to.equal(false);
  });
});

describe('call-evaluator · 吃', () => {
  it('多种吃法选最优：吃 3万 用 2-4 万（下标 1），不用 1-2 万（下标 0）', () => {
    // 11万 2万 4万 789条 123筒 东东 北：cur = 1
    // 下标 0 [1,2,3]：剩 1万 4万 孤张 → 1（不降）；下标 1 [2,3,4]：剩 11万 作搭子 → 0
    const h = hand([
      [W, 1], [W, 1], [W, 2], [W, 4], [S, 7], [S, 8], [S, 9],
      [P, 1], [P, 2], [P, 3], [F, 1], [F, 1], [F, 4],
    ]);
    expect(bestChiIndex(h, [], tile(W, 3), null)).to.equal(1);
  });

  it('不降不吃：已听牌时吃 3万 返回 -1', () => {
    // 12万 789条 123筒 456筒 东东：cur = 0
    const h = hand([
      [W, 1], [W, 2], [S, 7], [S, 8], [S, 9], [P, 1], [P, 2],
      [P, 3], [P, 4], [P, 5], [P, 6], [F, 1], [F, 1],
    ]);
    expect(bestChiIndex(h, [], tile(W, 3), null)).to.equal(-1);
  });
});

describe('call-evaluator · 杠', () => {
  it('明杠不升向听才杠：111万 已作刻子，杠后仍听牌', () => {
    // 111万 456条 789筒 东东 南南：cur = 0，杠后 0
    const h = hand([
      [W, 1], [W, 1], [W, 1], [S, 4], [S, 5], [S, 6],
      [P, 7], [P, 8], [P, 9], [F, 1], [F, 1], [F, 2], [F, 2],
    ]);
    expect(shouldGang(h, [], tile(W, 1), null)).to.equal(true);
  });

  it('明杠升向听不杠：七对子一向听，杠 1万 后 2 向听', () => {
    // 111万 33万 55条 77条 99筒 东东：cur = 1（七对子）；杠后失去七对子 → 2
    const h = hand([
      [W, 1], [W, 1], [W, 1], [W, 3], [W, 3], [S, 5], [S, 5],
      [S, 7], [S, 7], [P, 9], [P, 9], [F, 1], [F, 1],
    ]);
    expect(shouldGang(h, [], tile(W, 1), null)).to.equal(false);
  });

  it('暗杠升向听不杠：1111万 拆成 111+123，杠后 1 向听', () => {
    // 1111万 23万 456条 789筒 东 南（14 张）：cur = 0；杠后 23万 搭子无将 → 1
    const h = hand([
      [W, 1], [W, 1], [W, 1], [W, 1], [W, 2], [W, 3], [S, 4],
      [S, 5], [S, 6], [P, 7], [P, 8], [P, 9], [F, 1], [F, 2],
    ]);
    expect(shouldGang(h, [], h[0], null)).to.equal(false);
  });

  it('补杠：碰过的东摸到第 4 张，杠后向听不变 → 杠', () => {
    // 副露 东东东；手牌 123万 456条 789筒 南 东（11 张）：cur = 0；补杠后 10 张 + 1 副露仍 0
    const h = hand([
      [W, 1], [W, 2], [W, 3], [S, 4], [S, 5], [S, 6],
      [P, 7], [P, 8], [P, 9], [F, 2], [F, 1],
    ]);
    const sets: TileSet[] = [{ type: 'PENG', tiles: hand([[F, 1], [F, 1], [F, 1]]) }];
    expect(shouldGang(h, sets, h[10], null)).to.equal(true);
  });

  it('非明/暗/补杠形（如抢杠：手中不足三张）保持一律杠', () => {
    // 123万 456条 789筒 东 南南南：手中 1万 仅 1 张且无碰 → 兜底 true
    const h = hand([
      [W, 1], [W, 2], [W, 3], [S, 4], [S, 5], [S, 6],
      [P, 7], [P, 8], [P, 9], [F, 1], [F, 2], [F, 2], [F, 2],
    ]);
    expect(shouldGang(h, [], tile(W, 1), null)).to.equal(true);
  });
});

describe('AIPlayer.decideCall', () => {
  const tenpaiShanpon = (): Tile[] => hand([
    [W, 1], [W, 2], [W, 3], [S, 4], [S, 5], [S, 6],
    [P, 7], [P, 8], [P, 9], [F, 1], [F, 1], [F, 2], [F, 2],
  ]);

  it('P1：已听牌不碰', () => {
    const ai = new AIPlayer('P1', 'p1');
    ai.handTiles = tenpaiShanpon();
    expect(ai.decideCall('peng', tile(F, 2))).to.equal(false);
  });

  it('legacy：一律做（碰 / 杠 true，吃 undefined）', () => {
    const ai = new AIPlayer('legacy', 'legacy');
    ai.handTiles = tenpaiShanpon();
    expect(ai.decideCall('peng', tile(F, 2))).to.equal(true);
    expect(ai.decideCall('gang', tile(F, 2))).to.equal(true);
    expect(ai.decideCall('chi', tile(W, 4))).to.equal(undefined);
  });

  it('P1：吃返回最优组合下标', () => {
    const ai = new AIPlayer('P1', 'p1');
    ai.handTiles = hand([
      [W, 1], [W, 1], [W, 2], [W, 4], [S, 7], [S, 8], [S, 9],
      [P, 1], [P, 2], [P, 3], [F, 1], [F, 1], [F, 4],
    ]);
    expect(ai.decideCall('chi', tile(W, 3))).to.equal(1);
  });

  it('P1：打开吃牌听期望开关后 decideCall 选出听期望不低于另一合法吃法的组合', () => {
    // 与 p1-params「多种吃法同降向听」同一手；无绝张时旧口径两种吃法听期望相同、先出现者胜
    const tiles = hand([
      [S, 2], [S, 3], [S, 4],
      [P, 2], [P, 3], [P, 4],
      [F, 1], [F, 1],
      [W, 2], [W, 3], [W, 5], [W, 6], [TileType.JIAN, 1],
    ]);
    const target = tile(W, 4);
    const ai = new AIPlayer('P1', 'p1');
    ai.handTiles = tiles;
    ai.setVisibleDiscards([]);
    ai.setP1Params({ ...DEFAULT_P1_PARAMS, chiTenpaiWaitEase: 1 });
    const viaAi = ai.decideCall('chi', target);
    const viaEval = bestChiIndex(tiles, [], target, null, [], {
      callQualityGate: DEFAULT_P1_PARAMS.callQualityGate,
      waitEaseWeight: DEFAULT_P1_PARAMS.waitEaseWeight,
      chiTenpaiWaitEase: 1,
      visibleDiscards: [],
    });
    expect(viaAi).to.equal(viaEval);
    // 无绝张时吃 [4,5,6] 留 23 万听 1/4 万，听期望高于吃 [2,3,4] 留 56 万听 4/7 万
    expect(viaAi).to.equal(2);
  });
});

