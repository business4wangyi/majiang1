import { Tile, TileType } from '../../core/tile';
import { Player, PlayerType } from '../../core/player';
import { TileSet } from '../../core/rule-types';
import { RuleEngine } from '../../core/rule-engine';
import { GhostIdentity, isGhostTile } from '../../core/ghost';
import { WinConditions } from '../../core/win-conditions/win-conditions-main';
import { calculateShanten, sevenPairsShanten } from '../../core/shanten';
import {
  countUkeireForHand,
  countWaitEaseForHand,
  evaluateTenpaiAuthoritativeEV,
  scoreHandShapeQuality,
} from './discard-ranker';

type Ghost = GhostIdentity | null;

export interface CallEvalOptions {
  /** 0 = 旧逻辑（唯降向听论）；1 = 标准鸣牌质量与杠风险控制；2 = 严格模式 */
  callQualityGate?: number;
  /** 分家防守档位（>=2 时处于高危中盘弃和态会抑制非听牌盲目吃碰） */
  opponentDefenseModel?: number;
  /** 桌面信息（用于早/中/残局判断与补杠抢杠风险控制） */
  tableInfo?: { tilesLeft: number; opponentMeldCounts: number[] } | null;
  /** 吃进听牌时改用与出牌同一套听期望：0 关闭，1 开启 */
  chiTenpaiWaitEase?: number;
  /** 听牌易胡度加权，与出牌 waitEaseWeight 同口径 */
  waitEaseWeight?: number;
  /** 牌河弃牌（仅用于听期望 discardSeen；副露仍走 visibleTiles） */
  visibleDiscards?: Tile[];
}

function isInDefenseFoldZone(
  defenseLevel: number,
  baseShanten: number,
  tableInfo?: { tilesLeft: number; opponentMeldCounts: number[] } | null
): boolean {
  if (defenseLevel < 2 || baseShanten < 2 || !tableInfo) return false;
  const maxOppMelds = Math.max(0, ...tableInfo.opponentMeldCounts);
  if (maxOppMelds >= 3 && tableInfo.tilesLeft <= 60) return true;
  if (maxOppMelds >= 2 && tableInfo.tilesLeft <= 50) return true;
  return false;
}

const sameKind = (a: Tile, b: Tile): boolean => a.type === b.type && a.value === b.value;
const tileKey = (t: Tile): string => `${t.type}-${t.value}`;
const isSuit = (t: Tile): boolean =>
  t.type === TileType.WAN || t.type === TileType.TIAO || t.type === TileType.TONG;
const isMiddleSuit = (t: Tile): boolean => isSuit(t) && t.value >= 2 && t.value <= 8;

function countSuits(tiles: Tile[], sets: TileSet[]): Set<TileType> {
  const suits = new Set<TileType>();
  for (const t of tiles) if (isSuit(t)) suits.add(t.type);
  for (const s of sets) for (const t of s.tiles) if (isSuit(t)) suits.add(t.type);
  return suits;
}

function buildSeen(hand: Tile[], sets: TileSet[], tile: Tile, visibleTiles?: Tile[]): Map<string, number> {
  const seen = new Map<string, number>();
  const all = [
    ...hand,
    ...sets.flatMap((s) => s.tiles),
    tile,
    ...(visibleTiles ?? []),
  ];
  for (const t of all) seen.set(tileKey(t), (seen.get(tileKey(t)) ?? 0) + 1);
  return seen;
}

/** 按 tile.id 去重构建已见牌计数（避免暗杠/补杠中手牌与 tile 重复计数、或明杠中 visibleTiles 已含弃牌导致双计） */
function buildSeenDedup(hand: Tile[], sets: TileSet[], tile: Tile, visibleTiles?: Tile[]): Map<string, number> {
  const seen = new Map<string, number>();
  const ids = new Set<number>();
  const all = [
    ...hand,
    ...sets.flatMap((s) => s.tiles),
    tile,
    ...(visibleTiles ?? []),
  ];
  for (const t of all) {
    if (ids.has(t.id)) continue;
    ids.add(t.id);
    seen.set(tileKey(t), (seen.get(tileKey(t)) ?? 0) + 1);
  }
  return seen;
}

