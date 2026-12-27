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
