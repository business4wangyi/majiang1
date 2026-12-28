import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { TileSet } from '../../src/majiang/core/rule-types';
import { buildAiAdvice, BuildAiAdviceInput } from '../../src/majiang/strategy/heuristics/ai-advisor';
import { evaluateRonVsTsumo } from '../../src/majiang/strategy/heuristics/call-evaluator';
import { AIPlayer } from '../../src/majiang/strategy/agents/ai-player';

function t(type: TileType, value: number, id: number): Tile {
  return new Tile(type, value, id);
}

describe('ai-advisor 纯函数 AI 顾问', () => {
  it('出牌态：应对重复牌种去重并输出最多 3 个候选与中文摘要', () => {
    const hand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 2, 2), t(TileType.WAN, 3, 3),
      t(TileType.TIAO, 2, 4), t(TileType.TIAO, 3, 5), t(TileType.TIAO, 4, 6),
      t(TileType.TONG, 5, 7), t(TileType.TONG, 6, 8), t(TileType.TONG, 7, 9),
      t(TileType.WAN, 5, 10), t(TileType.WAN, 5, 11),
      t(TileType.FENG, 4, 12), t(TileType.FENG, 4, 13), t(TileType.JIAN, 1, 14),
    ];

    const advice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'player_turn',
      handTiles: hand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [
        { seatLabel: '下家', discards: [], meldCount: 0 },
        { seatLabel: '对家', discards: [], meldCount: 0 },
        { seatLabel: '上家', discards: [], meldCount: 0 },
      ],
      tilesLeft: 60,
      ghost: null,
      availableActionIds: ['discard'],
      isRobbingKong: false,
      discardTingIndexes: new Set([13]),
    });

    expect(advice).to.not.equal(null);
    expect(advice!.recommendedAction).to.equal('discard');
    expect(advice!.recommendedTileIndex).to.equal(13);
    expect(advice!.candidates.length).to.be.at.most(3);
    const labels = advice!.candidates.map((c) => c.tileLabel);
    expect(new Set(labels).size).to.equal(labels.length);
    // 重复牌种去重必须严格取最右侧下标：四张八条（下标 9..12）+ 单张红中（下标 13），打八条听红中（3 张）远优于打红中（0 张）
    const dupHand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 2, 2), t(TileType.WAN, 3, 3),
      t(TileType.TIAO, 2, 4), t(TileType.TIAO, 3, 5), t(TileType.TIAO, 4, 6),
      t(TileType.TONG, 5, 7), t(TileType.TONG, 6, 8), t(TileType.TONG, 7, 9),
      t(TileType.TIAO, 8, 10), t(TileType.TIAO, 8, 11), t(TileType.TIAO, 8, 12),
      t(TileType.TIAO, 8, 13), t(TileType.JIAN, 1, 14),
    ];
    const dupAdvice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'player_turn',
      handTiles: dupHand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 60,
      ghost: null,
      availableActionIds: ['discard'],
      isRobbingKong: false,
      discardTingIndexes: new Set([9, 10, 11, 12]),
    });
    expect(dupAdvice).to.not.equal(null);
    expect(dupAdvice!.recommendedAction).to.equal('discard');
    expect(dupAdvice!.recommendedTileIndex).to.equal(12);
    expect(dupAdvice!.candidates[0].tileLabel).to.equal('八条');
    expect(dupAdvice!.candidates[0].tileIndex).to.equal(12);
    expect(advice!.candidates[0].tags).to.include('打出即听');
    expect(advice!.summary).to.be.a('string').and.not.empty;
  });

  it('出牌态：p1_ev 档位应输出 evScore', () => {
    const hand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 2, 2), t(TileType.WAN, 3, 3),
      t(TileType.TIAO, 2, 4), t(TileType.TIAO, 3, 5), t(TileType.TIAO, 4, 6),
      t(TileType.TONG, 5, 7), t(TileType.TONG, 6, 8), t(TileType.TONG, 7, 9),
      t(TileType.WAN, 5, 10), t(TileType.WAN, 5, 11),
      t(TileType.FENG, 4, 12), t(TileType.FENG, 4, 13), t(TileType.JIAN, 1, 14),
    ];
    const advice = buildAiAdvice({
      profileId: 'p1_ev',
      phase: 'player_turn',
      handTiles: hand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 48,
      ghost: null,
      availableActionIds: ['discard'],
      isRobbingKong: false,
      discardTingIndexes: new Set([13]),
    });

    expect(advice).to.not.equal(null);
    expect(advice!.profileId).to.equal('p1_ev');
    expect(advice!.candidates[0].evScore).to.be.a('number');
  });

  it('出牌态：legacy 档位应产出有效建议且按牌种去重最多 3 个候选', () => {
    const hand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 1, 2), t(TileType.WAN, 2, 3),
      t(TileType.WAN, 3, 4), t(TileType.WAN, 4, 5), t(TileType.WAN, 5, 6),
      t(TileType.TIAO, 5, 7), t(TileType.TIAO, 5, 8), t(TileType.TIAO, 6, 9),
      t(TileType.TONG, 9, 10), t(TileType.TONG, 9, 11),
      t(TileType.FENG, 1, 12), t(TileType.FENG, 2, 13), t(TileType.JIAN, 3, 14),
    ];
    const advice = buildAiAdvice({
      profileId: 'legacy',
      phase: 'player_turn',
      handTiles: hand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [
        { seatLabel: '下家', discards: [], meldCount: 0 },
      ],
      tilesLeft: 55,
      ghost: null,
      availableActionIds: ['discard'],
      isRobbingKong: false,
      discardTingIndexes: new Set(),
    });

    expect(advice).to.not.equal(null);
    expect(advice!.profileId).to.equal('legacy');
    expect(advice!.profileLabel).to.equal('经典旧 AI');
    expect(advice!.recommendedAction).to.equal('discard');
    expect(advice!.recommendedTileIndex).to.be.a('number');
    expect(advice!.candidates.length).to.be.at.least(1).and.at.most(3);
    const labels = advice!.candidates.map((c) => c.tileLabel);
    expect(new Set(labels).size).to.equal(labels.length);
    expect(advice!.candidates[0].evScore).to.equal(undefined);
  });

  it('出牌态：留鬼保护，手牌存在非鬼牌时不应推荐打出鬼牌', () => {
    const hand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 2, 2), t(TileType.WAN, 3, 3),
      t(TileType.TIAO, 2, 4), t(TileType.TIAO, 3, 5), t(TileType.TIAO, 4, 6),
      t(TileType.TONG, 5, 7), t(TileType.TONG, 6, 8), t(TileType.TONG, 7, 9),
      t(TileType.WAN, 5, 10), t(TileType.WAN, 5, 11),
      t(TileType.FENG, 4, 12), t(TileType.FENG, 4, 13), t(TileType.JIAN, 1, 14),
    ];
    // 把孤张红中设为鬼牌：虽然按普通牌看最孤立，但因是鬼牌绝不可优先推荐打出
    const ghost = { type: TileType.JIAN, value: 1 };

    for (const profileId of ['p1_enhanced', 'p1_ev', 'legacy'] as const) {
      const advice = buildAiAdvice({
        profileId,
        phase: 'player_turn',
        handTiles: hand,
        revealedSets: [],
        visibleDiscards: [],
        visibleMelds: [],
        opponents: [],
        tilesLeft: 50,
        ghost,
        availableActionIds: ['discard'],
        isRobbingKong: false,
        discardTingIndexes: new Set(),
      });

      expect(advice).to.not.equal(null);
      expect(advice!.recommendedAction).to.equal('discard');
      expect(advice!.recommendedTileIndex).to.not.equal(13);
      const recTile = hand[advice!.recommendedTileIndex!];
      expect(recTile.type === ghost.type && recTile.value === ghost.value).to.equal(false);
    }
  });

  it('出牌态：可自摸时最高优先级推荐 hu', () => {
    const hand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 2, 2), t(TileType.WAN, 3, 3),
      t(TileType.TIAO, 2, 4), t(TileType.TIAO, 3, 5), t(TileType.TIAO, 4, 6),
      t(TileType.TONG, 5, 7), t(TileType.TONG, 6, 8), t(TileType.TONG, 7, 9),
      t(TileType.WAN, 5, 10), t(TileType.WAN, 5, 11),
      t(TileType.FENG, 1, 12), t(TileType.FENG, 1, 13), t(TileType.FENG, 1, 14),
    ];
    const advice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'player_turn',
      handTiles: hand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 40,
      ghost: null,
      availableActionIds: ['hu', 'discard'],
      isRobbingKong: false,
      discardTingIndexes: new Set(),
    });
    expect(advice!.recommendedAction).to.equal('hu');
    expect(advice!.summary).to.include('自摸');
    expect(advice!.candidates.length).to.be.at.least(1);
    expect(advice!.candidates[0].kind).to.equal('hu');
  });

  it('出牌态：可暗杠/补杠时，通过评估应推荐 gang，未通过时应推打牌并给出 extraNote', () => {
    // 场景 A：四张东风暗杠后仍为稳健听牌形，shouldGang 应为 true
    const anGangHand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 2, 2), t(TileType.WAN, 3, 3),
      t(TileType.TIAO, 2, 4), t(TileType.TIAO, 3, 5), t(TileType.TIAO, 4, 6),
      t(TileType.TONG, 5, 7), t(TileType.TONG, 6, 8),
      t(TileType.WAN, 5, 9), t(TileType.WAN, 5, 10),
      t(TileType.FENG, 1, 11), t(TileType.FENG, 1, 12), t(TileType.FENG, 1, 13), t(TileType.FENG, 1, 14),
    ];
    const gangAdvice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'player_turn',
      handTiles: anGangHand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 50,
      ghost: null,
      availableActionIds: ['gang', 'discard'],
      isRobbingKong: false,
      discardTingIndexes: new Set(),
    });

    expect(gangAdvice).to.not.equal(null);
    expect(gangAdvice!.recommendedAction).to.equal('gang');
    expect(gangAdvice!.recommendedTileIndex).to.equal(null);
    expect(gangAdvice!.candidates[0].kind).to.equal('gang');
    expect(gangAdvice!.candidates[0].isRecommended).to.equal(true);
    expect(gangAdvice!.candidates.length).to.be.at.most(3);
    expect(gangAdvice!.extraNote).to.equal(null);

    // 场景 B：中后盘对手已 2 副露，未听牌时补杠危险中张 5 万 → shouldGang 拦截，转推打牌并输出 extraNote
    const buGangHand = [
      t(TileType.WAN, 5, 1), // 可补杠的 5 万
      t(TileType.WAN, 2, 2), t(TileType.WAN, 8, 3),
      t(TileType.TIAO, 3, 4), t(TileType.TIAO, 4, 5),
      t(TileType.TONG, 6, 6), t(TileType.TONG, 7, 7),
      t(TileType.TONG, 9, 8), t(TileType.TONG, 9, 9),
      t(TileType.FENG, 1, 10), t(TileType.JIAN, 2, 11),
    ];
    const pengSet: TileSet = {
      type: 'PENG',
      tiles: [t(TileType.WAN, 5, 101), t(TileType.WAN, 5, 102), t(TileType.WAN, 5, 103)],
    };
    const rejectGangAdvice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'player_turn',
      handTiles: buGangHand,
      revealedSets: [pengSet],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [
        { seatLabel: '上家', discards: [], meldCount: 2 },
      ],
      tilesLeft: 32,
      ghost: null,
      availableActionIds: ['gang', 'discard'],
      isRobbingKong: false,
      discardTingIndexes: new Set(),
    });

    expect(rejectGangAdvice).to.not.equal(null);
    expect(rejectGangAdvice!.recommendedAction).to.equal('discard');
    expect(rejectGangAdvice!.recommendedTileIndex).to.be.a('number');
    expect(rejectGangAdvice!.extraNote).to.be.a('string').and.include('杠');
  });

  it('响应态：抢杠胡时必推 hu 并写明抢杠胡', () => {
    const hand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 2, 2), t(TileType.WAN, 3, 3),
      t(TileType.TIAO, 2, 4), t(TileType.TIAO, 3, 5), t(TileType.TIAO, 4, 6),
      t(TileType.TONG, 5, 7), t(TileType.TONG, 6, 8), t(TileType.TONG, 7, 9),
      t(TileType.WAN, 5, 10), t(TileType.WAN, 5, 11),
      t(TileType.FENG, 1, 12), t(TileType.FENG, 1, 13),
    ];
    const advice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'response_window',
      handTiles: hand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 30,
      ghost: null,
      availableActionIds: ['hu', 'pass'],
      responseTile: t(TileType.FENG, 1, 99),
      isRobbingKong: true,
      discardTingIndexes: new Set(),
    });
    expect(advice!.recommendedAction).to.equal('hu');
    expect(advice!.summary).to.include('抢杠胡');
  });

  it('响应态：通过鸣牌门控时应推荐 peng 或多组合 chi（并返回 recommendedChiIndex）', () => {
    // 场景 A：碰后即听牌且两面好形 → 推荐 peng
    const pengHand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 2, 2), t(TileType.WAN, 3, 3),
      t(TileType.TIAO, 4, 4), t(TileType.TIAO, 5, 5),
      t(TileType.TONG, 5, 6), t(TileType.TONG, 6, 7), t(TileType.TONG, 7, 8),
      t(TileType.WAN, 8, 9), t(TileType.WAN, 8, 10),
      t(TileType.FENG, 1, 11), t(TileType.FENG, 1, 12),
      t(TileType.JIAN, 1, 13),
    ];
    const pengAdvice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'response_window',
      handTiles: pengHand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 48,
      ghost: null,
      availableActionIds: ['peng', 'pass'],
      responseTile: t(TileType.FENG, 1, 99),
      isRobbingKong: false,
      discardTingIndexes: new Set(),
    });
    expect(pengAdvice).to.not.equal(null);
    expect(pengAdvice!.recommendedAction).to.equal('peng');
    expect(pengAdvice!.recommendedChiIndex).to.equal(null);
    expect(pengAdvice!.candidates.some((c) => c.kind === 'pass')).to.equal(true);

    // 场景 B：多组吃法（手中有 2万 3万 5万 6万，上家打出 4万，可吃 234万 / 345万 / 456万）
    // 选吃后能留出两面听牌，应推荐 chi 且给出非空 recommendedChiIndex
    const chiHand = [
      t(TileType.WAN, 2, 1), t(TileType.WAN, 3, 2), t(TileType.WAN, 5, 3), t(TileType.WAN, 6, 4),
      t(TileType.TIAO, 2, 5), t(TileType.TIAO, 3, 6), t(TileType.TIAO, 4, 7),
      t(TileType.TONG, 5, 8), t(TileType.TONG, 6, 9), t(TileType.TONG, 7, 10),
      t(TileType.WAN, 9, 11), t(TileType.WAN, 9, 12),
      t(TileType.JIAN, 3, 13),
    ];
    const chiAdvice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'response_window',
      handTiles: chiHand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 48,
      ghost: null,
      availableActionIds: ['chi', 'pass'],
      responseTile: t(TileType.WAN, 4, 98),
      isRobbingKong: false,
      discardTingIndexes: new Set(),
    });
    expect(chiAdvice).to.not.equal(null);
    expect(chiAdvice!.recommendedAction).to.equal('chi');
    expect(chiAdvice!.recommendedChiIndex).to.be.a('number');
    expect(chiAdvice!.candidates[0].kind).to.equal('chi');
    expect(chiAdvice!.candidates[0].chiCombinationIndex).to.equal(chiAdvice!.recommendedChiIndex);
  });

  it('响应态：鸣牌未通过 callQualityGate 时应推荐 pass 并给出中文原因', () => {
    // 门清 1 向听七对子（已有 5 对），碰牌会破门清丢 24 分大牌，callQualityGate 应拒绝碰并推荐过
    const sevenPairsHand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 1, 2),
      t(TileType.WAN, 9, 3), t(TileType.WAN, 9, 4),
      t(TileType.TIAO, 2, 5), t(TileType.TIAO, 2, 6),
      t(TileType.TONG, 4, 7), t(TileType.TONG, 4, 8),
      t(TileType.FENG, 1, 9), t(TileType.FENG, 1, 10),
      t(TileType.FENG, 3, 11), t(TileType.JIAN, 1, 12), t(TileType.JIAN, 2, 13),
    ];
    const advice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'response_window',
      handTiles: sevenPairsHand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 50,
      ghost: null,
      availableActionIds: ['peng', 'pass'],
      responseTile: t(TileType.WAN, 1, 97),
      isRobbingKong: false,
      discardTingIndexes: new Set(),
    });

    expect(advice).to.not.equal(null);
    expect(advice!.recommendedAction).to.equal('pass');
    expect(advice!.summary).to.include('过');
    expect(advice!.candidates[0].kind).to.equal('pass');
    expect(advice!.candidates[0].isRecommended).to.equal(true);
    expect(advice!.candidates[0].reason).to.be.a('string').and.not.empty;
    const rejectedPeng = advice!.candidates.find((c) => c.kind === 'peng');
    expect(rejectedPeng).to.not.equal(undefined);
    expect(rejectedPeng!.isRecommended).to.equal(false);
    expect(rejectedPeng!.reason).to.be.a('string').and.not.empty;
  });

  it('出牌态：多副露残局对手威胁应触发 defense 攻守态', () => {
    const hand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 4, 2), t(TileType.WAN, 8, 3),
      t(TileType.TIAO, 1, 4), t(TileType.TIAO, 5, 5), t(TileType.TIAO, 9, 6),
      t(TileType.TONG, 2, 7), t(TileType.TONG, 6, 8), t(TileType.TONG, 9, 9),
      t(TileType.FENG, 1, 10), t(TileType.FENG, 2, 11), t(TileType.FENG, 3, 12),
      t(TileType.JIAN, 1, 13), t(TileType.JIAN, 2, 14),
    ];
    const advice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'player_turn',
      handTiles: hand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [
        { seatLabel: '对家', discards: [t(TileType.JIAN, 2, 88)], meldCount: 2 },
      ],
      tilesLeft: 20,
      ghost: null,
      availableActionIds: ['discard'],
      isRobbingKong: false,
      discardTingIndexes: new Set(),
    });
    expect(advice!.stance).to.equal('defense');
    expect(advice!.stanceReason).to.include('对家');
  });

  it('响应态：legacy 档位鸣牌不降向听时，文案不得误写为“向听降至”', () => {
    // 七对子 1 向听手牌，碰一万后退为普通牌型（向听数不降反升）
    const sevenPairsHand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 1, 2),
      t(TileType.WAN, 9, 3), t(TileType.WAN, 9, 4),
      t(TileType.TIAO, 2, 5), t(TileType.TIAO, 2, 6),
      t(TileType.TONG, 4, 7), t(TileType.TONG, 4, 8),
      t(TileType.FENG, 1, 9), t(TileType.FENG, 1, 10),
      t(TileType.FENG, 3, 11), t(TileType.JIAN, 1, 12), t(TileType.JIAN, 2, 13),
    ];
    const advice = buildAiAdvice({
      profileId: 'legacy',
      phase: 'response_window',
      handTiles: sevenPairsHand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 50,
      ghost: null,
      availableActionIds: ['peng', 'pass'],
      responseTile: t(TileType.WAN, 1, 97),
      isRobbingKong: false,
      discardTingIndexes: new Set(),
    });
    expect(advice).to.not.equal(null);
    expect(advice!.recommendedAction).to.equal('peng');
    expect(advice!.candidates[0].shantenAfter!).to.be.greaterThan(advice!.currentShanten);
    expect(advice!.candidates[0].reason).to.not.include('降至');
    expect(advice!.summary).to.not.include('降至');
  });

  it('健壮性：可选数组字段在运行时缺失时应归一化兜底并正常输出建议', () => {
    const hand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 2, 2), t(TileType.WAN, 3, 3),
      t(TileType.TIAO, 2, 4), t(TileType.TIAO, 3, 5), t(TileType.TIAO, 4, 6),
      t(TileType.TONG, 5, 7), t(TileType.TONG, 6, 8), t(TileType.TONG, 7, 9),
      t(TileType.WAN, 5, 10), t(TileType.WAN, 5, 11),
      t(TileType.FENG, 4, 12), t(TileType.FENG, 4, 13), t(TileType.JIAN, 1, 14),
    ];
    const advice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'player_turn',
      handTiles: hand,
      revealedSets: undefined as unknown as TileSet[],
      visibleDiscards: undefined as unknown as Tile[],
      visibleMelds: undefined as unknown as Tile[],
      opponents: undefined as unknown as BuildAiAdviceInput['opponents'],
      tilesLeft: 50,
      ghost: null,
      availableActionIds: undefined as unknown as string[],
      isRobbingKong: false,
    });
    expect(advice).to.not.equal(null);
    expect(advice!.recommendedAction).to.equal('discard');
    expect(advice!.recommendedTileIndex).to.equal(13);
  });

  it('Fail-Safe：空手牌或异常输入不应抛错，返回 null', () => {
    const advice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'player_turn',
      handTiles: [],
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 30,
      ghost: null,
      availableActionIds: ['discard'],
      isRobbingKong: false,
      discardTingIndexes: new Set(),
    });
    expect(advice).to.equal(null);

    const invalidAdvice = buildAiAdvice(null as unknown as BuildAiAdviceInput);
    expect(invalidAdvice).to.equal(null);
  });

  it('响应态：早盘 3 张鬼牌宽听时应推荐过牌搏自摸，残局/高威胁/抢杠/窄听仍推荐胡', () => {
    // 复现真实对局手牌：三万 五万 六万 七万 七万 八万 六条 七条 四筒 五筒 九筒×3（本局鬼=九筒）
    const threeGhostHand = [
      t(TileType.WAN, 3, 1), t(TileType.WAN, 5, 2), t(TileType.WAN, 6, 3),
      t(TileType.WAN, 7, 4), t(TileType.WAN, 7, 5), t(TileType.WAN, 8, 6),
      t(TileType.TIAO, 6, 7), t(TileType.TIAO, 7, 8),
      t(TileType.TONG, 4, 9), t(TileType.TONG, 5, 10),
      t(TileType.TONG, 9, 11), t(TileType.TONG, 9, 12), t(TileType.TONG, 9, 13),
    ];
    const ghost = { type: TileType.TONG, value: 9 };
    const responseTile = t(TileType.TIAO, 8, 99);

    // 1) 早盘余牌 65、南家仅 1 副露 → 期望评估与辅助推荐均应过牌搏自摸
    const evalEarly = evaluateRonVsTsumo({
      handTiles: threeGhostHand,
      revealedSets: [],
      responseTile,
      visibleTiles: [],
      ghost,
      tilesLeft: 65,
      opponentMeldCounts: [1, 0, 0],
      isRobbingKong: false,
    });
    expect(evalEarly.shouldTakeRon).to.equal(false);
    expect(evalEarly.ghostCount).to.equal(3);
    expect(evalEarly.waitKindCount).to.be.at.least(9);
    expect(evalEarly.liveWaitCount).to.be.at.least(30);
    expect(evalEarly.passExpectedScore).to.be.greaterThan(evalEarly.ronExpectedScore * 1.35);

    const earlyAdvice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'response_window',
      handTiles: threeGhostHand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [
        { seatLabel: '南家', discards: [], meldCount: 1 },
        { seatLabel: '西家', discards: [], meldCount: 0 },
        { seatLabel: '北家', discards: [], meldCount: 0 },
      ],
      tilesLeft: 65,
      ghost,
      availableActionIds: ['hu', 'pass'],
      responseTile,
      isRobbingKong: false,
    });
    expect(earlyAdvice).to.not.equal(null);
    expect(earlyAdvice!.recommendedAction).to.equal('pass');
    expect(earlyAdvice!.summary).to.include('鬼牌');
    expect(earlyAdvice!.summary).to.include('自摸');
    expect(earlyAdvice!.candidates[0].kind).to.equal('pass');
    expect(earlyAdvice!.candidates[0].isRecommended).to.equal(true);
    expect(earlyAdvice!.candidates[1].kind).to.equal('hu');
    expect(earlyAdvice!.candidates[1].isRecommended).to.equal(false);

    // 2) 残局（余牌 18）即使手握 3 鬼也应直接点炮胡落袋为安
    const lateAdvice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'response_window',
      handTiles: threeGhostHand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 18,
      ghost,
      availableActionIds: ['hu', 'pass'],
      responseTile,
      isRobbingKong: false,
    });
    expect(lateAdvice!.recommendedAction).to.equal('hu');

    // 3) 对手高威胁（中盘余牌 40 且对手 2 副露）应直接点炮胡防被截胡
    const threatAdvice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'response_window',
      handTiles: threeGhostHand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [{ seatLabel: '下家', discards: [], meldCount: 2 }],
      tilesLeft: 40,
      ghost,
      availableActionIds: ['hu', 'pass'],
      responseTile,
      isRobbingKong: false,
    });
    expect(threatAdvice!.recommendedAction).to.equal('hu');

    // 4) 抢杠胡即使 3 鬼早盘也必须胡
    const robKongAdvice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'response_window',
      handTiles: threeGhostHand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 65,
      ghost,
      availableActionIds: ['hu', 'pass'],
      responseTile,
      isRobbingKong: true,
    });
    expect(robKongAdvice!.recommendedAction).to.equal('hu');

    // 5) 常规无鬼窄听（单钓东风）应直接点炮胡
    const narrowHand = [
      t(TileType.WAN, 1, 201), t(TileType.WAN, 2, 202), t(TileType.WAN, 3, 203),
      t(TileType.TIAO, 2, 204), t(TileType.TIAO, 3, 205), t(TileType.TIAO, 4, 206),
      t(TileType.TONG, 5, 207), t(TileType.TONG, 6, 208), t(TileType.TONG, 7, 209),
      t(TileType.WAN, 5, 210), t(TileType.WAN, 6, 211), t(TileType.WAN, 7, 212),
      t(TileType.FENG, 1, 213),
    ];
    const narrowAdvice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'response_window',
      handTiles: narrowHand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 60,
      ghost: null,
      availableActionIds: ['hu', 'pass'],
      responseTile: t(TileType.FENG, 1, 299),
      isRobbingKong: false,
    });
    expect(narrowAdvice!.recommendedAction).to.equal('hu');

    // 6) legacy 档位保持原基线行为（直接点炮胡）
    const legacyAdvice = buildAiAdvice({
      profileId: 'legacy',
      phase: 'response_window',
      handTiles: threeGhostHand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 65,
      ghost,
      availableActionIds: ['hu', 'pass'],
      responseTile,
      isRobbingKong: false,
    });
    expect(legacyAdvice!.recommendedAction).to.equal('hu');

    // 7) AIPlayer.decideRon 与策略保持一致：P1 早盘 3 鬼过牌搏自摸，残局或 legacy 照旧胡
    const p1Ai = new AIPlayer('测试AI');
    p1Ai.setDiscardStrategy('p1');
    p1Ai.handTiles = [...threeGhostHand];
    p1Ai.setGhostTile(ghost);
    p1Ai.setTableInfo({ tilesLeft: 65, opponentMeldCounts: [1, 0, 0] });
    expect(p1Ai.decideRon(responseTile)).to.equal(false);

    p1Ai.setTableInfo({ tilesLeft: 18, opponentMeldCounts: [1, 0, 0] });
    expect(p1Ai.decideRon(responseTile)).to.equal(true);

    p1Ai.setDiscardStrategy('legacy');
    p1Ai.setTableInfo({ tilesLeft: 65, opponentMeldCounts: [1, 0, 0] });
    expect(p1Ai.decideRon(responseTile)).to.equal(true);
  });
});
