# 麻将 P1 旧版听期望四刀独立开关 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 给旧版听期望落地四刀，每刀独立开关、默认关闭；关掉与现版一致。这轮不验证净得分，不改大厅默认。

**Architecture:** 只改 `strategy/heuristics` 与把参数传进去的 `AIPlayer` / 军师。四个 `0/1` 参数挂在 `P1Params`。出牌排序改 `discard-ranker.ts`，吃牌听牌口径改 `call-evaluator.ts`。

**Tech Stack:** TypeScript、Mocha + Chai、`npm run test:unit`

**Spec:** `docs/superpowers/specs/2026-01-02-majiang-p1-tenpai-ev-switches-design.md`

## Global Constraints

- 四开关：`tenpaiNearSafe`、`oneShantenWaitLookahead`、`waitTurnsScale`、`chiTenpaiWaitEase`，默认全 `0`，范围 `{ min: 0, max: 1, step: 1 }`。
- 大厅默认仍是 `p1_enhanced` + `DEFAULT_P1_PARAMS`；禁止把新开关默认改成 `1`。
- 开关关：出牌/吃牌与现版一致。开关开：只启用该刀。
- 不改 `src/majiang/core/`。不跑 1 万局。不优化蒙特卡洛。不做弃和与 `waitEaseWeight = 2`。
- 不重新打开 `shapeLookahead` 当第二刀。
- 单测命令：`npm run test:unit --` 无法按文件过滤时，用 `npm run test:unit`；不要把 `npx mocha -r ts-node/register` 当唯一入口。
- 本仓默认不提交。计划里的提交步骤跳过，等用户明确授权。

## Review Focus

- 开关全关时，现有听牌夹具选张不得变。任务 1、5 覆盖。
- 第一刀不得在听期望差得远时改手。任务 2 覆盖。
- 第二刀不得依赖把 `shapeLookahead` 设为 1。任务 3 覆盖。
- 第三刀未传 `tilesLeft` 时按 50 折算，不得抛错。任务 4 覆盖。
- 第四刀开关关时，现有吃法夹具下标不得变。任务 5 覆盖。

```mermaid
flowchart LR
  T1["任务1 四开关默认0"] --> T2["任务2 近分先避炮"]
  T2 --> T3["任务3 一向听听口"]
  T3 --> T4["任务4 剩余巡数"]
  T4 --> T5["任务5 吃牌同尺"]
```

## 文件结构

| 文件 | 职责 |
|---|---|
| `src/majiang/strategy/heuristics/p1-params.ts` | 四参数类型与搜索范围 |
| `src/majiang/strategy/heuristics/p1-default-params.ts` | 默认值全 0 |
| `src/majiang/strategy/heuristics/discard-ranker.ts` | 第一到第三刀打分与排序 |
| `src/majiang/strategy/heuristics/call-evaluator.ts` | 第四刀吃进听牌口径 |
| `src/majiang/strategy/agents/ai-player.ts` | 把新开关传入鸣牌 |
| `src/majiang/strategy/heuristics/ai-advisor.ts` | 军师鸣牌建议同样传入 |
| `tests/majiang/p1-params.test.ts` | 默认值与搜索范围 |
| `tests/majiang/p1-tenpai-ev-switches.test.ts` | 四刀开关关/开行为 |
| `tests/majiang/call-evaluator.test.ts` | 第四刀吃牌 |

---

### Task 1: 四开关参数默认关闭

**Files:**
- Modify: `src/majiang/strategy/heuristics/p1-params.ts`
- Modify: `src/majiang/strategy/heuristics/p1-default-params.ts`
- Test: `tests/majiang/p1-params.test.ts`

**Interfaces:**
- Produces: `P1Params.tenpaiNearSafe`、`oneShantenWaitLookahead`、`waitTurnsScale`、`chiTenpaiWaitEase: number`；默认 `0`；`P1_PARAM_SPACE` 各 `{ min: 0, max: 1, step: 1 }`。

- [ ] **Step 1: 先改测试期望，确认失败**

在 `tests/majiang/p1-params.test.ts` 的默认值对象与搜索范围对象中，于 `opponentDefenseModel` 后加入四键，默认 `0`，范围 `{ min: 0, max: 1, step: 1 }`。

- [ ] **Step 2: 跑测试确认失败**

Run: `npm run test:unit`
Expected: `p1-params · 默认值与搜索范围` 失败，缺新键。

- [ ] **Step 3: 最小改参数定义与默认值**

`P1Params`、`P1_PARAM_SPACE`、`DEFAULT_P1_PARAMS` 补四键，默认 `0`。不改其它默认数字。

- [ ] **Step 4: 再跑相关测试**

Run: `npm run test:unit`
Expected: 默认值与搜索范围通过。`selfplay-tuning` 若因默认文件字段失败，只补默认文件字段，不改训练逻辑。

- [ ] **Step 5: 提交（跳过，等用户授权）**

---

### Task 2: 第一刀 听牌近分先避炮

**Files:**
- Modify: `src/majiang/strategy/heuristics/discard-ranker.ts`
- Test: `tests/majiang/p1-tenpai-ev-switches.test.ts`

**Interfaces:**
- Consumes: `P1Params.tenpaiNearSafe`
- Produces: `compareDiscardCandidates` 在非防守、双方听牌、开关为 1 且听期望接近时先比 `danger`

- [ ] **Step 1: 写失败测试**

新建测试文件。用合成 `DiscardCandidateScore`：

- 双方 `shantenAfter: 0`，`waitEaseScore` 为 `8.2` 与 `8.0`，`danger` 为 `2` 与 `0`
- 开关 `0`：`compareDiscardCandidates(a,b,...) < 0`（高听期望胜）
- 开关 `1`：结果 `> 0`（更安全者胜）
- 另测听期望 `12` 对 `6`：开关开仍由高听期望胜

