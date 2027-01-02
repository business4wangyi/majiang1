# SDD ledger — plan: docs/superpowers/plans/2026-01-02-majiang-p1-tenpai-ev-switches.md

Workspace: in-place on develop (HEAD e7dd034)
Started: 2027-01-02
Spec: docs/superpowers/specs/2026-01-02-majiang-p1-tenpai-ev-switches-design.md
Executor: subagent-driven-development

## Setup rulings

- Ruling: 在 develop 就地实现，不建 worktree — 规格写明分支 develop；用户未声明隔离偏好；本仓近期 SDD 惯例就地；worktree 技能要求先征得同意，询问会打断连续执行 — 若错则改动直接落在当前 develop 工作区
- Ruling: 不提交 — 计划 Global Constraints 与本仓 91-commit-policy-override 均默认不主动提交；计划提交步骤明确跳过 — 若错则改动只留工作区，审查包改用工作区快照 diff
- Ruling: 暂存开工前未审查实现 — 工作区已有四刀改动但无本计划 ledger；TDD 要求先测后码，不能把未审查实现当参考留下 — 若错则可用 `git stash pop` 取回 `stash@{0}: pre-sdd-tenpai-ev-switches unreviewed impl`
- Ruling: 恢复已入库 `.superpowers/sdd/.gitignore` — 开工时被改成 `*`，本仓要求 SDD 过程产物可入库 — 若错则过程产物会被忽略、不便入库
- Ruling: 基线 `npm run test:unit` 3542 passing — 干净 HEAD 可开工 — 若错则后续失败难归因
- Ruling: 审查包在无提交时用任务前后工作区快照生成，不跑空的 BASE..HEAD — 本仓不提交 — 若错则审查者看不到 diff

## Pre-flight

| 共享面 | 产出 | 消费 | 发现 |
|---|---|---|---|
| Task 1 → 2/3/4/5 | `P1Params` 四键，默认 0，范围 `{0,1,step:1}` | 各刀读对应开关 | 键名与计划一致则兼容 |
| Task 2 → 3 | 同向听后插入近分先避炮（仅双方听牌） | 第二刀只在双方 1 向听插入 | 向听条件互斥，可并存 |
| Task 2 → 4 | 「接近」比未折算听期望 | 第三刀用 `waitTurnScore` 替换进攻分 | 规格 §4.1：即使第三刀打开，接近仍比未折算听期望。兼容，但任务 4 不得改第一刀比较键 |
| Task 3 → 4 | 1 向听比 `waitLookaheadScore` | 第三刀只在听牌折算 | 向听条件不同，可并存 |
| Task 4 → 5 | 出牌听牌改用折算分 | 第四刀吃牌用 `countWaitEaseForHand` | 规格 §4.4 未要求吃牌走第三刀折算。裁定：第四刀吃牌用未折算听期望 |
| Task 1 自洽 | 测试补四键；代码补类型/范围/默认 | — | 自洽。`ai-profiles` 深比较默认对象，默认文件补齐即可 |
| Task 2 自洽 | 合成候选测比较器 | 实现改 `compareDiscardCandidates` | 自洽。计划未要求锁 `scoreDiscardCandidates` |
| Task 3 自洽 | Step 1 只测合成 `waitLookaheadScore` | Step 3 还要求 `scoreDiscardCandidates` 计算该分 | 测试未锁计算路径。裁定见下 |
| Task 4 自洽 | 允许合成不够时改真实听牌手 | 实现按 §4.3 | 自洽，但合成数字可能不够改序 |
| Task 5 自洽 | 沿用 `p1-params`「多种吃法同降向听」夹具 | 改 `call-evaluator` + 传入开关 | 夹具存在。开关关须与当前 `bestChiIndex` 同下标 |

- Ruling: Task 3 除计划合成比较测试外，必须加 `scoreDiscardCandidates` 断言：开关关不算 `waitLookaheadScore`；开关开且 `shapeLookahead` 为 0、打出后 1 向听时该分有值 — 规格要求打开后才计算，计划 Step 1 未锁计算 — 若错则多一条单测，不影响默认行为
- Ruling: 第一刀相对差用 `|Δ| / max(|a|,|b|)`，双方为 0 视为接近 — 规格只写相对差 ≤ 10% 未给分母 — 若错则接近判定在极小分上偏差
- Ruling: 第四刀吃牌不套第三刀 `waitTurnScore` — 规格 §4.4 写同一套 `countWaitEaseForHand` — 若错则吃牌听期望与残局折算出牌不完全同尺
- Pre-flight: 无互相矛盾的任务文本；上表冲突已裁定。

