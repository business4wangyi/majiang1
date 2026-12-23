### Task 3: session 快照字段 `tingWaits` / `discardTingHints` 与 `canEnableAutoHost` 新口径

**Files:**
- Modify: `src/majiang/session/table-snapshot.ts:138-160`（接口）、`:503-505`（返回值）
- Modify: `src/majiang/session/game-session.ts:313-350`（快照出口、`computeCanEnableAutoHost`、报错文案）
- Test: `tests/majiang/ting-waits.test.ts`、`tests/majiang/auto-host.test.ts`

**Interfaces:**
- Consumes: `RuleEngine.getWaitingTiles`（Task 1）；Task 2 夹具
- Produces（`table-snapshot.ts` 导出）：

```ts
export interface TableTingWait { tile: string; remaining: number }
export interface TableDiscardTingHint { tileIndex: number; waits: TableTingWait[] }
// TableSnapshot 新增：tingWaits: TableTingWait[]; discardTingHints: TableDiscardTingHint[];
// BuildTableSnapshotOptions 新增：tingWaits?: TableTingWait[]; discardTingHints?: TableDiscardTingHint[];
```

  `tile` 为 `Tile.toString()`（如 `6筒`、`东风`），与 `selfHand` 同口径；`tileIndex` 为 `selfHand` 下标。

- [ ] **Step 1: 写失败测试（session 快照）**

`tests/majiang/ting-waits.test.ts` 末尾追加：

```ts
describe('Session 快照听口字段', function () {
  this.timeout(60000);
  let logStub: sinon.SinonStub;
  let askStub: sinon.SinonStub;
  beforeEach(() => {
    logStub = sinon.stub(console, 'log');
    askStub = sinon.stub(input, 'askQuestion').resolves('n');
    setAutoPlayMode(false);
  });
  afterEach(() => {
    logStub.restore();
    askStub.restore();
  });

  it('ting-peng-ready：13 张态 tingWaits 有值、discardTingHints 为空、canEnableAutoHost 一致', () => {
    const session = GameSession.create({ mode: 'api', gameId: 'tw-snap-peng', fixture: 'ting-peng-ready' });
    session.start();
    const snap = session.getTableSnapshot();
    expect(snap.tingWaits.map((w) => w.tile)).to.deep.equal(['6筒', '9筒']);
    for (const w of snap.tingWaits) expect(w.remaining).to.be.within(0, 4);
    expect(snap.discardTingHints).to.deep.equal([]);
    expect(snap.canEnableAutoHost).to.equal(snap.tingWaits.length > 0);
  });

  it('ting-discard-ready：14 张出牌态 discardTingHints 非空且索引合法，tingWaits 为空，不可开托管', () => {
    const session = GameSession.create({ mode: 'api', gameId: 'tw-snap-discard', fixture: 'ting-discard-ready' });
    session.start();
    const snap = session.getTableSnapshot();
    expect(snap.tingWaits).to.deep.equal([]);
    expect(snap.canEnableAutoHost).to.equal(false);
    expect(snap.discardTingHints.length).to.be.greaterThan(0);
    for (const h of snap.discardTingHints) {
      expect(h.tileIndex).to.be.within(0, snap.selfHand.length - 1);
      expect(h.waits.length).to.be.greaterThan(0);
    }
    const byTile = Object.fromEntries(
      snap.discardTingHints.map((h) => [snap.selfHand[h.tileIndex], h.waits.map((w) => w.tile)])
    );
    expect(byTile['1筒']).to.deep.equal(['东风']);
    expect(byTile['东风']).to.deep.equal(['1筒']);
  });

  it('剩余张数：手牌+牌河+明副露，被碰那张只计一次，最小为 0', () => {
    const session = GameSession.create({ mode: 'api', gameId: 'tw-remaining' });
    session.start();
    expect(session.game.ghostTile).to.equal(null);
    const players = session.game.getAllPlayers();
    const human = players.find((p) => p.type === PlayerType.HUMAN)!;
    const [other, third] = players.filter((p) => p !== human);
    for (const p of players) {
      p.discardedTiles = [];
      p.revealedSets = [];
    }
    human.handTiles = [
      t(W, 1), t(W, 1), t(W, 1), t(W, 2), t(W, 3), t(W, 4),
      t(W, 5), t(W, 6), t(W, 7), t(S, 5), t(S, 5), t(P, 7), t(P, 8),
    ];
    const claimed = t(P, 6);
    other.discardedTiles.push(t(P, 6), claimed);
    third.revealedSets = [{ type: 'PENG', tiles: [claimed, t(P, 6), t(P, 6)] } as TileSet];
    expect(session.getTableSnapshot().tingWaits).to.deep.equal([
      { tile: '6筒', remaining: 0 },
      { tile: '9筒', remaining: 4 },
    ]);
  });

  it('他家暗杠不计入剩余张数', () => {
    const session = GameSession.create({ mode: 'api', gameId: 'tw-angang' });
    session.start();
    const players = session.game.getAllPlayers();
    const human = players.find((p) => p.type === PlayerType.HUMAN)!;
    const other = players.find((p) => p !== human)!;
    for (const p of players) {
      p.discardedTiles = [];
      p.revealedSets = [];
    }
    human.handTiles = [
      t(W, 1), t(W, 1), t(W, 1), t(W, 2), t(W, 3), t(W, 4),
      t(W, 5), t(W, 6), t(W, 7), t(S, 5), t(S, 5), t(P, 7), t(P, 8),
    ];
    other.revealedSets = [
      { type: 'GANG', source: 'an', tiles: [t(P, 9), t(P, 9), t(P, 9), t(P, 9)] } as TileSet,
    ];
    const nine = session.getTableSnapshot().tingWaits.find((w) => w.tile === '9筒');
    expect(nine?.remaining).to.equal(4);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts`
