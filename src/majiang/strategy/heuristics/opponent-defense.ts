import { Tile, TileType } from '../../core/tile';
import { TileSet } from '../../core/rule-types';

/** 单个对手的可观测桌面快照（仅含已公开弃牌与已亮副露，不含隐藏手牌） */
export interface OpponentSnapshot {
  discards: Tile[];
  melds: TileSet[];
}

export interface OpponentThreatSummary {
  weights: number[];
  maxMelds: number;
  hasGang: boolean;
  maxThreat: number;
  totalThreat: number;
}

const tileKey = (t: Tile): string => `${t.type}-${t.value}`;
const isSuit = (t: Tile): boolean =>
  t.type === TileType.WAN || t.type === TileType.TIAO || t.type === TileType.TONG;

/** 基于本仓 400 局 328 次放铳统计的各对手听牌威胁与高分倍率权重 */
export function assessOpponentThreat(opponents: OpponentSnapshot[], tilesLeft: number): OpponentThreatSummary {
  const phaseMul =
    tilesLeft > 68 ? 0.25 : tilesLeft > 58 ? 0.65 : tilesLeft > 46 ? 1.0 : 1.35;

  let maxMelds = 0;
  let hasGang = false;
  let maxThreat = 0;
  let totalThreat = 0;
  const weights = opponents.map((opp) => {
    const melds = opp.melds.length;
    const gangCount = opp.melds.filter((m) => m.type === 'GANG').length;
    if (melds > maxMelds) maxMelds = melds;
    if (gangCount > 0) hasGang = true;
    const meldThreat = melds === 0 ? 0.55 : melds === 1 ? 1.0 : melds === 2 ? 1.7 : 2.4;
    const w = phaseMul * meldThreat;
    if (w > maxThreat) maxThreat = w;
    totalThreat += w;
    return w;
  });

  return { weights, maxMelds, hasGang, maxThreat, totalThreat };
}

/**
 * 离散分家现物危险度（仅替换旧版全局牌河熟张判 0 的漏洞，不破坏未现牌之间的 legacyValue 形状破平）：
 * - 仅对所有活跃威胁对手均为自家现物时给 0；
 * - 仅对最高副露威胁对手为现物时给 0.5；
 * - 对威胁对手均未现时维持原始离散档位（字牌 / 幺九 / 中张），避免误把无关闲家弃牌当绝对安全牌。
 */
export function scoreDiscreteOpponentDanger(
  tile: Tile,
  opponents: OpponentSnapshot[],
  visibleDiscards: Tile[] | undefined,
  tilesLeft: number,
  dangerHonor: number,
  dangerSuit: number,
  dangerMiddle: number
): number {
  const key = tileKey(tile);
  const unseenDanger =
    tile.type === TileType.FENG || tile.type === TileType.JIAN
      ? dangerHonor
      : tile.value === 1 || tile.value === 9
        ? dangerSuit
        : dangerMiddle;

  if (opponents.length === 0 || tilesLeft > 58) {
    return (visibleDiscards ?? []).some((d) => tileKey(d) === key) ? 0 : unseenDanger;
  }

  let maxMelds = 0;
  for (const opp of opponents) {
    if (opp.melds.length > maxMelds) maxMelds = opp.melds.length;
  }

  // 仅在真正多副露高威胁（≥2 副露）或中后盘（残壁 ≤44）才按分家现物收紧安全判定，避免早盘 1 副露干扰原有形状破平
  const threatening =
    maxMelds >= 2
      ? opponents.filter((o) => o.melds.length >= 2)
      : tilesLeft <= 44
        ? (maxMelds >= 1 ? opponents.filter((o) => o.melds.length >= 1) : opponents)
        : [];

  if (threatening.length === 0) {
    return (visibleDiscards ?? []).some((d) => tileKey(d) === key) ? 0 : unseenDanger;
  }

  const safeForAllThreats = threatening.every((o) => o.discards.some((d) => tileKey(d) === key));
  if (safeForAllThreats) return 0;

  if (maxMelds >= 2) {
    const topThreats = opponents.filter((o) => o.melds.length === maxMelds);
    if (topThreats.every((o) => o.discards.some((d) => tileKey(d) === key))) {
      return 0.5;
    }
  }

  return unseenDanger;
}

function isSujiOfDiscards(tile: Tile, discards: Tile[]): boolean {
  if (!isSuit(tile)) return false;
  const vals = new Set<number>();
  for (const d of discards) {
    if (d.type === tile.type) vals.add(d.value);
  }
  const v = tile.value;
  if (v === 1) return vals.has(4);
  if (v === 2) return vals.has(5);
  if (v === 3) return vals.has(6);
  if (v === 4) return vals.has(1) && vals.has(7);
  if (v === 5) return vals.has(2) && vals.has(8);
  if (v === 6) return vals.has(3) && vals.has(9);
  if (v === 7) return vals.has(4);
  if (v === 8) return vals.has(5);
  if (v === 9) return vals.has(6);
  return false;
}

