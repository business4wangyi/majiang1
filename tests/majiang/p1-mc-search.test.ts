import { expect } from 'chai';
import { Game } from '../../src/majiang/core/game';
import { PlayerType } from '../../src/majiang/core/player';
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
});