Expected: FAIL，`snap.tingWaits` 为 `undefined`

- [ ] **Step 3: 快照类型与字段（`table-snapshot.ts`）**

在 `export interface BuildTableSnapshotOptions` 之前加：

```ts
export interface TableTingWait {
  tile: string;
  remaining: number;
}

export interface TableDiscardTingHint {
  /** selfHand 下标 */
  tileIndex: number;
  waits: TableTingWait[];
}
```

`TableSnapshot` 中把

```ts
  /** 向听=0 且未终局时可开（UI 灰显/隐藏依据；禁止 UI 自算向听） */
  canEnableAutoHost: boolean;
```

替换为：

```ts
  /** tingWaits 非空且未终局时可开（UI 灰显依据；禁止 UI 自算向听） */
  canEnableAutoHost: boolean;
  /** 13 张态听口与剩余张数（Session 权威；UI 只读） */
  tingWaits: TableTingWait[];
  /** 14 张出牌态：打出后能听的手牌（Session 权威；UI 只读） */
  discardTingHints: TableDiscardTingHint[];
```

`BuildTableSnapshotOptions` 中 `canEnableAutoHost?: boolean;` 下方加：

```ts
  tingWaits?: TableTingWait[];
  discardTingHints?: TableDiscardTingHint[];
```

`buildTableSnapshotFromGame` 返回对象末尾 `canEnableAutoHost: options.canEnableAutoHost ?? false,` 下方加：

```ts
    tingWaits: options.tingWaits ?? [],
    discardTingHints: options.discardTingHints ?? [],
```

- [ ] **Step 4: Session 计算（`game-session.ts`）**

import 区：`from './table-snapshot'` 的花括号内加 `TableDiscardTingHint,` 与 `TableTingWait,`。

`getTableSnapshot` 的 `defaults` 改为：

