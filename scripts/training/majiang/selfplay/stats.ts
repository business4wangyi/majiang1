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

export interface ClusterEstimate {
  mean: number;
  lower: number;
  upper: number;
  se: number;
}

export interface ComprehensiveStats {
  games: number;
  validGames: number;
  decided: number;
  seeds: number;
  softFails: number;
  enableGhost: boolean;
  wins: number;
  tsumos: number;
  dealIns: number;
  draws: number;
  /** 每局平均净得分（含 95% 种子簇置信区间；镜像对局零和严格为 0±0） */
  netScore: ClusterEstimate;
  /** 有胜负局胜率（与旧 challengerWinRate 完全一致） */
  decidedWinRate: WinRate;
  /** 全局和牌率（挑战者和牌局 / 有效局） */
  allWinRate: ClusterEstimate;
  /** 全局自摸率（挑战者自摸局 / 有效局） */
  tsumoRate: ClusterEstimate;
  /** 挑战者和牌中自摸占比（tsumos / wins） */
  tsumoShareOfWins: number;
  /** 放铳率（挑战者点炮局 / 有效局） */
  dealInRate: ClusterEstimate;
  /** 流局率（流局 / 有效局） */
  drawRate: ClusterEstimate;
  /** 挑战者平均胡牌得分（挑战者胡牌局的净得分均值） */
  avgWinScore: ClusterEstimate;
  /** 挑战者平均放铳失分（挑战者放铳局的失分均值，正数） */
  avgDealInLoss: ClusterEstimate;
}

interface SeedCluster {
  v: number;   // valid games
  d: number;   // decided games
  w: number;   // challenger wins
  t: number;   // challenger tsumo wins
  f: number;   // challenger deal-ins (放铳)
  r: number;   // draws
  s: number;   // sum of challengerDelta
  ws: number;  // sum of challengerDelta on challenger-win games
  fl: number;  // sum of (-challengerDelta) on challenger deal-in games
}

function clusterRatio(
  clusters: SeedCluster[],
  getY: (c: SeedCluster) => number,
  getX: (c: SeedCluster) => number
): ClusterEstimate {
  const n = clusters.length;
  const totalY = clusters.reduce((acc, c) => acc + getY(c), 0);
  const totalX = clusters.reduce((acc, c) => acc + getX(c), 0);
  const mean = totalX > 0 ? totalY / totalX : 0;
  const ss = clusters.reduce((acc, c) => acc + (getY(c) - mean * getX(c)) ** 2, 0);
  const se = n > 1 && totalX > 0 ? Math.sqrt((n / (n - 1)) * ss) / totalX : 0;
  return { mean, lower: mean - 1.96 * se, upper: mean + 1.96 * se, se };
}

function collectClusters(outcomes: GameOutcome[]): {
  clusters: SeedCluster[];
  softFails: number;
  enableGhost: boolean;
} {
  const bySeed = new Map<number, SeedCluster>();
  let softFails = 0;
  let enableGhost = false;
  for (const o of outcomes) {
    if (o.enableGhost) enableGhost = true;
    const c = bySeed.get(o.seed) ?? { v: 0, d: 0, w: 0, t: 0, f: 0, r: 0, s: 0, ws: 0, fl: 0 };
    if (o.softFail) {
      softFails += 1;
    } else {
      c.v += 1;
      const delta = o.challengerDelta ?? (o.deltas ? o.deltas[o.challengerSeat] ?? 0 : 0);
      c.s += delta;
      if (o.winners.length > 0) {
        c.d += 1;
        const won = o.winners.includes(o.challengerSeat);
        if (won) {
          c.w += 1;
          c.ws += delta;
          if (o.winKind === 'tsumo') c.t += 1;
        }
        if (o.winKind === 'ron' && o.loserSeat === o.challengerSeat) {
          c.f += 1;
          c.fl += Math.max(0, -delta);
        }
      } else {
        c.r += 1;
      }
    }
    bySeed.set(o.seed, c);
  }
  return { clusters: [...bySeed.values()], softFails, enableGhost };
}

