import { expect } from 'chai';
import sinon from 'sinon';
import { GameState } from '../../src/majiang/core/game';
import { PlayerState, PlayerType } from '../../src/majiang/core/player';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { TileManager } from '../../src/majiang/core/tile-manager';
import { GameEventHandler } from '../../src/majiang/ui/game-event-handler';
import { GameSession } from '../../src/majiang/session/game-session';
import * as input from '../../src/majiang/ui/input';
import { setAutoPlayMode } from '../../src/majiang/config/runtime-state';

/**
 * F-Table fix：补杠→抢杠胡响应窗真路径（非手工注入 isRobbingKong）
 * 开窗须经 handleBuGang；会话 applyAction 胡=抢杠胡、过=补杠落地。
 */
describe('F-Table 抢杠胡 session 真路径', function () {
  this.timeout(60000);

  let consoleLogStub: sinon.SinonStub;
  let askStub: sinon.SinonStub;
  let nextId = 9000;

  function t(type: TileType, value: number): Tile {
    return new Tile(type, value, nextId++);
  }

  /** 13 张听 5 万（平胡） */
  function dealHumanListening5Wan(human: { handTiles: Tile[] }): Tile {
    human.handTiles = [
      t(TileType.WAN, 1), t(TileType.WAN, 2), t(TileType.WAN, 3),
      t(TileType.WAN, 4), t(TileType.WAN, 6),
      t(TileType.WAN, 7), t(TileType.WAN, 8), t(TileType.WAN, 9),
      t(TileType.TONG, 1), t(TileType.TONG, 2), t(TileType.TONG, 3),
      t(TileType.FENG, 1), t(TileType.FENG, 1),
    ];
    return t(TileType.WAN, 5);
  }

  /**
   * 经 handleBuGang 开窗：AI 南家补杠 5 万，人类可抢。
   * 不手工写 pendingAction.isRobbingKong。
   */
  async function openRobKongViaBuGang(session: GameSession): Promise<Tile> {
    const players = session.game.getAllPlayers();
    const human = players.find((p) => p.type === PlayerType.HUMAN)!;
    const declarer = players[1]; // 南家 AI
    expect(declarer.type).to.equal(PlayerType.AI);

    const kongTile = dealHumanListening5Wan(human);
    declarer.revealedSets = [{
      type: 'PENG',
      tiles: [t(TileType.WAN, 5), t(TileType.WAN, 5), t(TileType.WAN, 5)],
    }];
    declarer.handTiles = [
      kongTile,
      t(TileType.TIAO, 1), t(TileType.TIAO, 2), t(TileType.TIAO, 3),
      t(TileType.TONG, 4), t(TileType.TONG, 5), t(TileType.TONG, 6),
      t(TileType.FENG, 2), t(TileType.FENG, 3),
      t(TileType.JIAN, 2), t(TileType.JIAN, 3),
    ];

    session.game.setCurrentPlayerIndex(1);
    session.game.setState(GameState.PLAYING);
    session.game.setPendingAction(null);

    // 同一 Game：走 handleBuGang 真路径开窗（与 session.handler 共享 pending）
    const opener = new GameEventHandler(session.game, TileManager.getInstance());
    opener.sessionDrivesHuman = true;
    const ok = await opener.handleBuGang(declarer);
    expect(ok).to.equal(true);
    return kongTile;
  }

  beforeEach(() => {
    nextId = 9000;
    consoleLogStub = sinon.stub(console, 'log');
    askStub = sinon.stub(input, 'askQuestion').resolves('n');
    setAutoPlayMode(false);
  });

  afterEach(() => {
    consoleLogStub.restore();
    askStub.restore();
  });

  it('补杠可抢 → WAITING_ACTION + isRobbingKong + 快照仅胡/过且文案抢杠胡', async () => {
    const session = GameSession.create({ mode: 'api', gameId: 'rob-kong-window' });
    session.start();
    await openRobKongViaBuGang(session);

    expect(session.game.state).to.equal(GameState.WAITING_ACTION);
    expect(session.game.pendingAction).to.exist;
    expect(session.game.pendingAction!.isRobbingKong).to.equal(true);
    expect(session.game.pendingAction!.allowedActions.map(String)).to.deep.equal(['胡', '过']);

    const snap = session.getTableSnapshot();
    expect(snap.phase).to.equal('response_window');
    expect(snap.isRobbingKong).to.equal(true);
    const available = snap.availableActions.filter((a) => a.available).map((a) => a.id);
    expect(available).to.have.members(['hu', 'pass']);
    expect(available).to.not.include('peng');
    expect(available).to.not.include('gang');
    expect(available).to.not.include('chi');
    const hu = snap.availableActions.find((a) => a.id === 'hu' && a.available);
    expect(hu!.label).to.equal('抢杠胡');
  });

  it('选胡：抢杠胡成立，补杠不落地，点炮类终局', async () => {
    const session = GameSession.create({ mode: 'api', gameId: 'rob-kong-hu' });
    session.start();
    const kongTile = await openRobKongViaBuGang(session);
    const players = session.game.getAllPlayers();
    const human = players.find((p) => p.type === PlayerType.HUMAN)!;
    const declarer = players[1];

    const after = await session.applyAction({ id: 'hu' });
    expect(after.phase).to.equal('ended');
    expect(declarer.revealedSets[0].type).to.equal('PENG');
    expect(declarer.revealedSets[0].tiles).to.have.length(3);
    expect(declarer.handTiles.some((x) => x.id === kongTile.id)).to.equal(false);
    expect(human.handTiles.some((x) => x.id === kongTile.id)).to.equal(true);
    expect(human.state).to.equal(PlayerState.WON);
    expect(session.game.state).to.equal(GameState.ENDED);
  });

  it('选过：补杠落地，抢家未胡', async function () {
    this.timeout(30000);
    setAutoPlayMode(true); // AI 出牌延迟压到 1~5ms
    const session = GameSession.create({ mode: 'api', gameId: 'rob-kong-pass' });
    session.start();
    const kongTile = await openRobKongViaBuGang(session);
    const players = session.game.getAllPlayers();
    const human = players.find((p) => p.type === PlayerType.HUMAN)!;
    const declarer = players[1];

    // 其余座位给满手，避免续走时手牌异常 process.exit
    for (const p of players) {
      if (p === human) continue;
      while (p.handTiles.length < 13) {
        p.handTiles.push(t(TileType.TIAO, (p.handTiles.length % 9) + 1));
      }
    }
    // 杠家：碰 3 + 手牌（含第四张），补杠摸打后张数合法
    while (declarer.handTiles.length < 11) {
      declarer.handTiles.push(t(TileType.TONG, (declarer.handTiles.length % 9) + 1));
    }

    await session.applyAction({ id: 'pass' });
    expect(declarer.revealedSets.some((s) => s.type === 'GANG')).to.equal(true);
    expect(declarer.handTiles.some((x) => x.id === kongTile.id)).to.equal(false);
    expect(human.state).to.not.equal(PlayerState.WON);
    // 抢杠窗须关闭；续走后可能另开普通弃牌响应窗，但不得仍是 isRobbingKong
    expect(session.game.pendingAction?.isRobbingKong).to.not.equal(true);
  });
});
