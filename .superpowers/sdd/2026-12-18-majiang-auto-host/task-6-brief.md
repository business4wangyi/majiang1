### Task 6: Web 开关贴槽（U1）

**Files:**
- Modify: `docs/majiang/web-ui-prototype/index.html`
- Modify: `docs/majiang/web-ui-prototype/app.js`
- Modify: `docs/majiang/web-ui-prototype/view-model-adapter.js`
- Modify: `docs/majiang/web-ui-prototype/styles.css`
- Test: `tests/majiang/web-table-v3.test.ts`（源码/HTML 合同）

**Interfaces:**
- Consumes: 快照 `autoHost` / `canEnableAutoHost`；`submitAction` / handler payload
- Produces: 手牌标题旁「托管」开关；托管中禁手牌点击；未可开灰显

- [ ] **Step 1: 写失败测试（DOM / 文案 / 禁点）**

在 `web-table-v3.test.ts` 追加：

```typescript
  it('手牌标题旁有托管开关，文案为托管且不含立直', () => {
    expect(html).to.match(/id="autoHostToggle"/);
    expect(html).to.match(/托管/);
    expect(html).to.not.match(/立直/);
    const head = html.match(/class="hand-head"[\s\S]*?<\/div>/);
    expect(head?.[0] || '').to.match(/autoHostToggle/);
  });

  it('app.js：托管中禁止手牌出牌点击', () => {
    const js = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');
    expect(js).to.match(/autoHost/);
    expect(js).to.match(/canEnableAutoHost/);
    // 点击手牌路径须读取 autoHost 并 early-return
    expect(js).to.match(/autoHost[\s\S]{0,200}return/);
  });
```

- [ ] **Step 2: 跑测确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts --grep "托管" -v`  
Expected: FAIL

- [ ] **Step 3: 实现 UI**

`index.html` 手牌头：

```html
          <div class="hand-head">
            <span>你的手牌</span>
            <label class="auto-host-toggle" title="听牌后可托管">
              <input id="autoHostToggle" type="checkbox" />
              <span>托管</span>
            </label>
            <span id="actionReason" class="action-reason"></span>
          </div>
```

`view-model-adapter.js` 的 return 增加：

```javascript
      autoHost: Boolean(source.autoHost),
      canEnableAutoHost: Boolean(source.canEnableAutoHost),
```

`app.js`：

1. 渲染时同步开关：

```javascript
function renderAutoHostToggle(model) {
  const el = document.getElementById("autoHostToggle");
  if (!el) return;
  el.checked = Boolean(model.autoHost);
  const canOn = Boolean(model.canEnableAutoHost);
  // 已开时可关；未开时仅 canEnable 可点
  el.disabled = model.autoHost ? false : !canOn;
  el.setAttribute("aria-disabled", el.disabled ? "true" : "false");
  el.parentElement && el.parentElement.classList.toggle("is-disabled", el.disabled);
}
```

在主 `rerender` / `renderTable` 调用链里调用 `renderAutoHostToggle(model)`。

2. 监听 change（只绑一次）：

```javascript
function bindAutoHostToggle() {
  const el = document.getElementById("autoHostToggle");
  if (!el || el.dataset.bound === "1") return;
  el.dataset.bound = "1";
  el.addEventListener("change", () => {
    const enabled = Boolean(el.checked);
    submitAutoHost(enabled);
  });
}

