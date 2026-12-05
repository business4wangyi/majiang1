#!/usr/bin/env sh
# E0-format: type(scope): subject + 中文 subject/正文
# 自 AIRules common/vcs/validate-commit-msg.sh 落地到本仓（旧 standards/global 子模块已拆除）
# Usage: validate-commit-msg.sh <commit-msg-file>

set -eu

MSG_FILE="${1:-}"
if [ -z "$MSG_FILE" ] || [ ! -f "$MSG_FILE" ]; then
  echo "validate-commit-msg: missing commit message file" >&2
  exit 1
fi

python3 - "$MSG_FILE" <<'PY'
import re
import sys

path = sys.argv[1]
lines = []
with open(path, encoding="utf-8", errors="replace") as f:
    for raw in f:
        line = raw.rstrip("\n")
        if line.startswith("#"):
            continue
        lines.append(line)

non_empty = [ln for ln in lines if ln.strip()]
if not non_empty:
    print("validate-commit-msg: empty commit message", file=sys.stderr)
    sys.exit(1)

msg = non_empty[0]
pattern = re.compile(
    r"^(feat|fix|docs|style|refactor|test|chore)\([a-z0-9][a-z0-9-]*\): .+$"
)
if not pattern.match(msg):
    print("validate-commit-msg: message must match type(scope): subject", file=sys.stderr)
    print(f"  got: {msg}", file=sys.stderr)
    print("  example: docs(ios): 添加 SDK 集成申请表", file=sys.stderr)
    sys.exit(1)

cjk = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]")

def subject_part(line: str) -> str:
    idx = line.find(": ")
    return line[idx + 2 :] if idx >= 0 else line

subj = subject_part(msg)
if not cjk.search(subj):
    print("validate-commit-msg: subject must contain Chinese (CJK) text", file=sys.stderr)
    print(f"  got subject: {subj}", file=sys.stderr)
    print("  see 90-commit-policy 提交语言", file=sys.stderr)
    sys.exit(1)

for body_line in non_empty[1:]:
    if not cjk.search(body_line):
        print("validate-commit-msg: commit body lines must contain Chinese (CJK) text", file=sys.stderr)
        print(f"  got: {body_line}", file=sys.stderr)
        sys.exit(1)

sys.exit(0)
PY
