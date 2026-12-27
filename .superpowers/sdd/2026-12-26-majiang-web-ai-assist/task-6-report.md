# Task 6 实施与验证报告：Playwright E2E 接入、全量门禁验证与人工验收静帧准备

- 日期：2026-12-27
- 覆盖功能：`PF-LOB-14`、`PF-TBL-28`、`PF-API-09`（保持 `📋 规划` 态，未提前翻转 `✅`，待人工视觉验收签字）
- 视觉金标目录（`docs/majiang/design-freeze/stage-b-*`）：未改动
- 夹具唯一事实源：全部经 API 按夹具名注入（`ting-discard-ready` / `chi-multi-ready` / `peng-ready`），未在测试侧复制造局逻辑

## 1. 代码变更清单

| 文件 | 变更说明 |
| --- | --- |
| `scripts/test/majiang-web-e2e-catalog.js` | 在 `smoke` 层新增 `E21`（`AI 辅助指引与不限时`，runner: `aiAssistFlow`，fixture: `ting-discard-ready`） |
| `scripts/test/majiang-web-e2e.js` | 实现 `assertAiAssistFlowViaUi` 并注册到 `RUNNERS.aiAssistFlow`，覆盖任务简报全部 4 项断言（大厅默认态与 `ting-discard-ready` 首屏态；理由卡展开 Top-3 去重候选、点选抬牌不减手牌数、`Escape` 收起；`chi-multi-ready` / `peng-ready` 推荐动作 `.action-ai-badge` 且 `pass` 永不为主印；`#disableAiAssistBtn` / `#enableAiAssistBtn` 局内切换） |
| `tests/majiang/web-e2e-catalog.test.ts` | 同步目录守卫断言至 `E01–E21`（`smoke` 含 `E21`，`full` 共 21 项） |
| `.cursor/rules-sources/majiang-web-e2e-matrix.md` | 同步人读 E2E 矩阵源，补齐 `E20` 与 `E21` |
| `docs/majiang/web-ui-prototype/app.js` | 修复 `window.__majiangE2e.discardFirst()` 传入 `{ confirmedGhostDiscard: true }`，消除 `E04` 随机鬼牌局 `selfHand[0]` 恰为鬼牌时触发确认弹窗导致的 `waitForResponse` 随机超时（不影响真实玩家点击鬼牌的二次确认保护） |
| `docs/majiang/web-ui-prototype/styles.css` | 视觉自检发现 `#aiAdviceDetail` 原文档流展开会将 `#handTiles` 顶出 900px 首屏并压住响应窗角标；调整为相对 `.table-bottom-anchor` 向上绝对定位浮层（桌面 `bottom: calc(100% + 38px)`、移动 `bottom: calc(100% + 22px)`），展开时手牌、双角标与响应窗动作钮同时清晰可见 |

## 2. 全量门禁验证结果（最终代码态，全部 Exit Code 0）

### 2.1 `npm run test:unit`
- Exit code: `0`
- Verbatim summary:
```text
  3564 passing (1s)
```

### 2.2 `npm run test:integration`
- Exit code: `0`
- Verbatim summary:
```text
  API AI 辅助指引集成测试
    ✔ POST /games 支持 aiProfile + enableAiAssist + turnTimeoutMs=0 并下发 aiAdvice
    ✔ POST /games/:id/actions 支持 ai_assist 局内开关且不增加复盘节点
    ✔ 非法 aiProfile 或非法 enableAiAssist 应返回 400
    ✔ 开启托管后 aiAdvice 应被抑制为 null
    ✔ GameSession.create 传入 aiProfile=p1_enhanced 时同步 3 名 AI 对手策略与参数
    ✔ peng-ready 与 chi-multi-ready 响应窗快照返回合法的 response_window aiAdvice
    ✔ ai_assist 非布尔 enabled 或终局后切换返回 400 且不脏写状态


  145 passing (16s)
```

