#!/usr/bin/env bash
# 长评测事件监视：打印进度文件绝对路径，只在事件发生时叫醒一次。
set -euo pipefail

DIR=""
LABEL=""
NEXT_LABEL=""
STALL_SECONDS=900
POLL_SECONDS=20

usage() {
  echo "用法: bash scripts/majiang/eval-event-watch.sh --dir DIR --label LABEL [--next-label NEXT] [--stall-seconds N] [--poll-seconds N]" >&2
}

die() {
  echo "$1" >&2
  exit 1
}

while [ $# -gt 0 ]; do
  case "$1" in
    --dir)
      [ $# -ge 2 ] || die "缺少 --dir 的值"
      DIR=$2
      shift 2
      ;;
    --label)
      [ $# -ge 2 ] || die "缺少 --label 的值"
      LABEL=$2
      shift 2
      ;;
    --next-label)
      [ $# -ge 2 ] || die "缺少 --next-label 的值"
      NEXT_LABEL=$2
      shift 2
      ;;
    --stall-seconds)
      [ $# -ge 2 ] || die "缺少 --stall-seconds 的值"
      STALL_SECONDS=$2
      shift 2
      ;;
    --poll-seconds)
      [ $# -ge 2 ] || die "缺少 --poll-seconds 的值"
      POLL_SECONDS=$2
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "未知参数: $1"
      ;;
  esac
done

[ -n "$DIR" ] || { usage; die "缺少 --dir"; }
[ -n "$LABEL" ] || { usage; die "缺少 --label"; }
[ -d "$DIR" ] || die "目录不存在: $DIR"

ABS_DIR=$(CDPATH='' cd -- "$DIR" && pwd -P)
ACK_FILE="${ABS_DIR}/.eval-event-watch.${LABEL}.ack"

echo "PROGRESS_STDERR=${ABS_DIR}/${LABEL}.stderr"
echo "HEARTBEAT=${ABS_DIR}/${LABEL}.heartbeat"
echo "STDOUT=${ABS_DIR}/${LABEL}.stdout"
echo "QUEUE_END=${ABS_DIR}/queue.end"
echo "STALL_SECONDS=${STALL_SECONDS}"

file_mtime() {
  stat -f %m "$1" 2>/dev/null || stat -c %Y "$1"
}

read_pid() {
  local f=$1
  [ -f "$f" ] || return 1
  tr -d '[:space:]' < "$f"
}

pid_alive() {
  local pid=$1
  case "$pid" in
    ''|*[!0-9]*) return 1 ;;
  esac
  kill -0 "$pid" 2>/dev/null
}

# 标记必须不早于本阶段 start，避免复用目录时把上一轮残留当成这一轮事件。
fresh_marker() {
  local marker=$1 start mt ms
  [ -e "$marker" ] || return 1
  start="${ABS_DIR}/${LABEL}.start"
  [ -e "$start" ] || return 0
  mt=$(file_mtime "$marker") || return 1
  ms=$(file_mtime "$start") || return 1
  [ "$mt" -ge "$ms" ]
}

ack_get() {
  local key=$1 line
  [ -f "$ACK_FILE" ] || return 1
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in
      "$key="*)
        printf '%s\n' "${line#*=}"
        return 0
        ;;
    esac
  done < "$ACK_FILE"
  return 1
}

ack_set() {
  local key=$1 val=$2 tmp="${ACK_FILE}.tmp.$$"
  if [ -f "$ACK_FILE" ]; then
    grep -v "^${key}=" "$ACK_FILE" > "$tmp" || true
  else
    : > "$tmp"
  fi
  printf '%s=%s\n' "$key" "$val" >> "$tmp"
  mv "$tmp" "$ACK_FILE"
}

error_fingerprint() {
  local f="${ABS_DIR}/${LABEL}.stderr"
  [ -f "$f" ] || { printf '\n'; return 0; }
  cksum "$f" | awk '{print $1 ":" $2}'
}

is_done() {
  fresh_marker "${ABS_DIR}/queue.end" || fresh_marker "${ABS_DIR}/queue.stopped"
}

is_interrupt() {
  local pid
  pid=$(read_pid "${ABS_DIR}/${LABEL}.pid") || return 1
  pid_alive "$pid" && return 1
  [ -e "${ABS_DIR}/${LABEL}.end" ] && return 1
  fresh_marker "${ABS_DIR}/queue.end" && return 1
  return 0
}

has_error_line() {
  local f="${ABS_DIR}/${LABEL}.stderr"
  local line
  [ -f "$f" ] || return 1
  while IFS= read -r line || [ -n "$line" ]; do
    [ -n "$line" ] || continue
    case "$line" in
      进度:*) ;;
      *) return 0 ;;
    esac
  done < "$f"
  return 1
}

is_error() {
  local fp acked
  has_error_line || return 1
  fp=$(error_fingerprint)
  acked=$(ack_get error || true)
  [ "$fp" != "$acked" ]
}

is_stall() {
  local pid hb now mtime age acked
  pid=$(read_pid "${ABS_DIR}/${LABEL}.pid") || return 1
  pid_alive "$pid" || return 1
  hb="${ABS_DIR}/${LABEL}.heartbeat"
  [ -f "$hb" ] || return 1
  now=$(date +%s)
  mtime=$(file_mtime "$hb") || return 1
  age=$((now - mtime))
  [ "$age" -gt "$STALL_SECONDS" ] || return 1
  acked=$(ack_get stall || true)
  [ "$mtime" != "$acked" ]
}

is_phase() {
  local startf mt acked fp
  [ -n "$NEXT_LABEL" ] || return 1
  startf="${ABS_DIR}/${NEXT_LABEL}.start"
  fresh_marker "$startf" || return 1
  mt=$(file_mtime "$startf") || return 1
  fp="${NEXT_LABEL}:${mt}"
  acked=$(ack_get phase || true)
  [ "$fp" != "$acked" ]
}

wake() {
  local event=$1 payload=$2
  case "$event" in
    error) ack_set error "$(error_fingerprint)" ;;
    stall) ack_set stall "$(file_mtime "${ABS_DIR}/${LABEL}.heartbeat")" ;;
    phase) ack_set phase "${NEXT_LABEL}:$(file_mtime "${ABS_DIR}/${NEXT_LABEL}.start")" ;;
  esac
  echo "AGENT_LOOP_WAKE_eval_event ${payload}"
  exit 0
}

while true; do
  if is_done; then
    wake done '{"event":"done","prompt":"整轮评测已结束。读取输出目录中的结果文件，用中文汇报；停止监控，不要再武装。"}'
  fi
  if is_interrupt; then
    wake interrupt '{"event":"interrupt","prompt":"评测进程已中断。读取现有进度和结果文件，用中文说明；给出绝对路径；停止或按用户要求处理。"}'
  fi
  if is_error; then
    wake error '{"event":"error","prompt":"进度文件出现非进度报错。读取该文件，用中文汇报摘要，并给出绝对路径。"}'
  fi
  if is_stall; then
    wake stall '{"event":"stall","prompt":"评测可能卡住：进程还在，但心跳长时间未更新。给出进度文件绝对路径，用中文说明。"}'
  fi
  if is_phase; then
    wake phase '{"event":"phase","prompt":"评测进入下一阶段。打印新阶段进度文件绝对路径，并继续事件监视。"}'
  fi
  sleep "$POLL_SECONDS"
done
