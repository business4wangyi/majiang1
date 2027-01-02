import { expect } from 'chai';
import { Game, GameState } from '../../src/majiang/core/game';
import { TileManager } from '../../src/majiang/core/tile-manager';
import { GameEventHandler } from '../../src/majiang/ui/game-event-handler';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import * as p1McSearch from '../../src/majiang/strategy/mc/p1-mc-search';
import { PlayerState, PlayerType } from '../../src/majiang/core/player';
import { AUTO_PLAY_MODE, setAutoPlayMode } from '../../src/majiang/config/runtime-state';
import { GameSession, SessionFixtureId } from '../../src/majiang/session/game-session';
import { buildMcPublicView } from '../../src/majiang/strategy/mc/p1-mc-public-view';
import { determinizeMcWorld } from '../../src/majiang/strategy/mc/p1-mc-determinize';
import {
  listDiscardCandidates,
  McAction,
} from '../../src/majiang/strategy/mc/p1-mc-candidates';
import { rolloutMcAction } from '../../src/majiang/strategy/mc/p1-mc-rollout';
import type { McDeterminizedWorld } from '../../src/majiang/strategy/mc/p1-mc-determinize';
import { AIPlayer } from '../../src/majiang/strategy/agents/ai-player';
import { searchMcAction } from '../../src/majiang/strategy/mc/p1-mc-search';

import { Tile, TileType } from '../../src/majiang/core/tile';

function liveWorld(game: Game): McDeterminizedWorld {
  const snap = game.capture();
  return {
    hands: snap.players.map((p) => p.handTiles.map((t) => t.clone())),
    wall: snap.wall.tiles.slice(0, snap.wall.remainingTiles).map((t) => t.clone()),
  };
}

function snapshotHands(game: Game): number[][] {
  return game.getAllPlayers().map((p) => p.handTiles.map((t) => t.id));
}

/** 夹具会从各家抽走目标牌，AI 可能少张；补齐后才能 nextTurn 摸牌。不复制造局牌面。 */
function repairFixtureHandCounts(game: Game): void {
  const wall = game.getTileManager();
  for (const player of game.getAllPlayers()) {
    const expected = player.getExpectedHandSize(false);
    while (player.handTiles.length < expected && wall.getRemainingTiles() > 0) {
      const tile = wall.drawTile();
      if (!tile) break;
      player.handTiles.push(tile);
    }
    while (player.handTiles.length > expected) {
      player.handTiles.pop();
    }
  }
}

async function rolloutOnSession(
  session: GameSession,
  action: McAction,
  selfIndex = 0
): Promise<{ delta: number; nextTurns: number; game: Game; handler: any }> {
  const game = (session as any).game as Game;
  const handler = (session as any).handler;
  let nextTurns = 0;
  const originalNext = handler.nextTurn.bind(handler);
  handler.nextTurn = (...args: unknown[]) => {
    nextTurns += 1;
    return originalNext(...args);
  };
  const delta = await rolloutMcAction({
    liveGame: game,
    liveHandler: handler,
    selfIndex,
    world: liveWorld(game),
    action,
  });
  handler.nextTurn = originalNext;
  return { delta, nextTurns, game, handler };
}

describe('p1_mc 模拟', function () {
  this.timeout(60000);

  it('模拟结束后现场牌山剩余张数与模拟前一致', async () => {
    const session = GameSession.create({ mode: 'api', enableGhost: false });
    session.start();
    const game = (session as any).game;
    const handler = (session as any).handler;
    const before = game.getRemainingTiles();
    const handsBefore = snapshotHands(game);
    const view = buildMcPublicView(game, game.currentPlayerIndex);
    const world = determinizeMcWorld(view, () => 0.2)!;
    const action = listDiscardCandidates(view.selfHand)[0];
    const delta = await rolloutMcAction({
      liveGame: game,
      liveHandler: handler,
      selfIndex: view.selfIndex,
      world,
      action,
    });
    expect(Number.isFinite(delta)).to.equal(true);
    expect(game.getRemainingTiles()).to.equal(before);
    expect(game.getPlayerByIndex(0).type).to.equal(PlayerType.HUMAN);
    expect(snapshotHands(game)).to.deep.equal(handsBefore);
    expect((handler as any).roundSettled).to.equal(false);
  });

  async function assertClaimPlayedThrough(
    fixture: SessionFixtureId,
    action: McAction
  ): Promise<void> {
    const session = GameSession.create({
      mode: 'api',
      enableGhost: false,
      fixture,
      gameId: `p1-mc-${fixture}-${action.type}`,
    });
    session.start();
    const game = (session as any).game as Game;
    repairFixtureHandCounts(game);
    const before = game.getRemainingTiles();
    const handsBefore = snapshotHands(game);
    const pendingId = game.pendingAction?.tile?.id;
    const { delta, nextTurns } = await rolloutOnSession(session, action);
    expect(Number.isFinite(delta)).to.equal(true);
    expect(nextTurns).to.be.greaterThan(0);
    expect(game.getRemainingTiles()).to.equal(before);
    expect(game.getPlayerByIndex(0).type).to.equal(PlayerType.HUMAN);
    expect(snapshotHands(game)).to.deep.equal(handsBefore);
    expect(game.pendingAction?.tile?.id).to.equal(pendingId);
  }

  it('peng-ready 碰后继续打完，不是中途强制结算', async () => {
    await assertClaimPlayedThrough('peng-ready', { type: 'peng' });
  });

  it('chi-ready 吃后继续打完，不是中途强制结算', async () => {
    await assertClaimPlayedThrough('chi-ready', { type: 'chi', comboIndex: 0 });
  });

  it('gang-ready 明杠后继续打完，不是中途强制结算', async () => {
    await assertClaimPlayedThrough('gang-ready', { type: 'gang' });
  });

  it('peng-ready 过牌时挑战者不得再碰同一张弃牌', async () => {
    const session = GameSession.create({
      mode: 'api',
      enableGhost: false,
      fixture: 'peng-ready',
      gameId: 'p1-mc-pass-peng',
    });
    session.start();
    const game = (session as any).game as Game;
    repairFixtureHandCounts(game);
    const handler = (session as any).handler;
    const pendingId = game.pendingAction!.tile.id;
    let claimedPending = false;
    const wrap =
      (orig: (...args: any[]) => any) =>
      async (player: any, tile: any, ...rest: any[]) => {
        if (tile && tile.id === pendingId) claimedPending = true;
        return orig(player, tile, ...rest);
      };
    handler.handlePeng = wrap(handler.handlePeng.bind(handler));
    handler.handleGang = wrap(handler.handleGang.bind(handler));
    handler.handleChi = wrap(handler.handleChi.bind(handler));
    const before = game.getRemainingTiles();
    const { delta, nextTurns } = await rolloutOnSession(session, { type: 'pass' });
    expect(claimedPending).to.equal(false);
    expect(Number.isFinite(delta)).to.equal(true);
    expect(nextTurns).to.be.greaterThan(0);
    expect(game.getRemainingTiles()).to.equal(before);
  });

  it('自己回合暗杠传入 null，不被上一张弃牌带偏', async () => {
    const session = GameSession.create({
      mode: 'api',
      enableGhost: false,
      fixture: 'angang-ready',
      gameId: 'p1-mc-angang',
    });
    session.start();
    const game = (session as any).game as Game;
    repairFixtureHandCounts(game);
    const handler = (session as any).handler;
    const decoy = game.getPlayerByIndex(0).handTiles.find((t) => t.value === 1)!;
    game.setLastDiscardedTile(decoy);
    const gangTiles: Array<unknown> = [];
    const originalGang = handler.handleGang.bind(handler);
    handler.handleGang = async (player: unknown, tile: unknown) => {
      gangTiles.push(tile);
      return originalGang(player, tile);
    };
    const { delta } = await rolloutOnSession(session, { type: 'gang' });
    expect(gangTiles[0]).to.equal(null);
    expect(Number.isFinite(delta)).to.equal(true);
    expect(game.getPlayerByIndex(0).type).to.equal(PlayerType.HUMAN);
  });

  it('自己回合过牌后不得再自动暗杠', async () => {
    const session = GameSession.create({
      mode: 'api',
      enableGhost: false,
      fixture: 'angang-ready',
      gameId: 'p1-mc-angang-pass',
    });
    session.start();
    const game = (session as any).game as Game;
    repairFixtureHandCounts(game);
    const handler = (session as any).handler;
    let gangCalls = 0;
    const originalGang = handler.handleGang.bind(handler);
    handler.handleGang = async (player: unknown, tile: unknown) => {
      gangCalls += 1;
      return originalGang(player, tile);
    };
    const { delta } = await rolloutOnSession(session, { type: 'pass' });
    expect(gangCalls).to.equal(0);
    expect(Number.isFinite(delta)).to.equal(true);
    expect(game.getRemainingTiles()).to.equal(0);
  });
});

