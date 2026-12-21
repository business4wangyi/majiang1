### Task 2: 元动作 `auto_host` 开/关（尚无托管环）

**Files:**
- Modify: `src/majiang/session/game-session.ts`
- Test: `tests/majiang/auto-host.test.ts`

**Interfaces:**
- Consumes: Task 1 字段；`SessionActionError`；现有夹具 `tsumo-ready` / `discard-ready`
- Produces:
  - `SessionActionInput.enabled?: boolean`
  - `applyAction({ id: 'auto_host', enabled })`：元动作分支，不查 `availableActions`
  - 开：仅 `computeCanEnableAutoHost()` 为真；否则 400，状态不变
  - 关：仅当前 `autoHost===true` 时可关；关后 `autoHost=false`
  - 本任务开成功后**先不**跑环（Task 3 接上）；但开闭须立刻反映到快照

- [ ] **Step 1: 写失败测试（开闭与非法开）**

追加到 `auto-host.test.ts`：

```typescript
  it('tsumo-ready：可开托管；未开时能胡不自动终局', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-no-auto-hu',
      fixture: 'tsumo-ready',
    });
    session.start();
    const before = session.getTableSnapshot();
    expect(before.canEnableAutoHost).to.equal(true);
    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(true);
    expect(before.phase).to.equal('player_turn');
    expect(session.getState()).to.not.equal(GameState.ENDED);
  });

  it('向听不为 0 时 enabled:true → SessionActionError 400，autoHost 仍为 false', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-reject',
      fixture: 'discard-ready',
    });
    session.start();
    const human = session.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN)!;
    // discard-ready 手牌随机，多数非听；若偶发听牌则本用例改用强制改手牌
    if (RuleEngine.calculateShanten(human) === 0) {
      human.handTiles = human.handTiles.slice(0, 14);
      // 打散成明显非听：保留前 14 张已足够随机；若仍为 0，换成全一万不成牌型
      const { Tile, TileType } = await import('../../src/majiang/core/tile');
      human.handTiles = Array.from({ length: 14 }, (_, i) => new Tile(TileType.WAN, 1, 8000 + i));
    }
    expect(RuleEngine.calculateShanten(human)).to.not.equal(0);
    expect(session.getTableSnapshot().canEnableAutoHost).to.equal(false);

    const fp = session.fingerprint();
    let err: unknown;
    try {
      await session.applyAction({ id: 'auto_host', enabled: true });
    } catch (e) {
      err = e;
    }
    expect(err).to.be.instanceOf(SessionActionError);
    expect((err as SessionActionError).statusCode).to.equal(400);
    expect(session.getTableSnapshot().autoHost).to.equal(false);
    expect(session.fingerprint()).to.equal(fp);
  });

  it('已听时可开关：enabled true → autoHost true；再 false → 关闭', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-toggle',
      fixture: 'tsumo-ready',
    });
    session.start();
    expect(session.getTableSnapshot().canEnableAutoHost).to.equal(true);

    // Task 2 阶段：开托管只改标志（Task 3 前环未接，不会自动胡）
    // 若 Task 3 已合并，本用例改为「开后立刻终局」见 Task 3/4
    const on = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(on.autoHost).to.equal(true);

    // 若环已接通且已终局，关托管应 400 或不可关——Task 4 用未终局夹具覆盖「可关」
    if (session.getState() !== GameState.ENDED) {
      const off = await session.applyAction({ id: 'auto_host', enabled: false });
      expect(off.autoHost).to.equal(false);
    }
  });
```

> 实现提示：`discard-ready` 偶发听牌时，上例用 14 张一万强制非听，避免 flaky。

- [ ] **Step 2: 跑测确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/auto-host.test.ts --grep "向听不为|已听时可开关|未开时能胡" -v`  
Expected: FAIL（`auto_host` 尚不支持）

- [ ] **Step 3: 实现元动作分支**

扩展接口：

```typescript
export interface SessionActionInput {
  id: string;
  tileIndex?: number;
  chiCombinationIndex?: number;
  /** 仅 id='auto_host'：开/关 */
  enabled?: boolean;
}
```

在 `applyAction` 开头、校验 `availableActions` **之前**插入：

```typescript
    if (action.id === 'auto_host') {
      return this.applyAutoHostMeta(action.enabled);
    }
```

新增私有方法（Task 2 只改标志，末尾预留环调用点）：

```typescript
  private async applyAutoHostMeta(enabled: unknown): Promise<TableSnapshot> {
    if (typeof enabled !== 'boolean') {
      throw new SessionActionError('auto_host.enabled must be boolean');
    }
    if (enabled) {
      if (!this.computeCanEnableAutoHost()) {
        throw new SessionActionError('auto_host requires shanten 0 and not ended');
      }
      this.autoHost = true;
      // Task 3：await this.runAutoHostLoop();
      return this.getTableSnapshot();
    }
    if (!this.autoHost) {
      throw new SessionActionError('auto_host already off');
    }
    this.autoHost = false;
    return this.getTableSnapshot();
  }
```

注意：关托管时 fingerprint 可能不变（只改 Session 标志）。现有 `applyAction` 末尾有「无状态变化则 400」——元动作须在分支内 `return`，**不要**落到那段 fingerprint 检查；或对 `auto_host` 豁免 fingerprint 断言。

- [ ] **Step 4: 跑测确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/auto-host.test.ts -v`  
Expected: Task 1–2 相关 PASS（环相关用例若已写可先 `.skip` 到 Task 3）

- [ ] **Step 5: Commit（仅当用户要求）**

```bash
git add src/majiang/session/game-session.ts tests/majiang/auto-host.test.ts
git commit -m "$(cat <<'EOF'
feat(majiang): 受理 auto_host 元动作开闭

EOF
)"
```

---

