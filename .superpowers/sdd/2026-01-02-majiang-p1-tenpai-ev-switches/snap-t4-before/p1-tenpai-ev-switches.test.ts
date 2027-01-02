import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import {
  compareDiscardCandidates,
  DiscardCandidateScore,
  scoreDiscardCandidates,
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

const W = TileType.WAN;
const S = TileType.TIAO;
const P = TileType.TONG;
const oneShantenHand = (spec: Array<[TileType, number]>) => spec.map(([t, v]) => new Tile(t, v, nextId++));

const oneShantenCand = (
  index: number,
  waitLookaheadScore: number,
  extra: Partial<DiscardCandidateScore> = {}
): DiscardCandidateScore => ({
  index,
  tile: dummyTile(),
  shantenAfter: 1,
  ukeire: 10,
  danger: 1,
  legacyValue: 0,
  waitLookaheadScore,
  ...extra,
});

describe('p1-tenpai-ev-switches · 第二刀 1 向听看将来听口质量', () => {
  // 与 p1-params 好形夹具同一手：打 7万 后为 1 向听
  const oneShantenTiles = () =>
    oneShantenHand([
      [W, 6], [W, 7], [W, 7],
      [S, 1], [S, 1], [S, 1], [S, 2], [S, 3],
      [P, 2], [P, 3], [P, 4], [P, 5], [P, 5], [P, 6],
    ]);

  it('开关关时双方 1 向听有效牌相同仍按下标序', () => {
    const a = oneShantenCand(0, 20);
    const b = oneShantenCand(1, 40);
    expect(DEFAULT_P1_PARAMS.shapeLookahead).to.equal(0);
    expect(
      compareDiscardCandidates(a, b, false, {
        ...DEFAULT_P1_PARAMS,
        oneShantenWaitLookahead: 0,
        shapeLookahead: 0,
      })
    ).to.be.below(0);
  });

  it('开关开且好形权重为 0 时有效牌接近则高前瞻分胜', () => {
    const a = oneShantenCand(0, 20);
    const b = oneShantenCand(1, 40);
    expect(DEFAULT_P1_PARAMS.shapeLookahead).to.equal(0);
    expect(
      compareDiscardCandidates(a, b, false, {
        ...DEFAULT_P1_PARAMS,
        oneShantenWaitLookahead: 1,
        shapeLookahead: 0,
      })
    ).to.be.above(0);
  });

  it('开关开且有效牌只差 1 张时仍由高前瞻分胜', () => {
    const a = oneShantenCand(0, 20, { ukeire: 11 });
    const b = oneShantenCand(1, 40, { ukeire: 10 });
    expect(
      compareDiscardCandidates(a, b, false, {
        ...DEFAULT_P1_PARAMS,
        oneShantenWaitLookahead: 1,
        shapeLookahead: 0,
      })
    ).to.be.above(0);
  });

  it('开关开但有效牌差得远时仍由更高有效牌胜出', () => {
    const a = oneShantenCand(0, 20, { ukeire: 20 });
    const b = oneShantenCand(1, 40, { ukeire: 10 });
    expect(
      compareDiscardCandidates(a, b, false, {
        ...DEFAULT_P1_PARAMS,
        oneShantenWaitLookahead: 1,
        shapeLookahead: 0,
      })
    ).to.be.below(0);
  });

  it('开关关时即使打出后 1 向听也不计算前瞻分', () => {
    const scores = scoreDiscardCandidates({
      handTiles: oneShantenTiles(),
      revealedSets: [],
      params: { ...DEFAULT_P1_PARAMS, oneShantenWaitLookahead: 0, shapeLookahead: 0 },
    });
    expect(scores.every((s) => s.waitLookaheadScore === undefined)).to.equal(true);
  });

  it('开关开且好形权重为 0 时打出后 1 向听前瞻分有值', () => {
    const scores = scoreDiscardCandidates({
      handTiles: oneShantenTiles(),
      revealedSets: [],
      params: { ...DEFAULT_P1_PARAMS, oneShantenWaitLookahead: 1, shapeLookahead: 0 },
    });
    const drop7 = scores.find((s) => s.tile.type === W && s.tile.value === 7)!;
    expect(drop7.shantenAfter).to.equal(1);
    expect(drop7.waitLookaheadScore).to.be.a('number');
    expect(drop7.waitLookaheadScore).to.not.equal(232);
    expect(scores.filter((s) => s.shantenAfter !== 1).every((s) => s.waitLookaheadScore === undefined)).to.equal(
      true
    );
  });
});
