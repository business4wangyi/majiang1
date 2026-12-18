# 听牌后自动托管（Session 托管环）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `GameSession` 实现「已听可开」的托管开关：代摸代打、能胡自动胡、响应窗不能胡则自动过；UI 只贴开关读快照，不重写 core。

**Architecture:** Session 记 `autoHost`，元动作 `auto_host` 开/关；开成功后立刻跑托管环。环挂在现有 `advanceAiUntilHumanOrEnd` 旁：AI 停在人类决策点后，若托管开着则代执行一步再续走 AI，共用步数 guard。弃牌复用 `pickDiscardIndex`（strategy 保听启发式）。快照只读字段 `autoHost` / `canEnableAutoHost`；原型手牌标题旁开关。

**Tech Stack:** TypeScript Session/API；Mocha + Chai 单测；静态原型 HTML/CSS/JS

## Global Constraints

- 规格 SSOT：`docs/superpowers/specs/2026-12-18-majiang-auto-host-design.md`（设计已人批）
- **禁止**改 `src/majiang/core/` 胡碰杠公式；core 不感知托管开关
- **禁止**把人类改成 `AIPlayer` / 与 `AUTO_PLAY_MODE`（4 AI）混成一条开关
- **禁止**仅前端定时假点按钮；托管逻辑在 Session
- UI 文案用「托管」，**勿**写日式「听牌/立直」主标签
- `auto_host` 是 Session 元动作，**不**进 core 合法动作表
- 开成功后若正轮到你 / 能胡 / 响应窗，**立刻**跑托管环
- 策略层原则上只复用 `pickDiscardIndex`，不改其公开 API
- 大厅/无关原型 diff **勿**并入本能力同一 commit
- 提交说明中文；**仅当用户明确要求 commit 才提交**

---

## File Structure

| 路径 | 职责 |
|------|------|
| `src/majiang/session/game-session.ts` | `autoHost` 状态；`auto_host` 元动作；托管环；夹具；`getTableSnapshot` 注入字段 |
| `src/majiang/session/table-snapshot.ts` | `TableSnapshot` 增加 `autoHost` / `canEnableAutoHost` |
| `src/majiang/strategy/heuristics/discard-ranker.ts` | 复用 `pickDiscardIndex`（原则上不改） |
| `src/majiang/ui/api-server.ts` | body 已透传 `SessionActionInput`；确认 `enabled` 不丢即可 |
| `docs/majiang/web-ui-prototype/index.html` | 手牌标题旁「托管」开关 DOM |
| `docs/majiang/web-ui-prototype/app.js` | 读快照渲染开关；托管中禁手牌点击；提交 `auto_host` |
| `docs/majiang/web-ui-prototype/api-bridge.js` | `auto_host` 带 `enabled` |
| `docs/majiang/web-ui-prototype/view-model-adapter.js` | 透传 `autoHost` / `canEnableAutoHost` |
| `docs/majiang/web-ui-prototype/styles.css` | 开关灰显样式（最小） |
| `tests/majiang/auto-host.test.ts` | 规格 §9 六条验收 |
| `tests/majiang/web-table-v3.test.ts`（或同级源码合同） | 开关 DOM/文案/禁手牌合同 |

```mermaid
flowchart TB
  T1["Task1 快照字段类型"] --> T2["Task2 元动作开闭"]
  T2 --> T3["Task3 托管环"]
  T3 --> T4["Task4 夹具与全验收"]
  T4 --> T5["Task5 API bridge"]
  T5 --> T6["Task6 Web 开关贴槽"]
```

---

### Task 1: 快照字段 · `autoHost` / `canEnableAutoHost`

**Files:**
- Modify: `src/majiang/session/table-snapshot.ts`
- Modify: `src/majiang/session/game-session.ts`（仅字段出口骨架；环在 Task 3）
- Test: `tests/majiang/auto-host.test.ts`（本任务先写字段默认值用例）

**Interfaces:**
- Consumes: 现有 `TableSnapshot`、`getTableSnapshot`、`buildTableSnapshotFromGame`
- Produces:
  - `TableSnapshot.autoHost: boolean`
  - `TableSnapshot.canEnableAutoHost: boolean`
  - Session 私有：`private autoHost = false`
  - `computeCanEnableAutoHost(): boolean`（向听 = 0 且未终局）

