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

