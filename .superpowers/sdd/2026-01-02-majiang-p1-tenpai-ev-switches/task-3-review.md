# Task 3 Review: 第二刀 1 向听看将来听口质量

审查范围：Task 3 简报、规格 4.2、控制器打分字段裁定、以及 `review-task-3.diff` 中「Diff vs Task 2 snapshot」。只读审查，未改实现、未重跑全量单测、未重跑 git。

### Spec Compliance

- ✅
- ⚠️ Cannot verify from diff
  - 报告中的 RED/GREEN 全量 `npm run test:unit` 计数（按门禁约定不重跑套件；对照打分与比较器逻辑后无具体怀疑，未另跑焦点测试）
  - 开关打开后，现成 1 向听夹具（打 7万 / 打 5筒）经 `pickDiscardIndex` 是否真的改手（实现者自报前瞻分约 `300.28` 对 `306.24`；本刀测试只锁合成比较器与打分字段有无）
  - 审查包列出的「相对 HEAD 的额外 src/test 差异」：包内 Task 3 正文只有 `discard-ranker.ts` 与测试增量；未重跑 git，无法从本包核对那些额外文件是否在 Task 3 窗口内被改动

规格与简报对照（本刀）：

| 要求 | 结论 |
|---|---|
| `oneShantenWaitLookahead` 默认 `0`，范围 `{ min: 0, max: 1, step: 1 }`，大厅仍 `p1_enhanced` + `DEFAULT_P1_PARAMS` | 本刀 Diff 未改默认与大厅；默认文件仍为 `oneShantenWaitLookahead: 0` |
| 开关关：出牌与现版一致；开关开：只启用该刀 | 打分与比较都看该开关；未做第三/四刀；未把 `shapeLookahead` 设为 1 |
| 仅开关打开且打出后为 1 向听时计算 `waitLookaheadScore` | `oneShantenWaitLookahead > 0 && shantenAfter === 1` |
| 对每种有效牌，摸进后选听期望最高的听牌打法，按剩余张数加权 | 循环对齐 `shapeScoreForHand`；残手用 `countWaitEaseForHand(..., 0, ...)` 取最大 |
| 口径是将来听口质量，不是 `shapeLookahead` 的听牌张数 | 内层不用 `countUkeireForHand`；测试锁打 7万 的分不是好形张数 `232` |
| 「接近」：有效牌张数相差 `≤ 1` | `Math.abs(a.ukeire - b.ukeire) <= 1` |
| 同向听且接近时先比前瞻分，更高者优先；差得远仍先比有效牌 | 插入在第一刀之后、`attackUkeire` 之前；`\|Δukeire\| > 1` 不插入 |
| 非防守才插入 | `!defense` |
| 控制器：合成比较之外，必须断言 `scoreDiscardCandidates`：关则字段缺席；开且 `shapeLookahead` 为 0、打出后 1 向听则字段有值 | 两条均有 |
| 不改 `src/majiang/core/`；不跑 1 万局；不优化蒙特卡洛；不做弃和与 `waitEaseWeight = 2`；不重开 `shapeLookahead` | Diff 未触及这些范围；`shapeLookahead` 默认仍为 `0` |
| 不回退第一刀 `tenpaiNearSafe` | 第一刀插入块仍在第二刀之前；向听 0 与 1 互斥 |
| 计划改动文件 | 只动 `discard-ranker.ts` 与 `tests/majiang/p1-tenpai-ev-switches.test.ts` |
| 未提交 | 审查包写明无 commits |

打分与排序（当前工作区）：

```mermaid
flowchart TD
  S["打出后算分"] --> T{"开关开且打出后1向听"}
  T -->|"否"| U["不写前瞻分"]
  T -->|"是"| V["每种有效牌摸进后取最大听期望再按剩余张数加权"]
  A["同向听"] --> B{"非防守且开关开且双方1向听"}
  B -->|"否"| E["现版进攻分或防守折算"]
  B -->|"是"| C{"有效牌差不超过1且双方有前瞻分且不等"}
  C -->|"否"| E
  C -->|"是"| D["前瞻分更高者优先"]
  E --> F["容差内再比危险度等后续键"]
```

开关打开后，真实对局走 `AIPlayer` / 军师传入的整份 `p1Params` → `scoreDiscardCandidates` → `compareDiscardCandidates`，本刀会生效。测试仍在 `tests/majiang/p1-tenpai-ev-switches.test.ts`，会被 `npm run test:unit` 收录。

### Strengths

- 打分与比较都独立于 `shapeLookahead`。测试显式把好形权重留在 `0`，满足计划 Review Focus「第二刀不得依赖把 `shapeLookahead` 设为 1」。
- `waitLookaheadScoreForHand` 对齐已有好形循环，但听牌残手改走 `countWaitEaseForHand`，并传入副露与弃牌可见计数；`waitEaseWeight = 0` 时仍准备 `discardSeen`，避免听期望缺牌河。
- 「接近」按原始有效牌张数，不用 `attackUkeire`。自审补了差 1 张仍比前瞻分、差得远仍比有效牌。
- 控制器要求的关/开打分断言已落地；开关开时还锁了非 1 向听候选没有该字段。
- 第一刀块原样保留。缺前瞻分或两分相等时不截断，回落现版键。
- 改动面小：只动打分、排序与本文件测试。默认开关仍是 `0`。

### Issues

#### Critical

无。

#### Important

无。

#### Minor

1. **缺少真实 1 向听手牌走 `pickDiscardIndex` 的开关开改手锁**  
   - 文件：`tests/majiang/p1-tenpai-ev-switches.test.ts` 约 102–182 行  
   - 计划 Task 3 允许合成候选；控制器只加了打分字段有无。规格第 5 节写「开关开，出现该刀约定改手」。现成好形夹具里打 7万 / 打 5筒 都是 1 向听、有效牌都是 26，实现者自报开关开后前瞻分会改打 5筒，但测试没锁。  
   - 影响：比较器与打分入口已锁，不等于已经用牌局夹具证明选张。不构成本任务未完成。

2. **未锁防守排序不插入第二刀**  
   - 实现：`discard-ranker.ts` 约 435–445 行有 `!defense`  
   - 计划 Step 3 写明非防守。报告已写明未锁。若误删该守卫，现有第二刀测试不会失败。  
   - 影响：回归锁缺口，当前实现正确。

3. **`|Δ有效牌| ≤ 1` 使三候选排序可能不成严格全序**  
   - 例：有效牌 10/11/12，前瞻分反向递减。相邻对由前瞻分决定，两端对由有效牌决定，可能成环。仓库原有容差比较已有同类 `ponytail` 说明。规格把接近钉死为差 `≤ 1`，实现按规格做。  
   - 影响：排序仍确定，但结果依赖输入顺序。不是本刀做错。

4. **`waitLookaheadScore !== 232` 是弱锁**  
   - 文件：测试约 179 行。`232` 是同夹具打 7万 的好形张数。若误用听牌张数，分数仍可能碰巧不是 `232`。控制器只要求字段有值。  
   - 影响：能挡住「原样抄好形分 232」这一条，挡不住所有误用听牌张数的写法。

### Assessment

**Task quality:** Approved

第二刀按规格与简报落地：默认关闭、只在 1 向听计算将来听口、接近时高前瞻分优先、不依赖重开好形开关、第一刀未回退。剩余问题是真实选张与防守守卫的测试缺口，以及接近阈值带来的已知非全序，不阻碍进入第三刀。
