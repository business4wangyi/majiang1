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
  /** 吃碰杠质量与杠风险门槛：0 关闭（旧逻辑），1 标准，2 严格 */
  callQualityGate: number;
  /** 听牌易胡度加权：0 关闭（旧逻辑），1 适度校准，2 全量校准 */
  waitEaseWeight: number;
  /** 中前盘联络与改良破平：0 关闭（旧 legacyValue），1 替换旧破平，2 在 2~3 向听非防守时联络优先于危险度 */
  earlyShapeTiebreak: number;
  /** 分家现物与中盘听牌防守模型：0 关闭（旧全局熟张），1 软避铳，2 叠加 2+ 向听中盘弃和，3 叠加弱 1 向听弃和 */
  opponentDefenseModel: number;
  /** 听牌近分先避炮：0 关闭，1 开启 */
  tenpaiNearSafe: number;
  /** 一向听听口预看：0 关闭，1 开启 */
  oneShantenWaitLookahead: number;
  /** 剩余巡数折算听期望：0 关闭，1 开启 */
  waitTurnsScale: number;
  /** 吃牌听牌同尺：0 关闭，1 开启 */
  chiTenpaiWaitEase: number;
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
  callQualityGate: { min: 0, max: 2, step: 1 },
  waitEaseWeight: { min: 0, max: 2, step: 1 },
  earlyShapeTiebreak: { min: 0, max: 2, step: 1 },
  opponentDefenseModel: { min: 0, max: 3, step: 1 },
  tenpaiNearSafe: { min: 0, max: 1, step: 1 },
  oneShantenWaitLookahead: { min: 0, max: 1, step: 1 },
  waitTurnsScale: { min: 0, max: 1, step: 1 },
  chiTenpaiWaitEase: { min: 0, max: 1, step: 1 },
};

export { DEFAULT_P1_PARAMS } from './p1-default-params';
