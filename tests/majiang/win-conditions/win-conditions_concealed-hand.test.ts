import { Tile, TileType } from '../../../src/majiang/core/tile';
import { TileSet } from '../../../src/majiang/core/rule-types';
import { ConcealedHandDetector } from '../../../src/majiang/core/win-conditions/win-conditions_concealed-hand';
import { expect } from 'chai';

function createTiles(type: TileType, values: number[], startId = 1): Tile[] {
  let id = startId;
  return values.map((value) => new Tile(type, value, id++));
}

function createPung(type: TileType, value: number, startId = 1): TileSet {
  return {
    type: 'PENG',
    tiles: [
      new Tile(type, value, startId),
      new Tile(type, value, startId + 1),
      new Tile(type, value, startId + 2),
    ],
  };
}

function createChow(type: TileType, startValue: number, startId = 1): TileSet {
  return {
    type: 'CHI',
    tiles: [
      new Tile(type, startValue, startId),
      new Tile(type, startValue + 1, startId + 1),
      new Tile(type, startValue + 2, startId + 2),
    ],
  };
}

function createKong(type: TileType, value: number, startId = 1): TileSet {
  return {
    type: 'GANG',
    tiles: [
      new Tile(type, value, startId),
      new Tile(type, value, startId + 1),
      new Tile(type, value, startId + 2),
      new Tile(type, value, startId + 3),
    ],
  };
}

describe('ConcealedHandDetector', () => {
  let detector: ConcealedHandDetector;

  beforeEach(() => {
    detector = new ConcealedHandDetector();
  });

  describe('Valid Concealed Hand scenarios', () => {
    it('should detect standard concealed hand with sequences and pair', () => {
      const handTiles = [
        ...createTiles(TileType.WAN, [1, 1], 1),
        ...createTiles(TileType.WAN, [2, 3, 4], 3),
        ...createTiles(TileType.WAN, [5, 6, 7], 6),
        ...createTiles(TileType.WAN, [8, 8, 8], 9),
        ...createTiles(TileType.TIAO, [1, 2, 3], 12),
      ];
      expect(detector.detect(handTiles, [])).to.be.true;
    });

    it('should detect concealed all-pungs hand', () => {
      const handTiles = createTiles(
        TileType.WAN,
        [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5],
        1,
      );
      expect(detector.detect(handTiles, [])).to.be.true;
    });

    it('should detect concealed mixed suits with one chow in hand only', () => {
      const handTiles = [
        ...createTiles(TileType.WAN, [1, 1, 1, 2, 2], 1),
        ...createTiles(TileType.TIAO, [3, 3, 3, 4, 5, 6], 6),
        ...createTiles(TileType.TONG, [7, 8, 9], 12),
      ];
      expect(detector.detect(handTiles, [])).to.be.true;
    });

    it('should detect when drawn tile completes concealed wait', () => {
      const handTiles = [
        ...createTiles(TileType.WAN, [1, 2, 3, 4, 5, 6, 7, 8, 9], 1),
        ...createTiles(TileType.TIAO, [2, 2, 3, 3, 3], 10),
      ];
      expect(detector.detect(handTiles, [])).to.be.true;
    });

    it('should detect with honor tiles in concealed hand', () => {
      const handTiles = [
        ...createTiles(TileType.FENG, [1, 1, 1], 1),
        ...createTiles(TileType.WAN, [1, 1, 1, 2, 2, 2], 4),
        ...createTiles(TileType.TIAO, [3, 3, 3], 10),
        ...createTiles(TileType.TONG, [5, 5], 13),
      ];
      expect(detector.detect(handTiles, [])).to.be.true;
    });

    it('should detect seven pairs as concealed winning shape', () => {
      const handTiles = createTiles(
        TileType.WAN,
        [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7],
        1,
      );
      expect(detector.detect(handTiles, [])).to.be.true;
    });
  });

  describe('Invalid Concealed Hand scenarios', () => {
    it('should not detect with revealed pung', () => {
      const handTiles = createTiles(TileType.WAN, [1, 1, 4, 5, 6, 7, 8, 9], 1);
      const revealedSets: TileSet[] = [createPung(TileType.TIAO, 5, 10)];
      expect(detector.detect(handTiles, revealedSets)).to.be.false;
    });

    it('should not detect with revealed chow', () => {
      const handTiles = [
        ...createTiles(TileType.WAN, [1, 1, 1, 2, 2, 2, 3, 3], 1),
        ...createTiles(TileType.TIAO, [4, 4], 9),
      ];
      const revealedSets: TileSet[] = [createChow(TileType.TONG, 1, 11)];
      expect(detector.detect(handTiles, revealedSets)).to.be.false;
    });

    it('should not detect with revealed kong', () => {
      const handTiles = [
        ...createTiles(TileType.WAN, [1, 1, 1, 2, 2, 2, 3, 3, 3], 1),
        ...createTiles(TileType.TIAO, [4, 4], 10),
      ];
      const revealedSets: TileSet[] = [createKong(TileType.TONG, 5, 12)];
      expect(detector.detect(handTiles, revealedSets)).to.be.false;
    });

    it('should not detect with only thirteen tiles', () => {
      const handTiles = createTiles(TileType.WAN, [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5], 1);
      expect(detector.detect(handTiles, [])).to.be.false;
    });

    it('should not detect with fifteen tiles', () => {
      const handTiles = createTiles(
        TileType.WAN,
        [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 6],
        1,
      );
      expect(detector.detect(handTiles, [])).to.be.false;
    });

    it('should not detect broken hand pattern without valid melds', () => {
      const handTiles = [
        ...createTiles(TileType.WAN, [1, 2, 4, 5, 7, 8], 1),
        ...createTiles(TileType.TIAO, [1, 3, 5, 7, 9, 2, 4, 6], 7),
      ];
      expect(detector.detect(handTiles, [])).to.be.false;
    });

    it('should not detect empty hand', () => {
      expect(detector.detect([], [])).to.be.false;
    });
  });
});