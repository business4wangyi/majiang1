import { Tile } from './tile';
import { Player } from './player';
import { GhostIdentity } from './ghost';
import { GangType } from './rule-types';
import { WinConditions } from './win-conditions/win-conditions-main';

/** 产品/UI/日志主文案（core 内部旧称「抢杠和」可映射至此） */
export const ROBBING_KONG_PRODUCT_LABEL = '抢杠胡' as const;

export type RobKongWinClass = 'dianpao';

export interface RobKongOutcome {
  ok: true;
  /** 点炮类胡（非自摸） */
  winClass: RobKongWinClass;
  isSelfDrawn: false;
  isRobbingKong: true;
  /** 抢成则补杠不成立 */
  buGangStands: false;
  productLabel: typeof ROBBING_KONG_PRODUCT_LABEL;
}

/**
 * 杠家是否处于「补杠/加杠」预备：已有碰且手中有第四张。
 * 暗杠（手中四张、无碰）不满足。
 */
export function isBuGangAttempt(declarer: Player, tile: Tile): boolean {
  const hasPengSet = declarer.revealedSets.some(
    (set) => set.type === 'PENG' && set.tiles[0].equals(tile)
  );
  const hasTileInHand = declarer.handTiles.some((x) => x.equals(tile));
  return hasPengSet && hasTileInHand;
}

/**
 * 检查抢杠：仅补杠可抢；暗杠不可抢。
 */
export function checkQiangGang(
  robber: Player,
  tile: Tile,
  declarer: Player,
  ghost: GhostIdentity | null = null
): { canGang: boolean; gangType: GangType | null; tiles?: Tile[] } {
  if (!isBuGangAttempt(declarer, tile)) {
    return { canGang: false, gangType: null };
  }
  const canHu = WinConditions.canHu(robber, tile, {}, { ghost }).canHu;
  if (!canHu) {
    return { canGang: false, gangType: null };
  }
  return {
    canGang: true,
    gangType: GangType.QIANG,
    tiles: [tile],
  };
}

/**
 * 是否可对「补杠/加杠」抢杠胡。
 */
export function canRobKong(
  robber: Player,
  tile: Tile,
  declarer: Player,
  ghost: GhostIdentity | null = null
): boolean {
  return checkQiangGang(robber, tile, declarer, ghost).canGang;
}

/**
 * 解析抢杠胡结果语义：不改动杠家牌面（补杠不成立）。
 */
export function resolveRobKongOutcome(
  robber: Player,
  tile: Tile,
  declarer: Player,
  ghost: GhostIdentity | null = null
): RobKongOutcome | { ok: false } {
  if (!canRobKong(robber, tile, declarer, ghost)) {
    return { ok: false };
  }
  return {
    ok: true,
    winClass: 'dianpao',
    isSelfDrawn: false,
    isRobbingKong: true,
    buGangStands: false,
    productLabel: ROBBING_KONG_PRODUCT_LABEL,
  };
}