```ts
    const ting = this.computeTingInfo();
    const defaults: BuildTableSnapshotOptions = {
      gameId: this.gameId,
      selfSeatId: this.selfSeatId(),
      resultTypeHint: this.handler.getLastWinKind() ?? undefined,
      winPresentation: this.handler.getLastWinPresentation() ?? undefined,
      replay: { timeline: this.replayTimeline },
      autoHost: this.autoHost,
      canEnableAutoHost: this.computeCanEnableAutoHost(),
      tingWaits: ting.tingWaits,
      discardTingHints: ting.discardTingHints,
    };
```

把整个 `computeCanEnableAutoHost` 替换为下面三段（字段 `tingCache` 放在类的其他 private 字段旁）：

```ts
  private tingCache: {
    key: string;
    tingWaits: TableTingWait[];
    discardTingHints: TableDiscardTingHint[];
  } | null = null;

  private computeCanEnableAutoHost(): boolean {
    return this.computeTingInfo().tingWaits.length > 0;
  }

  /** 听口与出牌听提示；只调 core getWaitingTiles，不改胡牌公式。按局面指纹缓存。 */
  private computeTingInfo(): { tingWaits: TableTingWait[]; discardTingHints: TableDiscardTingHint[] } {
    const empty = { tingWaits: [], discardTingHints: [] };
    if (this.game.state === GameState.ENDED) return empty;
    // auto 模式无人类：不算听口（避免 getHumanPlayer 抛错打断快照出口）
    const human = this.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN);
    if (!human) return empty;
    const key = this.fingerprint();
    if (this.tingCache?.key === key) return this.tingCache;

    const ghost = this.game.ghostTile;
    const visible = this.visibleTileCounts(human);
    const toWaits = (p: Player): TableTingWait[] =>
      RuleEngine.getWaitingTiles(p, ghost).map((w) => {
        const tile = w.toString();
        return { tile, remaining: Math.max(0, 4 - (visible.get(tile) ?? 0)) };
      });

    let tingWaits: TableTingWait[] = [];
    const discardTingHints: TableDiscardTingHint[] = [];
    if (!human.needsToDiscard()) {
      tingWaits = toWaits(human);
    } else if (this.game.getCurrentPlayer()?.id === human.id) {
      const indicesByTile = new Map<string, number[]>();
      human.handTiles.forEach((tile, i) => {
        const k = tile.toString();
        indicesByTile.set(k, [...(indicesByTile.get(k) ?? []), i]);
      });
      for (const indices of indicesByTile.values()) {
        const probe = new Player(human.id, 'probe', PlayerType.AI);
        probe.handTiles = human.handTiles.filter((_, i) => i !== indices[0]);
        probe.revealedSets = human.revealedSets;
        const waits = toWaits(probe);
        if (waits.length === 0) continue;
        for (const tileIndex of indices) discardTingHints.push({ tileIndex, waits });
      }
      discardTingHints.sort((a, b) => a.tileIndex - b.tileIndex);
    }
    this.tingCache = { key, tingWaits, discardTingHints };
    return this.tingCache;
  }

  /** 自己手牌 + 四家牌河 + 四家副露（他家暗杠为牌背不计）；被碰/杠的牌仍在出牌者牌河，按 id 去重 */
  private visibleTileCounts(human: Player): Map<string, number> {
    const seenIds = new Set<number>();
    const counts = new Map<string, number>();
    const add = (tile: Tile) => {
      if (seenIds.has(tile.id)) return;
      seenIds.add(tile.id);
      const k = tile.toString();
      counts.set(k, (counts.get(k) ?? 0) + 1);
    };
    human.handTiles.forEach(add);
    for (const p of this.game.getAllPlayers()) {
      (p.discardedTiles || []).forEach(add);
      for (const set of p.revealedSets || []) {
        if (set.source === 'an' && p !== human) continue;
        set.tiles.forEach(add);
      }
    }
    return counts;
  }
```

`applyAutoHostMeta` 中报错文案改为：

