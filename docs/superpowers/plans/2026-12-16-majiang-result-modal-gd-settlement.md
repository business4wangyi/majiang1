# 结算弹窗广东范式改观（ResultModal）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把原型 `#resultModal` 从五列表格后台感，改成广东推倒胡常见的纵向庆功结算：结果头 → 牌面/状态条 → 四家 2×2 分卡 →「再来一局」唯一主按钮；胡牌演示态必见实体牌面。

**Architecture:** 只动原型层（`index.html` 骨架 → `view-model-adapter.js` 演示字段 → `app.js` `renderResult` → `styles.css` 庆功色板）+ `web-table-v3` 源码合同挂测。继续消费 `resultSummary`（`type` / `title` / `reason` / `rows`），胡牌演示补可选 `winningTiles: string[]`；前端不算番、不算分；不碰 `src/majiang/core/` 与 session 权威结算。

**Tech Stack:** 静态原型 HTML/CSS/JS；已有 `createTileAssetNode` / `applyTileVisual` 广东牌面；Mocha + Chai 源码合同挂测（`tests/majiang/web-table-v3.test.ts`）

## Global Constraints

- 规格 SSOT：`docs/superpowers/specs/2026-12-16-majiang-result-modal-gd-settlement-design.md`（设计已人批：方案 1 / 档位 B / 必有牌面 / 三态同骨架）
- **禁止**改 `src/majiang/core/` 权威结算或番种计算
- **禁止**前端算番、算分、加买马区、粒子/金币雨、角色立绘、全屏第二套布局
- **禁止**流局/异常用假牌面凑数
- **禁止**本轮宣称冲顶 / 商业竞品签字（目标档位 B）
- 术语主文案用「胡 / 点炮胡 / 自摸 / 流局」，不用「荣和」（GD-CONV-12）
- 局内绿毡桌底不改；只换结算弹窗语气
- 提交说明中文；**仅当用户明确要求 commit 才提交**
- 工作区若已有无关 diff，**不要**并入本计划改动或同一提交

---

## File Structure

| 路径 | 职责 |
|------|------|
| `docs/majiang/web-ui-prototype/index.html` | `#resultModal` 四区骨架：结果头 / 中间区 / 分卡 / 操作；表格降级为 `sr-only` |
| `docs/majiang/web-ui-prototype/view-model-adapter.js` | `createResultSummary`：胡牌演示补 `winningTiles`；标题与角色文案对齐广东术语 |
| `docs/majiang/web-ui-prototype/app.js` | `renderResult`：填角标/标题/副行、牌面或状态条、2×2 分卡、异常短状态；长诊断不进主区 |
| `docs/majiang/web-ui-prototype/styles.css` | 庆功色板、分卡、主按钮金渐变、淡入/赢家高亮；表格视觉隐藏 |
| `tests/majiang/web-table-v3.test.ts` | DOM/CSS/JS/adapter 源码合同（R2–R5、R7） |

```mermaid
flowchart TB
  T1["Task1 挂测合同先红"] --> T2["Task2 演示字段 winningTiles"]
  T2 --> T3["Task3 DOM 四区骨架"]
  T3 --> T4["Task4 renderResult 填充分层"]
  T4 --> T5["Task5 庆功 CSS"]
  T5 --> T6["Task6 全绿与人工一眼"]
```

---

### Task 1: 挂测合同 · 结算骨架与牌面先红

**Files:**
- Modify: `tests/majiang/web-table-v3.test.ts`
- Test: 同文件（源码合同，无运行时 DOM）

**Interfaces:**
- Consumes: 规格 §4 信息骨架、§5 视觉合同、§6 三态、§7 数据边界、§8 R1–R7
- Produces: 失败断言，驱动 Task 2–5；既有桌三抬顶用例必须继续绿

- [ ] **Step 1: 在 `web-table-v3.test.ts` 增加读 adapter，并在文件末尾新增 describe**

在既有 `protoRoot` / `html` / `css` / `js` 旁增加：

