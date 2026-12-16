# 麻将 Agent 上下文软隔离 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 用 `.cursorignore` + `AGENTS.md` 默认任务域 + 极短 always 禁令，让修麻将时 Agent 默认看不到黑白棋/训练等无关路径，且分钟级可逆、不改游戏运行时。

**Architecture:** 不拆仓、不迁代码。软隔离三件套：路径屏蔽（Cursor 检索/索引忽略）→ 入口文案（默认域=麻将）→ 可选 always 短禁令（禁止主动探索）。白名单保留 `src/ai/common/`、`src/shared/`、产品/验收文档与麻将测脚本。验证靠「门禁脚本 + 麻将单测/e2e 冒烟 + 2–3 次真实会话对比表」，不承诺绝对 token 上限。

**Tech Stack:** `.cursorignore`、Cursor rules（`.cursor/rules-sources` → `.cursor/rules/*.mdc`）、`AGENTS.md`、bash 门禁、Mocha 单测、`npm run majiang:web:e2e`

## Global Constraints

- 规格 SSOT：`docs/superpowers/specs/2026-12-15-majiang-agent-context-isolation-design.md`
- **硬不做**：不删、不迁 `src/othello` / `models` / 训练脚本；不改游戏运行时架构；不改 git 历史；不把分包/分仓当作修 bug 前置
- **隐身 ≠ 删除**：文档与规则必须写明
- **白名单勿误屏蔽**：`src/majiang/`、`tests/majiang/`、`docs/majiang/`、`docs/product/`、`docs/superpowers/`、`docs/testing/`、`docs/requirements/`、`scripts/test/`（麻将相关）、`src/ai/common/`、`src/shared/`
- **always 禁令必须极短**（防固定 token 反增）；H5/训练类规则不得升为 always
- UI 仍不得重写 `src/majiang/core/` 权威判定（既有硬边界）
- 提交说明中文；**仅当用户明确要求 commit 才提交**；本仓提交后须 push（见 `91-commit-policy-override`）
- 产物入库：本计划与验证记录属 `docs/superpowers/`，可提交（见 `91-superpowers-artifacts`）
- 物理分仓（规格 §7）**不在本计划范围**；指标不达标时另开评估 spec

---

## File Structure

| 路径 | 职责 |
|------|------|
| `.cursorignore` | Agent 默认路径屏蔽清单（本期主交付） |
| `AGENTS.md` | 默认任务域=麻将；训练/他游须用户明示 |
| `.cursor/rules-sources/majiang-agent-domain.md` | 极短 always 禁令正文 SSOT |
| `.cursor/rules/91-majiang-agent-domain.mdc` | 投影规则；`alwaysApply: true` |
| `scripts/test/check-agent-domain-isolation.sh` | 可重复门禁：屏蔽行齐全 + 白名单未误屏蔽 + AGENTS 关键词 |
| `docs/superpowers/plans/2026-12-15-majiang-agent-context-isolation-verification.md` | 2–3 次会话前后对比记录表 |

```mermaid
flowchart TB
  Spec["规格已批软隔离"] --> Ignore["Task1 cursorignore"]
  Ignore --> Agents["Task2 AGENTS.md"]
  Agents --> Rule["Task3 always短禁令"]
  Rule --> Gate["Task4 门禁脚本"]
  Gate --> Smoke["Task5 麻将冒烟"]
  Smoke --> Log["Task6 会话对比记录"]
  Log --> Decide{"指标达标?"}
  Decide -->|"是"| Done["软隔离收口"]
  Decide -->|"否"| Later["另开物理分仓评估spec"]
```

---

### Task 1: 新增 `.cursorignore`

**Files:**
- Create: `.cursorignore`
- Test: 本任务末用 shell 断言；完整门禁在 Task 4 固化

**Interfaces:**
- Consumes: 规格 §5.1 默认屏蔽 / 白名单
- Produces: 仓库根目录 `.cursorignore`（gitignore 语法）；下列路径被屏蔽，白名单路径**不得**出现在屏蔽列表中

- [ ] **Step 1: 确认当前无 `.cursorignore`（失败才继续写）**

```bash
cd /Users/felix/Desktop/AIUse/majiang/majiang1
if [ -f .cursorignore ]; then
  echo "FAIL: .cursorignore already exists — review before overwrite"
  exit 1
fi
echo "OK: no .cursorignore yet"
```

