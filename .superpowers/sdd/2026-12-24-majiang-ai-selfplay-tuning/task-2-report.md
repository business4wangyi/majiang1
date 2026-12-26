# Task 2 报告：单种子复式对局 harness

**状态：** DONE_WITH_CONCERNS（只有一个关于日志噪音的小问题）
**提交：** `dd3f01f feat(majiang): 新增复式对局 harness，同种子 4 局轮换挑战者座位`（已推送到 origin/develop，没有冲突）

## 实现内容
- `scripts/training/majiang/selfplay/harness.ts`：照 brief 原样写入，导出 `PlayerSpec`、`GameOutcome`、`BANKER_SEAT`、`createHarness()`、`silenceForBatch()`。
- `silenceForBatch()` 按主控决定加了去掉思考停顿和把 `setTimeout` 压成 0 的几行（带 `ponytail:` 注释），文档注释也按要求更新了。测试不会调用它。
- `tests/majiang/integration/selfplay-harness.test.ts`：照 brief 原样写入。

## TDD 证据
- **RED（先失败）：** 用 `node -e "require('ts-node/register'); const M=require('mocha'); ... addFile(tests/majiang/integration/selfplay-harness.test.ts) ..."` 运行。
  报错 `TS2307: Cannot find module '../../../scripts/training/majiang/selfplay/harness'`，另有两处 TS7006（因为模块没解析出来，`o` 变成隐式 any）。这正是预期结果：模块还不存在。
- **GREEN（再通过）：** 同一条命令，退出码 0。
  `✔ 同一种子打两遍逐局一致；庄家固定座位 0；挑战者 4 个座位各坐一次 (4203ms)`，`1 passing (4s)`，总用时约 5.8 秒。
- 复现性检查第一次就通过了（同一种子两遍逐局完全一致），所以不需要排查 AI 跨局残留。

## 全量测试
`npm test` 退出码 0，`3620 passing (12s)`，0 失败。新加的这组测试也在其中运行。

## 改动文件
- 新增 `scripts/training/majiang/selfplay/harness.ts`
- 新增 `tests/majiang/integration/selfplay-harness.test.ts`
- 没有改动 core、ui 和 `.superpowers/`（本报告文件除外，没有暂存）。

## 自查
- 完整性：brief 要求的接口都有；代码与 brief 一致，只多了主控指定的几行提速代码。
- YAGNI（不写用不上的东西）：没有多余抽象。对局循环照 brief 写在 harness 里，没有修改原型。
- 沿用已有写法：对局循环和 `battle-p1-vs-legacy-1000.ts` 已验证的写法一致。

## 问题
- **新增日志噪音：** 单独跑这个测试会输出约 5200 行对局日志（每局结束时打印玩家手牌和统计等），因为按 brief，测试不调用 `silenceForBatch`。`setLogLevel(ERROR)` 拦不住这些输出，它们走的是 `console.log` 和 `displayManager`。全量测试里原有测试本来也有日志噪音；这次新增的部分是 harness 这组测试带来的。如果想让输出干净，可以在测试里加 `before` 和 `after` 来临时屏蔽 `console.log` 并在结束后恢复。我没有加，因为 brief 没要求。
- 单个种子打 4 局约 2 秒（测试里没有去掉思考停顿）。批量命令行调用 `silenceForBatch` 后会快得多。

## 修复轮 1
- 测试：新增 `expect(a.every((o) => !o.softFail)).to.equal(true);`，所有局都出错时测试就不会再假通过。
- harness：`GameOutcome` 新增可选字段 `error?: string`（`/** softFail 时的错误信息 */`）。catch 现在把 `e instanceof Error ? e.message : String(e)` 记下来，且只在 softFail 时写入 `outcome.error`；没出错的局不会出现这个键，所以深比较和 JSON 都和原来一样。
- `silenceForBatch` 的文档注释末尾加了一句：不可撤销，且会把所有定时器压成 0，禁止在 mocha 里调用。
- 命令：用 CJS 方式运行 `node -e "require('ts-node/register'); const M=require('mocha'); ... addFile(tests/majiang/integration/selfplay-harness.test.ts) ..."`
- 输出：退出码 0，`✔ 同一种子打两遍逐局一致；庄家固定座位 0；挑战者 4 个座位各坐一次 (4180ms)`，`1 passing (4s)`。
