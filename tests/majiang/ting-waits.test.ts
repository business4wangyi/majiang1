import { expect } from 'chai';
import sinon from 'sinon';
import { setAutoPlayMode } from '../../src/majiang/config/runtime-state';
import { Player, PlayerType } from '../../src/majiang/core/player';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import { TileSet } from '../../src/majiang/core/rule-types';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { GameSession } from '../../src/majiang/session/game-session';
import * as input from '../../src/majiang/ui/input';

let nextId = 6000;
const t = (type: TileType, value: number) => new Tile(type, value, nextId++);
const W = TileType.WAN;
const S = TileType.TIAO;
const P = TileType.TONG;
const F = TileType.FENG;
const GHOST_EAST = { type: F, value: 1 };

function mk(handTiles: Tile[], revealedSets: TileSet[] = []): Player {
  const p = new Player(0, '测试', PlayerType.HUMAN);
  p.handTiles = handTiles;
  p.revealedSets = revealedSets;
  return p;
}

const labels = (tiles: Tile[]) => tiles.map((x) => x.toString());

describe('RuleEngine.getWaitingTiles 听口', () => {
  it('门清多面听：111 234 567万 55条 78筒 → 听 6筒 9筒', () => {
    const p = mk([
      t(W, 1), t(W, 1), t(W, 1), t(W, 2), t(W, 3), t(W, 4),
      t(W, 5), t(W, 6), t(W, 7), t(S, 5), t(S, 5), t(P, 7), t(P, 8),
    ]);
    expect(labels(RuleEngine.getWaitingTiles(p, null))).to.deep.equal(['6筒', '9筒']);
  });

  it('单钓：111 234万 345条 789筒 东 → 只听 东风', () => {
    const p = mk([
      t(W, 1), t(W, 1), t(W, 1), t(W, 2), t(W, 3), t(W, 4),
      t(S, 3), t(S, 4), t(S, 5), t(P, 7), t(P, 8), t(P, 9), t(F, 1),
    ]);
    expect(labels(RuleEngine.getWaitingTiles(p, null))).to.deep.equal(['东风']);
  });

  it('带副露对倒：碰 9万 碰 东 + 44万 66万 567条 → 听 4万 6万', () => {
    const p = mk(
      [t(W, 4), t(W, 4), t(W, 6), t(W, 6), t(S, 5), t(S, 6), t(S, 7)],
      [
        { type: 'PENG', tiles: [t(W, 9), t(W, 9), t(W, 9)] },
        { type: 'PENG', tiles: [t(F, 1), t(F, 1), t(F, 1)] },
      ] as TileSet[]
    );
    expect(labels(RuleEngine.getWaitingTiles(p, null))).to.deep.equal(['4万', '6万']);
  });

  it('鬼代用：无鬼不听；鬼=东风时听口含 3筒', () => {
    const p = mk([
      t(W, 1), t(W, 2), t(W, 3), t(W, 4), t(W, 5), t(W, 6), t(W, 7), t(W, 8), t(W, 9),
      t(P, 1), t(P, 2), t(F, 1), t(F, 2),
    ]);
    expect(RuleEngine.getWaitingTiles(p, null)).to.have.length(0);
    expect(labels(RuleEngine.getWaitingTiles(p, GHOST_EAST))).to.include('3筒');
  });

  it('isTing 与 getWaitingTiles 非空一致（散牌不听）', () => {
    const p = mk([
      t(W, 1), t(W, 4), t(W, 7), t(S, 1), t(S, 4), t(S, 7),
      t(P, 1), t(P, 4), t(P, 7), t(F, 1), t(F, 2), t(F, 3), t(F, 4),
    ]);
    expect(RuleEngine.getWaitingTiles(p, null)).to.have.length(0);
    expect(RuleEngine.isTing(p, null)).to.equal(false);
  });
});

describe('托管夹具为真听牌', function () {
  this.timeout(60000);
  let logStub: sinon.SinonStub;
  let askStub: sinon.SinonStub;
  beforeEach(() => {
    logStub = sinon.stub(console, 'log');
    askStub = sinon.stub(input, 'askQuestion').resolves('n');
    setAutoPlayMode(false);
  });
  afterEach(() => {
    logStub.restore();
    askStub.restore();
  });

  for (const fixture of ['ting-peng-ready', 'ting-off-ready'] as const) {
    it(`${fixture}：人类 13 张手牌 canHu 真听 6筒 9筒`, () => {
      const session = GameSession.create({ mode: 'api', gameId: `tw-${fixture}`, fixture });
      session.start();
      const human = session.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN)!;
      expect(labels(RuleEngine.getWaitingTiles(human, session.game.ghostTile))).to.deep.equal([
        '6筒',
        '9筒',
      ]);
    });
  }
});
