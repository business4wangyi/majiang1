### Task 3: 动作条贴手牌 + 配对手牌高亮 + 手机断点

**Files:**
- Modify: `docs/majiang/web-ui-prototype/styles.css:2868-2880`（`.tile.tile--response-match`）
- Modify: `docs/majiang/web-ui-prototype/styles.css:2883-2900`（`.action-bar` 桌面）
- Modify: `docs/majiang/web-ui-prototype/styles.css:4376-4407`（`@media (max-width: 820px)` 内的印章尺寸）
- Test: `tests/majiang/web-table-v3.test.ts`（同一 describe 追加）

**Interfaces:**
- Consumes: Task 2 的 `--seal-d` 变量与五钮选择器
- Produces: 无（终端任务）

- [ ] **Step 1: 写失败测试**

在 describe `响应动作条：圆形印章钮` 内追加：

```ts
  it('配对手牌上浮 8px 且金边加粗；手机断点过钮不低于 44px', () => {
    const match = css.match(/\.tile\.tile--response-match\s*\{[^}]+\}/);
    expect(match, '须有配对手牌规则').to.exist;
    expect(match![0]).to.match(/translateY\(-8px\)/);
    expect(match![0]).to.match(/0 0 0 2px/);
    const mobilePass = css.match(/圆钮 ×0\.8[\s\S]*?\.action-btn\.action-seal\.action-pass[^{]*\{[^}]*--seal-d:\s*(\d+)px/);
    expect(mobilePass, '手机断点须重设过钮直径').to.exist;
    expect(Number(mobilePass![1])).to.be.at.least(44);
  });
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`
Expected: 新条 FAIL（无 `translateY(-8px)`）

- [ ] **Step 3: 替换配对手牌规则（`styles.css:2868-2880`，含上方注释）**

```css
/* 响应窗：与目标牌同名的手牌上浮 + 实色金边，一眼看到能碰杠的牌 */
.tile.tile--response-match {
  transform: translateY(-8px);
  border-color: var(--gold-1);
  box-shadow:
    0 0 0 2px var(--gold-1),
    0 0 14px rgba(255, 196, 80, 0.6),
    inset 0 -12px 14px rgba(160, 140, 100, 0.3),
    0 1px 0 #d9caa8,
    0 2px 0 #c9ba95,
    0 4px 0 #b6a57e,
    0 6px 0 #9a8964,
    0 8px 0 #6f6246,
    0 14px 14px -3px rgba(0, 0, 0, 0.48);
}
```

- [ ] **Step 4: `.action-bar` 贴手牌（`styles.css:2883-2900` 块内）**

把

```css
  padding: 6px 8px 4px;
  margin-top: -28px;
  margin-bottom: 2px;
```

改为

```css
  padding: 6px 8px 0;
  margin-top: -40px;
  margin-bottom: -6px;
```

（圆钮最高 84px，比旧 56px 高 28px；`margin-top` 多拉 12px 抵消一部分，`margin-bottom` 负值让按钮底贴近手牌上沿。`.action-seal-bar` 已是 `align-items: flex-end`，底对齐无需改。）

- [ ] **Step 5: 肉眼校准贴合度**

Run: `npm run majiang:web:static`，开 `http://localhost:8080/index.html?acceptance=1`，1440×900 视口。
Expected: 圆钮底与手牌上沿间距约 4–8px，按钮不压住上浮 8px 的配对手牌、不压住牌河。若压住，只在 `margin-bottom` −12px～0、`margin-top` −48px～−28px 区间内调，并把最终值同步改回 Step 4。

- [ ] **Step 6: 替换手机断点印章尺寸（`styles.css:4376-4407`，即 `@media (max-width: 820px)` 内从 `.action-btn.action-seal,` 起到胡规则 `font-size: 20px;\n  }` 止）**

```css
  /* 圆钮 ×0.8：胡67 主58 次48 过44（过不低于 44px 可点） */
  .action-btn.action-seal:is([data-action-id="hu"], [data-action-id="peng"], [data-action-id="gang"], [data-action-id="chi"], [data-action-id="pass"]) {
    --seal-d: 48px;
    font-size: 19px;
  }

  .action-btn.action-seal.action-pass,
  .action-btn.action-seal[data-action-id="pass"] {
    --seal-d: 44px;
    font-size: 15px;
    margin-inline-start: 18px;
  }

  .action-btn.action-seal.action-main-path:not([data-action-id="hu"]):not([data-action-id="pass"]):not(.action-pass),
  .action-btn.action-seal.action-primary:not([data-action-id="hu"]):not([data-action-id="pass"]):not(.action-pass) {
    --seal-d: 58px;
    font-size: 24px;
  }

  .action-btn.action-seal[data-action-id="hu"].action-main-path,
  .action-btn.action-seal[data-action-id="hu"].action-primary,
  .action-btn[data-action-id="hu"].action-main-path,
  .action-btn[data-action-id="hu"].action-primary {
    --seal-d: 67px;
    font-size: 27px;
  }
```

注意：该 media 块内 `.action-btn { --seal-h: 42px; ... }`、`.action-main-path, .action-primary { ... }`（4360-4374）与 `.action-secondary { ... }`（4409 起）**保留**，它们服务确认 / 取消 / 查看结算等非圆钮。

- [ ] **Step 7: 跑测试确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`
Expected: 29 passing, 1 failing（仅既有副露高度条）

- [ ] **Step 8: 手机视口肉眼看一眼**

浏览器 DevTools 切 390×844。
Expected: 五钮仍一行（或至多折两行不压手牌），过钮不小于 44px，胡仍最大。

- [ ] **Step 9: 提交（仅当用户明确要求）**

```bash
git add tests/majiang/web-table-v3.test.ts docs/majiang/web-ui-prototype/styles.css
git commit -m "feat(麻将UI): 动作条贴手牌、配对手牌高亮加强、手机端圆钮缩放"
```

---

