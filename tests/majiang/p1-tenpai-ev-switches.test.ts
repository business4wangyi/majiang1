import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { TileSet } from '../../src/majiang/core/rule-types';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import { calculateShanten } from '../../src/majiang/core/shanten';
import { bestChiIndex } from '../../src/majiang/strategy/heuristics/call-evaluator';
import {
  compareDiscardCandidates,
  countWaitEaseForHand,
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

describe('p1-tenpai-ev-switches · 第三刀 听期望按剩余巡数折算', () => {
  // 合成 12 对 8 / 有效听张 12 对 4：残局 turns=1 时折算分仍与听期望同序，改用真实听牌手
  const tenpaiTiles = () =>
    oneShantenHand([
      [S, 1], [S, 2], [S, 3],
      [P, 4], [P, 5], [P, 6],
      [P, 7], [P, 8], [P, 9],
      [W, 1], [W, 2], [W, 2], [W, 3], [W, 4],
    ]);

  const pickOf = (tilesLeft: number | undefined, waitTurnsScale: number) => {
    const tiles = tenpaiTiles();
    const scores = scoreDiscardCandidates({
      handTiles: tiles,
      revealedSets: [],
      tilesLeft,
      params: { ...DEFAULT_P1_PARAMS, waitTurnsScale },
    });
    return { tiles, best: scores[0], scores };
  };

  it('开关关时双方听牌仍由更高听期望胜出', () => {
    const a = cand(0, 12, 1, { ukeire: 12 });
    const b = cand(1, 8, 1, { ukeire: 4 });
    expect(compareDiscardCandidates(a, b, false, { ...DEFAULT_P1_PARAMS, waitTurnsScale: 0 })).to.be.below(0);
  });

  it('开关关时真实听牌手残局与早盘选张相同', () => {
    const off4 = pickOf(4, 0);
    const off80 = pickOf(80, 0);
    expect(off4.best.tile.type).to.equal(off80.best.tile.type);
    expect(off4.best.tile.value).to.equal(off80.best.tile.value);
    expect(off4.best.shantenAfter).to.equal(0);
  });

  it('开关开时残局与早盘允许选出不同张', () => {
    const on4 = pickOf(4, 1);
    const on80 = pickOf(80, 1);
    expect(on4.best.shantenAfter).to.equal(0);
    expect(on80.best.shantenAfter).to.equal(0);
    const same =
      on4.best.tile.type === on80.best.tile.type && on4.best.tile.value === on80.best.tile.value;
    expect(same).to.equal(false);
  });

  it('开关开且不传余牌时打分不抛错', () => {
    expect(() =>
      scoreDiscardCandidates({
        handTiles: tenpaiTiles(),
        revealedSets: [],
        params: { ...DEFAULT_P1_PARAMS, waitTurnsScale: 1 },
      })
    ).to.not.throw();
  });

  it('开关开且不传余牌时折算分与余牌 50 相同', () => {
    const omitted = scoreDiscardCandidates({
      handTiles: tenpaiTiles(),
      revealedSets: [],
      params: { ...DEFAULT_P1_PARAMS, waitTurnsScale: 1 },
    });
    const fifty = scoreDiscardCandidates({
      handTiles: tenpaiTiles(),
      revealedSets: [],
      tilesLeft: 50,
      params: { ...DEFAULT_P1_PARAMS, waitTurnsScale: 1 },
    });
    const drop1 = (scores: DiscardCandidateScore[]) =>
      scores.find((s) => s.tile.type === W && s.tile.value === 1)!;
    expect(drop1(omitted).waitTurnScore).to.equal(drop1(fifty).waitTurnScore);
  });

  it('开关关时即使打出后听牌也不计算折算分', () => {
    const { scores } = pickOf(4, 0);
    expect(scores.every((s) => s.waitTurnScore === undefined)).to.equal(true);
  });

  it('开关开且打出后听牌折算分有值，非听牌候选不算', () => {
    const { scores } = pickOf(4, 1);
    const tenpai = scores.filter((s) => s.shantenAfter === 0);
    expect(tenpai.length).to.be.above(0);
    expect(tenpai.every((s) => typeof s.waitTurnScore === 'number')).to.equal(true);
    expect(scores.filter((s) => s.shantenAfter !== 0).every((s) => s.waitTurnScore === undefined)).to.equal(
      true
    );
  });

  it('第一刀接近仍比未折算听期望，即使第三刀同时打开', () => {
    const a = cand(0, 8.2, 2, { waitTurnScore: 0.01 });
    const b = cand(1, 8.0, 0, { waitTurnScore: 9 });
    expect(
      compareDiscardCandidates(a, b, false, {
        ...DEFAULT_P1_PARAMS,
        tenpaiNearSafe: 1,
        waitTurnsScale: 1,
      })
    ).to.be.above(0);
  });
});

const F = TileType.FENG;
const J = TileType.JIAN;
const chiHand = (spec: Array<[TileType, number]>) => spec.map(([t, v]) => new Tile(t, v, nextId++));
const chiKey = (t: Tile) => `${t.type}-${t.value}`;

/** 与 p1-params「多种吃法同降向听」同一手：吃 4万 后可打孤张听牌 */
const multiChiFixture = () => {
  const tiles = chiHand([
    [S, 2], [S, 3], [S, 4],
    [P, 2], [P, 3], [P, 4],
    [F, 1], [F, 1],
    [W, 2], [W, 3], [W, 5], [W, 6], [J, 1],
  ]);
  const target = new Tile(W, 4, nextId++);
  const noSeven = chiHand([[W, 7], [W, 7], [W, 7], [W, 7]]);
  return { tiles, target, noSeven };
};

function chiSeen(hand: Tile[], tile: Tile, visible: Tile[]): Map<string, number> {
  const seen = new Map<string, number>();
  const ids = new Set<number>();
  for (const t of [...hand, tile, ...visible]) {
    if (ids.has(t.id)) continue;
    ids.add(t.id);
    seen.set(chiKey(t), (seen.get(chiKey(t)) ?? 0) + 1);
  }
  return seen;
}

function chiDiscardSeen(discards: Tile[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of discards) m.set(chiKey(t), (m.get(chiKey(t)) ?? 0) + 1);
  return m;
}

/** 该吃法吃进后，所有能听牌的打法里最高的未折算听期望；不能听则 -Infinity */
function chiComboWaitEase(
  hand: Tile[],
  tile: Tile,
  visible: Tile[],
  discards: Tile[],
  chiIndex: number
): number {
  const combos = RuleEngine.findChiCombinations(hand, tile);
  const combo = combos[chiIndex];
  if (!combo) return Number.NEGATIVE_INFINITY;
  const rest11 = hand.filter((t) => !combo.includes(t));
  const postSets: TileSet[] = [{ type: 'CHI', tiles: [...combo, tile] }];
  const seen = chiSeen(hand, tile, visible);
  const dSeen = chiDiscardSeen(discards);
  let best = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < rest11.length; i++) {
    const rest = rest11.filter((_, j) => j !== i);
    if (calculateShanten(rest, 1, null) !== 0) continue;
    const we = countWaitEaseForHand(rest, postSets, 1, 0, seen, dSeen, null, 1, 0);
    if (we > best) best = we;
  }
  return best;
}

