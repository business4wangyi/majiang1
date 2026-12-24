import { expect } from 'chai';
import sinon from 'sinon';
import { Game } from '../../src/majiang/core/game';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { TileManager } from '../../src/majiang/core/tile-manager';
import { AIPlayer } from '../../src/majiang/strategy/agents/ai-player';
import { GameEventHandler } from '../../src/majiang/ui/game-event-handler';

const W = TileType.WAN;
const S = TileType.TIAO;
const P = TileType.TONG;
const F = TileType.FENG;
const J = TileType.JIAN;

let nextId = 1;
function hand(spec: Array<[TileType, number]>): Tile[] {
  return spec.map(([type, value]) => new Tile(type, value, nextId++));
}
/** 13 张互不成对、不能对 3万 / 南 作任何响应的散牌 */
const junk = (): Tile[] => hand([
  [S, 1], [S, 4], [S, 7], [P, 2], [P, 5], [P, 8], [F, 3],
  [F, 4], [J, 1], [J, 2], [J, 3], [S, 9], [P, 9],
]);

/** 0 号座位出牌；p1Seat 为 P1，其余 legacy */
function table(hands: Tile[][], p1Seat: number) {
  const game = new Game();
  hands.forEach((h, i) => {
    const p = new AIPlayer(`AI${i}`, i === p1Seat ? 'p1' : 'legacy');
    p.handTiles = h;
    game.addPlayer(p);
  });
  game.setCurrentPlayerIndex(0);
  const players = game.getAllPlayers();
  const handler = new GameEventHandler(game, TileManager.getInstance(), players);
  return { handler, players };
}

describe('P1 鸣牌流程接入', () => {
  afterEach(() => sinon.restore());

  it('P1 一向听可碰南 → 调用 handlePeng', async () => {
    const p1Hand = hand([
      [W, 1], [W, 2], [W, 3], [S, 4], [S, 5], [S, 6],
      [P, 7], [P, 9], [F, 1], [F, 1], [F, 2], [F, 2], [F, 3],
    ]);
    const { handler, players } = table([junk(), junk(), p1Hand, junk()], 2);
    const peng = sinon.stub(handler, 'handlePeng').resolves(true);
    const handled = await handler.checkOtherPlayersResponse(new Tile(F, 2, nextId++));
    expect(handled).to.equal(true);
    expect(peng.calledOnceWith(players[2])).to.equal(true);
  });

  it('P1 拒碰 3万 后，下家 legacy 仍可吃', async () => {
    // P1：33万 456条 789筒 123筒 56万，听 4万/7万，碰 3万 不降向听
    const p1Hand = hand([
      [W, 3], [W, 3], [S, 4], [S, 5], [S, 6], [P, 7], [P, 8],
      [P, 9], [P, 1], [P, 2], [P, 3], [W, 5], [W, 6],
    ]);
    const nextHand = hand([
      [W, 1], [W, 2], [S, 1], [S, 4], [S, 7], [P, 2], [P, 5],
      [P, 8], [F, 3], [F, 4], [J, 1], [J, 2], [J, 3],
    ]);
    const { handler, players } = table([junk(), nextHand, p1Hand, junk()], 2);
    const peng = sinon.stub(handler, 'handlePeng').resolves(true);
    const chi = sinon.stub(handler, 'handleChi').resolves(true);
    const handled = await handler.checkOtherPlayersResponse(new Tile(W, 3, nextId++));
    expect(handled).to.equal(true);
    expect(peng.called).to.equal(false);
    expect(chi.calledOnce).to.equal(true);
    expect(chi.firstCall.args[0]).to.equal(players[1]);
    expect(chi.firstCall.args[2]).to.equal(undefined);
  });

  it('P1 作下家吃 3万：把最优组合下标传给 handleChi', async () => {
    const p1Hand = hand([
      [W, 1], [W, 1], [W, 2], [W, 4], [S, 7], [S, 8], [S, 9],
      [P, 1], [P, 2], [P, 3], [F, 1], [F, 1], [F, 4],
    ]);
    const { handler, players } = table([junk(), p1Hand, junk(), junk()], 1);
    const chi = sinon.stub(handler, 'handleChi').resolves(true);
    await handler.checkOtherPlayersResponse(new Tile(W, 3, nextId++));
    expect(chi.calledOnce).to.equal(true);
    expect(chi.firstCall.args[0]).to.equal(players[1]);
    expect(chi.firstCall.args[2]).to.equal(1);
  });

  it('P1 暗杠会升向听 → checkSpecialActions 不杠', async () => {
    const p1Hand = hand([
      [W, 1], [W, 1], [W, 1], [W, 1], [W, 2], [W, 3], [S, 4],
      [S, 5], [S, 6], [P, 7], [P, 8], [P, 9], [F, 1], [F, 2],
    ]);
    const { handler, players } = table([p1Hand, junk(), junk(), junk()], 0);
    players[0].lastDrawnTile = p1Hand[13];
    const gang = sinon.stub(handler, 'handleGang').resolves(true);
    const handled = await handler.checkSpecialActions(players[0]);
    expect(handled).to.equal(false);
    expect(gang.called).to.equal(false);
  });
});
