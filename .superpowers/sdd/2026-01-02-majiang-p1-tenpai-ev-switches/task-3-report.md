# Task 3 Report: 第二刀 1 向听看将来听口质量

## What I implemented

只落地第二刀 `oneShantenWaitLookahead`：开关默认仍是 `0`。打开后，打出后为 1 向听才计算 `waitLookaheadScore`。算法对齐 `shapeScoreForHand`，但听牌残手用 `countWaitEaseForHand(..., 0, ...)` 取最大听期望，按有效牌剩余张数加权。这是将来听口质量，不是好形分的听牌张数。

比较插入点：`compareDiscardCandidates` 同向听、第一刀近分先避炮之后，现有进攻分比较之前。非防守、双方 1 向听、有效牌差 `≤ 1`、双方都有前瞻分且不等时，高分优先。有效牌差得远时仍先比有效牌。

未做：`waitTurnScore`、吃牌改动。未重新打开 `shapeLookahead`。第一刀插入点保持不动。未改 `src/majiang/core/`。`oneShantenWaitLookahead` 默认仍为 `0`。测试里 `shapeLookahead` 保持 `0`。

## What I tested and test results

命令：`npm run test:unit`

| 阶段 | 结果 |
|---|---|
| RED 0（测试先写，接口尚无字段） | TypeScript 编译失败：`waitLookaheadScore` 不存在 |
| RED 1（仅补接口可选字段，无打分/排序） | 3552 passing, **2 failing** |
| GREEN（最小实现后） | **3554 passing**, exit 0 |
| GREEN（自审补规格锁后） | **3555 passing**, exit 0 |

GREEN 后 `p1-tenpai-ev-switches · 第二刀 1 向听看将来听口质量` 六项均通过。

## TDD Evidence

### RED 0（编译）

1. 先在 `tests/majiang/p1-tenpai-ev-switches.test.ts` 追加第二刀用例，生产代码未改。
2. 跑：`npm run test:unit`

```
tests/majiang/p1-tenpai-ev-switches.test.ts(98,3): error TS2353: Object literal may only specify known properties, and 'waitLookaheadScore' does not exist in type 'DiscardCandidateScore'.
```

失败原因是新字段尚未出现在类型上，还不能观察行为失败。按 TDD「先修到能正确失败」，只给 `DiscardCandidateScore` 补可选字段，不写计算和比较。

### RED 1（行为）

跑：`npm run test:unit`

```
  p1-tenpai-ev-switches · 第二刀 1 向听看将来听口质量
    ✔ 开关关时双方 1 向听有效牌相同仍按下标序
    1) 开关开且好形权重为 0 时有效牌接近则高前瞻分胜
    ✔ 开关开但有效牌差得远时仍由更高有效牌胜出
    ✔ 开关关时即使打出后 1 向听也不计算前瞻分
    2) 开关开且好形权重为 0 时打出后 1 向听前瞻分有值

  3552 passing (1s)
  2 failing

  1) ... 开关开且好形权重为 0 时有效牌接近则高前瞻分胜:
      AssertionError: expected -1 to be above +0

  2) ... 开关开且好形权重为 0 时打出后 1 向听前瞻分有值:
     AssertionError: expected undefined to be a number
```

失败原因符合预期：开关开时比较器仍按下标；`scoreDiscardCandidates` 尚未计算前瞻分。不是笔误。

当时已通过的是回归锁：开关关保持现版下标序；有效牌差得远仍比有效牌；开关关不算前瞻分。

### GREEN

在 `discard-ranker.ts` 实现 `waitLookaheadScoreForHand`、打分缓存与比较插入后跑：`npm run test:unit`

```
  p1-tenpai-ev-switches · 第二刀 1 向听看将来听口质量
    ✔ 开关关时双方 1 向听有效牌相同仍按下标序
    ✔ 开关开且好形权重为 0 时有效牌接近则高前瞻分胜
    ✔ 开关开但有效牌差得远时仍由更高有效牌胜出
    ✔ 开关关时即使打出后 1 向听也不计算前瞻分
    ✔ 开关开且好形权重为 0 时打出后 1 向听前瞻分有值

  3554 passing (1s)
```

exit 0。

### 自审补锁后再跑

规格「接近」钉死为有效牌相差 `≤ 1`。初版只测了双方 `ukeire: 10`。补：

- 有效牌 `11` 对 `10` 时仍由高前瞻分胜
- 开关开时 7 万前瞻分不是好形张数 `232`（该夹具实测约 `300.28`）

再跑：`npm run test:unit`

```
  p1-tenpai-ev-switches · 第二刀 1 向听看将来听口质量
    ✔ 开关关时双方 1 向听有效牌相同仍按下标序
    ✔ 开关开且好形权重为 0 时有效牌接近则高前瞻分胜
    ✔ 开关开且有效牌只差 1 张时仍由高前瞻分胜
    ✔ 开关开但有效牌差得远时仍由更高有效牌胜出
    ✔ 开关关时即使打出后 1 向听也不计算前瞻分
    ✔ 开关开且好形权重为 0 时打出后 1 向听前瞻分有值

  3555 passing (1s)
```

exit 0。

## Files changed

- `tests/majiang/p1-tenpai-ev-switches.test.ts`（先写）
- `src/majiang/strategy/heuristics/discard-ranker.ts`

未改：`p1-params.ts` / `p1-default-params.ts`（任务 1 已加开关，默认 `0`）、`call-evaluator.ts`、`ai-player.ts`、`ai-advisor.ts`、`src/majiang/core/`。

未提交。未 `git stash` / `stash pop`。未回退任务 1、任务 2。

## Self-review findings

- 完整性：简报合成比较 + 控制器要求的 `scoreDiscardCandidates` 关/开断言 + 规格「有效牌差得远仍先比有效牌 / 差 ≤ 1 也算接近」均有锁。
- 测试断言真实 `compareDiscardCandidates` 符号与真实打分字段，不是 mock。
- 计算路径复用已导出的 `countWaitEaseForHand`，循环对齐 `shapeScoreForHand`。
- `waitEaseWeight = 0` 且第二刀打开时，仍会准备 `discardSeen`，避免听期望函数缺牌河计数。
- YAGNI：没有第三刀、吃牌、大厅默认改动。
- 第一刀 `tenpaiNearSafe` 插入点仍在第二刀之前；向听条件互斥（0 对 1）。
- 缺 `waitLookaheadScore` 或两分相等时不插入，回落现版。

## Issues or concerns

- 未用真实 1 向听手牌走 `pickDiscardIndex` 锁开关开时的选张。控制器只要求打分字段有/无；比较器用合成候选。夹具 `打 7万 / 打 5筒` 开关开时前瞻分约为 `300.28` 对 `306.24`，若补选张锁，预期会改打 5筒。
- 未锁防守排序不插入第二刀。计划写明非防守；实现已跳过 `defense`。
- 内层听牌残手调用 `countWaitEaseForHand` 时未传入弃牌危险度，默认 `0`。规格只要求取最大听期望。
- `≤ 1` 与「不等于 232」两条锁是 GREEN 之后补的，补完后全量单测仍通过；它们不是第一轮 RED 的失败项。
