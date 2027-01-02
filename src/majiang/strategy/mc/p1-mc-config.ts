/** 小样本标定：网页搜索中位约 1.7s，落在约 2s 内；出牌几乎总是碰到 1500ms 时限后回退。 */
export const DEFAULT_P1_MC_CONFIG = {
  worlds: 2,
  timeLimitMs: 1500,
  keepTop: 3,
  earlyStopGap: 4,
  skipShantenGap: 1,
};

export interface P1McConfig {
  worlds: number;
  timeLimitMs: number;
  keepTop?: number;
  earlyStopGap?: number;
  skipShantenGap?: number;
  random?: () => number;
  now?: () => number;
}
