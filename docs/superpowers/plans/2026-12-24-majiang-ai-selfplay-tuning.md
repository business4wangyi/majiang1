# 麻将 AI 评测地基 + 自我对弈调参 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让 P1 AI 的 6 个参数可配置，搭好「固定种子 + 复式对局 + 8 进程并行」的评测地基，再用「挑战者 对 3 个冠军」的爬山循环自动调参，最终冠军写回游戏默认参数。

**Architecture:** core 只加「洗牌可传随机源」；strategy 把防守开关、危险度、有效牌容差改成读参数（默认值与现在完全一致）；评测与循环全部放在 `scripts/training/majiang/selfplay/`，主进程只做调度和统计，对局在子进程里跑。

**Tech Stack:** TypeScript、ts-node 10.9（子进程用 `ts-node/register/transpile-only`）、mocha 11 + chai、Node `child_process.fork`。

**设计文档：** `docs/superpowers/specs/2026-12-24-majiang-ai-selfplay-tuning-design.md`

```mermaid
graph TB
  subgraph CORE["core 只加可选参数"]
    T1["tile.ts shuffleTiles 可传随机源"]
    T2["tile-manager.ts setRandomSource"]
  end
  subgraph STRAT["strategy 读参数"]
    P["p1-params.ts 参数定义与搜索范围"]
    PD["p1-default-params.ts 默认值 由循环覆盖"]
    DM["defense-mode.ts"]
    DR["discard-ranker.ts"]
    AI["ai-player.ts setP1Params"]
  end
  subgraph SCRIPT["scripts training majiang selfplay"]
    H["harness.ts 单种子4局复式"]
    W["worker.ts 子进程"]
    E["evaluate.ts 8进程调度"]
    S["stats.ts 胜局占比 置信区间 判定"]
    M["mutate.ts 生成挑战者"]
    R["report.ts 报告与默认参数文件"]
    L["selfplay-loop.ts 主循环"]
    RW["record-winners.ts 逐局胜者导出"]
  end
  T1 --> T2 --> H
  P --> DM
  P --> DR
  PD --> P
  DM --> AI
  DR --> AI
  AI --> H
  H --> W --> E
  E --> L
  E --> RW
  S --> L
  M --> L
  R --> L
  L -->|"写回"| PD
```

## Global Constraints

- 不改 `src/majiang/ui/`，不改规则判定（胡、吃、碰、杠、胜负）；core 只加可选参数，不传时行为不变（线上仍用 `Math.random()`）。
- 全部参数默认值与当前 P1 代码一致：牌墙上限 24、对手副露下限 2、自己向听下限 2、字牌危险 1、数牌危险 2、有效牌容差 0。
- 搜索范围：牌墙上限 12~72 步长 4（终审放宽：实测默认 24 时防守几乎不触发）；对手副露下限 1~3 步长 1；自己向听下限 1~4 步长 1；字牌危险 0~3 步长 1；数牌危险 1~3 步长 1；有效牌容差 0~4 步长 1。
- 复式：一个种子 4 局，牌山相同，**庄家固定座位 0**，挑战者依次坐座位 0、1、2、3。
- 胜局占比 = 挑战者胜局数 / 有胜负的局数（平局、出错局不计）；误差按种子为单位算，95% 置信区间。
- 晋级：第一批 250 种子（1000 局），下限 > 25% 进闸门，上限 < 25% 落选，否则补 500 种子（累计 750 种子 / 3000 局）再看下限 > 25%。恰好 25% 且区间宽度为 0（打法与冠军完全相同）记为「无变化」：不补第二批、不跑闸门、不计入连续落选。
- 回归闸门：同一组闸门种子上「挑战者 对 3 个旧版 AI」的胜局占比 ≥ 第 0 代同口径成绩 − 2 个百分点。
- 停止：连续 20 个挑战者落选，或总时长满 8 小时；最终冠军与第 0 代不同、且留出集「最终冠军 对 3 个第 0 代」置信区间下限 > 25% 时才自动写回默认参数；报告写明写回与否及原因。
- 冠军存档 `models/majiang/selfplay/champions.json` 与报告 `models/majiang/selfplay/report.md` 入库；`*.log`（已被 `.gitignore` 忽略）和 `/tmp/majiang-selfplay/` 下的临时导出不入库。
- 提交：中文提交说明；本仓默认不主动提交，执行到提交步骤时须已获用户授权；每次提交后必须 `git push`。
- 现有 `scripts/training/majiang/battle-p1-vs-legacy-1000.ts` 不改（新评测入口另建，旧脚本保留作历史对照）。

---

### Task 1: 洗牌可传随机源（core 可复现）

**Files:**
- Create: `scripts/training/majiang/selfplay/rng.ts`
- Modify: `src/majiang/core/tile.ts:109-120`
- Modify: `src/majiang/core/tile-manager.ts:11-36`
- Test: `tests/majiang/selfplay-tuning.test.ts`

**Interfaces:**
- Produces: `mulberry32(seed: number): () => number`（`rng.ts`）；`shuffleTiles(tiles: Tile[], random?: () => number): Tile[]`；`TileManager#setRandomSource(random?: () => number): void`（不传即恢复 `Math.random`）。

- [ ] **Step 1: 写失败测试**

新建 `tests/majiang/selfplay-tuning.test.ts`：

```ts
import { expect } from 'chai';
import { createFullTileSet, shuffleTiles } from '../../src/majiang/core/tile';
import { TileManager } from '../../src/majiang/core/tile-manager';
import { mulberry32 } from '../../scripts/training/majiang/selfplay/rng';

describe('selfplay · 可复现洗牌', () => {
  const order = (seed: number) =>
    shuffleTiles(createFullTileSet(), mulberry32(seed)).map((t) => t.id).join(',');

  it('同一种子两次洗牌顺序一致，不同种子不一致', () => {
    expect(order(7)).to.equal(order(7));
    expect(order(7)).to.not.equal(order(8));
  });

  it('不传随机源时仍正常洗牌（线上默认 Math.random）', () => {
    expect(shuffleTiles(createFullTileSet())).to.have.length(createFullTileSet().length);
  });

  it('TileManager 设随机源后牌山可复现，恢复后不影响默认', () => {
    const tm = TileManager.getInstance();
    const draw13 = (seed: number) => {
      tm.setRandomSource(mulberry32(seed));
      tm.reset();
      return Array.from({ length: 13 }, () => tm.drawTile()!.id).join(',');
    };
    try {
      expect(draw13(3)).to.equal(draw13(3));
    } finally {
      tm.setRandomSource();
      tm.reset();
    }
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/selfplay-tuning.test.ts`
Expected: FAIL，报 `Cannot find module '../../scripts/training/majiang/selfplay/rng'`。

