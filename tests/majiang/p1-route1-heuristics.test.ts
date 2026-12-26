import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { TileSet } from '../../src/majiang/core/rule-types';
import { bestChiIndex, shouldGang, shouldPeng } from '../../src/majiang/strategy/heuristics/call-evaluator';
import { pickDiscardIndex, scoreDiscardCandidates } from '../../src/majiang/strategy/heuristics/discard-ranker';
import { DEFAULT_P1_PARAMS, P1Params } from '../../src/majiang/strategy/heuristics/p1-params';

const W = TileType.WAN;
const S = TileType.TIAO;
const P = TileType.TONG;
const F = TileType.FENG;
const J = TileType.JIAN;

let nextId = 1000;
const t = (type: TileType, value: number) => new Tile(type, value, nextId++);
const hand = (spec: Array<[TileType, number]>) => spec.map(([type, value]) => t(type, value));

describe('路线 1 · 方向 B（吃碰杠重构 callQualityGate）', () => {
  it('1 向听好形（有效牌充裕）在中盘碰进 1 张绝张听牌：关闭开关仍碰，开启开关拒碰', () => {
    // 13 张：345条 456筒 23万 56万 88万 东；手牌 1 向听，听牌前有效牌充裕（1/4/7万 + 8万），
    // 若碰 8万，须打东或拆 23/56万，这里构造碰 8万 后被迫单吊 1 张残余东（牌河已见 2 张东 + 手里 1 张 = 只剩 1 张）
    // 构造精确场景：123条 456筒 56万 78万 99万 东（1向听，进 4/7/6/9万 共 13+ 张）
    // 碰 9万 后剩 123条 456筒 56万 78万 东 -> 打任何一张都无法 0 向听；改为 23万 56万 123条 456筒 东东 南（1向听：进1/4/7万+东）
    // 碰东后剩 23万 56万 123条 456筒 南 -> 打南仍 1 向听。
    // 要让「碰后立刻听牌但只剩 1 张」：123条 456筒 23万 56万 8万 8万 9条(孤张) 不行；
    // 正确构造：123条 456筒 45万 67万 99万 东 -> 仍 4567万 两面。
    // 最简单精确构造：123条 456筒 45万 99筒 88万 1万 -> 进 3/6万 听 9筒/8万(双碰)，进 8万/9筒 听 3/6万(8张)。
    // 此时 beforeUkeire = 3万(4)+6万(4)+9筒(2)+8万(2)=12+。
    // 若此时别人打 9筒，碰 9筒 后剩 123条 456筒 45万 88万 1万 -> 打 1万 听 3/6万(若 3万已现4张、6万已现3张，则 afterUkeire = 1！)
    const h = hand([
      [S, 1], [S, 2], [S, 3],
      [P, 4], [P, 5], [P, 6],
      [W, 4], [W, 5],
      [P, 9], [P, 9],
      [W, 8], [W, 8],
      [W, 1],
    ]);
    // 场上已现：4 张 3万、3 张 6万（只剩 1 张 6万），2 张 2万、2 张 7万 保持 8万/9筒 之外仍有健康换听空间
    // 再给手牌加上 78条 两面替代 123条? 不，直接验证 beforeUkeire >= 12 且 afterUkeire === 1:
    // 用 45万 + 78条 + 99筒 + 88万 + 123筒 (13张)：before 有 3/6万(1) + 6/9条(8) + 8万(2) + 9筒(2) = 13!
    // 碰 9筒 后剩 45万 78条 88万 123筒 (11张) -> 打哪张都还是 1 向听，不是 0 向听。
    // 回到 123条 456筒 45万 99筒 88万 东 -> 如果 3万 已现 4 张、6万 已现 3 张，则 beforeUkeire 含 8万(2)+9筒(2)+6万(1)=5，
    // 要让 beforeUkeire >= 12 且碰后只剩 1 张听牌：用 45678万 组合！
    // 手牌：123条 456筒 4567万 88万 东（不对，4567万+88万+东=13张，已有 3 组面子+4567万+88万+东，这是 0 向听? 456+7+88+东=1向听，进 5/6/7/8万/东）
    // 更干净：123条 456筒 45万 56万 99筒 8万? -> 456万 + 5万 + 8万 + 99筒 (1向听)
    // 直接：123条 456筒 3456万 99筒 东 (13张):
    // 3456万 = 345+6 或 3+456，加上 99筒+东 = 1向听，进 2/3/4/5/6/7万 + 9筒 + 东 = 20+ 张有效牌！
    // 若碰 9筒 后剩 123条 456筒 3456万 东 -> 打 东 听 3/6万(若 3万已现3张、6万已现3张? 不，手里有1张3万1张6万，牌河各现2张则各剩1张，共2张；牌河现3张3万+2张6万则只剩1张6万!)
    const richHand = hand([
      [S, 1], [S, 2], [S, 3],
      [P, 4], [P, 5], [P, 6],
      [W, 3], [W, 4], [W, 5], [W, 6],
      [P, 9], [P, 9],
      [F, 1],
    ]);
    const visible = hand([
      [W, 3], [W, 3], [W, 3], // 3万全见（手里1+明3=4）
      [W, 6], [W, 6],         // 6万剩1张（手里1+明2=3）
      [F, 1], [F, 1],         // 东也已现2张（手里1+明2=3，改打3/6万单吊东同样仅剩1张）
    ]);
    const target = t(P, 9);

    // 关闭开关：只要 after.shanten < base && after.ukeire > 0 就碰
    expect(shouldPeng(richHand, [], target, null, visible, { callQualityGate: 0 })).to.equal(true);
    // 开启开关：中盘（tilesLeft=56）不该把 20+ 张有效牌的好 1 向听碰成只剩 1 张的绝张听牌
    expect(
      shouldPeng(richHand, [], target, null, visible, {
        callQualityGate: 1,
        tableInfo: { tilesLeft: 56, opponentMeldCounts: [0, 0, 0] },
      })
    ).to.equal(false);
    // 残局（tilesLeft=16）：急需抢听，即便只剩 1 张仍应碰
    expect(
      shouldPeng(richHand, [], target, null, visible, {
        callQualityGate: 1,
        tableInfo: { tilesLeft: 16, opponentMeldCounts: [1, 1, 0] },
      })
    ).to.equal(true);
  });

  it('1 向听碰进健康 6+ 张听牌：开启开关仍正常碰', () => {
    const richHand = hand([
      [S, 1], [S, 2], [S, 3],
      [P, 4], [P, 5], [P, 6],
      [W, 3], [W, 4], [W, 5], [W, 6],
      [P, 9], [P, 9],
      [F, 1],
    ]);
    const target = t(P, 9);
    // 3/6万 均未现，碰后听 3/6万 共 6 张活牌
    expect(
      shouldPeng(richHand, [], target, null, [], {
        callQualityGate: 1,
        tableInfo: { tilesLeft: 56, opponentMeldCounts: [0, 0, 0] },
      })
    ).to.equal(true);
  });

  it('暗杠/明杠会把听牌有效牌清空成 0 张死听：开启开关拒杠', () => {
    // 手牌 14 张：123条 456筒 789筒 4万 5万 5万 5万 5万
    // 打 5万 听 3/6万（若 4万全死? 改为 45555万 -> 打 4万 不行；改为 2345555万：打5万听 1/4万）
    // 更直接：123条 456筒 789筒 4万 5万 5万 5万 5万 (14张)：
    // 不杠打 4万 -> 123条 456筒 789筒 5555万 (缺雀头，听 5万=0张，不是好例子)
    // 用 123条 456筒 789筒 4万 5万 5万 5万 5万? 若改为 123条 456筒 3万 4万 5万 5万 5万 5万 9条 9条 (14张)：
    // 不杠打 5万 -> 123条 456筒 345万 55万 99条 (10张？14-1=13张，已有 3面子+2对子=听 5万/9条! 若9条现0张还有2张)
    // 再精确：123条 456筒 789筒 5万 5万 5万 5万 东 (14张，暗杠 5万 后剩 123条 456筒 789筒 东 = 单吊东)：
    // 如果牌河已现 3 张东（手里第 4 张东，0 张可胡！），而若不杠打 东 -> 听 5万? 不，5555万+9条(手14张)：
    // 123条 456筒 45万 5万 5万 5万 东 东（14张）：
    // - 不杠打 5万：123条 456筒 45万 55万 东东 -> 听 3万/6万 (各4张=8张！)
    // - 暗杠 5万：剩 123条 456筒 4万 东东 + [5555万] -> 听 4万（若牌河已现 3 张 4万，则 afterUkeire = 0 死听！）
    const h = hand([
      [S, 1], [S, 2], [S, 3],
      [P, 4], [P, 5], [P, 6],
      [W, 4], [W, 5], [W, 5], [W, 5], [W, 5],
      [F, 1], [F, 1],
      [P, 9], // 摸进 9筒，不杠打 9筒？不对，14张含 45555万+123条+456筒+东东=13张！再加1张9筒=14张 -> 1向听
    ]);
    // 换成精确 14 张听牌：123条 456筒 789条 4万 5万 5万 5万 5万 -> 缺雀头；
    // 123条 456筒 345万 5万 5万 5万 东 东 -> 已经胡了；
    // 123条 456筒 34万 5万 5万 5万 5万 东 东 (14张)：
    // Wait: 345万 + 555万 + 东东 = 已经胡了！
    // 想要「未胡但听牌」且含 4 张 5万：123条 456筒 24万 5万 5万 5万 5万 东 东 (14张)！
    // - 不杠打 5万：123条 456筒 24万 555万 东东 -> 听 3万 (4张活牌!)
    // - 暗杠 5万：剩 123条 456筒 24万 东东 + [5555万] -> 仍听 3万 (相同)
    // 想要「暗杠后失去有效牌」：123条 456筒 46万 5万 5万 5万 5万 9条 东 -> 14张:
    // 123条 456筒 4万 5万 5万 5万 5万 8条 9条 东 -> 1向听
    // 最简单直接的听牌掉张：123条 456筒 789筒 4万 5万 5万 5万 东 (13张) + 别人打 5万 (明杠)！
    // - 不杠（13张）：45万 + 55万 + 东 -> 1向听(缺雀头? 55万就是雀头！45万是两面，东是孤张 -> 1向听，进3/6万+4万+5万+东 = 13+张)
    // 改成 0 向听：123条 456筒 45万 5万 5万 9条 9条 9条 (13张) 别人打 5万：
    // - 不杠：45万+55万+999条 = 听 3/6万 (8张!)
    // - 明杠 5万：剩 123条 456筒 4万 999条 + [5555万] -> 单吊 4万！若牌河已现 3 张 4万，afterUkeire = 0 (死听)！
    const mingGangHand = hand([
      [S, 1], [S, 2], [S, 3],
      [P, 4], [P, 5], [P, 6],
      [S, 9], [S, 9], [S, 9],
      [W, 4], [W, 5], [W, 5], [W, 5],
    ]);
    const dead4W = hand([[W, 4], [W, 4], [W, 4]]);
    const target5W = t(W, 5);

    // 旧逻辑不看有效牌，只看向听 0 <= 0，竟然同意明杠进死听！
    expect(shouldGang(mingGangHand, [], target5W, null, dead4W, { callQualityGate: 0 })).to.equal(true);
    // 新逻辑发现明杠后有效牌归零（或大幅缩水），果断拒杠！
    expect(shouldGang(mingGangHand, [], target5W, null, dead4W, { callQualityGate: 1 })).to.equal(false);
    // 即便 4万 未死（剩 3 张），把 8 张两面听砍成 3 张单吊也应拒杠
    expect(shouldGang(mingGangHand, [], target5W, null, [], { callQualityGate: 1 })).to.equal(false);
  });

  it('补杠防抢杠风险：自己未听牌且对手已多副露进入中后盘时拒绝冒险补杠', () => {
    // 已有碰 5万，手里摸到第 4 张 5万，自己 1 向听
    const pengSet: TileSet = { type: 'PENG', tiles: hand([[W, 5], [W, 5], [W, 5]]) };
    const buHand = hand([
      [S, 2], [S, 3], [S, 4],
      [P, 2], [P, 3],
      [W, 7], [W, 8],
      [F, 1], [F, 1],
      [F, 2], // 孤张南，保持真正 1 向听（不会与 78万 凑顺子）
      [W, 5], // 刚摸到第4张5万可补杠
    ]);
    const fifth5W = buHand[buHand.length - 1];

    expect(
      shouldGang(buHand, [pengSet], fifth5W, null, [], {
        callQualityGate: 1,
        tableInfo: { tilesLeft: 40, opponentMeldCounts: [2, 1, 0] },
      })
    ).to.equal(false);
    // 对手无副露且尚在早盘时允许补杠拿杠番与补摸
    expect(
      shouldGang(buHand, [pengSet], fifth5W, null, [], {
        callQualityGate: 1,
        tableInfo: { tilesLeft: 66, opponentMeldCounts: [0, 0, 0] },
      })
    ).to.equal(true);
  });

  it('吃牌质量门槛：早盘门清 3 向听吃成低有效牌弱 2 向听，关闭开关仍吃，开启严格门槛拒吃', () => {
    // 13 张 3 向听：123条 12万 79条 99筒 东 南 西 北（1面子+1对+2搭=3向听）
    // 牌河已现 3 张 8条 与 2 张 9筒，吃 3万 后虽降到 2 向听但残手极差（有效牌远低于 16）
    const weakEarlyHand = hand([
      [S, 1], [S, 2], [S, 3],
      [W, 1], [W, 2],
      [S, 7], [S, 9],
      [P, 9], [P, 9],
      [F, 1], [F, 2], [F, 3], [F, 4],
    ]);
    const deadVisible = hand([
      [S, 8], [S, 8], [S, 8],
      [P, 9], [P, 9],
      [F, 1], [F, 1], [F, 2], [F, 2], [F, 3], [F, 3], [F, 4], [F, 4],
    ]);
    const idxOff = bestChiIndex(weakEarlyHand, [], t(W, 3), null, deadVisible, { callQualityGate: 0 });
    const idxOn = bestChiIndex(weakEarlyHand, [], t(W, 3), null, deadVisible, {
      callQualityGate: 2,
      tableInfo: { tilesLeft: 70, opponentMeldCounts: [0, 0, 0] },
    });
    expect(idxOff).to.equal(0);
    expect(idxOn).to.equal(-1);
  });
});

