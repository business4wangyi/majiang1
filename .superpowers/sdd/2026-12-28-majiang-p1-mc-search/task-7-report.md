# Task 7 Report: 接入 AI 出牌、鸣牌、点炮胡

## Status

DONE_WITH_CONCERNS

## What I implemented

把 `p1_mc` 接到现场出牌、鸣牌和点炮胡。上一代 `p1` 仍是同步 fallback 和 rollout 陪练。自摸胡、抢杠胡仍立刻胡，不进搜索。未改 `DEFAULT_AI_PROFILE`（仍是 `p1_enhanced`），未改大厅 UI 与评测脚本，未改 core 胡/吃/碰/杠判定。

锁定接口：

- `AIPlayer.setMcTable(game, handler)`
- `AIPlayer.chooseDiscardIndexMc(): Promise<number>`
- `AIPlayer.decideCallMc(action, tile): Promise<boolean | number | undefined>`
- `AIPlayer.decideRonMc(tile, isRobbingKong?): Promise<boolean>`

接线：

1. `handleDiscard`：`p1_mc` 且未上锁时，在 `setVisibleDiscards` 之后 `setMcTable`，再 `await chooseDiscardIndexMc()`。同步 `getAIMove` 仍只返回上一代，不做忙等。
2. 处理器 `aiDeclinesCall` / `aiDeclinesRon` / 吃牌询问：`setVisibleDiscards` 之后若策略是 `p1_mc` 则 `setMcTable(this.game, this)`；对 `p1_mc` `await decideCallMc` / `await decideRonMc`。`p1` / `legacy` 仍走同步旧方法。
3. 三个异步入口都先算上一代结果当 fallback，再搜索。未注入 `game/handler`、候选为空、搜索抛错时回退上一代。
4. `rolloutLock` 为真时，`getAIMove` / `decideCall` / `decideRon` 以及三个 Mc 入口都走现在的 `p1` 分支，搜索调用放在锁判断之后。
5. `decideRon(..., isRobbingKong=true)` 仍直接 `true`；`decideRonMc` 同样先短路。
6. `checkSpecialActions` 自摸 `PlayerAction.HU` 仍立刻胡，不调用搜索。
7. 候选：出牌用 `listDiscardCandidates`；响应窗用 `listResponseCandidates` 再按当前被问到的那一类过滤；自己回合暗杠/补杠用 `listSelfGangCandidates`。合法动作为空时走现有出牌/过牌保底。
8. `p1_mc` 搜索耗时已接近或超过思考延迟时，跳过额外长 `pauseForThinking`；`p1` 仍保持原来的 0.8~2 秒停顿。

额外改动（brief 文件清单未列，但是现场点炮必须走搜索）：`GameSession.tryResolveAiHu` 改为 `await handler.aiDeclinesRon`。网页会话 AI 点炮不走 `checkOtherPlayersResponse` 的同步过滤。

`GameEventHandler.getGame()` 仅供 `handleDiscard` 注入当前局，不改规则。

## Tests and results

RED（Step 1–2）命令：

```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.timeout(60000); m.addFile(require('path').resolve('tests/majiang/p1-mc-search.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```

实际 RED：不是构造函数拒绝 `'p1_mc'`（Task 6 已接受）。`ts-node` 编译失败：

```
TS2339: Property 'chooseDiscardIndexMc' does not exist on type 'AIPlayer'.
TS2551: Property 'decideCallMc' does not exist on type 'AIPlayer'. Did you mean 'decideCall'?
TS2551: Property 'decideRonMc' does not exist on type 'AIPlayer'. Did you mean 'decideRon'?
TS2339: Property 'setMcTable' does not exist on type 'AIPlayer'.
```

exit 1。brief 两条锁测在实现前就会绿：锁上 `getAIMove` 已与 p1 相同，抢杠 `decideRon` 已直接 `true`。因此另补了会因缺方法失败的用例。

GREEN：brief Step 4 命令

```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); ['tests/majiang/p1-mc-search.test.ts','tests/majiang/call-evaluator.test.ts','tests/majiang/ai-advisor.test.ts','tests/majiang/discard-ranker.test.ts'].forEach(f=>m.addFile(require('path').resolve(f))); m.run(f=>process.exitCode=f?1:0)"
```

结果：`53 passing (15s)`，exit 0。含 brief 两条、未注入回退、锁上 Mc 入口与 p1 相同、自摸 HU 不搜索。`p1` 默认出牌、过牌搏自摸口径不变。

旁路：`tests/majiang/p1-call-flow.test.ts` → `4 passing (39ms)`。

