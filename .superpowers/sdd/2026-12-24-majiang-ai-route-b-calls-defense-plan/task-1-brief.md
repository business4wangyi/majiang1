### Task 1: strategy · 鸣牌评估纯函数 `call-evaluator.ts`

**Files:**
- Create: `src/majiang/strategy/heuristics/call-evaluator.ts`
- Create: `tests/majiang/call-evaluator.test.ts`

**Interfaces:**
- Consumes: `calculateShanten(handTiles: Tile[], meldCount: number, ghost?: GhostIdentity | null): number`（`src/majiang/core/shanten.ts`）；`RuleEngine.findChiCombinations(handTiles: Tile[], tile: Tile): Tile[][]`
- Produces（Task 2 依赖）：
  - `shouldPeng(hand: Tile[], sets: TileSet[], tile: Tile, ghost: GhostIdentity | null): boolean`
  - `bestChiIndex(hand: Tile[], sets: TileSet[], tile: Tile, ghost: GhostIdentity | null): number`（组合下标，与 `findChiCombinations` 顺序一致；都不降向听返回 `-1`）
  - `shouldGang(hand: Tile[], sets: TileSet[], tile: Tile, ghost: GhostIdentity | null): boolean`（`tile` 为被杠的牌：明杠传别家弃牌，暗杠 / 补杠传 `canGang().tiles[0]`）

- [ ] **Step 1: 写失败测试 `tests/majiang/call-evaluator.test.ts`**

```ts
import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { TileSet } from '../../src/majiang/core/rule-types';
import {
  bestChiIndex,
  shouldGang,
  shouldPeng,
} from '../../src/majiang/strategy/heuristics/call-evaluator';

const W = TileType.WAN;
const S = TileType.TIAO;
const P = TileType.TONG;
const F = TileType.FENG;

let nextId = 1;
function hand(spec: Array<[TileType, number]>): Tile[] {
  return spec.map(([type, value]) => new Tile(type, value, nextId++));
}
const tile = (type: TileType, value: number): Tile => new Tile(type, value, nextId++);

describe('call-evaluator · 碰', () => {
  it('降向听才碰：一向听碰南后听牌', () => {
    // 123万 456条 79筒 东东 南南 西：cur = 1；碰南打西 → 0
    const h = hand([
      [W, 1], [W, 2], [W, 3], [S, 4], [S, 5], [S, 6],
      [P, 7], [P, 9], [F, 1], [F, 1], [F, 2], [F, 2], [F, 3],
    ]);
    expect(shouldPeng(h, [], tile(F, 2), null)).to.equal(true);
  });

  it('不降不碰：已听牌（对倒）碰后仍是听牌', () => {
    // 123万 456条 789筒 东东 南南：cur = 0；碰南后仍 0
    const h = hand([
      [W, 1], [W, 2], [W, 3], [S, 4], [S, 5], [S, 6],
      [P, 7], [P, 8], [P, 9], [F, 1], [F, 1], [F, 2], [F, 2],
    ]);
    expect(shouldPeng(h, [], tile(F, 2), null)).to.equal(false);
  });
});

describe('call-evaluator · 吃', () => {
  it('多种吃法选最优：吃 3万 用 2-4 万（下标 1），不用 1-2 万（下标 0）', () => {
    // 11万 2万 4万 789条 123筒 东东 北：cur = 1
    // 下标 0 [1,2,3]：剩 1万 4万 孤张 → 1（不降）；下标 1 [2,3,4]：剩 11万 作搭子 → 0
    const h = hand([
      [W, 1], [W, 1], [W, 2], [W, 4], [S, 7], [S, 8], [S, 9],
      [P, 1], [P, 2], [P, 3], [F, 1], [F, 1], [F, 4],
    ]);
    expect(bestChiIndex(h, [], tile(W, 3), null)).to.equal(1);
  });

  it('不降不吃：已听牌时吃 3万 返回 -1', () => {
    // 12万 789条 123筒 456筒 东东：cur = 0
    const h = hand([
      [W, 1], [W, 2], [S, 7], [S, 8], [S, 9], [P, 1], [P, 2],
      [P, 3], [P, 4], [P, 5], [P, 6], [F, 1], [F, 1],
    ]);
    expect(bestChiIndex(h, [], tile(W, 3), null)).to.equal(-1);
  });
});

describe('call-evaluator · 杠', () => {
  it('明杠不升向听才杠：111万 已作刻子，杠后仍听牌', () => {
    // 111万 456条 789筒 东东 南南：cur = 0，杠后 0
    const h = hand([
      [W, 1], [W, 1], [W, 1], [S, 4], [S, 5], [S, 6],
      [P, 7], [P, 8], [P, 9], [F, 1], [F, 1], [F, 2], [F, 2],
    ]);
    expect(shouldGang(h, [], tile(W, 1), null)).to.equal(true);
  });

  it('明杠升向听不杠：七对子一向听，杠 1万 后 2 向听', () => {
    // 111万 33万 55条 77条 99筒 东东：cur = 1（七对子）；杠后失去七对子 → 2
    const h = hand([
      [W, 1], [W, 1], [W, 1], [W, 3], [W, 3], [S, 5], [S, 5],
      [S, 7], [S, 7], [P, 9], [P, 9], [F, 1], [F, 1],
    ]);
    expect(shouldGang(h, [], tile(W, 1), null)).to.equal(false);
  });

  it('暗杠升向听不杠：1111万 拆成 111+123，杠后 1 向听', () => {
    // 1111万 23万 456条 789筒 东 南（14 张）：cur = 0；杠后 23万 搭子无将 → 1
    const h = hand([
      [W, 1], [W, 1], [W, 1], [W, 1], [W, 2], [W, 3], [S, 4],
      [S, 5], [S, 6], [P, 7], [P, 8], [P, 9], [F, 1], [F, 2],
    ]);
    expect(shouldGang(h, [], h[0], null)).to.equal(false);
  });

  it('补杠：碰过的东摸到第 4 张，杠后向听不变 → 杠', () => {
    // 副露 东东东；手牌 123万 456条 789筒 南 东（11 张）：cur = 0；补杠后 10 张 + 1 副露仍 0
    const h = hand([
      [W, 1], [W, 2], [W, 3], [S, 4], [S, 5], [S, 6],
      [P, 7], [P, 8], [P, 9], [F, 2], [F, 1],
    ]);
    const sets: TileSet[] = [{ type: 'PENG', tiles: hand([[F, 1], [F, 1], [F, 1]]) }];
    expect(shouldGang(h, sets, h[10], null)).to.equal(true);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/call-evaluator.test.ts --timeout 10000`
