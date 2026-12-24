# 麻将 AI · 修正向听数根因（路线 A）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 `RuleEngine.calculateShanten`（向听数：离听牌还差几步）改成精确算法并认鬼，把有效牌（ukeire：能让向听减少的牌）改为按剩余张数计，使 P1 在 `1×P1 vs 3×legacy` 1000 局中胜局占比 ≥ 40%。

**Architecture:** 新建 `src/majiang/core/shanten.ts` 承载纯函数向听算法（按花色穷举拆法 + 按花色缓存 + 七对子 / 十三幺标准公式 + 鬼牌近似），`RuleEngine` 的四个向听静态方法改为薄委托，删除旧的贪心实现与测试专用硬编码。策略层 `discard-ranker.ts` 只改有效牌计数口径并把本局鬼传给向听。胡 / 吃 / 碰 / 杠判定、UI、Session 行为、P2 评估公式都不动。

**Tech Stack:** TypeScript、Mocha + Chai（`npx mocha -r ts-node/register`）、现有对战脚本 `scripts/training/majiang/battle-p1-vs-legacy-1000.ts`

## Global Constraints

- 规格 SSOT：`docs/superpowers/specs/2026-12-24-majiang-ai-shanten-fix-design.md`
- 不引入新依赖；不做模拟对局 / 强化学习（路线 C）；不做吃碰杠决策（路线 B）
- 不改胡 / 吃 / 碰 / 杠权威判定、UI、Session 行为、P2 评估器公式
- 默认对局 AI 仍为 legacy；P1 达标后是否切默认由用户决定
- 不为达标调 legacy 或改评测脚本计数口径
- 胜率闸门：`p1WinRateAmongDecidedPct` ≥ 40 达标；25~40 带数据回用户决定是否做路线 B；< 25 继续排查根因，不调参凑数
- 鬼牌近似必须带 `ponytail:` 注释（鬼数多时略乐观；升级路径为把鬼作为拆解中的通配槽）
- 提交说明中文；**仅当用户明确要求 commit 才提交**（计划内 Commit 步骤默认跳过，除非用户下令）

---

## File Structure

| 路径 | 职责 |
|------|------|
| `src/majiang/core/shanten.ts`（新建） | 纯函数：普通 / 七对子 / 十三幺向听 + 认鬼总入口 |
| `src/majiang/core/rule-engine.ts` | 四个向听静态方法改为委托；删 `countSequences` 与硬编码 |
| `src/majiang/strategy/heuristics/discard-ranker.ts` | `countUkeire` 按剩余张数计；向听传入 `ctx.ghost` |
| `tests/majiang/shanten.test.ts`（新建） | 向听精确值单测（单元层，自动归入 unit tier） |
| `tests/majiang/rule-engine.test.ts` | 旧近似断言改为精确值 |
| `tests/majiang/discard-ranker.test.ts` | 新增剩余张数 / 认鬼测例；刷新过期注释 |
| `tests/majiang/ev-discard-evaluator.test.ts`、`tests/majiang/ai-player-p2.test.ts` | 只刷新「向听下限 0」过期注释 |
| `models/majiang/battle-p1-vs-legacy-1000-shanten-fix.json` | 评测产物（运行生成，保留旧 14.55% 基线文件不覆盖） |

```mermaid
graph LR
  subgraph CORE["core"]
    SH["shanten.ts 精确向听 认鬼"]
    RE["rule-engine.ts 薄委托"]
  end
  subgraph STRAT["strategy"]
    DR["discard-ranker.ts ukeire 按剩余张数"]
    EV["ev-discard-evaluator.ts 不改"]
  end
  subgraph CALLERS["其他调用方 不改代码"]
    GS["game-session.ts 三个听牌夹具"]
    AH["analyzeHand 出牌建议"]
  end
  RE --> SH
  DR --> RE
  EV --> DR
  GS --> RE
  AH --> RE
```

### 调用方影响核对（已逐一检查）

| 调用方 | 新行为 | 结论 |
|--------|--------|------|
| `game-session.ts:1256` 14 张 `111 234万 345条 789筒 东 1筒` | 4 面子 + 2 孤张 = 0 | 夹具仍通过 |
| `game-session.ts:1305 / 1362` 13 张 `111 234 567万 55条 78筒` | 3 面子 + 将 + 搭子 = 0 | 夹具仍通过 |
| `rule-engine.ts` `analyzeHand` | 已和 14 张返回 -1，走「未听」建议分支 | 只有 `have.property` 断言，无影响 |
| `ev-discard-evaluator.ts` `WIN_PROXY / (shantenAfter+1)^2` | 13 张手牌向听 ≥ 0；鬼路径按张数取下限（见 Task 2），不会除零 | 安全 |
| `auto-host.test.ts:82 / 277` | 散牌非 0；两碰 + 对倒 = 0 | 仍通过 |
| `ting-ghost-and-discard-guard.test.ts:31` | 不传鬼 = 1 > 0 | 仍通过 |

