---
title: "麻将 Web 人工打牌 AI 辅助指引探索设计"
date: "2026-12-26"
status: "approved"
scope: "majiang-web-ai-assist"
---

# 麻将 Web 人工打牌 AI 辅助指引设计文档

> **一句话目标**：在现有 Web（浏览器）人工打牌网页中增加「轻量标牌 + 可展开看理由」的 AI（人工智能）辅助打牌指引，让玩家在真实对局中直观体验最新增强版 P1 启发式算法与期望值选牌的智能表现，同时保持牌桌清爽与规则权威边界。

---

## 1. 背景与已确认共识

### 1.1 现状背景

1. **新 AI 算法已就绪**：后端 `src/majiang/strategy/heuristics/` 已具备新版 P1 启发式决策能力，包括向听数与有效进张排序（`discard-ranker.ts`）、听牌易胡度加权（`waitEaseWeight`）、中前盘联络与好形破平（`earlyShapeTiebreak`）、分家现物与副露听牌防守模型（`opponent-defense.ts`）、吃碰杠质量与杠风险门控（`call-evaluator.ts`）以及逐巡期望值选牌（`p1-math-kernel-ev.ts`）。
2. **Web 人工打牌尚未接通新 AI 体验**：
   - Web 对局的 3 家电脑对手在未设环境变量时仍默认使用旧版 `legacy` 策略。
   - Web 牌桌已有服务端驱动的听牌提示（`#tingBar`、`tingWaits`、`discardTingHints`），但缺少出牌与吃/碰/杠/胡/过的 AI 辅助指引及策略档位选择。

### 1.2 已确认产品共识（一期范围）

| 维度 | 已确认决策 |
|------|------------|
| **体验形态** | 默认轻量标牌（手牌/动作钮「荐」标 + 单行军师条）+ 按需点击「看理由」原位展开前 3 候选对比与攻守解释 |
| **算法档位与对手** | 军师默认用「新 AI · 增强版」，大厅提供 3 档 AI 预设选择，并同步作用于同桌 3 家电脑对手 |
| **控制权** | 只给建议、不代打；局内可随时开/关 AI 辅助，与现有「听牌托管」职责分离 |
| **思考限时** | 大厅提供「不限时思考」开关（默认勾选，复用 `turnTimeoutMs: 0`），取消勾选则恢复默认 15 秒限时 |
| **一期边界** | 仅做局内实战辅助与大厅配置；复盘每步 AI 点评、自动代打练手、历史统计留作后续迭代 |

### 1.3 硬边界与非目标

1. **UI 不重写 core（核心规则层）**：前端严禁自行计算向听、有效进张、防守危险度或吃碰杠评分，所有建议数据均由服务端 `GameSession` 生成并随快照下发。
2. **不破坏现有交互红线**：
   - 响应动作栏仍只展示当前可执行动作，**永不把「过」改为主按钮**（守住 `PF-TBL-11`）。
   - 不强行替代手牌默认抬起规则（仍保留摸进牌排最右并默认选中）。
   - 鬼牌打出仍保留二次确认弹窗（`#ghostDiscardModal`）。
3. **非目标（本期不做）**：
   - 不做复盘页每步“你 vs AI”回放点评。
   - 不做「一键跟 AI 出牌」或全自动 AI 代打。
   - 不做自定义 14 项 `P1Params` 滑块面板（只提供精选预设档位）。
   - 不改动 CLI（命令行）界面流程。

---

## 2. AI 策略档位预设定义

在 `src/majiang/strategy/heuristics/ai-profiles.ts` 中维护唯一权威的策略档位映射表，同时服务于 `GameSession` 创建 3 家 `AIPlayer` 对手与顾问模块 `ai-advisor.ts`。

| 档位 ID (`AiProfileId`) | 网页显示名 | 副说明 | `DiscardStrategy` | `P1Params` 覆盖值（基于 `DEFAULT_P1_PARAMS`） |
|---|---|---|---|---|
| `p1_enhanced` | **新 AI · 增强版**（Web 默认） | 攻守均衡，含鸣牌把关、易胡度、联络破平与分家防守 | `'p1'` | `callQualityGate: 1`, `waitEaseWeight: 1`, `earlyShapeTiebreak: 1`, `opponentDefenseModel: 2`, `evDiscard: 0` |
| `p1_ev` | **新 AI · 期望值** | 优先保向听与进张，再按数学期望值选牌 | `'p1'` | 在 `p1_enhanced` 基础上将 `evDiscard: 1` |
| `legacy` | **经典旧 AI** | 旧版单牌权重策略，用于对比新 AI 智能提升 | `'legacy'` | 不使用 `P1Params` |

