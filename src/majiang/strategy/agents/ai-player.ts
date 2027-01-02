import { debugLog, errorLog } from '../../tools/logger';
import { Player, PlayerType } from '../../core/player';
import { Tile, TileType } from '../../core/tile';
import { Game } from '../../core/game';
import { GameEventHandler } from '../../ui/game-event-handler';
import { AUTO_PLAY_MODE } from '../../config/runtime-state';
import { WinConditions } from '../../core/win-conditions/win-conditions-main';
import { chooseDiscardIndexRespectingGhost, pickDiscardIndex, scoreDiscardCandidates } from '../heuristics/discard-ranker';
import type { DiscardRankContext } from '../heuristics/discard-ranker';
import type { OpponentSnapshot } from '../heuristics/opponent-defense';
import { GhostIdentity } from '../../core/ghost';
import { bestChiIndex, shouldGang, shouldPeng, shouldTakeRon } from '../heuristics/call-evaluator';
import { RuleEngine } from '../../core/rule-engine';
import { isDefenseMode } from '../heuristics/defense-mode';
import { DEFAULT_P1_PARAMS, P1Params } from '../heuristics/p1-params';
import {
  listDiscardCandidates,
  listResponseCandidates,
  listSelfGangCandidates,
  McAction,
  tileKey,
} from '../mc/p1-mc-candidates';
import { searchMcAction } from '../mc/p1-mc-search';
import { DEFAULT_P1_MC_CONFIG } from '../mc/p1-mc-config';
import { pruneDiscardCandidates, shouldSkipDiscardSearch } from '../mc/p1-mc-prune';

/** 弃牌策略：p1=新 AI（默认）；legacy=经典旧 AI；p1_mc=搜索档 */
export type DiscardStrategy = 'p1' | 'legacy' | 'p1_mc';

export function resolveDiscardStrategy(explicit?: DiscardStrategy): DiscardStrategy {
  if (explicit === 'p1' || explicit === 'legacy' || explicit === 'p1_mc') return explicit;
  // 环境变量覆盖：MAJIANG_DISCARD_STRATEGY=p1|legacy|p1_mc
  const env = process.env.MAJIANG_DISCARD_STRATEGY;
  if (env === 'p1' || env === 'legacy' || env === 'p1_mc') return env;
  return 'p1';
}

export class AIPlayer extends Player {
  private static idCounter = 1;
  /** 模拟局内禁止再走搜索；Task 6 的 getAIMove 会读这个开关。 */
  public static rolloutLock = false;

  private visibleDiscards: Tile[] = [];
  private visibleMelds: Tile[] = [];
  private opponentSnapshots: OpponentSnapshot[] = [];
  private discardStrategy: DiscardStrategy = 'p1';
  private ghostTile: GhostIdentity | null = null;
  private tableInfo: { tilesLeft: number; opponentMeldCounts: number[] } | null = null;
  private p1Params: P1Params = DEFAULT_P1_PARAMS;
  private mcGame: Game | null = null;
  private mcHandler: GameEventHandler | null = null;

  public setVisibleDiscards(tiles: Tile[]): void {
    this.visibleDiscards = tiles.map(t => t.clone());
  }

  public setVisibleMelds(tiles: Tile[]): void {
    this.visibleMelds = tiles.map(t => t.clone());
  }

  public setOpponentSnapshots(snapshots: OpponentSnapshot[]): void {
    this.opponentSnapshots = snapshots;
  }

  public setGhostTile(ghost: GhostIdentity | null): void {
    this.ghostTile = ghost;
  }

  public setTableInfo(info: { tilesLeft: number; opponentMeldCounts: number[] }): void {
    this.tableInfo = { tilesLeft: info.tilesLeft, opponentMeldCounts: [...info.opponentMeldCounts] };
  }

  /** 仅影响 P1 策略 */
  public setP1Params(params: P1Params): void {
    this.p1Params = { ...params };
  }

  public getP1Params(): P1Params {
    return { ...this.p1Params };
  }

  public setDiscardStrategy(strategy: DiscardStrategy): void {
    this.discardStrategy = strategy;
  }

  public getDiscardStrategy(): DiscardStrategy {
    return this.discardStrategy;
  }

  /** 处理器在决策前注入当前局，供 p1_mc 搜索读取公开局面。 */
  public setMcTable(game: Game, handler: GameEventHandler): void {
    this.mcGame = game;
    this.mcHandler = handler;
  }

