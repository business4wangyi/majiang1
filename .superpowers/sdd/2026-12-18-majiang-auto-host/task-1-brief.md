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

