import { Tile, TileType } from './tile';
import { GhostIdentity, isGhostTile } from './ghost';

/** [有将 0/1][面子数 0..4] → 最多搭子数；-1 表示该组合不可达 */
type BlockTable = number[][];

function emptyTable(): BlockTable {
  return [
    [-1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1],
  ];
}

function groupCounts(tiles: Tile[]): Array<{ counts: number[]; honor: boolean }> {
  const wan = new Array(9).fill(0);
  const tiao = new Array(9).fill(0);
  const tong = new Array(9).fill(0);
  const honors = new Array(7).fill(0);
  for (const t of tiles) {
    if (t.type === TileType.WAN) wan[t.value - 1]++;
    else if (t.type === TileType.TIAO) tiao[t.value - 1]++;
    else if (t.type === TileType.TONG) tong[t.value - 1]++;
    else if (t.type === TileType.FENG) honors[t.value - 1]++;
    else if (t.type === TileType.JIAN) honors[3 + t.value]++;
  }
  return [
    { counts: wan, honor: false },
    { counts: tiao, honor: false },
    { counts: tong, honor: false },
    { counts: honors, honor: true },
  ];
}

// ponytail: 无上限 Map，键空间受单花色计数组合限制（实战远小于 5^9）；内存敏感时换 LRU。
const tableCache = new Map<number, BlockTable>();

function blockTable(counts: number[], honor: boolean): BlockTable {
  let key = honor ? 1 : 2;
  for (const n of counts) key = key * 5 + n;
  const cached = tableCache.get(key);
  if (cached) return cached;

  const table = emptyTable();
  const c = [...counts];
  const take = (idx: number[], next: () => void): void => {
    for (const i of idx) c[i]--;
    next();
    for (const i of idx) c[i]++;
  };
  const dfs = (from: number, head: number, sets: number, tatsu: number): void => {
    let i = from;
    while (i < c.length && c[i] === 0) i++;
    if (i === c.length) {
      const s = Math.min(sets, 4);
      if (tatsu > table[head][s]) table[head][s] = tatsu;
      return;
    }
    const canSeq = !honor && i + 2 < c.length;
    if (c[i] >= 3) take([i, i, i], () => dfs(i, head, sets + 1, tatsu));
    if (canSeq && c[i + 1] > 0 && c[i + 2] > 0) {
      take([i, i + 1, i + 2], () => dfs(i, head, sets + 1, tatsu));
    }
    if (c[i] >= 2) {
      if (head === 0) take([i, i], () => dfs(i, 1, sets, tatsu));
      take([i, i], () => dfs(i, head, sets, tatsu + 1));
    }
    if (!honor && i + 1 < c.length && c[i + 1] > 0) {
      take([i, i + 1], () => dfs(i, head, sets, tatsu + 1));
    }
    if (canSeq && c[i + 2] > 0) take([i, i + 2], () => dfs(i, head, sets, tatsu + 1));
    take([i], () => dfs(i + 1, head, sets, tatsu));
  };
  dfs(0, 0, 0, 0);
  tableCache.set(key, table);
  return table;
}

type Groups = Array<{ counts: number[]; honor: boolean }>;

function regularFromGroups(groups: Groups, meldCount: number): number {
  let dp = emptyTable();
  dp[0][0] = 0;
  for (const group of groups) {
    const t = blockTable(group.counts, group.honor);
    const next = emptyTable();
    for (let h1 = 0; h1 <= 1; h1++) {
      for (let s1 = 0; s1 <= 4; s1++) {
        if (dp[h1][s1] < 0) continue;
        for (let h2 = 0; h1 + h2 <= 1; h2++) {
          for (let s2 = 0; s2 <= 4; s2++) {
            if (t[h2][s2] < 0) continue;
            const s = Math.min(4, s1 + s2);
            next[h1 + h2][s] = Math.max(next[h1 + h2][s], dp[h1][s1] + t[h2][s2]);
          }
        }
      }
    }
    dp = next;
  }
  let best = 8;
  for (let h = 0; h <= 1; h++) {
    for (let s = 0; s <= 4; s++) {
      if (dp[h][s] < 0) continue;
      const sets = Math.min(4, s + meldCount);
      const tatsu = Math.min(dp[h][s], 4 - sets);
      best = Math.min(best, 8 - 2 * sets - tatsu - h);
    }
  }
  return best;
}

/** 普通牌型（四面子一将）：8 - 2×面子 - 搭子 - 将，面子 + 搭子 ≤ 4（含副露） */
export function regularShanten(tiles: Tile[], meldCount: number): number {
  return regularFromGroups(groupCounts(tiles), meldCount);
}

/** 34 种牌计数：万 0-8、条 9-17、筒 18-26、风 27-30、箭 31-33 */
function flatCounts(groups: Groups): number[] {
  return [...groups[0].counts, ...groups[1].counts, ...groups[2].counts, ...groups[3].counts];
}

function sevenPairsFromCounts(counts: number[]): number {
  let pairs = 0;
  let kinds = 0;
  for (const n of counts) {
    if (n >= 1) kinds++;
    if (n >= 2) pairs++;
  }
  return 6 - pairs + Math.max(0, 7 - kinds);
}

/** 七对子（仅门清）：6 - 对子数 + max(0, 7 - 牌种数) */
export function sevenPairsShanten(tiles: Tile[]): number {
  return sevenPairsFromCounts(flatCounts(groupCounts(tiles)));
}

const ORPHAN_INDEXES = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

function thirteenOrphansFromCounts(counts: number[]): number {
  let kinds = 0;
  let hasPair = false;
  for (const i of ORPHAN_INDEXES) {
    if (counts[i] >= 1) kinds++;
    if (counts[i] >= 2) hasPair = true;
  }
  return 13 - kinds - (hasPair ? 1 : 0);
}

/** 十三幺（仅门清）：13 - 幺九种数 - (有幺九对子 ? 1 : 0) */
export function thirteenOrphansShanten(tiles: Tile[]): number {
  return thirteenOrphansFromCounts(flatCounts(groupCounts(tiles)));
}

/** 向听数：0 = 听牌，-1 = 已和；传入 ghost 时鬼当万能牌 */
export function calculateShanten(
  handTiles: Tile[],
  meldCount: number,
  ghost: GhostIdentity | null = null
): number {
  const real = ghost ? handTiles.filter((t) => !isGhostTile(t, ghost)) : handTiles;
  const groups = groupCounts(real);
  let s = regularFromGroups(groups, meldCount);
  if (meldCount === 0) {
    const counts = flatCounts(groups);
    s = Math.min(s, sevenPairsFromCounts(counts), thirteenOrphansFromCounts(counts));
  }
  const ghosts = handTiles.length - real.length;
  if (ghosts === 0) return s;
  // ponytail: 鬼按「每张减一向听」近似，鬼数多时略乐观；升级路径为把鬼作为拆解中的通配槽。
  const floor = handTiles.length % 3 === 2 ? -1 : 0;
  return Math.max(floor, s - ghosts);
}
