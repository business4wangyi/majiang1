import { expect } from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import { renderDefaultParamsFile } from '../../scripts/training/majiang/selfplay/report';
import { createFullTileSet, shuffleTiles } from '../../src/majiang/core/tile';
import { TileManager } from '../../src/majiang/core/tile-manager';
import { mulberry32 } from '../../scripts/training/majiang/selfplay/rng';
import type { GameOutcome } from '../../scripts/training/majiang/selfplay/harness';
import {
  challengerWinRate,
  holdoutPasses,
  judge,
  judgeNetScore,
  passesGate,
  summarizeOutcomes,
  WinRate,
} from '../../scripts/training/majiang/selfplay/stats';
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

  it('综合指标：正确汇总净得分、自摸率、放铳率、流局率与平均胡牌分（按种子簇算误差）', () => {
    const mk = (
      seed: number,
      challengerSeat: number,
      winners: number[],
      winKind: 'tsumo' | 'ron' | 'draw',
      loserSeat: number | null,
      deltas: number[],
      softFail = false
    ): GameOutcome => ({
      seed,
      challengerSeat,
      bankerSeat: 0,
      winners,
      softFail,
      enableGhost: false,
      winKind,
      loserSeat,
      deltas,
      challengerDelta: deltas[challengerSeat] ?? 0,
    });

    const outcomes: GameOutcome[] = [
      // 种子 1：4 有效局，挑战者自摸 +6、点炮赢 +4、放铳 -2、流局 0 => 净得分合计 +8
      mk(1, 0, [0], 'tsumo', null, [6, -2, -2, -2]),
      mk(1, 1, [1], 'ron', 2, [0, 4, -4, 0]),
      mk(1, 2, [3], 'ron', 2, [0, 0, -2, 2]),
      mk(1, 3, [], 'draw', null, [0, 0, 0, 0]),
      // 种子 2：4 有效局 + 1 softFail，挑战者被自摸 -2、旁观 0、放铳 -4、流局 0 => 净得分合计 -6
      mk(2, 0, [1], 'tsumo', null, [-2, 6, -2, -2]),
      mk(2, 1, [2], 'ron', 3, [0, 0, 2, -2]),
      mk(2, 2, [0], 'ron', 2, [4, 0, -4, 0]),
      mk(2, 3, [], 'draw', null, [0, 0, 0, 0]),
      mk(2, 0, [], 'draw', null, [0, 0, 0, 0], true),
    ];

    const summary = summarizeOutcomes(outcomes);
    expect(summary.games).to.equal(9);
    expect(summary.validGames).to.equal(8);
    expect(summary.decided).to.equal(6);
    expect(summary.seeds).to.equal(2);
    expect(summary.softFails).to.equal(1);
    expect(summary.enableGhost).to.equal(false);

    // 净得分合计 (+8 - 6) = +2，8 有效局均值 = +0.25
    // 簇残差：种子1 = 8 - 0.25*4 = 7，种子2 = -6 - 0.25*4 = -7；ss = 98；se = sqrt(2*98)/8 = 14/8 = 1.75
    expect(summary.netScore.mean).to.be.closeTo(0.25, 1e-9);
    expect(summary.netScore.lower).to.be.closeTo(0.25 - 1.96 * 1.75, 1e-9);
    expect(summary.netScore.upper).to.be.closeTo(0.25 + 1.96 * 1.75, 1e-9);

    // 比率指标
    expect(summary.decidedWinRate.rate).to.be.closeTo(2 / 6, 1e-9);
    expect(summary.allWinRate.mean).to.be.closeTo(2 / 8, 1e-9);
    expect(summary.tsumoRate.mean).to.be.closeTo(1 / 8, 1e-9);
    expect(summary.tsumoShareOfWins).to.be.closeTo(1 / 2, 1e-9);
    expect(summary.dealInRate.mean).to.be.closeTo(2 / 8, 1e-9);
    expect(summary.drawRate.mean).to.be.closeTo(2 / 8, 1e-9);
    expect(summary.avgWinScore.mean).to.be.closeTo((6 + 4) / 2, 1e-9);
    expect(summary.avgDealInLoss.mean).to.be.closeTo((2 + 4) / 2, 1e-9);
  });

  it('综合指标：镜像 4 局（同种子轮换零和）净得分严格为 0 且区间宽度为 0', () => {
    const mirror = [0, 1, 2, 3].map((seat): GameOutcome => ({
      seed: 7,
      challengerSeat: seat,
      bankerSeat: 0,
      winners: [0],
      softFail: false,
      enableGhost: false,
      winKind: 'tsumo',
      loserSeat: null,
      deltas: [6, -2, -2, -2],
      challengerDelta: [6, -2, -2, -2][seat],
    }));
    const s = summarizeOutcomes(mirror);
    expect(s.netScore.mean).to.equal(0);
    expect(s.netScore.lower).to.equal(0);
    expect(s.netScore.upper).to.equal(0);
    expect(judgeNetScore(s.netScore, s.validGames, false)).to.equal('no-change');
    expect(judgeNetScore({ mean: 0.5, lower: 0.1, upper: 0.9, se: 0.2 }, 80, false)).to.equal('promote-candidate');
    expect(judgeNetScore({ mean: -0.5, lower: -0.9, upper: -0.1, se: 0.2 }, 80, false)).to.equal('reject');
    expect(judgeNetScore({ mean: 0.1, lower: -0.2, upper: 0.4, se: 0.15 }, 80, false)).to.equal('need-more');
    expect(judgeNetScore({ mean: 0.1, lower: -0.2, upper: 0.4, se: 0.15 }, 80, true)).to.equal('reject');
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
