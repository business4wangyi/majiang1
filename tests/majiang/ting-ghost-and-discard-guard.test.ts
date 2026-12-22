import { expect } from 'chai';
import sinon from 'sinon';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { Player, PlayerType } from '../../src/majiang/core/player';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import { AIPlayer } from '../../src/majiang/strategy/agents/ai-player';

let nextId = 1;
function t(type: TileType, value: number): Tile {
  return new Tile(type, value, nextId++);
}

/** 鬼 = 东风（FENG 1） */
const GHOST_EAST = { type: TileType.FENG, value: 1 };

describe('听牌判定（鬼代用）与无需出牌时的出牌守卫', () => {
  beforeEach(() => {
    nextId = 1;
  });

  it('鬼代用可听：向听数不认鬼判为未听，isTing 经 canHu 认出听牌', () => {
    const player = new Player(0, '东家', PlayerType.HUMAN);
    // 万1-9 + 筒1 筒2 + 东(鬼) + 南，13 张；鬼可代南凑将，听筒3
    player.handTiles = [
      t(TileType.WAN, 1), t(TileType.WAN, 2), t(TileType.WAN, 3),
      t(TileType.WAN, 4), t(TileType.WAN, 5), t(TileType.WAN, 6),
      t(TileType.WAN, 7), t(TileType.WAN, 8), t(TileType.WAN, 9),
      t(TileType.TONG, 1), t(TileType.TONG, 2),
      t(TileType.FENG, 1), t(TileType.FENG, 2),
    ];
    expect(RuleEngine.calculateShanten(player)).to.be.greaterThan(0);
    expect(RuleEngine.isTing(player, null)).to.equal(false);
    expect(RuleEngine.isTing(player, GHOST_EAST)).to.equal(true);
  });

  it('AI 手牌无需出牌时 handleDiscard 抛错，不调用 process.exit', async () => {
    const ai = new AIPlayer('南家(AI)');
    ai.handTiles = [
      t(TileType.WAN, 1), t(TileType.WAN, 2), t(TileType.WAN, 3),
      t(TileType.WAN, 4), t(TileType.WAN, 5), t(TileType.WAN, 6),
      t(TileType.WAN, 7), t(TileType.WAN, 8), t(TileType.WAN, 9),
      t(TileType.TONG, 1),
    ];
    const exitStub = sinon.stub(process, 'exit');
    const errStub = sinon.stub(console, 'error');
    try {
      let message = '';
      try {
        await ai.handleDiscard({} as any);
      } catch (e) {
        message = (e as Error).message;
      }
      expect(exitStub.called).to.equal(false);
      expect(message).to.include('不需要出牌');
    } finally {
      exitStub.restore();
      errStub.restore();
    }
  });
});
