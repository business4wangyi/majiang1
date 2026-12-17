import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { Player, PlayerState, PlayerType } from '../../src/majiang/core/player';
import { RuleEngine } from '../../src/majiang/core/rule-engine';
import { HuType } from '../../src/majiang/core/rule-types';
import { ScoreCalculator } from '../../src/majiang/core/score-calculator';
import { Game, GameState } from '../../src/majiang/core/game';
import { TileManager } from '../../src/majiang/core/tile-manager';
import { GameEventHandler } from '../../src/majiang/ui/game-event-handler';
import {
  ROBBING_KONG_PRODUCT_LABEL,
  canRobKong,
  resolveRobKongOutcome,
} from '../../src/majiang/core/robbing-kong';

let nextId = 1;
function t(type: TileType, value: number): Tile {
  return new Tile(type, value, nextId++);
}

/**
 * 标准听口：手牌 13 张听 5 万（平胡）
 * 123万 + 4·6万 + 789万 + 123筒 + 东东 → 摸/抢 5 万成 456
 */
function dealRobberListening5Wan(robber: Player): Tile {
  robber.handTiles = [
    t(TileType.WAN, 1), t(TileType.WAN, 2), t(TileType.WAN, 3),
    t(TileType.WAN, 4), t(TileType.WAN, 6),
    t(TileType.WAN, 7), t(TileType.WAN, 8), t(TileType.WAN, 9),
    t(TileType.TONG, 1), t(TileType.TONG, 2), t(TileType.TONG, 3),
    t(TileType.FENG, 1), t(TileType.FENG, 1),
  ];
  return t(TileType.WAN, 5);
}

describe('R-03 抢杠胡语义', () => {
  beforeEach(() => {
    nextId = 1;
  });

  it('仅补杠（加杠）可抢：declarer 有碰+手牌第四张时可抢', () => {
    const declarer = new Player(1, '杠家', PlayerType.AI);
    const robber = new Player(2, '抢家', PlayerType.HUMAN);
    const kongTile = dealRobberListening5Wan(robber);

    declarer.revealedSets = [{
      type: 'PENG',
      tiles: [t(TileType.WAN, 5), t(TileType.WAN, 5), t(TileType.WAN, 5)],
    }];
    declarer.handTiles = [kongTile, t(TileType.TIAO, 1), t(TileType.TIAO, 2)];

    expect(canRobKong(robber, kongTile, declarer)).to.equal(true);
    expect(RuleEngine.checkQiangGang(robber, kongTile, declarer).canGang).to.equal(true);
  });

  it('暗杠不可抢：declarer 手牌四张暗杠预备时不可抢', () => {
    const declarer = new Player(1, '杠家', PlayerType.AI);
    const robber = new Player(2, '抢家', PlayerType.HUMAN);
    const target = dealRobberListening5Wan(robber);

    // 暗杠预备：手中四张 5 万，无碰
    declarer.handTiles = [
      t(TileType.WAN, 5), t(TileType.WAN, 5), t(TileType.WAN, 5), t(TileType.WAN, 5),
      t(TileType.TIAO, 1),
    ];
    declarer.revealedSets = [];

    expect(canRobKong(robber, target, declarer)).to.equal(false);
    expect(RuleEngine.checkQiangGang(robber, target, declarer).canGang).to.equal(false);
  });

  it('抢成按点炮类：非自摸；补杠不成立（碰仍在）', () => {
    const declarer = new Player(1, '杠家', PlayerType.AI);
    const robber = new Player(2, '抢家', PlayerType.HUMAN);
    const kongTile = dealRobberListening5Wan(robber);

    const pengTiles = [t(TileType.WAN, 5), t(TileType.WAN, 5), t(TileType.WAN, 5)];
    declarer.revealedSets = [{ type: 'PENG', tiles: pengTiles }];
    declarer.handTiles = [kongTile, t(TileType.TIAO, 9)];

    const outcome = resolveRobKongOutcome(robber, kongTile, declarer);
    expect(outcome.ok).to.equal(true);
    if (!outcome.ok) return;
    expect(outcome.isSelfDrawn).to.equal(false);
    expect(outcome.winClass).to.equal('dianpao');
    expect(outcome.isRobbingKong).to.equal(true);
    expect(outcome.buGangStands).to.equal(false);
    expect(outcome.productLabel).to.equal('抢杠胡');

    // 纯函数不推进补杠、不移交牌权
    expect(declarer.revealedSets[0].type).to.equal('PENG');
    expect(declarer.revealedSets[0].tiles).to.have.length(3);
    expect(declarer.handTiles.some((x) => x.id === kongTile.id)).to.equal(true);
  });

  it('handleBuGang 抢成：补杠不落地、牌权移交、点炮类', async () => {
    const game = new Game();
    game.setupPlayers(true);
    const wall = TileManager.getInstance();
    wall.reset();
    const handler = new GameEventHandler(game, wall);
    game.setState(GameState.PLAYING);

    const players = game.getAllPlayers();
    const declarer = players[0];
    const robber = players[1];
    game.setCurrentPlayerIndex(0);

    const kongTile = dealRobberListening5Wan(robber);
    declarer.revealedSets = [{
      type: 'PENG',
      tiles: [t(TileType.WAN, 5), t(TileType.WAN, 5), t(TileType.WAN, 5)],
    }];
    declarer.handTiles = [kongTile, t(TileType.TIAO, 1), t(TileType.TIAO, 2)];

    const ok = await handler.handleBuGang(declarer);
    expect(ok).to.equal(true);

    // 补杠不落地
    expect(declarer.revealedSets[0].type).to.equal('PENG');
    expect(declarer.revealedSets[0].tiles).to.have.length(3);
    // 牌权：杠家不再持有，抢家持有
    expect(declarer.handTiles.some((x) => x.id === kongTile.id)).to.equal(false);
    expect(robber.handTiles.some((x) => x.id === kongTile.id)).to.equal(true);
    expect(robber.state).to.equal(PlayerState.WON);
    expect(game.state).to.equal(GameState.ENDED);
    expect(handler.getLastWinKind()).to.equal('ron');
  });

  it('产品/UI 主文案统一「抢杠胡」', () => {
    expect(ROBBING_KONG_PRODUCT_LABEL).to.equal('抢杠胡');
    expect(ScoreCalculator.getWinTypeInfo(HuType.ROBBING_KONG).name).to.equal('抢杠胡');
    const scored = ScoreCalculator.calculateScore(
      new Player(1, 'p', PlayerType.HUMAN),
      HuType.PING_HU,
      { isRobbingKong: true }
    );
    expect(scored.details.some((d) => d.factor === '抢杠胡')).to.equal(true);
  });

  it('补杠检测对杠家仍返回补杠类型，不因可被抢而改成抢杠类型', () => {
    const declarer = new Player(1, '杠家', PlayerType.AI);
    const robber = new Player(2, '抢家', PlayerType.HUMAN);
    const kongTile = dealRobberListening5Wan(robber);

    declarer.revealedSets = [{
      type: 'PENG',
      tiles: [t(TileType.WAN, 5), t(TileType.WAN, 5), t(TileType.WAN, 5)],
    }];
    declarer.handTiles = [kongTile];

    const bu = RuleEngine.checkBuGang(declarer, [declarer, robber]);
    expect(bu.canGang).to.equal(true);
    expect(bu.gangType).to.equal('补杠');
  });
});
