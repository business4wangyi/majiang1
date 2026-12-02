# 项目覆盖：安全红线

> 覆盖对象：`standards/global/common/security/security-baseline.md`。基线通用条款（禁止硬编码、配置外置、日志脱敏、破坏性操作须确认）仍适用；以下为本仓（Node/TS/Web + 游戏）增补，详见 `docs/standards/rules/security-baseline.md` 第 2、3 节。

1. **Web/XSS**：外部内容进 HTML/模板前转义或白名单；禁止默认 `eval` 动态执行不可信字符串；诊断接口仅本地/受控环境。
2. **游戏核心边界**：UI/适配层不得绕过 `src/*/core/` 权威判定伪造合法动作；密钥只走 GitHub Secrets / 环境注入，不写仓库内 YAML。