Expected: FAIL — `Cannot find module '../../src/majiang/strategy/heuristics/call-evaluator'`

- [ ] **Step 3: 新建 `src/majiang/strategy/heuristics/call-evaluator.ts`**

```ts
import { Tile } from '../../core/tile';
import { TileSet } from '../../core/rule-types';
import { RuleEngine } from '../../core/rule-engine';
import { GhostIdentity } from '../../core/ghost';
import { calculateShanten } from '../../core/shanten';

type Ghost = GhostIdentity | null;

const sameKind = (a: Tile, b: Tile): boolean => a.type === b.type && a.value === b.value;

/** 鸣牌后还要打一张：取打出后的最小向听 */
function bestAfterDiscard(hand: Tile[], meldCount: number, ghost: Ghost): number {
  let best = Infinity;
  for (let i = 0; i < hand.length; i++) {
    best = Math.min(best, calculateShanten(hand.filter((_, j) => j !== i), meldCount, ghost));
  }
  return best;
}

/** 碰：碰后打一张的最优向听严格小于当前才碰 */
export function shouldPeng(hand: Tile[], sets: TileSet[], tile: Tile, ghost: Ghost): boolean {
  const used = hand.filter((t) => sameKind(t, tile)).slice(0, 2);
  if (used.length < 2) return false;
  const rest = hand.filter((t) => !used.includes(t));
  return bestAfterDiscard(rest, sets.length + 1, ghost) < calculateShanten(hand, sets.length, ghost);
}

/** 吃：返回降向听最多的组合下标（与 RuleEngine.findChiCombinations 同序）；都不降返回 -1 */
export function bestChiIndex(hand: Tile[], sets: TileSet[], tile: Tile, ghost: Ghost): number {
  let best = calculateShanten(hand, sets.length, ghost);
  let bestIndex = -1;
  RuleEngine.findChiCombinations(hand, tile).forEach((combo, index) => {
    const after = bestAfterDiscard(hand.filter((t) => !combo.includes(t)), sets.length + 1, ghost);
    if (after < best) {
      best = after;
      bestIndex = index;
    }
  });
  return bestIndex;
}

/** 杠（明 / 暗 / 补）：杠后（不含补摸）向听不升才杠 */
export function shouldGang(hand: Tile[], sets: TileSet[], tile: Tile, ghost: Ghost): boolean {
  const cur = calculateShanten(hand, sets.length, ghost);
  const inHand = hand.filter((t) => sameKind(t, tile));
  const isBu = sets.some((s) => s.type === 'PENG' && sameKind(s.tiles[0], tile));
  if (isBu) {
    return calculateShanten(hand.filter((t) => t !== inHand[0]), sets.length, ghost) <= cur;
  }
  if (inHand.length < 3) return true;
  return calculateShanten(hand.filter((t) => !inHand.includes(t)), sets.length + 1, ghost) <= cur;
}
```

`inHand.length < 3` 时（如抢杠类型）不属于本评估范围，返回 `true` 保持原行为。

- [ ] **Step 4: 运行确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/call-evaluator.test.ts --timeout 10000`
Expected: 8 passing

- [ ] **Step 5: Commit（用户要求提交后再执行）**

```bash
git add src/majiang/strategy/heuristics/call-evaluator.ts tests/majiang/call-evaluator.test.ts
git commit -m "$(cat <<'EOF'
feat(majiang): 新增 P1 鸣牌评估（降向听才吃碰，不升向听才杠）

EOF
)"
```

---

