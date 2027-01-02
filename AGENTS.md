# 智能体入口

规则以 Cursor `.cursor/rules`（含受管 `90-*` 与本仓 `91-*`）为准；本文件只约定**默认任务域**，不承载规则正文。

## 默认任务域 = 麻将产品

近季度主战场是麻将产品（UI / bug / 验收）。未特别说明时：

- 优先只碰：`src/majiang/`、`tests/majiang/`、`docs/majiang/`、`docs/product/`、`docs/superpowers/`、`docs/testing/`
- 可引用共享：`src/ai/common/`、`src/shared/`（确认需要再用）
- **不要主动探索**：`src/othello/`、`src/tic-tac-toe/`、`src/ai-assistant/`、`scripts/training/`、`models/`、`docs/othello/`、`docs/tic-tac-toe/`、`docs/cloud-automation/`

碰训练、黑白棋、井字棋或其他游戏时，**须用户明示**。另开显式会话；大改可用 git worktree。

训练、自博弈或长评测开工前，**MUST Read** `.cursor/rules/91-majiang-long-eval-event-monitor.mdc`：先打印进度文件绝对路径，只在事件发生时叫醒，不要定期在聊天里报进度。

## 隐身 ≠ 删除

仓库用 `.cursorignore` 对 Agent「隐身」非麻将面；代码仍在仓内，不是删除，也不是物理分仓。回滚：去掉对应屏蔽行 / 删除 `91-majiang-agent-domain` 即可。
