# 代码探索纪律（引读）

> **R1** — 探索源码 / 改码前 **MUST Read** 本引读，再深读子模块正文。
> - **source**: `standards/global/common/agent/code-exploration-discipline.md`
> - **submodulePin**: `4804d33`（registry 1.6.0；tag `v1.6.0-rules-agent-exploration-ponytail`）

本文件不承载正文。要点：先定位再读取、限量 Read（约 80~160 行窗口）、够用即停。

**本仓裁决**：与 `agent-tool-discipline.md` 在 CodeGraph 优先级上表述不一致时，以本篇（1.6.0 新增）为准——路径/符号不明且需调用链时才用 CodeGraph，整轮最多 1~2 次；路径已知改用精确搜索 + 限量 Read。
