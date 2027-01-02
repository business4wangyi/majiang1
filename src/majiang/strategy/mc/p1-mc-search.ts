import { Game } from '../../core/game';
import { GameEventHandler } from '../../ui/game-event-handler';
import { AIPlayer } from '../agents/ai-player';
import { McAction } from './p1-mc-candidates';
import { DEFAULT_P1_MC_CONFIG, P1McConfig } from './p1-mc-config';
import { determinizeMcWorld } from './p1-mc-determinize';
import { buildMcPublicView } from './p1-mc-public-view';
import { rolloutMcAction } from './p1-mc-rollout';

type ScoreSlot = { sum: number; n: number; failed: boolean };

/**
 * 同一批补全世界上比较各候选的平均净得分。
 * 超时、补全失败、模拟抛错、并列或无有效样本时回退上一代当场选择。
 */
export async function searchMcAction(opts: {
  game: Game;
  handler: GameEventHandler;
  selfIndex: number;
  candidates: McAction[];
  fallback: McAction;
  config?: P1McConfig;
}): Promise<McAction> {
  const { candidates, fallback } = opts;
  if (candidates.length === 0) return fallback;
  // 模拟局内已上锁：直接回退，禁止再开一轮搜索，也不改外层的锁
  if (AIPlayer.rolloutLock) return fallback;

  const config: P1McConfig = { ...DEFAULT_P1_MC_CONFIG, ...opts.config };
  const now = config.now ?? Date.now;
  const started = now();
  const limit = config.timeLimitMs;
  if (limit <= 0) return fallback;

  AIPlayer.rolloutLock = true;
  try {
    return await runWorldSearch(opts, config, now, started, limit);
  } finally {
    AIPlayer.rolloutLock = false;
  }
}

async function runWorldSearch(
  opts: {
    game: Game;
    handler: GameEventHandler;
    selfIndex: number;
    candidates: McAction[];
    fallback: McAction;
  },
  config: P1McConfig,
  now: () => number,
  started: number,
  limit: number
): Promise<McAction> {
  const { game, handler, selfIndex, candidates, fallback } = opts;
  // 只从公开视图补全，不读别人手牌内容，不读真实牌山顺序
  const view = buildMcPublicView(game, selfIndex);
  const scores: ScoreSlot[] = candidates.map(() => ({ sum: 0, n: 0, failed: false }));
  const random = config.random ?? Math.random;
  const earlyStopGap = config.earlyStopGap ?? DEFAULT_P1_MC_CONFIG.earlyStopGap;
  let alive = candidates.map((_, i) => i);

  for (let w = 0; w < config.worlds; w++) {
    if (now() - started >= limit) return fallback;
    const world = determinizeMcWorld(view, random);
    if (!world) continue;
    for (const i of alive) {
      if (now() - started >= limit) return fallback;
      try {
        const delta = await rolloutMcAction({
          liveGame: game,
          liveHandler: handler,
          selfIndex,
          world,
          action: candidates[i],
        });
        scores[i].sum += delta;
        scores[i].n += 1;
      } catch {
        scores[i].failed = true;
      } finally {
        // rollout 结束会清锁；搜索未结束前必须保持禁止再搜索
        AIPlayer.rolloutLock = true;
      }
      // 单次模拟不能中途打断；跑完后若已超时，立刻回退，不用超预算样本选优
      if (now() - started >= limit) return fallback;
    }
    if (w + 1 < config.worlds) {
      alive = survivingAfterWorld(scores, alive, earlyStopGap);
      if (alive.length === 0) return fallback;
      // 只剩 1 张时后面几遍改变不了比较结果
      if (alive.length === 1) break;
    }
  }
  return pickBestOrFallback(candidates, scores, fallback);
}

function survivingAfterWorld(scores: ScoreSlot[], alive: number[], earlyStopGap: number): number[] {
  const valid = alive.filter((i) => !scores[i].failed && scores[i].n > 0);
  if (valid.length <= 1) return valid;
  let bestAvg = -Infinity;
  for (const i of valid) {
    bestAvg = Math.max(bestAvg, scores[i].sum / scores[i].n);
  }
  return valid.filter((i) => bestAvg - scores[i].sum / scores[i].n < earlyStopGap);
}

/** 有效候选里取平均分最高者；并列或全无有效样本则回退。 */
function pickBestOrFallback(
  candidates: McAction[],
  scores: ScoreSlot[],
  fallback: McAction
): McAction {
  let bestAvg = -Infinity;
  let bestIndex = -1;
  let tied = false;
  for (let i = 0; i < candidates.length; i++) {
    if (scores[i].failed || scores[i].n === 0) continue;
    const avg = scores[i].sum / scores[i].n;
    if (bestIndex < 0 || avg > bestAvg) {
      bestAvg = avg;
      bestIndex = i;
      tied = false;
    } else if (avg === bestAvg) {
      tied = true;
    }
  }
  if (bestIndex < 0 || tied) return fallback;
  return candidates[bestIndex];
}