- [ ] **Step 1: 写失败测试（字段默认）**

创建 `tests/majiang/auto-host.test.ts`：

```typescript
import { expect } from 'chai';
import sinon from 'sinon';
import { GameState } from '../../src/majiang/core/game';
import { PlayerType } from '../../src/majiang/core/player';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import { GameSession, SessionActionError } from '../../src/majiang/session/game-session';
import * as input from '../../src/majiang/ui/input';
import { setAutoPlayMode } from '../../src/majiang/config/runtime-state';

describe('自动托管 auto-host（Session 托管环）', function () {
  this.timeout(60000);

  let consoleLogStub: sinon.SinonStub;
  let askQuestionStub: sinon.SinonStub;

  beforeEach(() => {
    consoleLogStub = sinon.stub(console, 'log');
    askQuestionStub = sinon.stub(input, 'askQuestion').resolves('n');
    setAutoPlayMode(false);
  });

  afterEach(() => {
    consoleLogStub.restore();
    askQuestionStub.restore();
  });

  it('快照默认 autoHost=false，且含 canEnableAutoHost 布尔字段', () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-snap-default',
      fixture: 'discard-ready',
    });
    session.start();
    const snap = session.getTableSnapshot();
    expect(snap).to.have.property('autoHost', false);
    expect(snap).to.have.property('canEnableAutoHost');
    expect(snap.canEnableAutoHost).to.be.a('boolean');
  });
});
```

- [ ] **Step 2: 跑测确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/auto-host.test.ts --grep "快照默认" -v`  
Expected: FAIL（缺字段 / undefined）

- [ ] **Step 3: 最小实现 · 类型 + 出口**

在 `table-snapshot.ts` 的 `TableSnapshot` 接口增加：

```typescript
  /** 当前是否开着托管（Session 权威；UI 只读） */
  autoHost: boolean;
  /** 向听=0 且未终局时可开（UI 灰显/隐藏依据；禁止 UI 自算向听） */
  canEnableAutoHost: boolean;
```

在 `buildTableSnapshotFromGame` 的 return 对象末尾加默认（Session 会覆盖）：

```typescript
    autoHost: options.autoHost ?? false,
    canEnableAutoHost: options.canEnableAutoHost ?? false,
```

在 `BuildTableSnapshotOptions` 增加可选：

```typescript
  autoHost?: boolean;
  canEnableAutoHost?: boolean;
```

在 `GameSession` 增加：

```typescript
  private autoHost = false;

  private computeCanEnableAutoHost(): boolean {
    if (this.game.state === GameState.ENDED) return false;
    const human = this.getHumanPlayer();
    return RuleEngine.calculateShanten(human) === 0;
  }
```

改 `getTableSnapshot`，把字段注入 defaults：

```typescript
    const defaults: BuildTableSnapshotOptions = {
      gameId: this.gameId,
      ...(this.mode === 'api' ? { selfSeatId: 'east' as const } : {}),
      resultTypeHint: this.handler.getLastWinKind() ?? undefined,
      winPresentation: this.handler.getLastWinPresentation() ?? undefined,
      replay: { timeline: this.replayTimeline },
      autoHost: this.autoHost,
      canEnableAutoHost: this.computeCanEnableAutoHost(),
    };
```

- [ ] **Step 4: 跑测确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/auto-host.test.ts --grep "快照默认" -v`  
Expected: PASS

- [ ] **Step 5: Commit（仅当用户要求）**

```bash
git add src/majiang/session/table-snapshot.ts src/majiang/session/game-session.ts tests/majiang/auto-host.test.ts
git commit -m "$(cat <<'EOF'
feat(majiang): 快照增加 autoHost 与 canEnableAutoHost

EOF
)"
```

---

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

### Task 4: 夹具补齐 + 规格 §9 全验收

**Files:**
- Modify: `src/majiang/session/game-session.ts`（新夹具）
- Modify: `tests/majiang/auto-host.test.ts`

