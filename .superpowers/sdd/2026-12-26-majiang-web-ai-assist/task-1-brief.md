### Task 1: AI 策略档位预设模块（`ai-profiles.ts`）

**Files:**
- Create: `src/majiang/strategy/heuristics/ai-profiles.ts`
- Modify: `src/majiang/strategy/heuristics/index.ts`
- Test: `tests/majiang/ai-profiles.test.ts`

**Interfaces:**
- Consumes: `DEFAULT_P1_PARAMS`, `P1Params` from `./p1-params`; `DiscardStrategy` from `../agents/ai-player`
- Produces:
  - `export type AiProfileId = 'p1_enhanced' | 'p1_ev' | 'legacy'`
  - `export interface AiProfileConfig { id: AiProfileId; label: string; description: string; strategy: DiscardStrategy; p1Params: P1Params }`
  - `export const AI_PROFILE_IDS: readonly AiProfileId[]`
  - `export function getAiProfileConfig(id: AiProfileId): AiProfileConfig`
  - `export function parseAiProfile(raw: unknown): AiProfileId | undefined`
  - `export function resolveAiProfileFromStrategy(strategy: DiscardStrategy): AiProfileId`

- [ ] **Step 1: Write the failing test**

Create `tests/majiang/ai-profiles.test.ts`:

```ts
import { expect } from 'chai';
import {
  AI_PROFILE_IDS,
  getAiProfileConfig,
  parseAiProfile,
  resolveAiProfileFromStrategy,
} from '../../src/majiang/strategy/heuristics/ai-profiles';

describe('ai-profiles 策略档位预设', () => {
  it('应包含三档预设且 p1_enhanced 启用增强 P1 参数', () => {
    expect(AI_PROFILE_IDS).to.deep.equal(['p1_enhanced', 'p1_ev', 'legacy']);
    const enhanced = getAiProfileConfig('p1_enhanced');
    expect(enhanced.strategy).to.equal('p1');
    expect(enhanced.p1Params.callQualityGate).to.equal(1);
    expect(enhanced.p1Params.waitEaseWeight).to.equal(1);
    expect(enhanced.p1Params.earlyShapeTiebreak).to.equal(1);
    expect(enhanced.p1Params.opponentDefenseModel).to.equal(2);
    expect(enhanced.p1Params.evDiscard).to.equal(0);
  });

  it('p1_ev 应在增强版基础上开启 evDiscard', () => {
    const ev = getAiProfileConfig('p1_ev');
    expect(ev.strategy).to.equal('p1');
    expect(ev.p1Params.evDiscard).to.equal(1);
    expect(ev.p1Params.callQualityGate).to.equal(1);
    expect(ev.p1Params.opponentDefenseModel).to.equal(2);
  });

  it('legacy 应映射到旧策略且不修改 DEFAULT_P1_PARAMS', () => {
    const leg = getAiProfileConfig('legacy');
    expect(leg.strategy).to.equal('legacy');
  });

  it('parseAiProfile 应校验合法值、忽略空值、拒绝非法值', () => {
    expect(parseAiProfile(undefined)).to.equal(undefined);
    expect(parseAiProfile(null)).to.equal(undefined);
    expect(parseAiProfile('')).to.equal(undefined);
    expect(parseAiProfile('p1_enhanced')).to.equal('p1_enhanced');
    expect(parseAiProfile('p1_ev')).to.equal('p1_ev');
    expect(parseAiProfile('legacy')).to.equal('legacy');
    expect(() => parseAiProfile('unknown')).to.throw();
    expect(() => parseAiProfile(123)).to.throw();
  });

  it('resolveAiProfileFromStrategy 应回落到闭合的 AiProfileId', () => {
    expect(resolveAiProfileFromStrategy('legacy')).to.equal('legacy');
    expect(resolveAiProfileFromStrategy('p1')).to.equal('p1_enhanced');
    expect(resolveAiProfileFromStrategy('p2')).to.equal('p1_ev');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx mocha -r ts-node/register tests/majiang/ai-profiles.test.ts`
Expected: FAIL with module not found `ai-profiles`.

- [ ] **Step 3: Implement `ai-profiles.ts` and export from `heuristics/index.ts`**

Create `src/majiang/strategy/heuristics/ai-profiles.ts`:

```ts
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
```

In `src/majiang/strategy/heuristics/index.ts`, append exports for `ai-profiles`:

```ts
export {
  AI_PROFILE_IDS,
  getAiProfileConfig,
  parseAiProfile,
  resolveAiProfileFromStrategy,
  AiProfileId,
  AiProfileConfig,
} from './ai-profiles';
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx mocha -r ts-node/register tests/majiang/ai-profiles.test.ts`
Expected: PASS (4 passing).

---