- [ ] **Step 3: 实现**

新建 `scripts/training/majiang/selfplay/rng.ts`：

```ts
/** 32 位种子随机源（mulberry32），返回 [0, 1)；同一种子序列固定 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

`src/majiang/core/tile.ts` 的 `shuffleTiles` 改为：

```ts
// 洗牌函数；random 仅评测时传入种子随机源，线上不传
export function shuffleTiles(tiles: Tile[], random: () => number = Math.random): Tile[] {
  const shuffled = [...tiles];
  
  // Fisher-Yates 洗牌算法
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  
  return shuffled;
}
```

`src/majiang/core/tile-manager.ts`：在 `private remainingTiles` 下加字段与方法，`reset()` 透传：

```ts
  private random: () => number = Math.random;
```

```ts
  /** 评测用：传入种子随机源让牌山可复现；不传恢复 Math.random */
  public setRandomSource(random: () => number = Math.random): void {
    this.random = random;
  }
```

```ts
    this.tiles = shuffleTiles(createFullTileSet(), this.random);
```

- [ ] **Step 4: 运行确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/selfplay-tuning.test.ts`
Expected: 3 passing。

- [ ] **Step 5: 回归**

Run: `npm run test:unit`
Expected: 全绿（与改动前通过数一致）。

- [ ] **Step 6: 提交**

```bash
git add scripts/training/majiang/selfplay/rng.ts src/majiang/core/tile.ts src/majiang/core/tile-manager.ts tests/majiang/selfplay-tuning.test.ts
git commit -m "feat(majiang): 洗牌支持传入种子随机源，评测可复现"
git push
```

---

### Task 2: 单种子复式对局 harness

**Files:**
- Create: `scripts/training/majiang/selfplay/harness.ts`
- Test: `tests/majiang/integration/selfplay-harness.test.ts`（路径含 `/integration/`，自动归集成层）

**Interfaces:**
- Consumes: `mulberry32`、`TileManager#setRandomSource`（Task 1）。
- Produces:
  - `type PlayerSpec = { strategy: 'legacy' } | { strategy: 'p1' }`（Task 4 会给 p1 加 `params?`）
  - `interface GameOutcome { seed: number; challengerSeat: number; bankerSeat: number; winners: number[]; softFail: boolean }`
  - `const BANKER_SEAT = 0`
  - `createHarness(): { playSeed(seed: number, challenger: PlayerSpec, opponent: PlayerSpec): Promise<GameOutcome[]> }`
  - `silenceForBatch(): void`（静音输出 + 拦截 `process.exit`，只给命令行与子进程用，测试不调）

- [ ] **Step 1: 写失败测试**

新建 `tests/majiang/integration/selfplay-harness.test.ts`：

```ts
import { expect } from 'chai';
import { setAutoPlayMode } from '../../../src/majiang/config/runtime-state';
import { createHarness } from '../../../scripts/training/majiang/selfplay/harness';

describe('selfplay · 复式对局 harness', function () {
  this.timeout(180_000);
  after(() => setAutoPlayMode(false));

  it('同一种子打两遍逐局一致；庄家固定座位 0；挑战者 4 个座位各坐一次', async () => {
    const h = createHarness();
    const a = await h.playSeed(11, { strategy: 'p1' }, { strategy: 'legacy' });
    const b = await h.playSeed(11, { strategy: 'p1' }, { strategy: 'legacy' });
    expect(a).to.deep.equal(b);
    expect(a.map((o) => o.challengerSeat)).to.deep.equal([0, 1, 2, 3]);
    expect(a.every((o) => o.bankerSeat === 0 && o.seed === 11)).to.equal(true);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/integration/selfplay-harness.test.ts`
Expected: FAIL，报找不到 `harness` 模块。

- [ ] **Step 3: 实现**

新建 `scripts/training/majiang/selfplay/harness.ts`（对局循环照搬 `battle-p1-vs-legacy-1000.ts` 已验证的写法，但不改原型，直接 `call` 到 handler 实例上）：

