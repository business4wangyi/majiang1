import { expect } from 'chai';
import sinon from 'sinon';
import { GameSession } from '../../src/majiang/session/game-session';
import * as input from '../../src/majiang/ui/input';
import { setAutoPlayMode } from '../../src/majiang/config/runtime-state';

describe('复盘时间线（Session → snapshot.replay）', function () {
  this.timeout(30000);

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

  function markers(session: GameSession): string[] {
    return (session.getTableSnapshot().replay?.timeline || []).map((e) => e.marker);
  }

  function texts(session: GameSession): string[] {
    return (session.getTableSnapshot().replay?.timeline || []).map((e) => e.text);
  }

  it('开局快照含 start 节点与四家 seatSummary', () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'replay-start',
      fixture: 'discard-ready',
    });
    session.start();
    const snap = session.getTableSnapshot();
    expect(snap.replay).to.be.an('object');
    expect(snap.replay.timeline.length).to.be.at.least(1);
    expect(snap.replay.timeline[0].marker).to.equal('start');
    expect(snap.replay.timeline[0].seatSummary).to.include.keys(
      'east',
      'south',
      'west',
      'north'
    );
    const east = snap.replay.timeline[0].seatSummary.east as {
      score: number;
      handCount: number;
      latestAction: string;
    };
    expect(east).to.include.keys('score', 'handCount', 'latestAction');
  });

  it('出牌后时间线追加 discard 文案节点', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'replay-discard',
      fixture: 'discard-ready',
    });
    session.start();
    const beforeLen = session.getTableSnapshot().replay.timeline.length;
    const handLen = session.getTableSnapshot().selfHand.length;
    await session.applyAction({ id: 'discard', tileIndex: handLen - 1 });
    const timeline = session.getTableSnapshot().replay.timeline;
    expect(timeline.length).to.be.greaterThan(beforeLen);
    expect(texts(session).some((t) => t.includes('打出'))).to.equal(true);
  });

  it('碰牌响应追加关键节点；胡牌夹具终局含 hu', async () => {
    const peng = GameSession.create({
      mode: 'api',
      gameId: 'replay-peng',
      fixture: 'peng-ready',
    });
    peng.start();
    expect(markers(peng)).to.include('start');
    expect(markers(peng)).to.include('first_response');
    await peng.applyAction({ id: 'peng' });
    expect(texts(peng).some((t) => t.includes('碰'))).to.equal(true);

    const hu = GameSession.create({
      mode: 'api',
      gameId: 'replay-hu',
      fixture: 'hu-ready',
    });
    hu.start();
    await hu.applyAction({ id: 'hu' });
    expect(hu.getTableSnapshot().phase).to.equal('ended');
    expect(markers(hu)).to.include('hu');
  });

  it('流局夹具终局含 draw 节点', () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'replay-draw',
      fixture: 'draw-ready',
    });
    session.start();
    const snap = session.getTableSnapshot();
    expect(snap.phase).to.equal('ended');
    expect(snap.resultSummary?.type).to.equal('draw');
    expect(markers(session)).to.include('draw');
  });

  it('每个节点带 board：四家牌河/副露齐全，本家手牌张数与当步一致，无他家手牌字段', () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'replay-board',
      fixture: 'discard-ready',
    });
    session.start();
    const snap = session.getTableSnapshot();
    const self = snap.selfSeatId;
    for (const entry of snap.replay.timeline) {
      expect(entry.board, `节点 ${entry.text} 缺 board`).to.be.an('object');
      const board = entry.board!;
      expect(Object.keys(board).sort()).to.deep.equal(
        ['discardRiver', 'meldGroups', 'selfHand', 'wallCount']
      );
      expect(Object.keys(board.discardRiver)).to.have.members(['east', 'south', 'west', 'north']);
      expect(Object.keys(board.meldGroups)).to.have.members(['east', 'south', 'west', 'north']);
      const selfSummary = entry.seatSummary[self] as { handCount: number };
      expect(board.selfHand.length).to.equal(selfSummary.handCount);
    }
  });

  it('碰后该步 board 的本家副露出现碰组', async () => {
    const peng = GameSession.create({ mode: 'api', gameId: 'replay-board-peng', fixture: 'peng-ready' });
    peng.start();
    await peng.applyAction({ id: 'peng' });
    const snap = peng.getTableSnapshot();
    const self = snap.selfSeatId;
    const hasMeld = snap.replay.timeline.some(
      (e) => (e.board?.meldGroups[self] || []).length > 0
    );
    expect(hasMeld).to.equal(true);
  });

  it('ts 为本地时间 HH:MM:SS（不是 UTC）', () => {
    const clock = sinon.useFakeTimers({ now: new Date(2026, 11, 18, 15, 30, 5), toFake: ['Date'] });
    try {
      const session = GameSession.create({ mode: 'api', gameId: 'replay-ts', fixture: 'discard-ready' });
      session.start();
      expect(session.getTableSnapshot().replay.timeline[0].ts).to.equal('15:30:05');
    } finally {
      clock.restore();
    }
  });
});
