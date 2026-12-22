# Task 1 Report: 源码合同 · 牌组直选与调试注先红

**Status:** DONE_WITH_CONCERNS  
**Branch:** `feat/majiang-chi-combination-tiles`  
**Commits:** none（简报 Step 3 被覆盖：用户未要求提交；仓库策略默认不主动提交）  
**Date:** 2026-12-22

## What I implemented

只改 `tests/majiang/web-table-v3.test.ts`，按 brief 原文锁定新合同，**不改** `index.html` / `app.js` / `styles.css` / `ui-copy.js`，也不改 `src/majiang/core/`。

- 整段替换 `印章条 DOM 视觉序`：胡碰杠之后必须是 `#chiCombinationChoices`（`aria-label="吃法牌组"`），过仍靠右。
- 在同一 `describe('CAP-T3 / MJ-T3-CENTER-01 / MJ-T3-TILE-01'`、过钮样式合同之后追加 5 条：
  - 吃组开窗即渲染实体牌，禁止吃法文字两步
  - 响应窗能吃时隐藏吃钮，且一组吃也必须带下标 0
  - 多组吃时 Enter 不得擅自选定一组
  - 过钮可读下限：字号 ≥ 16px，高度接近碰杠（44px），且不镀金
  - 吃组浅金细边且焦点不用网页蓝框
- 整段替换 F-Table `牌山空可读；响应窗 GD-CONV 暂定注诚实标注` → `牌山空可读；正式对局不露 GD-CONV 调试注`
- 既有「胡钮主路径」「过不镀金」「可见序胡碰杠吃过」保留未改。

未追加 brief 以外用例，未重构测试文件。

## What I tested

命令（brief Step 2，收工前完整跑一次）：

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

结果：**24 passing, 8 failing**。

### 新/改合同全部 RED（符合预期）

| 用例 | 首条失败断言 | 为何预期红 |
| --- | --- | --- |
| 印章条 DOM 视觉序：胡碰杠之后是吃组槽，过仍靠右 | `expected 864 to be below 788`（槽在过之后） | 现网 `#chiCombinationChoices` 在「过」之后，且 `aria-label="吃法选择"` |
| 吃组开窗即渲染实体牌，禁止吃法文字两步 | 缺 `function renderChiCombinationChoices` | 现网仍是「吃法${idx+1}」文字两步 |
| 响应窗能吃时隐藏吃钮，且一组吃也必须带下标 0 | 能吃时未把吃钮 `hidden-by-phase` | 现网能吃仍露出吃钮；单组吃可不带下标 |
| 多组吃时 Enter 不得擅自选定一组 | 缺 `先选一组牌` | 现网 Enter 未拦截多组吃 |
| 过钮可读下限：字号不低于兄弟印 16px，高度接近碰杠 | pass 块无 `font-size: 16px` | 现网过钮 `font-size: 14px` / `min-height: 40px` |
| 吃组浅金细边且焦点不用网页蓝框 | CSS 无 `.chi-combination-btn` | 现网无牌组样式 |
| 牌山空可读；正式对局不露 GD-CONV 调试注 | 仍有 `conventionNote.classList.toggle("hidden", scope !== "response")` | 现网响应窗一律露出调试注 |

### 既有合同仍绿

- `胡钮具备主路径类钩子`
- `过钮印章样式合同：小号暗印且无主路径镀金钩子绑在 pass 上`
- `响应窗可见动作序为胡碰杠吃过（过在末）`

### 既有红（范围外，未修）

- `副露牌面给出确定高度，避免图集百分比高度塌成空白`（develop 上已红，本任务不修）

## TDD Evidence

### RED

**Command:**

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

**Relevant failing output (excerpt):**

