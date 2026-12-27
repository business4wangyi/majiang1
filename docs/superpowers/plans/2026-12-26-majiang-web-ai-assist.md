# 麻将 Web 人工打牌 AI 辅助指引 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 Web 人工打牌网页中实现服务端权威的「轻量标牌 + 可展开 Top-3 理由卡」AI 辅助指引，支持大厅选择 3 档 AI 策略（同步军师与同桌 3 家对手）、局内随时开关 AI 辅助以及默认勾选的不限时思考练习模式。

**Architecture:** 后端新增纯函数预设表 `ai-profiles.ts` 与纯函数顾问模块 `ai-advisor.ts`，直接复用现有 `discard-ranker.ts`、`p1-math-kernel-ev.ts`、`call-evaluator.ts`、`defense-mode.ts` 与 `opponent-defense.ts` 产出人话建议；`GameSession` 按局面指纹缓存并随 `TableSnapshot` 直出 `aiAdvice`，前端仅做大厅配置透传与底部 U1 贴槽展示，不自算任何规则或评分。

**Tech Stack:** TypeScript (`ts-node` / Mocha unit & integration tests)、Express (`api-server.ts`)、原生 HTML/CSS/JS Web 原型 (`docs/majiang/web-ui-prototype/`)、Playwright (`scripts/test/majiang-web-e2e.js`)。

## Global Constraints

- **UI 不重写 core**：前端禁止自算向听、进张、放炮危险度或吃碰杠评估；全部消费 `TableSnapshot.aiAdvice`。
- **交互硬红线**：响应动作栏永不把「过」改为主印章；不强行改变刚摸进牌排最右并默认选中的逻辑；打鬼二次确认弹窗（`#ghostDiscardModal`）保持生效；点击候选牌只选中抬牌，绝不自动出牌。
- **向后兼容**：`POST /games` 未传 `aiProfile` 或 `enableAiAssist` 时，保持既有默认行为不破坏存量单测与集成测；非法 `aiProfile` / `enableAiAssist` / `ai_assist` 动作返回 HTTP `400` 且不脏写状态。
- **顾问 Fail-Safe**：`buildAiAdvice` 内部异常必须捕获降级为 `null`，绝不阻塞正常摸打与动作提交。
- **产品主轴前置门禁**：开码动 UI 前，需确认对应 `PF-LOB-14`、`PF-TBL-28`、`PF-API-09` 已登记在 `docs/product/majiang-feature-catalog.md`（已完成）并补齐轻量迭代 PRD / UI 贴槽确认；自动化通过不等于人工验收通过，交付前须经桌面 1440×900 与手机 390×844 人工确认。
- **提交策略（本仓覆盖 `91-commit-policy-override`）**：默认不主动 `git commit`；仅在用户明确授权后执行中文提交并立即 `git push`。

---

## File Structure

- **Create** `src/majiang/strategy/heuristics/ai-profiles.ts` — 3 档 AI 预设映射（`p1_enhanced` / `p1_ev` / `legacy`）与参数校验 `parseAiProfile`、`resolveAiProfileFromStrategy`。
- **Create** `src/majiang/strategy/heuristics/ai-advisor.ts` — 纯函数顾问 `buildAiAdvice`（出牌 Top-3 去重、响应门控对比、抢杠胡/自摸/鬼牌处理、攻守态势与中文人话翻译、Fail-Safe 异常兜底）。
- **Modify** `src/majiang/strategy/heuristics/index.ts` — 统一导出 `ai-profiles.ts` 与 `ai-advisor.ts` 类型与函数。
- **Modify** `src/majiang/session/table-snapshot.ts` — 扩展 `TableSnapshot` 与 `BuildTableSnapshotOptions`，透传 `aiProfile`、`aiAssistEnabled`、`aiAdvice`。
- **Modify** `src/majiang/session/game-session.ts` — 支持 `aiProfile` / `enableAiAssist` 开局同步 3 家对手、新增 `adviceCache`、支持 `{ id: 'ai_assist', enabled }` 元动作、托管态抑制 `aiAdvice`。
- **Modify** `src/majiang/ui/api-server.ts` — `POST /games` 解析校验 `aiProfile` 与 `enableAiAssist`。
- **Modify** `docs/majiang/web-ui-prototype/{index.html,styles.css,ui-copy.js,view-model-adapter.js,api-bridge.js,app.js}` — 大厅配置条、手牌/动作「荐」标、单行 `#aiAdviceBar`、原位折叠 `#aiAdviceDetail` 与局内开关。
- **Create** `tests/majiang/ai-profiles.test.ts` — 档位预设单测。
- **Create** `tests/majiang/ai-advisor.test.ts` — 纯函数顾问单测。
- **Create** `tests/majiang/integration/api-ai-assist.test.ts` — 会话与 HTTP API 集成测试。
- **Create / Modify** Web Playwright E2E 用例（挂接现有 `scripts/test/majiang-web-e2e.js` 或新增独立用例文件）。

