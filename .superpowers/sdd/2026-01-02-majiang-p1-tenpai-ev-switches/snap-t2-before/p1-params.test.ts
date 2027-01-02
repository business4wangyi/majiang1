import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { isDefenseMode } from '../../src/majiang/strategy/heuristics/defense-mode';
import {
  compareDiscardCandidates,
  DiscardCandidateScore,
  pickDiscardIndex,
  scoreDiscardCandidates,
} from '../../src/majiang/strategy/heuristics/discard-ranker';
import { bestChiIndex, shouldPeng } from '../../src/majiang/strategy/heuristics/call-evaluator';
import { DEFAULT_P1_PARAMS, P1_PARAM_SPACE, P1Params } from '../../src/majiang/strategy/heuristics/p1-params';

const W = TileType.WAN, S = TileType.TIAO, P = TileType.TONG, F = TileType.FENG, J = TileType.JIAN;
let nextId = 1;
const hand = (spec: Array<[TileType, number]>) => spec.map(([t, v]) => new Tile(t, v, nextId++));
const isHonor = (t: Tile) => t.type === F || t.type === J;

describe('p1-params · 默认值与搜索范围', () => {
  it('默认值与当前已晋级线上配置一致', () => {
    expect(DEFAULT_P1_PARAMS).to.deep.equal({
      defenseTilesLeftMax: 24,
      defenseOpponentMeldsMin: 2,
      defenseOwnShantenMin: 2,
      dangerHonor: 1,
      dangerSuit: 2,
      dangerMiddle: 2,
      ukeireTolerance: 0,
      defenseDangerWeight: 0,
      shapeLookahead: 0,
      callQualityGate: 1,
      waitEaseWeight: 1,
      earlyShapeTiebreak: 1,
      opponentDefenseModel: 2,
      tenpaiNearSafe: 0,
      oneShantenWaitLookahead: 0,
      waitTurnsScale: 0,
      chiTenpaiWaitEase: 0,
    });
  });

  it('搜索范围与设计文档一致，且默认值落在范围内、在步长格点上', () => {
    expect(P1_PARAM_SPACE).to.deep.equal({
      defenseTilesLeftMax: { min: 12, max: 84, step: 4 },
      defenseOpponentMeldsMin: { min: 1, max: 3, step: 1 },
      defenseOwnShantenMin: { min: 1, max: 4, step: 1 },
      dangerHonor: { min: 0, max: 3, step: 1 },
      dangerSuit: { min: 1, max: 3, step: 1 },
      dangerMiddle: { min: 1, max: 5, step: 1 },
      ukeireTolerance: { min: 0, max: 4, step: 1 },
      defenseDangerWeight: { min: 0, max: 6, step: 1 },
      shapeLookahead: { min: 0, max: 4, step: 1 },
      callQualityGate: { min: 0, max: 2, step: 1 },
      waitEaseWeight: { min: 0, max: 2, step: 1 },
      earlyShapeTiebreak: { min: 0, max: 2, step: 1 },
      opponentDefenseModel: { min: 0, max: 3, step: 1 },
      tenpaiNearSafe: { min: 0, max: 1, step: 1 },
      oneShantenWaitLookahead: { min: 0, max: 1, step: 1 },
      waitTurnsScale: { min: 0, max: 1, step: 1 },
      chiTenpaiWaitEase: { min: 0, max: 1, step: 1 },
    });
    for (const k of Object.keys(P1_PARAM_SPACE) as Array<keyof P1Params>) {
      const { min, max, step } = P1_PARAM_SPACE[k];
      const v = DEFAULT_P1_PARAMS[k];
      expect(v >= min && v <= max && (v - min) % step === 0, k).to.equal(true);
    }
  });
});

