### Task 4: UI 听口条 + 托管按钮，删除旧勾选框与「已听牌」角标

**Files:**
- Modify: `docs/majiang/web-ui-prototype/index.html:300-314`
- Modify: `docs/majiang/web-ui-prototype/view-model-adapter.js:121-122`
- Modify: `docs/majiang/web-ui-prototype/app.js:1065-1122`（`renderAutoHostToggle` / `bindAutoHostToggle` / `submitAutoHost`）、`:1740`（`rerender`）、`:2045`（`bindEvents`）
- Modify: `docs/majiang/web-ui-prototype/styles.css:2609-2644`
- Test: `tests/majiang/web-table-v3.test.ts:350-383`

**Interfaces:**
- Consumes: 快照 `tingWaits` / `canEnableAutoHost` / `autoHost`（Task 3）
- Produces（Task 5 复用）：`app.js` 中 `function appendTingWaits(container, waits)` —— 往 `container` 追加 `<span class="ting-wait">6筒 剩4</span>`，项间插入文本 ` · `，`remaining === 0` 加 `is-exhausted`；全部用 `textContent`，不拼 HTML。

- [ ] **Step 1: 写失败测试**

`tests/majiang/web-table-v3.test.ts` 中把整个 `describe('自动托管 Web 开关贴槽', …)` 替换为：

```ts
describe('听口条与托管入口', () => {
  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
  const html = fs.readFileSync(path.join(protoRoot, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(protoRoot, 'styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');
  const adapter = fs.readFileSync(path.join(protoRoot, 'view-model-adapter.js'), 'utf8');

  it('删除旧勾选框与已听牌角标；听口条末尾为托管按钮', () => {
    expect(html).to.not.match(/id="autoHostToggle"/);
    expect(html).to.not.match(/id="tingBadge"/);
    expect(html).to.match(/id="tingBar"[\s\S]*?id="tingWaits"[\s\S]*?id="autoHostBtn"/);
    expect(html).to.not.match(/立直/);
  });

  it('适配层透传听口字段；app.js 只读快照，不自算听口', () => {
    expect(adapter).to.match(/tingWaits/);
    expect(js).to.match(/model\.tingWaits/);
    expect(js).to.match(/托管中 · 取消/);
    expect(js).to.match(/剩\$\{/);
    expect(js).to.not.match(/getWaitingTiles|calculateShanten|canHu/);
  });

  it('app.js：托管中禁止手牌出牌点击', () => {
    expect(js).to.match(/canEnableAutoHost/);
    expect(js).to.match(/autoHost[\s\S]{0,200}return/);
  });

  it('app.js：开托管后服务端打到终局，须清空选牌并弹结算（否则卡死在终局桌面）', () => {
    const body = js.match(/async function submitAutoHost[\s\S]*?\n}\n/)?.[0] || '';
    expect(body, '须能截取 submitAutoHost').to.not.equal('');
    expect(body).to.match(/selectedTileIndex\s*=\s*null/);
    expect(body).to.match(/openResult[\s\S]{0,120}resultModal/);
    expect(body).to.not.match(/autoHostToggle/);
  });

  it('首次听牌提示一次：终局 / 加载中 / 托管中不提示', () => {
    const body = js.match(/function renderTingBar[\s\S]*?\n}\n/)?.[0] || '';
    expect(body, '须能截取 renderTingBar').to.not.equal('');
    expect(body).to.match(/已听牌，可点托管自动胡牌/);
    expect(body).to.match(/lastTingHint/);
    expect(body).to.match(/ended/);
    expect(body).to.match(/table_loading/);
  });

  it('样式：剩 0 灰显、托管态换色；旧角标样式已删', () => {
    expect(css).to.match(/\.ting-wait\.is-exhausted/);
    expect(css).to.match(/\.ting-bar\.is-hosting/);
    expect(css).to.not.match(/\.ting-badge/);
    expect(css).to.not.match(/\.auto-host-toggle/);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`
Expected: FAIL（仍有 `autoHostToggle`、无 `tingBar`）

- [ ] **Step 3: `index.html`**

`hand-head` 中删除整个 `<label class="auto-host-toggle" …>…</label>` 与 `<span id="tingBadge" …>已听牌</span>`，结果为：

```html
          <div class="hand-head">
            <span>你的手牌</span>
            <span id="actionReason" class="action-reason"></span>
          </div>
          <div id="tingBar" class="ting-bar hidden">
            <span id="tingWaits" class="ting-bar__waits" role="status" aria-live="polite"></span>
            <button id="autoHostBtn" type="button" class="ting-bar__host">托管</button>
          </div>
```

- [ ] **Step 4: `view-model-adapter.js`**

`canEnableAutoHost: Boolean(source.canEnableAutoHost),` 下方加：

