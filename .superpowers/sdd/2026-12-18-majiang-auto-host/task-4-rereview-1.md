# Task 4 Re-review — Fix round 1

**Reviewer:** task-scoped gate (read-only)  
**Date:** 2026-12-18  
**Base:** `task-4-review.md` Important → fix report Round 1/5 + `task-4-fix1-review-package.md`

## Finding verdicts

| # | Severity | Finding | Verdict | Evidence |
|---|---|---|---|---|
| 1 | Important | `ting-peng-ready` 抽空牌山 → 开托管恒 `ended`；关停 / 开后字段断言空转；需非终局路径证明关停 | **ADDRESSED** | 新增 `ting-off-ready`：同听/可碰不可胡，**不抽空牌山**，响应窗只给 `PENG`（无 `PASS`）。`tryAutoHostOneStep` 在 `WAITING_ACTION` 仅代 `hu`/`pass`，故开托管后环代不了步、停在未终局。`关托管` 与字段例均改用该夹具，并强制 `phase !== ended` + `autoHost true→false` + fingerprint 静止。`ting-peng-ready` 仍抽空，专测自动过。 |

## New Critical / Important breakage

**无。**

- 夹具只改 pending 允许动作，不改 core；生产环仍不代碰。
- 关停停在「仅碰响应窗」而非「须人手 discard」——相对 §9.3 原文偏窄，但是对 Finding #1「非终局关停」的充分修复，不构成新破损。

## Overall

**Pass** — Finding #1 ADDRESSED；无新 Critical/Important；可收口本 fix round。
