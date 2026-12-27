# Task 5 Implementation & Verification Report

## Scope
Web 牌桌轻量标牌、单行军师条与原位折叠 Top-3 理由卡（`docs/majiang/web-ui-prototype/{index.html,styles.css,app.js}`）。

## Files Modified
- `docs/majiang/web-ui-prototype/index.html`
- `docs/majiang/web-ui-prototype/styles.css`
- `docs/majiang/web-ui-prototype/app.js`

## Summary of Changes

### 1. `docs/majiang/web-ui-prototype/index.html`
- In `.hand-panel > .hand-head`: appended `#enableAiAssistBtn` (`.ghost-inline-btn.ai-assist-restore.hidden`, `开启 AI 辅助`).
- Directly above `#tingBar`:
  - Added `#aiAdviceDetail` (`.ai-advice-detail.hidden`, `role="region"`, `aria-label="AI 辅助理由详情"`) containing `#aiAdviceDetailMeta`, `#aiAdviceExtraNote`, and `#aiAdviceCandidates`.
  - Added `#aiAdviceBar` (`.ai-advice-bar.hidden`, `role="status"`, `aria-live="polite"`) containing `#aiAdviceStance`, `#aiAdviceSummary`, `#toggleAiAdviceDetailBtn` (`aria-expanded="false"`, `aria-controls="aiAdviceDetail"`), and `#disableAiAssistBtn`.

### 2. `docs/majiang/web-ui-prototype/app.js`
- Added `appState.aiAdviceExpanded = false` and `appState.lastAiAdviceGameId = ""` (auto-collapses on `gameId` change, `aiAssistEnabled` turn-off, `autoHost`, or `phase === 'ended'`).
- Added shared `getActiveAiAdvice(model)` helper to enforce uniform suppression when `model.phase === 'ended' || model.autoHost || !model.aiAssistEnabled`.
- Updated `renderHand(model)`: marks recommended discard tile with `.tile--ai-recommended`, appends `.tile-ai-mark` (`荐`, `aria-hidden="true"`), and appends `，AI 推荐` to `aria-label` without altering `selectedTileIndex`.
- Updated `renderActionBar(model)`:
  - Fixed fallback action label lookup so prior `.action-ai-badge` text never contaminates `labelText`.
  - Attaches `.action-ai-badge` (`荐`, `aria-hidden="true"`) and updates `aria-label` on the recommended visible enabled action (`hu|gang|peng|chi|pass`) without changing action ordering, priority, or promoting `pass` to a primary seal.
- Updated `renderChiCombinationChoices(model, lockAllActions)`: added `syncChiChoiceAiHighlight` executed on both fast-path reuse and fresh render so `.chi-choice--ai-recommended`, `.action-ai-badge`, and `aria-label` update immediately when toggling AI assist mid-response window without leaving stale badges.
- Added `renderAiAdvice(model)`, `bindAiAssistControls()`, and `toggleAiAssist(enabled)`:
  - Built `#aiAdviceDetail` metadata, extra note, and candidate rows strictly with `document.createElement` + `textContent` (zero raw `innerHTML`).
  - Clicking a selectable `discard` candidate updates `appState.selectedTileIndex = candidate.tileIndex` and re-renders hand selection without submitting `discard` and while keeping `#aiAdviceDetail` open.
  - `toggleAiAssist(enabled)` submits `{ actionId: 'ai_assist', payload: { enabled } }` with `appState.submitting` guard and syncs lobby preference via `syncLobbyFromCurrentTable()`.
- Updated `handleKeyboardShortcut` (`Escape` chain): after `closeGhostDiscardConfirm()`, closes `#aiAdviceDetail` (`appState.aiAdviceExpanded = false`) first, restores focus to `#toggleAiAdviceDetailBtn`, and returns before closing outer panels or clearing tile selection.

### 3. `docs/majiang/web-ui-prototype/styles.css`
- Verified `.hand-tiles .tile .tile-ting-mark` is anchored top-left (`top: 2px; left: 2px;`); anchored `.hand-tiles .tile .tile-ai-mark` to the opposite top-right corner (`top: 2px; right: 2px; left: auto;`), with `.tile--ghost .tile-ai-mark` shifted down so it also avoids `.tile--ghost::after`.
- Added base styles for `.tile--ai-recommended`, `.ai-assist-restore`, `.ai-advice-bar` (`min-height: 32px; max-height: 38px;`), stance pills (`--attack`, `--cautious`, `--defense`), `.ai-advice-detail` (`max-height: 220px; overflow-y: auto;`), candidate rows/metrics/risk pills, `.action-ai-badge`, and `.chi-combination-btn.chi-choice--ai-recommended`.
- Added responsive `@media (max-width: 760px)` overrides AFTER base rules (including compact 8px corner marks on 30px-wide mobile tiles so `.tile-ting-mark` and `.tile-ai-mark` never overlap on 390×844).

