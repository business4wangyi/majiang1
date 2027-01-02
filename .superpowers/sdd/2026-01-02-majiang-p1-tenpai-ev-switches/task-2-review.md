# Task 2 Review: 第一刀 听牌近分先避炮

审查范围：Task 2 简报、规格 4.1、控制器相对差口径、以及 `review-task-2.diff`（相对 Task 1 结束时工作区）。只读审查，未改实现、未重跑全量单测。

### Spec Compliance

- ✅
- ⚠️ Cannot verify from diff
  - 报告中的 RED/GREEN 全量 `npm run test:unit` 计数（按门禁约定不重跑套件；对照比较器逻辑后无具体怀疑，未另跑焦点测试）
  - 开关全关时，现有听牌夹具 `pickDiscardIndex` 选张是否与现版一致（计划 Review Focus 写明由任务 1、5 覆盖；本任务测试只锁比较器）
  - 审查包列出的「相对 Task 1 结束时的额外 src/test 差异」：包内 Diff 正文只有 `discard-ranker.ts` 与新建测试；未重跑 git，无法从本包核对那些额外文件是否在 Task 2 窗口内被改动

规格与简报对照（本刀）：

| 要求 | 结论 |
|---|---|
| `tenpaiNearSafe` 默认 `0`，大厅仍 `p1_enhanced` + `DEFAULT_P1_PARAMS` | 本刀 Diff 未改默认与大厅；默认文件仍为 `tenpaiNearSafe: 0` |
| 开关关：与现版一致；开关开：只启用该刀 | 插入条件含 `params.tenpaiNearSafe`；未做第二/三/四刀 |
| 双方打出后听牌且听期望接近时先打更安全张 | 同向听之后、进攻分之前；双方 `shantenAfter === 0` 且 `danger` 不同时返回 `a.danger - b.danger` |
| 「接近」：`\|Δ听期望\| ≤ 1` 或相对差 `≤ 10%` | `waitEaseClose`：绝对差或相对差取或 |
| 相对差 `\|Δ\| / max(\|a\|,\|b\|)`，双方为 0 视为接近 | 分母用 `max(abs)`；双方 0 时绝对差已为 0 |
| 「接近」始终比较未折算听期望 | 比较 `waitEaseScore`，不用 `attackUkeire` |
| 硬防守、中盘弃和仍走现有危险度优先，第一刀不插入 | `!defense && !midGameFold`；中盘弃和带 `oppDanger` 时函数开头已早退 |
| 危险度相同再回到现版后续键；听期望差得远仍先比听期望 | 危险相同不返回；不接近则落入原 `attackUkeire` 比较 |
| 只改非防守进攻排序 | `defense === true` 不插入 |
| 不改 `src/majiang/core/`；不跑 1 万局；不优化蒙特卡洛；不做弃和与 `waitEaseWeight = 2`；不重开 `shapeLookahead` | Diff 未触及这些范围；`shapeLookahead` 默认仍为 `0` |
| 计划改动文件 | 实现改 `discard-ranker.ts`，测试新建 `tests/majiang/p1-tenpai-ev-switches.test.ts` |
| 未提交 | 审查包写明无 commits |

插入点与接近判定（当前工作区）：

```mermaid
flowchart TD
  A["同向听"] --> B{"非防守且非中盘弃和且 tenpaiNearSafe 且双方听牌"}
  B -->|"否"| E["现版进攻分或防守折算"]
  B -->|"是"| C{"双方都有 waitEaseScore 且接近且危险度不同"}
  C -->|"否"| E
  C -->|"是"| D["危险度更低者优先"]
  E --> F["容差内再比危险度等后续键"]
```

开关打开后，真实对局走 `AIPlayer` / 军师传入的 `p1Params` → `scoreDiscardCandidates` → `compareDiscardCandidates`，本刀会生效。新测试文件名匹配 `tests/**/*.test.ts`，会被 `npm run test:unit` 收录。

### Strengths

- 插入点与简报 Step 3 一致：同向听之后、现有进攻分之前；危险度相同不截断，回落现版键。
- `waitEaseClose` 同时落实规格「绝对差或相对差」和控制器分母口径；双方为 0 由绝对差覆盖。
- 比较的是 `waitEaseScore`，没有拿 `attackUkeire`（有效牌/好形折算）当接近依据，给后续第三刀留了「未折算」口径。
- 测试超出简报三例：相对差单独成例（`20` 对 `18.5`）、危险相同回落、软防守不插入、中盘弃和标志不插入。断言的是真实比较器符号，不是 mock。
- 开关关用例显式把 `tenpaiNearSafe` 设为 `0`；默认参数仍为 `0`。防守用例把 `defenseDangerWeight` 改成 `1`，避免硬防守本身已按危险度排序而测不到「误插入」。
- 改动面小：只动排序比较与测试，符合本刀 YAGNI。

### Issues

#### Critical

无。

#### Important

无。

#### Minor

1. **中盘弃和锁未走真实早退路径**  
   - 文件：`tests/majiang/p1-tenpai-ev-switches.test.ts` 约 72–78 行；实现：`discard-ranker.ts` 367–372 行  
   - 测试传入 `midGameFold=true` 但不带 `oppDanger`。真实中盘弃和通常带 `oppDanger`，在函数开头就按对手危险度返回，到不了第一刀。当前断言仍能锁住 `!midGameFold` 守卫；若误删该守卫，这条测试会失败。报告已写明此简化。  
   - 影响：回归锁偏合成，不是行为错误。

2. **缺少真实听牌手牌走 `pickDiscardIndex` 的本刀用例**  
   - 计划 Task 2 允许合成 `DiscardCandidateScore`。开关关时现有听牌夹具选张不变，依赖任务 1/5。  
   - 影响：本刀比较器正确，不等于已经用牌局夹具证明选张。不构成本任务未完成。

3. **`waitEaseClose` 的 `scale === 0` 分支不可达**  
   - 文件：`discard-ranker.ts` 348–352 行  
   - 双方为 0 时 `delta <= 1` 已返回。该分支是多余守卫，行为正确。

4. **未锁 `waitEaseWeight = 0`（无 `waitEaseScore`）时不插入**  
   - 实现要求双方都有 `waitEaseScore` 才插入；默认 `waitEaseWeight = 1`，听牌候选会带该字段。缺字段时回落现版合理，但测试没写。

### Assessment

**Task quality:** Approved

第一刀按规格与简报落地：默认关闭、只改非防守进攻排序、接近用未折算 `waitEaseScore`、相对差口径符合控制器、防守与中盘弃和不插入。剩余问题是测试路径简化和不可达守卫，不阻碍进入下一刀。
