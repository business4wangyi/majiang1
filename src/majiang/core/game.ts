import { Tile } from '../core/tile';
import { Player, PlayerType, PlayerState } from '../core/player';
import { PlayerAction, TileSet } from '../core/rule-types';
import { TileManager, TileManagerSnapshot } from '../core/tile-manager';
import { RuleEngine } from '../core/rule-engine';
import { displayManager } from '../ui/display-manager';
import { AIPlayer } from '../strategy/agents/ai-player';
import { HumanPlayer } from '../ui/human-player';
import { GhostIdentity, computeGhostFromIndicator } from '../core/ghost';
import { TuidaohuRuleOptions } from '../core/tuidaohu-non-goals';

// 游戏状态
export enum GameState {
  INIT,       // 初始化
  DEALING,    // 发牌中
  PLAYING,    // 游戏中
  WAITING_ACTION, // 等待玩家响应（吃碰杠胡）
  ENDED       // 游戏结束
}

// 为其他玩家等待响应的动作
export interface PendingAction {
  tile: Tile;
  fromPlayerId: number;
  allowedActions: PlayerAction[];
  waitingPlayers: number[];
  timeoutId?: NodeJS.Timeout;
  /** 抢杠胡响应窗：UI 文案「抢杠胡」；会话层置位，UI 不自算 */
  isRobbingKong?: boolean;
}

export interface PlayerSnapshot {
  handTiles: Tile[];
  discardedTiles: Tile[];
  revealedSets: TileSet[];
  flowerTiles: Tile[];
  state: PlayerState;
  lastDrawnTile: Tile | null;
  score: number;
  lastRoundDelta: number;
  winCount: number;
  loseCount: number;
  totalGames: number;
  drawCount: number;
  tianHuFlag: boolean;
  diHuFlag: boolean;
}

export interface GameSnapshot {
  state: GameState;
  currentPlayerIndex: number;
  lastDiscardedTile: Tile | null;
  pendingAction: PendingAction | null;
  bankerIndex: number;
  windRound: number;
  drawCount: number;
  lastDrawCount: number;
  enableGhost: boolean;
  enableHonorAsFlower: boolean;
  ghostIndicator: Tile | null;
  ghostTile: GhostIdentity | null;
  players: PlayerSnapshot[];
  wall: TileManagerSnapshot;
}

function cloneTiles(tiles: Tile[]): Tile[] {
  return tiles.map((t) => t.clone());
}

function clonePendingAction(action: PendingAction | null): PendingAction | null {
  if (!action) return null;
  return {
    tile: action.tile.clone(),
    fromPlayerId: action.fromPlayerId,
    allowedActions: [...action.allowedActions],
    waitingPlayers: [...action.waitingPlayers],
    isRobbingKong: action.isRobbingKong,
  };
}

function capturePlayer(player: Player): PlayerSnapshot {
  return {
    handTiles: cloneTiles(player.handTiles),
    discardedTiles: cloneTiles(player.discardedTiles),
    revealedSets: player.revealedSets.map((set) => ({
      type: set.type,
      tiles: cloneTiles(set.tiles),
      source: set.source,
    })),
    flowerTiles: cloneTiles(player.flowerTiles),
    state: player.state,
    lastDrawnTile: player.lastDrawnTile ? player.lastDrawnTile.clone() : null,
    score: player.score,
    lastRoundDelta: player.lastRoundDelta,
    winCount: player.winCount,
    loseCount: player.loseCount,
    totalGames: player.totalGames,
    drawCount: player.drawCount,
    tianHuFlag: player.tianHuFlag,
    diHuFlag: player.diHuFlag,
  };
}

function restorePlayer(player: Player, snap: PlayerSnapshot): void {
  player.handTiles = cloneTiles(snap.handTiles);
  player.discardedTiles = cloneTiles(snap.discardedTiles);
  player.revealedSets = snap.revealedSets.map((set) => ({
    type: set.type,
    tiles: cloneTiles(set.tiles),
    source: set.source,
  }));
  player.flowerTiles = cloneTiles(snap.flowerTiles);
  player.state = snap.state;
  player.lastDrawnTile = snap.lastDrawnTile ? snap.lastDrawnTile.clone() : null;
  player.score = snap.score;
  player.lastRoundDelta = snap.lastRoundDelta;
  player.winCount = snap.winCount;
  player.loseCount = snap.loseCount;
  player.totalGames = snap.totalGames;
  player.drawCount = snap.drawCount;
  player.tianHuFlag = snap.tianHuFlag;
  player.diHuFlag = snap.diHuFlag;
}

