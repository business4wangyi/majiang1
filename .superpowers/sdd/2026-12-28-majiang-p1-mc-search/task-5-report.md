# Task 5 Report: 装入补全局并让上一代打到局终

## Status

DONE_WITH_CONCERNS

## What I implemented

新增 `rolloutMcAction`：先快照现场，装入补全手牌和牌山，执行一个候选，四家按上一代 `p1` + `DEFAULT_P1_PARAMS` 打到局终，读挑战者 `lastRoundDelta`，再在 `finally` 恢复现场。未做搜索、未接 `p1_mc`。大厅默认仍是 `p1_enhanced`。未改胡、吃、碰、杠、胜负、结算公式。

过程：

1. `liveGame.capture()`，并 `captureRoundFlags` 记下 handler 终局标记。
2. 把 `world.hands` 写进四家，`loadRemaining(world.wall)`。
3. `AIPlayer` 座位切到 `p1` + `DEFAULT_P1_PARAMS`；大厅桌的人类座位临时换成同 id 的上一代 `AIPlayer`，避免等人输入。设 `AIPlayer.rolloutLock = true`。未改 `getAIMove` / `decideCall` / `decideRon`。
4. 候选走现有出牌 / `handleChi` / `handlePeng` / `handleGang` / 胡牌；过牌保持响应窗结果。
5. 循环形状对齐 harness `playUntilEnd`：`checkSpecialActions` → `handleCurrentPlayerDiscard` → `checkGameEnd` → `nextTurn`。不调用 `startGame`，不调用 `silenceForBatch`。
6. `settleEndedRound()` 后读 `lastRoundDelta`。
7. `finally` 换回原座位、`Game.restore`、恢复 handler 标记、四家策略/参数、`sessionDrivesHuman`、自动打牌开关，并清 `rolloutLock`。

`ponytail:` 牌山是进程内单例，模拟必须占用并在 `finally` 恢复；同一时刻只允许一次搜索。

## Tests and results

聚焦测试：

```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-mc-search.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```

结果：`1 passing (985ms)`，exit 0。单局模拟低于 5 秒，未改测试墙、未加 timeout。

全量单元：

```bash
npm run test:unit
```

结果：`3562 passing (2s)`，exit 0。比 Task 4 的 3561 多 1 条，即本任务用例。

`DEFAULT_AI_PROFILE` 仍为 `'p1_enhanced'`。

## TDD Evidence

### RED（Step 1–2）

命令：同上聚焦 mocha。Step 1 用例按 brief 原文落地，测试用 `(session as any).game/handler`。

输出：

```
TSError: ⨯ Unable to compile TypeScript:
tests/majiang/p1-mc-search.test.ts(6,33): error TS2307: Cannot find module '../../src/majiang/strategy/mc/p1-mc-rollout' or its corresponding type declarations.
```

exit 1。

为何符合预期：brief 预期 FAIL，模块不存在。本仓 `ts-node` 会做类型检查，因此缺模块先在编译期失败（TS2307）。失败原因是功能尚未实现，不是用例写错。

### GREEN（Step 3–4）

实现后聚焦命令输出末尾：

```
  p1_mc 模拟
    ✔ 模拟结束后现场牌山剩余张数与模拟前一致 (983ms)

  1 passing (985ms)
```

exit 0。`session.start()` 后当前玩家已在出牌阶段，brief 测试正文未改。

## Files changed

- `src/majiang/strategy/mc/p1-mc-rollout.ts` — `rolloutMcAction`
- `src/majiang/ui/game-event-handler.ts` — `captureRoundFlags` / `restoreRoundFlags`，不改现场流程
- `src/majiang/strategy/agents/ai-player.ts` — 仅加 `public static rolloutLock = false`
- `tests/majiang/p1-mc-search.test.ts` — brief 模拟用例
- `.superpowers/sdd/2026-12-28-majiang-p1-mc-search/task-5-report.md` — 本报告

未改 core 胡/吃/碰/杠/胜负/结算。未实现 `searchMcAction` 或 `p1_mc` 接线。

## Self-review

- 完整性：锁定接口已落地；finally 必恢复现场与 lock。
- 规则复用：终局循环走现有 handler 方法，结算走 `settleEndedRound`。
- 陪练：模拟中四家上一代 `p1`，禁止模拟内再搜索（lock 已置位，读开关留给 Task 6）。
- YAGNI：未做搜索、超时回退、AI 接线。
- 范围：未实现 Task 6+。

## Concerns

1. **RED 形态**：brief 写 Expected FAIL；实际是 TS2307 编译失败。语义相同（模块不存在）。
2. **大厅人类座位**：`mode: 'api'` 有 1 名人类。模拟时临时换成上一代 `AIPlayer`，否则 `handleCurrentPlayerDiscard` 会等人输入。finally 换回原对象再 `restore`。
3. **`sessionDrivesHuman`**：模拟期间临时关掉，否则补杠抢杠窗不会当场结算。finally 恢复。
4. **私有 `players` 数组**：换人类座位时写了 `(game as any).players`。升级路径是给 `Game` 加窄的座位替换接口。
5. **响应候选**：吃碰杠胡过已按 brief 接线，本任务单测只覆盖出牌。Task 7 须用响应窗局面再锁。
6. **模拟日志很吵**：未在 mocha 里调 `silenceForBatch`，符合约束。
7. **`rolloutLock` 尚未被 `getAIMove` 读取**：按任务说明留给 Task 6。
8. **未做独立 typecheck**：以 ts-node/mocha 与 `npm run test:unit` 为准。
