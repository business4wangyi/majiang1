### Task 2: 好形分计算与排序接入

**Files:**
- Modify: `src/majiang/strategy/heuristics/discard-ranker.ts:23-30`（`DiscardCandidateScore`）、`:97-121`（`compareDiscardCandidates`）、`:123-154`（`scoreDiscardCandidates`）
- Test: `tests/majiang/p1-params.test.ts`（文件末尾新增 `describe`）

**Interfaces:**
- Consumes: `P1Params.shapeLookahead`（任务 1）；已有 `countUkeireForHand(rest, meldCount, base, seen, ghost): number`、`ALL_KINDS`、`tileKey`。
- Produces: `DiscardCandidateScore.shapeScore?: number`；内部函数 `shapeScoreForHand(rest: Tile[], meldCount: number, seen: Map<string, number>, ghost: GhostIdentity | null): number`。

测试手牌已用与本实现相同的算法离线核算：6万 7万7万 1条1条1条 2条 3条 2筒 3筒 4筒 5筒5筒 6筒。现版打 7万；打 7万 与打 5筒 都是 1 向听、有效牌都是 26，好形分分别为 232 与 253（打 5筒 在所有 1 向听候选中最高）。

- [ ] **Step 1: 写失败测试**

`tests/majiang/p1-params.test.ts` 顶部 import 改为同时引入 `scoreDiscardCandidates`：

```ts
import {
  compareDiscardCandidates,
  DiscardCandidateScore,
  pickDiscardIndex,
  scoreDiscardCandidates,
} from '../../src/majiang/strategy/heuristics/discard-ranker';
```

文件末尾追加：

```ts
describe('p1-shape · 1 向听好形分（二步进张）', () => {
  // 打 7万 与打 5筒 都是 1 向听、有效牌都是 26；好形分 7万=232，5筒=253
  const tiles = () => hand([
    [W, 6], [W, 7], [W, 7],
    [S, 1], [S, 1], [S, 1], [S, 2], [S, 3],
    [P, 2], [P, 3], [P, 4], [P, 5], [P, 5], [P, 6],
  ]);
  const off: P1Params = { ...DEFAULT_P1_PARAMS, shapeLookahead: 0 };
  const on: P1Params = { ...DEFAULT_P1_PARAMS, shapeLookahead: 1 };
  const find = (scores: DiscardCandidateScore[], type: TileType, value: number) =>
    scores.find((s) => s.tile.type === type && s.tile.value === value)!;

  it('开关关闭：不算好形分，仍按有效牌打 7万', () => {
    const scores = scoreDiscardCandidates({ handTiles: tiles(), revealedSets: [], params: off });
    expect(scores.every((s) => s.shapeScore === undefined)).to.equal(true);
    expect([scores[0].tile.type, scores[0].tile.value]).to.deep.equal([W, 7]);
  });

  it('开关打开：同有效牌时选好形分高的 5筒，非 1 向听候选不算分', () => {
    const scores = scoreDiscardCandidates({ handTiles: tiles(), revealedSets: [], params: on });
    expect(find(scores, W, 7).ukeire).to.equal(find(scores, P, 5).ukeire);
    expect(find(scores, W, 7).shapeScore).to.equal(232);
    expect(find(scores, P, 5).shapeScore).to.equal(253);
    expect(scores.filter((s) => s.shantenAfter !== 1).every((s) => s.shapeScore === undefined)).to.equal(true);
    expect([scores[0].tile.type, scores[0].tile.value]).to.deep.equal([P, 5]);
  });

  it('防守模式忽略好形分；好形分相等时回落到有效牌', () => {
    const tile = new Tile(W, 5, nextId++);
    const a: DiscardCandidateScore = { index: 0, tile, shantenAfter: 1, ukeire: 20, danger: 0, legacyValue: 0, shapeScore: 100 };
    const b: DiscardCandidateScore = { index: 1, tile, shantenAfter: 1, ukeire: 18, danger: 0, legacyValue: 0, shapeScore: 120 };
    expect(compareDiscardCandidates(a, b, false, on)).to.be.above(0);
    expect(compareDiscardCandidates(a, b, true, on)).to.be.below(0);
    expect(compareDiscardCandidates(a, b, true, { ...on, defenseDangerWeight: 2 })).to.be.below(0);
    expect(compareDiscardCandidates(a, { ...b, shapeScore: 100 }, false, on)).to.be.below(0);
  });
});
```