// 游戏类 - 只负责游戏状态管理和核心逻辑
export class Game {
  // 游戏状态相关属性
  public state: GameState = GameState.INIT;
  public currentPlayerIndex: number = 0;
  public lastDiscardedTile: Tile | null = null;
  public pendingAction: PendingAction | null = null;
  public bankerIndex: number = 0;
  public windRound: number = 0; // 0:东风圈, 1:南风圈, 2:西风圈, 3:北风圈
  public drawCount: number = 0;
  public lastDrawCount: number = 0;

  /** 是否鬼牌局（默认关，避免影响既有无鬼流程） */
  public enableGhost: boolean = false;
  /**
   * 是否启用错误「字牌当花」补花（风/箭 → flowerTiles）。
   * 推倒胡一期默认关；真花牌另开开关，与 enableGhost 正交。
   */
  public enableHonorAsFlower: boolean = false;
  /** 翻开的指示牌（仅 enableGhost 时有值） */
  public ghostIndicator: Tile | null = null;
  /** 本局鬼身份（仅 enableGhost 时有值；禁止写入 flowerTiles） */
  public ghostTile: GhostIdentity | null = null;

  private tileManager: TileManager;
  private players: Player[] = [];

  constructor(players?: Player[]) {
    // 使用 TileManager 的单例实例
    this.tileManager = TileManager.getInstance();
    this.players = players || [];
  }

  public setEnableGhost(enabled: boolean): void {
    this.enableGhost = enabled;
    if (!enabled) {
      this.clearGhostState();
    }
  }

  public setEnableHonorAsFlower(enabled: boolean): void {
    this.enableHonorAsFlower = enabled;
  }

  /** 应用推倒胡入口规则（两入口均关闭字牌当花） */
  public applyTuidaohuRules(opts: TuidaohuRuleOptions): void {
    this.setEnableGhost(opts.enableGhost);
    this.setEnableHonorAsFlower(opts.enableHonorAsFlower);
  }

  public clearGhostState(): void {
    this.ghostIndicator = null;
    this.ghostTile = null;
  }

  /**
   * 发牌结束后、第一手前：按 enableGhost 翻指示牌并计算鬼。
   * enableGhost=false 时清空鬼状态且不从牌山取牌。
   */
  public flipGhostAfterDeal(): void {
    if (!this.enableGhost) {
      this.clearGhostState();
      return;
    }
    const indicator = this.tileManager.drawTile();
    if (!indicator) {
      this.clearGhostState();
      return;
    }
    this.ghostIndicator = indicator;
    this.ghostTile = computeGhostFromIndicator(indicator);
  }

  /**
   * 设置游戏玩家
   * @param autoPlayMode 是否启用自动打牌模式
   */
  public setupPlayers(autoPlayMode: boolean): void {
    // 清空现有玩家列表
    this.players = [];
    
    if (autoPlayMode) {
      // 自动模式：4个AI玩家
      displayManager.printTitle(`初始化游戏：4个AI玩家对弈`);
      
      // 添加1个AI玩家
      this.addPlayer(new AIPlayer('东家(AI)'));
    } else {
      // 手动模式：1个人类玩家 + 3个AI玩家
      displayManager.printTitle(`初始化游戏：1个人类玩家 + 3个AI玩家`);
      
      // 添加1个人类玩家
      this.addPlayer(new HumanPlayer('东家(玩家)'));
    }

    // 添加3个AI玩家
    this.addPlayer(new AIPlayer('南家(AI)'));
    this.addPlayer(new AIPlayer('西家(AI)'));
    this.addPlayer(new AIPlayer('北家(AI)'));
    
    displayManager.printSuccess(`游戏玩家设置完成，共${this.players.length}名玩家`);
  }

  // 状态管理方法
  public setState(newState: GameState): void {
    this.state = newState;
  }

  public setCurrentPlayerIndex(index: number): void {
    if (index >= 0 && index < this.players.length) {
      this.currentPlayerIndex = index;
      displayManager.print(`当前玩家索引已更新为: ${index}, 玩家: ${this.players[index].name}`);
    } else {
      displayManager.printError(`无效的玩家索引: ${index}, 有效范围: 0-${this.players.length - 1}`);
    }
  }

