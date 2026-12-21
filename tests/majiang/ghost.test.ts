import { expect } from 'chai';
import { Tile, TileType, FengValue, JianValue } from '../../src/majiang/core/tile';
import { computeGhostFromIndicator } from '../../src/majiang/core/ghost';
import { Game } from '../../src/majiang/core/game';
import { Player, PlayerType } from '../../src/majiang/core/player';
import { TileManager } from '../../src/majiang/core/tile-manager';
import { GameEventHandler } from '../../src/majiang/ui/game-event-handler';
import { WinConditions } from '../../src/majiang/core/win-conditions/win-conditions-main';
import { HuType } from '../../src/majiang/core/rule-types';

function tile(type: TileType, value: number, id = 0): Tile {
  return new Tile(type, value, id);
}

describe('翻鬼算法 computeGhostFromIndicator', () => {
  it('数牌边界：指示 9 万 → 鬼为 1 万', () => {
    const ghost = computeGhostFromIndicator(tile(TileType.WAN, 9));
    expect(ghost).to.deep.equal({ type: TileType.WAN, value: 1 });
  });

  it('数牌普通：指示 5 条 → 鬼为 6 条', () => {
    const ghost = computeGhostFromIndicator(tile(TileType.TIAO, 5));
    expect(ghost).to.deep.equal({ type: TileType.TIAO, value: 6 });
  });

  it('风牌循环：指示北 → 鬼为东', () => {
    const ghost = computeGhostFromIndicator(tile(TileType.FENG, FengValue.BEI));
    expect(ghost).to.deep.equal({ type: TileType.FENG, value: FengValue.DONG });
  });

  it('风牌序：指示东 → 鬼为南', () => {
    const ghost = computeGhostFromIndicator(tile(TileType.FENG, FengValue.DONG));
    expect(ghost).to.deep.equal({ type: TileType.FENG, value: FengValue.NAN });
  });

  it('箭牌循环：指示白 → 鬼为中', () => {
    const ghost = computeGhostFromIndicator(tile(TileType.JIAN, JianValue.BAI));
    expect(ghost).to.deep.equal({ type: TileType.JIAN, value: JianValue.ZHONG });
  });

  it('箭牌序：指示中 → 鬼为发', () => {
    const ghost = computeGhostFromIndicator(tile(TileType.JIAN, JianValue.ZHONG));
    expect(ghost).to.deep.equal({ type: TileType.JIAN, value: JianValue.FA });
  });
});

describe('Game enableGhost 翻鬼合同', () => {
  function makeGame(enableGhost: boolean): Game {
    const players = [0, 1, 2, 3].map(
      (i) => new Player(i, `P${i}`, PlayerType.AI)
    );
    const game = new Game(players);
    game.reset();
    game.setEnableGhost(enableGhost);
    return game;
  }

  it('enableGhost: false 时不翻鬼、无鬼状态', () => {
    const game = makeGame(false);
    const before = game.getRemainingTiles();
    game.flipGhostAfterDeal();
    expect(game.enableGhost).to.equal(false);
    expect(game.ghostIndicator).to.equal(null);
    expect(game.ghostTile).to.equal(null);
    expect(game.getRemainingTiles()).to.equal(before);
  });

  it('enableGhost: true 时翻指示牌并写入鬼身份（不复用 flowerTiles）', () => {
    const game = makeGame(true);
    const before = game.getRemainingTiles();
    game.flipGhostAfterDeal();

    expect(game.enableGhost).to.equal(true);
    expect(game.ghostIndicator).to.not.equal(null);
    expect(game.ghostTile).to.not.equal(null);

    const indicator = game.ghostIndicator!;
    const expected = computeGhostFromIndicator(indicator);
    expect(game.ghostTile).to.deep.equal(expected);
    // 指示牌从牌山翻出
    expect(game.getRemainingTiles()).to.equal(before - 1);
    // 禁止复用花牌路径存鬼
    for (const p of game.getAllPlayers()) {
      expect(p.flowerTiles).to.deep.equal([]);
    }
  });

  it('reset 清除鬼状态，保留 enableGhost 配置', () => {
    const game = makeGame(true);
    game.flipGhostAfterDeal();
    expect(game.ghostTile).to.not.equal(null);

    game.reset();
    expect(game.enableGhost).to.equal(true);
    expect(game.ghostIndicator).to.equal(null);
    expect(game.ghostTile).to.equal(null);
  });

  it('带鬼牌自摸胡牌结算时，番型明细不得显示未胡牌', () => {
    const game = makeGame(true);
    // 8条为鬼牌（与用户截图一致：无鬼无法胡，有鬼可平胡）
    game.ghostTile = { type: TileType.TIAO, value: 8 };
    const winner = game.getAllPlayers()[0];
    let id = 1;
    winner.handTiles = [
      tile(TileType.TIAO, 2, id++),
      tile(TileType.TIAO, 2, id++),
      tile(TileType.TIAO, 2, id++),
      tile(TileType.TIAO, 8, id++), // 鬼1
      tile(TileType.TIAO, 8, id++), // 鬼2
      tile(TileType.TIAO, 9, id++),
      tile(TileType.TONG, 3, id++),
      tile(TileType.TONG, 4, id++),
      tile(TileType.TONG, 5, id++),
      tile(TileType.TONG, 6, id++),
      tile(TileType.TONG, 8, id++),
    ];
    winner.revealedSets = [
      {
        type: 'GANG' as any,
        tiles: [
          tile(TileType.TIAO, 3, id++),
          tile(TileType.TIAO, 3, id++),
          tile(TileType.TIAO, 3, id++),
          tile(TileType.TIAO, 3, id++),
        ],
      },
    ];

    const scoreDetail = WinConditions.calculateScore(
      winner,
      { isDrawn: true },
      { ghost: game.ghostTile }
    );
    expect(scoreDetail.huType).to.not.equal(HuType.NOT_HU);
    expect(scoreDetail.description).to.not.equal('未胡牌');
    expect(scoreDetail.score).to.be.greaterThan(0);

    const handler = new GameEventHandler(game, TileManager.getInstance());
    handler.handlePlayerHu(winner, null, { isDrawn: true });
    handler.settleEndedRound();
    const summary = handler.getLastWinPresentation();
    expect(summary).to.not.equal(null);
    expect(summary!.fanLines.map((l) => l.name)).to.not.include('未胡牌');
    expect(summary!.fanLines.some((l) => l.name === '自摸')).to.equal(true);
  });
});
