# 设计规格：最近对局 / 清空本会话累计 / 复盘（F-06 · F-09 · F-27 · F-28）

> 状态：**已批（2026-12-18）**  
> PRD：`docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/prd.md` §5.1  
> UI 稿：`ui/replay-hifi.html`（新）、`ui/lobby-hifi.html`（演示钮「有会话分 + 最近对局」、点「清空本会话累计」）、`ui/result-hifi.html`（次按钮「查看复盘」）  
> 不在本轮：好友房 F-07（仍 P1 未接入）；`strategy/ai-alphazero` 的 MCTS 终局评估 TODO（训练域，须另行明示）

## 1. 目标与边界

| 功能 | 现状 | 目标 |
|------|------|------|
| F-06 最近对局 | 开局时整表覆盖为当前局「进行中」，结算不回写 | 结算后入列；最多 5 局；最新在上；显示局序 · 模式 · 结局 · 你的本局分 |
| F-09 清空累计 | 点击只弹「未接入」提示 | 原地二次确认 → 清空累计分、局序、最近对局；无数据时置灰 |
| F-27 复盘 | 文字列表 + 原始 JSON；UTC 时间；mock 与真实顺序相反 | 牌谱时间线（正序、本地时间、关键节点朱印）+ 该步桌面（四家牌河 / 副露 / 分数 / 张数）+ 本家手牌；上一步/下一步与 ←/→ |
| F-28 最近对局回看 | 无 | 点最近对局任一条，打开同一复盘视图 |

硬约束：全部只在内存（PRD §4「累计积分本地持久」硬不做）；复盘只亮**本家**手牌，他家只给张数；UI 不改 core 判定（91-majiang-hard-boundaries）。

## 2. 架构与数据流

```mermaid
graph LR
  subgraph CORE["core 规则权威"]
    G["Game 牌山 手牌 牌河 副露"]
  end
  subgraph SES["session 会话层"]
    S["GameSession appendReplay"]
    B["buildReplayBoard 新"]
  end
  subgraph WEB["Web 原型"]
    VM["view-model-adapter 纯函数"]
    APP["app.js 渲染与交互"]
  end
  G --> B
  B --> S
  S -->|"snapshot.replay.timeline"| VM
  VM --> APP
  APP -->|"结算后 recentGames 内存"| APP
```

### 2.1 会话层契约（`src/majiang/session/table-snapshot.ts`）

`TableReplayEntry` 新增可选字段 `board`（可选以兼容旧夹具）：

```ts
export interface TableReplayBoard {
  wallCount: number;
  discardRiver: Record<SeatId, string[]>;
  meldGroups: Record<SeatId, string[][]>;
  selfHand: string[];           // 仅本家；他家手牌不进快照
}
```

- 新增 `buildReplayBoard(game, selfSeatId)`，复用已有 `buildDiscardRiver` 与 `buildSeats` 的副露映射，不另造。
- `GameSession.appendReplay` 每次追加时写入 `board`；`ts` 改为本地时间 `HH:MM:SS`（原为 UTC 切片，比北京时间慢 8 小时）。
- 本家座位：抽出私有 `selfSeatId()`（api 模式 `east`，否则 `south`），`getTableSnapshot` 与 `appendReplay` 共用。

### 2.2 前端纯函数（`docs/majiang/web-ui-prototype/view-model-adapter.js`）

| 函数 | 作用 |
|------|------|
| `buildRecentGameEntry(model, gameIndex, selfName)` | 由结算 model 生成最近对局条目：`{ gameId, gameIndex, enableGhost, outcomeText, selfDelta, seats, selfSeatId, timeline }`；`seats` 与 `timeline` 为结算时的拷贝，供回看 |
| `pushRecentGame(list, entry, max = 5)` | 同 gameId 去重，新条目置顶，截断到 5 |
| `formatReplaySeatLine(seatSummary, seatName)` | 四家摘要转中文，如「东家 100 分 · 手牌 13 张 · 打出 东风」 |

### 2.3 交互（`app.js` + `index.html` + `styles.css`）

- **最近对局**：`applySessionFromResult` 成功写入累计后，同时 `pushRecentGame`；删除开局时覆盖为「进行中」的那行。条目为 `<button>`，点击打开复盘弹窗并载入该条目的 `timeline`。
- **清空累计**：点击后按钮隐藏、原地出现「确认清空累计分和最近对局？ 清空 / 取消」，焦点落在「取消」；确认后 `sessionScore = createDefaultSessionScore()`、`recentGames = []`、`sessionAppliedGameId` 保留（避免当前已结算局被再次计入），toast「已清空本会话累计」。无局时按钮 `disabled`。
- **复盘弹窗**：沿用 `#replayModal`，内部结构改为稿面三区（牌谱 / 桌面 / 本家手牌 + 步进条）。数据源二选一：当前局 `model.replay.timeline`（结算页进入）或最近对局条目（大厅进入）。`appState.replayView = { timeline, seats, selfSeatId, title, meta, index }`。座位方位复用 `seatIdAtVisual`，牌面复用 `applyTileVisual`。默认停在第 1 步。←/→ 仅在弹窗打开时生效，Esc 关闭（沿用 `closeOverlay`）。
- **mock 同步**：`defaultActionHandler` 的 `addEvent` 改为 `push`（与 Session 同为正序），并带最小 `board`，保证离线演示和真接口表现一致。
- 旧数据兼容：条目无 `board` 时桌面区显示「该步无牌面记录」，时间线照常可用。

## 3. 错误与边界

| 情况 | 处理 |
|------|------|
| timeline 为空 | 弹窗显示「本局没有可复盘的记录」，步进钮置灰 |
| abort（中止）局 | 不入累计、不入最近对局（与现有累计规则一致） |
| 同一局重复渲染结算 | `sessionAppliedGameId` 防重；`pushRecentGame` 同 gameId 去重 |
| 清空后在结算页点「再来一局」 | 新局从第 1 局开始计 |

## 4. 测试

| 层 | 文件 | 断言 |
|----|------|------|
| L1/L2 | `tests/majiang/replay-timeline.test.ts`（扩） | 每个节点有 `board`；`selfHand` 张数与当时本家手牌一致；他家无手牌明文；碰后副露出现在 `meldGroups`；`ts` 为本地时间 |
| L1 | `tests/majiang/web-recent-replay.test.ts`（新） | `pushRecentGame` 置顶 / 去重 / 截断 5；`buildRecentGameEntry` 结局文案与本局分；`formatReplaySeatLine` 中文 |
| L3-mock | 现有 `tests/majiang/web-result.test.ts` / `web-table-v3.test.ts` 中 `replayModal` 断言按新结构调整 | 打开复盘、步进、Esc 关闭 |
| 门禁 | `npm run test:gate` | 全绿 |

人验登记进 `human-verify-ledger.md`：HV-UI（复盘弹窗三区布局、窄屏堆叠）、HV-UX（←/→ 与焦点）、HV-DATA（真接口一局打完后最近对局与复盘内容）。

## 5. 改动文件清单

- `src/majiang/session/table-snapshot.ts`、`src/majiang/session/game-session.ts`
- `docs/majiang/web-ui-prototype/{index.html, app.js, styles.css, view-model-adapter.js, ui-copy.js}`
- `tests/majiang/replay-timeline.test.ts`、`tests/majiang/web-recent-replay.test.ts`（新）、受影响的 web 测试
- `docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/human-verify-ledger.md`
