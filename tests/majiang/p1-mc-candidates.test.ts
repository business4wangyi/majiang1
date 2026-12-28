import { expect } from 'chai';
import { Game } from '../../src/majiang/core/game';
import { Player, PlayerType } from '../../src/majiang/core/player';
import { Tile, TileType } from '../../src/majiang/core/tile';
import {
  listDiscardCandidates,
  listResponseCandidates,
  listSelfGangCandidates,
  tileKey,
} from '../../src/majiang/strategy/mc/p1-mc-candidates';

function makeGame(): Game {
  const players = [0, 1, 2, 3].map((i) => new Player(i, `P${i}`, PlayerType.AI));
  return new Game(players);
}

/** 13 张听 5 万：123万 + 4·6万 + 789万 + 123筒 + 东东 */
function listening5Wan(): Tile[] {
  return [
    new Tile(TileType.WAN, 1, 1),
    new Tile(TileType.WAN, 2, 2),
    new Tile(TileType.WAN, 3, 3),
    new Tile(TileType.WAN, 4, 4),
    new Tile(TileType.WAN, 6, 5),
    new Tile(TileType.WAN, 7, 6),
    new Tile(TileType.WAN, 8, 7),
    new Tile(TileType.WAN, 9, 8),
    new Tile(TileType.TONG, 1, 9),
    new Tile(TileType.TONG, 2, 10),
    new Tile(TileType.TONG, 3, 11),
    new Tile(TileType.FENG, 1, 12),
    new Tile(TileType.FENG, 1, 13),
  ];
}

