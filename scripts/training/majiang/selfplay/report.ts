import { P1_PARAM_SPACE, P1Params } from '../../../../src/majiang/strategy/heuristics/p1-params';
import type { WinRate } from './stats';

const KEYS = Object.keys(P1_PARAM_SPACE) as Array<keyof P1Params>;

export interface TrialRecord {
  k: number;
  params: P1Params;
  vsChampion: WinRate;
  gate: WinRate | null;
  promoted: boolean;
  /** 与冠军打法完全相同，未跑第二批与闸门 */
  noChange: boolean;
}

export interface Generation {
  gen: number;
  params: P1Params;
  fromTrial: number | null;
  gate: WinRate;
}

export interface FinalCheck {
  championVsLegacy: WinRate;
  gen0VsLegacy: WinRate;
  /** 最终冠军 对 3 个第 0 代；冠军就是第 0 代时为 null */
  championVsGen0: WinRate | null;
}

export function renderDefaultParamsFile(p: P1Params): string {
  const body = KEYS.map((k) => `  ${k}: ${p[k]},`).join('\n');
  return (
    `import type { P1Params } from './p1-params';\n\n` +
    `/** P1 默认参数：自我对弈循环晋级后整文件覆盖，手改会被覆盖 */\n` +
    `export const DEFAULT_P1_PARAMS: P1Params = {\n${body}\n};\n`
  );
}

const pct = (x: number) => `${(x * 100).toFixed(2)}%`;
const ci = (w: WinRate) => `${pct(w.rate)}（${pct(w.lower)} ~ ${pct(w.upper)}，${w.games} 局 / ${w.seeds} 种子）`;
const paramsText = (p: P1Params) => KEYS.map((k) => `${k}=${p[k]}`).join(' ');

export function renderReport(r: {
  startedAt: string;
  finishedAt: string;
  stopReason: string;
  generations: Generation[];
  trials: TrialRecord[];
  finalCheck: FinalCheck | null;
  writeReason: string;
}): string {
  const fc = r.finalCheck;
  const none = '未跑到最终对比';
  const lines = [
    '# 麻将 P1 自我对弈调参报告',
    '',
    `- 开始：${r.startedAt}`,
    `- 结束：${r.finishedAt}`,
    `- 停止原因：${r.stopReason}`,
    `- 评测挑战者：${r.trials.length} 个；晋级：${r.generations.length - 1} 次`,
    `- 打法无变化的挑战者：${r.trials.filter((t) => t.noChange).length} 个`,
    `- 已写回游戏默认参数：${r.writeReason}`,
    '',
    '## 最终对比（同一组新种子）',
    '',
    '| 对局 | 胜局占比（95% 置信区间） |',
    '|---|---|',
    `| 最终冠军 对 3 个旧版 AI | ${fc ? ci(fc.championVsLegacy) : none} |`,
    `| 第 0 代 对 3 个旧版 AI | ${fc ? ci(fc.gen0VsLegacy) : none} |`,
    `| 最终冠军 对 3 个第 0 代 | ${!fc ? none : fc.championVsGen0 ? ci(fc.championVsGen0) : '冠军即第 0 代，未比'} |`,
    '',
    '## 每代冠军',
    '',
    '| 代 | 来自挑战者 | 参数 | 闸门：对 3 个旧版 AI |',
    '|---|---|---|---|',
    ...r.generations.map((g) => `| ${g.gen} | ${g.fromTrial ?? '—'} | ${paramsText(g.params)} | ${ci(g.gate)} |`),
    '',
    '## 全部挑战者',
    '',
    '| 序号 | 参数 | 对 3 个冠军 | 闸门 | 结果 |',
    '|---|---|---|---|---|',
    ...r.trials.map(
      (t) =>
        `| ${t.k} | ${paramsText(t.params)} | ${ci(t.vsChampion)} | ${t.gate ? ci(t.gate) : '—'} | ${t.noChange ? '无变化' : t.promoted ? '晋级' : '落选'} |`
    ),
    '',
    '> 只调现有规则的权重，有天花板；突破需要蒙特卡洛或神经网络，另立设计。自动化通过 ≠ 人工验收通过。',
    '',
  ];
  return lines.join('\n');
}
