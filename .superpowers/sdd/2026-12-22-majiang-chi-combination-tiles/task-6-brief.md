### Task 6: E2E 旅程改为开窗直选牌组

**Files:**
- Modify: `scripts/test/majiang-web-e2e.js`（随机局多组吃约 412–434 行；`assertChiMultiSelectViaUi` 约 583–688 行）
- Modify: `scripts/test/majiang-web-e2e-catalog.js:43-47`
- Modify: `docs/superpowers/specs/2026-11-18-majiang-web-e2e-catalog-design.md` E18 那一行
- Test: E07 smoke（`chi-ready`）、E18 full（`chi-multi-ready`）

**Interfaces:**
- Consumes: 开窗即出现 `[data-chi-combination-index]`；`window.__majiangE2e.getChiCombinations()`；一组吃时 `submit("chi")` 仍可由 Task 3 补下标 `0`（E07 现走 helper，应继续绿）
- Produces: 多组吃 E2E 不再先 `submit("chi")` 等展开；开窗后直接点组；点组前不得 POST `/actions`

- [ ] **Step 1: 改随机局多组吃分支**

把 `playToEndViaUi` 里：

```javascript
        // 多组吃：点「吃」只打开选组界面（无 POST），须在选组界面点第一组才提交
        if (actionId === 'chi') {
          const chiCombinations = await page.evaluate(() =>
            window.__majiangE2e.getChiCombinations
              ? window.__majiangE2e.getChiCombinations()
              : []
          );
          if (Array.isArray(chiCombinations) && chiCombinations.length > 1) {
            await page.evaluate(async () => {
              await window.__majiangE2e.submit('chi');
            });
            await Promise.all([
              page.waitForResponse(
                (r) => r.url().includes('/actions') && r.request().method() === 'POST',
                { timeout: 120000 }
              ),
              page.click('[data-chi-combination-index="0"]'),
            ]);
```

改成：

```javascript
        // 多组吃：开窗即见牌组，点第一组才提交；禁止先 submit(chi) 再选
        if (actionId === 'chi') {
          const chiCombinations = await page.evaluate(() =>
            window.__majiangE2e.getChiCombinations
              ? window.__majiangE2e.getChiCombinations()
              : []
          );
          if (Array.isArray(chiCombinations) && chiCombinations.length > 1) {
            await page.waitForSelector('[data-chi-combination-index="0"]', {
              timeout: 10000,
              state: 'visible',
            });
            await Promise.all([
              page.waitForResponse(
                (r) => r.url().includes('/actions') && r.request().method() === 'POST',
                { timeout: 120000 }
              ),
              page.click('[data-chi-combination-index="0"]'),
            ]);
```

- [ ] **Step 2: 重写 E18 `assertChiMultiSelectViaUi`**

把函数注释与「点吃只展开」整段换成：

