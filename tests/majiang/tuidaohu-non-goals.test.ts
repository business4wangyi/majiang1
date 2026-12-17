import { expect } from 'chai';
import { Tile, TileType, FengValue, JianValue } from '../../src/majiang/core/tile';
import { Player, PlayerType } from '../../src/majiang/core/player';
import { Game } from '../../src/majiang/core/game';
import { TileManager } from '../../src/majiang/core/tile-manager';
import { GameEventHandler } from '../../src/majiang/ui/game-event-handler';
import { ScoreCalculator } from '../../src/majiang/core/score-calculator';
import { HuType } from '../../src/majiang/core/rule-types';
import {
  tuidaohuGhostEntry,
  tuidaohuNoGhostEntry,
  TUIDAOHU_MAIMA_SETTLEMENT,
  TUIDAOHU_SESSION_SCORE_PERSIST,
} from '../../src/majiang/core/tuidaohu-non-goals';

let nextId = 1;
function t(type: TileType, value: number): Tile {
  return new Tile(type, value, nextId++);
}

describe('R-04 / F-15 硬不做护栏 + 关错误字牌当花', () => {
  beforeEach(() => {
    nextId = 1;
  });

  it('推倒胡两入口默认 enableHonorAsFlower=false', () => {
    const ghost = tuidaohuGhostEntry();
    const noGhost = tuidaohuNoGhostEntry();

    expect(ghost.enableGhost).to.equal(true);
    expect(ghost.enableHonorAsFlower).to.equal(false);
    expect(noGhost.enableGhost).to.equal(false);
    expect(noGhost.enableHonorAsFlower).to.equal(false);
  });

  it('Game 默认不走风/箭当花；apply 两入口后仍关闭', () => {
    const players = [0, 1, 2, 3].map((i) => new Player(i, `P${i}`, PlayerType.AI));
    const game = new Game(players);
    expect(game.enableHonorAsFlower).to.equal(false);

    game.applyTuidaohuRules(tuidaohuGhostEntry());
    expect(game.enableGhost).to.equal(true);
    expect(game.enableHonorAsFlower).to.equal(false);

    game.applyTuidaohuRules(tuidaohuNoGhostEntry());
    expect(game.enableGhost).to.equal(false);
    expect(game.enableHonorAsFlower).to.equal(false);
  });

  it('默认关闭时 handleHuaPai 不把风/箭写入 flowerTiles', () => {
    const players = [0, 1, 2, 3].map((i) => new Player(i, `P${i}`, PlayerType.AI));
    const game = new Game(players);
    game.applyTuidaohuRules(tuidaohuGhostEntry());
    const handler = new GameEventHandler(game, TileManager.getInstance(), players);
    const player = players[0];

    const feng = t(TileType.FENG, FengValue.DONG);
    const jian = t(TileType.JIAN, JianValue.ZHONG);
    player.handTiles = [feng, jian, t(TileType.WAN, 1)];

    expect(handler.handleHuaPai(player, feng)).to.equal(false);
    expect(handler.handleHuaPai(player, jian)).to.equal(false);
    expect(player.flowerTiles).to.deep.equal([]);
    expect(player.handTiles).to.have.length(3);
  });

  it('无鬼入口同样不走字牌当花补花', () => {
    const players = [0, 1, 2, 3].map((i) => new Player(i, `P${i}`, PlayerType.AI));
    const game = new Game(players);
    game.applyTuidaohuRules(tuidaohuNoGhostEntry());
    const handler = new GameEventHandler(game, TileManager.getInstance(), players);
    const player = players[0];
    const feng = t(TileType.FENG, FengValue.NAN);
    player.handTiles = [feng];

    expect(handler.handleHuaPai(player, feng)).to.equal(false);
    expect(player.flowerTiles).to.deep.equal([]);
  });

  it('结算无买马字段「已生效」', () => {
    expect(TUIDAOHU_MAIMA_SETTLEMENT.active).to.equal(false);
    expect(TUIDAOHU_MAIMA_SETTLEMENT.fields).to.deep.equal([]);

    const player = new Player(0, 'P0', PlayerType.AI);
    player.handTiles = [
      t(TileType.WAN, 1), t(TileType.WAN, 2), t(TileType.WAN, 3),
      t(TileType.WAN, 4), t(TileType.WAN, 5), t(TileType.WAN, 6),
      t(TileType.TONG, 1), t(TileType.TONG, 2), t(TileType.TONG, 3),
      t(TileType.TIAO, 1), t(TileType.TIAO, 2), t(TileType.TIAO, 3),
      t(TileType.FENG, 1), t(TileType.FENG, 1),
    ];
    const result = ScoreCalculator.calculateScore(player, HuType.PING_HU, {
      isSelfDrawn: true,
    });
    const keys = Object.keys(result);
    expect(keys).to.not.include('maiMa');
    expect(keys).to.not.include('maTiles');
    expect(keys).to.not.include('maScore');
    expect(keys).to.not.include('maiMaActive');
    expect(result).to.not.have.property('maiMaActive', true);
  });

  it('无本地持久会话分 API', () => {
    expect(TUIDAOHU_SESSION_SCORE_PERSIST.localPersistApi).to.equal(null);
    expect(TUIDAOHU_SESSION_SCORE_PERSIST.cloudSync).to.equal(false);
  });
});