  /** 鸣牌意愿：P1 按向听评估；legacy 一律做（吃返回 undefined 即沿用原选组）。锁上无论策略都走 p1。p1_mc 同步入口仍走上一代，搜索走 decideCallMc。 */
  public decideCall(action: 'peng' | 'gang', tile: Tile): boolean;
  public decideCall(action: 'chi', tile: Tile): number | undefined;
  public decideCall(action: 'peng' | 'gang' | 'chi', tile: Tile): boolean | number | undefined {
    if (!AIPlayer.rolloutLock && this.discardStrategy === 'legacy') {
      return action === 'chi' ? undefined : true;
    }
    const sets = this.revealedSets ?? [];
    const visibleTiles = [...this.visibleDiscards, ...this.visibleMelds];
    const callOptions = {
      callQualityGate: this.p1Params.callQualityGate,
      opponentDefenseModel: this.p1Params.opponentDefenseModel,
      tableInfo: this.tableInfo,
    };
    if (action === 'chi') return bestChiIndex(this.handTiles, sets, tile, this.ghostTile, visibleTiles, callOptions);
    if (action === 'peng') return shouldPeng(this.handTiles, sets, tile, this.ghostTile, visibleTiles, callOptions);
    return shouldGang(this.handTiles, sets, tile, this.ghostTile, visibleTiles, callOptions);
  }

  /** 响应窗点炮胡意愿：P1 按点炮 vs 过牌搏自摸评估；抢杠胡或未上锁的 legacy 一律胡。锁上走 p1。p1_mc 同步入口仍走上一代，搜索走 decideRonMc。 */
  public decideRon(tile: Tile, isRobbingKong = false): boolean {
    if (isRobbingKong || (!AIPlayer.rolloutLock && this.discardStrategy === 'legacy')) return true;
    const visibleTiles = [...this.visibleDiscards, ...this.visibleMelds];
    return shouldTakeRon({
      handTiles: this.handTiles,
      revealedSets: this.revealedSets ?? [],
      responseTile: tile,
      visibleTiles,
      ghost: this.ghostTile,
      tilesLeft: this.tableInfo?.tilesLeft ?? 0,
      opponentMeldCounts: this.tableInfo?.opponentMeldCounts ?? [],
      isRobbingKong,
    });
  }

  /** 上一代出牌作 fallback，再搜索；未注入桌面、锁上或失败时回退上一代。不把同步 getAIMove 改成忙等。 */
  public async chooseDiscardIndexMc(): Promise<number> {
    const fallbackIndex = this.getAIMove();
    if (AIPlayer.rolloutLock || this.discardStrategy !== 'p1_mc') return fallbackIndex;
    if (!this.mcGame || !this.mcHandler) return fallbackIndex;
    try {
      const candidates = listDiscardCandidates(this.handTiles);
      if (candidates.length === 0) return fallbackIndex;
      const fallback = this.discardActionFromIndex(fallbackIndex);
      const selfIndex = this.mcSelfIndex();
      if (selfIndex < 0) return fallbackIndex;
      const ranked = scoreDiscardCandidates(
        this.p1DiscardRankContext(),
        (i, tile) => this.evaluateTileValue(tile, i)
      );
      if (shouldSkipDiscardSearch({
        candidates,
        fallback,
        ranked,
        skipShantenGap: DEFAULT_P1_MC_CONFIG.skipShantenGap,
      })) {
        return fallbackIndex;
      }
      const pruned = pruneDiscardCandidates({
        candidates,
        fallback,
        ranked,
        keepTop: DEFAULT_P1_MC_CONFIG.keepTop,
      });
      if (pruned.length < 2) return fallbackIndex;
      const chosen = await searchMcAction({
        game: this.mcGame,
        handler: this.mcHandler,
        selfIndex,
        candidates: pruned,
        fallback,
      });
      if (this.sameDiscardAction(chosen, fallback)) return fallbackIndex;
      return this.indexFromDiscardAction(chosen, fallbackIndex);
    } catch {
      return fallbackIndex;
    }
  }

  public async decideCallMc(action: 'peng' | 'gang', tile: Tile): Promise<boolean>;
  public async decideCallMc(action: 'chi', tile: Tile): Promise<number | undefined>;
  public async decideCallMc(
    action: 'peng' | 'gang' | 'chi',
    tile: Tile
  ): Promise<boolean | number | undefined> {
    const fallback =
      action === 'chi' ? this.decideCall('chi', tile) : this.decideCall(action, tile);
    if (AIPlayer.rolloutLock || this.discardStrategy !== 'p1_mc') return fallback;
    if (!this.mcGame || !this.mcHandler) return fallback;
    try {
      const selfIndex = this.mcSelfIndex();
      if (selfIndex < 0) return fallback;
      const candidates = this.callCandidates(action, selfIndex);
      if (candidates.length === 0) return fallback;
      const fallbackAction = this.callFallbackAction(action, fallback);
      const chosen = await searchMcAction({
        game: this.mcGame,
        handler: this.mcHandler,
        selfIndex,
        candidates,
        fallback: fallbackAction,
      });
      return this.mapCallChoice(action, chosen, fallback);
    } catch {
      return fallback;
    }
  }

