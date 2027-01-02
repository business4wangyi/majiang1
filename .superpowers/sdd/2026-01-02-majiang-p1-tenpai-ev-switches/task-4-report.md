# Task 4 Report: 第三刀 听期望按剩余巡数折算

## What I implemented

只落地第三刀 `waitTurnsScale`：开关默认仍是 `0`。打开后，且打出后听牌、已有未折算听期望时，才计算 `waitTurnScore`。

公式按规格 §4.3：

- `turns = max(1, floor(tilesLeft / 4))`，未传 `tilesLeft` 时沿用已有 `ctx.tilesLeft ?? 50`
- `unseen = max(1, Σ max(0, 4 − 已见))`，对全部牌种
- `hit = 1 − (1 − min(有效听张, unseen) / unseen) ^ turns`
- `waitTurnScore = hit × (听期望 / 有效听张)`；有效听张为 0 时为 0
- 有效听张用打出后听牌的 `ukeire`，听期望用未折算 `waitEaseScore`

`attackUkeire`：有 `waitTurnScore` 用它作进攻底分，否则走现版（听期望，没有则有效牌）。`shapeLookahead` 加分仍按今天逻辑。防守排序仍用 `ukeire`。第一刀近分仍比未折算 `waitEaseScore`。

未做：吃牌改动。未改 `src/majiang/core/`。`waitTurnsScale` 默认仍为 `0`。未回退任务 1–3。

## What I tested and test results

命令：`npm run test:unit`

| 阶段 | 结果 |
|---|---|
| RED 0（测试先写，接口尚无字段） | TypeScript 编译失败：`waitTurnScore` 不存在 |
| RED 1（仅补接口可选字段，无打分/排序） | 3560 passing, **2 failing** |
| GREEN（最小实现后） | **3562 passing**, exit 0 |
| GREEN（自审补「未传余牌按 50」锁后） | **3563 passing**, exit 0 |

GREEN 后 `p1-tenpai-ev-switches · 第三刀 听期望按剩余巡数折算` 八项均通过。

合成数字 `waitEaseScore` 12 对 8、`ukeire` 12 对 4：`tilesLeft: 4` 时 `turns = 1`，折算分与听期望同序，不能改手。按简报改用真实听牌手：三条完整面子 + `12234` 万。开关关时 `tilesLeft: 4` 与 `80` 选张相同；开关开时两者选出不同张。

## TDD Evidence

### RED 0（编译）

1. 先在 `tests/majiang/p1-tenpai-ev-switches.test.ts` 追加第三刀用例，生产代码未改。
2. 跑：`npm run test:unit`

```
tests/majiang/p1-tenpai-ev-switches.test.ts(243,34): error TS2339: Property 'waitTurnScore' does not exist on type 'DiscardCandidateScore'.
tests/majiang/p1-tenpai-ev-switches.test.ts(250,41): error TS2339: Property 'waitTurnScore' does not exist on type 'DiscardCandidateScore'.
tests/majiang/p1-tenpai-ev-switches.test.ts(251,70): error TS2339: Property 'waitTurnScore' does not exist on type 'DiscardCandidateScore'.
tests/majiang/p1-tenpai-ev-switches.test.ts(257,33): error TS2353: Object literal may only specify known properties, and 'waitTurnScore' does not exist in type 'Partial<DiscardCandidateScore>'.
tests/majiang/p1-tenpai-ev-switches.test.ts(258,33): error TS2353: Object literal may only specify known properties, and 'waitTurnScore' does not exist in type 'Partial<DiscardCandidateScore>'.
```

失败原因是新字段尚未出现在类型上，还不能观察行为失败。按 TDD「先修到能正确失败」，只给 `DiscardCandidateScore` 补可选字段，不写计算和比较。

### RED 1（行为）

跑：`npm run test:unit`

```
  p1-tenpai-ev-switches · 第三刀 听期望按剩余巡数折算
    ✔ 开关关时双方听牌仍由更高听期望胜出
    ✔ 开关关时真实听牌手残局与早盘选张相同
    1) 开关开时残局与早盘允许选出不同张
    ✔ 开关开且不传余牌时打分不抛错
    ✔ 开关关时即使打出后听牌也不计算折算分
    2) 开关开且打出后听牌折算分有值，非听牌候选不算
    ✔ 第一刀接近仍比未折算听期望，即使第三刀同时打开

  3560 passing (1s)
  2 failing

  1) ... 开关开时残局与早盘允许选出不同张:
      AssertionError: expected true to equal false

  2) ... 开关开且打出后听牌折算分有值，非听牌候选不算:
     AssertionError: expected false to equal true
```

