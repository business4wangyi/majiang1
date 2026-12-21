# Task 1 Review — 快照字段 · `autoHost` / `canEnableAutoHost`

**Reviewer role:** task-scoped gate（非 merge review）  
**Base:** `7bf41401aa2c0ce1d9726f1da819efe530629c66`  
**Head:** WORKING_TREE（未提交）  
**Inputs:** `task-1-brief.md`、`task-1-report.md`、`task-1-review-package.md`、设计 SSOT `docs/superpowers/specs/2026-12-18-majiang-auto-host-design.md`

---

## 1. Spec compliance：✅

对照 Task 1 brief + 全局硬约束，本任务范围内**无缺口**。

| 要求 | 结论 |
|------|------|
| `TableSnapshot.autoHost` / `canEnableAutoHost` | ✅ 接口已加；builder 默认 `?? false` |
| `BuildTableSnapshotOptions` 可选注入 | ✅ |
| Session `private autoHost = false` | ✅ |
| `computeCanEnableAutoHost`：向听=0 且未终局 | ✅ `ENDED → false`；否则 `RuleEngine.calculateShanten(human) === 0` |
| `getTableSnapshot` 注入两字段 | ✅ Session 权威出口 |
| 测试：默认 `autoHost=false` + `canEnableAutoHost` 为 boolean | ✅ brief 原文落地 |
| 不改 `src/majiang/core/` 胡/碰/杠公式；core 不知托管 | ✅ diff 仅 session + 测试 |
| 不把人类改成 `AIPlayer` / 不混 `AUTO_PLAY_MODE` | ✅ |
| UI 只读快照；本任务不做 UI / 托管环 / meta-action | ✅ |
| 不提交 | ✅ 无 commit |

**相对 brief 的偏离（合规认可）：**  
brief 写 `getHumanPlayer()`；实现改为 `find(HUMAN)`，无人类时返回 `false`。必要：`getHumanPlayer` 在 auto（4 AI）会抛错，打断全部快照出口（报告已证 `MJ-ACC-SNAP-01`）。语义与「可开托管」一致，且不违反规格「向听=0 且未终局」。

**明确不在本任务验收内（不算缺口）：**  
`auto_host` 元动作、托管环、`view-model-adapter.js` 默认快照补字段、验收项 1–5 / 与开关一致性（属后续 Task；验收 #6 的「与开关一致」待开关落地）。

---

## 2. Task quality：**Approved**

实现最小、TDD 路径清晰，偏离有根因与回归证据。无 Critical / Important。

### Critical

（无）

### Important

（无）

### Minor

1. **测试未断言 `canEnableAutoHost` 具体真假**  
   仅校验「有 boolean」。符合 brief Step 1，但听牌夹具下未钉死期望值；Task 2 开关用例会覆盖，本任务可接受。

2. **测试文件含未使用 import**  
   `GameState` / `PlayerType` / `RuleEngine` / `SessionActionError` 来自 brief 骨架预留，本用例未用。可随后续 Task 用上或删掉，不挡门。

3. **原型 `createDefaultTableSnapshot` 尚未补字段**  
   实现者已标 Concerns；Task 1 文件清单未要求。UI Task 接时务必补，否则原型默认对象缺字段。

---

## 3. 门禁结论

| 维度 | 裁决 |
|------|------|
| Spec compliance | ✅ |
| Task quality | **Approved**（Minor only） |

**Gate：** Task 1 可通过，进入下一 Task。无需返工。
