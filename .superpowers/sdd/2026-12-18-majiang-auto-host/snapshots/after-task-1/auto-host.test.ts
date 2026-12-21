import { expect } from 'chai';
import sinon from 'sinon';
import { GameState } from '../../src/majiang/core/game';
import { PlayerType } from '../../src/majiang/core/player';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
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
});