> **向后兼容策略**：`POST /games` 未显式传 `aiProfile` 时，`GameSession` 保持原有默认（读取 `resolveDiscardStrategy()`，默认 `legacy`），避免破坏既有 API 与会话集成测试；此时快照中 `aiProfile` 按当前生效策略回落为 `'legacy'`（`legacy`）/ `'p1_enhanced'`（`p1`）/ `'p1_ev'`（`p2`）。Web 大厅开局始终显式传入用户所选档位（默认 `p1_enhanced`）。

---

## 3. 整体架构与数据流

采用**方案 A：服务端快照直出 `aiAdvice` + 底部轻量军师条 + 原位折叠理由卡**。

```mermaid
graph LR
  subgraph LOB["Web 大厅"]
    OPT["模式 鬼牌或无鬼 + AI档位 + AI辅助开关 + 不限时开关"]
  end
  subgraph API["后端 API 与会话"]
    POST["开局接口 与 动作提交接口"]
    SES["GameSession 会话权威"]
    CACHE["adviceCache 指纹缓存"]
    AI3["3家 AIPlayer 同步应用 aiProfile"]
  end
  subgraph ADV["纯函数顾问 ai-advisor"]
    RANK["出牌评分 discard-ranker 或 math-kernel-ev"]
    CALL["鸣牌评估 call-evaluator"]
    DEF["攻守评估 defense-mode 与 opponent-defense"]
    COPY["大白话翻译器 摘要 标签 前3候选"]
    RANK --> COPY
    CALL --> COPY
    DEF --> COPY
  end
  subgraph WEB["Web 牌桌界面"]
    MARK["手牌与动作钮 荐 标"]
    BAR["单行 AI 军师条"]
    CARD["原位折叠 前3候选理由卡"]
  end

  OPT --> POST
  POST --> SES
  SES --> AI3
  SES --> CACHE
  CACHE --> RANK
  CACHE --> CALL
  CACHE --> DEF
  COPY --> CACHE
  CACHE --> MARK
  CACHE --> BAR
  CACHE --> CARD
```

### 3.1 模块划分与职责

| 模块 | 路径 | 单一职责 | 依赖边界 |
|---|---|---|---|
| **档位预设** | `src/majiang/strategy/heuristics/ai-profiles.ts` | 定义 `AiProfileId`、解析校验 `parseAiProfile`、映射 `strategy + P1Params` | 仅依赖 `p1-params.ts` 与 `DiscardStrategy` |
| **纯函数顾问** | `src/majiang/strategy/heuristics/ai-advisor.ts` | 输入玩家当前可见牌桌信息与档位，输出 `TableAiAdvice`（含推荐、攻守、前 3 去重候选与中文人话理由） | 仅依赖 `core/*` 与同目录 `heuristics/*`，不碰 `GameSession` / HTTP / DOM |
| **会话编排** | `src/majiang/session/game-session.ts` | 创建局时将 `aiProfile` 同步给 3 家 `AIPlayer`；维护 `aiAssistEnabled` 与 `adviceCache`；处理 `{ id: 'ai_assist', enabled }` 动作 | 调用 `ai-profiles.ts` 与 `ai-advisor.ts` |
| **快照合同** | `src/majiang/session/table-snapshot.ts` | 扩展 `TableSnapshot` 类型与透传字段（`aiProfile`、`aiAssistEnabled`、`aiAdvice`） | 纯数据类型与组装 |
| **HTTP 接口** | `src/majiang/ui/api-server.ts` | `POST /games` 解析校验 `aiProfile` 与 `enableAiAssist`，非法值返回 400 | 调用 `parseAiProfile` |
| **前端适配与展示** | `docs/majiang/web-ui-prototype/{index.html,styles.css,api-bridge.js,view-model-adapter.js,app.js,ui-copy.js}` | 大厅配置条、手牌/动作「荐」角标、军师条 `#aiAdviceBar`、折叠理由卡 `#aiAdviceDetail`、局内开关 | 只消费快照，不自算任何规则或评分 |

---

## 4. 接口与数据结构契约

### 4.1 HTTP 接口扩展

