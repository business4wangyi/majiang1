### Task 4: 全量验证 + 四态截图交人工验收

**Files:**
- 无源码改动；截图输出到 `/tmp/majiang-seal-bar/`（运行产物，不入库）

**Interfaces:**
- Consumes: Task 1–3 全部改动
- Produces: 4 张截图 + 测试结果，供人工验收

- [ ] **Step 1: 麻将单测全量**

Run: `npm run test:unit`
Expected: 失败项只有开工前就存在的（至少含「副露牌面给出确定高度」）；若出现新增失败且与 `seat-win-badge` / `action-seal` / `response-match` 相关，回到对应任务修。

- [ ] **Step 2: E2E 冒烟**

Run: `npm run majiang:web:e2e`
Expected: 全部通过。若失败，先 `git stash` 跑一次确认是否为既有失败，再决定是否属于本次。

- [ ] **Step 3: 四态截图**

新建临时脚本 `/tmp/majiang-seal-bar/shots.js`（不入库）：

```js
const path = require('path');
const { chromium } = require(path.resolve('node_modules/playwright'));

const STATES = {
  hu: { hu: true, peng: true, gang: true, pass: true },
  gang: { hu: false, peng: false, gang: true, pass: true },
  peng: { hu: false, peng: true, gang: false, pass: true },
  'pass-only': { hu: false, peng: false, gang: false, pass: true },
};

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto('http://localhost:8080/index.html?acceptance=1');
  await page.waitForFunction(() => typeof window.updateMajiangTableViewModel === 'function');
  for (const [name, avail] of Object.entries(STATES)) {
    await page.evaluate((avail) => {
      const base = window.majiangNextModelExample;
      window.updateMajiangTableViewModel({
        ...base,
        availableActions: base.availableActions.map((a) =>
          a.id in avail ? { ...a, available: avail[a.id], isPrimaryPath: a.id === 'hu' && avail.hu } : a
        ),
      });
    }, avail);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `/tmp/majiang-seal-bar/${name}.png` });
  }
  await browser.close();
})();
```

Run（另开终端先 `npm run majiang:web:static`）：`mkdir -p /tmp/majiang-seal-bar && node /tmp/majiang-seal-bar/shots.js`
Expected: 生成 `hu.png`、`gang.png`、`peng.png`、`pass-only.png`；逐张看：胡态胡最大金色；杠态杠为 72px 主路径；碰态碰为 72px 主路径；仅过态只有一颗灰色过钮；四态均无「可」字徽章，配对手牌上浮金边。

- [ ] **Step 4: 减少动效验证**

DevTools → Rendering → Emulate CSS media feature `prefers-reduced-motion: reduce`，刷新。
Expected: 胡无呼吸光、钮无入场位移（由 `styles.css` 末尾全局规则保证）。

- [ ] **Step 5: 视觉回归基线说明（不执行更新）**

`npm run majiang:web:visual` 的 `table` 帧基线 `docs/majiang/design-freeze/stage-b-v3-table/2026-11-19-table-impl-desktop-1440x900.png` **预期会差异超限**——这是本次改版的必然结果。**不要**跑 `MAJIANG_VISUAL_UPDATE=1` 更新基线，等人工验收通过后由用户决定。

- [ ] **Step 6: 交付给用户**

向用户汇报：四张截图（内嵌图片）、单测与 E2E 结果、视觉基线待更新说明，并明确「自动化通过 ≠ 视觉验收通过，请人工验收」。不得自批。
