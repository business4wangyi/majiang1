# Task 4 Review: 第三刀 听期望按剩余巡数折算

审查范围：Task 4 简报、规格 §4.3 / §4.1、计划 Review Focus「第三刀未传 `tilesLeft` 时按 50 折算，不得抛错」、以及 `review-task-4.diff`（相对 Task 3 结束时工作区）。只读审查，未改实现、未重跑全量单测、未重跑 git。

### Spec Compliance

- ✅
- ⚠️ Cannot verify from diff
  - 报告中的 RED/GREEN 全量 `npm run test:unit` 计数（按门禁约定不重跑套件；对照折算公式与排序逻辑后无具体怀疑，未另跑焦点测试）
  - 审查包列出的「相对 HEAD 的额外 src/test 差异」：包内 Task 4 正文只有 `discard-ranker.ts` 与测试增量；未重跑 git，无法从本包核对那些额外文件是否在 Task 4 窗口内被改动

规格与简报对照（本刀）：

| 要求 | 结论 |
|---|---|
| `waitTurnsScale` 默认 `0`，范围 `{ min: 0, max: 1, step: 1 }`，大厅仍 `p1_enhanced` + `DEFAULT_P1_PARAMS` | 本刀 Diff 未改默认与大厅；默认文件仍为 `waitTurnsScale: 0` |
| 开关关：出牌与现版一致；开关开：只启用该刀 | 仅开关开且打出后听牌且已有未折算听期望时才写 `waitTurnScore`；`attackUkeire` 有该分才用之。未改吃牌、未做第四刀 |
| `turns = max(1, floor(tilesLeft / 4))`，未传 `tilesLeft` 按 50 | 沿用已有 `ctx.tilesLeft ?? 50`；`scaleWaitByTurns` 再取 `max(1, floor(tilesLeft / 4))` |
| `unseen = max(1, Σ max(0, 4 − 已见))`，对全部牌种 | `countUnseenTiles` 遍历 `ALL_KINDS`，已见用现成 `countSeen` |
| `hit = 1 − (1 − min(有效听张, unseen) / unseen) ^ turns` | `Math.pow` 按该式 |
| `waitTurnScore = hit × (听期望 / 有效听张)`；有效听张为 0 时为 0 | 听期望用 `waitEaseScore`，有效听张用打出后 `ukeire`；`liveWait <= 0` 直接返回 0 |
| 排序改用折算分 | 非防守时 `attackUkeire` 优先 `waitTurnScore`，否则回落现版听期望 / 有效牌 |
| 未传 `tilesLeft` 时不抛错，并按 50 折算 | 现版打分本就不依赖必填余牌；测试同时锁不抛错，以及省略余牌与显式 `50` 的折算分相同 |
| 「接近」始终比较未折算听期望，即使第三刀同时打开 | 第一刀仍读 `waitEaseScore`，不用 `waitTurnScore` |
| 不改 `src/majiang/core/`；不跑 1 万局；不优化蒙特卡洛；不做弃和与 `waitEaseWeight = 2`；不重开 `shapeLookahead` | Diff 未触及这些范围；`shapeLookahead` 默认仍为 `0` |
| 不回退第一刀 `tenpaiNearSafe`、第二刀 `oneShantenWaitLookahead` | 两处插入块未改；向听 0 的折算与向听 1 的前瞻互不覆盖 |
| 计划改动文件 | 只动 `discard-ranker.ts` 与 `tests/majiang/p1-tenpai-ev-switches.test.ts` |
| 未提交 | 审查包写明无 commits |

打分与排序（当前工作区）：

```mermaid
flowchart TD
  A["打出后算分"] --> B{"waitTurnsScale 开且打出后听牌且有听期望"}
  B -->|"否"| C["不写折算分 排序走现版"]
  B -->|"是"| D["余牌缺省 50 算巡数 已见算未见牌"]
  D --> E["命中率乘听期望除有效听张 得折算分"]
  E --> F{"非防守进攻排序"}
  F -->|"是"| G["有折算分则用折算分"]
  F -->|"否 防守或中盘弃和"| H["仍用现版有效牌"]
  I["第一刀接近"] --> J["始终比未折算听期望"]
```