```typescript
  const adapter = fs.readFileSync(path.join(protoRoot, 'view-model-adapter.js'), 'utf8');
```

在文件末尾（既有 `describe` 关闭之后）新增：

```typescript
describe('ResultModal 广东结算范式合同', () => {
  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
  const html = fs.readFileSync(path.join(protoRoot, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(protoRoot, 'styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');
  const adapter = fs.readFileSync(path.join(protoRoot, 'view-model-adapter.js'), 'utf8');

  it('DOM 四区骨架：结果头、中间区、分卡、主按钮在场，且表格不得作为主视觉', () => {
    const modal = html.match(/id=["']resultModal["'][\s\S]*?<\/div>\s*<div id=["']replayModal["']/);
    expect(modal, '须能截取 resultModal 段').to.exist;
    const block = modal![0];
    expect(block).to.match(/id=["']resultHero["']/);
    expect(block).to.match(/id=["']resultTypeBadge["']/);
    expect(block).to.match(/id=["']resultHeadline["']/);
    expect(block).to.match(/id=["']resultSubline["']/);
    expect(block).to.match(/id=["']resultMiddle["']/);
    expect(block).to.match(/id=["']resultWinningTiles["']/);
    expect(block).to.match(/id=["']resultStatusBar["']/);
    expect(block).to.match(/id=["']resultScoreCards["']/);
    expect(block).to.match(/id=["']restartBtn["']/);
    // 表格若保留须带 sr-only，不得裸露为主表达
    if (/<table[\s\S]*id=["']resultTableBody["']|id=["']resultTableBody["'][\s\S]*<\/table>/.test(block)) {
      expect(block).to.match(/class=["'][^"']*\bsr-only\b[^"']*["'][\s\S]{0,200}<table|class=["'][^"']*\bsr-only\b[^"']*["'][\s\S]{0,80}resultTable/);
    }
  });

  it('演示 createResultSummary：tsumo/ron 含 winningTiles，draw/abort 不含假牌面', () => {
    expect(adapter).to.match(/function createResultSummary/);
    expect(adapter).to.match(/winningTiles\s*:/);
    // tsumo/ron 分支附近应出现 winningTiles 数组
    const tsumo = adapter.match(/type:\s*["']tsumo["'][\s\S]{0,800}winningTiles\s*:\s*\[[^\]]+\]|winningTiles\s*:\s*\[[^\]]+\][\s\S]{0,400}type:\s*["']tsumo["']/);
    const ron = adapter.match(/type:\s*["']ron["'][\s\S]{0,800}winningTiles\s*:\s*\[[^\]]+\]|winningTiles\s*:\s*\[[^\]]+\][\s\S]{0,400}type:\s*["']ron["']/);
    expect(tsumo, 'tsumo 演示须有 winningTiles').to.exist;
    expect(ron, 'ron 演示须有 winningTiles').to.exist;
    const drawBlock = adapter.match(/if\s*\(\s*type\s*===\s*["']draw["']\s*\)\s*\{[\s\S]*?return\s*\{[\s\S]*?\};\s*\}/);
    const abortBlock = adapter.match(/if\s*\(\s*type\s*===\s*["']abort["']\s*\)\s*\{[\s\S]*?return\s*\{[\s\S]*?\};\s*\}/);
    expect(drawBlock![0], '流局不得填 winningTiles').to.not.match(/winningTiles\s*:\s*\[[^\]]+\]/);
    expect(abortBlock![0], '异常不得填 winningTiles').to.not.match(/winningTiles\s*:\s*\[[^\]]+\]/);
  });

  it('renderResult 须渲染牌面区或状态条，并填充分卡；主文案不用荣和', () => {
    const fn = js.match(/function renderResult\([\s\S]*?\n\}/);
    expect(fn, '须有 renderResult').to.exist;
    const body = fn![0];
    expect(body).to.match(/resultWinningTiles|winningTiles/);
    expect(body).to.match(/resultScoreCards|result-score-card/);
    expect(body).to.match(/resultStatusBar/);
    expect(body).to.not.match(/荣和/);
    expect(js).to.not.match(/["']荣和["']/);
  });

  it('庆功色板与主按钮合同：深褐底、金边、再来一局为主路径', () => {
    expect(css).to.match(/#1a120c|#2a1810/);
    expect(css).to.match(/#e8c57a/);
    expect(css).to.match(/#resultModal[\s\S]{0,400}\.modal-content|#resultModal\s+\.modal-content|\.result-modal-panel/);
    expect(css).to.match(/result-score-card|\.result-score-cards/);
    expect(css).to.match(/restartBtn|result-restart|#restartBtn/);
    // 禁止四列同级大按钮宫格继续绑在结算操作区
    const actions = css.match(/#resultModal[\s\S]{0,1200}\.modal-actions\s*\{[^}]+\}|\.result-modal-actions\s*\{[^}]+\}/);
    if (actions) {
      expect(actions[0]).to.not.match(/grid-template-columns:\s*repeat\(\s*4/);
    }
  });
});
```

