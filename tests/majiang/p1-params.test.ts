import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { isDefenseMode } from '../../src/majiang/strategy/heuristics/defense-mode';
import {
  compareDiscardCandidates,
  DiscardCandidateScore,
  pickDiscardIndex,
} from '../../src/majiang/strategy/heuristics/discard-ranker';
import { DEFAULT_P1_PARAMS, P1_PARAM_SPACE, P1Params } from '../../src/majiang/strategy/heuristics/p1-params';

const W = TileType.WAN, S = TileType.TIAO, P = TileType.TONG, F = TileType.FENG, J = TileType.JIAN;
let nextId = 1;
const hand = (spec: Array<[TileType, number]>) => spec.map(([t, v]) => new Tile(t, v, nextId++));
const isHonor = (t: Tile) => t.type === F || t.type === J;

describe('p1-params · 默认值与搜索范围', () => {
  it('默认值与改造前写死的数一致', () => {
    expect(DEFAULT_P1_PARAMS).to.deep.equal({
      defenseTilesLeftMax: 24,
      defenseOpponentMeldsMin: 2,
      defenseOwnShantenMin: 2,
      dangerHonor: 1,
      dangerSuit: 2,
      dangerMiddle: 2,
      ukeireTolerance: 0,
      defenseDangerWeight: 0,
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
