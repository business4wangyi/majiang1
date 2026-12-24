### Task 4: strategy · 危险模式判定 + 排序分支

**Files:**
- Create: `src/majiang/strategy/heuristics/defense-mode.ts`
- Modify: `src/majiang/strategy/heuristics/discard-ranker.ts:7-13`（`DiscardRankContext`）、`:113-119`（排序）
- Create: `tests/majiang/defense-mode.test.ts`

**Interfaces:**
- Consumes: 现有 `scoreDanger`（`discard-ranker.ts` 内部，不改）
- Produces（Task 5 依赖）：
  - `interface DefenseModeInput { tilesLeft: number; opponentMeldCounts: number[]; ownShanten: number }`
  - `isDefenseMode(input: DefenseModeInput): boolean`
  - `DiscardRankContext.defense?: boolean`

- [ ] **Step 1: 写失败测试 `tests/majiang/defense-mode.test.ts`**

```ts
import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { isDefenseMode } from '../../src/majiang/strategy/heuristics/defense-mode';
import { pickDiscardIndex } from '../../src/majiang/strategy/heuristics/discard-ranker';

const W = TileType.WAN;
const S = TileType.TIAO;
const P = TileType.TONG;
const F = TileType.FENG;
const J = TileType.JIAN;

let nextId = 1;
function hand(spec: Array<[TileType, number]>): Tile[] {
  return spec.map(([type, value]) => new Tile(type, value, nextId++));
}

/** 14 张散牌：向听 6（十三幺路线）；东是唯一现物 */
function scatteredHand(): Tile[] {
  return hand([
    [W, 1], [W, 4], [W, 7], [S, 2], [S, 5], [S, 8], [P, 3],
    [P, 6], [P, 9], [F, 1], [F, 2], [F, 3], [F, 4], [J, 1],
  ]);
}

describe('defense-mode · 开关条件', () => {
  const on = { tilesLeft: 24, opponentMeldCounts: [2, 0, 0], ownShanten: 2 };

  it('三条同时满足（含边界值）→ true', () => {
    expect(isDefenseMode(on)).to.equal(true);
  });

  it('牌墙还多 → false', () => {
    expect(isDefenseMode({ ...on, tilesLeft: 25 })).to.equal(false);
  });

  it('对手副露都不足两组 → false', () => {
    expect(isDefenseMode({ ...on, opponentMeldCounts: [1, 1, 1] })).to.equal(false);
  });

  it('自己一向听 → false（接近听牌继续进攻）', () => {
    expect(isDefenseMode({ ...on, ownShanten: 1 })).to.equal(false);
  });
});

describe('discard-ranker · 危险模式排序', () => {
  it('defense=true 时现物优先，即使打出后向听变差', () => {
    const handTiles = scatteredHand();
    const visibleDiscards = [new Tile(F, 1, nextId++)];
    const idx = pickDiscardIndex({ handTiles, revealedSets: [], visibleDiscards, defense: true });
    expect(handTiles[idx].type).to.equal(F);
    expect(handTiles[idx].value).to.equal(1);
  });

  it('defense 未开 / 为 false 时排序不变：不打会拆十三幺的东', () => {
    const handTiles = scatteredHand();
    const visibleDiscards = [new Tile(F, 1, nextId++)];
    const base = pickDiscardIndex({ handTiles, revealedSets: [], visibleDiscards });
    const off = pickDiscardIndex({ handTiles, revealedSets: [], visibleDiscards, defense: false });
    expect(off).to.equal(base);
    expect(handTiles[base].type === F && handTiles[base].value === 1).to.equal(false);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/defense-mode.test.ts --timeout 10000`
Expected: FAIL — `Cannot find module '../../src/majiang/strategy/heuristics/defense-mode'`

- [ ] **Step 3: 新建 `src/majiang/strategy/heuristics/defense-mode.ts`**

```ts
export interface DefenseModeInput {
  /** 牌墙剩余张数 */
  tilesLeft: number;
  /** 各对手副露组数（revealedSets.length） */
  opponentMeldCounts: number[];
  /** 自己出牌前（含刚摸的牌）的向听，已认本局鬼 */
  ownShanten: number;
}

/**
 * 后期防守开关：牌墙将尽 + 有对手已鸣两组 + 自己离听牌还远。
 * ponytail: 只看副露数与牌墙，不读对手弃牌节奏；升级路径为按对手弃牌推断听牌概率。
 */
export function isDefenseMode({ tilesLeft, opponentMeldCounts, ownShanten }: DefenseModeInput): boolean {
  return tilesLeft <= 24 && opponentMeldCounts.some((n) => n >= 2) && ownShanten >= 2;
}
```

- [ ] **Step 4: `discard-ranker.ts` 加 `defense` 分支**

第 11-12 行（`ghost?` 字段）之后追加字段：

```ts
  /** 后期防守：true 时危险度排第一（见 defense-mode.ts） */
  defense?: boolean;
```

排序（原第 113-119 行）的第一行之前插入一行，其余不动：

```ts
  scores.sort((a, b) => {
    if (ctx.defense && a.danger !== b.danger) return a.danger - b.danger;
    if (a.shantenAfter !== b.shantenAfter) return a.shantenAfter - b.shantenAfter;
    if (a.ukeire !== b.ukeire) return b.ukeire - a.ukeire;
    if (a.danger !== b.danger) return a.danger - b.danger;
    if (a.legacyValue !== b.legacyValue) return a.legacyValue - b.legacyValue;
    return a.index - b.index;
  });
```

- [ ] **Step 5: 运行确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/defense-mode.test.ts tests/majiang/discard-ranker.test.ts --timeout 20000`
Expected: 全部 PASS

- [ ] **Step 6: Commit（用户要求提交后再执行）**

```bash
git add src/majiang/strategy/heuristics/defense-mode.ts \
  src/majiang/strategy/heuristics/discard-ranker.ts tests/majiang/defense-mode.test.ts
git commit -m "$(cat <<'EOF'
feat(majiang): 新增后期危险模式判定，危险模式下出牌安全度优先

EOF
)"
```

---

