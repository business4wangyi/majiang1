import { expect } from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import sinon from 'sinon';
import { GameState } from '../../src/majiang/core/game';
import { PlayerAction } from '../../src/majiang/core/rule-types';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { GameSession } from '../../src/majiang/session/game-session';
import {
  buildReplayBoard,
  CONCEALED_TILE_LABEL,
} from '../../src/majiang/session/table-snapshot';
import * as input from '../../src/majiang/ui/input';
import { setAutoPlayMode } from '../../src/majiang/config/runtime-state';

function loadCreateTableViewModelFromSnapshot(): (snapshot: unknown) => {
  phase: string;
  seats: unknown[];
  selfHand: unknown[];
  discardRiver: unknown;
  availableActions: Array<{ id: string; available: boolean }>;
  resultSummary: unknown;
} {
  const adapterPath = path.join(
    __dirname,
    '../../docs/majiang/web-ui-prototype/view-model-adapter.js'
  );
  const code = fs.readFileSync(adapterPath, 'utf8');
  const runner = new Function('window', `${code}\nreturn window.MajiangViewModelAdapter;`);
  const adapter = runner({}) as {
    createTableViewModelFromSnapshot: (snapshot: unknown) => {
      phase: string;
      seats: unknown[];
      selfHand: unknown[];
      discardRiver: unknown;
      availableActions: Array<{ id: string; available: boolean }>;
      resultSummary: unknown;
    };
  };
  return adapter.createTableViewModelFromSnapshot;
}

