# Task 9 Report: 评测允许挑战者为 `p1_mc`

## Status

DONE

## What I implemented

评测 harness 允许 1 家 `p1_mc` 挑战者对 3 家上一代 `p1`。旧命令不带 `--challenger` 时仍是默认参数 `p1`。未改 `DEFAULT_AI_PROFILE`，未改 `DEFAULT_P1_MC_CONFIG`（`worlds` 仍是 2），未跑 1 万局。

锁定接口：

- `PlayerSpec` 增加 `{ strategy: 'p1_mc' }`
- `applySpec`：`p1_mc` 时 `setDiscardStrategy('p1_mc')` + `setP1Params(DEFAULT_P1_PARAMS)`
- 对手默认仍是 `{ strategy: 'p1', params: DEFAULT_P1_PARAMS }`
- `eval-comprehensive.ts` 增加 `--challenger p1|p1_mc`，默认 `p1`
- `--challenger p1_mc` 时挑战者 spec 为 `{ strategy: 'p1_mc' }`，不走 `--params` 网格

用法注释补了一行 brief 冒烟命令。

## Tests and results

旧挑战者口径（只跑，未改测试文件）：

```bash
npx mocha -r ts-node/register --timeout 30000 tests/majiang/selfplay-tuning.test.ts
```

结果：`12 passing (75ms)`，exit 0。

旧命令仍能跑：

```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/eval-comprehensive.ts --from 1 --to 1 --opponent p1 --workers 1
```

结果摘录：

```
| no-ghost | 无鬼局 | 4局/1种 | +0.000 (+0.000 ~ +0.000) | 25.00% (25.00% ~ 25.00%) | 25.00% | 0.00% (占胡0.00%) | 25.00% | 0.00% | 32.00 | 32.00 | 1.0s |
判定: netScore=no-change, decidedWinRate=no-change, softFails=0
```

挑战者仍是默认参数 `p1`（对上一代 `p1` 打出镜像无变化），`softFails=0`，进程不崩。

`p1_mc` 冒烟（2 个种子，8 局，`worlds` 默认 2）：

```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/eval-comprehensive.ts --from 1 --to 2 --opponent p1 --challenger p1_mc --workers 1
```

结果摘录：

```
| no-ghost | 无鬼局 | 8局/2种 | -0.500 (-0.500 ~ -0.500) | 0.00% (0.00% ~ 0.00%) | 0.00% | 0.00% (占胡0.00%) | 12.50% | 0.00% | 0.00 | 2.00 | 58.0s |
判定: netScore=reject, decidedWinRate=reject, softFails=0
real 58.48
```

打完 8 局，`softFails=0`，进程不崩，耗时 58.0s。本任务只验证接线，不把 2 个种子的胜负当棋力结论。

## TDD Evidence

brief 写明 `tests/majiang/selfplay-tuning.test.ts` 只跑、确认旧挑战者口径不被破坏，未新增测试文件。接线用上述冒烟与旧命令验收。

## Files changed

- `scripts/training/majiang/selfplay/harness.ts` — `PlayerSpec` 与 `applySpec` 支持 `p1_mc`
- `scripts/training/majiang/selfplay/eval-comprehensive.ts` — `--challenger p1|p1_mc`
- `.superpowers/sdd/2026-12-28-majiang-p1-mc-search/task-9-report.md` — 本报告

未改 `selfplay-tuning.test.ts`、`DEFAULT_AI_PROFILE`、`DEFAULT_P1_MC_CONFIG`。

## Self-review

- 完整性：锁定类型、applySpec、命令行、默认对手、旧命令兼容均已落地。
- 默认不动：不传 `--challenger` 仍是 `p1` 参数网格。
- YAGNI：未改调参循环 `selfplay-loop.ts`，未跑 1 万局。

## Concerns

1. **冒烟 8 局挑战者 0 胜**：只说明接线打完，不能当棋力结论；正式评测在后续任务。
2. **brief 未要求非法 `--challenger` 行为**：当前非法值会抛错退出，避免默默当成 `p1`。
3. **自动化通过不等于人工验收**：本任务不改 UI。
