# SDD ledger — plan: docs/superpowers/plans/2027-01-02-long-eval-event-monitor.md

Workspace: in-place on develop
Started: 2027-01-02
Spec: docs/superpowers/specs/2027-01-02-long-eval-event-monitor-design.md
Executor: executing-plans (inline)

## Setup rulings

- Ruling: 在 develop 就地实现，不建 worktree — 用户未声明隔离偏好，本仓 SDD 惯例就地；worktree 技能要求先征得同意，询问会打断计划连续执行 — 若错则改动直接落在当前 develop 工作区
- Ruling: 跳过 npm test 基线 — 本计划只新增 bash 监视脚本与假目录自检，不改 TypeScript 评测/网页/core — 若错则可能带着仓库原有失败开工，但验收以自检脚本为准
- Ruling: 不提交 — 计划 Global Constraints 与本仓 91-commit-policy-override 均默认不主动提交 — 若错则改动只留在工作区，用户稍后可点名提交

## Pre-flight

- Task 1 produces: CLI `--dir/--label/[--next-label][--stall-seconds][--poll-seconds]` and 5 stdout path lines. Task 2 consumes: same CLI and path print, then adds event wake lines. Compatible if Task 2 keeps Task 1 print contract.
- Pre-flight: no conflicting shared interfaces.
Task 1: complete (commits e7dd034..e7dd034, tests: bash scripts/majiang/eval-event-watch-selfcheck.sh → exit 0 — SELFCHECK PASS (log: task-1-tests.log))
Task 2: complete (commits e7dd034..e7dd034, tests: bash scripts/majiang/eval-event-watch-selfcheck.sh → exit 0 — SELFCHECK PASS (log: task-2-tests.log))

## Final review

Final review: dispatched generalPurpose reviewer against working-tree scripts (no commits). Reviewer verdict: With fixes.

Re-grade:
- Important: 重挂后同一 error/stall/phase 立刻再叫 — 规格要求未结束继续监视；连叫会回到这次要消灭的频繁叫醒 — 已修
- Important: 复用输出目录时残留 queue.end / next.start 误报 — 上一轮 `/tmp/task12-prune-eval/run.sh` 结束时写这些文件，开跑不删 — 已修

Final: fixed 重挂后同一报错/卡住立刻再叫 — 报错重挂不重复叫醒、卡住重挂不重复叫醒 RED→GREEN, suite SELFCHECK PASS
Final: fixed 复用目录残留结束/换阶段标记 — 忽略上一轮残留结束标记、忽略上一轮残留换阶段标记 RED→GREEN, suite SELFCHECK PASS
Task 2: Ruling: 结束/换阶段标记若早于本阶段 `.start` 视为上一轮残留并忽略 — 真实包装开跑会写 `.start` 且不删旧 `queue.end`；无 `.start` 的假目录仍按文件存在判定 — 若错则无 start 文件的真实开跑仍可能被旧标记误导

Final: minor (deferred): `--stall-seconds` / `--poll-seconds` 未校验正整数
Final: minor (deferred): 阶段进程已退出但 `.end` 尚未写下的短窗口可能误报 interrupt
Final: minor (deferred): 一直没有 `<label>.pid` 时监视会安静等待
Final: minor (deferred): 自检未覆盖 queue.stopped、有 `.end` 不报中断、以及 interrupt/error/stall/phase 之间除 done>error 外的优先级
Final: minor (deferred): 相对路径用例后缀检查失败后仍可能打印 PASS 行，但总失败计数仍会使自检失败
Final: minor (deferred): 换阶段后的新路径由会话按唤醒提示打印，脚本本身仍只打一行唤醒
Final: minor (deferred): 规格写排队进程退出也算整轮结束，计划收成 queue.end / queue.stopped

Declined-to-judge rulings:
- Final: Ruling: 不重跑 1 万局、不分析棋力 — 计划非目标 — 若错则本脚本验收不能代替评测结论
- Final: Ruling: 不改 p1_mc、大厅、网页、core — 计划非目标 — 若错则监视脚本接不上真实评测
- Final: Ruling: 不提交 — 计划与本仓默认 — 若错则用户需再点名提交
- Final: Ruling: 重挂由会话决定；脚本用 ack 文件避免同一条件连叫 — 计划把重挂交给会话，规格要求继续监视 — 若错则会话仍可能漏挂
- Final: Ruling: 只保证本机 macOS bash — 计划未要求跨平台 — 若错则 Linux 需再验 stat
- Final: Ruling: 卡住只看心跳修改时间 — 计划如此 — 若错则心跳文件被误 touch 会漏报
- Final: Ruling: 只监视 `<label>.pid` — 计划如此 — 若错则排队进程单独挂掉时要等阶段进程退出才 interrupt
- Final: Ruling: 不把 `/tmp/task12-prune-eval/run.sh` 入库 — 不在本计划文件清单 — 若错则下次开跑包装仍是临时文件
- Final: Ruling: 本次以 bash 自检为验收，不跑 npm test — 改动面仅两个脚本 — 若错则未证明 TS 套件仍绿
- Final: Ruling: 调用方式是 bash 脚本，不要求 chmod +x — 计划如此 — 若错则直接执行会失败

Workspace kept: 修复未提交，git 历史还不能当记录。