- [ ] **Step 2: 跑挂测，确认新用例红、旧用例仍绿**

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: 既有 CAP-T3 用例 PASS；新建 4 条 FAIL（DOM 尚无 `#resultMiddle` 等、adapter 无 `winningTiles`、renderResult 仍写表格、CSS 仍是绿毡结算底 + 四列按钮）。

- [ ] **Step 3: Commit（仅当用户要求提交时）**

```bash
git add tests/majiang/web-table-v3.test.ts
git commit -m "$(cat <<'EOF'
测试：结算弹窗广东范式骨架与牌面合同先红

EOF
)"
```

---

### Task 2: 演示字段 · `createResultSummary` 补 `winningTiles`

**Files:**
- Modify: `docs/majiang/web-ui-prototype/view-model-adapter.js:170-221`（`createResultSummary`）
- Test: `tests/majiang/web-table-v3.test.ts`（「演示 createResultSummary…」）

**Interfaces:**
- Consumes: 既有 `createResultSummary(type: "tsumo"|"ron"|"draw"|"abort")`
- Produces: 同函数；胡牌返回额外可选字段：
  - `winningTiles: string[]` — 牌面中文标签（与 `parseTileLabel` / 现有广东素材一致，如 `"1万"` `"5筒"` `"东"`）
  - 可选 `winningTile: string` — 和牌张，供高亮（有则填）
  - `draw` / `abort`：**不要**设置 `winningTiles` 数组（可省略字段）
  - `title` 仍可为长说明或短词；**展示短标题由 `renderResult` 按 type 映射**（见 Task 4），adapter 不必强行改 title，但主文案不得出现「荣和」

- [ ] **Step 1: 给 tsumo / ron 分支加上固定演示牌面**

在 `type === "ron"` 的 return 对象中增加（牌序可微调，但必须非空且可被现有 `parseTileLabel` 识别）：

```javascript
        winningTiles: ["1万", "1万", "1万", "2筒", "3筒", "4筒", "5条", "6条", "7条", "东", "东", "中", "中"],
        winningTile: "5万",
```

（若 ron 的 `reason` 仍写「五万」，可把 `winningTile` 设为 `"5万"`，并确保该张出现在 `winningTiles` 内或单独作为高亮目标；实现时二选一：要么把 `"5万"` 放进数组末位，要么高亮逻辑允许只高亮 `winningTile`。）

推荐最终 ron 数组末位含和牌张：

```javascript
        winningTiles: ["1万", "1万", "1万", "2筒", "3筒", "4筒", "5条", "6条", "7条", "东", "东", "中", "5万"],
        winningTile: "5万",
```

在默认 tsumo return 中同样增加：

```javascript
      winningTiles: ["2万", "3万", "4万", "5筒", "5筒", "5筒", "6条", "7条", "8条", "南", "南", "白", "白"],
      winningTile: "白",
```

`draw` / `abort` 分支 **不要** 添加 `winningTiles`。