```javascript
/**
 * E18：多组吃牌组直选。
 * 开窗即见 3 组实体牌（无「吃」钮、无 POST）→ 点所选组才提交 → 副露为所选组合。
 */
async function assertChiMultiSelectViaUi(base) {
  return withBrowser(async (page) => {
    await page.goto(`${base}/index.html?fixture=chi-multi-ready`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/games') &&
          r.request().method() === 'POST' &&
          r.status() === 201,
        { timeout: 60000 }
      ),
      page.click('#startGameBtn'),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      if (!api) return false;
      const ids = api.getAvailableActionIds();
      const combos = api.getChiCombinations ? api.getChiCombinations() : [];
      return (
        api.getPhase() === 'response_window' &&
        ids.includes('chi') &&
        !ids.includes('confirm') &&
        Array.isArray(combos) &&
        combos.length === 3
      );
    }, null, { timeout: 30000 });

    const combosBefore = await page.evaluate(() => window.__majiangE2e.getChiCombinations());
    if (JSON.stringify(combosBefore) !== JSON.stringify([
      ['3万', '4万', '5万'],
      ['4万', '5万', '6万'],
      ['5万', '6万', '7万'],
    ])) {
      throw new Error(`chi-multi-ready unexpected combos: ${JSON.stringify(combosBefore)}`);
    }

    await page.waitForSelector('[data-chi-combination-index="2"]', {
      timeout: 10000,
      state: 'visible',
    });

    const chiSealVisible = await page.evaluate(() => {
      const btn = document.querySelector('[data-action-id="chi"]');
      if (!btn) return false;
      const style = window.getComputedStyle(btn);
      return style.display !== 'none' && style.visibility !== 'hidden' && !btn.classList.contains('hidden-by-phase');
    });
    if (chiSealVisible) {
      throw new Error('chi multi: chi seal must stay hidden when combination tiles are shown');
    }

    const groupCount = await page.$$eval('[data-chi-combination-index]', (nodes) => nodes.length);
    if (groupCount !== 3) {
      throw new Error(`chi multi: expected 3 combination buttons, got ${groupCount}`);
    }

    const bodyText = await page.evaluate(() => document.body.innerText || '');
    if (/吃法\s*[123]/.test(bodyText)) {
      throw new Error('chi multi: must not show 吃法1/2/3 text');
    }

    let prematurePost = false;
    const onPremature = (r) => {
      if (r.url().includes('/actions') && r.request().method() === 'POST') {
        prematurePost = true;
      }
    };
    page.on('response', onPremature);
    try {
      await page.waitForTimeout(200);
      if (prematurePost) {
        throw new Error('chi multi: opening response window must not POST before combination pick');
      }
    } finally {
      page.off('response', onPremature);
    }

    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/actions') && r.request().method() === 'POST',
        { timeout: 60000 }
      ),
      page.click('[data-chi-combination-index="2"]'),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      return api && !api.isSubmitting() && api.getPhase() === 'player_turn';
    }, null, { timeout: 30000 });

    const meldGroups = await page.evaluate(() =>
      window.__majiangE2e.getSelfMeldGroups
        ? window.__majiangE2e.getSelfMeldGroups()
        : []
    );
    const hasSelected = meldGroups.some(
      (g) => Array.isArray(g) && g.join(',') === '5万,6万,7万'
    );
    if (!hasSelected) {
      throw new Error(
        `chi multi: expected east meld 5/6/7万 after pick index 2; got ${JSON.stringify(meldGroups)}`
      );
    }
    return {
      fixture: 'chi-multi-ready',
      did: 'chi',
      selectedIndex: 2,
      phase: 'player_turn',
      meld: ['5万', '6万', '7万'],
    };
  });
}
```

E07 `assertMeldFixtureViaUi(..., 'chi-ready', 'chi')` 继续 `submit('chi')`：Task 3 在仅一组时补 `chiCombinationIndex = 0`。若 E07 红，先查提交是否带了下标，不要改 core。

- [ ] **Step 3: 同步目录文案**

`scripts/test/majiang-web-e2e-catalog.js`：

```javascript
    title: '多组吃牌组直选',
```

`docs/superpowers/specs/2026-11-18-majiang-web-e2e-catalog-design.md` E18 行改为：

```markdown
| E18 | 多组吃牌组直选 | `chi-multi-ready` | 开窗即见 3 组实体牌；点所选组后副露为该组 | full |
```

人读矩阵 `.cursor/rules/91-majiang-web-e2e-matrix.mdc` 是生成投影，本计划不手改；若后续同步规则源，把 E18 标题一并改掉。

- [ ] **Step 4: 跑 smoke 与 E18**

Run:

```bash
npm run majiang:web:e2e
MAJIANG_E2E_SUITE=full node scripts/test/majiang-web-e2e.js
```

若 full 太久，至少保证 E07（smoke 内 `chi-ready`）与 E18 绿。Expected: E07 / E18 PASS。随机局若抽到多组吃，不得再因「先 submit chi」失败。

- [ ] **Step 5: Commit（仅当用户明确要求时）**

```bash
git add scripts/test/majiang-web-e2e.js scripts/test/majiang-web-e2e-catalog.js docs/superpowers/specs/2026-11-18-majiang-web-e2e-catalog-design.md
git commit -m "$(cat <<'EOF'
test: 多组吃 E2E 改为开窗直选实体牌组

EOF
)"
```

---