Expected: `OK: no .cursorignore yet`。若已存在，先 diff 内容，禁止盲覆盖。

- [ ] **Step 2: 写入 `.cursorignore`（完整内容如下，勿增删规格外的业务源码目录）**

创建 `.cursorignore`：

```gitignore
# Agent 软隔离：默认隐藏非麻将产品面（隐身 ≠ 删除）
# SSOT: docs/superpowers/specs/2026-12-15-majiang-agent-context-isolation-design.md

# 其他游戏
src/othello/
src/tic-tac-toe/
src/ai-assistant/

# 训练与模型
scripts/training/
models/

# 非麻将文档
docs/othello/
docs/tic-tac-toe/
docs/cloud-automation/

# 运行产物 / 噪音目录
logs/
output/
.tmp/
dist/
```

- [ ] **Step 3: 断言屏蔽行存在且白名单未误入**

```bash
cd /Users/felix/Desktop/AIUse/majiang/majiang1
test -f .cursorignore
for p in \
  'src/othello/' \
  'src/tic-tac-toe/' \
  'src/ai-assistant/' \
  'scripts/training/' \
  'models/' \
  'docs/othello/' \
  'docs/tic-tac-toe/' \
  'docs/cloud-automation/' \
  'logs/' \
  'output/' \
  '.tmp/' \
  'dist/'
do
  rg -n -F -- "$p" .cursorignore >/dev/null || { echo "FAIL: missing $p"; exit 1; }
done
for p in \
  'src/majiang/' \
  'tests/majiang/' \
  'docs/majiang/' \
  'docs/product/' \
  'docs/superpowers/' \
  'docs/testing/' \
  'docs/requirements/' \
  'scripts/test/' \
  'src/ai/common/' \
  'src/shared/'
do
  if rg -n -F -- "$p" .cursorignore >/dev/null; then
    echo "FAIL: whitelist path must not be ignored: $p"
    exit 1
  fi
done
echo "OK: .cursorignore shield/whitelist"
```

Expected: `OK: .cursorignore shield/whitelist`

- [ ] **Step 4: Commit（仅用户要求时）**

```bash
git add .cursorignore
git commit -m "$(cat <<'EOF'
chore: 新增 .cursorignore 软隔离非麻将路径

EOF
)"
git push
```

---

### Task 2: 改写 `AGENTS.md` 默认任务域

**Files:**
- Modify: `AGENTS.md`（全文替换占位内容）
- Test: shell 关键词断言

**Interfaces:**
- Consumes: 规格 §5.2；Task 1 已存在 `.cursorignore`
- Produces: `AGENTS.md` 明确「默认域=麻将产品」「训练/他游须明示」「隐身≠删除」

- [ ] **Step 1: 写入失败断言（当前仍是占位，应缺关键词）**

```bash
cd /Users/felix/Desktop/AIUse/majiang/majiang1
rg -n '默认任务域|隐身 ≠ 删除|须用户明示' AGENTS.md && { echo "UNEXPECTED: already updated"; exit 1; }
echo "OK: AGENTS.md still placeholder — ready to update"
```

Expected: `OK: AGENTS.md still placeholder — ready to update`

- [ ] **Step 2: 用以下全文替换 `AGENTS.md`**

```markdown
# 智能体入口

规则以 Cursor `.cursor/rules`（含受管 `90-*` 与本仓 `91-*`）为准；本文件只约定**默认任务域**，不承载规则正文。

## 默认任务域 = 麻将产品

近季度主战场是麻将产品（UI / bug / 验收）。未特别说明时：

- 优先只碰：`src/majiang/`、`tests/majiang/`、`docs/majiang/`、`docs/product/`、`docs/superpowers/`、`docs/testing/`
- 可引用共享：`src/ai/common/`、`src/shared/`（确认需要再用）
- **不要主动探索**：`src/othello/`、`src/tic-tac-toe/`、`src/ai-assistant/`、`scripts/training/`、`models/`、`docs/othello/`、`docs/tic-tac-toe/`、`docs/cloud-automation/`

碰训练、黑白棋、井字棋或其他游戏时，**须用户明示**。另开显式会话；大改可用 git worktree。

## 隐身 ≠ 删除

仓库用 `.cursorignore` 对 Agent「隐身」非麻将面；代码仍在仓内，不是删除，也不是物理分仓。回滚：去掉对应屏蔽行 / 删除 `91-majiang-agent-domain` 即可。
```

