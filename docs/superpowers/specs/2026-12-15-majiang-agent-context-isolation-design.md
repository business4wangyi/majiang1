# 设计：麻将 Agent 上下文隔离（软隔离优先）

> **状态**：待用户审阅  
> **日期**：2026-12-15  
> **类型**：架构评估 + 落地设计（本文件首期不强制改运行时；落地以 `.cursorignore` / 规则入口为主）  
> **背景决策**：近 1–2 季度主战场 = 几乎只做麻将产品（UI / bug / 验收）；黑白棋与训练基本冻结  
> **相关路径**：`src/majiang/`、`tests/majiang/`、`docs/majiang/`、`docs/product/`、`.cursor/`  
> **规范**：`91-superpowers-artifacts`、`91-majiang-hard-boundaries`、`91-commit-policy-override`

## 1. 问题

单仓同时承载麻将、黑白棋、井字棋与大量训练流水线。修麻将 bug 时 Agent 会话常达 **1M+ token**。需要判断：是否应把多游戏从工程中物理分拆、与训练解耦。

## 2. 现状结论（已查证）

```mermaid
graph TB
  subgraph Mono["当前单仓 majiang1"]
    MJ["麻将 src/majiang"]
    OT["黑白棋 src/othello"]
    TR["训练 scripts/training + models"]
    DOC["docs 与产品交付主轴"]
    RUL[".cursor 规则与技能"]
  end
  MJ -.->|"几乎无引用"| OT
  MJ -->|"仅 MCTS 接口"| AI["src/ai/common"]
  RUL -->|"每轮注入"| Agent["Agent 会话"]
  DOC -->|"探索范围"| Agent
  Mono -->|"检索面过大"| Agent
```

| 事实 | 观察 |
|------|------|
| 游戏间源码依赖 | 极弱：麻将几乎不 import 黑白棋 |
| npm 脚本 | 约 118 个，其中黑白棋/训练相关约 77 个 |
| 麻将自身规模 | `src/majiang` 约 2.3 万行（core + strategy + ui 为主） |
| Agent 固定开销 | always 规则 + 产品/验收/技能链；仓库无 `.cursorignore` |

**判定：** 1M+ token 的主因是「仓级上下文过宽 + Agent 广搜广读 + 麻将交付链本身重」，**不是**「训练被编译进麻将」。物理分仓有帮助，但不是性价比最高的第一步。

## 3. 目标与非目标

### 3.1 目标

- 修麻将 bug / 做 UI 时，Agent 默认只接触麻将产品相关路径与规则子集。
- 黑白棋、训练脚本、`models/`、云端训练文档默认不进入检索与上下文。
- 隔离必须分钟级可逆，不改运行时行为、不改 git 历史。

### 3.2 非目标（本阶段不做）

- 不拆 git 仓、不迁历史、不改游戏运行时架构。
- 不删除训练或其他游戏代码（仅对 Agent「隐身」）。
- 不承诺单次修 bug 的绝对 token 上限（以相对基线对比）。

### 3.3 成功标准

| 指标 | 可观察验收 |
|------|------------|
| 无关路径 | 典型麻将修 bug 会话中，对 `othello` / `models` / `training` 的读取接近 0 |
| Token | 相对当前 1M+ 基线，跑偏阅读相关开销明显下降（经验目标：砍掉一半以上跑偏阅读） |
| 回归 | 仍可正常跑麻将相关单测与 `majiang:web:e2e` 等脚本 |
| 可逆 | 去掉屏蔽行 / 小规则即可恢复全仓可见 |

## 4. 方案对比与选型

| 方案 | 做法 | Token 收益 | 成本 | 本期 |
|------|------|------------|------|------|
| **1. 软隔离** | `.cursorignore` + 规则/入口瘦身 + 会话域约定 | 高、立刻 | 低 | **采用** |
| 2. 仓内分包 | npm/pnpm workspace 分 package | 中 | 中 | 暂缓 |
| 3. 物理分仓 | 麻将产品仓 vs 训练/他游仓 | 高且稳 | 高 | 条件触发后手 |

**推荐理由：** 源码已近解耦；先砍 Agent 可见面，比搬家仓库更快验证降本。

## 5. 软隔离落地设计

### 5.1 路径屏蔽（新增 `.cursorignore`）

**默认屏蔽：**

- `src/othello/`
- `src/tic-tac-toe/`
- `src/ai-assistant/`
- `scripts/training/`
- `models/`
- `docs/othello/`
- `docs/tic-tac-toe/`
- `docs/cloud-automation/`
- `logs/`、`output/`、`.tmp/`、`dist/`（若尚未被有效忽略）

**默认保留（白名单，勿误屏蔽）：**

- `src/majiang/`、`tests/majiang/`、`docs/majiang/`
- `docs/product/`（当前交付相关）
- `docs/superpowers/`、`docs/testing/`、`docs/requirements/`（验收与过程产物）
- `scripts/test/` 中麻将相关脚本
- `src/ai/common/`（麻将 MCTS / AlphaZero 仍可能引用）
- `src/shared/`（体积小；确认无用后再收）

### 5.2 规则与入口

| 动作 | 说明 |
|------|------|
| always 维持「通用纪律 + 麻将硬边界」 | 不把 H5/训练类规则升为 always |
| 改写 `AGENTS.md` | 默认任务域 = 麻将产品；碰训练/他游须用户明示 |
| 可选 always 小规则 | 一条短禁令：禁止主动探索 othello / training / models |
| 工作习惯 | 会话开场声明域；大改用 git worktree；训练另开显式会话 |

### 5.3 验证方式

连续 2–3 次典型麻将 UI/规则 bug 修复后对比：

1. 无关路径命中次数  
2. 单次会话大致 token（相对 1M+ 基线）  
3. 麻将测试/e2e 是否仍可跑通  

## 6. 风险与回滚

| 风险 | 缓解 | 回滚 |
|------|------|------|
| 屏蔽过宽，缺依赖 | 白名单 `src/ai/common`、`src/shared`、产品/验收文档 | 从 `.cursorignore` 去掉对应行 |
| 误以为训练被删 | `AGENTS.md` 写明「隐身 ≠ 删除」 | 无需代码回滚 |
| always 禁令过长反增 token | 禁令规则极短 | 删除该规则文件 |
| 软隔离后 token 仍过高 | 按指标观察后再议分仓 | 升级评估方案 3，不强迫立刻拆 |

**原则：** 软隔离分钟级可逆；不改运行时、不改 git 历史。

## 7. 物理分仓触发条件（后手）

同时满足再议方案 3：

1. 软隔离已稳，但会话仍经常破既定阈值；  
2. 麻将需要独立发版 / 独立 CI；  
3. 训练侧有人长期并行修改，冲突变多。  

分仓时建议边界：`majiang-product`（core/session/ui/docs/product/tests）与 `games-training`（othello/tic-tac-toe/training/models/cloud-automation）；共享仅抽取真正稳定的 `ai/common` 接口包。

## 8. 实施切片（批准后进入计划）

1. 新增 `.cursorignore`（按 §5.1）  
2. 更新 `AGENTS.md` 默认任务域说明  
3. （可选）新增极短 always 禁令规则  
4. 用 2–3 次真实麻将修 bug 会话做前后对比记录  
5. 若指标不达标，另开「物理分仓」评估 spec，不在本文件范围内实施搬家  

## 9. 硬不做

- 本期不删、不迁 `src/othello` / `models` / 训练脚本  
- 不把分包或分仓当作修麻将 bug 的前置条件  
- UI 仍不得重写 `src/majiang/core/` 权威判定（既有硬边界）  
