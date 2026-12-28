# Task 6 Report: 搜索选择、并列与超时回退

## Status

DONE_WITH_CONCERNS

## What I implemented

新增 `searchMcAction`：从公开视图补全若干世界，同一批世界上让每个候选走 `rolloutMcAction`，按挑战者平均净得分取最高。超时、候选为空、补全失败、模拟抛错、无有效样本或平均分并列时，一律回退调用方传入的上一代当场选择。未接入 `handleDiscard` / 鸣牌 / 点炮，未改 `DEFAULT_AI_PROFILE`（仍是 `p1_enhanced`）。

接口按锁定签名：

- `DEFAULT_P1_MC_CONFIG = { worlds: 2, timeLimitMs: 1500 }`
- `P1McConfig` 可注入 `random` / `now`
- `searchMcAction(...)` 返回 `McAction`

过程：

1. 候选为空或 `timeLimitMs <= 0` 立刻返回 `fallback`。
2. 搜索开始设 `AIPlayer.rolloutLock = true`，`finally` 清为 `false`。`rolloutMcAction` 自己也会在结束时清锁，因此每个候选结束后再把锁置回 `true`，避免搜索中途 `getAIMove` 再入搜索。
3. 只调用 `buildMcPublicView(game, selfIndex)` 建公开视图，再 `determinizeMcWorld`；不读别人手牌内容，不读真实牌山顺序。
4. 某次补全失败（`determinizeMcWorld` 返回 `null`）丢弃该世界；某候选抛错则该候选记失败；超时立刻返回 `fallback`。
5. 有效候选（未失败且至少 1 个样本）里取平均分最高者；并列或全无有效样本则 `fallback`。

`AIPlayer.rolloutLock` 字段 Task 5 已存在，本任务未再加第二份。`getAIMove` 在锁为真时跳过 `legacy` 分支，走现有 `p1` 启发式，且当前实现不会调用 `searchMcAction`。

## Tests and results

聚焦测试：

```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.timeout(60000); m.addFile(require('path').resolve('tests/majiang/p1-mc-search.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```

结果：`11 passing (13s)`，exit 0。其中 Task 5 原 7 条保留；Task 6 新增 4 条：时限 0 回退、空候选回退、`rolloutLock` 下 `getAIMove` 与 p1 相同、`worlds: 1` 真模拟返回候选或回退且现场恢复。

全量单元：

```bash
npm run test:unit
```

结果：`3572 passing (11s)`，exit 0。比 Task 5 修复后的 3568 多 4 条。

`DEFAULT_AI_PROFILE` 仍为 `'p1_enhanced'`。未改 `handleDiscard`。

## TDD Evidence

### RED（Step 1–2）

命令：同上聚焦 mocha（当时尚未加 `m.timeout`）。Step 1 按 brief 写入时限 0 用例，并用 Task 5 同款 `GameSession` 准备 `dummyGame` / `dummyHandler`。另写了空候选与 `rolloutLock` 用例。

输出：

```
TSError: ⨯ Unable to compile TypeScript:
tests/majiang/p1-mc-search.test.ts(14,32): error TS2307: Cannot find module '../../src/majiang/strategy/mc/p1-mc-search' or its corresponding type declarations.
```

exit 1。

为何符合预期：brief 预期 FAIL；模块不存在。本仓 `ts-node` 会做类型检查，因此缺模块先在编译期失败（TS2307）。失败原因是功能尚未实现，不是用例写错。

### GREEN（Step 3–4）

实现 `p1-mc-config.ts`、`p1-mc-search.ts`，并给 `getAIMove` 加锁后，聚焦命令输出末尾：

```
  p1_mc 搜索
    ✔ timeLimitMs 为 0 时立刻返回上一代动作
    ✔ 候选为空时返回上一代动作
    ✔ rolloutLock 为真时 getAIMove 必须与 p1 当场选择相同
    ✔ worlds 为 1 的真模拟返回候选或回退，且现场被恢复 (9813ms)

  11 passing (13s)
```

exit 0。

## Files changed