---

### Task 1: core · 精确向听算法（不含鬼）

**Files:**
- Create: `src/majiang/core/shanten.ts`
- Modify: `src/majiang/core/rule-engine.ts:430-463`（`calculateShanten`）、`:492-702`（`calculateRegularShanten` / `calculateSevenPairsShanten` / `calculateThirteenOrphansShanten` / `countSequences`）
- Create: `tests/majiang/shanten.test.ts`
- Modify: `tests/majiang/rule-engine.test.ts:390-393, 457-460, 508-511, 535-538`

**Interfaces:**
- Consumes: `Tile`、`TileType`（`src/majiang/core/tile.ts`）
- Produces（Task 2、3 依赖）：
  - `regularShanten(tiles: Tile[], meldCount: number): number`
  - `sevenPairsShanten(tiles: Tile[]): number`
  - `thirteenOrphansShanten(tiles: Tile[]): number`
  - `calculateShanten(handTiles: Tile[], meldCount: number): number`（Task 2 追加第三参 `ghost`）
  - `RuleEngine.calculateShanten(player: Player): number` 签名不变，返回值可为 -1

- [ ] **Step 1: 写失败测试 `tests/majiang/shanten.test.ts`**

```ts
import { expect } from 'chai';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import { Player, PlayerType } from '../../src/majiang/core/player';
import { Tile, TileType } from '../../src/majiang/core/tile';

const W = TileType.WAN;
const S = TileType.TIAO;
const P = TileType.TONG;
const F = TileType.FENG;
const J = TileType.JIAN;

let nextId = 1;
function hand(spec: Array<[TileType, number]>): Tile[] {
  return spec.map(([type, value]) => new Tile(type, value, nextId++));
}
function player(spec: Array<[TileType, number]>): Player {
  const p = new Player(0, '测', PlayerType.AI);
  p.handTiles = hand(spec);
  return p;
}

describe('shanten · 精确向听', () => {
  it('完整和牌 = -1', () => {
    const p = player([
      [W, 1], [W, 1], [W, 1], [W, 2], [W, 3], [W, 4],
      [S, 2], [S, 3], [S, 4], [P, 7], [P, 8], [P, 9], [F, 1], [F, 1],
    ]);
    expect(RuleEngine.calculateShanten(p)).to.equal(-1);
  });

  it('听牌 = 0（两面 + 将）', () => {
    const p = player([
      [W, 1], [W, 1], [W, 1], [W, 2], [W, 3], [W, 4],
      [S, 2], [S, 3], [S, 4], [P, 7], [P, 8], [F, 1], [F, 1],
    ]);
    expect(RuleEngine.calculateShanten(p)).to.equal(0);
  });

  it('一向听 = 1（三面子 + 嵌张 + 两孤张，无将）', () => {
    const p = player([
      [W, 1], [W, 2], [W, 3], [W, 4], [W, 5], [W, 6],
      [S, 2], [S, 3], [S, 4], [P, 7], [P, 9], [F, 1], [F, 2],
    ]);
    expect(RuleEngine.calculateShanten(p)).to.equal(1);
  });

  it('刻子与顺子不得共用同一张牌（11123万 只能拆一种）', () => {
    const p = player([
      [W, 1], [W, 1], [W, 1], [W, 2], [W, 3],
      [S, 4], [S, 5], [S, 6], [P, 7], [P, 8], [P, 9], [F, 1], [F, 2],
    ]);
    expect(RuleEngine.calculateShanten(p)).to.equal(1);
  });

  it('清一色需穷举拆法：1112345678999万 = 0', () => {
    const p = player([
      [W, 1], [W, 1], [W, 1], [W, 2], [W, 3], [W, 4], [W, 5],
      [W, 6], [W, 7], [W, 8], [W, 9], [W, 9], [W, 9],
    ]);
    expect(RuleEngine.calculateShanten(p)).to.equal(0);
  });

  it('删除硬编码：111万 555条 999筒 东南西北 = 2（旧实现返回 0）', () => {
    const p = player([
      [W, 1], [W, 1], [W, 1], [S, 5], [S, 5], [S, 5],
      [P, 9], [P, 9], [P, 9], [F, 1], [F, 2], [F, 3], [F, 4],
    ]);
    expect(RuleEngine.calculateShanten(p)).to.equal(2);
  });

  it('七对子：六对 + 单张 = 0，且优于普通牌型', () => {
    const p = player([
      [W, 1], [W, 1], [W, 5], [W, 5], [W, 9], [W, 9],
      [S, 2], [S, 2], [S, 6], [S, 6], [F, 1], [F, 1], [J, 3],
    ]);
    expect(RuleEngine.calculateSevenPairsShanten(p.handTiles)).to.equal(0);
    expect(RuleEngine.calculateShanten(p)).to.equal(0);
  });

  it('十三幺：十二种 + 一对 = 0（旧硬编码返回 1）', () => {
    const tiles = hand([
      [W, 1], [W, 9], [S, 1], [S, 9], [P, 1], [P, 9],
      [F, 1], [F, 2], [F, 3], [F, 4], [J, 1], [J, 2], [W, 1],
    ]);
    expect(RuleEngine.calculateThirteenOrphansShanten(tiles)).to.equal(0);
  });

  it('有副露时七对子 / 十三幺不参与', () => {
    const p = player([[W, 1], [W, 1], [W, 5], [W, 5], [W, 9], [W, 9], [S, 2]]);
    p.revealedSets = [
      { type: 'PENG', tiles: hand([[F, 1], [F, 1], [F, 1]]) },
      { type: 'PENG', tiles: hand([[F, 2], [F, 2], [F, 2]]) },
    ];
    // 2 副露 + 3 对子（一将两搭子）→ 8 - 4 - 2 - 1 = 1
    expect(RuleEngine.calculateShanten(p)).to.equal(1);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/shanten.test.ts --timeout 10000`
