# 测试与质量保障规范（本仓落点）

> **适用范围**：本仓库游戏模块、训练/评估脚本、UI/CLI 适配层与文档驱动的验收。  
> **规范定位**：本仓落点 SSOT（单一事实源），投影为 `91-testing-quality`。通用原则见 [workflow-testing-quality.md](./workflow-testing-quality.md)（`90-workflow-testing-quality`）。  
> **项目依据**：`npm test` ← `scripts/test/run-mocha-cjs.js` 装载 `tests/**/*.test.ts`；栈为 Mocha + Chai + Sinon + ts-node；Web E2E 为 `playwright-core` + 系统 Chrome。  
> **给人看的结构说明**：[docs/testing/majiang-testing-rules-playbook.md](../../docs/testing/majiang-testing-rules-playbook.md)（非细则副本，勿双写正文）。

## 测试架构（四层）

```mermaid
flowchart TB
  subgraph RULES["规则层"]
    R90["90 通用原则"]
    R91["91 本仓落点"]
  end
  subgraph LAYERS["四层"]
    U["单元 tests 未登记文件"]
    I["集成 test-tiers 与 integration 目录"]
    E["E2E scripts test majiang-web-e2e"]
    M["人工 docs testing manual-test-checklist"]
  end
  subgraph GATE["门禁"]
    G["verify_test_gate 与 CI test-gate"]
  end
  R90 --> R91
  R91 --> U
  R91 --> I
  R91 --> E
  R91 --> M
  U --> G
  I --> G
  E --> G
  M -.-> S["真人签字"]
```

**用户可见旅程归属（口径收敛）**：

- 页面进入、导航跳转、关键路径走通 → **E2E**（`npm run majiang:web:e2e` / `e2e:full`）。
- 集成层只覆盖跨模块协作、桥接往返、契约联动；**禁止**把整页旅程写成 Integration。

| 层 | 落点 | 命名 / 过滤 | 何时新增 |
| --- | --- | --- | --- |
| 单元 | `tests/<game>/**/*.test.ts`（未进集成清单且不在 `integration/`） | `*.test.ts`；牌型可中文描述 | 改 `core`/纯策略/工具、修单模块缺陷 |
| 集成 | 历史：`scripts/test/test-tiers.js` 清单；新增：`tests/<game>/integration/**/*.test.ts`（须可被分层识别） | 新文件放 `integration/`；路径含 `integration/` 即集成层；清单文件名建议含被测边界 | 桥接、session/API、跨模块契约、双表面目录守卫 |
| E2E | `scripts/test/majiang-web-e2e.js` + `majiang-web-e2e-catalog.js`；人读矩阵见 `91-majiang-web-e2e-matrix` | 场景 id `E01`…；runner 名写清路径 | 新增页面入口、导航或关键交互 |
| 人工 | [docs/testing/manual-test-checklist.md](../../docs/testing/manual-test-checklist.md) | `MJ-MAN-*` | 命中下文触发表或波次收官/发版前 |

### 各层运行命令

| 层 | 命令 |
| --- | --- |
| 单元 | `npm run test:unit` |
| 集成 | `npm run test:integration` |
| 单元+集成（本地全量 Mocha） | `npm test` |
| E2E smoke | `npm run majiang:web:e2e` |
| E2E full | `npm run majiang:web:e2e:full` |
| 双表面 smoke | `npm run majiang:dual:smoke` |
| Web 独立回归（含视觉） | `npm run regression:web` |
| 总门禁（本地对齐 CI 硬门禁） | `bash scripts/test/verify_test_gate.sh` |
| 人工范围提示 | `bash scripts/test/check_manual_test_scope.sh`（可传改动路径） |

### 总门禁阶段映射（四层概念 → 脚本/CI 阶段）

**禁止另造第二套门禁口径。** 权威 CI 工作流：`.github/workflows/test-gate.yml`。本地总门禁脚本与之对齐。

| 阶段（脚本/概念） | 内容 | 对应层 |
| --- | --- | --- |
| Stage0 | 可选说明；`npm run build` 暂非硬门槛（既有风险须在提交说明标明） | — |
| Stage1 | `npm run test:unit` + `npm run test:integration`；CI job `unit-integration` | 单元 + 集成 |
| Stage1b | `npm run majiang:dual:smoke`；CI job `dual-smoke` | 跨表面契约烟雾（归自动档硬门禁，概念上贴近集成/双表面，不是 E2E 矩阵全量） |
| Stage2 | `npm run majiang:web:e2e`；CI job `web-e2e-smoke` | E2E（smoke） |
| 观察（非阻断） | `npm run majiang:web:visual`；CI job `web-visual`（`continue-on-error`） | 视觉金标防回退；硬口径仍走本地 `regression:web` |
| 人工 | `MJ-MAN-*` 清单签字 | 人工 |

说明：

- **集成没有独立 CI stage 名称**，执行上并入 Stage1；目录与 `test-tiers` 仍按集成层管理。
- 每日回归 `regression:daily` / `daily-regression.yml` 与 PR 门禁互补，不互相替代。
- 真机/感官不进自动档必过。

### 集成用例落点冻结规则

- **新增**集成测试必须放在 `tests/<game>/integration/`，且能被 `MAJIANG_TEST_TIER=integration` 跑到（路径含 `integration/` 即计入集成层；若仍使用显式清单，须同步登记 `scripts/test/test-tiers.js`）。
- **历史**已在 `tests/<game>/` 根下、仅通过 `INTEGRATION_TEST_FILES` 登记的集成文件**暂保留原位**，不做批量迁移。
- **禁止**继续在 `tests/<game>/` 根目录新增集成性质用例；例外须在 PR 说明原因与回迁计划。
- 分层单一事实源实现：`scripts/test/test-tiers.js`（显式清单 + `integration/` 路径规则）。

