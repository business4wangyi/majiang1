# 设计：P1 吃碰杠决策 + 后期防守（路线 B）

> **状态**：已实施（2026-12-24）；第一步 44.43%，第二步 43.42%（闸门：达标）  
> **日期**：2026-12-24  
> **前序**：`docs/superpowers/specs/2026-12-24-majiang-ai-shanten-fix-design.md`（路线 A：P1 14.55% → 38.45%）  
> **评测脚本**：`scripts/training/majiang/battle-p1-vs-legacy-1000.ts`（复用，不改计数口径）

## 1. 问题

| 现状 | 位置 | 后果 |
|------|------|------|
| 所有 AI 能杠 / 碰 / 吃就无条件执行 | `src/majiang/ui/game-event-handler.ts` `checkOtherPlayersResponse`（杠、碰、吃三段） | 鸣牌后向听不降反升也照鸣，手牌被拆散、门清被破 |
| 所有 AI 摸牌后能暗杠 / 补杠就杠 | 同文件 `checkSpecialActions` | 同上（影响较小） |
| P1 出牌只在向听与有效牌都打平时才看现物 | `src/majiang/strategy/heuristics/discard-ranker.ts` 排序 | 牌墙将尽、别家已鸣两组时仍全力进攻，易放铳 |

## 2. 目标与验收

| 步骤 | 内容 | 可观察验收 |
|------|------|------------|
| 第一步 | P1 吃碰杠决策 | 单测覆盖「降向听才鸣」「不降不鸣」「多种吃法选最优」「杠不升向听才杠」；`tests/majiang/` 全绿；1000 局 `p1WinRateAmongDecidedPct` ≥ **36.95**（38.45 − 1.5） |
| 第二步 | P1 后期防守 | 单测覆盖「危险模式开关条件」「危险模式下安全度优先」「非危险模式排序不变」；全绿；1000 局 ≥ 第一步实测值 − 1.5 |
| 合计 | — | 第二步做完 1000 局 ≥ **40** 达标 |

误差说明：1000 局胜局占比的统计误差约 ±1.5 个百分点，故「不低于上一步」按「不低于上一步 − 1.5」判定。

闸门：任一步低于该步门槛 → 停下排查根因（抽查 P1 实际鸣 / 不鸣与出牌），不调参凑数；第二步做完仍 < 40 → 带数据回用户决定。

## 3. 设计

```mermaid
graph TB
  subgraph FLOW["对局流程 game-event-handler.ts"]
    R["别家弃牌 合法可杠碰吃"] --> Q{"座位是 P1 AIPlayer"}
    Q -->|"否"| OLD["照旧无条件执行"]
    Q -->|"是"| ASK["问 AIPlayer 要不要做"]
    ASK -->|"不要"| SKIP["视为该座位过 流程继续"]
    ASK -->|"要"| DO["调用原 handlePeng handleChi handleGang"]
  end
  subgraph STRAT["strategy 层"]
    CE["call-evaluator.ts 模拟鸣牌后向听"]
    DM["defense-mode.ts 判定危险模式"]
    DR["discard-ranker.ts 危险模式安全度优先"]
  end
  ASK --> CE
  DM --> DR
```

### 3.1 strategy：`call-evaluator.ts`（新建，纯函数）

记 `cur = calculateShanten(当前手牌 + 副露, ghost)`。

- **碰 / 吃**：模拟鸣牌（从手牌移出用于组合的牌，加一组副露），再对剩余手牌每种弃牌求向听，取最小值 `best`。
  **仅当 `best < cur` 时鸣**。吃有多种组合（`RuleEngine.findChiCombinations`）时逐个评估，返回 `best` 最小的组合下标；都不降向听则不吃。
- **杠**（明杠 / 暗杠 / 补杠）：模拟杠后（移出杠用牌、加一组副露，不含补摸）求向听 `after`，**`after ≤ cur` 时杠**。
- 只决定「合法动作里做不做」，合法性仍由 `RuleEngine.canPeng / canChi / canGang` 判定。

