import { P1_PARAM_SPACE, P1Params } from '../../../../src/majiang/strategy/heuristics/p1-params';

const KEYS = Object.keys(P1_PARAM_SPACE) as Array<keyof P1Params>;

/** 随机选 1 或 2 个参数各走一步；越界则反向走（范围都至少两格，反向一定合法） */
export function mutate(champion: P1Params, rng: () => number): P1Params {
  const count = rng() < 0.5 ? 1 : 2;
  const pool = [...KEYS];
  const next = { ...champion };
  for (let i = 0; i < count; i++) {
    const [k] = pool.splice(Math.floor(rng() * pool.length), 1);
    const { min, max, step } = P1_PARAM_SPACE[k];
    const dir = rng() < 0.5 ? -1 : 1;
    const v = champion[k] + dir * step;
    next[k] = v < min || v > max ? champion[k] - dir * step : v;
  }
  return next;
}

export function paramsKey(p: P1Params): string {
  return KEYS.map((k) => p[k]).join(',');
}