- [ ] **Step 2: 跑挂测**

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: 「演示 createResultSummary…」PASS；其余 3 条新用例仍 FAIL。

- [ ] **Step 3: Commit（仅当用户要求提交时）**

```bash
git add docs/majiang/web-ui-prototype/view-model-adapter.js
git commit -m "$(cat <<'EOF'
演示：胡牌结算摘要补固定 winningTiles 牌面

EOF
)"
```

---

### Task 3: DOM · 四区同骨架

**Files:**
- Modify: `docs/majiang/web-ui-prototype/index.html:280-301`（`#resultModal`）
- Test: `tests/majiang/web-table-v3.test.ts`（「DOM 四区骨架…」）

**Interfaces:**
- Consumes: 无
- Produces: 稳定 id（供 Task 4 填充）：
  - `#resultHero` / `#resultTypeBadge` / `#resultHeadline` / `#resultSubline`
  - `#resultMiddle` 容器；内含 `#resultWinningTiles`、`#resultStatusBar`
  - `#resultScoreCards`
  - `#resultTableWrap.sr-only` + 既有 `#resultTableBody`（无障碍降级，不抢戏）
  - `#resultDiag` 保留但默认 `hidden`（长诊断不进主区；异常短句走 `#resultStatusBar`）
  - `#restartBtn` 保留为唯一主按钮；次要：`#backLobbyBtn` `#openReplay` `#closeResult`
  - 可移除或保留空的 `#resultRoleChips`（规格主骨架不含 chips；若保留须不抢戏，建议删除节点以免旧文案回潮）

- [ ] **Step 1: 替换 `#resultModal` 内部结构**

将 `index.html` 中约 280–301 行整段替换为：

```html
    <div id="resultModal" class="modal hidden" role="dialog" aria-modal="true" aria-label="结算结果">
      <div class="modal-content result-modal-panel" tabindex="-1">
        <div id="resultHero" class="result-hero">
          <span id="resultTypeBadge" class="result-type-badge">自摸</span>
          <p id="resultHeadline" class="result-headline">胡牌</p>
          <p id="resultSubline" class="result-subline">赢家：你 · 支付方：其余三家</p>
        </div>
        <div id="resultMiddle" class="result-middle">
          <div id="resultWinningTiles" class="result-winning-tiles" hidden aria-label="胡牌牌面"></div>
          <p id="resultStatusBar" class="result-status-bar" hidden></p>
        </div>
        <div id="resultScoreCards" class="result-score-cards" aria-label="四家分数"></div>
        <div id="resultTableWrap" class="sr-only">
          <h2 id="resultTitle">分数变化与角色</h2>
          <p id="resultReason"></p>
          <table>
            <thead><tr><th>玩家</th><th>本局变化</th><th>总分</th><th>角色</th><th>原因</th></tr></thead>
            <tbody id="resultTableBody"></tbody>
          </table>
        </div>
        <div id="resultDiag" class="result-diag hidden"></div>
        <div class="modal-actions result-modal-actions">
          <button id="restartBtn" type="button" class="action-btn result-restart">再来一局</button>
          <div class="result-secondary-actions">
            <button id="backLobbyBtn" type="button" class="action-btn action-secondary">回到大厅</button>
            <button id="openReplay" type="button" class="action-btn action-secondary">查看复盘</button>
            <button id="closeResult" type="button" class="action-btn action-secondary">关闭</button>
          </div>
        </div>
      </div>
    </div>
```

注意：事件监听仍按 id 绑定（`restartBtn` / `backLobbyBtn` / `openReplay` / `closeResult`），不要改 id。

- [ ] **Step 2: 跑挂测**

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: 「DOM 四区骨架…」PASS；renderResult / CSS 两条仍 FAIL。

- [ ] **Step 3: Commit（仅当用户要求提交时）**

```bash
git add docs/majiang/web-ui-prototype/index.html
git commit -m "$(cat <<'EOF'
结构：结算弹窗改为结果头牌面分卡四区骨架

EOF
)"
```

---

### Task 4: `renderResult` · 三态同骨架填充

