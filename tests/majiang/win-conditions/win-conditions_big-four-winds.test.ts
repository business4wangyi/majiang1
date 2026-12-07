import { Tile, TileType } from '../../../src/majiang/core/tile';
import { TileSet } from '../../../src/majiang/core/rule-types';
import { BigFourWindsDetector } from '../../../src/majiang/core/win-conditions/win-conditions_big-four-winds';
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

describe('BigFourWindsDetector', () => {
  let detector: BigFourWindsDetector;

  beforeEach(() => {
    detector = new BigFourWindsDetector();
  });

  describe('Valid Big Four Winds scenarios', () => {
    it('should detect three wind pungs in hand plus fourth wind pair and extra pair', () => {
      const handTiles = [
        ...createTiles(TileType.FENG, [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4], 1),
        ...createTiles(TileType.WAN, [9, 9], 12),
      ];
      expect(detector.detect(handTiles, [])).to.be.true;
    });

    it('should detect four wind melds when one wind has meld and pair', () => {
      const handTiles = createTiles(TileType.FENG, [1, 1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4], 1);
      expect(detector.detect(handTiles, [])).to.be.true;
    });

    it('should detect with three wind pungs revealed and north pair in hand', () => {
      const handTiles = createTiles(TileType.FENG, [4, 4], 1);
      const revealedSets: TileSet[] = [
        createPung(TileType.FENG, 1, 3),
        createPung(TileType.FENG, 2, 6),
        createPung(TileType.FENG, 3, 9),
      ];
      expect(detector.detect(handTiles, revealedSets)).to.be.true;
    });

    it('should detect with four wind kongs in revealed sets and pair in hand', () => {
      const handTiles = createTiles(TileType.WAN, [5, 5], 1);
      const revealedSets: TileSet[] = [
        createKong(TileType.FENG, 1, 3),
        createKong(TileType.FENG, 2, 7),
        createKong(TileType.FENG, 3, 11),
        createKong(TileType.FENG, 4, 15),
      ];
      expect(detector.detect(handTiles, revealedSets)).to.be.true;
    });

    it('should detect three hand wind melds fourth wind pair and extra number pair', () => {
      const handTiles = [
        ...createTiles(TileType.FENG, [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4], 1),
        ...createTiles(TileType.WAN, [9, 9], 12),
      ];
      expect(detector.detect(handTiles, [])).to.be.true;
    });

    it('should detect mixed pungs and kongs across four winds in hand', () => {
      const handTiles = [
        ...createTiles(TileType.FENG, [1, 1, 1, 1], 1),
        ...createTiles(TileType.FENG, [2, 2, 2], 5),
        ...createTiles(TileType.FENG, [3, 3, 3], 8),
        ...createTiles(TileType.FENG, [4, 4, 4], 11),
        ...createTiles(TileType.WAN, [1, 1], 14),
      ];
      expect(detector.detect(handTiles, [])).to.be.true;
    });

    it('should detect one revealed wind kong and three wind melds in hand', () => {
      const handTiles = createTiles(TileType.FENG, [2, 2, 2, 3, 3, 3, 4, 4, 4, 1, 1], 1);
      const revealedSets: TileSet[] = [createKong(TileType.FENG, 1, 12)];
      expect(detector.detect(handTiles, revealedSets)).to.be.true;
    });
  });

  describe('Invalid Big Four Winds scenarios', () => {
    it('should not detect with only two wind pungs', () => {
      const handTiles = [
        ...createTiles(TileType.FENG, [1, 1, 1, 2, 2, 2], 1),
        ...createTiles(TileType.WAN, [3, 3, 3, 4, 4, 4, 5, 5], 7),
      ];
      expect(detector.detect(handTiles, [])).to.be.false;
    });

    it('should not detect with three wind pungs but missing fourth wind', () => {
      const handTiles = [
        ...createTiles(TileType.FENG, [1, 1, 1, 2, 2, 2, 3, 3, 3], 1),
        ...createTiles(TileType.WAN, [5, 5, 6, 6], 10),
      ];
      expect(detector.detect(handTiles, [])).to.be.false;
    });

    it('should not detect duplicate wind pung in revealed sets', () => {
      const handTiles = createTiles(TileType.FENG, [3, 3, 3, 4, 4], 1);
      const revealedSets: TileSet[] = [
        createPung(TileType.FENG, 1, 6),
        createPung(TileType.FENG, 1, 9),
        createPung(TileType.FENG, 2, 12),
      ];
      expect(detector.detect(handTiles, revealedSets)).to.be.false;
    });

    it('should not detect with three revealed wind pungs and no fourth wind tile', () => {
      const handTiles = createTiles(TileType.WAN, [1, 1], 1);
      const revealedSets: TileSet[] = [
        createPung(TileType.FENG, 1, 3),
        createPung(TileType.FENG, 2, 6),
        createPung(TileType.FENG, 3, 9),
      ];
      expect(detector.detect(handTiles, revealedSets)).to.be.false;
    });

    it('should not detect four equal wind pungs without spare pair', () => {
      const handTiles = createTiles(TileType.FENG, [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4], 1);
      expect(detector.detect(handTiles, [])).to.be.false;
    });

    it('should not detect three wind melds one wind pair but only number tiles left', () => {
      const handTiles = [
        ...createTiles(TileType.FENG, [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4], 1),
        ...createTiles(TileType.WAN, [2, 3, 4], 12),
      ];
      expect(detector.detect(handTiles, [])).to.be.false;
    });

    it('should not detect two revealed wind pungs with two other wind pairs only', () => {
      const handTiles = createTiles(TileType.FENG, [3, 3, 4, 4], 1);
      const revealedSets: TileSet[] = [
        createPung(TileType.FENG, 1, 5),
        createPung(TileType.FENG, 2, 8),
      ];
      expect(detector.detect(handTiles, revealedSets)).to.be.false;
    });

    it('should not detect with only one wind pung', () => {
      const handTiles = [
        ...createTiles(TileType.FENG, [1, 1, 1], 1),
        ...createTiles(TileType.WAN, [1, 2, 3, 4, 5, 6, 7, 8, 9, 9], 4),
      ];
      expect(detector.detect(handTiles, [])).to.be.false;
    });

    it('should not detect empty hand and no revealed winds', () => {
      expect(detector.detect([], [])).to.be.false;
    });
  });
});