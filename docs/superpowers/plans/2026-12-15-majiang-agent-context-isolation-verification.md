# 验证记录：麻将 Agent 上下文软隔离

> 对应规格：`docs/superpowers/specs/2026-12-15-majiang-agent-context-isolation-design.md`  
> 对应计划：`docs/superpowers/plans/2026-12-15-majiang-agent-context-isolation.md`  
> 门禁：`bash scripts/test/check-agent-domain-isolation.sh`

## 基线（软隔离前，可估）

| 项 | 记录 |
|----|------|
| 典型修 bug 会话 token | 约 1M+（规格结论） |
| 无关路径读取 | 常见扫到 othello / training / models |

## 会话对比（软隔离后，填 2–3 次）

| # | 日期 | 任务简述 | 读过 othello/training/models？ | 大致 token | 备注 |
|---|------|----------|--------------------------------|------------|------|
| 1 | YYYY-MM-DD | | 是/否（次数） | | |
| 2 | YYYY-MM-DD | | | | |
| 3 | YYYY-MM-DD | | | | |

## 回归

| 检查 | 结果 | 日期 |
|------|------|------|
| `bash scripts/test/check-agent-domain-isolation.sh` | PASS / OK: agent domain isolation gate / exit 0 | 2026-12-15 |
| `npm run test:unit` | PASS / 3347 passing (565ms) / exit 0 | 2026-12-15 |
| `npm run majiang:web:e2e` | PASS / smoke pass=8 fail=0 / exit 0 | 2026-12-15 |

备注：Human ruling A applied to gate whitelist（非注释行才计入）。

## 收口判定

- [ ] 无关路径读取接近 0
- [ ] 跑偏阅读相对基线明显下降（经验：一半以上）
- [ ] 麻将测试/e2e 仍可跑
- [ ] 确认可逆（知悉去掉屏蔽行即可恢复）

若不达标：另开「物理分仓」评估 spec（规格 §7），**不要**在本验证文件里实施搬家。