/** 同一种子 4 局相关，误差以种子为簇：比率估计的簇稳健标准误 */
export function challengerWinRate(outcomes: GameOutcome[]): WinRate {
  const { clusters, softFails } = collectClusters(outcomes);
  const decided = clusters.reduce((s, c) => s + c.d, 0);
  const est = clusterRatio(clusters, (c) => c.w, (c) => c.d);
  return {
    rate: est.mean,
    lower: est.lower,
    upper: est.upper,
    games: outcomes.length,
    decided,
    seeds: clusters.length,
    softFails,
  };
}

/** 综合评测统计：同时汇总净得分、和牌率、自摸率、放铳率、流局率、平均胡牌分与平均放铳失分 */
export function summarizeOutcomes(outcomes: GameOutcome[]): ComprehensiveStats {
  const { clusters, softFails, enableGhost } = collectClusters(outcomes);
  const validGames = clusters.reduce((s, c) => s + c.v, 0);
  const decided = clusters.reduce((s, c) => s + c.d, 0);
  const wins = clusters.reduce((s, c) => s + c.w, 0);
  const tsumos = clusters.reduce((s, c) => s + c.t, 0);
  const dealIns = clusters.reduce((s, c) => s + c.f, 0);
  const draws = clusters.reduce((s, c) => s + c.r, 0);
  const wrEst = clusterRatio(clusters, (c) => c.w, (c) => c.d);
  return {
    games: outcomes.length,
    validGames,
    decided,
    seeds: clusters.length,
    softFails,
    enableGhost,
    wins,
    tsumos,
    dealIns,
    draws,
    netScore: clusterRatio(clusters, (c) => c.s, (c) => c.v),
    decidedWinRate: {
      rate: wrEst.mean,
      lower: wrEst.lower,
      upper: wrEst.upper,
      games: outcomes.length,
      decided,
      seeds: clusters.length,
      softFails,
    },
    allWinRate: clusterRatio(clusters, (c) => c.w, (c) => c.v),
    tsumoRate: clusterRatio(clusters, (c) => c.t, (c) => c.v),
    tsumoShareOfWins: wins > 0 ? tsumos / wins : 0,
    dealInRate: clusterRatio(clusters, (c) => c.f, (c) => c.v),
    drawRate: clusterRatio(clusters, (c) => c.r, (c) => c.v),
    avgWinScore: clusterRatio(clusters, (c) => c.ws, (c) => c.w),
    avgDealInLoss: clusterRatio(clusters, (c) => c.fl, (c) => c.f),
  };
}

export type Verdict = 'promote-candidate' | 'reject' | 'need-more' | 'no-change';

/** 对 3 个冠军的理论占比是 25%；第一批判不出来才补第二批；恰好 25% 且区间宽度为 0 = 打法与冠军完全相同 */
export function judge(wr: WinRate, finalStage: boolean): Verdict {
  if (wr.decided > 0 && wr.upper - wr.lower < 1e-12 && Math.abs(wr.rate - 0.25) < 1e-12) return 'no-change';
  if (wr.lower > 0.25) return 'promote-candidate';
  if (!finalStage && wr.upper >= 0.25) return 'need-more';
  return 'reject';
}

/** 综合净得分判定：对 3 个冠军理论均值是 0；下限 > 0 视为统计显著提升 */
export function judgeNetScore(net: ClusterEstimate, validGames: number, finalStage: boolean): Verdict {
  if (validGames > 0 && net.upper - net.lower < 1e-12 && Math.abs(net.mean) < 1e-12) return 'no-change';
  if (net.lower > 0) return 'promote-candidate';
  if (!finalStage && net.upper >= 0) return 'need-more';
  return 'reject';
}

/** 回归闸门：对旧版 AI 的成绩不得比第 0 代低 2 个百分点以上 */
export function passesGate(challenger: WinRate, gen0: WinRate): boolean {
  return challenger.rate >= gen0.rate - 0.02 - 1e-12;
}

/** 留出集门槛：最终冠军 对 3 个第 0 代 的置信区间下限须高于 25% 才写回默认参数 */
export function holdoutPasses(championVsGen0: WinRate | null): boolean {
  return championVsGen0 !== null && championVsGen0.lower > 0.25;
}
