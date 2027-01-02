> **From the plan header.** Its Global Constraints bind this task. The
> rest is context for the whole plan, not work for this task: your
> requirements are the Task 2 section after the line of dashes.

# 麻将 P1 旧版听期望四刀独立开关 实施计划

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

