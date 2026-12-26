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
  /** 未现中张 2~8 危险值 */
  dangerMiddle: number;
  /** 有效牌数相差 ≤ 此值时先比危险度 */
  ukeireTolerance: number;
  /** 防守模式下每点危险度折算的有效牌惩罚，0 为旧版硬防守 */
  defenseDangerWeight: number;
  /** 1 向听候选的好形权重：0 关，1~4 为综合进攻分中平均听牌张数的权重 */
  shapeLookahead: number;
  /** 是否用期望值选牌：0 关闭（默认），1 打开。打开后本手不再走防守阈值、三档危险度、容差、好形权重 */
  evDiscard: number;
}

export interface ParamRange {
  min: number;
  max: number;
  step: number;
}

export const P1_PARAM_SPACE: Record<keyof P1Params, ParamRange> = {
  defenseTilesLeftMax: { min: 12, max: 84, step: 4 },
  defenseOpponentMeldsMin: { min: 1, max: 3, step: 1 },
  defenseOwnShantenMin: { min: 1, max: 4, step: 1 },
  dangerHonor: { min: 0, max: 3, step: 1 },
  dangerSuit: { min: 1, max: 3, step: 1 },
  dangerMiddle: { min: 1, max: 5, step: 1 },
  ukeireTolerance: { min: 0, max: 4, step: 1 },
  defenseDangerWeight: { min: 0, max: 6, step: 1 },
  shapeLookahead: { min: 0, max: 4, step: 1 },
  evDiscard: { min: 0, max: 1, step: 1 },
};

export { DEFAULT_P1_PARAMS } from './p1-default-params';
