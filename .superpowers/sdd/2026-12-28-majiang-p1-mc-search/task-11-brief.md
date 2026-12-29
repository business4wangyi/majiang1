### Task 11: 小样本冒烟与模拟次数标定

**Files:**
- Modify: `src/majiang/strategy/mc/p1-mc-config.ts`
- Modify: `docs/superpowers/specs/2026-12-28-majiang-p1-mc-search-design.md`（只追加标定记录，不改成功线）

**Interfaces:**
- Consumes: Task 9 命令、网页试打
- Produces: 写死的 `DEFAULT_P1_MC_CONFIG.worlds` 与 `timeLimitMs`

- [ ] **Step 1: 无鬼冒烟**

Run:
```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/eval-comprehensive.ts --from 1 --to 5 --opponent p1 --challenger p1_mc --workers 1 --label mc-smoke
```
Expected: `softFails=0`。记录总耗时与大约每局秒数。

- [ ] **Step 2: 鬼牌冒烟**

同上，加 `--ghost`。Expected: `softFails=0`。

- [ ] **Step 3: 标定**

若网页单步经常超过约 2 秒：先把 `worlds` 降到 1，仍超时则保持 `timeLimitMs` 回退，并在配置旁加 `ponytail:` 写明上限（回退会让棋力接近上一代）和升级路径（减候选、复用模拟、或以后再拆牌山单例）。若明显快于 0.8 秒且冒烟稳定，可把 `worlds` 升到 3 或 4，但网页中位等待仍须落在约 2 秒内。把最终数字写进 `p1-mc-config.ts` 和设计文档「标定记录」。

- [ ] **Step 4: 再跑 Task 6/7 单测**

Expected: 超时回退测试仍通过。

---

