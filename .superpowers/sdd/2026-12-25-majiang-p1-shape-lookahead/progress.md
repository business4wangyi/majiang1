# SDD ledger — plan: docs/superpowers/plans/2026-12-25-majiang-p1-shape-lookahead.md

- 用户授权：每个任务审查通过后在 develop 上中文提交并推送。
- Plan committed: fb54bbb
Task 0: complete (baseline /tmp/majiang-selfplay/before-shape-800.json @ fb54bbb)
Task 1: complete (commits fb54bbb..e248ffb, review clean)
Task 2: complete (commits e248ffb..72101b1, review clean)
Task 2: minor (deferred): brief 的 `npx mocha -r ts-node/register` 在本仓报 ERR_MODULE_NOT_FOUND，需用 run-mocha-cjs.js 同款加载
Task 2: minor (deferred): shapeScoreForHand 每候选约 1.6 万次向听计算，未加 ponytail 注释（任务 3 速度门禁处理）
Task 2: minor (deferred): 无鬼牌/副露场景的好形分测试
Task 2: minor (deferred): shapeScore 字段注释未说明「摸进后最佳听牌、摸进张计入已见」
Task 3: complete (commits 72101b1..d38465f, review clean) — 未晋级，默认值保持 0
Task 3: minor (deferred): 结果表未列有胜负局数与旧版 AI 置信区间（40.81%~42.64%）
