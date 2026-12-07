# 自动档覆盖验证报告

> **队列**：`majiang-auto-test-gap` · **切片**：`TEST-COV-REPORT`（cov-report）  
> **验证日**：2026-12-07（本地，证据见 `output/agent-io/queues/majiang-auto-test-gap/GATE-RUN.md`）  
> **范围**：四层自动档硬门禁子集 + E2E full + dual nightly；**不含**人工签字与视觉冲顶毕业判定。

## 总判定

| 项 | 结论 |
| --- | --- |
| **自动档覆盖验证** | **PASS**（本报告所指命令均 exit 0） |
| **番种专测补缺** | **已闭合**（`TEST-WC-GAP`：大四喜、门前清专测已入库） |
| **声明性缺口（非失败）** | E17（abort）catalog **defer=1**，full 套件计 defer 不计红 |
| **人工档（MJ-MAN-*）** | **未验证、未代签** |
| **视觉冲顶 / 金标毕业** | **未验证、未宣称** |

**一句话**：在排除人工签字、视觉冲顶与 AlphaZero/性能铺测的前提下，单元+集成+dual-smoke+e2e smoke（总门禁）、e2e full（含 E17 defer）与 dual nightly 均已跑绿；原 AUDIT 番种缺口已由后续刀补齐。

## 验证范围与命令映射

```mermaid
flowchart LR
  subgraph HARD["硬门禁 verify_test_gate"]
    U["单元 test:unit"]
    I["集成 test:integration"]
    DS["dual-smoke"]
    ES["e2e smoke E01-E08"]
  end
  subgraph EXT["队列加验 TEST-GATE"]
    EF["e2e full E01-E18"]
    N["dual nightly"]
  end
  subgraph OUT["本报告排除"]
    MAN["MJ-MAN 人工"]
    VIS["visual 冲顶"]
    AZ["AlphaZero 铺测"]
  end
  U --> I --> DS --> ES
  EF --> E17["E17 defer"]
  HARD --> PASS["自动档 PASS"]
  EXT --> PASS
```

| 层 / 阶段 | 命令 | 结果摘要 | 对齐 |
| --- | --- | --- | --- |
| 单元 | `npm run test:unit`（经总门禁） | 3345 passing | CI `unit-integration` 子集 |
| 集成 | `npm run test:integration`（经总门禁） | 69 passing | 同上 |
| 双表面 smoke | `npm run majiang:dual:smoke` | pass=4 skip=0 fail=0 | CI `dual-smoke` |
| E2E smoke | `npm run majiang:web:e2e` | pass=8 fail=0 defer=0 | CI `web-e2e-smoke` |
| **总门禁** | `bash scripts/test/verify_test_gate.sh` | **exit 0**，收尾 `verify_test_gate: PASS` | `.github/workflows/test-gate.yml` 硬 job |
| E2E full | `npm run majiang:web:e2e:full` | pass=17 fail=0 **defer=1** skip=0 | 独立于 PR 硬 smoke；E17 声明 defer |
| Dual nightly | `npm run majiang:dual:nightly` | pass=1（MJ-ACC-CLI-02）skip=0 fail=0 | 挂测档，非 PR 阻断 |

## PASS 证据（2026-12-07）

细节耗时与 JSON 摘要见队列产物：

- [GATE-RUN.md](../../output/agent-io/queues/majiang-auto-test-gap/GATE-RUN.md)
- 运行时报告（不入库）：`.tmp/acceptance/majiang-dual-smoke.json`、`.tmp/acceptance/majiang-dual-nightly.json`

队列完成标记：`output/agent-io/queues/majiang-auto-test-gap/done/TEST-AUDIT.json`、`TEST-WC-GAP.json`、`TEST-GATE.json`。

## 缺口与 defer（≠ 门禁失败）

| 编号 | 类型 | 说明 | 处理口径 |
| --- | --- | --- | --- |
| AUDIT 番种专测 | **已修复** | 曾缺 `big-four-winds`、`concealed-hand` 专测 | `TEST-WC-GAP` 新增两文件；`test:unit` 绿 |
| **E17** | **覆盖 defer** | 无真 abort API；catalog `defer: true` | `e2e:full` 计 defer，**不算红**；真 abort 对齐 `MJ-MAN-11` 人工档 |
| 视觉金标 | **未跑** | `majiang:web:visual` / `regression:web` | 金标防回退；与冲顶毕业分离 |
| 每日回归 | **未在本队列复跑** | `npm run regression:daily` | 与 PR 门禁互补；见 `daily-regression.yml` |

## 明确排除项（禁止本报告代批）

| 排除 | 原因 | 权威 |
| --- | --- | --- |
| **MJ-MAN 人工验收** | 自动化通过 ≠ 真人签字；Agent 不得自批 | [manual-test-checklist.md](./manual-test-checklist.md)、`91-manual-acceptance` |
| **视觉冲顶** | 功能 e2e 通过 ≠ 像素金标 ≠ 冲顶毕业 | `tests/README.md` §4、`verify_test_gate.sh` 提示 |
| **AlphaZero / 性能工具铺测** | 本队列合同仅补缺番种 + 门禁验证 | `scripts/agent_io/queues/majiang-auto-test-gap.json` |

## 审计追溯

| 刀 | 产物 | 要点 |
| --- | --- | --- |
| TEST-AUDIT | [AUDIT.md](../../output/agent-io/queues/majiang-auto-test-gap/AUDIT.md) | 初始缺口与排除项登记 |
| TEST-WC-GAP | `tests/majiang/win-conditions/win-conditions_{big-four-winds,concealed-hand}.test.ts` | 番种专测对齐 detector 正反例 |
| TEST-GATE | [GATE-RUN.md](../../output/agent-io/queues/majiang-auto-test-gap/GATE-RUN.md) | 三门禁命令 exit 0 |
| TEST-COV-REPORT | 本文件 | 汇总 PASS / defer / 排除 |

## 复现（仅自动档）

```bash
bash scripts/test/verify_test_gate.sh
npm run majiang:web:e2e:full
npm run majiang:dual:nightly
```

视觉与人工请另按 [tests/README.md](../../tests/README.md) 与人工清单执行；**不得**将上述三条命令的通过视为人工或视觉毕业。