- [ ] **Step 2: 运行，确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/p1-params.test.ts`
Expected: 「开关打开」与「防守模式忽略好形分」的第一条断言 FAIL（还没有 `shapeScore`）；「开关关闭」PASS。

- [ ] **Step 3: 实现**

`discard-ranker.ts` 的 `DiscardCandidateScore` 末尾加：

```ts
  /** 仅 shapeLookahead=1 且打出后 1 向听时有值：Σ 有效牌剩余张数 × 摸进后最佳听牌的可胡张数 */
  shapeScore?: number;
```

在 `countUkeireForHand` 之后新增：

```ts
function shapeScoreForHand(
  rest: Tile[],
  meldCount: number,
  seen: Map<string, number>,
  ghost: GhostIdentity | null
): number {
  let total = 0;
  const trial = [...rest, ALL_KINDS[0]];
  for (const drawn of ALL_KINDS) {
    trial[rest.length] = drawn;
    const key = tileKey(drawn);
    const left = Math.max(0, 4 - (seen.get(key) ?? 0));
    if (left === 0 || calculateShanten(trial, meldCount, ghost) >= 1) continue;
    const seenAfter = new Map(seen).set(key, (seen.get(key) ?? 0) + 1);
    let best = 0;
    const tried = new Set<string>();
    for (let j = 0; j < trial.length; j++) {
      const dropKey = tileKey(trial[j]);
      if (tried.has(dropKey)) continue;
      tried.add(dropKey);
      const tenpai = trial.filter((_, i) => i !== j);
      if (calculateShanten(tenpai, meldCount, ghost) !== 0) continue;
      best = Math.max(best, countUkeireForHand(tenpai, meldCount, 0, seenAfter, ghost));
    }
    total += left * best;
  }
  return total;
}
```

`compareDiscardCandidates` 在 `if (a.shantenAfter !== b.shantenAfter) …` 之后插入：

```ts
  if (!defense && a.shapeScore !== undefined && b.shapeScore !== undefined && a.shapeScore !== b.shapeScore) {
    return b.shapeScore - a.shapeScore;
  }
```

并把函数上方注释第二行改为：

```ts
 * 否则向听 → 好形分（双方都有时）→ 有效牌（差距在容差内跳过）→ 危险度 → 有效牌 → 旧权重 → 下标。
```

`scoreDiscardCandidates` 的缓存改为：

```ts
  const byKind = new Map<string, { shantenAfter: number; ukeire: number; shapeScore?: number }>();
  const scores: DiscardCandidateScore[] = handTiles.map((tile, index) => {
    let cached = byKind.get(tileKey(tile));
    if (!cached) {
      const rest = handTiles.filter((_, i) => i !== index);
      const shantenAfter = calculateShanten(rest, meldCount, ghost);
      cached = {
        shantenAfter,
        ukeire: countUkeireForHand(rest, meldCount, shantenAfter, seen, ghost),
        shapeScore:
          params.shapeLookahead === 1 && shantenAfter === 1
            ? shapeScoreForHand(rest, meldCount, seen, ghost)
            : undefined,
      };
      byKind.set(tileKey(tile), cached);
    }
    const { shantenAfter, ukeire, shapeScore } = cached;
    return {
      index,
      tile,
      shantenAfter,
      ukeire,
      danger: scoreDanger(tile, ctx.visibleDiscards, params),
      legacyValue: legacyValueAt(index, tile),
      shapeScore
    };
  });
```

- [ ] **Step 4: 运行，确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/p1-params.test.ts tests/majiang/discard-ranker.test.ts`
Expected: 全部 PASS。

- [ ] **Step 5: 全量单元测试 + harness 集成测试**

Run: `npm run test:unit && npx mocha -r ts-node/register tests/majiang/integration/selfplay-harness.test.ts`
Expected: 全部 PASS。

- [ ] **Step 6: 提交并推送（先征得用户授权）**

```bash
git add src/majiang/strategy/heuristics/discard-ranker.ts tests/majiang/p1-params.test.ts
git commit -m "feat(majiang): P1 出牌排序接入 1 向听二步进张好形分"
git push
```

---

