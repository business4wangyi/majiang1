import type { P1Params } from './p1-params';

/** P1 默认参数：自我对弈循环晋级后整文件覆盖，手改会被覆盖 */
export const DEFAULT_P1_PARAMS: P1Params = {
  defenseTilesLeftMax: 24,
  defenseOpponentMeldsMin: 2,
  defenseOwnShantenMin: 2,
  dangerHonor: 1,
  dangerSuit: 2,
  dangerMiddle: 2,
  ukeireTolerance: 0,
  defenseDangerWeight: 0,
  shapeLookahead: 0,
  callQualityGate: 1,
  waitEaseWeight: 1,
  earlyShapeTiebreak: 1,
  opponentDefenseModel: 2,
  tenpaiNearSafe: 0,
  oneShantenWaitLookahead: 0,
  waitTurnsScale: 0,
  chiTenpaiWaitEase: 0,
};