```ts
import { setAutoPlayMode, setDebugMode } from '../../../../src/majiang/config/runtime-state';
import { GameState } from '../../../../src/majiang/core/game';
import { TileManager } from '../../../../src/majiang/core/tile-manager';
import { GameSession } from '../../../../src/majiang/session/game-session';
import { AIPlayer } from '../../../../src/majiang/strategy/agents/ai-player';
import { GameEventHandler } from '../../../../src/majiang/ui/game-event-handler';
import { displayManager } from '../../../../src/majiang/ui/display-manager';
import { setLogLevel, LogLevel } from '../../../../src/majiang/tools/logger';
import { mulberry32 } from './rng';

export type PlayerSpec = { strategy: 'legacy' } | { strategy: 'p1' };

export interface GameOutcome {
  seed: number;
  challengerSeat: number;
  bankerSeat: number;
  /** 本局胜者座位；空数组 = 流局 */
  winners: number[];
  /** 对局抛错（不计入胜负统计） */
  softFail: boolean;
}

/** 发牌固定从座位 0 开始；庄家固定 0，挑战者轮换座位即可让 4 手起手牌各拿一次、当庄一次 */
export const BANKER_SEAT = 0;

/** 一局打到结束；与 battle-p1-vs-legacy-1000.ts 的 safeStartGameAndEnd 覆盖版一致 */
async function playUntilEnd(this: any): Promise<void> {
  try {
    this.startGame();
    while (this.game.state === GameState.PLAYING) {
      const currentPlayer = this.game.getCurrentPlayer();
      const specialAction = await this.checkSpecialActions(currentPlayer);
      if (!specialAction) {
        await this.handleCurrentPlayerDiscard();
      }
      if (this.game.state === GameState.PLAYING) {
        const cur = this.game.getCurrentPlayer();
        if (cur.needsToDiscard()) {
          await this.handleCurrentPlayerDiscard();
        }
      }
      if (this.checkGameEnd()) break;
      if (this.game.getRemainingTiles() <= 0) {
        this.game.setState(GameState.ENDED);
        break;
      }
      this.nextTurn();
    }
  } finally {
    await this.handleGameEnd();
  }
}

function applySpec(ai: AIPlayer, spec: PlayerSpec): void {
  ai.setDiscardStrategy(spec.strategy);
}

export function createHarness() {
  setAutoPlayMode(true);
  setDebugMode(false);
  setLogLevel(LogLevel.ERROR);
  const session = GameSession.create({ mode: 'auto' });
  const handler = (session as any).handler as GameEventHandler;
  const game = session.game;
  const ais = game.getAllPlayers().filter((p): p is AIPlayer => p instanceof AIPlayer);
  const tiles = TileManager.getInstance();

  async function playSeed(seed: number, challenger: PlayerSpec, opponent: PlayerSpec): Promise<GameOutcome[]> {
    const out: GameOutcome[] = [];
    try {
      for (let challengerSeat = 0; challengerSeat < ais.length; challengerSeat++) {
        game.reset();
        game.bankerIndex = BANKER_SEAT;
        tiles.setRandomSource(mulberry32(seed));
        ais.forEach((ai, seat) => applySpec(ai, seat === challengerSeat ? challenger : opponent));
        const winBefore = ais.map((a) => a.winCount);
        let softFail = false;
        try {
          await playUntilEnd.call(handler);
        } catch {
          softFail = true;
        }
        const winners = softFail
          ? []
          : ais.flatMap((a, seat) => (a.winCount > winBefore[seat] ? [seat] : []));
        out.push({ seed, challengerSeat, bankerSeat: BANKER_SEAT, winners, softFail });
        if (game.state !== GameState.ENDED) game.setState(GameState.ENDED);
      }
    } finally {
      tiles.setRandomSource();
    }
    return out;
  }

  return { playSeed };
}

/** 批量跑局时静音并拦截 process.exit（对局代码里有 exit 调用）；只给命令行与子进程用 */
export function silenceForBatch(): void {
  const noop = () => undefined;
  for (const key of Object.getOwnPropertyNames(Object.getPrototypeOf(displayManager))) {
    const v = (displayManager as any)[key];
    if (typeof v === 'function' && key !== 'constructor') (displayManager as any)[key] = noop;
  }
  console.log = noop as any;
  console.info = noop as any;
  console.warn = noop as any;
  process.exit = ((code?: number) => {
    throw new Error(`process.exit(${code ?? 0}) intercepted during batch`);
  }) as typeof process.exit;
}
```

- [ ] **Step 4: 运行确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/integration/selfplay-harness.test.ts`
Expected: 1 passing（约 10 秒内）。

若 `a` 与 `b` 不一致：说明除洗牌外还有影响出牌的状态。按 superpowers:systematic-debugging 排查，优先怀疑 AI 跨局残留（`AIPlayer` 的 `tableInfo` / `visibleDiscards` / `ghostTile`）；修法放在 harness（每局前清 AI 状态或每个种子新建 session），**不改 core 规则**。

- [ ] **Step 5: 提交**

```bash
git add scripts/training/majiang/selfplay/harness.ts tests/majiang/integration/selfplay-harness.test.ts
git commit -m "feat(majiang): 新增复式对局 harness，同种子 4 局轮换挑战者座位"
git push
```

---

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

### Task 4: P1 参数化（默认值与现状逐局等价）

**Files:**
- Create: `src/majiang/strategy/heuristics/p1-params.ts`
- Create: `src/majiang/strategy/heuristics/p1-default-params.ts`
- Modify: `src/majiang/strategy/heuristics/defense-mode.ts`
- Modify: `src/majiang/strategy/heuristics/discard-ranker.ts:6-15,87-131`
- Modify: `src/majiang/strategy/agents/ai-player.ts:24-51,328-335`
- Modify: `scripts/training/majiang/selfplay/harness.ts`（`PlayerSpec` 与 `applySpec`）
- Test: `tests/majiang/p1-params.test.ts`

**Interfaces:**
- Consumes: Task 3 的 `/tmp/majiang-selfplay/baseline-4p1.json`。
- Produces:
  - `interface P1Params { defenseTilesLeftMax; defenseOpponentMeldsMin; defenseOwnShantenMin; dangerHonor; dangerSuit; ukeireTolerance }`（全是 `number`）
  - `interface ParamRange { min: number; max: number; step: number }`
  - `P1_PARAM_SPACE: Record<keyof P1Params, ParamRange>`（键顺序即报告与默认参数文件里的顺序）
  - `DEFAULT_P1_PARAMS: P1Params`（从 `p1-params.ts` 再导出）
  - `isDefenseMode(input, params?: P1Params)`；`DiscardRankContext.params?: P1Params`；`compareDiscardCandidates(a, b, defense: boolean, params: P1Params): number`
  - `AIPlayer#setP1Params(params: P1Params): void`
  - `PlayerSpec = { strategy: 'legacy' } | { strategy: 'p1'; params?: P1Params }`

- [ ] **Step 1: 写失败测试**

新建 `tests/majiang/p1-params.test.ts`：

