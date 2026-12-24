/**
 * 提速等价校验：固定种子洗牌，记录每局每步 AI 决策（出牌下标/牌面、吃碰杠意愿）与胜者，输出逐局指纹。
 * 优化前后各跑一次，指纹必须完全一致。洗牌用独立种子序列，不受思考延迟消耗 Math.random 影响。
 *
 * 用法: [GHOST=1] npx ts-node scripts/training/majiang/perf-equivalence.ts [rounds=200] [seed=20261224] [out.json]
 */
import * as crypto from 'crypto';
import * as fs from 'fs';
import { setAutoPlayMode, setDebugMode } from '../../../src/majiang/config/runtime-state';
import { GameState } from '../../../src/majiang/core/game';
import * as tileModule from '../../../src/majiang/core/tile';
import { GameSession } from '../../../src/majiang/session/game-session';
import { AIPlayer } from '../../../src/majiang/strategy/agents/ai-player';
import { GameEventHandler } from '../../../src/majiang/ui/game-event-handler';
import { setLogLevel, LogLevel } from '../../../src/majiang/tools/logger';
import { displayManager } from '../../../src/majiang/ui/display-manager';

const rounds = Math.max(1, parseInt(process.argv[2] || '200', 10) || 200);
let seed = (parseInt(process.argv[3] || '20261224', 10) || 20261224) >>> 0;
const outPath = process.argv[4] || '/tmp/majiang-perf-equivalence.json';

function rand(): number {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

(tileModule as any).shuffleTiles = (tiles: tileModule.Tile[]) => {
  const s = [...tiles];
  for (let i = s.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [s[i], s[j]] = [s[j], s[i]];
  }
  return s;
};

setAutoPlayMode(true);
setDebugMode(false);
setLogLevel(LogLevel.ERROR);

// ponytail: 无界面评测去掉思考停顿与吃碰杠后 100ms 界面等待（全局 setTimeout 压成 0）；若将来有依赖真实超时的逻辑需改为按调用点注入。
(AIPlayer as any).pauseForThinking = async () => undefined;
const realSetTimeout = global.setTimeout;
(global as any).setTimeout = (fn: (...a: unknown[]) => void, _ms?: number, ...args: unknown[]) =>
  realSetTimeout(fn, 0, ...args);
for (const key of Object.getOwnPropertyNames(Object.getPrototypeOf(displayManager))) {
  if (typeof (displayManager as any)[key] === 'function' && key !== 'constructor') {
    (displayManager as any)[key] = () => undefined;
  }
}
console.log = console.info = console.warn = (() => undefined) as any;
const originalExit = process.exit.bind(process);
process.exit = ((code?: number) => {
  throw new Error(`process.exit(${code ?? 0}) intercepted`);
}) as typeof process.exit;

let trace: string[] = [];
const origMove = AIPlayer.prototype.getAIMove;
AIPlayer.prototype.getAIMove = function (this: AIPlayer) {
  const idx = origMove.call(this);
  trace.push(`${this.name}:D${idx}:${this.handTiles[idx]?.toString()}`);
  return idx;
};
const origCall = AIPlayer.prototype.decideCall as any;
(AIPlayer.prototype as any).decideCall = function (this: AIPlayer, action: string, tile: tileModule.Tile) {
  const r = origCall.call(this, action, tile);
  trace.push(`${this.name}:${action}:${tile.toString()}:${r}`);
  return r;
};

(async () => {
  const t0 = Date.now();
  const session = GameSession.create({ mode: 'auto', enableGhost: process.env.GHOST === '1' });
  const handler = (session as any).handler as GameEventHandler;
  const ais = session.game.getAllPlayers().filter((p): p is AIPlayer => p instanceof AIPlayer);
  const perRound: string[] = [];

  for (let i = 0; i < rounds; i++) {
    const p1Seat = i % ais.length;
    ais.forEach((ai, idx) => ai.setDiscardStrategy(idx === p1Seat ? 'p1' : 'legacy'));
    const winBefore = ais.map((a) => a.winCount);
    trace = [];
    let fail = '';
    try {
      await handler.safeStartGameAndEnd();
    } catch (e) {
      fail = e instanceof Error ? e.message : String(e);
    }
    const winners = ais.map((a, idx) => (a.winCount > winBefore[idx] ? idx : -1)).filter((x) => x >= 0);
    const digest = crypto.createHash('sha1').update(trace.join('|')).digest('hex').slice(0, 12);
    perRound.push(`${i + 1} win=${winners.join(',') || '-'} steps=${trace.length} ${digest}${fail ? ' FAIL=' + fail : ''}`);
    if (session.game.state !== GameState.ENDED) session.game.setState(GameState.ENDED);
    if (i < rounds - 1) session.game.reset();
  }

  const all = crypto.createHash('sha1').update(perRound.join('\n')).digest('hex');
  const ms = Date.now() - t0;
  fs.writeFileSync(outPath, JSON.stringify({ rounds, fingerprint: all, ms, perRound }, null, 2), 'utf8');
  fs.writeSync(2, `rounds=${rounds} ms=${ms} msPerRound=${(ms / rounds).toFixed(1)} fingerprint=${all}\n`);
  originalExit(0);
})().catch((e) => {
  fs.writeSync(2, `TOP ${e instanceof Error ? e.stack : String(e)}\n`);
  originalExit(1);
});