## Verification Commands & Verbatim Output

### 1. Syntax check (`node --check docs/majiang/web-ui-prototype/app.js`)
Exit code: `0`

### 2. Live Playwright check against `majiang-api-server.ts` (`1440×900` & `390×844`)
Verified across `ting-discard-ready`, `chi-multi-ready`, and `peng-ready`:
- Zero console errors and zero page errors on both viewports.
- Caught and fixed a 4px mobile corner badge overlap on 390×844 (30px hand tile) before re-verifying; final pixel rects confirm zero overlap on both viewports (`1440×900`: ting `1050..1072` vs ai `1091..1112`; `390×844`: ting `310..322` vs ai `326..338`).
- Verified `#aiAdviceDetail` expand, candidate click select-only (hand count stays 14, detail stays open), `Escape` closes detail first while keeping tile selection, `#disableAiAssistBtn` / `#enableAiAssistBtn` toggle, `#autoHostBtn` suppression, `.chi-choice--ai-recommended` fast-path sync on toggle, and `pass` never becoming primary even when AI recommends `pass`.

```json
{
  "ok": true,
  "desktop": {
    "viewport": "1440x900",
    "tingCheck": {
      "barHeight": 33,
      "stance": "进攻",
      "summary": "建议打出 东风 · 打出即听，有效听口 7 张",
      "enableHidden": true,
      "aiMarkCount": 1,
      "tingMarkCount": 2,
      "handCount": 14,
      "overlapChecks": [
        {
          "handIndex": "13",
          "tr": { "l": 1050, "r": 1072 },
          "ar": { "l": 1091, "r": 1112 },
          "overlaps": false
        }
      ]
    },
    "chiCheck": {
      "summary": "建议吃（三万·四万·五万） · 向听降至 2 步，有效进张 23 张",
      "chiRecCount": 1,
      "actionBadgeCount": 1,
      "passHasPrimary": false
    },
    "pengCheck": {
      "summary": "建议碰 东风 · 向听降至 1 步，有效进张 42 张",
      "badgedActions": [
        { "id": "peng", "ariaLabel": "碰，AI 推荐" }
      ],
      "passHasPrimary": false,
      "candidateCount": 2
    },
    "errors": 0
  },
  "mobile": {
    "viewport": "390x844",
    "tingCheck": {
      "barHeight": 32,
      "stance": "进攻",
      "summary": "建议打出 东风 · 打出即听，有效听口 6 张",
      "enableHidden": true,
      "aiMarkCount": 1,
      "tingMarkCount": 2,
      "handCount": 14,
      "overlapChecks": [
        {
          "handIndex": "13",
          "tr": { "l": 310, "r": 322 },
          "ar": { "l": 326, "r": 338 },
          "overlaps": false
        }
      ]
    },
    "chiCheck": {
      "summary": "建议吃（三万·四万·五万） · 向听降至 3 步，有效进张 63 张",
      "chiRecCount": 1,
      "actionBadgeCount": 1,
      "passHasPrimary": false
    },
    "pengCheck": {
      "summary": "建议过牌 · 碰后向听数并未减少，反而少留安全牌，过牌更稳",
      "badgedActions": [
        { "id": "pass", "ariaLabel": "过，AI 推荐" }
      ],
      "passHasPrimary": false,
      "candidateCount": 2
    },
    "errors": 0
  }
}
```

### 3. Final Regression Run (`npm run majiang:web:e2e && npx mocha --require ts-node/register tests/majiang/web-table-v3.test.ts`)
```text
> majiang@1.0.0 majiang:web:e2e
> MAJIANG_E2E_SUITE=smoke node scripts/test/majiang-web-e2e.js

majiang-web-e2e ok: {"suite":"smoke","summary":{"pass":9,"fail":0,"defer":0,"skip":0},"timingsMs":{"E01":1712,"E02":2650,"E03":1146,"E04":2212,"E05":0,"E06":768,"E07":1003,"E08":767,"E19":1379,"total":11638}}

  46 passing (27ms)
```