1. **`POST /games` 请求体新增可选字段**：
   ```ts
   interface CreateGameRequest {
     enableGhost?: boolean;
     initialScores?: Record<string, number>;
     fixture?: string;
     turnTimeoutMs?: number;          // 已有：0 表示不限时，默认 15000
     aiProfile?: 'p1_enhanced' | 'p1_ev' | 'legacy';
     enableAiAssist?: boolean;        // 缺省 false
   }
   ```
   - `aiProfile` 若传入未知字符串或非字符串类型，抛出 `SessionActionError` 并返回 HTTP `400`。
   - `enableAiAssist` 仅严格等于 `true` 时开启，非布尔值且非 `undefined` 时返回 HTTP `400`。

2. **`POST /games/:id/actions` 新增开关动作**：
   ```ts
   { id: 'ai_assist', enabled: boolean }
   ```
   - 与现有 `{ id: 'auto_host', enabled: boolean }` 同构。
   - 不推进牌局回合、不重置对手状态、不写入复盘时间线关键事件，仅更新 `aiAssistEnabled` 并返回最新快照（开启时立即附带当前局面的 `aiAdvice`，关闭时 `aiAdvice: null`）。
   - 终局态（`ended`）或非法 `enabled` 参数返回 HTTP `400` 且不脏写状态。

### 4.2 快照新增字段 `TableSnapshot`

```ts
export type AiProfileId = 'p1_enhanced' | 'p1_ev' | 'legacy';
export type AiAdviceStance = 'attack' | 'cautious' | 'defense';
export type AiRiskLevel = 'safe' | 'medium' | 'high';

export interface TableAiAdviceCandidate {
  /** 候选类型：打牌或响应动作 */
  kind: 'discard' | 'hu' | 'gang' | 'peng' | 'chi' | 'pass';
  /** 展示名，如「三万」「碰」「过」「吃（二万·三万·四万）」 */
  label: string;
  /** 打牌候选对应 selfHand 下标（同牌种去重时取最右下标） */
  tileIndex?: number;
  /** 牌面文字（用于前端小牌渲染，如「三万」） */
  tileLabel?: string;
  /** 吃牌多组合下标 */
  chiCombinationIndex?: number;
  /** 是否为首推项 */
  isRecommended: boolean;
  /** 执行后向听数（0=听牌，-1=胡牌，部分旧策略可省略） */
  shantenAfter?: number;
  /** 有效进张数（总张数） */
  ukeire?: number;
  /** 放炮风险等级（人话翻译） */
  riskLevel?: AiRiskLevel;
  /** 仅 p1_ev 档位有值：综合期望值分数（保留两位小数） */
  evScore?: number;
  /** 1~2 个简短亮点标签，如 ["对家现物", "进张最多", "易胡度高"] */
  tags: string[];
  /** 一句简短中文对比说明 */
  reason: string;
}

export interface TableAiAdvice {
  /** 生成该建议所用的策略档位与展示名 */
  profileId: AiProfileId;
  profileLabel: string;
  /** 当前决策阶段 */
  decisionPhase: 'player_turn' | 'response_window';
  /** 首推动作 */
  recommendedAction: 'discard' | 'hu' | 'gang' | 'peng' | 'chi' | 'pass';
  /** 首推打牌的 selfHand 下标（非打牌时为 null） */
  recommendedTileIndex: number | null;
  /** 首推多吃法下标（非吃或单组时为 null） */
  recommendedChiIndex: number | null;
  /** 当前向听步数（0 = 已听牌） */
  currentShanten: number;
  /** 攻守态势 */
  stance: AiAdviceStance;
  /** 攻守判断人话说明，如「对家已 2 副露且余牌较少，优先防放炮」 */
  stanceReason: string;
  /** 一句话主结论（用于默认收起态的单行军师条） */
  summary: string;
  /** 额外提示（例如自己回合可暗杠/补杠但 AI 暂不建议时的说明） */
  extraNote: string | null;
  /** 候选对比列表（出牌态最多 3 条且按牌种去重；响应态为可行鸣牌与「过」对比） */
  candidates: TableAiAdviceCandidate[];
}
```

`TableSnapshot` 新增 3 个只读顶层字段：
- `aiProfile: AiProfileId`
- `aiAssistEnabled: boolean`
- `aiAdvice: TableAiAdvice | null`（未开辅助、终局、`waiting_ai` 或开启 `autoHost` 托管时均为 `null`）

---

## 5. 顾问算法与人话翻译规则

### 5.1 自己回合（`player_turn`）决策顺序

1. **可自摸（`hu` 在 `availableActions` 中可用）**：
   - 首推 `hu`，`summary` 为「建议自摸胡 · 已凑齐胡牌，直接得分」。
   - 仍附带 `candidates` 第一条为自摸胡，确保理由卡不空。