- [ ] **Step 3: 验证关键词**

```bash
cd /Users/felix/Desktop/AIUse/majiang/majiang1
rg -n '默认任务域|隐身 ≠ 删除|须用户明示|src/majiang/' AGENTS.md
test "$(rg -c '须用户明示' AGENTS.md)" -ge 1
echo "OK: AGENTS.md domain text"
```

Expected: 命中上述关键词；打印 `OK: AGENTS.md domain text`

- [ ] **Step 4: Commit（仅用户要求时）**

```bash
git add AGENTS.md
git commit -m "$(cat <<'EOF'
docs: AGENTS.md 约定默认任务域为麻将产品

EOF
)"
git push
```

---

### Task 3: 极短 always 禁令规则

**Files:**
- Create: `.cursor/rules-sources/majiang-agent-domain.md`
- Create: `.cursor/rules/91-majiang-agent-domain.mdc`
- Test: 行数上限 + frontmatter 断言

**Interfaces:**
- Consumes: 规格 §5.2「可选 always 小规则」；Task 2 域约定
- Produces: `alwaysApply: true` 的短规则；正文（不含 frontmatter）建议 ≤ 20 行

- [ ] **Step 1: 写规则源（SSOT）**

创建 `.cursor/rules-sources/majiang-agent-domain.md`：

```markdown
# 默认任务域（麻将）

> **E0** — 未特别说明时 MUST 遵守。隐身 ≠ 删除。

1. **默认只探索**：`src/majiang/`、`tests/majiang/`、`docs/majiang/`、`docs/product/`、麻将相关验收文档。
2. **禁止主动探索**：`src/othello/`、`src/tic-tac-toe/`、`src/ai-assistant/`、`scripts/training/`、`models/`、`docs/cloud-automation/` 及对应他游文档。
3. **例外**：用户明示训练/他游任务；或确认需要时读 `src/ai/common/`、`src/shared/`。
```

- [ ] **Step 2: 写投影 `.mdc`（always）**

创建 `.cursor/rules/91-majiang-agent-domain.mdc`：

```markdown
---
description: 默认任务域=麻将；禁止主动探索 othello/training/models（E0）
alwaysApply: true
generatedFrom: .cursor/rules-sources/majiang-agent-domain.md
managedBy: ide-rules-sync
projectionMode: full
---

<!-- projection:full generated; do not edit -->

# 默认任务域（麻将）

> **E0** — 未特别说明时 MUST 遵守。隐身 ≠ 删除。

1. **默认只探索**：`src/majiang/`、`tests/majiang/`、`docs/majiang/`、`docs/product/`、麻将相关验收文档。
2. **禁止主动探索**：`src/othello/`、`src/tic-tac-toe/`、`src/ai-assistant/`、`scripts/training/`、`models/`、`docs/cloud-automation/` 及对应他游文档。
3. **例外**：用户明示训练/他游任务；或确认需要时读 `src/ai/common/`、`src/shared/`。
```

- [ ] **Step 3: 断言 always + 极短**

```bash
cd /Users/felix/Desktop/AIUse/majiang/majiang1
test -f .cursor/rules-sources/majiang-agent-domain.md
test -f .cursor/rules/91-majiang-agent-domain.mdc
rg -n 'alwaysApply: true' .cursor/rules/91-majiang-agent-domain.mdc
BODY_LINES=$(wc -l < .cursor/rules-sources/majiang-agent-domain.md | tr -d ' ')
test "$BODY_LINES" -le 20 || { echo "FAIL: rule body too long ($BODY_LINES)"; exit 1; }
echo "OK: always domain rule short ($BODY_LINES lines)"
```

Expected: `OK: always domain rule short (N lines)` 且 N ≤ 20

- [ ] **Step 4: Commit（仅用户要求时）**

```bash
git add .cursor/rules-sources/majiang-agent-domain.md \
  .cursor/rules/91-majiang-agent-domain.mdc
git commit -m "$(cat <<'EOF'
chore: 新增麻将默认任务域 always 短禁令

EOF
)"
git push
```

---

### Task 4: 固化门禁脚本

**Files:**
- Create: `scripts/test/check-agent-domain-isolation.sh`
- Test: 直接执行该脚本（exit 0）

