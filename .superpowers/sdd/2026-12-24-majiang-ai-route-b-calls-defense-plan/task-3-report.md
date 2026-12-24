# Task 3 报告：第一步回归 + 1000 局闸门

**状态：DONE（闸门通过）**

## Step 1 全量测试
- `npm test`：3606 passing，0 failing（约 8 s）

## Step 2 冒烟 20 局
- 命令：`time npx ts-node scripts/training/majiang/battle-p1-vs-legacy-1000.ts 20 /tmp/battle-route-b-calls-smoke-20.json`
- 结果：ok，roundsCompleted 20，failed 0；ms=20564（墙钟 22.4 s），约 1.03 s/局
- 路线 A 对比：shanten-fix 1000 局 ms=1105468，约 1.11 s/局 → 未变慢（< 2 倍），无需排查 `bestAfterDiscard`
- 冒烟胜率（仅参考）：P1 11 / legacy 8 / 流局 1，57.89%

## Step 3 正式 1000 局
- 命令：`npx ts-node scripts/training/majiang/battle-p1-vs-legacy-1000.ts 1000 models/majiang/battle-p1-vs-legacy-1000-route-b-calls.json`
- 结果：ok，roundsCompleted 1000，failed 0，ms=1005224（约 16.8 min，1.01 s/局）
- matchup：p1Wins 443，legacyWins 554，draws 3，decided 997
- **R1 = p1WinRateAmongDecidedPct = 44.43%**（路线 A 基线 38.45%，+5.98 个百分点）

## Step 4 闸门
- R1 44.43 ≥ 36.95 → **通过**
- 第二步闸门 = R1 − 1.5 = 42.93（且合计 ≥ 40）

## Step 5 规格
- 已在 `docs/superpowers/specs/2026-12-24-majiang-ai-route-b-calls-defense-design.md` 末尾追加「## 6. 结果」表（路线 A 基线行 + 第一步行，通过）

## Step 6 提交
- commit `15a15d4` docs(majiang): 记录路线 B 第一步（吃碰杠决策）1000 局胜率，已 push 到 origin/feature/majiang-shanten-fix
- 入库文件：规格文件、`models/majiang/battle-p1-vs-legacy-1000-route-b-calls.json`
- 未入库：`.progress.log`（路线 A 的 progress.log 也未被 git 跟踪）、未跟踪的 plan 文件、`.superpowers/`

## 备注
- 评测脚本 JSON 的 `outPath` 字段固定显示默认路径 `models/majiang/battle-p1-vs-legacy-1000.json`（路线 A 产物同样如此），属脚本既有行为，未改；实际文件写入指定路径无误。
- 未改脚本、未调参。
