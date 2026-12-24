import { expect } from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import { renderDefaultParamsFile } from '../../scripts/training/majiang/selfplay/report';
import { createFullTileSet, shuffleTiles } from '../../src/majiang/core/tile';
import { TileManager } from '../../src/majiang/core/tile-manager';
import { mulberry32 } from '../../scripts/training/majiang/selfplay/rng';
import type { GameOutcome } from '../../scripts/training/majiang/selfplay/harness';
import { challengerWinRate, holdoutPasses, judge, passesGate, WinRate } from '../../scripts/training/majiang/selfplay/stats';
import { mutate, paramsKey } from '../../scripts/training/majiang/selfplay/mutate';
import { DEFAULT_P1_PARAMS, P1_PARAM_SPACE, P1Params } from '../../src/majiang/strategy/heuristics/p1-params';

describe('selfplay · 可复现洗牌', () => {
  const order = (seed: number) =>
    shuffleTiles(createFullTileSet(), mulberry32(seed)).map((t) => t.id).join(',');

  it('同一种子两次洗牌顺序一致，不同种子不一致', () => {
    expect(order(7)).to.equal(order(7));
    expect(order(7)).to.not.equal(order(8));
  });

  it('不传随机源时仍正常洗牌（线上默认 Math.random）', () => {
    expect(shuffleTiles(createFullTileSet())).to.have.length(createFullTileSet().length);
  });

  it('TileManager 设随机源后牌山可复现，恢复后不影响默认', () => {
    const tm = TileManager.getInstance();
    const draw13 = (seed: number) => {
      tm.setRandomSource(mulberry32(seed));
      tm.reset();
      return Array.from({ length: 13 }, () => tm.drawTile()!.id).join(',');
    };
    try {
      expect(draw13(3)).to.equal(draw13(3));
    } finally {
      tm.setRandomSource();
      tm.reset();
    }
  });
});

const g = (seed: number, challengerSeat: number, winners: number[], softFail = false): GameOutcome =>
  ({ seed, challengerSeat, bankerSeat: 0, winners, softFail });

describe('selfplay · 统计口径', () => {
  it('以种子为簇算置信区间；流局与出错局不计入有胜负局', () => {
    const outcomes = [
      // 种子 1：4 局有胜负，挑战者赢 2
      g(1, 0, [0]), g(1, 1, [1]), g(1, 2, [0]), g(1, 3, [0]),
      // 种子 2：4 局有胜负，挑战者赢 0；另有 1 流局 1 出错
      g(2, 0, [1]), g(2, 1, [2]), g(2, 2, [3]), g(2, 3, [0]), g(2, 0, []), g(2, 1, [], true),
    ];
    const wr = challengerWinRate(outcomes);
    expect(wr.decided).to.equal(8);
    expect(wr.seeds).to.equal(2);
    expect(wr.softFails).to.equal(1);
    expect(wr.games).to.equal(10);
    expect(wr.rate).to.equal(0.25);
    // 簇残差 (2-1)^2 + (0-1)^2 = 2；se = sqrt(2/1 * 2) / 8 = 0.25
    expect(wr.lower).to.be.closeTo(0.25 - 1.96 * 0.25, 1e-9);
    expect(wr.upper).to.be.closeTo(0.25 + 1.96 * 0.25, 1e-9);
  });

  it('两段式判定与回归闸门', () => {
    const wr = (lower: number, upper: number, rate = (lower + upper) / 2): WinRate =>
      ({ rate, lower, upper, games: 0, decided: 0, seeds: 0, softFails: 0 });
    expect(judge(wr(0.26, 0.3), false)).to.equal('promote-candidate');
    expect(judge(wr(0.2, 0.24), false)).to.equal('reject');
    expect(judge(wr(0.23, 0.27), false)).to.equal('need-more');
    expect(judge(wr(0.23, 0.27), true)).to.equal('reject');
    expect(judge(wr(0.251, 0.27), true)).to.equal('promote-candidate');
    expect(passesGate(wr(0, 0, 0.42), wr(0, 0, 0.44))).to.equal(true);
    expect(passesGate(wr(0, 0, 0.419), wr(0, 0, 0.44))).to.equal(false);
  });

  it('与冠军打法完全相同（恰好 25% 且区间宽度为 0）判为无变化', () => {
    const same: WinRate = { rate: 0.25, lower: 0.25, upper: 0.25, games: 16, decided: 12, seeds: 4, softFails: 0 };
    expect(judge(same, false)).to.equal('no-change');
    expect(judge(same, true)).to.equal('no-change');
    expect(judge({ ...same, decided: 0 }, false)).to.not.equal('no-change');
    expect(judge({ ...same, rate: 0.25, lower: 0.2, upper: 0.3 }, false)).to.equal('need-more');
  });

  it('留出集写回门槛：冠军对第 0 代置信区间下限须高于 25%', () => {
    const w = (lower: number): WinRate => ({ rate: lower + 0.01, lower, upper: lower + 0.02, games: 0, decided: 1, seeds: 0, softFails: 0 });
    expect(holdoutPasses(null)).to.equal(false);
    expect(holdoutPasses(w(0.25))).to.equal(false);
    expect(holdoutPasses(w(0.2501))).to.equal(true);
  });
});

describe('selfplay · 挑战者生成', () => {
  const keys = Object.keys(P1_PARAM_SPACE) as Array<keyof P1Params>;

  it('只动 1~2 个参数，每个恰好一步，且不出范围', () => {
    const rng = mulberry32(42);
    const edge: P1Params = { ...DEFAULT_P1_PARAMS, ukeireTolerance: 4, dangerSuit: 1, defenseTilesLeftMax: 72 };
    for (const champion of [DEFAULT_P1_PARAMS, edge]) {
      for (let i = 0; i < 500; i++) {
        const c = mutate(champion, rng);
        const changed = keys.filter((k) => c[k] !== champion[k]);
        expect(changed.length).to.be.within(1, 2);
        for (const k of keys) {
          const { min, max, step } = P1_PARAM_SPACE[k];
          expect(c[k]).to.be.within(min, max);
          if (changed.includes(k)) expect(Math.abs(c[k] - champion[k])).to.equal(step);
        }
      }
    }
  });

  it('paramsKey 对相同参数相同、不同参数不同', () => {
    expect(paramsKey({ ...DEFAULT_P1_PARAMS })).to.equal(paramsKey(DEFAULT_P1_PARAMS));
    expect(paramsKey({ ...DEFAULT_P1_PARAMS, dangerHonor: 2 })).to.not.equal(paramsKey(DEFAULT_P1_PARAMS));
  });
});

describe('selfplay · 写回默认参数', () => {
  it('按当前默认值生成的文件与 p1-default-params.ts 逐字一致', () => {
    const file = path.join(__dirname, '../../src/majiang/strategy/heuristics/p1-default-params.ts');
    expect(renderDefaultParamsFile(DEFAULT_P1_PARAMS)).to.equal(fs.readFileSync(file, 'utf8'));
  });
});
