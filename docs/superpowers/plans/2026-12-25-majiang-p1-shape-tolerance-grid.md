# 麻将 P1 方案 B 好形权重与容差联合网格扫描 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 用 20 组（权重 0~4 × 容差 1~4）各 1 万局的网格评测，判断放宽容差后好形权重能否晋级默认值，并区分收益来源。

**Architecture:** 不改源码。临时评测脚本 `/tmp/majiang-shape/eval-shape.ts` 增加容差参数，后台批量跑 40 次评测，汇总后按设计文档 §3 判定并回填 §5。

**Tech Stack:** ts-node 评测脚本，复用 `scripts/training/majiang/selfplay/evaluate` 与 `stats`（只读引用，不修改）。

## Global Constraints

- 不改 `src/`、`tests/`、`scripts/training/` 任何文件。
- `p1-default-params.ts` 在判定通过并获用户确认前保持 `ukeireTolerance: 0`、`shapeLookahead: 0`。
- 临时评测脚本 `/tmp/majiang-shape/eval-shape.ts` 不入库；必须在仓库根目录运行，并设置 `TS_NODE_PROJECT=tsconfig.json`。
- 晋级门槛：对 3 个现版 P1 的 95% 置信区间下限 > 25%，且对 3 个旧版 AI 胜率 ≥ 39.77%。
- 不提交，除非用户明确授权；提交说明用中文，提交后必须 `git push`。
- `.superpowers/sdd/.gitignore` 的既有未提交改动保持不动。

---

## File Structure

| 文件 | 动作 | 职责 |
|---|---|---|
| `/tmp/majiang-shape/eval-shape.ts` | 修改（不入库） | 接收第 5 个参数容差，输出带 `tolerance` 字段 |
| `docs/superpowers/specs/2026-12-25-majiang-p1-shape-tolerance-grid-design.md` | 修改 | 回填 §5 评测结果 |

---

### Task 1: 评测脚本支持容差并跑完网格

**Files:**
- Modify: `/tmp/majiang-shape/eval-shape.ts`（整文件替换）

**Interfaces:**
- Consumes: `evaluate`、`seedRange`（`scripts/training/majiang/selfplay/evaluate`）；`challengerWinRate`（`.../stats`）；`DEFAULT_P1_PARAMS`（`src/majiang/strategy/heuristics/p1-params`）
- Produces: 40 个日志文件 `/tmp/majiang-shape/logs/grid-w<权重>-t<容差>-<p1|legacy>.log`，每个文件最后一行为 JSON：`{"opponent","shape","tolerance","seconds","rate","lower","upper","games","decided","seeds","softFails"}`

- [ ] **Step 1: 替换评测脚本**

把 `/tmp/majiang-shape/eval-shape.ts` 整体替换为：

```ts
/**
 * 用法（必须在仓库根目录执行，/tmp 下读不到项目 tsconfig）:
 * TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-shape/eval-shape.ts <起始种子> <结束种子> <p1|legacy> <shapeLookahead 0~4> [ukeireTolerance 0~4]
 */
const ROOT = '/Users/felix/Desktop/AIUse/majiang/majiang1';
const { evaluate, seedRange } = require(`${ROOT}/scripts/training/majiang/selfplay/evaluate`);
const { challengerWinRate } = require(`${ROOT}/scripts/training/majiang/selfplay/stats`);
const { DEFAULT_P1_PARAMS } = require(`${ROOT}/src/majiang/strategy/heuristics/p1-params`);

const [from, to, opponent, shape, tol] = process.argv.slice(2);
const tolerance = tol === undefined ? DEFAULT_P1_PARAMS.ukeireTolerance : Number(tol);
(async () => {
  const t0 = Date.now();
  const outcomes = await evaluate(
    {
      seeds: seedRange(Number(from), Number(to)),
      challenger: { strategy: 'p1', params: { ...DEFAULT_P1_PARAMS, shapeLookahead: Number(shape), ukeireTolerance: tolerance } },
      opponent: opponent === 'legacy' ? { strategy: 'legacy' } : { strategy: 'p1' },
    },
    8
  );
  const wr = challengerWinRate(outcomes);
  console.log(JSON.stringify({ opponent, shape, tolerance, seconds: Math.round((Date.now() - t0) / 1000), ...wr }));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
```

- [ ] **Step 2: 冒烟验证**

Run（仓库根目录）：

```bash
TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-shape/eval-shape.ts 1 50 p1 0
TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-shape/eval-shape.ts 1 50 p1 2 2
```

Expected: 两行 JSON。第一行 `"tolerance":0` 且 `"rate":0.25`（与默认参数自对弈完全对称）；第二行 `"tolerance":2`、`"shape":"2"`，`games` 为 200。

- [ ] **Step 3: 后台跑完 40 次网格评测**

