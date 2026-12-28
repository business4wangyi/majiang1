import { AUTO_PLAY_MODE, setAutoPlayMode } from '../../config/runtime-state';
import { Game, GameState } from '../../core/game';
import { Player, PlayerState } from '../../core/player';
import { Tile } from '../../core/tile';
import { AIPlayer } from '../agents/ai-player';
import { DEFAULT_P1_PARAMS } from '../heuristics/p1-params';
import { GameEventHandler } from '../../ui/game-event-handler';
import { McAction, tileKey } from './p1-mc-candidates';
import type { McDeterminizedWorld } from './p1-mc-determinize';

const ROLL_GUARD = 500;

/**
 * 装入补全局，执行一个候选，再用上一代 p1 打到局终，返回挑战者本局净得分。
 * ponytail: 牌山是进程内单例，模拟必须占用并在 finally 恢复；同一时刻只允许一次搜索。升级路径：以后若要并行模拟再拆非单例牌山。
 */
export async function rolloutMcAction(opts: {
  liveGame: Game;
  liveHandler: GameEventHandler;
  selfIndex: number;
  world: McDeterminizedWorld;
  action: McAction;
}): Promise<number> {
  const { liveGame, liveHandler, selfIndex, world, action } = opts;
  const liveSnap = liveGame.capture();
  const liveFlags = liveHandler.captureRoundFlags();
  const prevAuto = AUTO_PLAY_MODE;
  const prevSessionDrivesHuman = liveHandler.sessionDrivesHuman;
  const originalPlayers = liveGame.getAllPlayers();
  const savedAi = originalPlayers
    .filter((p): p is AIPlayer => p instanceof AIPlayer)
    .map((player) => ({
      player,
      strategy: player.getDiscardStrategy(),
      params: player.getP1Params(),
    }));

  try {
    AIPlayer.rolloutLock = true;
    setAutoPlayMode(true);
    liveHandler.sessionDrivesHuman = false;
    loadDeterminizedWorld(liveGame, world);
    installPreviousGenSeats(liveGame, originalPlayers);
    const skipFirstSpecial = await applyMcAction(liveGame, liveHandler, selfIndex, action);
    await playUntilEnd(liveGame, liveHandler, skipFirstSpecial);
    if (liveGame.state !== GameState.ENDED) {
      liveGame.setState(GameState.ENDED);
    }
    liveHandler.settleEndedRound();
    return liveGame.getPlayerByIndex(selfIndex).lastRoundDelta;
  } finally {
    try {
      restoreSeatIdentities(liveGame, originalPlayers);
      liveGame.restore(liveSnap);
      liveHandler.restoreRoundFlags(liveFlags);
      for (const saved of savedAi) {
        saved.player.setDiscardStrategy(saved.strategy);
        saved.player.setP1Params(saved.params);
      }
      liveHandler.sessionDrivesHuman = prevSessionDrivesHuman;
      setAutoPlayMode(prevAuto);
    } finally {
      AIPlayer.rolloutLock = false;
    }
  }
}

function loadDeterminizedWorld(game: Game, world: McDeterminizedWorld): void {
  const players = game.getAllPlayers();
  for (let i = 0; i < players.length; i++) {
    const hand = (world.hands[i] ?? []).map((tile) => tile.clone());
    players[i].handTiles = hand;
    if (hand.length === 0) {
      players[i].lastDrawnTile = null;
    } else if (
      !players[i].lastDrawnTile ||
      !hand.some((tile) => tile.id === players[i].lastDrawnTile!.id)
    ) {
      players[i].lastDrawnTile = hand[hand.length - 1];
    }
  }
  game.getTileManager().loadRemaining(world.wall);
}

/** 大厅桌有人类座位；模拟里换成上一代 p1，避免等人输入。原座位对象 finally 换回。 */
function installPreviousGenSeats(game: Game, originalPlayers: Player[]): void {
  const slots = (game as unknown as { players: Player[] }).players;
  for (let i = 0; i < originalPlayers.length; i++) {
    const seat = originalPlayers[i];
    if (seat instanceof AIPlayer) {
      seat.setDiscardStrategy('p1');
      seat.setP1Params(DEFAULT_P1_PARAMS);
      continue;
    }
    slots[i] = copySeatAsPreviousGen(seat);
  }
}

function copySeatAsPreviousGen(from: Player): AIPlayer {
  const ai = new AIPlayer(from.name, 'p1');
  ai.id = from.id;
  ai.handTiles = from.handTiles.map((tile) => tile.clone());
  ai.discardedTiles = from.discardedTiles.map((tile) => tile.clone());
  ai.revealedSets = from.revealedSets.map((set) => ({
    type: set.type,
    tiles: set.tiles.map((tile) => tile.clone()),
    source: set.source,
  }));
  ai.flowerTiles = from.flowerTiles.map((tile) => tile.clone());
  ai.state = from.state;
  ai.lastDrawnTile = from.lastDrawnTile ? from.lastDrawnTile.clone() : null;
  ai.score = from.score;
  ai.lastRoundDelta = from.lastRoundDelta;
  ai.winCount = from.winCount;
  ai.loseCount = from.loseCount;
  ai.totalGames = from.totalGames;
  ai.drawCount = from.drawCount;
  ai.tianHuFlag = from.tianHuFlag;
  ai.diHuFlag = from.diHuFlag;
  ai.setP1Params(DEFAULT_P1_PARAMS);
  return ai;
}

