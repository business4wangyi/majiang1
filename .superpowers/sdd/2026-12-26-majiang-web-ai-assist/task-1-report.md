# Task 1 Implementation & Test Report: AI 策略档位预设模块（`ai-profiles.ts`）

## Status
DONE

## Summary of Changes

### Created Files
1. `src/majiang/strategy/heuristics/ai-profiles.ts`
   - Defined `AiProfileId` (`'p1_enhanced' | 'p1_ev' | 'legacy'`), `AI_PROFILE_IDS`, and `AiProfileConfig`.
   - Defined preset parameter tables `ENHANCED_P1_PARAMS` (enabling `callQualityGate: 1`, `waitEaseWeight: 1`, `earlyShapeTiebreak: 1`, `opponentDefenseModel: 2`, `evDiscard: 0` on top of `DEFAULT_P1_PARAMS`) and `EV_P1_PARAMS` (setting `evDiscard: 1` on top of `ENHANCED_P1_PARAMS`), plus `legacy` mapped to `'legacy'` with a shallow copy of `DEFAULT_P1_PARAMS`.
   - Implemented `getAiProfileConfig(id)` returning a defensive copy (`{ ...cfg, p1Params: { ...cfg.p1Params } }`), `parseAiProfile(raw)` validating allowed profile IDs while returning `undefined` on `undefined | null | ''` and throwing on non-string/unknown inputs, and `resolveAiProfileFromStrategy(strategy)` mapping `'p1' -> 'p1_enhanced'`, `'p2' -> 'p1_ev'`, and `'legacy' -> 'legacy'`.
2. `tests/majiang/ai-profiles.test.ts`
   - Added 5 unit tests covering `AI_PROFILE_IDS`, `p1_enhanced`, `p1_ev`, `legacy`, `parseAiProfile`, and `resolveAiProfileFromStrategy` verbatim per `task-1-brief.md`.

### Modified Files
1. `src/majiang/strategy/heuristics/index.ts`
   - Re-exported `AI_PROFILE_IDS`, `getAiProfileConfig`, `parseAiProfile`, `resolveAiProfileFromStrategy`, `AiProfileId`, and `AiProfileConfig` from `./ai-profiles`.

## TDD & Verification Evidence

### 1. Red Phase (Test written before implementation)
Command:
```bash
npx mocha -r ts-node/register tests/majiang/ai-profiles.test.ts
```
Output (Exit code: 1):
```text
 Exception during run: Error: Cannot find module '/Users/felix/Desktop/AIUse/majiang/majiang1/src/majiang/strategy/heuristics/ai-profiles' imported from /Users/felix/Desktop/AIUse/majiang/majiang1/tests/majiang/ai-profiles.test.ts
    at finalizeResolution (node:internal/modules/esm/resolve:275:11)
    at moduleResolve (node:internal/modules/esm/resolve:861:10)
    at defaultResolve (node:internal/modules/esm/resolve:985:11)
    at ModuleLoader.#cachedDefaultResolve (node:internal/modules/esm/loader:747:20)
    at ModuleLoader.resolve (node:internal/modules/esm/loader:724:38)
    at ModuleLoader.getModuleJobForImport (node:internal/modules/esm/loader:320:38)
    at ModuleJob._link (node:internal/modules/esm/module_job:182:49) {
  code: 'ERR_MODULE_NOT_FOUND',
  url: 'file:///Users/felix/Desktop/AIUse/majiang/majiang1/src/majiang/strategy/heuristics/ai-profiles'
}
```

### 2. Green Phase (After implementing `ai-profiles.ts` and `heuristics/index.ts`)
Command:
```bash
npx mocha -r ts-node/register tests/majiang/ai-profiles.test.ts
```
Output (Exit code: 0):
```text

  ai-profiles 策略档位预设
    ✔ 应包含三档预设且 p1_enhanced 启用增强 P1 参数
    ✔ p1_ev 应在增强版基础上开启 evDiscard
    ✔ legacy 应映射到旧策略且不修改 DEFAULT_P1_PARAMS
    ✔ parseAiProfile 应校验合法值、忽略空值、拒绝非法值
    ✔ resolveAiProfileFromStrategy 应回落到闭合的 AiProfileId


  5 passing (7ms)
```

### 3. Barrel Export & TypeScript Check
Command:
```bash
npx ts-node -e "import { AI_PROFILE_IDS, getAiProfileConfig, parseAiProfile, resolveAiProfileFromStrategy } from './src/majiang/strategy/heuristics'; console.log(AI_PROFILE_IDS, getAiProfileConfig('p1_enhanced').label, parseAiProfile('p1_ev'), resolveAiProfileFromStrategy('p2'));"
```
Output (Exit code: 0):
```text
[ 'p1_enhanced', 'p1_ev', 'legacy' ] 新 AI · 增强版 p1_ev p1_ev
```

Command:
```bash
npx tsc --noEmit
```
Output (Exit code: 2):
```text
src/tic-tac-toe/strategy/trainers/train-qlearning-logged.ts(49,87): error TS2554: Expected 1 arguments, but got 2.
```
Note: Zero TypeScript errors in `src/majiang/` or any newly created/modified files; the single error above is a pre-existing unrelated issue in `src/tic-tac-toe/`.

## Self-Review Checklist
- Exact exported types and function signatures match `task-1-brief.md` (`AiProfileId`, `AiProfileConfig`, `AI_PROFILE_IDS`, `getAiProfileConfig`, `parseAiProfile`, `resolveAiProfileFromStrategy`).
- `getAiProfileConfig` returns fresh shallow copies of config and `p1Params`, preventing mutation of `PROFILE_TABLE` and `DEFAULT_P1_PARAMS`.
- All 5 test cases in `tests/majiang/ai-profiles.test.ts` pass (brief Step 4 comment mentioned "4 passing" despite defining 5 `it` blocks).
- No `git commit` or `git push` was run.
