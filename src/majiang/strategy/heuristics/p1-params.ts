/** P1 可调参数；自我对弈循环（scripts/training/majiang/selfplay）在 P1_PARAM_SPACE 内爬山 */
export interface P1Params {
  /** 防守开关：牌墙剩余张数 ≤ 此值 */
  defenseTilesLeftMax: number;
  /** 防守开关：至少一个对手副露组数 ≥ 此值 */
  defenseOpponentMeldsMin: number;
  /** 防守开关：自己向听 ≥ 此值 */
  defenseOwnShantenMin: number;
  /** 场上未出现过的字牌危险值 */
  dangerHonor: number;
  /** 场上未出现过的数牌危险值 */
  dangerSuit: number;
  /** 有效牌数相差 ≤ 此值时先比危险度 */
  ukeireTolerance: number;
}

export interface ParamRange {
  min: number;
  max: number;
  step: number;
}

export const P1_PARAM_SPACE: Record<keyof P1Params, ParamRange> = {
  defenseTilesLeftMax: { min: 12, max: 72, step: 4 },
  defenseOpponentMeldsMin: { min: 1, max: 3, step: 1 },
  defenseOwnShantenMin: { min: 1, max: 4, step: 1 },
  dangerHonor: { min: 0, max: 3, step: 1 },
  dangerSuit: { min: 1, max: 3, step: 1 },
  ukeireTolerance: { min: 0, max: 4, step: 1 },
};

export { DEFAULT_P1_PARAMS } from './p1-default-params';
