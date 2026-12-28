import { expect } from 'chai';
import { TileManager } from '../../src/majiang/core/tile-manager';
import { Tile, TileType, createFullTileSet } from '../../src/majiang/core/tile';
import { determinizeMcWorld, unseenPool } from '../../src/majiang/strategy/mc/p1-mc-determinize';
import type { McPublicView } from '../../src/majiang/strategy/mc/p1-mc-public-view';

function view(): McPublicView {
  return {
    selfIndex: 0,
    selfHand: [new Tile(TileType.WAN, 1, 0)],
    seats: [
      { handCount: 1, discards: [], melds: [] },
      { handCount: 1, discards: [], melds: [] },
      { handCount: 1, discards: [], melds: [] },
      { handCount: 1, discards: [], melds: [] },
    ],
    remainingTiles: 132,
    ghost: null,
    ghostIndicator: null,
    currentPlayerIndex: 0,
    lastDiscardedTile: null,
    enableGhost: false,
  };
}

describe('p1_mc 补全', () => {
  it('未见牌数量等于三家手牌加牌墙', () => {
    const v = view();
    expect(unseenPool(v).length).to.equal(3 + 132);
  });

  it('补全后自己手牌不变，三家张数与牌墙张数对得上', () => {
    const world = determinizeMcWorld(view(), () => 0.3);
    expect(world).to.not.equal(null);
    expect(world!.hands[0].map((t) => t.id)).to.deep.equal([0]);
    expect(world!.hands[1].length).to.equal(1);
    expect(world!.wall.length).to.equal(132);
  });

  it('公开张数矛盾时返回 null', () => {
    const v = view();
    v.remainingTiles = 10;
    expect(determinizeMcWorld(v, () => 0.1)).to.equal(null);
  });

  it('未见池多重集合只由公开已见牌决定', () => {
    const v = view();
    v.selfHand = [new Tile(TileType.WAN, 1, 0), new Tile(TileType.WAN, 2, 4)];
    v.seats[0].discards = [new Tile(TileType.WAN, 3, 8)];
    v.seats[1].discards = [new Tile(TileType.TONG, 1, 72)];
    v.seats[2].melds = [
      {
        type: 'PENG',
        tiles: [
          new Tile(TileType.FENG, 1, 108),
          new Tile(TileType.FENG, 1, 109),
          new Tile(TileType.FENG, 1, 110),
        ],
      },
    ];
    v.ghostIndicator = new Tile(TileType.TIAO, 1, 36);

    const seenIds = new Set([0, 4, 8, 72, 108, 109, 110, 36]);
    const expectedIds = createFullTileSet()
      .filter((t) => !seenIds.has(t.id))
      .map((t) => t.id)
      .sort((a, b) => a - b);
    const poolIds = unseenPool(v)
      .map((t) => t.id)
      .sort((a, b) => a - b);
    expect(poolIds).to.deep.equal(expectedIds);

    v.remainingTiles = 1;
    v.seats[1].handCount = 9;
    expect(
      unseenPool(v)
        .map((t) => t.id)
        .sort((a, b) => a - b)
    ).to.deep.equal(expectedIds);
  });

  it('补全只用未见池发牌，且不跟真实牌山生成世界', () => {
    const tm = TileManager.getInstance();
    tm.reset();
    const liveIds = tm.capture().tiles.map((t) => t.id);

    const v = view();
    v.selfHand = [new Tile(TileType.WAN, 1, 0), new Tile(TileType.WAN, 2, 4)];
    v.seats[0].handCount = 2;
    v.seats[0].discards = [new Tile(TileType.WAN, 3, 8)];
    v.seats[1].handCount = 2;
    v.seats[1].discards = [new Tile(TileType.TONG, 1, 72)];
    v.seats[2].handCount = 2;
    v.seats[2].melds = [
      {
        type: 'PENG',
        tiles: [
          new Tile(TileType.FENG, 1, 108),
          new Tile(TileType.FENG, 1, 109),
          new Tile(TileType.FENG, 1, 110),
        ],
      },
    ];
    v.seats[3].handCount = 2;
    v.ghostIndicator = new Tile(TileType.TIAO, 1, 36);
    const seenIds = [0, 4, 8, 72, 108, 109, 110, 36];
    v.remainingTiles = 136 - seenIds.length - 2 - 2 - 2;

    const poolIds = new Set(unseenPool(v).map((t) => t.id));
    const world = determinizeMcWorld(v, () => 0.42);
    expect(world).to.not.equal(null);
    expect(world!.hands[0].map((t) => t.id)).to.deep.equal(v.selfHand.map((t) => t.id));
    expect(world!.hands[1].length).to.equal(v.seats[1].handCount);
    expect(world!.hands[2].length).to.equal(v.seats[2].handCount);
    expect(world!.hands[3].length).to.equal(v.seats[3].handCount);
    expect(world!.wall.length).to.equal(v.remainingTiles);

    const dealt = [...world!.hands[1], ...world!.hands[2], ...world!.hands[3], ...world!.wall];
    expect(dealt.every((t) => poolIds.has(t.id))).to.equal(true);

    const publicNonHandIds = seenIds.filter((id) => !v.selfHand.some((t) => t.id === id));
    const allIds = [
      ...world!.hands[0].map((t) => t.id),
      ...dealt.map((t) => t.id),
      ...publicNonHandIds,
    ];
    expect(allIds.length).to.equal(136);
    expect(new Set(allIds).size).to.equal(136);
    expect(liveIds.length).to.equal(136);
  });
});
