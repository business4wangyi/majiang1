# 麻将 P1 AI 防守重做设计：精细 4 档危险度与软硬结合防守

- 日期：2026-12-24
- 分支：`develop`
- 前置：`docs/superpowers/specs/2026-12-24-majiang-ai-selfplay-tuning-design.md`

## 1. 背景与诊断证据

首轮 6 参数自我对弈调参产出 0 个晋级挑战者。随后进行的 **800 局对局诊断**（400 局「P1 对 3 旧版 AI」+ 400 局「4 个 P1 内战」）暴露了旧版防守失效的两个直接原因：

1. **触发门槛与实际对局节奏脱节**：
   - 对局结束时平均剩余牌墙 **45~50 张**，剩余 `<24` 张的局仅占 **2%~5.5%**，流局率接近 0%。
   - P1 内战放铳率 **20.5%**（对旧版 AI **17.5%**），但放铳时 P1 处于 `≥2` 向听的仅占 **3%~7%**，**33%~35%** 发生在 **1 向听**。
   - 放铳时，胡牌对手已有副露（吃/碰/杠）的比例高达 **78%~89%**。
2. **危险度区分过粗、防守策略过硬**：
   - 放铳牌中 **74%~79%** 为中张（2~8），但旧版 `scoreDanger` 未区分中张与幺九（1、9）。
   - 旧版触发防守后直接以「危险度第一」排序，在 1 向听或好形时容易拆毁向听数，导致进攻速度受损。

## 2. 设计目标与非目标

- **目标**：
  1. 将危险度细分为 4 档：熟张（`0`）、未现字牌、未现幺九（1、9）、未现中张（2~8）。
  2. 引入「软防守」打分权重 `defenseDangerWeight`：防守触发时允许在同向听候选牌中用危险度折算有效牌，避免盲目拆向听；权重为 `0` 时完全回退为旧版硬防守。
  3. 放宽牌墙触发上限搜索范围至 `84`，使自我对弈调参循环能够有效探索中盘防守组合。
  4. **严格等价保证**：新默认参数下与改造前 800 局逐局胜者 100% 一致。
- **非目标**：
  - 不改动 `src/majiang/core/` 权威规则层与任何 UI。
  - 本轮不引入对手花色读牌、蒙特卡洛模拟或神经网络。

## 3. 架构与接口变更

```mermaid
graph LR
  A["isDefenseMode 判断是否进入防守"] --> B["scoreDanger 计算 4 档危险度"]
  B --> C["compareDiscardCandidates 软硬结合排序"]
  C --> D["selfplay-loop 自动搜索 8 参数组合"]
```

### 3.1 参数扩展（`src/majiang/strategy/heuristics/p1-params.ts`）

在 `P1Params` 中保留原 6 个字段，新增 2 个字段（共 8 个）：

| 参数名 | 含义 | 等价默认值 | 搜索范围（`P1_PARAM_SPACE`） |
| --- | --- | --- | --- |
| `defenseTilesLeftMax` | 防守开关：牌墙剩余张数 ≤ 此值 | `24` | `min: 12, max: 84, step: 4`（上限由 72 放宽至 84） |
| `defenseOpponentMeldsMin` | 防守开关：至少一个对手副露组数 ≥ 此值 | `2` | `min: 1, max: 3, step: 1` |
| `defenseOwnShantenMin` | 防守开关：自己向听 ≥ 此值 | `2` | `min: 1, max: 4, step: 1` |
| `dangerHonor` | 未现字牌（风/箭）危险值 | `1` | `min: 0, max: 3, step: 1` |
| `dangerSuit` | 未现幺九数牌（1、9）危险值 | `2` | `min: 1, max: 3, step: 1` |
| `dangerMiddle` | **新增**：未现中张数牌（2~8）危险值 | `2` | `min: 1, max: 5, step: 1` |
| `ukeireTolerance` | 非防守时有效牌差 ≤ 此值先比危险度 | `0` | `min: 0, max: 4, step: 1` |
| `defenseDangerWeight` | **新增**：防守时每点危险度折算的有效牌惩罚；`0` 表示旧版硬防守 | `0` | `min: 0, max: 6, step: 1` |

`src/majiang/strategy/heuristics/p1-default-params.ts` 同步补齐 `dangerMiddle: 2` 与 `defenseDangerWeight: 0`。

### 3.2 4 档危险度（`src/majiang/strategy/heuristics/discard-ranker.ts`）

`scoreDanger(tile, visibleDiscards, params)` 规则：
1. `tile` 在 `visibleDiscards` 中已出现 → 返回 `0`（熟张）。
2. `tile.type` 为 `FENG` 或 `JIAN` → 返回 `params.dangerHonor`。
3. `tile.value === 1 || tile.value === 9` → 返回 `params.dangerSuit`（幺九）。
4. 其余数牌（`2~8`）→ 返回 `params.dangerMiddle`（中张）。

### 3.3 软硬结合排序（`compareDiscardCandidates`）

当 `defense === true` 时：
- 若 `params.defenseDangerWeight === 0`（旧版硬防守）：保持原逻辑 `if (a.danger !== b.danger) return a.danger - b.danger;`，随后走向听 → 有效牌 → 旧权重 → 下标。
- 若 `params.defenseDangerWeight > 0`（软防守）：
  1. 先比 `shantenAfter`（向听越小越优先，不拆向听）；
  2. 同向听下计算 `score = ukeire - danger * params.defenseDangerWeight`，分数高者优先；
  3. 平手时依次比较：`danger`（小优先）→ `ukeire`（大优先）→ `legacyValue`（小优先）→ `index`（小优先）。

当 `defense === false` 时：完全保持现有排序逻辑不变。

## 4. 测试与验收门禁

1. **单元测试**：
   - `tests/majiang/p1-params.test.ts`：校验 8 个参数默认值与搜索空间合法性。
   - 新增/扩展 `discard-ranker` 单测：覆盖 4 档危险度（熟张/字牌/幺九/中张）、`defenseDangerWeight === 0` 硬防守分支、`defenseDangerWeight > 0` 软防守折算分支。
   - `tests/majiang/selfplay-tuning.test.ts`：确认变异与报告脚本兼容 8 参数。
2. **逐局等价门禁**：
   - 用 `record-winners.ts` 对比改造前后 200 种子（800 局）默认参数逐局胜者，要求 **0 差异**。
3. **调参评测与复测**：
   - 运行 `selfplay-loop.ts`（8 进程）搜索最优 8 参数组合。
   - 若有冠军晋级并通过写回门槛，复跑诊断脚本对比优化前后的放铳率与胜率，产出报告交用户验收。
