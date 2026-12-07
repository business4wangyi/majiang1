# 人工验收规范（必须人工测试的场景）

> **定位**：把「必须人工测试」从口号落为可执行规则。本文是 [testing-quality.md](testing-quality.md) 的强制配套正文。  
> **适用范围**：麻将 Web UI 及其他棋类 Web 界面；纯 `core` 逻辑走自动化。  
> **长清单（给人签字）**：[docs/testing/manual-test-checklist.md](../../docs/testing/manual-test-checklist.md)——**禁止在本文件复制整表**，避免双事实源。  
> **证据口径**：与 [docs/product/caps/majiang-webui-acceptance-stages.md](../../docs/product/caps/majiang-webui-acceptance-stages.md) 第 0 节一致。

## 1. 分工与硬规则

| 层 | 管什么 | 入口 / 证据 | 能证明什么 | 不能证明什么 |
| --- | --- | --- | --- | --- |
| 单元 / 集成 | 规则、状态机、计分、视图模型映射 | `npm test` / `test:unit`+`test:integration` | 逻辑正确、可重复回归 | 好不好看、顺不顺手 |
| E2E（端到端） | 主链路能否自动走通 | `npm run majiang:web:e2e` / `e2e:full` | 流程不断、状态转换正确 | 真人手感、辨识度、等待体感 |
| 视觉金标 | 画面有没有悄悄变样 | `npm run majiang:web:visual` | 像素未回退 | 画面是否好看、是否毕业 |
| **人工验收** | 真人能不能顺畅、舒服、可信地玩完 | 真人按清单签字 + 证据 | 手感、观感、触控、体感 | 规则逻辑正确性 |

**硬规则：**

1. **自动化通过 ≠ 人工验收通过**；功能自动化通过 ≠ 视觉冲顶通过。
2. **Agent 不得自批人工项**：只可准备环境、证据与记录模板，不得把 `MJ-MAN-*` 写成「通过」。
3. 人工项**未执行 = 未通过**；能力未落地时只能记**阻塞**（见清单 MJ-MAN-11）。
4. 结论必须留痕到清单记录字段；只留在聊天里视为未执行。

## 2. 判定规则：什么样的场景必须人工测

| # | 判据（可操作问法） | 典型例子 |
| --- | --- | --- |
| P1 | 通过标准主语是「看得清 / 像真桌 / 顺手 / 不焦虑」→ 必须人工 | 牌面辨识度、四方空间感 |
| P2 | 用了 fixture、`?acceptance=1`、冻结倒计时、固定帧 → 被掩盖部分必须人工 | 真实倒计时体感 |
| P3 | 真实手指触控、误触、弱光 → 必须人工（真机优先） | 移动端热区 |
| P4 | 结论取决于时间感觉 → 必须人工 | AI 等待、动画时长 |
| P5 | 自动化只覆盖样本 → 样本外至少人眼确认一次 | 长局后段、流局观感 |
| P6 | 失败代价是「不信任产品」→ 必须人工 | 假死感、分差看不懂 |

**反向豁免**：能写成确定断言的规则对错、分数算术、非法动作拒绝——一律走自动化，不得塞进人工清单。

## 3. 场景清单入口

完整 `MJ-MAN-01`…`MJ-MAN-11` 表格、执行流程与记录模板见：

→ [docs/testing/manual-test-checklist.md](../../docs/testing/manual-test-checklist.md)

## 4. 人工证据触发表

改动路径命中下表时，PR 必须提示对应编号；Agent **只提示编号、不代签**。未触发不要求。可用 `bash scripts/test/check_manual_test_scope.sh`。

| 改动路径（关键词匹配） | 触发编号 |
| --- | --- |
| `docs/majiang/web-ui-prototype/` 或 U2/牌面/布局/动效 | MJ-MAN-02、03、04、05、08（按实际裁剪） |
| 结果层 / Result / `stage-b-w7-result` | MJ-MAN-07 |
| AI 节奏 / 等待提示 | MJ-MAN-06 |
| 倒计时 / 动画 / tick / `remainingMs` | MJ-MAN-04 |
| 异常恢复 / abort / 断线 | MJ-MAN-11 |
| 波次收官 / 发版 / 封顶文档 | MJ-MAN-01、09、10；（未落地时）11 |

与 [testing-quality.md](testing-quality.md) 触发表保持同口径；若冲突以 testing-quality 提交前清单 + 本表编号为准，改时两处同批更新。

## 5. 缺陷回流与人闸门关系

| 缺陷类型 | 去向 |
| --- | --- |
| 能写成确定断言 | 转 `tests/**` 或 e2e 场景，并回填清单「对应自动化」列（改 docs 清单） |
| 只能由人判 | 记入 CAP 账本或脊骨差距表，绑定 MJ-MAN 编号 |
| 能力未落地 | 记阻塞；不得宣称通过 |

人闸门（`scripts/agent_io/prompts/human-gate.md.tmpl`）、阶段 A/B、冲顶 C-* 与本文互补：任一通过都不自动推出其余通过。详见清单文档与产品验收表。
