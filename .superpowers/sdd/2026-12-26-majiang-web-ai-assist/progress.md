# SDD ledger — plan: docs/superpowers/plans/2026-12-26-majiang-web-ai-assist.md
Task 1: minor (deferred): tests/majiang/ai-profiles.test.ts legacy 用例未断言 DEFAULT_P1_PARAMS 未被污染
Task 1: minor (deferred): getAiProfileConfig 假定调用方已经 parseAiProfile 校验
Task 1: complete (uncommitted per repo policy, review clean)
Task 2: fix round 1/5 (3 addressed, 0 open — removed redundant sort, fixed legacy/p1_ev copy, normalized input passed downstream)
Task 2: minor (deferred): legacy evaluateTileValue weights duplicated in ai-advisor.ts to avoid circular import; buildPlayerTurnAdvice/buildResponseWindowAdvice length
Task 2: complete (uncommitted per repo policy, review clean after fix round 1)
Task 3: minor (deferred): computeAiAdvice 读取 snapshot.autoHost/aiProfile 一致性; adviceCache 键可附带 revealedSets.length; 托管抑制与默认 POST /games HTTP 断言可再收紧
Task 3: complete (uncommitted per repo policy, review clean)
Task 4: fix round 1/5 (1 addressed, 0 open — consolidated @media max-width:860px lobby rules after base selectors)
Task 4: minor (deferred): lobby static HTML copy vs UiCopy.aiAssist single source of truth
Task 4: complete (uncommitted per repo policy, review clean after fix round 1)
Task 5: minor (deferred): aiAdvice 为 null 时复位 appState.aiAdviceExpanded 避免 Esc 误吞; candidates 防御性 slice(0,3) 与 toggleAiAssist catch 兜底; aria-live 粒度可收窄到主文本区
Task 5: complete (uncommitted per repo policy, review clean)
Task 6: complete (E21 registered, test:unit 3564 + test:integration 145 + test:gate PASS + web:e2e 10/10, 4 acceptance screenshots captured)
Final Review: fix round 1/1 (2 addressed, 0 open — single-chi badge fallback + E21 chi-ready coverage; !advice reset aiAdviceExpanded + Escape visibility guard)
Final Status: ALL 6 TASKS COMPLETE & VERIFIED (test:gate PASS — 3564 unit + 145 integration + 4 dual-smoke + 10 web e2e smoke). Awaiting human acceptance (MJ-MAN-02/03/04/05/08) and user commit authorization.
