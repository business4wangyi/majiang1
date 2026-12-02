# 共享研发规范

本目录是跨 IDE 共享的研发规范入口，避免规则耦合在单一 IDE 私有目录中。共享规则的上游正文源是总仓 AIRules，通过子模块引用；本目录承载引读、本仓专属正文与覆盖。

## 子模块锁定

| 项 | 值 |
| --- | --- |
| 路径 | `standards/global/` |
| 远程 | `git@github.com:fzq2016/AIRules.git` |
| 锁定提交 | `4804d33`（registry `1.6.0`） |
| 锁定标签 | `v1.6.0-rules-agent-exploration-ponytail`（已推总仓远程，指向上述提交） |

协作者拉取：`git submodule update --init --recursive`，并启用提交校验钩子：`git config core.hooksPath .githooks`（每台电脑一次）。

## 优先级（高 → 低）

1. 仓库根 `AGENTS.md`
2. `docs/standards/overrides/`（对共享基线的本仓覆盖）
3. `docs/standards/rules/`（含 E0）与 `docs/product/`
4. `docs/standards/testing/`
5. `standards/global/` 子模块共享基线
6. `.cursor/rules/*.mdc` 等 IDE 薄入口

## 规则来源清单

| 本地文件 | 来源 | 说明 |
| --- | --- | --- |
| `rules/commit-policy.md` | 子模块 `common/vcs/commit-policy.md` + `overrides/commit-policy.md` | E0；本地入口含覆盖指引 |
| `rules/git-mcp-automation.md` | 子模块 `common/vcs/git-mcp-automation.md` + `overrides/git-mcp-automation.md` | 拉取以子模块为准，推送为本仓增补 |
| `rules/security-baseline.md` | 子模块 `common/security/security-baseline.md` + `overrides/security-baseline.md` | 本仓 Web/游戏增补在正文与覆盖中 |
| `rules/mermaid-rules.md` | 子模块 `common/docs/mermaid-rules.md` | 本地为摘要，疑难深读子模块 |
| `rules/code-exploration-discipline.md`、`rules/agent-tool-discipline.md`、`rules/ponytail.md` | 子模块 `common/agent/*` | 仅引读，不拷贝正文 |
| `rules/desktop-commander-mcp-priority.md` | 子模块 `common/mcp/legacy/*` | 已废弃（两边一致） |
| `rules/communication-for-beginners.md`、`rules/development.md`、`rules/superpowers-artifacts.md`、`testing/*`、`docs/product/delivery-flow.md` | 本仓专属（project_unique） | 总仓无对应篇，保留本地，不迁 overrides |

## 同步流程（总仓更新时）

1. 在子模块内拉取并选定新提交/标签，更新本页「子模块锁定」与各文件 `submodulePin`。
2. 逐篇对比带 `source:` 的文件：基线变化先看子模块 diff，再决定是否调整 `overrides/`。
3. 跑规则链审计并记录到 `rule-evolution.md` 变更记录。

## 规则分级

| tier | 含义 | 落点 |
| --- | --- | --- |
| **E0** | 强制 MUST Read | `commit-policy` / `communication-for-beginners` / `delivery-flow` |
| **R1** | 触发或常用 | `development` / `security` / `testing` / `git` / `mermaid` 等 |
| **触发表** | 按任务装载 | [`rules/index.md`](rules/index.md) |

## 规范索引

- 任务触发表：`docs/standards/rules/index.md`
- 研发分层：`docs/standards/rules/development.md`
- 提交判定：`docs/standards/rules/commit-policy.md`
- Git 自动化：`docs/standards/rules/git-mcp-automation.md`
- Spec / Superpowers 产物入库：`docs/standards/rules/superpowers-artifacts.md`
- 安全红线：`docs/standards/rules/security-baseline.md`
- 沟通与决策卡：`docs/standards/rules/communication-for-beginners.md`
- Mermaid：`docs/standards/rules/mermaid-rules.md`
- 长任务工具：`docs/standards/rules/desktop-commander-mcp-priority.md`
- 测试质量：`docs/standards/testing/quality.md`
- 规则演进：`docs/standards/rule-evolution.md`
- **定封顶落地流程**：`docs/product/delivery-flow.md`

## 使用约定

- `AGENTS.md`、`.cursor/rules/*.mdc` 只做引读，不重复正文
- 新增/升级规则：先改触发表 + `rule-evolution.md`，再改薄入口
- 日常门禁：`project-standards-governance` 的 `gate` / `scan` / `fit`
