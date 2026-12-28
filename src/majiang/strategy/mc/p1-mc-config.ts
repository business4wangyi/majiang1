export const DEFAULT_P1_MC_CONFIG = { worlds: 2, timeLimitMs: 1500 };

export interface P1McConfig {
  worlds: number;
  timeLimitMs: number;
  random?: () => number;
  now?: () => number;
}