---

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

### Task 2: 纯函数 AI 顾问模块（`ai-advisor.ts`）

**Files:**
- Create: `src/majiang/strategy/heuristics/ai-advisor.ts`
- Modify: `src/majiang/strategy/heuristics/index.ts`
- Test: `tests/majiang/ai-advisor.test.ts`

**Interfaces:**
- Consumes:
  - `getAiProfileConfig`, `AiProfileId` from `./ai-profiles`
  - `scoreDiscardCandidates`, `compareDiscardCandidates`, `chooseDiscardIndexRespectingGhost`, `DiscardCandidateScore` from `./discard-ranker`
  - `scoreMathKernelEvCandidates`, `compareMathKernelEvCandidates`, `MathKernelEvScore` from `./p1-math-kernel-ev`
  - `shouldPeng`, `bestChiIndex`, `shouldGang` from `./call-evaluator`
  - `isDefenseMode` from `./defense-mode`
  - `assessOpponentThreat`, `shouldMidGameFold`, `OpponentSnapshot` from `./opponent-defense`
  - `RuleEngine`, `Tile`, `TileSet`, `GhostIdentity`, `isGhostTile`, `AIPlayer`
- Produces:
  - `export type AiAdviceStance = 'attack' | 'cautious' | 'defense'`
  - `export type AiRiskLevel = 'safe' | 'medium' | 'high'`
  - `export interface TableAiAdviceCandidate { ... }` (verbatim from spec §4.2)
  - `export interface TableAiAdvice { ... }` (verbatim from spec §4.2)
  - `export interface BuildAiAdviceInput { ... }`
  - `export function buildAiAdvice(input: BuildAiAdviceInput): TableAiAdvice | null`

- [ ] **Step 1: Write the failing test**

Create `tests/majiang/ai-advisor.test.ts`:

