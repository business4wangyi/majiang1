# Task 4 实施与验证报告：Web 大厅配置条与前后端桥接透传

- **状态**：DONE
- **任务范围**：大厅 AI 配置条（`#lobbyAiConfig`）、`ui-copy.js` 辅助文案词典、`view-model-adapter.js` 快照与默认大厅状态透传、`api-bridge.js` 开局参数与 `ai_assist` 动作桥接、`app.js` 事件绑定/离线降级/「再来一局」继承、`styles.css` 商业大厅绿毡金边视觉与桌面/移动端响应式适配。
- **范围边界确认**：未实现 Task 5 的牌桌内 `#aiAdviceBar`、`#aiAdviceDetail` 或手牌/动作「荐」标；未执行 `git commit` 或 `git push`。

---

## 1. 修改文件清单

| 文件 | 变更摘要 |
|---|---|
| `docs/majiang/web-ui-prototype/index.html` | 在 `#lobbyPage` 内模式卡片与「规则与其它」折叠面板之间新增 `#lobbyAiConfig`：三选一分段按钮 `#aiProfileGroup`（`p1_enhanced` 默认 `aria-pressed="true"` / `p1_ev` / `legacy`）、说明文案「同时作为你的军师与对手策略」、以及两个默认勾选开关 `#lobbyAiAssistToggle`（「AI 辅助指引」）与 `#lobbyNoTimeoutToggle`（「不限时思考」）。 |
| `docs/majiang/web-ui-prototype/styles.css` | 新增 `.lobby-ai-config`、`.ai-profile-segment`、`.ai-profile-btn`、`.lobby-ai-hint`、`.lobby-ai-switches`、`.lobby-ai-switch` 样式，沿用大厅绿毡/黑透底/金边（`#ffc24a` / `#ffe7b0`）视觉体系；同步微调 `@media (max-width: 860px)` 移动端间距与主按钮内边距，确保 390×844 首屏内 `#startGameBtn` 不溢出视口。 |
| `docs/majiang/web-ui-prototype/ui-copy.js` | 新增 `aiAssist` 文案词典并导出：档位标签（`profiles`）、说明与开关文案、攻守徽标（`attack`/`cautious`/`defense` → `进攻`/`谨慎`/`防守`）、风险标签（`safe`/`medium`/`high` → `安全`/`中`/`高危`）及按钮与徽标文本（`看理由`/`收起理由`/`辅助：开`/`开启 AI 辅助`/`荐`）。 |
| `docs/majiang/web-ui-prototype/view-model-adapter.js` | `createTableViewModelFromSnapshot` 透传 `aiProfile`（默认 `'legacy'`）、`aiAssistEnabled`（布尔化）、`aiAdvice`（对象或 `null`）；`createDefaultLobbyState` 新增 `aiProfile: 'p1_enhanced'`、`enableAiAssist: true`、`noTimeout: true`；`createDefaultTableSnapshot` 补齐离线演示默认字段。 |
| `docs/majiang/web-ui-prototype/api-bridge.js` | `apiGameCreationHandler` 在 `POST /games` 中透传 `aiProfile`、`enableAiAssist`，并在 URL 未提供 `?turnTimeoutMs=` 且 `ctx.lobby.noTimeout` 为真时设置 `turnTimeoutMs: 0`（URL `?turnTimeoutMs=` 始终优先）；`apiActionHandler` 支持 `actionId === 'ai_assist'` 并校验 `typeof payload.enabled === 'boolean'`。 |
| `docs/majiang/web-ui-prototype/app.js` | 新增 `selectLobbyAiProfile` 与 `syncLobbyFromCurrentTable`；在 `renderLobby` 中同步分段按钮选中态与两个复选框状态；在 `bindEvents` 绑定 `[data-ai-profile]`、`#lobbyAiAssistToggle`、`#lobbyNoTimeoutToggle` 事件；在 `restartBtn` 点击「再来一局」前同步当前对局 `aiProfile` 与 `aiAssistEnabled`（连同 `noTimeout` 一起继承）再调用 `createGame()`；在离线演示 `defaultGameCreationHandler` / `defaultActionHandler` 中支持 `aiProfile`、`aiAssistEnabled`、`aiAdvice` 与 `ai_assist` 动作。 |

