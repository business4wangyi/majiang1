# Task 3 Report: 会话、快照与 HTTP API 接线

## Status
DONE

## Files Created / Modified
- Modified: `src/majiang/strategy/agents/ai-player.ts` (exported `resolveDiscardStrategy` and added `getP1Params()` getter)
- Modified: `src/majiang/session/table-snapshot.ts` (added `aiProfile`, `aiAssistEnabled`, `aiAdvice` to `TableSnapshot`, `BuildTableSnapshotOptions`, and `buildTableSnapshotFromGame`)
- Modified: `src/majiang/session/game-session.ts` (extended `GameSessionOptions` & `SessionActionInput`, synced opponent `AIPlayer` strategy/params when `aiProfile` is specified, added `ai_assist` meta action + `applyAiAssistMeta`, added cached `computeAiAdvice` wired into `getTableSnapshot`)
- Modified: `src/majiang/ui/api-server.ts` (validated `aiProfile` and `enableAiAssist` in `POST /games` with 400 on invalid inputs and forwarded them to `GameSession.create`)
- Created: `tests/majiang/integration/api-ai-assist.test.ts` (7 integration tests covering `POST /games`, `ai_assist` toggle without replay pollution, invalid inputs -> 400, `auto_host` suppression, opponent AI strategy/params sync, `peng-ready`/`chi-multi-ready` response-window advice, and non-boolean/ended-game rejection without state mutation)

## Verification Commands & Verbatim Outputs

### 1. TDD Red Step (before implementation)
Command:
```bash
node -e "require('ts-node/register'); const Mocha = require('mocha'); const m = new Mocha(); m.addFile('tests/majiang/integration/api-ai-assist.test.ts'); m.run(f => process.exitCode = f ? 1 : 0);"
```
Output (exit code 1):
```text
TSError: ⨯ Unable to compile TypeScript:
tests/majiang/integration/api-ai-assist.test.ts(151,7): error TS2353: Object literal may only specify known properties, and 'aiProfile' does not exist in type 'GameSessionOptions'.
tests/majiang/integration/api-ai-assist.test.ts(168,24): error TS2339: Property 'aiAssistEnabled' does not exist on type 'TableSnapshot'.
tests/majiang/integration/api-ai-assist.test.ts(169,24): error TS2339: Property 'aiAdvice' does not exist on type 'TableSnapshot'.
```

### 2. Targeted API Integration & Regression Tests (after implementation)
Command:
```bash
node -e "require('ts-node/register'); const Mocha = require('mocha'); const m = new Mocha(); m.addFile('tests/majiang/integration/api-ai-assist.test.ts'); m.addFile('tests/majiang/api-game.test.ts'); m.run(f => process.exitCode = f ? 1 : 0);"
```
Output (exit code 0):
```text
  API AI 辅助指引集成测试
    ✔ POST /games 支持 aiProfile + enableAiAssist + turnTimeoutMs=0 并下发 aiAdvice (97ms)
    ✔ POST /games/:id/actions 支持 ai_assist 局内开关且不增加复盘节点
    ✔ 非法 aiProfile 或非法 enableAiAssist 应返回 400
    ✔ 开启托管后 aiAdvice 应被抑制为 null
    ✔ GameSession.create 传入 aiProfile=p1_enhanced 时同步 3 名 AI 对手策略与参数
    ✔ peng-ready 与 chi-multi-ready 响应窗快照返回合法的 response_window aiAdvice
    ✔ ai_assist 非布尔 enabled 或终局后切换返回 400 且不脏写状态 (44ms)

  CAP-API-GAME / MJ-ACC-API-01
    ✔ api 出牌：人类出牌触发的 AI 响应走快速档，动作结束后还原全局开关 (57ms)
    ✔ api Session：开局后 discard 改变服务端状态，非法动作不脏写 (147ms)
    ✔ HTTP：POST/GET/actions 权威在服务端 Session (185ms)
    ✔ HTTP：POST /games 带 enableGhost 走推倒胡入口（applyTuidaohuRules） (54ms)
    ✔ HTTP：POST /games 带 initialScores 继承四家初始积分，非法入参返回 400


  12 passing (738ms)
```

### 3. Full Integration Test Suite
Command:
```bash
npm run test:integration
```
Output tail (exit code 0):
```text
    ✔ 支持鬼牌局模式（enableGhost=true）且可复现、零和结算 (3793ms)

  API AI 辅助指引集成测试
    ✔ POST /games 支持 aiProfile + enableAiAssist + turnTimeoutMs=0 并下发 aiAdvice
    ✔ POST /games/:id/actions 支持 ai_assist 局内开关且不增加复盘节点
    ✔ 非法 aiProfile 或非法 enableAiAssist 应返回 400
    ✔ 开启托管后 aiAdvice 应被抑制为 null
    ✔ GameSession.create 传入 aiProfile=p1_enhanced 时同步 3 名 AI 对手策略与参数
    ✔ peng-ready 与 chi-multi-ready 响应窗快照返回合法的 response_window aiAdvice
    ✔ ai_assist 非布尔 enabled 或终局后切换返回 400 且不脏写状态


  145 passing (14s)
```

### 4. TypeScript Type Check
Command:
```bash
npx tsc --noEmit
```
Output (exit code 2):
```text
src/tic-tac-toe/strategy/trainers/train-qlearning-logged.ts(49,87): error TS2554: Expected 1 arguments, but got 2.
```
Note: Zero errors in `src/majiang/` and `tests/majiang/`. The single error is a pre-existing unrelated issue in `src/tic-tac-toe/`.

## Notes
- Note on Mocha CLI: On Node 22+, invoking `npx mocha -r ts-node/register <file.ts>` directly fails with ESM resolution (`ERR_MODULE_NOT_FOUND`), which is why the repository uses programmatic CommonJS Mocha via `scripts/test/run-mocha-cjs.js` (`npm run test:integration`). Both targeted programmatic Mocha runs and `npm run test:integration` pass cleanly.
- No `git commit` or `git push` was run.