Expected: FAIL —「完整和牌 = -1」得到 0、「刻子与顺子不得共用」得到 0、「删除硬编码」得到 0、「七对子」得到 1、「十三幺」得到 1

- [ ] **Step 3: 新建 `src/majiang/core/shanten.ts`**

```ts
import { Tile, TileType } from './tile';

/** [有将 0/1][面子数 0..4] → 最多搭子数；-1 表示该组合不可达 */
type BlockTable = number[][];

function emptyTable(): BlockTable {
  return [
    [-1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1],
  ];
}

function groupCounts(tiles: Tile[]): Array<{ counts: number[]; honor: boolean }> {
  const wan = new Array(9).fill(0);
  const tiao = new Array(9).fill(0);
  const tong = new Array(9).fill(0);
  const honors = new Array(7).fill(0);
  for (const t of tiles) {
    if (t.type === TileType.WAN) wan[t.value - 1]++;
    else if (t.type === TileType.TIAO) tiao[t.value - 1]++;
    else if (t.type === TileType.TONG) tong[t.value - 1]++;
    else if (t.type === TileType.FENG) honors[t.value - 1]++;
    else if (t.type === TileType.JIAN) honors[3 + t.value]++;
  }
  return [
    { counts: wan, honor: false },
    { counts: tiao, honor: false },
    { counts: tong, honor: false },
    { counts: honors, honor: true },
  ];
}

// ponytail: 无上限 Map，键空间受单花色计数组合限制（实战远小于 5^9）；内存敏感时换 LRU。
const tableCache = new Map<string, BlockTable>();

function blockTable(counts: number[], honor: boolean): BlockTable {
  const key = `${honor ? 'h' : 's'}${counts.join('')}`;
  const cached = tableCache.get(key);
  if (cached) return cached;

  const table = emptyTable();
  const c = [...counts];
  const take = (idx: number[], next: () => void): void => {
    for (const i of idx) c[i]--;
    next();
    for (const i of idx) c[i]++;
  };
  const dfs = (from: number, head: number, sets: number, tatsu: number): void => {
    let i = from;
    while (i < c.length && c[i] === 0) i++;
    if (i === c.length) {
      const s = Math.min(sets, 4);
      if (tatsu > table[head][s]) table[head][s] = tatsu;
      return;
    }
    const canSeq = !honor && i + 2 < c.length;
    if (c[i] >= 3) take([i, i, i], () => dfs(i, head, sets + 1, tatsu));
    if (canSeq && c[i + 1] > 0 && c[i + 2] > 0) {
      take([i, i + 1, i + 2], () => dfs(i, head, sets + 1, tatsu));
    }
    if (c[i] >= 2) {
      if (head === 0) take([i, i], () => dfs(i, 1, sets, tatsu));
      take([i, i], () => dfs(i, head, sets, tatsu + 1));
    }
    if (!honor && i + 1 < c.length && c[i + 1] > 0) {
      take([i, i + 1], () => dfs(i, head, sets, tatsu + 1));
    }
    if (canSeq && c[i + 2] > 0) take([i, i + 2], () => dfs(i, head, sets, tatsu + 1));
    take([i], () => dfs(i + 1, head, sets, tatsu));
  };
  dfs(0, 0, 0, 0);
  tableCache.set(key, table);
  return table;
}

/** 普通牌型（四面子一将）：8 - 2×面子 - 搭子 - 将，面子 + 搭子 ≤ 4（含副露） */
export function regularShanten(tiles: Tile[], meldCount: number): number {
  let dp = emptyTable();
  dp[0][0] = 0;
  for (const group of groupCounts(tiles)) {
    const t = blockTable(group.counts, group.honor);
    const next = emptyTable();
    for (let h1 = 0; h1 <= 1; h1++) {
      for (let s1 = 0; s1 <= 4; s1++) {
        if (dp[h1][s1] < 0) continue;
        for (let h2 = 0; h1 + h2 <= 1; h2++) {
          for (let s2 = 0; s2 <= 4; s2++) {
            if (t[h2][s2] < 0) continue;
            const s = Math.min(4, s1 + s2);
            next[h1 + h2][s] = Math.max(next[h1 + h2][s], dp[h1][s1] + t[h2][s2]);
          }
        }
      }
    }
    dp = next;
  }
  let best = 8;
  for (let h = 0; h <= 1; h++) {
    for (let s = 0; s <= 4; s++) {
      if (dp[h][s] < 0) continue;
      const sets = Math.min(4, s + meldCount);
      const tatsu = Math.min(dp[h][s], 4 - sets);
      best = Math.min(best, 8 - 2 * sets - tatsu - h);
    }
  }
  return best;
}

function kindCounts(tiles: Tile[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const t of tiles) {
    const key = `${t.type}-${t.value}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** 七对子（仅门清）：6 - 对子数 + max(0, 7 - 牌种数) */