---

## 2. 验证与测试证据

### 2.1 Web E2E 冒烟套件（`npm run majiang:web:e2e`）
- **结果**：PASS — `9 pass / 0 fail / 0 defer / 0 skip`（耗时 `12286 ms`）
- **覆盖用例**：`E01`（纯静态 fail-closed）、`E02`（prototypeDemo）、`E03`（结算四态）、`E04`（API 完整对局）、`E05`（非法出牌保护）、`E06`（碰牌）、`E07`（吃牌）、`E08`（胡牌计分）、`E19`（复盘与最近对局清空）。
- **关于默认 `noTimeout: true` 对现有 E2E 的影响**：经全量排查与实测，现有 Web E2E 冒烟用例均未依赖默认 15s 倒计时触发自动超时，全部 9 项零回归通过。

### 2.2 前端单元测试（Mocha）
- 命令：`npx mocha -r ts-node/register tests/majiang/web-lobby.test.ts tests/majiang/ui-copy.test.ts tests/majiang/web-result.test.ts tests/majiang/web-table-v3.test.ts`
- **结果**：`59 passing (71ms)`，0 failing。
- 过程中捕捉并修复 1 处契约约束：`web-result.test.ts` 正则要求 `restartBtn` 到 `createGame` 源码距离不超过 400 字符，已将同步逻辑提取为顶层函数 `syncLobbyFromCurrentTable()`，保持回调简洁并满足原契约。

### 2.3 桥接与适配器单元测试（Node VM 断言）
- 校验 `ui-copy.js` `aiAssist` 全部中文键值；
- 校验 `createDefaultLobbyState()` 默认值（`p1_enhanced` / `enableAiAssist: true` / `noTimeout: true`）与 `createTableViewModelFromSnapshot` 透传；
- 校验 `api-bridge.js`：
  - `noTimeout: true` 且无 URL 参数 → `POST /games` 含 `turnTimeoutMs: 0`；
  - `noTimeout: false` 且无 URL 参数 → `POST /games` 不带 `turnTimeoutMs`（由服务端默认 15s）；
  - URL `?turnTimeoutMs=5000` 且 `noTimeout: true` → `POST /games` 含 `turnTimeoutMs: 5000`（URL 优先）；
  - `ai_assist` 动作非布尔 `enabled` 被本地拦截返回 `ok: false`，合法布尔值正确提交 `{ id: 'ai_assist', enabled: false }`。
- **结果**：`ALL_UNIT_BRIDGE_CHECKS_PASSED`。

### 2.4 真浏览器 Playwright 布局与实时 API 联动实测
针对真实 `createMajiangApiApp({ servePrototype: true })` 执行 Chromium 实测：
- **桌面端（1440×900）**：`#lobbyAiConfig` 位于 `top=582..bottom=690 (h=108)`，`#startGameBtn` 位于 `top=795..bottom=860 (h=65)`，`860 <= 900`，首屏完整可见。
- **移动端（390×844）**：初测发现 `#startGameBtn` 底部在 `859px` 超出 `844px` 15px（主按钮后置样式覆盖了移动端内边距），补齐后置 `@media (max-width: 860px)` 紧凑规则后复测：`#lobbyAiConfig` 位于 `top=583..bottom=691 (h=108)`，`#startGameBtn` 位于 `top=786..bottom=838 (h=52)`，`838 <= 844`，首屏完整可见。
- **默认状态**：`[data-ai-profile="p1_enhanced"]` `aria-pressed="true"`，`#lobbyAiAssistToggle.checked === true`，`#lobbyNoTimeoutToggle.checked === true`。
- **实时开局 + 局内切换 +「再来一局」继承**：
  1. 大厅切至 `p1_ev` 开局 `?fixture=hu-ready` → 首局 `POST /games` 请求体：`{"enableGhost":true,"aiProfile":"p1_ev","enableAiAssist":true,"fixture":"hu-ready","turnTimeoutMs":0}`；
  2. 局内调用 `ai_assist`（`enabled: false`）→ 服务端快照返回 `{ aiAssistEnabled: false, aiProfile: "p1_ev" }`；
  3. 点胡结束并在结算弹窗点 `#restartBtn`（「再来一局」）→ 次局 `POST /games` 请求体：`{"enableGhost":true,"aiProfile":"p1_ev","enableAiAssist":false,"initialScores":{"东家(玩家)":2,"南家(AI)":-2,"西家(AI)":0,"北家(AI)":0},"fixture":"hu-ready","turnTimeoutMs":0}`，完整继承档位、局内辅助开关与不限时设置。