describe('TableSnapshot (CAP-ENG-SNAP / MJ-ACC-SNAP-01)', function () {
  this.timeout(120000);

  let consoleLogStub: sinon.SinonStub;
  let askQuestionStub: sinon.SinonStub;
  const createTableViewModelFromSnapshot = loadCreateTableViewModelFromSnapshot();

  beforeEach(() => {
    consoleLogStub = sinon.stub(console, 'log');
    askQuestionStub = sinon.stub(input, 'askQuestion').resolves('n');
    setAutoPlayMode(true);
  });

  afterEach(() => {
    consoleLogStub.restore();
    askQuestionStub.restore();
  });

  it('MJ-ACC-SNAP-01: 快照字段齐全、availableActions 来自引擎，可喂 createTableViewModelFromSnapshot', async () => {
    const session = GameSession.create({ mode: 'auto' });
    const snap0 = session.getTableSnapshot();

    expect(snap0).to.include.keys(
      'phase',
      'selfSeatId',
      'seats',
      'selfHand',
      'discardRiver',
      'availableActions',
      'resultSummary',
      'replay'
    );
    expect(snap0.replay).to.deep.equal({ timeline: [] });
    expect(snap0.seats).to.have.lengthOf(4);
    expect(snap0.discardRiver).to.include.keys('east', 'south', 'west', 'north');

    const vm0 = createTableViewModelFromSnapshot(snap0);
    expect(vm0.phase).to.be.a('string');
    expect(vm0.seats).to.have.lengthOf(4);
    expect(vm0.availableActions).to.be.an('array');

    // 引擎 pendingAction → 快照动作（禁止前端自造集合）
    session.game.setState(GameState.WAITING_ACTION);
    session.game.pendingAction = {
      tile: new Tile(TileType.WAN, 1, 9001),
      fromPlayerId: 0,
      allowedActions: [PlayerAction.HU, PlayerAction.PENG, PlayerAction.PASS],
      waitingPlayers: [1],
    };
    const engineActions = session.game.getAvailableActions();
    expect(engineActions).to.deep.equal([
      PlayerAction.HU,
      PlayerAction.PENG,
      PlayerAction.PASS,
    ]);

    const snap1 = session.getTableSnapshot();
    expect(snap1.phase).to.equal('response_window');
    const actionIds = snap1.availableActions.filter((a) => a.available).map((a) => a.id);
    expect(actionIds).to.have.members(['hu', 'peng', 'pass']);
    expect(actionIds).to.not.include('chi'); // 引擎未允许则不得出现

    const vm1 = createTableViewModelFromSnapshot(snap1);
    const vmAvailable = vm1.availableActions.filter((a) => a.available).map((a) => a.id);
    expect(vmAvailable).to.include.members(['hu', 'peng', 'pass']);

    // 另开一局验证终局快照（避免污染上面的 pending 断言局）
    const endSession = GameSession.create({ mode: 'auto' });
    await endSession.runFullRound();
    const snapEnd = endSession.getTableSnapshot();
    expect(snapEnd.phase).to.equal('ended');
    expect(snapEnd.resultSummary).to.be.an('object');
    expect(snapEnd.resultSummary).to.include.keys('type', 'title', 'reason', 'rows');
    // 结束态可能流局（无 winningTiles）或胡牌（须透传）；有赢家时检查牌面/番型
    const endSummary = snapEnd.resultSummary as {
      type?: string;
      winningTiles?: string[];
      fanLines?: Array<{ name: string; mul: string }>;
    };
    if (endSummary && endSummary.type !== 'draw') {
      expect(endSummary.winningTiles).to.be.an('array').that.is.not.empty;
      expect(endSummary.fanLines).to.be.an('array');
    }

    const vmEnd = createTableViewModelFromSnapshot(snapEnd);
    expect(vmEnd.phase).to.equal('ended');
    expect(vmEnd.resultSummary).to.be.an('object');
  });

  it('出牌快照带上刚摸牌下标，供手牌右侧隔开放置', () => {
    const session = GameSession.create({ mode: 'api', fixture: 'discard-ready' });
    session.start();
    const snap = session.getTableSnapshot();
    expect(snap.drawnTileIndex).to.be.a('number');
    expect(snap.drawnTileIndex).to.be.at.least(0);
    expect(snap.selfHand[snap.drawnTileIndex as number]).to.be.a('string');
    const vm = createTableViewModelFromSnapshot(snap) as unknown as { drawnTileIndex: number | null };
    expect(vm.drawnTileIndex).to.equal(snap.drawnTileIndex);
  });

  it('暗杠就绪：player_turn 快照经 view-model 后仍保留可用 gang（自摸杠不丢按钮）', () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'fx-angang-vm',
      fixture: 'angang-ready',
    });
    session.start();
    const snap = session.getTableSnapshot();
    expect(snap.phase).to.equal('player_turn');
    expect(snap.availableActions.some((a) => a.id === 'gang' && a.available)).to.equal(true);

    const vm = createTableViewModelFromSnapshot(snap);
    expect(vm.availableActions.some((a) => a.id === 'gang' && a.available)).to.equal(
      true,
      '出牌回合暗杠不得被 PHASE_ACTION_SCOPE 滤掉'
    );
  });

  it('F-Table：鬼局快照带 ghostTileLabel；无鬼局清空鬼字段', () => {
    const ghostSession = GameSession.create({ mode: 'api', enableGhost: true });
    ghostSession.start();
    const ghostSnap = ghostSession.getTableSnapshot();
    expect(ghostSnap.enableGhost).to.equal(true);
    expect(ghostSnap).to.include.keys('ghostTileLabel', 'ghostIndicatorLabel', 'isRobbingKong');
    expect(ghostSnap.ghostTileLabel).to.be.a('string').that.is.not.empty;
    expect(ghostSnap.ghostIndicatorLabel).to.be.a('string').that.is.not.empty;
    expect(ghostSnap.isRobbingKong).to.equal(false);

    const plainSession = GameSession.create({ mode: 'api', enableGhost: false });
    plainSession.start();
    const plainSnap = plainSession.getTableSnapshot();
    expect(plainSnap.enableGhost).to.equal(false);
    expect(plainSnap.ghostTileLabel).to.equal(null);
    expect(plainSnap.ghostIndicatorLabel).to.equal(null);

    const vmGhost = createTableViewModelFromSnapshot(ghostSnap) as unknown as {
      enableGhost: boolean;
      ghostTileLabel: string | null;
    };
    expect(vmGhost.enableGhost).to.equal(true);
    expect(vmGhost.ghostTileLabel).to.equal(ghostSnap.ghostTileLabel);

    const vmPlain = createTableViewModelFromSnapshot(plainSnap) as unknown as {
      enableGhost: boolean;
      ghostTileLabel: string | null;
    };
    expect(vmPlain.enableGhost).to.equal(false);
    expect(vmPlain.ghostTileLabel).to.equal(null);
  });

  it('F-Table：pending isRobbingKong 时胡动作标签为抢杠胡', () => {
    const session = GameSession.create({ mode: 'api' });
    session.start();
    session.game.setState(GameState.WAITING_ACTION);
    session.game.pendingAction = {
      tile: new Tile(TileType.WAN, 5, 9002),
      fromPlayerId: 0,
      allowedActions: [PlayerAction.HU, PlayerAction.PASS],
      waitingPlayers: [1],
      isRobbingKong: true,
    };
    const snap = session.getTableSnapshot();
    expect(snap.isRobbingKong).to.equal(true);
    const hu = snap.availableActions.find((a) => a.id === 'hu' && a.available);
    expect(hu, '须有可用胡').to.exist;
    expect(hu!.label).to.equal('抢杠胡');
    expect(snap.turnHint).to.match(/抢杠胡/);

    const vm = createTableViewModelFromSnapshot(snap) as unknown as {
      isRobbingKong: boolean;
      availableActions: Array<{ id: string; label: string; available: boolean }>;
    };
    expect(vm.isRobbingKong).to.equal(true);
    const vmHu = vm.availableActions.find((a) => a.id === 'hu' && a.available);
    expect(vmHu!.label).to.equal('抢杠胡');
  });

  it('他家暗杠在牌桌和复盘均隐藏为牌背，己方暗杠与他家明杠保持明文', () => {
    const session = GameSession.create({ mode: 'api' });
    session.start();
    const players = session.game.getAllPlayers();
    const selfPlayer = players[0]; // east（人类玩家）
    const otherConcealedPlayer = players[1]; // south（他家）
    const otherOpenPlayer = players[2]; // west（他家）

    const concealedSelfTiles = [1, 2, 3, 4].map((n) => new Tile(TileType.TIAO, 1, 9200 + n));
    const concealedOtherTiles = [1, 2, 3, 4].map((n) => new Tile(TileType.WAN, 9, 9100 + n));
    const openOtherTiles = [1, 2, 3, 4].map((n) => new Tile(TileType.TONG, 5, 9300 + n));

    selfPlayer.revealedSets.push({ type: 'GANG', tiles: concealedSelfTiles, source: 'an' });
    otherConcealedPlayer.revealedSets.push({ type: 'GANG', tiles: concealedOtherTiles, source: 'an' });
    otherOpenPlayer.revealedSets.push({ type: 'GANG', tiles: openOtherTiles, source: 'ming' });

    const snap = session.getTableSnapshot();
    const eastSeat = snap.seats.find((s) => s.id === 'east')!;
    const southSeat = snap.seats.find((s) => s.id === 'south')!;
    const westSeat = snap.seats.find((s) => s.id === 'west')!;

    expect(eastSeat.meldGroups).to.deep.equal([
      concealedSelfTiles.map((t) => t.toString()),
    ]);
    expect(southSeat.meldGroups).to.deep.equal([
      [CONCEALED_TILE_LABEL, CONCEALED_TILE_LABEL, CONCEALED_TILE_LABEL, CONCEALED_TILE_LABEL],
    ]);
    expect(westSeat.meldGroups).to.deep.equal([
      openOtherTiles.map((t) => t.toString()),
    ]);

    const replayBoard = buildReplayBoard(session.game, snap.selfSeatId);
    expect(replayBoard.meldGroups.east).to.deep.equal([
      concealedSelfTiles.map((t) => t.toString()),
    ]);
    expect(replayBoard.meldGroups.south).to.deep.equal([
      [CONCEALED_TILE_LABEL, CONCEALED_TILE_LABEL, CONCEALED_TILE_LABEL, CONCEALED_TILE_LABEL],
    ]);
    expect(replayBoard.meldGroups.west).to.deep.equal([
      openOtherTiles.map((t) => t.toString()),
    ]);
  });
});
