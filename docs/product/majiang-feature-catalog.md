---
title: "麻将产品功能总清单（CLI + Web 现状台账）"
status: in_review
# status: draft | in_review | approved
baseline_at: "2026-12-23"
baseline_commit: "develop（盘点时 HEAD）"
---

# 麻将产品功能总清单

> **一句话**：本文件是麻将产品「现在有什么、做到哪、在哪段代码」的**唯一总台账**。CLI（命令行终端）与 Web（浏览器）每一项用户可感知的能力都在这里有且只有一个编号 `PF-<域>-<序号>`（PF = Product Feature，产品功能）。  
> **与 PRD 的关系**：PRD 是「一次迭代要改什么」的合同；本清单是「产品整体长什么样」的地图。新 PRD 的功能行**必须引用或新增** PF 编号，交付后回填本清单状态。  
> **状态**：`in_review`，待用户核对；Agent 不得自批为 `approved`。  
> **主轴**：[product-ui-delivery-axis.md](./product-ui-delivery-axis.md)；历史 PRD：[prd/](./prd/)。

## 0. 怎么用（从「小修小补」改为「改清单驱动开发」）

```mermaid
flowchart LR
  A["1 改清单 新增或改行 状态=规划"] --> B["2 写PRD 功能行引用PF编号"]
  B --> C["3 人批PRD与hifi"]
  C --> D["4 开发 只做被引用的PF"]
  D --> E["5 验证 测试挂PF编号"]
  E --> F["6 回填清单 状态 证据 测试"]
  F --> A
```

