# Task 6 Review — Web 开关贴槽（U1）

**Reviewer:** task-scoped gate (read-only)  
**Date:** 2026-12-18  
**Verdict:** Spec ✅ · Quality **Pass**（带 Important）

## Spec checklist

| 约束 | 结果 | 证据 |
|---|---|---|
| 主文案「托管」，非「立直」主标签 | ✅ | `index.html` 可见标签为「托管」；合同测禁整页 HTML `/立直/`；`title` 按 brief 保留「听牌后可托管」（非主标签） |
| 只读快照 `autoHost` / `canEnableAutoHost` | ✅ | adapter 透传 Boolean；UI 无向听自算 |
| 未可开灰显：`!canEnable && !autoHost` → disable | ✅ | `el.disabled = model.autoHost ? false : !canOn` + `.is-disabled` |
| 已开可关 | ✅ | `autoHost` 时 `disabled=false` |
| 托管中禁手牌出牌点击 | ✅ | `canDiscard` 含 `!hosting`；`btn.disabled \|\| hosting`；click early-return；键盘 Enter 同步挡 |
| 提交 `auto_host` + `enabled` | ✅ | `submitAutoHost` → handler；`api-bridge` 校验 boolean 并写 `body.enabled`；demo handler 翻标志 |
| 不改 core | ✅ | diff 仅 proto + `web-table-v3` 合同；无 `src/majiang/core/` |
| 不提交 | ✅ | report Commits: none |
| 合同测红→绿 | ✅ | report：`托管` 2 passing；`auto-host` 11 passing |

## Quality

贴槽与 brief 对齐；禁点双路径（指针 + 键盘）；失败回滚 checkbox + toast。无多余抽象。`api-bridge` 与 Task 5/计划 commit 清单一致。

## Findings

### Critical

无。

### Important

1. **`.hand-head` 从 sr-only / 移动端 `display:none` 改为可见 flex** — 为让开关可点是必要的，但改变手牌区占位；report 已披露「U2 再收视觉」。冲顶前须人工看一眼桌面/窄屏，不挡本任务门禁。
2. **验收仅为源码/HTML 字符串合同** — 符合 brief Step 1；未跑浏览器交互。真实灰显/禁点/失败回弹依赖后续 e2e 或人验（自动化 ≠ 视觉冲顶）。

### Notes（非门禁）

- `styles.css` 注释含「立直城」；合同只扫 HTML，与「主标签勿立直」不冲突。
- mocha 内联 CJS 与前 Task 一致；不据此判 ❌。

## Gate decision

**Pass** — 可收口 Task 6。