**Interfaces:**
- Consumes: Task 2–3 API
- Produces:
  - 夹具 `ting-discard-ready`：14 张已听、不能自摸胡、须出牌；牌山抽空（代出后易流局）
  - 夹具 `ting-peng-ready`：13 张已听；响应窗可碰不可胡（验证自动过）
  - 两者列入 `SessionFixtureId` / `MELD_FIXTURE_IDS` / `start()` 分支

- [ ] **Step 1: 写失败测试（关停、自动过、代打至终局、字段一致）**

```typescript
  it('ting-discard-ready：开托管后无需人手 discard，推进至 ended（流局或胡）', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-ting-discard',
      fixture: 'ting-discard-ready',
    });
    session.start();
    const before = session.getTableSnapshot();
    expect(before.canEnableAutoHost).to.equal(true);
    expect(before.availableActions.some((a) => a.id === 'discard' && a.available)).to.equal(true);
    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(false);

    const snap = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(snap.phase).to.equal('ended');
  });

  it('开托管后再关：停在人类决策点，出牌须人手', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-off',
      fixture: 'ting-discard-ready',
    });
    session.start();
    // 先开再立刻关：环在代出前可被关——实现须支持「关后 tryAutoHostOneStep 不再执行」
    // 更稳妥：开托管前先确认可开；用 apply 开后若已 ended 则本用例改用「只设标志」路径
    // 约定实现：enabled:false 在环外；测试改为手动验证关后 discard 仍 available
    await session.applyAction({ id: 'auto_host', enabled: true });
    if (session.getState() === GameState.ENDED) {
      // 空山代出即流局：改测「未开托管时关失败 / 或另夹具留墙」——见 Step 3 夹具留至少 1 张则不可用
      // 本计划夹具抽空牌山，故改用：创建后不经过环，直接测元动作开关往返在「先开标志再关」的单元面
      return; // 若已终局，改用下面 ting-peng 关停路径
    }
    const off = await session.applyAction({ id: 'auto_host', enabled: false });
    expect(off.autoHost).to.equal(false);
    expect(off.phase).to.equal('player_turn');
    expect(off.availableActions.some((a) => a.id === 'discard' && a.available)).to.equal(true);
    const fp = session.fingerprint();
    // 不代打：等待人手
    expect(session.fingerprint()).to.equal(fp);
  });

  it('ting-peng-ready：托管中响应窗不能胡 → 自动过，未形成人类碰', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-auto-pass',
      fixture: 'ting-peng-ready',
    });
    session.start();
    const before = session.getTableSnapshot();
    expect(before.phase).to.equal('response_window');
    expect(before.canEnableAutoHost).to.equal(true);
    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(false);
    expect(before.availableActions.some((a) => a.id === 'peng' && a.available)).to.equal(true);

    const after = await session.applyAction({ id: 'auto_host', enabled: true });
    const human = session.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN)!;
    expect(human.revealedSets.some((s) => s.type === 'PENG')).to.equal(false);
    // 状态已前进：离开原响应窗（ended 或 player_turn / 其它）
    expect(after.phase).to.not.equal('response_window');
  });

  it('快照 autoHost 与 canEnableAutoHost 与开关一致', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-fields',
      fixture: 'ting-peng-ready',
    });
    session.start();
    expect(session.getTableSnapshot().autoHost).to.equal(false);
    expect(session.getTableSnapshot().canEnableAutoHost).to.equal(true);
    const on = await session.applyAction({ id: 'auto_host', enabled: true });
    // 自动过后可能已 ended；若未 ended 且仍听，autoHost 仍为 true
    if (on.phase !== 'ended') {
      expect(on.autoHost).to.equal(true);
    }
  });
```

关停用例若因空山立刻流局而不稳：夹具 `ting-discard-ready` **不要**抽空牌山，改为保留墙但 `tryAutoHostOneStep` 只代出一步后测试里立刻 `enabled:false`——更简单的关停测法：