  public async decideRonMc(tile: Tile, isRobbingKong = false): Promise<boolean> {
    if (isRobbingKong) return true;
    const fallback = this.decideRon(tile, false);
    if (AIPlayer.rolloutLock || this.discardStrategy !== 'p1_mc') return fallback;
    if (!this.mcGame || !this.mcHandler) return fallback;
    try {
      const selfIndex = this.mcSelfIndex();
      if (selfIndex < 0) return fallback;
      const all = listResponseCandidates(this.mcGame, selfIndex, { isRobbingKong: false });
      const candidates = all.filter((a) => a.type === 'ron' || a.type === 'pass');
      if (!candidates.some((a) => a.type === 'ron')) return fallback;
      const fallbackAction: McAction = fallback ? { type: 'ron' } : { type: 'pass' };
      const chosen = await searchMcAction({
        game: this.mcGame,
        handler: this.mcHandler,
        selfIndex,
        candidates,
        fallback: fallbackAction,
      });
      if (chosen.type === 'ron') return true;
      if (chosen.type === 'pass') return false;
      return fallback;
    } catch {
      return fallback;
    }
  }

  private p1DiscardRankContext(): DiscardRankContext {
    const defense = this.tableInfo !== null && isDefenseMode({
      ...this.tableInfo,
      ownShanten: RuleEngine.calculateShanten(this, this.ghostTile),
    }, this.p1Params);
    return {
      handTiles: this.handTiles,
      revealedSets: this.revealedSets ?? [],
      visibleDiscards: this.visibleDiscards,
      visibleMelds: this.visibleMelds,
      ghost: this.ghostTile,
      defense,
      params: this.p1Params,
      opponentSnapshots: this.opponentSnapshots,
      tilesLeft: this.tableInfo?.tilesLeft,
    };
  }

  private mcSelfIndex(): number {
    if (!this.mcGame) return -1;
    return this.mcGame.getAllPlayers().findIndex((p) => p.id === this.id);
  }

  private discardActionFromIndex(index: number): McAction {
    const tile = this.handTiles[index];
    if (!tile) return { type: 'pass' };
    const key = tileKey(tile);
    const minIndex = this.handTiles.findIndex((t) => tileKey(t) === key);
    return { type: 'discard', tileKey: key, handIndex: minIndex >= 0 ? minIndex : index };
  }

  private sameDiscardAction(chosen: McAction, fallback: McAction): boolean {
    return (
      chosen.type === 'discard' &&
      fallback.type === 'discard' &&
      chosen.tileKey === fallback.tileKey
    );
  }

  private indexFromDiscardAction(chosen: McAction, fallbackIndex: number): number {
    if (chosen.type !== 'discard') return fallbackIndex;
    const at = this.handTiles[chosen.handIndex];
    if (at && tileKey(at) === chosen.tileKey) return chosen.handIndex;
    const found = this.handTiles.findIndex((t) => tileKey(t) === chosen.tileKey);
    return found >= 0 ? found : fallbackIndex;
  }

  private callCandidates(action: 'peng' | 'gang' | 'chi', selfIndex: number): McAction[] {
    if (!this.mcGame) return [];
    if (action === 'gang' && this.isSelfTurnGangWindow(selfIndex)) {
      return listSelfGangCandidates(this.mcGame, selfIndex);
    }
    const all = listResponseCandidates(this.mcGame, selfIndex, { isRobbingKong: false });
    if (action === 'chi') return all.filter((a) => a.type === 'chi' || a.type === 'pass');
    return all.filter((a) => a.type === action || a.type === 'pass');
  }

  private isSelfTurnGangWindow(selfIndex: number): boolean {
    if (!this.mcGame) return false;
    if (this.mcGame.pendingAction) return false;
    return this.mcGame.currentPlayerIndex === selfIndex;
  }

  private callFallbackAction(
    action: 'peng' | 'gang' | 'chi',
    fallback: boolean | number | undefined
  ): McAction {
    if (action === 'chi') {
      if (fallback === -1) return { type: 'pass' };
      return { type: 'chi', comboIndex: typeof fallback === 'number' ? fallback : 0 };
    }
    return fallback ? { type: action } : { type: 'pass' };
  }

  private mapCallChoice(
    action: 'peng' | 'gang' | 'chi',
    chosen: McAction,
    fallback: boolean | number | undefined
  ): boolean | number | undefined {
    if (action === 'chi') {
      if (chosen.type === 'chi') return chosen.comboIndex;
      if (chosen.type === 'pass') return -1;
      return fallback;
    }
    if (chosen.type === action) return true;
    if (chosen.type === 'pass') return false;
    return fallback;
  }