```ts
import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { isDefenseMode } from '../../src/majiang/strategy/heuristics/defense-mode';
import {
  compareDiscardCandidates,
  DiscardCandidateScore,
  pickDiscardIndex,
} from '../../src/majiang/strategy/heuristics/discard-ranker';
import { DEFAULT_P1_PARAMS, P1_PARAM_SPACE, P1Params } from '../../src/majiang/strategy/heuristics/p1-params';

const W = TileType.WAN, S = TileType.TIAO, P = TileType.TONG, F = TileType.FENG, J = TileType.JIAN;
let nextId = 1;
const hand = (spec: Array<[TileType, number]>) => spec.map(([t, v]) => new Tile(t, v, nextId++));
const isHonor = (t: Tile) => t.type === F || t.type === J;

describe('p1-params · 默认值与搜索范围', () => {
  it('默认值与改造前写死的数一致', () => {
    expect(DEFAULT_P1_PARAMS).to.deep.equal({
      defenseTilesLeftMax: 24,
      defenseOpponentMeldsMin: 2,
      defenseOwnShantenMin: 2,
      dangerHonor: 1,
      dangerSuit: 2,
      ukeireTolerance: 0,
    });
  });

  it('搜索范围与设计文档一致，且默认值落在范围内、在步长格点上', () => {
    expect(P1_PARAM_SPACE).to.deep.equal({
      defenseTilesLeftMax: { min: 12, max: 40, step: 4 },
      defenseOpponentMeldsMin: { min: 1, max: 3, step: 1 },
      defenseOwnShantenMin: { min: 1, max: 4, step: 1 },
      dangerHonor: { min: 0, max: 3, step: 1 },
      dangerSuit: { min: 1, max: 3, step: 1 },
      ukeireTolerance: { min: 0, max: 4, step: 1 },
    });
    for (const k of Object.keys(P1_PARAM_SPACE) as Array<keyof P1Params>) {
      const { min, max, step } = P1_PARAM_SPACE[k];
      const v = DEFAULT_P1_PARAMS[k];
      expect(v >= min && v <= max && (v - min) % step === 0, k).to.equal(true);
    }
  });
});

describe('p1-params · 策略读参数', () => {
  it('防守开关读牌墙上限', () => {
    const input = { tilesLeft: 30, opponentMeldCounts: [2, 0, 0], ownShanten: 2 };
    expect(isDefenseMode(input)).to.equal(false);
    expect(isDefenseMode(input, { ...DEFAULT_P1_PARAMS, defenseTilesLeftMax: 32 })).to.equal(true);
  });

  it('危险度读字牌/数牌参数（防守时危险度排第一）', () => {
    const tiles = hand([
      [W, 1], [W, 4], [W, 7], [S, 2], [S, 5], [S, 8], [P, 3],
      [P, 6], [P, 9], [F, 1], [F, 2], [F, 3], [F, 4], [J, 1],
    ]);
    const pick = (params?: P1Params) =>
      tiles[pickDiscardIndex({ handTiles: tiles, revealedSets: [], visibleDiscards: [], defense: true, params })];
    expect(isHonor(pick())).to.equal(true);
    expect(isHonor(pick({ ...DEFAULT_P1_PARAMS, dangerHonor: 3, dangerSuit: 1 }))).to.equal(false);
  });

  it('有效牌容差：差距在容差内改看危险度', () => {
    const tile = new Tile(W, 5, nextId++);
    const a: DiscardCandidateScore = { index: 0, tile, shantenAfter: 1, ukeire: 20, danger: 2, legacyValue: 0 };
    const b: DiscardCandidateScore = { index: 1, tile, shantenAfter: 1, ukeire: 18, danger: 0, legacyValue: 0 };
    const cmp = (tol: number) => compareDiscardCandidates(a, b, false, { ...DEFAULT_P1_PARAMS, ukeireTolerance: tol });
    expect(cmp(0)).to.be.below(0);
    expect(cmp(1)).to.be.below(0);
    expect(cmp(2)).to.be.above(0);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/p1-params.test.ts`
Expected: FAIL，报找不到 `p1-params` 模块。

- [ ] **Step 3: 新建参数定义**

`src/majiang/strategy/heuristics/p1-params.ts`：

```ts
/** P1 可调参数；自我对弈循环（scripts/training/majiang/selfplay）在 P1_PARAM_SPACE 内爬山 */
export interface P1Params {
  /** 防守开关：牌墙剩余张数 ≤ 此值 */
  defenseTilesLeftMax: number;
  /** 防守开关：至少一个对手副露组数 ≥ 此值 */
  defenseOpponentMeldsMin: number;
  /** 防守开关：自己向听 ≥ 此值 */
  defenseOwnShantenMin: number;
  /** 场上未出现过的字牌危险值 */
  dangerHonor: number;
  /** 场上未出现过的数牌危险值 */
  dangerSuit: number;
  /** 有效牌数相差 ≤ 此值时先比危险度 */
  ukeireTolerance: number;
}

export interface ParamRange {
  min: number;
  max: number;
  step: number;
}

export const P1_PARAM_SPACE: Record<keyof P1Params, ParamRange> = {
  defenseTilesLeftMax: { min: 12, max: 40, step: 4 },
  defenseOpponentMeldsMin: { min: 1, max: 3, step: 1 },
  defenseOwnShantenMin: { min: 1, max: 4, step: 1 },
  dangerHonor: { min: 0, max: 3, step: 1 },
  dangerSuit: { min: 1, max: 3, step: 1 },
  ukeireTolerance: { min: 0, max: 4, step: 1 },
};

export { DEFAULT_P1_PARAMS } from './p1-default-params';
```

`src/majiang/strategy/heuristics/p1-default-params.ts`（格式必须与 Task 6 的 `renderDefaultParamsFile` 输出逐字一致，Task 6 有测试守着）：

```ts
import type { P1Params } from './p1-params';

/** P1 默认参数：自我对弈循环晋级后整文件覆盖，手改会被覆盖 */
export const DEFAULT_P1_PARAMS: P1Params = {
  defenseTilesLeftMax: 24,
  defenseOpponentMeldsMin: 2,
  defenseOwnShantenMin: 2,
  dangerHonor: 1,
  dangerSuit: 2,
  ukeireTolerance: 0,
};
```

- [ ] **Step 4: 防守开关读参数**

`src/majiang/strategy/heuristics/defense-mode.ts` 的函数与注释改为（文件顶部加 `import { DEFAULT_P1_PARAMS, P1Params } from './p1-params';`）：

```ts
/**
 * 后期防守开关：牌墙将尽 + 有对手已鸣够组数 + 自己离听牌还远（阈值见 P1Params）。
 * ponytail: 只看副露数与牌墙，不读对手弃牌节奏；升级路径为按对手弃牌推断听牌概率。
 */
export function isDefenseMode(
  { tilesLeft, opponentMeldCounts, ownShanten }: DefenseModeInput,
  params: P1Params = DEFAULT_P1_PARAMS
): boolean {
  return (
    tilesLeft <= params.defenseTilesLeftMax &&
    opponentMeldCounts.some((n) => n >= params.defenseOpponentMeldsMin) &&
    ownShanten >= params.defenseOwnShantenMin
  );
}
```