开关打开后，真实对局走 `AIPlayer` / 军师传入的整份 `p1Params` → `scoreDiscardCandidates` → `compareDiscardCandidates`，本刀会生效。测试仍在 `tests/majiang/p1-tenpai-ev-switches.test.ts`，会被 `npm run test:unit` 收录。

### Strengths

- 公式与规格 §4.3 逐项对齐：巡数、未见牌、命中率、有效听张为 0 的短路都在打分函数里，没有另造一套口径。
- 未传余牌复用防守同款 `tilesLeft ?? 50`，满足 Review Focus「按 50 折算，不得抛错」；自审后还补了「省略余牌与显式 50 折算分相同」，比只锁不抛错更对准焦点。
- `attackUkeire` 只在折算分存在时改进攻底分；开关关时字段缺席，进攻排序回落未折算听期望。防守与中盘弃和仍走原来的 `ukeire`。
- 合成数字 `12` 对 `8`、有效听张 `12` 对 `4` 在 `tilesLeft: 4` 时 `turns = 1`，折算分与听期望同序。实现者按简报改用真实听牌手，并锁了开关关时残局与早盘选张相同、开关开时允许不同。
- 第一刀、第二刀插入点原样保留。改动面小：只动打分、进攻底分与本文件测试。默认开关仍是 `0`。未做吃牌、未改 core（核心规则层）。

### Issues

#### Critical

无。

#### Important

无。

#### Minor

1. **规格 §4.1 合成锁区分力不足**
   - 文件：`tests/majiang/p1-tenpai-ev-switches.test.ts` 约 273–283 行
   - 夹具：`a` 听期望 `8.2`、危险 `2`、折算分 `0.01`；`b` 听期望 `8.0`、危险 `0`、折算分 `9`。当前实现按未折算听期望判定接近，再选更安全的 `b`，断言 `above(0)`。
   - 若第一刀误用折算分判定接近：`0.01` 与 `9` 不接近，随后 `attackUkeire` 仍因 `b` 的折算分更高而选 `b`，同一断言仍通过。若第一刀被跳过，结果同样是 `b`。
   - 影响：实现本身仍比较 `waitEaseScore`，行为符合 §4.1。这条测试挡不住「接近改比折算分」这一回归。把折算分对调（`a` 高折算、`b` 低折算）即可让误用折算分的实现失败。

2. **未按规格公式核对折算分数值**
   - 文件：同上，开关开用例只断言折算分是数字、省略余牌与 `50` 相同、残局与早盘允许不同选张。
   - 简报未要求在测试里重算公式，实现者刻意不重算。当前 `scaleWaitByTurns` 与规格一致。
   - 影响：若以后把命中率误写成别的单调函数，只要 `tilesLeft: 4` 与 `80` 仍选出不同张，现有锁仍可能通过。

3. **未锁有效听张为 0 时折算分为 0**
   - 实现：`discard-ranker.ts` 约 397–398 行有 `liveWait <= 0` 短路。夹具听牌手有效听张不为 0。报告已写明。
   - 影响：公式分支存在，回归锁缺口。

4. **`DiscardRankContext.tilesLeft` 注释仍写「仅 opponentDefenseModel > 0 启用」**
   - 文件：`discard-ranker.ts` 约 25–26 行
   - 本刀之后，第三刀折算也会读余牌；缺省仍是 50。注释过时，行为正确。

### Assessment

**Task quality:** Approved

第三刀按规格与简报落地：默认关闭、仅听牌候选写折算分、进攻排序改用折算分、未传余牌按 50 且不抛错、第一刀仍比未折算听期望、前两刀未回退。剩余问题是 §4.1 合成锁区分力不足、折算分数值未按公式核对、以及零听张与过时注释，不阻碍进入第四刀。