  /**
   * AI策略相关常量
   */
  private static AI_STRATEGY = {
    // 牌的基础评分权重
    WEIGHTS: {
      PAIR: 10,         // 对子
      TRIPLET: 25,      // 刻子
      SEQUENCE: 8,      // 顺子贡献
      NEAR_COMPLETE: 5, // 接近完成的组合
      DOMINANT_TYPE: 5, // 主导类型
      EDGE_TILE: -3,    // 边张惩罚
      MIDDLE_TILE: 2,   // 中间牌奖励
      LAST_DRAWN: -2    // 最后摸的牌略微降低价值，更容易打出
    },

    // 字牌和风牌的评分
    HONOR_TILE_VALUES: {
      TRIPLET: 30,      // 刻子
      PAIR: 20,         // 对子
      SINGLE_PAIR: 8,   // 单个对子
      ISOLATED: -5      // 孤立的牌
    }
  };

  /**
   * 计算AI思考延迟时间
   * 在不同场景可能需要不同的延迟时间
   * @param isQuickDecision 是否为快速决策（如响应他人出牌）
   * @returns 毫秒数
   */
  private static calculateDelay(isQuickDecision: boolean = false): number {
    if (AUTO_PLAY_MODE) {
      // 自动打牌模式下极限压缩AI延迟
      return Math.floor(Math.random() * 5) + 1; // 1~5ms
    }
    if (isQuickDecision) {
      return Math.floor(Math.random() * (600 - 300 + 1) + 300);
    } else {
      return Math.floor(Math.random() * (2000 - 800 + 1) + 800);
    }
  }

  /**
   * 使AI决策暂停一小段时间，模拟思考过程
   * @returns Promise<void>
   */
  private static async pauseForThinking(isQuickDecision: boolean = false): Promise<void> {
    const delayTime = AIPlayer.calculateDelay(isQuickDecision);
    return new Promise(resolve => setTimeout(resolve, delayTime));
  }

  /** p1_mc 搜索已接近或超过思考延迟时不再加长停顿，避免总等待明显超过 2 秒。 */
  private static async pauseAfterMcSearch(elapsedMs: number): Promise<void> {
    const delayTime = AIPlayer.calculateDelay();
    if (elapsedMs >= delayTime) return;
    return new Promise(resolve => setTimeout(resolve, delayTime - elapsedMs));
  }

  public aiStrategy = {
    chooseDiscardTile: (handTiles: Tile[]): Tile | null => {
      if (handTiles.length === 0) return null;

      // 确保手牌一致性
      // this.verifyHandConsistency();

      try {
        // 使用现有的AI策略选择要打出的牌
        const moveIndex = this.getAIMove();

        // 确保索引有效
        if (moveIndex >= 0 && moveIndex < handTiles.length) {
          // 验证牌对象存在
          if (handTiles[moveIndex]) {
            return handTiles[moveIndex];
          } else {
            debugLog(`警告: AI选择的牌索引 ${moveIndex} 有效但牌对象不存在`);
          }
        } else {
          debugLog(`警告: AI返回无效索引 ${moveIndex}，改用最后一张牌`);
        }
      } catch (error) {
        errorLog(`AI策略选择牌时出错: ${error instanceof Error ? error.message : String(error)}`);
      }

      // 如果AI策略返回无效索引或发生错误，使用最后一张牌作为备选
      if (handTiles.length > 0) {
        return handTiles[handTiles.length - 1];
      }

      // 如果所有尝试都失败，返回null
      debugLog(`警告: AI策略无法选择牌，手牌数量: ${handTiles.length}`);
      return null;
    }
  };

  constructor(name: string, discardStrategy?: DiscardStrategy) {
    super(AIPlayer.idCounter++, name, PlayerType.AI);
    this.discardStrategy = resolveDiscardStrategy(discardStrategy);
  }