describe('p1_mc 候选', () => {
  it('同种牌只保留一个出牌候选', () => {
    const hand = [
      new Tile(TileType.WAN, 1, 1),
      new Tile(TileType.WAN, 1, 2),
      new Tile(TileType.TONG, 3, 3),
    ];
    const acts = listDiscardCandidates(hand);
    // brief 原文期望 ['筒:3', '万:1']，但 JS 默认 sort 按码点是 万 在 筒 前
    expect(acts.map((a) => (a as any).tileKey).sort()).to.deep.equal(['万:1', '筒:3']);
  });

  it('同一牌种保留最小 handIndex，tileKey 为 type:value', () => {
    const later = new Tile(TileType.WAN, 1, 20);
    const earlier = new Tile(TileType.WAN, 1, 21);
    expect(tileKey(later)).to.equal('万:1');
    const acts = listDiscardCandidates([later, new Tile(TileType.TONG, 3, 22), earlier]);
    const wan = acts.find((a) => a.type === 'discard' && a.tileKey === '万:1');
    expect(wan).to.deep.equal({ type: 'discard', tileKey: '万:1', handIndex: 0 });
  });

  it('isRobbingKong=true 且可胡时响应候选为空', () => {
    const game = makeGame();
    game.getPlayerByIndex(1).handTiles = listening5Wan();
    const kongTile = new Tile(TileType.WAN, 5, 30);
    game.lastDiscardedTile = kongTile;
    const acts = listResponseCandidates(game, 1, { isRobbingKong: true });
    expect(acts).to.deep.equal([]);
  });

  it('点炮可胡时列出 ron 与一次 pass', () => {
    const game = makeGame();
    game.getPlayerByIndex(1).handTiles = listening5Wan();
    game.lastDiscardedTile = new Tile(TileType.WAN, 5, 30);
    const acts = listResponseCandidates(game, 1, { isRobbingKong: false });
    expect(acts.filter((a) => a.type === 'ron')).to.have.length(1);
    expect(acts.filter((a) => a.type === 'pass')).to.have.length(1);
  });

  it('可碰时列出 peng 与 pass', () => {
    const game = makeGame();
    game.getPlayerByIndex(1).handTiles = [
      new Tile(TileType.WAN, 5, 1),
      new Tile(TileType.WAN, 5, 2),
      new Tile(TileType.TONG, 1, 3),
    ];
    game.lastDiscardedTile = new Tile(TileType.WAN, 5, 4);
    const acts = listResponseCandidates(game, 1, { isRobbingKong: false });
    expect(acts).to.deep.equal([{ type: 'peng' }, { type: 'pass' }]);
  });

  it('可吃时按 findChiCombinations 下标列出 chi，pass 只一次', () => {
    const game = makeGame();
    game.getPlayerByIndex(1).handTiles = [
      new Tile(TileType.WAN, 1, 1),
      new Tile(TileType.WAN, 2, 2),
      new Tile(TileType.WAN, 4, 3),
      new Tile(TileType.WAN, 5, 4),
    ];
    game.lastDiscardedTile = new Tile(TileType.WAN, 3, 5);
    const acts = listResponseCandidates(game, 1, { isRobbingKong: false });
    expect(acts.filter((a) => a.type === 'chi')).to.deep.equal([
      { type: 'chi', comboIndex: 0 },
      { type: 'chi', comboIndex: 1 },
      { type: 'chi', comboIndex: 2 },
    ]);
    expect(acts.filter((a) => a.type === 'pass')).to.have.length(1);
  });

  it('可明杠时列出 gang 与 pass', () => {
    const game = makeGame();
    game.getPlayerByIndex(1).handTiles = [
      new Tile(TileType.WAN, 5, 1),
      new Tile(TileType.WAN, 5, 2),
      new Tile(TileType.WAN, 5, 3),
    ];
    game.lastDiscardedTile = new Tile(TileType.WAN, 5, 4);
    const acts = listResponseCandidates(game, 1, { isRobbingKong: false });
    expect(acts.some((a) => a.type === 'gang')).to.equal(true);
    expect(acts.filter((a) => a.type === 'pass')).to.have.length(1);
  });

  it('碰与吃同时合法时 pass 只出现一次', () => {
    const game = makeGame();
    game.getPlayerByIndex(1).handTiles = [
      new Tile(TileType.WAN, 3, 1),
      new Tile(TileType.WAN, 3, 2),
      new Tile(TileType.WAN, 4, 3),
      new Tile(TileType.WAN, 5, 4),
    ];
    game.lastDiscardedTile = new Tile(TileType.WAN, 3, 5);
    const acts = listResponseCandidates(game, 1, { isRobbingKong: false });
    expect(acts.some((a) => a.type === 'peng')).to.equal(true);
    expect(acts.some((a) => a.type === 'chi')).to.equal(true);
    expect(acts.filter((a) => a.type === 'pass')).to.have.length(1);
  });

  it('能暗杠时自己回合列出 gang 与 pass', () => {
    const game = makeGame();
    game.getPlayerByIndex(0).handTiles = [
      new Tile(TileType.WAN, 8, 1),
      new Tile(TileType.WAN, 8, 2),
      new Tile(TileType.WAN, 8, 3),
      new Tile(TileType.WAN, 8, 4),
      new Tile(TileType.TONG, 1, 5),
    ];
    expect(listSelfGangCandidates(game, 0)).to.deep.equal([{ type: 'gang' }, { type: 'pass' }]);
  });

  it('能补杠时自己回合列出 gang 与 pass', () => {
    const game = makeGame();
    const player = game.getPlayerByIndex(0);
    player.revealedSets = [{
      type: 'PENG',
      tiles: [
        new Tile(TileType.WAN, 5, 1),
        new Tile(TileType.WAN, 5, 2),
        new Tile(TileType.WAN, 5, 3),
      ],
    }];
    player.handTiles = [new Tile(TileType.WAN, 5, 4), new Tile(TileType.TIAO, 1, 5)];
    expect(listSelfGangCandidates(game, 0)).to.deep.equal([{ type: 'gang' }, { type: 'pass' }]);
  });

  it('不能暗杠或补杠时自己回合杠候选为空', () => {
    const game = makeGame();
    game.getPlayerByIndex(0).handTiles = [
      new Tile(TileType.WAN, 1, 1),
      new Tile(TileType.TONG, 2, 2),
    ];
    expect(listSelfGangCandidates(game, 0)).to.deep.equal([]);
  });

  // 自己回合 RuleEngine.canHu(player, null) 为真时，调用方不得进入搜索、必须直接胡。
  // 本任务只在 listDiscardCandidates / listSelfGangCandidates 注释约定；Task 7 用单测锁死。
});