`evaluate` 内部已用 8 个进程，同时最多跑 2 个评测。脚本：

```bash
mkdir -p /tmp/majiang-shape/logs
cd /Users/felix/Desktop/AIUse/majiang/majiang1
for w in 0 1 2 3 4; do for t in 1 2 3 4; do for o in p1 legacy; do echo "$w $t $o"; done; done; done \
  | xargs -P 2 -n 3 sh -c 'TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-shape/eval-shape.ts 1 2500 "$2" "$0" "$1" > /tmp/majiang-shape/logs/grid-w$0-t$1-$2.log 2>&1'
```

Expected: 40 个日志文件，每个最后一行为 JSON 且 `games` 为 10000、`softFails` 为 0。任何文件最后一行不是 JSON 时，单独重跑该组。

- [ ] **Step 4: 汇总成表**

```bash
for f in /tmp/majiang-shape/logs/grid-*.log; do tail -1 "$f"; done \
  | node -e 'const L=require("fs").readFileSync(0,"utf8").trim().split("\n").map(JSON.parse);const k=r=>r.shape+"-"+r.tolerance;const m={};for(const r of L){(m[k(r)]??={})[r.opponent]=r;}for(const [key,v] of Object.entries(m).sort()){const p=v.p1,l=v.legacy;const pass=p.lower>0.25&&l.rate>=0.3977;console.log(key,(p.rate*100).toFixed(2),(p.lower*100).toFixed(2),(p.upper*100).toFixed(2),(l.rate*100).toFixed(2),pass?"PASS":"fail");}'
```

Expected: 20 行，列依次为「权重-容差、对 P1 胜率、下限、上限、对旧版胜率、PASS/fail」。

---

### Task 2: 判定、复测与回填

**Files:**
- Modify: `docs/superpowers/specs/2026-12-25-majiang-p1-shape-tolerance-grid-design.md` §5

**Interfaces:**
- Consumes: Task 1 Step 4 的 20 行汇总表与 40 个日志
- Produces: §5 结果表与结论；推荐组合（或无）

- [ ] **Step 1: 按门槛判定与归因**

按设计文档 §3：标记通过组；多组通过取对 P1 胜率最高者；对通过组 `(w>0, t)` 查看对照组 `(0, t)` 是否也通过，写明归因。

- [ ] **Step 2: 复测（仅当只有 1 组通过且其 P1 下限 ≤ 25.10%）**

```bash
TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-shape/eval-shape.ts 2501 5000 p1 <权重> <容差>
TS_NODE_PROJECT=tsconfig.json npx ts-node --transpile-only /tmp/majiang-shape/eval-shape.ts 2501 5000 legacy <权重> <容差>
```

Expected: 复测仍满足门槛才推荐晋级；否则结论为「未晋级（复测未过）」。

- [ ] **Step 3: 回填 §5**

把 §5 的占位说明替换为：20 组结果表（列：权重、容差、对现版 P1 胜率与 95% 置信区间、对旧版 AI 胜率、判定），并附容差 0 的上一轮数据引用；随后写门槛判定、归因结论、是否复测及复测数据、最终结论。有推荐组合时写「待用户确认后晋级」，不写「已晋级」。

- [ ] **Step 4: 晋级（仅在通过且用户确认后）**

把 `src/majiang/strategy/heuristics/p1-default-params.ts` 的 `shapeLookahead`、`ukeireTolerance` 改为推荐值，运行 `npm run test:unit` 与 `npm run test:integration` 确认通过，并在 §5 注明已晋级。默认值改变后不再要求逐局等价。

- [ ] **Step 5: 提交（需用户授权）**

```bash
git add docs/superpowers/specs/2026-12-25-majiang-p1-shape-tolerance-grid-design.md docs/superpowers/plans/2026-12-25-majiang-p1-shape-tolerance-grid.md
git commit -m "docs(majiang): 方案 B 好形权重与容差联合网格评测结果"
git push
```

若晋级，再加入 `src/majiang/strategy/heuristics/p1-default-params.ts`，提交说明改为 `feat(majiang): 晋级 P1 好形权重与容差默认值`。

---

## Self-Review

1. **设计覆盖：** §2.1 网格 → Task 1 Step 3；§2.2 脚本改动 → Task 1 Step 1~2；§2.3 不改范围 → Global Constraints；§3 判定与归因 → Task 2 Step 1；§4 多重比较复测 → Task 2 Step 2；§5 回填 → Task 2 Step 3。
2. **占位检查：** 无 TBD；评测数字由执行产生。
3. **一致性：** 日志命名 `grid-w<权重>-t<容差>-<对手>.log` 在 Task 1 Step 3、Step 4 与 Task 2 一致；JSON 字段 `tolerance` 在脚本与汇总中一致。
