### Task 6: 浏览器 e2e E20「听口条与托管终局」

**Files:**
- Modify: `scripts/test/majiang-web-e2e-catalog.js`（`CASES` 末尾）
- Modify: `scripts/test/majiang-web-e2e.js`（新增断言函数 + runner 映射）
- Test: `tests/majiang/web-e2e-catalog.test.ts`

**Interfaces:**
- Consumes: DOM `#tingBar` / `#autoHostBtn` / `#handTiles .tile-ting-mark` / `.tile--ting-hint` / `#discardTingTip` / `#resultModal`（Task 4、5）；现有 `withBrowser` / `withApiServer` / `window.__majiangE2e.getPhase()` / `isSubmitting()`

- [ ] **Step 1: 改目录测试（先失败）**

`tests/majiang/web-e2e-catalog.test.ts`：标题 `'E01–E19 齐全且 id 唯一'` 改为 `'E01–E20 齐全且 id 唯一'`，`length: 19` 改为 `length: 20`；`expect(full).to.have.length(19);` 改为 `20`；在第三个 `it` 末尾加：

```ts
    expect(byId.E20.runner).to.equal('tingBarAutoHost');
    expect(byId.E20.tier).to.equal('full');
```

Run: `npx mocha -r ts-node/register tests/majiang/web-e2e-catalog.test.ts`
Expected: FAIL（只有 19 条）

- [ ] **Step 2: 目录加 E20**

`majiang-web-e2e-catalog.js` 的 `CASES` 数组 E19 之后加：

```js
  {
    id: 'E20',
    title: '听口条与托管终局',
    tier: 'full',
    runner: 'tingBarAutoHost',
    fixture: 'hu-ready',
  },
```

Run: `npx mocha -r ts-node/register tests/majiang/web-e2e-catalog.test.ts`
Expected: PASS

- [ ] **Step 3: 写 runner**

`majiang-web-e2e.js` 中 `assertTsumoReadyViaUi` 之后新增：

```js
/** E20：14 张出牌态听角标 + 浮层；13 张听口条点托管 → 终局弹结算 */
async function assertTingBarAutoHostViaUi(base) {
  const start = async (page, fixture) => {
    await page.goto(`${base}/index.html?fixture=${fixture}`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForFunction(() => window.__majiangApiBridgeInstalled === true, null, {
      timeout: 10000,
    });
    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/games') && r.request().method() === 'POST' && r.status() === 201,
        { timeout: 60000 }
      ),
      page.click('#startGameBtn'),
    ]);
  };
  return withBrowser(async (page) => {
    await start(page, 'ting-discard-ready');
    await page.waitForSelector('#handTiles .tile-ting-mark', { timeout: 30000 });
    const markCount = await page.$$eval('#handTiles .tile-ting-mark', (nodes) => nodes.length);
    // 摸到的牌可能已被预选，再点会直接打出；选一张非摸牌的听角标牌
    await page.click('#handTiles .tile--ting-hint:not(.tile--drawn)');
    await page.waitForSelector('#discardTingTip:not(.hidden)', { timeout: 10000 });
    const tip = ((await page.textContent('#discardTingTip')) || '').trim();
    if (!tip.startsWith('打出后 听')) throw new Error(`E20 discardTingTip unexpected: ${tip}`);

    await start(page, 'hu-ready');
    await page.waitForSelector('#tingBar:not(.hidden) #autoHostBtn:not([disabled])', {
      timeout: 30000,
    });
    const barText = ((await page.textContent('#tingWaits')) || '').trim();
    if (!/^听 .+ 剩\d/.test(barText)) throw new Error(`E20 tingWaits unexpected: ${barText}`);
    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/actions') && r.request().method() === 'POST',
        { timeout: 60000 }
      ),
      page.click('#autoHostBtn'),
    ]);
    await page.waitForFunction(() => {
      const api = window.__majiangE2e;
      return api && !api.isSubmitting() && api.getPhase() === 'ended';
    }, null, { timeout: 30000 });
    await page.waitForSelector('#resultModal:not(.hidden)', { timeout: 10000 });
    return { markCount, tip, barText, ended: true };
  });
}
```

runner 映射对象中 `replayAndRecent: …` 之后加：

```js
    tingBarAutoHost: () => withApiServer((base) => assertTingBarAutoHostViaUi(base)),
```

- [ ] **Step 4: 跑浏览器 e2e**

Run: `npm run majiang:web:e2e:full`
Expected: E20 PASS，E01–E19 结果与改动前一致（E17 仍 defer）

- [ ] **Step 5: Commit（须用户授权）**

```bash
git add scripts/test/majiang-web-e2e-catalog.js scripts/test/majiang-web-e2e.js tests/majiang/web-e2e-catalog.test.ts
git commit -m "test(majiang): 新增 E20 听口条、出牌听角标与托管终局弹结算浏览器用例"
git push
```

---

