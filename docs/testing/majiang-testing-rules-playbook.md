# 麻将仓测试规则与流程 Playbook（结构说明）

> **定位**：说明本仓「规则怎么拆、层怎么分、门禁怎么跑、文档放哪」，方便对照 iOS 参考仓与跨项目移植。  
> **非 SSOT**：细则条文以 Cursor 规则为准；本文只描述**结构与可移植决策**，不复制整份规则正文。

## 1. 一句话结论

本仓对齐「**通用原则规则 + 本仓落点规则 + 人工清单文档 + 脚本/CI 门禁**」：单元 / 集成 / E2E / 人工四层有落点；自动档硬门禁为 Stage1（单元+集成）→ Stage1b（双表面 smoke）→ Stage2（E2E smoke）。

```mermaid
flowchart TB
  subgraph RULES["规则层 Cursor"]
    R90["90-workflow-testing-quality 通用原则"]
    R91["91-testing-quality 本仓落点"]
    RMAN["91-manual-acceptance 人工判定"]
  end
  subgraph DOCS["文档层 docs/testing"]
    PB["本 Playbook"]
    MAN["manual-test-checklist 人工签字"]
  end
  subgraph CODE["工程落点"]
    U["单元 tests"]
    I["集成 test-tiers + integration/"]
    E["E2E majiang-web-e2e"]
  end
  subgraph GATE["门禁"]
    G["verify_test_gate 与 CI test-gate"]
  end
  R90 --> R91
  R91 --> U
  R91 --> I
  R91 --> E
  R91 --> RMAN
  RMAN --> MAN
  PB -.-> R91
  U --> G
  I --> G
  E --> G
```

## 2. 四层测什么（可移植定义）

| 层 | 测什么 | 不测什么 | 本仓落点示例 |
| --- | --- | --- | --- |
| 单元 | 单模块逻辑、规则、计分边界 | 跨模块协作、整页 UI 旅程 | `tests/majiang/win-conditions/` 等未登记文件 |
| 集成 | 跨模块协作、桥接往返、契约联动 | 页面进入/导航等用户可见旅程 | `test-tiers.js` 清单；新增进 `tests/*/integration/` |
| E2E | 页面进入、导航、关键路径走通 | 真人手感、视觉冲顶毕业 | `scripts/test/majiang-web-e2e*.js` |
| 人工 | 辨识度、触控、体感、语气等 | 自动档已覆盖的状态断言 | `docs/testing/manual-test-checklist.md` |

**口径收敛**：用户可见旅程默认归 **E2E**，不要写成 Integration。  
（H5 栈投影 `90-h5-workflow-testing-quality` 仍有「旅程→集成」旧表述；**以本仓 `90-workflow-testing-quality` + `91-testing-quality` 为准**。）

## 3. 规则怎么拆

| 文件角色 | 本仓做法 | 移植建议 |
| --- | --- | --- |
| 通用原则 | `90-workflow-testing-quality` ← `rules-sources/workflow-testing-quality.md` | 金字塔、Mock、自动/人工、四层、夹具原则 |
| 项目落点 | `91-testing-quality` ← `rules-sources/testing-quality.md` | 路径、命令、门禁映射、冻结、E2E 写法、PR 清单、触发表 |
| 人工判定 | `91-manual-acceptance` | P1–P6、不代签；长表不放规则 |
| 人工清单 | `docs/testing/manual-test-checklist.md` | 给人填的签字表 |
| 结构说明 | **本文** | 改细则改规则源，不改本文当第二正文 |
| 资源索引 | `tests/README.md` | 只登记不复制资产 |

## 4. 门禁怎么映射（四层 → 多阶段）

本地：`scripts/test/verify_test_gate.sh`；CI：`.github/workflows/test-gate.yml`。

| 阶段 | 内容 | 对应层 |
| --- | --- | --- |
| Stage1 | `test:unit` + `test:integration` | 单元 + 集成 |
| Stage1b | `majiang:dual:smoke` | 双表面烟雾（硬门禁） |
| Stage2 | `majiang:web:e2e` | E2E smoke |
| 观察 | `majiang:web:visual`（CI 不阻断） | 视觉金标 |
| 人工 | MJ-MAN 签字 | 人工 |

集成**没有**单独 stage 名，执行并入 Stage1。

## 5. 本仓关键文件地图

| 类别 | 路径 |
| --- | --- |
| 通用原则源 | `.cursor/rules-sources/workflow-testing-quality.md` |
| 本仓落点源 | `.cursor/rules-sources/testing-quality.md` |
| 人工判定源 | `.cursor/rules-sources/manual-acceptance.md` |
| E2E 矩阵源 | `.cursor/rules-sources/majiang-web-e2e-matrix.md` |
| 分层事实源 | `scripts/test/test-tiers.js` |
| 本地总门禁 | `scripts/test/verify_test_gate.sh` |
| 人工路径提示 | `scripts/test/check_manual_test_scope.sh` |
| CI 门禁 | `.github/workflows/test-gate.yml` |
| 资源索引 | `tests/README.md` |
| 人工签字清单 | `docs/testing/manual-test-checklist.md` |

## 6. 已收口的政策（移植时建议照抄决策）

1. **旅程归属**：页面/导航/关键路径 → E2E；集成只做跨模块与桥接。  
2. **集成落点冻结**：新集成进 `tests/*/integration/`；历史清单文件可暂留根下。  
3. **E2E 写法**：catalog 登记；稳定锚点；临时截图不当金标。  
4. **夹具**：造局夹具唯一事实源在 session；禁止复制到 `tests/`。  
5. **人工**：触发表按路径提示；Agent 不代签。  
6. **提交前清单**：见 `91-testing-quality` 内「提交前检查清单」。

## 7. 相对 iOS 参考仓的差异（摘要）

| 维度 | iOSAIDemo | 本仓 |
| --- | --- | --- |
| 技术栈 | Xcode / XCTest / UITests | Mocha + Playwright-core Web |
| 总门禁脚本 | `verify_sim_overall.sh`（build→demoTests→UITests） | `verify_test_gate.sh`（对齐 CI test-gate） |
| 集成落点 | `demoTests/Integration/` + 类名 | `tests/*/integration/` + `test-tiers.js` |
| 契约夹具 | `contracts/fixtures/` | session 造局 ID + `tests/fixtures/` 静态数据 |
| 人工编号 | M1–M5 / X* | MJ-MAN-01…11 |
| 通用原则文件名 | `90-ios-workflow-testing-quality` | `90-workflow-testing-quality`（并覆盖 H5 旧旅程口径） |

## 8. 细则入口（SSOT）

- 通用：[90-workflow-testing-quality.mdc](../../.cursor/rules/90-workflow-testing-quality.mdc)
- 本仓：[91-testing-quality.mdc](../../.cursor/rules/91-testing-quality.mdc)
- 人工判定：[91-manual-acceptance.mdc](../../.cursor/rules/91-manual-acceptance.mdc)
- 人工清单：[manual-test-checklist.md](./manual-test-checklist.md)