  public setLastDiscardedTile(tile: Tile | null): void {
    this.lastDiscardedTile = tile;
  }

  public getLastDiscardedTile(): Tile | null {
    return this.lastDiscardedTile;
  }

  public setPendingAction(action: PendingAction | null): void {
    this.pendingAction = action;
  }

  public incrementDrawCount(): void {
    this.drawCount++;
  }

  public resetDrawCount(): void {
    this.drawCount = 0;
  }

  public setLastDrawCount(count: number): void {
    this.lastDrawCount = count;
  }

  // 玩家管理方法
  public getPlayers(): Player[] {
    return this.players;
  }

  public addPlayer(player: Player): void {
    displayManager.print(`添加玩家: ${player.name} (${player.type === PlayerType.AI ? 'AI' : '人类'})`);
    this.players.push(player);
    displayManager.print(`当前游戏共有 ${this.players.length} 名玩家`);
  }

  public getCurrentPlayer(): Player {
    return this.players[this.currentPlayerIndex];
  }

  public getPlayerByIndex(index: number): Player {
    return this.players[index];
  }

  public getAllPlayers(): Player[] {
    return [...this.players];
  }

  // 游戏状态查询方法
  public hasPlayerWithExcessTiles(): boolean {
    return this.players.some(p => p.needsToDiscard());
  }

  public getPlayersWithExcessTiles(): Player[] {
    return this.players.filter(p => p.needsToDiscard());
  }

  // 牌管理方法
  public getRemainingTiles(): number {
    return this.tileManager.getRemainingTiles();
  }

  public getTotalTiles(): number {
    return this.tileManager.getTotalTiles();
  }

  public getTileManager(): TileManager {
    return this.tileManager;
  }

  // 规则相关方法
  public getAvailableActions(): PlayerAction[] {
    const currentPlayer = this.getCurrentPlayer();
    if (!currentPlayer) {
      return [];
    }
    
    // 如果游戏状态不是等待动作，返回空数组
    if (this.state !== GameState.WAITING_ACTION) {
      return [];
    }
    
    // 如果有待处理的动作，返回该动作允许的操作
    if (this.pendingAction) {
      return this.pendingAction.allowedActions;
    }
    
    // 如果是当前玩家的回合，检查是否需要打牌
    if (currentPlayer.needsToDiscard()) {
      return [PlayerAction.PASS]; // 暂时只允许过牌，实际打牌操作由其他逻辑处理
    }
    
    // 如果是其他玩家的回合，检查是否可以吃碰杠胡
    if (this.lastDiscardedTile) {
      const actions: PlayerAction[] = [];
      
      // 检查是否可以吃
      if (RuleEngine.canChi(currentPlayer, this.lastDiscardedTile)) {
        actions.push(PlayerAction.CHI);
      }
      
      // 检查是否可以碰（鬼不可作目标）
      if (RuleEngine.canPeng(currentPlayer, this.lastDiscardedTile, this.ghostTile)) {
        actions.push(PlayerAction.PENG);
      }
      
      // 检查是否可以杠（鬼不可作明杠目标）
      if (RuleEngine.canGang(currentPlayer, this.lastDiscardedTile, { ghost: this.ghostTile })) {
        actions.push(PlayerAction.GANG);
      }
      
      // 检查是否可以胡（鬼可代用）
      if (RuleEngine.canHu(currentPlayer, this.lastDiscardedTile, {}, { ghost: this.ghostTile })) {
        actions.push(PlayerAction.HU);
      }
      
      return actions;
    }
    
    return [];
  }

  /**
   * 重置游戏状态，准备开始新一局
   */
  public reset(): void {
    // 重置游戏状态
    this.state = GameState.INIT;
    this.lastDiscardedTile = null;
    this.pendingAction = null;
    this.drawCount = 0;
    this.lastDrawCount = 0;
    this.clearGhostState();
    
    // 重置牌管理器
    this.tileManager.reset();
    
    // 重置所有玩家状态
    for (const player of this.players) {
      player.handTiles = [];
      player.discardedTiles = [];
      player.revealedSets = [];
      player.flowerTiles = [];
      player.state = PlayerState.WAITING;
      player.lastDrawnTile = null;
      player.tianHuFlag = false;
      player.diHuFlag = false;
    }
    
    // 设置庄家（可以轮换）
    this.bankerIndex = (this.bankerIndex + 1) % this.players.length;
    this.currentPlayerIndex = this.bankerIndex;
    
    displayManager.printSuccess("游戏状态已重置，准备开始新一局");
  }