**Files:**
- Modify: `docs/majiang/web-ui-prototype/app.js:1015-1084`（`renderResult`）
- Test: `tests/majiang/web-table-v3.test.ts`（「renderResult 须渲染…」）

**Interfaces:**
- Consumes:
  - `model.resultSummary`: `{ type, title, reason, rows, winningTiles?: string[], winningTile?: string }`
  - DOM：Task 3 的 id
  - 既有 `createTileAssetNode(label, className)` / 或 `applyTileVisual(container, label, options)`
- Produces: 按 `type` 切换语气与中间区；表格仍填充但在 `sr-only` 内；不新增核心结算逻辑

文案映射（硬编码在 `renderResult`，勿用「荣和」）：

| type | badge | headline |
|------|-------|----------|
| `ron` | 点炮胡 | 胡牌 |
| `tsumo` | 自摸 | 胡牌 |
| `draw` | 流局 | 流局 |
| `abort` | 异常终止 | 本局中止 |

- [ ] **Step 1: 重写 `renderResult`**

用下列实现替换 `function renderResult(model) { ... }` 整函数（约 1015–1084 行）：

```javascript
function renderResult(model) {
  const summary = model.resultSummary;
  if (!summary) return;

  document.getElementById("resultTitle").textContent = "分数变化与角色";
  document.getElementById("resultReason").textContent = summary.reason || "";

  const hero = document.getElementById("resultHero");
  const badge = document.getElementById("resultTypeBadge");
  const headline = document.getElementById("resultHeadline");
  const subline = document.getElementById("resultSubline");
  const tilesEl = document.getElementById("resultWinningTiles");
  const statusEl = document.getElementById("resultStatusBar");
  const cardsEl = document.getElementById("resultScoreCards");
  const diag = document.getElementById("resultDiag");

  hero.classList.remove("is-tsumo", "is-ron", "is-draw", "is-abort");
  const typeClass =
    summary.type === "ron"
      ? "is-ron"
      : summary.type === "draw"
        ? "is-draw"
        : summary.type === "abort"
          ? "is-abort"
          : "is-tsumo";
  hero.classList.add(typeClass);

  if (summary.type === "ron") {
    badge.textContent = "点炮胡";
    headline.textContent = "胡牌";
  } else if (summary.type === "draw") {
    badge.textContent = "流局";
    headline.textContent = "流局";
  } else if (summary.type === "abort") {
    badge.textContent = "异常终止";
    headline.textContent = "本局中止";
  } else {
    badge.textContent = "自摸";
    headline.textContent = "胡牌";
  }

  const winnerRow = summary.rows.find((row) => row.role === "胡牌者") || summary.rows[0];
  const payerRows = summary.rows.filter((row) => String(row.delta).startsWith("-"));
  const payers = payerRows.map((row) => row.player).join("、");
  const discarderRow = summary.rows.find((row) => row.role === "点炮方");
  const bystanderRows = summary.rows.filter((row) => row.role === "旁家");

  if (summary.type === "draw") {
    subline.textContent = summary.reason || "无人胡牌";
  } else if (summary.type === "abort") {
    subline.textContent = "本局不计分";
  } else if (summary.type === "ron") {
    subline.textContent = `赢家：${winnerRow.player} · 放炮：${discarderRow?.player || "未知"}`;
  } else {
    subline.textContent = `赢家：${winnerRow.player} · 三家共同支付：${payers || "无"}`;
  }

  // 中间区：胡牌牌面 vs 非胡状态条（禁止流局/异常假牌）
  const tiles = Array.isArray(summary.winningTiles) ? summary.winningTiles : [];
  const showTiles = (summary.type === "ron" || summary.type === "tsumo") && tiles.length > 0;
  tilesEl.innerHTML = "";
  statusEl.textContent = "";
  if (showTiles) {
    tilesEl.hidden = false;
    statusEl.hidden = true;
    const winTile = summary.winningTile || null;
    tiles.forEach((label) => {
      const cell = document.createElement("div");
      cell.className = "result-win-tile";
      if (winTile && label === winTile) cell.classList.add("is-winning-tile");
      applyTileVisual(cell, label, { assetClassName: "tile-asset" });
      tilesEl.appendChild(cell);
    });
  } else {
    tilesEl.hidden = true;
    statusEl.hidden = false;
    if (summary.type === "draw") {
      statusEl.textContent = "无人胡牌 · 按流局规则结算";
    } else if (summary.type === "abort") {
      statusEl.textContent = "同步失败 · 建议再来一局或回大厅";
    } else {
      statusEl.textContent = summary.reason || "";
    }
  }

  // 2×2 分卡
  cardsEl.innerHTML = "";
  summary.rows.forEach((row) => {
    const card = document.createElement("article");
    card.className = "result-score-card";
    const isWinner = row.role === "胡牌者";
    const isDiscarder = row.role === "点炮方";
    const isAbort = summary.type === "abort" || row.role === "中止";
    if (isWinner) card.classList.add("is-winner");
    if (isDiscarder) card.classList.add("is-discarder");
    if (isAbort) card.classList.add("is-abort");
    const delta = String(row.delta || "0");
    const deltaClass = delta.startsWith("-") ? "is-neg" : delta.startsWith("+") ? "is-pos" : "is-zero";
    card.innerHTML =
      `<p class="result-score-delta ${deltaClass}">${delta}</p>` +
      `<p class="result-score-name">${row.player}</p>` +
      `<p class="result-score-meta">${row.role} · 总分 ${row.total}</p>`;
    cardsEl.appendChild(card);
  });

  // sr-only 表：信息完整，不抢戏
  const tbody = document.getElementById("resultTableBody");
  tbody.innerHTML = "";
  summary.rows.forEach((row) => {
    const tr = document.createElement("tr");
    tr.innerHTML =
      `<td>${row.player}</td><td>${row.delta}</td><td>${row.total}</td><td>${row.role}</td><td>${row.reason}</td>`;
    tbody.appendChild(tr);
  });

  // 长诊断不进主区：保持 hidden；短句已在 statusBar
  diag.classList.add("hidden");
  diag.textContent = "";
}
```