  /**
   * 处理AI玩家出牌流程
   * @param gameEventHandler 游戏事件处理器
   * @returns 出牌是否成功
   */
  public async handleDiscard(gameEventHandler: GameEventHandler): Promise<Tile> {
    // 出牌前详细日志
    const canHuResultBefore = WinConditions.canHu(this);
    const handStrBefore = this.handTiles.map(t=>t.toString()).join(' ');
    const revealedStrBefore = (this.revealedSets||[]).map(set=>set.tiles.map(t=>t.toString()).join(',')).join('|');
    const totalCountBefore = this.handTiles.length + (this.revealedSets||[]).reduce((sum,set)=>sum+set.tiles.length,0);
    debugLog(`[AI调试] ${this.name} 出牌前: 手牌: ${handStrBefore}, 明牌: ${revealedStrBefore}, 总数: ${totalCountBefore}, canHu: ${canHuResultBefore.canHu}, huType: ${canHuResultBefore.huType}, desc: ${canHuResultBefore.description}`);
    // 检查AI玩家是否需要出牌
    if (!this.needsToDiscard()) {
      errorLog(`AI玩家 ${this.name} 不需要出牌，手牌数量：${this.handTiles.length}`);
      errorLog('游戏错误检查原因')
      throw new Error(`AI玩家 ${this.name} 不需要出牌，已中止本次出牌，不退出进程`);
    }
    debugLog(`AI玩家 ${this.name} 正在思考出牌...`);
    if (this.handTiles.length === 0) {
      errorLog(`AI玩家 ${this.name} 不需要出牌，手牌数量：${this.handTiles.length}`);
      errorLog('游戏错误检查原因')
      throw new Error(`AI玩家 ${this.name} 手牌为空，已中止本次出牌，不退出进程`);
    }
    // 新增日志：出牌前输出手牌、明牌、总数、canHu判定
    debugLog(`[AI日志] 玩家: ${this.name}，操作: 出牌前，手牌: ${this.handTiles.map(t=>t.toString()).join(' ')}，明牌: ${(this.revealedSets||[]).map(set=>set.tiles.map(t=>t.toString()).join(',')).join('|')}，总数: ${this.handTiles.length + (this.revealedSets||[]).reduce((sum,set)=>sum+set.tiles.length,0)}`);
    const canHuResult = WinConditions.canHu(this);
    debugLog(`[AI日志] canHu判定: ${canHuResult.canHu}, 描述: ${canHuResult.description}`);
    const useMcSearch = !AIPlayer.rolloutLock && this.discardStrategy === 'p1_mc';
    const thinkStarted = Date.now();
    if (!useMcSearch) {
      await AIPlayer.pauseForThinking();
    }
    this.setGhostTile(gameEventHandler.getGhostTile());
    this.setVisibleDiscards(gameEventHandler.collectVisibleDiscards());
    this.setVisibleMelds(gameEventHandler.collectOpponentMeldTiles(this));
    this.setTableInfo(gameEventHandler.collectTableInfo(this));
    if (typeof (gameEventHandler as any).collectOpponentSnapshots === 'function') {
      this.setOpponentSnapshots(gameEventHandler.collectOpponentSnapshots(this));
    }
    if (useMcSearch && typeof (gameEventHandler as any).getGame === 'function') {
      this.setMcTable(gameEventHandler.getGame(), gameEventHandler);
    }
    try {
      // 埋点：AI出牌决策。p1_mc 走异步搜索；同步 getAIMove 保持上一代，不做忙等。
      const discardIndex = useMcSearch
        ? await this.chooseDiscardIndexMc()
        : this.getAIMove();
      if (useMcSearch) {
        await AIPlayer.pauseAfterMcSearch(Date.now() - thinkStarted);
      }

      // 验证索引是否有效
      if (discardIndex < 0 || discardIndex >= this.handTiles.length) {
        debugLog(`AI玩家 ${this.name} 返回的索引 ${discardIndex} 无效`);
        debugLog(`AI玩家 ${this.name} 无法决定要打出哪张牌，随机选择`);

        const randomIndex = this.pickFallbackDiscardIndex();

        // 执行出牌
        const randomDiscard = gameEventHandler.currentPlayerDiscard(randomIndex);

        if (randomDiscard) {
          debugLog(`AI玩家 ${this.name} 随机打出: ${randomDiscard.toString()}`);
          return randomDiscard;
        } else {
          debugLog(`AI玩家 ${this.name} 随机出牌失败`);
          errorLog('游戏错误检查原因')
          throw new Error(`AI玩家 ${this.name} 随机出牌失败，已中止本次出牌，不退出进程`);
        }
      }

      // 显示AI的思考过程
      const tileToDiscard = this.handTiles[discardIndex];
      if (!tileToDiscard) {
        // 手牌索引存在但牌对象不存在的情况
        debugLog(`错误: 索引 ${discardIndex} 处的牌对象不存在`);

        // 尝试找到一个有效的牌
        let validIndex = -1;
        for (let i = 0; i < this.handTiles.length; i++) {
          if (this.handTiles[i]) {
            validIndex = i;
            break;
          }
        }

        if (validIndex >= 0) {
          debugLog(`使用备选有效索引 ${validIndex}`);
          const fallbackTile = gameEventHandler.currentPlayerDiscard(validIndex);
          return fallbackTile
        }

        debugLog(`AI玩家 ${this.name} 随机出牌失败`);
        errorLog('游戏错误检查原因')
        throw new Error(`AI玩家 ${this.name} 随机出牌失败，已中止本次出牌，不退出进程`);
      }

      debugLog(`AI玩家 ${this.name} 决定打出第${discardIndex + 1}张牌: ${tileToDiscard.toString()}`);
      debugLog(`AI玩家 ${this.name} 分析完成，选择打出: ${tileToDiscard.toString()}`);

      // 执行出牌
      const discardedTile = gameEventHandler.currentPlayerDiscard(discardIndex);

      // 出牌后详细日志
      const canHuResultAfter = WinConditions.canHu(this);
      const handStrAfter = this.handTiles.map(t=>t.toString()).join(' ');
      const revealedStrAfter = (this.revealedSets||[]).map(set=>set.tiles.map(t=>t.toString()).join(',')).join('|');
      const totalCountAfter = this.handTiles.length + (this.revealedSets||[]).reduce((sum,set)=>sum+set.tiles.length,0);
      debugLog(`[AI调试] ${this.name} 出牌后: 手牌: ${handStrAfter}, 明牌: ${revealedStrAfter}, 总数: ${totalCountAfter}, canHu: ${canHuResultAfter.canHu}, huType: ${canHuResultAfter.huType}, desc: ${canHuResultAfter.description}, 打出: ${discardedTile.toString()}`);
      return discardedTile;

    } catch (error) {
      debugLog(`AI玩家出牌出错: ${error instanceof Error ? error.message : String(error)}`);
      debugLog(`AI玩家出牌出错: ${error instanceof Error ? error.message : String(error)}`);

      try {
        // 出错时，随机选择一张牌出牌
        const fallbackIndex = this.pickFallbackDiscardIndex();
        debugLog(`出错后的备用策略: 使用随机索引 ${fallbackIndex} 出牌`);

        const fallbackTile = gameEventHandler.currentPlayerDiscard(fallbackIndex);

        if (fallbackTile) {
          debugLog(`AI出错恢复：随机打出 ${fallbackTile.toString()}`);
          return fallbackTile;
        }
      } catch (fallbackError) {
        debugLog(`AI出牌恢复策略也失败: ${fallbackError instanceof Error ? fallbackError.message : String(fallbackError)}`);
        debugLog(`AI玩家无法出牌，请检查游戏状态`);
      }

      errorLog('游戏错误检查原因')
      throw new Error(`AI玩家 ${this.name} 出牌失败（兜底仍无法出牌），已中止本次出牌，不退出进程`);
    }
  }

