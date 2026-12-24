import { expect } from 'chai';
import sinon from 'sinon';
import { Game, GameState } from '../../../src/majiang/core/game';
import { Player, PlayerState, PlayerType } from '../../../src/majiang/core/player';
import { Tile, TileType } from '../../../src/majiang/core/tile';
import { TileManager } from '../../../src/majiang/core/tile-manager';
import { WinConditions } from '../../../src/majiang/core/win-conditions/win-conditions-main';
import { GameEventHandler } from '../../../src/majiang/ui/game-event-handler';
import { GameSession, SessionActionError } from '../../../src/majiang/session/game-session';
import { setAutoPlayMode } from '../../../src/majiang/config/runtime-state';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** PF-TBL-23 Web 限时 + GAP-10/11 修复回归 */
describe('出牌限时与缺陷修复', function () {
  this.timeout(30000);
  let logStub: sinon.SinonStub;

  beforeEach(() => {
    logStub = sinon.stub(console, 'log');
    setAutoPlayMode(false);
  });
  afterEach(() => logStub.restore());

  it('出牌超时：服务端打出刚摸的牌', async () => {
    const session = GameSession.create({ mode: 'api', gameId: 'timeout-discard', turnTimeoutMs: 1 });
    session.start();
    const before = session.getTableSnapshot();
    expect(before.phase).to.equal('player_turn');
    expect(before.drawnTileIndex).to.be.a('number');
    const drawn = before.selfHand[before.drawnTileIndex!];
    await sleep(5);

    await session.applyAction({ id: 'timeout' });
    const east = session.game.getAllPlayers()[0];
    expect(east.discardedTiles.map((t) => t.toString())).to.include(drawn);
  });

  it('响应超时：等于过', async () => {
    const session = GameSession.create({ mode: 'api', gameId: 'timeout-pass', fixture: 'pass-ready', turnTimeoutMs: 1 });
    session.start();
    expect(session.getTableSnapshot().phase).to.equal('response_window');
    await sleep(5);

    const after = await session.applyAction({ id: 'timeout' });
    expect(after.replay.timeline.some((e) => e.text.includes('选择过'))).to.equal(true);
  });

  it('未到时间提交 timeout 被拒；限时 0 不下发倒计时', async () => {
    const timed = GameSession.create({ mode: 'api', gameId: 'timeout-early' });
    timed.start();
    expect(timed.getTableSnapshot().responseContext.remainingMs).to.be.greaterThan(10000);
    let err: unknown;
    try {
      await timed.applyAction({ id: 'timeout' });
    } catch (e) {
      err = e;
    }
    expect(err).to.be.instanceOf(SessionActionError);

    const untimed = GameSession.create({ mode: 'api', gameId: 'timeout-off', turnTimeoutMs: 0 });
    untimed.start();
    expect(untimed.getTableSnapshot().responseContext.remainingMs).to.equal(null);
  });

  it('GAP-11：杠上开花作主番时不再重复加分', () => {
    const p = new Player(0, '东', PlayerType.AI);
    let id = 7000;
    const t = (type: TileType, v: number) => new Tile(type, v, id++);
    p.handTiles = [
      t(TileType.WAN, 1), t(TileType.WAN, 2), t(TileType.WAN, 3),
      t(TileType.WAN, 4), t(TileType.WAN, 5), t(TileType.WAN, 6),
      t(TileType.WAN, 7), t(TileType.WAN, 8), t(TileType.WAN, 9),
      t(TileType.TONG, 1), t(TileType.TONG, 2), t(TileType.TONG, 3),
      t(TileType.FENG, 1), t(TileType.FENG, 1),
    ];
    const detail = WinConditions.calculateScore(p, { isDrawn: true, isAfterKong: true });
    const names = [detail.description, ...detail.scoreDetails.additionalScores.map((a) => a.name)];
    expect(names.filter((n) => n.startsWith('杠上开花'))).to.have.length(1);
  });

  it('GAP-08：CLI / 自动对弈补杠可被抢时当场结算，不停在响应窗', async () => {
    const game = new Game();
    game.setupPlayers(true);
    const wall = TileManager.getInstance();
    wall.reset();
    const handler = new GameEventHandler(game, wall);
    game.setState(GameState.PLAYING);
    let id = 8000;
    const t = (type: TileType, v: number) => new Tile(type, v, id++);
    const [declarer, robber] = game.getAllPlayers();
    game.setCurrentPlayerIndex(0);
    robber.handTiles = [
      t(TileType.WAN, 1), t(TileType.WAN, 2), t(TileType.WAN, 3),
      t(TileType.WAN, 4), t(TileType.WAN, 6),
      t(TileType.WAN, 7), t(TileType.WAN, 8), t(TileType.WAN, 9),
      t(TileType.TONG, 1), t(TileType.TONG, 2), t(TileType.TONG, 3),
      t(TileType.FENG, 1), t(TileType.FENG, 1),
    ];
    const kongTile = t(TileType.WAN, 5);
    declarer.revealedSets = [{ type: 'PENG', tiles: [t(TileType.WAN, 5), t(TileType.WAN, 5), t(TileType.WAN, 5)] }];
    declarer.handTiles = [kongTile, t(TileType.TIAO, 1), t(TileType.TIAO, 2)];

    await handler.handleBuGang(declarer);
    expect(game.state).to.equal(GameState.ENDED);
    expect(robber.state).to.equal(PlayerState.WON);
  });

  it('GAP-10：庄家每局轮转并先摸', () => {
    const game = new Game();
    game.setupPlayers(true);
    const handler = new GameEventHandler(game, TileManager.getInstance());
    handler.startGame();
    expect(game.currentPlayerIndex).to.equal(0);
    game.reset();
    handler.startGame();
    expect(game.currentPlayerIndex).to.equal(1);
    expect(game.getAllPlayers()[1].handTiles).to.have.length(14);
  });
});