- [ ] **Step 2: 跑挂测**

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: 「renderResult 须渲染…」PASS；「庆功色板…」仍可能 FAIL。

- [ ] **Step 3: Commit（仅当用户要求提交时）**

```bash
git add docs/majiang/web-ui-prototype/app.js
git commit -m "$(cat <<'EOF'
逻辑：结算弹窗按三态填充牌面或状态条与分卡

EOF
)"
```

---

### Task 5: CSS · 庆功色板与主按钮

**Files:**
- Modify: `docs/majiang/web-ui-prototype/styles.css:2922-3044`（`.modal` / `.result-*` / `.modal-actions` 结算相关段）
- Test: `tests/majiang/web-table-v3.test.ts`（「庆功色板与主按钮合同…」）

**Interfaces:**
- Consumes: Task 3 class 名（`result-modal-panel` / `result-winning-tiles` / `result-score-card` / `result-restart` 等）
- Produces: 规格 §5.1–5.3 视觉合同；动效仅淡入 + 赢家卡轻高亮

- [ ] **Step 1: 替换/增补结算相关样式**

在 `styles.css` 中，将 `#resultModal` 可识别的面板样式落到 `.result-modal-panel`（避免误伤 `#replayModal`）。在既有 `.result-hero` 段附近，用下列块**覆盖并扩展**（保留 `.sr-only` 全局定义不动）：

