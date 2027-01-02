# Task 1 Review: 四开关参数默认关闭

审查范围：Task 1（只落参数与单测，不改出牌/吃牌行为）。  
对照：task-1-brief.md、规格绑定值、review-task-1.diff。  
实现者报告仅作待核实声明。

diff 中三处 hunk 完整，未截断函数；为核实命名风险，额外读了当前工作树中的三份 Task 1 文件、大厅预设 `ai-profiles.ts`、鸣牌传参片段，以及 `selfplay-tuning.test.ts` 写回默认文件断言。

---

## Spec Compliance

- ✅ Spec compliant
- ⚠️ Cannot verify from diff:
  - TDD 的 RED/GREEN 跑测数字（`3540 passing / 2 failing` → `3542 passing`）来自实现者报告；本次审查未复跑套件。diff 本身只能证明测试期望已写入四键默认 `0` 与范围 `{ min: 0, max: 1, step: 1 }`。
  - 「本任务未提交」：diff 包写明无 commit；未再跑 git。
  - Review Focus「开关全关时现有听牌夹具选张不得变」：本任务未改 `discard-ranker.ts` / `call-evaluator.ts`，因此现有夹具行为应保持；diff 内没有新的出牌夹具锁。该行为锁按计划由任务 5（及全量既有单测）覆盖，任务 1 的计划步骤本身只要求锁默认值与搜索范围。

### Missing

无。任务 1 要求的三处文件、四键、默认 `0`、范围、测试期望插入位置（`opponentDefenseModel` 之后）均在 diff 中出现。

### Extra

无越界实现。中文注释是文档，不改运行时。未改 `src/majiang/core/`，未接线 `AIPlayer` / 军师 / 出牌 / 吃牌，未把 `shapeLookahead` 当第二刀，未改其它默认数字（`waitEaseWeight: 1`、`opponentDefenseModel: 2`、`shapeLookahead: 0` 仍在）。

### Misunderstood

无。四键是参数脚手架，不是本任务就打开四刀；与「开关开：只启用该刀」留给后续任务一致。

### 全局约束（与本任务相关部分）

| 约束 | 结论 |
|---|---|
| 四开关名、默认全 `0`、范围 `{ min: 0, max: 1, step: 1 }` | diff 满足 |
| 禁止把新开关默认改成 `1` | 默认文件与测试期望均为 `0` |
| 大厅默认仍是 `p1_enhanced` + `DEFAULT_P1_PARAMS` | 本任务 diff 未改大厅/预设文件。聚焦核对：`ai-profiles.ts` 仍 `DEFAULT_AI_PROFILE = 'p1_enhanced'` 且 `p1_enhanced.p1Params: DEFAULT_P1_PARAMS` |
| 不改 core、不跑 1 万局、不优化蒙特卡洛、不做弃和与 `waitEaseWeight = 2` | 本任务 diff 仅 3 文件、24 行新增 |
| 不重新打开 `shapeLookahead` | 默认仍为 `0` |
| 本仓默认不提交 | 实现者报告称未提交；与 brief Step 5 一致 |

---

## Strengths

- 改动面与计划文件表完全对齐：`p1-params.ts`、`p1-default-params.ts`、`tests/majiang/p1-params.test.ts`。
- 测试继续用 `deep.equal` 锁完整默认对象与完整 `P1_PARAM_SPACE`，缺键会失败；其后循环仍检查默认值落在范围内且在步长格点上。
- `P1_PARAM_SPACE: Record<keyof P1Params, ParamRange>` 让类型系统要求四键同时出现在类型与搜索空间，避免只改一半。
- YAGNI：未提前实现四刀打分，后续任务仍可独立开关对照。
- 命名风险「自我对弈写回默认文件是否漏字段」：`selfplay-tuning.test.ts` 仍断言 `renderDefaultParamsFile(DEFAULT_P1_PARAMS)` 与 `p1-default-params.ts` 逐字一致；默认文件已含四键，与报告「selfplay-tuning 未失败」相容。

---

## Issues

### Critical (Must Fix)

无。

### Important (Should Fix)

无。

### Minor (Nice to Have)

1. **鸣牌选项按字段白名单拷贝，后续任务必须显式传入四刀开关。**  
   聚焦核对：风险是「加了 `P1Params` 新键但吃牌路径读不到」。当前 `AIPlayer.decideCall` 与军师两处 `callOptions` 只转发 `callQualityGate`、`opponentDefenseModel`，没有 `...this.p1Params`。任务 1 按计划不应接线；任务 5 必须把 `chiTenpaiWaitEase`（以及后续若有的鸣牌相关开关）写进这些白名单，否则默认 `0` 碰巧安全，但打开开关会静默无效。这不是本任务缺陷。

2. **Review Focus 的「关开关夹具不变」未在本任务新增锁。**  
   计划把行为锁放在后续任务；现有 `p1-params.test.ts` 里读参数的出牌用例会继续用 `DEFAULT_P1_PARAMS` 展开。覆盖可以更宽，但不阻塞本任务验收。

---

## Assessment

**Task quality:** Approved

**Reasoning:** Task 1 是参数落地任务。diff 把四个 `0/1` 开关挂上 `P1Params` / `P1_PARAM_SPACE` / `DEFAULT_P1_PARAMS`，默认全关，测试锁死默认值与搜索范围，且未改出牌、吃牌、core 或大厅预设。未发现缺项、越界或与规格绑定值不符。后续任务需在白名单传参处接上新开关，那是计划中任务 2–5 的工作。
