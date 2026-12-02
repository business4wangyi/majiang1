# 项目覆盖：提交判定

> 覆盖对象：`standards/global/common/vcs/commit-policy.md`（E0 基线）。基线其余条款（中文主题、type 表、规模建议）仍适用；以下与基线冲突时以本文件为准。

1. **默认不主动提交**：覆盖基线「满足条件且用户未拒绝时执行提交」。本仓默认不主动 `commit`，除非用户要求或本仓自动化任务合同明确授权。
2. **提交后必须推送**：基线未要求推送。本仓每次 `commit` 成功后 MUST `git push` 到当前分支上游（默认 `origin`），推送失败须报告原因，不得只提交不推送。
3. **产物入库差异**：`docs/superpowers/{specs,plans}`、`.superpowers/sdd/` 等可管理产物允许提交（见 `docs/standards/rules/superpowers-artifacts.md`）；`.superpowers` 运行时态（`state/`、`.last-token`、`*.pid`、`*.log` 等）禁止提交。