describe('路线 1 · 方向 C（听牌易胡度 waitEaseWeight 与中前盘改良 earlyShapeTiebreak）', () => {
  it('听牌易胡度：同样剩 2 张同番待牌时，优先留已现熟张幺九（1万）而非生张中张（4万）', () => {
    // 14 张纯单吊听牌：123条 456筒 789筒 678万 1万 4万 -> 打 4万 单吊 1万，打 1万 单吊 4万（均为 2 分鸡胡）
    // 设 1万 牌河已现 1 张（手里 1 张 => 剩 2 张）；4万 牌河已现 0 张、对手副露已现 1 张（手里 1 张 => 同样剩 2 张）
    const h = hand([
      [S, 1], [S, 2], [S, 3],
      [P, 4], [P, 5], [P, 6],
      [P, 7], [P, 8], [P, 9],
      [W, 6], [W, 7], [W, 8],
      [W, 1],
      [W, 4],
    ]);
    const visibleDiscards = hand([[W, 1]]);
    const visibleMelds = hand([[W, 4]]);
    const params: P1Params = { ...DEFAULT_P1_PARAMS, waitEaseWeight: 2 };
    const idx = pickDiscardIndex({
      handTiles: h,
      revealedSets: [],
      visibleDiscards,
      visibleMelds,
      params,
    });
    expect(h[idx].type).to.equal(W);
    expect(h[idx].value).to.equal(4);
  });

  it('听牌权威番分 EV：同向听多候选时，优先保留高番待牌（16分全带五）而非 2 分鸡胡', () => {
    const h = hand([
      [S, 1], [S, 2], [S, 3],
      [P, 4], [P, 5], [P, 6],
      [P, 7], [P, 8], [P, 9],
      [W, 2], [W, 3], [W, 4],
      [W, 1],
      [W, 5],
    ]);
    const idx = pickDiscardIndex({
      handTiles: h,
      revealedSets: [],
      visibleDiscards: hand([[W, 1]]),
      visibleMelds: hand([[W, 5]]),
      params: { ...DEFAULT_P1_PARAMS, waitEaseWeight: 1 },
    });
    // 打 1万 听 2万/5万（胡 5万 为 16 分全带五），远优于打 5万 听 1万/4万（仅 2 分鸡胡）
    expect(h[idx].type).to.equal(W);
    expect(h[idx].value).to.equal(1);
  });

  it('听牌易胡度不过度压过绝对张数：6 张中张两面仍胜过 2 张幺九单吊', () => {
    // 123条 456筒 789筒 5万 6万 1万 1万 东（14张）-> 打东听 4/7万（8张）；不该改打 5/6万 去单吊
    const h = hand([
      [S, 1], [S, 2], [S, 3],
      [P, 4], [P, 5], [P, 6],
      [P, 7], [P, 8], [P, 9],
      [W, 5], [W, 6],
      [W, 1], [W, 1],
      [F, 1],
    ]);
    const params: P1Params = { ...DEFAULT_P1_PARAMS, waitEaseWeight: 2 };
    const idx = pickDiscardIndex({ handTiles: h, revealedSets: [], visibleDiscards: [], params });
    expect(h[idx].type).to.equal(F);
  });

  it('中前盘改良 earlyShapeTiebreak=1：同向听同有效牌同危险度时，保留中张 5万 而打孤张东/1万', () => {
    // 2 向听手牌，让 东 与 5万 在打掉后具有相同向听与有效牌、且同样在牌河出现过（danger=0）
    // 123条 456筒 78条 23筒 99筒 5万 东 (14张)：
    // 已经有 5 个块（123条、456筒、78条、23筒、99筒），5万 和 东 都是多余浮张（打哪个都是 1 向听，且有效牌相同）
    const h = hand([
      [S, 1], [S, 2], [S, 3],
      [P, 4], [P, 5], [P, 6],
      [S, 7], [S, 8],
      [P, 2], [P, 3],
      [P, 9], [P, 9],
      [W, 5],
      [F, 1],
    ]);
    const visibleDiscards = hand([[W, 5], [F, 1]]);
    const params: P1Params = { ...DEFAULT_P1_PARAMS, earlyShapeTiebreak: 1 };
    // 即便传入旧版有 bug 的 legacyValue（给孤张东 +8、5万 +2），新破平也应丢弃孤张东而留 5万
    const idx = pickDiscardIndex(
      { handTiles: h, revealedSets: [], visibleDiscards, params },
      (_i, tile) => (tile.type === F ? 8 : 2)
    );
    expect(h[idx].type).to.equal(F);
  });

  it('中前盘改良 earlyShapeTiebreak=2：2~3 向听非防守时联络价值优先于生熟张危险度', () => {
    // 2 向听，手牌同时有孤张 1万（生张 danger=2）和 5万（已现熟张 danger=0），
    // 123条 456筒 79条 24筒 9万 9万 1万 5万 (14张，均打后 1 向听？改成 2 向听：去掉一组面子换散搭)
    const h = hand([
      [S, 1], [S, 2], [S, 3],
      [S, 7], [S, 9],
      [P, 2], [P, 4],
      [P, 7], [P, 9],
      [F, 2], [F, 2],
      [J, 1],
      [W, 1],
      [W, 5],
    ]);
    const visibleDiscards = hand([[W, 5]]); // 5万 已现（danger=0），1万 生张（danger=2），中 生张（danger=1）
    const scored0 = scoreDiscardCandidates({
      handTiles: h,
      revealedSets: [],
      visibleDiscards,
      defense: false,
      params: { ...DEFAULT_P1_PARAMS, earlyShapeTiebreak: 0 },
    });
    const scored2 = scoreDiscardCandidates({
      handTiles: h,
      revealedSets: [],
      visibleDiscards,
      defense: false,
      params: { ...DEFAULT_P1_PARAMS, earlyShapeTiebreak: 2 },
    });
    // 关闭开关时，因为 5万 danger=0，极易先打 5万；开启 earlyShapeTiebreak=2 时，2 向听绝不该先打活 5万，而应先打孤张中或 1万
    expect(scored0[0].tile.value === 5 && scored0[0].tile.type === W).to.equal(true);
    expect(scored2[0].tile.type === J || (scored2[0].tile.type === W && scored2[0].tile.value === 1)).to.equal(true);
  });

  it('中前盘改良 earlyShapeTiebreak 绝不拆字牌对子（东东）去留孤立中张（5万）', () => {
    const h14 = hand([
      [S, 1], [S, 2], [S, 3],
      [P, 4], [P, 5], [P, 6],
      [S, 7], [S, 8],
      [P, 2], [P, 3],
      [F, 1], [F, 1],
      [W, 5],
      [P, 9],
    ]);
    const idx = pickDiscardIndex({
      handTiles: h14,
      revealedSets: [],
      visibleDiscards: [],
      params: { ...DEFAULT_P1_PARAMS, earlyShapeTiebreak: 2 },
    });
    expect(h14[idx].type).to.not.equal(F);
  });
});