```ts
        throw new SessionActionError('auto_host requires ting waits and not ended');
```

- [ ] **Step 5: 跑新测试确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts`
Expected: 全部 PASS

- [ ] **Step 6: 跑托管测试，确认两条 14 张态用例按预期失败**

Run: `npx mocha -r ts-node/register tests/majiang/auto-host.test.ts`
Expected: 恰好这 4 条 FAIL——「tsumo-ready：可开托管…」「已听时可开关」「tsumo-ready：开托管后无需人手 hu」「ting-discard-ready：开托管后无需人手 discard」（`canEnableAutoHost` 期望 true 实为 false，或 `auto_host` 抛 400）。若有其他用例失败，先停下排查，不要改断言。

- [ ] **Step 7: 改写 `auto-host.test.ts` 中依赖 14 张开托管的用例**

`'tsumo-ready：可开托管；未开时能胡不自动终局'` 改为：

```ts
  it('tsumo-ready：14 张态不可开托管（先胡或出牌）；未开时能胡不自动终局', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-no-auto-hu',
      fixture: 'tsumo-ready',
    });
    session.start();
    const before = session.getTableSnapshot();
    expect(before.canEnableAutoHost).to.equal(false);
    expect(before.tingWaits).to.deep.equal([]);
    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(true);
    expect(before.phase).to.equal('player_turn');
    expect(session.getState()).to.not.equal(GameState.ENDED);
  });
```

`'已听时可开关：enabled true → autoHost true；再 false → 关闭'` 的夹具由 `'tsumo-ready'` 改为 `'ting-off-ready'`，并删掉其中两行「Task 2 阶段 / Task 3 已合并」过时注释。

`'tsumo-ready：开托管后无需人手 hu，对局进入 ended'` 改为（托管环自摸覆盖保留，入口校验绕过）：

```ts
  it('托管环：14 张能自摸时代胡至 ended（直驱环，入口已不允许 14 张开托管）', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-auto-tsumo',
      fixture: 'tsumo-ready',
    });
    session.start();
    const s = session as unknown as { autoHost: boolean; runAutoHostLoop(): Promise<void> };
    s.autoHost = true;
    await s.runAutoHostLoop();
    expect(session.getState()).to.equal(GameState.ENDED);
  });
```

`'ting-discard-ready：开托管后无需人手 discard，推进至 ended（流局或胡）'` 改为：

```ts
  it('ting-discard-ready：14 张态不可开托管；直驱托管环可代打至 ended', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-ting-discard',
      fixture: 'ting-discard-ready',
    });
    session.start();
    const before = session.getTableSnapshot();
    expect(before.canEnableAutoHost).to.equal(false);
    expect(before.discardTingHints.length).to.be.greaterThan(0);
    expect(before.availableActions.some((a) => a.id === 'discard' && a.available)).to.equal(true);
    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(false);

    const s = session as unknown as { autoHost: boolean; runAutoHostLoop(): Promise<void> };
    s.autoHost = true;
    await s.runAutoHostLoop();
    expect(session.getState()).to.equal(GameState.ENDED);
  });
```

`'向听不为 0 时 enabled:true → SessionActionError 400…'` 标题改为 `'不听时 enabled:true → SessionActionError 400，autoHost 仍为 false'`（断言不变）。

- [ ] **Step 8: 跑 session 相关全集**

Run: `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts tests/majiang/auto-host.test.ts tests/majiang/rob-kong-session.test.ts`
Expected: 全部 PASS

- [ ] **Step 9: Commit（须用户授权）**

```bash
git add src/majiang/session/table-snapshot.ts src/majiang/session/game-session.ts tests/majiang/ting-waits.test.ts tests/majiang/auto-host.test.ts
git commit -m "feat(majiang): 快照下发听口 tingWaits 与出牌听提示 discardTingHints，可开托管改为听口非空"
git push
```

---

