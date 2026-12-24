### Task 3: 第一步回归 + 1000 局闸门

**Files:**
- Create（运行生成）：`models/majiang/battle-p1-vs-legacy-1000-route-b-calls.json`
- Modify: `docs/superpowers/specs/2026-12-24-majiang-ai-route-b-calls-defense-design.md`（末尾追加「§6 结果」第一步行）

**Interfaces:**
- Consumes: Task 1-2 全部改动；评测输出 `matchup.p1WinRateAmongDecidedPct`、`matchup.decided`、`failed`
- Produces: 第一步实测胜局占比 `R1`（第二步闸门 = `R1 − 1.5`）

- [ ] **Step 1: 全量测试**

Run: `npm test`
Expected: 0 failing

- [ ] **Step 2: 冒烟 20 局，观察耗时**

Run: `time npx ts-node scripts/training/majiang/battle-p1-vs-legacy-1000.ts 20 /tmp/battle-route-b-calls-smoke-20.json`
Expected: 正常结束、`failed` 为 0；记录耗时，与路线 A 冒烟耗时对比，明显变慢（> 2 倍）先查 `bestAfterDiscard` 是否被异常高频调用

- [ ] **Step 3: 正式 1000 局**

Run: `npx ts-node scripts/training/majiang/battle-p1-vs-legacy-1000.ts 1000 models/majiang/battle-p1-vs-legacy-1000-route-b-calls.json`
Expected: 读取 `matchup.p1WinRateAmongDecidedPct`（记为 `R1`）、`matchup.decided`、`failed`

- [ ] **Step 4: 闸门判定（不调参、不改脚本口径）**

| `R1` | 动作 |
|------|------|
| ≥ 36.95 | 通过，进入 Step 5，再做第二步 |
| < 36.95 | 停下，用 superpowers:systematic-debugging 抽查 P1 实际鸣 / 不鸣（在 `aiDeclinesCall` 与吃段临时加 debugLog 统计），带数据回用户 |

- [ ] **Step 5: 规格末尾追加结果**

```markdown
## 6. 结果

| 步骤 | P1 胜局占比（1000 局） | 决出胜负局数 | 失败局数 | 闸门 | 产物 |
|------|----------------------|-------------|---------|------|------|
| 路线 A 基线 | 38.45% | — | — | — | `models/majiang/battle-p1-vs-legacy-1000-shanten-fix.json` |
| 第一步 吃碰杠决策 | <R1>% | <decided> | <failed> | ≥ 36.95 <通过 / 未通过> | `models/majiang/battle-p1-vs-legacy-1000-route-b-calls.json` |
```

- [ ] **Step 6: Commit（用户要求提交后再执行）**

```bash
git add docs/superpowers/specs/2026-12-24-majiang-ai-route-b-calls-defense-design.md \
  models/majiang/battle-p1-vs-legacy-1000-route-b-calls.json
git commit -m "$(cat <<'EOF'
docs(majiang): 记录路线 B 第一步（吃碰杠决策）1000 局胜率

EOF
)"
```

---

## 第二步：P1 后期防守

