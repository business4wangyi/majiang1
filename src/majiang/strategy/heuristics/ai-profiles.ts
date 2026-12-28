import type { DiscardStrategy } from '../agents/ai-player';
import { DEFAULT_P1_PARAMS, P1Params } from './p1-params';

export type AiProfileId = 'p1_enhanced' | 'legacy' | 'p1_mc';

export const DEFAULT_AI_PROFILE: AiProfileId = 'p1_enhanced';

export const AI_PROFILE_IDS: readonly AiProfileId[] = [
  'p1_enhanced',
  'legacy',
  'p1_mc',
] as const;

export interface AiProfileConfig {
  id: AiProfileId;
  label: string;
  description: string;
  strategy: DiscardStrategy;
  p1Params: P1Params;
}

const PROFILE_TABLE: Record<AiProfileId, AiProfileConfig> = {
  p1_enhanced: {
    id: 'p1_enhanced',
    label: '新 AI',
    description: '攻守均衡，含精确向听、鸣牌把关、易胡度、联络破平、分家防守与搏自摸',
    strategy: 'p1',
    p1Params: DEFAULT_P1_PARAMS,
  },
  legacy: {
    id: 'legacy',
    label: '经典旧 AI',
    description: '旧版单牌权重策略，适合入门陪练与对比新 AI 提升',
    strategy: 'legacy',
    p1Params: DEFAULT_P1_PARAMS,
  },
  p1_mc: {
    id: 'p1_mc',
    label: '搜索试打',
    description: '测试档：对手走搜索试打；军师理由仍按新 AI',
    strategy: 'p1_mc',
    p1Params: DEFAULT_P1_PARAMS,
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
  if (strategy === 'legacy') return 'legacy';
  if (strategy === 'p1_mc') return 'p1_mc';
  return 'p1_enhanced';
}
