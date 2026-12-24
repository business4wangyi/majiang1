import { Tile } from '../tile';
import { TileSet, HuType } from '../rule-types';
import { Player } from '../player';
import { GhostIdentity } from '../ghost';
import { WinConditionRegistry } from './win-condition-detector';
import { debugLog } from '../../tools/logger';

// 导入所有胡牌检测器
import './index'; // 这会自动注册所有检测器

/**
 * 胡牌条件主类
 * 负责协调和使用所有独立的胡牌检测器
 */
export class WinConditions {
  private static detectHuType(
    huType: HuType,
    handTiles: Tile[],
    revealedSets: TileSet[] = [],
    player: Player | null = null,
    gameState: {
      isLastTile?: boolean,
      isDrawn?: boolean,
      isAfterKong?: boolean,
      isRobbingKong?: boolean
    } = {},
    extraOptions: {
      flowers?: Tile[]
    } = {}
  ): boolean {
    const detector = WinConditionRegistry.getAllDetectors()
      .find(candidate => candidate.getHuType() === huType);
    return detector?.detect(handTiles, revealedSets, player, gameState, extraOptions) ?? false;
  }

  private static detectHuTypeByPlayer(
    huType: HuType,
    player: Player,
    extraOptions: {
      flowers?: Tile[]
    } = {}
  ): boolean {
    return this.detectHuType(huType, player.handTiles, player.revealedSets, player, {}, extraOptions);
  }