2. **出牌候选评分与同牌种去重**：
   - 按 `aiProfile` 构造完整上下文（己方手牌、己方副露、全场弃牌、他家副露、分家对手快照 `opponentSnapshots`、牌山余牌 `wallCount`、本局鬼牌 `ghost`）。
   - `p1_enhanced`：调用 `scoreDiscardCandidates`（带 `params` 与 `defense`），按 `compareDiscardCandidates` 排序。
   - `p1_ev`：调用 `scoreMathKernelEvCandidates`，按 `compareMathKernelEvCandidates` 排序。
   - `legacy`：复用 `AIPlayer` 旧版 `evaluateTileValue` 由低到高排序，同时尽量避开鬼牌。
   - **同牌种去重**：按 `tile.type + tile.value` 合并相同手牌，保留同牌种在手牌中最右侧的 `tileIndex`（若包含刚摸进牌则自然指向刚摸进牌），截取前 3 名作为 `candidates`。
3. **可暗杠 / 补杠（`gang` 在 `availableActions` 中可用）**：
   - 调用 `shouldGang`（传入当前 `aiProfile` 对应的 `CallEvalOptions` 与桌面信息）。
   - 返回 `true`：首推 `gang`，`candidates` 首位放「暗杠/补杠」，次位放前 2 个最佳出牌候选用于对比。
   - 返回 `false`：首推最佳出牌，并在 `extraNote` 填入中文解释（如「当前可暗杠/补杠，但 AI 评估会拆好形或存在抢杠风险，暂不建议」）。

### 5.2 响应他家出牌（`response_window`）决策顺序

1. **可胡 / 可抢杠胡（`hu` 可用）**：
   - 必推 `hu`。若 `isRobbingKong === true`，文案明确为「建议抢杠胡 · 直接截胡得分」；否则为「建议胡牌 · 直接点炮胡得分」。
2. **鸣牌质量门控对比（`gang` / `peng` / `chi` vs `pass`）**：
   - 按优先级（杠 > 碰 > 吃）逐一调用 `shouldGang`、`shouldPeng`、`bestChiIndex`（传入 `callQualityGate`、`opponentDefenseModel` 与 `tableInfo`）。
   - 若有动作通过评估：首推优先级最高的通过项（若为多组吃法，写入 `recommendedChiIndex`），并将「过」列为对照候选，展示鸣牌前后向听与进张变化。
   - 若所有可执行鸣牌均未通过评估：首推 `pass`（过），`candidates` 展示「过（推荐）」与被拒绝的鸣牌项，直接用人话说明不鸣理由（例如「碰后拆好形或进张反减，过牌更稳」「对手已多副露，中盘不宜盲目露牌」）。

### 5.3 攻守态与人话标签翻译规则

- **攻守态判定**：
  - 触发 `isDefenseMode` 或 `shouldMidGameFold` → `defense`（防守），`stanceReason` 点明触发源（例如「北家已 2 副露且余牌仅 22 张，进入防守避炮」）。
  - 未进入硬防守，但 `assessOpponentThreat` 检测到有对手 `meldCount >= 2` → `cautious`（谨慎），提示留意该座位危险张。
  - 其余情况 → `attack`（进攻），如当前已听牌则提示「已听牌，优先保持最优听口」。
- **风险等级 `riskLevel` 映射**（统一口语化，不暴露内部数字权重）：
  - 对高危对手是现物 / 场上已见 ≥3 张 / `danger <= 0` → `safe`（安全）
  - 中等危险 → `medium`（中）
  - 高危生张 / 中张未见且对手多副露 → `high`（高危）
- **标签库（每项最多 2 个）**：`打出即听`、`进张最多`、`易胡度高`、`好形联络`、`对手现物`、`防放炮`、`留鬼优先`、`不拆好形`、`期望值最高`。

---

## 6. Web 大厅与牌桌交互设计（U1 能力贴槽）

### 6.1 大厅开局配置条（`#lobbyPage`）

- 位置：放在 `#lobbyPage` 现有规则只读芯片与「快速开局」主按钮之间，不挤占品牌区与最近对局。
- 控件：
  1. **AI 档位三选一分段按钮**（`#aiProfileGroup`）：`新 AI · 增强版`（默认选中） | `新 AI · 期望值` | `经典旧 AI`，下方一行浅色说明「同时作为你的军师与对手策略」。
  2. **两个轻复选开关**：
     - `#lobbyAiAssistToggle`：`AI 辅助指引`（默认勾选）
     - `#lobbyNoTimeoutToggle`：`不限时思考`（默认勾选 → 传 `turnTimeoutMs: 0`；取消勾选 → 恢复默认 15 秒限时；若 URL 显式带 `?turnTimeoutMs=` 则以 URL 参数优先）
