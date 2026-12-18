# 设计：听牌后自动托管（Session 托管环）

> **状态**：设计已人批（决策卡分段确认）；待人审本规格后进入实现计划  
> **日期**：2026-12-18  
> **决策**：方案 1 — `GameSession` 托管环；UI 只开关；禁止 UI 重写 core  
> **相关**：复盘关键节点快照（同会话已落地、可分 commit）；`AUTO_PLAY_MODE`（4 AI 全自动）**不是**本能力，勿混用  
> **文案**：广东推倒胡 PRD 禁止「听牌」作主文案；UI 用「托管」，勿写日式「听牌/立直」主标签

## 1. 问题

人手已听（向听数 = 0）后，仍需每巡手动摸打；玩家希望开一个「托管」开关后，系统代摸代打直到胡牌、流局或其他家胡牌。  
仓库已有向听与保听弃牌启发式，但没有「人手听后托管」这条能力。

## 2. 目标

| 目标 | 可观察验收 |
|------|------------|
| 仅已听可开 | 向听 ≠ 0 时开托管失败（API 400）；UI 靠快照灰显/隐藏 |
| 托管代打 | 开着后无需人手 `discard` 即可推进至 `hu` / `draw` / 他家胡 |
| 仅托管才自动胡 | 未开托管：能胡只出「胡」按钮等人确认（另一会话约定）；开着：自摸/荣和均自动胡 |
| 托管中跳过吃碰杠 | 响应窗：能胡 → 自动胡；否则 → 自动过 |
| 可关 | 关后停在当前人类决策点，恢复手动 |
| 分层 | UI 不重写 `src/majiang/core/` 权威判定 |

## 3. 硬不做

- 报听锁死（禁取消、禁吃碰杠的「立直式」）——已否决；现为可关开关，且托管中直接自动过  
- 仅前端定时点按钮  
- 把人类临时改成 AI 身份  
- 未听就开全自动代打  
- 与 `AUTO_PLAY_MODE`（4 AI）混成一条开关  
- 本规格改复盘时间线形态（复盘已定关键节点，可另 commit）

## 4. 产品行为

```mermaid
flowchart TB
  Ready["向听等于 0"] --> CanOpen["可开托管"]
  CanOpen --> On["autoHost 开"]
  On --> Stop{"停点"}
  Stop -->|"终局"| End["结束"]
  Stop -->|"响应窗"| R{"能胡?"}
  R -->|"是"| AutoHu["自动胡"]
  R -->|"否"| AutoPass["自动过"]
  Stop -->|"你的回合"| T{"能自摸胡?"}
  T -->|"是"| AutoHu
  T -->|"否"| Keep["保听代出"]
  AutoPass --> Ai["再走 AI"]
  Keep --> Ai
  Ai --> Stop
  AutoHu --> End
  On --> Off["随时关托管"]
  Off --> Manual["恢复手动"]
```

| 项 | 约定 |
|----|------|
| 形态 | 自动托管开关（不是报听锁死） |
| 何时可开 | 仅已听：`RuleEngine.calculateShanten === 0` |
| 未开托管 · 能胡 | 显示「胡」按钮，不自动胡 |
| 已开托管 · 能胡 | Session 自动胡（自摸 + 响应窗荣和） |
| 已开托管 · 不能胡 · 出牌 | 复用 strategy 保听弃牌（听口可变） |
| 已开托管 · 响应窗不能胡 | **自动过**（不吃、不碰、不杠） |
| 吃碰后暂时不听 | 开关可保持开；下一巡尽量打回听 |
| 关托管 | 立即停止代执行；当前决策点等人手 |

## 5. 架构分层

| 层 | 职责 | 禁止 |
|----|------|------|
| **Session** `GameSession` | 记 `autoHost`；开/关动作；托管环；快照字段；与 AI 续走衔接 | 改胡碰杠公式 |
| **core** | `calculateShanten`、合法动作、胡判定 | 感知托管开关 |
| **strategy** | `pickDiscardIndex` / EV 等保听启发式 | 把人类改成 AIPlayer |
| **UI** | 手牌标题旁「托管」开关；读快照；托管中禁选手牌出牌 | 自算向听、自选弃牌、定时假点 |