describe('p1-params · 策略读参数', () => {
  it('防守开关读牌墙上限', () => {
    const input = { tilesLeft: 30, opponentMeldCounts: [2, 0, 0], ownShanten: 2 };
    expect(isDefenseMode(input)).to.equal(false);
    expect(isDefenseMode(input, { ...DEFAULT_P1_PARAMS, defenseTilesLeftMax: 32 })).to.equal(true);
  });

  it('危险度读字牌/数牌参数（防守时危险度排第一）', () => {
    const tiles = hand([
      [W, 1], [W, 4], [W, 7], [S, 2], [S, 5], [S, 8], [P, 3],
      [P, 6], [P, 9], [F, 1], [F, 2], [F, 3], [F, 4], [J, 1],
    ]);
    const pick = (params?: P1Params) =>
      tiles[pickDiscardIndex({ handTiles: tiles, revealedSets: [], visibleDiscards: [], defense: true, params })];
    expect(isHonor(pick())).to.equal(true);
    expect(isHonor(pick({ ...DEFAULT_P1_PARAMS, dangerHonor: 3, dangerSuit: 1 }))).to.equal(false);
  });

  it('有效牌容差：差距在容差内改看危险度', () => {
    const tile = new Tile(W, 5, nextId++);
    const a: DiscardCandidateScore = { index: 0, tile, shantenAfter: 1, ukeire: 20, danger: 2, legacyValue: 0 };
    const b: DiscardCandidateScore = { index: 1, tile, shantenAfter: 1, ukeire: 18, danger: 0, legacyValue: 0 };
    const cmp = (tol: number) => compareDiscardCandidates(a, b, false, { ...DEFAULT_P1_PARAMS, ukeireTolerance: tol });
    expect(cmp(0)).to.be.below(0);
    expect(cmp(1)).to.be.below(0);
    expect(cmp(2)).to.be.above(0);
  });

  it('4 档危险度区分中张与幺九（硬防守优先打幺九）', () => {
    const tiles = hand([
      [W, 1], [W, 1], [S, 2], [S, 3], [S, 4], [S, 6], [S, 7],
      [S, 8], [P, 5], [F, 1], [F, 2], [F, 3], [F, 4], [J, 1],
    ]);
    const params: P1Params = {
      ...DEFAULT_P1_PARAMS,
      dangerSuit: 1,
      dangerMiddle: 4,
      dangerHonor: 3,
      defenseDangerWeight: 0,
    };
    const chosen = tiles[pickDiscardIndex({
      handTiles: tiles,
      revealedSets: [],
      visibleDiscards: [],
      defense: true,
      params,
    })];
    expect(isHonor(chosen)).to.equal(false);
    expect(chosen.value === 1 || chosen.value === 9).to.equal(true);
  });

  it('软防守（defenseDangerWeight > 0）同向听折算', () => {
    const tile = new Tile(W, 5, nextId++);
    const a: DiscardCandidateScore = { index: 0, tile, shantenAfter: 1, ukeire: 20, danger: 3, legacyValue: 0 };
    const b: DiscardCandidateScore = { index: 1, tile, shantenAfter: 1, ukeire: 15, danger: 1, legacyValue: 0 };
    const cmp = (w: number) =>
      compareDiscardCandidates(a, b, true, { ...DEFAULT_P1_PARAMS, defenseDangerWeight: w });
    expect(cmp(2)).to.be.below(0);
    expect(cmp(3)).to.be.above(0);
  });

  it('软防守不拆向听 vs 硬防守拆向听', () => {
    const tile = new Tile(W, 5, nextId++);
    const a: DiscardCandidateScore = { index: 0, tile, shantenAfter: 1, ukeire: 10, danger: 4, legacyValue: 0 };
    const b: DiscardCandidateScore = { index: 1, tile, shantenAfter: 2, ukeire: 20, danger: 0, legacyValue: 0 };
    const cmp = (w: number) =>
      compareDiscardCandidates(a, b, true, { ...DEFAULT_P1_PARAMS, defenseDangerWeight: w });
    expect(cmp(3)).to.be.below(0);
    expect(cmp(0)).to.be.above(0);
  });
});

