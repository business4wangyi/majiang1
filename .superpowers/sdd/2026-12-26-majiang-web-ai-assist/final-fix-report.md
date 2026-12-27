# Final Whole-Branch Review — Fix & Verification Report

- **Date**: 2026-12-27
- **Status**: DONE
- **Scope**: Fixed both Important findings from Final Whole-Branch Review, extended `E21` for single-chi (`chi-ready`) coverage, and re-verified `npm run majiang:web:e2e` and `npm run test:gate`.

## Fixes Applied

### 1. Important #1 — Single-chi (`combos.length === 1`) AI recommendation badge & highlight
- **File**: `docs/majiang/web-ui-prototype/app.js` (`renderChiCombinationChoices`, lines 367–375)
- **Root Cause**: When `combos.length > 0`, the action bar's `chi` seal button is hidden and replaced by `#chiCombinationChoices`. Under backend contract §4.2, single-chi responses return `recommendedAction: "chi"` with `recommendedChiIndex: null`, so checking `Number.isInteger(aiAdvice.recommendedChiIndex)` alone left single-chi buttons without `.action-ai-badge` ("荐") and `.chi-choice--ai-recommended`.
- **Change**: When `aiAdvice && aiAdvice.recommendedAction === "chi"`, use `aiAdvice.recommendedChiIndex` if `Number.isInteger(...)`; otherwise fall back to `0` when `combos.length === 1`. Backend contract §4.2 remains untouched.

### 2. Important #2 — Reset `appState.aiAdviceExpanded` when `!advice` & guard `Escape` with DOM visibility
- **File**: `docs/majiang/web-ui-prototype/app.js` (`renderAiAdvice`, lines 1419–1425; `handleKeyboardShortcut`, lines 2882–2891)
- **Change**:
  - Added `appState.aiAdviceExpanded = false;` in `renderAiAdvice`'s `if (!advice)` branch (matching the other early-hide branches).
  - Guarded `handleKeyboardShortcut`'s `Escape` branch with `appState.aiAdviceExpanded && detailEl && !detailEl.classList.contains("hidden")` (where `detailEl = document.getElementById("aiAdviceDetail")`), preventing `Escape` from swallowing keystrokes when the detail drawer is not visibly open.

### 3. E21 Single-Chi Coverage (`chi-ready`)
- **File**: `scripts/test/majiang-web-e2e.js` (`assertAiAssistFlowViaUi`, `startFixture` + step 3 response-window loop)
- **Deterministic Behavior Verified First**:
  - `chi-ready` fixes only 4万/6万 (1 chi combination) while keeping the other 11 hand tiles from random deal:
    - Under `p1_enhanced`, 20-run sampling produced `{ chi:null: 5, pass:null: 15 }` (either `'chi'` or `'pass'`, never primary on `'pass'`).
    - Under `legacy` (`ai-advisor.ts:1320-1324, 1349`), `chosenIdx = 0` unconditionally → 100% deterministic `recommendedAction: "chi"` with `recommendedChiIndex: null` and `combos.length === 1`.
- **Coverage Added**:
  - `chi-ready` with default `p1_enhanced`: verifies 1 chi choice rendered, exactly 1 visible enabled `.action-ai-badge`, `.chi-choice--ai-recommended` present whenever badge is on the chi button, and `pass` is never primary.
  - `chi-ready` with `legacy` (`chi-ready:legacy`): deterministically verifies the exact single-chi fallback path — `#chiCombinationChoices button[data-chi-combination-index="0"]` renders both `.chi-choice--ai-recommended` and `.action-ai-badge` ("荐"), with `pass` never primary.

## Verification Results

| Command | Result | Summary |
| --- | --- | --- |
| `npm run majiang:web:e2e` | PASS | `suite=smoke`, `pass=10 fail=0 defer=0 skip=0` (`E21` 1929ms, total 13882ms) |
| `npm run test:gate` | PASS | Stage1 unit `3564 passing`, Stage1 integration `145 passing`, Stage1b dual-smoke `pass=4 fail=0`, Stage2 web e2e smoke `pass=10 fail=0` (`verify_test_gate: PASS`) |

## Concerns
- None.