全量单元：

```bash
npm run test:unit
```

结果：`3581 passing (13s)`，exit 0。本任务在 `p1-mc-search.test.ts` 新增 6 条。Task 6 报告写的是 3572，差额大于 6，可能含其后套件变化；以本次实测 3581 为准。未碰到 Task 5 `lastDrawnTile empty` 偶发失败。

`DEFAULT_AI_PROFILE` 仍为 `'p1_enhanced'`。

## TDD Evidence

### RED

先落地 brief 两条，再追加 `chooseDiscardIndexMc` / `decideCallMc` / `decideRonMc` / 自摸不搜索。失败原因是 Mc 入口尚未实现，不是用例写错。

### GREEN

接线后 Step 4 全绿。自摸用例 monkeypatch `searchMcAction`；同一补丁在真实 `chooseDiscardIndexMc` 上能计到 `searches === 1`，因此自摸路径 `searches === 0` 有意义。

## Files changed

- `src/majiang/strategy/agents/ai-player.ts` — `setMcTable` 与三个异步 Mc 入口；`handleDiscard` 对 `p1_mc` await 搜索
- `src/majiang/ui/game-event-handler.ts` — 决策前注入桌面；鸣牌/点炮/吃对 `p1_mc` 走异步入口
- `src/majiang/session/game-session.ts` — 网页 AI 点炮 `await aiDeclinesRon`
- `tests/majiang/p1-mc-search.test.ts` — brief 用例 + 回退/锁/自摸不搜索
- `.superpowers/sdd/2026-12-28-majiang-p1-mc-search/task-7-report.md` — 本报告

未改 core 胡/吃/碰/杠/胜负/结算。未改大厅默认档。

## Self-review

- 完整性：锁定方法名已落地；锁上走 p1；自摸/抢杠不搜索；失败回退上一代。
- 规则复用：搜索只比较模拟净得分；吃碰杠胡仍问现有 handler / core。
- 同步契约：`getAIMove` / `decideCall` / `decideRon` 保持同步，现有单测不用改。
- YAGNI：未改评测脚本与大厅；未把搜索塞进同步 `getAIMove`。

## Concerns

1. **RED 形态**：brief 预期构造函数还不接受 `'p1_mc'`；实际是缺 `chooseDiscardIndexMc` 等的 TS2339/TS2551。brief 两条锁测在实现前已绿。
2. **`game-session.ts` 不在 brief 文件清单**：网页 AI 点炮走 `tryResolveAiHu`，不改则现场 `p1_mc` 点炮仍用上一代。CLI / `checkOtherPlayersResponse` 已接线。
3. **`getGame()` 暴露当前局**：搜索需要 `Game` 引用；未改规则判定。
4. **单步搜索仍可能接近 1.5s**：超时闸在 Task 6；本任务只避免再叠加 0.8~2s 长停顿。
5. **Task 5 rollout 偶发 `lastDrawnTile empty`**：本轮聚焦与 unit 未复现，未改 core。
6. **未做网页人工试打**：自动化通过不等于人工验收。默认档仍是上一代，大厅尚未切 `p1_mc`（Task 8–10）。

## Review fix (2026-12-28)

对照评审两条 Important 修复。未改 core 胡/吃/碰/杠/结算，未改 `DEFAULT_AI_PROFILE`，p1/legacy 同步决策口径不变。

### What changed

1. **网页点炮同一张牌只评估一次**  
   `GameEventHandler.aiDeclinesRon` 按弃牌 `tile.id` + 玩家 id 缓存本次结论。`tryResolveAiHu` 问过之后，`checkOtherPlayersResponse` 对同一弃牌不再重搜。换一张弃牌会清缓存。p1/legacy 仍走原来的确定性评估，只是第二次直接复用第一次答案。

2. **补上「现场真的搜了一次」**  
   注入真实 `Game` + `GameEventHandler` 后：出牌 / 鸣牌 / 点炮各断言 `searchMcAction` 调用次数；锁上且已注入桌面、自摸 HU 断言为 0。网页人类打出 AI 可胡张，点炮候选搜索次数为 1。计数补丁在出牌路径上能计到 1，自摸 `searches === 0` 不再是假绿。搜索计数测试把 `searchMcAction` 替成返回 fallback，避免每条用例打完整局。

### Covering tests

文件：`tests/majiang/p1-mc-search.test.ts`，并复跑 Task 7 Step 4 与鸣牌流程。

命令：

