# 测试文档入口

本目录放**给人看、可跨项目参考**的测试说明；Agent 强制执行的细则仍以 Cursor 规则投影为准，避免双事实源。

| 文档 | 用途 |
| --- | --- |
| [自动档覆盖验证报告](./auto-coverage-verification.md) | 四门自动档 + e2e full + nightly 汇总（PASS/defer/排除）；**非**人工或视觉毕业 |
| [麻将仓测试规则与流程 Playbook](./majiang-testing-rules-playbook.md) | 四层架构、门禁映射、规则拆分、与 iOS 参考仓差异 |
| [广东麻将局内常规范式验收清单](./guangdong-mahjong-convention-checklist.md) | 副露角位、动作显隐、鸣后抬牌等桌感门禁（`GD-CONV-*`）；**非**冲顶竞品档 |
| [必须人工测试场景清单](./manual-test-checklist.md) | 真机/感官场景签字清单（本仓实例） |

## 规则 SSOT（细则正文）

| 层级 | 路径 | 说明 |
| --- | --- | --- |
| 通用原则 | [`.cursor/rules/90-workflow-testing-quality.mdc`](../../.cursor/rules/90-workflow-testing-quality.mdc) | 金字塔、自动/人工档、四层、夹具原则；覆盖 H5 投影中「旅程→集成」旧口径 |
| 本仓落点 | [`.cursor/rules/91-testing-quality.mdc`](../../.cursor/rules/91-testing-quality.mdc) | 落点、命令、门禁映射、冻结规则、E2E 写法、提交前清单、触发表 |
| 本仓规则源 | [`.cursor/rules-sources/testing-quality.md`](../../.cursor/rules-sources/testing-quality.md) | 改本仓细则只改此文件，再投影到 `91-*.mdc` |
| 人工判定源 | [`.cursor/rules-sources/manual-acceptance.md`](../../.cursor/rules-sources/manual-acceptance.md) | P1–P6 与不代签；长清单在本目录 |
| 资源索引 | [`tests/README.md`](../../tests/README.md) | 夹具/金标/目录落位（只登记不复制） |

## 常用命令

| 目的 | 命令 |
| --- | --- |
| 单元 | `npm run test:unit` |
| 集成 | `npm run test:integration` |
| 本地总门禁（对齐 CI 硬门禁） | `bash scripts/test/verify_test_gate.sh` |
| E2E smoke | `npm run majiang:web:e2e` |
| 人工路径提示 | `bash scripts/test/check_manual_test_scope.sh` |