### 3.2 strategy：`defense-mode.ts`（新建，纯函数）

`isDefenseMode({ tilesLeft, opponentMeldCounts, ownShanten })` 返回 true 当且仅当同时满足：

| 条件 | 阈值 |
|------|------|
| 牌墙剩余张数 | `tilesLeft ≤ 24` |
| 任一对手副露组数（`revealedSets.length`） | `≥ 2` |
| 自己出牌前（含刚摸的牌）的向听，认本局鬼 | `ownShanten ≥ 2` |

阈值在本设计中一次定死，验收前后都不调。标 `ponytail:` 注释——近似上限：只看副露数与牌墙，不读对手弃牌节奏；升级路径为按对手弃牌推断听牌概率。

### 3.3 strategy：`discard-ranker.ts`

- `DiscardRankContext` 增加可选 `defense?: boolean`。
- `defense === true` 时排序改为：危险度 → 向听 → 有效牌 → legacy 值 → 下标；否则排序完全不变。
- 危险度沿用现有 `scoreDanger`（现物 0、字牌 1、其余 2），不另造。

### 3.4 strategy：`ai-player.ts`

- 新增 `setTableInfo({ tilesLeft, opponentMeldCounts })`，与现有 `setVisibleDiscards` 同一处由 `handleDiscard` 从 handler 取值后设置。
- P1 出牌时用 `isDefenseMode` 算出 `defense` 填入上下文；legacy / P2 不填。
- 新增 `decideCall(action, tile)`：P1 返回 call-evaluator 结果（碰 / 杠为布尔，吃为组合下标或 -1）；非 P1 一律返回「做」（吃返回 `undefined` 下标，即沿用原选组逻辑）。

### 3.5 流程接入：`game-event-handler.ts`

- `checkOtherPlayersResponse` 杠、碰、吃三段的 AI 分支、`checkSpecialActions` 的 AI 杠分支：若玩家是 `AIPlayer`，先调 `decideCall`；回答不做则跳过该动作，流程照常往下（碰被拒后仍检查吃）。
- 吃被接受时把组合下标传给现有 `handleChi(player, tile, index)`。
- 人类玩家分支、胡牌分支不改。

### 3.6 不改

- 胡 / 吃 / 碰 / 杠合法性判定（`src/majiang/core/`）、UI 展示、Session 行为。
- legacy、P2、人类托管（`game-session.ts` 的 `pickDiscardIndex` 调用不传 `defense`）。
- 默认对局 AI 仍为 legacy。

## 4. 风险

| 风险 | 处置 |
|------|------|
| 拒鸣后流程走向变化（如碰被拒后下家吃） | 单测覆盖 P1 拒碰后下家仍可吃；流程顺序不改 |
| `handleDiscard` 之外的出牌路径（`getAIMove` 直调）拿不到桌面信息 | 未设置时 `defense` 视为 false，退化为现有行为 |
| 鸣牌评估性能：每次约 11×1 + 组合数 次向听 | 向听已按花色缓存；冒烟 20 局观察耗时 |

## 5. 硬不做

- 不引入新依赖；不做模拟对局 / 强化学习（路线 C）；不改 legacy / P2 行为。
- 不为达标调阈值或改评测脚本计数口径。
- 不做对手听牌概率推断、不细化危险度分级（留作 `ponytail:` 升级路径）。

## 6. 结果

| 步骤 | P1 胜局占比（1000 局） | 决出胜负局数 | 失败局数 | 闸门 | 产物 |
|------|----------------------|-------------|---------|------|------|
| 路线 A 基线 | 38.45% | — | — | — | `models/majiang/battle-p1-vs-legacy-1000-shanten-fix.json` |
| 第一步 吃碰杠决策 | 44.43% | 997 | 0 | ≥ 36.95 通过 | `models/majiang/battle-p1-vs-legacy-1000-route-b-calls.json` |
| 第二步 后期防守 | 43.42% | 995 | 0 | ≥ 42.93 且 ≥ 40 达标 | `models/majiang/battle-p1-vs-legacy-1000-route-b-defense.json` |
