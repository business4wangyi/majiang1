# 项目覆盖：提交判定

> 覆盖对象：受管 `90-commit-policy`（AIRules `common/vcs/commit-policy.md`）。基线其余条款仍适用；冲突时以本文件为准。

1. **默认不主动提交**：本仓默认不主动 `commit`，除非用户要求或本仓自动化任务合同明确授权。
2. **提交后必须推送**：每次 `commit` 成功后 MUST `git push` 到当前分支上游（默认 `origin`），推送失败须报告原因，不得只提交不推送。
3. **产物入库差异**：`docs/superpowers/{specs,plans}`、`.superpowers/sdd/` 等可管理产物允许提交（见 `superpowers-artifacts.md`）；`.superpowers` 运行时态（`state/`、`.last-token`、`*.pid`、`*.log` 等）禁止提交。