- **URL `?turnTimeoutMs=7000` 优先级实测**：`POST /games` 请求体含 `"turnTimeoutMs":7000`，正确覆盖大厅 `noTimeout: true`。
- **结果**：`ALL_PLAYWRIGHT_CHECKS_PASSED`。

---

## 3. Code Quality 评审修复报告

### 3.1 修复内容
1. **CSS 层叠顺序修复（Important）**：
   - 经全文核对 `docs/majiang/web-ui-prototype/styles.css`，`.lobby-stage`、`.lobby-main`、`.lobby-desk-hero`、`.lobby-modes`、`.lobby-mode`、`.lobby-footer`、`.lobby-cta-sub`、`.ai-profile-btn` 的基础声明全部在 541 行之前结束，之后无同名覆盖选择器。
   - 删除原 197–226 行前置 `@media (max-width: 860px)` 块，将上述所有大厅移动端规则合并至全部基础大厅样式之后的唯一 `@media (max-width: 860px)` 块（`.lobby-page .primary-btn.lobby-cta:disabled` 之后），彻底消除死规则。
2. **健壮性顺手清理（Optional Hygiene）**：
   - `docs/majiang/web-ui-prototype/view-model-adapter.js`：`aiAdvice` 归一化新增 `!Array.isArray(source.aiAdvice)` 守卫，避免数组输入误判为对象。
   - `docs/majiang/web-ui-prototype/app.js`：切换 `#lobbyAiAssistToggle` / `#lobbyNoTimeoutToggle` 时同步清除 `lobby_error` 态；点击结算弹窗 `#backLobbyBtn` 返回大厅时调用 `syncLobbyFromCurrentTable()`，使大厅控件与刚结束对局的 `aiProfile` / `aiAssistEnabled` 保持同步。

### 3.2 回归验证证据
- **390×844 移动端计算样式与边界实测（Playwright Chromium）**：
  - 6 条迁移后的移动端规则全部真实生效：`heroMinHeight="96px"`、`modesGap="8px"`、`modePaddingTop="11px"`、`footerPaddingTop="4px"`、`ctaSubMarginBottom="4px"`、`profBtnPaddingLeft="2px"`（桌面端 1440×900 维持 `heroMinHeight="260px"` 等原值）。
  - **移动端（390×844）边界**：`#lobbyAiConfig` 位于 `top=582..bottom=689 (h=107)`，`#startGameBtn` 位于 `top=772..bottom=824 (h=52)`，`824 <= 844`（底部余量 20px）。
  - **桌面端（1440×900）边界**：`#lobbyAiConfig` 位于 `top=582..bottom=690 (h=108)`，`#startGameBtn` 位于 `top=795..bottom=860 (h=65)`，`860 <= 900`。
  - **附加断言**：`view-model-adapter.js` 对 `{ aiAdvice: [] }` 返回 `null`；局内关闭 `ai_assist` 并点 `#backLobbyBtn` 返回大厅后，`p1_ev` 保持选中且 `#lobbyAiAssistToggle.checked === false`（`ALL_FIX_CHECKS_PASSED`）。
- **Mocha 前端契约测试**：`tests/majiang/{web-lobby,ui-copy,web-result,web-table-v3}.test.ts` — `59 passing (28ms)`。
- **Web E2E 冒烟套件**：`npm run majiang:web:e2e` — `9 pass / 0 fail / 0 defer / 0 skip`（耗时 `11724 ms`）。