**Interfaces:**
- Consumes: Task 1–3 产物路径与关键词
- Produces: 可重复检查命令：`bash scripts/test/check-agent-domain-isolation.sh`

- [ ] **Step 1: 先跑「期望失败」探测（脚本尚不存在）**

```bash
cd /Users/felix/Desktop/AIUse/majiang/majiang1
if [ -f scripts/test/check-agent-domain-isolation.sh ]; then
  echo "UNEXPECTED: script already exists"
  exit 1
fi
echo "OK: ready to add gate script"
```

Expected: `OK: ready to add gate script`

- [ ] **Step 2: 写入门禁脚本**

创建 `scripts/test/check-agent-domain-isolation.sh`：

```bash
#!/usr/bin/env bash
# 麻将 Agent 软隔离门禁：.cursorignore + AGENTS.md + always 短规则
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

fail() { echo "FAIL: $*" >&2; exit 1; }

test -f .cursorignore || fail "missing .cursorignore"
test -f AGENTS.md || fail "missing AGENTS.md"
test -f .cursor/rules-sources/majiang-agent-domain.md || fail "missing rules-sources"
test -f .cursor/rules/91-majiang-agent-domain.mdc || fail "missing 91-majiang-agent-domain.mdc"

SHIELDS=(
  'src/othello/'
  'src/tic-tac-toe/'
  'src/ai-assistant/'
  'scripts/training/'
  'models/'
  'docs/othello/'
  'docs/tic-tac-toe/'
  'docs/cloud-automation/'
  'logs/'
  'output/'
  '.tmp/'
  'dist/'
)
for p in "${SHIELDS[@]}"; do
  grep -F -q -- "$p" .cursorignore || fail "cursorignore missing $p"
done

# Human ruling A: whitelist checks non-comment lines only (not naive full-file
# grep -F), so SSOT comments like `# SSOT: docs/superpowers/...` do not false-fail.
WHITELIST=(
  'src/majiang/'
  'tests/majiang/'
  'docs/majiang/'
  'docs/product/'
  'docs/superpowers/'
  'docs/testing/'
  'docs/requirements/'
  'scripts/test/'
  'src/ai/common/'
  'src/shared/'
)
for p in "${WHITELIST[@]}"; do
  if grep -F -- "$p" .cursorignore | grep -vE '^[[:space:]]*(#|$)' | grep -q .; then
    fail "whitelist must not be ignored: $p"
  fi
done

grep -q '默认任务域' AGENTS.md || fail "AGENTS.md missing 默认任务域"
grep -q '隐身 ≠ 删除' AGENTS.md || fail "AGENTS.md missing 隐身 ≠ 删除"
grep -q '须用户明示' AGENTS.md || fail "AGENTS.md missing 须用户明示"

grep -q 'alwaysApply: true' .cursor/rules/91-majiang-agent-domain.mdc \
  || fail "domain rule must be alwaysApply"
BODY_LINES=$(wc -l < .cursor/rules-sources/majiang-agent-domain.md | tr -d ' ')
test "$BODY_LINES" -le 20 || fail "domain rule body too long ($BODY_LINES)"

echo "OK: agent domain isolation gate"
```

- [ ] **Step 3: 赋权并执行**

```bash
cd /Users/felix/Desktop/AIUse/majiang/majiang1
chmod +x scripts/test/check-agent-domain-isolation.sh
bash scripts/test/check-agent-domain-isolation.sh
```

Expected: `OK: agent domain isolation gate`；exit code 0

- [ ] **Step 4: Commit（仅用户要求时）**

```bash
git add scripts/test/check-agent-domain-isolation.sh
git commit -m "$(cat <<'EOF'
test: 增加 Agent 软隔离门禁脚本

