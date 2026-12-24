# 设计：修正向听数根因，提升麻将 AI 胜率（路线 A）

> **状态**：已实施（2026-12-24）；1000 局 P1 胜局占比 = 38.45%（闸门：25~40，待用户决定是否做路线 B）  
> **日期**：2026-12-24  
> **前序**：`docs/superpowers/specs/2026-11-20-majiang-ai-algorithms-survey-design.md`（P1 14.55%、P2 5.81%，均未达 25% 均势）  
> **相关代码**：`src/majiang/core/rule-engine.ts`、`src/majiang/strategy/heuristics/discard-ranker.ts`  
> **评测脚本**：`scripts/training/majiang/battle-p1-vs-legacy-1000.ts`（已存在，复用）

## 1. 问题

P1（向听主序）与 P2（期望值）都弱于旧权重 AI（legacy）。排查发现二者共同依赖的
`RuleEngine.calculateShanten`（向听数：离听牌还差几步）本身失真，策略层据此挑牌等于按噪声挑牌。

| 缺陷 | 位置 | 后果 |
|------|------|------|
| 刻子/对子与顺子**重复用同一批牌** | `calculateRegularShanten` + `countSequences` | 面子数虚高 |
| 顺子**贪心**从小到大取，不穷举拆法 | `countSequences` | 漏掉最优拆法 |
| 搭子**重叠计数** | `countSequences` 的 `potential++` | 搭子数虚高 |
| **不认鬼牌**（万能牌） | 全部向听函数 | 鬼局判断完全错位 |
| 结果**截断到 0** | `Math.max(0, shanten)` | 听牌后所有候选 ukeire=0，无法挑宽听口 |
| **测试专用硬编码牌型** | `calculateShanten` 开头、十三幺函数开头 | 特定手牌返回假值 |
| ukeire（有效牌）按**种类**计，不看剩余张数 | `discard-ranker.ts` `countUkeire` | 已绝张的牌仍算有效 |

## 2. 目标与验收

| 目标 | 可观察验收 |
|------|------------|
| 向听数正确 | 新增单测覆盖：完整和牌 = -1、听牌 = 0、一向听、刻子与顺子共用牌型、七对子、鬼牌代用 |
| 不破坏现有行为 | `tests/majiang/` 全绿；`game-session.ts` 三个听牌夹具仍通过自检 |
| 胜率 | `battle-p1-vs-legacy-1000.ts` 1000 局：1×P1 vs 3×legacy，`p1WinRateAmongDecidedPct` **≥ 40** |

未达 40 时的闸门：25~40 → 带数据回用户决定是否做路线 B（吃碰杠决策 + 后期防守）；< 25 → 继续排查根因，不调参凑数。

## 3. 设计

```mermaid
graph LR
  subgraph CORE["core rule-engine.ts"]
    S1["普通牌型 按花色穷举拆法"]
    S2["七对子 十三幺 标准公式 删硬编码"]
    S3["可选 ghost 参数 鬼当万能牌"]
    S4["和牌返回 -1"]
  end
  subgraph STRAT["strategy discard-ranker.ts"]
    U1["ukeire 按剩余张数计"]
    U2["向听数传入本局鬼"]
  end
  CORE --> STRAT
```

### 3.1 core：`calculateShanten(player, ghost?)`

- **普通牌型**：手牌转 34 格计数；逐花色递归拆出面子（刻子/顺子）、搭子（对子/两面/嵌张/边张）、将牌，
  取 `8 - 2×面子 - 搭子 - 将` 最小值；面子 + 搭子 ≤ 4（含副露数）。每张牌只用一次。
- **七对子**：`6 - 对子数 + max(0, 7 - 牌种数)`，仅门清。
- **十三幺**：`13 - 幺九种数 - (有幺九对子 ? 1 : 0)`，仅门清（本仓 `win-conditions_thirteen-orphans.ts` 已支持）。
- **鬼牌**：传入 `ghost` 时先移出鬼牌，对其余牌算向听，再 `max(下限, 向听 - 鬼数)`，下限为 14 张型（张数 ≡ 2 mod 3）取 -1、13 张型取 0。
  标 `ponytail:` 注释——近似上限：鬼数多时略乐观；升级路径为把鬼作为拆解中的通配槽。
- **返回 -1**：完整和牌返回 -1，与函数原注释一致。

### 3.2 strategy：`discard-ranker.ts`

- `countUkeire` 改为：对每种能让向听减少的牌，累加 `4 - 手牌中该牌数 - 副露中该牌数 - 可见弃牌中该牌数`（下限 0）。
- 调用 `calculateShanten` 时传入 `ctx.ghost`。

### 3.3 不改

- 胡 / 吃 / 碰 / 杠权威判定、UI、Session 行为、P2 评估器公式。
- 默认对局 AI 仍为 legacy；P1 达标后是否切默认由用户决定。

## 4. 风险

| 风险 | 处置 |
|------|------|
| 现有单测按旧近似值断言（如「允许一定误差」） | 改为精确值；断言语义不变的保留 |
| 截断去除后，调用方把 0 当「听牌或已和」 | 逐一检查 `calculateShanten` 调用方（`game-session.ts` 夹具、`rule-engine.ts` 出牌建议、测试） |
| 性能：每次出牌约 14×34 次向听计算 | 逐花色计算 + 缓存；冒烟 20 局观察耗时 |

## 5. 硬不做

- 不引入新依赖；不做模拟对局 / 强化学习（路线 C）；不做吃碰杠决策（路线 B）。
- 不为达标调 legacy 或改评测脚本计数口径。

## 6. 结果

| 指标 | 改前 | 改后 |
|------|------|------|
| P1 胜局占比（1000 局） | 14.55% | 38.45% |
| 决出胜负局数 | — | 996（P1 383 / legacy 613 / 流局 4） |
| 失败局数 | — | 0 |

产物：`models/majiang/battle-p1-vs-legacy-1000-shanten-fix.json`
