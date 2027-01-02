# Task 5 Review: 第四刀 吃进听牌与出牌同一套听期望

审查范围：Task 5 简报、规格 §4.4 / §5、Review Focus「第四刀开关关时现有吃法夹具下标不得变；开关全关时现有听牌夹具选张不得变」、Controller ruling「第四刀吃牌用未折算 `countWaitEaseForHand`，不套第三刀 `waitTurnScore`」、以及 `review-task-5.diff`（相对 Task 4 结束时工作区）。只读审查，未改实现、未重跑全量单测、未重跑 git。实现者报告与 DONE_WITH_CONCERNS 仅作待核实声明。

### Spec Compliance

- ✅
- ⚠️ Cannot verify from diff
  - 报告中的 RED/GREEN 全量 `npm run test:unit` 计数（3565 passing / 2 failing → 3567 passing）来自实现者报告；按门禁约定不重跑套件。对照吃牌择优路径后无具体怀疑，未另跑焦点测试。
  - 「本任务未提交」：审查包写明无 commits；未再跑 git。
  - 7 万绝张夹具上「开关开与现版同选下标 2」：与实现者自审一致，且开关开用例只锁「听期望不低于另一合法吃法」；未用运行时复算该夹具两种口径的数值。

规格与简报对照（本刀）：

| 要求 | 结论 |
|---|---|
| `chiTenpaiWaitEase` 默认 `0`，范围 `{ min: 0, max: 1, step: 1 }`；大厅仍 `p1_enhanced` + `DEFAULT_P1_PARAMS` | 本刀 Diff 未改默认文件与大厅；`p1-default-params.ts` 仍为 `chiTenpaiWaitEase: 0` |
| 开关关：吃牌与现版一致 | `useChiWaitEase` 仅在 `chiTenpaiWaitEase > 0` 时为真；关时 `bestAfterDiscard` 不传 `chiWait`，`candidateScore` 仍走 `tenpaiEv.evScore` 或有效牌 |
| 开关开且吃后可听牌：组合得分改用 `countWaitEaseForHand` | `after.shanten === 0` 时 `candidateScore` 调用未折算 `countWaitEaseForHand`，组合比较不再读 `evaluateTenpaiAuthoritativeEV.evScore` |
| 挑选「吃后打哪张」也按同一套听期望 | 开关开且打出后向听为 0 时，`bestAfterDiscard` 按未折算听期望选残手，同分再比有效牌 |
| 鸣牌是否允许、向听是否下降仍走现有规则 | 向听下降、有效牌 `> 0`、弃和区、七对保护、高番放行、质量门槛仍用原条件；`evaluateTenpaiAuthoritativeEV` 仍只服务门槛 |
| 碰、杠本轮不改 | `shouldPeng` / `shouldGang` 仍调用无 `chiWait` 的 `bestAfterDiscard`；未改碰杠择优 |
| 用未折算听期望，不套第三刀 `waitTurnScore` | `call-evaluator.ts` 无 `scaleWaitByTurns` / `waitTurnScore`；`CallEvalOptions` 也未接入 `waitTurnsScale` |
| `AIPlayer` 与军师把新开关、`waitEaseWeight`、弃牌可见信息传入鸣牌评估 | `decideCall` 与军师两处 `callOptions` 白名单都传入这三字段 |
| 不改 `src/majiang/core/`；不跑 1 万局；不优化蒙特卡洛；不做弃和与 `waitEaseWeight = 2`；不重开 `shapeLookahead` | Diff 未触及这些范围 |
| 计划改动文件 | 只动 `call-evaluator.ts`、`ai-player.ts`、`ai-advisor.ts` 与两份测试 |
| Review Focus：开关关时现有吃法夹具下标不变 | 无 options 的既有期望仍是下标 `1` / `-1`；生产默认开关为 `0`，`AIPlayer.decideCall` 传入 `0` 后仍走旧口径 |
| Review Focus：开关全关时现有听牌夹具选张不变 | 本刀 Diff 未改 `discard-ranker.ts` |
| 未提交 | 审查包写明无 commits |

开关打开后的吃牌路径：

```mermaid
flowchart TD
  A["bestChiIndex 收到 callOptions"] --> B{"chiTenpaiWaitEase 大于 0"}
  B -->|"否"| C["残手按有效牌 组合分按旧番分期望"]
  B -->|"是"| D["每种吃法先选吃后残手"]
  D --> E{"打出后向听为 0"}
  E -->|"否"| F["残手仍按有效牌"]
  E -->|"是"| G["残手按未折算听期望"]
  G --> H{"该吃法打出后仍听牌"}
  H -->|"是"| I["组合分改用同一套听期望"]
  H -->|"否"| F
  I --> J["向听下降与质量门槛仍走现规则"]
  C --> J
```

`AIPlayer.decideCall` 与军师 `bestChiIndex` 都走这份 `callOptions`。大厅默认开关为 `0`，网页默认吃法保持现版。测试在 `tests/majiang/p1-tenpai-ev-switches.test.ts` 与 `tests/majiang/call-evaluator.test.ts`，会被 `npm run test:unit` 收录。