  // 获取AI出牌选择（P1：向听启发式排序；legacy：旧权重最低分）
  public getAIMove(): number {
    debugLog(`AI玩家 ${this.name} 正在思考出牌...`);
    debugLog(`当前手牌数量: ${this.handTiles.length}`);

    // 安全检查：如果手牌为空，返回-1
    if (this.handTiles.length === 0) {
      debugLog(`警告: AI玩家 ${this.name} 没有手牌可出`);
      return -1;
    }

    try {
      // 打印手牌详情用于调试
      debugLog(`AI玩家 ${this.name} 手牌详情: ${this.handTiles.map((t, idx) => `${idx}:${t.toString()}`).join(' ')}`);

      // 锁上时无论策略都走 p1；Task 7 的搜索入口必须放在此判断之后
      const ctx = {
        handTiles: this.handTiles,
        revealedSets: this.revealedSets ?? [],
        visibleDiscards: this.visibleDiscards,
        visibleMelds: this.visibleMelds,
        ghost: this.ghostTile
      };

      if (!AIPlayer.rolloutLock && this.discardStrategy === 'legacy') {
        const tileValues = this.getAllTileValues();
        if (tileValues.length > 0) {
          const idx = chooseDiscardIndexRespectingGhost(
            ctx,
            tileValues.map((tv) => tv.index)
          );
          if (idx >= 0 && idx < this.handTiles.length) {
            debugLog(`AI legacy选择索引 ${idx}: ${this.handTiles[idx].toString()}`);
            return idx;
          }
        }
        return this.pickFallbackDiscardIndex();
      }

      const index = pickDiscardIndex(
        this.p1DiscardRankContext(),
        (i, tile) => this.evaluateTileValue(tile, i)
      );
      if (index >= 0 && index < this.handTiles.length) {
        debugLog(`AI P1排序选择索引 ${index}: ${this.handTiles[index].toString()}`);
        return index;
      }
      return this.pickFallbackDiscardIndex();
    } catch (error) {
      errorLog(`AI出牌决策发生错误: ${error instanceof Error ? error.message : error}`);
      errorLog(`错误堆栈: ${error instanceof Error ? error.stack : '无堆栈信息'}`);

      return this.pickFallbackDiscardIndex();
    }
  }