function countDiscardSeen(visibleDiscards?: Tile[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of visibleDiscards ?? []) {
    const k = tileKey(t);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

type ChiTenpaiWaitCtx = {
  revealedSets: TileSet[];
  discardSeen: Map<string, number>;
  waitEaseWeight: number;
};

/** 鸣牌后还要打一张：返回打出后的最小向听、该最小向听下的最大有效牌数与最优残手；吃进听牌且第四刀打开时按未折算听期望选残手 */
function bestAfterDiscard(
  hand: Tile[],
  meldCount: number,
  ghost: Ghost,
  seen: Map<string, number>,
  chiWait?: ChiTenpaiWaitCtx
): { shanten: number; ukeire: number; bestRest: Tile[] } {
  let bestShanten = Infinity;
  let bestUkeire = 0;
  let bestWaitEase = -Infinity;
  let bestRest: Tile[] = hand;
  for (let i = 0; i < hand.length; i++) {
    const rest = hand.filter((_, j) => j !== i);
    const sh = calculateShanten(rest, meldCount, ghost);
    if (sh > bestShanten) continue;
    const uk = countUkeireForHand(rest, meldCount, sh, seen, ghost);
    if (chiWait && sh === 0) {
      const we = countWaitEaseForHand(
        rest,
        chiWait.revealedSets,
        meldCount,
        0,
        seen,
        chiWait.discardSeen,
        ghost,
        chiWait.waitEaseWeight
      );
      if (sh < bestShanten || we > bestWaitEase || (we === bestWaitEase && uk > bestUkeire)) {
        bestShanten = sh;
        bestUkeire = uk;
        bestWaitEase = we;
        bestRest = rest;
      }
      continue;
    }
    if (sh < bestShanten || uk > bestUkeire) {
      bestShanten = sh;
      bestUkeire = uk;
      bestWaitEase = -Infinity;
      bestRest = rest;
    }
  }
  return { shanten: bestShanten, ukeire: bestUkeire, bestRest };
}

/**
 * 吃/碰质量门槛（callQualityGate >= 1 启用）：
 * 避免为了形式上降 1 向听而把好形拆成绝张听牌、早盘破门清换来残废低有效牌手牌、或非听牌时强鸣第 3 门破坏缺一门（×4）。
 */
function passesCallQualityGate(params: {
  kind: 'peng' | 'chi';
  baseShanten: number;
  beforeUkeire: number;
  afterShanten: number;
  afterUkeire: number;
  isOpen: boolean;
  tilesLeft: number;
  gateLevel: number;
  breaksVoidSuit: boolean;
}): boolean {
  const {
    kind,
    baseShanten,
    beforeUkeire,
    afterShanten,
    afterUkeire,
    isOpen,
    tilesLeft,
    gateLevel,
    breaksVoidSuit,
  } = params;
  const strict = gateLevel >= 2;

  // 0. 缺一门保护：若原本手牌+副露主干已可保持 <=2 门，未进听牌前尽量不亮出第 3 门永久断掉缺一门（×4）
  if (breaksVoidSuit && afterShanten >= 1 && tilesLeft > 28) {
    if (strict || afterShanten >= 2 || afterUkeire < 12) return false;
  }

  // 1. 鸣进听牌（0 向听）：防止把健康 1 向听锁死进 1~2 张绝张听牌（残局急听除外）
  if (afterShanten === 0) {
    if (afterUkeire <= 1 && beforeUkeire >= (strict ? 8 : 12) && tilesLeft > 24) return false;
    if (strict && !isOpen && afterUkeire <= 2 && beforeUkeire >= 18 && tilesLeft > 36) return false;
    return true;
  }

  // 2. 2 向听 -> 1 向听：防止鸣成残废 1 向听（有效牌暴跌且基数很低）
  if (afterShanten === 1) {
    if (afterUkeire < (strict ? 8 : 6) && beforeUkeire >= afterUkeire * 2 && tilesLeft > 28) return false;
    if (kind === 'chi' && !isOpen && afterUkeire < (strict ? 10 : 8) && beforeUkeire >= (strict ? 18 : 22) && tilesLeft > 36) {
      return false;
    }
    return true;
  }

  // 3. 3+ 向听早盘降向听：未副露时避免早盘破门清换来弱 2 向听
  if (baseShanten >= 3) {
    if (!isOpen && tilesLeft > 36) {
      if (afterUkeire < (strict ? 16 : 12)) return false;
      if (afterUkeire * 2 < beforeUkeire) return false;
    } else if (afterUkeire < (strict ? 10 : 8) && beforeUkeire >= afterUkeire * 2 && tilesLeft > 28) {
      return false;
    }
  }
  return true;
}

/** 碰：默认碰后打一张的最优向听严格小于当前且有效牌 > 0；开启 callQualityGate 后追加有效牌质量、七对保护与权威番分 EV */
export function shouldPeng(
  hand: Tile[],
  sets: TileSet[],
  tile: Tile,
  ghost: Ghost,
  visibleTiles?: Tile[],
  options?: CallEvalOptions
): boolean {
  const used = hand.filter((t) => sameKind(t, tile)).slice(0, 2);
  if (used.length < 2) return false;
  const rest = hand.filter((t) => !used.includes(t));
  const seen = buildSeen(hand, sets, tile, visibleTiles);
  const baseShanten = calculateShanten(hand, sets.length, ghost);
  const after = bestAfterDiscard(rest, sets.length + 1, ghost, seen);
  if (!(after.shanten < baseShanten && after.ukeire > 0)) return false;

  const defenseLevel = options?.opponentDefenseModel ?? 0;
  if (after.shanten >= 1 && isInDefenseFoldZone(defenseLevel, baseShanten, options?.tableInfo)) {
    return false;
  }

  const gateLevel = options?.callQualityGate ?? 0;
  if (gateLevel <= 0) return true;

  const seenDedup = buildSeenDedup(hand, sets, tile, visibleTiles);
  const beforeUkeire = countUkeireForHand(hand, sets.length, baseShanten, seenDedup, ghost);
  const afterDedup = bestAfterDiscard(rest, sets.length + 1, ghost, seenDedup);
  if (afterDedup.shanten >= baseShanten || afterDedup.ukeire <= 0) return false;

  const tilesLeft = options?.tableInfo?.tilesLeft ?? 50;
  const postSets: TileSet[] = [...sets, { type: 'PENG', tiles: [...used, tile] }];
  const tenpaiEv =
    afterDedup.shanten === 0
      ? evaluateTenpaiAuthoritativeEV(afterDedup.bestRest, postSets, postSets.length, seenDedup, ghost)
      : null;

  // 门清 1 向听七对子（24 分大牌）：不为了 2 分鸡胡或非听牌而盲目碰牌破门清
  if (sets.length === 0 && !ghost && tilesLeft > 24 && sevenPairsShanten(hand) <= 1) {
    if (afterDedup.shanten >= 1 || (tenpaiEv !== null && tenpaiEv.maxScore <= 2)) return false;
  }

  // 碰进高番大牌听牌（权威得分 ≥ 8 分）直接放行，避免被纯张数门槛错杀
  if (tenpaiEv !== null && tenpaiEv.maxScore >= 8) return true;

  // 若不碰此门时其余手牌+已有副露 <=2 门且该门在手牌中只占这 2 张，则碰它会永久锁入第 3 门
  const otherSuits = countSuits(rest, sets);
  const breaksVoidSuit = isSuit(tile) && !otherSuits.has(tile.type) && otherSuits.size >= 2;

  return passesCallQualityGate({
    kind: 'peng',
    baseShanten,
    beforeUkeire,
    afterShanten: afterDedup.shanten,
    afterUkeire: afterDedup.ukeire,
    isOpen: sets.length > 0,
    tilesLeft,
    gateLevel,
    breaksVoidSuit,
  });
}

/** 吃：返回降向听最多、同向听下有效牌最多的组合下标（要求有效牌 > 0）；开启 callQualityGate 后结合权威听牌番分 EV 与形状分择优 */
export function bestChiIndex(
  hand: Tile[],
  sets: TileSet[],
  tile: Tile,
  ghost: Ghost,
  visibleTiles?: Tile[],
  options?: CallEvalOptions
): number {
  const gateLevel = options?.callQualityGate ?? 0;
  const defenseLevel = options?.opponentDefenseModel ?? 0;
  const baseShanten = calculateShanten(hand, sets.length, ghost);
  const seen = gateLevel > 0
    ? buildSeenDedup(hand, sets, tile, visibleTiles)
    : buildSeen(hand, sets, tile, visibleTiles);
  const beforeUkeire =
    gateLevel > 0 ? countUkeireForHand(hand, sets.length, baseShanten, seen, ghost) : 0;
  const tilesLeft = options?.tableInfo?.tilesLeft ?? 50;
  const inFoldZone = isInDefenseFoldZone(defenseLevel, baseShanten, options?.tableInfo);
  const protectSevenPairs =
    gateLevel > 0 && sets.length === 0 && !ghost && tilesLeft > 24 && sevenPairsShanten(hand) <= 1;
  const useChiWaitEase = (options?.chiTenpaiWaitEase ?? 0) > 0;
  const waitEaseWeight = options?.waitEaseWeight ?? 0;
  const discardSeen = countDiscardSeen(options?.visibleDiscards);

  let bestShanten = baseShanten;
  let bestScore = -Infinity;
  let bestShape = -Infinity;
  let bestIndex = -1;
  RuleEngine.findChiCombinations(hand, tile).forEach((combo, index) => {
    const rest = hand.filter((t) => !combo.includes(t));
    const postSets: TileSet[] = [...sets, { type: 'CHI', tiles: [...combo, tile] }];
    const after = bestAfterDiscard(
      rest,
      sets.length + 1,
      ghost,
      seen,
      useChiWaitEase ? { revealedSets: postSets, discardSeen, waitEaseWeight } : undefined
    );
    if (after.shanten >= baseShanten || after.ukeire <= 0) return;
    if (after.shanten >= 1 && inFoldZone) return;

    const tenpaiEv =
      gateLevel > 0 && after.shanten === 0
        ? evaluateTenpaiAuthoritativeEV(after.bestRest, postSets, postSets.length, seen, ghost)
        : null;

    if (protectSevenPairs && (after.shanten >= 1 || (tenpaiEv !== null && tenpaiEv.maxScore <= 2))) {
      return;
    }

    if (gateLevel > 0 && !(tenpaiEv !== null && tenpaiEv.maxScore >= 8)) {
      const otherSuits = countSuits(rest, sets);
      const breaksVoidSuit = isSuit(tile) && !otherSuits.has(tile.type) && otherSuits.size >= 2;
      if (
        !passesCallQualityGate({
          kind: 'chi',
          baseShanten,
          beforeUkeire,
          afterShanten: after.shanten,
          afterUkeire: after.ukeire,
          isOpen: sets.length > 0,
          tilesLeft,
          gateLevel,
          breaksVoidSuit,
        })
      ) {
        return;
      }
    }
    const candidateScore =
      useChiWaitEase && after.shanten === 0
        ? countWaitEaseForHand(
            after.bestRest,
            postSets,
            postSets.length,
            0,
            seen,
            discardSeen,
            ghost,
            waitEaseWeight
          )
        : tenpaiEv !== null
          ? tenpaiEv.evScore
          : after.ukeire;
    const shape =
      gateLevel > 0
        ? scoreHandShapeQuality(after.bestRest, postSets, seen)
        : 0;
    if (
      after.shanten < bestShanten ||
      (after.shanten === bestShanten && candidateScore > bestScore) ||
      (gateLevel > 0 && after.shanten === bestShanten && candidateScore === bestScore && shape > bestShape)
    ) {
      bestShanten = after.shanten;
      bestScore = candidateScore;
      bestShape = shape;
      bestIndex = index;
    }
  });
  return bestIndex;
}

/**
 * 杠（明 / 暗 / 补）：
 * 默认杠后向听不升才杠；开启 callQualityGate 后仅拦截真正亏损的杠（0 有效牌死听、有效牌腰斩、中后盘高副露中张危险补杠），
 * 保留绝大多数高收益杠番（×2^n）与补摸机会。
 */
export function shouldGang(
  hand: Tile[],
  sets: TileSet[],
  tile: Tile,
  ghost: Ghost,
  visibleTiles?: Tile[],
  options?: CallEvalOptions
): boolean {
  const cur = calculateShanten(hand, sets.length, ghost);
  const inHand = hand.filter((t) => sameKind(t, tile));
  const isBu = sets.some((s) => s.type === 'PENG' && sameKind(s.tiles[0], tile));
  const gateLevel = options?.callQualityGate ?? 0;

  if (isBu) {
    // 手中无第四张不成补杠形（防御分支，core 不会产出），保持原「AI 一律杠」
    if (!inHand[0]) return true;
    const afterHand = hand.filter((t) => t !== inHand[0]);
    const afterShanten = calculateShanten(afterHand, sets.length, ghost);
    if (afterShanten > cur) return false;
    if (gateLevel <= 0) return true;

    const seen = buildSeenDedup(hand, sets, tile, visibleTiles);
    const afterUkeire = countUkeireForHand(afterHand, sets.length, afterShanten, seen, ghost);
    if (afterUkeire <= 0) return false;

    const before =
      hand.length % 3 === 2
        ? bestAfterDiscard(hand, sets.length, ghost, seen)
        : { shanten: cur, ukeire: countUkeireForHand(hand, sets.length, cur, seen, ghost) };
    if (afterShanten > before.shanten) return false;
    if (afterShanten === before.shanten && before.ukeire > 0) {
      // 仅在有效牌严重腰斩时才放弃杠番（保留正常杠 ×2 倍率）
      if (before.shanten === 0 && afterUkeire * 2 < before.ukeire) return false;
      if (before.shanten >= 1 && afterUkeire * 2 < before.ukeire) return false;
    }

    // 补杠抢杠风险控制：中后盘对手已多副露且自己未听牌、牌为危险中张时避免冒险补杠
    const tilesLeft = options?.tableInfo?.tilesLeft ?? 50;
    const maxOppMelds = Math.max(0, ...(options?.tableInfo?.opponentMeldCounts ?? []));
    const strict = gateLevel >= 2;
    if (afterShanten >= 1 && maxOppMelds >= 2 && tilesLeft <= (strict ? 50 : 44) && isMiddleSuit(tile)) {
      return false;
    }
    return true;
  }

  // 非明/暗/补杠形（如 core 返回的抢杠 QIANG：抢家手中不足三张）保持原「AI 一律杠」，勿改 false
  if (inHand.length < 3) return true;
  const afterHand = hand.filter((t) => !inHand.includes(t));
  const afterMelds = sets.length + 1;
  const afterShanten = calculateShanten(afterHand, afterMelds, ghost);
  if (afterShanten > cur) return false;
  if (gateLevel <= 0) return true;

  const seen = buildSeenDedup(hand, sets, tile, visibleTiles);
  const afterUkeire = countUkeireForHand(afterHand, afterMelds, afterShanten, seen, ghost);
  if (afterUkeire <= 0) return false;

  const before =
    hand.length % 3 === 2
      ? bestAfterDiscard(hand, sets.length, ghost, seen)
      : { shanten: cur, ukeire: countUkeireForHand(hand, sets.length, cur, seen, ghost) };
  if (afterShanten > before.shanten) return false;
  if (afterShanten === before.shanten && before.ukeire > 0) {
    // 仅当杠会把听牌或进张砍掉一半以上（例如 8 张两面砍成 3 张单吊）才拒杠
    if (afterUkeire * 2 < before.ukeire) return false;
  }
  return true;
}

export interface RonEvalInput {
  handTiles: Tile[];
  revealedSets: TileSet[];
  responseTile: Tile;
  visibleTiles?: Tile[];
  ghost: Ghost;
  tilesLeft: number;
  opponentMeldCounts?: number[];
  isRobbingKong?: boolean;
}

export interface RonVsTsumoEvaluation {
  /** true = 建议/执行直接点炮胡；false = 建议/执行过牌搏自摸 */
  shouldTakeRon: boolean;
  /** 手牌中鬼牌数量 */
  ghostCount: number;
  /** 权威听口种类数（剩余张数 > 0） */
  waitKindCount: number;
  /** 牌墙与暗手中剩余可自摸总张数 */
  liveWaitCount: number;
  /** 当前直接点炮胡得分（放炮 1 家支付） */
  ronScore: number;
  /** 按听口剩余张数加权的平均自摸总得分（3 家各付 = ×3） */
  avgTsumoTotalScore: number;
  /** 估算剩余轮次内成功自摸概率（0~1） */
  tsumoProbability: number;
  /** 过牌搏自摸的期望净收益 */
  passExpectedScore: number;
  /** 直接点炮胡的确定收益 */
  ronExpectedScore: number;
}

const RON_PASS_MIN_TILES_LEFT = 24;
const RON_PASS_MIN_LIVE_WAITS = 8;
const RON_PASS_EV_MARGIN = 1.35;
const AVG_OPP_WIN_LOSS = 2.5;

/**
 * 响应窗「点炮胡 vs 过牌搏自摸」统一策略评估：
 * - 只读复用权威 RuleEngine.getWaitingTiles 与 WinConditions.calculateScore；
 * - 抢杠胡、残局（余牌 < 24）、窄听（有效张 < 8）或对手高危听牌威胁时一律直接点炮胡；
 * - 其余情形按剩余摸牌轮次、对手抢胡风险与「自摸 3 家各付 vs 点炮 1 家付」分差比较期望收益，
 *   过牌期望净收益须至少高出点炮收益 35% 才建议过牌搏自摸。
 */
export function evaluateRonVsTsumo(input: RonEvalInput): RonVsTsumoEvaluation {
  const {
    handTiles,
    revealedSets,
    responseTile,
    visibleTiles,
    ghost,
    tilesLeft,
    opponentMeldCounts,
    isRobbingKong = false,
  } = input;

  const ghostCount = ghost ? handTiles.filter((t) => isGhostTile(t, ghost)).length : 0;
  const seen = buildSeenDedup(handTiles, revealedSets, responseTile, visibleTiles);
  let seenCount = 0;
  for (const c of seen.values()) seenCount += c;

  const probe = new Player(0, 'ron-tsumo-ev', PlayerType.AI);
  probe.revealedSets = revealedSets;
  probe.handTiles = [...handTiles, responseTile];
  const ronScore = Math.max(
    2,
    WinConditions.calculateScore(probe, { isDrawn: false }, { ghost }).score
  );

  probe.handTiles = [...handTiles];
  const waits = RuleEngine.getWaitingTiles(probe, ghost);
  let waitKindCount = 0;
  let liveWaitCount = 0;
  let tsumoWeightedSum = 0;
  for (const w of waits) {
    const left = Math.max(0, 4 - (seen.get(tileKey(w)) ?? 0));
    if (left <= 0) continue;
    waitKindCount += 1;
    liveWaitCount += left;
    probe.handTiles = [...handTiles, w];
    const unitScore = Math.max(
      2,
      WinConditions.calculateScore(probe, { isDrawn: true }, { ghost }).score
    );
    tsumoWeightedSum += left * unitScore * 3;
  }
  const avgTsumoTotalScore =
    liveWaitCount > 0 ? tsumoWeightedSum / liveWaitCount : ronScore * 3;

  const oppMelds = opponentMeldCounts && opponentMeldCounts.length > 0 ? opponentMeldCounts : [0, 0, 0];
  const maxOppMelds = Math.max(0, ...oppMelds);

  const unseenTotal = Math.max(tilesLeft, 136 - seenCount, liveWaitCount + 1);
  const myDraws = Math.max(0, Math.floor(tilesLeft / 4));
  let cycleOppHazard = 0;
  for (const m of oppMelds) {
    if (m <= 0) cycleOppHazard += tilesLeft > 48 ? 0.015 : 0.025;
    else if (m === 1) cycleOppHazard += 0.03;
    else if (m === 2) cycleOppHazard += 0.075;
    else cycleOppHazard += 0.14;
  }
  cycleOppHazard = Math.min(0.45, cycleOppHazard);

  // ponytail: 按独立轮次生存模型近似自摸率与对手截胡风险；升级路径为引入逐家听牌概率与点炮兜底分支。
  let survival = 1;
  let pTsumo = 0;
  let pOppWin = 0;
  for (let k = 0; k < myDraws; k++) {
    const remUnseen = Math.max(liveWaitCount + 1, unseenTotal - k * 4);
    const pDraw = Math.min(0.95, liveWaitCount / remUnseen);
    pOppWin += survival * cycleOppHazard;
    survival *= 1 - cycleOppHazard;
    pTsumo += survival * pDraw;
    survival *= 1 - pDraw;
  }

  const passExpectedScore = pTsumo * avgTsumoTotalScore - pOppWin * AVG_OPP_WIN_LOSS;
  const ronExpectedScore = ronScore;

  const hardTakeRon =
    isRobbingKong ||
    tilesLeft < RON_PASS_MIN_TILES_LEFT ||
    liveWaitCount < RON_PASS_MIN_LIVE_WAITS ||
    maxOppMelds >= 3 ||
    (maxOppMelds >= 2 && tilesLeft <= 44);

  const shouldTakeRonResult =
    hardTakeRon || passExpectedScore < ronExpectedScore * RON_PASS_EV_MARGIN;

  return {
    shouldTakeRon: shouldTakeRonResult,
    ghostCount,
    waitKindCount,
    liveWaitCount,
    ronScore,
    avgTsumoTotalScore,
    tsumoProbability: pTsumo,
    passExpectedScore,
    ronExpectedScore,
  };
}

export function shouldTakeRon(input: RonEvalInput): boolean {
  return evaluateRonVsTsumo(input).shouldTakeRon;
}