describe('p1_mc 搜索', function () {
  this.timeout(60000);

  let dummyGame: Game;
  let dummyHandler: any;

  beforeEach(() => {
    const session = GameSession.create({ mode: 'api', enableGhost: false });
    session.start();
    dummyGame = (session as any).game as Game;
    dummyHandler = (session as any).handler;
    AIPlayer.rolloutLock = false;
  });

  afterEach(() => {
    AIPlayer.rolloutLock = false;
  });

  it('timeLimitMs 为 0 时立刻返回上一代动作', async () => {
    const fallback = { type: 'pass' } as const;
    const chosen = await searchMcAction({
      game: dummyGame,
      handler: dummyHandler,
      selfIndex: 0,
      candidates: [{ type: 'peng' }, { type: 'pass' }],
      fallback,
      config: { worlds: 8, timeLimitMs: 0, now: () => 1 },
    });
    expect(chosen).to.deep.equal(fallback);
  });

  it('候选为空时返回上一代动作', async () => {
    const fallback = { type: 'pass' } as const;
    const chosen = await searchMcAction({
      game: dummyGame,
      handler: dummyHandler,
      selfIndex: 0,
      candidates: [],
      fallback,
    });
    expect(chosen).to.deep.equal(fallback);
  });

  it('rolloutLock 为真时 getAIMove 无论策略都走 p1，且 searchMcAction 不得再搜', async () => {
    const hand = dummyGame.getPlayerByIndex(dummyGame.currentPlayerIndex).handTiles;
    const cloneHand = () => hand.map((t) => t.clone());
    const p1 = new AIPlayer('p1席', 'p1');
    const legacy = new AIPlayer('legacy席', 'legacy');
    const mc = new AIPlayer('mc席', 'p1_mc');
    p1.handTiles = cloneHand();
    legacy.handTiles = cloneHand();
    mc.handTiles = cloneHand();
    const p1Move = p1.getAIMove();
    AIPlayer.rolloutLock = true;
    expect(legacy.getAIMove()).to.equal(p1Move);
    expect(mc.getAIMove()).to.equal(p1Move);
    expect(p1.getAIMove()).to.equal(p1Move);

    const selfIndex = dummyGame.currentPlayerIndex;
    const view = buildMcPublicView(dummyGame, selfIndex);
    const candidates = listDiscardCandidates(view.selfHand);
    const fallback = { type: 'pass' } as const;
    const started = Date.now();
    const chosen = await searchMcAction({
      game: dummyGame,
      handler: dummyHandler,
      selfIndex,
      candidates,
      fallback,
      config: { worlds: 1, timeLimitMs: 30000, random: () => 0.2 },
    });
    expect(chosen).to.deep.equal(fallback);
    expect(Date.now() - started).to.be.lessThan(1000);
    expect(AIPlayer.rolloutLock).to.equal(true);
  });

  it('p1_mc 未接线时鸣牌点炮与 p1 相同，锁上 legacy 也走 p1', () => {
    // 已听对倒：p1 不碰南；legacy 一律碰
    const tenpai = [
      new Tile(TileType.WAN, 1, 1), new Tile(TileType.WAN, 2, 2), new Tile(TileType.WAN, 3, 3),
      new Tile(TileType.TIAO, 4, 4), new Tile(TileType.TIAO, 5, 5), new Tile(TileType.TIAO, 6, 6),
      new Tile(TileType.TONG, 7, 7), new Tile(TileType.TONG, 8, 8), new Tile(TileType.TONG, 9, 9),
      new Tile(TileType.FENG, 1, 10), new Tile(TileType.FENG, 1, 11),
      new Tile(TileType.FENG, 2, 12), new Tile(TileType.FENG, 2, 13),
    ];
    const south = new Tile(TileType.FENG, 2, 14);
    const p1 = new AIPlayer('p1席', 'p1');
    const mc = new AIPlayer('mc席', 'p1_mc');
    const legacy = new AIPlayer('legacy席', 'legacy');
    p1.handTiles = tenpai.map((t) => t.clone());
    mc.handTiles = tenpai.map((t) => t.clone());
    legacy.handTiles = tenpai.map((t) => t.clone());
    expect(p1.decideCall('peng', south)).to.equal(false);
    expect(mc.decideCall('peng', south)).to.equal(false);
    expect(legacy.decideCall('peng', south)).to.equal(true);
    expect(mc.decideRon(south)).to.equal(p1.decideRon(south));

    AIPlayer.rolloutLock = true;
    expect(legacy.decideCall('peng', south)).to.equal(false);
    expect(mc.decideCall('peng', south)).to.equal(false);
    expect(legacy.decideRon(south)).to.equal(p1.decideRon(south));
    AIPlayer.rolloutLock = false;
  });

  it('单次模拟跑过时限后必须回退，不得按超预算样本选优', async () => {
    const selfIndex = dummyGame.currentPlayerIndex;
    const view = buildMcPublicView(dummyGame, selfIndex);
    const candidates = listDiscardCandidates(view.selfHand);
    expect(candidates.length).to.be.greaterThan(0);
    const fallback = { type: 'pass' } as const;
    let calls = 0;
    const chosen = await searchMcAction({
      game: dummyGame,
      handler: dummyHandler,
      selfIndex,
      candidates: [candidates[0]],
      fallback,
      config: {
        worlds: 1,
        timeLimitMs: 500,
        random: () => 0.2,
        now: () => {
          calls += 1;
          // 1=started，2=世界前，3=候选前；第 4 次是该次模拟结束后
          return calls >= 4 ? 1000 : 0;
        },
      },
    });
    expect(chosen).to.deep.equal(fallback);
    expect(AIPlayer.rolloutLock).to.equal(false);
  });

  it('worlds 为 1 的真模拟返回候选或回退，且现场被恢复', async () => {
    const remaining = dummyGame.getRemainingTiles();
    const handsBefore = snapshotHands(dummyGame);
    const typesBefore = dummyGame.getAllPlayers().map((p) => p.type);
    const selfIndex = dummyGame.currentPlayerIndex;
    const view = buildMcPublicView(dummyGame, selfIndex);
    const candidates = listDiscardCandidates(view.selfHand);
    const fallback = candidates[0];
    const chosen = await searchMcAction({
      game: dummyGame,
      handler: dummyHandler,
      selfIndex,
      candidates,
      fallback,
      config: { worlds: 1, timeLimitMs: 30000, random: () => 0.2 },
    });
    const inCandidates = candidates.some((c) => JSON.stringify(c) === JSON.stringify(chosen));
    expect(inCandidates || JSON.stringify(chosen) === JSON.stringify(fallback)).to.equal(true);
    expect(dummyGame.getRemainingTiles()).to.equal(remaining);
    expect(snapshotHands(dummyGame)).to.deep.equal(handsBefore);
    expect(dummyGame.getAllPlayers().map((p) => p.type)).to.deep.equal(typesBefore);
    expect(AIPlayer.rolloutLock).to.equal(false);
  });

  it('第一遍落后最好分达到 4 分的候选，第二遍不得再模拟', async () => {
    const selfIndex = dummyGame.currentPlayerIndex;
    const view = buildMcPublicView(dummyGame, selfIndex);
    const all = listDiscardCandidates(view.selfHand);
    expect(all.length).to.be.at.least(3);
    const candidates = all.slice(0, 3);
    const fallback = candidates[0];
    const firstScores = [10, 7, 1];
    const calls: string[] = [];
    const rolloutMod = require('../../src/majiang/strategy/mc/p1-mc-rollout') as {
      rolloutMcAction: typeof rolloutMcAction;
    };
    const original = rolloutMod.rolloutMcAction;
    rolloutMod.rolloutMcAction = async (opts) => {
      const key = opts.action.type === 'discard' ? opts.action.tileKey : opts.action.type;
      calls.push(key);
      const idx = candidates.findIndex(
        (c) => c.type === 'discard' && opts.action.type === 'discard' && c.tileKey === opts.action.tileKey
      );
      return firstScores[idx] ?? 0;
    };
    try {
      await searchMcAction({
        game: dummyGame,
        handler: dummyHandler,
        selfIndex,
        candidates,
        fallback,
        config: { worlds: 2, timeLimitMs: 30000, random: () => 0.2, earlyStopGap: 4 },
      });
    } finally {
      rolloutMod.rolloutMcAction = original;
    }
    const keys = candidates.map((c) => (c.type === 'discard' ? c.tileKey : ''));
    expect(calls.filter((k) => k === keys[0])).to.have.length(2);
    expect(calls.filter((k) => k === keys[1])).to.have.length(2);
    expect(calls.filter((k) => k === keys[2])).to.have.length(1);
  });

  it('第一遍只剩一张明显领先时，应该跳过第二遍模拟', async () => {
    const selfIndex = dummyGame.currentPlayerIndex;
    const view = buildMcPublicView(dummyGame, selfIndex);
    const all = listDiscardCandidates(view.selfHand);
    expect(all.length).to.be.at.least(3);
    const candidates = all.slice(0, 3);
    const fallback = candidates[0];
    const firstScores = [10, 6, 1];
    let calls = 0;
    const rolloutMod = require('../../src/majiang/strategy/mc/p1-mc-rollout') as {
      rolloutMcAction: typeof rolloutMcAction;
    };
    const original = rolloutMod.rolloutMcAction;
    rolloutMod.rolloutMcAction = async (opts) => {
      calls += 1;
      const idx = candidates.findIndex(
        (c) => c.type === 'discard' && opts.action.type === 'discard' && c.tileKey === opts.action.tileKey
      );
      return firstScores[idx] ?? 0;
    };
    try {
      const chosen = await searchMcAction({
        game: dummyGame,
        handler: dummyHandler,
        selfIndex,
        candidates,
        fallback,
        config: { worlds: 2, timeLimitMs: 30000, random: () => 0.2, earlyStopGap: 4 },
      });
      expect(chosen).to.deep.equal(candidates[0]);
    } finally {
      rolloutMod.rolloutMcAction = original;
    }
    expect(calls).to.equal(3);
  });
});