```js
      tingWaits: Array.isArray(source.tingWaits) ? source.tingWaits : [],
      discardTingHints: Array.isArray(source.discardTingHints) ? source.discardTingHints : [],
```

- [ ] **Step 5: `app.js`**

把 `renderAutoHostToggle` 与 `bindAutoHostToggle` 两个函数整体替换为：

```js
function appendTingWaits(container, waits) {
  waits.forEach((w, i) => {
    if (i > 0) container.appendChild(document.createTextNode(" · "));
    const item = document.createElement("span");
    item.className = w.remaining === 0 ? "ting-wait is-exhausted" : "ting-wait";
    item.textContent = `${w.tile} 剩${w.remaining}`;
    container.appendChild(item);
  });
}

function renderTingBar(model) {
  const bar = document.getElementById("tingBar");
  const waitsEl = document.getElementById("tingWaits");
  const btn = document.getElementById("autoHostBtn");
  if (!bar || !waitsEl || !btn) return;
  const waits = model.tingWaits || [];
  const hosting = Boolean(model.autoHost);
  const hasWaits = waits.length > 0;
  // 托管中即使听口为空也要留着「取消」入口
  bar.classList.toggle("hidden", !hasWaits && !hosting);
  bar.classList.toggle("is-hosting", hosting);
  waitsEl.textContent = hasWaits ? "听 " : "";
  appendTingWaits(waitsEl, waits);
  btn.textContent = hosting ? "托管中 · 取消" : "托管";
  btn.disabled = appState.submitting || (!hosting && !model.canEnableAutoHost);
  btn.setAttribute("aria-pressed", hosting ? "true" : "false");
  // 只在「刚进入听牌」时提示一次（听口来自快照，UI 不算向听）
  const quiet = model.phase === "ended" || appState.phase === "table_loading" || hosting;
  if (hasWaits && !appState.lastTingHint && !quiet) showToast("已听牌，可点托管自动胡牌");
  appState.lastTingHint = hasWaits;
}

function bindAutoHostBtn() {
  const btn = document.getElementById("autoHostBtn");
  if (!btn || btn.dataset.bound === "1") return;
  btn.dataset.bound = "1";
  btn.addEventListener("click", () => {
    submitAutoHost(!(appState.tableSnapshot && appState.tableSnapshot.autoHost));
  });
}
```

`submitAutoHost` 失败分支删除下面三行（按钮由快照重渲染，无需手动回滚）：

```js
      // 恢复 checkbox
      const el = document.getElementById("autoHostToggle");
      if (el) el.checked = Boolean(appState.tableSnapshot && appState.tableSnapshot.autoHost);
```

`rerender()` 中 `renderAutoHostToggle(model);` 改为 `renderTingBar(model);`；`bindEvents()` 中 `bindAutoHostToggle();` 改为 `bindAutoHostBtn();`。

- [ ] **Step 6: `styles.css`**

删除 `.auto-host-toggle {` 到 `.ting-badge.hidden { display: none; }`（含 `@keyframes ting-hint-pulse` 与其 `prefers-reduced-motion` 块）整段，原位置替换为：

```css
.ting-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  width: fit-content;
  margin: 0 auto 6px;
  padding: 3px 4px 3px 14px;
  border-radius: 999px;
  font-size: 0.9rem;
  color: #ffe6b0;
  background: rgba(20, 14, 6, 0.62);
  box-shadow: 0 0 0 1px rgba(232, 180, 76, 0.55);
}
.ting-bar.hidden { display: none; }
.ting-wait.is-exhausted {
  opacity: 0.4;
  text-decoration: line-through;
}
.ting-bar__host {
  padding: 3px 14px;
  border: none;
  border-radius: 999px;
  font-weight: 700;
  color: #1d1408;
  background: linear-gradient(180deg, #ffd978, #e8b44c);
  cursor: pointer;
}
.ting-bar__host:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.ting-bar.is-hosting {
  background: rgba(30, 72, 112, 0.78);
  box-shadow: 0 0 0 1px rgba(120, 190, 255, 0.8);
}
.ting-bar.is-hosting .ting-bar__host {
  color: #eaf4ff;
  background: rgba(120, 190, 255, 0.28);
  box-shadow: 0 0 0 1px rgba(120, 190, 255, 0.8);
}
```

- [ ] **Step 7: 跑测试确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts tests/majiang/auto-host.test.ts`
Expected: 全部 PASS

- [ ] **Step 8: Commit（须用户授权）**

```bash
git add docs/majiang/web-ui-prototype/index.html docs/majiang/web-ui-prototype/view-model-adapter.js docs/majiang/web-ui-prototype/app.js docs/majiang/web-ui-prototype/styles.css tests/majiang/web-table-v3.test.ts
git commit -m "feat(majiang-ui): 手牌上方听口条与托管按钮，移除托管勾选框与已听牌角标"
git push
```

---

