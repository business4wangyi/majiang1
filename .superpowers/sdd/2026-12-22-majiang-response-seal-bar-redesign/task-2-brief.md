### Task 2: 圆形印章钮（桌面样式）

**Files:**
- Modify: `docs/majiang/web-ui-prototype/styles.css:3083-3164`（从 `.action-btn.action-seal[data-action-id="peng"],` 起，到胡规则 `box-shadow: 0 8px 18px rgba(216, 159, 64, 0.45);\n}` 止）
- Test: `tests/majiang/web-table-v3.test.ts`（Task 1 新建的 describe 内追加）

**Interfaces:**
- Consumes: Task 1 的 describe `响应动作条：圆形印章钮` 及其中的 `css` 变量
- Produces: CSS 变量 `--seal-d`（圆钮直径），Task 3 手机断点只改这个变量 + 字号；关键帧名 `seal-rise`、`hu-breathe`

保留不动：`.action-btn.action-seal { ... }` 基础矩形块（3060-3076）与 `.action-btn.action-seal::after { content: none; }`（3079-3081）——确认 / 取消 / 查看结算继续用它们。

- [ ] **Step 1: 写失败测试**

在 describe `响应动作条：圆形印章钮` 内追加：

```ts
  it('五颗响应钮为圆形且按 胡84 > 主72 > 次60 > 过48 分级', () => {
    expect(css).to.match(/border-radius:\s*50%/);
    const pass = css.match(/\.action-btn\.action-seal(?:\.action-pass|\[data-action-id=["']pass["']\])[^{]*\{[^}]+\}/);
    expect(pass, '须有过印章规则').to.exist;
    expect(pass![0]).to.match(/--seal-d:\s*48px/);
    expect(pass![0]).to.match(/margin-inline-start:\s*24px/);
    expect(pass![0]).to.not.match(/var\(--gold-1\)/);
    expect(css).to.match(/\[data-action-id=["']hu["']\]\.action-main-path[^{]*\{[^}]*--seal-d:\s*84px/);
    expect(css).to.match(/\.action-main-path:not\(\[data-action-id=["']hu["']\]\)[^{]*\{[^}]*--seal-d:\s*72px/);
    expect(css).to.match(/@keyframes\s+hu-breathe/);
    expect(css).to.match(/@keyframes\s+seal-rise/);
    expect(css).to.match(/:focus-visible/);
  });
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`
Expected: 新条 FAIL（无 `--seal-d: 48px`），其余同 Task 1 结束态

- [ ] **Step 3: 替换 `styles.css:3083-3164` 为以下整块**

