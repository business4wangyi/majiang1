/**
 * R-04 / F-15：推倒胡一期硬不做 + 关错误「字牌当花」规则侧合同。
 * 鬼牌独立；禁止复用 flowerTiles / handleHuaPai 当鬼。
 */

/** 推倒胡入口规则选项；一期强制关闭字牌当花 */
export interface TuidaohuRuleOptions {
  enableGhost: boolean;
  /** 一期合同：恒为 false（风/箭不当花补花） */
  enableHonorAsFlower: false;
}

/** 主入口：鬼牌局 */
export function tuidaohuGhostEntry(): TuidaohuRuleOptions {
  return { enableGhost: true, enableHonorAsFlower: false };
}

/** 次入口：无鬼局 */
export function tuidaohuNoGhostEntry(): TuidaohuRuleOptions {
  return { enableGhost: false, enableHonorAsFlower: false };
}

/**
 * 买马结算：一期不「已生效」。
 * 无马牌 / 马分字段接线。
 */
export const TUIDAOHU_MAIMA_SETTLEMENT = {
  active: false as const,
  fields: [] as const,
};

/**
 * 会话累计：仅内存会话；无本地持久 / 云同步 API。
 * localPersistApi 恒为 null，禁止接线 localStorage 等。
 */
export const TUIDAOHU_SESSION_SCORE_PERSIST = {
  localPersistApi: null,
  cloudSync: false as const,
};