- 「再来一局」继承：结算页点击「再来一局」时，沿用本局的 `aiProfile`、`aiAssistEnabled` 与 `turnTimeoutMs`。

### 6.2 牌桌轻量标牌与军师条（`#tablePage`）

1. **手牌「荐」角标**：
   - 当 `aiAdvice.recommendedAction === 'discard'` 且 `recommendedTileIndex === idx` 时，在对应手牌按钮左上角渲染 `.tile-ai-mark`（「荐」）并加柔和描边 `.tile--ai-recommended`。
   - 现有「听」角标 `.tile-ting-mark` 位于右上角，两枚角标左右分离，互不遮挡；读屏 `aria-label` 自动追加「，AI 推荐」。
   - 不主动改写 `appState.selectedTileIndex`，保持玩家摸牌选牌习惯。
2. **动作印章「荐」徽标**：
   - 当 `aiAdvice.recommendedAction` 为 `hu` / `gang` / `peng` / `chi` / `pass` 时，在对应 `.action-btn` 右上角贴 `.action-ai-badge`（「荐」）。
   - 多组吃法时，同步给 `#chiCombinationChoices` 中 `data-chi-combination-index === recommendedChiIndex` 的牌组按钮加 `.chi-choice--ai-recommended` 高亮框。
   - 即使推荐「过」，也只贴「荐」标，**不改变主印章样式与动作顺序**。
3. **单行 AI 军师条（`#aiAdviceBar`）**：
   - 位于 `.hand-panel` 内、`.hand-head` 下方（紧邻 `#tingBar`），高度控制在 32–36px。
   - 左侧：攻守小徽标（绿=进攻 / 琥珀=谨慎 / 红=防守）+ `aiAdvice.summary`。
   - 右侧：`看理由 ▾`（切换 `#aiAdviceDetail` 显隐，`aria-expanded` 联动）+ `辅助：开`（调用 `ai_assist` 动作关闭）。
   - **关闭辅助收敛态**：`aiAssistEnabled === false` 时，`#aiAdviceBar` 与 `#aiAdviceDetail` 隐藏，仅在 `.hand-head` 右侧展示极简幽灵按钮 `#enableAiAssistBtn`（「开启 AI 辅助」），牌桌恢复零占位原貌。
   - **托管期间**：`autoHost === true` 时自动隐藏军师条与「荐」标。
4. **原位折叠理由卡（`#aiAdviceDetail`）**：
   - 展开时显示在 `#aiAdviceBar` 正上方（不挤走四家座位与中央牌河），包含：
     - 头部：当前档位标签（如 `新 AI · 增强版`）+ 当前向听步数 + `stanceReason` + 若有 `extraNote` 显示一行提示。
     - 候选对比区：最多 3 行紧凑卡片/行表，展示牌面/动作名、向听、有效进张、安全度（`安全`/`中`/`高危`）、（期望值档位展示综合分）、标签与一句中文理由。
     - **交互联动**：点击某条打牌候选，会选中手牌中对应的 `tileIndex` 使其抬起便于端详，但**绝不自动提交出牌**。
   - 键盘支持：按下 `Esc` 优先收起 `#aiAdviceDetail`（接入现有 `PF-WEB-04` 逐层关闭栈）。
   - 移动端（≤760px）：军师条保持单行截断省略号 +「理由」按钮，展开卡片设 `max-height` 内滚，确保手牌与动作钮始终可点。

---

## 7. 边界情况、缓存与安全降级