```ts
import { expect } from 'chai';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { buildAiAdvice, BuildAiAdviceInput } from '../../src/majiang/strategy/heuristics/ai-advisor';

function t(type: TileType, value: number, id: number): Tile {
  return new Tile(type, value, id);
}

describe('ai-advisor 纯函数 AI 顾问', () => {
  it('出牌态：应对重复牌种去重并输出最多 3 个候选与中文摘要', () => {
    const hand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 2, 2), t(TileType.WAN, 3, 3),
      t(TileType.TIAO, 2, 4), t(TileType.TIAO, 3, 5), t(TileType.TIAO, 4, 6),
      t(TileType.TONG, 5, 7), t(TileType.TONG, 6, 8), t(TileType.TONG, 7, 9),
      t(TileType.WAN, 5, 10), t(TileType.WAN, 5, 11),
      t(TileType.FENG, 1, 12), t(TileType.FENG, 1, 13), t(TileType.FENG, 1, 14),
    ];
    // 换成 14 张非胡牌：两张北风 + 孤张红中
    hand[11] = t(TileType.FENG, 4, 12);
    hand[12] = t(TileType.FENG, 4, 13);
    hand[13] = t(TileType.JIAN, 1, 14);

    const advice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'player_turn',
      handTiles: hand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [
        { seatLabel: '下家', discards: [], meldCount: 0 },
        { seatLabel: '对家', discards: [], meldCount: 0 },
        { seatLabel: '上家', discards: [], meldCount: 0 },
      ],
      tilesLeft: 60,
      ghost: null,
      availableActionIds: ['discard'],
      isRobbingKong: false,
      discardTingIndexes: new Set([13]),
    });

    expect(advice).to.not.equal(null);
    expect(advice!.recommendedAction).to.equal('discard');
    expect(advice!.recommendedTileIndex).to.equal(13);
    expect(advice!.candidates.length).to.be.at.most(3);
    const labels = advice!.candidates.map((c) => c.tileLabel);
    expect(new Set(labels).size).to.equal(labels.length);
    expect(advice!.candidates[0].tags).to.include('打出即听');
  });

  it('出牌态：p1_ev 档位应输出 evScore', () => {
    const hand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 2, 2), t(TileType.WAN, 3, 3),
      t(TileType.TIAO, 2, 4), t(TileType.TIAO, 3, 5), t(TileType.TIAO, 4, 6),
      t(TileType.TONG, 5, 7), t(TileType.TONG, 6, 8), t(TileType.TONG, 7, 9),
      t(TileType.WAN, 5, 10), t(TileType.WAN, 5, 11),
      t(TileType.FENG, 4, 12), t(TileType.FENG, 4, 13), t(TileType.JIAN, 1, 14),
    ];
    const advice = buildAiAdvice({
      profileId: 'p1_ev',
      phase: 'player_turn',
      handTiles: hand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 48,
      ghost: null,
      availableActionIds: ['discard'],
      isRobbingKong: false,
      discardTingIndexes: new Set([13]),
    });

    expect(advice).to.not.equal(null);
    expect(advice!.profileId).to.equal('p1_ev');
    expect(advice!.candidates[0].evScore).to.be.a('number');
  });

  it('出牌态：可自摸时最高优先级推荐 hu', () => {
    const hand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 2, 2), t(TileType.WAN, 3, 3),
      t(TileType.TIAO, 2, 4), t(TileType.TIAO, 3, 5), t(TileType.TIAO, 4, 6),
      t(TileType.TONG, 5, 7), t(TileType.TONG, 6, 8), t(TileType.TONG, 7, 9),
      t(TileType.WAN, 5, 10), t(TileType.WAN, 5, 11),
      t(TileType.FENG, 1, 12), t(TileType.FENG, 1, 13), t(TileType.FENG, 1, 14),
    ];
    const advice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'player_turn',
      handTiles: hand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 40,
      ghost: null,
      availableActionIds: ['hu', 'discard'],
      isRobbingKong: false,
      discardTingIndexes: new Set(),
    });
    expect(advice!.recommendedAction).to.equal('hu');
    expect(advice!.summary).to.include('自摸');
  });

  it('响应态：抢杠胡时必推 hu 并写明抢杠胡', () => {
    const hand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 2, 2), t(TileType.WAN, 3, 3),
      t(TileType.TIAO, 2, 4), t(TileType.TIAO, 3, 5), t(TileType.TIAO, 4, 6),
      t(TileType.TONG, 5, 7), t(TileType.TONG, 6, 8), t(TileType.TONG, 7, 9),
      t(TileType.WAN, 5, 10), t(TileType.WAN, 5, 11),
      t(TileType.FENG, 1, 12), t(TileType.FENG, 1, 13),
    ];
    const advice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'response_window',
      handTiles: hand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 30,
      ghost: null,
      availableActionIds: ['hu', 'pass'],
      responseTile: t(TileType.FENG, 1, 99),
      isRobbingKong: true,
      discardTingIndexes: new Set(),
    });
    expect(advice!.recommendedAction).to.equal('hu');
    expect(advice!.summary).to.include('抢杠胡');
  });

  it('响应态：多副露残局对手威胁应触发 defense 攻守态', () => {
    const hand = [
      t(TileType.WAN, 1, 1), t(TileType.WAN, 4, 2), t(TileType.WAN, 8, 3),
      t(TileType.TIAO, 1, 4), t(TileType.TIAO, 5, 5), t(TileType.TIAO, 9, 6),
      t(TileType.TONG, 2, 7), t(TileType.TONG, 6, 8), t(TileType.TONG, 9, 9),
      t(TileType.FENG, 1, 10), t(TileType.FENG, 2, 11), t(TileType.FENG, 3, 12),
      t(TileType.JIAN, 1, 13), t(TileType.JIAN, 2, 14),
    ];
    const advice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'player_turn',
      handTiles: hand,
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [
        { seatLabel: '对家', discards: [t(TileType.JIAN, 2, 88)], meldCount: 2 },
      ],
      tilesLeft: 20,
      ghost: null,
      availableActionIds: ['discard'],
      isRobbingKong: false,
      discardTingIndexes: new Set(),
    });
    expect(advice!.stance).to.equal('defense');
    expect(advice!.stanceReason).to.include('对家');
  });

  it('Fail-Safe：空手牌或异常输入不应抛错，返回 null', () => {
    const advice = buildAiAdvice({
      profileId: 'p1_enhanced',
      phase: 'player_turn',
      handTiles: [],
      revealedSets: [],
      visibleDiscards: [],
      visibleMelds: [],
      opponents: [],
      tilesLeft: 30,
      ghost: null,
      availableActionIds: ['discard'],
      isRobbingKong: false,
      discardTingIndexes: new Set(),
    });
    expect(advice).to.equal(null);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx mocha -r ts-node/register tests/majiang/ai-advisor.test.ts`
Expected: FAIL with module not found `ai-advisor`.

- [ ] **Step 3: Implement `src/majiang/strategy/heuristics/ai-advisor.ts` and export from `heuristics/index.ts`**