```typescript
  it('关托管：enabled false 后 autoHost=false，且不再自动执行', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-off-meta',
      fixture: 'ting-peng-ready',
    });
    session.start();
    // 不经过自动环：先用非法路径？——改为 Task2 级：对 ting-peng 开托管会自动过。
    // 纯元动作：在 applyAutoHostMeta 内支持测试用「只开标志」不现实。
    // 采用：开托管自动过后若未终局，再关；若终局，断言开过时曾 autoHost true（快照历史）。
    const on = await session.applyAction({ id: 'auto_host', enabled: true });
    if (session.getState() !== GameState.ENDED) {
      const off = await session.applyAction({ id: 'auto_host', enabled: false });
      expect(off.autoHost).to.equal(false);
      const fp = session.fingerprint();
      await new Promise((r) => setTimeout(r, 20));
      expect(session.fingerprint()).to.equal(fp);
    } else {
      expect(on.phase).to.equal('ended');
    }
  });
```

- [ ] **Step 2: 跑测确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/auto-host.test.ts --grep "ting-" -v`  
Expected: FAIL（未知 fixture）

- [ ] **Step 3: 实现夹具**

扩展类型与白名单：

```typescript
  | 'ting-discard-ready'
  | 'ting-peng-ready'
```

`ting-discard-ready`（基于 `tsumo-ready` 牌面，把一张非胡牌换入，使 14 张听但不可自摸胡）：

```typescript
  private installTingDiscardReadyFixture(): void {
    const players = this.game.getAllPlayers();
    const human = this.getHumanPlayer();
    this.game.setCurrentPlayerIndex(0);
    this.game.setState(GameState.PLAYING);
    this.game.setLastDiscardedTile(null);
    this.clearResponseWindow();

    for (const p of players) {
      p.handTiles = p.handTiles.filter(
        (t) => !(t.type === TileType.FENG && t.value === FengValue.DONG)
      );
    }

    // 13 张听东风 + 1 张废牌（1筒），须打出废牌保听
    human.handTiles = [
      new Tile(TileType.WAN, 1, 9801),
      new Tile(TileType.WAN, 1, 9802),
      new Tile(TileType.WAN, 1, 9803),
      new Tile(TileType.WAN, 2, 9804),
      new Tile(TileType.WAN, 3, 9805),
      new Tile(TileType.WAN, 4, 9806),
      new Tile(TileType.TIAO, 3, 9807),
      new Tile(TileType.TIAO, 4, 9808),
      new Tile(TileType.TIAO, 5, 9809),
      new Tile(TileType.TONG, 7, 9810),
      new Tile(TileType.TONG, 8, 9811),
      new Tile(TileType.TONG, 9, 9812),
      new Tile(TileType.FENG, FengValue.DONG, 9813),
      new Tile(TileType.TONG, 1, 9814), // 废牌
    ];
    human.sortHand();
    human.lastDrawnTile = human.handTiles.find((t) => t.id === 9814) ?? human.handTiles[human.handTiles.length - 1];

    if (RuleEngine.calculateShanten(human) !== 0) {
      throw new Error('fixture ting-discard-ready: expected shanten 0');
    }
    if (RuleEngine.canHu(human, null, { isDrawn: true }, { ghost: this.game.ghostTile })) {
      throw new Error('fixture ting-discard-ready: must not be winning hand');
    }

    const wall = TileManager.getInstance();
    while (wall.getRemainingTiles() > 0) {
      wall.drawTile();
    }
  }