Task 1: complete (commits e7dd034..e7dd034 working-tree, review clean)
Task 1: ⚠️ resolved — RED/GREEN 证据在 task-1-report.md；HEAD 仍为 e7dd034 未提交；关开关听牌夹具由既有单测与任务 5 覆盖，本任务未改排序
Task 1: minor (deferred): 鸣牌 callOptions 是字段白名单，任务 5 必须显式传入 chiTenpaiWaitEase
Task 1 implementer: 8db957ee-5b33-4a51-b019-75939a08f834
Task 2: complete (commits e7dd034..e7dd034 working-tree, review clean)
Task 2: ⚠️ resolved — RED/GREEN 在 task-2-report.md；默认开关仍 0 且既有单测 3549 通过；Task 2 窗口仅改 discard-ranker 与新测试
Task 2: minor (deferred): 中盘弃和测试未带 oppDanger 早退路径
Task 2: minor (deferred): 第一刀未加真实听牌手 pickDiscardIndex 夹具
Task 2: minor (deferred): waitEaseClose 的 scale===0 分支不可达
Task 2: minor (deferred): 未锁 waitEaseWeight=0 时不插入第一刀
Task 2 implementer: ae3d69a4-a9ae-4603-879d-f9a49e56fad8
Task 3: complete (commits e7dd034..e7dd034 working-tree, review clean)
Task 3: ⚠️ resolved — RED/GREEN 在 task-3-report.md；既有 1 向听夹具开关关打 7万、开关开且 shapeLookahead=0 改打 5筒（同向听、有效牌 26、前瞻分更高）；Task 3 窗口未新增其它 src/test 文件
Task 3: minor (deferred): 第二刀测试未锁 pickDiscardIndex 真实改手（控制器已用夹具复核改手成立）
Task 3: minor (deferred): 未锁防守不插入第二刀
Task 3: minor (deferred): 有效牌差 ≤ 1 的前瞻比较可能不成严格全序
Task 3: minor (deferred): waitLookaheadScore !== 232 只能挡住抄好形分
Task 3 implementer: ee2be130-4aa2-4712-b892-40c04f7982c6
Task 4: complete (commits e7dd034..e7dd034 working-tree, review clean)
Task 4: ⚠️ resolved — RED/GREEN 在 task-4-report.md；Task 4 窗口未新增其它 src/test 文件
Task 4: minor (deferred): §4.1 合成锁在折算分对调前区分力不足
Task 4: minor (deferred): 测试未按公式核对 waitTurnScore 数值
Task 4: minor (deferred): 未锁有效听张为 0 时折算分为 0
Task 4: minor (deferred): DiscardRankContext.tilesLeft 注释仍写仅防守模型启用
Task 4 implementer: 977ab295-bd74-4438-ae8f-2c4e008c3bf9
HEAD moved during Task 5: e7dd034 → 9bafca3 (long-eval monitor docs/scripts; no overlap with plan files)
Task 5 implementer: f63dc67f-13bc-4eac-b749-da4730ea6c7c
Task 5 report: DONE_WITH_CONCERNS — 7万绝张夹具不改手（已另加无绝张改手锁）；军师打开开关未单测；吃后选打未单测；seen 仍含吃张。判定为观察项，进入审查。
Task 5: complete (commits 9bafca3..9bafca3 working-tree, review clean)
Task 5: ⚠️ resolved — RED/GREEN 在 task-5-report.md；未提交；7万绝张 current/off/on 均为下标 2；无绝张同手开关关 0、开关开 2
Task 5: minor (deferred): 7万绝张夹具锁不住开关开改手
Task 5: minor (deferred): 吃后只有一张能听，锁不住吃后选打
Task 5: minor (deferred): 无绝张夹具未锁开关关仍为旧下标
Task 5: minor (deferred): 军师打开开关后的吃法下标无单测
Task 5: minor (deferred): 鸣牌 seen 仍含吃张
Task 5: minor (deferred): bestChiIndex 注释仍写旧番分期望

## Final review

Closing: 四刀落地且默认关闭；未跑 1 万局；未改大厅默认；未继续蒙特卡洛；未写交接文档。
`npm run test:unit` 3567 passing；收尾 `npm test` 见终稿证据。
Final review: Ready to merge Yes. No Critical/Important.
Final: minor (deferred): 吃牌听期望未传入弃张危险度扣分
Final: minor (deferred): 第二刀打开后打分变重，默认关闭
Final: Ruling: 账本全部 minor (deferred) 继续推迟 — 终审均判 stay-deferred，不改默认大厅行为 — 若错则回归锁仍偏弱但不影响关开关
Final: Ruling: 吃牌 countWaitEaseForHand 不传 discardDanger — 规格只要求同一套听期望函数，计划未要求弃张危险度 — 若错则吃牌听期望略高于出牌尺
Final: Ruling: 不删本计划 SDD 工作区 — 改动未提交，git 历史还不能当记录 — 若错则留下过程文件
Final: Ruling: 终审 declined 项均维持计划非目标 — 1 万局、蒙特卡洛、第 5/6 刀、碰杠、大厅 UI、训练脚本、9bafca3 监视提交、未提交文档入库 — 若错则本轮范围需重开

Workspace kept: 修复未提交。
