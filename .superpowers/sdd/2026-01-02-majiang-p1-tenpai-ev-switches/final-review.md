# 终审：P1 听期望四刀独立开关

审查范围：相对 HEAD `9bafca3` 的未提交工作区。计划与规格见  
`docs/superpowers/plans/2026-01-02-majiang-p1-tenpai-ev-switches.md`、  
`docs/superpowers/specs/2026-01-02-majiang-p1-tenpai-ev-switches-design.md`。  
`9bafca3` 的长评测监视提交不纳入本工作。只读审查；为核对测试缺口另跑了相关单测与一次聚焦探针，未改工作区。

聚焦单测：`p1-tenpai-ev-switches`、`call-evaluator`、`p1-params` 共 55 通过；`selfplay-tuning`、`ai-profiles`、`p1-route1-heuristics` 共 30 通过。控制器记录的全量 `npm run test:unit` 3567 通过未重跑。

```mermaid
flowchart TD
  Sw["四开关默认 0"] --> Off["关：出牌吃牌走现版"]
  Sw --> On["开：只启用该刀"]
  K1["第一刀 近分先避炮"] --> Close["接近始终比未折算听期望"]
  K2["第二刀 一向听听口"] --> Shape0["shapeLookahead 保持 0 仍可改手"]
  K3["第三刀 剩余巡数"] --> Formula["折算分按规格公式"]
  K4["第四刀 吃牌同尺"] --> Wire["AIPlayer 与军师白名单已传入开关"]
```

## Declined to judge

- 1 万局净得分与是否变强：规格写明这轮不做、不宣称变强。
- 蒙特卡洛搜索与优化：规格写明暂停、不继续优化。
- 第 5 刀听牌后默认弃和、第 6 刀 `waitEaseWeight = 2`：规格列为非目标。
- 碰、杠改用听期望：规格写明本轮不改。
- 大厅或网页是否展示新开关：计划未要求改 UI；大厅默认仍是 `p1_enhanced` + `DEFAULT_P1_PARAMS`。
- 第三刀在 `turns = 1` 时折算分与未折算听期望同序：这是规格 §4.3 公式的性质，实现按公式落地。
- 军师吃牌建议里的向听 / 有效牌文案仍用本地按有效牌选残手：计划只要求军师把开关传入鸣牌评估，文案层不在本轮文件表。
- `scripts/training/` 内部实现：默认任务域不主动探索；只核对默认参数文件与相关单测仍对齐。
- HEAD `9bafca3` 长评测监视改动：用户声明不属于本工作。
- 未提交的计划 / 规格 / 其它日期文档是否入库：本仓默认不提交，且本次是代码终审。

## Strengths

- 四开关都挂在 `P1Params`，默认 `0`，搜索范围 `{ min: 0, max: 1, step: 1 }`。`p1-default-params.ts` 与 `p1-params` 默认值 / 范围测试同步；`ai-profiles` 仍要求 `p1_enhanced` 与默认对象全等；`selfplay-tuning` 写回文件与默认文件逐字一致。
- 开关关路径保持现版：第一刀 / 第二刀比较器在开关为 0 时不插入；第三刀不写 `waitTurnScore`；第四刀不传 `chiWait`，组合分仍走旧番分期望或有效牌。既有听牌与吃牌夹具期望未改。
- 第一刀接近比较读 `waitEaseScore`，第三刀同时打开时也不改用 `waitTurnScore`。向听 0 与向听 1 的插入条件互斥，前两刀可并存。
- 第二刀独立计算 `waitLookaheadScore`，内层用 `countWaitEaseForHand`，不依赖把 `shapeLookahead` 设为 1。聚焦探针：同一手、好形权重 0、开关关打 `7万`，开关开打 `5筒`；打 `7万` 前瞻分约 `300.28`，打 `5筒` 约 `306.24`，且 `shapeScore` 仍缺席。
- 第三刀公式与规格 §4.3 对齐：未传 `tilesLeft` 按 50；`liveWait` 用打出后有效听张；有效听张为 0 时短路为 0。探针按公式重算，残局夹具三档听牌候选的 `waitTurnScore` 与手算一致。开关开时该夹具 `tilesLeft: 4` 仍打 `1万`，`tilesLeft: 80` 改打 `4万`。
- 第四刀吃后听牌时，残手与组合分都改用未折算 `countWaitEaseForHand`，不套第三刀折算。鸣牌是否允许仍走原门槛。`AIPlayer.decideCall` 与军师两处 `callOptions` 白名单都传入 `chiTenpaiWaitEase`、`waitEaseWeight`、`visibleDiscards`，开关不会被静默丢掉。无绝张同手：关为下标 `0`，开为下标 `2`；`decideCall` 与 `bestChiIndex` 一致。
- 改动面与计划文件表一致：未改 `src/majiang/core/`，未重开 `shapeLookahead` 当第二刀，碰杠仍走无 `chiWait` 的 `bestAfterDiscard`。

