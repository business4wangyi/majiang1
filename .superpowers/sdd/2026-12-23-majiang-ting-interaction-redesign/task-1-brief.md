### Task 1: core `RuleEngine.getWaitingTiles`

**Files:**
- Modify: `src/majiang/core/rule-engine.ts:465-479`
- Test: `tests/majiang/ting-waits.test.ts`（新建）

**Interfaces:**
- Produces: `static getWaitingTiles(player: Player, ghost: GhostIdentity | null = null): Tile[]` —— 按 34 种牌去重，每种返回一张代表牌（`createFullTileSet` 中的首张），顺序同 `createFullTileSet`；`isTing(player, ghost)` 行为不变 = 结果非空。

- [ ] **Step 1: 写失败测试**

新建 `tests/majiang/ting-waits.test.ts`：

```ts
import { expect } from 'chai';
import { Player, PlayerType } from '../../src/majiang/core/player';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import { TileSet } from '../../src/majiang/core/rule-types';
import { Tile, TileType } from '../../src/majiang/core/tile';

let nextId = 6000;
const t = (type: TileType, value: number) => new Tile(type, value, nextId++);
const W = TileType.WAN;
const S = TileType.TIAO;
const P = TileType.TONG;
const F = TileType.FENG;
const GHOST_EAST = { type: F, value: 1 };

function mk(handTiles: Tile[], revealedSets: TileSet[] = []): Player {
  const p = new Player(0, '测试', PlayerType.HUMAN);
  p.handTiles = handTiles;
  p.revealedSets = revealedSets;
  return p;
}

const labels = (tiles: Tile[]) => tiles.map((x) => x.toString());

describe('RuleEngine.getWaitingTiles 听口', () => {
  it('门清多面听：111 234 567万 55条 78筒 → 听 6筒 9筒', () => {
    const p = mk([
      t(W, 1), t(W, 1), t(W, 1), t(W, 2), t(W, 3), t(W, 4),
      t(W, 5), t(W, 6), t(W, 7), t(S, 5), t(S, 5), t(P, 7), t(P, 8),
    ]);
    expect(labels(RuleEngine.getWaitingTiles(p, null))).to.deep.equal(['6筒', '9筒']);
  });

  it('单钓：111 234万 345条 789筒 东 → 只听 东风', () => {
    const p = mk([
      t(W, 1), t(W, 1), t(W, 1), t(W, 2), t(W, 3), t(W, 4),
      t(S, 3), t(S, 4), t(S, 5), t(P, 7), t(P, 8), t(P, 9), t(F, 1),
    ]);
    expect(labels(RuleEngine.getWaitingTiles(p, null))).to.deep.equal(['东风']);
  });

  it('带副露对倒：碰 9万 碰 东 + 44万 66万 567条 → 听 4万 6万', () => {
    const p = mk(
      [t(W, 4), t(W, 4), t(W, 6), t(W, 6), t(S, 5), t(S, 6), t(S, 7)],
      [
        { type: 'PENG', tiles: [t(W, 9), t(W, 9), t(W, 9)] },
        { type: 'PENG', tiles: [t(F, 1), t(F, 1), t(F, 1)] },
      ] as TileSet[]
    );
    expect(labels(RuleEngine.getWaitingTiles(p, null))).to.deep.equal(['4万', '6万']);
  });

  it('鬼代用：无鬼不听；鬼=东风时听口含 3筒', () => {
    const p = mk([
      t(W, 1), t(W, 2), t(W, 3), t(W, 4), t(W, 5), t(W, 6), t(W, 7), t(W, 8), t(W, 9),
      t(P, 1), t(P, 2), t(F, 1), t(F, 2),
    ]);
    expect(RuleEngine.getWaitingTiles(p, null)).to.have.length(0);
    expect(labels(RuleEngine.getWaitingTiles(p, GHOST_EAST))).to.include('3筒');
  });

  it('isTing 与 getWaitingTiles 非空一致（散牌不听）', () => {
    const p = mk([
      t(W, 1), t(W, 4), t(W, 7), t(S, 1), t(S, 4), t(S, 7),
      t(P, 1), t(P, 4), t(P, 7), t(F, 1), t(F, 2), t(F, 3), t(F, 4),
    ]);
    expect(RuleEngine.getWaitingTiles(p, null)).to.have.length(0);
    expect(RuleEngine.isTing(p, null)).to.equal(false);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts`
Expected: FAIL，`RuleEngine.getWaitingTiles is not a function`

- [ ] **Step 3: 最小实现**

把 `rule-engine.ts` 中 `isTing` 整段（含上方注释）替换为：

```ts
  /**
   * 听口：13 张暗牌再摸（或打入）哪些牌即可和，经 canHu 判定，故鬼可代用。
   * 向听数不认鬼，所以托管/听牌提示不能只看 calculateShanten。
   * ponytail: 每次调用枚举 34 种牌各跑一次 canHu；Session 按局面指纹缓存。
   */
  static getWaitingTiles(player: Player, ghost: GhostIdentity | null = null): Tile[] {
    const seen = new Set<string>();
    const waits: Tile[] = [];
    for (const candidate of createFullTileSet()) {
      const key = `${candidate.type}-${candidate.value}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (this.canHu(player, candidate, {}, { ghost })) waits.push(candidate);
    }
    return waits;
  }

  static isTing(player: Player, ghost: GhostIdentity | null = null): boolean {
    return this.getWaitingTiles(player, ghost).length > 0;
  }
```

- [ ] **Step 4: 跑测试确认通过，且旧听牌用例不回退**

Run: `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts tests/majiang/ting-ghost-and-discard-guard.test.ts tests/majiang/ghost-discard.test.ts tests/majiang/discard-ranker.test.ts`
Expected: 全部 PASS

- [ ] **Step 5: Commit（须用户授权）**

```bash
git add src/majiang/core/rule-engine.ts tests/majiang/ting-waits.test.ts
git commit -m "feat(majiang): 新增 RuleEngine.getWaitingTiles 返回听口牌，isTing 复用"
git push
```

---