Create `src/majiang/strategy/heuristics/ai-advisor.ts` implementing:
- Types `AiAdviceStance`, `AiRiskLevel`, `TableAiAdviceCandidate`, `TableAiAdvice`, `AdviceOpponentInput`, `BuildAiAdviceInput`.
- `buildAiAdvice(input)` wrapped in `try { ... } catch { return null; }`:
  - Empty `handTiles` → return `null`.
  - Computes `currentShanten` via `calculateShanten(input.handTiles, input.revealedSets, input.ghost)`.
  - Computes `stance` + `stanceReason` via `isDefenseMode`, `shouldMidGameFold`, `assessOpponentThreat` and naming the highest-meld opponent's `seatLabel`.
  - `phase === 'player_turn'`:
    - If `hu` in `availableActionIds` → recommend `hu`（「建议自摸胡 · 已凑齐胡牌，直接得分」）.
    - Score discard candidates by `profileId`:
      - `'p1_enhanced'` → `scoreDiscardCandidates` + `compareDiscardCandidates`
      - `'p1_ev'` → `scoreMathKernelEvCandidates` + `compareMathKernelEvCandidates`
      - `'legacy'` → evaluate each tile via temporary `AIPlayer` `evaluateTileValue` ascending, respecting `chooseDiscardIndexRespectingGhost`
    - Deduplicate by `${tile.type}-${tile.value}` keeping the rightmost `tileIndex` in `handTiles`, take Top-3.
    - Check `gang` in `availableActionIds`: find candidate gang tile (暗杠 4 张或补杠 1 张配已有碰副露) and call `shouldGang(...)`:
      - If true → recommend `gang`, place gang candidate first + top 2 discard candidates.
      - If false → recommend best discard + populate `extraNote`（「当前可暗杠/补杠，但 AI 评估可能拆好形或有抢杠风险，暂不建议」）.
    - Build human-readable `tags` (≤2 per candidate: `打出即听`, `进张最多`, `易胡度高`, `好形联络`, `对手现物`, `防放炮`, `期望值最高`, `留鬼优先`) and `reason` + `summary`.
  - `phase === 'response_window'`:
    - If `hu` in `availableActionIds` → recommend `hu` (`isRobbingKong ? '建议抢杠胡 · 直接截胡得分' : '建议胡牌 · 直接点炮胡得分'`).
    - Otherwise evaluate available `gang` (`shouldGang`), `peng` (`shouldPeng`), `chi` (`bestChiIndex` with `RuleEngine.findChiCombinations`) using `CallEvalOptions` from `profile.p1Params`.
    - Compare recommended call vs `pass`; if none pass quality gate, recommend `pass` and explain gate reason in Chinese.

Export `buildAiAdvice`, `BuildAiAdviceInput`, `TableAiAdvice`, `TableAiAdviceCandidate`, `AiAdviceStance`, `AiRiskLevel` from `src/majiang/strategy/heuristics/index.ts`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx mocha -r ts-node/register tests/majiang/ai-advisor.test.ts`
Expected: PASS (6 passing).

---

### Task 3: 会话、快照与 HTTP API 接线

**Files:**
- Modify: `src/majiang/session/table-snapshot.ts:99-185,422-520`
- Modify: `src/majiang/session/game-session.ts:65-115,155-230,273-320,370-515`
- Modify: `src/majiang/ui/api-server.ts:44-84`
- Test: `tests/majiang/integration/api-ai-assist.test.ts`

**Interfaces:**
- Consumes: `AiProfileId`, `getAiProfileConfig`, `parseAiProfile`, `resolveAiProfileFromStrategy`, `buildAiAdvice`, `TableAiAdvice` from `../strategy/heuristics`
- Produces:
  - `TableSnapshot.aiProfile: AiProfileId`
  - `TableSnapshot.aiAssistEnabled: boolean`
  - `TableSnapshot.aiAdvice: TableAiAdvice | null`
  - `GameSessionOptions.aiProfile?: AiProfileId`, `GameSessionOptions.enableAiAssist?: boolean`
  - `SessionActionInput.id` adds `'ai_assist'` (with `enabled?: boolean`)
  - `POST /games` accepts `aiProfile`, `enableAiAssist`

- [ ] **Step 1: Write the failing integration test**

Create `tests/majiang/integration/api-ai-assist.test.ts`:

```ts
import { expect } from 'chai';
import http from 'http';
import { createMajiangApiApp } from '../../../src/majiang/ui/api-server';

function requestJson(
  server: http.Server,
  method: string,
  path: string,
  body?: unknown
): Promise<{ status: number; json: any }> {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    if (!addr || typeof addr === 'string') return reject(new Error('no port'));
    const data = body !== undefined ? JSON.stringify(body) : undefined;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path,
        method,
        headers: data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {},
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => resolve({ status: res.statusCode || 0, json: JSON.parse(raw || '{}') }));
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