- `src/majiang/strategy/mc/p1-mc-config.ts` — `DEFAULT_P1_MC_CONFIG` / `P1McConfig`
- `src/majiang/strategy/mc/p1-mc-search.ts` — `searchMcAction`
- `src/majiang/strategy/agents/ai-player.ts` — `getAIMove` 在 `rolloutLock` 时走 p1；未新增 lock 字段
- `tests/majiang/p1-mc-search.test.ts` — 追加 Task 6 用例，未删 Task 5 用例
- `.superpowers/sdd/2026-12-28-majiang-p1-mc-search/task-6-report.md` — 本报告

未改 core 胡/吃/碰/杠/胜负/结算。未把 `p1_mc` 接到出牌或鸣牌。

## Self-review

- 完整性：锁定接口已落地；超时 / 空候选 / 并列 / 无有效样本回退；锁在 finally 清除。
- 规则复用：搜索只比较模拟净得分，出牌与鸣牌仍走现有 handler / core。
- 陪练：模拟仍走 Task 5 的上一代 `p1`；锁阻止搜索中途再入搜索。
- YAGNI：未改 `handleDiscard`、未引入 `p1_mc` 策略枚举。
- 范围：Task 7 才接线。

## Concerns

1. **RED 形态**：brief 写 Expected FAIL；实际是 TS2307 编译失败。语义相同（模块不存在）。
2. **`rolloutLock` 单测偏弱**：当前 `DiscardStrategy` 还没有 `p1_mc`，锁测试只能断言两个 p1 座位出牌相同。锁为真时跳过 `legacy` 的守卫已写入 `getAIMove`，供 Task 7 接入后禁止再搜索。本用例在实现前也会绿，因为今天 `getAIMove` 本来就不会搜。
3. **并列与全失败没有独立真模拟用例**：简报允许用 `timeLimitMs: 0` 锁回退；并列 / 全失败由 `pickBestOrFallback` 实现，未再造可控分数的测试替身。
4. **`worlds: 1` 真模拟约 6–10 秒**：已把该 `describe` 超时提到 60 秒。默认 `npm run test:unit` 能过，但比 Task 5 单局模拟慢，因为每个出牌候选都打完一局。
5. **rollout 会清锁**：搜索必须在每个候选后重新置锁。若以后改 `rolloutMcAction` 的 finally，搜索侧这行也要一起看。
6. **未做独立 typecheck**：以 ts-node/mocha 与 `npm run test:unit` 为准。
7. **Task 7 尚未接线**：大厅与对局出牌仍走现有档位，本任务的搜索函数暂时只被单测调用。

## Review fix (2026-12-28)

对照评审两条 Important 核过代码后修复。未改 core 胡/吃/碰/杠/结算，未接 `handleDiscard`，未改 `DEFAULT_P1_MC_CONFIG`。

### What changed

1. **Important：`rolloutLock` 必须禁止再搜索**  
   - `DiscardStrategy` 增加 `'p1_mc'`，`resolveDiscardStrategy` 接受该字符串；`handleDiscard` 仍只调 `getAIMove`，没有 `chooseDiscardIndexMc`。  
   - `getAIMove` 在锁上时无论策略都走 p1 启发式，不再只把 `legacy` 改道。  
   - 现有搜索入口 `searchMcAction`：若锁已为真，立刻返回 `fallback`，不另开模拟，也不清外层的锁。  
   - 锁测试改为：`legacy` / `p1_mc` / `p1` 在锁上出牌与 p1 相同；锁上调用 `searchMcAction` 必须在 1 秒内返回 `fallback`。  
   - **Task 7 重测**：接入 `p1_mc` 出牌/鸣牌后，搜索调用必须放在锁判断之后，并用 `p1_mc` 座位再测「锁上不得再搜」。`decideCall` / `decideRon` 目前仍把非 `p1` 当旧策略，Task 7 须一并锁上走 p1。

2. **Important：模拟结束后再查超时**  
   每个候选 `rolloutMcAction` 返回（或抛错）之后，若已超过 `timeLimitMs`，立刻返回 `fallback`，不再用超预算样本选优。不中途打断一局模拟，不改规则层。

