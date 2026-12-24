### Task 5: AIPlayer.setTableInfo + 流程取桌面信息

**Files:**
- Modify: `src/majiang/ui/game-event-handler.ts`（第 69-71 行 `getGhostTile` 之后新增公开方法）
- Modify: `src/majiang/strategy/agents/ai-player.ts`（import 区；第 25-35 行字段与 setter；第 169 行 `handleDiscard`；第 308-311 行 P1 分支）
- Modify: `tests/majiang/defense-mode.test.ts`（追加测例）

**Interfaces:**
- Consumes: Task 4 的 `isDefenseMode`、`DiscardRankContext.defense`；`RuleEngine.calculateShanten(player: Player, ghost?: GhostIdentity | null): number`；`Game.getRemainingTiles(): number`
- Produces:
  - `GameEventHandler.collectTableInfo(self: Player): { tilesLeft: number; opponentMeldCounts: number[] }`
  - `AIPlayer.setTableInfo(info: { tilesLeft: number; opponentMeldCounts: number[] }): void`

- [ ] **Step 1: 在 `tests/majiang/defense-mode.test.ts` 追加失败测试**

文件顶部 import 区追加：

```ts
import { AIPlayer } from '../../src/majiang/strategy/agents/ai-player';
```

文件末尾追加：

```ts
describe('AIPlayer · 后期防守接入', () => {
  const late = { tilesLeft: 20, opponentMeldCounts: [2, 0, 0] };

  it('P1 危险模式下打现物东', () => {
    const ai = new AIPlayer('P1', 'p1');
    ai.handTiles = scatteredHand();
    ai.setVisibleDiscards([new Tile(F, 1, nextId++)]);
    ai.setTableInfo(late);
    const idx = ai.getAIMove();
    expect(ai.handTiles[idx].type).to.equal(F);
    expect(ai.handTiles[idx].value).to.equal(1);
  });

  it('P1 未设置桌面信息时退化为原排序（不打东）', () => {
    const ai = new AIPlayer('P1', 'p1');
    ai.handTiles = scatteredHand();
    ai.setVisibleDiscards([new Tile(F, 1, nextId++)]);
    const idx = ai.getAIMove();
    expect(ai.handTiles[idx].type === F && ai.handTiles[idx].value === 1).to.equal(false);
  });

  it('P1 牌墙还多时不进危险模式（不打东）', () => {
    const ai = new AIPlayer('P1', 'p1');
    ai.handTiles = scatteredHand();
    ai.setVisibleDiscards([new Tile(F, 1, nextId++)]);
    ai.setTableInfo({ ...late, tilesLeft: 60 });
    const idx = ai.getAIMove();
    expect(ai.handTiles[idx].type === F && ai.handTiles[idx].value === 1).to.equal(false);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/defense-mode.test.ts --timeout 10000`
Expected: FAIL — ts-node 报 `Property 'setTableInfo' does not exist on type 'AIPlayer'`

- [ ] **Step 3: `game-event-handler.ts` 新增窄 API**

第 69-71 行 `getGhostTile` 之后追加：

```ts
  /** 牌墙剩余张数与各对手副露组数，供 AI 判定后期防守；窄 API，不暴露整局 Game */
  public collectTableInfo(self: Player): { tilesLeft: number; opponentMeldCounts: number[] } {
    return {
      tilesLeft: this.game.getRemainingTiles(),
      opponentMeldCounts: this.game
        .getAllPlayers()
        .filter((p) => p.id !== self.id)
        .map((p) => p.revealedSets?.length ?? 0),
    };
  }
```

- [ ] **Step 4: `ai-player.ts` 接入**

import 区追加：

```ts
import { RuleEngine } from '../../core/rule-engine';
import { isDefenseMode } from '../heuristics/defense-mode';
```

第 27 行 `private ghostTile ...` 之后追加字段：

```ts
  private tableInfo: { tilesLeft: number; opponentMeldCounts: number[] } | null = null;
```

第 33-35 行 `setGhostTile` 之后追加：

```ts
  public setTableInfo(info: { tilesLeft: number; opponentMeldCounts: number[] }): void {
    this.tableInfo = { tilesLeft: info.tilesLeft, opponentMeldCounts: [...info.opponentMeldCounts] };
  }
```

`handleDiscard` 第 169 行 `this.setVisibleDiscards(...)` 之后追加：

```ts
    this.setTableInfo(gameEventHandler.collectTableInfo(this));
```

`getAIMove` P1 分支（原第 308-311 行 `const index = pickDiscardIndex(ctx, ...)`）替换为：

```ts
      const defense = this.tableInfo !== null && isDefenseMode({
        ...this.tableInfo,
        ownShanten: RuleEngine.calculateShanten(this, this.ghostTile),
      });
      const index = pickDiscardIndex(
        { ...ctx, defense },
        (i, tile) => this.evaluateTileValue(tile, i)
      );
```

legacy / P2 分支与 `pickFallbackDiscardIndex` 不传 `defense`。

- [ ] **Step 5: 运行确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/defense-mode.test.ts tests/majiang/discard-ranker.test.ts tests/majiang/ai-player-p2.test.ts tests/majiang/ting-ghost-and-discard-guard.test.ts tests/majiang/p1-call-flow.test.ts --timeout 30000`
Expected: 全部 PASS

- [ ] **Step 6: Commit（用户要求提交后再执行）**

```bash
git add src/majiang/ui/game-event-handler.ts src/majiang/strategy/agents/ai-player.ts \
  tests/majiang/defense-mode.test.ts
git commit -m "$(cat <<'EOF'
feat(majiang): P1 出牌时按牌墙与对手副露判定后期防守

EOF
)"
```

---

