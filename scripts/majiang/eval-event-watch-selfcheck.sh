#!/usr/bin/env bash
# 假目录自检：路径打印、空闲安静、五类事件。不跑真实评测。
set -euo pipefail

ROOT=$(CDPATH='' cd -- "$(dirname "$0")/../.." && pwd -P)
WATCH="$ROOT/scripts/majiang/eval-event-watch.sh"
fails=0
cleanup_pids=""

fail() {
  echo "FAIL: $*" >&2
  fails=$((fails + 1))
}

pass() {
  echo "PASS: $*"
}

need_watch() {
  if [ ! -f "$WATCH" ]; then
    echo "FAIL: 监视脚本不存在: $WATCH" >&2
    exit 1
  fi
}

run_watch() {
  bash "$WATCH" "$@"
}

remember_pid() {
  cleanup_pids="$cleanup_pids $1"
}

cleanup() {
  local p
  for p in $cleanup_pids; do
    kill "$p" 2>/dev/null || true
  done
}
trap cleanup EXIT

wait_for_wake() {
  local out=$1 pid=$2
  local n=0
  while [ "$n" -lt 24 ]; do
    if grep -q 'AGENT_LOOP_WAKE_eval_event' "$out" 2>/dev/null; then
      wait "$pid" 2>/dev/null || true
      return 0
    fi
    if ! kill -0 "$pid" 2>/dev/null; then
      wait "$pid" 2>/dev/null || true
      grep -q 'AGENT_LOOP_WAKE_eval_event' "$out" 2>/dev/null
      return $?
    fi
    sleep 0.25
    n=$((n + 1))
  done
  return 1
}

wake_count() {
  grep -c 'AGENT_LOOP_WAKE_eval_event' "$1" 2>/dev/null || true
}

# --- Task 1 ---
need_watch

if run_watch >/dev/null 2>"${TMPDIR:-/tmp}/eval-watch-missing-args.err"; then
  fail "缺参数时应非 0 退出"
else
  if [ ! -s "${TMPDIR:-/tmp}/eval-watch-missing-args.err" ]; then
    fail "缺参数时应在 stderr 说明原因"
  else
    pass "缺参数非 0 退出"
  fi
fi

if run_watch --label stage1 >/dev/null 2>"${TMPDIR:-/tmp}/eval-watch-missing-dir.err"; then
  fail "缺 --dir 时应非 0 退出"
else
  if grep -q -- '--dir' "${TMPDIR:-/tmp}/eval-watch-missing-dir.err"; then
    pass "缺 --dir 非 0 退出"
  else
    fail "缺 --dir 时 stderr 应说明原因"
  fi
fi

if run_watch --dir /tmp >/dev/null 2>"${TMPDIR:-/tmp}/eval-watch-missing-label.err"; then
  fail "缺 --label 时应非 0 退出"
else
  if grep -q -- '--label' "${TMPDIR:-/tmp}/eval-watch-missing-label.err"; then
    pass "缺 --label 非 0 退出"
  else
    fail "缺 --label 时 stderr 应说明原因"
  fi
fi

missing_dir="$ROOT/tmp-eval-watch-missing-$$"
if run_watch --dir "$missing_dir" --label stage1 >/dev/null 2>"${TMPDIR:-/tmp}/eval-watch-nodir.err"; then
  fail "目录不存在时应非 0 退出"
else
  if [ -s "${TMPDIR:-/tmp}/eval-watch-nodir.err" ]; then
    pass "目录不存在非 0 退出"
  else
    fail "目录不存在时 stderr 应说明原因"
  fi
fi

rel_dir="tmp-eval-watch-rel-$$"
abs_expected=$(mkdir -p "$ROOT/$rel_dir" && CDPATH='' cd -- "$ROOT/$rel_dir" && pwd -P)
out_rel="$ROOT/$rel_dir/watch.out"
(
  CDPATH='' cd -- "$ROOT"
  run_watch --dir "$rel_dir" --label stage1 --poll-seconds 1 --stall-seconds 30
) >"$out_rel" 2>"$ROOT/$rel_dir/watch.err" &
watch_pid=$!
remember_pid "$watch_pid"
got_lines=0
for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  if [ -f "$out_rel" ]; then
    got_lines=$(grep -c . "$out_rel" || true)
    [ "$got_lines" -ge 5 ] && break
  fi
  sleep 0.2
