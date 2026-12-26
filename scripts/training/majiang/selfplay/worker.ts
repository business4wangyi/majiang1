import { createHarness, silenceForBatch, GameOutcome } from './harness';
import type { EvalJob } from './evaluate';

silenceForBatch();

process.on('message', async (job: EvalJob) => {
  const harness = createHarness({ enableGhost: job.enableGhost === true });
  const outcomes: GameOutcome[] = [];
  for (const seed of job.seeds) {
    outcomes.push(...(await harness.playSeed(seed, job.challenger, job.opponent)));
  }
  process.send!(outcomes);
});
