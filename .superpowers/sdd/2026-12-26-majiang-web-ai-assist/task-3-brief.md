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

