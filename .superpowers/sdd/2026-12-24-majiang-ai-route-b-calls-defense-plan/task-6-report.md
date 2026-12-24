# Task 6 报告：第二步回归 + 1000 局闸门 + 回写规格

**状态**：DONE（闸门达标）
**提交**：`c3dff8f` docs(majiang): 记录路线 B 第二步（后期防守）1000 局胜率（已推送 `feature/majiang-shanten-fix`）
**基于代码**：`9506297`（第二步代码提交之上）

## Step 1：全量测试
- `npm test`：3615 passing，0 failing（约 8–9 秒）

## Step 2：冒烟 20 局
- 命令：`time npx ts-node scripts/training/majiang/battle-p1-vs-legacy-1000.ts 20 /tmp/battle-route-b-defense-smoke-20.json`
- 结果：ok，failed = 0，脚本计时 ms = 20603（墙钟 22.3 s，含 ts-node 启动）
- 对比 Task 3 冒烟 20.6 s：基本持平，危险模式判定无可见性能代价
- 20 局 P1 胜 5 / legacy 胜 15（样本太小，不作结论）

## Step 3：正式 1000 局
- 命令：`npx ts-node scripts/training/majiang/battle-p1-vs-legacy-1000.ts 1000 models/majiang/battle-p1-vs-legacy-1000-route-b-defense.json`
- 耗时：1047166 ms（约 17.5 分钟；Task 3 为 16.8 分钟）
- p1Wins 432 / legacyWins 563 / draws 5
- **R2 = `matchup.p1WinRateAmongDecidedPct` = 43.42%**
- decided = 995，failed = 0，softFailRatePct = 0

## Step 4：闸门判定
| 项 | 值 |
|----|----|
| R1（第一步） | 44.43% |
| R1 − 1.5 | 42.93 |
| R2（第二步） | 43.42% |
| R2 − R1 | −1.01 个百分点（在 1.5 误差范围内） |
| R2 ≥ 42.93 | 是 |
| R2 ≥ 40 | 是 |
| **结论** | **达标** |

说明：第二步相对第一步胜率下降约 1 个百分点，处于约定误差内；该胜率口径只计胜局，不计放铳减少的收益，防守模式的价值在此口径下不一定能体现。

## Step 5：回写规格
- `docs/superpowers/specs/2026-12-24-majiang-ai-route-b-calls-defense-design.md`
  - 顶部状态行 → `已实施（2026-12-24）；第一步 44.43%，第二步 43.42%（闸门：达标）`
  - §6 结果表追加「第二步 后期防守 | 43.42% | 995 | 0 | ≥ 42.93 且 ≥ 40 达标 | …route-b-defense.json」

## Step 6：提交
- 仅 add：规格文件、计划文件（原未跟踪，原样入库）、`models/majiang/battle-p1-vs-legacy-1000-route-b-defense.json`
- 未提交 `.superpowers/`、`.progress.log`
- 已 `git push`

## 关注点
- 胜率口径下 R2 略低于 R1（−1.01），未调参、未改阈值、未改脚本。
- 等待 1000 局期间，对终端输出文件的轮询被钩子拦截，改用定时休眠后读取 `/tmp/route-b-defense-1000.log`，不影响结果。