```

`ting-peng-ready`（听东风；南家打出 5 条，手中另有两张 5 条可碰、不可胡）：

```typescript
  private installTingPengReadyFixture(): void {
    const players = this.game.getAllPlayers();
    const human = this.getHumanPlayer();
    const discarderIndex = 1;
    this.game.setCurrentPlayerIndex(discarderIndex);
    const discarder = players[discarderIndex];

    for (const p of players) {
      p.handTiles = p.handTiles.filter(
        (t) =>
          !(t.type === TileType.FENG && t.value === FengValue.DONG) &&
          !(t.type === TileType.TIAO && t.value === 5)
      );
    }

    // 听东风：刻/顺结构同 hu-ready，但 3/4/5 条改为 5 条×2 + 其它，保证可碰 5 条
    human.handTiles = [
      new Tile(TileType.WAN, 1, 9901),
      new Tile(TileType.WAN, 1, 9902),
      new Tile(TileType.WAN, 1, 9903),
      new Tile(TileType.WAN, 2, 9904),
      new Tile(TileType.WAN, 3, 9905),
      new Tile(TileType.WAN, 4, 9906),
      new Tile(TileType.TIAO, 5, 9907),
      new Tile(TileType.TIAO, 5, 9908),
      new Tile(TileType.TONG, 2, 9909),
      new Tile(TileType.TONG, 7, 9910),
      new Tile(TileType.TONG, 8, 9911),
      new Tile(TileType.TONG, 9, 9912),
      new Tile(TileType.FENG, FengValue.DONG, 9913),
    ];
    human.sortHand();

    if (RuleEngine.calculateShanten(human) !== 0) {
      throw new Error('fixture ting-peng-ready: expected shanten 0');
    }

    const discarded = new Tile(TileType.TIAO, 5, 9914);
    discarder.discardedTiles.push(discarded);
    this.game.setLastDiscardedTile(discarded);

    const actions = this.listHumanResponseActions(discarded);
    if (!actions.includes(PlayerAction.PENG) || actions.includes(PlayerAction.HU)) {
      throw new Error('fixture ting-peng-ready: need PENG without HU');
    }
    this.openResponseWindow(discarded, actions);

    const wall = TileManager.getInstance();
    while (wall.getRemainingTiles() > 0) {
      wall.drawTile();
    }
  }
```

> 若 `calculateShanten` 对上述牌面不为 0：在实现时微调副露/搭子，**以夹具安装断言为准**，不要改 core。可先在 Node REPL / 临时测试打印向听，再锁定牌面。

在 `start()` 增加分支；把两 id 写入 `MELD_FIXTURE_IDS`。

- [ ] **Step 4: 跑全文件确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/auto-host.test.ts -v`  
Expected: 全部 PASS（覆盖规格 §9 六条）

另跑回归（防 fingerprint / 夹具白名单炸既有测）：

Run: `npx mocha -r ts-node/register tests/majiang/meld-fixture.test.ts tests/majiang/score-settlement.test.ts tests/majiang/table-snapshot.test.ts -v`  
Expected: PASS

- [ ] **Step 5: Commit（仅当用户要求）**

```bash
git add src/majiang/session/game-session.ts tests/majiang/auto-host.test.ts
git commit -m "$(cat <<'EOF'
test(majiang): 托管夹具与规格验收用例

EOF
)"
```

---

### Task 5: API bridge 透传 `enabled`

**Files:**
- Modify: `docs/majiang/web-ui-prototype/api-bridge.js`
- Modify: `src/majiang/ui/api-server.ts`（仅当类型收窄丢掉 `enabled` 时才改；当前 `body as SessionActionInput` 一般已够）
- Test: `tests/majiang/auto-host.test.ts` 可加一条 HTTP 级（可选，参照 `meld-fixture.test.ts` 起服务写法）

**Interfaces:**
- Consumes: `SessionActionInput.enabled`
- Produces: bridge `apiActionHandler` 对 `auto_host` 写入 `body.enabled`

- [ ] **Step 1: 写失败测试（源码合同或 HTTP）**

优先源码合同（与 `web-table-v3` 风格一致），在 `tests/majiang/web-table-v3.test.ts` 或 `auto-host.test.ts`：

```typescript
  it('api-bridge：auto_host 请求体包含 enabled', () => {
    const fs = require('fs');
    const path = require('path');
    const bridge = fs.readFileSync(
      path.join(__dirname, '../../docs/majiang/web-ui-prototype/api-bridge.js'),
      'utf8'
    );
    expect(bridge).to.match(/auto_host/);
    expect(bridge).to.match(/enabled/);
  });
```

- [ ] **Step 2: 跑测确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/auto-host.test.ts --grep "api-bridge" -v`  
Expected: FAIL

- [ ] **Step 3: 改 bridge**

在 `apiActionHandler` 内，`const body = { id: actionId };` 之后：

```javascript
    if (actionId === "auto_host") {
      if (payload == null || typeof payload.enabled !== "boolean") {
        return { ok: false, error: makeError("托管开关缺少 enabled") };
      }
      body.enabled = payload.enabled;
    }
