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
    await applyMcAction(liveGame, liveHandler, selfIndex, action);
    await playUntilEnd(liveGame, liveHandler);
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
): Promise<void> {
  const self = game.getPlayerByIndex(selfIndex);
  const responseTile = game.pendingAction?.tile ?? game.lastDiscardedTile;

  if (action.type === 'discard') {
    const index = resolveDiscardIndex(self.handTiles, action);
    self.state = PlayerState.ACTING;
    const discarded = handler.currentPlayerDiscard(index);
    await handler.checkOtherPlayersResponse(discarded);
    return;
  }

  if (action.type === 'chi') {
    if (!responseTile) return;
    await handler.handleChi(self, responseTile, action.comboIndex);
    return;
  }
  if (action.type === 'peng') {
    if (!responseTile) return;
    await handler.handlePeng(self, responseTile);
    return;
  }
  if (action.type === 'gang') {
    await handler.handleGang(self, responseTile ?? null);
    return;
  }
  if (action.type === 'ron') {
    if (!responseTile) return;
    if (game.pendingAction?.isRobbingKong) {
      await handler.handleQiangGang(self, [responseTile]);
      return;
    }
    handler.handlePlayerHu(self, responseTile);
    return;
  }

  // pass：保持现有响应窗结果；补杠窗过则落地补杠
  if (game.pendingAction?.isRobbingKong) {
    const declarer = game.getAllPlayers().find((p) => p.id === game.pendingAction!.fromPlayerId);
    game.setPendingAction(null);
    game.setState(GameState.PLAYING);
    if (declarer) {
      await handler.handleBuGang(declarer, { commitDespiteRobbers: true });
    }
    return;
  }
  if (game.pendingAction && responseTile) {
    game.setPendingAction(null);
    game.setState(GameState.PLAYING);
    await handler.checkOtherPlayersResponse(responseTile);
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
async function playUntilEnd(game: Game, handler: GameEventHandler): Promise<void> {
  let guard = 0;
  while (game.state === GameState.PLAYING) {
    guard += 1;
    if (guard > ROLL_GUARD) {
      throw new Error('p1_mc rollout exceeded turn guard');
    }
    const currentPlayer = game.getCurrentPlayer();
    const specialAction = await handler.checkSpecialActions(currentPlayer);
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