```
    1) 印章条 DOM 视觉序：胡碰杠之后是吃组槽，过仍靠右:
      AssertionError: expected 864 to be below 788

    2) 吃组开窗即渲染实体牌，禁止吃法文字两步:
     AssertionError: expected 'const {\n  ACTION_ORDER,\n  createTab…' to match /function renderChiCombinationChoices/

    3) 响应窗能吃时隐藏吃钮，且一组吃也必须带下标 0:
     AssertionError: expected '…' to match /actionId === ["']chi["'][\s\S]{0,200}hidden-by-phase|chiCombinations[\s\S]{0,400}hidden-by-phase/

    4) 多组吃时 Enter 不得擅自选定一组:
     AssertionError: expected '…' to match /先选一组牌/

    5) 过钮可读下限：字号不低于兄弟印 16px，高度接近碰杠:
     AssertionError: expected '.action-btn.action-seal.action-pass,\…' to match /font-size:\s*16px/

    6) 吃组浅金细边且焦点不用网页蓝框:
     AssertionError: expected ':root {\n  --bg-0: #05080c;\n  --bg-1…' to match /\.chi-combination-btn/

    8) 牌山空可读；正式对局不露 GD-CONV 调试注:
     AssertionError: expected '…' not to match /conventionNote\.classList\.toggle\(\s*["']hidden["']\s*,\s*scope !== ["']response["']\s*\)/

  24 passing (45ms)
  8 failing
```

**Why failure was expected:** 产品/UI 尚未按新规格改。当前原型仍是两步文字吃法、吃钮可见、过钮偏小、正式对局露 GD-CONV 注、吃组槽排在过之后。失败来自合同未落地，不是测试笔误。本任务按 TDD 只做到 RED，GREEN 留给 Task 2–5。

## Files changed

| File | Change |
| --- | --- |
| `tests/majiang/web-table-v3.test.ts` | 替换 2 条合同 + 新增 5 条合同（brief 原文） |
| `.superpowers/sdd/2026-12-22-majiang-chi-combination-tiles/task-1-report.md` | 本报告 |

未改产品文件。工作区原有无关 diff（`.superpowers/sdd/.gitignore`、未跟踪的 spec/plan）未并入本任务改动。

## Self-review findings

- **Completeness:** brief Step 1 三段替换/追加均按原文落地；Step 2 已跑并采到 RED；Step 3 按覆盖要求跳过。
- **Quality:** 沿用本文件「读 HTML/CSS/JS 字符串合同」写法，未重构。
- **YAGNI:** 未加 brief 外用例，未改产品。
- **Contracts:** 新断言对准规格：槽位序与 aria-label、实体牌渲染、隐藏吃钮、单组下标 0、Enter 不擅自选组、过钮 16px/44px 不镀金、牌组浅金焦点、正式局不露调试注。
- **Keep-green:** 胡主路径、过不镀金、可见序仍在且仍绿。

## Issues / concerns

1. **Enter 截取可能过早：** 现网 Enter 分支里，出牌路径已有 `event.preventDefault(); return;`。测试用非贪婪截到**第一次**该序列。Task 4 若把「先选一组牌」写在第一次 `preventDefault+return` **之后**，即便 JS 已含该文案，`enter![0]` 仍可能截不到。实现时需把多组吃守卫放进截取窗口，或保证窗口覆盖该守卫。本任务按 brief 原文，未改测试。
2. **过钮样式合同名称仍写「小号暗印」：** 新「过钮可读下限」要求 16px/44px，与旧名称语义可能打架。旧用例本身只锁选择器、不镀金、右移，本次仍绿；是否改旧用例名/口径不在 Task 1。
3. **隐藏吃钮正则是近距字符串合同：** 实现时 `actionId === "chi"` 与 `hidden-by-phase` 需落在 200 字符内，或 `chiCombinations` 与 `hidden-by-phase` 落在 400 字符内。
4. **调试注合同不再强制 ui-copy 保留 GD-CONV 字面：** 按 brief 替换后，F-Table 改为盯 app.js 的 `IS_ACCEPTANCE_MODE` 与 toggle 条件。调试句可留在 ui-copy，正式对局不得露出。
5. **既有「副露牌面给出确定高度」仍红：** 与本任务无关，未修。

## Commit

**No commit created**（per plan/repo policy：用户未要求提交；简报 Step 3 被覆盖）。