失败原因符合预期：开关开时残局与早盘仍选同一张；`scoreDiscardCandidates` 尚未计算折算分。不是笔误。

当时已通过的是回归锁：开关关合成 12 对 8 仍由高听期望胜；开关关真实手残局与早盘选张相同；不传余牌不抛错；开关关不算折算分；第一刀接近仍比未折算听期望。

「不传余牌不抛错」在实现前已通过：现版 `scoreDiscardCandidates` 本就不依赖必填 `tilesLeft`。它仍是审查焦点回归锁。

### GREEN

在 `discard-ranker.ts` 实现未见牌计数、按巡数折算、打分缓存与 `attackUkeire` 优先折算分后跑：`npm run test:unit`

```
  p1-tenpai-ev-switches · 第三刀 听期望按剩余巡数折算
    ✔ 开关关时双方听牌仍由更高听期望胜出
    ✔ 开关关时真实听牌手残局与早盘选张相同
    ✔ 开关开时残局与早盘允许选出不同张
    ✔ 开关开且不传余牌时打分不抛错
    ✔ 开关关时即使打出后听牌也不计算折算分
    ✔ 开关开且打出后听牌折算分有值，非听牌候选不算
    ✔ 第一刀接近仍比未折算听期望，即使第三刀同时打开

  3562 passing (1s)
```

exit 0。

### 自审补锁后再跑

审查焦点：第三刀未传 `tilesLeft` 时按 50 折算。初版只锁了不抛错。补：

- 开关开且不传余牌时，打出 1 万的 `waitTurnScore` 与显式 `tilesLeft: 50` 相同

再跑：`npm run test:unit`

```
  p1-tenpai-ev-switches · 第三刀 听期望按剩余巡数折算
    ✔ 开关关时双方听牌仍由更高听期望胜出
    ✔ 开关关时真实听牌手残局与早盘选张相同
    ✔ 开关开时残局与早盘允许选出不同张
    ✔ 开关开且不传余牌时打分不抛错
    ✔ 开关开且不传余牌时折算分与余牌 50 相同
    ✔ 开关关时即使打出后听牌也不计算折算分
    ✔ 开关开且打出后听牌折算分有值，非听牌候选不算
    ✔ 第一刀接近仍比未折算听期望，即使第三刀同时打开

  3563 passing (1s)
```

exit 0。该锁在实现后补上，补前实现已用 `ctx.tilesLeft ?? 50`，所以它不是第一轮 RED 的失败项。

## Files changed

- `tests/majiang/p1-tenpai-ev-switches.test.ts`（先写）
- `src/majiang/strategy/heuristics/discard-ranker.ts`

未改：`p1-params.ts` / `p1-default-params.ts`（任务 1 已加开关，默认 `0`）、`call-evaluator.ts`、`ai-player.ts`、`ai-advisor.ts`、`src/majiang/core/`。

未提交。未 `git stash` / `stash pop`。未回退任务 1、任务 2、任务 3。

## Self-review findings

- 完整性：简报允许的真实听牌手改手、开关关同选张、不传余牌不抛错、开关关不算折算分、开关开听牌有折算分、第一刀仍比未折算听期望，均有锁。
- 测试断言真实选张与真实打分字段，没有在测试里重算规格公式。
- 有效听张用听牌 `ukeire`，听期望用未折算 `waitEaseScore`。
- 第一刀插入点仍在进攻分之前，比较键仍是 `waitEaseScore`。
- 第二刀 1 向听插入点未改。
- YAGNI：没有第四刀吃牌、大厅默认改动。
- `waitEaseWeight = 0` 时没有听期望，第三刀打开也不计算折算分，进攻仍走有效牌。默认 `waitEaseWeight` 是 `1`。

## Issues or concerns

- 合成 12 对 8 / 有效听张 12 对 4 在 `tilesLeft: 4` 时 `turns = 1`，折算分与听期望同序，不能用合成比较器改手。已按简报改真实听牌手。
- 未单独锁「有效听张为 0 时折算分为 0」。公式实现有该分支，夹具听牌手有效听张不为 0。
- 「未传余牌按 50」锁是 GREEN 之后补的；实现原先已用防守同款默认 50。
