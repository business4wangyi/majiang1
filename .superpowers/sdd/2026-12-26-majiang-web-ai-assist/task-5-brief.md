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

