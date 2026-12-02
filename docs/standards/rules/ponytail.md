# Ponytail 精简开发（引读）

> **R1** — 写代码前 **SHOULD Read** 本引读，再深读子模块正文。Ponytail 指「先问要不要做、能不能复用，再写最少代码」的工作方式。
> - **source**: `standards/global/common/agent/ponytail.mdc`
> - **submodulePin**: `4804d33`（registry 1.6.0；tag `v1.6.0-rules-agent-exploration-ponytail`）

本文件不承载正文。要点：复用已有 > 标准库 > 原生能力 > 已装依赖 > 一行实现 > 最少新代码；修 Bug 找根因并查全部调用方。

**本仓例外**：信任边界校验、安全、无障碍、可能丢数据的错误处理不得为省代码省略（与子模块正文一致）。