### Strengths

- 第四刀切口对准规格 §4.4：开关开且吃后听牌时，残手选择和组合得分都改用未折算 `countWaitEaseForHand`；门槛仍读旧番分期望。
- Controller ruling 落实：吃牌路径没有接入第三刀折算分，第三刀即使以后同时打开也不会改这把尺。
- 开关关路径按字段缺省保持旧行为；默认仍是 `0`。既有不传 options 的吃牌期望未改。
- 任务 1 审查指出的白名单风险已补上：`AIPlayer.decideCall` 与军师两处都传入 `chiTenpaiWaitEase`、`waitEaseWeight`、`visibleDiscards`。`AIPlayer` 新用例同时锁了接线与无绝张改手。
- 实现者发现计划指定的 7 万绝张夹具锁不住改手后，补了同手无绝张用例，并在 `decideCall` 上锁下标 `2`。这比只保留「不低于另一合法吃法」更对准规格 §5「开关开出现该刀约定改手」。
- 碰、杠、core（核心规则层）、出牌排序未动。改动面与计划文件表一致。

### Issues

#### Critical

无。

#### Important

无。

#### Minor

1. **计划指定的 7 万绝张夹具锁不住开关开改手**
   - 文件：`tests/majiang/p1-tenpai-ev-switches.test.ts` 约 365–388 行
   - 开关关用例比较的是「无 options、门槛默认 0」与「门槛 1、开关 0」的下标是否相同。7 万绝张时旧口径与听期望若都选下标 `2`，开关开用例「听期望不低于另一合法吃法」在改实现前也能过。
   - 影响：现有吃法夹具下标仍由既有硬编码期望和默认开关 `0` 保住。无绝张同手与 `decideCall` 用例补上了改手锁。7 万绝张这条只满足简报原文，区分力弱。

2. **夹具吃后只有打孤张箭牌能听，锁不住「吃后打哪张也按听期望」**
   - 手牌：两面子 + 雀头 + `2/3/5/6` 万 + 孤张箭牌。吃 `4` 万后，打箭牌才能听；打万或拆面子都会抬向听。
   - 实现：`bestAfterDiscard` 在开关开且向听为 0 时已按听期望选残手。
   - 影响：若以后把残手选择退回只比有效牌，现有夹具仍可能通过，因为每种合法吃法往往只剩一种听牌打法。需要一手「吃后有两种听牌打法、有效牌与听期望排序不同」才能锁住这一半。

3. **无绝张同手只锁了开关开下标 `2`，没有锁开关关仍为旧下标**
   - 文件：`tests/majiang/call-evaluator.test.ts` 约 141–164 行；`p1-tenpai-ev-switches.test.ts` 约 390–398 行
   - 实现者 RED 记录写开关开前 `decideCall` 返回 `0`。GREEN 后缺少对应的开关关断言。
   - 影响：生产默认仍走 `chiTenpaiWaitEase: 0`。这条改手夹具本身没有「关 = 现版」回归锁。

4. **军师打开开关后的吃法下标没有单测**
   - 文件：`ai-advisor.ts` 约 1211–1217、1333 行已把三字段传入 `bestChiIndex`
   - `buildAiAdvice` 没有参数覆盖入口，档案默认开关为 `0`。本任务用 `AIPlayer.decideCall` 锁接线。
   - 影响：军师选吃下标来自已接线的 `bestChiIndex`。军师本地另有一份按有效牌选残手的说明用 `bestAfterDiscard`（约 346–368、1338 行），只影响建议文案里的向听/有效牌，不影响 `chosenIdx`。开关默认关时文案与现版一致。

5. **鸣牌 `seen` 仍含吃张本身，和出牌已见计数来源略有差别**
   - 吃牌沿用现有 `buildSeenDedup(hand, sets, tile, visibleTiles)`；`discardSeen` 已只计 `visibleDiscards`，与出牌 `countDiscardSeen` 对齐。
   - 影响：这是鸣牌原有已见口径，第四刀复用它来算听期望。与出牌「当前手牌 + 副露 + 弃牌 + 副露可见」在计数来源上不完全同一张表，但吃进的牌仍会被算作已见。默认关闭时不影响现版。

6. **`bestChiIndex` 注释仍写「同向听下有效牌最多 / 权威听牌番分 EV」**
   - 文件：`call-evaluator.ts` 约 271 行
   - 开关开且吃后听牌时，组合分已改听期望。注释过时，行为由开关分支决定。

### Assessment

**Task quality:** Approved

第四刀按规格与简报落地：默认关闭、关时吃牌走现版、开时吃进听牌改用未折算听期望、吃后残手同一套尺、碰杠与 core 未改、`AIPlayer` 与军师白名单已传入新字段、未套第三刀折算分。计划 7 万绝张夹具区分力不足、吃后选张缺少双听牌打法锁、军师打开开关无单测，这些是回归锁缺口，实现本身符合本刀要求，可以收口本轮四刀。