EOF
)"
git push
```

---

### Task 5: 麻将回归冒烟（证明未改运行时）

**Files:**
- Read-only / 执行：`package.json` scripts；不改游戏源码
- Test: 单测子集 + e2e smoke

**Interfaces:**
- Consumes: 无新 API；仅验证软隔离文件不破坏麻将测试入口
- Produces: 冒烟通过记录（粘贴命令输出摘要到 PR/聊天即可）

- [ ] **Step 1: 再跑软隔离门禁**

```bash
cd /Users/felix/Desktop/AIUse/majiang/majiang1
bash scripts/test/check-agent-domain-isolation.sh
```

Expected: `OK: agent domain isolation gate`

- [ ] **Step 2: 麻将相关单测（unit tier）**

```bash
cd /Users/felix/Desktop/AIUse/majiang/majiang1
npm run test:unit
```

Expected: exit 0（与改前一致；本计划未改 `src/majiang`）

- [ ] **Step 3: Web e2e smoke**

```bash
cd /Users/felix/Desktop/AIUse/majiang/majiang1
npm run majiang:web:e2e
```

Expected: exit 0。若环境缺浏览器依赖，记录阻塞原因，不得假装通过；可先保证 Step 2 + 门禁绿，e2e 标为环境待补。

- [ ] **Step 4: Commit（本任务通常无文件变更；跳过）**

无代码可提交则跳过。若仅有本地日志，**禁止**把 `logs/`、截图噪音强行入库。

---

### Task 6: 会话对比验证记录（规格 §5.3）

**Files:**
- Create: `docs/superpowers/plans/2026-12-15-majiang-agent-context-isolation-verification.md`
- Modify（可选）: 规格文首状态改为「软隔离已落地，观察中」——仅当用户确认规格可改状态时

**Interfaces:**
- Consumes: 规格 §3.3 / §5.3 指标；Task 1–5 已落地
- Produces: 可填写的 2–3 次会话对比表；收口判定勾选框

- [ ] **Step 1: 创建验证记录模板**

创建 `docs/superpowers/plans/2026-12-15-majiang-agent-context-isolation-verification.md`：

```markdown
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
| `bash scripts/test/check-agent-domain-isolation.sh` | | |
| `npm run test:unit` | | |
| `npm run majiang:web:e2e` | | |

## 收口判定

- [ ] 无关路径读取接近 0
- [ ] 跑偏阅读相对基线明显下降（经验：一半以上）
- [ ] 麻将测试/e2e 仍可跑
- [ ] 确认可逆（知悉去掉屏蔽行即可恢复）

若不达标：另开「物理分仓」评估 spec（规格 §7），**不要**在本验证文件里实施搬家。
```

- [ ] **Step 2: 把 Task 5 冒烟结果填进「回归」表（能填的先填）**

人工/Agent 将门禁与 `test:unit` / e2e 的日期与通过与否写入上表。会话三行留给后续真实修 bug 会话补全（本 Task 不伪造 token 数字）。

- [ ] **Step 3: 自检模板无占位漏洞**

```bash
cd /Users/felix/Desktop/AIUse/majiang/majiang1
test -f docs/superpowers/plans/2026-12-15-majiang-agent-context-isolation-verification.md
rg -n '门禁|收口判定|物理分仓' \
  docs/superpowers/plans/2026-12-15-majiang-agent-context-isolation-verification.md
bash scripts/test/check-agent-domain-isolation.sh
echo "OK: verification template + gate"
```

Expected: `OK: verification template + gate`

- [ ] **Step 4: Commit（仅用户要求时）**

```bash
git add docs/superpowers/plans/2026-12-15-majiang-agent-context-isolation-verification.md \
  docs/superpowers/plans/2026-12-15-majiang-agent-context-isolation.md
git commit -m "$(cat <<'EOF'
docs: 落地 Agent 软隔离计划与验证记录模板

EOF
)"
git push
```

---

## Self-Review（写计划时已核对）

| 规格条目 | 对应任务 |
|----------|----------|
| §5.1 `.cursorignore` | Task 1 |
| §5.2 `AGENTS.md` | Task 2 |
| §5.2 可选 always 短禁令 | Task 3 |
| §5.3 / §3.3 验证与成功标准 | Task 5–6 |
| §6 可逆 / 白名单 | Task 1 白名单断言 + Task 4 门禁 |
| §7 物理分仓后手 | Task 6 收口；明确不在本计划实施 |
| §9 硬不做 | Global Constraints |

无 TBD/「类似 Task N」占位；类型/路径名在任务间一致（`91-majiang-agent-domain`、`check-agent-domain-isolation.sh`）。

---

## 执行说明

落地顺序必须 Task 1 → 2 → 3 → 4 → 5 → 6。Task 6 的「会话三行」依赖真实麻将修 bug，可跨会话补全；门禁与冒烟不过则不得宣称软隔离成功。