### 2.3 `npm run test:gate`
- Exit code: `0`
- Verbatim summary:
```text
[majiang-dual-smoke] pass=4 skip=0 fail=0
  PASS MJ-ACC-API-01
  PASS MJ-ACC-WEB-01
  PASS MJ-ACC-WEB-02
  PASS MJ-ACC-DUAL-01
report: /Users/felix/Desktop/AIUse/majiang/majiang1/.tmp/acceptance/majiang-dual-smoke.json
==> Stage2: web e2e smoke

> majiang@1.0.0 majiang:web:e2e
> MAJIANG_E2E_SUITE=smoke node scripts/test/majiang-web-e2e.js

majiang-web-e2e ok: {"suite":"smoke","summary":{"pass":10,"fail":0,"defer":0,"skip":0},"timingsMs":{"E01":1681,"E02":2652,"E03":1099,"E04":2867,"E05":0,"E06":768,"E07":763,"E08":768,"E19":1655,"E21":1858,"total":14112}}
==> verify_test_gate: PASS
提示: 视觉金标观察口径请另跑 npm run majiang:web:visual 或 npm run regression:web
人工档: 见 docs/testing/manual-test-checklist.md ；可用 bash scripts/test/check_manual_test_scope.sh
```

### 2.4 `npm run majiang:web:e2e`
- Exit code: `0`
- Verbatim output:
```text
> majiang@1.0.0 majiang:web:e2e
> MAJIANG_E2E_SUITE=smoke node scripts/test/majiang-web-e2e.js

majiang-web-e2e ok: {"suite":"smoke","summary":{"pass":10,"fail":0,"defer":0,"skip":0},"timingsMs":{"E01":1817,"E02":2651,"E03":1146,"E04":2889,"E05":0,"E06":777,"E07":764,"E08":764,"E19":1469,"E21":1685,"total":13963}}
```

### 2.5 `bash scripts/test/check_manual_test_scope.sh docs/majiang/web-ui-prototype/app.js docs/majiang/web-ui-prototype/styles.css src/majiang/session/game-session.ts`
- Exit code: `0`
- Verbatim output:
```text
人工范围提示（Agent 不代签；清单: docs/testing/manual-test-checklist.md）
- MJ-MAN-02/03/04/05/08 ← docs/majiang/web-ui-prototype/app.js (Web UI / 设计冻结 / U2)
- MJ-MAN-02/03/04/05/08 ← docs/majiang/web-ui-prototype/styles.css (Web UI / 设计冻结 / U2)
请在 PR 中提示上述编号，由真人签字并附证据路径。
```

## 3. 人工视觉验收静帧证据（真实浏览器 + 临时实跑 API 服务，截图后已干净关闭服务）

| 静帧路径 | 视口与场景 | 视觉核验要点 |
| --- | --- | --- |
| `docs/majiang/acceptance/2026-12-26-web-ai-assist/lobby-desktop-1440.png` | 1440×900 桌面大厅 | `#lobbyAiConfig` 默认选中「新 AI · 增强版」，「AI 辅助指引」与「不限时思考」均勾选 |
| `docs/majiang/acceptance/2026-12-26-web-ai-assist/table-advice-expanded-1440.png` | 1440×900 `ting-discard-ready` | `#turnTimer` 隐藏；手牌「东风」同时显示左上「听」+ 右上「荐」双角标互不重叠；`#aiAdviceBar` 与展开的 `#aiAdviceDetail`（Top-3 候选）均完整可见 |
| `docs/majiang/acceptance/2026-12-26-web-ai-assist/response-window-advice-1440.png` | 1440×900 `chi-multi-ready` | 推荐的「三万·四万·五万」吃牌组带金边与「荐」角标，无遮挡；「过」按钮保持深色次钮态非主印；`#aiAdviceDetail` 完整可见 |
| `docs/majiang/acceptance/2026-12-26-web-ai-assist/table-advice-mobile-390.png` | 390×844 移动端 `ting-discard-ready` | 窄屏单行 `#aiAdviceBar`、`#aiAdviceDetail` 内滚卡、`#tingBar` 及手牌双角标均在首屏清晰可见 |

## 4. 人工验收待签项（Agent 不代签）

- 命中人工测试清单编号：`MJ-MAN-02`、`MJ-MAN-03`、`MJ-MAN-04`、`MJ-MAN-05`、`MJ-MAN-08`（详见 `docs/testing/manual-test-checklist.md`）。
- 需由真人在浏览器/静帧人工验收通过后，再将 `docs/product/majiang-feature-catalog.md` 中的 `PF-LOB-14`、`PF-TBL-28`、`PF-API-09` 由 `📋 规划` 更新为 `✅` 并执行提交。
