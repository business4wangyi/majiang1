/**
 * 逐局胜者导出，用于复现性、并行一致性、默认参数等价检查（对比两次输出文件是否完全相同）。
 * 挑战者固定为 P1 默认参数。
 * 用法: npx ts-node --transpile-only scripts/training/majiang/selfplay/record-winners.ts <起始种子> <结束种子> <p1|legacy> <输出json> [进程数=8]
 */
import * as fs from 'fs';
import * as path from 'path';
import { evaluate, seedRange } from './evaluate';

const [fromArg, toArg, opponentArg, out, workersArg = '8'] = process.argv.slice(2);
const [from, to, workers] = [fromArg, toArg, workersArg].map(Number);
if (
  !Number.isInteger(from) || !Number.isInteger(to) || !Number.isInteger(workers) ||
  from < 1 || to < from || workers < 1 ||
  (opponentArg !== 'p1' && opponentArg !== 'legacy') || !out
) {
  process.stderr.write('用法: record-winners.ts <起始种子> <结束种子> <p1|legacy> <输出json> [进程数=8]\n');
  process.exit(2);
}

(async () => {
  const t0 = Date.now();
  const outcomes = await evaluate(
    {
      seeds: seedRange(from, to),
      challenger: { strategy: 'p1' },
      opponent: { strategy: opponentArg },
    },
    workers
  );
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(outcomes, null, 1));
  process.stdout.write(`写入 ${outcomes.length} 局，用时 ${((Date.now() - t0) / 1000).toFixed(0)} 秒 → ${out}\n`);
})().catch((e) => {
  process.stderr.write(String(e instanceof Error ? e.stack : e) + '\n');
  process.exit(1);
});
