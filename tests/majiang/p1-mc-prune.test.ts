import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { DiscardCandidateScore } from '../../src/majiang/strategy/heuristics/discard-ranker';
import { McAction, tileKey } from '../../src/majiang/strategy/mc/p1-mc-candidates';
import {
  pruneDiscardCandidates,
  shouldSkipDiscardSearch,
} from '../../src/majiang/strategy/mc/p1-mc-prune';

function tile(type: TileType, value: number, id: number): Tile {
  return new Tile(type, value, id);
}

function score(index: number, t: Tile, shantenAfter: number): DiscardCandidateScore {
  return {
    index,
    tile: t,
    shantenAfter,
    ukeire: 0,
    danger: 0,
    legacyValue: 0,
  };
}

function discard(t: Tile, handIndex: number): McAction {
  return { type: 'discard', tileKey: tileKey(t), handIndex };
}

describe('p1_mc 出牌剪枝', () => {
  const wan1 = tile(TileType.WAN, 1, 1);
  const wan2 = tile(TileType.WAN, 2, 2);
  const wan3 = tile(TileType.WAN, 3, 3);
  const wan4 = tile(TileType.WAN, 4, 4);
  const wan5 = tile(TileType.WAN, 5, 5);
  const ranked = [
    score(0, wan1, 1),
    score(1, wan2, 1),
    score(2, wan3, 2),
    score(3, wan4, 2),
    score(4, wan5, 3),
  ];
  const candidates = [wan1, wan2, wan3, wan4, wan5].map((t, i) => discard(t, i));

  it('keepTop 为 3 时只留排序前 3 种，且必须留下不在前 3 的上一代那张', () => {
    const fallback = discard(wan5, 4);
    const pruned = pruneDiscardCandidates({
      candidates,
      fallback,
      ranked,
      keepTop: 3,
    });
    const keys = pruned.map((a) => (a.type === 'discard' ? a.tileKey : ''));
    expect(keys).to.include.members([tileKey(wan1), tileKey(wan2), tileKey(wan3), tileKey(wan5)]);
    expect(keys).to.not.include(tileKey(wan4));
    expect(pruned).to.have.length(4);
  });

  it('其余牌打出后向听都比上一代差至少 1 时，应该整手跳过搜索', () => {
    const skipRanked = [
      score(0, wan1, 1),
      score(1, wan2, 2),
      score(2, wan3, 2),
    ];
    const skip = shouldSkipDiscardSearch({
      candidates: [discard(wan1, 0), discard(wan2, 1), discard(wan3, 2)],
      fallback: discard(wan1, 0),
      ranked: skipRanked,
      skipShantenGap: 1,
    });
    expect(skip).to.equal(true);
  });

  it('仍有另一种牌打出后向听与上一代相同，不得整手跳过', () => {
    const skip = shouldSkipDiscardSearch({
      candidates: [discard(wan1, 0), discard(wan2, 1), discard(wan3, 2)],
      fallback: discard(wan1, 0),
      ranked,
      skipShantenGap: 1,
    });
    expect(skip).to.equal(false);
  });

  it('非出牌候选不得按前 3 名裁剪', () => {
    const calls: McAction[] = [{ type: 'peng' }, { type: 'pass' }, { type: 'gang' }, { type: 'ron' }];
    const pruned = pruneDiscardCandidates({
      candidates: calls,
      fallback: { type: 'pass' },
      ranked,
      keepTop: 3,
    });
    expect(pruned).to.deep.equal(calls);
  });
});
