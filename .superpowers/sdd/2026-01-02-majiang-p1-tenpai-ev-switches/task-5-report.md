# Task 5 Report: 第四刀 吃进听牌与出牌同一套听期望

## What I implemented

只落地第四刀 `chiTenpaiWaitEase`：开关默认仍是 `0`。打开后，吃完若打一张能听牌：

- `bestAfterDiscard` 在打出后听牌时按未折算 `countWaitEaseForHand` 选残手，同分再比有效牌
- `bestChiIndex` 在 `after.shanten === 0` 时用同一套听期望作 `candidateScore`，不再用 `evaluateTenpaiAuthoritativeEV.evScore`
- 鸣牌是否允许、向听是否下降仍走现有规则；`evaluateTenpaiAuthoritativeEV` 仍只用于七对保护与高番放行
- 碰、杠逻辑未改；未改 `src/majiang/core/`；未套第三刀 `waitTurnScore`

`CallEvalOptions` 增加 `chiTenpaiWaitEase`、`waitEaseWeight`、`visibleDiscards`。`seen` 仍走鸣牌现有已见计数（手牌 + 副露 + 吃张 + `visibleTiles`）。`discardSeen` 只计 `visibleDiscards`，与出牌 `countDiscardSeen` 对齐。

`AIPlayer.decideCall` 与军师两处 `callOptions` 白名单都传入上述三字段，避免开关打开被静默忽略。

未做：默认改成 `1`；未回退任务 1–4；未提交。

## What I tested and test results

命令：`npm run test:unit`

| 阶段 | 结果 |
|---|---|
| RED 0（测试先写，接口尚无字段） | TypeScript 编译失败：`waitEaseWeight` 不在 `CallEvalOptions` |
| RED 1（仅补接口可选字段，无择优逻辑） | 3565 passing, **2 failing** |
| GREEN（最小实现后） | **3567 passing**, exit 0 |

GREEN 后第四刀三项与 `AIPlayer.decideCall` 新用例均通过。既有 `p1-params`、`call-evaluator`、`p1-route1-heuristics`、`ai-profiles` 通过。四开关默认仍为 `0`。

夹具沿用 `p1-params`「多种吃法同降向听」。7 万绝张时，旧口径与听期望都选下标 `2`（吃 `[4,5,6]`），所以「开关开且听期望不低于另一合法吃法」在实现前就能过。同手无绝张时，两种合法吃法有效牌与旧番分期望打平，现版留下标 `0`；听期望约 `6.43` 对 `6.89`，开关开必须改选下标 `2`。这条才是 RED 行为失败。

## TDD Evidence

### RED 0（编译）

1. 先在 `tests/majiang/p1-tenpai-ev-switches.test.ts` 与 `tests/majiang/call-evaluator.test.ts` 追加第四刀用例，生产代码未改。
2. 跑：`npm run test:unit`

```
tests/majiang/p1-tenpai-ev-switches.test.ts(370,7): error TS2353: Object literal may only specify known properties, and 'waitEaseWeight' does not exist in type 'CallEvalOptions'.
```

失败原因是新字段尚未出现在类型上，还不能观察行为失败。按 TDD「先修到能正确失败」，只给 `CallEvalOptions` 补可选字段，不写吃牌择优。

### RED 1（行为）

跑：`npm run test:unit`

```
  p1-tenpai-ev-switches · 第四刀 吃进听牌与出牌同一套听期望
    ✔ 开关关时7万绝张多种吃法下标与当前择优相同
    ✔ 开关开且7万绝张时选出组合打出后听期望不低于另一合法吃法
    1) 开关开且同手无绝张时选出组合打出后听期望不低于另一合法吃法

  AIPlayer.decideCall
    2) P1：打开吃牌听期望开关后 decideCall 选出听期望不低于另一合法吃法的组合

  3565 passing (1s)
  2 failing

  1) ... 开关开且同手无绝张时选出组合打出后听期望不低于另一合法吃法:
      AssertionError: expected 6.427250000000001 to be at least 6.89475

  2) ... P1：打开吃牌听期望开关后 decideCall 选出听期望不低于另一合法吃法的组合:
      AssertionError: expected +0 to equal 2
```

失败原因符合预期：开关开时仍按旧番分期望留下标 `0`；`decideCall` 即使参数打开开关也仍返回 `0`。不是笔误。

当时已通过的是回归锁：开关关 7 万绝张下标与当前 `bestChiIndex` 相同；7 万绝张夹具上旧口径已选听期望不更低的吃法；不传 options 的既有吃牌测试保持原下标。

### GREEN

实现后跑：`npm run test:unit`

```
  p1-tenpai-ev-switches · 第四刀 吃进听牌与出牌同一套听期望
    ✔ 开关关时7万绝张多种吃法下标与当前择优相同
    ✔ 开关开且7万绝张时选出组合打出后听期望不低于另一合法吃法
    ✔ 开关开且同手无绝张时选出组合打出后听期望不低于另一合法吃法

    ✔ P1：打开吃牌听期望开关后 decideCall 选出听期望不低于另一合法吃法的组合

  3567 passing (1s)
```

## Files Changed

- `src/majiang/strategy/heuristics/call-evaluator.ts`
- `src/majiang/strategy/agents/ai-player.ts`
- `src/majiang/strategy/heuristics/ai-advisor.ts`
- `tests/majiang/p1-tenpai-ev-switches.test.ts`
- `tests/majiang/call-evaluator.test.ts`

未提交。HEAD 仍为 `9bafca3`。

## Self-review

- 开关关走旧路径；默认 `chiTenpaiWaitEase` 仍 `0`。
- 碰/杠仍调用无 `chiWait` 的 `bestAfterDiscard`。
- 吃牌听期望用未折算 `countWaitEaseForHand`，未调用 `waitTurnsScale`。
- 白名单三处都传入新字段。

## Concerns

- 计划指定的 7 万绝张夹具上，开关开与现版选同一吃法，单靠该夹具锁不住改手；无绝张同手才能改手。
- 军师 `buildAiAdvice` 没有参数覆盖入口，档案默认开关为 `0`，本任务用 `AIPlayer.decideCall` 锁接线，未单测军师打开开关后的吃法下标。
- 夹具吃后只有打孤张箭牌能听，未单独锁「吃后打哪张也按听期望」。
- 鸣牌 `seen` 仍含吃张本身，与出牌「手牌+副露+弃牌+副露可见」计数来源略有差别；`discardSeen` 已只计弃牌。

## Status

DONE_WITH_CONCERNS