托管环嵌在现有 `advanceAiUntilHumanOrEnd` 旁：AI 停在人类决策点后，若 `autoHost` 则代执行一步，再续走 AI；须保留步数 guard，避免死循环。

## 6. API 与快照

### 6.1 开/关

沿用 `POST /games/:id/actions`：

```json
{ "id": "auto_host", "enabled": true }
```

| 规则 | 行为 |
|------|------|
| `enabled: true` | 仅当向听 = 0 且未终局；否则 400，快照不变 |
| `enabled: false` | 只要当前开着即可关 |
| 开成功后 | 若正轮到你出牌/能胡/响应窗，**立刻**跑托管环（不必再等人手点一次） |
| 返回 | 整桌 `TableSnapshot` |

`auto_host` 是 Session 元动作，**不**进入 core 合法动作表；由 `GameSession.applyAction` 单独受理（可走与 `availableActions` 并列的元动作分支）。

### 6.2 快照字段

| 字段 | 类型 | 含义 |
|------|------|------|
| `autoHost` | `boolean` | 当前是否开着 |
| `canEnableAutoHost` | `boolean` | 向听 = 0 且未终局（供 UI 灰显/隐藏） |

UI 只读上述字段，不本地算向听。

## 7. UI（U1 能力贴槽）

| 项 | 约定 |
|----|------|
| 位置 | 手牌区标题行（「你的手牌」旁）；不进侧栏、不塞进胡碰杠动作钮群 |
| 文案 | 「托管」 |
| 未可开 | 灰显或隐藏（以 `canEnableAutoHost` 为准；实现二选一，默认灰显保留发现性） |
| 托管中 | 禁用手牌点击出牌；动作条吃碰杠在托管中因会话已自动过，一般不可见/不可点 |
| 关 | 随时可关 |

## 8. 改动落点（实现时）

| 区域 | 文件（预期） | 改什么 |
|------|--------------|--------|
| Session | `src/majiang/session/game-session.ts` | `autoHost` 状态；`auto_host` 动作；托管环；与 AI 续走衔接 |
| 快照 | `src/majiang/session/table-snapshot.ts`、`index.ts` | `autoHost` / `canEnableAutoHost` |
| 策略 | `src/majiang/strategy/heuristics/` | 复用，原则上不改 API |
| API | `src/majiang/ui/api-server.ts` | 透传即可（若 body 需认 `enabled`） |
| Web | `docs/majiang/web-ui-prototype/` | 手牌旁开关；读快照；托管中禁手牌点击 |
| 单测 | `tests/majiang/`（如 `auto-host.test.ts`） | 见下节 |

大厅/原型其它未提交 UI 改动与本能力无关，**勿混同一 commit**。

## 9. 验收（单测优先）

1. 夹具听牌 → `auto_host` enabled true → 无需人手 `discard` 即推进至 `hu` 或 `draw`（或明确终局）。  
2. 向听 ≠ 0 时 `enabled: true` → 400，`autoHost` 仍为 false。  
3. 开着后关 → 停在人类决策点；再出牌须人手。  
4. 托管中响应窗不能胡 → 状态前进且未形成人类吃/碰/杠（等价自动过）。  
5. 未开托管 + 能胡夹具 → 快照有可用 `hu`，对局不自动结束。  
6. 快照含 `autoHost` / `canEnableAutoHost`，与开关一致。

## 10. 范围边界

本规格 = 听后 Session 托管环 + API/快照 + Web 开关贴槽。  
不做：复盘时间线改形态、侧栏 `eventTimeline` 与 `replay` 同步、4 AI `AUTO_PLAY_MODE` 改造、视觉冲顶。