  /** 出错或策略失效时仍尽量不打鬼 */
  private pickFallbackDiscardIndex(): number {
    if (this.handTiles.length === 0) return -1;
    const ordered = this.handTiles.map((_, index) => index);
    return chooseDiscardIndexRespectingGhost(
      {
        handTiles: this.handTiles,
        revealedSets: this.revealedSets ?? [],
        ghost: this.ghostTile
      },
      ordered
    );
  }

  // 获取所有手牌的价值评分，从低到高排序
  private getAllTileValues(): { index: number; value: number; tile: Tile }[] {
    try {
      // 获取每张牌的价值评分
      const tileValues: { index: number; value: number; tile: Tile }[] = this.handTiles.map((tile, index) => {
        return {
          index,
          value: this.evaluateTileValue(tile, index),
          tile
        };
      });

      // 根据价值排序（升序），价值最低的牌最先打出
      tileValues.sort((a, b) => a.value - b.value);

      // 打印出评分结果用于调试
      debugLog(`AI牌价值评分 (从低到高): ${tileValues.map(tv => `${tv.index}:${tv.tile.toString()}=${tv.value}`).join(', ')}`);

      return tileValues;
    } catch (error) {
      errorLog(`牌值评估发生错误: ${error instanceof Error ? error.message : error}`);
      return [];
    }
  }

  // 评估牌的价值 (扩展版)
  private evaluateTileValue(tile: Tile, tileIndex: number): number {
    try {
      // 基础分数
      let value = 0;

      // 检查是否是风牌或字牌
      if (tile.type === TileType.FENG || tile.type === TileType.JIAN) {
        // 检查是否已经有相同的牌
        const sameTypeCount = this.handTiles.filter(t =>
          t.type === tile.type && t.value === tile.value
        ).length;

        // 如果已经有2张或以上相同的牌，增加价值（形成刻子的可能性）
        if (sameTypeCount >= 3) {
          value += AIPlayer.AI_STRATEGY.HONOR_TILE_VALUES.TRIPLET; // 刻子已形成，价值高
        } else if (sameTypeCount >= 2) {
          value += AIPlayer.AI_STRATEGY.HONOR_TILE_VALUES.PAIR; // 可能形成刻子的对子，价值中高
        } else if (sameTypeCount === 1) {
          value += AIPlayer.AI_STRATEGY.HONOR_TILE_VALUES.SINGLE_PAIR; // 对子有一定价值
        } else {
          value += AIPlayer.AI_STRATEGY.HONOR_TILE_VALUES.ISOLATED; // 单独的风牌或字牌价值较低
        }
      } else {
        // 数字牌的价值评估

        // 检查是否是刻子的一部分
        if (this.isPartOfSet(tile)) {
          value += AIPlayer.AI_STRATEGY.WEIGHTS.TRIPLET; // 已经是刻子一部分的牌价值高
        }

        // 检查是否是对子的一部分
        if (this.isPartOfPair(tile)) {
          value += AIPlayer.AI_STRATEGY.WEIGHTS.PAIR; // 对子有一定价值
        }

        // 检查是否可能形成顺子
        value += this.getSequenceValue(tile);

        // 考虑当前手牌中的主导类型
        const dominantType = this.getDominantType();
        if (tile.type === dominantType) {
          value += AIPlayer.AI_STRATEGY.WEIGHTS.DOMINANT_TYPE; // 属于主导类型的牌价值稍高
        }

        // 边张和孤张策略：边牌(1和9)如果没有形成搭子，价值更低
        if ((tile.value === 1 || tile.value === 9) && !this.hasAdjacentTiles(tile)) {
          value += AIPlayer.AI_STRATEGY.WEIGHTS.EDGE_TILE; // 单独的边张价值降低
        }

        // 中间牌更有灵活性，略微提高价值
        if (tile.value >= 4 && tile.value <= 6) {
          value += AIPlayer.AI_STRATEGY.WEIGHTS.MIDDLE_TILE; // 中间牌略微加分
        }
      }

      // 如果是最后摸的牌，稍微降低价值使其更容易被打出（优化流畅性）
      if (this.lastDrawnTile && tile.id === this.lastDrawnTile.id) {
        value += AIPlayer.AI_STRATEGY.WEIGHTS.LAST_DRAWN;
      }

      return value;
    } catch (error) {
      errorLog(`评估牌值出错: ${error instanceof Error ? error.message : String(error)}`);
      return 0; // 出错时返回0值，使其更有可能被打出
    }
  }

