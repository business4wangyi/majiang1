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