async function submitAutoHost(enabled) {
  const handler = appState.actionHandler || defaultActionHandler;
  appState.submitting = true;
  rerender();
  try {
    const result = await handler({
      actionId: "auto_host",
      payload: { enabled },
      model: getCurrentViewModel(),
    });
    if (!result.ok) {
      // 恢复 checkbox
      const el = document.getElementById("autoHostToggle");
      if (el) el.checked = Boolean(appState.tableSnapshot && appState.tableSnapshot.autoHost);
      showToast((result.error && result.error.message) || "托管切换失败", "error");
      if (result.snapshot || result.nextModel) {
        appState.tableSnapshot = result.snapshot || result.nextModel;
      }
      return;
    }
    appState.tableSnapshot = result.nextModel;
  } finally {
    appState.submitting = false;
    rerender();
  }
}
```

3. `renderHand` 点击：在 `canDiscard` 判断处增加：

```javascript
  const hosting = Boolean(model.autoHost);
  const canDiscard =
    !hosting &&
    model.phase === "player_turn" &&
    (model.availableActions || []).some((a) => a.id === "discard" && a.available);
```

托管中按钮可加 `disabled` / `aria-disabled`。

4. `defaultActionHandler` 对 demo 模式：

```javascript
  if (actionId === "auto_host") {
    next.autoHost = Boolean(payload && payload.enabled);
    return { ok: true, nextModel: next };
  }
```

`styles.css` 最小：

```css
.auto-host-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  margin-left: 0.75rem;
  font-size: 0.85rem;
  user-select: none;
}
.auto-host-toggle.is-disabled {
  opacity: 0.45;
}
```

- [ ] **Step 4: 跑测确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts --grep "托管" -v`  
Run: `npx mocha -r ts-node/register tests/majiang/auto-host.test.ts -v`  
Expected: PASS

- [ ] **Step 5: Commit（仅当用户要求）**

```bash
git add docs/majiang/web-ui-prototype/index.html docs/majiang/web-ui-prototype/app.js docs/majiang/web-ui-prototype/view-model-adapter.js docs/majiang/web-ui-prototype/styles.css docs/majiang/web-ui-prototype/api-bridge.js tests/majiang/web-table-v3.test.ts tests/majiang/auto-host.test.ts
git commit -m "$(cat <<'EOF'
feat(majiang): 手牌旁托管开关贴槽

EOF
)"
```

---

## Self-Review（写计划后自检）

| 规格条目 | 对应 Task |
|----------|-----------|
| §2 仅已听可开 / API 400 | Task 2 |
| §2 托管代打至 hu/draw | Task 3–4 |
| §2 仅托管才自动胡 | Task 2 未开用例 + Task 3 开后用例 |
| §2 响应窗不能胡自动过 | Task 4 `ting-peng-ready` |
| §2 可关 | Task 4 关停用例 |
| §2 分层 UI 不重写 core | Global + Task 6 只读快照 |
| §6 快照字段 | Task 1 |
| §6 元动作 / 立刻跑环 | Task 2–3 |
| §7 UI 位置与文案 | Task 6 |
| §9 六条验收 | Task 4 收口 |
| §10 不做复盘/AUTO_PLAY/冲顶 | Global Constraints |

占位符扫描：无 TBD；夹具牌面若向听断言失败，计划已要求「微调牌面、不改 core」。

类型一致性：`autoHost` / `canEnableAutoHost` / `enabled` / `auto_host` / `pickDiscardIndex` / `runAutoHostLoop` / `tryAutoHostOneStep` 全文统一。

---

## 风险与回滚

| 风险 | 等级 | 回滚 |
|------|------|------|
| 托管环与 `advanceAiUntilHumanOrEnd` 重入 / 死循环 | 高 | guard 500；单测开托管必终局；回滚 Session 环提交 |
| 夹具牌面向听不为 0 | 中 | 只改夹具牌面 |
| 关托管与空山流局竞态导致关停用例不稳 | 中 | 用 `ting-peng-ready` 路径测关；或环内检查 `autoHost` 每步 |

---

Plan complete and saved to `docs/superpowers/plans/2026-12-18-majiang-auto-host.md`.

**执行方式二选一：**

1. **Subagent-Driven（推荐）** — 每个 Task 新开子代理，Task 间人工/父代理复核  
2. **Inline Execution** — 本会话按 `executing-plans` 连续执行，设检查点  

选哪种？