describe('p1-offense · 对手副露明牌与鸣牌有效牌择优', () => {
  it('对手副露明牌扣减已见牌，避免听死牌', () => {
    // 听牌二选一：打 东风 听 红中（单吊），打 红中 听 东风（单吊）
    const tiles = hand([
      [W, 2], [W, 3], [W, 4],
      [S, 2], [S, 3], [S, 4],
      [P, 2], [P, 3], [P, 4],
      [P, 7], [P, 8], [P, 9],
      [F, 1], [J, 1],
    ]);
    // 对手副露已经亮出 3 张 东风（加上手牌 1 张共 4 张，听 东风 是死听）
    const visibleMelds = hand([[F, 1], [F, 1], [F, 1]]);
    const idx = pickDiscardIndex({ handTiles: tiles, revealedSets: [], visibleDiscards: [], visibleMelds });
    expect(tiles[idx].type).to.equal(F);
    expect(tiles[idx].value).to.equal(1);
  });

  it('碰后有效牌为 0（死听）时放弃碰', () => {
    // 1 向听：碰 5万 后只剩单吊 东风 或 红中，但两者各有 3 张在场（加上手牌共 4 张 = 0 进张）
    const tiles = hand([
      [W, 2], [W, 3], [W, 4],
      [S, 2], [S, 3], [S, 4],
      [P, 2], [P, 3], [P, 4],
      [W, 5], [W, 5], [F, 1], [J, 1],
    ]);
    const target = new Tile(W, 5, nextId++);
    const deadVisible = hand([[F, 1], [F, 1], [F, 1], [J, 1], [J, 1], [J, 1]]);
    expect(shouldPeng(tiles, [], target, null, deadVisible)).to.equal(false);
    expect(shouldPeng(tiles, [], target, null, [])).to.equal(true);
  });

  it('多种吃法同降向听时，按剩余有效牌最多的吃法择优', () => {
    // 已有雀头 F1,F1 + 两面子 + W2,W3,W5,W6 + 孤张 J1（1 向听），吃 4万 后打 J1 听牌：
    // 吃 [2,3] 留 [5,6] 听 4/7万；吃 [5,6] 留 [2,3] 听 1/4万
    const tiles = hand([
      [S, 2], [S, 3], [S, 4],
      [P, 2], [P, 3], [P, 4],
      [F, 1], [F, 1],
      [W, 2], [W, 3], [W, 5], [W, 6], [J, 1],
    ]);
    const target = new Tile(W, 4, nextId++);
    const noSeven = hand([[W, 7], [W, 7], [W, 7], [W, 7]]);
    const noOne = hand([[W, 1], [W, 1], [W, 1], [W, 1]]);
    const idxNoSeven = bestChiIndex(tiles, [], target, null, noSeven);
    const idxNoOne = bestChiIndex(tiles, [], target, null, noOne);
    expect(idxNoSeven).to.not.equal(-1);
    expect(idxNoOne).to.not.equal(-1);
    expect(idxNoSeven).to.not.equal(idxNoOne);
  });
});

