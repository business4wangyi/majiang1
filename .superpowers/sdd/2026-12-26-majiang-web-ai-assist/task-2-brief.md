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