- [ ] **Step 5: 弃牌排序读参数**

`src/majiang/strategy/heuristics/discard-ranker.ts`：

顶部加 `import { DEFAULT_P1_PARAMS, P1Params } from './p1-params';`，`DiscardRankContext` 末尾加：

```ts
  /** P1 可调参数；不传用默认值 */
  params?: P1Params;
```

`scoreDanger` 改为：

```ts
function scoreDanger(tile: Tile, visibleDiscards: Tile[] | undefined, params: P1Params): number {
  const seen = new Set((visibleDiscards ?? []).map(tileKey));
  if (seen.has(tileKey(tile))) return 0;
  if (tile.type === TileType.FENG || tile.type === TileType.JIAN) return params.dangerHonor;
  return params.dangerSuit;
}

/**
 * 候选排序：防守时危险度第一；否则向听 → 有效牌（差距在容差内跳过）→ 危险度 → 有效牌 → 旧权重 → 下标。
 * ponytail: 容差比较不满足传递性，排序结果依赖输入顺序但仍确定；需要严格全序时改为按有效牌分桶。
 */
export function compareDiscardCandidates(
  a: DiscardCandidateScore,
  b: DiscardCandidateScore,
  defense: boolean,
  params: P1Params
): number {
  if (defense && a.danger !== b.danger) return a.danger - b.danger;
  if (a.shantenAfter !== b.shantenAfter) return a.shantenAfter - b.shantenAfter;
  if (Math.abs(a.ukeire - b.ukeire) > params.ukeireTolerance) return b.ukeire - a.ukeire;
  if (a.danger !== b.danger) return a.danger - b.danger;
  if (a.ukeire !== b.ukeire) return b.ukeire - a.ukeire;
  if (a.legacyValue !== b.legacyValue) return a.legacyValue - b.legacyValue;
  return a.index - b.index;
}
```

`scoreDiscardCandidates` 里：开头加 `const params = ctx.params ?? DEFAULT_P1_PARAMS;`，`danger: scoreDanger(tile, ctx.visibleDiscards, params),`，整个 `scores.sort((a, b) => { ... })` 替换为：

```ts
  scores.sort((a, b) => compareDiscardCandidates(a, b, Boolean(ctx.defense), params));
```

（容差为 0 时：有效牌不等 → 按有效牌；相等 → 危险度 → 后面的「有效牌」分支恒相等，顺序与改造前完全相同。）

- [ ] **Step 6: AI 持有参数**

`src/majiang/strategy/agents/ai-player.ts`：

顶部加 `import { DEFAULT_P1_PARAMS, P1Params } from '../heuristics/p1-params';`；在 `private tableInfo` 下加字段，在 `setDiscardStrategy` 前加方法：

```ts
  private p1Params: P1Params = DEFAULT_P1_PARAMS;
```

```ts
  /** 仅影响 P1 策略 */
  public setP1Params(params: P1Params): void {
    this.p1Params = { ...params };
  }
```

`getAIMove` 的 P1 分支（现 328-335 行）改为：

```ts
      const defense = this.tableInfo !== null && isDefenseMode({
        ...this.tableInfo,
        ownShanten: RuleEngine.calculateShanten(this, this.ghostTile),
      }, this.p1Params);
      const index = pickDiscardIndex(
        { ...ctx, defense, params: this.p1Params },
        (i, tile) => this.evaluateTileValue(tile, i)
      );
```

- [ ] **Step 7: harness 透传参数**

`scripts/training/majiang/selfplay/harness.ts`：顶部加 `import { DEFAULT_P1_PARAMS, P1Params } from '../../../../src/majiang/strategy/heuristics/p1-params';`，替换类型与 `applySpec`：

```ts
export type PlayerSpec = { strategy: 'legacy' } | { strategy: 'p1'; params?: P1Params };
```

```ts
function applySpec(ai: AIPlayer, spec: PlayerSpec): void {
  ai.setDiscardStrategy(spec.strategy);
  ai.setP1Params(spec.strategy === 'p1' ? spec.params ?? DEFAULT_P1_PARAMS : DEFAULT_P1_PARAMS);
}
```

- [ ] **Step 8: 单测通过 + 全量回归**

Run: `npx mocha -r ts-node/register tests/majiang/p1-params.test.ts && npm test`
Expected: p1-params 5 passing；全量全绿（`defense-mode.test.ts`、`discard-ranker.test.ts` 不需改动即通过）。

- [ ] **Step 9: 验收「默认参数等价」（800 局逐局一致）**

```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/record-winners.ts 1 200 p1 /tmp/majiang-selfplay/after-4p1.json 8
cmp /tmp/majiang-selfplay/baseline-4p1.json /tmp/majiang-selfplay/after-4p1.json && echo 等价
```

Expected: 打印 `等价`。不一致则**停止**，按 superpowers:systematic-debugging 排查本任务改动，不得继续后续任务。

- [ ] **Step 10: 提交**

```bash
git add src/majiang/strategy/heuristics/p1-params.ts src/majiang/strategy/heuristics/p1-default-params.ts src/majiang/strategy/heuristics/defense-mode.ts src/majiang/strategy/heuristics/discard-ranker.ts src/majiang/strategy/agents/ai-player.ts scripts/training/majiang/selfplay/harness.ts tests/majiang/p1-params.test.ts
git commit -m "feat(majiang): P1 防守开关、危险度、有效牌容差改为可调参数，默认值 800 局逐局等价"
git push
```

---

### Task 5: 统计口径、晋级判定、挑战者生成

**Files:**
- Create: `scripts/training/majiang/selfplay/stats.ts`
- Create: `scripts/training/majiang/selfplay/mutate.ts`
- Test: `tests/majiang/selfplay-tuning.test.ts`（追加）