export function sevenPairsShanten(tiles: Tile[]): number {
  const counts = kindCounts(tiles);
  let pairs = 0;
  for (const n of counts.values()) if (n >= 2) pairs++;
  return 6 - pairs + Math.max(0, 7 - counts.size);
}

const ORPHAN_KEYS: string[] = [
  `${TileType.WAN}-1`, `${TileType.WAN}-9`,
  `${TileType.TIAO}-1`, `${TileType.TIAO}-9`,
  `${TileType.TONG}-1`, `${TileType.TONG}-9`,
  `${TileType.FENG}-1`, `${TileType.FENG}-2`, `${TileType.FENG}-3`, `${TileType.FENG}-4`,
  `${TileType.JIAN}-1`, `${TileType.JIAN}-2`, `${TileType.JIAN}-3`,
];

/** 十三幺（仅门清）：13 - 幺九种数 - (有幺九对子 ? 1 : 0) */
export function thirteenOrphansShanten(tiles: Tile[]): number {
  const counts = kindCounts(tiles);
  const kinds = ORPHAN_KEYS.filter((k) => (counts.get(k) ?? 0) >= 1).length;
  const hasPair = ORPHAN_KEYS.some((k) => (counts.get(k) ?? 0) >= 2);
  return 13 - kinds - (hasPair ? 1 : 0);
}

/** 向听数：0 = 听牌，-1 = 已和 */
export function calculateShanten(handTiles: Tile[], meldCount: number): number {
  let s = regularShanten(handTiles, meldCount);
  if (meldCount === 0) {
    s = Math.min(s, sevenPairsShanten(handTiles), thirteenOrphansShanten(handTiles));
  }
  return s;
}
```

- [ ] **Step 4: `rule-engine.ts` 改为委托并删除旧实现**

顶部 import 区（第 1-7 行之后）新增：

```ts
import {
  calculateShanten as calculateShantenImpl,
  regularShanten,
  sevenPairsShanten,
  thirteenOrphansShanten,
} from './shanten';
```

把第 430-463 行整个 `calculateShanten`（含开头 `wan1Count` 等硬编码）替换为：

```ts
  /**
   * 计算手牌的向听数 (最优状态下，还需要多少步才能听牌)
   * 0表示听牌，-1表示已经和牌
   */
  static calculateShanten(player: Player): number {
    return calculateShantenImpl(player.handTiles, player.revealedSets?.length ?? 0);
  }
```

把第 492-702 行（`calculateRegularShanten`、`calculateSevenPairsShanten`、`calculateThirteenOrphansShanten`、`countSequences` 四个方法连同注释）替换为：

```ts
  /** 普通和牌向听数（四组面子 + 一对将牌），revealedSetsCount 为已亮副露数 */
  static calculateRegularShanten(handTiles: Tile[], revealedSetsCount: number = 0): number {
    return regularShanten(handTiles, revealedSetsCount);
  }

  /** 七对子向听数 */
  static calculateSevenPairsShanten(handTiles: Tile[]): number {
    return sevenPairsShanten(handTiles);
  }

  /** 十三幺向听数 */
  static calculateThirteenOrphansShanten(handTiles: Tile[]): number {
    return thirteenOrphansShanten(handTiles);
  }
```

保留第 465-490 行 `getWaitingTiles` / `isTing` 不动。

- [ ] **Step 5: `tests/majiang/rule-engine.test.ts` 旧近似断言改精确值**

该手牌其实是单钓东听牌。第 374 行注释改为：

```ts
      // 123456万 234条 789筒 + 单钓东：四面子 + 单张 = 听牌
