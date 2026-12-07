#!/usr/bin/env bash
# 按改动路径提示 MJ-MAN-* 编号；不代签、不判定通过。
# 用法: bash scripts/test/check_manual_test_scope.sh [path...]
# 无参数时从 git diff --name-only（相对 HEAD）取路径。
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

paths=("$@")
if [[ ${#paths[@]} -eq 0 ]]; then
  if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    while IFS= read -r line; do
      [[ -n "$line" ]] && paths+=("$line")
    done < <(git diff --name-only HEAD 2>/dev/null || true)
    if [[ ${#paths[@]} -eq 0 ]]; then
      while IFS= read -r line; do
        [[ -n "$line" ]] && paths+=("$line")
      done < <(git diff --name-only --cached 2>/dev/null || true)
    fi
  fi
fi

tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT

for p in "${paths[@]+"${paths[@]}"}"; do
  [[ -z "${p:-}" ]] && continue
  pl="$(printf '%s' "$p" | tr '[:upper:]' '[:lower:]')"
  if [[ "$pl" == *web-ui-prototype* || "$pl" == *design-freeze* || "$pl" == *u2* ]]; then
    printf '%s\n' "MJ-MAN-02/03/04/05/08|$p (Web UI / 设计冻结 / U2)" >>"$tmp"
  fi
  if [[ "$pl" == *result* || "$pl" == *w7-result* ]]; then
    printf '%s\n' "MJ-MAN-07|$p (结果层)" >>"$tmp"
  fi
  if [[ "$pl" == *countdown* || "$pl" == *anim* || "$pl" == *remainingms* ]]; then
    printf '%s\n' "MJ-MAN-04|$p (倒计时/动画)" >>"$tmp"
  fi
  if [[ "$pl" == *strategy* || "$pl" == *waiting* || "$pl" == *ai-player* ]]; then
    printf '%s\n' "MJ-MAN-06|$p (AI/等待)" >>"$tmp"
  fi
  if [[ "$pl" == *abort* || "$pl" == *recover* || "$pl" == *reconnect* ]]; then
    printf '%s\n' "MJ-MAN-11|$p (异常恢复)" >>"$tmp"
  fi
  if [[ "$pl" == *acceptance-stages* || "$pl" == *cap-tasks* || "$pl" == *delivery-flow* ]]; then
    printf '%s\n' "MJ-MAN-01/09/10/(11)|$p (波次/发版/封顶文档)" >>"$tmp"
  fi
done

echo "人工范围提示（Agent 不代签；清单: docs/testing/manual-test-checklist.md）"
if [[ ! -s "$tmp" ]]; then
  echo "未命中路径关键词。若属波次收官/发版前，仍须按清单执行 MJ-MAN-01 等收官项。"
  exit 0
fi

sort -u "$tmp" | while IFS='|' read -r id reason; do
  echo "- $id ← $reason"
done
echo "请在 PR 中提示上述编号，由真人签字并附证据路径。"
