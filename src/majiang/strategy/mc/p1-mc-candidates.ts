import { Game } from '../../core/game';
import { RuleEngine } from '../../core/rule-engine';
import { Tile } from '../../core/tile';

export type McAction =
  | { type: 'discard'; tileKey: string; handIndex: number }
  | { type: 'chi'; comboIndex: number }
  | { type: 'peng' }
  | { type: 'gang' }
  | { type: 'ron' }
  | { type: 'pass' };

export function tileKey(tile: Tile): string {
  return `${tile.type}:${tile.value}`;
}

/**
 * 出牌候选：同一 tileKey 只保留最小 handIndex。
 * 自摸可胡时调用方必须直接胡、不得进入搜索；本表不判定 canHu，由 Task 7 锁死。
 */
export function listDiscardCandidates(hand: Tile[]): McAction[] {
  const firstIndex = new Map<string, number>();
  hand.forEach((tile, handIndex) => {
    const key = tileKey(tile);
    if (!firstIndex.has(key)) firstIndex.set(key, handIndex);
  });
  return Array.from(firstIndex.entries()).map(([key, handIndex]) => ({
    type: 'discard',
    tileKey: key,
    handIndex,
  }));
}

function addPassOnce(actions: McAction[]): void {
  if (!actions.some((a) => a.type === 'pass')) {
    actions.push({ type: 'pass' });
  }
}

/**
 * 响应窗候选：复用 RuleEngine 判定，不重写吃碰杠胡。
 * 抢杠可胡返回空数组，调用方必须直接胡。
 * 点炮可胡列出 ron+pass；明杠/碰列出对应动作；吃列出每种组合下标。pass 只保留一次。
 */
export function listResponseCandidates(
  game: Game,
  selfIndex: number,
  opts: { isRobbingKong: boolean }
): McAction[] {
  const player = game.getPlayerByIndex(selfIndex);
  const tile = game.pendingAction?.tile ?? game.lastDiscardedTile;
  if (!player || !tile) return [];

  const ghost = game.ghostTile;
  const canHu = RuleEngine.canHu(player, tile, { isRobbingKong: opts.isRobbingKong }, { ghost });

  if (opts.isRobbingKong) {
    return canHu ? [] : [{ type: 'pass' }];
  }

  const actions: McAction[] = [];
  if (canHu) {
    actions.push({ type: 'ron' });
    addPassOnce(actions);
  }
  if (RuleEngine.canGang(player, tile, { ghost }).canGang) {
    actions.push({ type: 'gang' });
    addPassOnce(actions);
  }
  if (RuleEngine.canPeng(player, tile, ghost)) {
    actions.push({ type: 'peng' });
    addPassOnce(actions);
  }
  if (RuleEngine.canChi(player, tile)) {
    const combos = RuleEngine.findChiCombinations(player.handTiles, tile);
    for (let comboIndex = 0; comboIndex < combos.length; comboIndex++) {
      actions.push({ type: 'chi', comboIndex });
    }
    addPassOnce(actions);
  }
  return actions;
}

/**
 * 自己回合暗杠/补杠候选：能杠则 gang+pass，否则空表。
 * 自摸可胡时调用方必须直接胡、不得进入搜索；本表不判定 canHu，由 Task 7 锁死。
 */
export function listSelfGangCandidates(game: Game, selfIndex: number): McAction[] {
  const player = game.getPlayerByIndex(selfIndex);
  if (!player) return [];
  if (RuleEngine.canGang(player, null, { allPlayers: game.getAllPlayers() }).canGang) {
    return [{ type: 'gang' }, { type: 'pass' }];
  }
  return [];
}