```css
#resultModal .result-modal-panel {
  width: min(420px, 100%);
  border-radius: 16px;
  border: 1px solid #e8c57a;
  background: linear-gradient(165deg, #1a120c 0%, #2a1810 100%);
  color: #f3e6d4;
  padding: 18px 16px 16px;
  animation: result-modal-fade 220ms ease-out;
}

@keyframes result-modal-fade {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}

.result-hero {
  border-radius: 12px;
  border: 1px solid rgba(232, 197, 122, 0.35);
  background: rgba(0, 0, 0, 0.22);
  padding: 12px 14px;
  display: grid;
  gap: 6px;
  margin-bottom: 12px;
}

.result-hero.is-tsumo .result-type-badge,
.result-hero.is-ron .result-type-badge {
  background: rgba(196, 60, 44, 0.88);
  border-color: #c43c2c;
  color: #fff4e8;
}

.result-hero.is-draw .result-type-badge {
  background: rgba(106, 168, 255, 0.25);
  border-color: #6aa8ff;
  color: #cfe3ff;
}

.result-hero.is-abort .result-type-badge {
  background: rgba(226, 106, 90, 0.28);
  border-color: #e26a5a;
  color: #ffd4cc;
}

.result-type-badge {
  display: inline-flex;
  width: fit-content;
  border-radius: 999px;
  border: 1px solid #e8c57a;
  background: rgba(196, 60, 44, 0.75);
  color: #fff4e8;
  font-size: 12px;
  font-weight: 700;
  padding: 2px 10px;
}

.result-headline {
  margin: 0;
  font-size: 30px;
  font-weight: 800;
  line-height: 1.15;
  color: #fff8ee;
}

.result-subline {
  margin: 0;
  color: #d7c4a8;
  font-size: 13px;
}

.result-middle {
  margin-bottom: 12px;
  min-height: 52px;
}

.result-winning-tiles {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  justify-content: center;
  padding: 8px 4px;
}

.result-win-tile {
  width: 34px;
  min-height: 46px;
}

.result-win-tile.is-winning-tile {
  outline: 2px solid #e8c57a;
  border-radius: 4px;
}

.result-status-bar {
  margin: 0;
  text-align: center;
  border-radius: 10px;
  border: 1px solid rgba(106, 168, 255, 0.45);
  background: rgba(106, 168, 255, 0.12);
  color: #d7e7ff;
  font-size: 13px;
  padding: 10px 12px;
}

.result-hero.is-abort ~ .result-middle .result-status-bar,
#resultModal.is-abort-tone .result-status-bar {
  border-color: rgba(226, 106, 90, 0.5);
  background: rgba(226, 106, 90, 0.12);
  color: #ffd4cc;
}

.result-score-cards {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 14px;
}

.result-score-card {
  border-radius: 10px;
  border: 1px solid rgba(232, 197, 122, 0.28);
  background: rgba(0, 0, 0, 0.28);
  padding: 10px 12px;
}

.result-score-card.is-winner {
  border-color: #e8c57a;
  background: rgba(196, 60, 44, 0.18);
  box-shadow: 0 0 0 1px rgba(232, 197, 122, 0.35);
  animation: result-winner-glow 480ms ease-out;
}

@keyframes result-winner-glow {
  from { box-shadow: 0 0 0 0 rgba(232, 197, 122, 0); }
  to { box-shadow: 0 0 0 1px rgba(232, 197, 122, 0.35); }
}

.result-score-delta {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  line-height: 1.1;
}

.result-score-delta.is-pos { color: #3ecf8e; }
.result-score-delta.is-neg { color: #ff9a4a; }
.result-score-delta.is-zero { color: #cbb89a; }

.result-score-name {
  margin: 4px 0 0;
  font-size: 13px;
  font-weight: 700;
  color: #f3e6d4;
}

.result-score-meta {
  margin: 2px 0 0;
  font-size: 11px;
  color: #b9a58a;
}

.result-modal-actions {
  margin-top: 4px;
  display: grid;
  gap: 8px;
  grid-template-columns: 1fr;
}

#resultModal .result-restart,
.result-restart {
  width: 100%;
  border: 1px solid #e8c57a;
  background: linear-gradient(180deg, #f0d78a 0%, #c9a24a 100%);
  color: #3a2810;
  font-weight: 800;
  min-height: 44px;
}

.result-secondary-actions {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

#resultModal .result-secondary-actions .action-btn {
  opacity: 0.82;
  background: rgba(0, 0, 0, 0.25);
  border-color: rgba(232, 197, 122, 0.28);
  color: #e8d7bc;
  min-height: 36px;
  font-size: 12px;
}
```

