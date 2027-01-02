import { DiscardCandidateScore } from '../heuristics/discard-ranker';
import { McAction, tileKey } from './p1-mc-candidates';

function isDiscardList(candidates: McAction[]): boolean {
  return candidates.length > 0 && candidates.every((a) => a.type === 'discard');
}

function discardKey(action: McAction): string | null {
  return action.type === 'discard' ? action.tileKey : null;
}

function uniqueRankedKeys(ranked: DiscardCandidateScore[]): string[] {
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const row of ranked) {
    const key = tileKey(row.tile);
    if (seen.has(key)) continue;
    seen.add(key);
    keys.push(key);
  }
  return keys;
}

function shantenByKey(ranked: DiscardCandidateScore[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of ranked) {
    const key = tileKey(row.tile);
    if (!map.has(key)) map.set(key, row.shantenAfter);
  }
  return map;
}

/** 出牌按上一代排序留前 keepTop 种，并强制留下 fallback；非出牌候选原样返回。 */
export function pruneDiscardCandidates(opts: {
  candidates: McAction[];
  fallback: McAction;
  ranked: DiscardCandidateScore[];
  keepTop: number;
}): McAction[] {
  const { candidates, fallback, ranked, keepTop } = opts;
  if (!isDiscardList(candidates)) return candidates;

  const keep = new Set(uniqueRankedKeys(ranked).slice(0, Math.max(0, keepTop)));
  const fallbackKey = discardKey(fallback);
  if (fallbackKey) keep.add(fallbackKey);

  const pruned = candidates.filter((action) => {
    const key = discardKey(action);
    return key !== null && keep.has(key);
  });
  if (fallbackKey && !pruned.some((a) => discardKey(a) === fallbackKey) && fallback.type === 'discard') {
    pruned.push(fallback);
  }
  return pruned;
}

/** 其余出牌打出后向听都比 fallback 差至少 skipShantenGap 时，整手不搜。 */
export function shouldSkipDiscardSearch(opts: {
  candidates: McAction[];
  fallback: McAction;
  ranked: DiscardCandidateScore[];
  skipShantenGap: number;
}): boolean {
  const { candidates, fallback, ranked, skipShantenGap } = opts;
  if (!isDiscardList(candidates) || fallback.type !== 'discard') return false;
  const shanten = shantenByKey(ranked);
  const fallbackShanten = shanten.get(fallback.tileKey);
  if (fallbackShanten === undefined) return false;

  let sawOther = false;
  for (const action of candidates) {
    if (action.type !== 'discard' || action.tileKey === fallback.tileKey) continue;
    const other = shanten.get(action.tileKey);
    if (other === undefined) return false;
    sawOther = true;
    if (other < fallbackShanten + skipShantenGap) return false;
  }
  return sawOther;
}