## Issues

### Critical

无。

### Important

无。

### Minor

1. **第一刀与第三刀交叉锁区分力不足**  
   文件：`tests/majiang/p1-tenpai-ev-switches.test.ts` 约 278–287 行。  
   夹具把更安全张的折算分写成更高。即便接近判定误用折算分，或第一刀整段被跳过，比较结果仍会选更安全张，断言继续通过。实现仍比较未折算 `waitEaseScore`（`discard-ranker.ts` 约 440–451 行）。把折算分对调后，误用折算分的实现才会失败。

2. **第二刀未锁真实选张，但行为成立**  
   文件：同上约 102–182 行只锁合成比较器与打分字段。计划允许合成候选。探针确认现成 1 向听夹具在开关开、`shapeLookahead = 0` 时会改打 `5筒`。缺锁不等于缺行为。

3. **第三刀测试未按公式核对数值，也未锁零听张**  
   文件：同上约 218–275 行。开关开用例只断言折算分是数字、省略余牌等于 50、残局与早盘允许不同选张。探针显示当前数值与 §4.3 一致。`scaleWaitByTurns` 在 `liveWait <= 0` 时返回 0，夹具听牌手有效听张不为 0。

4. **第四刀计划夹具锁不住改手；吃后选打也锁不住**  
   文件：同上约 365–398 行；`call-evaluator.test.ts` 约 141–163 行。7 万绝张时关 / 开都选下标 `2`。实现者补了无绝张改手锁，但无绝张夹具吃后往往只剩打孤张箭牌能听，锁不住「吃后打哪张也按听期望」。无绝张同手也没有开关关仍为旧下标 `0` 的断言；探针确认关为 `0`。

5. **军师打开第四刀后的吃法下标没有单测**  
   文件：`ai-advisor.ts` 约 1211–1217、1333 行已把三字段传入 `bestChiIndex`。军师档案默认开关为 0，也没有参数覆盖入口。`AIPlayer.decideCall` 用例锁了同类接线。

6. **吃牌听期望未传入弃张危险度扣分**  
   文件：`call-evaluator.ts` 约 120–128、343–352 行调用 `countWaitEaseForHand` 时省略最后的 `discardDanger`。出牌路径会把听期望减去 `0.3 * 危险度`（`discard-ranker.ts` 约 297–298 行）。规格要求同一套 `countWaitEaseForHand`，计划未要求传入危险度。同弃一张时排序不受影响；若两种吃法吃后要打危险度不同的张，吃牌尺与出牌尺会差一小截。默认关闭时无影响。

7. **注释过时**  
   `discard-ranker.ts` 约 25 行仍写 `tilesLeft` 仅防守模型启用；第三刀折算也会读余牌。`call-evaluator.ts` 约 271 行 `bestChiIndex` 仍写同向听有效牌最多 / 权威番分期望；开关开且吃后听牌时组合分已改听期望。

8. **`waitEaseClose` 的 `scale === 0` 分支不可达**  
   文件：`discard-ranker.ts` 约 413–417 行。双方为 0 时绝对差已 `<= 1` 并返回。多余守卫，行为正确。

9. **第二刀打开后打分变重**  
   每种 1 向听弃张要对有效牌再枚举听牌打法并调用带权威计分的 `countWaitEaseForHand`。默认关闭，大厅默认路径不受影响。打开后思考时间会上升，计划未要求做缓存。

## Deferred minors triage

