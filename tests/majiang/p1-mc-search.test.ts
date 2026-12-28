import { expect } from 'chai';
import { GameSession } from '../../src/majiang/session/game-session';
import { buildMcPublicView } from '../../src/majiang/strategy/mc/p1-mc-public-view';
import { determinizeMcWorld } from '../../src/majiang/strategy/mc/p1-mc-determinize';
import { listDiscardCandidates } from '../../src/majiang/strategy/mc/p1-mc-candidates';
import { rolloutMcAction } from '../../src/majiang/strategy/mc/p1-mc-rollout';

describe('p1_mc 模拟', () => {
  it('模拟结束后现场牌山剩余张数与模拟前一致', async () => {
    const session = GameSession.create({ mode: 'api', enableGhost: false });
    session.start();
    const game = (session as any).game;
    const handler = (session as any).handler;
    const before = game.getRemainingTiles();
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
  });
});