describe('API AI 辅助指引集成测试', () => {
  let server: http.Server;

  before((done) => {
    server = createMajiangApiApp().listen(0, '127.0.0.1', done);
  });

  after((done) => {
    server.close(done);
  });

  it('POST /games 支持 aiProfile + enableAiAssist + turnTimeoutMs=0 并下发 aiAdvice', async () => {
    const res = await requestJson(server, 'POST', '/games', {
      fixture: 'ting-discard-ready',
      aiProfile: 'p1_enhanced',
      enableAiAssist: true,
      turnTimeoutMs: 0,
    });
    expect(res.status).to.equal(201);
    const snap = res.json.snapshot;
    expect(snap.aiProfile).to.equal('p1_enhanced');
    expect(snap.aiAssistEnabled).to.equal(true);
    expect(snap.responseContext.remainingMs).to.equal(null);
    expect(snap.aiAdvice).to.be.an('object');
    expect(snap.aiAdvice.recommendedAction).to.equal('discard');
    expect(snap.aiAdvice.candidates.length).to.be.greaterThan(0);
  });

  it('POST /games/:id/actions 支持 ai_assist 局内开关且不增加复盘节点', async () => {
    const created = await requestJson(server, 'POST', '/games', {
      fixture: 'discard-ready',
      aiProfile: 'p1_ev',
      enableAiAssist: true,
    });
    const id = created.json.id;
    const replayLenBefore = created.json.snapshot.replay.timeline.length;

    const off = await requestJson(server, 'POST', `/games/${id}/actions`, {
      id: 'ai_assist',
      enabled: false,
    });
    expect(off.status).to.equal(200);
    expect(off.json.snapshot.aiAssistEnabled).to.equal(false);
    expect(off.json.snapshot.aiAdvice).to.equal(null);
    expect(off.json.snapshot.replay.timeline.length).to.equal(replayLenBefore);

    const on = await requestJson(server, 'POST', `/games/${id}/actions`, {
      id: 'ai_assist',
      enabled: true,
    });
    expect(on.status).to.equal(200);
    expect(on.json.snapshot.aiAssistEnabled).to.equal(true);
    expect(on.json.snapshot.aiAdvice).to.be.an('object');
    expect(on.json.snapshot.aiAdvice.profileId).to.equal('p1_ev');
  });

  it('非法 aiProfile 或非法 enableAiAssist 应返回 400', async () => {
    const badProfile = await requestJson(server, 'POST', '/games', { aiProfile: 'invalid_x' });
    expect(badProfile.status).to.equal(400);

    const badToggle = await requestJson(server, 'POST', '/games', { enableAiAssist: 'yes' });
    expect(badToggle.status).to.equal(400);
  });

  it('开启托管后 aiAdvice 应被抑制为 null', async () => {
    const created = await requestJson(server, 'POST', '/games', {
      fixture: 'ting-discard-ready',
      aiProfile: 'p1_enhanced',
      enableAiAssist: true,
    });
    const id = created.json.id;
    const hosted = await requestJson(server, 'POST', `/games/${id}/actions`, {
      id: 'auto_host',
      enabled: true,
    });
    expect(hosted.status).to.equal(200);
    expect(hosted.json.snapshot.aiAdvice).to.equal(null);
  });
});
```

- [ ] **Step 2: Run integration test to verify it fails**

Run: `npx mocha -r ts-node/register tests/majiang/integration/api-ai-assist.test.ts`
Expected: FAIL because `aiProfile` / `aiAdvice` / `ai_assist` are not yet wired.

- [ ] **Step 3: Wire `table-snapshot.ts`, `game-session.ts`, and `api-server.ts`**

1. **`src/majiang/session/table-snapshot.ts`**:
   - Import `AiProfileId`, `TableAiAdvice` from `../strategy/heuristics`.
   - Extend `TableSnapshot` with `aiProfile: AiProfileId`, `aiAssistEnabled: boolean`, `aiAdvice: TableAiAdvice | null`.
   - Extend `BuildTableSnapshotOptions` with optional `aiProfile`, `aiAssistEnabled`, `aiAdvice`.
   - In `buildTableSnapshotFromGame`, populate `aiProfile: options.aiProfile ?? 'legacy'`, `aiAssistEnabled: Boolean(options.aiAssistEnabled)`, `aiAdvice: options.aiAdvice ?? null`.

2. **`src/majiang/session/game-session.ts`**:
   - Extend `GameSessionOptions` with `aiProfile?: AiProfileId` and `enableAiAssist?: boolean`.
   - Extend `SessionActionInput.id` union with `'ai_assist'`.
   - In `GameSession.create`:
     - If `options.aiProfile` is provided, fetch `const cfg = getAiProfileConfig(options.aiProfile)` and apply `player.setDiscardStrategy(cfg.strategy)` + `player.setP1Params(cfg.p1Params)` to every `player instanceof AIPlayer`.
     - Set `session.aiProfile = options.aiProfile ?? resolveAiProfileFromStrategy(resolveDiscardStrategy())` and `session.aiAssistEnabled = options.enableAiAssist === true`.
   - Add private `adviceCache: { key: string; advice: TableAiAdvice | null } | null = null`.
   - Add `applyAiAssistMeta(enabled: unknown)` (rejects non-boolean or `GameState.ENDED` with `SessionActionError`, sets `this.aiAssistEnabled = enabled`, returns `this.getTableSnapshot()`). Dispatch `action.id === 'ai_assist'` right alongside `action.id === 'auto_host'` in `applyAction`.
   - Add `computeAiAdvice(snapshot, ting)` called in `getTableSnapshot`: returns `null` when `!this.aiAssistEnabled || this.autoHost || (snapshot.phase !== 'player_turn' && snapshot.phase !== 'response_window')`; otherwise checks `adviceCache` keyed by `${this.fingerprint()}:${snapshot.phase}:${snapshot.isRobbingKong}:${this.aiProfile}`, gathers visible discards/melds/opponent seat labels (`下家`/`对家`/`上家`), calls `buildAiAdvice`, caches and assigns `snapshot.aiAdvice`.

3. **`src/majiang/ui/api-server.ts`**:
   - In `POST /games`, parse `body.aiProfile` via `parseAiProfile` (wrapping errors as `SessionActionError` → 400) and validate `body.enableAiAssist === undefined || typeof body.enableAiAssist === 'boolean'` (otherwise 400). Pass both into `GameSession.create(...)`.

- [ ] **Step 4: Run integration test & existing unit/integration suite**

Run: `npx mocha -r ts-node/register tests/majiang/integration/api-ai-assist.test.ts && npx mocha -r ts-node/register tests/majiang/api-game.test.ts`
Expected: PASS (all new and existing API tests green).

---

### Task 4: Web 大厅配置条与前后端桥接透传

**Files:**
- Modify: `docs/majiang/web-ui-prototype/index.html:41-105`
- Modify: `docs/majiang/web-ui-prototype/styles.css`
- Modify: `docs/majiang/web-ui-prototype/ui-copy.js`
- Modify: `docs/majiang/web-ui-prototype/view-model-adapter.js:95-155`
- Modify: `docs/majiang/web-ui-prototype/api-bridge.js:36-92`
- Modify: `docs/majiang/web-ui-prototype/app.js` (lobby state binding, `createGame`, `restart`)

**Interfaces:**
- Consumes: `POST /games` (`aiProfile`, `enableAiAssist`, `turnTimeoutMs`), `POST /games/:id/actions` (`ai_assist`), `TableSnapshot.{aiProfile, aiAssistEnabled, aiAdvice}`
- Produces:
  - `lobby` state fields: `aiProfile: 'p1_enhanced' | 'p1_ev' | 'legacy'`, `enableAiAssist: true`, `noTimeout: true`
  - Normalized `viewModel` fields: `aiProfile`, `aiAssistEnabled`, `aiAdvice`
  - `apiActionHandler` handles `actionId === 'ai_assist'` with `{ enabled: boolean }`

- [ ] **Step 1: Add lobby config bar markup & copy**

In `docs/majiang/web-ui-prototype/index.html` inside `#lobbyPage` (between rule chips and `#startGameBtn`), add `#lobbyAiConfig`:
- Segmented buttons `[data-ai-profile="p1_enhanced"]` (default `aria-pressed="true"`), `[data-ai-profile="p1_ev"]`, `[data-ai-profile="legacy"]` + hint text 「同时作为你的军师与对手策略」.
- Checkboxes `#lobbyAiAssistToggle` (default checked:「AI 辅助指引」) and `#lobbyNoTimeoutToggle` (default checked:「不限时思考」).

