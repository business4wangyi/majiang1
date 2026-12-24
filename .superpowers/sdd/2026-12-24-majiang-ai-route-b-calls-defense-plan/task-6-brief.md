### Task 6: 第二步回归 + 1000 局闸门 + 回写规格

**Files:**
- Create（运行生成）：`models/majiang/battle-p1-vs-legacy-1000-route-b-defense.json`
- Modify: `docs/superpowers/specs/2026-12-24-majiang-ai-route-b-calls-defense-design.md`（顶部「状态」行；§6 结果表追加第二步行）

**Interfaces:**
- Consumes: Task 1-5 全部改动；Task 3 的 `R1`
- Produces: 第二步实测 `R2` + 最终闸门结论（交用户）

- [ ] **Step 1: 全量测试**

Run: `npm test`
Expected: 0 failing

- [ ] **Step 2: 冒烟 20 局**

Run: `time npx ts-node scripts/training/majiang/battle-p1-vs-legacy-1000.ts 20 /tmp/battle-route-b-defense-smoke-20.json`
Expected: 正常结束、`failed` 为 0；耗时与 Task 3 冒烟相近

- [ ] **Step 3: 正式 1000 局**

Run: `npx ts-node scripts/training/majiang/battle-p1-vs-legacy-1000.ts 1000 models/majiang/battle-p1-vs-legacy-1000-route-b-defense.json`
Expected: 读取 `matchup.p1WinRateAmongDecidedPct`（记为 `R2`）、`matchup.decided`、`failed`

- [ ] **Step 4: 闸门判定（不调参、不改阈值、不改脚本口径）**

| 条件 | 动作 |
|------|------|
| `R2 ≥ R1 − 1.5` 且 `R2 ≥ 40` | 达标，进入 Step 5 |
| `R2 ≥ R1 − 1.5` 但 `R2 < 40` | 进入 Step 5 记录数据，停下带数据回用户决定（如路线 C） |
| `R2 < R1 − 1.5` | 停下，用 superpowers:systematic-debugging 抽查危险模式触发频率与该模式下的放铳局，带数据回用户 |

- [ ] **Step 5: 回写规格**

顶部状态行改为（按实测填写）：

```markdown
> **状态**：已实施（2026-12-24）；第一步 <R1>%，第二步 <R2>%（闸门：<达标 / 待用户决定 / 继续排查>）
```

§6 结果表追加一行：

```markdown
| 第二步 后期防守 | <R2>% | <decided> | <failed> | ≥ <R1 − 1.5> 且 ≥ 40 <达标 / 未达标> | `models/majiang/battle-p1-vs-legacy-1000-route-b-defense.json` |
```

- [ ] **Step 6: Commit（用户要求提交后再执行）**

```bash
git add docs/superpowers/specs/2026-12-24-majiang-ai-route-b-calls-defense-design.md \
  docs/superpowers/plans/2026-12-24-majiang-ai-route-b-calls-defense-plan.md \
  models/majiang/battle-p1-vs-legacy-1000-route-b-defense.json
git commit -m "$(cat <<'EOF'
docs(majiang): 记录路线 B 第二步（后期防守）1000 局胜率

EOF
)"
```

---

## 规格覆盖核对

| 规格条目 | 落在 |
|---------|------|
| §3.1 碰 / 吃降向听才鸣、多吃法选最优、杠不升向听 | Task 1 |
| §3.2 `isDefenseMode` 三条件 + `ponytail:` 注释 | Task 4 |
| §3.3 `defense?` 排序分支、非危险模式不变 | Task 4 |
| §3.4 `setTableInfo`、P1 填 `defense`、`decideCall` | Task 2、Task 5 |
| §3.5 杠 / 碰 / 吃 / 自杠 AI 分支接入、吃传组合下标、人类与胡分支不改 | Task 2 |
| §3.6 legacy / P2 / 人类托管不变 | Task 2（`decideCall` 非 P1 一律做）、Task 5（只 P1 分支传 `defense`） |
| §4 拒碰后下家仍可吃；`getAIMove` 直调无桌面信息退化 | Task 2 流程测例、Task 5「未设置桌面信息」测例 |
| §4 性能观察 | Task 3、Task 6 冒烟计时 |
| §2 两步闸门 36.95 / `R1 − 1.5` 且 40 | Task 3、Task 6 |