| 账本行 | 裁定 | 理由 |
|---|---|---|
| Task 1: 鸣牌 callOptions 是字段白名单，任务 5 必须显式传入 chiTenpaiWaitEase | stay-deferred | 任务 5 已在 `AIPlayer.decideCall` 与军师两处传入三字段；`decideCall` 开开关用例锁了接线。合并前无需再改。 |
| Task 2: 中盘弃和测试未带 oppDanger 早退路径 | stay-deferred | 测试仍锁住 `!midGameFold` 守卫。真实弃和带 `oppDanger` 时函数开头已早退。不是行为错误。 |
| Task 2: 第一刀未加真实听牌手 pickDiscardIndex 夹具 | stay-deferred | 计划 Task 2 允许合成候选。比较器关 / 开 / 远分 / 相对差已锁。缺牌局夹具不构成未完成。 |
| Task 2: waitEaseClose 的 scale===0 分支不可达 | stay-deferred | 死代码，接近判定仍正确。 |
| Task 2: 未锁 waitEaseWeight=0 时不插入第一刀 | stay-deferred | 实现要求双方都有 `waitEaseScore` 才插入；默认 `waitEaseWeight = 1`。缺字段时回落现版合理。 |
| Task 3: 第二刀测试未锁 pickDiscardIndex 真实改手（控制器已用夹具复核改手成立） | stay-deferred | 本次探针再次确认开关关打 7万、开关开且好形权重 0 打 5筒。 |
| Task 3: 未锁防守不插入第二刀 | stay-deferred | 实现有 `!defense`。回归锁缺口，当前行为正确。 |
| Task 3: 有效牌差 ≤ 1 的前瞻比较可能不成严格全序 | stay-deferred | 规格把接近钉死为差 ≤ 1。仓库原有容差比较已有同类说明。排序仍确定。 |
| Task 3: waitLookaheadScore !== 232 只能挡住抄好形分 | stay-deferred | 弱锁。内层已改走听期望；探针分数也不是 232。 |
| Task 4: §4.1 合成锁在折算分对调前区分力不足 | stay-deferred | 实现比较未折算听期望。测试挡不住误用折算分，但当前交叉行为正确。建议以后对调数字，不阻塞合并。 |
| Task 4: 测试未按公式核对 waitTurnScore 数值 | stay-deferred | 本次按公式重算，残局夹具数值吻合。 |
| Task 4: 未锁有效听张为 0 时折算分为 0 | stay-deferred | 实现有短路。回归锁缺口。 |
| Task 4: DiscardRankContext.tilesLeft 注释仍写仅防守模型启用 | stay-deferred | 注释过时，缺省仍按 50，行为正确。 |
| Task 5: 7万绝张夹具锁不住开关开改手 | stay-deferred | 无绝张同手与 `decideCall` 已锁改手到下标 2。 |
| Task 5: 吃后只有一张能听，锁不住吃后选打 | stay-deferred | 实现已在开关开且向听 0 时按听期望选残手。夹具区分力不足，不是当前选错。 |
| Task 5: 无绝张夹具未锁开关关仍为旧下标 | stay-deferred | 默认开关为 0；7 万绝张关路径已锁。探针确认无绝张关为下标 0。 |
| Task 5: 军师打开开关后的吃法下标无单测 | stay-deferred | 军师已把开关传入同一 `bestChiIndex`；`decideCall` 锁了生产接线。 |
| Task 5: 鸣牌 seen 仍含吃张 | stay-deferred | 沿用鸣牌原有已见口径；吃张本应计为已见。默认关闭不影响现版。 |
| Task 5: bestChiIndex 注释仍写旧番分期望 | stay-deferred | 注释过时，分支由开关决定。 |

以上账本 `minor (deferred)` 行均判为 **stay-deferred**，没有必须在合并前修的项。

## Assessment

**Ready to merge?** Yes

**Reasoning:** 四刀都按规格做成默认关闭的独立开关；关时出牌 / 吃牌与现版一致，开时只启用该刀。交叉约束成立：第一刀接近仍比未折算听期望，第二刀在 `shapeLookahead = 0` 时能改手，第四刀经白名单传入后 `decideCall` 能改吃。剩余问题是测试区分力、过时注释和吃牌未扣弃张危险度，都不改变默认大厅行为，也不构成当前功能错误。本仓默认不提交；若稍后入库，把本审查稿与计划 / 规格一并纳入即可。