In `docs/majiang/web-ui-prototype/ui-copy.js`, add `aiAssist` copy dictionary (profile labels, stance badges `进攻`/`谨慎`/`防守`, risk labels `安全`/`中`/`高危`, button texts `看理由`/`收起理由`/`辅助：开`/`开启 AI 辅助`).

- [ ] **Step 2: Wire `view-model-adapter.js` & `api-bridge.js`**

- In `view-model-adapter.js`:
  - `createTableViewModelFromSnapshot`: pass through `aiProfile: source.aiProfile || 'legacy'`, `aiAssistEnabled: Boolean(source.aiAssistEnabled)`, `aiAdvice: source.aiAdvice && typeof source.aiAdvice === 'object' ? source.aiAdvice : null`.
  - `createDefaultLobbyState`: add `aiProfile: 'p1_enhanced'`, `enableAiAssist: true`, `noTimeout: true`.
- In `api-bridge.js`:
  - `apiGameCreationHandler`: include `aiProfile: (ctx.lobby && ctx.lobby.aiProfile) || 'p1_enhanced'`, `enableAiAssist: Boolean(ctx.lobby && ctx.lobby.enableAiAssist)`. If URL does **not** specify `?turnTimeoutMs=` and `ctx.lobby && ctx.lobby.noTimeout`, set `body.turnTimeoutMs = 0`.
  - `apiActionHandler`: handle `actionId === 'ai_assist'` validating `typeof payload.enabled === 'boolean'` and setting `body.enabled = payload.enabled`.

