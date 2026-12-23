# SDD ledger — plan: docs/superpowers/plans/2026-12-23-majiang-ting-interaction-redesign.md
Worktree: .worktrees/feat-ting-interaction  branch feat/majiang-ting-interaction  base 42a90dd
Baseline: npm test 3549 passing, 1 pre-existing failing (web-table-v3「副露牌面给出确定高度」, also fails on develop; unrelated)
Task 0: complete (commit 42a90dd on develop, pushed)
Task 1: minor (deferred): isTing 去掉提前返回，AI 出牌路径 discardKeepsTing 多跑 canHu（性能）
Task 1: minor (deferred): 无测试断言 isTing 对听牌手返回 true
Task 1: complete (commits 42a90dd..11fb6cc, review clean)
Task 2: ⚠️ resolved by controller: fixtures ghost=null (probed); web-table-v3 meld-height failure confirmed pre-existing on develop
Task 2: minor (deferred): ting-waits 夹具 describe 未在 afterEach 还原 setAutoPlayMode；用例标题写 canHu 实测 getWaitingTiles
Task 2: complete (commits 11fb6cc..42e653b, review clean)
Task 3: decision: auto-host「有副露且手牌已听（对倒）」用例去掉多余 2条（14→13 张）；ting cache key 加各家副露数
Task 3: ⚠️ resolved by controller: peng/chi/gang 成功后 handler 均 setCurrentPlayerIndex(出手方)；牌 id 唯一（牌墙 0–135，夹具 8xxx/9xxx）
Task 3: minor (deferred): 快照直接返回缓存数组（下游若改写会污染缓存）；碰后 14 张出牌态无用例；己方暗杠计入分支无用例；auto-host 两用例经 as unknown 访问私有环
Task 3: complete (commits 42e653b..6bc3d59, review clean)
Task 4: minor (deferred, for final review): 托管打到终局后 autoHost 可能仍为 true → 结算背后听口条仍显示「托管中 · 取消」（考虑 phase=ended 时隐藏听口条）
Task 4: minor (deferred): #tingWaits 为 aria-live 且每次 rerender 重建→读屏重复播报；按钮文案切换+aria-pressed 双重语义（plan-mandated）；submitting 时取消钮短暂禁用；web 测试仅源码正则（plan-mandated）；appState.lastTingHint 未显式声明
Task 4: complete (commits 6bc3d59..9eda12d, review clean)
Task 5: ⚠️ resolved by controller: discardTingHints 仅在人类当前回合且需出牌时有值（Task 3 已核），响应窗 13 张无提示
Task 5: minor (deferred): 选牌时浮层 display 切换使手牌行下移约 24px（plan-mandated 布局）；浮层 aria-live 每次重建；tile--ting-hint 类无样式/测试；web 测试仅源码正则（plan-mandated）
Task 5: complete (commits 9eda12d..db6109b, review clean)
Task 6: minor (deferred): E20 等 POST /actions 未校验 r.ok()
Task 6: complete (commits db6109b..2c71af6, review clean)
Task 7: ⚠️ resolved by controller: 42a90dd = 分支起点；web-table-v3 失败已在 develop 复现；推送经用户授权
Task 7: concern (for human): 视觉金标 lobby 86.5% / table 48.9% 差异，基线 42a90dd 同样失败 → 金标过期，重拍须人批；新 table 金标应含「去掉托管勾选框」
Task 7: complete (commits 2c71af6..87ac988, review clean)
Final review: With fixes — 1 Important（终局仍显示「托管中 · 取消」）; 其余 deferred minor 均 ok-to-defer（见 final review triage）
Final fix wave: commit 94985b5（终局隐藏听口条 + isTing 恢复提前返回）; re-review: all addressed, no new breakage
Verification at 94985b5: npm test 3564 passing / 1 pre-existing failing; e2e full 19 pass / E17 defer / 0 fail（E20 pass）; visual 金标过期（基线同样失败），待人批重拍
DONE — pending human: 人工验收清单（plan Task 7 Step 4）、视觉金标重拍决策、合并方式
