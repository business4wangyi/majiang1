# Task 2 Review — 元动作 `auto_host` 开/关（尚无托管环）

**Reviewer role:** task-scoped gate（非 merge review）  
**Base:** after-task-1 snapshot  
**Head:** WORKING_TREE（未提交）  
**Inputs:** `task-2-brief.md`、`task-2-report.md`、`task-2-review-package.md`

---

## 1. Spec compliance：✅

对照 Task 2 brief + 全局硬约束，本任务范围内**无缺口**。

| 要求 | 结论 |
|------|------|
| `auto_host` 为 Session 元动作，不入 core legal action 表 | ✅ core 无 `auto_host`/`autoHost`；分支不查 `availableActions` |
| `SessionActionInput.enabled?: boolean` | ✅ |
| `applyAction` 开头、校验 `availableActions` **之前**分支 | ✅ L217–218，早于 `fingerprint()` / `allowed` |
| 开：仅 `computeCanEnableAutoHost()`；否则 400、不脏写 | ✅ `applyAutoHostMeta` + 非法开用例钉 fingerprint / `autoHost=false` |
| 关：仅 `autoHost===true`；否则 400 | ✅ `auto_host already off` |
| 开成功立刻反映快照；**不**跑托管环 | ✅ `this.autoHost=true` → `getTableSnapshot()`；环为注释占位 |
| 元动作须在 fingerprint「无变化 400」之前 return | ✅ 早 return，关托管不会落到 L241–243 |
| 不改 `src/majiang/core/` | ✅ diff 仅 session + 测试 |
| 不提交 | ✅ 报告 Commits: none |
| brief 三例测试落地 | ✅ 未开不自动胡 / 非法开 400 / 可开关 |

**相对 brief 的偏离（合规认可）：**  
RED/GREEN 用内联 CJS Mocha 而非 brief 的 `npx mocha -r ts-node/register`（同 Task 1，Node 22 ESM）。断言级证据充分，不挡门。

**明确不在本任务验收内：**  
`runAutoHostLoop`、环接通后终局/关托管语义（Task 3/4）、UI。

---

## 2. Task quality：**Approved**

实现与 brief 私有方法原文一致；早分支正确豁免 fingerprint；TDD 三例齐全。无 Critical / Important。

### Critical

（无）

### Important

（无）

### Minor

1. **`enabled` 非 boolean / 已关再关** 无独立用例  
   `applyAutoHostMeta` 有分支，brief Step 1 未要求；开关幸福路径已覆盖。可后续补一行，不挡门。

2. **「未开时能胡不自动终局」未调用 `auto_host`**  
   符合 brief 原文（基线断言）；真正「开后不自动胡」由「已听时可开关」间接保证（Task 2 无环）。

3. **单文件 mocha 命令仍易走 ESM**  
   报告 Concerns #1；与 Task 1 相同，验证路径已有替代，不挡门。

---

## 3. 门禁结论

| 维度 | 裁决 |
|------|------|
| Spec compliance | ✅ |
| Task quality | **Approved**（Minor only） |

**Gate：** Task 2 可通过，进入下一 Task。无需返工。