function restoreSeatIdentities(game: Game, originalPlayers: Player[]): void {
  const slots = (game as unknown as { players: Player[] }).players;
  for (let i = 0; i < originalPlayers.length; i++) {
    slots[i] = originalPlayers[i];
  }
}

async function applyMcAction(
  game: Game,
  handler: GameEventHandler,
  selfIndex: number,
  action: McAction
): Promise<boolean> {
  const self = game.getPlayerByIndex(selfIndex);
  const pending = game.pendingAction;
  const responseTile = pending?.tile ?? null;

  if (action.type === 'discard') {
    const index = resolveDiscardIndex(self.handTiles, action);
    self.state = PlayerState.ACTING;
    const discarded = handler.currentPlayerDiscard(index);
    await handler.checkOtherPlayersResponse(discarded);
    closeClaimWindow(game);
    return false;
  }

  if (action.type === 'chi') {
    if (!responseTile) return false;
    const ok = await handler.handleChi(self, responseTile, action.comboIndex);
    if (ok) closeClaimWindow(game);
    return false;
  }
  if (action.type === 'peng') {
    if (!responseTile) return false;
    const ok = await handler.handlePeng(self, responseTile);
    if (ok) closeClaimWindow(game);
    return false;
  }
  if (action.type === 'gang') {
    // 有响应窗才传弃牌（明杠）；自己回合暗杠/补杠必须传 null
    const gangTile = pending ? responseTile ?? game.lastDiscardedTile : null;
    const ok = await handler.handleGang(self, gangTile);
    if (ok) closeClaimWindow(game);
    return false;
  }
  if (action.type === 'ron') {
    const huTile = responseTile ?? game.lastDiscardedTile;
    if (!huTile) return false;
    if (pending?.isRobbingKong) {
      await handler.handleQiangGang(self, [huTile]);
      return false;
    }
    handler.handlePlayerHu(self, huTile);
    return false;
  }

  // pass：挑战者必须过；其余座位再按上一代响应
  if (pending?.isRobbingKong) {
    const declarer = game.getAllPlayers().find((p) => p.id === pending.fromPlayerId);
    closeClaimWindow(game);
    if (declarer) {
      await withChallengerForcedPass(self, () =>
        handler.handleBuGang(declarer, { commitDespiteRobbers: true })
      );
    }
    closeClaimWindow(game);
    return false;
  }
  if (pending && responseTile) {
    closeClaimWindow(game);
    await withChallengerForcedPass(self, () => handler.checkOtherPlayersResponse(responseTile));
    closeClaimWindow(game);
    return false;
  }
  // 自己回合过：跳过这一手自动杠，避免循环再杠回去
  return true;
}

/** 对齐大厅收窗：清 pending，未终局则回到进行中。 */
function closeClaimWindow(game: Game): void {
  if (game.state === GameState.ENDED) return;
  game.setPendingAction(null);
  if (game.state === GameState.WAITING_ACTION) {
    game.setState(GameState.PLAYING);
  }
}

/** 过牌时锁住挑战者的上一代鸣牌/点炮意愿，其余座位仍按 p1 响应。 */
async function withChallengerForcedPass<T>(self: Player, fn: () => Promise<T>): Promise<T> {
  if (!(self instanceof AIPlayer)) {
    return fn();
  }
  const originalCall = self.decideCall.bind(self);
  const originalRon = self.decideRon.bind(self);
  self.decideCall = ((action: 'peng' | 'gang' | 'chi') =>
    action === 'chi' ? -1 : false) as typeof self.decideCall;
  self.decideRon = () => false;
  try {
    return await fn();
  } finally {
    self.decideCall = originalCall;
    self.decideRon = originalRon;
  }
}

function resolveDiscardIndex(
  hand: Tile[],
  action: Extract<McAction, { type: 'discard' }>
): number {
  if (
    action.handIndex >= 0 &&
    action.handIndex < hand.length &&
    tileKey(hand[action.handIndex]) === action.tileKey
  ) {
    return action.handIndex;
  }
  const found = hand.findIndex((tile) => tileKey(tile) === action.tileKey);
  return found >= 0 ? found : Math.max(0, hand.length - 1);
}

/** 与 harness playUntilEnd 同形：特殊动作 → 出牌 → 终局检查 → 下一手。不重新开局。 */
async function playUntilEnd(
  game: Game,
  handler: GameEventHandler,
  skipFirstSpecial: boolean
): Promise<void> {
  let guard = 0;
  let skipSpecial = skipFirstSpecial;
  while (game.state === GameState.PLAYING) {
    guard += 1;
    if (guard > ROLL_GUARD) {
      throw new Error('p1_mc rollout exceeded turn guard');
    }
    const currentPlayer = game.getCurrentPlayer();
    let specialAction = false;
    if (skipSpecial) {
      skipSpecial = false;
    } else {
      specialAction = await handler.checkSpecialActions(currentPlayer);
    }
    if (!specialAction) {
      await handler.handleCurrentPlayerDiscard();
    }
    if (game.state === GameState.PLAYING) {
      const cur = game.getCurrentPlayer();
      if (cur.needsToDiscard()) {
        await handler.handleCurrentPlayerDiscard();
      }
    }
    if (handler.checkGameEnd()) break;
    if (game.getRemainingTiles() <= 0) {
      game.setState(GameState.ENDED);
      break;
    }
    handler.nextTurn();
  }
}