- [ ] **Step 2: 跑测试确认失败**

Run: `npm run test:unit`
Expected: 新测试失败，开关开时仍按听期望。

- [ ] **Step 3: 最小实现**

在 `compareDiscardCandidates` 同向听之后、现有进攻分比较之前：仅当 `!defense && !midGameFold && params.tenpaiNearSafe && a.shantenAfter === 0 && b.shantenAfter === 0` 且听期望接近（差 `≤ 1` 或相对差 `≤ 0.1`）且 `danger` 不同，返回 `a.danger - b.danger`。

- [ ] **Step 4: 跑测试确认通过**

- [ ] **Step 5: 提交（跳过）**

---

### Task 3: 第二刀 1 向听看将来听口质量

**Files:**
- Modify: `src/majiang/strategy/heuristics/discard-ranker.ts`
- Test: `tests/majiang/p1-tenpai-ev-switches.test.ts`

**Interfaces:**
- Consumes: `P1Params.oneShantenWaitLookahead`、`countWaitEaseForHand`
- Produces: `DiscardCandidateScore.waitLookaheadScore?: number`；接近时先比该分

- [ ] **Step 1: 写失败测试**

合成候选：双方 `shantenAfter: 1`，`ukeire` 同为 `10`，`waitLookaheadScore` 为 `40` 与 `20`，`danger` 相同。开关 `0` 时保持现版下标序；开关 `1` 时高前瞻分胜。另断言 `shapeLookahead` 保持 `0`。

- [ ] **Step 2: 跑测试确认失败**

- [ ] **Step 3: 最小实现**

`scoreDiscardCandidates`：开关开且 `shantenAfter === 1` 时计算 `waitLookaheadScore`。算法对齐 `shapeScoreForHand`，但听牌残手用 `countWaitEaseForHand(..., 0, ...)` 取最大听期望。`compareDiscardCandidates`：非防守、双方 1 向听、有效牌差 `≤ 1`、双方都有前瞻分且不等时，高分优先。

- [ ] **Step 4: 跑测试确认通过**

- [ ] **Step 5: 提交（跳过）**

---

### Task 4: 第三刀 听期望按剩余巡数折算

**Files:**
- Modify: `src/majiang/strategy/heuristics/discard-ranker.ts`
- Test: `tests/majiang/p1-tenpai-ev-switches.test.ts`

**Interfaces:**
- Consumes: `P1Params.waitTurnsScale`、`ctx.tilesLeft`
- Produces: `DiscardCandidateScore.waitTurnScore?: number`；`attackUkeire` 在该分存在时用之

- [ ] **Step 1: 写失败测试**

合成：双方听牌，`waitEaseScore` `12` 对 `8`，`ukeire` `12` 对 `4`。开关关：高听期望胜。开关开且 `tilesLeft: 4`：若折算后宽听口不再明显领先、窄口因质量更高而胜，则断言改手。另：不传 `tilesLeft` 调用 `scoreDiscardCandidates` 不抛错。

若该合成数字不够让折算改序，改用 `scoreDiscardCandidates` 真实听牌手：残局 `tilesLeft: 4` 与早盘 `tilesLeft: 80` 在开关开时允许不同选张；开关关两次选张必须相同。

- [ ] **Step 2: 跑测试确认失败**

- [ ] **Step 3: 最小实现**

按设计 §4.3 计算 `waitTurnScore`。`attackUkeire`：有 `waitTurnScore` 用它，否则走现版。

- [ ] **Step 4: 跑测试确认通过**

- [ ] **Step 5: 提交（跳过）**

---

### Task 5: 第四刀 吃进听牌与出牌同一套听期望

**Files:**
- Modify: `src/majiang/strategy/heuristics/call-evaluator.ts`
- Modify: `src/majiang/strategy/agents/ai-player.ts`
- Modify: `src/majiang/strategy/heuristics/ai-advisor.ts`
- Test: `tests/majiang/call-evaluator.test.ts`
- Test: `tests/majiang/p1-tenpai-ev-switches.test.ts`

**Interfaces:**
- Consumes: `CallEvalOptions.chiTenpaiWaitEase`、`waitEaseWeight`、`visibleDiscards`
- Produces: 开关开且吃后可听牌时，`bestChiIndex` 按 `countWaitEaseForHand` 择优

- [ ] **Step 1: 写失败测试**

沿用 `p1-params.test.ts` 里「多种吃法同降向听」的手牌与 7 万绝张：开关关，下标与当前 `bestChiIndex` 相同。开关开且传入 `callQualityGate: 1`、`waitEaseWeight: 1`、`chiTenpaiWaitEase: 1`：选出的组合打出后听期望不低于另一合法吃法。现有不传 options 的吃牌测试保持原期望。

- [ ] **Step 2: 跑测试确认失败**

- [ ] **Step 3: 最小实现**

扩展 `CallEvalOptions`。`bestAfterDiscard` 在开关开且打出后听牌时按听期望选残手。`bestChiIndex` 在开关开且 `after.shanten === 0` 时用听期望作 `candidateScore`。`AIPlayer.decideCall` 与军师 `callOptions` 传入新字段。碰杠逻辑不动。

- [ ] **Step 4: 跑相关单测**

Run: `npm run test:unit`
Expected: 新测试与既有 `p1-params`、`call-evaluator`、`p1-route1-heuristics`、`ai-profiles` 通过。四开关默认仍为 0。

- [ ] **Step 5: 提交（跳过）**

---

## 完成后停手

四刀落地且默认关闭后停止。不跑 1 万局，不改大厅默认，不继续蒙特卡洛，不写交接文档。