- [ ] **Step 3: Bind lobby events & preserve settings on "再来一局" in `app.js` and style `#lobbyAiConfig` in `styles.css`**

- Wire click/change listeners in `app.js` for `[data-ai-profile]`, `#lobbyAiAssistToggle`, `#lobbyNoTimeoutToggle` updating `appState.lobby`.
- Ensure `restartBtn` re-invokes `createGame` with current `appState.lobby` (preserving `aiProfile`, `enableAiAssist`, `noTimeout`).
- Style `.lobby-ai-config`, `.ai-profile-segment`, `.lobby-ai-switches` in `styles.css` matching existing emerald/gold commercial lobby tokens, responsive for mobile 390px.

- [ ] **Step 4: Quick smoke verification**

Run: `npm run majiang:web:e2e`
Expected: Existing smoke E2E passes without regression on lobby creation & layout.

---

### Task 5: Web 牌桌轻量标牌、单行军师条与原位折叠 Top-3 理由卡

**Files:**
- Modify: `docs/majiang/web-ui-prototype/index.html:291-325`
- Modify: `docs/majiang/web-ui-prototype/styles.css`
- Modify: `docs/majiang/web-ui-prototype/app.js` (`renderHand`, `renderActionBar`, `renderChiCombinations`, `renderAiAdvice`, `toggleAiAssist`, `Esc` keydown handler)

**Interfaces:**
- Consumes: `model.aiProfile`, `model.aiAssistEnabled`, `model.aiAdvice`, `model.autoHost`, `model.phase`
- Produces:
  - DOM anchors: `#enableAiAssistBtn`, `#aiAdviceBar`, `#aiAdviceStance`, `#aiAdviceSummary`, `#toggleAiAdviceDetailBtn`, `#disableAiAssistBtn`, `#aiAdviceDetail`, `#aiAdviceDetailMeta`, `#aiAdviceExtraNote`, `#aiAdviceCandidates`
  - CSS classes: `.tile--ai-recommended`, `.tile-ai-mark`, `.action-ai-badge`, `.chi-choice--ai-recommended`

- [ ] **Step 1: Add table DOM anchors in `index.html`**

Inside `.hand-panel`:
- In `.hand-head`, append `<button id="enableAiAssistBtn" type="button" class="ghost-inline-btn ai-assist-restore hidden">开启 AI 辅助</button>`.
- Directly above `#tingBar`, add:
  - `#aiAdviceDetail` (`.ai-advice-detail hidden`, `role="region"`, `aria-label="AI 辅助理由详情"`) containing header (`#aiAdviceDetailMeta`), optional note (`#aiAdviceExtraNote`), and candidate list (`#aiAdviceCandidates`).
  - `#aiAdviceBar` (`.ai-advice-bar hidden`, `role="status"`, `aria-live="polite"`) containing `#aiAdviceStance`, `#aiAdviceSummary`, `#toggleAiAdviceDetailBtn` (`aria-expanded="false"`), and `#disableAiAssistBtn`.

- [ ] **Step 2: Implement rendering & interaction in `app.js`**

