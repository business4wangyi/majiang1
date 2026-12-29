# Task 11 Report: 小样本冒烟与模拟次数标定

## Status

DONE_WITH_CONCERNS

## What I ran

起点配置：`DEFAULT_P1_MC_CONFIG = { worlds: 2, timeLimitMs: 1500 }`。未改大厅默认、`DEFAULT_AI_PROFILE`、上一代参数、军师理由、core 规则。未跑 Task 12 的 1 万局。

无鬼冒烟：

```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/eval-comprehensive.ts --from 1 --to 5 --opponent p1 --challenger p1_mc --workers 1 --label mc-smoke
```

鬼牌冒烟（顺序执行，同一规模）：

```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/eval-comprehensive.ts --from 1 --to 5 --opponent p1 --challenger p1_mc --workers 1 --label mc-smoke --ghost
```

网页单步：用本地 api 会话量 `p1_mc` 的 `chooseDiscardIndexMc` / `decideCallMc` / `decideRonMc` 墙钟。大厅试打路径会把 3 家电脑都设成搜索档，因此这里也是 3 家搜索。未开浏览器长点、未做视觉金标。

因最终仍保持 `worlds=2`，没有改配置数字，故未重跑第二对冒烟。

## Smoke results

5 种子 × 4 座位 ≈ 20 局。

| 组别 | 样本 | softFails | 脚本耗时 | 约每局 | 墙钟 |
|---|---|---|---|---|---|
| 无鬼 `mc-smoke` | 20局/5种 | 0 | 129.9s | 6.5s | 130.57s |
| 鬼牌 `mc-smoke --ghost` | 20局/5种 | 0 | 260.0s | 13.0s | 260.47s |

无鬼摘录：

```
| mc-smoke | 无鬼局 | 20局/5种 | -3.900 (-6.847 ~ -0.953) | 0.00% (0.00% ~ 0.00%) | 0.00% | 0.00% (占胡0.00%) | 15.00% | 0.00% | 0.00 | 11.33 | 129.9s |
判定: netScore=reject, decidedWinRate=reject, softFails=0
```

鬼牌摘录：

```
| mc-smoke | 鬼牌局 | 20局/5种 | -2.000 (-6.920 ~ +2.920) | 30.00% (20.20% ~ 39.80%) | 30.00% | 20.00% (占胡66.67%) | 5.00% | 0.00% | 8.33 | 2.00 | 260.0s |
判定: netScore=reject, decidedWinRate=reject, softFails=0
```

小样本净得分不作为棋力结论。两次冒烟均一次通过，未遇到 `lastDrawnTile` 空。

## Latency measurements

网页 api 会话（`applyAction` 期间 `AUTO_PLAY_MODE=true`，思考停顿 1–5ms，墙钟几乎等于搜索时间）：

| 样本 | n | 中位 p50 | p90 | max | 超过 2s |
|---|---|---|---|---|---|
| 无鬼全部决策 | 84 | 1702ms | 1995ms | 2322ms | 9 |
| 无鬼出牌 | 63 | 1754ms | 1995ms | 2322ms | 7 |
| 无鬼鸣牌 | 17 | 1367ms | 1790ms | 2175ms | 2 |
| 无鬼点炮 | 4 | 358ms | 374ms | 563ms | 0 |
| 鬼牌全部决策 | 52 | 1629ms | 1942ms | 2069ms | 5 |
| 鬼牌出牌 | 40 | 1676ms | 2013ms | 2069ms | 5 |

无鬼两局分别 96.0s / 40.0s；鬼牌一局 81.3s。合计 14/136 ≈ 10% 单步超过 2s，中位落在约 2s 内，没有经常超过约 2s。出牌几乎每步都碰到 1500ms 时限；多出来的时间来自单次模拟不能中途打断。

## Final worlds / timeLimitMs and why

最终写死：`worlds: 2`，`timeLimitMs: 1500`。

- 不降到 `worlds=1`：中位约 1.7s，p90 约 2.0s，没有经常超过约 2s。
- 不升到 3 或 4：中位并不明显快于 0.8s，而且出牌搜索已被时限卡住。
- 未加 `ponytail:` 上限注释：该注释只在降到 1 后仍超时才要求。

数字写进 `p1-mc-config.ts`（补了一行标定注释，数值未改），并在设计文档追加「标定记录」。成功线与验收正文未改。

## Files changed

- `src/majiang/strategy/mc/p1-mc-config.ts` — 标定注释；`worlds`/`timeLimitMs` 保持 2 / 1500
- `docs/superpowers/specs/2026-12-28-majiang-p1-mc-search-design.md` — 只追加「标定记录」
- `.superpowers/sdd/2026-12-28-majiang-p1-mc-search/task-11-brief.md` — 本任务 brief（入库）
- `.superpowers/sdd/2026-12-28-majiang-p1-mc-search/task-11-report.md` — 本报告

未改 `DEFAULT_AI_PROFILE`（仍 `'p1_enhanced'`）、大厅默认、`ai-profiles.ts`。`.superpowers/sdd/.gitignore` 仍是仓库原文，不是 `*`。

## Test commands + output

```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-mc-search.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```

结果：`28 passing (11s)`，exit 0。超时回退用例仍在该文件中并通过，包括「timeLimitMs 为 0 时立刻返回上一代动作」和「单次模拟跑过时限后必须回退」。未改 profiles，故未重跑 `ai-profiles.test.ts`。mocha 内未调用 `silenceForBatch`。未跑全量 `npm test`。

## Self-review

- 简报四步都做了：无鬼冒烟 → 鬼牌冒烟 → 按规则标定 → 重跑 Task 6/7 单测。
- 冒烟命令与 brief 一字不差；`--from 1 --to 5 --workers 1`。
- 标定规则按中位与「是否经常超过约 2s」执行，没有为了好看去升 `worlds`。
- 未改成功线 / 验收文字。
- 未启动 1 万局评测。

## Concerns

1. 出牌搜索几乎总是碰到 1500ms 时限后回退上一代。网页中位仍约 1.7s，但完整 2 个平行世界很少跑完，棋力可能接近上一代。这要等 Task 12 的 1 万局才能判断，本任务不改默认档。
2. 约 10% 单步落在 2.0–2.3s，原因是时限只在整手模拟结束后检查。未因此降 `worlds`，因为中位和「经常超过」门槛都还过得去。
3. 延迟样本来自 api 会话，不是真人浏览器长点；与网页同一条 `applyAction` 搜索路径。
4. 20 局冒烟净得分为负，只说明小样本能打完且软失败为 0，不能当棋力结论。
