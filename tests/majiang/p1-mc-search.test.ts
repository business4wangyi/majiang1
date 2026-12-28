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
