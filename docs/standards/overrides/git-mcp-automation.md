# 项目覆盖：Git 自动化

> 覆盖对象：`standards/global/common/vcs/git-mcp-automation.md`。基线的拉取传输优先级（SSH 优先、提交前先查状态、无法快进则停）仍适用；以下为本仓增补。

1. **提交后推送**：提交成功后立即推送到当前分支上游（默认 `origin`），并反馈 commit hash 与推送结果；推送失败不得静默跳过。
2. **自动提交前提**：自动提交除满足基线与 `commit-policy.md` 外，还须有用户要求或本仓自动化任务合同授权（见 `overrides/commit-policy.md` 第 1 条）。
