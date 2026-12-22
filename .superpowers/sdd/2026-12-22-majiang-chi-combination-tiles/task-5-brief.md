### Task 5: 牌组视觉 · 目标张高亮 · 「过」可读

**Files:**
- Modify: `docs/majiang/web-ui-prototype/styles.css`（`.action-seal-bar` 后追加牌组规则；改「过」桌面与窄屏块）
- Test: `tests/majiang/web-table-v3.test.ts`

**Interfaces:**
- Consumes: Task 3 产出的 class：`chi-combination-btn`、`chi-combination-tile`、`chi-combination-tile--called`、`tile-asset--chi-choice`
- Produces: 浅金细边整组按钮；小牌约为手牌六到七成；被吃张金边轻抬；`:focus-visible` 金边；「过」`font-size: 16px`、`min-height: 44px`，仍非金色主填

手牌现状：`.tile` 宽 `clamp(58px, 4.2vw, 76px)`、`min-height: 88px`；手牌图集 `.tile-asset--hand .tile-atlas` 为 `52×70`。六到七成取宽 `44px`、高 `60px`，图集 `34×46`。

- [ ] **Step 1: 在 `.action-seal-bar { ... }` 规则块之后追加**

```css
.chi-combination-choices {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: center;
  gap: 8px;
}

.chi-combination-choices.hidden {
  display: none !important;
}

.chi-combination-btn {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  padding: 4px 6px 6px;
  border-radius: 8px;
  border: 1px solid rgba(232, 197, 122, 0.72);
  background: rgba(12, 22, 18, 0.35);
  cursor: pointer;
}

.chi-combination-btn:hover:not(:disabled) {
  transform: translateY(-2px);
}

.chi-combination-btn:focus-visible {
  outline: 2px solid var(--gold-2);
  outline-offset: 2px;
}

.chi-combination-btn:disabled {
  cursor: default;
  opacity: 0.7;
}

.chi-combination-tile {
  position: relative;
  width: 44px;
  min-height: 60px;
  border-radius: 6px 6px 4px 4px;
  border: 1px solid #c8b894;
  background: linear-gradient(180deg, var(--tile-face-cream) 0%, #f4e7cd 68%, var(--tile-face-base) 100%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 3px 2px 6px;
}

.chi-combination-tile .tile-text-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
}

.tile-asset--chi-choice .tile-atlas {
  width: 34px;
  height: 46px;
}

.tile-asset--chi-choice .tile-sprite {
  width: 28px;
  height: 38px;
}

.chi-combination-tile--called {
  border-color: rgba(232, 186, 72, 0.95);
  box-shadow: 0 0 0 1px rgba(232, 186, 72, 0.7);
  transform: translateY(-3px);
}

@media (max-width: 720px) {
  .action-seal-bar {
    flex-wrap: wrap;
  }

  .chi-combination-choices {
    flex-basis: 100%;
  }
}
```

窄屏「过」必须仍可见：不要给 `.action-pass` 加 `display: none`。

- [ ] **Step 2: 放大「过」，仍禁止镀金**

把桌面「过」规则：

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
  ...
  color: #c8d0dc;
```

改为：

```css
.action-btn.action-seal.action-pass,
.action-btn.action-seal[data-action-id="pass"] {
  --seal-h: 44px;
  --seal-min-w: 72px;
  min-height: 44px;
  min-width: 72px;
  max-width: none;
  padding: 0 14px;
  font-size: 16px;
  margin-inline-start: 20px;
  color: #e8eef6;
  background: linear-gradient(180deg, #15201c, #0a1210);
  border: 1px solid rgba(160, 175, 190, 0.45);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.04),
    0 4px 10px rgba(0, 0, 0, 0.4);
  text-shadow: none;
}
```

同步改防御块 `.action-pass.action-main-path` / `.action-primary`，尺寸与字号与上面一致，背景仍用暗底，**不得**写入 `var(--gold-1)`。

窄屏（约 4368 行）「过」从 `font-size: 13px; min-height: 36px` 提到 `font-size: 16px; min-height: 44px`，颜色同样改成 `#e8eef6`。

- [ ] **Step 3: 跑挂测，确认 Task 1 合同全绿**

Run:

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: PASS（含既有胡主路径、过不镀金、可见序）。

- [ ] **Step 4: Commit（仅当用户明确要求时）**

```bash
git add docs/majiang/web-ui-prototype/styles.css
git commit -m "$(cat <<'EOF'
style: 吃牌组浅金细边，过钮恢复可读且不镀金

EOF
)"
```

---

