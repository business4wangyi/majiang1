### Task 1: 去掉「可」徽章

**Files:**
- Modify: `docs/majiang/web-ui-prototype/app.js:261-286`
- Modify: `docs/majiang/web-ui-prototype/index.html:245`
- Modify: `docs/majiang/web-ui-prototype/styles.css:2220-2235`
- Test: `tests/majiang/web-table-v3.test.ts`（文件末尾追加）

**Interfaces:**
- Consumes: 无
- Produces: `renderSeatActionSignal(node, seat, model)` 签名不变（调用点 `app.js:865` 不改），行为变为「清空 + 恒隐藏」。新 describe 名 `响应动作条：圆形印章钮`，Task 2 往里追加 `it`。

- [ ] **Step 1: 写失败测试**

在 `tests/majiang/web-table-v3.test.ts` 文件末尾追加：

```ts
describe('响应动作条：圆形印章钮', () => {
  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
  const html = fs.readFileSync(path.join(protoRoot, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(protoRoot, 'styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');

  it('renderSeatActionSignal 不再渲染「可」徽章，信号节点恒隐藏', () => {
    const fn = js.match(/function renderSeatActionSignal[\s\S]*?\n\}/);
    expect(fn, '须保留 renderSeatActionSignal').to.exist;
    expect(fn![0]).to.not.match(/seat-win-badge/);
    expect(fn![0]).to.match(/classList\.add\(["']hidden["']\)/);
    expect(js).to.not.match(/getResponseActionLabel/);
    expect(html).to.not.match(/seat-win-badge/);
    expect(css).to.not.match(/\.seat-win-badge/);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`
Expected: 27 passing, 2 failing（新增的徽章条 + 既有副露高度条）

- [ ] **Step 3: 改 `app.js`**

把 `app.js:261-286`（`getResponseActionLabel` 整个函数 + `renderSeatActionSignal` 整个函数）替换为：

```js
function renderSeatActionSignal(node) {
  if (!node) return;
  node.innerHTML = "";
  node.classList.remove("is-source-action", "is-self-response");
  node.classList.add("hidden");
}
```

调用点 `renderSeatActionSignal(latestActionNode, seat, model);` 保持原样（多余实参无害）。

- [ ] **Step 4: 改 `index.html:245`**

```html
            <div class="seat-latest-action is-self-response"><span class="seat-win-badge">可胡</span></div>
```

替换为：

```html
            <div class="seat-latest-action hidden"></div>
```

- [ ] **Step 5: 删 `styles.css` 中 `.seat-win-badge { ... }` 整块（约 2220-2235 行，到 `box-shadow: 0 0 12px rgba(255, 186, 74, 0.22);\n}` 为止）**

- [ ] **Step 6: 跑测试确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`
Expected: 27 passing, 1 failing（仅既有副露高度条）

- [ ] **Step 7: 提交（仅当用户明确要求）**

```bash
git add tests/majiang/web-table-v3.test.ts docs/majiang/web-ui-prototype/app.js docs/majiang/web-ui-prototype/index.html docs/majiang/web-ui-prototype/styles.css
git commit -m "fix(麻将UI): 响应窗去掉「可」徽章噪音"
```

---