```

第 391-393 行改为：

```ts
      expect(RuleEngine.calculateShanten(player)).to.equal(0);
```

第 457-460 行（六对 + 单张即七对子听牌）：

```ts
      // 六对 + 单张，七对子听牌
      const shanten = RuleEngine.calculateSevenPairsShanten(handTiles);
      expect(shanten).to.equal(0);
```

第 508-511 行（三面子 + 两面搭子 + 将 = 听牌）：

```ts
      // 听牌（等 6筒 / 9筒）
      const shanten = RuleEngine.calculateRegularShanten(handTiles);
      expect(shanten).to.equal(0);
```

第 535-538 行（14 张完整和牌）：

```ts
      // 已和
      const shantenComplete = RuleEngine.calculateRegularShanten(completeHandTiles);
      expect(shantenComplete).to.equal(-1);
```

- [ ] **Step 6: 运行确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/shanten.test.ts tests/majiang/rule-engine.test.ts tests/majiang/auto-host.test.ts tests/majiang/ting-ghost-and-discard-guard.test.ts --timeout 20000`
Expected: 全部 PASS

- [ ] **Step 7: Commit（用户要求提交后再执行）**

```bash
git add src/majiang/core/shanten.ts src/majiang/core/rule-engine.ts \
  tests/majiang/shanten.test.ts tests/majiang/rule-engine.test.ts
git commit -m "$(cat <<'EOF'
fix(majiang): 向听数改为按花色穷举拆法，删除测试硬编码并返回 -1

EOF
)"
```

---

### Task 2: core · 向听认鬼（可选 ghost 参数）

