import { expect } from 'chai';
import sinon from 'sinon';
import { Game, GameState } from '../../src/majiang/core/game';
import { PlayerState, PlayerType } from '../../src/majiang/core/player';
import { FengValue, Tile, TileType } from '../../src/majiang/core/tile';
import { TileManager } from '../../src/majiang/core/tile-manager';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import { GameSession } from '../../src/majiang/session/game-session';
import { GameEventHandler } from '../../src/majiang/ui/game-event-handler';
import * as input from '../../src/majiang/ui/input';
import { setAutoPlayMode } from '../../src/majiang/config/runtime-state';

describe('分数结算（API 胡牌后座位分不得全 0）', function () {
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

  it('fixture=hu-ready：点胡后 seats/resultSummary 分数与 delta 均非全 0，且座位分与 total 对齐', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'score-hu-ready',
      fixture: 'hu-ready',
    });
    session.start();

    let snap = session.getTableSnapshot();
    expect(snap.phase).to.equal('response_window');
    const hu = snap.availableActions.find((a) => a.id === 'hu' && a.available);
    expect(hu, 'hu-ready 应可胡').to.exist;

    snap = await session.applyAction({ id: 'hu' });
    expect(snap.phase).to.equal('ended');
    expect(session.getState()).to.equal(GameState.ENDED);

    const seatScores = snap.seats.map((s) => s.score);
    expect(
      seatScores.some((s) => s !== 0),
      `胡牌后座位分不应全 0，实际=${JSON.stringify(seatScores)}`
    ).to.equal(true);

    const summary = snap.resultSummary;
    expect(summary).to.not.equal(null);
    expect(summary!.type).to.be.oneOf(['tsumo', 'ron']);
    expect(summary!.rows.some((r) => r.delta !== '0')).to.equal(true);
    expect(summary!.rows.some((r) => r.delta.startsWith('+'))).to.equal(true);
    expect(summary!.rows.some((r) => r.delta.startsWith('-'))).to.equal(true);
    // F-Result fix：实机路径须透传胡牌牌面与番型行（会话层，非 UI 自造）
    expect(summary!.winningTiles, '须有胡牌牌面').to.be.an('array').that.is.not.empty;
    expect(summary!.fanLines, '须有番型行').to.be.an('array').that.is.not.empty;
    expect(summary!.fanLines![0]).to.include.keys('name', 'mul');

    for (const row of summary!.rows) {
      const seat = snap.seats.find((s) => s.name === row.player);
      expect(seat, `缺少座位 ${row.player}`).to.exist;
      expect(seat!.score).to.equal(row.total);
    }

    const human = session.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN)!;
    expect(human.score).to.be.greaterThan(0);
  });

  it('fixture=hu-ready：荣和零和（各家 delta 之和为 0，且非全 0）', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'score-zero-sum',
      fixture: 'hu-ready',
    });
    session.start();
    const ended = await session.applyAction({ id: 'hu' });
    expect(ended.resultSummary!.type).to.equal('ron');
    const deltas = ended.resultSummary!.rows.map((r) => Number(r.delta));
    expect(deltas.some((d) => d !== 0)).to.equal(true);
    expect(deltas.reduce((a, b) => a + b, 0)).to.equal(0);
  });

  it('fixture=tsumo-ready：自摸后 resultSummary.type=tsumo，分数非全 0 且零和', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'score-tsumo-ready',
      fixture: 'tsumo-ready',
    });
    session.start();
    const before = session.getTableSnapshot();
    expect(before.phase).to.equal('player_turn');
    expect(before.availableActions.some((a) => a.id === 'hu' && a.available)).to.equal(true);

    await session.applyAction({ id: 'hu' });
    const snap = session.getTableSnapshot();
    expect(snap.phase).to.equal('ended');
    expect(snap.resultSummary?.type).to.equal('tsumo');
    expect(snap.resultSummary?.winningTiles, '自摸须有胡牌牌面').to.be.an('array').that.is.not.empty;
    expect(snap.resultSummary?.fanLines, '自摸须有番型行').to.be.an('array').that.is.not.empty;
    expect(snap.resultSummary?.winningTile, '自摸应有进张').to.be.a('string').that.is.not.empty;
    const deltas = (snap.resultSummary?.rows || []).map((r) => Number(r.delta));
    expect(deltas.some((d) => d !== 0)).to.equal(true);
    expect(deltas.reduce((a, b) => a + b, 0)).to.equal(0);
  });

  it('fixture=draw-ready：开局即 ended/draw，delta 全 0', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'score-draw-ready',
      fixture: 'draw-ready',
    });
    session.start();
    const snap = session.getTableSnapshot();
    expect(snap.phase).to.equal('ended');
    expect(snap.resultSummary?.type).to.equal('draw');
    const deltas = (snap.resultSummary?.rows || []).map((r) => String(r.delta));
    expect(deltas.length).to.be.at.least(4);
    expect(deltas.every((d) => d === '0' || d === '+0')).to.equal(true);
  });

  it('fixture=hu-ready：荣和 resultSummary 须标点炮方（界面放炮人）', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'score-ron-discarder-role',
      fixture: 'hu-ready',
    });
    session.start();
    const ended = await session.applyAction({ id: 'hu' });
    expect(ended.resultSummary!.type).to.equal('ron');
    const discarder = ended.resultSummary!.rows.find((r) => r.role === '点炮方');
    expect(discarder, '荣和须有点炮方行，否则 UI 显示放炮：未知').to.exist;
    expect(String(discarder!.delta).startsWith('-')).to.equal(true);
  });

  it('自摸经 handlePlayerHu：kind=tsumo；ENDED 后未显式 settle 时 getTableSnapshot 须补结算', () => {
    const game = new Game();
    game.setupPlayers(true);
    const wall = TileManager.getInstance();
    wall.reset();
    const handler = new GameEventHandler(game, wall);
    game.setState(GameState.PLAYING);
    game.setCurrentPlayerIndex(0);

    const winner = game.getAllPlayers()[0];
    winner.handTiles = [
      new Tile(TileType.WAN, 1, 9701),
      new Tile(TileType.WAN, 1, 9702),
      new Tile(TileType.WAN, 1, 9703),
      new Tile(TileType.WAN, 2, 9704),
      new Tile(TileType.WAN, 3, 9705),
      new Tile(TileType.WAN, 4, 9706),
      new Tile(TileType.TIAO, 3, 9707),
      new Tile(TileType.TIAO, 4, 9708),
      new Tile(TileType.TIAO, 5, 9709),
      new Tile(TileType.TONG, 7, 9710),
      new Tile(TileType.TONG, 8, 9711),
      new Tile(TileType.TONG, 9, 9712),
      new Tile(TileType.FENG, FengValue.DONG, 9713),
      new Tile(TileType.FENG, FengValue.DONG, 9714),
    ];
    expect(RuleEngine.canHu(winner, null, { isDrawn: true })).to.equal(true);

    handler.handlePlayerHu(winner, null);
    expect(game.state).to.equal(GameState.ENDED);
    expect(winner.state).to.equal(PlayerState.WON);
    expect(handler.getLastWinKind()).to.equal('tsumo');

    // 模拟 API 在 nextTurn 自摸后漏调 markWinnerStats：只靠快照入口补结算
    const session = GameSession.create({ mode: 'api', gameId: 'draw-miss-settle' });
    (session as any).game = game;
    (session as any).handler = handler;
    (session as any).started = true;

    const snap = session.getTableSnapshot();
    expect(snap.phase).to.equal('ended');
    expect(snap.resultSummary?.type).to.equal('tsumo');
    const deltas = (snap.resultSummary?.rows || []).map((r) => Number(r.delta));
    expect(deltas.some((d) => d !== 0), `自摸漏结算应被补上，实际 delta=${JSON.stringify(deltas)}`).to.equal(
      true
    );
  });

  it('人类 currentPlayerDraw 可胡时不自动结算，须留胡按钮', () => {
    const game = new Game();
    game.setupPlayers(false); // false=东家人类；true 全是 AI
    const wall = TileManager.getInstance();
    wall.reset();
    const handler = new GameEventHandler(game, wall);
    game.setState(GameState.PLAYING);
    game.setCurrentPlayerIndex(0);

    const human = game.getAllPlayers()[0];
    expect(human.type).to.equal(PlayerType.HUMAN);
    human.handTiles = [
      new Tile(TileType.WAN, 1, 9801),
      new Tile(TileType.WAN, 1, 9802),
      new Tile(TileType.WAN, 1, 9803),
      new Tile(TileType.WAN, 2, 9804),
      new Tile(TileType.WAN, 3, 9805),
      new Tile(TileType.WAN, 4, 9806),
      new Tile(TileType.TIAO, 3, 9807),
      new Tile(TileType.TIAO, 4, 9808),
      new Tile(TileType.TIAO, 5, 9809),
      new Tile(TileType.TONG, 7, 9810),
      new Tile(TileType.TONG, 8, 9811),
      new Tile(TileType.TONG, 9, 9812),
      new Tile(TileType.FENG, FengValue.DONG, 9813),
    ];
    const winTile = new Tile(TileType.FENG, FengValue.DONG, 9814);
    const drawStub = sinon.stub(handler, 'drawTileForPlayer').callsFake((player: any) => {
      player.handTiles.push(winTile);
      player.lastDrawnTile = winTile;
      return winTile;
    });

    handler.currentPlayerDraw();
    drawStub.restore();

    expect(game.state).to.equal(GameState.PLAYING);
    expect(human.state).to.not.equal(PlayerState.WON);
    expect(RuleEngine.canHu(human, null, { isDrawn: true })).to.equal(true);
  });

  it('AI currentPlayerDraw 自摸须走 handlePlayerHu（写入 tsumo）', () => {
    const game = new Game();
    game.setupPlayers(true);
    const wall = TileManager.getInstance();
    wall.reset();
    const handler = new GameEventHandler(game, wall);
    game.setState(GameState.PLAYING);
    game.setCurrentPlayerIndex(1);

    const ai = game.getAllPlayers()[1];
    expect(ai.type).to.equal(PlayerType.AI);
    ai.handTiles = [
      new Tile(TileType.WAN, 1, 9901),
      new Tile(TileType.WAN, 1, 9902),
      new Tile(TileType.WAN, 1, 9903),
      new Tile(TileType.WAN, 2, 9904),
      new Tile(TileType.WAN, 3, 9905),
      new Tile(TileType.WAN, 4, 9906),
      new Tile(TileType.TIAO, 3, 9907),
      new Tile(TileType.TIAO, 4, 9908),
      new Tile(TileType.TIAO, 5, 9909),
      new Tile(TileType.TONG, 7, 9910),
      new Tile(TileType.TONG, 8, 9911),
      new Tile(TileType.TONG, 9, 9912),
      new Tile(TileType.FENG, FengValue.DONG, 9913),
    ];
    const winTile = new Tile(TileType.FENG, FengValue.DONG, 9914);
    const drawStub = sinon.stub(handler, 'drawTileForPlayer').callsFake((player: any) => {
      player.handTiles.push(winTile);
      player.lastDrawnTile = winTile;
      return winTile;
    });

    handler.currentPlayerDraw();
    drawStub.restore();

    expect(game.state).to.equal(GameState.ENDED);
    expect(ai.state).to.equal(PlayerState.WON);
    expect(handler.getLastWinKind(), '摸牌自摸不得默认成 ron/点炮').to.equal('tsumo');
  });

  it('鸡胡点炮单位分 2；自摸结算赢家 +6；番名用鸡胡非长描述', () => {
    const game = new Game();
    game.setupPlayers(false);
    const wall = TileManager.getInstance();
    wall.reset();
    const handler = new GameEventHandler(game, wall);
    game.setState(GameState.PLAYING);
    game.setCurrentPlayerIndex(0);

    const winner = game.getAllPlayers()[0];
    winner.handTiles = [
      new Tile(TileType.WAN, 1, 9701),
      new Tile(TileType.WAN, 1, 9702),
      new Tile(TileType.WAN, 1, 9703),
      new Tile(TileType.WAN, 2, 9704),
      new Tile(TileType.WAN, 3, 9705),
      new Tile(TileType.WAN, 4, 9706),
      new Tile(TileType.TIAO, 3, 9707),
      new Tile(TileType.TIAO, 4, 9708),
      new Tile(TileType.TIAO, 5, 9709),
      new Tile(TileType.TONG, 7, 9710),
      new Tile(TileType.TONG, 8, 9711),
      new Tile(TileType.TONG, 9, 9712),
      new Tile(TileType.FENG, FengValue.DONG, 9713),
      new Tile(TileType.FENG, FengValue.DONG, 9714),
    ];
    handler.handlePlayerHu(winner, null);
    handler.settleEndedRound();

    const fans = handler.getLastWinPresentation()?.fanLines || [];
    expect(fans.some((f) => f.name === '鸡胡')).to.equal(true);
    expect(fans.some((f) => String(f.name).includes('四组顺子'))).to.equal(false);
    expect(fans.some((f) => f.name === '自摸' && f.mul === '×3')).to.equal(true);
    expect(winner.lastRoundDelta).to.equal(6);
  });
});