同时：

1. **删除或收窄**旧的全局 `.modal-actions { grid-template-columns: repeat(4, ...) }` 对结算的影响——若 `.modal-actions` 仍被复盘使用，保留全局四列或改为复盘专用；结算用 `.result-modal-actions` 覆盖。
2. 旧 `.result-role-chip*` 可留可删；DOM 已无 chips 则不必强删 CSS。
3. 不要把 `#replayModal .modal-content` 改成褐红庆功底。

- [ ] **Step 2: 跑挂测**

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: 「庆功色板与主按钮合同…」PASS；整文件全绿。

- [ ] **Step 3: Commit（仅当用户要求提交时）**

```bash
git add docs/majiang/web-ui-prototype/styles.css
git commit -m "$(cat <<'EOF'
样式：结算弹窗庆功色板与再来一局主按钮

EOF
)"
```

---

### Task 6: 回归与人工一眼

**Files:**
- Modify（可选轻量）：`docs/majiang/web-ui-prototype/README.md` 第 6 节预期文案，对齐新 id（`#resultMiddle` / 牌面 / 分卡）
- Test: `tests/majiang/web-table-v3.test.ts`；必要时冒烟 `scripts/test/majiang-webui-acceptance.js` 中 result 相关（只改选择器若已碎）

**Interfaces:**
- Consumes: Task 1–5 全部产物
- Produces: R1–R7 可勾选证据

- [ ] **Step 1: 跑全量相关挂测**

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: PASS（含 CAP-T3 与 ResultModal 新 describe）。

- [ ] **Step 2: 浏览器人工一眼（原型）**

打开 `docs/majiang/web-ui-prototype/index.html`，控制台分别执行：

```js
window.showMajiangResultExample("ron")
window.showMajiangResultExample("tsumo")
window.showMajiangResultExample("draw")
window.showMajiangResultExample("abort")
```

核对：

| ID | 检查 |
|----|------|
| R1 | 谁赢/为何结束、分差、再来一局/回大厅/复盘/关闭仍在 |
| R2 | 主视觉是分卡不是五列表格 |
| R3 | ron/tsumo 可见一排实体牌；draw/abort **无**假牌 |
| R4 | 三态区域顺序一致（头 → 中 → 卡 → 钮） |
| R5 | 「再来一局」金底唯一主按钮 |
| R6 | 未改局内桌；无买马；无 core 改动 |
| R7 | 挂测全绿 |

建议截图：点炮胡、流局、异常各一张（人工存档，不强制入库）。

- [ ] **Step 3: 若 README 第 6 节仍写旧「角色 chips / 下表」表述，改成四区 + 牌面预期**（一两句即可，勿扩写）。

- [ ] **Step 4: Commit（仅当用户要求提交时）**

```bash
git add docs/majiang/web-ui-prototype/README.md tests/majiang/web-table-v3.test.ts docs/majiang/web-ui-prototype/
git commit -m "$(cat <<'EOF'
文档：结算弹窗广东范式验收步骤对齐新骨架

EOF
)"
```

---

## Self-Review

| 规格条目 | 对应任务 |
|----------|----------|
| §2 / §4 四区骨架 | Task 3 DOM + Task 4 填充 |
| §5 色板/分卡/主按钮 | Task 5 |
| §6 胡牌必牌面、流局/异常状态条 | Task 2 + Task 4 |
| §7 只消费 resultSummary、演示 winningTiles、不碰 core | Task 2–4；Global Constraints |
| §8 R1–R7 | Task 1 合同 + Task 6 人工 |
| 硬不做（买马/粒子/冲顶/假牌） | Global Constraints + Task 4 中间区分支 |

Placeholder 扫描：无 TBD；关键函数与 id 已写出。类型名与后续任务一致：`winningTiles` / `winningTile` / `#resultMiddle` / `#resultScoreCards` / `.result-restart`。
