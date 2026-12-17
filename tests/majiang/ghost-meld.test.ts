import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import {
  GhostIdentity,
  canFormStandardHandWithGhost,
  isGhostTile,
} from '../../src/majiang/core/ghost';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import { Player, PlayerType } from '../../src/majiang/core/player';
import { PingHuDetector } from '../../src/majiang/core/win-conditions/win-conditions_ping-hu';
import { WinConditions } from '../../src/majiang/core/win-conditions/win-conditions-main';

let nextId = 1;
function t(type: TileType, value: number): Tile {
  return new Tile(type, value, nextId++);
}

/** 鬼身份：5 万 */
const GHOST_5W: GhostIdentity = { type: TileType.WAN, value: 5 };

describe('R-02 鬼代用凑面子/将', () => {
  beforeEach(() => {
    nextId = 1;
  });

  it('鬼可代将：四顺 + 单张 + 鬼当对子', () => {
    // 123万 678万 789万 123筒 + 3筒 + 5万(鬼当将)
    const hand = [
      t(TileType.WAN, 1), t(TileType.WAN, 2), t(TileType.WAN, 3),
      t(TileType.WAN, 6), t(TileType.WAN, 7), t(TileType.WAN, 8),
      t(TileType.WAN, 7), t(TileType.WAN, 8), t(TileType.WAN, 9),
      t(TileType.TONG, 1), t(TileType.TONG, 2), t(TileType.TONG, 3),
      t(TileType.TONG, 3),
      t(TileType.WAN, 5),
    ];
    expect(canFormStandardHandWithGhost(hand, 4, GHOST_5W)).to.equal(true);
  });

  it('鬼可代入顺子凑平胡', () => {
    // 1,2万+鬼代3；678万；789万；123筒；将东东
    const hand = [
      t(TileType.WAN, 1), t(TileType.WAN, 2), t(TileType.WAN, 5),
      t(TileType.WAN, 6), t(TileType.WAN, 7), t(TileType.WAN, 8),
      t(TileType.WAN, 7), t(TileType.WAN, 8), t(TileType.WAN, 9),
      t(TileType.TONG, 1), t(TileType.TONG, 2), t(TileType.TONG, 3),
      t(TileType.FENG, 1), t(TileType.FENG, 1),
    ];
    expect(hand).to.have.length(14);
    expect(canFormStandardHandWithGhost(hand, 4, GHOST_5W)).to.equal(true);
  });

  it('鬼可代入刻子凑平胡', () => {
    const hand = [
      t(TileType.WAN, 2), t(TileType.WAN, 2), t(TileType.WAN, 5),
      t(TileType.WAN, 6), t(TileType.WAN, 7), t(TileType.WAN, 8),
      t(TileType.WAN, 7), t(TileType.WAN, 8), t(TileType.WAN, 9),
      t(TileType.TONG, 1), t(TileType.TONG, 2), t(TileType.TONG, 3),
      t(TileType.FENG, 1), t(TileType.FENG, 1),
    ];
    expect(canFormStandardHandWithGhost(hand, 4, GHOST_5W)).to.equal(true);
  });

  it('无鬼身份时不把面值牌当鬼代用', () => {
    const hand = [
      t(TileType.WAN, 1), t(TileType.WAN, 2), t(TileType.WAN, 5),
      t(TileType.WAN, 6), t(TileType.WAN, 7), t(TileType.WAN, 8),
      t(TileType.WAN, 7), t(TileType.WAN, 8), t(TileType.WAN, 9),
      t(TileType.TONG, 1), t(TileType.TONG, 2), t(TileType.TONG, 3),
      t(TileType.FENG, 1), t(TileType.FENG, 1),
    ];
    expect(canFormStandardHandWithGhost(hand, 4, null)).to.equal(false);
  });

  it('PingHuDetector 经 extraOptions.ghost 接受代用', () => {
    const detector = new PingHuDetector();
    const hand = [
      t(TileType.WAN, 1), t(TileType.WAN, 2), t(TileType.WAN, 5),
      t(TileType.WAN, 6), t(TileType.WAN, 7), t(TileType.WAN, 8),
      t(TileType.WAN, 7), t(TileType.WAN, 8), t(TileType.WAN, 9),
      t(TileType.TONG, 1), t(TileType.TONG, 2), t(TileType.TONG, 3),
      t(TileType.FENG, 1), t(TileType.FENG, 1),
    ];
    expect(detector.detect(hand, [], null, {}, { ghost: GHOST_5W })).to.equal(true);
    expect(detector.detect(hand, [], null, {}, {})).to.equal(false);
  });

  it('WinConditions.canHu 传入 ghost 可胡；不写入 flowerTiles', () => {
    const player = new Player(0, 'P0', PlayerType.AI);
    const hand = [
      t(TileType.WAN, 1), t(TileType.WAN, 2), t(TileType.WAN, 5),
      t(TileType.WAN, 6), t(TileType.WAN, 7), t(TileType.WAN, 8),
      t(TileType.WAN, 7), t(TileType.WAN, 8), t(TileType.WAN, 9),
      t(TileType.TONG, 1), t(TileType.TONG, 2), t(TileType.TONG, 3),
      t(TileType.FENG, 1), t(TileType.FENG, 1),
    ];
    player.handTiles = hand;
    const withGhost = WinConditions.canHu(player, null, {}, { ghost: GHOST_5W });
    expect(withGhost.canHu).to.equal(true);
    expect(player.flowerTiles).to.deep.equal([]);
    const noGhost = WinConditions.canHu(player, null, {}, {});
    expect(noGhost.canHu).to.equal(false);
  });
});

describe('R-02 鬼不可作为被碰/被杠目标', () => {
  beforeEach(() => {
    nextId = 1;
  });

  function playerWith(tiles: Tile[]): Player {
    const p = new Player(0, 'P0', PlayerType.AI);
    p.handTiles = tiles;
    return p;
  }

  it('负面：目标为鬼时 canPeng 为 false（即使手牌有一对同面值）', () => {
    const ghostDiscard = t(TileType.WAN, 5);
    const p = playerWith([t(TileType.WAN, 5), t(TileType.WAN, 5), t(TileType.WAN, 1)]);
    expect(isGhostTile(ghostDiscard, GHOST_5W)).to.equal(true);
    expect(RuleEngine.canPeng(p, ghostDiscard, GHOST_5W)).to.equal(false);
    expect(RuleEngine.canPeng(p, ghostDiscard, null)).to.equal(true);
  });

  it('负面：目标为鬼时明杠 canGang 为 false', () => {
    const ghostDiscard = t(TileType.WAN, 5);
    const p = playerWith([
      t(TileType.WAN, 5), t(TileType.WAN, 5), t(TileType.WAN, 5), t(TileType.WAN, 1),
    ]);
    const blocked = RuleEngine.canGang(p, ghostDiscard, { ghost: GHOST_5W });
    expect(blocked.canGang).to.equal(false);
    const allowed = RuleEngine.canGang(p, ghostDiscard, { ghost: null });
    expect(allowed.canGang).to.equal(true);
  });

  it('非鬼目标仍可碰', () => {
    const discard = t(TileType.WAN, 3);
    const p = playerWith([t(TileType.WAN, 3), t(TileType.WAN, 3), t(TileType.WAN, 5)]);
    expect(RuleEngine.canPeng(p, discard, GHOST_5W)).to.equal(true);
  });
});
