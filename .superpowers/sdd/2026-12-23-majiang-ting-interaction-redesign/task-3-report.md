# Task 3 报告 — NEEDS_CONTEXT（停在 Step 6）

## 状态
Steps 1–5 完成（未提交）。Step 6 出现 brief 未列出的第 5 条失败，按指令停下，未改断言、未执行 Step 7–9、未 commit/push。

## 已实现（工作区未提交）
- `src/majiang/session/table-snapshot.ts`：导出 `TableTingWait` / `TableDiscardTingHint`；`TableSnapshot` 新增 `tingWaits` / `discardTingHints`（`canEnableAutoHost` 注释改为新口径）；`BuildTableSnapshotOptions` 新增两个可选字段；`buildTableSnapshotFromGame` 默认 `[]`。
- `src/majiang/session/game-session.ts`：import 两个类型；`tingCache` 私有字段放在 `autoHost` 旁；`getTableSnapshot` 下发两字段；`computeCanEnableAutoHost` = `computeTingInfo().tingWaits.length > 0`；新增 `computeTingInfo`、`visibleTileCounts`（代码与 brief 一致）；报错文案改为 `auto_host requires ting waits and not ended`。
- `tests/majiang/ting-waits.test.ts`：末尾追加 brief 的 `Session 快照听口字段` 4 条用例（逐字）。

## TDD 证据
RED：`TS_NODE_TRANSPILE_ONLY=1 npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts`
→ 7 passing / 4 failing（`Cannot read properties of undefined (reading 'map')`、`expected undefined to deeply equal []` 等，即 `snap.tingWaits` 为 undefined）。

GREEN：`npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts` → 11 passing。

## Step 6 失败清单（`npx mocha -r ts-node/register tests/majiang/auto-host.test.ts`，8 passing / 5 failing）
1. tsumo-ready：可开托管；未开时能胡不自动终局 — expected false to equal true（预期内）
2. 已听时可开关：enabled true → autoHost true；再 false → 关闭 — expected false to equal true（预期内）
3. tsumo-ready：开托管后无需人手 hu，对局进入 ended — SessionActionError: auto_host requires ting waits and not ended（预期内）
4. ting-discard-ready：开托管后无需人手 discard… — expected false to equal true（预期内）
5. **有副露且手牌已听（对倒）时 canEnableAutoHost 为 true**（auto-host.test.ts ~L243–280）— expected false to equal true（**brief 未列出**）

### 第 5 条分析
用例手工构造：碰 9万 + 碰 东（6 张）+ 暗手 `44万 66万 567条 2条`（8 张）。8 > 期望 7 → `needsToDiscard()` 为 true，即这是 **14 张必须出牌态**（打 2条 后对倒听 4万/6万）。旧逻辑 `calculateShanten === 0` 直接返回 true；新口径 14 张态 `tingWaits` 为空 → false。
结论：属于用户已接受的同一行为变化（14 张态不可开托管），只是 brief 漏列。

### 建议改法（待确认）
二选一：
- A（保留"副露+对倒可开"语义）：删掉暗手中的 `2条`（id 9918），使其成为 13 张听牌态（听 4万/6万），断言保持 true；可再加 `expect(snap.tingWaits.map(w=>w.tile)).to.deep.equal(['4万','6万'])`。
- B：断言改为 false 并改标题为 14 张态不可开。
推荐 A：保留副露听牌可开托管的覆盖面。

## Typecheck
`npx tsc --noEmit -p tsconfig.json` → 仅 1 个错误，位于 `src/tic-tac-toe/strategy/trainers/train-qlearning-logged.ts(49,87)`（他游、与本任务无关、未触碰）；麻将代码无类型错误。

## 全量 `npm test`
未跑（停在 Step 6）。

## 自评
- 与 brief 代码逐字一致；未在 `buildTableSnapshotFromGame` 其他调用方加计算。
- 关注点：`tingCache` 的 key 用 `fingerprint()`（手牌+牌河+state+当前位），不含副露/鬼牌；正常流程中副露变化必伴随手牌变化，故可接受，但测试里只改 `revealedSets` 而不改手牌时会命中旧缓存（本次新用例都同时改了手牌，不受影响）。

---

# 续：决策落地与收尾 — DONE

## 用户决策
1. 第 5 条失败采用方案 A：删去 `2条`（id 9918），手牌变为 13 张（碰 9万、碰 东 + 44万 66万 567条，对倒听 4万/6万）；标题与 `true` 断言保留。`calculateShanten === 0` 仍成立，**未删除**该行。
2. 缓存 key 改为 `${fingerprint()}|各家副露组数`（一行），防"只改副露不改手牌"命中旧缓存；鬼牌一局固定，不入 key。

## Step 6 复跑
`npx mocha -r ts-node/register tests/majiang/auto-host.test.ts` → 9 passing / 4 failing，恰为 brief 列出的 4 条（tsumo-ready 可开托管、已听时可开关、tsumo-ready 开托管无需人手 hu、ting-discard-ready 开托管无需人手 discard）。

## Step 7
按 brief 逐字改写 4 条用例 + 标题"不听时 enabled:true → …"；"已听时可开关"夹具改 `ting-off-ready` 并删两行过时注释（保留下方"若环已接通且已终局…"注释，brief 未要求删）。

## Step 8
`npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts tests/majiang/auto-host.test.ts tests/majiang/rob-kong-session.test.ts` → 27 passing。

## 全量 `npm test`
3560 passing / 1 failing —— 唯一失败为已知存量 web-table-v3「副露牌面给出确定高度，避免图集百分比高度塌成空白」。无新增失败。

## Typecheck
`npx tsc --noEmit -p tsconfig.json` → 仅存量 tic-tac-toe 1 处错误（与本任务无关），麻将代码无错。

## 提交
`6bc3d59 feat(majiang): 快照下发听口 tingWaits 与出牌听提示 discardTingHints，可开托管改为听口非空`，已 push 至 `origin/feat/majiang-ting-interaction`。只 add 了 4 个文件，未触碰 `.superpowers/`。
