# Task 3 报告：等价、速度、效果门禁与默认值决策

状态：DONE（未晋级，默认值保持 0）

## Step 1 默认等价（800 局逐局胜者）

```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/record-winners.ts 1 200 p1 /tmp/majiang-selfplay/after-shape-800.json 8
cmp /tmp/majiang-selfplay/before-shape-800.json /tmp/majiang-selfplay/after-shape-800.json && echo 逐局一致
```

输出：`写入 800 局，用时 12 秒 → /tmp/majiang-selfplay/after-shape-800.json`，`逐局一致`。判定：通过。

## Step 2 临时评测脚本

按 brief 原文写入 `/tmp/majiang-shape/eval-shape.ts`（不入库）。

## Step 3 速度门禁（种子 1~250，1000 局）

```bash
E="TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-shape/eval-shape.ts"
eval $E 1 250 p1 0
eval $E 1 250 p1 1
```

```json
{"opponent":"p1","shape":"0","seconds":13,"rate":0.25,"lower":0.25,"upper":0.25,"games":1000,"decided":1000,"seeds":250,"softFails":0}
{"opponent":"p1","shape":"1","seconds":16,"rate":0.245,"lower":0.23851605009074694,"upper":0.25148394990925305,"games":1000,"decided":1000,"seeds":250,"softFails":0}
```

13 秒 → 16 秒，1.23 倍 ≤ 2 倍。判定：通过，不加 `ponytail:` 注释。

## Step 4 效果评测（种子 1~2500，各 1 万局，开关 = 1）

```bash
eval $E 1 2500 p1 1
eval $E 1 2500 legacy 1
```

```json
{"opponent":"p1","shape":"1","seconds":106,"rate":0.2506506506506507,"lower":0.24839301552083404,"upper":0.2529082857804673,"games":10000,"decided":9990,"seeds":2500,"softFails":0}
{"opponent":"legacy","shape":"1","seconds":72,"rate":0.4172438020676503,"lower":0.408055634377442,"upper":0.42643196975785863,"games":10000,"decided":9963,"seeds":2500,"softFails":0}
```

- 对 3 个现版 P1：rate 25.07%，lower 24.84%，**不满足** `lower > 0.25`。
- 对 3 个旧版 AI：rate 41.72% ≥ 39.77%，满足回归闸门。

判定：两条须同时满足，**未晋级**。

## Step 5 改默认值

未晋级，跳过（`p1-default-params.ts`、`tests/majiang/p1-params.test.ts` 未改；本步测试未运行，因无代码改动）。

## Step 6 设计文档

`docs/superpowers/specs/2026-12-24-majiang-p1-shape-lookahead-design.md` 末尾追加「## 4. 评测结果（2026-12-25）」表格，结论行「未晋级，默认值保持 0」。

## Step 7 提交

- `d38465f chore(majiang): 记录好形二步进张评测结果（未晋级）`，已 `git push` 到 origin/develop。
- 未暂存 `.superpowers/sdd/.gitignore`；/tmp 下文件未入库。

## 改动文件

- `docs/superpowers/specs/2026-12-24-majiang-p1-shape-lookahead-design.md`（+10 行）

## 备注

- 开关打开后对现版 P1 胜率点估计 25.07%，与 25% 基准基本持平，好形分在当前权重下未带来可测提升；对旧版 AI 41.72% 与先前约 41.77% 持平。
