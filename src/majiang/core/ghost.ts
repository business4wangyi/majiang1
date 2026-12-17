import { Tile, TileType, FengValue, JianValue } from './tile';

/** 本局鬼牌身份（花色 + 序数；不含实例 id） */
export interface GhostIdentity {
  type: TileType;
  value: number;
}

const FENG_ORDER: FengValue[] = [
  FengValue.DONG,
  FengValue.NAN,
  FengValue.XI,
  FengValue.BEI,
];

const JIAN_ORDER: JianValue[] = [
  JianValue.ZHONG,
  JianValue.FA,
  JianValue.BAI,
];

/**
 * 由翻开的指示牌计算本局鬼：同花色下一序数。
 * - 数牌：9 → 1
 * - 风：东→南→西→北→东
 * - 箭：中→发→白→中
 */
export function computeGhostFromIndicator(indicator: Tile): GhostIdentity {
  switch (indicator.type) {
    case TileType.WAN:
    case TileType.TIAO:
    case TileType.TONG: {
      const next = indicator.value >= 9 ? 1 : indicator.value + 1;
      return { type: indicator.type, value: next };
    }
    case TileType.FENG: {
      const idx = FENG_ORDER.indexOf(indicator.value as FengValue);
      const next = FENG_ORDER[(idx >= 0 ? idx + 1 : 0) % FENG_ORDER.length];
      return { type: TileType.FENG, value: next };
    }
    case TileType.JIAN: {
      const idx = JIAN_ORDER.indexOf(indicator.value as JianValue);
      const next = JIAN_ORDER[(idx >= 0 ? idx + 1 : 0) % JIAN_ORDER.length];
      return { type: TileType.JIAN, value: next };
    }
    default:
      throw new Error(`不支持的指示牌类型: ${indicator.type}`);
  }
}

/** 判断牌是否为本局鬼（身份匹配，非 flowerTiles） */
export function isGhostTile(tile: Tile, ghost: GhostIdentity | null): boolean {
  if (!ghost) return false;
  return tile.type === ghost.type && tile.value === ghost.value;
}
