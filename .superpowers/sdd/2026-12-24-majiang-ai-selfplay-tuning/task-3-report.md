# Task 3 报告：8 进程并行评测 + 逐局胜者导出 + 改造前基线

状态：DONE

## 实现
按 brief 原样（通过 shell heredoc）新建 3 个文件，内容与 brief 逐字一致（brief 中混入的 `10|`、`20|` 等行号前缀属渲染残留，未写入）：
- `scripts/training/majiang/selfplay/worker.ts`：子进程，`silenceForBatch()` + 独立 harness，收到 `EvalJob` 后逐种子 `playSeed` 并回传结果。
- `scripts/training/majiang/selfplay/evaluate.ts`：`EvalJob`、`seedRange`、`evaluate(job, workers=8)`；用 `fork` + `-r ts-node/register/transpile-only` 启动子进程，种子按下标轮流分片，结果按 `seed`、`challengerSeat` 升序。
- `scripts/training/majiang/selfplay/record-winners.ts`：命令行导出逐局胜者 JSON。

## 命令与输出

### Step 4 复现性 / 并行一致性
（第一次尝试用 zsh 循环拼参数，因 zsh 不做单词拆分导致文件名错写为 `w1 1.json`，cmp 找不到文件；删除后按 brief 原命令逐条重跑，以下为重跑结果。）
```
R=scripts/training/majiang/selfplay/record-winners.ts
time npx ts-node --transpile-only $R 1 40 legacy /tmp/majiang-selfplay/w1.json 1
写入 160 局，用时 5 秒 → /tmp/majiang-selfplay/w1.json      (5.113s total, 104% cpu)
time npx ts-node --transpile-only $R 1 40 legacy /tmp/majiang-selfplay/w8a.json 8
写入 160 局，用时 4 秒 → /tmp/majiang-selfplay/w8a.json     (4.215s total, 713% cpu)
time npx ts-node --transpile-only $R 1 40 legacy /tmp/majiang-selfplay/w8b.json 8
写入 160 局，用时 4 秒 → /tmp/majiang-selfplay/w8b.json     (4.192s total, 709% cpu)
cmp w1 w8a && cmp w8a w8b && echo 一致
一致
```
cmp 无差异，无需修改 harness.ts。

### Step 5 基线
```
time npx ts-node --transpile-only scripts/training/majiang/selfplay/record-winners.ts 1 200 p1 /tmp/majiang-selfplay/baseline-4p1.json 8
写入 800 局，用时 9 秒 → /tmp/majiang-selfplay/baseline-4p1.json   (9.349s total, 685% cpu)

ls -l /tmp/majiang-selfplay/
-rw-r--r--  1 felix  wheel  86770 Dec 24 18:52 baseline-4p1.json
-rw-r--r--  1 felix  wheel  17238 Dec 24 18:52 w1.json
-rw-r--r--  1 felix  wheel  17238 Dec 24 18:52 w8a.json
-rw-r--r--  1 felix  wheel  17238 Dec 24 18:52 w8b.json
```
补充统计：w1 160 局 softFail 0、无胜者（流局）1；baseline 800 局 softFail 0、无胜者 0。

### 用时换算
- 160 局：单进程 5.1 秒，8 进程 4.2 秒（规模太小，子进程 ts-node 启动开销约 3 秒占主导）。
- 800 局 8 进程 9.3 秒 → 折合 1000 局约 12 秒（设计估计 2~3 分钟已过时）。

### npm test
`3620 passing (15s)`，退出码 0。

### 提交与推送
- `9bf16ab feat(majiang): 新增 8 进程并行评测与逐局胜者导出`（正文附实测用时）
- 仅暂存上述 3 个文件；`git push` 成功：`d5d3e12..9bf16ab  develop -> develop`。

## 变更文件
- 新增 `scripts/training/majiang/selfplay/worker.ts`
- 新增 `scripts/training/majiang/selfplay/evaluate.ts`
- 新增 `scripts/training/majiang/selfplay/record-winners.ts`

## 自查
- 未改 `src/majiang/core`、`src/majiang/ui`、harness.ts。
- 子进程启动正常（ts-node register 路径可用），未更换启动方式。
- `evaluate` 中若子进程先 `exit(0)` 而未发消息，Promise 会悬挂不结束（brief 原样代码的边界）；当前 `silenceForBatch` 拦截 process.exit，实际未触发。

## 顾虑
- 小批量（如 40 种子）时 8 进程几乎不比单进程快，启动开销占主导；大批量才有明显收益。
- 工作区有一个非本任务的改动 `.superpowers/sdd/.gitignore`，未暂存、未触碰。

---

# 修复第 1 轮（评审意见）

## 改动
1. `evaluate.ts`：子进程 `exit` 处理改为 `child.once('exit', (code, sig) => reject(new Error(\`评测子进程退出 ${code ?? sig}\`)))`。这样被信号杀掉，或者没发消息就以 0 退出，都会 reject。正常结束时先 resolve，之后的 reject 不起作用。`runWorker` 现在把子进程放进 `evaluate` 传入的 `children` 数组；`Promise.all` 一旦 reject，就杀掉所有子进程再重新抛出错误。按要求没有加单任务超时。
2. `evaluate.ts`：开头遇到 `!Number.isInteger(workers) || workers < 1` 就抛出 `进程数须为正整数: ${workers}`。
3. `record-winners.ts`：先把 from/to/workers 转成数字；原有的用法检查扩成一个组合条件（三者都须是整数，from >= 1，to >= from，workers >= 1，再加原来的对手与输出检查），不满足就打印用法并以退出码 2 结束。后面直接使用解析好的数字。

## 命令与输出
```
record-winners 1 8 legacy /tmp/majiang-selfplay/fx1.json 1  → 写入 32 局，用时 2 秒
record-winners 1 8 legacy /tmp/majiang-selfplay/fx8.json 8  → 写入 32 局，用时 3 秒
cmp fx1 fx8 && echo 一致                                    → 一致
record-winners 1 8 legacy bad.json 2.5                       → 打印用法，exit=2
record-winners 9 8 legacy bad.json                           → 打印用法，exit=2
evaluate(..., 0) 直接调用                                    → rejected: 进程数须为正整数: 0
tsc --noEmit 过滤 selfplay                                   → selfplay 下无类型错误
```
额外验证信号退出：跑 1~400 种子、8 进程，5 秒后对一个 worker 执行 `pkill -9`：
```
Error: 评测子进程退出 SIGKILL
    at ChildProcess.<anonymous> (.../selfplay/evaluate.ts:26:46)
exit=1
pgrep worker → no leftover workers（其余子进程都被清理）
```
（第一次做这个验证时没有把后台子 shell 的输出重定向，看不到退出码；第二次改为写入日志文件后得到上面的结果。）