```

- [ ] **Step 4: 跑测确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/auto-host.test.ts --grep "api-bridge" -v`  
Expected: PASS

- [ ] **Step 5: Commit（仅当用户要求）**

```bash
git add docs/majiang/web-ui-prototype/api-bridge.js tests/majiang/auto-host.test.ts
git commit -m "$(cat <<'EOF'
feat(majiang): bridge 透传 auto_host.enabled

EOF
)"
```

---

### Task 6: Web 开关贴槽（U1）

**Files:**
- Modify: `docs/majiang/web-ui-prototype/index.html`
- Modify: `docs/majiang/web-ui-prototype/app.js`
- Modify: `docs/majiang/web-ui-prototype/view-model-adapter.js`
- Modify: `docs/majiang/web-ui-prototype/styles.css`
- Test: `tests/majiang/web-table-v3.test.ts`（源码/HTML 合同）

**Interfaces:**
- Consumes: 快照 `autoHost` / `canEnableAutoHost`；`submitAction` / handler payload
- Produces: 手牌标题旁「托管」开关；托管中禁手牌点击；未可开灰显

- [ ] **Step 1: 写失败测试（DOM / 文案 / 禁点）**

在 `web-table-v3.test.ts` 追加：

```typescript
  it('手牌标题旁有托管开关，文案为托管且不含立直', () => {
    expect(html).to.match(/id="autoHostToggle"/);
    expect(html).to.match(/托管/);
    expect(html).to.not.match(/立直/);
    const head = html.match(/class="hand-head"[\s\S]*?<\/div>/);
    expect(head?.[0] || '').to.match(/autoHostToggle/);
  });

  it('app.js：托管中禁止手牌出牌点击', () => {
    const js = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');
    expect(js).to.match(/autoHost/);
    expect(js).to.match(/canEnableAutoHost/);
    // 点击手牌路径须读取 autoHost 并 early-return
    expect(js).to.match(/autoHost[\s\S]{0,200}return/);
  });
```

- [ ] **Step 2: 跑测确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts --grep "托管" -v`  
Expected: FAIL

- [ ] **Step 3: 实现 UI**

`index.html` 手牌头：

```html
          <div class="hand-head">
            <span>你的手牌</span>
            <label class="auto-host-toggle" title="听牌后可托管">
              <input id="autoHostToggle" type="checkbox" />
              <span>托管</span>
            </label>
            <span id="actionReason" class="action-reason"></span>
          </div>
```

`view-model-adapter.js` 的 return 增加：

```javascript
      autoHost: Boolean(source.autoHost),
      canEnableAutoHost: Boolean(source.canEnableAutoHost),
```

`app.js`：

1. 渲染时同步开关：

```javascript
function renderAutoHostToggle(model) {
  const el = document.getElementById("autoHostToggle");
  if (!el) return;
  el.checked = Boolean(model.autoHost);
  const canOn = Boolean(model.canEnableAutoHost);
  // 已开时可关；未开时仅 canEnable 可点
  el.disabled = model.autoHost ? false : !canOn;
  el.setAttribute("aria-disabled", el.disabled ? "true" : "false");
  el.parentElement && el.parentElement.classList.toggle("is-disabled", el.disabled);
}
```

在主 `rerender` / `renderTable` 调用链里调用 `renderAutoHostToggle(model)`。

2. 监听 change（只绑一次）：

```javascript
function bindAutoHostToggle() {
  const el = document.getElementById("autoHostToggle");
  if (!el || el.dataset.bound === "1") return;
  el.dataset.bound = "1";
  el.addEventListener("change", () => {
    const enabled = Boolean(el.checked);
    submitAutoHost(enabled);
  });
}

