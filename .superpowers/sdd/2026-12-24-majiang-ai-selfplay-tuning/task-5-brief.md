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