  static isQingYiSe(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.QING_YI_SE, handTiles, revealedSets);
  }

  static isHalfFlush(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.HALF_FLUSH, handTiles, revealedSets);
  }

  static isPengPengHu(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.PENG_PENG_HU, handTiles, revealedSets);
  }

  static isBigFourWinds(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.BIG_FOUR_WINDS, handTiles, revealedSets);
  }

  static isSmallFourWinds(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.SMALL_FOUR_WINDS, handTiles, revealedSets);
  }

  static isBigThreeDragons(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.BIG_THREE_DRAGONS, handTiles, revealedSets);
  }

  static isSmallThreeDragons(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.SMALL_THREE_DRAGONS, handTiles, revealedSets);
  }

  static isAllHonors(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.ALL_HONORS, handTiles, revealedSets);
  }

  static isAllGreen(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.ALL_GREEN, handTiles, revealedSets);
  }

  static isOutsideHand(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.OUTSIDE_HAND, handTiles, revealedSets);
  }

  static isFourKongs(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.FOUR_KONGS, handTiles, revealedSets);
  }

  static isFourConcealedPungs(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.FOUR_CONCEALED_PUNGS, handTiles, revealedSets);
  }

  static isAllTerminals(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.ALL_TERMINALS, handTiles, revealedSets);
  }

  static isMixedTerminals(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.MIXED_TERMINALS, handTiles, revealedSets);
  }

  static isPureStraight(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.PURE_STRAIGHT, handTiles, revealedSets);
  }

  static isSevenStars(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.SEVEN_STARS, handTiles, revealedSets);
  }

  static isSevenConnectedPairs(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.SEVEN_CONNECTED_PAIRS, handTiles, revealedSets);
  }

  static isAllFives(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    const baseWin = this.detectHuType(HuType.PING_HU, handTiles, revealedSets) ||
      this.detectHuType(HuType.PENG_PENG_HU, handTiles, revealedSets) ||
      this.detectHuType(HuType.SEVEN_PAIRS, handTiles, revealedSets);
    return baseWin && this.detectHuType(HuType.ALL_FIVES, handTiles, revealedSets);
  }

  static isAllHighNumbers(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.ALL_HIGH_NUMBERS, handTiles, revealedSets);
  }

  static isAllLowNumbers(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.ALL_LOW_NUMBERS, handTiles, revealedSets);
  }

  static isAllEvenPungs(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.ALL_EVEN_PUNGS, handTiles, revealedSets);
  }

  static isThreeKongs(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.THREE_KONGS, handTiles, revealedSets);
  }

  static isDoubleConcealed(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.DOUBLE_CONCEALED_KONGS, handTiles, revealedSets);
  }

  static isAllTypes(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.ALL_TYPES, handTiles, revealedSets);
  }

  static isPureSameChow(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.PURE_SAME_CHOW, handTiles, revealedSets);
  }

  static isPureShiftedPungs(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.PURE_SHIFTED_PUNGS, handTiles, revealedSets);
  }

  static isPureShiftedChows(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.PURE_SHIFTED_CHOWS, handTiles, revealedSets);
  }

  static isThreeSimilarSequences(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.THREE_SIMILAR_SEQUENCES, handTiles, revealedSets);
  }

  static isThreeSimilarPungs(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.THREE_SIMILAR_PUNGS, handTiles, revealedSets);
  }

  static isFullyIsolated(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.FULLY_ISOLATED, handTiles, revealedSets);
  }

  static isReversibleTiles(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.REVERSIBLE_TILES, handTiles, revealedSets);
  }

  static isFourOfAKind(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.FOUR_OF_A_KIND, handTiles, revealedSets);
  }

  static isTwoDragonPungs(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.TWO_DRAGON_PUNGS, handTiles, revealedSets);
  }

  static isTwoIdenticalPungs(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.TWO_IDENTICAL_PUNGS, handTiles, revealedSets);
  }

  static isTwoConcealedPungs(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.TWO_CONCEALED_PUNGS, handTiles, revealedSets);
  }

  static isKnittedStraight(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.KNITTED_STRAIGHT, handTiles, revealedSets);
  }

  static isKongFlower(gameState: { isAfterKong?: boolean } = {}): boolean {
    return gameState.isAfterKong === true;
  }

  static isLastTile(gameState: { isLastTile?: boolean } = {}): boolean {
    return gameState.isLastTile === true;
  }

  static isRobbingKong(gameState: { isRobbingKong?: boolean } = {}): boolean {
    return gameState.isRobbingKong === true;
  }

  static isEightFlowers(player: Player, flowers: Tile[] = []): boolean {
    return this.detectHuTypeByPlayer(HuType.EIGHT_FLOWERS, player, { flowers });
  }

  static isFourFlowers(player: Player, flowers: Tile[] = []): boolean {
    return this.detectHuTypeByPlayer(HuType.FOUR_FLOWERS, player, { flowers });
  }

  static isOneVoidedSuit(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.ONE_VOIDED_SUIT, handTiles, revealedSets);
  }

  static isMixedStraight(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.MIXED_STRAIGHT, handTiles, revealedSets);
  }

  static isConcealedHand(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.CONCEALED_HAND, handTiles, revealedSets);
  }

  static isPureDoubleChow(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.PURE_DOUBLE_CHOW, handTiles, revealedSets);
  }

  static isPureTerminalChow(handTiles: Tile[], revealedSets: TileSet[] = []): boolean {
    return this.detectHuType(HuType.PURE_TERMINAL_CHOW, handTiles, revealedSets);
  }

  /**
   * 检测玩家是否可以胡牌
   * @param player 玩家
   * @param targetTile 目标牌（可选）
   * @param gameState 游戏状态
   * @param extraOptions 额外选项
   * @param excludeDetectors 排除的检测器
   * @returns 胡牌检测结果
   */
  static canHu(
    player: Player,
    targetTile: Tile | null = null,
    gameState: {
      isLastTile?: boolean,
      isDrawn?: boolean,
      isAfterKong?: boolean,
      isRobbingKong?: boolean
    } = {},
    extraOptions: {
      flowers?: Tile[];
      /** 本局鬼身份；有值时平胡走鬼代用（禁止复用 flowerTiles） */
      ghost?: GhostIdentity | null;
    } = {},
    excludeDetectors: Function[] = []
  ): {
    canHu: boolean,
    huType: HuType,
    description?: string
  } {
    // 调试日志：打印胡牌判定前的关键数据
    debugLog && debugLog('[canHu] 判定开始 ' + JSON.stringify({
      handTiles: player.handTiles.map(t => `${t.type}${t.value}`),
      revealedSets: (player.revealedSets || []).map(set => ({ type: set.type, tiles: set.tiles.map(t => `${t.type}${t.value}`) })),
      targetTile: targetTile ? `${targetTile.type}${targetTile.value}` : null,
      gameState,
      extraOptions
    }));
    // 方案二：不再自动分析调用栈，递归排除由 detectAll 统一传递
    let handTiles = [...player.handTiles];
    const revealedSets = player.revealedSets || [];

    // 如果有目标牌，将其添加到手牌中进行检测
    if (targetTile) {
      handTiles.push(targetTile);
    }

    // 验证基本条件
    // 1. 检查总牌数是否正确（考虑杠牌）
    const totalTiles = handTiles.length + revealedSets.reduce((sum, set) => {
      // 杠牌算作3张，因为第4张是额外的
      if (set.type === 'GANG') {
        return sum + 3;
      }
      return sum + set.tiles.length;
    }, 0);

    if (totalTiles !== 14) {
      return {
        canHu: false,
        huType: HuType.NOT_HU,
        description: "牌数不正确"
      };
    }

    // 2. 检查明牌组合是否合法
    for (const set of revealedSets) {
      if (!this.isValidSet(set)) {
        return {
          canHu: false,
          huType: HuType.NOT_HU,
          description: "明牌组合不合法"
        };
      }
    }

    // 3. 检查是否有超过4张相同的牌
    const tileCount = new Map<string, number>();
    for (const tile of handTiles) {
      const key = `${tile.type}-${tile.value}`;
      tileCount.set(key, (tileCount.get(key) || 0) + 1);
    }
    for (const set of revealedSets) {
      for (const tile of set.tiles) {
        const key = `${tile.type}-${tile.value}`;
        if (set.type === 'GANG') {
          // 杠牌的第四张牌不计入总数
          if (tileCount.get(key) === 3) continue;
        }
        tileCount.set(key, (tileCount.get(key) || 0) + 1);
      }
    }
    for (const count of tileCount.values()) {
      if (count > 4) {
        return {
          canHu: false,
          huType: HuType.NOT_HU,
          description: "存在超过4张的相同牌"
        };
      }
    }

    // 4. 检查杠的数量是否合法
    const gangCount = revealedSets.filter(set => set.type === 'GANG').length;
    if (gangCount > 4) {
      return {
        canHu: false,
        huType: HuType.NOT_HU,
        description: "杠的数量超过限制"
      };
    }

    // 获取所有适用的基础胡牌检测器
    const matchedDetectors = WinConditionRegistry.detectAll(
      handTiles,
      revealedSets,
      player,
      gameState,
      extraOptions,
      excludeDetectors,
      true // 只检测基础胡牌检测器
    );

    // 如果没有匹配的基础检测器，返回不能胡牌
    if (matchedDetectors.length === 0) {
      return {
        canHu: false,
        huType: HuType.NOT_HU,
        description: "不能和牌"
      };
    }

    // 根据分数排序，选择分数最高的胡牌类型
    matchedDetectors.sort((a, b) => b.getScore() - a.getScore());
    let bestDetector = matchedDetectors[0];

    // 加番型（isBaseWin=false）只靠花色组成判定，不校验面子将眼，不能单独和牌；
    // 仅在鸡胡已通过结构校验时，让分值更高的加番型替代鸡胡（鸡胡是无番兜底）
    if (bestDetector.getHuType() === HuType.PING_HU) {
      const fan = WinConditionRegistry.getAllDetectors()
        .filter(d => !d.isBaseWin && d.getScore() > bestDetector.getScore() &&
          d.detect(handTiles, revealedSets, player, gameState, extraOptions))
        .sort((a, b) => b.getScore() - a.getScore())[0];
      if (fan) bestDetector = fan;
    }

    const result = {
      canHu: true,
      huType: bestDetector.getHuType(),
      description: bestDetector.getDescription()
    };
    debugLog && debugLog(`[canHu-详细] 玩家: ${player.name}，手牌: ${handTiles.map(t=>t.toString()).join(' ')}，明牌: ${(revealedSets||[]).map(set=>set.tiles.map(t=>t.toString()).join(',')).join('|')}，总数: ${handTiles.length + revealedSets.reduce((sum,set)=>sum+set.tiles.length,0)}`);
    debugLog && debugLog(`[canHu-详细] 判定结果: canHu=${result.canHu}, huType=${result.huType}, 描述=${result.description}`);
    return result;
  }

  /**
   * 检查明牌组合是否合法
   */
  private static isValidSet(set: TileSet): boolean {
    if (set.type === 'CHI') {
      // 检查顺子
      if (set.tiles.length !== 3) return false;
      const [t1, t2, t3] = set.tiles;
      return t1.type === t2.type && t2.type === t3.type &&
             t2.value === t1.value + 1 && t3.value === t2.value + 1;
    } else if (set.type === 'PENG') {
      // 检查刻子
      if (set.tiles.length !== 3) return false;
      const [t1, t2, t3] = set.tiles;
      return t1.type === t2.type && t2.type === t3.type &&
             t1.value === t2.value && t2.value === t3.value;
    } else if (set.type === 'GANG') {
      // 检查杠
      if (set.tiles.length !== 4) return false;
      const [t1, t2, t3, t4] = set.tiles;
      return t1.type === t2.type && t2.type === t3.type && t3.type === t4.type &&
             t1.value === t2.value && t2.value === t3.value && t3.value === t4.value;
    }
    return false;
  }

  /**
   * 获取胡牌类型描述
   * @param huType 胡牌类型
   * @returns 胡牌类型描述
   */
  static getHuTypeDescription(huType: HuType): string {
    // 查找对应的检测器
    for (const detector of WinConditionRegistry.getAllDetectors()) {
      if (detector.getHuType() === huType) {
        return detector.getDescription();
      }
    }

    // 如果没有找到，返回默认描述
    return '未知胡牌类型';
  }

  /**
   * 计算胡牌分数
   * @param player 玩家
   * @param gameState 游戏状态
   * @param extraOptions 额外选项
   * @returns 胡牌分数和详情
   */
  static calculateScore(
    player: Player,
    gameState: {
      isLastTile?: boolean,
      isDrawn?: boolean,
      isAfterKong?: boolean,
      isRobbingKong?: boolean
    } = {},
    extraOptions: {
      flowers?: Tile[];
      ghost?: GhostIdentity | null;
    } = {}
  ): {
    huType: HuType,
    score: number,
    description: string,
    scoreDetails: {
      baseScore: number,
      additionalScores: Array<{name: string, score: number}>
    }
  } {
    // 调试日志：打印分数计算前的关键数据
    debugLog && debugLog('[calculateScore] 计算开始 ' + JSON.stringify({
      handTiles: player.handTiles.map(t => `${t.type}${t.value}`),
      revealedSets: (player.revealedSets || []).map(set => ({ type: set.type, tiles: set.tiles.map(t => `${t.type}${t.value}`) })),
      gameState,
      extraOptions
    }));
    // 检测胡牌类型
    const huResult = this.canHu(player, null, gameState, extraOptions);
    debugLog && debugLog('[calculateScore] canHu结果 ' + JSON.stringify(huResult));

    if (!huResult.canHu) {
      return {
        huType: HuType.NOT_HU,
        score: 0,
        description: '未胡牌',
        scoreDetails: {
          baseScore: 0,
          additionalScores: []
        }
      };
    }

    // 找到对应的检测器
    let detector = null;
    for (const d of WinConditionRegistry.getAllDetectors()) {
      if (d.getHuType() === huResult.huType) {
        detector = d;
        break;
      }
    }

    if (!detector) {
      // 增加警告输出，便于调试
      console.warn && console.warn('[WinConditions] 未找到对应的胡牌检测器，huType=', huResult.huType);
      debugLog && debugLog('[calculateScore] 未找到检测器，返回0分 ' + JSON.stringify({ huType: huResult.huType }));
      return {
        huType: HuType.NOT_HU,
        score: 0,
        description: `未知胡牌类型: ${huResult.huType}`,
        scoreDetails: {
          baseScore: 0,
          additionalScores: []
        }
      };
    }

    // 计算基础分数（番名用 getName，不用生僻 description）
    const baseScore = detector.getScore();
    const fanName = detector.getName();

    // 额外番：自摸不加进单位分（结算时三家各付 = ×3）；其余仍累加
    const additionalScores: Array<{name: string, score: number}> = [];
    if (gameState.isDrawn) {
      // 仅展示用：mul 在 settle 写成 ×3；score 0 避免与三家支付双重计算
      additionalScores.push({ name: '自摸', score: 0 });
    }
    if (gameState.isAfterKong) {
      additionalScores.push({ name: '杠上开花', score: 4 });
    }
    if (gameState.isRobbingKong) {
      additionalScores.push({ name: '抢杠胡', score: 4 });
    }
    if (gameState.isLastTile) {
      const bonusName = gameState.isDrawn ? '妙手回春' : '海底捞月';
      additionalScores.push({ name: bonusName, score: 4 });
    }
    if (player.tianHuFlag) {
      additionalScores.push({ name: '天胡', score: 8 });
    }
    if (player.diHuFlag) {
      additionalScores.push({ name: '地胡', score: 4 });
    }
    // 抢杠胡 / 杠上开花 / 海底捞月 既是检测器又是加分项：已作主番型时不再重复加
    const dupIndex = additionalScores.findIndex((item) => item.name === fanName);
    if (dupIndex >= 0) additionalScores.splice(dupIndex, 1);
    const totalScore = baseScore + additionalScores.reduce((sum, item) => sum + item.score, 0);
    const description =
      fanName + (player.tianHuFlag ? ' [天胡]' : '') + (player.diHuFlag ? ' [地胡]' : '');

    debugLog && debugLog('[calculateScore] 计算结果 ' + JSON.stringify({
      huType: huResult.huType,
      score: totalScore,
      description,
      scoreDetails: {
        baseScore,
        additionalScores
      }
    }));
    return {
      huType: huResult.huType,
      score: totalScore,
      description,
      scoreDetails: {
        baseScore,
        additionalScores
      }
    };
  }
}