- Track `appState.aiAdviceExpanded = false` (auto-reset to `false` when `gameId` changes or `aiAssistEnabled` turns off).
- **`renderHand`**: when `model.aiAssistEnabled && !model.autoHost && model.aiAdvice && model.aiAdvice.recommendedAction === 'discard' && model.aiAdvice.recommendedTileIndex === idx`, add class `tile--ai-recommended`, append `<span class="tile-ai-mark" aria-hidden="true">荐</span>` (positioned top-left so `.tile-ting-mark` top-right never overlaps), and append `，AI 推荐` to `aria-label`.
- **`renderActionBar` & `renderChiCombinations`**: when `model.aiAdvice` recommends `'hu'|'gang'|'peng'|'chi'|'pass'`, append `<span class="action-ai-badge" aria-hidden="true">荐</span>` on the matching `.action-btn` without changing button ordering or turning `pass` into a primary button; if `recommendedAction === 'chi'` and `recommendedChiIndex !== null`, add `.chi-choice--ai-recommended` to the matching chi combo button.
- **`renderAiAdvice(model)`**:
  - If `model.phase === 'ended' || model.autoHost`: hide `#aiAdviceBar`, `#aiAdviceDetail`, `#enableAiAssistBtn`.
  - If `!model.aiAssistEnabled`: hide `#aiAdviceBar` and `#aiAdviceDetail`, show `#enableAiAssistBtn`.
  - If `model.aiAssistEnabled && model.aiAdvice`: hide `#enableAiAssistBtn`, show `#aiAdviceBar`, fill stance badge + summary, render `#aiAdviceDetail` candidate rows (showing label, shanten text, ukeire, risk pill, optional `evScore`, tags, reason). Clicking a `discard` candidate row sets `appState.selectedTileIndex = candidate.tileIndex` and re-renders hand highlight **without** calling `submitAction('discard')`.
- **`toggleAiAssist(enabled)`**: submit `{ actionId: 'ai_assist', payload: { enabled } }` via existing action submission pipeline (guarding `appState.submitting`).
- **Keyboard `Esc` chain**: in existing `keydown` handler, if `#aiAdviceDetail` is open, close it first (`appState.aiAdviceExpanded = false`) and return before closing outer panels.

- [ ] **Step 3: Style components for Desktop 1440×900 & Mobile 390×844 in `styles.css`**

- `.tile-ai-mark` anchored top-left (`left: 2px; top: 2px;`), distinct amber/gold pill; `.tile-ting-mark` remains top-right.
- `.ai-advice-bar` compact single row (`min-height: 32px; max-height: 38px;`), stance pills (`--attack` emerald, `--cautious` amber, `--defense` crimson).
- `.ai-advice-detail` compact elevated card above `#aiAdviceBar` (`max-height: 220px; overflow-y: auto;`), responsive mobile styles at `@media (max-width: 760px)`.

- [ ] **Step 4: Manual local server check (smoke)**

Start `npm run majiang:api-server` in background or test script and verify no console errors in browser.

---

### Task 6: Playwright E2E 测试、全量门禁与人工视觉验收准备

**Files:**
- Modify / Create: Web E2E spec covering AI assist scenarios (`scripts/test/majiang-web-e2e.js` or dedicated test script invoked by it)

**Interfaces:**
- Verifies all 3 new PF items: `PF-LOB-14`, `PF-TBL-28`, `PF-API-09`.

- [ ] **Step 1: Add Playwright E2E assertions for AI assist flow**

Add E2E scenarios verifying:
1. Lobby displays `#lobbyAiConfig` with `p1_enhanced` selected, `#lobbyAiAssistToggle` checked, `#lobbyNoTimeoutToggle` checked; starting `ting-discard-ready` yields `#turnTimer` hidden, `#aiAdviceBar` visible, and hand tile showing both `.tile-ai-mark` and `.tile-ting-mark`.
2. Clicking `#toggleAiAdviceDetailBtn` reveals `#aiAdviceDetail` with ≤3 unique-tile candidates; clicking a non-selected candidate updates `aria-pressed="true"` on that hand tile without decreasing hand count (does not auto-discard); pressing `Escape` closes `#aiAdviceDetail`.
3. `chi-multi-ready` / `peng-ready` fixtures show `.action-ai-badge` on the recommended action button and never turn `pass` into a primary seal.
4. Clicking `#disableAiAssistBtn` hides `#aiAdviceBar` and `.tile-ai-mark` and reveals `#enableAiAssistBtn`; clicking `#enableAiAssistBtn` restores `#aiAdviceBar`.

- [ ] **Step 2: Run full verification suite**

Run in order:
1. `npm run test:unit`
2. `npm run test:integration`
3. `npm run test:gate`
4. `npm run majiang:web:e2e`

Expected: All unit, integration, gate, and Playwright E2E checks exit 0.

- [ ] **Step 3: Capture Desktop (1440×900) & Mobile (390×844) screenshots for human acceptance**

Capture screenshots of:
- Lobby with `#lobbyAiConfig`
- Table default state (`#aiAdviceBar` + hand 「荐」/「听」 marks)
- Table expanded state (`#aiAdviceDetail` Top-3 comparison)
- Response window (`peng`/`chi`/`pass` 「荐」 badge)
Present screenshots to user for manual acceptance before flipping `PF-LOB-14` / `PF-TBL-28` / `PF-API-09` from `📋 规划` to `✅` and before any git commit/push.