describe('p1-shape · 1 向听好形分（二步进张）', () => {
  // 打 7万 与打 5筒 都是 1 向听、有效牌都是 26；好形分 7万=232，5筒=253
  const tiles = () => hand([
    [W, 6], [W, 7], [W, 7],
    [S, 1], [S, 1], [S, 1], [S, 2], [S, 3],
    [P, 2], [P, 3], [P, 4], [P, 5], [P, 5], [P, 6],
  ]);
  const off: P1Params = { ...DEFAULT_P1_PARAMS, shapeLookahead: 0 };
  const on: P1Params = { ...DEFAULT_P1_PARAMS, shapeLookahead: 1 };
  const find = (scores: DiscardCandidateScore[], type: TileType, value: number) =>
    scores.find((s) => s.tile.type === type && s.tile.value === value)!;

  it('开关关闭：不算好形分，仍按有效牌打 7万', () => {
    const scores = scoreDiscardCandidates({ handTiles: tiles(), revealedSets: [], params: off });
    expect(scores.every((s) => s.shapeScore === undefined)).to.equal(true);
    expect([scores[0].tile.type, scores[0].tile.value]).to.deep.equal([W, 7]);
  });

  it('开关打开：同有效牌时选好形分高的 5筒，非 1 向听候选不算分', () => {
    const scores = scoreDiscardCandidates({ handTiles: tiles(), revealedSets: [], params: on });
    expect(find(scores, W, 7).ukeire).to.equal(find(scores, P, 5).ukeire);
    expect(find(scores, W, 7).shapeScore).to.equal(232);
    expect(find(scores, P, 5).shapeScore).to.equal(253);
    expect(scores.filter((s) => s.shantenAfter !== 1).every((s) => s.shapeScore === undefined)).to.equal(true);
    expect([scores[0].tile.type, scores[0].tile.value]).to.deep.equal([P, 5]);
  });

  it('好形权重为 1~4 时，有效牌相同的 5筒 都优先于 7万', () => {
    for (const w of [1, 2, 3, 4]) {
      const scores = scoreDiscardCandidates({ handTiles: tiles(), revealedSets: [], params: { ...on, shapeLookahead: w } });
      expect([scores[0].tile.type, scores[0].tile.value], `权重 ${w}`).to.deep.equal([P, 5]);
    }
  });

  it('好形权重为 0 时好形分不影响排序；权重大于 0 时好形高者胜', () => {
    const tile = new Tile(W, 5, nextId++);
    const a: DiscardCandidateScore = { index: 0, tile, shantenAfter: 1, ukeire: 20, danger: 0, legacyValue: 0, shapeScore: 100 };
    const b: DiscardCandidateScore = { index: 1, tile, shantenAfter: 1, ukeire: 20, danger: 0, legacyValue: 0, shapeScore: 120 };
    expect(compareDiscardCandidates(a, b, false, { ...on, shapeLookahead: 0 })).to.be.below(0);
    expect(compareDiscardCandidates(a, b, false, on)).to.be.above(0);
  });

  it('有效牌差距大时不被好形压过：综合分 44 胜过 34', () => {
    const tile = new Tile(W, 5, nextId++);
    const a: DiscardCandidateScore = { index: 0, tile, shantenAfter: 1, ukeire: 40, danger: 0, legacyValue: 0, shapeScore: 160 };
    const b: DiscardCandidateScore = { index: 1, tile, shantenAfter: 1, ukeire: 26, danger: 0, legacyValue: 0, shapeScore: 208 };
    expect(compareDiscardCandidates(a, b, false, on)).to.be.below(0);
  });

  it('综合分差距在容差内时先比危险度', () => {
    const tile = new Tile(W, 5, nextId++);
    const a: DiscardCandidateScore = { index: 0, tile, shantenAfter: 1, ukeire: 20, danger: 2, legacyValue: 0, shapeScore: 100 };
    const b: DiscardCandidateScore = { index: 1, tile, shantenAfter: 1, ukeire: 20, danger: 0, legacyValue: 0, shapeScore: 80 };
    expect(compareDiscardCandidates(a, b, false, { ...on, ukeireTolerance: 1 })).to.be.above(0);
  });

  it('防守模式忽略好形分；综合分与有效牌都相等时回落到下标', () => {
    const tile = new Tile(W, 5, nextId++);
    const a: DiscardCandidateScore = { index: 0, tile, shantenAfter: 1, ukeire: 20, danger: 0, legacyValue: 0, shapeScore: 100 };
    const b: DiscardCandidateScore = { index: 1, tile, shantenAfter: 1, ukeire: 18, danger: 0, legacyValue: 0, shapeScore: 120 };
    expect(compareDiscardCandidates(a, b, true, on)).to.be.below(0);
    expect(compareDiscardCandidates(a, b, true, { ...on, defenseDangerWeight: 2 })).to.be.below(0);
    expect(compareDiscardCandidates(a, { ...a, index: 1 }, false, on)).to.be.below(0);
  });
});
