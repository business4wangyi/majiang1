import { expect } from 'chai';
import { Game } from '../../src/majiang/core/game';
import { Player, PlayerType } from '../../src/majiang/core/player';
import { FengValue, Tile, TileType } from '../../src/majiang/core/tile';

function createFourPlayers(): Player[] {
  return [
    new Player(0, '东家', PlayerType.HUMAN),
    new Player(1, '南家', PlayerType.AI),
    new Player(2, '西家', PlayerType.AI),
    new Player(3, '北家', PlayerType.AI),
  ];
}

function makeHand14(baseId = 1): Tile[] {
  const tiles: Tile[] = [];
  for (let i = 0; i < 14; i++) {
    tiles.push(new Tile(TileType.WAN, (i % 9) + 1, baseId + i));
  }
  return tiles;
}

describe('天胡 / 地胡核心规则判定（Game.evaluateFirstRoundWinFlags）', () => {
  it('庄家开局首摸（drawCount=1）零弃牌无副露自摸 -> 天胡', () => {
    const players = createFourPlayers();
    const game = new Game(players);
    game.bankerIndex = 0;
    game.drawCount = 1;
    players[0].handTiles = makeHand14(100);

    const flags = game.evaluateFirstRoundWinFlags(players[0], { isSelfDrawn: true });
    expect(flags).to.deep.equal({ isTianHu: true, isDiHu: false });
  });

  it('庄家开局暗杠后杠上开花 -> 不算天胡', () => {
    const players = createFourPlayers();
    const game = new Game(players);
    game.bankerIndex = 0;
    game.drawCount = 1;
    players[0].handTiles = makeHand14(120).slice(0, 11);
    players[0].revealedSets.push({
      type: 'GANG',
      source: 'an',
      tiles: [
        new Tile(TileType.WAN, 1, 130),
        new Tile(TileType.WAN, 1, 131),
        new Tile(TileType.WAN, 1, 132),
        new Tile(TileType.WAN, 1, 133),
      ],
    });

    const flags = game.evaluateFirstRoundWinFlags(players[0], {
      isSelfDrawn: true,
      isAfterKong: true,
    });
    expect(flags).to.deep.equal({ isTianHu: false, isDiHu: false });
  });

  it('闲家第一轮首次摸牌自摸且无人副露、前置玩家各弃 1 张 -> 地胡', () => {
    const players = createFourPlayers();
    const game = new Game(players);
    game.bankerIndex = 0;
    // 东(0)、南(1) 各打 1 张，轮到西(2) 首次摸牌（drawCount = 1 + 2 = 3）
    players[0].discardedTiles.push(new Tile(TileType.FENG, FengValue.DONG, 201));
    players[1].discardedTiles.push(new Tile(TileType.FENG, FengValue.NAN, 202));
    game.drawCount = 3;
    players[2].handTiles = makeHand14(210);

    const flags = game.evaluateFirstRoundWinFlags(players[2], { isSelfDrawn: true });
    expect(flags).to.deep.equal({ isTianHu: false, isDiHu: true });
  });

  it('轮庄后（南家坐庄 bankerIndex=1）：东家首轮首摸自摸 -> 地胡；南家首摸自摸 -> 天胡', () => {
    const players = createFourPlayers();
    const game = new Game(players);
    game.bankerIndex = 1;
    game.drawCount = 1;
    players[1].handTiles = makeHand14(300);

    expect(game.evaluateFirstRoundWinFlags(players[1], { isSelfDrawn: true })).to.deep.equal({
      isTianHu: true,
      isDiHu: false,
    });

    // 南、西、北各打 1 张，轮到东家（offset=3，drawCount=4）首摸自摸
    players[1].discardedTiles.push(new Tile(TileType.FENG, FengValue.DONG, 320));
    players[2].discardedTiles.push(new Tile(TileType.FENG, FengValue.NAN, 321));
    players[3].discardedTiles.push(new Tile(TileType.FENG, FengValue.XI, 322));
    game.drawCount = 4;
    players[0].handTiles = makeHand14(330);

    expect(game.evaluateFirstRoundWinFlags(players[0], { isSelfDrawn: true })).to.deep.equal({
      isTianHu: false,
      isDiHu: true,
    });
  });

  it('第一轮点炮荣和（非自摸） -> 不算地胡', () => {
    const players = createFourPlayers();
    const game = new Game(players);
    game.bankerIndex = 0;
    players[0].discardedTiles.push(new Tile(TileType.WAN, 5, 401));
    game.drawCount = 1;
    players[1].handTiles = makeHand14(410);

    const flags = game.evaluateFirstRoundWinFlags(players[1], { isSelfDrawn: false });
    expect(flags).to.deep.equal({ isTianHu: false, isDiHu: false });
  });

  it('第二轮及以后闲家门清自摸 -> 绝不算地胡', () => {
    const players = createFourPlayers();
    const game = new Game(players);
    game.bankerIndex = 0;
    // 打完 1 圈 + 东/南各打第 2 张，西家第 2 次摸牌（drawCount=7）
    players[0].discardedTiles.push(new Tile(TileType.WAN, 1, 501), new Tile(TileType.WAN, 2, 502));
    players[1].discardedTiles.push(new Tile(TileType.WAN, 3, 503), new Tile(TileType.WAN, 4, 504));
    players[2].discardedTiles.push(new Tile(TileType.WAN, 5, 505));
    players[3].discardedTiles.push(new Tile(TileType.WAN, 6, 506));
    game.drawCount = 7;
    players[2].handTiles = makeHand14(510);

    const flags = game.evaluateFirstRoundWinFlags(players[2], { isSelfDrawn: true });
    expect(flags).to.deep.equal({ isTianHu: false, isDiHu: false });
  });

  it('首轮中任意玩家吃/碰/杠后，后续闲家首摸自摸 -> 不算地胡', () => {
    const players = createFourPlayers();
    const game = new Game(players);
    game.bankerIndex = 0;
    players[0].discardedTiles.push(new Tile(TileType.TIAO, 2, 601));
    players[1].revealedSets.push({
      type: 'CHI',
      tiles: [
        new Tile(TileType.TIAO, 2, 601),
        new Tile(TileType.TIAO, 3, 602),
        new Tile(TileType.TIAO, 4, 603),
      ],
    });
    players[1].discardedTiles.push(new Tile(TileType.FENG, FengValue.BEI, 604));
    game.drawCount = 3;
    players[2].handTiles = makeHand14(610);

    const flags = game.evaluateFirstRoundWinFlags(players[2], { isSelfDrawn: true });
    expect(flags).to.deep.equal({ isTianHu: false, isDiHu: false });
  });

  it('未经过开局摸牌（drawCount=0 的纯手牌构造） -> 不误判天胡或地胡', () => {
    const players = createFourPlayers();
    const game = new Game(players);
    game.bankerIndex = 0;
    game.drawCount = 0;
    players[0].handTiles = makeHand14(700);

    expect(game.evaluateFirstRoundWinFlags(players[0], { isSelfDrawn: true })).to.deep.equal({
      isTianHu: false,
      isDiHu: false,
    });
  });
});
