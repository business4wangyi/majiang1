# 响应窗吃碰杠胡印章按钮改观 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把响应窗动作条改成印章气质，并修正主路径优先级（胡>碰>杠>吃，「过」永不镀金主钮），布局为调用钮在左、「过」靠右。

**Architecture:** 只动原型层三件套（`app.js` 主路径/可见序 → `index.html` DOM 序 → `styles.css` 印章合同）+ 源码级挂测。不碰 `src/majiang/core/`，不改大厅，不重做桌心/手牌/牌河。出牌阶段（`player_turn`）主路径逻辑保持现状。

**Tech Stack:** 静态原型 HTML/CSS/JS；Mocha + Chai 源码合同挂测（`tests/majiang/web-table-v3.test.ts`）

## Global Constraints

- 规格 SSOT：`docs/superpowers/specs/2026-12-16-majiang-action-seal-buttons-design.md`（设计已人批「需要」）
- **禁止**改 `src/majiang/core/` 吃碰杠胡权威
- **禁止**换成雀魂式大圆浮钮 / 半透明桌面条（已否决方案 2）
- **禁止**本轮重做桌心 HUD、手牌、牌河、头像、结果页、大厅
- **禁止**新增动效库或依赖
- 「过」**永不**带 `action-main-path` / `action-primary`
- 响应窗主路径：`胡 > 碰 > 杠 > 吃`；仅「过」可选时无金色主钮
- 视觉顺序：`胡 → 碰 → 杠 → 吃 →（空隙）→ 过`
- 提交说明中文；**仅当用户明确要求 commit 才提交**
- 工作区若已有无关 diff（如副露定位 CSS/测试），**不要**并入本计划改动或同一提交

---

## File Structure

| 路径 | 职责 |
|------|------|
| `docs/majiang/web-ui-prototype/app.js` | `getPhasePrimaryActionId` 响应窗优先级；`getResponseVisibleActionIds` 可见序 |
| `docs/majiang/web-ui-prototype/index.html` | `#tablePage .action-seal-bar` 内按钮 DOM 序：过挪到吃之后 |
| `docs/majiang/web-ui-prototype/styles.css` | `.action-seal` / `.action-pass` / 胡主路径印章合同；「过」右移空隙 |
| `tests/majiang/web-table-v3.test.ts` | 保留胡主路径 CSS 钩子；补 pass 不得作响应窗主路径优先、可见/DOM 序合同 |

```mermaid
flowchart TB
  T1["Task1 挂测合同先红"] --> T2["Task2 主路径逻辑"]
  T2 --> T3["Task3 DOM序过靠右"]
  T3 --> T4["Task4 印章CSS"]
  T4 --> T5["Task5 全绿与人工一眼"]
```

---

### Task 1: 挂测合同 · 主路径与顺序先红

**Files:**
- Modify: `tests/majiang/web-table-v3.test.ts`
- Test: 同文件（源码合同，无运行时）

**Interfaces:**
- Consumes: 规格 §4 主路径、§5 视觉顺序、§6 落点、§7 验收第 4 条
- Produces: 失败断言，驱动 Task 2–4；既有「胡钮具备主路径类钩子」用例必须继续存在

- [ ] **Step 1: 在 `web-table-v3.test.ts` 增加读 `app.js`，并写入下列用例**

在文件顶部既有 `html` / `css` 旁增加：

```typescript
const js = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');
```

在既有 `it('胡钮具备主路径类钩子', ...)` **之后**新增：

