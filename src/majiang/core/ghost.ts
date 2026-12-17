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

function isNumberTile(tile: Tile): boolean {
  return (
    tile.type === TileType.WAN ||
    tile.type === TileType.TIAO ||
    tile.type === TileType.TONG
  );
}

function sortTiles(tiles: Tile[]): Tile[] {
  return [...tiles].sort((a, b) => {
    if (a.type !== b.type) return a.type.localeCompare(b.type);
    return a.value - b.value;
  });
}

function removeSame(tiles: Tile[], type: TileType, value: number, n: number): Tile[] | null {
  const result = [...tiles];
  let removed = 0;
  for (let i = result.length - 1; i >= 0 && removed < n; i--) {
    if (result[i].type === type && result[i].value === value) {
      result.splice(i, 1);
      removed++;
    }
  }
  return removed === n ? result : null;
}

/**
 * 标准型（setsNeeded 面子 + 1 将）能否用鬼代用成牌。
 * ghost=null 时不代用，直接 false（无鬼路径由既有平胡逻辑负责）。
 * 禁止依赖 flowerTiles / handleHuaPai。
 */
export function canFormStandardHandWithGhost(
  handTiles: Tile[],
  setsNeeded: number,
  ghost: GhostIdentity | null
): boolean {
  if (!ghost) return false;
  if (handTiles.length !== setsNeeded * 3 + 2) return false;

  const normals: Tile[] = [];
  let jokers = 0;
  for (const tile of handTiles) {
    if (isGhostTile(tile, ghost)) jokers++;
    else normals.push(tile);
  }

  return tryFormWithJokers(sortTiles(normals), jokers, setsNeeded, true);
}

function tryFormWithJokers(
  tiles: Tile[],
  jokers: number,
  meldsLeft: number,
  needPair: boolean
): boolean {
  if (meldsLeft === 0 && !needPair) {
    return tiles.length === 0 && jokers === 0;
  }

  // 仅剩鬼：用鬼凑将/刻
  if (tiles.length === 0) {
    if (needPair) {
      if (jokers < 2) return false;
      return tryFormWithJokers([], jokers - 2, meldsLeft, false);
    }
    if (meldsLeft > 0) {
      if (jokers < 3) return false;
      return tryFormWithJokers([], jokers - 3, meldsLeft - 1, false);
    }
    return jokers === 0;
  }

  // 纯鬼作将（不占用首张真牌）
  if (needPair && jokers >= 2) {
    if (tryFormWithJokers(tiles, jokers - 2, meldsLeft, false)) return true;
  }

  const first = tiles[0];
  const sameCount = tiles.filter(
    (t) => t.type === first.type && t.value === first.value
  ).length;

  // 将：2 真 / 1真+1鬼
  if (needPair) {
    if (sameCount >= 2) {
      const rem = removeSame(tiles, first.type, first.value, 2);
      if (rem && tryFormWithJokers(rem, jokers, meldsLeft, false)) return true;
    }
    if (sameCount >= 1 && jokers >= 1) {
      const rem = removeSame(tiles, first.type, first.value, 1);
      if (rem && tryFormWithJokers(rem, jokers - 1, meldsLeft, false)) return true;
    }
  }

  if (meldsLeft > 0) {
    // 刻：用首张真牌 + 鬼补足到 3
    for (let used = Math.min(3, sameCount); used >= 1; used--) {
      const needJ = 3 - used;
      if (needJ > jokers) continue;
      const rem = removeSame(tiles, first.type, first.value, used);
      if (rem && tryFormWithJokers(rem, jokers - needJ, meldsLeft - 1, needPair)) {
        return true;
      }
    }

    // 顺：首张必须进顺，尝试以其为低/中/高
    if (isNumberTile(first)) {
      for (const start of [first.value, first.value - 1, first.value - 2]) {
        if (start < 1 || start > 7) continue;
        const need = [start, start + 1, start + 2];
        if (!need.includes(first.value)) continue;

        let rem = [...tiles];
        let jUsed = 0;
        let ok = true;
        for (const v of need) {
          const hit = rem.findIndex((t) => t.type === first.type && t.value === v);
          if (hit >= 0) {
            rem.splice(hit, 1);
          } else if (jokers - jUsed >= 1) {
            jUsed++;
          } else {
            ok = false;
            break;
          }
        }
        if (ok && tryFormWithJokers(sortTiles(rem), jokers - jUsed, meldsLeft - 1, needPair)) {
          return true;
        }
      }
    }
  }

  return false;
}
