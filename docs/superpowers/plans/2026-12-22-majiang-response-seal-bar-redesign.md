# 响应动作条重设计：圆形印章钮 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 响应窗（他家打牌后可胡 / 碰 / 杠 / 吃）的胡碰杠吃过改为大小分级的圆形印章钮，去掉「可」徽章，动作条贴近手牌，配对手牌更醒目。

**Architecture:** 纯原型 UI 层改动：`app.js` 只删徽章逻辑；其余全是 `styles.css` 覆盖。圆形样式只挂在 `data-action-id` 为 hu/peng/gang/chi/pass 的五颗钮上，确认 / 取消 / 查看结算仍走旧 `.action-btn.action-seal` 矩形底样式。显隐与主路径判定（`getPhasePrimaryActionId`、`getResponseVisibleActionIds`）一行不动。

**Tech Stack:** 静态原型 HTML/CSS/JS（`docs/majiang/web-ui-prototype/`）；Mocha + Chai 源码合同（`tests/majiang/web-table-v3.test.ts`）；Playwright E2E（端到端）冒烟 `npm run majiang:web:e2e`。

## Global Constraints

- 规格 SSOT（唯一事实来源）：`docs/superpowers/specs/2026-12-22-majiang-response-seal-bar-redesign-design.md`
- 范围：`docs/majiang/web-ui-prototype/`（纯 UI 层，不改 `src/majiang/core/`）
- 尺寸：胡 84px / 34px 字；碰杠吃主路径 72px / 30px；碰杠吃非主路径 60px / 24px；过 48px / 18px、`margin-inline-start: 24px`
- 过的样式块**不得**出现 `var(--gold-1)`；过须保留 `margin-inline-start`
- DOM 顺序保持 胡 → 碰 → 杠 → 吃 → 过（不改 `index.html` 动作条结构）
- 手机断点尺寸整体 ×0.8，可点区域不低于 44px
- `prefers-reduced-motion: reduce` 时关闭呼吸与入场动画（`styles.css` 末尾已有全局 `animation: none !important; transition: none !important;`，无需新代码，只需验证）
- 吃法选择 `#chiCombinationChoices` 与确认 / 取消钮不在本次范围，只保证不被新样式破坏
- **与吃法计划的冲突说明**：`docs/superpowers/plans/2026-12-22-majiang-chi-combination-tiles.md` 写有「禁止把胡/碰/杠/过改成圆形浮钮」。本规格（用户已确认）取代该条；圆形钮仍在原动作条内、原 DOM 位置，**不是**浮在手牌上方的浮钮
- 不新增依赖、不新增动效库
- 提交说明中文；**仅当用户明确要求 commit 才提交**；工作区已有的无关 diff（如 `.superpowers/sdd/.gitignore`）不要并入
- 自动化通过 ≠ 视觉验收通过 ≠ 人工验收通过；Agent 不得自批

## 基线（开工前已测）

`npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts` → **26 passing, 1 failing**。
失败项「副露牌面给出确定高度」为既有问题，与本计划无关，**不要顺手修**；后续每步以「仅这 1 条失败」为通过口径。

## 对人说明

```mermaid
graph LR
  HU["胡 84px 纯金 呼吸光"] --> MAIN["碰杠吃 主路径 72px 翡翠绿 双金边"]
  MAIN --> SUB["碰杠吃 次要 60px 细金边"]
  SUB --> PASS["过 48px 灰墨 左留 24px"]
```

```mermaid
graph TB
  T1["任务1 去掉可徽章 app.js"] --> T2["任务2 圆形印章钮 桌面样式"]
  T2 --> T3["任务3 贴手牌 配对高亮 手机断点"]
  T3 --> T4["任务4 全量验证 加 四态截图 交人验"]
```

## 文件地图

| 文件 | 改动 |
|---|---|
| `docs/majiang/web-ui-prototype/app.js:261-286` | 删 `getResponseActionLabel`；`renderSeatActionSignal` 只清空并隐藏 |
| `docs/majiang/web-ui-prototype/index.html:245` | 删静态占位 `<span class="seat-win-badge">可胡</span>` |
| `docs/majiang/web-ui-prototype/styles.css:2220-2235` | 删 `.seat-win-badge` 规则 |
| `docs/majiang/web-ui-prototype/styles.css:2868-2880` | 配对手牌高亮加强 |
| `docs/majiang/web-ui-prototype/styles.css:2883-2900` | `.action-bar` 贴手牌 |
| `docs/majiang/web-ui-prototype/styles.css:3083-3164` | 替换为圆形印章钮整块 |
| `docs/majiang/web-ui-prototype/styles.css:4376-4407`（`@media (max-width: 820px)` 内） | 替换为 ×0.8 圆钮尺寸 |
| `tests/majiang/web-table-v3.test.ts` | 新增 describe：徽章移除 + 圆钮合同 |

---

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
  margin-top: -28px;
  margin-bottom: -12px;
```

（以上为实际交付值，经 Step 5 浏览器校准：原定 `margin-top: -40px` 会让印章钮盖住南家座位，故保持 -28px；`margin-bottom: -12px` 是 Step 5 允许区间内间距最小的取值。`.action-seal-bar` 已是 `align-items: flex-end`，底对齐无需改。）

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