  /**
   * 权威判定本次胡牌是否构成天胡或地胡（核心规则层单一事实源）。
   * - 天胡：庄家开局首次摸牌（drawCount === 1）后直接自摸胡，全场无弃牌、无吃碰杠/暗杠。
   * - 地胡：闲家第一轮首次摸牌（drawCount === 1 + offset）时直接自摸胡，
   *   全场无吃碰杠/暗杠，且庄家至该闲家上家每人恰好打出 1 张、该闲家及后续玩家均未出牌。
   */
  public evaluateFirstRoundWinFlags(
    winner: Player,
    options: { isSelfDrawn: boolean; isAfterKong?: boolean; isRobbingKong?: boolean }
  ): { isTianHu: boolean; isDiHu: boolean } {
    if (
      !options.isSelfDrawn ||
      options.isAfterKong ||
      options.isRobbingKong ||
      winner.handTiles.length !== 14
    ) {
      return { isTianHu: false, isDiHu: false };
    }

    const totalPlayers = this.players.length;
    const winnerIndex = this.players.indexOf(winner);
    if (totalPlayers === 0 || winnerIndex < 0) {
      return { isTianHu: false, isDiHu: false };
    }

    if (this.players.some((p) => p.revealedSets.length > 0)) {
      return { isTianHu: false, isDiHu: false };
    }

    const bankerIdx = ((this.bankerIndex % totalPlayers) + totalPlayers) % totalPlayers;
    const offset = (winnerIndex - bankerIdx + totalPlayers) % totalPlayers;

    if (this.drawCount !== 1 + offset) {
      return { isTianHu: false, isDiHu: false };
    }

    if (offset === 0) {
      const noDiscards = this.players.every((p) => p.discardedTiles.length === 0);
      return { isTianHu: noDiscards, isDiHu: false };
    }

    const isExactFirstRound = this.players.every((p, idx) => {
      const step = (idx - bankerIdx + totalPlayers) % totalPlayers;
      return step < offset ? p.discardedTiles.length === 1 : p.discardedTiles.length === 0;
    });
    return { isTianHu: false, isDiHu: isExactFirstRound };
  }

  public capture(): GameSnapshot {
    return {
      state: this.state,
      currentPlayerIndex: this.currentPlayerIndex,
      lastDiscardedTile: this.lastDiscardedTile ? this.lastDiscardedTile.clone() : null,
      pendingAction: clonePendingAction(this.pendingAction),
      bankerIndex: this.bankerIndex,
      windRound: this.windRound,
      drawCount: this.drawCount,
      lastDrawCount: this.lastDrawCount,
      enableGhost: this.enableGhost,
      enableHonorAsFlower: this.enableHonorAsFlower,
      ghostIndicator: this.ghostIndicator ? this.ghostIndicator.clone() : null,
      ghostTile: this.ghostTile ? { ...this.ghostTile } : null,
      players: this.players.map(capturePlayer),
      wall: this.tileManager.capture(),
    };
  }

  public restore(snap: GameSnapshot): void {
    this.state = snap.state;
    this.currentPlayerIndex = snap.currentPlayerIndex;
    this.lastDiscardedTile = snap.lastDiscardedTile ? snap.lastDiscardedTile.clone() : null;
    this.pendingAction = clonePendingAction(snap.pendingAction);
    this.bankerIndex = snap.bankerIndex;
    this.windRound = snap.windRound;
    this.drawCount = snap.drawCount;
    this.lastDrawCount = snap.lastDrawCount;
    this.enableGhost = snap.enableGhost;
    this.enableHonorAsFlower = snap.enableHonorAsFlower;
    this.ghostIndicator = snap.ghostIndicator ? snap.ghostIndicator.clone() : null;
    this.ghostTile = snap.ghostTile ? { ...snap.ghostTile } : null;
    this.tileManager.restore(snap.wall);
    for (let i = 0; i < this.players.length && i < snap.players.length; i++) {
      restorePlayer(this.players[i], snap.players[i]);
    }
  }
}
 