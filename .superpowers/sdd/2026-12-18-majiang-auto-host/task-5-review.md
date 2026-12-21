# Task 5 Review — API bridge 透传 `enabled`

## Verdict
**Spec ✅** — quality: good (minimal, mirrors discard)

## Spec checklist
| Constraint | Result |
| --- | --- |
| bridge `auto_host` → `body.enabled` | ✅ exact brief Step 3 |
| validate `typeof payload.enabled === "boolean"` | ✅ reject + makeError |
| no unrelated lobby diffs in Task 5 delta | ✅ only bridge + test |
| `api-server.ts` untouched when cast already ok | ✅ |
| no commit | ✅ report + HEAD unchanged for this task |
| failing→passing contract test | ✅ `1 passing` (re-ran) |

## Critical
None.

## Important
1. **源码合同偏松**：`/enabled/` 也会命中 `cfg.enabled`（bridge-config）；真正闸门靠 `/auto_host/`。brief 指定此测且 report 已披露；后续若加 HTTP 级测可收紧，本任务不阻塞。

## Notes
- Diff 与 discard/chi 分支风格一致；无多余抽象。
- 工作区另有 session/snapshot 等既有改动，不属 Task 5 包内 diff。
