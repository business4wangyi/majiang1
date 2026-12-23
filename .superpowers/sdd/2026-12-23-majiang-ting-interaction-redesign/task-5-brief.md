### Task 5: 出牌听角标 + 「打出后 听 …」浮层

**Files:**
- Modify: `docs/majiang/web-ui-prototype/index.html`（`tingBar` 之后）
- Modify: `docs/majiang/web-ui-prototype/app.js`（`renderHand`、新增 `renderDiscardTingTip`、`rerender`）
- Modify: `docs/majiang/web-ui-prototype/styles.css`（Task 4 新增样式之后）
- Test: `tests/majiang/web-table-v3.test.ts`（「听口条与托管入口」describe 内追加）

**Interfaces:**
- Consumes: 快照 `discardTingHints`（Task 3）；`appendTingWaits`（Task 4）；`appState.selectedTileIndex`（现有）

- [ ] **Step 1: 写失败测试**

在「听口条与托管入口」describe 内追加：

```ts
  it('14 张出牌态：带听角标，选中浮出「打出后 听 …」', () => {
    expect(html).to.match(/id="discardTingTip"/);
    expect(js).to.match(/discardTingHints/);
    expect(js).to.match(/tile-ting-mark/);
    expect(js).to.match(/打出后 听 /);
    const body = js.match(/function renderDiscardTingTip[\s\S]*?\n}\n/)?.[0] || '';
    expect(body, '须能截取 renderDiscardTingTip').to.match(/selectedTileIndex/);
    expect(body).to.match(/appendTingWaits/);
    expect(css).to.match(/\.tile-ting-mark/);
    expect(css).to.match(/\.discard-ting-tip/);
  });
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`
Expected: FAIL（无 `discardTingTip`）

- [ ] **Step 3: `index.html`**

在 Task 4 加的 `tingBar` 闭合 `</div>` 之后加：

```html
          <p id="discardTingTip" class="discard-ting-tip hidden" role="status" aria-live="polite"></p>
```

- [ ] **Step 4: `app.js`**

`renderHand` 中 `const huReady = …;` 下方加：

```js
  const tingHintIndexes = new Set((model.discardTingHints || []).map((h) => h.tileIndex));
```

同函数里把

```js
    applyTileVisual(btn, tile, { assetClassName: "tile-asset tile-asset--hand" });
    const ghostMark = isGhostHandTile(tile, model) ? "，鬼" : "";
    btn.setAttribute("aria-label", `手牌 ${tile}${ghostMark}${appState.selectedTileIndex === idx ? "，已选中" : ""}`);
```

替换为：

```js
    applyTileVisual(btn, tile, { assetClassName: "tile-asset tile-asset--hand" });
    const tingHint = tingHintIndexes.has(idx);
    if (tingHint) {
      btn.classList.add("tile--ting-hint");
      const mark = document.createElement("span");
      mark.className = "tile-ting-mark";
      mark.textContent = "听";
      mark.setAttribute("aria-hidden", "true");
      btn.appendChild(mark);
    }
    const ghostMark = isGhostHandTile(tile, model) ? "，鬼" : "";
    const tingMark = tingHint ? "，打出可听" : "";
    btn.setAttribute("aria-label", `手牌 ${tile}${ghostMark}${tingMark}${appState.selectedTileIndex === idx ? "，已选中" : ""}`);
```

在 `renderTingBar` 之后新增：

```js
function renderDiscardTingTip(model) {
  const tip = document.getElementById("discardTingTip");
  if (!tip) return;
  const hint = (model.discardTingHints || []).find((h) => h.tileIndex === appState.selectedTileIndex);
  tip.classList.toggle("hidden", !hint);
  tip.textContent = hint ? "打出后 听 " : "";
  if (hint) appendTingWaits(tip, hint.waits);
}
```

`rerender()` 中 `renderTingBar(model);` 下方加 `renderDiscardTingTip(model);`。

- [ ] **Step 5: `styles.css`**

在 Task 4 新增的 `.ting-bar.is-hosting .ting-bar__host { … }` 之后加（角标放左上，避开鬼牌右上「鬼」角标）：

```css
.discard-ting-tip {
  width: fit-content;
  margin: 0 auto 6px;
  padding: 2px 12px;
  border-radius: 999px;
  font-size: 0.85rem;
  color: #ffe6b0;
  background: rgba(20, 14, 6, 0.55);
}
.discard-ting-tip.hidden { display: none; }
.hand-tiles .tile .tile-ting-mark {
  position: absolute;
  top: 2px;
  left: 2px;
  padding: 0 5px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  line-height: 16px;
  color: #1d1408;
  background: linear-gradient(180deg, #ffd978, #e8b44c);
  pointer-events: none;
  z-index: 2;
}
```

- [ ] **Step 6: 跑测试确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`
Expected: 全部 PASS

- [ ] **Step 7: Commit（须用户授权）**

```bash
git add docs/majiang/web-ui-prototype/index.html docs/majiang/web-ui-prototype/app.js docs/majiang/web-ui-prototype/styles.css tests/majiang/web-table-v3.test.ts
git commit -m "feat(majiang-ui): 14 张出牌态听角标与打出后听口浮层"
git push
```

---

