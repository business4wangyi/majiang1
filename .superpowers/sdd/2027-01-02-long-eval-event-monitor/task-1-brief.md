> **From the plan header.** Its Global Constraints bind this task. The
> rest is context for the whole plan, not work for this task: your
> requirements are the Task 1 section after the line of dashes.

# 长评测事件监控实施计划

**Goal:** 长评测开跑时打印进度文件绝对路径；监视脚本只在结束、中断、卡住、报错、换阶段时叫醒；聊天里不定期报进度。

**Architecture:** 评测继续后台写 stderr / heartbeat / stdout。新增独立 bash 监视脚本，接收输出目录和阶段名，启动时打印绝对路径，轮询事件。每次最多发出一行唤醒信号后退出，由会话决定是否重挂。用假目录自检，不跑真实 1 万局。

**Tech Stack:** bash、系统自带命令、假目录自检脚本。不新增依赖，不改评测程序，不改网页。

**Spec:** `docs/superpowers/specs/2027-01-02-long-eval-event-monitor-design.md`

## Global Constraints

- 不要定期在聊天里报进度。管控靠事件叫醒。
- 开跑时输出进度文件的绝对路径，方便自己追踪查看。
- 监视脚本放在 `scripts/majiang/`，用参数接收输出目录，不写死某一次 `/tmp` 路径。
- 不重跑 1 万局。不分析棋力，不改 `p1_mc`，不改大厅默认。
- 不改评测对局本身怎么算。不改网页，不改核心规则。
- 卡住默认：连续 15 分钟没有新心跳，即 `--stall-seconds 900`。
- 轮询默认 20 秒，即 `--poll-seconds 20`。自检可改短。
- 本仓默认不主动提交。计划里的提交步骤一律跳过，除非用户点名。
- 进度行判定：stderr 里非空且不以 `进度:` 开头的行视为报错。

## Review Focus

- 传入相对目录时，打印出来的仍必须是绝对路径，否则用户无法按路径打开。对应 Task 1 的相对路径用例。
- `--dir` 缺失或目录不存在时，脚本应立刻失败并说明原因，不能空转。对应 Task 1。
- stderr 只有 `进度:` 行时，不得当成报错叫醒。对应 Task 2。
- 心跳文件还不存在、但评测进程仍在时，不得立刻判卡住。对应 Task 2。
- 同一轮询里若同时满足结束和报错，优先报整轮结束，避免把已完成任务说成失败。对应 Task 2。

## File Structure

| 文件 | 职责 |
|---|---|
| `scripts/majiang/eval-event-watch.sh` | 打印路径、轮询事件、发出一行唤醒信号后退出 |
| `scripts/majiang/eval-event-watch-selfcheck.sh` | 用假目录覆盖路径打印和五类事件 |

不改 `src/`、不改大厅、不改训练评测程序。

```mermaid
flowchart LR
  CLI["命令行参数"] --> Watch["eval-event-watch.sh"]
  Watch --> Paths["打印绝对路径"]
  Watch --> Poll["按间隔检查文件和进程"]
  Poll --> Wake["发出一行唤醒信号后退出"]
  Check["eval-event-watch-selfcheck.sh"] --> Watch
```

---

### Task 1: 开跑打印绝对路径，无事件时保持安静

**Files:**
- Create: `scripts/majiang/eval-event-watch.sh`
- Create: `scripts/majiang/eval-event-watch-selfcheck.sh`

**Interfaces:**
- Consumes: 无
- Produces:
  - 命令：`bash scripts/majiang/eval-event-watch.sh --dir DIR --label LABEL [--next-label NEXT] [--stall-seconds N] [--poll-seconds N]`
  - 启动后立刻向 stdout 打印这些行，路径必须是绝对路径：
    - `PROGRESS_STDERR=<abs>/<label>.stderr`
    - `HEARTBEAT=<abs>/<label>.heartbeat`
    - `STDOUT=<abs>/<label>.stdout`
    - `QUEUE_END=<abs>/queue.end`
    - `STALL_SECONDS=<N>`
  - 无事件时不打印 `AGENT_LOOP_WAKE_eval_event`
  - 缺 `--dir`、缺 `--label`、或目录不存在：非 0 退出，stderr 说明原因

- [ ] **Step 1: 写会失败的自检**

`scripts/majiang/eval-event-watch-selfcheck.sh` 至少包含：

1. 缺参数时脚本非 0 退出。
2. 假目录用相对路径传入时，输出 4 个路径都是绝对路径，且分别以 `<label>.stderr`、`<label>.heartbeat`、`<label>.stdout`、`queue.end` 结尾。
3. 假目录里评测进程用 `sleep` 冒充且仍存活、stderr 只有 `进度:` 行、心跳刚更新时，监视脚本在 2 秒内不输出 `AGENT_LOOP_WAKE_eval_event`。自检用 `--poll-seconds 1 --stall-seconds 30`，然后杀掉监视脚本。

- [ ] **Step 2: 跑自检，确认失败**

Run: `bash scripts/majiang/eval-event-watch-selfcheck.sh`
Expected: FAIL，因为监视脚本还不存在或尚未打印绝对路径。

- [ ] **Step 3: 实现启动打印与空闲等待**

在 `scripts/majiang/eval-event-watch.sh` 解析参数，把 `--dir` 收成绝对路径，打印 Task 1 约定的 5 行，然后按 `--poll-seconds` 等待。本任务先不发事件信号。缺参或目录不存在时失败。

- [ ] **Step 4: 跑自检，确认 Task 1 通过**

Run: `bash scripts/majiang/eval-event-watch-selfcheck.sh`
Expected: Task 1 的 3 条通过。若 Task 2 用例尚未写入，整份自检以 Task 1 断言为准。

- [ ] **Step 5: 提交**

跳过，除非用户点名提交。

---

