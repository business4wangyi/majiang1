### Task 2: 单种子复式对局 harness

**Files:**
- Create: `scripts/training/majiang/selfplay/harness.ts`
- Test: `tests/majiang/integration/selfplay-harness.test.ts`（路径含 `/integration/`，自动归集成层）

**Interfaces:**
- Consumes: `mulberry32`、`TileManager#setRandomSource`（Task 1）。
- Produces:
  - `type PlayerSpec = { strategy: 'legacy' } | { strategy: 'p1' }`（Task 4 会给 p1 加 `params?`）
  - `interface GameOutcome { seed: number; challengerSeat: number; bankerSeat: number; winners: number[]; softFail: boolean }`
  - `const BANKER_SEAT = 0`
  - `createHarness(): { playSeed(seed: number, challenger: PlayerSpec, opponent: PlayerSpec): Promise<GameOutcome[]> }`
  - `silenceForBatch(): void`（静音输出 + 拦截 `process.exit`，只给命令行与子进程用，测试不调）

- [ ] **Step 1: 写失败测试**

新建 `tests/majiang/integration/selfplay-harness.test.ts`：

```ts
import { expect } from 'chai';
import { setAutoPlayMode } from '../../../src/majiang/config/runtime-state';
import { createHarness } from '../../../scripts/training/majiang/selfplay/harness';

describe('selfplay · 复式对局 harness', function () {
  this.timeout(180_000);
  after(() => setAutoPlayMode(false));

  it('同一种子打两遍逐局一致；庄家固定座位 0；挑战者 4 个座位各坐一次', async () => {
    const h = createHarness();
    const a = await h.playSeed(11, { strategy: 'p1' }, { strategy: 'legacy' });
    const b = await h.playSeed(11, { strategy: 'p1' }, { strategy: 'legacy' });
    expect(a).to.deep.equal(b);
    expect(a.map((o) => o.challengerSeat)).to.deep.equal([0, 1, 2, 3]);
    expect(a.every((o) => o.bankerSeat === 0 && o.seed === 11)).to.equal(true);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/integration/selfplay-harness.test.ts`
Expected: FAIL，报找不到 `harness` 模块。

- [ ] **Step 3: 实现**

新建 `scripts/training/majiang/selfplay/harness.ts`（对局循环照搬 `battle-p1-vs-legacy-1000.ts` 已验证的写法，但不改原型，直接 `call` 到 handler 实例上）：

```ts
import { setAutoPlayMode, setDebugMode } from '../../../../src/majiang/config/runtime-state';
import { GameState } from '../../../../src/majiang/core/game';
import { TileManager } from '../../../../src/majiang/core/tile-manager';
import { GameSession } from '../../../../src/majiang/session/game-session';
import { AIPlayer } from '../../../../src/majiang/strategy/agents/ai-player';
import { GameEventHandler } from '../../../../src/majiang/ui/game-event-handler';
import { displayManager } from '../../../../src/majiang/ui/display-manager';
import { setLogLevel, LogLevel } from '../../../../src/majiang/tools/logger';
import { mulberry32 } from './rng';

export type PlayerSpec = { strategy: 'legacy' } | { strategy: 'p1' };

export interface GameOutcome {
  seed: number;
  challengerSeat: number;
  bankerSeat: number;
  /** 本局胜者座位；空数组 = 流局 */
  winners: number[];
  /** 对局抛错（不计入胜负统计） */
  softFail: boolean;
}

/** 发牌固定从座位 0 开始；庄家固定 0，挑战者轮换座位即可让 4 手起手牌各拿一次、当庄一次 */
export const BANKER_SEAT = 0;

/** 一局打到结束；与 battle-p1-vs-legacy-1000.ts 的 safeStartGameAndEnd 覆盖版一致 */
async function playUntilEnd(this: any): Promise<void> {
  try {
    this.startGame();
    while (this.game.state === GameState.PLAYING) {
      const currentPlayer = this.game.getCurrentPlayer();
      const specialAction = await this.checkSpecialActions(currentPlayer);
      if (!specialAction) {
        await this.handleCurrentPlayerDiscard();
      }
      if (this.game.state === GameState.PLAYING) {
        const cur = this.game.getCurrentPlayer();
        if (cur.needsToDiscard()) {
          await this.handleCurrentPlayerDiscard();
        }
      }
      if (this.checkGameEnd()) break;
      if (this.game.getRemainingTiles() <= 0) {
        this.game.setState(GameState.ENDED);
        break;
      }
      this.nextTurn();
    }
  } finally {
    await this.handleGameEnd();
  }
}

function applySpec(ai: AIPlayer, spec: PlayerSpec): void {
  ai.setDiscardStrategy(spec.strategy);
}

export function createHarness() {
  setAutoPlayMode(true);
  setDebugMode(false);
  setLogLevel(LogLevel.ERROR);
  const session = GameSession.create({ mode: 'auto' });
  const handler = (session as any).handler as GameEventHandler;
  const game = session.game;
  const ais = game.getAllPlayers().filter((p): p is AIPlayer => p instanceof AIPlayer);
  const tiles = TileManager.getInstance();

  async function playSeed(seed: number, challenger: PlayerSpec, opponent: PlayerSpec): Promise<GameOutcome[]> {
    const out: GameOutcome[] = [];
    try {
      for (let challengerSeat = 0; challengerSeat < ais.length; challengerSeat++) {
        game.reset();
        game.bankerIndex = BANKER_SEAT;
        tiles.setRandomSource(mulberry32(seed));
        ais.forEach((ai, seat) => applySpec(ai, seat === challengerSeat ? challenger : opponent));
        const winBefore = ais.map((a) => a.winCount);
        let softFail = false;
        try {
          await playUntilEnd.call(handler);
        } catch {
          softFail = true;
        }
        const winners = softFail
          ? []
          : ais.flatMap((a, seat) => (a.winCount > winBefore[seat] ? [seat] : []));
        out.push({ seed, challengerSeat, bankerSeat: BANKER_SEAT, winners, softFail });
        if (game.state !== GameState.ENDED) game.setState(GameState.ENDED);
      }
    } finally {
      tiles.setRandomSource();
    }
    return out;
  }

  return { playSeed };
}

/** 批量跑局时静音并拦截 process.exit（对局代码里有 exit 调用）；只给命令行与子进程用 */
export function silenceForBatch(): void {
  const noop = () => undefined;
  for (const key of Object.getOwnPropertyNames(Object.getPrototypeOf(displayManager))) {
    const v = (displayManager as any)[key];
    if (typeof v === 'function' && key !== 'constructor') (displayManager as any)[key] = noop;
  }
  console.log = noop as any;
  console.info = noop as any;
  console.warn = noop as any;
  process.exit = ((code?: number) => {
    throw new Error(`process.exit(${code ?? 0}) intercepted during batch`);
  }) as typeof process.exit;
}
```

- [ ] **Step 4: 运行确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/integration/selfplay-harness.test.ts`
Expected: 1 passing（约 10 秒内）。

若 `a` 与 `b` 不一致：说明除洗牌外还有影响出牌的状态。按 superpowers:systematic-debugging 排查，优先怀疑 AI 跨局残留（`AIPlayer` 的 `tableInfo` / `visibleDiscards` / `ghostTile`）；修法放在 harness（每局前清 AI 状态或每个种子新建 session），**不改 core 规则**。

- [ ] **Step 5: 提交**

```bash
git add scripts/training/majiang/selfplay/harness.ts tests/majiang/integration/selfplay-harness.test.ts
git commit -m "feat(majiang): 新增复式对局 harness，同种子 4 局轮换挑战者座位"
git push
```

---

