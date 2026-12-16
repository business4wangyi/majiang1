#!/usr/bin/env bash
# 麻将 Agent 软隔离门禁：.cursorignore + AGENTS.md + always 短规则
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

fail() { echo "FAIL: $*" >&2; exit 1; }

test -f .cursorignore || fail "missing .cursorignore"
test -f AGENTS.md || fail "missing AGENTS.md"
test -f .cursor/rules-sources/majiang-agent-domain.md || fail "missing rules-sources"
test -f .cursor/rules/91-majiang-agent-domain.mdc || fail "missing 91-majiang-agent-domain.mdc"

SHIELDS=(
  'src/othello/'
  'src/tic-tac-toe/'
  'src/ai-assistant/'
  'scripts/training/'
  'models/'
  'docs/othello/'
  'docs/tic-tac-toe/'
  'docs/cloud-automation/'
  'logs/'
  'output/'
  '.tmp/'
  'dist/'
)
for p in "${SHIELDS[@]}"; do
  grep -F -q -- "$p" .cursorignore || fail "cursorignore missing $p"
done

# Ruling A: whitelist checks non-comment lines only (skip lines that are
# blank or start with # after optional whitespace), so SSOT comments like
# `# SSOT: docs/superpowers/...` do not false-fail the whitelist loop.
WHITELIST=(
  'src/majiang/'
  'tests/majiang/'
  'docs/majiang/'
  'docs/product/'
  'docs/superpowers/'
  'docs/testing/'
  'docs/requirements/'
  'scripts/test/'
  'src/ai/common/'
  'src/shared/'
)
for p in "${WHITELIST[@]}"; do
  if grep -F -- "$p" .cursorignore | grep -vE '^[[:space:]]*(#|$)' | grep -q .; then
    fail "whitelist must not be ignored: $p"
  fi
done

grep -q '默认任务域' AGENTS.md || fail "AGENTS.md missing 默认任务域"
grep -q '隐身 ≠ 删除' AGENTS.md || fail "AGENTS.md missing 隐身 ≠ 删除"
grep -q '须用户明示' AGENTS.md || fail "AGENTS.md missing 须用户明示"

grep -q 'alwaysApply: true' .cursor/rules/91-majiang-agent-domain.mdc \
  || fail "domain rule must be alwaysApply"
BODY_LINES=$(wc -l < .cursor/rules-sources/majiang-agent-domain.md | tr -d ' ')
test "$BODY_LINES" -le 20 || fail "domain rule body too long ($BODY_LINES)"

echo "OK: agent domain isolation gate"
