import { setAutoPlayMode, setDebugMode } from '../../../../src/majiang/config/runtime-state';
import { GameState } from '../../../../src/majiang/core/game';
import { TileManager } from '../../../../src/majiang/core/tile-manager';
import { GameSession } from '../../../../src/majiang/session/game-session';
import { AIPlayer } from '../../../../src/majiang/strategy/agents/ai-player';
import { GameEventHandler } from '../../../../src/majiang/ui/game-event-handler';
import { displayManager } from '../../../../src/majiang/ui/display-manager';
import { setLogLevel, LogLevel } from '../../../../src/majiang/tools/logger';
import { mulberry32 } from './rng';
import { DEFAULT_P1_PARAMS, P1Params } from '../../../../src/majiang/strategy/heuristics/p1-params';

export type PlayerSpec = { strategy: 'legacy' } | { strategy: 'p1'; params?: P1Params };

export interface GameOutcome {
  seed: number;
  challengerSeat: number;
  bankerSeat: number;
  /** 本局胜者座位；空数组 = 流局 */
  winners: number[];
  /** 对局抛错（不计入胜负统计） */
  softFail: boolean;
  /** softFail 时的错误信息 */
  error?: string;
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
  ai.setP1Params(spec.strategy === 'p1' ? spec.params ?? DEFAULT_P1_PARAMS : DEFAULT_P1_PARAMS);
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
        let error: string | undefined;
        try {
          await playUntilEnd.call(handler);
        } catch (e) {
          softFail = true;
          error = e instanceof Error ? e.message : String(e);
        }
        const winners = softFail
          ? []
          : ais.flatMap((a, seat) => (a.winCount > winBefore[seat] ? [seat] : []));
        const outcome: GameOutcome = { seed, challengerSeat, bankerSeat: BANKER_SEAT, winners, softFail };
        if (softFail) outcome.error = error;
        out.push(outcome);
        if (game.state !== GameState.ENDED) game.setState(GameState.ENDED);
      }
    } finally {
      tiles.setRandomSource();
    }
    return out;
  }

  return { playSeed };
}

/** 批量跑局时静音、去掉思考停顿与界面等待、拦截 process.exit（对局代码里有 exit 调用）；只给命令行与子进程用；不可撤销且会把所有定时器压成 0，禁止在 mocha 里调用 */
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
  // ponytail: 无界面评测去掉思考停顿与吃碰杠后 100ms 界面等待（全局 setTimeout 压成 0）；若将来有依赖真实超时的逻辑需改为按调用点注入。
  (AIPlayer as any).pauseForThinking = async () => undefined;
  const realSetTimeout = global.setTimeout;
  (global as any).setTimeout = (fn: (...a: unknown[]) => void, _ms?: number, ...args: unknown[]) =>
    realSetTimeout(fn, 0, ...args);
}
