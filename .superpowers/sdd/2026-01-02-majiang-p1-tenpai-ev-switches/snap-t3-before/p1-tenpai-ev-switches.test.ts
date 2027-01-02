import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import {
  compareDiscardCandidates,
  DiscardCandidateScore,
} from '../../src/majiang/strategy/heuristics/discard-ranker';
import { DEFAULT_P1_PARAMS } from '../../src/majiang/strategy/heuristics/p1-params';

let nextId = 1;
const dummyTile = () => new Tile(TileType.WAN, 5, nextId++);

const cand = (
  index: number,
  waitEaseScore: number,
  danger: number,
  extra: Partial<DiscardCandidateScore> = {}
): DiscardCandidateScore => ({
  index,
  tile: dummyTile(),
  shantenAfter: 0,
  ukeire: 4,
  danger,
  legacyValue: 0,
  waitEaseScore,
  ...extra,
});

describe('p1-tenpai-ev-switches · 第一刀听牌近分先避炮', () => {
  it('开关关时双方听牌近分仍由更高听期望胜出', () => {
    const a = cand(0, 8.2, 2);
    const b = cand(1, 8.0, 0);
    expect(compareDiscardCandidates(a, b, false, { ...DEFAULT_P1_PARAMS, tenpaiNearSafe: 0 })).to.be.below(0);
  });

  it('开关开时双方听牌近分改打更安全的张', () => {
    const a = cand(0, 8.2, 2);
    const b = cand(1, 8.0, 0);
    expect(compareDiscardCandidates(a, b, false, { ...DEFAULT_P1_PARAMS, tenpaiNearSafe: 1 })).to.be.above(0);
  });

  it('开关开但听期望差得远时仍由更高听期望胜出', () => {
    const a = cand(0, 12, 2);
    const b = cand(1, 6, 0);
    expect(compareDiscardCandidates(a, b, false, { ...DEFAULT_P1_PARAMS, tenpaiNearSafe: 1 })).to.be.below(0);
  });

  it('开关开时相对差不超过一成也视为接近并改打更安全的张', () => {
    // |20-18.5|=1.5>1，相对差 1.5/20=0.075≤0.1
    const a = cand(0, 20, 2);
    const b = cand(1, 18.5, 0);
    expect(compareDiscardCandidates(a, b, false, { ...DEFAULT_P1_PARAMS, tenpaiNearSafe: 1 })).to.be.above(0);
  });

  it('开关开时近分但危险度相同仍由更高听期望胜出', () => {
    const a = cand(0, 8.2, 1);
    const b = cand(1, 8.0, 1);
    expect(compareDiscardCandidates(a, b, false, { ...DEFAULT_P1_PARAMS, tenpaiNearSafe: 1 })).to.be.below(0);
  });

  it('防守排序即使听期望接近也不插入第一刀', () => {
    const a = cand(0, 8.2, 2, { ukeire: 20 });
    const b = cand(1, 8.0, 0, { ukeire: 10 });
    expect(
      compareDiscardCandidates(a, b, true, {
        ...DEFAULT_P1_PARAMS,
        tenpaiNearSafe: 1,
        defenseDangerWeight: 1,
      })
    ).to.be.below(0);
  });

  it('中盘弃和排序即使听期望接近也不插入第一刀', () => {
    const a = cand(0, 8.2, 2);
    const b = cand(1, 8.0, 0);
    expect(
      compareDiscardCandidates(a, b, false, { ...DEFAULT_P1_PARAMS, tenpaiNearSafe: 1 }, true)
    ).to.be.below(0);
  });
});
