import type { GameOutcome } from './harness';

export interface WinRate {
  /** 挑战者胜局 / 有胜负的局（0~1） */
  rate: number;
  lower: number;
  upper: number;
  games: number;
  decided: number;
  seeds: number;
  softFails: number;
}

/** 同一种子 4 局相关，误差以种子为簇：比率估计的簇稳健标准误 */
export function challengerWinRate(outcomes: GameOutcome[]): WinRate {
  const bySeed = new Map<number, { w: number; d: number }>();
  let softFails = 0;
  for (const o of outcomes) {
    const c = bySeed.get(o.seed) ?? { w: 0, d: 0 };
    if (o.softFail) softFails += 1;
    else if (o.winners.length > 0) {
      c.d += 1;
      if (o.winners.includes(o.challengerSeat)) c.w += 1;
    }
    bySeed.set(o.seed, c);
  }
  const clusters = [...bySeed.values()];
  const n = clusters.length;
  const wins = clusters.reduce((s, c) => s + c.w, 0);
  const decided = clusters.reduce((s, c) => s + c.d, 0);
  const rate = decided > 0 ? wins / decided : 0;
  const ss = clusters.reduce((s, c) => s + (c.w - rate * c.d) ** 2, 0);
  const se = n > 1 && decided > 0 ? Math.sqrt((n / (n - 1)) * ss) / decided : 0;
  return { rate, lower: rate - 1.96 * se, upper: rate + 1.96 * se, games: outcomes.length, decided, seeds: n, softFails };
}

export type Verdict = 'promote-candidate' | 'reject' | 'need-more';

/** 对 3 个冠军的理论占比是 25%；第一批判不出来才补第二批 */
export function judge(wr: WinRate, finalStage: boolean): Verdict {
  if (wr.lower > 0.25) return 'promote-candidate';
  if (!finalStage && wr.upper >= 0.25) return 'need-more';
  return 'reject';
}

/** 回归闸门：对旧版 AI 的成绩不得比第 0 代低 2 个百分点以上 */
export function passesGate(challenger: WinRate, gen0: WinRate): boolean {
  return challenger.rate >= gen0.rate - 0.02 - 1e-12;
}