```typescript
  it('响应窗主路径优先级为胡>碰>杠>吃，且源码中 pass 不得先于调用动作被标为主路径', () => {
    const fn = js.match(/function getPhasePrimaryActionId[\s\S]*?\n\}/);
    expect(fn, '须有 getPhasePrimaryActionId').to.exist;
    const body = fn![0];
    const responseBlock = body.match(/response_window[\s\S]*/);
    expect(responseBlock, '须有 response_window 分支').to.exist;
    const block = responseBlock![0];
    // 禁止旧合同：pass 出现在 peng/gang/chi 判定之前
    const passIdx = block.search(/actionMap\.get\(["']pass["']\)/);
    const pengIdx = block.search(/actionMap\.get\(["']peng["']\)/);
    const gangIdx = block.search(/actionMap\.get\(["']gang["']\)/);
    const chiIdx = block.search(/actionMap\.get\(["']chi["']\)/);
    expect(pengIdx, '须检查 peng').to.be.greaterThan(-1);
    expect(gangIdx, '须检查 gang').to.be.greaterThan(-1);
    expect(chiIdx, '须检查 chi').to.be.greaterThan(-1);
    if (passIdx !== -1) {
      expect(passIdx, 'pass 不得排在 peng/gang/chi 之前作为主路径候选').to.be.greaterThan(Math.max(pengIdx, gangIdx, chiIdx));
    }
    // 胡仍须优先
    const huIdx = block.search(/actionMap\.get\(["']hu["']\)/);
    expect(huIdx).to.be.greaterThan(-1);
    expect(huIdx).to.be.lessThan(pengIdx);
  });

  it('响应窗可见动作序为胡碰杠吃过（过在末）', () => {
    const fn = js.match(/function getResponseVisibleActionIds[\s\S]*?\n\}/);
    expect(fn, '须有 getResponseVisibleActionIds').to.exist;
    expect(fn![0]).to.match(/\[["']hu["']\s*,\s*["']peng["']\s*,\s*["']gang["']\s*,\s*["']chi["']\s*,\s*["']pass["']\]/);
  });

  it('印章条 DOM 视觉序：过在吃之后（过靠右）', () => {
    const bar = html.match(/action-seal-bar[\s\S]*?<\/section>/);
    expect(bar, '须有 action-seal-bar').to.exist;
    const hu = bar![0].search(/data-action-id=["']hu["']/);
    const peng = bar![0].search(/data-action-id=["']peng["']/);
    const gang = bar![0].search(/data-action-id=["']gang["']/);
    const chi = bar![0].search(/data-action-id=["']chi["']/);
    const pass = bar![0].search(/data-action-id=["']pass["']/);
    expect(hu).to.be.lessThan(peng);
    expect(peng).to.be.lessThan(gang);
    expect(gang).to.be.lessThan(chi);
    expect(chi).to.be.lessThan(pass);
  });

  it('过钮印章样式合同：小号暗印且无主路径镀金钩子绑在 pass 上', () => {
    expect(css).to.match(/\.action-btn\.action-seal\.action-pass|\.action-btn\.action-seal\[data-action-id=["']pass["']\]/);
    // pass 选择器块内不得出现 --gold-1 满填主钮口径（金色主路径只属于胡）
    const passBlock = css.match(/\.action-btn\.action-seal(?:\.action-pass|\[data-action-id=["']pass["']\])[^{]*\{[^}]+\}/);
    expect(passBlock, '须有 pass 印章覆盖规则').to.exist;
    expect(passBlock![0]).to.not.match(/var\(--gold-1\)/);
    expect(css).to.match(/action-pass[\s\S]{0,200}margin-inline-start|margin-inline-start[\s\S]{0,80}pass/);
  });
```

- [ ] **Step 2: 跑挂测，确认新用例红、旧用例仍绿**

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: 既有用例 PASS；新建 4 条 FAIL（主路径仍含 pass 优先、可见序仍是 `hu,pass,...`、DOM 中 pass 夹在 hu 与 peng 之间、过样式合同未齐）。

- [ ] **Step 3: Commit（仅当用户要求提交时）**

```bash
git add tests/majiang/web-table-v3.test.ts
git commit -m "$(cat <<'EOF'
测试：响应窗印章主路径与过靠右合同先红

EOF
)"
```

---

### Task 2: 响应窗主路径与可见序逻辑

**Files:**
- Modify: `docs/majiang/web-ui-prototype/app.js:267-299`（`getPhasePrimaryActionId` / `getResponseVisibleActionIds`）
- Test: `tests/majiang/web-table-v3.test.ts`（Task 1 中逻辑相关两条）

