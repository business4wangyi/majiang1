#!/usr/bin/env bash
# 本地总门禁：与 .github/workflows/test-gate.yml 硬门禁对齐（四层概念 → 多阶段）。
# Stage1  = 单元 + 集成
# Stage1b = 双表面 smoke
# Stage2  = Web E2E smoke
# 视觉金标不在此脚本硬阻断（与 CI observe job 一致）；需要时另跑 npm run regression:web
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

echo "==> Stage1: unit"
npm run test:unit

echo "==> Stage1: integration"
npm run test:integration

echo "==> Stage1b: dual-smoke"
npm run majiang:dual:smoke

echo "==> Stage2: web e2e smoke"
npm run majiang:web:e2e

echo "==> verify_test_gate: PASS"
echo "提示: 视觉金标观察口径请另跑 npm run majiang:web:visual 或 npm run regression:web"
echo "人工档: 见 docs/testing/manual-test-checklist.md ；可用 bash scripts/test/check_manual_test_scope.sh"
