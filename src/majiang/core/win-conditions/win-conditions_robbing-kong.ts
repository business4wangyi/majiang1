import { Tile } from '../tile';
import { TileSet, HuType } from '../rule-types';
import { Player } from '../player';
import { BaseWinConditionDetector, WinConditionRegistry } from './win-condition-detector';

/**
 * 抢杠胡检测器（旧称抢杠和；产品/UI 主文案「抢杠胡」）
 * 别人补杠时和牌
 */
export class RobbingKongDetector extends BaseWinConditionDetector {
  protected name = '抢杠胡';
  protected description = '别人补杠时和牌';
  protected scoreValue = 16;
  protected huType = HuType.ROBBING_KONG;
  
  /**
   * 检测是否为抢杠胡
   */
  detect(
    handTiles: Tile[], 
    revealedSets: TileSet[] = [], 
    player?: Player | null,
    gameState?: {
      isLastTile?: boolean,
      isDrawn?: boolean,
      isAfterKong?: boolean,
      isRobbingKong?: boolean
    },
    extraOptions?: {
      flowers?: Tile[]
    }
  ): boolean {
    // 抢杠胡只需要检查游戏状态
    return gameState?.isRobbingKong === true;
  }
}

// 注册抢杠胡检测器
WinConditionRegistry.register(new RobbingKongDetector()); 