**Interfaces:**
- Consumes: `GameOutcome`（Task 2）；`P1Params`、`P1_PARAM_SPACE`（Task 4）；`mulberry32`（Task 1）。
- Produces:
  - `interface WinRate { rate: number; lower: number; upper: number; games: number; decided: number; seeds: number; softFails: number }`（占比都是 0~1 小数）
  - `challengerWinRate(outcomes: GameOutcome[]): WinRate`
  - `type Verdict = 'promote-candidate' | 'reject' | 'need-more'`；`judge(wr: WinRate, finalStage: boolean): Verdict`
  - `passesGate(challenger: WinRate, gen0: WinRate): boolean`
  - `mutate(champion: P1Params, rng: () => number): P1Params`；`paramsKey(p: P1Params): string`

- [ ] **Step 1: 追加失败测试**

在 `tests/majiang/selfplay-tuning.test.ts` 顶部 import 区追加：

```ts
import type { GameOutcome } from '../../scripts/training/majiang/selfplay/harness';
import { challengerWinRate, judge, passesGate, WinRate } from '../../scripts/training/majiang/selfplay/stats';
import { mutate, paramsKey } from '../../scripts/training/majiang/selfplay/mutate';
import { DEFAULT_P1_PARAMS, P1_PARAM_SPACE, P1Params } from '../../src/majiang/strategy/heuristics/p1-params';
```

文件末尾追加：

```ts
const g = (seed: number, challengerSeat: number, winners: number[], softFail = false): GameOutcome =>
  ({ seed, challengerSeat, bankerSeat: 0, winners, softFail });

describe('selfplay · 统计口径', () => {
  it('以种子为簇算置信区间；流局与出错局不计入有胜负局', () => {
    const outcomes = [
      // 种子 1：4 局有胜负，挑战者赢 2
      g(1, 0, [0]), g(1, 1, [1]), g(1, 2, [0]), g(1, 3, [0]),
      // 种子 2：4 局有胜负，挑战者赢 0；另有 1 流局 1 出错
      g(2, 0, [1]), g(2, 1, [2]), g(2, 2, [3]), g(2, 3, [0]), g(2, 0, []), g(2, 1, [], true),
    ];
    const wr = challengerWinRate(outcomes);
    expect(wr.decided).to.equal(8);
    expect(wr.seeds).to.equal(2);
    expect(wr.softFails).to.equal(1);
    expect(wr.games).to.equal(10);
    expect(wr.rate).to.equal(0.25);
    // 簇残差 (2-1)^2 + (0-1)^2 = 2；se = sqrt(2/1 * 2) / 8 = 0.25
    expect(wr.lower).to.be.closeTo(0.25 - 1.96 * 0.25, 1e-9);
    expect(wr.upper).to.be.closeTo(0.25 + 1.96 * 0.25, 1e-9);
  });

  it('两段式判定与回归闸门', () => {
    const wr = (lower: number, upper: number, rate = (lower + upper) / 2): WinRate =>
      ({ rate, lower, upper, games: 0, decided: 0, seeds: 0, softFails: 0 });
    expect(judge(wr(0.26, 0.3), false)).to.equal('promote-candidate');
    expect(judge(wr(0.2, 0.24), false)).to.equal('reject');
    expect(judge(wr(0.23, 0.27), false)).to.equal('need-more');
    expect(judge(wr(0.23, 0.27), true)).to.equal('reject');
    expect(judge(wr(0.251, 0.27), true)).to.equal('promote-candidate');
    expect(passesGate(wr(0, 0, 0.42), wr(0, 0, 0.44))).to.equal(true);
    expect(passesGate(wr(0, 0, 0.419), wr(0, 0, 0.44))).to.equal(false);
  });
});

describe('selfplay · 挑战者生成', () => {
  const keys = Object.keys(P1_PARAM_SPACE) as Array<keyof P1Params>;

  it('只动 1~2 个参数，每个恰好一步，且不出范围', () => {
    const rng = mulberry32(42);
    const edge: P1Params = { ...DEFAULT_P1_PARAMS, ukeireTolerance: 4, dangerSuit: 1, defenseTilesLeftMax: 40 };
    for (const champion of [DEFAULT_P1_PARAMS, edge]) {
      for (let i = 0; i < 500; i++) {
        const c = mutate(champion, rng);
        const changed = keys.filter((k) => c[k] !== champion[k]);
        expect(changed.length).to.be.within(1, 2);
        for (const k of keys) {
          const { min, max, step } = P1_PARAM_SPACE[k];
          expect(c[k]).to.be.within(min, max);
          if (changed.includes(k)) expect(Math.abs(c[k] - champion[k])).to.equal(step);
        }
      }
    }
  });

  it('paramsKey 对相同参数相同、不同参数不同', () => {
    expect(paramsKey({ ...DEFAULT_P1_PARAMS })).to.equal(paramsKey(DEFAULT_P1_PARAMS));
    expect(paramsKey({ ...DEFAULT_P1_PARAMS, dangerHonor: 2 })).to.not.equal(paramsKey(DEFAULT_P1_PARAMS));
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/selfplay-tuning.test.ts`
Expected: FAIL，报找不到 `stats` 模块。

- [ ] **Step 3: 实现统计**

新建 `scripts/training/majiang/selfplay/stats.ts`：

```ts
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
```

- [ ] **Step 4: 实现挑战者生成**

新建 `scripts/training/majiang/selfplay/mutate.ts`：

```ts
import { P1_PARAM_SPACE, P1Params } from '../../../../src/majiang/strategy/heuristics/p1-params';

const KEYS = Object.keys(P1_PARAM_SPACE) as Array<keyof P1Params>;

/** 随机选 1 或 2 个参数各走一步；越界则反向走（范围都至少两格，反向一定合法） */
export function mutate(champion: P1Params, rng: () => number): P1Params {
  const count = rng() < 0.5 ? 1 : 2;
  const pool = [...KEYS];
  const next = { ...champion };
  for (let i = 0; i < count; i++) {
    const [k] = pool.splice(Math.floor(rng() * pool.length), 1);
    const { min, max, step } = P1_PARAM_SPACE[k];
    const dir = rng() < 0.5 ? -1 : 1;
    const v = champion[k] + dir * step;
    next[k] = v < min || v > max ? champion[k] - dir * step : v;
  }
  return next;
}

export function paramsKey(p: P1Params): string {
  return KEYS.map((k) => p[k]).join(',');
}
```

