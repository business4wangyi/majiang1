import type { DiscardStrategy } from '../agents/ai-player';
import { DEFAULT_P1_PARAMS, P1Params } from './p1-params';

export type AiProfileId = 'p1_enhanced' | 'p1_ev' | 'legacy';

export const AI_PROFILE_IDS: readonly AiProfileId[] = [
  'p1_enhanced',
  'p1_ev',
  'legacy',
] as const;

export interface AiProfileConfig {
  id: AiProfileId;
  label: string;
  description: string;
  strategy: DiscardStrategy;
  p1Params: P1Params;
}

const ENHANCED_P1_PARAMS: P1Params = {
  ...DEFAULT_P1_PARAMS,
  callQualityGate: 1,
  waitEaseWeight: 1,
  earlyShapeTiebreak: 1,
  opponentDefenseModel: 2,
  evDiscard: 0,
};

const EV_P1_PARAMS: P1Params = {
  ...ENHANCED_P1_PARAMS,
  evDiscard: 1,
};

const PROFILE_TABLE: Record<AiProfileId, AiProfileConfig> = {
  p1_enhanced: {
    id: 'p1_enhanced',
    label: '新 AI · 增强版',
    description: '攻守均衡，含鸣牌把关、易胡度、联络破平与分家防守',
    strategy: 'p1',
    p1Params: ENHANCED_P1_PARAMS,
  },
  p1_ev: {
    id: 'p1_ev',
    label: '新 AI · 期望值',
    description: '先保向听与有效进张，再按数学期望值选牌',
    strategy: 'p1',
    p1Params: EV_P1_PARAMS,
  },
  legacy: {
    id: 'legacy',
    label: '经典旧 AI',
    description: '旧版单牌权重策略，适合对比新 AI 提升',
    strategy: 'legacy',
    p1Params: { ...DEFAULT_P1_PARAMS },
  },
};

export function getAiProfileConfig(id: AiProfileId): AiProfileConfig {
  const cfg = PROFILE_TABLE[id];
  return { ...cfg, p1Params: { ...cfg.p1Params } };
}

export function parseAiProfile(raw: unknown): AiProfileId | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw !== 'string') {
    throw new Error(`invalid aiProfile: ${String(raw)}`);
  }
  if ((AI_PROFILE_IDS as readonly string[]).includes(raw)) {
    return raw as AiProfileId;
  }
  throw new Error(`unknown aiProfile: ${raw}`);
}

export function resolveAiProfileFromStrategy(strategy: DiscardStrategy): AiProfileId {
  if (strategy === 'p1') return 'p1_enhanced';
  if (strategy === 'p2') return 'p1_ev';
  return 'legacy';
}
