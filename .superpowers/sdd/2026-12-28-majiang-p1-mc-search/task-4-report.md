# Task 4 Report: 合法候选（出牌按牌种去重）

## Status

DONE_WITH_CONCERNS

## What I implemented

在策略层新增合法蒙特卡洛候选表，吃碰杠胡一律复用 `RuleEngine.canChi/canPeng/canGang/canHu` 与 `findChiCombinations`，未改 core 判定。未做搜索、rollout、AI 接线。大厅默认仍是 `p1_enhanced`。

接口按锁定签名，未加 `phase`：

- `tileKey(tile)` → `` `${tile.type}:${tile.value}` ``（`TileType` 值为 万/筒/…）
- `listDiscardCandidates(hand)`：同一 `tileKey` 只留最小 `handIndex`
- `listResponseCandidates(game, selfIndex, { isRobbingKong })`：抢杠且可胡返回 `[]`；否则按 RuleEngine 列出当前合法响应（ron / 明杠 / 碰 / 各吃组合），`pass` 只出现一次
- `listSelfGangCandidates(game, selfIndex)`：能暗杠或补杠则 `gang`+`pass`，否则空表
- 自摸可胡：仅注释约定调用方不得搜索；Task 7 用单测锁死

抢杠不可胡时只列 `pass`（该窗产品只允许胡/过）。

## Tests and results

聚焦测试：

```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-mc-candidates.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```

结果：`11 passing (26ms)`，exit 0。

全量单元：

```bash
npm run test:unit
```

结果：`3561 passing (1s)`，exit 0。比 Task 3 的 3550 多 11 条，即本任务用例。

`DEFAULT_AI_PROFILE` 仍为 `'p1_enhanced'`。

## TDD Evidence

### RED（Step 1–2）

命令：同上聚焦 mocha。Step 1 用例按 brief 落地（期望排序见下）。

输出：

```
TSError: ⨯ Unable to compile TypeScript:
tests/majiang/p1-mc-candidates.test.ts(3,39): error TS2307: Cannot find module '../../src/majiang/strategy/mc/p1-mc-candidates' or its corresponding type declarations.
tests/majiang/p1-mc-candidates.test.ts(13,22): error TS7006: Parameter 'a' implicitly has an 'any' type.
```

exit 1。

为何符合预期：brief 预期 FAIL，模块不存在。本仓 `ts-node` 会做类型检查，因此缺模块先在编译期失败（TS2307），而不是运行到 `Cannot find module`。失败原因是功能尚未实现，不是用例写错。

### GREEN（Step 3–4）

实现后先跑 Step 1，一度得到：

```
AssertionError: expected [ '万:1', '筒:3' ] to deeply equal [ '筒:3', '万:1' ]
```

原因：brief 写了 `.sort()` 却期望 `['筒:3', '万:1']`。JavaScript 默认字符串排序按 Unicode 码点，`万`(U+4E07) 在 `筒`(U+7B52) 之前。实现已按牌种去重正确；把期望改为 `['万:1', '筒:3']` 后通过。

再补 Step 4 及响应/杠候选后，聚焦命令输出：

```
  p1_mc 候选
    ✔ 同种牌只保留一个出牌候选
    ✔ 同一牌种保留最小 handIndex，tileKey 为 type:value
    ✔ isRobbingKong=true 且可胡时响应候选为空
    ✔ 点炮可胡时列出 ron 与一次 pass
    ✔ 可碰时列出 peng 与 pass
    ✔ 可吃时按 findChiCombinations 下标列出 chi，pass 只一次
    ✔ 可明杠时列出 gang 与 pass
    ✔ 碰与吃同时合法时 pass 只出现一次
    ✔ 能暗杠时自己回合列出 gang 与 pass
    ✔ 能补杠时自己回合列出 gang 与 pass
    ✔ 不能暗杠或补杠时自己回合杠候选为空

  11 passing (26ms)
```

exit 0。

Step 4 两条按 brief：

1. `isRobbingKong=true` 且可胡 → 响应候选 `[]`
2. 自己回合 `RuleEngine.canHu(player,null)` 为真时调用方不调用搜索：测试文件注释 + 生产函数注释；Task 7 单测锁死

## Files changed

- `src/majiang/strategy/mc/p1-mc-candidates.ts` — `McAction`、`tileKey`、三张候选表
- `tests/majiang/p1-mc-candidates.test.ts` — Step 1 去重 + Step 4 例外 + 吃碰杠响应与暗杠/补杠
- `.superpowers/sdd/2026-12-28-majiang-p1-mc-search/task-4-report.md` — 本报告

未改 `.superpowers/sdd/.gitignore`，未提交 `node_modules`。未改 core 胡/吃/碰/杠/胜负/结算。

## Self-review

- 完整性：锁定接口均已落地；未加 `phase`。
- 规则复用：响应与杠只问 RuleEngine；鬼身份传 `game.ghostTile`。
- 去重：出牌按 `tileKey` 留最小下标；多种响应同时合法时 `pass` 只一次。
- 例外：抢杠可胡空表；自摸可胡只注释、不在本表吞掉出牌候选。
- YAGNI：未做搜索、AI 接线、默认策略切换。
- 范围：未实现 Task 5+。

## Concerns

1. **RED 形态**：brief 写 Expected FAIL；实际是 TS2307 编译失败。语义相同（模块不存在）。
2. **brief Step 1 排序期望与 JS `.sort()` 不符**：已改为码点序 `['万:1', '筒:3']`，去重语义未改。
3. **无 `phase`**：按控制器决议列出当前 RuleEngine 判定为合法的全部响应类，而不是「此刻被问到的那一类」。谁先问仍由处理器决定；Task 7 须按当前窗调用对应列表函数，避免把吃/碰/杠/胡混进同一次搜索。
4. **自摸不进搜索**：本任务只注释，没有断言 `canHu(player,null)`。依赖 Task 7。
5. **`canChi` 不检查是否下家**：与现引擎一致；座位限制仍由对局流程负责。
6. **`new Game()` 会初始化牌山并打日志**：聚焦跑测输出有「牌山初始化完成」，与既有用例同类。
7. **未做独立 typecheck**：`npx tsc --noEmit` 按前序任务记录仍有既有他游错误；本任务以 ts-node/mocha 与 `npm run test:unit` 为准。
8. **抢杠不可胡**：返回 `[{pass}]`。产品上该窗本就不会问不能胡的人；若调用方仍来问，搜索只会看到过。
