# Final re-review — Important #1 soft-stick fix

**Date:** 2026-12-18  
**Scope:** Scoped re-review of final-fix wave vs Important #1 only  
**Inputs:** `final-fix-report.md`, `final-fix-review-package.md`, live `game-session.ts` / `auto-host.test.ts`

---

## Finding Important #1

**Verdict: ADDRESSED**

| Check | Result |
| --- | --- |
| `autoHost===true` 时人手 peng/chi/discard/hu/pass 经 `applyAction` | 拒绝：`SessionActionError` 400「托管中请先关闭托管」（元动作分支之后、合法校验之前） |
| 关托管仍可走 `auto_host` | 是：`action.id === 'auto_host'` 先于拒绝门 |
| 托管环不被自阻断 | 是：`runAutoHostLoop` / `tryAutoHostOneStep` 走 `applyHuman*`，不经 `applyAction` |
| 与 spec 拒绝路径一致 | 是：不采用人手覆盖 + 环重入 |
| 回归 | 有：`托管中拒绝人手 peng/discard；关托管仍可关`（指纹不变、`autoHost` 仍 true、可关） |

根因路径（托管中人手碰 → 只 `advanceAi`、不重入托管环 → soft-stick）在 Session 入口被切断；无需 UI 禁条也能防卡死。

---

## New findings in fix diff

- **Critical:** 无  
- **Important:** 无  

（门控为全量非元动作拒绝；测试抽样 peng/discard，覆盖面足够，不升格为 Important。）

---

## Overall

Important #1 **ADDRESSED**。本波修复 diff **无新增 Critical/Important**。可过本项。