```css
/* 响应印章：圆形分级 胡84 > 碰杠吃主路径72 > 次要60 > 过48；确认/取消不吃这套 */
.action-btn.action-seal:is([data-action-id="hu"], [data-action-id="peng"], [data-action-id="gang"], [data-action-id="chi"], [data-action-id="pass"]) {
  --seal-d: 60px;
  width: var(--seal-d);
  height: var(--seal-d);
  min-width: var(--seal-d);
  min-height: var(--seal-d);
  max-width: none;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  font-size: 24px;
  font-weight: 900;
  letter-spacing: 0;
  color: #fbf3dc;
  background: radial-gradient(circle at 50% 35%, #2f6b52 0%, #1a4434 58%, #0e2a20 100%);
  border: 1.5px solid rgba(244, 214, 138, 0.6);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    0 6px 12px rgba(0, 0, 0, 0.4);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
  transition: transform 120ms ease-out, filter 120ms ease-out;
  animation: seal-rise 150ms ease-out;
}

/* 「过」最小灰墨 + 左留空；不得镀金 */
.action-btn.action-seal.action-pass,
.action-btn.action-seal[data-action-id="pass"] {
  --seal-d: 48px;
  font-size: 18px;
  margin-inline-start: 24px;
  color: #d4d9e0;
  background: radial-gradient(circle at 50% 35%, rgba(70, 78, 86, 0.85), rgba(22, 26, 30, 0.85));
  border: 1px solid rgba(190, 200, 212, 0.45);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.4);
  text-shadow: none;
}

/* 碰杠吃主路径：外细内粗双金边 + 淡金光晕 */
.action-btn.action-seal.action-main-path:not([data-action-id="hu"]):not([data-action-id="pass"]):not(.action-pass),
.action-btn.action-seal.action-primary:not([data-action-id="hu"]):not([data-action-id="pass"]):not(.action-pass) {
  --seal-d: 72px;
  font-size: 30px;
  color: #fff4d6;
  background: radial-gradient(circle at 50% 35%, #378062 0%, #1d4d3b 58%, #0f2e23 100%);
  border: 1px solid rgba(255, 226, 150, 0.9);
  box-shadow:
    inset 0 0 0 3px rgba(214, 170, 80, 0.85),
    inset 0 1px 0 rgba(255, 255, 255, 0.16),
    0 0 16px rgba(255, 200, 90, 0.35),
    0 8px 16px rgba(0, 0, 0, 0.42);
}

/* 防御：即便误加 main-path，过也不镀金、不放大 */
.action-btn.action-seal.action-pass.action-main-path,
.action-btn.action-seal.action-pass.action-primary,
.action-btn.action-seal[data-action-id="pass"].action-main-path,
.action-btn.action-seal[data-action-id="pass"].action-primary {
  --seal-d: 48px;
  font-size: 18px;
  color: #d4d9e0;
  background: radial-gradient(circle at 50% 35%, rgba(70, 78, 86, 0.85), rgba(22, 26, 30, 0.85));
  border: 1px solid rgba(190, 200, 212, 0.45);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.4);
}

/* 胡最大：纯金 + 呼吸暖光 */
.action-btn.action-seal[data-action-id="hu"].action-main-path,
.action-btn.action-seal[data-action-id="hu"].action-primary,
.action-btn[data-action-id="hu"].action-main-path,
.action-btn[data-action-id="hu"].action-primary {
  --seal-d: 84px;
  font-size: 34px;
  color: #2a1708;
  background: linear-gradient(180deg, var(--gold-1), var(--gold-2));
  border: 1.5px solid var(--gold-1);
  text-shadow: 0 1px 0 rgba(255, 245, 210, 0.55);
  box-shadow:
    0 0 0 3px rgba(255, 214, 120, 0.35),
    0 0 18px rgba(255, 180, 60, 0.45),
    0 8px 16px rgba(0, 0, 0, 0.4);
  animation: seal-rise 150ms ease-out, hu-breathe 2.4s ease-in-out 150ms infinite;
}

.action-btn.action-seal:is([data-action-id="hu"], [data-action-id="peng"], [data-action-id="gang"], [data-action-id="chi"], [data-action-id="pass"]):hover:not(.action-disabled) {
  transform: scale(1.06);
  filter: brightness(1.12);
}

.action-btn.action-seal:is([data-action-id="hu"], [data-action-id="peng"], [data-action-id="gang"], [data-action-id="chi"], [data-action-id="pass"]):active:not(.action-disabled) {
  transform: scale(0.94);
  box-shadow: inset 0 3px 8px rgba(0, 0, 0, 0.5);
}

.action-btn.action-seal:is([data-action-id="hu"], [data-action-id="peng"], [data-action-id="gang"], [data-action-id="chi"], [data-action-id="pass"]):focus-visible {
  outline: 3px solid var(--gold-1);
  outline-offset: 3px;
}

@keyframes seal-rise {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@keyframes hu-breathe {
  0%,
  100% {
    box-shadow:
      0 0 0 3px rgba(255, 214, 120, 0.35),
      0 0 18px rgba(255, 180, 60, 0.45),
      0 8px 16px rgba(0, 0, 0, 0.4);
  }
  50% {
    box-shadow:
      0 0 0 4px rgba(255, 214, 120, 0.5),
      0 0 32px rgba(255, 180, 60, 0.75),
      0 8px 16px rgba(0, 0, 0, 0.4);
  }
}
```

特异性说明（给实现者自查，不写进 CSS）：`.action-btn.action-seal:is([...])` = (0,3,0)，压过全局 `.action-main-path`（0,1,0）的 176px 矩形大钮；主路径 / 过防御 / 胡规则都是 (0,4,0)，按书写顺序后者生效，所以**顺序不能调**。

- [ ] **Step 4: 跑测试确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`
Expected: 28 passing, 1 failing（仅既有副露高度条）。特别确认旧合同「过钮印章样式合同」仍通过。

- [ ] **Step 5: 本地肉眼看一眼**

Run: `npm run majiang:web:static`，浏览器开 `http://localhost:8080/index.html?acceptance=1`，进入局内桌。
Expected: 胡金色圆钮最大且呼吸；杠 / 碰为绿色圆钮（碰在无胡时为 72px 主路径）；过最小灰色、左侧有空隙；确认 / 取消仍是矩形（出牌回合可见）。

- [ ] **Step 6: 提交（仅当用户明确要求）**

```bash
git add tests/majiang/web-table-v3.test.ts docs/majiang/web-ui-prototype/styles.css
git commit -m "feat(麻将UI): 响应动作条改为分级圆形印章钮"
```

---

