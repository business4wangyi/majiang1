# Task 2 Report: 第一刀 听牌近分先避炮

## What I implemented

只落地第一刀 `tenpaiNearSafe`：非防守、非中盘弃和时，双方打出后都听牌，且未折算听期望接近、危险度不同，则先打更安全的张。开关默认仍是 `0`。

插入点：`compareDiscardCandidates` 同向听之后、现有进攻分比较之前。

接近判定（规格 + 控制器）：

- 始终比较未折算 `waitEaseScore`，不用后续折算分
- `|Δ| ≤ 1` **或** 相对差 `≤ 0.1`（取其一）
- 相对差 = `|a-b| / max(|a|,|b|)`
- 双方为 0：绝对差为 0，视为接近
- 危险度相同：不返回，回落到现有键

未做：`waitLookaheadScore`、`waitTurnScore`、吃牌改动。未改 `src/majiang/core/`。`tenpaiNearSafe` 默认仍为 `0`。

## What I tested and test results

命令：`npm run test:unit`

| 阶段 | 结果 |
|---|---|
| RED（只写测试，实现前） | 3544 passing, **1 failing**（简报三例） |
| RED（补规格锁：相对差 / 危险相同 / 防守 / 弃和） | 3547 passing, **2 failing** |
| GREEN（最小实现后） | **3549 passing**, exit 0 |

GREEN 后 `p1-tenpai-ev-switches · 第一刀听牌近分先避炮` 七项均通过。

## TDD Evidence

### RED 1（简报三例）

1. 新建 `tests/majiang/p1-tenpai-ev-switches.test.ts`，合成 `DiscardCandidateScore`：双方 `shantenAfter: 0`，听期望 `8.2` 对 `8.0`，危险度 `2` 对 `0`；另测 `12` 对 `6`。
2. 跑：`npm run test:unit`

```
  p1-tenpai-ev-switches · 第一刀听牌近分先避炮
    ✔ 开关关时双方听牌近分仍由更高听期望胜出
    1) 开关开时双方听牌近分改打更安全的张
    ✔ 开关开但听期望差得远时仍由更高听期望胜出

  3544 passing (1s)
  1 failing

  1) p1-tenpai-ev-switches · 第一刀听牌近分先避炮
       开关开时双方听牌近分改打更安全的张:

      AssertionError: expected -0.1999999999999993 to be above +0
```

失败原因符合预期：开关开时仍按听期望，高听期望（也更危险）仍胜。不是笔误。

简报另两例当时已通过：开关关 = 现版；差得远时本就不该改手。这是回归锁，不是新行为。

### RED 2（规格锁）

简报 `8.2` 对 `8.0` 的 `|Δ|=0.2≤1`，单独测不出「相对差 ≤ 10%」。补：

- `20` 对 `18.5`（`|Δ|=1.5>1`，相对差 `0.075≤0.1`）
- 近分但危险度相同 → 仍比听期望
- 防守 / 中盘弃和即使近分也不插入第一刀

跑：`npm run test:unit`

```
  p1-tenpai-ev-switches · 第一刀听牌近分先避炮
    ✔ 开关关时双方听牌近分仍由更高听期望胜出
    1) 开关开时双方听牌近分改打更安全的张
    ✔ 开关开但听期望差得远时仍由更高听期望胜出
    2) 开关开时相对差不超过一成也视为接近并改打更安全的张
    ✔ 开关开时近分但危险度相同仍由更高听期望胜出
    ✔ 防守排序即使听期望接近也不插入第一刀
    ✔ 中盘弃和排序即使听期望接近也不插入第一刀

  3547 passing (1s)
  2 failing

  2) ... 开关开时相对差不超过一成也视为接近并改打更安全的张:
      AssertionError: expected -1.5 to be above +0
```

相对差例失败符合预期：实现前仍按听期望差 `1.5` 让高分胜。危险相同 / 防守 / 弃和当时已通过，作为实现后的防回归锁。

### GREEN

在 `discard-ranker.ts` 加入 `waitEaseClose`，并在同向听后插入第一刀后跑：`npm run test:unit`

```
  p1-tenpai-ev-switches · 第一刀听牌近分先避炮
    ✔ 开关关时双方听牌近分仍由更高听期望胜出
    ✔ 开关开时双方听牌近分改打更安全的张
    ✔ 开关开但听期望差得远时仍由更高听期望胜出
    ✔ 开关开时相对差不超过一成也视为接近并改打更安全的张
    ✔ 开关开时近分但危险度相同仍由更高听期望胜出
    ✔ 防守排序即使听期望接近也不插入第一刀
    ✔ 中盘弃和排序即使听期望接近也不插入第一刀

  3549 passing (1s)
```

exit 0。

## Files changed

- `tests/majiang/p1-tenpai-ev-switches.test.ts`（新建，先写）
- `src/majiang/strategy/heuristics/discard-ranker.ts`

未改：`p1-params.ts` / `p1-default-params.ts`（任务 1 已加开关，默认 `0`）、`call-evaluator.ts`、`ai-player.ts`、`ai-advisor.ts`、`src/majiang/core/`。

未提交。未 `git stash` / `stash pop`。

## Self-review findings

- 完整性：简报三例 + 规格「接近取或 / 相对差分母 / 危险相同回落 / 仅非防守非弃和 / 双方听牌 / 未折算听期望」均有比较器断言。
- 测试断言的是真实 `compareDiscardCandidates` 返回值符号，不是 mock。
- YAGNI：没有第二刀、第三刀、吃牌、大厅默认改动。
- 缺 `waitEaseScore` 时不插入（例如 `waitEaseWeight = 0`）。第一刀比的是听期望；无听期望字段则回落现版。默认 `waitEaseWeight = 1`，听牌候选会带该字段。
- 「接近」是两两比较，与现有 `ukeireTolerance` 一样可能不满足传递性；沿用文件里已有的 ponytail 说明，本任务不改全序。
- 防守用例用软防守且有效牌差得远：若误插第一刀，会改去打更安全但有效牌更差的张，现实现保持有效牌优先。

## Issues or concerns

- 未用真实听牌手牌夹具走 `pickDiscardIndex`；计划预检写明 Task 2 用合成候选测比较器即可。开关关时现有听牌夹具选张是否不变，仍依赖任务 1 既有单测与任务 5。
- 中盘弃和锁测的是 `midGameFold=true` 且未带 `oppDanger` 的比较器路径；真实中盘弃和通常带 `oppDanger` 并走函数开头早退。