**Files:**
- Modify: `src/majiang/core/shanten.ts`（`calculateShanten`）
- Modify: `src/majiang/core/rule-engine.ts`（Task 1 的 `calculateShanten` 委托 + 第 466-468 行 `getWaitingTiles` 注释）
- Test: `tests/majiang/shanten.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `regularShanten` / `sevenPairsShanten` / `thirteenOrphansShanten`；`GhostIdentity`、`isGhostTile`（`src/majiang/core/ghost.ts`）
- Produces（Task 3 依赖）：
  - `calculateShanten(handTiles: Tile[], meldCount: number, ghost?: GhostIdentity | null): number`
  - `RuleEngine.calculateShanten(player: Player, ghost: GhostIdentity | null = null): number`

- [ ] **Step 1: 在 `tests/majiang/shanten.test.ts` 末尾追加失败测试**

```ts
describe('shanten · 鬼牌代用', () => {
  const GHOST_EAST = { type: TileType.FENG, value: 1 };

  it('鬼代用：123456789万 12筒 东(鬼) 南，不传鬼 = 1，传鬼 = 0', () => {
    const p = player([
      [W, 1], [W, 2], [W, 3], [W, 4], [W, 5], [W, 6], [W, 7], [W, 8], [W, 9],
      [P, 1], [P, 2], [F, 1], [F, 2],
    ]);
    expect(RuleEngine.calculateShanten(p)).to.equal(1);
    expect(RuleEngine.calculateShanten(p, GHOST_EAST)).to.equal(0);
  });

  it('13 张手牌认鬼后不低于 0（防止调用方除零）', () => {
    const p = player([
      [W, 1], [W, 2], [W, 3], [W, 4], [W, 5], [W, 6], [W, 7], [W, 8], [W, 9],
      [P, 1], [P, 2], [F, 1], [F, 1],
    ]);
    expect(RuleEngine.calculateShanten(p, GHOST_EAST)).to.equal(0);
  });

  it('14 张手牌靠鬼凑成和牌 = -1', () => {
    const p = player([
      [W, 1], [W, 2], [W, 3], [W, 4], [W, 5], [W, 6], [W, 7], [W, 8], [W, 9],
      [P, 1], [P, 2], [S, 5], [S, 5], [F, 1],
    ]);
    expect(RuleEngine.calculateShanten(p, GHOST_EAST)).to.equal(-1);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/shanten.test.ts --timeout 10000`
Expected: FAIL — ts-node 编译报错 `Expected 1 arguments, but got 2`（`RuleEngine.calculateShanten` 尚无 `ghost` 参数）

- [ ] **Step 3: `shanten.ts` 的 `calculateShanten` 增加鬼参数**

顶部 import 改为：

```ts
import { Tile, TileType } from './tile';
import { GhostIdentity, isGhostTile } from './ghost';
```

把 Task 1 的 `calculateShanten` 整体替换为：

```ts
/** 向听数：0 = 听牌，-1 = 已和；传入 ghost 时鬼当万能牌 */
export function calculateShanten(
  handTiles: Tile[],
  meldCount: number,
  ghost: GhostIdentity | null = null
): number {
  const real = ghost ? handTiles.filter((t) => !isGhostTile(t, ghost)) : handTiles;
  let s = regularShanten(real, meldCount);
  if (meldCount === 0) {
    s = Math.min(s, sevenPairsShanten(real), thirteenOrphansShanten(real));
  }
  const ghosts = handTiles.length - real.length;
  if (ghosts === 0) return s;
  // ponytail: 鬼按「每张减一向听」近似，鬼数多时略乐观；升级路径为把鬼作为拆解中的通配槽。
  const floor = handTiles.length % 3 === 2 ? -1 : 0;
  return Math.max(floor, s - ghosts);
}
```

- [ ] **Step 4: `rule-engine.ts` 委托透传鬼，并修正过期注释**

```ts
  /**
   * 计算手牌的向听数 (最优状态下，还需要多少步才能听牌)
   * 0表示听牌，-1表示已经和牌；传入 ghost 时鬼当万能牌（近似）
   */
  static calculateShanten(player: Player, ghost: GhostIdentity | null = null): number {
    return calculateShantenImpl(player.handTiles, player.revealedSets?.length ?? 0, ghost);
  }
```

`getWaitingTiles` 注释第 467 行：

```ts
   * 向听数认鬼只是近似，所以托管/听牌提示不能只看 calculateShanten。
```

- [ ] **Step 5: 运行确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/shanten.test.ts tests/majiang/ting-ghost-and-discard-guard.test.ts --timeout 10000`
Expected: 全部 PASS

- [ ] **Step 6: Commit（用户要求提交后再执行）**

```bash
git add src/majiang/core/shanten.ts src/majiang/core/rule-engine.ts tests/majiang/shanten.test.ts
git commit -m "$(cat <<'EOF'
feat(majiang): 向听数支持可选鬼牌参数（近似代用）

EOF
)"
```

---

### Task 3: strategy · 有效牌按剩余张数计，向听传入本局鬼

**Files:**
- Modify: `src/majiang/strategy/heuristics/discard-ranker.ts:43-62`（`countUkeire`）、`:75-92`（`scoreDiscardCandidates`）
- Test: `tests/majiang/discard-ranker.test.ts`
- Modify（只改注释）：`tests/majiang/discard-ranker.test.ts:47-48`、`tests/majiang/ev-discard-evaluator.test.ts:17-18`、`tests/majiang/ai-player-p2.test.ts:13-14`

**Interfaces:**
- Consumes: Task 2 的 `RuleEngine.calculateShanten(player, ghost)`
- Produces: `scoreDiscardCandidates(ctx, legacyValueAt)` 签名不变；`DiscardCandidateScore.ukeire` 语义改为「剩余有效张数」（原为有效牌种数）

- [ ] **Step 1: 在 `tests/majiang/discard-ranker.test.ts` 追加失败测试**

文件顶部 import 区追加一行：

```ts
import { TileSet } from '../../src/majiang/core/rule-types';
```

文件末尾追加：

```ts
describe('discard-ranker · 有效牌按剩余张数', () => {
  it('自家已碰三张的牌不再算有效：应留东打南', () => {
    const id = tid();
    const handTiles = [
      new Tile(TileType.WAN, 1, id.next()), new Tile(TileType.WAN, 2, id.next()),
      new Tile(TileType.WAN, 3, id.next()), new Tile(TileType.WAN, 4, id.next()),
      new Tile(TileType.WAN, 5, id.next()), new Tile(TileType.WAN, 6, id.next()),
      new Tile(TileType.WAN, 7, id.next()), new Tile(TileType.WAN, 8, id.next()),
      new Tile(TileType.WAN, 9, id.next()),
      new Tile(TileType.FENG, 1, id.next()), // 东
      new Tile(TileType.FENG, 2, id.next()), // 南（第 4 张，已碰三张）
    ];
    const revealedSets: TileSet[] = [{
      type: 'PENG',
      tiles: [
        new Tile(TileType.FENG, 2, id.next()),
        new Tile(TileType.FENG, 2, id.next()),
        new Tile(TileType.FENG, 2, id.next()),
      ],
    }];
    const scores = scoreDiscardCandidates({ handTiles, revealedSets });
    const dropNan = scores.find((s) => s.tile.type === TileType.FENG && s.tile.value === 2)!;
    const dropDong = scores.find((s) => s.tile.type === TileType.FENG && s.tile.value === 1)!;
    expect(dropNan.ukeire).to.equal(3); // 单钓东，剩 3 张
    expect(dropDong.ukeire).to.equal(0); // 单钓南，已绝张
    const picked = handTiles[pickDiscardIndex({ handTiles, revealedSets })];
    expect(picked.type).to.equal(TileType.FENG);
    expect(picked.value).to.equal(2);
  });

  it('可见弃牌扣减剩余张数', () => {
    const id = tid();
    const handTiles = [
      new Tile(TileType.WAN, 1, id.next()), new Tile(TileType.WAN, 2, id.next()),
      new Tile(TileType.WAN, 3, id.next()), new Tile(TileType.WAN, 4, id.next()),
      new Tile(TileType.WAN, 5, id.next()), new Tile(TileType.WAN, 6, id.next()),
      new Tile(TileType.WAN, 7, id.next()), new Tile(TileType.WAN, 8, id.next()),
      new Tile(TileType.WAN, 9, id.next()), new Tile(TileType.TIAO, 1, id.next()),
      new Tile(TileType.TIAO, 2, id.next()), new Tile(TileType.TIAO, 3, id.next()),
      new Tile(TileType.FENG, 1, id.next()), // 东
      new Tile(TileType.FENG, 2, id.next()), // 南
    ];
    const visibleDiscards = [
      new Tile(TileType.FENG, 2, id.next()),
      new Tile(TileType.FENG, 2, id.next()),
    ];
    const scores = scoreDiscardCandidates({ handTiles, revealedSets: [], visibleDiscards });
    const dropDong = scores.find((s) => s.tile.type === TileType.FENG && s.tile.value === 1)!;
    const dropNan = scores.find((s) => s.tile.type === TileType.FENG && s.tile.value === 2)!;
    expect(dropDong.ukeire).to.equal(1); // 单钓南：4 - 手里 1 - 河里 2
    expect(dropNan.ukeire).to.equal(3); // 单钓东：4 - 手里 1
  });

  it('传入本局鬼时 shantenAfter 认鬼', () => {
    const id = tid();
    const handTiles = [
      new Tile(TileType.WAN, 1, id.next()), new Tile(TileType.WAN, 2, id.next()),
      new Tile(TileType.WAN, 3, id.next()), new Tile(TileType.WAN, 4, id.next()),
      new Tile(TileType.WAN, 5, id.next()), new Tile(TileType.WAN, 6, id.next()),
      new Tile(TileType.WAN, 7, id.next()), new Tile(TileType.WAN, 8, id.next()),
      new Tile(TileType.WAN, 9, id.next()),
      new Tile(TileType.TONG, 1, id.next()), new Tile(TileType.TONG, 2, id.next()),
      new Tile(TileType.FENG, 1, id.next()), // 东 = 鬼
      new Tile(TileType.FENG, 2, id.next()),
      new Tile(TileType.FENG, 3, id.next()),
    ];
    const ghost = { type: TileType.FENG, value: 1 };
    const scores = scoreDiscardCandidates({ handTiles, revealedSets: [], ghost });
    const dropXi = scores.find((s) => s.tile.type === TileType.FENG && s.tile.value === 3)!;
    expect(dropXi.shantenAfter).to.equal(0);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/discard-ranker.test.ts --timeout 20000`
Expected: FAIL — `ukeire` 仍为种数（1 / 1），`dropXi.shantenAfter` 为 1

- [ ] **Step 3: 改 `discard-ranker.ts`**

顶部 import 不变（已有 `GhostIdentity`）。把第 43-62 行 `countUkeire` 替换为：

```ts
function countSeen(ctx: DiscardRankContext): Map<string, number> {
  const seen = new Map<string, number>();
  const all = [
    ...ctx.handTiles,
    ...ctx.revealedSets.flatMap((s) => s.tiles),
    ...(ctx.visibleDiscards ?? []),
  ];
  for (const t of all) seen.set(tileKey(t), (seen.get(tileKey(t)) ?? 0) + 1);
  return seen;
}

function countUkeire(
  probe: Player,
  seen: Map<string, number>,
  ghost: GhostIdentity | null
): number {
  const base = RuleEngine.calculateShanten(probe, ghost);
  let total = 0;
  let syntheticId = 10_000;
  for (const type of Object.values(TileType)) {
    const max = SUIT_MAX[type as TileType] ?? 0;
    for (let value = 1; value <= max; value++) {
      const drawn = new Tile(type as TileType, value, syntheticId++);
      const trial = new Player(0, 'ukeire', PlayerType.AI);
      trial.handTiles = [...probe.handTiles.map(t => t.clone()), drawn];
      trial.revealedSets = probe.revealedSets.map(s => ({
        type: s.type,
        tiles: s.tiles.map(t => t.clone()),
        source: s.source
      }));
      if (RuleEngine.calculateShanten(trial, ghost) < base) {
        total += Math.max(0, 4 - (seen.get(tileKey(drawn)) ?? 0));
      }
    }
  }
  return total;
}
```

把 `scoreDiscardCandidates` 开头（第 79-83 行）改为：

```ts
  const { handTiles, revealedSets } = ctx;
  const ghost = ctx.ghost ?? null;
  const seen = countSeen(ctx);
  const scores: DiscardCandidateScore[] = handTiles.map((tile, index) => {
    const probe = cloneProbe(handTiles, revealedSets, index);
    const shantenAfter = RuleEngine.calculateShanten(probe, ghost);
    const ukeire = countUkeire(probe, seen, ghost);
```

其余（`return {...}` 与排序）不动。

- [ ] **Step 4: 刷新三处过期测试注释（断言不动）**

`tests/majiang/discard-ranker.test.ts:47-48`：

```ts
    // 刻子向手牌：打出后 sh≥1，同 shanten 组内风孤张 ukeire（剩余张数）高于孤张条。
```

`tests/majiang/ev-discard-evaluator.test.ts:17-18`：

```ts
    // 与 P1 discard-ranker 测例同构的刻子向手牌：孤张字牌打出后向听最低。
```

`tests/majiang/ai-player-p2.test.ts:13-14`：

```ts
    // 与 P1 discard-ranker、ev-discard-evaluator 同构的刻子向手牌。
```

- [ ] **Step 5: 运行确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/discard-ranker.test.ts tests/majiang/ev-discard-evaluator.test.ts tests/majiang/ai-player-p2.test.ts --timeout 20000`
Expected: 全部 PASS

- [ ] **Step 6: Commit（用户要求提交后再执行）**

```bash
git add src/majiang/strategy/heuristics/discard-ranker.ts \
  tests/majiang/discard-ranker.test.ts tests/majiang/ev-discard-evaluator.test.ts \
  tests/majiang/ai-player-p2.test.ts
git commit -m "$(cat <<'EOF'
fix(majiang): 有效牌按剩余张数计并认本局鬼

EOF
)"
```

---

### Task 4: 回归 + 胜率评测 + 闸门

**Files:**
- Create（运行生成）：`models/majiang/battle-p1-vs-legacy-1000-shanten-fix.json`
- Modify: `docs/superpowers/specs/2026-12-24-majiang-ai-shanten-fix-design.md`（顶部「状态」行 + 末尾追加「§6 结果」）

**Interfaces:**
- Consumes: Task 1-3 全部改动；评测脚本输出字段 `matchup.p1WinRateAmongDecidedPct`、`failed`、`softFailRatePct`
- Produces: 胜率数据 + 闸门结论（交用户）

- [ ] **Step 1: 全量测试**

Run: `npm test`
Expected: 0 failing（含 `game-session` 三个听牌夹具自检、`auto-host`、`web-table-v3`）

- [ ] **Step 2: 冒烟 20 局，观察耗时与异常**

Run: `time npx ts-node scripts/training/majiang/battle-p1-vs-legacy-1000.ts 20 /tmp/battle-p1-smoke-20.json`
Expected: 正常结束，`failed` 为 0；记录总耗时。若单局平均明显慢于改动前（`git stash` 后同命令对比），先排查向听缓存是否命中，再进入 Step 3。

- [ ] **Step 3: 正式 1000 局**

Run: `npx ts-node scripts/training/majiang/battle-p1-vs-legacy-1000.ts 1000 models/majiang/battle-p1-vs-legacy-1000-shanten-fix.json`
Expected: 结束后读取 JSON 中 `matchup.p1WinRateAmongDecidedPct`、`matchup.decided`、`failed`

- [ ] **Step 4: 按闸门判定（不调参、不改脚本口径）**

| 胜局占比 | 动作 |
|----------|------|
| ≥ 40 | 达标，进入 Step 5 |
| 25 ~ 40 | 进入 Step 5 记录数据，停下带数据问用户是否做路线 B（吃碰杠决策 + 后期防守） |
| < 25 | 停下，用 superpowers:systematic-debugging 排查根因（例如抽查 P1 实际出牌与 `scoreDiscardCandidates` 排序），不调参凑数 |

- [ ] **Step 5: 回写规格结果**

规格顶部状态行改为（按实际数值填写）：

```markdown
> **状态**：已实施（2026-12-24）；1000 局 P1 胜局占比 = <实测值>%（闸门：<达标 / 待用户决定路线 B / 继续排查>）
```

规格末尾追加：

```markdown
## 6. 结果

| 指标 | 改前 | 改后 |
|------|------|------|
| P1 胜局占比（1000 局） | 14.55% | <实测值>% |
| 决出胜负局数 | — | <matchup.decided> |
| 失败局数 | — | <failed> |

产物：`models/majiang/battle-p1-vs-legacy-1000-shanten-fix.json`
```

- [ ] **Step 6: Commit（用户要求提交后再执行）**

```bash
git add docs/superpowers/specs/2026-12-24-majiang-ai-shanten-fix-design.md \
  docs/superpowers/plans/2026-12-24-majiang-ai-shanten-fix-plan.md \
  models/majiang/battle-p1-vs-legacy-1000-shanten-fix.json
git commit -m "$(cat <<'EOF'
docs(majiang): 记录向听修正后 P1 对 legacy 1000 局胜率

EOF
)"
```