describe('路线 1 · 方向 D（分家现物建模与中盘听牌防守 opponentDefenseModel）', () => {
  it('分家现物：对手 A 有 2 副露并打过 4万，对手 B 无副露打过 8万；开启模型应优先切对手 A 的现物 4万', () => {
    // 14 张 1 向听：123条 456筒 78条 23筒 99筒 4万 8万（4万 与 8万 均孤立不搭，打哪张都同向听同有效牌）
    const h = hand([
      [S, 1], [S, 2], [S, 3],
      [P, 4], [P, 5], [P, 6],
      [S, 7], [S, 8],
      [P, 2], [P, 3],
      [P, 9], [P, 9],
      [W, 4],
      [W, 8],
    ]);
    const oppA = {
      discards: hand([[W, 4]]),
      melds: [
        { type: 'CHI' as const, tiles: hand([[S, 4], [S, 5], [S, 6]]) },
        { type: 'PENG' as const, tiles: hand([[P, 1], [P, 1], [P, 1]]) },
      ],
    };
    const oppB = {
      discards: hand([[W, 8]]),
      melds: [],
    };
    const oppC = { discards: [], melds: [] };
    const idx = pickDiscardIndex({
      handTiles: h,
      revealedSets: [],
      visibleDiscards: [...oppA.discards, ...oppB.discards],
      visibleMelds: oppA.melds.flatMap((m) => m.tiles),
      opponentSnapshots: [oppA, oppB, oppC],
      tilesLeft: 48,
      params: { ...DEFAULT_P1_PARAMS, opponentDefenseModel: 1 },
    });
    expect(h[idx].type).to.equal(W);
    expect(h[idx].value).to.equal(4);
  });

  it('同有效牌面对 2 副露+明杠对手（残壁 48）：分家现物破平优先切现物东而非生张 5万', () => {
    const h = hand([
      [S, 1], [S, 2], [S, 3],
      [P, 4], [P, 5], [P, 6],
      [S, 7], [S, 8],
      [P, 2], [P, 3],
      [P, 9], [P, 9],
      [W, 5],
      [F, 1],
    ]);
    const oppThreat = {
      discards: hand([[F, 1]]), // 东已是该威胁家现物！
      melds: [
        { type: 'GANG' as const, tiles: hand([[P, 1], [P, 1], [P, 1], [P, 1]]) },
        { type: 'CHI' as const, tiles: hand([[S, 4], [S, 5], [S, 6]]) },
      ],
    };
    const idx = pickDiscardIndex({
      handTiles: h,
      revealedSets: [],
      visibleDiscards: [...oppThreat.discards],
      visibleMelds: oppThreat.melds.flatMap((m) => m.tiles),
      opponentSnapshots: [oppThreat, { discards: [], melds: [] }, { discards: [], melds: [] }],
      tilesLeft: 48,
      params: { ...DEFAULT_P1_PARAMS, opponentDefenseModel: 1 },
    });
    expect(h[idx].type).to.equal(F);
  });

  it('高威胁中盘弃和（opponentDefenseModel=2）：自己 2 向听且残壁 46 面对 2 副露对手，果断拆搭切现物保命而非硬推生张中张', () => {
    // 真正 2 向听手牌（1面子 123条 + 1对 99万 + 2搭 45万/79条 + 散牌 1万/2筒/5筒/9筒）：
    // 4万 已是全桌现物；正常进攻会留 45万 两面，中盘弃和则果断拆 45万 切安全现物 4万！
    const h = hand([
      [S, 1], [S, 2], [S, 3],
      [W, 4], [W, 5],
      [S, 7], [S, 9],
      [W, 9], [W, 9],
      [W, 1],
      [P, 2],
      [P, 5],
      [P, 9],
      [S, 5],
    ]);
    const oppThreat = {
      discards: hand([[W, 4]]),
      melds: [
        { type: 'PENG' as const, tiles: hand([[P, 1], [P, 1], [P, 1]]) },
        { type: 'CHI' as const, tiles: hand([[W, 1], [W, 2], [W, 3]]) },
      ],
    };
    const oppB = { discards: hand([[W, 4]]), melds: [] };
    const oppC = { discards: hand([[W, 4]]), melds: [] };
    // 关闭开关：残壁 46 > 24 不触发旧防守，照常保留 45万 两面（不打 4万）
    const idxOff = pickDiscardIndex({
      handTiles: h,
      revealedSets: [],
      visibleDiscards: [...oppThreat.discards, ...oppB.discards, ...oppC.discards],
      visibleMelds: oppThreat.melds.flatMap((m) => m.tiles),
      opponentSnapshots: [oppThreat, oppB, oppC],
      tilesLeft: 46,
      params: { ...DEFAULT_P1_PARAMS, opponentDefenseModel: 0 },
    });
    expect(h[idxOff].type === W && h[idxOff].value === 4).to.equal(false);

    // 开启高威胁弃和：2 向听对 2 副露对手（残壁 46 ≤ 48），果断拆 45万 切全桌现物 4万保命
    const idxFold = pickDiscardIndex({
      handTiles: h,
      revealedSets: [],
      visibleDiscards: [...oppThreat.discards, ...oppB.discards, ...oppC.discards],
      visibleMelds: oppThreat.melds.flatMap((m) => m.tiles),
      opponentSnapshots: [oppThreat, oppB, oppC],
      tilesLeft: 46,
      params: { ...DEFAULT_P1_PARAMS, opponentDefenseModel: 2 },
    });
    expect(h[idxFold].type).to.equal(W);
    expect(h[idxFold].value).to.equal(4);
  });
});