describe('p1_mc 接入出牌鸣牌点炮', function () {
  this.timeout(60000);
  const prevAuto = AUTO_PLAY_MODE;

  afterEach(() => {
    AIPlayer.rolloutLock = false;
    setAutoPlayMode(prevAuto);
  });

  async function withSearchSpy<T>(
    impl: (opts: Parameters<typeof p1McSearch.searchMcAction>[0]) => Promise<McAction> | McAction,
    run: (counter: { searches: number; ronSearches: number }) => Promise<T>
  ): Promise<T> {
    const counter = { searches: 0, ronSearches: 0 };
    const originalSearch = p1McSearch.searchMcAction;
    (p1McSearch as { searchMcAction: typeof originalSearch }).searchMcAction = (async (opts) => {
      counter.searches += 1;
      const ronOnly =
        opts.candidates.some((c) => c.type === 'ron') &&
        opts.candidates.every((c) => c.type === 'ron' || c.type === 'pass');
      if (ronOnly) counter.ronSearches += 1;
      return impl(opts);
    }) as typeof originalSearch;
    try {
      return await run(counter);
    } finally {
      (p1McSearch as { searchMcAction: typeof originalSearch }).searchMcAction = originalSearch;
    }
  }

  function junk13(baseId: number): Tile[] {
    return [
      new Tile(TileType.TIAO, 1, baseId), new Tile(TileType.TIAO, 2, baseId + 1), new Tile(TileType.TIAO, 8, baseId + 2),
      new Tile(TileType.TONG, 1, baseId + 3), new Tile(TileType.TONG, 2, baseId + 4), new Tile(TileType.TONG, 3, baseId + 5),
      new Tile(TileType.FENG, 3, baseId + 6), new Tile(TileType.FENG, 4, baseId + 7),
      new Tile(TileType.JIAN, 1, baseId + 8), new Tile(TileType.JIAN, 2, baseId + 9), new Tile(TileType.JIAN, 3, baseId + 10),
      new Tile(TileType.WAN, 8, baseId + 11), new Tile(TileType.WAN, 9, baseId + 12),
    ];
  }

  it('p1_mc 在 rolloutLock 时出牌与 p1 相同', () => {
    const hand = [
      new Tile(TileType.WAN, 1, 1), new Tile(TileType.WAN, 2, 2), new Tile(TileType.WAN, 3, 3),
      new Tile(TileType.WAN, 4, 4), new Tile(TileType.WAN, 5, 5), new Tile(TileType.WAN, 6, 6),
      new Tile(TileType.TIAO, 2, 7), new Tile(TileType.TIAO, 3, 8), new Tile(TileType.TIAO, 4, 9),
      new Tile(TileType.TONG, 7, 10), new Tile(TileType.TONG, 8, 11), new Tile(TileType.TONG, 9, 12),
      new Tile(TileType.FENG, 2, 13), new Tile(TileType.JIAN, 1, 14),
    ];
    const p1 = new AIPlayer('a', 'p1');
    const mc = new AIPlayer('b', 'p1_mc');
    p1.handTiles = hand.map((t) => t.clone());
    mc.handTiles = hand.map((t) => t.clone());
    p1.setVisibleDiscards([new Tile(TileType.JIAN, 1, 15)]);
    mc.setVisibleDiscards([new Tile(TileType.JIAN, 1, 15)]);
    AIPlayer.rolloutLock = true;
    expect(mc.getAIMove()).to.equal(p1.getAIMove());
    AIPlayer.rolloutLock = false;
  });

  it('抢杠时 p1_mc 仍直接胡', () => {
    const mc = new AIPlayer('b', 'p1_mc');
    expect(mc.decideRon(new Tile(TileType.WAN, 5, 20), true)).to.equal(true);
  });

  it('未注入桌面时 chooseDiscardIndexMc 回退上一代出牌', async () => {
    const hand = [
      new Tile(TileType.WAN, 1, 1), new Tile(TileType.WAN, 2, 2), new Tile(TileType.WAN, 3, 3),
      new Tile(TileType.WAN, 4, 4), new Tile(TileType.WAN, 5, 5), new Tile(TileType.WAN, 6, 6),
      new Tile(TileType.TIAO, 2, 7), new Tile(TileType.TIAO, 3, 8), new Tile(TileType.TIAO, 4, 9),
      new Tile(TileType.TONG, 7, 10), new Tile(TileType.TONG, 8, 11), new Tile(TileType.TONG, 9, 12),
      new Tile(TileType.FENG, 2, 13), new Tile(TileType.JIAN, 1, 14),
    ];
    const mc = new AIPlayer('mc席', 'p1_mc');
    mc.handTiles = hand.map((t) => t.clone());
    mc.setVisibleDiscards([new Tile(TileType.JIAN, 1, 15)]);
    expect(await mc.chooseDiscardIndexMc()).to.equal(mc.getAIMove());
  });

  it('未注入桌面时 decideCallMc 与 decideRonMc 回退上一代', async () => {
    const tenpai = [
      new Tile(TileType.WAN, 1, 1), new Tile(TileType.WAN, 2, 2), new Tile(TileType.WAN, 3, 3),
      new Tile(TileType.TIAO, 4, 4), new Tile(TileType.TIAO, 5, 5), new Tile(TileType.TIAO, 6, 6),
      new Tile(TileType.TONG, 7, 7), new Tile(TileType.TONG, 8, 8), new Tile(TileType.TONG, 9, 9),
      new Tile(TileType.FENG, 1, 10), new Tile(TileType.FENG, 1, 11),
      new Tile(TileType.FENG, 2, 12), new Tile(TileType.FENG, 2, 13),
    ];
    const south = new Tile(TileType.FENG, 2, 14);
    const p1 = new AIPlayer('p1席', 'p1');
    const mc = new AIPlayer('mc席', 'p1_mc');
    p1.handTiles = tenpai.map((t) => t.clone());
    mc.handTiles = tenpai.map((t) => t.clone());
    expect(await mc.decideCallMc('peng', south)).to.equal(p1.decideCall('peng', south));
    expect(await mc.decideRonMc(south)).to.equal(p1.decideRon(south));
    expect(await mc.decideRonMc(south, true)).to.equal(true);
  });

  it('rolloutLock 时 decideCallMc 与 decideRonMc 与 p1 相同且不搜索', async () => {
    const tenpai = [
      new Tile(TileType.WAN, 1, 1), new Tile(TileType.WAN, 2, 2), new Tile(TileType.WAN, 3, 3),
      new Tile(TileType.TIAO, 4, 4), new Tile(TileType.TIAO, 5, 5), new Tile(TileType.TIAO, 6, 6),
      new Tile(TileType.TONG, 7, 7), new Tile(TileType.TONG, 8, 8), new Tile(TileType.TONG, 9, 9),
      new Tile(TileType.FENG, 1, 10), new Tile(TileType.FENG, 1, 11),
      new Tile(TileType.FENG, 2, 12), new Tile(TileType.FENG, 2, 13),
    ];
    const south = new Tile(TileType.FENG, 2, 14);
    const p1 = new AIPlayer('p1席', 'p1');
    const mc = new AIPlayer('mc席', 'p1_mc');
    p1.handTiles = tenpai.map((t) => t.clone());
    mc.handTiles = tenpai.map((t) => t.clone());
    AIPlayer.rolloutLock = true;
    expect(await mc.decideCallMc('peng', south)).to.equal(p1.decideCall('peng', south));
    expect(await mc.decideRonMc(south)).to.equal(p1.decideRon(south));
    expect(mc.getAIMove()).to.equal(p1.getAIMove());
    AIPlayer.rolloutLock = false;
  });

  it('自摸可胡时 p1_mc 直接胡且不调用搜索', async () => {
    const winHand = [
      new Tile(TileType.WAN, 1, 101), new Tile(TileType.WAN, 1, 102), new Tile(TileType.WAN, 1, 103),
      new Tile(TileType.WAN, 2, 104), new Tile(TileType.WAN, 3, 105), new Tile(TileType.WAN, 4, 106),
      new Tile(TileType.TIAO, 3, 107), new Tile(TileType.TIAO, 4, 108), new Tile(TileType.TIAO, 5, 109),
      new Tile(TileType.TONG, 7, 110), new Tile(TileType.TONG, 8, 111), new Tile(TileType.TONG, 9, 112),
      new Tile(TileType.FENG, 1, 113), new Tile(TileType.FENG, 1, 114),
    ];
    const junk = [
      new Tile(TileType.TIAO, 1, 201), new Tile(TileType.TIAO, 2, 202), new Tile(TileType.TIAO, 8, 203),
      new Tile(TileType.TONG, 1, 204), new Tile(TileType.TONG, 2, 205), new Tile(TileType.TONG, 3, 206),
      new Tile(TileType.FENG, 3, 207), new Tile(TileType.FENG, 4, 208),
      new Tile(TileType.JIAN, 1, 209), new Tile(TileType.JIAN, 2, 210), new Tile(TileType.JIAN, 3, 211),
      new Tile(TileType.WAN, 8, 212), new Tile(TileType.WAN, 9, 213),
    ];

    const game = new Game();
    const players = [0, 1, 2, 3].map((i) => new AIPlayer(`AI${i}`, i === 0 ? 'p1_mc' : 'p1'));
    players.forEach((p, i) => {
      p.handTiles = (i === 0 ? winHand : junk).map((t) => t.clone());
      game.addPlayer(p);
    });
    game.setCurrentPlayerIndex(0);
    players[0].lastDrawnTile = winHand[13];
    expect(RuleEngine.canHu(players[0], null, {}, { ghost: game.ghostTile })).to.equal(true);

    const handler = new GameEventHandler(game, TileManager.getInstance(), game.getAllPlayers());
    players[0].setMcTable(game, handler);

    await withSearchSpy(
      (opts) => opts.fallback,
      async (counter) => {
        const handled = await handler.checkSpecialActions(players[0]);
        expect(handled).to.equal(true);
        expect(counter.searches).to.equal(0);
        expect(game.state).to.equal(GameState.ENDED);
      }
    );
  });

  it('注入桌面后现场出牌会搜索一次', async () => {
    setAutoPlayMode(true);
    const game = new Game();
    const hand = [
      new Tile(TileType.WAN, 1, 1), new Tile(TileType.WAN, 2, 2), new Tile(TileType.WAN, 3, 3),
      new Tile(TileType.WAN, 4, 4), new Tile(TileType.WAN, 5, 5), new Tile(TileType.WAN, 6, 6),
      new Tile(TileType.TIAO, 2, 7), new Tile(TileType.TIAO, 3, 8), new Tile(TileType.TIAO, 4, 9),
      new Tile(TileType.TONG, 7, 10), new Tile(TileType.TONG, 8, 11), new Tile(TileType.TONG, 9, 12),
      new Tile(TileType.FENG, 2, 13), new Tile(TileType.JIAN, 1, 14),
    ];
    const players = [0, 1, 2, 3].map((i) => new AIPlayer(`AI${i}`, i === 0 ? 'p1_mc' : 'p1'));
    players.forEach((p, i) => {
      p.handTiles = (i === 0 ? hand : junk13(300 + i * 20)).map((t) => t.clone());
      game.addPlayer(p);
    });
    game.setCurrentPlayerIndex(0);
    players[0].state = PlayerState.ACTING;
    const handler = new GameEventHandler(game, TileManager.getInstance(), game.getAllPlayers());

    await withSearchSpy(
      (opts) => opts.fallback,
      async (counter) => {
        await players[0].handleDiscard(handler);
        expect(counter.searches).to.equal(1);
      }
    );
  });

  it('注入桌面后现场鸣牌会搜索一次', async () => {
    const game = new Game();
    const pengHand = [
      new Tile(TileType.WAN, 1, 11), new Tile(TileType.WAN, 2, 12), new Tile(TileType.WAN, 3, 13),
      new Tile(TileType.TIAO, 4, 14), new Tile(TileType.TIAO, 5, 15), new Tile(TileType.TIAO, 6, 16),
      new Tile(TileType.TONG, 7, 17), new Tile(TileType.TONG, 9, 18),
      new Tile(TileType.FENG, 1, 19), new Tile(TileType.FENG, 1, 20),
      new Tile(TileType.FENG, 2, 21), new Tile(TileType.FENG, 2, 22),
      new Tile(TileType.FENG, 3, 23),
    ];
    const south = new Tile(TileType.FENG, 2, 99);
    const players = [0, 1, 2, 3].map((i) => new AIPlayer(`AI${i}`, i === 2 ? 'p1_mc' : 'p1'));
    players.forEach((p, i) => {
      p.handTiles = (i === 2 ? pengHand : junk13(400 + i * 20)).map((t) => t.clone());
      game.addPlayer(p);
    });
    game.setCurrentPlayerIndex(0);
    game.setLastDiscardedTile(south);
    const handler = new GameEventHandler(game, TileManager.getInstance(), game.getAllPlayers());
    const originalPeng = handler.handlePeng.bind(handler);
    handler.handlePeng = async () => true;

    try {
      await withSearchSpy(
        (opts) => opts.fallback,
        async (counter) => {
          await handler.checkOtherPlayersResponse(south);
          expect(counter.searches).to.equal(1);
        }
      );
    } finally {
      handler.handlePeng = originalPeng;
    }
  });

  it('注入桌面后现场点炮会搜索一次', async () => {
    const game = new Game();
    const tenpai = [
      new Tile(TileType.WAN, 1, 31), new Tile(TileType.WAN, 2, 32),
      new Tile(TileType.WAN, 4, 33), new Tile(TileType.WAN, 5, 34), new Tile(TileType.WAN, 6, 35),
      new Tile(TileType.TIAO, 1, 36), new Tile(TileType.TIAO, 2, 37), new Tile(TileType.TIAO, 3, 38),
      new Tile(TileType.TONG, 7, 39), new Tile(TileType.TONG, 8, 40), new Tile(TileType.TONG, 9, 41),
      new Tile(TileType.FENG, 1, 42), new Tile(TileType.FENG, 1, 43),
    ];
    const threeWan = new Tile(TileType.WAN, 3, 98);
    const players = [0, 1, 2, 3].map((i) => new AIPlayer(`AI${i}`, i === 2 ? 'p1_mc' : 'p1'));
    players.forEach((p, i) => {
      p.handTiles = (i === 2 ? tenpai : junk13(500 + i * 20)).map((t) => t.clone());
      game.addPlayer(p);
    });
    game.setCurrentPlayerIndex(0);
    game.setLastDiscardedTile(threeWan);
    expect(RuleEngine.canHu(players[2], threeWan, {}, { ghost: game.ghostTile })).to.equal(true);
    const handler = new GameEventHandler(game, TileManager.getInstance(), game.getAllPlayers());

    await withSearchSpy(
      (opts) => opts.fallback,
      async (counter) => {
        await handler.checkOtherPlayersResponse(threeWan);
        expect(counter.ronSearches).to.equal(1);
      }
    );
  });

  it('rolloutLock 且已注入桌面时出牌鸣牌点炮都不搜索', async () => {
    const game = new Game();
    const hand = [
      new Tile(TileType.WAN, 1, 1), new Tile(TileType.WAN, 2, 2), new Tile(TileType.WAN, 3, 3),
      new Tile(TileType.WAN, 4, 4), new Tile(TileType.WAN, 5, 5), new Tile(TileType.WAN, 6, 6),
      new Tile(TileType.TIAO, 2, 7), new Tile(TileType.TIAO, 3, 8), new Tile(TileType.TIAO, 4, 9),
      new Tile(TileType.TONG, 7, 10), new Tile(TileType.TONG, 8, 11), new Tile(TileType.TONG, 9, 12),
      new Tile(TileType.FENG, 2, 13), new Tile(TileType.JIAN, 1, 14),
    ];
    const players = [0, 1, 2, 3].map((i) => new AIPlayer(`AI${i}`, 'p1_mc'));
    players.forEach((p) => {
      p.handTiles = hand.map((t) => t.clone());
      game.addPlayer(p);
    });
    const handler = new GameEventHandler(game, TileManager.getInstance(), game.getAllPlayers());
    players[0].setMcTable(game, handler);
    AIPlayer.rolloutLock = true;
    const south = new Tile(TileType.FENG, 2, 77);

    await withSearchSpy(
      (opts) => opts.fallback,
      async (counter) => {
        await players[0].chooseDiscardIndexMc();
        await players[0].decideCallMc('peng', south);
        await players[0].decideRonMc(south);
        expect(counter.searches).to.equal(0);
      }
    );
    AIPlayer.rolloutLock = false;
  });

  it('网页同一弃牌点炮只搜索一次', async () => {
    const session = GameSession.create({
      mode: 'api',
      enableGhost: false,
      gameId: 'p1-mc-ron-once',
    });
    session.start();
    const game = (session as any).game as Game;
    const players = game.getAllPlayers();
    const human = players[0];
    const ai = players[2] as AIPlayer;
    ai.setDiscardStrategy('p1_mc');
    const tenpai = [
      new Tile(TileType.WAN, 1, 31), new Tile(TileType.WAN, 2, 32),
      new Tile(TileType.WAN, 4, 33), new Tile(TileType.WAN, 5, 34), new Tile(TileType.WAN, 6, 35),
      new Tile(TileType.TIAO, 1, 36), new Tile(TileType.TIAO, 2, 37), new Tile(TileType.TIAO, 3, 38),
      new Tile(TileType.TONG, 7, 39), new Tile(TileType.TONG, 8, 40), new Tile(TileType.TONG, 9, 41),
      new Tile(TileType.FENG, 1, 42), new Tile(TileType.FENG, 1, 43),
    ];
    ai.handTiles = tenpai.map((t) => t.clone());
    players[1].handTiles = junk13(600);
    players[3].handTiles = junk13(620);
    const threeWan = new Tile(TileType.WAN, 3, 98);
    human.handTiles = junk13(640);
    human.discardedTiles = [threeWan.clone()];
    human.state = PlayerState.WAITING;
    game.setCurrentPlayerIndex(0);
    game.setLastDiscardedTile(threeWan);
    game.setState(GameState.PLAYING);
    expect(RuleEngine.canHu(ai, threeWan, {}, { ghost: game.ghostTile })).to.equal(true);

    const handler = (session as any).handler as GameEventHandler;
    const originalAsk = handler.aiDeclinesRon.bind(handler);
    let liveRonAsks = 0;
    handler.aiDeclinesRon = async (player, tile, isRobbingKong = false) => {
      liveRonAsks += 1;
      return originalAsk(player, tile, isRobbingKong);
    };

    try {
      await withSearchSpy(
        (opts) => {
          const ronOnly =
            opts.candidates.some((c) => c.type === 'ron') &&
            opts.candidates.every((c) => c.type === 'ron' || c.type === 'pass');
          return ronOnly ? { type: 'pass' } : opts.fallback;
        },
        async (counter) => {
          const huTaken = await (session as any).tryResolveAiHu(threeWan);
          expect(huTaken).to.equal(false);
          expect(ai.handTiles).to.have.length(13);
          expect(RuleEngine.canHu(ai, threeWan, {}, { ghost: game.ghostTile })).to.equal(true);
          expect(liveRonAsks).to.equal(1);
          expect(counter.ronSearches).to.equal(1);

          await handler.checkOtherPlayersResponse(threeWan);
          expect(liveRonAsks).to.equal(2);
          expect(counter.ronSearches).to.equal(1);
          expect(ai.handTiles).to.have.length(13);
        }
      );
    } finally {
      handler.aiDeclinesRon = originalAsk;
    }
  });

  it('模拟局改写处理器后，现场同一弃牌仍沿用第一次点炮结论且不再搜索', async () => {
    const session = GameSession.create({
      mode: 'api',
      enableGhost: false,
      gameId: 'p1-mc-ron-cache-isolate',
    });
    session.start();
    const game = (session as any).game as Game;
    const handler = (session as any).handler as GameEventHandler;
    const players = game.getAllPlayers();
    const ai = players[2] as AIPlayer;
    ai.setDiscardStrategy('p1_mc');
    const tenpai = [
      new Tile(TileType.WAN, 1, 31), new Tile(TileType.WAN, 2, 32),
      new Tile(TileType.WAN, 4, 33), new Tile(TileType.WAN, 5, 34), new Tile(TileType.WAN, 6, 35),
      new Tile(TileType.TIAO, 1, 36), new Tile(TileType.TIAO, 2, 37), new Tile(TileType.TIAO, 3, 38),
      new Tile(TileType.TONG, 7, 39), new Tile(TileType.TONG, 8, 40), new Tile(TileType.TONG, 9, 41),
      new Tile(TileType.FENG, 1, 42), new Tile(TileType.FENG, 1, 43),
    ];
    ai.handTiles = tenpai.map((t) => t.clone());
    players[1].handTiles = junk13(600);
    players[3].handTiles = junk13(620);
    const threeWan = new Tile(TileType.WAN, 3, 98);
    game.setLastDiscardedTile(threeWan);
    game.setCurrentPlayerIndex(0);
    expect(RuleEngine.canHu(ai, threeWan, {}, { ghost: game.ghostTile })).to.equal(true);

    await withSearchSpy(
      async (opts) => {
        const ronOnly =
          opts.candidates.some((c) => c.type === 'ron') &&
          opts.candidates.every((c) => c.type === 'ron' || c.type === 'pass');
        if (ronOnly) {
          await rolloutMcAction({
            liveGame: opts.game,
            liveHandler: opts.handler,
            selfIndex: opts.selfIndex,
            world: liveWorld(opts.game),
            action: { type: 'pass' },
          });
          return { type: 'pass' };
        }
        return opts.fallback;
      },
      async (counter) => {
        const first = await handler.aiDeclinesRon(ai, threeWan);
        expect(first).to.equal(true);
        expect(counter.ronSearches).to.equal(1);

        AIPlayer.rolloutLock = true;
        const locked = await handler.aiDeclinesRon(ai, threeWan);
        AIPlayer.rolloutLock = false;
        expect(counter.ronSearches).to.equal(1);

        const second = await handler.aiDeclinesRon(ai, threeWan);
        expect(second).to.equal(first);
        expect(counter.ronSearches).to.equal(1);
        expect(typeof locked).to.equal('boolean');
      }
    );
  });

  it('p1 点炮每次按当前手牌重算', async () => {
    const game = new Game();
    const tenpai = [
      new Tile(TileType.WAN, 1, 31), new Tile(TileType.WAN, 2, 32),
      new Tile(TileType.WAN, 4, 33), new Tile(TileType.WAN, 5, 34), new Tile(TileType.WAN, 6, 35),
      new Tile(TileType.TIAO, 1, 36), new Tile(TileType.TIAO, 2, 37), new Tile(TileType.TIAO, 3, 38),
      new Tile(TileType.TONG, 7, 39), new Tile(TileType.TONG, 8, 40), new Tile(TileType.TONG, 9, 41),
      new Tile(TileType.FENG, 1, 42), new Tile(TileType.FENG, 1, 43),
    ];
    const players = [0, 1, 2, 3].map((i) => new AIPlayer(`AI${i}`, 'p1'));
    players.forEach((p, i) => {
      p.handTiles = (i === 2 ? tenpai : junk13(700 + i * 20)).map((t) => t.clone());
      game.addPlayer(p);
    });
    const threeWan = new Tile(TileType.WAN, 3, 98);
    const handler = new GameEventHandler(game, TileManager.getInstance(), game.getAllPlayers());
    const first = await handler.aiDeclinesRon(players[2], threeWan);
    players[2].setGhostTile(game.ghostTile);
    players[2].setVisibleDiscards(handler.collectVisibleDiscards());
    players[2].setVisibleMelds(handler.collectOpponentMeldTiles(players[2]));
    players[2].setTableInfo(handler.collectTableInfo(players[2]));
    expect(first).to.equal(!players[2].decideRon(threeWan));
    players[2].handTiles = junk13(800);
    const second = await handler.aiDeclinesRon(players[2], threeWan);
    players[2].setGhostTile(game.ghostTile);
    players[2].setVisibleDiscards(handler.collectVisibleDiscards());
    players[2].setVisibleMelds(handler.collectOpponentMeldTiles(players[2]));
    players[2].setTableInfo(handler.collectTableInfo(players[2]));
    expect(second).to.equal(!players[2].decideRon(threeWan));
  });

  it('p1 不复用上一档 p1_mc 的点炮缓存', async () => {
    const session = GameSession.create({
      mode: 'api',
      enableGhost: false,
      gameId: 'p1-mc-ron-cache-p1',
    });
    session.start();
    const game = (session as any).game as Game;
    const handler = (session as any).handler as GameEventHandler;
    const players = game.getAllPlayers();
    const ai = players[2] as AIPlayer;
    ai.setDiscardStrategy('p1_mc');
    const tenpai = [
      new Tile(TileType.WAN, 1, 31), new Tile(TileType.WAN, 2, 32),
      new Tile(TileType.WAN, 4, 33), new Tile(TileType.WAN, 5, 34), new Tile(TileType.WAN, 6, 35),
      new Tile(TileType.TIAO, 1, 36), new Tile(TileType.TIAO, 2, 37), new Tile(TileType.TIAO, 3, 38),
      new Tile(TileType.TONG, 7, 39), new Tile(TileType.TONG, 8, 40), new Tile(TileType.TONG, 9, 41),
      new Tile(TileType.FENG, 1, 42), new Tile(TileType.FENG, 1, 43),
    ];
    ai.handTiles = tenpai.map((t) => t.clone());
    players[1].handTiles = junk13(600);
    players[3].handTiles = junk13(620);
    const threeWan = new Tile(TileType.WAN, 3, 98);
    game.setLastDiscardedTile(threeWan);
    expect(RuleEngine.canHu(ai, threeWan, {}, { ghost: game.ghostTile })).to.equal(true);

    await withSearchSpy(
      () => ({ type: 'pass' }),
      async (counter) => {
        const mcDeclined = await handler.aiDeclinesRon(ai, threeWan);
        expect(mcDeclined).to.equal(true);
        expect(counter.ronSearches).to.equal(1);
        ai.setDiscardStrategy('p1');
        const p1Declined = await handler.aiDeclinesRon(ai, threeWan);
        ai.setGhostTile(game.ghostTile);
        ai.setVisibleDiscards(handler.collectVisibleDiscards());
        ai.setVisibleMelds(handler.collectOpponentMeldTiles(ai));
        ai.setTableInfo(handler.collectTableInfo(ai));
        expect(p1Declined).to.equal(!ai.decideRon(threeWan));
        expect(counter.ronSearches).to.equal(1);
      }
    );
  });

  it('新一局开始后点炮缓存清空', async () => {
    const session = GameSession.create({
      mode: 'api',
      enableGhost: false,
      gameId: 'p1-mc-ron-cache-round',
    });
    session.start();
    const game = (session as any).game as Game;
    const handler = (session as any).handler as GameEventHandler;
    const ai = game.getAllPlayers()[2] as AIPlayer;
    ai.setDiscardStrategy('p1_mc');
    const tenpai = [
      new Tile(TileType.WAN, 1, 31), new Tile(TileType.WAN, 2, 32),
      new Tile(TileType.WAN, 4, 33), new Tile(TileType.WAN, 5, 34), new Tile(TileType.WAN, 6, 35),
      new Tile(TileType.TIAO, 1, 36), new Tile(TileType.TIAO, 2, 37), new Tile(TileType.TIAO, 3, 38),
      new Tile(TileType.TONG, 7, 39), new Tile(TileType.TONG, 8, 40), new Tile(TileType.TONG, 9, 41),
      new Tile(TileType.FENG, 1, 42), new Tile(TileType.FENG, 1, 43),
    ];
    ai.handTiles = tenpai.map((t) => t.clone());
    game.getAllPlayers()[1].handTiles = junk13(600);
    game.getAllPlayers()[3].handTiles = junk13(620);
    const threeWan = new Tile(TileType.WAN, 3, 98);
    game.setLastDiscardedTile(threeWan);

    await withSearchSpy(
      (opts) => opts.fallback,
      async (counter) => {
        await handler.aiDeclinesRon(ai, threeWan);
        expect(counter.ronSearches).to.equal(1);
        handler.startGame();
        ai.setDiscardStrategy('p1_mc');
        ai.handTiles = tenpai.map((t) => t.clone());
        game.getAllPlayers()[1].handTiles = junk13(600);
        game.getAllPlayers()[3].handTiles = junk13(620);
        game.setLastDiscardedTile(threeWan);
        await handler.aiDeclinesRon(ai, threeWan);
        expect(counter.ronSearches).to.equal(2);
      }
    );
  });

  it('出牌搜索只接收接近的候选，且不超过前 3 名加上上一代那张', async () => {
    const game = new Game();
    const hand = [
      new Tile(TileType.WAN, 1, 1), new Tile(TileType.WAN, 3, 2), new Tile(TileType.WAN, 5, 3),
      new Tile(TileType.WAN, 7, 4), new Tile(TileType.WAN, 9, 5), new Tile(TileType.TIAO, 1, 6),
      new Tile(TileType.TIAO, 3, 7), new Tile(TileType.TIAO, 5, 8), new Tile(TileType.TIAO, 7, 9),
      new Tile(TileType.TIAO, 9, 10), new Tile(TileType.TONG, 1, 11), new Tile(TileType.TONG, 4, 12),
      new Tile(TileType.FENG, 1, 13), new Tile(TileType.FENG, 2, 14),
    ];
    const players = [0, 1, 2, 3].map((i) => new AIPlayer(`AI${i}`, i === 0 ? 'p1_mc' : 'p1'));
    players.forEach((p) => {
      p.handTiles = hand.map((t) => t.clone());
      game.addPlayer(p);
    });
    const handler = new GameEventHandler(game, TileManager.getInstance(), game.getAllPlayers());
    players[0].setMcTable(game, handler);
    const uniqueKinds = new Set(hand.map((t) => `${t.type}:${t.value}`)).size;
    expect(uniqueKinds).to.be.greaterThan(4);

    let seen: McAction[] | null = null;
    await withSearchSpy(
      (opts) => {
        seen = opts.candidates;
        return opts.fallback;
      },
      async () => {
        await players[0].chooseDiscardIndexMc();
      }
    );
    expect(seen).to.not.equal(null);
    expect(seen!.every((a) => a.type === 'discard')).to.equal(true);
    expect(seen!.length).to.be.at.most(4);
    expect(seen!.length).to.be.lessThan(uniqueKinds);
  });

  it('其余出牌向听都更差时，整手不搜并跟上一代', async () => {
    const game = new Game();
    const hand = [
      new Tile(TileType.WAN, 1, 1), new Tile(TileType.WAN, 2, 2), new Tile(TileType.WAN, 3, 3),
      new Tile(TileType.TIAO, 1, 4), new Tile(TileType.TIAO, 2, 5), new Tile(TileType.TIAO, 3, 6),
      new Tile(TileType.TONG, 1, 7), new Tile(TileType.TONG, 2, 8), new Tile(TileType.TONG, 3, 9),
      new Tile(TileType.WAN, 9, 10), new Tile(TileType.WAN, 9, 11),
      new Tile(TileType.TIAO, 4, 12), new Tile(TileType.TIAO, 5, 13),
      new Tile(TileType.FENG, 1, 14),
    ];
    const players = [0, 1, 2, 3].map((i) => new AIPlayer(`AI${i}`, i === 0 ? 'p1_mc' : 'p1'));
    players.forEach((p) => {
      p.handTiles = hand.map((t) => t.clone());
      game.addPlayer(p);
    });
    const handler = new GameEventHandler(game, TileManager.getInstance(), game.getAllPlayers());
    players[0].setMcTable(game, handler);
    const fallbackIndex = players[0].getAIMove();

    await withSearchSpy(
      (opts) => opts.fallback,
      async (counter) => {
        const chosen = await players[0].chooseDiscardIndexMc();
        expect(chosen).to.equal(fallbackIndex);
        expect(counter.searches).to.equal(0);
      }
    );
  });

  it('鸣牌搜索候选不被出牌前 3 名裁剪', async () => {
    const game = new Game();
    const pengHand = [
      new Tile(TileType.WAN, 1, 11), new Tile(TileType.WAN, 2, 12), new Tile(TileType.WAN, 3, 13),
      new Tile(TileType.TIAO, 4, 14), new Tile(TileType.TIAO, 5, 15), new Tile(TileType.TIAO, 6, 16),
      new Tile(TileType.TONG, 7, 17), new Tile(TileType.TONG, 9, 18),
      new Tile(TileType.FENG, 1, 19), new Tile(TileType.FENG, 1, 20),
      new Tile(TileType.FENG, 2, 21), new Tile(TileType.FENG, 2, 22),
      new Tile(TileType.FENG, 3, 23),
    ];
    const south = new Tile(TileType.FENG, 2, 99);
    const players = [0, 1, 2, 3].map((i) => new AIPlayer(`AI${i}`, i === 2 ? 'p1_mc' : 'p1'));
    players.forEach((p, i) => {
      p.handTiles = (i === 2 ? pengHand : junk13(400 + i * 20)).map((t) => t.clone());
      game.addPlayer(p);
    });
    game.setCurrentPlayerIndex(0);
    game.setLastDiscardedTile(south);
    const handler = new GameEventHandler(game, TileManager.getInstance(), game.getAllPlayers());
    players[2].setMcTable(game, handler);
    let seen: McAction[] | null = null;
    await withSearchSpy(
      (opts) => {
        seen = opts.candidates;
        return opts.fallback;
      },
      async () => {
        await players[2].decideCallMc('peng', south);
      }
    );
    expect(seen).to.not.equal(null);
    expect(seen!.some((a) => a.type === 'peng')).to.equal(true);
    expect(seen!.some((a) => a.type === 'pass')).to.equal(true);
  });
});


