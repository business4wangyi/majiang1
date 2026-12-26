### Task 3: 8 进程并行评测 + 逐局胜者导出 + 录制改造前基线

**Files:**
- Create: `scripts/training/majiang/selfplay/worker.ts`
- Create: `scripts/training/majiang/selfplay/evaluate.ts`
- Create: `scripts/training/majiang/selfplay/record-winners.ts`

**Interfaces:**
- Consumes: `createHarness`、`silenceForBatch`、`PlayerSpec`、`GameOutcome`（Task 2）。
- Produces:
  - `interface EvalJob { seeds: number[]; challenger: PlayerSpec; opponent: PlayerSpec }`
  - `evaluate(job: EvalJob, workers?: number): Promise<GameOutcome[]>`（默认 8；结果按 `seed`、`challengerSeat` 升序）
  - `seedRange(from: number, to: number): number[]`（含两端）
  - 命令行：`npx ts-node --transpile-only scripts/training/majiang/selfplay/record-winners.ts <起始种子> <结束种子> <对手 p1|legacy> <输出json> [进程数=8]`

- [ ] **Step 1: 实现子进程**

新建 `scripts/training/majiang/selfplay/worker.ts`：

```ts
import { createHarness, silenceForBatch, GameOutcome } from './harness';
import type { EvalJob } from './evaluate';

silenceForBatch();
const harness = createHarness();

process.on('message', async (job: EvalJob) => {
  const outcomes: GameOutcome[] = [];
  for (const seed of job.seeds) {
    outcomes.push(...(await harness.playSeed(seed, job.challenger, job.opponent)));
  }
  process.send!(outcomes);
});
```

- [ ] **Step 2: 实现调度**

新建 `scripts/training/majiang/selfplay/evaluate.ts`：

```ts
import { fork } from 'child_process';
import * as path from 'path';
import type { GameOutcome, PlayerSpec } from './harness';

export interface EvalJob {
  seeds: number[];
  challenger: PlayerSpec;
  opponent: PlayerSpec;
}

export function seedRange(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

function runWorker(job: EvalJob): Promise<GameOutcome[]> {
  return new Promise((resolve, reject) => {
    const child = fork(path.join(__dirname, 'worker.ts'), [], {
      execArgv: ['-r', 'ts-node/register/transpile-only'],
    });
    child.once('message', (msg) => {
      resolve(msg as GameOutcome[]);
      child.kill();
    });
    child.once('error', reject);
    child.once('exit', (code) => {
      if (code) reject(new Error(`评测子进程退出码 ${code}`));
    });
    child.send(job);
  });
}

/** 种子按下标轮流分给各子进程；每个子进程是独立 harness，结果与单进程逐局一致（Task 3 Step 4 验证） */
export async function evaluate(job: EvalJob, workers = 8): Promise<GameOutcome[]> {
  const chunks = Array.from({ length: workers }, (_, w) =>
    job.seeds.filter((_, i) => i % workers === w)
  ).filter((c) => c.length > 0);
  const parts = await Promise.all(chunks.map((seeds) => runWorker({ ...job, seeds })));
  return parts.flat().sort((a, b) => a.seed - b.seed || a.challengerSeat - b.challengerSeat);
}
```

- [ ] **Step 3: 实现导出命令**

新建 `scripts/training/majiang/selfplay/record-winners.ts`：

```ts
/**
 * 逐局胜者导出，用于复现性、并行一致性、默认参数等价检查（对比两次输出文件是否完全相同）。
 * 挑战者固定为 P1 默认参数。
 * 用法: npx ts-node --transpile-only scripts/training/majiang/selfplay/record-winners.ts <起始种子> <结束种子> <p1|legacy> <输出json> [进程数=8]
 */
import * as fs from 'fs';
import * as path from 'path';
import { evaluate, seedRange } from './evaluate';

const [fromArg, toArg, opponentArg, out, workersArg = '8'] = process.argv.slice(2);
if (!fromArg || !toArg || (opponentArg !== 'p1' && opponentArg !== 'legacy') || !out) {
  process.stderr.write('用法: record-winners.ts <起始种子> <结束种子> <p1|legacy> <输出json> [进程数=8]\n');
  process.exit(2);
}

(async () => {
  const t0 = Date.now();
  const outcomes = await evaluate(
    {
      seeds: seedRange(Number(fromArg), Number(toArg)),
      challenger: { strategy: 'p1' },
      opponent: { strategy: opponentArg },
    },
    Number(workersArg)
  );
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(outcomes, null, 1));
  process.stdout.write(`写入 ${outcomes.length} 局，用时 ${((Date.now() - t0) / 1000).toFixed(0)} 秒 → ${out}\n`);
})().catch((e) => {
  process.stderr.write(String(e instanceof Error ? e.stack : e) + '\n');
  process.exit(1);
});
```

- [ ] **Step 4: 验收「固定种子可复现」与「并行正确」**

```bash
R=scripts/training/majiang/selfplay/record-winners.ts
npx ts-node --transpile-only $R 1 40 legacy /tmp/majiang-selfplay/w1.json 1
npx ts-node --transpile-only $R 1 40 legacy /tmp/majiang-selfplay/w8a.json 8
npx ts-node --transpile-only $R 1 40 legacy /tmp/majiang-selfplay/w8b.json 8
cmp /tmp/majiang-selfplay/w1.json /tmp/majiang-selfplay/w8a.json && cmp /tmp/majiang-selfplay/w8a.json /tmp/majiang-selfplay/w8b.json && echo 一致
```

Expected: 每条输出「写入 160 局」，最后打印 `一致`。记下 8 进程的用时，换算 1000 局的耗时写进本任务提交说明（设计估计 2~3 分钟）。

若 `w1` 与 `w8a` 不一致：说明结果依赖进程里之前打过的局，按 Task 2 Step 4 的排查方向处理，修好再继续。

- [ ] **Step 5: 录制改造前基线（4 个 P1，种子 1~200，共 800 局）**

```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/record-winners.ts 1 200 p1 /tmp/majiang-selfplay/baseline-4p1.json 8
```

Expected: 「写入 800 局」。这份文件是 Task 4 默认参数等价检查的对照，**Task 4 改代码前必须已生成**。

- [ ] **Step 6: 提交**

```bash
git add scripts/training/majiang/selfplay/worker.ts scripts/training/majiang/selfplay/evaluate.ts scripts/training/majiang/selfplay/record-winners.ts
git commit -m "feat(majiang): 新增 8 进程并行评测与逐局胜者导出"
git push
```

---

