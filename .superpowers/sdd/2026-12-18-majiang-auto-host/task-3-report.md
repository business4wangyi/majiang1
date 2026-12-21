# Task 3 Report: 托管环 · 代胡 / 代过 / 保听代出

**Status:** DONE  
**Branch:** `develop`（工作树未提交）  
**Commits:** none（用户明确要求不提交）  
**Date:** 2026-12-18

## Summary

接通 Session 托管环：开托管成功后立刻 `await this.runAutoHostLoop()`。

- `runAutoHostLoop`：先判断是否已在人类决策点（`WAITING_ACTION` 或人类 `PLAYING`），再按需 `advanceAiUntilHumanOrEnd`，然后 `tryAutoHostOneStep`
- `tryAutoHostOneStep`：响应窗优先胡、否则过；回合内优先自摸胡、否则 `pickDiscardIndex` 后出牌；**不代暗杠**
- 方案 A 重入规则：`applyHumanDiscard` / `applyHumanResponse` 末尾仍只调 `advanceAiUntilHumanOrEnd`，**不**再包一层 `runAutoHostLoop`

## Files changed

| File | Change |
|------|--------|
| `tests/majiang/auto-host.test.ts` | **追加** brief 两例：开托管后自摸胡 / 荣和至 ended |
| `src/majiang/session/game-session.ts` | import `pickDiscardIndex`；`runAutoHostLoop` + `tryAutoHostOneStep`；开托管后 `await this.runAutoHostLoop()` |
| `.superpowers/sdd/2026-12-18-majiang-auto-host/task-3-report.md` | 本报告 |

## TDD evidence

### RED（Step 1–2）

Brief 的 `npx mocha -r ts-node/register …` 在本仓会撞 ESM（同 Task 1/2）。断言级 RED 用内联 CJS Mocha：

```bash
node -e "
const Mocha = require('mocha');
require('ts-node/register');
const mocha = new Mocha({ timeout: 60000 });
mocha.addFile(require('path').resolve('tests/majiang/auto-host.test.ts'));
mocha.run(f => { process.exitCode = f ? 1 : 0; });
"
```

**RED 输出（实现前，节选）：**

```
2) tsumo-ready：开托管后无需人手 hu，对局进入 ended:
   AssertionError: expected 'player_turn' to equal 'ended'

3) hu-ready：开托管后响应窗自动荣和至 ended:
   AssertionError: expected 'response_window' to equal 'ended'
```

（另有一条 Task 2「向听不为 0」偶发失败，与本 Task 无关；GREEN 全绿。）

### GREEN（Step 3–4）

同上命令，全文件：

```
自动托管 auto-host（Session 托管环）
  ✔ 快照默认 autoHost=false，且含 canEnableAutoHost 布尔字段
  ✔ tsumo-ready：可开托管；未开时能胡不自动终局
  ✔ 向听不为 0 时 enabled:true → SessionActionError 400，autoHost 仍为 false
  ✔ 已听时可开关：enabled true → autoHost true；再 false → 关闭
  ✔ tsumo-ready：开托管后无需人手 hu，对局进入 ended
  ✔ hu-ready：开托管后响应窗自动荣和至 ended

6 passing (54ms)
```

## Implementation notes

### 环语义（精炼版）

开托管当下若已是人类决策点，**不**先空转 AI；代一步后依赖 `apply*` 内部的 `advanceAiUntilHumanOrEnd`，while 再检查。

### TS2367

`while (state !== ENDED)` 收窄后，循环内再比 `ENDED` 会报 TS2367；与现有 `advanceAiUntilHumanOrEnd` 一致，用 `(this.game.state as GameState) === GameState.ENDED` 打破收窄。

### 未做

- 未改 `advanceAfterHumanAction` 包装（方案 A：避免重入）
- 未代暗杠；可杠可出时走 discard
- 未提交

## Self-review

- 未改 core 公式；只复用 `pickDiscardIndex` 公开 API
- 重入：托管一步调用的 private apply* 不回调 `runAutoHostLoop`
- `已听时可开关` 在 tsumo-ready 开后会终局，用例已有 `ENDED` 分支跳过关托管（关路径留给 Task 4）

## Issues / concerns

1. **mocha 命令**：须用内联 CJS Mocha + `ts-node/register`（见上）；`npx mocha -r ts-node/register` 在本仓易 ESM 失败。  
2. **关托管测例**：开环后 tsumo-ready 立刻 ended，「可关」需 Task 4 用未终局夹具覆盖。  
3. **代过路径**：本 Task 两例只覆盖代胡；代过 / 保听代出靠环实现存在，尚无专项断言（可后续加）。