| 规则 | 说明 |
|------|------|
| 编号稳定 | PF 编号一经分配**不复用、不改号**；能力被删改为「已下线」而不是删行 |
| 一行一能力 | 一行 = 用户能感知的一个能力；CLI 与 Web 同一能力共用一行，用「CLI / Web」两列分别写状态 |
| 新需求先落行 | 任何新功能先在本清单加行（状态「规划」），再进 PRD；PRD 不得出现清单里没有的能力 |
| 交付才改状态 | 只有合并 + 自动验证通过后，才把「规划 / 部分」改成「已实现」；人验未核销时写「已实现（待人验）」 |
| 缺陷不混写 | 能力存在但行为有错 → 能力行保持原状态，问题记到 [§9 缺口与缺陷](#9-缺口与缺陷台账)；修复后删 GAP 行 |
| 历史编号映射 | 旧 PRD 的 `F-xx` / `R-xx` 写在「历史编号」列，旧文档不必改 |

### 状态图例

| 标记 | 含义 |
|------|------|
| ✅ 已实现 | 真接通，用户可用 |
| 🟡 部分 | 有实现但缺一块（缺口见 §9） |
| ⬜ 占位 | 界面保留，诚实标「未接入」 |
| 🧪 仅演示 | 只有演示 / 验收参数或调试入口能触发，正常对局不可达 |
| — | 该端不提供（不是缺陷） |
| 🚫 不做 | 明确硬不做（见 §10） |
| 📋 规划 | 已进清单，尚未开发 |

## 1. 产品全景

```mermaid
graph TB
  subgraph CLI["CLI 命令行 npm start"]
    C1["模式选择 自动 手动 调试"]
    C2["1人 加 3AI 对局"]
    C3["4AI 自动对弈 1000局统计"]
  end
  subgraph WEB["Web 浏览器 npm run majiang:api-server 端口4100"]
    W1["大厅"]
    W2["局内牌桌"]
    W3["结算"]
    W4["复盘"]
  end
  subgraph SRV["后端"]
    API["对局接口 API"]
    SES["GameSession 会话 服务端权威"]
  end
  subgraph CORE["规则核心 src/majiang/core"]
    R1["牌 摸打 吃碰杠"]
    R2["胡牌判定 番型 结算"]
    R3["鬼牌 抢杠胡"]
  end
  AI["启发式 AI 默认 legacy 策略"]
  W1 --> API
  W2 --> API
  API --> SES
  C2 --> CORE
  C3 --> SES
  SES --> CORE
  CORE --> AI
```

- **Web 主链路**：大厅 → 开局 → 摸打（含吃碰杠胡过、抢杠胡、托管）→ 结算 → 再来一局 / 复盘，全部走服务端快照（快照 = 服务端每次返回的整桌状态，浏览器只负责展示）。
- **CLI 主链路**：选模式 → 人机对局或 4 AI 自动对弈 → 每局总结 → 是否再来。CLI **不能选鬼牌局**，没有会话累计、复盘。

### 域与编号前缀

| 前缀 | 域 | 面 |
|------|----|----|
| `PF-LOB` | 大厅 | Web |
| `PF-TBL` | 局内牌桌 | CLI + Web |
| `PF-RES` | 结算 | CLI + Web |
| `PF-RPL` | 复盘 | Web |
| `PF-WEB` | Web 全局（错误、键盘、无障碍、移动端、诊断、动画） | Web |
| `PF-CLI` | CLI 专属（启动、输入、显示、自动对弈） | CLI |
| `PF-API` | 对局接口与会话 | 后端 |
| `PF-RULE` | 规则合同（UI 不得重写） | 规则核心 |
| `PF-AI` | 电脑对手 | 规则核心 / 会话 |
| `PF-OPS` | 日志、性能、开发入口 | 工程 |

> 代码证据路径简写：`app.js` / `index.html` / `api-bridge.js` / `view-model-adapter.js` / `ui-copy.js` 指 `docs/majiang/web-ui-prototype/` 下文件；`geh` 指 `src/majiang/ui/game-event-handler.ts`；`session` 指 `src/majiang/session/game-session.ts`；`snapshot` 指 `src/majiang/session/table-snapshot.ts`；`core/*` 指 `src/majiang/core/*`。行号为 2026-12-23 盘点值，漂移时以函数 / DOM id 为准。

## 2. 大厅 `PF-LOB`（Web）

| 编号 | 能力 | Web | 历史编号 | 代码证据 |
|------|------|-----|----------|----------|
| PF-LOB-01 | 品牌区「广东麻将 · 推倒胡 · 本机人机」 | ✅ | F-01 | `index.html:25-29` |
| PF-LOB-02 | 主入口：推倒胡 · 鬼牌局（主推、默认选中，`enableGhost:true`） | ✅ | F-02 | `#modeGhost`、`app.js selectLobbyMode` |
| PF-LOB-03 | 次入口：推倒胡 · 无鬼局 | ✅ | F-03 | `#modePlain` |
| PF-LOB-04 | 「快速开局」+ 创建忙态 + 失败错误条（中文原因 + 重试） | ✅ | F-04；基线 F-02/F-03 | `#startGameBtn`、`#lobbyError`、`app.js createGame` |
| PF-LOB-05 | 规则只读芯片（翻鬼 / 无鬼、抢杠胡、可吃），随入口切换 | ✅ | F-05；基线 F-04 | `#chipsGhost`、`#chipsPlain`、`#ruleLine`；2026-12-23 由「不能吃」改「可吃」（产品确认推倒胡可吃） |
| PF-LOB-06 | 当前模式副标题「当前：xx 局」 | ✅ | — | `#ctaSub` |
| PF-LOB-07 | 最近对局：本会话内存、最多 5 局、最新在上、同局去重；空态文案 | ✅ | F-06；基线 F-05 | `#recentGamesList`、`view-model-adapter.js:232-236` |
| PF-LOB-08 | 点最近对局打开该局复盘 | ✅ | F-28 | `app.js:723` |
| PF-LOB-09 | 好友房「未接入」占位 | ⬜ | F-07；基线 F-06 | `#lobbyFriendsPlaceholder` |
| PF-LOB-10 | 会话累计只读条「本会话 N 局 · 累计」（有局才显示） | ✅ | F-08 | `#sessionChip` |
| PF-LOB-11 | 清空本会话累计：二次确认，连同最近对局一起清；无数据置灰 | ✅ | F-09 | `#clearSessionBtn`、`app.js:2171-2189` |
| PF-LOB-12 | 大厅装饰牌（不可交互） | ✅ | — | `#lobbyDeskTiles` |
| PF-LOB-13 | 大厅诊断：以 JSON 查看当前状态（次要入口） | ✅ | — | `#lobbyDiagDetails` |
| PF-LOB-14 | 开局 AI 策略档位选择（增强版 P1 / 期望值 / 旧 AI，同步作用于军师与 3 家对手）+ AI 辅助开关 + 不限时练习开关 | ✅ | — | `#lobbyAiConfig`、`#aiProfileGroup`、`#lobbyAiAssistToggle`、`#lobbyNoTimeoutToggle`、`api-bridge.js`；E2E `E21` |

## 3. 局内牌桌 `PF-TBL`（CLI + Web）

| 编号 | 能力 | CLI | Web | 历史编号 | 代码证据 |
|------|------|-----|-----|----------|----------|
| PF-TBL-01 | 四家座位：名字、风位、分数、当前行动高亮 | 🟡 文字标题「轮到 X 行动」 | ✅ | F-10 | Web `app.js renderSeats`；CLI `geh:400-403` |
| PF-TBL-02 | 自己手牌展示（摸到的牌排最右并默认选中） | ✅ 文字列表 | ✅ | F-10/F-13 | Web `app.js renderHand`、`primeDrawnSelection`；CLI `display-manager.ts:232-241` |
| PF-TBL-03 | 对手手牌：牌背 + 张数 | — CLI 直接明示 AI 手牌（见 PF-CLI-07） | ✅ | F-10 | `app.js renderOpponentHands` |
| PF-TBL-04 | 牌河（弃牌区），最新一张高亮 | — 终端不显示牌河 | ✅ | F-10 | `app.js renderRiver`；CLI 只写日志 `display-manager.ts:385-412` |
| PF-TBL-05 | 副露（吃碰杠亮出的牌组）角位展示，暗杠显示牌背，己方副露在手牌左侧 | ✅ 文字 | ✅ | F-10 | `app.js fillMeldList` |
| PF-TBL-06 | 中心分数盘 + 余牌数 + 风圈 + 局势提示 | 🟡 仅总结时显示剩余牌 | ✅ | F-10 | `#scoreNorth`、`#wallCount`、`#roundInfo`、`#turnHint` |
| PF-TBL-07 | 鬼局：「本局鬼」常驻标识 + 手牌鬼牌角标 | — 不能开鬼局 | ✅ | F-11 | `app.js renderGhostPill`、`isGhostHandTile` |
| PF-TBL-08 | 鬼局：开局翻出的指示牌展示（中心盘「翻 X → 本局鬼 Y」） | — | ✅（无翻鬼动画） | F-11 | `snapshot ghostIndicatorLabel`、`app.js renderGhostPill`、`#ghostIndicatorWrap`；需人验 |
| PF-TBL-09 | 无鬼局：无翻鬼、无鬼角标 | ✅ 恒无鬼 | ✅ | F-12 | `app.js:773` |
| PF-TBL-10 | 出牌：Web 点选抬牌再点打出；CLI 输入手牌序号 | ✅ | ✅ | F-13 | Web `app.js renderHand`；CLI `geh:1290-1306` |
| PF-TBL-11 | 动作只显示当前可执行（胡 / 杠 / 碰 / 吃 / 过），不堆灰态；「过」永不作主按钮 | ✅ 只问可做的 | ✅ | F-13 | `app.js renderActionBar`；CLI `geh:1089-1158, 1340-1454` |
| PF-TBL-12 | 吃：多种吃法时选择牌组（被吃牌高亮） | ✅ 输入编号 | ✅ | F-13 | `#chiCombinationChoices`；CLI `geh:855-870` |
| PF-TBL-13 | 碰、明杠（响应他家出牌） | ✅ y/n | ✅ | F-13 | `session:488-510`；CLI `geh:1368-1424` |
| PF-TBL-14 | 暗杠、补杠（自己回合） | ✅ 菜单 | ✅ | F-13 | `session:488-510`；CLI `geh:1089-1158` |
| PF-TBL-15 | 胡：自摸 / 点炮 | ✅ | ✅ | F-13 | `session:470-482`；CLI `geh:1340-1350` |
| PF-TBL-16 | 抢杠胡：他家补杠时出现「抢杠胡 / 过」 | ✅ 当场问「是否抢杠胡」，AI 必抢 | ✅ | F-14 | `session:603-650`；`app.js:1269-1272` |
| PF-TBL-17 | 打鬼牌前二次确认（默认焦点「取消」） | — | ✅ | — | `#ghostDiscardModal` |
| PF-TBL-18 | 听牌条：听哪些牌、各剩几张；可听出的手牌标「听」；首次进听提示 | — | ✅ | — | `#tingBar`、`app.js renderTingBar`；快照 `tingWaits`、`discardTingHints` |
| PF-TBL-19 | 托管（听牌后开启，自动代胡 / 代过 / 保听出牌；暗杠不代做） | — | ✅ | — | `#autoHostBtn`；`session:436-454, 746-800` |
| PF-TBL-20 | 交互反馈条（提交中 / 等待 / 错误） | — | ✅ | — | `#interactionFeedback` |
| PF-TBL-21 | 「展开局势细节」：最近动作、主路径说明（按实际出牌座位写上家 / 对家 / 下家） | — | ✅ | — | `#toggleContextBtn`、`app.js responseSourceLabel` |
| PF-TBL-22 | 「为什么不能做？」不可用原因面板；窄屏动作说明抽屉 | — | ✅ | — | `#disabledReasonPanel`、`#actionExplainDrawer` |
| PF-TBL-23 | 出牌 / 响应限时：Web 默认 15 秒，出牌超时打出刚摸的牌（无摸牌则打最后一张），响应超时等于「过」；托管时不计时 | ✅ 每秒打印，5 秒默认 | ✅ 中心盘右上角倒计时 + 动作区文案 | — | 服务端 `session turnRemainingMs / resolveTimeoutAction`；Web `app.js startCountdown / submitTurnTimeout`、`#turnTimer`；需人验 |
| PF-TBL-24 | 牌山空 / 流局提示 | ✅ 「牌山已空」+ 简版总结 | ✅ 余牌显示「空」 | F-16 | `app.js:787-801`；CLI `geh:525-560` |
| PF-TBL-25 | 牌桌加载面板 | — | ✅ | — | `#tableLoadingPanel` |
| PF-TBL-26 | 局内随时「查看结算」入口 | — | ✅ | — | `#openResult` |
| PF-TBL-27 | 关键动作强提示动效（碰 / 杠 / 胡），普通动作轻提示 | — | ✅ | — | `styles.css` `recentHitStrong` / `recentHitPulse` |
| PF-TBL-28 | 局内 AI 辅助打牌指引：手牌/动作「荐」标、单行军师条、原位展开前 3 候选与攻守理由卡、局内随时开关（只建议不代打） | — | ✅ | — | `#aiAdviceBar`、`#aiAdviceDetail`、`#enableAiAssistBtn`、`app.js renderAiAdvice`；E2E `E21` |

## 4. 结算 `PF-RES`（CLI + Web）

| 编号 | 能力 | CLI | Web | 历史编号 | 代码证据 |
|------|------|-----|-----|----------|----------|
| PF-RES-01 | 结果头：谁胡、自摸 / 点炮胡 / 抢杠胡 / 流局 / 异常终止 | ✅ 「X 胡法 描述」 | ✅ | F-20 | `#resultHeadline`、`#resultTypeBadge`；CLI `geh:1165-1219` |
| PF-RES-02 | 胡牌牌面（胡的那张高亮）；流局 / 异常显示状态条 | — | ✅ | F-21 | `#resultWinningTiles` |
| PF-RES-03 | 番型明细 | — 计算了不打印 | ✅ | F-22 | `#resultFanList`；CLI `geh:1501-1512` |
| PF-RES-04 | 四家本局分卡 | 🟡 只打总分不打本局变化 | ✅ | F-22 | `#resultScoreCards` |
| PF-RES-05 | 「无买马」：已批 hifi 稿不展示该字样，以「不做买马」体现（见 PF-NO） | — | ✅ | F-22 | `ui-copy.js:87` 常量保留未上屏 |
| PF-RES-06 | 鬼局 / 无鬼局模式徽标与说明 | — | 🟡 不显示本局鬼是哪张 | F-24 | `#resultModeBadge` |
| PF-RES-07 | 本局分 + 会话累计（四家）+「第 N 局」 | 🟡 进程内累计总分、胜负流局次数 | ✅ | F-25 | `#resultSessionTotals`、`#resultGameIndex`；CLI `geh:1677-1697` |
| PF-RES-08 | 再来一局（同模式）/ 回大厅，累计不丢；关页清零 | ✅ y/n 再来，5 秒默认退出 | ✅ | F-23/F-26 | `#restartBtn`、`#backLobbyBtn`、`api-bridge.js:42-45` |
| PF-RES-09 | 同一局只累计一次；异常终止不计分 | — | ✅ | — | `app.js:1426-1451` |
| PF-RES-10 | 读屏用隐藏完整分数表 | — | ✅ | — | `#resultTableBody` |
| PF-RES-11 | 每局总结：四家手牌、副露、分数、总局 / 胜 / 负 / 流局、总摸牌数 | ✅ | — | — | CLI `geh:1677-1697` |

## 5. 复盘 `PF-RPL`（Web）

| 编号 | 能力 | Web | 历史编号 | 代码证据 |
|------|------|-----|----------|----------|
| PF-RPL-01 | 从结算页打开复盘 | ✅ | F-27 | `#openReplay` |
| PF-RPL-02 | 从最近对局打开复盘（同 PF-LOB-08 的落地页） | ✅ | F-28 | `app.js:723` |
| PF-RPL-03 | 关键节点时间线（盖印「开 / 应 / 胡 / 荒」），时间正序 | ✅ | F-27 | `app.js:1662` |
| PF-RPL-04 | 上一步 / 下一步、←/→ 键、「第 x / N 步」 | ✅ | F-27 | `app.js:1683, 1755` |
| PF-RPL-05 | 每步当时牌面：四家牌河、副露、余牌、本家手牌（他家只给张数） | ✅ | F-27 | `app.js renderReplayBoard`；快照 `replay.timeline[].board` |

## 6. Web 全局 `PF-WEB`

| 编号 | 能力 | Web | 代码证据 |
|------|------|-----|----------|
| PF-WEB-01 | 离线拒绝开局（fail-closed）：拿不到对局接口时提示「未连接对局 API…」 | ✅ | `api-bridge.js:154-189` |
| PF-WEB-02 | 动作被服务端拒绝后，采纳服务端快照恢复界面 + 行内错误 + 轻提示 | ✅ | `app.js:2112-2128`、`#inlineError` |
| PF-WEB-03 | 全局同步错误条 + 查看诊断 + 重试同步（重新拉取 `GET /games/:id`） | ✅ | `#globalSyncError`、`app.js:2278-2281` |
| PF-WEB-04 | 键盘：←/→ 选牌、Enter 主动作、1–9 第 N 个动作、Esc 逐层关闭 | ✅ | `app.js:2357-2478` |
| PF-WEB-05 | 无障碍：读屏播报区、阶段变化播报、手牌 `aria-label` / `aria-pressed`、弹窗焦点回退 | ✅ | `#screenReaderAnnouncements` |
| PF-WEB-06 | 低动效：遵循系统「减少动态效果」 | ✅ | `styles.css` `prefers-reduced-motion` |
| PF-WEB-07 | 移动端布局（断点 1180 / 920 / 860 / 820 / 760 / 720 px），底部操作粘底 | ✅ | `styles.css` |
| PF-WEB-08 | 侧栏「事件与诊断」：事件流（取复盘时间线）、分数变化（取结算行）、快照、复制日志 | ✅ | `#sidePanel`、`app.js renderTimeline`、`view-model-adapter.js` |
| PF-WEB-09 | 牌面资源：默认 PNG 图集；`?svgTiles=1` 用 SVG；识别失败显示文字牌 | ✅ | `app.js:20-45, 219-260` |
| PF-WEB-10 | 演示 / 验收模式：`?prototypeDemo=1`、`?acceptance=1` 本地假对局 | 🧪 | `api-bridge.js:148`、`app.js defaultGameCreationHandler` |
| PF-WEB-11 | 测试夹具开局 `?fixture=<名>`（见 PF-API-06） | 🧪 | `api-bridge.js:47-49` |
| PF-WEB-12 | 调试参数：`?debugTiles=1` 强制文字牌、`?selfcheck` 牌面布局自检 | 🧪 | `app.js:191, 2762` |
| PF-WEB-13 | 调试钩子 `window.*`（示例模型、示例结算、故障模拟、`runMajiangDemoFlow`、`__majiangE2e`） | 🧪 | `app.js:2493-2759` |

## 7. CLI 专属 `PF-CLI`

| 编号 | 能力 | CLI | 代码证据 |
|------|------|-----|----------|
| PF-CLI-01 | 启动入口：`npm start` / `npm run dev` / `majiang:ai`（询问模式）；`majiang:auto`（带 `--auto`，直接自动对弈） | ✅ | `package.json:8,10,113,122` |
| PF-CLI-02 | 启动清屏 + 欢迎标题 | ✅ | `index.ts:25-28` |
| PF-CLI-03 | 选择自动 / 手动模式：`y` 自动（4 AI），其他手动（你坐东家 + 3 AI）；1 秒无输入默认自动 | ✅ | `index.ts:29-47` |
| PF-CLI-04 | 选择调试模式：`d` 开启（DEBUG 日志 + 打印状态变化），1 秒无输入默认不启用 | ✅ | `index.ts:53-78` |
| PF-CLI-05 | 统一倒计时提问：每秒打印剩余秒数，超时取默认值（各场景默认值见下表） | ✅ | `input.ts:35-146` |
| PF-CLI-06 | 出牌提示下 `h` 查看手牌、`q` 立即退出 | ✅ | `input.ts:345-353` |
| PF-CLI-07 | 发牌过程（4-4-4-1）与开局四家完整手牌展示（含 AI 明牌） | ✅ | `geh:222-257` |
| PF-CLI-08 | 吃碰杠胡结果彩色提示（ANSI 颜色码） | ✅ | `display-manager.ts:54-90` |
| PF-CLI-09 | 自动对弈：4 AI 连续 1000 局（`AUTO_PLAY_ROUNDS`），结束打印每个 AI 胜率、平均分、胜 / 流局数 | ✅ | `config/config.ts`、`session/auto-train.ts`、`ui/gameLoop.ts:34-55` |
| PF-CLI-10 | 手动模式多局连打（同进程累计分数）；人类吃 / 碰后当场出牌 | ✅ | `gameLoop.ts:84-106`、`core/game.ts:273-299` |
| PF-CLI-11 | 错误兜底：启动 / 主循环异常打印错误并保存局面快照，退出码 1 | ✅ | `index.ts:112-118`、`gameLoop.ts:158-174` |

**CLI 超时默认值**（属 PF-CLI-05）

| 场景 | 超时 | 默认结果 |
|------|------|----------|
| 启动选模式 / 选调试 | 1 秒 | `y`（自动）/ `d`（开调试） |
| 自己回合出牌 | 5 秒 | 不自动出牌，提示后无限重问 |
| 自己回合能胡或能杠 | 5 秒 | 选「过」 |
| 他家出牌后问胡 / 杠 / 碰 / 吃 | 5 秒 | 不要 |
| 多种吃法选编号 | 5 秒 | 无效选择，吃牌失败 |
| 一局结束问是否新局 | 5 秒 | 退出程序 |
| 牌摸完问是否新局 | 10 秒 | 开新局 |

## 8. 后端、规则与 AI

### 8.1 对局接口与会话 `PF-API`

| 编号 | 能力 | 状态 | 代码证据 |
|------|------|------|----------|
| PF-API-01 | `GET /api/bridge-config`：告诉前端接口可用 | ✅ | `src/majiang/ui/api-server.ts:39-41` |
| PF-API-02 | `POST /games` 开局：参数 `enableGhost`（严格 `true` 才是鬼局）、`initialScores`（按玩家名继承分数，校验为有限数字）、`fixture`、`turnTimeoutMs`（非负数，默认 15000，0 = 不限时；Web 网址 `?turnTimeoutMs=` 透传）；返回 201 + 快照 | ✅ | `api-server.ts:43-78`、`session:113-126, 195-202` |
| PF-API-03 | `GET /games/:id` 读当前快照（Web「重试同步」调用） | ✅ | `api-server.ts:80-90` |
| PF-API-04 | `POST /games/:id/actions` 提交动作：`discard{tileIndex}`、`hu`、`gang`、`peng`、`chi{chiCombinationIndex}`、`pass`、`auto_host{enabled}`、`timeout`（到点后由服务端代打 / 代过，早于截止 1 秒以上提交被拒）；非法动作 400 且不改状态（改了则 500） | ✅ | `api-server.ts:92-120`、`session:84-91, 282-308` |
| PF-API-05 | 服务端一次请求内把 AI 走完，直接返回到「轮到你 / 你可响应 / 本局结束」 | ✅ | `session:250-264` |
| PF-API-06 | 测试夹具 13 种：`peng-ready`、`chi-ready`、`chi-multi-ready`、`hu-ready`、`pass-ready`、`gang-ready`、`angang-ready`、`tsumo-ready`、`draw-ready`、`discard-ready`、`ting-discard-ready`、`ting-peng-ready`、`ting-off-ready` | 🧪 | `session:32-63, 102-111` |
| PF-API-07 | 快照字段合同：座位、手牌、牌河、可用动作、结算摘要、复盘时间线、听牌、托管、鬼牌、响应上下文 | ✅ | `snapshot:99-146` |
| PF-API-08 | 同源托管 Web 静态资源（`:4100`，端口可用 `MAJIANG_API_PORT` 改） | ✅ | `api-server.ts:122-128`、`majiang-api-server.ts` |
| PF-API-09 | `POST /games` 新增 `aiProfile` / `enableAiAssist`、`POST /games/:id/actions` 新增 `ai_assist` 元动作、快照新增 `aiProfile` / `aiAssistEnabled` / `aiAdvice` | ✅ | `strategy/heuristics/{ai-profiles,ai-advisor}.ts`、`session`、`snapshot`、`api-server.ts`；`api-ai-assist.test.ts` |

### 8.2 规则合同 `PF-RULE`（UI 不得重写，只能消费）

| 编号 | 规则 | CLI | Web | 历史编号 | 代码证据 | 单测（`tests/majiang/`） |
|------|------|-----|-----|----------|----------|------|
| PF-RULE-01 | 136 张牌（万条筒 + 风 + 箭），无真花牌；随机洗牌；4-4-4-1 发牌 | ✅ | ✅ | — | `core/tile.ts:77-107` | `game.test.ts` |
| PF-RULE-02 | 庄家每局轮转，无连庄；庄家先摸先打 | ✅ | ✅ | — | `core/game.ts:295-297`、`geh startGame` | `turn-timeout-and-gap-fixes.test.ts` |
| PF-RULE-03 | 吃：仅下家、仅数牌 | ✅ | ✅ | — | `core/rule-engine.ts:26-52` | `rule-engine.test.ts` |
| PF-RULE-04 | 碰；打出鬼牌不可碰 | ✅ | ✅ | R-02 | `core/rule-engine.ts:58-68` | `ghost-meld.test.ts` |
| PF-RULE-05 | 杠：明杠 / 暗杠 / 补杠；鬼牌不可当明杠目标；杠后从同一牌山补牌 | ✅ | ✅ | R-02 | `core/rule-engine.ts:77-133` | `rule-engine.test.ts` |
| PF-RULE-06 | 抢杠胡：只抢补杠，按点炮结算，补杠不成立 | ✅ | ✅ | R-03 | `core/robbing-kong.ts:26-90` | `robbing-kong-semantics.test.ts`、`rob-kong-session.test.ts` |
| PF-RULE-07 | 响应优先级：胡 > 杠 > 碰 > 吃；一炮多响不支持（只认第一家） | ✅ | ✅ | — | `geh:1327-1450, 1529-1533` | 待补 |
| PF-RULE-08 | 胡牌前提校验：14 张（杠计 3）、副露合法、同牌 ≤4 | ✅ | ✅ | — | `win-conditions-main.ts:280-342` | `invalid-patterns.test.ts` |
| PF-RULE-09 | 基础胡型：鸡胡、七对、十三幺、碰碰胡、清一色、全幺九、全绿、全不靠 | ✅ | ✅ | — | `core/win-conditions/*` | 各 `win-conditions_<名>.test.ts` |
| PF-RULE-10 | 番型选取：只取一个最高番型，不叠加；分值表见检测器 `scoreValue`（鸡胡 2 … 十三幺 88） | ✅ | ✅ | — | `win-conditions-main.ts:364-376` | `win-conditions_half-flush-fan.test.ts` |
| PF-RULE-11 | 额外加分：抢杠胡 +4、天胡 +8、地胡 +4；杠上开花 +4、海底 +4；主番已是同名番型时不重复加（如抢杠胡 16 分，不再是 20） | ✅ | ✅ | — | `win-conditions-main.ts:510-532`、`geh:1554-1559` | `score-calculator.test.ts` |
| PF-RULE-12 | 结算：自摸三家各付单位分；点炮放炮者一人付；流局 0 分、流局次数 +1 | ✅ | ✅ | — | `geh:1589-1628` | `score-settlement.test.ts` |
| PF-RULE-13 | 鬼牌开关 `enableGhost`；翻鬼 = 指示牌同花色下一张（9→1、风循环、箭循环） | — | ✅ | R-01 | `core/game.ts:91-103`、`core/ghost.ts:28-49` | `ghost.test.ts` |
| PF-RULE-14 | 鬼牌代用：可当将、刻、顺任一张，**仅鸡胡结构生效** | — | ✅ | R-02 | `core/ghost.ts:89-192`、`win-conditions_ping-hu.ts:94-96` | `ghost-meld.test.ts` |
| PF-RULE-15 | 关闭「字牌当花」（`enableHonorAsFlower` 默认关） | ✅ | ✅ | F-15 | `core/tuidaohu-non-goals.ts:9-21` | `tuidaohu-non-goals.test.ts` |
| PF-RULE-16 | 流局：牌山摸空且最后一张无人要 | ✅ | ✅ | F-16 | `geh:491-497` | `table-snapshot.test.ts` |
| PF-RULE-17 | 起始分 0，可由会话 `initialScores` 继承 | — | ✅ | F-26 | `core/player.ts:37` | `api-game.test.ts` |

### 8.3 电脑对手 `PF-AI`

| 编号 | 能力 | CLI | Web | 代码证据 | 单测 |
|------|------|-----|-----|----------|------|
| PF-AI-01 | 3 家启发式 AI；出牌策略默认 `legacy`，环境变量 `MAJIANG_DISCARD_STRATEGY=p1`（向听数排序）/ `p2`（期望值，试用） | ✅ | ✅ | `strategy/agents/ai-player.ts:11-20, 260-337` | `ai-player-p2.test.ts`、`discard-ranker.test.ts` |
| PF-AI-02 | AI 响应：能胡必胡，其次杠、碰、（下家）吃；尽量不打鬼 | ✅ | ✅ | `geh:1336-1437`、`ai-player.ts:325` | `ghost-discard.test.ts` |
| PF-AI-03 | 手动模式模拟思考延迟（出牌 0.8–2 秒） | ✅ | — 服务端即时 | `ai-player.ts:76-95` | — |
| PF-AI-04 | AlphaZero（自对弈强化学习）AI | — 未接入 | — 未接入 | `strategy/index.ts` 仅导出 | — |

### 8.4 工程支撑 `PF-OPS`

| 编号 | 能力 | 状态 | 代码证据 |
|------|------|------|----------|
| PF-OPS-01 | 日志：DEBUG / INFO / WARNING / ERROR，终端只显示 WARNING 以上；写 `logs/majiang/game-log-<时间>.log` | ✅ | `tools/logger.ts` |
| PF-OPS-02 | 出错局面快照写 `logs/majiang/game-<原因>-<时间>.log` | ✅ | `logger.ts:227-264` |
| PF-OPS-03 | 性能统计：每局写 `performance-summary-<时间>.log` | ✅ | `tools/performance-injector.ts`、`performance-monitor.ts` |
| PF-OPS-04 | Web 纯静态预览 `npm run majiang:web:static`（:8080，fail-closed 拒绝开局） | ✅ | `package.json:24` |
| PF-OPS-05 | 自动化：`test:gate`、`majiang:web:e2e`（smoke / full）、`majiang:web:visual`、`majiang:dual:smoke` | ✅ | `package.json`、`scripts/test/` |

## 9. 缺口与缺陷台账

> 来源：2026-12-23 只读代码盘点，**未实际运行**的标「待确认」。修复后删行，并把对应 PF 行状态改回 ✅。
>
> 2026-12-23 已修并删行：GAP-01、02、04–14、16（回归用例 `tests/majiang/integration/turn-timeout-and-gap-fixes.test.ts`）；GAP-03 核实为非缺陷（见 PF-RES-05）。

| GAP | 关联 PF | 类型 | 现象 | 建议去向 |
|-----|---------|------|------|----------|
| GAP-15 | PF-RULE-10 | 技术债 | `core/score-calculator.ts` 另一套分值表仍被胡牌兜底分与单测使用，易误导 | 下线或标注遗留 |
| GAP-17 | PF-RULE-11 | 疑似缺陷（待确认） | 天胡 / 地胡加分依赖的回合判断（`currentRound`）可能永远不成立 | 核实后修 |

## 10. 明确不做（硬边界）

| 编号 | 不做什么 | 依据 |
|------|----------|------|
| PF-NO-01 | 买马 / 马分 / 结算马区 | `core/tuidaohu-non-goals.ts:23-30`；历史 R-04 |
| PF-NO-02 | 真花牌牌山与补花（四花 / 八花检测器存在但拿不到） | 同上；`core/game.ts:48` |
| PF-NO-03 | 真联机、匹配、好友房真桌（只保留 PF-LOB-09 占位） | MVP PRD §4 |
| PF-NO-04 | 累计积分 / 最近对局 / 复盘本地持久化、云同步、排行榜 | `core/tuidaohu-non-goals.ts:32-39` |
| PF-NO-05 | 鸡平胡、100 张、红中王等并行玩法 | MVP PRD §4 |
| PF-NO-06 | 复盘他家手牌明文、自动播放、导出分享 | MVP PRD §5.1 |
| PF-NO-07 | 包赔、起胡番数门槛 | 代码未实现，未列入合同（如要做需新开行） |

## 11. CLI 与 Web 差异速览

```mermaid
graph LR
  subgraph BOTH["两端都有"]
    B1["摸打 吃碰杠胡"]
    B2["抢杠胡"]
    B3["流局"]
    B4["自摸 点炮结算"]
  end
  subgraph WEBONLY["仅 Web"]
    W1["鬼牌局"]
    W2["听牌提示 托管"]
    W3["会话累计 最近对局"]
    W4["复盘"]
    W5["番型明细上屏"]
  end
  subgraph CLIONLY["仅 CLI"]
    C1["4AI 自动对弈 1000局"]
    C2["超时默认操作"]
    C3["AI 明牌显示"]
  end
```

> 双端是否要对齐（例如 CLI 是否补鬼牌局、Web 是否补超时）属于**新需求**，按 §0 流程先在本清单加「📋 规划」行再进 PRD。

## 12. 维护

- **谁改**：每个 PRD 交付时由开发 Agent 回填；状态变更需写清证据路径。
- **何时全量复盘**：大版本或累计 ≥3 个 PRD 交付后，重新盘点一次并更新文首 `baseline_at`。
- **相关**：[主轴](./product-ui-delivery-axis.md) · [PRD 目录](./prd/README.md) · [最小设计系统](./minimal-design-system.md) · 人验场景 `docs/testing/manual-test-checklist.md`
