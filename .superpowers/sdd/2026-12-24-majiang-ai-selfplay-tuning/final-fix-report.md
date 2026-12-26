# 终审修正报告：麻将 P1 自我对弈调参

- 分支：develop；基线 af84dda → 提交 `55cc12e`（已推送 origin/develop）
- 提交说明：`fix(majiang): 自我对弈循环按终审修正（防守范围放宽、无变化挑战者、留出集写回门槛、环境变量校验）`
- 只暂存了 8 个改动文件（src / tests / scripts/training/majiang/selfplay / spec + plan）；`.superpowers/` 未入暂存。

## 1. 各条修正

| # | 改动 | 文件 |
|---|---|---|
| 1 | `defenseTilesLeftMax` 搜索范围 `{12, 72, 4}`（默认仍是 24）；测试期望同步；挑战者生成测试里的“边界冠军”从 40 改为 72；spec 第 3 节表格 12~72 + 一句实测说明；plan 全局约束同步 | `p1-params.ts`、`p1-params.test.ts`、`selfplay-tuning.test.ts`、spec、plan |
| 2 | `Verdict` 新增 `'no-change'`；`judge` 在两个阶段都先判断（`decided > 0`、区间宽度 < 1e-12、`|rate − 0.25| < 1e-12`）。主循环：判为无变化时不补第二批、不跑闸门、`rejectStreak` 不变；`TrialRecord.noChange`；报告结果列显示「无变化」，表头加「打法无变化的挑战者：N 个」；日志显示「无变化」 | `stats.ts`、`report.ts`、`selfplay-loop.ts` |
| 3 | 新增纯函数 `holdoutPasses(championVsGen0)`（null → false，否则 `lower > 0.25`）。写回条件 = `WRITE_DEFAULTS && changed && holdoutPasses(...)`。`renderReport` 用 `writeReason: string` 替换 `wroteDefaults`，四种文案：冠军即第 0 代 / SELFPLAY_WRITE_DEFAULTS=0 / 是（下限 x% > 25%）/ 否（下限 x% 未高于 25%）。spec 4.1 流程图加留出集判定、4.4 与第 9 节同步 | `stats.ts`、`report.ts`、`selfplay-loop.ts`、spec、plan |
| 4 | `env()` 对非有限数字（含空串）抛 `环境变量 ${k} 须为数字: ${v}`；配置解析挪到 `loadConfig()`，在主流程开头调用，错误走统一 catch。校验：WORKERS/S1/S2/GATE/FINAL/MAX_REJECTS 为 ≥1 整数；MAX_HOURS > 0；S1+S2 < 10000；GATE < 100000；FINAL < 100000；WRITE_DEFAULTS ∈ {0,1} | `selfplay-loop.ts` |
| 5 | 第 0 代闸门基线算完立刻 `save()`；`renderReport` 接受 `finalCheck: null`（三行显示「未跑到最终对比」）；`startedAt / generations / trials` 提到模块级，catch 里若已有第 0 代则写 `report.md` + `champions.json`，停止原因 `出错中止：<message>`，写回原因「否（出错中止）」，不碰默认参数文件；写报告本身失败只记日志。`log()` 在输出目录不存在时只写 stderr（配置错误时不会创建目录） | `report.ts`、`selfplay-loop.ts` |

## 2. TDD 证据

先写测试，再改实现。RED（transpile-only 跑，以看到行为失败而不只是编译错误）：

```
  7 passing
  3 failing
  1) selfplay · 统计口径   AssertionError: expected 'need-more' to equal 'no-change'
  2) selfplay · 统计口径   TypeError: (0 , stats_1.holdoutPasses) is not a function
  3) selfplay · 挑战者生成 AssertionError: expected 72 to be within 12..40
```

`p1-params.test.ts` RED：搜索范围断言 `max: 40` vs 期望 `72`。

新增用例：
- `judge` 无变化：第一批、最终批都返回 `'no-change'`；`decided = 0` 不算无变化；宽区间 25% 仍是 `need-more`。
- `holdoutPasses`：null → false；下限 0.25 → false；下限 0.2501 → true。

## 3. 测试结果（GREEN）

- `tests/majiang/selfplay-tuning.test.ts`：10 passing
- `tests/majiang/p1-params.test.ts`：5 passing
- `npm run test:unit`：3495 passing，退出码 0
- `tsc --strict` 单独编译 `selfplay-loop.ts`：无错误

## 4. 冒烟

命令按任务要求（4/4/4/4 种子、MAX_REJECTS=3、MAX_HOURS=0.05、WRITE_DEFAULTS=0、输出 /tmp/majiang-selfplay/smoke2），退出码 0。日志节选：

```
挑战者 1 [20,2,2,1,3,0] 对冠军 25.00% (25.00~25.00) 闸门 - → 无变化
挑战者 4 [24,2,3,2,2,0] 对冠军 25.00% (8.96~41.04) 闸门 - → 落选
...
挑战者 18 [24,1,2,2,2,0] 对冠军 12.50% (3.24~21.76) 闸门 - → 落选
停止：连续 3 个挑战者落选；跑最终对比
完成：最终冠军 24,2,2,1,2,0，写回默认参数：否（冠军即第 0 代）
```

report.md 开头：

```
- 停止原因：连续 3 个挑战者落选
- 评测挑战者：18 个；晋级：0 次
- 打法无变化的挑战者：15 个
- 已写回游戏默认参数：否（冠军即第 0 代）
```

（18 个挑战者里 15 个无变化，3 个落选；无变化的没有计入连续落选，所以跑到第 3 个真正落选才停。）

环境变量错误（`SELFPLAY_STAGE1_SEEDS=abc`，OUT_DIR=/tmp/majiang-selfplay/bad）：退出码 1，且没有创建输出目录：

```
出错 Error: 环境变量 SELFPLAY_STAGE1_SEEDS 须为数字: abc
exit=1
ls: /tmp/majiang-selfplay/bad: No such file or directory
```

另测：`SELFPLAY_WRITE_DEFAULTS=2` → `须为 0 或 1: 2`；`SELFPLAY_STAGE2_SEEDS=9999` → `第一批 + 第二批种子数须小于 10000…: 10249`。

出错中止的报告渲染（`finalCheck: null`）用一次性脚本核对过：三行都显示「未跑到最终对比」，写回原因「否（出错中止）」。

`git diff --exit-code src/majiang/strategy/heuristics/p1-default-params.ts`：无差异。没有在 models/ 下创建任何东西。

## 5. 顾虑

1. **小样本时“无变化”可能误判**：判定要求每个种子上挑战者都恰好赢 1/4 的有胜负局。正式跑 250 个种子时纯属巧合的概率极低，但种子很少时（如冒烟的 4 个）打法不同的挑战者也可能被判为无变化。
2. **无变化不计入连续落选**：如果冠军附近大部分参数都不影响打法，循环会一直跑到“一步之内全部评测完”或时间上限才停（每个无变化挑战者只花第一批的时间）。这是预期行为，提一下。
3. **两条路径只做了渲染层核对，没有端到端跑过**：出错中止写报告、留出集门槛的“是 / 否（下限…）”两种文案（冒烟里冠军就是第 0 代，只出现了「冠军即第 0 代」）。`holdoutPasses` 有单元测试。
4. spec 第 1 节和第 6 节还有“最终冠军写入默认参数”的概括性说法，没有逐句改，以 4.4 节为准。
5. 自动化通过 ≠ 人工验收通过。
