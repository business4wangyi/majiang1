/**
 * 自我对弈调参主循环：挑战者 对 3 个冠军，两段式判定 + 回归闸门，晋级即换冠军。
 * 用法: npx ts-node --transpile-only scripts/training/majiang/selfplay/selfplay-loop.ts
 * 环境变量（括号内为默认）：
 *   SELFPLAY_OUT_DIR(models/majiang/selfplay) SELFPLAY_WORKERS(8)
 *   SELFPLAY_STAGE1_SEEDS(250) SELFPLAY_STAGE2_SEEDS(500) SELFPLAY_GATE_SEEDS(250) SELFPLAY_FINAL_SEEDS(250)
 *   SELFPLAY_MAX_REJECTS(20) SELFPLAY_MAX_HOURS(8) SELFPLAY_RNG_SEED(20261224)
 *   SELFPLAY_WRITE_DEFAULTS(1；0 = 不写回游戏默认参数，冒烟用)
 */
import * as fs from 'fs';
import * as path from 'path';
import { DEFAULT_P1_PARAMS, P1Params } from '../../../../src/majiang/strategy/heuristics/p1-params';
import { evaluate, EvalJob, seedRange } from './evaluate';
import type { GameOutcome, PlayerSpec } from './harness';
import { mutate, paramsKey } from './mutate';
import { FinalCheck, Generation, renderDefaultParamsFile, renderReport, TrialRecord } from './report';
import { mulberry32 } from './rng';
import { challengerWinRate, judge, passesGate, WinRate } from './stats';

const env = (k: string, d: number) => (process.env[k] !== undefined ? Number(process.env[k]) : d);
const ROOT = path.join(__dirname, '../../../..');
const OUT_DIR = path.resolve(ROOT, process.env.SELFPLAY_OUT_DIR ?? 'models/majiang/selfplay');
const WORKERS = env('SELFPLAY_WORKERS', 8);
const S1 = env('SELFPLAY_STAGE1_SEEDS', 250);
const S2 = env('SELFPLAY_STAGE2_SEEDS', 500);
const GATE = env('SELFPLAY_GATE_SEEDS', 250);
const FINAL = env('SELFPLAY_FINAL_SEEDS', 250);
const MAX_REJECTS = env('SELFPLAY_MAX_REJECTS', 20);
const MAX_HOURS = env('SELFPLAY_MAX_HOURS', 8);
const WRITE_DEFAULTS = env('SELFPLAY_WRITE_DEFAULTS', 1) === 1;
const DEFAULT_PARAMS_FILE = path.join(ROOT, 'src/majiang/strategy/heuristics/p1-default-params.ts');

/** 种子区间互不重叠：基线 1~200 / 最终对比 800001~ / 闸门 900001~ / 第 k 个挑战者 1000000+k*10000~ */
const GATE_SEEDS = seedRange(900_001, 900_000 + GATE);
const FINAL_SEEDS = seedRange(800_001, 800_000 + FINAL);
const trialBase = (k: number) => 1_000_000 + k * 10_000;

const LEGACY: PlayerSpec = { strategy: 'legacy' };
const p1 = (params: P1Params): PlayerSpec => ({ strategy: 'p1', params });

const logFile = path.join(OUT_DIR, 'selfplay.log');
function log(line: string): void {
  const msg = `${new Date().toISOString()} ${line}\n`;
  fs.appendFileSync(logFile, msg, 'utf8');
  process.stderr.write(msg);
}

/** 出错局超过 5% 说明对局本身有问题，继续跑只会得出错误结论 */
async function play(job: EvalJob): Promise<GameOutcome[]> {
  const outcomes = await evaluate(job, WORKERS);
  const failed = outcomes.filter((o) => o.softFail);
  if (failed.length > outcomes.length * 0.05) {
    throw new Error(`出错局过多 ${failed.length}/${outcomes.length}，首个错误：${failed[0].error ?? '未知'}`);
  }
  return outcomes;
}

async function rate(seeds: number[], challenger: PlayerSpec, opponent: PlayerSpec): Promise<WinRate> {
  return challengerWinRate(await play({ seeds, challenger, opponent }));
}