| 场景 | 设计处理 |
|---|---|
| **手牌有重复牌（如 2 张九万）** | 顾问按牌种（`type + value`）去重后再取 Top-3；标牌与点选联动指向同类最右侧那张 |
| **鬼牌局** | 顾问透传 `game.ghostTile`，严格沿用留鬼逻辑；若极端情况推荐打鬼，文案明确标示「涉及鬼牌，请谨慎」，且点击出牌仍走 `#ghostDiscardModal` 二次确认 |
| **抢杠胡窗口** | `isRobbingKong && hu 可用` 时直接最高优先级推荐「抢杠胡」 |
| **自己回合可自摸 / 可暗杠补杠** | 自摸最高优；暗杠/补杠走 `shouldGang` 决策，不建议杠时把原因放进 `extraNote` |
| **顾问内部异常（Fail-Safe）** | `buildAiAdvice` 外层 `try/catch` 兜底；异常时记录 warning 日志并返回 `null`，绝不影响正常摸打与 `POST /games/:id/actions` |
| **缓存与性能** | `GameSession` 新增 `adviceCache: { key: string; advice: TableAiAdvice | null }`，键由 `fingerprint() + aiProfile` 组成；关闭辅助时直接短路返回 `null` |
| **AI 档位非法参数** | `POST /games` 返回 HTTP `400`；`POST /games/:id/actions` 传非法 `ai_assist` 返回 HTTP `400` 且校验指纹未脏写 |

---

## 8. 测试与验证矩阵

所有测试纳入本仓门禁 `npm run test:gate` 及 Web E2E 矩阵：

1. **单元测试（`tests/majiang/ai-advisor.test.ts`）**：
   - `parseAiProfile` 校验合法/非法档位与参数映射。
   - 3 档预设（`p1_enhanced` / `p1_ev` / `legacy`）分别产出完整 `TableAiAdvice` 结构。
   - 同牌种手牌去重后 Top-3 无重复牌种。
   - 鬼牌局不轻易推荐打鬼牌；可自摸必推自摸；抢杠胡必推抢杠胡。
   - 鸣牌质量门控：该碰/吃时推荐对应动作（含多组吃法准确返回 `recommendedChiIndex`），不该鸣时推荐 `pass` 并给出中文门控理由。
   - 分家防守触发 `defense` / `cautious` 态并点名威胁座位。
   - 异常输入安全降级返回 `null` 不抛未捕获异常。
2. **会话与 API 集成测试（`tests/majiang/integration/api-ai-assist.test.ts`）**：
   - `POST /games` 传入 `aiProfile`、`enableAiAssist: true`、`turnTimeoutMs: 0`，校验快照含 `aiAdvice` 且 3 家对手策略同步。
   - `POST /games/:id/actions` 发送 `{ id: 'ai_assist', enabled: false / true }` 即时关闭/开启且不脏写牌局、不写复盘关键事件。
   - 非法 `aiProfile` 与终局态切换 `ai_assist` 返回 400 且状态不变。
   - 开启 `auto_host` 时 `aiAdvice` 抑制为 `null`。
3. **Web E2E 测试（Playwright，复用现有测试夹具）**：
   - 大厅选择 AI 档位 + 开启 AI 辅助 + 不限时开局，牌桌无倒计时且出现军师条与手牌「荐」标。
   - `ting-discard-ready` 夹具验证手牌「荐」与「听」双角标同时展示互不遮挡。
   - `peng-ready` / `chi-multi-ready` 夹具验证动作钮「荐」标、多吃法高亮、「过」永不成为主按钮。
   - 点击「看理由」展开 `#aiAdviceDetail`，验证 Top-3 候选渲染；点击第 2 候选仅抬牌不自动打出；按 `Esc` 收起。
   - 局内点关闭辅助后军师条与「荐」标消失，再点「开启 AI 辅助」恢复。
4. **人工验收（Desktop 1440×900 & Mobile 390×844）**：
   - 自动化通过不等于视觉与体验通过；实施完成后需在真实浏览器中对大厅配置条、牌桌军师条、双角标共存、展开理由卡与手机端窄屏做人工静帧与手感核销。

---

## 9. 产品交付主轴衔接

严格遵循 `docs/product/product-ui-delivery-axis.md`：

1. **产品功能总清单登记**：在 `docs/product/majiang-feature-catalog.md` 中新增规划行（状态 `📋 规划`）：
   - `PF-LOB-14`：大厅 AI 策略档位选择（增强版 P1 / 期望值 / 旧 AI）+ AI 辅助开关 + 不限时练习开关。
   - `PF-TBL-28`：局内 AI 辅助打牌指引（手牌/动作「荐」标、单行军师条、原位展开 Top-3 理由卡与局内开关）。
   - `PF-API-09`：开局策略档位/辅助参数、快照 `aiAdvice` 与局内 `ai_assist` 开关动作。
2. **PRD 与 UI 稿门禁**：开码前补齐轻量迭代 PRD（引用上述 `PF-*` 编号）及 U1 贴槽界面稿并由用户批准。
3. **实施计划**：本设计文档经用户审阅确认后，进入 `writing-plans` 生成按切片拆分的实施计划。
