/**
 * 麻将 P1 综合评测命令行入口：
 * 输出每局净得分（含 95% 种子簇置信区间）、有胜负局和牌率、全局和牌率、自摸率、放铳率、流局率、平均胡牌分与平均放铳失分。
 * 支持无鬼局与鬼牌局（--ghost）。
 *
 * 用法示例：
 *   npx ts-node --transpile-only scripts/training/majiang/selfplay/eval-comprehensive.ts --from 1 --to 200 --opponent p1 --workers 8
 *   npx ts-node --transpile-only scripts/training/majiang/selfplay/eval-comprehensive.ts --from 1 --to 200 --opponent legacy --params '{"callQualityGate":1}'
 *   npx ts-node --transpile-only scripts/training/majiang/selfplay/eval-comprehensive.ts --from 1 --to 2 --opponent p1 --challenger p1_mc --workers 1
 */
import { DEFAULT_P1_PARAMS, P1Params } from '../../../../src/majiang/strategy/heuristics/p1-params';
import { evaluate, seedRange } from './evaluate';
import { ComprehensiveStats, judge, judgeNetScore, summarizeOutcomes } from './stats';

function parseArgs(argv: string[]) {
  const get = (flag: string, def?: string) => {
    const idx = argv.indexOf(flag);
    return idx >= 0 && idx + 1 < argv.length ? argv[idx + 1] : def;
  };
  const from = Number(get('--from', '1'));
  const to = Number(get('--to', '200'));
  const workers = Number(get('--workers', '8'));
  const opponent = (get('--opponent', 'p1') as 'p1' | 'legacy');
  const challenger = (get('--challenger', 'p1') as 'p1' | 'p1_mc');
  if (challenger !== 'p1' && challenger !== 'p1_mc') {
    throw new Error(`--challenger 须为 p1 或 p1_mc，收到: ${challenger}`);
  }
  const enableGhost = argv.includes('--ghost');
  const label = get('--label', enableGhost ? 'ghost' : 'no-ghost')!;
  const paramsJson = get('--params');
  const challengerParams: P1Params = paramsJson
    ? { ...DEFAULT_P1_PARAMS, ...JSON.parse(paramsJson) }
    : { ...DEFAULT_P1_PARAMS };
  const jsonOnly = argv.includes('--json');
  return { from, to, workers, opponent, challenger, enableGhost, label, challengerParams, jsonOnly };
}

const pct = (x: number) => `${(x * 100).toFixed(2)}%`;
const num = (x: number, d = 3) => (x >= 0 ? '+' : '') + x.toFixed(d);

export function formatSummaryRow(label: string, s: ComprehensiveStats, elapsedMs: number): string {
  const net = `${num(s.netScore.mean)} (${num(s.netScore.lower)} ~ ${num(s.netScore.upper)})`;
  const wr = `${pct(s.decidedWinRate.rate)} (${pct(s.decidedWinRate.lower)} ~ ${pct(s.decidedWinRate.upper)})`;
  const sec = (elapsedMs / 1000).toFixed(1);
  return [
    label,
    s.enableGhost ? '鬼牌局' : '无鬼局',
    `${s.validGames}局/${s.seeds}种`,
    net,
    wr,
    pct(s.allWinRate.mean),
    `${pct(s.tsumoRate.mean)} (占胡${pct(s.tsumoShareOfWins)})`,
    pct(s.dealInRate.mean),
    pct(s.drawRate.mean),
    s.avgWinScore.mean.toFixed(2),
    s.avgDealInLoss.mean.toFixed(2),
    `${sec}s`,
  ].join(' | ');
}

if (require.main === module) {
  (async () => {
    const cfg = parseArgs(process.argv.slice(2));
    const t0 = Date.now();
    const outcomes = await evaluate(
      {
        seeds: seedRange(cfg.from, cfg.to),
        challenger: cfg.challenger === 'p1_mc' ? { strategy: 'p1_mc' } : { strategy: 'p1', params: cfg.challengerParams },
        opponent: cfg.opponent === 'legacy' ? { strategy: 'legacy' } : { strategy: 'p1', params: DEFAULT_P1_PARAMS },
        enableGhost: cfg.enableGhost,
      },
      cfg.workers
    );
    const elapsedMs = Date.now() - t0;
    const summary = summarizeOutcomes(outcomes);
    const payload = {
      label: cfg.label,
      opponent: cfg.opponent,
      from: cfg.from,
      to: cfg.to,
      elapsedMs,
      netVerdict: judgeNetScore(summary.netScore, summary.validGames, true),
      winRateVerdict: judge(summary.decidedWinRate, true),
      summary,
    };
    if (cfg.jsonOnly) {
      process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
    } else {
      process.stdout.write('| 组别 | 局制 | 样本 | 均净得分 (95% CI) | 有胜负和牌率 (95% CI) | 全局和牌率 | 自摸率 | 放铳率 | 流局率 | 均胡分 | 均放铳失分 | 耗时 |\n');
      process.stdout.write('|---|---|---|---|---|---|---|---|---|---|---|---|\n');
      process.stdout.write(`| ${formatSummaryRow(cfg.label, summary, elapsedMs)} |\n`);
      process.stdout.write(`判定: netScore=${payload.netVerdict}, decidedWinRate=${payload.winRateVerdict}, softFails=${summary.softFails}\n`);
    }
  })().catch((e) => {
    process.stderr.write(String(e instanceof Error ? e.stack : e) + '\n');
    process.exit(1);
  });
}