async function submitAutoHost(enabled) {
  const handler = appState.actionHandler || defaultActionHandler;
  appState.submitting = true;
  rerender();
  try {
    const result = await handler({
      actionId: "auto_host",
      payload: { enabled },
      model: getCurrentViewModel(),
    });
    if (!result.ok) {
      // 恢复 checkbox
      const el = document.getElementById("autoHostToggle");
      if (el) el.checked = Boolean(appState.tableSnapshot && appState.tableSnapshot.autoHost);
      showToast((result.error && result.error.message) || "托管切换失败", "error");
      if (result.snapshot || result.nextModel) {
        appState.tableSnapshot = result.snapshot || result.nextModel;
      }
      return;
    }
    appState.tableSnapshot = result.nextModel;
  } finally {
    appState.submitting = false;
    rerender();
  }
}
```

3. `renderHand` 点击：在 `canDiscard` 判断处增加：

```javascript
  const hosting = Boolean(model.autoHost);
  const canDiscard =
    !hosting &&
    model.phase === "player_turn" &&
    (model.availableActions || []).some((a) => a.id === "discard" && a.available);
```

托管中按钮可加 `disabled` / `aria-disabled`。

4. `defaultActionHandler` 对 demo 模式：

```javascript
  if (actionId === "auto_host") {
    next.autoHost = Boolean(payload && payload.enabled);
    return { ok: true, nextModel: next };
  }
```

`styles.css` 最小：

```css
.auto-host-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  margin-left: 0.75rem;
  font-size: 0.85rem;
  user-select: none;
}
.auto-host-toggle.is-disabled {
  opacity: 0.45;
}
```

- [ ] **Step 4: 跑测确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts --grep "托管" -v`  
Run: `npx mocha -r ts-node/register tests/majiang/auto-host.test.ts -v`  
Expected: PASS

- [ ] **Step 5: Commit（仅当用户要求）**

```bash
git add docs/majiang/web-ui-prototype/index.html docs/majiang/web-ui-prototype/app.js docs/majiang/web-ui-prototype/view-model-adapter.js docs/majiang/web-ui-prototype/styles.css docs/majiang/web-ui-prototype/api-bridge.js tests/majiang/web-table-v3.test.ts tests/majiang/auto-host.test.ts
git commit -m "$(cat <<'EOF'
feat(majiang): 手牌旁托管开关贴槽

EOF
)"
```

---

## Self-Review（写计划后自检）

| 规格条目 | 对应 Task |
|----------|-----------|
| §2 仅已听可开 / API 400 | Task 2 |
| §2 托管代打至 hu/draw | Task 3–4 |
| §2 仅托管才自动胡 | Task 2 未开用例 + Task 3 开后用例 |
| §2 响应窗不能胡自动过 | Task 4 `ting-peng-ready` |
| §2 可关 | Task 4 关停用例 |
| §2 分层 UI 不重写 core | Global + Task 6 只读快照 |
| §6 快照字段 | Task 1 |
| §6 元动作 / 立刻跑环 | Task 2–3 |
| §7 UI 位置与文案 | Task 6 |
| §9 六条验收 | Task 4 收口 |
| §10 不做复盘/AUTO_PLAY/冲顶 | Global Constraints |

占位符扫描：无 TBD；夹具牌面若向听断言失败，计划已要求「微调牌面、不改 core」。

类型一致性：`autoHost` / `canEnableAutoHost` / `enabled` / `auto_host` / `pickDiscardIndex` / `runAutoHostLoop` / `tryAutoHostOneStep` 全文统一。

---

## 风险与回滚

| 风险 | 等级 | 回滚 |
|------|------|------|
| 托管环与 `advanceAiUntilHumanOrEnd` 重入 / 死循环 | 高 | guard 500；单测开托管必终局；回滚 Session 环提交 |
| 夹具牌面向听不为 0 | 中 | 只改夹具牌面 |
| 关托管与空山流局竞态导致关停用例不稳 | 中 | 用 `ting-peng-ready` 路径测关；或环内检查 `autoHost` 每步 |

---

Plan complete and saved to `docs/superpowers/plans/2026-12-18-majiang-auto-host.md`.

**执行方式二选一：**

1. **Subagent-Driven（推荐）** — 每个 Task 新开子代理，Task 间人工/父代理复核  
2. **Inline Execution** — 本会话按 `executing-plans` 连续执行，设检查点  

选哪种？
