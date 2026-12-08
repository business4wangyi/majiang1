# 研发规则与协作约定

> **R1** — 改 `src/**` / 分层 / 跨游戏模块时 **MUST Read**。  
> 任务装载：Cursor `.cursor/rules` 受管规则 + 本目录 overrides；产品主轴见 `docs/product/product-ui-delivery-axis.md`；定封顶施工见 `docs/product/delivery-flow.md`。

## 适用范围
- 适用于本仓库中的开发、重构、测试、文档与提交流程。
- 不包含业务运行规则（例如麻将胡牌判定等运行时规则）；运行时规则仍在各游戏 `core/`。

## 分层硬约束
- 统一形态：`core`（纯规则）→ `strategy`（AI）→ `ui`（表现）→ 适配/工具。
- **UI / Web 不得重写** `core` 权威判定（胡、吃、碰、杠、胜负）。
- 多游戏并存时，改动优先落在目标游戏目录，禁止无必要的跨游戏耦合。

## 规范来源（当前生效）
- 总体架构与模块分层：`docs/ARCHITECTURE.md`
- 麻将目录结构约定：`docs/majiang/FOLDER_STRUCTURE.md`
- 黑白棋目录结构约定：`docs/othello/FOLDER_STRUCTURE.md`
- 井字棋架构决策：`docs/tic-tac-toe/ARCHITECTURE_DECISION.md`
- 井字棋目录结构与用户流程：`docs/tic-tac-toe/FOLDER_STRUCTURE.md`、`docs/tic-tac-toe/MVP_USER_GUIDE.md`
- 云端自动化与交付流程：`docs/cloud-automation/CLOUD_DEVELOPMENT_AUTOMATION_GUIDE.md`、`docs/cloud-automation/SETUP_GUIDE.md`、`docs/cloud-automation/DEPLOYMENT_GUIDE.md`
- 产品主轴（PRD→UI→开发→验证→交付）：`docs/product/product-ui-delivery-axis.md`
- 定封顶施工（脊骨/波次，主轴第 3–5 阶段）：`docs/product/delivery-flow.md`
- Git / 提交：`commit-policy.md`、`git-mcp-automation.md`
- Desktop Commander：`desktop-commander-mcp-priority.md`

## 入口文件职责约束
- IDE 入口文件（如 `AGENTS.md`、`.cursor/rules/*.mdc`）只做引读和冲突处理声明，不重复整段规范正文。
- 共享规范以 Cursor 受管 `90-*`（AIRules 投影）为准；本仓专属在 `.cursor/rules-sources/` 与 `docs/product/`。

## 冲突处理原则
1. 以 Cursor `.cursor/rules`（含 `91-*` 本仓覆盖）为准；`AGENTS.md` 仅占位指向。
2. 同一层级冲突时，优先采用作用域更小、更具体的规则。
3. 遇到高风险操作，优先采用更保守规则并记录理由。