**Interfaces:**
- Consumes: `actionMap: Map<string, { available: boolean, ... }>`；`model.phase === "response_window" | "player_turn"`
- Produces:
  - `getPhasePrimaryActionId(model, actionMap): string | null` — 响应窗返回 `"hu"|"peng"|"gang"|"chi"|null`，**永不** `"pass"`；`player_turn` 分支原样不动
  - `getResponseVisibleActionIds(actionMap): string[]` — 过滤后顺序为 `hu, peng, gang, chi, pass`
- `renderActionBar` 已有逻辑：`actionId === primaryActionId` 时加 `action-main-path`；无需改调用方，修好返回值即可

- [ ] **Step 1: 改 `getPhasePrimaryActionId` 的 `response_window` 分支**

将 `app.js` 中约 278–288 行替换为：

```javascript
  if (model.phase === "response_window") {
    const hu = actionMap.get("hu");
    if (hu && hu.available) return "hu";
    const peng = actionMap.get("peng");
    if (peng && peng.available) return "peng";
    const gang = actionMap.get("gang");
    if (gang && gang.available) return "gang";
    const chi = actionMap.get("chi");
    if (chi && chi.available) return "chi";
    // 仅「过」或无可调用作：不设主路径，避免「过」镀金
    return null;
  }
```

**不要**改 `player_turn` 分支（约 269–276 行）。

- [ ] **Step 2: 改 `getResponseVisibleActionIds` 顺序**

```javascript
function getResponseVisibleActionIds(actionMap) {
  /* 响应窗合同：胡 > 碰 > 杠 > 吃 > 过（过永不主路径） */
  const order = ["hu", "peng", "gang", "chi", "pass"];
  return order.filter((actionId) => {
    const action = actionMap.get(actionId);
    return action && action.available;
  });
}
```

- [ ] **Step 3: 跑挂测，确认逻辑两条转绿；DOM/CSS 两条仍红**

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: 「响应窗主路径优先级…」「响应窗可见动作序…」PASS；DOM 序与过样式仍 FAIL。

- [ ] **Step 4: Commit（仅当用户要求提交时）**

```bash
git add docs/majiang/web-ui-prototype/app.js tests/majiang/web-table-v3.test.ts
git commit -m "$(cat <<'EOF'
修复：响应窗主路径改为胡碰杠吃，过永不标主

EOF
)"
```

---

### Task 3: DOM 顺序 · 「过」挪到吃之后

**Files:**
- Modify: `docs/majiang/web-ui-prototype/index.html:230-241`（`#tablePage` 内 `.action-seal-bar`）
- Test: `tests/majiang/web-table-v3.test.ts`（DOM 序用例）

**Interfaces:**
- Consumes: Task 2 可见过滤仍按 id，不依赖 DOM 序
- Produces: 视觉/DOM 序 `hu → peng → gang → chi → pass`（其后仍可接 turn 的 confirm/cancel、「更多动作」等，本规格不改它们）

- [ ] **Step 1: 调整按钮节点顺序**

把当前（过夹在胡与碰之间）：

```html
<button ... data-action-id="hu" ...>胡</button>
<button ... data-action-id="pass" ...>过</button>
<button ... data-action-id="peng" ...>碰</button>
<button ... data-action-id="gang" ...>杠</button>
<button ... data-action-id="chi" ...>吃</button>
```

改为：

```html
<button type="button" class="action-btn action-seal" data-action-id="hu" data-phase-scope="response,turn">胡</button>
<button type="button" class="action-btn action-seal action-secondary-choice" data-action-id="peng" data-phase-scope="response">碰</button>
<button type="button" class="action-btn action-seal action-secondary-choice" data-action-id="gang" data-phase-scope="response,turn">杠</button>
<button type="button" class="action-btn action-seal action-secondary-choice" data-action-id="chi" data-phase-scope="response">吃</button>
<button type="button" class="action-btn action-seal action-pass" data-action-id="pass" data-phase-scope="response">过</button>
```

保留其后的 `confirm` / `cancel` / `toggleMoreActionsBtn` / `openResult` 不动。本任务用 **DOM 顺序** 实现视觉序，不用 CSS `order`（二选一已定 DOM）。

- [ ] **Step 2: 跑挂测**

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: DOM 序用例 PASS；过样式合同仍可能 FAIL。

