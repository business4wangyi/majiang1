# SDD ledger — plan: docs/superpowers/plans/2026-12-22-majiang-response-seal-bar-redesign.md
模式：不提交；任务通过审核后 git add 暂存其改动，下一任务审核看未暂存 diff。BASE HEAD=6bc014e
Task 1: complete (staged, review clean, 27p/1f)
Task 1: minor (deferred): 调用点多传 seat/model 实参；is-source-action/is-self-response 移除已成死代码；徽章测试仅源码文本匹配
Task 2: fix round 1/5 dispatched (pressed inset shadow !important; scoped test asserts; seal-rise opacity)
Task 2: fix round 1/5 (3 addressed, 0 open)
Task 2: complete (staged, review clean after fix 1, 28p/1f)
Task 2: minor (deferred): seal :is(...) 选择器重复 4 处；1440x900 圆钮紧挨南家头像（交 Task 3 校准）
Task 3: complete (staged, approved; 29p/1f; margins -28/-12)
Task 3: parked — 圆钮离手牌约27px(目标4-8px)、无胡时碰杠压南家名字 — ruling: 计划只允许调 margin，需改手牌区布局，交用户决定
Task 3: minor (deferred): 测试未覆盖 .hand-tiles .tile.has-tile-atlas.tile--response-match；配对牌选中态不可辨；文字牌面无金边；手机外发光轻微裁切
Task 4: verification done (unit 3430p; e2e smoke 9/9; 四态截图 /tmp/majiang-seal-bar)
Final review: 1 Important(抢杠胡溢出)+minors fixed in one wave, re-review all addressed; 31p/1f; staged. Open for user: 圆钮离手牌约27px/压南家名字
