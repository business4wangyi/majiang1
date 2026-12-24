# SDD ledger — plan: docs/superpowers/plans/2026-12-24-majiang-ai-route-b-calls-defense-plan.md
commit mode: commit+push per task (user approved)
note: sdd-workspace script overwrote tracked .superpowers/sdd/.gitignore to '*' — restore via git checkout at finish
Task 1: minor (deferred): 补杠分支 tile 不在手时静默返回 true (call-evaluator.ts:64-65)
Task 1: minor (deferred): 无鬼牌测例
Task 1: minor (deferred): inHand.length<3 返回 true 无注释 (call-evaluator.ts:67)
Task 1: minor (deferred): 评估耗时未测（Task 3 冒烟观察）
Task 1: complete (commits d17eb1e..4f4b3e5, review clean)
Task 2: minor (deferred): 缺自摸补杠拒杠测例、缺明杠拒绝后落到碰阶段测例
Task 2: minor (deferred): 吃段重复 instanceof+setGhostTile（与 aiDeclinesCall 重复）
Task 2: minor (deferred): 只问第一个可碰/杠玩家（原有行为）
Task 2: ⚠️ resolved by controller: handleGang(player,null) 与 selfGang 同用 canGang(null) 同序，目标一致
Task 2: complete (commits 4f4b3e5..f473f9c, review clean)
Task 3: R1 = 44.43% (decided 997, failed 0); step-2 gate = 42.93 and >= 40
Task 3: minor (deferred): 产物 JSON outPath 字段为脚本默认路径（脚本既有行为）
Task 3: complete (commits f473f9c..15a15d4, review clean)
Task 4: minor (deferred): 开关测例只覆盖最低边界；defense 下危险度并列回退未测
Task 4: complete (commits 15a15d4..12e4ede, review clean)
Task 5: minor (deferred): collectTableInfo 无直接测例；AIPlayer 层只测了牌墙条件
Task 5: complete (commits 12e4ede..9506297, review clean)
Task 6: R2 = 43.42% (decided 995, failed 0); gate 达标
Task 6: complete (commits 9506297..c3dff8f, review clean)
Final review: With fixes → .gitignore restored by controller; shouldGang fallback comments+test (81bbd71); re-review all addressed. Remaining minors deferred per final triage.