- [ ] **Step 3: Commit（仅当用户要求提交时）**

```bash
git add docs/majiang/web-ui-prototype/index.html
git commit -m "$(cat <<'EOF'
调整：响应窗印章条过钮移到吃之后靠右

EOF
)"
```

---

### Task 4: 印章 CSS 合同

**Files:**
- Modify: `docs/majiang/web-ui-prototype/styles.css` 约 `2614–2825`（`.action-seal-bar` / `.action-btn` / `.action-pass` / `.action-btn.action-seal*`），以及对应移动端媒体查询块约 `3513–3533`
- Test: `tests/majiang/web-table-v3.test.ts`（过样式合同 + 既有胡主路径钩子）

**Interfaces:**
- Consumes: 类名 `action-seal` / `action-pass` / `action-main-path` / `action-primary` / `action-secondary-choice`；变量 `--gold-1` / `--gold-2`
- Produces: 规格 §5 尺寸/填色；「过」`margin-inline-start` 拉开空隙；非胡主路径不为网页镀金大钮；胡主路径保持金填最大印

视觉合同（实现时对齐，数值可 ±4px，但关系必须成立：胡 > 碰杠吃 > 过）：

| 角色 | 尺寸约 | 填色 | 边 | 字色 |
|------|--------|------|----|------|
| 胡（主） | ≥96×56，字约 22px | `--gold-1` → `--gold-2` | 金色 | `#1b1306` |
| 吃碰杠（可点） | ≥72×44，字约 16–18px | 深绿褐暗底 | 金边约 35% 透明 | 浅米字 |
| 过 | ≤64×40，字约 14–16px | 更深、无金光晕 | 弱金边或冷灰边 | 偏冷浅字 |

- [ ] **Step 1: 印章条与兄弟印基线（若已有 `.action-btn.action-seal` 暗底规则则收敛而非另起一套）**

确保桌面默认下：

```css
.action-seal-bar {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 12px;
}

.action-btn.action-seal {
  --seal-h: 44px;
  --seal-min-w: 72px;
  min-height: 44px;
  min-width: 72px;
  padding: 0 14px;
  font-size: 16px;
  border-radius: 10px;
  letter-spacing: 0.12em;
  color: #f3ead2;
  background: linear-gradient(180deg, #1c3328, #0f1c16);
  border: 1px solid rgba(244, 214, 138, 0.35);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.08),
    0 6px 12px rgba(0, 0, 0, 0.35);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}

/* 去掉印章上的网页高光条，避免镀金网页钮感 */
.action-btn.action-seal::after {
  content: none;
}
```

- [ ] **Step 2: 「过」小号更暗 + 右移空隙；且不得吃到主路径金填**

将笼统的 `.action-pass` / 把 pass 绑在与 peng/gang 同尺寸的规则拆开，改为：

```css
.action-btn.action-seal.action-pass,
.action-btn.action-seal[data-action-id="pass"] {
  --seal-h: 40px;
  --seal-min-w: 56px;
  min-height: 40px;
  min-width: 56px;
  max-width: 64px;
  padding: 0 10px;
  font-size: 14px;
  margin-inline-start: 20px;
  color: #c8d0dc;
  background: linear-gradient(180deg, #15201c, #0a1210);
  border: 1px solid rgba(160, 175, 190, 0.35);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.04),
    0 4px 10px rgba(0, 0, 0, 0.4);
  text-shadow: none;
}

/* 防御：即便误加 main-path，过也不镀金（逻辑层已禁止，CSS 双保险） */
.action-btn.action-seal.action-pass.action-main-path,
.action-btn.action-seal.action-pass.action-primary,
.action-btn.action-seal[data-action-id="pass"].action-main-path,
.action-btn.action-seal[data-action-id="pass"].action-primary {
  background: linear-gradient(180deg, #15201c, #0a1210);
  border-color: rgba(160, 175, 190, 0.35);
  color: #c8d0dc;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.04),
    0 4px 10px rgba(0, 0, 0, 0.4);
}
```

从「peng/gang/pass 共用」选择器列表里**删掉** pass（避免过被抬到 72×44 兄弟尺寸）。

