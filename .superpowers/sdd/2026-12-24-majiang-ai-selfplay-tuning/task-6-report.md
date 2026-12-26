# Task 6 报告：自我对弈主循环 + 报告 + 写回默认参数

**Status:** DONE_WITH_CONCERNS
**Commit:** `af84dda feat(majiang): 新增自我对弈调参主循环、报告与默认参数写回`（已推送 develop，cfede7a..af84dda）

## 实现内容
- `scripts/training/majiang/selfplay/report.ts`：按 brief 逐字实现 `renderDefaultParamsFile`、`renderReport` 及 `TrialRecord` / `Generation` / `FinalCheck`。
- `scripts/training/majiang/selfplay/selfplay-loop.ts`：按 brief 逐字实现，唯一偏差为控制方决定 1——新增 `play(job)` 软失败护栏（出错局 > 5% 直接抛错），循环中所有评测（`rate()`、第一段、第二段）均改走 `play`，不直接调用 `evaluate`。导入 `EvalJob`（./evaluate）与 `GameOutcome` 类型（./harness）。
- `tests/majiang/selfplay-tuning.test.ts`：顶部新增 fs / path / renderDefaultParamsFile 导入（原文件无 fs/path，无重复），末尾追加「写回默认参数」逐字一致测试。

## TDD 证据
- RED：`tests/majiang/selfplay-tuning.test.ts(4,41): error TS2307: Cannot find module '../../scripts/training/majiang/selfplay/report'`
- GREEN：`selfplay · 写回默认参数 ✔ 按当前默认值生成的文件与 p1-default-params.ts 逐字一致` — `8 passing (52ms)`

## 单元层
`npm run test:unit` → `3493 passing (1s)`，无失败。

## 类型检查
tsconfig 的 include 仅为 `src/**/*`，故改用：
`npx tsc --noEmit --esModuleInterop --skipLibCheck --target es2020 --module commonjs scripts/training/majiang/selfplay/selfplay-loop.ts` → 无输出，exit 0。

## 冒烟运行（brief Step 6 原样执行，总耗时约 13 s）
stderr 全部日志：
```
2026-12-24T11:06:08.482Z 开始：第 0 代 24,2,2,1,2,0，先跑闸门基线
2026-12-24T11:06:13.040Z 挑战者 1 [20,2,2,1,3,0] 对冠军 25.00% (25.00~25.00) 闸门 - → 落选
2026-12-24T11:06:16.246Z 挑战者 2 [28,2,2,1,2,0] 对冠军 25.00% (25.00~25.00) 闸门 - → 落选
2026-12-24T11:06:19.471Z 挑战者 3 [24,2,3,1,2,0] 对冠军 25.00% (25.00~25.00) 闸门 - → 落选
2026-12-24T11:06:19.472Z 停止：连续 3 个挑战者落选；跑最终对比
2026-12-24T11:06:21.028Z 完成：最终冠军 24,2,2,1,2,0，写回默认参数=false
```
`/tmp/majiang-selfplay/smoke/report.md` 前 30 行：
```
# 麻将 P1 自我对弈调参报告

- 开始：2026-12-24T11:06:08.481Z
- 结束：2026-12-24T11:06:21.028Z
- 停止原因：连续 3 个挑战者落选
- 评测挑战者：3 个；晋级：0 次
- 已写回游戏默认参数：否

## 最终对比（同一组新种子）

| 对局 | 胜局占比（95% 置信区间） |
|---|---|
| 最终冠军 对 3 个旧版 AI | 31.25%（7.79% ~ 54.71%，16 局 / 4 种子） |
| 第 0 代 对 3 个旧版 AI | 31.25%（7.79% ~ 54.71%，16 局 / 4 种子） |
| 最终冠军 对 3 个第 0 代 | 冠军即第 0 代，未比 |

## 每代冠军

| 代 | 来自挑战者 | 参数 | 闸门：对 3 个旧版 AI |
|---|---|---|---|
| 0 | — | defenseTilesLeftMax=24 ... ukeireTolerance=0 | 25.00%（5.00% ~ 45.00%，16 局 / 4 种子） |

## 全部挑战者

| 序号 | 参数 | 对 3 个冠军 | 闸门 | 结果 |
|---|---|---|---|---|
| 1 | defenseTilesLeftMax=20 ... dangerSuit=3 ... | 25.00%（25.00% ~ 25.00%，32 局 / 8 种子） | — | 落选 |
| 2 | defenseTilesLeftMax=28 ... | 25.00%（25.00% ~ 25.00%，32 局 / 8 种子） | — | 落选 |
| 3 | ... defenseOwnShantenMin=3 ... | 25.00%（25.00% ~ 25.00%，32 局 / 8 种子） | — | 落选 |
```
- `champions.json` 存在（2553 B），另有 `selfplay.log`（554 B）。
- `git diff --exit-code src/majiang/strategy/heuristics/p1-default-params.ts` → 打印 `默认参数未动`。
- models/ 未动、未删除。

## 改动文件
- 新增 `scripts/training/majiang/selfplay/report.ts`
- 新增 `scripts/training/majiang/selfplay/selfplay-loop.ts`
- 修改 `tests/majiang/selfplay-tuning.test.ts`

## 自查
- 与 brief 代码逐字一致，仅加入 `play()` 护栏并替换三处评测调用。
- 未暂存 `.superpowers/` 或 `/tmp` 内容（工作区仅剩无关的 `.superpowers/sdd/.gitignore` 修改，未动）。

## 关注点
1. 三个挑战者对冠军都是恰好 25.00%，置信区间宽度为 0（8 个种子 × 4 座位轮换，每个种子都正好赢 1 局）。这说明在这些种子上挑战者与冠军的出牌可能完全一致——被改动的防守参数（剩余牌数阈值、危险度、向听阈值）在 4 个种子的小样本里很可能从未触发分歧。冒烟规模下属预期，但正式运行前建议抽查：参数变化是否确实改变了决策（例如统计 challenger 与 champion 出牌不同的局数）。若正式规模也普遍出现 25%±0，判定将永远落选，循环会以「连续 20 个落选」空转结束。
2. `npm run test:unit` 是否包含 selfplay-tuning.test.ts 未核实；该文件单独跑 8 passing。