function legalChiIndexes(hand: Tile[], tile: Tile, visible: Tile[], discards: Tile[]): number[] {
  return RuleEngine.findChiCombinations(hand, tile)
    .map((_, i) => i)
    .filter((i) => Number.isFinite(chiComboWaitEase(hand, tile, visible, discards, i)));
}

describe('p1-tenpai-ev-switches · 第四刀 吃进听牌与出牌同一套听期望', () => {
  const onOpts = (discards: Tile[]) => ({
    callQualityGate: 1,
    waitEaseWeight: 1,
    chiTenpaiWaitEase: 1,
    visibleDiscards: discards,
  });

  it('开关关时7万绝张多种吃法下标与当前择优相同', () => {
    const { tiles, target, noSeven } = multiChiFixture();
    const current = bestChiIndex(tiles, [], target, null, noSeven);
    const off = bestChiIndex(tiles, [], target, null, noSeven, {
      callQualityGate: 1,
      waitEaseWeight: 1,
      chiTenpaiWaitEase: 0,
      visibleDiscards: noSeven,
    });
    expect(DEFAULT_P1_PARAMS.chiTenpaiWaitEase).to.equal(0);
    expect(off).to.equal(current);
  });

  it('开关开且7万绝张时选出组合打出后听期望不低于另一合法吃法', () => {
    const { tiles, target, noSeven } = multiChiFixture();
    const chosen = bestChiIndex(tiles, [], target, null, noSeven, onOpts(noSeven));
    const legal = legalChiIndexes(tiles, target, noSeven, noSeven);
    expect(legal.length).to.be.at.least(2);
    expect(legal).to.include(chosen);
    const chosenEase = chiComboWaitEase(tiles, target, noSeven, noSeven, chosen);
    for (const other of legal.filter((i) => i !== chosen)) {
      expect(chosenEase).to.be.at.least(chiComboWaitEase(tiles, target, noSeven, noSeven, other));
    }
  });

  it('开关开且同手无绝张时选出组合打出后听期望不低于另一合法吃法', () => {
    const { tiles, target } = multiChiFixture();
    const chosen = bestChiIndex(tiles, [], target, null, [], onOpts([]));
    const legal = legalChiIndexes(tiles, target, [], []);
    expect(legal.length).to.be.at.least(2);
    expect(legal).to.include(chosen);
    const chosenEase = chiComboWaitEase(tiles, target, [], [], chosen);
    for (const other of legal.filter((i) => i !== chosen)) {
      expect(chosenEase).to.be.at.least(chiComboWaitEase(tiles, target, [], [], other));
    }
  });
});