### Covering tests

文件：`tests/majiang/p1-mc-search.test.ts`

命令：

```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.timeout(60000); m.addFile(require('path').resolve('tests/majiang/p1-mc-search.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```

RED（补测试后、改实现前）：

```
TSError: ⨯ Unable to compile TypeScript:
tests/majiang/p1-mc-search.test.ts(259,36): error TS2345: Argument of type '"p1_mc"' is not assignable to parameter of type 'DiscardStrategy | undefined'.
```

exit 1。

GREEN 输出末尾：

```
    ✔ rolloutLock 为真时 getAIMove 无论策略都走 p1，且 searchMcAction 不得再搜
    ✔ 单次模拟跑过时限后必须回退，不得按超预算样本选优 (964ms)
    ✔ worlds 为 1 的真模拟返回候选或回退，且现场被恢复 (8574ms)

  12 passing (13s)
```

exit 0。中间有一次 Task 5 首条模拟因 `lastDrawnTile` 为空抛错，重跑通过，判断为既有偶发，不是本次锁/超时改动引入。

全量单元：

```bash
npm run test:unit
```

结果：`3573 passing (14s)`，exit 0。比修复前 3572 多 1 条（模拟结束后超时回退）。

### Remaining concerns

- 单次模拟仍可能超过默认 1500ms；接到对局后该步会在模拟结束后回退，不能把一局模拟砍到时限内。
- `getAIMove` 尚未调用搜索；Task 7 必须把搜索入口放在 `rolloutLock` 判断之后并重测。
- `p1_mc` 的鸣牌/点炮意愿仍走「非 p1」分支，本任务未接线。

## Review fix 2 (2026-12-28)

复审确认前两条已处理；本轮修提前加入 `'p1_mc'` 后鸣牌/点炮误走旧策略。未接 `chooseDiscardIndexMc` / `handleDiscard` 搜索。

### What changed

`decideCall` / `decideRon` 不再用 `discardStrategy !== 'p1'` 当旧策略开关。未上锁时只有 `legacy` 走一律做/一律胡；`p1` 与未接线的 `p1_mc` 走同一套向听/点炮评估。`rolloutLock` 为真时无论策略都走 p1 分支。抢杠胡仍直接胡。

### Covering tests

文件：`tests/majiang/p1-mc-search.test.ts`、`tests/majiang/call-evaluator.test.ts`

命令：

```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.timeout(60000); m.addFile(require('path').resolve('tests/majiang/p1-mc-search.test.ts')); m.addFile(require('path').resolve('tests/majiang/call-evaluator.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```

RED（补测试后、改实现前）：

```
  1) p1_mc 搜索
       p1_mc 未接线时鸣牌点炮与 p1 相同，锁上 legacy 也走 p1:
      AssertionError: expected true to equal false
  2) AIPlayer.decideCall
       p1_mc 未接线时碰意愿与 P1 相同:
      AssertionError: expected true to equal false

  24 passing (13s)
  2 failing
```

exit 1。已听对倒时 p1 不碰南，旧实现下 `p1_mc` 却一律碰，符合预期失败。

GREEN 输出末尾：

```
    ✔ p1_mc 未接线时鸣牌点炮与 p1 相同，锁上 legacy 也走 p1
    ✔ p1_mc 未接线时碰意愿与 P1 相同

  26 passing (8s)
```

exit 0。中间有一次 Task 5 首条模拟再次因 `lastDrawnTile` 为空抛错，重跑通过。

全量单元：

```bash
npm run test:unit
```

结果：`3575 passing (8s)`，exit 0。比上一轮 3573 多 2 条。

### Remaining concerns

- 单次模拟仍可能超过默认 1500ms；接到对局后该步会在模拟结束后回退。
- `getAIMove` 尚未调用搜索；Task 7 必须把搜索入口放在 `rolloutLock` 判断之后并重测。
- Task 5 出牌模拟偶发 `lastDrawnTile` 为空，本轮未改 rollout。


