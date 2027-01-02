# Task 1 Report: 四开关参数默认关闭

## What I implemented

给 `P1Params` 落地四个独立听期望开关，全部默认关闭，供后续任务消费。本任务不改出牌/吃牌行为。

- `src/majiang/strategy/heuristics/p1-params.ts`：在 `opponentDefenseModel` 后追加四键
  - `tenpaiNearSafe`
  - `oneShantenWaitLookahead`
  - `waitTurnsScale`
  - `chiTenpaiWaitEase`
- 同文件 `P1_PARAM_SPACE`：四键均为 `{ min: 0, max: 1, step: 1 }`
- `src/majiang/strategy/heuristics/p1-default-params.ts`：四键默认值均为 `0`
- 其它默认数字未改（例如 `waitEaseWeight: 1`、`opponentDefenseModel: 2` 保持原值）
- 未改 `src/majiang/core/`，未改 discard/call 逻辑，未改训练逻辑

## What I tested and test results

命令：`npm run test:unit`

| 阶段 | 结果 |
|---|---|
| RED（只改测试） | 3540 passing, **2 failing** |
| GREEN（补参数后） | **3542 passing**, exit 0 |

`p1-params · 默认值与搜索范围` 两项在 GREEN 后通过：

- `默认值与当前已晋级线上配置一致`
- `搜索范围与设计文档一致，且默认值落在范围内、在步长格点上`

`selfplay-tuning` 未失败，无需补默认文件以外的训练改动。

## TDD Evidence

### RED

1. 先改 `tests/majiang/p1-params.test.ts`：默认值对象与搜索范围对象在 `opponentDefenseModel` 后加入四键。
2. 跑：`npm run test:unit`

失败输出（摘要）：

```
  3540 passing (2s)
  2 failing

  1) p1-params · 默认值与搜索范围
       默认值与当前已晋级线上配置一致:

      AssertionError: expected { defenseTilesLeftMax: 24, …(12) } to deeply equal { defenseTilesLeftMax: 24, …(16) }
      + expected - actual
      +  "chiTenpaiWaitEase": 0
      +  "oneShantenWaitLookahead": 0
      +  "tenpaiNearSafe": 0
      +  "waitTurnsScale": 0

  2) p1-params · 默认值与搜索范围
       搜索范围与设计文档一致，且默认值落在范围内、在步长格点上:

      AssertionError: expected { Object (defenseTilesLeftMax, defenseOpponentMeldsMin, ...) } to deeply equal { Object (defenseTilesLeftMax, defenseOpponentMeldsMin, ...) }
      +  "chiTenpaiWaitEase": { "max": 1, "min": 0, "step": 1 }
      +  "oneShantenWaitLookahead": { "max": 1, "min": 0, "step": 1 }
      +  "tenpaiNearSafe": { "max": 1, "min": 0, "step": 1 }
      +  "waitTurnsScale": { "max": 1, "min": 0, "step": 1 }
```

失败原因符合预期：缺新键，不是笔误。

### GREEN

补 `P1Params`、`P1_PARAM_SPACE`、`DEFAULT_P1_PARAMS` 后跑：`npm run test:unit`

```
  p1-params · 默认值与搜索范围
    ✔ 默认值与当前已晋级线上配置一致
    ✔ 搜索范围与设计文档一致，且默认值落在范围内、在步长格点上

  3542 passing (2s)
```

exit 0。

## Files changed

- `tests/majiang/p1-params.test.ts`（先改）
- `src/majiang/strategy/heuristics/p1-params.ts`
- `src/majiang/strategy/heuristics/p1-default-params.ts`

未提交。未 stash / stash pop。

## Self-review findings

- 四键名、插入位置、默认 `0`、范围 `{ min: 0, max: 1, step: 1 }` 与任务一致。
- 其它默认数字未改。
- 测试用 `deep.equal` 锁住完整默认对象与完整搜索范围，缺键会失败；后续循环还校验默认值落在范围内、在步长格点上。
- 未实现出牌/吃牌行为（留给任务 2–5）。
- 注释按现有参数风格补了中文说明，仅为文档，不改变运行时。
- YAGNI：没有提前接线 `AIPlayer`、军师、`discard-ranker`、`call-evaluator`。

## Issues or concerns

无。`selfplay-tuning` 在本轮 GREEN 全量单元测试中通过，说明默认文件字段已随 `DEFAULT_P1_PARAMS` 对齐。
