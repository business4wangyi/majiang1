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

