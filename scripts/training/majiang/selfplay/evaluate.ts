import { fork, ChildProcess } from 'child_process';
import * as path from 'path';
import type { GameOutcome, PlayerSpec } from './harness';

export interface EvalJob {
  seeds: number[];
  challenger: PlayerSpec;
  opponent: PlayerSpec;
  /** 是否开启鬼牌局（默认 false） */
  enableGhost?: boolean;
}

export function seedRange(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

function runWorker(job: EvalJob, children: ChildProcess[]): Promise<GameOutcome[]> {
  return new Promise((resolve, reject) => {
    const child = fork(path.join(__dirname, 'worker.ts'), [], {
      execArgv: ['-r', 'ts-node/register/transpile-only'],
    });
    children.push(child);
    child.once('message', (msg) => {
      resolve(msg as GameOutcome[]);
      child.kill();
    });
    child.once('error', reject);
    child.once('exit', (code, sig) => reject(new Error(`评测子进程退出 ${code ?? sig}`)));
    child.send(job);
  });
}

/** 种子按下标轮流分给各子进程；每个子进程是独立 harness，结果与单进程逐局一致（Task 3 Step 4 验证） */
export async function evaluate(job: EvalJob, workers = 8): Promise<GameOutcome[]> {
  if (!Number.isInteger(workers) || workers < 1) throw new Error(`进程数须为正整数: ${workers}`);
  const chunks = Array.from({ length: workers }, (_, w) =>
    job.seeds.filter((_, i) => i % workers === w)
  ).filter((c) => c.length > 0);
  const children: ChildProcess[] = [];
  try {
    const parts = await Promise.all(chunks.map((seeds) => runWorker({ ...job, seeds }, children)));
    return parts.flat().sort((a, b) => a.seed - b.seed || a.challengerSeat - b.challengerSeat);
  } catch (e) {
    children.forEach((c) => c.kill());
    throw e;
  }
}
