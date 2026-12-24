export interface DefenseModeInput {
  /** 牌墙剩余张数 */
  tilesLeft: number;
  /** 各对手副露组数（revealedSets.length） */
  opponentMeldCounts: number[];
  /** 自己出牌前（含刚摸的牌）的向听，已认本局鬼 */
  ownShanten: number;
}

/**
 * 后期防守开关：牌墙将尽 + 有对手已鸣两组 + 自己离听牌还远。
 * ponytail: 只看副露数与牌墙，不读对手弃牌节奏；升级路径为按对手弃牌推断听牌概率。
 */
export function isDefenseMode({ tilesLeft, opponentMeldCounts, ownShanten }: DefenseModeInput): boolean {
  return tilesLeft <= 24 && opponentMeldCounts.some((n) => n >= 2) && ownShanten >= 2;
}
