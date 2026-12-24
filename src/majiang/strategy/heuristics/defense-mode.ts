import { DEFAULT_P1_PARAMS, P1Params } from './p1-params';

export interface DefenseModeInput {
  /** 牌墙剩余张数 */
  tilesLeft: number;
  /** 各对手副露组数（revealedSets.length） */
  opponentMeldCounts: number[];
  /** 自己出牌前（含刚摸的牌）的向听，已认本局鬼 */
  ownShanten: number;
}

/**
 * 后期防守开关：牌墙将尽 + 有对手已鸣够组数 + 自己离听牌还远（阈值见 P1Params）。
 * ponytail: 只看副露数与牌墙，不读对手弃牌节奏；升级路径为按对手弃牌推断听牌概率。
 */
export function isDefenseMode(
  { tilesLeft, opponentMeldCounts, ownShanten }: DefenseModeInput,
  params: P1Params = DEFAULT_P1_PARAMS
): boolean {
  return (
    tilesLeft <= params.defenseTilesLeftMax &&
    opponentMeldCounts.some((n) => n >= params.defenseOpponentMeldsMin) &&
    ownShanten >= params.defenseOwnShantenMin
  );
}