- [ ] **Step 3: 胡主路径金印；非胡主路径保持中号暗印醒目（非网页金属大钮）**

保留并收紧（特异性压过通用 `.action-main-path` 金属大钮）：

```css
/* 非胡主路径：中号醒目暗印，不用大块镀金 */
.action-btn.action-seal.action-main-path:not([data-action-id="hu"]),
.action-btn.action-seal.action-primary:not([data-action-id="hu"]) {
  min-width: 80px;
  min-height: 48px;
  font-size: 18px;
  color: #f8f0dc;
  background: linear-gradient(180deg, #243d32, #13241c);
  border: 1.5px solid rgba(244, 214, 138, 0.55);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.1),
    0 0 0 1px rgba(90, 70, 30, 0.35),
    0 8px 16px rgba(0, 0, 0, 0.4);
}

.action-btn.action-seal[data-action-id="hu"].action-main-path,
.action-btn.action-seal[data-action-id="hu"].action-primary,
.action-btn[data-action-id="hu"].action-main-path,
.action-btn[data-action-id="hu"].action-primary {
  --seal-h: 56px;
  --seal-min-w: 96px;
  min-width: 96px;
  min-height: 56px;
  padding: 0 18px;
  font-size: 22px;
  background: linear-gradient(180deg, var(--gold-1), var(--gold-2));
  color: #1b1306;
  border-color: var(--gold-1);
  text-shadow: 0 1px 0 rgba(255, 245, 210, 0.55);
  box-shadow: 0 8px 18px rgba(216, 159, 64, 0.45);
}
```

移动端媒体查询中同步：过更小、胡主路径仍最大；过保留 `margin-inline-start`（可略减为 `12px`）。

- [ ] **Step 4: 跑挂测全绿**

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: 全部 PASS（含胡主路径钩子与过样式合同）。

- [ ] **Step 5: Commit（仅当用户要求提交时）**

```bash
git add docs/majiang/web-ui-prototype/styles.css tests/majiang/web-table-v3.test.ts
git commit -m "$(cat <<'EOF'
样式：响应窗印章合同，过暗小靠右且不镀金

EOF
)"
```

---

### Task 5: 人工一眼验收（Agent 不得自批视觉）

**Files:**
- Read-only: 原型 `docs/majiang/web-ui-prototype/`（本地打开或既有预览方式）
- 不改代码，除非一眼失败则回 Task 2–4

**Interfaces:**
- Consumes: 规格 §7 验收 1–4
- Produces: 人批结论（通过 / 打回）；自动化绿 ≠ 视觉通过

- [ ] **Step 1: 确认挂测仍绿**

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: PASS

- [ ] **Step 2: 人工对照下表（截图或实机一眼）**

| 场景 | 须看见 |
|------|--------|
| 仅能吃 | 「吃」醒目、「过」暗小靠右，无金色「过」 |
| 能胡 | 「胡」最大金印；其他兄弟印更小 |
| 能碰不能胡 | 「碰」中号醒目印，「过」暗 |
| 整体 | 不再像网页工具条圆角镀金钮；贴手牌上方印章条 |

- [ ] **Step 3: 人批通过后，可将规格文首状态改为「实现完成，待视觉人批归档」；Agent 不得自行宣称视觉冲顶通过**

---

## Self-Review（写计划时已核对）

| 规格条款 | 对应任务 |
|----------|----------|
| §2 印章气质 / 主次 / 过永远次级 / 布局 | T2–T4 |
| §3 硬不做 | Global Constraints |
| §4 主路径 胡>碰>杠>吃，过永不主 | T1 断言 + T2 |
| §5 视觉合同与顺序 | T3 DOM + T4 CSS |
| §6 四文件落点 | File Structure |
| §7 验收 | T1/T5 自动化 + T5 人工 |
| §8 范围边界 | Global Constraints；无桌心/大厅/结果页任务 |
| 出牌阶段不改 | T2 明确不改 `player_turn` |

无 TBD/「类似 Task N」占位；类型名与现网 `getPhasePrimaryActionId` / `getResponseVisibleActionIds` / `action-main-path` 一致。