  // 检查牌是否有相邻的牌（用于评估边张和孤张）
  private hasAdjacentTiles(tile: Tile): boolean {
    // 只针对数字牌
    if (tile.type !== TileType.WAN && tile.type !== TileType.TIAO && tile.type !== TileType.TONG) {
      return false;
    }

    const value = tile.value;
    const adjacentValues: number[] = [];

    // 1的邻张是2，9的邻张是8，其他数字有两个邻张
    if (value === 1) {
      adjacentValues.push(2);
    } else if (value === 9) {
      adjacentValues.push(8);
    } else {
      adjacentValues.push(value - 1);
      adjacentValues.push(value + 1);
    }

    // 检查手牌中是否有邻接的牌
    return this.handTiles.some(t =>
      t.type === tile.type && adjacentValues.includes(t.value)
    );
  }

  // 检查牌是否是刻子的一部分
  private isPartOfSet(tile: Tile): boolean {
    const sameCount = this.handTiles.filter(t =>
      t.type === tile.type && t.value === tile.value
    ).length;

    return sameCount >= 3;
  }

  // 检查牌是否是对子的一部分
  private isPartOfPair(tile: Tile): boolean {
    const sameCount = this.handTiles.filter(t =>
      t.type === tile.type && t.value === tile.value
    ).length;

    return sameCount === 2;
  }

  // 计算牌在顺子中的价值
  private getSequenceValue(tile: Tile): number {
    if (tile.type !== TileType.WAN && tile.type !== TileType.TIAO && tile.type !== TileType.TONG) {
      return 0; // 非数字牌没有顺子价值
    }

    let value = 0;
    const tileValue = tile.value;

    // 检查是否有相邻的牌
    for (let i = Math.max(1, tileValue - 2); i <= Math.min(9, tileValue + 2); i++) {
      if (i === tileValue) continue; // 跳过自身

      const hasNeighbor = this.handTiles.some(t =>
        t.type === tile.type && t.value === i
      );

      if (hasNeighbor) {
        // 邻近牌价值随距离递减
        value += AIPlayer.AI_STRATEGY.WEIGHTS.SEQUENCE - Math.abs(tileValue - i);
      }
    }

    // 检查是否已经形成或接近顺子
    const possibleSequences = this.getPossibleSequences(tile);
    if (possibleSequences.length > 0) {
      // 每个可能的顺子增加价值
      value += possibleSequences.length * 3;

      // 检查有多少顺子只缺一张牌
      const almostComplete = possibleSequences.filter(seq => seq.count >= 2);
      value += almostComplete.length * AIPlayer.AI_STRATEGY.WEIGHTS.NEAR_COMPLETE;
    }

    return value;
  }

  // 获取可能形成的顺子
  private getPossibleSequences(tile: Tile): { start: number, count: number }[] {
    if (tile.type !== TileType.WAN && tile.type !== TileType.TIAO && tile.type !== TileType.TONG) {
      return []; // 非数字牌没有顺子可能
    }

    const value = tile.value;
    const possibleSequences = [];

    // 牌可能在顺子中的位置：开头、中间或结尾
    // 例如：对于5万，可能的顺子是3-4-5, 4-5-6, 5-6-7

    // 作为顺子开头
    if (value <= 7) {
      let count = 1; // 开头算一张
      for (let i = 1; i <= 2; i++) {
        if (this.handTiles.some(t => t.type === tile.type && t.value === value + i)) {
          count++;
        }
      }
      if (count > 1) { // 至少有一张连续牌
        possibleSequences.push({ start: value, count });
      }
    }

    // 作为顺子中间
    if (value >= 2 && value <= 8) {
      let count = 1; // 中间算一张
      if (this.handTiles.some(t => t.type === tile.type && t.value === value - 1)) {
        count++;
      }
      if (this.handTiles.some(t => t.type === tile.type && t.value === value + 1)) {
        count++;
      }
      if (count > 1) { // 至少有一张连续牌
        possibleSequences.push({ start: value - 1, count });
      }
    }

    // 作为顺子结尾
    if (value >= 3) {
      let count = 1; // 结尾算一张
      for (let i = 1; i <= 2; i++) {
        if (this.handTiles.some(t => t.type === tile.type && t.value === value - i)) {
          count++;
        }
      }
      if (count > 1) { // 至少有一张连续牌
        possibleSequences.push({ start: value - 2, count });
      }
    }

    return possibleSequences;
  }

  // 获取当前手牌的主导类型
  private getDominantType(): TileType {
    const typeCounts = new Map<TileType, number>();

    for (const tile of this.handTiles) {
      const count = typeCounts.get(tile.type) || 0;
      typeCounts.set(tile.type, count + 1);
    }

    let maxCount = 0;
    let dominantType = TileType.WAN; // 默认值

    typeCounts.forEach((count, type) => {
      if (count > maxCount) {
        maxCount = count;
        dominantType = type;
      }
    });

    return dominantType;
  }
}