- [ ] **Step 5: 运行确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/selfplay-tuning.test.ts`
Expected: 7 passing。

- [ ] **Step 6: 提交**

```bash
git add scripts/training/majiang/selfplay/stats.ts scripts/training/majiang/selfplay/mutate.ts tests/majiang/selfplay-tuning.test.ts
git commit -m "feat(majiang): 新增按种子算置信区间、两段式晋级判定与挑战者生成"
git push
```

---

### Task 6: 自我对弈主循环 + 报告 + 写回默认参数

**Files:**
- Create: `scripts/training/majiang/selfplay/report.ts`
- Create: `scripts/training/majiang/selfplay/selfplay-loop.ts`
- Test: `tests/majiang/selfplay-tuning.test.ts`（追加）

**Interfaces:**
- Consumes: `evaluate`、`seedRange`（Task 3）；`challengerWinRate`、`judge`、`passesGate`、`WinRate`（Task 5）；`mutate`、`paramsKey`（Task 5）；`DEFAULT_P1_PARAMS`、`P1_PARAM_SPACE`、`P1Params`（Task 4）；`mulberry32`（Task 1）。
- Produces:
  - `renderDefaultParamsFile(p: P1Params): string`
  - `interface TrialRecord { k: number; params: P1Params; vsChampion: WinRate; gate: WinRate | null; promoted: boolean }`
  - `interface Generation { gen: number; params: P1Params; fromTrial: number | null; gate: WinRate }`
  - `interface FinalCheck { championVsLegacy: WinRate; gen0VsLegacy: WinRate; championVsGen0: WinRate | null }`
  - `renderReport(r: { startedAt: string; finishedAt: string; stopReason: string; generations: Generation[]; trials: TrialRecord[]; finalCheck: FinalCheck; wroteDefaults: boolean }): string`
  - 命令行：`npx ts-node --transpile-only scripts/training/majiang/selfplay/selfplay-loop.ts`，用环境变量调规模（见 Step 4 文件头注释）。

- [ ] **Step 1: 追加失败测试（生成的默认参数文件必须与现文件逐字一致）**

`tests/majiang/selfplay-tuning.test.ts` 顶部 import 区追加：

```ts
import * as fs from 'fs';
import * as path from 'path';
import { renderDefaultParamsFile } from '../../scripts/training/majiang/selfplay/report';
```

文件末尾追加：

```ts
describe('selfplay · 写回默认参数', () => {
  it('按当前默认值生成的文件与 p1-default-params.ts 逐字一致', () => {
    const file = path.join(__dirname, '../../src/majiang/strategy/heuristics/p1-default-params.ts');
    expect(renderDefaultParamsFile(DEFAULT_P1_PARAMS)).to.equal(fs.readFileSync(file, 'utf8'));
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/selfplay-tuning.test.ts`
Expected: FAIL，报找不到 `report` 模块。

- [ ] **Step 3: 实现报告**

新建 `scripts/training/majiang/selfplay/report.ts`：

```ts
import { P1_PARAM_SPACE, P1Params } from '../../../../src/majiang/strategy/heuristics/p1-params';
import type { WinRate } from './stats';

const KEYS = Object.keys(P1_PARAM_SPACE) as Array<keyof P1Params>;

export interface TrialRecord {
  k: number;
  params: P1Params;
  vsChampion: WinRate;
  gate: WinRate | null;
  promoted: boolean;
}

export interface Generation {
  gen: number;
  params: P1Params;
  fromTrial: number | null;
  gate: WinRate;
}

export interface FinalCheck {
  championVsLegacy: WinRate;
  gen0VsLegacy: WinRate;
  /** 最终冠军 对 3 个第 0 代；冠军就是第 0 代时为 null */
  championVsGen0: WinRate | null;
}

export function renderDefaultParamsFile(p: P1Params): string {
  const body = KEYS.map((k) => `  ${k}: ${p[k]},`).join('\n');
  return (
    `import type { P1Params } from './p1-params';\n\n` +
    `/** P1 默认参数：自我对弈循环晋级后整文件覆盖，手改会被覆盖 */\n` +
    `export const DEFAULT_P1_PARAMS: P1Params = {\n${body}\n};\n`
  );
}

const pct = (x: number) => `${(x * 100).toFixed(2)}%`;
const ci = (w: WinRate) => `${pct(w.rate)}（${pct(w.lower)} ~ ${pct(w.upper)}，${w.games} 局 / ${w.seeds} 种子）`;
const paramsText = (p: P1Params) => KEYS.map((k) => `${k}=${p[k]}`).join(' ');

export function renderReport(r: {
  startedAt: string;
  finishedAt: string;
  stopReason: string;
  generations: Generation[];
  trials: TrialRecord[];
  finalCheck: FinalCheck;
  wroteDefaults: boolean;
}): string {
  const lines = [
    '# 麻将 P1 自我对弈调参报告',
    '',
    `- 开始：${r.startedAt}`,
    `- 结束：${r.finishedAt}`,
    `- 停止原因：${r.stopReason}`,
    `- 评测挑战者：${r.trials.length} 个；晋级：${r.generations.length - 1} 次`,
    `- 已写回游戏默认参数：${r.wroteDefaults ? '是' : '否'}`,
    '',
    '## 最终对比（同一组新种子）',
    '',
    '| 对局 | 胜局占比（95% 置信区间） |',
    '|---|---|',
    `| 最终冠军 对 3 个旧版 AI | ${ci(r.finalCheck.championVsLegacy)} |`,
    `| 第 0 代 对 3 个旧版 AI | ${ci(r.finalCheck.gen0VsLegacy)} |`,
    `| 最终冠军 对 3 个第 0 代 | ${r.finalCheck.championVsGen0 ? ci(r.finalCheck.championVsGen0) : '冠军即第 0 代，未比'} |`,
    '',
    '## 每代冠军',
    '',
    '| 代 | 来自挑战者 | 参数 | 闸门：对 3 个旧版 AI |',
    '|---|---|---|---|',
    ...r.generations.map((g) => `| ${g.gen} | ${g.fromTrial ?? '—'} | ${paramsText(g.params)} | ${ci(g.gate)} |`),
    '',
    '## 全部挑战者',
    '',
    '| 序号 | 参数 | 对 3 个冠军 | 闸门 | 结果 |',
    '|---|---|---|---|---|',
    ...r.trials.map(
      (t) =>
        `| ${t.k} | ${paramsText(t.params)} | ${ci(t.vsChampion)} | ${t.gate ? ci(t.gate) : '—'} | ${t.promoted ? '晋级' : '落选'} |`
    ),
    '',
    '> 只调现有规则的权重，有天花板；突破需要蒙特卡洛或神经网络，另立设计。自动化通过 ≠ 人工验收通过。',
    '',
  ];
  return lines.join('\n');
}
```

- [ ] **Step 4: 实现主循环**

新建 `scripts/training/majiang/selfplay/selfplay-loop.ts`：

```ts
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
import { evaluate, seedRange } from './evaluate';
import type { PlayerSpec } from './harness';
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

async function rate(seeds: number[], challenger: PlayerSpec, opponent: PlayerSpec): Promise<WinRate> {
  return challengerWinRate(await evaluate({ seeds, challenger, opponent }, WORKERS));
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
    let outcomes = await evaluate(
      { seeds: seedRange(base + 1, base + S1), challenger: p1(challenger), opponent: p1(champion) }, WORKERS);
    let vsChampion = challengerWinRate(outcomes);
    let verdict = judge(vsChampion, false);
    if (verdict === 'need-more') {
      outcomes = outcomes.concat(await evaluate(
        { seeds: seedRange(base + S1 + 1, base + S1 + S2), challenger: p1(challenger), opponent: p1(champion) }, WORKERS));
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
```

- [ ] **Step 5: 单测通过**

Run: `npx mocha -r ts-node/register tests/majiang/selfplay-tuning.test.ts`
Expected: 8 passing。

- [ ] **Step 6: 冒烟跑一次（小规模、不写回默认参数、输出到 /tmp）**

```bash
SELFPLAY_OUT_DIR=/tmp/majiang-selfplay/smoke SELFPLAY_STAGE1_SEEDS=4 SELFPLAY_STAGE2_SEEDS=4 \
SELFPLAY_GATE_SEEDS=4 SELFPLAY_FINAL_SEEDS=4 SELFPLAY_MAX_REJECTS=3 SELFPLAY_WRITE_DEFAULTS=0 \
npx ts-node --transpile-only scripts/training/majiang/selfplay/selfplay-loop.ts
git diff --exit-code src/majiang/strategy/heuristics/p1-default-params.ts && echo 默认参数未动
```

Expected：几分钟内结束；`/tmp/majiang-selfplay/smoke/report.md` 有停止原因（大概率是「连续 3 个挑战者落选」）、挑战者表 ≥ 3 行、最终对比表有数；`champions.json` 存在；最后打印 `默认参数未动`。

- [ ] **Step 7: 提交**

```bash
git add scripts/training/majiang/selfplay/report.ts scripts/training/majiang/selfplay/selfplay-loop.ts tests/majiang/selfplay-tuning.test.ts
git commit -m "feat(majiang): 新增自我对弈调参主循环、报告与默认参数写回"
git push
```

---

### Task 7: 正式运行、验收、产物入库

**Files:**
- Modify（由循环写入）: `src/majiang/strategy/heuristics/p1-default-params.ts`
- Create（由循环写入）: `models/majiang/selfplay/champions.json`、`models/majiang/selfplay/report.md`
- 运行时（不入库，`.gitignore` 已忽略 `*.log`）: `models/majiang/selfplay/selfplay.log`

- [ ] **Step 1: 后台启动正式循环**

```bash
nohup npx ts-node --transpile-only scripts/training/majiang/selfplay/selfplay-loop.ts > /tmp/majiang-selfplay/loop.out 2>&1 &
echo $! > /tmp/majiang-selfplay/loop.pid
```

最长约 8 小时（加最终对比约 10 分钟）。进度看 `models/majiang/selfplay/selfplay.log`；中途被杀不会写回默认参数，`champions.json` 保留已跑完的挑战者。

- [ ] **Step 2: 结束确认**

Run: `tail -3 models/majiang/selfplay/selfplay.log`
Expected: 最后一行以「完成：最终冠军」开头。

- [ ] **Step 3: 全量回归**

Run: `npm test`
Expected: 全绿。若冠军写回了新默认参数，`tests/majiang/p1-params.test.ts` 的「默认值与改造前写死的数一致」会失败——这是预期的：把该用例改名为「默认值 = 自我对弈最终冠军」，期望值换成 `p1-default-params.ts` 里的新值，再跑一遍确认全绿。`defense-mode.test.ts` / `discard-ranker.test.ts` 若因默认值变化失败，同样按新默认值更新期望（这些用例测的是阈值边界，改成用 `DEFAULT_P1_PARAMS` 的字段写边界）。

- [ ] **Step 4: 核对验收表（设计文档第 6 节）**

| 验收项 | 证据 |
|---|---|
| 固定种子可复现 | Task 2 集成测试 + Task 3 Step 4 两次 8 进程 `cmp` 一致 |
| 默认参数等价 | Task 4 Step 9 `cmp` 打印「等价」 |
| 复式轮换正确 | Task 2 集成测试（庄家都是 0、挑战者座位 0~3） |
| 并行正确 | Task 3 Step 4 单进程与 8 进程 `cmp` 一致 |
| 单元测试 | Step 3 `npm test` 全绿 |
| 闸门数据 | `report.md`「最终对比」表：最终冠军与第 0 代对 3 个旧版 AI 的胜局占比与置信区间 |

- [ ] **Step 5: 提交产物（须用户授权）**

```bash
git add models/majiang/selfplay/champions.json models/majiang/selfplay/report.md src/majiang/strategy/heuristics/p1-default-params.ts tests/majiang/
git commit -m "feat(majiang): 自我对弈调参完成，最终冠军写入 P1 默认参数并附报告"
git push
```

如果人工看报告后不认可：`git revert` 本提交即回到第 0 代默认参数。自动化通过 ≠ 人工验收通过，交付结论需用户看报告后确认。
