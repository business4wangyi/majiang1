### Task 3: 托管环 · 代胡 / 代过 / 保听代出

**Files:**
- Modify: `src/majiang/session/game-session.ts`
- Test: `tests/majiang/auto-host.test.ts`

**Interfaces:**
- Consumes: `advanceAiUntilHumanOrEnd`；`applyHumanTsumoHu` / `applyHumanResponse` / `applyHumanDiscard`；`pickDiscardIndex` from `../strategy/heuristics`
- Produces:
  - `runAutoHostLoop(): Promise<void>`
  - `tryAutoHostOneStep(): Promise<boolean>`（执行了一步返回 true）
  - 开托管成功后立刻 `await this.runAutoHostLoop()`
  - 人类手动 `applyAction`（discard/hu/pass/…）成功后的 AI 续走，改为走「AI + 托管」联合推进（见下）

**环语义（与规格 §4–5 一致）：**

```mermaid
flowchart TB
  Enter["进入托管环"] --> Ai["advanceAiUntilHumanOrEnd"]
  Ai --> Check{"状态"}
  Check -->|"ENDED"| Stop["停"]
  Check -->|"非托管"| Stop
  Check -->|"托管且人类决策点"| Step["tryAutoHostOneStep"]
  Step -->|"能胡"| Hu["自动胡"]
  Step -->|"响应窗不能胡"| Pass["自动过"]
  Step -->|"出牌"| Discard["pickDiscardIndex 后 discard"]
  Hu --> Stop
  Pass --> Ai
  Discard --> Ai
```

- [ ] **Step 1: 写失败测试（开后立刻自动胡）**

```typescript
  it('tsumo-ready：开托管后无需人手 hu，对局进入 ended', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-auto-tsumo',
      fixture: 'tsumo-ready',
    });
    session.start();
    const snap = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(snap.autoHost).to.equal(true);
    expect(snap.phase).to.equal('ended');
    expect(session.getState()).to.equal(GameState.ENDED);
  });

  it('hu-ready：开托管后响应窗自动荣和至 ended', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-auto-ron',
      fixture: 'hu-ready',
    });
    session.start();
    const snap = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(snap.phase).to.equal('ended');
    expect(session.getState()).to.equal(GameState.ENDED);
  });
```

- [ ] **Step 2: 跑测确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/auto-host.test.ts --grep "开托管后" -v`  
Expected: FAIL（开了但未终局）

- [ ] **Step 3: 实现托管环**

在文件顶部增加 import：

```typescript
import { pickDiscardIndex } from '../strategy/heuristics';
```

实现：

```typescript
  private async runAutoHostLoop(): Promise<void> {
    let guard = 0;
    while (this.autoHost && this.game.state !== GameState.ENDED) {
      guard += 1;
      if (guard > 500) {
        throw new Error('GameSession: auto-host loop exceeded guard');
      }
      await this.advanceAiUntilHumanOrEnd();
      if (this.game.state === GameState.ENDED || !this.autoHost) return;
      const stepped = await this.tryAutoHostOneStep();
      if (!stepped) return;
    }
  }

  private async tryAutoHostOneStep(): Promise<boolean> {
    if (!this.autoHost || this.game.state === GameState.ENDED) return false;

    const snap = this.getTableSnapshot();
    const has = (id: string) => snap.availableActions.some((a) => a.id === id && a.available);

    if (this.game.state === GameState.WAITING_ACTION) {
      if (has('hu')) {
        await this.applyHumanResponse({ id: 'hu' });
        return true;
      }
      if (has('pass')) {
        await this.applyHumanResponse({ id: 'pass' });
        return true;
      }
      return false;
    }

    // player_turn
    if (has('hu')) {
      await this.applyHumanTsumoHu();
      return true;
    }
    if (has('discard')) {
      const human = this.getHumanPlayer();
      const tileIndex = pickDiscardIndex({
        handTiles: human.handTiles,
        revealedSets: human.revealedSets,
        visibleDiscards: this.game
          .getAllPlayers()
          .flatMap((p) => p.discardedTiles || []),
      });
      if (tileIndex < 0) return false;
      await this.applyHumanDiscard(tileIndex);
      return true;
    }
    return false;
  }
```

在 `applyAutoHostMeta(true)` 成功设标志后：

```typescript
      this.autoHost = true;
      await this.runAutoHostLoop();
      return this.getTableSnapshot();
```

把现有人类动作末尾的 `await this.advanceAiUntilHumanOrEnd()` 改为在托管开启时也能续环。最小改法：新增包装并替换调用点：

```typescript
  private async advanceAfterHumanAction(): Promise<void> {
    if (this.autoHost) {
      await this.runAutoHostLoop();
    } else {
      await this.advanceAiUntilHumanOrEnd();
    }
  }
```

将 `applyHumanDiscard` / `applyHumanResponse`（pass 分支等）里对 `advanceAiUntilHumanOrEnd` 的调用改为 `advanceAfterHumanAction`。  
**注意：** `tryAutoHostOneStep` 内部已调用 `applyHumanDiscard` / `applyHumanResponse`，后者若再进 `runAutoHostLoop` 会重入——须避免：

- 方案 A（推荐）：`applyHumanDiscard` / response 成功后只调用 `advanceAiUntilHumanOrEnd`；**仅** `runAutoHostLoop` 负责「AI → 托管一步 → AI」循环。托管一步内部调用的 discard/response **不要**再调 `runAutoHostLoop`。
- 因此：`tryAutoHostOneStep` 调用的 private apply* 保持现有「末尾 advanceAiUntilHumanOrEnd」即可；`runAutoHostLoop` 在一步返回后再 while。

核对 `applyHumanDiscard`：末尾已有 `advanceAiUntilHumanOrEnd`。则 `runAutoHostLoop` 应为：

```typescript
  private async runAutoHostLoop(): Promise<void> {
    let guard = 0;
    while (this.autoHost && this.game.state !== GameState.ENDED) {
      guard += 1;
      if (guard > 500) {
        throw new Error('GameSession: auto-host loop exceeded guard');
      }
      // 若已在人类决策点（开托管当下），先别空转 AI
      const atHumanDecision =
        this.game.state === GameState.WAITING_ACTION ||
        (this.game.state === GameState.PLAYING &&
          this.game.getCurrentPlayer()?.type === PlayerType.HUMAN);
      if (!atHumanDecision) {
        await this.advanceAiUntilHumanOrEnd();
        if (this.game.state === GameState.ENDED || !this.autoHost) return;
      }
      const stepped = await this.tryAutoHostOneStep();
      if (!stepped) return;
      // apply* 内部已 advanceAi；下一轮 while 检查是否仍停在人类点
    }
  }
```

若 `applyHumanDiscard` 内部已 `advanceAiUntilHumanOrEnd`，则一步后可能又停在人类点（例如碰后出牌——但托管会自动过，不会碰）或终局。循环继续即可。

**暗杠：** 规格未要求托管中自动杠；`tryAutoHostOneStep` 在 player_turn 优先胡，否则只 discard。若同时可杠可出牌，走 discard（与「跳过吃碰杠」一致）。

- [ ] **Step 4: 跑测确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/auto-host.test.ts --grep "开托管后" -v`  
Expected: PASS

- [ ] **Step 5: Commit（仅当用户要求）**

```bash
git add src/majiang/session/game-session.ts tests/majiang/auto-host.test.ts
git commit -m "$(cat <<'EOF'
feat(majiang): 实现 Session 托管环代胡代出

EOF
)"
```

---