```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); ['tests/majiang/p1-mc-search.test.ts','tests/majiang/call-evaluator.test.ts','tests/majiang/ai-advisor.test.ts','tests/majiang/discard-ranker.test.ts','tests/majiang/p1-call-flow.test.ts'].forEach(f=>m.addFile(require('path').resolve(f))); m.run(f=>process.exitCode=f?1:0)"
```

输出末尾：

```
    ✔ 注入桌面后现场出牌会搜索一次
    ✔ 注入桌面后现场鸣牌会搜索一次
    ✔ 注入桌面后现场点炮会搜索一次
    ✔ rolloutLock 且已注入桌面时出牌鸣牌点炮都不搜索
    ✔ 网页同一弃牌点炮只搜索一次 (43ms)

  62 passing (14s)
```

exit 0。

全量单元：

```bash
npm run test:unit
```

输出末尾：`3586 passing (13s)`，exit 0。未复现 Task 5 `lastDrawnTile empty`。`DEFAULT_AI_PROFILE` 仍为 `'p1_enhanced'`。

## Review fix 2 (2026-12-28)

对照二次评审：现场点炮缓存会被模拟局改写、p1/legacy 误走缓存、网页「只搜一次」在 stub 下假绿。未改 core 胡/吃/碰/杠/结算，未改 `DEFAULT_AI_PROFILE`。

### What changed

1. **模拟局不上现场点炮缓存**  
   `AIPlayer.rolloutLock` 为真时，`aiDeclinesRon` 不读不写缓存。搜索结束后才写入本次现场结论，并回写弃牌 `tile.id`，避免模拟弃牌改掉缓存键。

2. **p1/legacy 每次按当前手牌重算**  
   缓存只给未上锁的现场 `p1_mc`。切回 p1 后同一弃牌按当前评估，不复用搜索档过牌结论。

3. **新一局清空缓存**  
   `startGame()` 清掉点炮缓存。牌号每局从 0 重编，避免沿用上局结论。

4. **覆盖测试**  
   网页路径对 `searchMcAction` 计数但走真搜索；先 `tryResolveAiHu` 再 `checkOtherPlayersResponse`，同一弃牌点炮搜索次数为 1。另测：stub 搜索仍跑 `rolloutMcAction` 后，现场同一弃牌不再搜第二次且结论不被模拟改写；新局清空；p1 按当前手牌重算。

### Covering tests

文件：`tests/majiang/p1-mc-search.test.ts`，并复跑 Task 7 Step 4。

命令：

```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); ['tests/majiang/p1-mc-search.test.ts','tests/majiang/call-evaluator.test.ts','tests/majiang/ai-advisor.test.ts','tests/majiang/discard-ranker.test.ts'].forEach(f=>m.addFile(require('path').resolve(f))); m.run(f=>process.exitCode=f?1:0)"
```

输出末尾：

```
    ✔ 网页同一弃牌点炮只搜索一次
    ✔ 模拟局改写处理器后，现场同一弃牌仍沿用第一次点炮结论且不再搜索 (451ms)
    ✔ p1 点炮每次按当前手牌重算
    ✔ p1 不复用上一档 p1_mc 的点炮缓存
    ✔ 新一局开始后点炮缓存清空

  62 passing (13s)
```

exit 0。`p1-mc-search.test.ts` 单文件先跑：`28 passing (14s)`，exit 0。

全量单元：

```bash
npm run test:unit
```

输出末尾：`3590 passing (8s)`，exit 0。`DEFAULT_AI_PROFILE` 仍为 `'p1_enhanced'`。

## Review fix 3 (2026-12-28)

对照三次评审：网页「只搜一次」在真搜索选胡后，第二次 `checkOtherPlayersResponse` 不再问点炮，缓存失效时仍假绿。生产行为未改。

### What changed

1. **网页用例改走搜索过牌**  
   搜索 stub 对点炮候选返回 `pass`。`tryResolveAiHu` 后手牌仍 13 张且仍可胡；再调用 `checkOtherPlayersResponse`，`aiDeclinesRon` 问两次，点炮搜索仍为 1。去掉缓存后该用例会变成搜索 2 次而失败。

### Covering tests

文件：`tests/majiang/p1-mc-search.test.ts`。仅改测试，未改生产文件，故未再跑全量 unit。

命令：

```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-mc-search.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```

输出末尾：

```
    ✔ 网页同一弃牌点炮只搜索一次
    ✔ 模拟局改写处理器后，现场同一弃牌仍沿用第一次点炮结论且不再搜索
    ✔ 新一局开始后点炮缓存清空

  28 passing (9s)
```

exit 0。临时关掉现场缓存后，同一网页用例失败：`expected 2 to equal 1`（第二次现场询问再次搜索）。


