import { createHarness, silenceForBatch, GameOutcome } from './harness';
import type { EvalJob } from './evaluate';

silenceForBatch();

process.on('message', async (job: EvalJob) => {
  const harness = createHarness({ enableGhost: job.enableGhost === true });
  const outcomes: GameOutcome[] = [];
  const total = job.seeds.length;
  let done = 0;
  for (const seed of job.seeds) {
    outcomes.push(...(await harness.playSeed(seed, job.challenger, job.opponent)));
    done += 1;
    // silenceForBatch 会把 console.log 变成空操作；进度走 stderr，fork 默认继承父进程 stderr
    process.stderr.write(`进度: pid=${process.pid} 种子=${seed} 已完成=${done}/${total}\n`);
  }
  process.send!(outcomes);
});
