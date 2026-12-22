import { expect } from 'chai';
import sinon from 'sinon';
import { GameState } from '../../src/majiang/core/game';
import { PlayerType } from '../../src/majiang/core/player';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import { FengValue, Tile, TileType } from '../../src/majiang/core/tile';
import { GameSession, SessionActionError } from '../../src/majiang/session/game-session';
import * as input from '../../src/majiang/ui/input';
import { setAutoPlayMode } from '../../src/majiang/config/runtime-state';

describe('自动托管 auto-host（Session 托管环）', function () {
  this.timeout(60000);

  let consoleLogStub: sinon.SinonStub;
  let askQuestionStub: sinon.SinonStub;

  beforeEach(() => {
    consoleLogStub = sinon.stub(console, 'log');
    askQuestionStub = sinon.stub(input, 'askQuestion').resolves('n');
    setAutoPlayMode(false);
  });

  afterEach(() => {
    consoleLogStub.restore();
    askQuestionStub.restore();
  });

  it('快照默认 autoHost=false，且含 canEnableAutoHost 布尔字段', () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-snap-default',
      fixture: 'discard-ready',
    });
    session.start();
    const snap = session.getTableSnapshot();
    expect(snap).to.have.property('autoHost', false);
    expect(snap).to.have.property('canEnableAutoHost');
    expect(snap.canEnableAutoHost).to.be.a('boolean');
  });

  it('tsumo-ready：可开托管；未开时能胡不自动终局', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-no-auto-hu',
      fixture: 'tsumo-ready',
    });
    session.start();
    const before = session.getTableSnapshot();
    expect(before.canEnableAutoHost).to.equal(true);
    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(true);
    expect(before.phase).to.equal('player_turn');
    expect(session.getState()).to.not.equal(GameState.ENDED);
  });

  it('向听不为 0 时 enabled:true → SessionActionError 400，autoHost 仍为 false', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-reject',
      fixture: 'discard-ready',
    });
    session.start();
    const human = session.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN)!;
    // discard-ready 手牌随机；一律换成高向听散牌，避免偶发听牌与「14 一万→向听 0」陷阱
    const { Tile, TileType, FengValue } = await import('../../src/majiang/core/tile');
    human.handTiles = [
      new Tile(TileType.WAN, 1, 8001),
      new Tile(TileType.WAN, 4, 8002),
      new Tile(TileType.WAN, 7, 8003),
      new Tile(TileType.TIAO, 1, 8004),
      new Tile(TileType.TIAO, 4, 8005),
      new Tile(TileType.TIAO, 7, 8006),
      new Tile(TileType.TONG, 1, 8007),
      new Tile(TileType.TONG, 4, 8008),
      new Tile(TileType.TONG, 7, 8009),
      new Tile(TileType.FENG, FengValue.DONG, 8010),
      new Tile(TileType.FENG, FengValue.NAN, 8011),
      new Tile(TileType.FENG, FengValue.XI, 8012),
      new Tile(TileType.FENG, FengValue.BEI, 8013),
      new Tile(TileType.WAN, 2, 8014),
    ];
    expect(RuleEngine.calculateShanten(human)).to.not.equal(0);
    expect(session.getTableSnapshot().canEnableAutoHost).to.equal(false);

    const fp = session.fingerprint();
    let err: unknown;
    try {
      await session.applyAction({ id: 'auto_host', enabled: true });
    } catch (e) {
      err = e;
    }
    expect(err).to.be.instanceOf(SessionActionError);
    expect((err as SessionActionError).statusCode).to.equal(400);
    expect(session.getTableSnapshot().autoHost).to.equal(false);
    expect(session.fingerprint()).to.equal(fp);
  });

  it('已听时可开关：enabled true → autoHost true；再 false → 关闭', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-toggle',
      fixture: 'tsumo-ready',
    });
    session.start();
    expect(session.getTableSnapshot().canEnableAutoHost).to.equal(true);

    // Task 2 阶段：开托管只改标志（Task 3 前环未接，不会自动胡）
    // 若 Task 3 已合并，本用例改为「开后立刻终局」见 Task 3/4
    const on = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(on.autoHost).to.equal(true);

    // 若环已接通且已终局，关托管应 400 或不可关——Task 4 用未终局夹具覆盖「可关」
    if (session.getState() !== GameState.ENDED) {
      const off = await session.applyAction({ id: 'auto_host', enabled: false });
      expect(off.autoHost).to.equal(false);
    }
  });

  it('tsumo-ready：开托管后无需人手 hu，对局进入 ended', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-auto-tsumo',
      fixture: 'tsumo-ready',
    });
    session.start();
    const snap = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(snap.autoHost).to.equal(true);
    expect(snap.phase).to.equal('ended');
    expect(session.getState()).to.equal(GameState.ENDED);
  });

  it('hu-ready：开托管后响应窗自动荣和至 ended', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-auto-ron',
      fixture: 'hu-ready',
    });
    session.start();
    const snap = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(snap.phase).to.equal('ended');
    expect(session.getState()).to.equal(GameState.ENDED);
  });

  it('ting-discard-ready：开托管后无需人手 discard，推进至 ended（流局或胡）', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-ting-discard',
      fixture: 'ting-discard-ready',
    });
    session.start();
    const before = session.getTableSnapshot();
    expect(before.canEnableAutoHost).to.equal(true);
    expect(before.availableActions.some((a) => a.id === 'discard' && a.available)).to.equal(true);
    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(false);

    const snap = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(snap.phase).to.equal('ended');
  });

  it('关托管：enabled false 后 autoHost=false，且不再自动执行', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-off-meta',
      fixture: 'ting-off-ready',
    });
    session.start();
    const on = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(on.phase).to.not.equal('ended');
    expect(session.getState()).to.not.equal(GameState.ENDED);
    expect(on.autoHost).to.equal(true);

    const off = await session.applyAction({ id: 'auto_host', enabled: false });
    expect(off.autoHost).to.equal(false);
    expect(off.phase).to.not.equal('ended');
    const fp = session.fingerprint();
    await new Promise((r) => setTimeout(r, 20));
    expect(session.fingerprint()).to.equal(fp);
  });

  it('托管中拒绝人手 peng/discard；关托管仍可关', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-reject-manual',
      fixture: 'ting-off-ready',
    });
    session.start();
    const on = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(on.autoHost).to.equal(true);
    expect(session.getState()).to.not.equal(GameState.ENDED);

    const fp = session.fingerprint();
    for (const id of ['peng', 'discard'] as const) {
      let err: unknown;
      try {
        await session.applyAction({ id });
      } catch (e) {
        err = e;
      }
      expect(err).to.be.instanceOf(SessionActionError);
      expect((err as SessionActionError).statusCode).to.equal(400);
      expect((err as SessionActionError).message).to.match(/托管中/);
    }
    expect(session.fingerprint()).to.equal(fp);
    expect(session.getTableSnapshot().autoHost).to.equal(true);

    const off = await session.applyAction({ id: 'auto_host', enabled: false });
    expect(off.autoHost).to.equal(false);
  });

  it('ting-peng-ready：托管中响应窗不能胡 → 自动过，未形成人类碰', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-auto-pass',
      fixture: 'ting-peng-ready',
    });
    session.start();
    const before = session.getTableSnapshot();
    expect(before.phase).to.equal('response_window');
    expect(before.canEnableAutoHost).to.equal(true);
    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(false);
    expect(before.availableActions.some((a) => a.id === 'peng' && a.available)).to.equal(true);

    const after = await session.applyAction({ id: 'auto_host', enabled: true });
    const human = session.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN)!;
    expect(human.revealedSets.some((s) => s.type === 'PENG')).to.equal(false);
    expect(after.phase).to.not.equal('response_window');
  });

  it('快照 autoHost 与 canEnableAutoHost 与开关一致', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-fields',
      fixture: 'ting-off-ready',
    });
    session.start();
    expect(session.getTableSnapshot().autoHost).to.equal(false);
    expect(session.getTableSnapshot().canEnableAutoHost).to.equal(true);
    const on = await session.applyAction({ id: 'auto_host', enabled: true });
    expect(on.phase).to.not.equal('ended');
    expect(on.autoHost).to.equal(true);
    expect(on.canEnableAutoHost).to.equal(true);
  });

  it('有副露且手牌已听（对倒）时 canEnableAutoHost 为 true', () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'ah-melds-ting',
    });
    session.start();
    const human = session.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN)!;
    human.revealedSets = [
      {
        type: 'PENG',
        tiles: [
          new Tile(TileType.WAN, 9, 9901),
          new Tile(TileType.WAN, 9, 9902),
          new Tile(TileType.WAN, 9, 9903),
        ],
      },
      {
        type: 'PENG',
        tiles: [
          new Tile(TileType.FENG, FengValue.DONG, 9904),
          new Tile(TileType.FENG, FengValue.DONG, 9905),
          new Tile(TileType.FENG, FengValue.DONG, 9906),
        ],
      },
    ];
    human.handTiles = [
      new Tile(TileType.WAN, 4, 9911),
      new Tile(TileType.WAN, 4, 9912),
      new Tile(TileType.WAN, 6, 9913),
      new Tile(TileType.WAN, 6, 9914),
      new Tile(TileType.TIAO, 5, 9915),
      new Tile(TileType.TIAO, 6, 9916),
      new Tile(TileType.TIAO, 7, 9917),
      new Tile(TileType.TIAO, 2, 9918),
    ];
    expect(RuleEngine.calculateShanten(human)).to.equal(0);
    expect(session.getTableSnapshot().canEnableAutoHost).to.equal(true);
  });

  it('api-bridge：auto_host 请求体包含 enabled', () => {
    const fs = require('fs');
    const path = require('path');
    const bridge = fs.readFileSync(
      path.join(__dirname, '../../docs/majiang/web-ui-prototype/api-bridge.js'),
      'utf8'
    );
    expect(bridge).to.match(/auto_host/);
    expect(bridge).to.match(/enabled/);
  });
});