/** 壁（Kabe）保护：外侧顺子通道被 4 张全见阻断（如 3 万全见时 1/2 万无法成 123/234 顺子） */
function hasWallProtection(tile: Tile, seen: Map<string, number>): boolean {
  if (!isSuit(tile)) return false;
  const count = (v: number) => seen.get(`${tile.type}-${v}`) ?? 0;
  if (tile.value === 1) return count(2) >= 4 || count(3) >= 4;
  if (tile.value === 2) return count(3) >= 4;
  if (tile.value === 8) return count(7) >= 4;
  if (tile.value === 9) return count(8) >= 4 || count(7) >= 4;
  return false;
}

/**
 * 分家逐个评估打出某张牌的综合放铳危险度（越低越安全）：
 * - 对手自家牌河现物（Genbutsu）直接判 0（本仓实测 0/328 放铳）；
 * - 字牌实测比中张安全 10~20 倍；数牌按实测单张放铳率归一化（4/5/6 > 3/7 > 2/8 > 1/9）；
 * - 叠加该家筋牌、全桌已现张数与壁（Kabe）折减，再按各家副露+杠番威胁加权求和。
 */
export function scoreOpponentDanger(
  tile: Tile,
  opponents: OpponentSnapshot[],
  seen: Map<string, number>,
  tilesLeft: number,
  threat?: OpponentThreatSummary
): number {
  if (opponents.length === 0) return 0;
  const summary = threat ?? assessOpponentThreat(opponents, tilesLeft);
  const key = tileKey(tile);
  const totalSeen = Math.max(0, (seen.get(key) ?? 0) - 1); // 扣除手里正考虑打出的这一张

  // 基础危险度（按本仓 328 次放铳 / 单张弃牌率校准）
  let baseRisk: number;
  if (tile.type === TileType.FENG || tile.type === TileType.JIAN) {
    baseRisk = totalSeen >= 2 ? 0.05 : totalSeen === 1 ? 0.14 : 0.28;
  } else {
    const valRisk =
      tile.value === 1 || tile.value === 9
        ? 0.75
        : tile.value === 2 || tile.value === 8
          ? 0.88
          : tile.value === 3 || tile.value === 7
            ? 1.05
            : 1.35;
    const seenMul = totalSeen >= 3 ? 0.45 : totalSeen === 2 ? 0.65 : totalSeen === 1 ? 0.85 : 1.0;
    const wallMul = hasWallProtection(tile, seen) ? 0.55 : 1.0;
    baseRisk = valRisk * seenMul * wallMul;
  }

  let danger = 0;
  for (let i = 0; i < opponents.length; i++) {
    const opp = opponents[i];
    // 1. 自家现物：该对手牌河里已打过此牌，对其几乎零放铳风险
    if (opp.discards.some((d) => tileKey(d) === key)) continue;
    let oppRisk = baseRisk;
    // 2. 该家筋牌适度折减
    if (isSujiOfDiscards(tile, opp.discards)) {
      oppRisk *= 0.78;
    }
    danger += summary.weights[i] * oppRisk;
  }
  return danger;
}

/** 高威胁中盘弃和判定（opponentDefenseModel >= 2 启用，绝不被单副露对手吓退） */
export function shouldMidGameFold(
  level: number,
  minShantenAfter: number,
  bestUkeireAtMinShanten: number,
  threat: OpponentThreatSummary,
  tilesLeft: number,
  hasFullGenbutsu = true,
  bestAttackDiscardIsUnsafe = true
): boolean {
  if (level < 2) return false;

  if (minShantenAfter >= 2) {
    if (threat.maxMelds >= 3 && tilesLeft <= 60) return true;
    if (threat.maxMelds >= 2 && tilesLeft <= 50) return true;
    return false;
  }

  if (minShantenAfter === 1 && bestUkeireAtMinShanten <= 6) {
    if (threat.maxMelds >= 3 && tilesLeft <= 54) return true;
    if (threat.maxMelds >= 2 && tilesLeft <= 46) return true;
    return false;
  }

  // level >= 3：仅当自身是极弱残听（有效牌 ≤ 2）且切牌非现物、手内有全威胁现物时才弃听保命
  if (
    level >= 3 &&
    minShantenAfter === 0 &&
    bestUkeireAtMinShanten <= 2 &&
    threat.maxMelds >= 2 &&
    tilesLeft <= 46 &&
    hasFullGenbutsu &&
    bestAttackDiscardIsUnsafe
  ) {
    return true;
  }
  return false;
}
