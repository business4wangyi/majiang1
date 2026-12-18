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
});
