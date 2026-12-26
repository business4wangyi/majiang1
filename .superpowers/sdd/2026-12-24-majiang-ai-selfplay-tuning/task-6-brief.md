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