done
kill "$watch_pid" 2>/dev/null || true
wait "$watch_pid" 2>/dev/null || true

stderr_line=$(grep '^PROGRESS_STDERR=' "$out_rel" || true)
heartbeat_line=$(grep '^HEARTBEAT=' "$out_rel" || true)
stdout_line=$(grep '^STDOUT=' "$out_rel" || true)
queue_line=$(grep '^QUEUE_END=' "$out_rel" || true)
stall_line=$(grep '^STALL_SECONDS=' "$out_rel" || true)

check_abs_suffix() {
  local line=$1 prefix=$2 suffix=$3
  local path=${line#"$prefix"}
  case "$path" in
    /*) ;;
    *) fail "$prefix 不是绝对路径: $line"; return ;;
  esac
  case "$path" in
    *"$suffix") ;;
    *) fail "$prefix 未以 $suffix 结尾: $line"; return ;;
  esac
}

if [ -z "$stderr_line" ] || [ -z "$heartbeat_line" ] || [ -z "$stdout_line" ] || [ -z "$queue_line" ]; then
  fail "相对目录未打印 4 个路径行"
else
  check_abs_suffix "$stderr_line" "PROGRESS_STDERR=" "/stage1.stderr"
  check_abs_suffix "$heartbeat_line" "HEARTBEAT=" "/stage1.heartbeat"
  check_abs_suffix "$stdout_line" "STDOUT=" "/stage1.stdout"
  check_abs_suffix "$queue_line" "QUEUE_END=" "/queue.end"
  [ "${stderr_line#PROGRESS_STDERR=}" = "$abs_expected/stage1.stderr" ] || fail "PROGRESS_STDERR 绝对路径不符"
  [ "${heartbeat_line#HEARTBEAT=}" = "$abs_expected/stage1.heartbeat" ] || fail "HEARTBEAT 绝对路径不符"
  [ "${stdout_line#STDOUT=}" = "$abs_expected/stage1.stdout" ] || fail "STDOUT 绝对路径不符"
  [ "${queue_line#QUEUE_END=}" = "$abs_expected/queue.end" ] || fail "QUEUE_END 绝对路径不符"
  [ "$stall_line" = "STALL_SECONDS=30" ] || fail "STALL_SECONDS 应为 30，实际: $stall_line"
  pass "相对目录打印绝对路径"
fi
rm -rf "$ROOT/$rel_dir"

quiet_dir=$(mktemp -d "${TMPDIR:-/tmp}/eval-watch-quiet.XXXXXX")
sleep 30 &
eval_pid=$!
remember_pid "$eval_pid"
echo "$eval_pid" >"$quiet_dir/stage1.pid"
printf '%s\n' '进度: pid=1 种子=1 已完成=0/1' >"$quiet_dir/stage1.stderr"
: >"$quiet_dir/stage1.heartbeat"
quiet_out="$quiet_dir/watch.out"
run_watch --dir "$quiet_dir" --label stage1 --poll-seconds 1 --stall-seconds 30 >"$quiet_out" 2>"$quiet_dir/watch.err" &
quiet_watch=$!
remember_pid "$quiet_watch"
sleep 2
if grep -q 'AGENT_LOOP_WAKE_eval_event' "$quiet_out" 2>/dev/null; then
  fail "无事件 2 秒内不应发出唤醒信号"
else
  pass "无事件时保持安静"
fi
kill "$quiet_watch" "$eval_pid" 2>/dev/null || true
wait "$quiet_watch" 2>/dev/null || true
wait "$eval_pid" 2>/dev/null || true
rm -rf "$quiet_dir"

# --- Task 2 ---
DONE_LINE='AGENT_LOOP_WAKE_eval_event {"event":"done","prompt":"整轮评测已结束。读取输出目录中的结果文件，用中文汇报；停止监控，不要再武装。"}'
INTERRUPT_LINE='AGENT_LOOP_WAKE_eval_event {"event":"interrupt","prompt":"评测进程已中断。读取现有进度和结果文件，用中文说明；给出绝对路径；停止或按用户要求处理。"}'
STALL_LINE='AGENT_LOOP_WAKE_eval_event {"event":"stall","prompt":"评测可能卡住：进程还在，但心跳长时间未更新。给出进度文件绝对路径，用中文说明。"}'
ERROR_LINE='AGENT_LOOP_WAKE_eval_event {"event":"error","prompt":"进度文件出现非进度报错。读取该文件，用中文汇报摘要，并给出绝对路径。"}'
PHASE_LINE='AGENT_LOOP_WAKE_eval_event {"event":"phase","prompt":"评测进入下一阶段。打印新阶段进度文件绝对路径，并继续事件监视。"}'

# 1. queue.end -> done
done_dir=$(mktemp -d "${TMPDIR:-/tmp}/eval-watch-done.XXXXXX")
run_watch --dir "$done_dir" --label stage1 --poll-seconds 1 --stall-seconds 30 >"$done_dir/watch.out" 2>"$done_dir/watch.err" &
done_watch=$!
remember_pid "$done_watch"
: >"$done_dir/queue.end"
if wait_for_wake "$done_dir/watch.out" "$done_watch" && grep -qxF "$DONE_LINE" "$done_dir/watch.out" && [ "$(wake_count "$done_dir/watch.out")" = "1" ]; then
  pass "queue.end 发出 done"
else
  fail "写入 queue.end 后应恰好发出一行 done"
  kill "$done_watch" 2>/dev/null || true
  wait "$done_watch" 2>/dev/null || true
fi
rm -rf "$done_dir"

# 2. dead pid, no .end, no queue.end -> interrupt
int_dir=$(mktemp -d "${TMPDIR:-/tmp}/eval-watch-int.XXXXXX")
sleep 30 &
dead_pid=$!
kill "$dead_pid" 2>/dev/null || true
wait "$dead_pid" 2>/dev/null || true
echo "$dead_pid" >"$int_dir/stage1.pid"
run_watch --dir "$int_dir" --label stage1 --poll-seconds 1 --stall-seconds 30 >"$int_dir/watch.out" 2>"$int_dir/watch.err" &
int_watch=$!
remember_pid "$int_watch"
if wait_for_wake "$int_dir/watch.out" "$int_watch" && grep -qxF "$INTERRUPT_LINE" "$int_dir/watch.out" && [ "$(wake_count "$int_dir/watch.out")" = "1" ]; then
  pass "进程消失发出 interrupt"
else
  fail "pid 指向已结束进程时应发出 interrupt"
  kill "$int_watch" 2>/dev/null || true
  wait "$int_watch" 2>/dev/null || true
fi
rm -rf "$int_dir"

# 3. stderr boom -> error
err_dir=$(mktemp -d "${TMPDIR:-/tmp}/eval-watch-err.XXXXXX")
sleep 30 &
err_eval=$!
remember_pid "$err_eval"
echo "$err_eval" >"$err_dir/stage1.pid"
printf '%s\n' '进度: pid=1 种子=1 已完成=0/1' >"$err_dir/stage1.stderr"
: >"$err_dir/stage1.heartbeat"
run_watch --dir "$err_dir" --label stage1 --poll-seconds 1 --stall-seconds 30 >"$err_dir/watch.out" 2>"$err_dir/watch.err" &
err_watch=$!
remember_pid "$err_watch"
printf '%s\n' 'boom' >>"$err_dir/stage1.stderr"
if wait_for_wake "$err_dir/watch.out" "$err_watch" && grep -qxF "$ERROR_LINE" "$err_dir/watch.out" && [ "$(wake_count "$err_dir/watch.out")" = "1" ]; then
  pass "非进度 stderr 发出 error"
else
  fail "stderr 追加 boom 后应发出 error"
  kill "$err_watch" 2>/dev/null || true
  wait "$err_watch" 2>/dev/null || true
fi
kill "$err_eval" 2>/dev/null || true
wait "$err_eval" 2>/dev/null || true
rm -rf "$err_dir"

# 4. live pid, stale heartbeat -> stall
stall_dir=$(mktemp -d "${TMPDIR:-/tmp}/eval-watch-stall.XXXXXX")
sleep 30 &
stall_eval=$!
remember_pid "$stall_eval"
echo "$stall_eval" >"$stall_dir/stage1.pid"
: >"$stall_dir/stage1.heartbeat"
touch -t 202001010000.00 "$stall_dir/stage1.heartbeat"
run_watch --dir "$stall_dir" --label stage1 --poll-seconds 1 --stall-seconds 1 >"$stall_dir/watch.out" 2>"$stall_dir/watch.err" &
stall_watch=$!
remember_pid "$stall_watch"
if wait_for_wake "$stall_dir/watch.out" "$stall_watch" && grep -qxF "$STALL_LINE" "$stall_dir/watch.out" && [ "$(wake_count "$stall_dir/watch.out")" = "1" ]; then
  pass "心跳超时发出 stall"
else
  fail "心跳超过 stall-seconds 未更新时应发出 stall"
  kill "$stall_watch" 2>/dev/null || true
  wait "$stall_watch" 2>/dev/null || true
fi
kill "$stall_eval" 2>/dev/null || true
wait "$stall_eval" 2>/dev/null || true
rm -rf "$stall_dir"

# 5. next-label start -> phase
phase_dir=$(mktemp -d "${TMPDIR:-/tmp}/eval-watch-phase.XXXXXX")
sleep 30 &
phase_eval=$!
remember_pid "$phase_eval"
echo "$phase_eval" >"$phase_dir/stage1.pid"
printf '%s\n' '进度: pid=1 种子=1 已完成=1/1' >"$phase_dir/stage1.stderr"
: >"$phase_dir/stage1.heartbeat"
run_watch --dir "$phase_dir" --label stage1 --next-label ghost --poll-seconds 1 --stall-seconds 30 >"$phase_dir/watch.out" 2>"$phase_dir/watch.err" &
phase_watch=$!
remember_pid "$phase_watch"
: >"$phase_dir/ghost.start"
if wait_for_wake "$phase_dir/watch.out" "$phase_watch" && grep -qxF "$PHASE_LINE" "$phase_dir/watch.out" && [ "$(wake_count "$phase_dir/watch.out")" = "1" ]; then
  pass "下一阶段 start 发出 phase"
else
  fail "写入 ghost.start 后应发出 phase"
  kill "$phase_watch" 2>/dev/null || true
  wait "$phase_watch" 2>/dev/null || true
fi
kill "$phase_eval" 2>/dev/null || true
wait "$phase_eval" 2>/dev/null || true
rm -rf "$phase_dir"

# 6. stderr 只有进度行 -> 不报 error
prog_dir=$(mktemp -d "${TMPDIR:-/tmp}/eval-watch-prog.XXXXXX")
sleep 30 &
prog_eval=$!
remember_pid "$prog_eval"
echo "$prog_eval" >"$prog_dir/stage1.pid"
printf '%s\n' '进度: pid=1 种子=1 已完成=1/1' >"$prog_dir/stage1.stderr"
: >"$prog_dir/stage1.heartbeat"
run_watch --dir "$prog_dir" --label stage1 --poll-seconds 1 --stall-seconds 30 >"$prog_dir/watch.out" 2>"$prog_dir/watch.err" &
prog_watch=$!
remember_pid "$prog_watch"
sleep 2
if grep -q '"event":"error"' "$prog_dir/watch.out" 2>/dev/null; then
  fail "stderr 只有进度行时不应发出 error"
else
  pass "进度行不当报错"
fi
kill "$prog_watch" "$prog_eval" 2>/dev/null || true
wait "$prog_watch" 2>/dev/null || true
wait "$prog_eval" 2>/dev/null || true
rm -rf "$prog_dir"

# 7. 进程仍在、尚无 heartbeat -> 不报 stall
nohb_dir=$(mktemp -d "${TMPDIR:-/tmp}/eval-watch-nohb.XXXXXX")
sleep 30 &
nohb_eval=$!
remember_pid "$nohb_eval"
echo "$nohb_eval" >"$nohb_dir/stage1.pid"
printf '%s\n' '进度: pid=1 种子=1 已完成=0/1' >"$nohb_dir/stage1.stderr"
run_watch --dir "$nohb_dir" --label stage1 --poll-seconds 1 --stall-seconds 1 >"$nohb_dir/watch.out" 2>"$nohb_dir/watch.err" &
nohb_watch=$!
remember_pid "$nohb_watch"
sleep 2
if grep -q '"event":"stall"' "$nohb_dir/watch.out" 2>/dev/null; then
  fail "尚无 heartbeat 时不应发出 stall"
else
  pass "无心跳文件不判卡住"
fi
kill "$nohb_watch" "$nohb_eval" 2>/dev/null || true
wait "$nohb_watch" 2>/dev/null || true
wait "$nohb_eval" 2>/dev/null || true
rm -rf "$nohb_dir"

# 8. queue.end 与报错同时存在 -> 只报 done
prio_dir=$(mktemp -d "${TMPDIR:-/tmp}/eval-watch-prio.XXXXXX")
printf '%s\n' 'boom' >"$prio_dir/stage1.stderr"
: >"$prio_dir/queue.end"
run_watch --dir "$prio_dir" --label stage1 --poll-seconds 1 --stall-seconds 30 >"$prio_dir/watch.out" 2>"$prio_dir/watch.err" &
prio_watch=$!
remember_pid "$prio_watch"
if wait_for_wake "$prio_dir/watch.out" "$prio_watch" && grep -qxF "$DONE_LINE" "$prio_dir/watch.out" && [ "$(wake_count "$prio_dir/watch.out")" = "1" ] && ! grep -q '"event":"error"' "$prio_dir/watch.out"; then
  pass "结束优先于报错"
else
  fail "同时存在 queue.end 和报错行时应只发出 done"
  kill "$prio_watch" 2>/dev/null || true
  wait "$prio_watch" 2>/dev/null || true
fi
rm -rf "$prio_dir"

# 9. 报错叫醒后用同一目录重挂，条件未变时不得立刻再叫
reerr_dir=$(mktemp -d "${TMPDIR:-/tmp}/eval-watch-reerr.XXXXXX")
sleep 30 &
reerr_eval=$!
remember_pid "$reerr_eval"
echo "$reerr_eval" >"$reerr_dir/stage1.pid"
printf '%s\n' 'boom' >"$reerr_dir/stage1.stderr"
: >"$reerr_dir/stage1.heartbeat"
run_watch --dir "$reerr_dir" --label stage1 --poll-seconds 1 --stall-seconds 30 >"$reerr_dir/watch1.out" 2>"$reerr_dir/watch1.err" &
reerr_watch1=$!
remember_pid "$reerr_watch1"
if ! wait_for_wake "$reerr_dir/watch1.out" "$reerr_watch1" || ! grep -qxF "$ERROR_LINE" "$reerr_dir/watch1.out"; then
  fail "重挂用例准备失败：首次报错未叫醒"
  kill "$reerr_watch1" 2>/dev/null || true
  wait "$reerr_watch1" 2>/dev/null || true
else
  run_watch --dir "$reerr_dir" --label stage1 --poll-seconds 1 --stall-seconds 30 >"$reerr_dir/watch2.out" 2>"$reerr_dir/watch2.err" &
  reerr_watch2=$!
  remember_pid "$reerr_watch2"
  sleep 2
  if grep -q 'AGENT_LOOP_WAKE_eval_event' "$reerr_dir/watch2.out" 2>/dev/null; then
    fail "同一条报错重挂后不应立刻再叫醒"
  else
    pass "报错重挂不重复叫醒"
  fi
  kill "$reerr_watch2" 2>/dev/null || true
  wait "$reerr_watch2" 2>/dev/null || true
fi
kill "$reerr_eval" 2>/dev/null || true
wait "$reerr_eval" 2>/dev/null || true
rm -rf "$reerr_dir"

# 10. 卡住叫醒后重挂，心跳未更新时不得立刻再叫
restall_dir=$(mktemp -d "${TMPDIR:-/tmp}/eval-watch-restall.XXXXXX")
sleep 30 &
restall_eval=$!
remember_pid "$restall_eval"
echo "$restall_eval" >"$restall_dir/stage1.pid"
: >"$restall_dir/stage1.heartbeat"
touch -t 202001010000.00 "$restall_dir/stage1.heartbeat"
run_watch --dir "$restall_dir" --label stage1 --poll-seconds 1 --stall-seconds 1 >"$restall_dir/watch1.out" 2>"$restall_dir/watch1.err" &
restall_watch1=$!
remember_pid "$restall_watch1"
if ! wait_for_wake "$restall_dir/watch1.out" "$restall_watch1" || ! grep -qxF "$STALL_LINE" "$restall_dir/watch1.out"; then
  fail "重挂用例准备失败：首次卡住未叫醒"
  kill "$restall_watch1" 2>/dev/null || true
  wait "$restall_watch1" 2>/dev/null || true
else
  run_watch --dir "$restall_dir" --label stage1 --poll-seconds 1 --stall-seconds 1 >"$restall_dir/watch2.out" 2>"$restall_dir/watch2.err" &
  restall_watch2=$!
  remember_pid "$restall_watch2"
  sleep 2
  if grep -q '"event":"stall"' "$restall_dir/watch2.out" 2>/dev/null; then
    fail "心跳未更新时重挂不应立刻再报 stall"
  else
    pass "卡住重挂不重复叫醒"
  fi
  kill "$restall_watch2" 2>/dev/null || true
  wait "$restall_watch2" 2>/dev/null || true
fi
kill "$restall_eval" 2>/dev/null || true
wait "$restall_eval" 2>/dev/null || true
rm -rf "$restall_dir"

# 11. 旧 queue.end 早于本阶段 start，不得当成这一轮结束
stale_dir=$(mktemp -d "${TMPDIR:-/tmp}/eval-watch-stale.XXXXXX")
sleep 30 &
stale_eval=$!
remember_pid "$stale_eval"
echo "$stale_eval" >"$stale_dir/stage1.pid"
: >"$stale_dir/stage1.heartbeat"
printf '%s\n' '进度: pid=1 种子=1 已完成=0/1' >"$stale_dir/stage1.stderr"
touch -t 202001010000.00 "$stale_dir/queue.end"
printf '%s\n' 'now' >"$stale_dir/stage1.start"
run_watch --dir "$stale_dir" --label stage1 --poll-seconds 1 --stall-seconds 30 >"$stale_dir/watch.out" 2>"$stale_dir/watch.err" &
stale_watch=$!
remember_pid "$stale_watch"
sleep 2
if grep -q '"event":"done"' "$stale_dir/watch.out" 2>/dev/null; then
  fail "早于本阶段 start 的旧 queue.end 不应报 done"
else
  : >"$stale_dir/queue.end"
  if wait_for_wake "$stale_dir/watch.out" "$stale_watch" && grep -qxF "$DONE_LINE" "$stale_dir/watch.out"; then
    pass "忽略上一轮残留结束标记"
  else
    fail "本轮新写入 queue.end 后应发出 done"
    kill "$stale_watch" 2>/dev/null || true
    wait "$stale_watch" 2>/dev/null || true
  fi
fi
kill "$stale_watch" "$stale_eval" 2>/dev/null || true
wait "$stale_watch" 2>/dev/null || true
wait "$stale_eval" 2>/dev/null || true
rm -rf "$stale_dir"

# 12. 旧 next-label.start 早于本阶段 start，不得当成换阶段
staleph_dir=$(mktemp -d "${TMPDIR:-/tmp}/eval-watch-staleph.XXXXXX")
sleep 30 &
staleph_eval=$!
remember_pid "$staleph_eval"
echo "$staleph_eval" >"$staleph_dir/stage1.pid"
: >"$staleph_dir/stage1.heartbeat"
printf '%s\n' '进度: pid=1 种子=1 已完成=0/1' >"$staleph_dir/stage1.stderr"
touch -t 202001010000.00 "$staleph_dir/ghost.start"
printf '%s\n' 'now' >"$staleph_dir/stage1.start"
run_watch --dir "$staleph_dir" --label stage1 --next-label ghost --poll-seconds 1 --stall-seconds 30 >"$staleph_dir/watch.out" 2>"$staleph_dir/watch.err" &
staleph_watch=$!
remember_pid "$staleph_watch"
sleep 2
if grep -q '"event":"phase"' "$staleph_dir/watch.out" 2>/dev/null; then
  fail "早于本阶段 start 的旧 ghost.start 不应报 phase"
else
  : >"$staleph_dir/ghost.start"
  if wait_for_wake "$staleph_dir/watch.out" "$staleph_watch" && grep -qxF "$PHASE_LINE" "$staleph_dir/watch.out"; then
    pass "忽略上一轮残留换阶段标记"
  else
    fail "本轮新写入 ghost.start 后应发出 phase"
    kill "$staleph_watch" 2>/dev/null || true
    wait "$staleph_watch" 2>/dev/null || true
  fi
fi
kill "$staleph_watch" "$staleph_eval" 2>/dev/null || true
wait "$staleph_watch" 2>/dev/null || true
wait "$staleph_eval" 2>/dev/null || true
rm -rf "$staleph_dir"

if [ "$fails" -ne 0 ]; then
  echo "SELFCHECK FAIL ($fails)" >&2
  exit 1
fi
echo "SELFCHECK PASS"