### E2E（端到端）写法约定

- 场景在 `majiang-web-e2e-catalog.js` 登记（id / tier / runner / fixture）；人读矩阵同步 `91-majiang-web-e2e-matrix` 规则源。
- 命名体现「页面/路径 + 预期」；优先稳定锚点（`data-testid`、稳定文案、可复现 fixture 态），降低纯延时等待。
- 每条用例聚焦一条用户路径；截图作执行证据附件，**视觉金标**只走 `majiang:web:visual` 既有金标路径，禁止把临时截图当金标提交。
- Web UI **不得**在前端重写 `src/*/core/` 规则判定。

### 夹具与替身约定

| 事项 | 约定 |
| --- | --- |
| 确定性造局夹具唯一事实源 | `src/majiang/session/game-session.ts` 中 `SessionFixtureId` / `MELD_FIXTURE_IDS` 与造局逻辑；经 API 按名注入。**禁止**复制夹具定义到 `tests/` |
| 视觉金标 | `docs/majiang/design-freeze/stage-b-*/` 既有 PNG；有意变更才 `MAJIANG_VISUAL_UPDATE=1`，且须人眼复核 |
| 纯测试静态数据 | `tests/fixtures/`（见该目录 README） |
| 共享构造器 | `tests/majiang/test-utils.ts` 就近维护 |
| 替身 | 单文件内联；多文件共用再提取，不进业务 `src` 正式 API |

## 统一测试资源索引

索引查表与落位决策以 [tests/README.md](../../tests/README.md) 为查找入口（只登记不搬移）。本规则不复制整表，避免双事实源；新增**一类**资源时：先改 `tests/README.md` 登记一行，再落文件。

### 禁止事项

- 禁止把服务端夹具白名单/造局逻辑复制进测试目录当第二事实源。
- 禁止搬迁视觉金标目录导致脚本断链。
- 禁止用自动化通过宣称人工验收或视觉冲顶通过。

## 单元 / 集成内容要求（摘要）

### 单元

- 对象：`src/<game>/core/` 规则与计分、确定性策略、纯工具。
- 胡牌/计分须覆盖正例、反例、边界；优先确定性输入。

### 集成

- 对象：`core+ui` 流程编排、`core+strategy` 适配、session/api/bridge、解析器/外部文件、双表面与目录守卫。
- 明确被测边界；不把长时间训练混入默认回归；控制台输出 stub；单例在 hooks 中重置。

### 断言与可重复性

- 断言业务可观察结果；禁止无意义存在性断言、复制实现再比对、用快照替代规则精确断言。
- 默认回归可重复；随机须固定种子或断言与顺序无关的性质；定时器用假时钟；默认 `npm test` 不依赖网络/密钥/大模型下载。

## 提交前检查清单（PR 可勾选）

涉及测试或行为改动时逐项确认：

- [ ] 用户可见旅程（页面进入/导航/关键路径）写在 E2E（catalog/runner），未误写入集成层
- [ ] 新增集成用例在 `tests/<game>/integration/`（或已说明的历史清单例外）；未在游戏测试根目录新堆集成文件
- [ ] 已知集成随 Stage1（`test:unit`/`test:integration` 或 `verify_test_gate`）跑，未另造第二套门禁口径
- [ ] E2E 场景名/路径清晰；优先稳定锚点；未把临时截图当视觉金标
- [ ] 未复制造局夹具/契约到测试目录；新一类资源已先登记 `tests/README.md`
- [ ] 受影响层已用对应命令或 `bash scripts/test/verify_test_gate.sh` 验证；命中人工触发表时已提示 `MJ-MAN-*` 编号，**未代签**

## 人工测试与触发表

自动档无法诚实证明的场景，按 [必须人工测试场景清单](../../docs/testing/manual-test-checklist.md) 由人执行并签字。判定规则与 Agent 禁令见 [manual-acceptance.md](./manual-acceptance.md)（`91-manual-acceptance`）。

改动路径命中下表时，PR 须提示对应编号（清单 + 证据路径 + 测试人 + 设备）；未触发不要求。**Agent 只提示编号、不代签。**

| 改动路径（关键词匹配） | 触发编号 |
| --- | --- |
| `docs/majiang/web-ui-prototype/` 或 U2/牌面/布局/动效相关 | MJ-MAN-02、MJ-MAN-03、MJ-MAN-04、MJ-MAN-05、MJ-MAN-08（按实际改动裁剪） |
| 结果层 / Result / `stage-b-w7-result` | MJ-MAN-07 |
| AI 节奏 / 等待提示 / strategy 等待展示 | MJ-MAN-06 |
| 波次收官或发版相关文档/封顶 | MJ-MAN-01、MJ-MAN-09、MJ-MAN-10；能力未落地时 MJ-MAN-11 |
| 倒计时 / 动画 / tick / `remainingMs` | MJ-MAN-04 |
| 异常恢复 / abort / 断线恢复 | MJ-MAN-11 |

可用 `bash scripts/test/check_manual_test_scope.sh [path...]` 按路径打印提示编号。

## 文档与其它规范关系

- 人工细则：`91-manual-acceptance`；长清单只在 `docs/testing/manual-test-checklist.md`。
- E2E 矩阵：`91-majiang-web-e2e-matrix`。
- 硬边界：自动化通过 ≠ 视觉冲顶 ≠ 人工通过（`91-majiang-hard-boundaries`）。
- 研发分层：UI 不重写 core（`91-development`）。
