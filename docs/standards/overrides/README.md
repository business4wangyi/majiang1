# 项目覆盖（overrides）

本目录只放**本仓对总仓共享规则的差异**，不放整篇正文拷贝。

## 引用链与优先级

```text
AGENTS.md（本仓硬边界）
  > docs/standards/overrides/（本文件目录：对共享规则的差异）
  > docs/standards/rules/ + docs/product/（本仓专属正文 project_unique）
  > standards/global/（AIRules 子模块，共享基线，锁定提交见 docs/standards/README.md）
  > IDE 薄入口（.cursor/rules、.codex、.augment）
```

- 共享规则先读 `docs/standards/rules/*.md` 的本地入口，再按其 `source:` 深读子模块正文。
- 本目录文件与子模块正文冲突时，以本目录为准，并在文件中写明覆盖哪一条。
- 本仓专属规则（沟通、交付流程、产物入库、测试等，总仓没有对应篇）属 `project_unique`，保留在 `docs/standards/rules/` 与 `docs/product/`，不迁入本目录，避免打断 `AGENTS.md` 与触发表现有引用。

## 当前覆盖清单

| 覆盖文件 | 覆盖对象（子模块） | 差异要点 |
| --- | --- | --- |
| `commit-policy.md` | `common/vcs/commit-policy.md` | 默认不主动提交；提交后必须推送；superpowers 产物可提交、运行时态禁止 |
| `git-mcp-automation.md` | `common/vcs/git-mcp-automation.md` | 提交后必须推送并反馈推送结果 |
| `security-baseline.md` | `common/security/security-baseline.md` | Web/XSS 与游戏 core 边界的本仓补充 |
