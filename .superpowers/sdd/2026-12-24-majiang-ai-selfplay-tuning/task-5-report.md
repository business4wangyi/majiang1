# Task 5 报告：统计口径、晋级判定、挑战者生成

**Status:** DONE
**Commit:** `cfede7a feat(majiang): 新增按种子算置信区间、两段式晋级判定与挑战者生成`（已推送 origin/develop）

## 实现内容
- `scripts/training/majiang/selfplay/stats.ts`：`WinRate`、`challengerWinRate`（以种子为簇的比率簇稳健标准误，流局/出错局不计入有胜负局）、`Verdict`、`judge`（两段式：下界 >25% 晋级候选；非最终阶段上界 ≥25% 需补测；否则淘汰）、`passesGate`（对旧版 AI 胜率不得低于第 0 代 2 个百分点以上）。
- `scripts/training/majiang/selfplay/mutate.ts`：`mutate`（随机 1~2 个参数各走一步，越界反向）、`paramsKey`。
- `tests/majiang/selfplay-tuning.test.ts`：追加 brief 中的 import 与 4 个测试（未重复导入 `expect`/`mulberry32`）。

代码内容与 brief 逐字一致（stats.ts / mutate.ts 通过 shell heredoc 创建）。

## TDD 证据
- RED：`node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/selfplay-tuning.test.ts')); m.run(f=>process.exitCode=f?1:0)"`
  ```
  error TS2307: Cannot find module '../../scripts/training/majiang/selfplay/stats'
  error TS2307: Cannot find module '../../scripts/training/majiang/selfplay/mutate'
  ```
  符合预期：模块尚未创建。
- GREEN：同一命令 → `7 passing (51ms)`。

## 单元层
`npm run test:unit` → 3492 passing，0 failing。

## 改动文件
- scripts/training/majiang/selfplay/stats.ts（新建）
- scripts/training/majiang/selfplay/mutate.ts（新建）
- tests/majiang/selfplay-tuning.test.ts（追加）

## 自审
- 测试样例手算：簇残差 (2−1)²+(0−1)²=2，se=√(2·2)/8=0.25，与断言一致。
- `mutate` 越界反向依赖“每个参数范围至少两格”；边界测试（ukeireTolerance/dangerSuit/defenseTilesLeftMax 取边界值）500 次通过。
- 只暂存了 3 个指定文件，工作区其他未提交改动未纳入。

## 顾虑
无。