function nextUnseen(champion: P1Params, rng: () => number, seen: Set<string>): P1Params | null {
  for (let i = 0; i < 200; i++) {
    const c = mutate(champion, rng);
    if (!seen.has(paramsKey(c))) return c;
  }
  return null;
}

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const rng = mulberry32(env('SELFPLAY_RNG_SEED', 20261224));
  const gen0 = { ...DEFAULT_P1_PARAMS };
  let champion = gen0;

  log(`开始：第 0 代 ${paramsKey(gen0)}，先跑闸门基线`);
  const gen0Gate = await rate(GATE_SEEDS, p1(gen0), LEGACY);
  const generations: Generation[] = [{ gen: 0, params: gen0, fromTrial: null, gate: gen0Gate }];
  const trials: TrialRecord[] = [];
  const seen = new Set([paramsKey(gen0)]);
  const save = (extra: object = {}) =>
    fs.writeFileSync(
      path.join(OUT_DIR, 'champions.json'),
      JSON.stringify({ startedAt, generations, trials, ...extra }, null, 2)
    );

  let rejectStreak = 0;
  let k = 0;
  let stopReason = '';
  for (;;) {
    if (rejectStreak >= MAX_REJECTS) { stopReason = `连续 ${MAX_REJECTS} 个挑战者落选`; break; }
    if (Date.now() - t0 >= MAX_HOURS * 3600_000) { stopReason = `运行满 ${MAX_HOURS} 小时`; break; }
    const challenger = nextUnseen(champion, rng, seen);
    if (!challenger) { stopReason = '当前冠军一步之内的参数组合已全部评测'; break; }
    seen.add(paramsKey(challenger));
    k += 1;

    const base = trialBase(k);
    let outcomes = await play(
      { seeds: seedRange(base + 1, base + S1), challenger: p1(challenger), opponent: p1(champion) });
    let vsChampion = challengerWinRate(outcomes);
    let verdict = judge(vsChampion, false);
    if (verdict === 'need-more') {
      outcomes = outcomes.concat(await play(
        { seeds: seedRange(base + S1 + 1, base + S1 + S2), challenger: p1(challenger), opponent: p1(champion) }));
      vsChampion = challengerWinRate(outcomes);
      verdict = judge(vsChampion, true);
    }

    let gate: WinRate | null = null;
    let promoted = false;
    if (verdict === 'promote-candidate') {
      gate = await rate(GATE_SEEDS, p1(challenger), LEGACY);
      promoted = passesGate(gate, gen0Gate);
    }
    trials.push({ k, params: challenger, vsChampion, gate, promoted });
    log(`挑战者 ${k} [${paramsKey(challenger)}] 对冠军 ${(vsChampion.rate * 100).toFixed(2)}% ` +
      `(${(vsChampion.lower * 100).toFixed(2)}~${(vsChampion.upper * 100).toFixed(2)}) ` +
      `闸门 ${gate ? (gate.rate * 100).toFixed(2) + '%' : '-'} → ${promoted ? '晋级' : '落选'}`);

    if (promoted) {
      champion = challenger;
      generations.push({ gen: generations.length, params: challenger, fromTrial: k, gate: gate! });
      rejectStreak = 0;
    } else {
      rejectStreak += 1;
    }
    save();
  }

  log(`停止：${stopReason}；跑最终对比`);
  const changed = paramsKey(champion) !== paramsKey(gen0);
  const championVsLegacy = await rate(FINAL_SEEDS, p1(champion), LEGACY);
  const finalCheck: FinalCheck = {
    championVsLegacy,
    gen0VsLegacy: changed ? await rate(FINAL_SEEDS, p1(gen0), LEGACY) : championVsLegacy,
    championVsGen0: changed ? await rate(FINAL_SEEDS, p1(champion), p1(gen0)) : null,
  };

  const wroteDefaults = WRITE_DEFAULTS && changed;
  if (wroteDefaults) fs.writeFileSync(DEFAULT_PARAMS_FILE, renderDefaultParamsFile(champion));
  const finishedAt = new Date().toISOString();
  save({ finishedAt, stopReason, finalCheck, wroteDefaults });
  fs.writeFileSync(
    path.join(OUT_DIR, 'report.md'),
    renderReport({ startedAt, finishedAt, stopReason, generations, trials, finalCheck, wroteDefaults })
  );
  log(`完成：最终冠军 ${paramsKey(champion)}，写回默认参数=${wroteDefaults}`);
})().catch((e) => {
  log('出错 ' + (e instanceof Error ? e.stack : String(e)));
  process.exit(1);
});
