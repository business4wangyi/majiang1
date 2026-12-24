
## 修复：shouldGang 兜底分支说明（Important）

**核查结论**
- 弃牌路径（`checkOtherPlayersResponse`）：`RuleEngine.canGang(p, tile)` 只会返回 明杠（手中正好 3 张）或 抢杠 QIANG（`checkQiangGang`：杠家有碰且手中有第 4 张，且抢家能胡）。抢家手中这张牌通常少于 3 张，所以会进入兜底 (b)，返回 true，沿用原来的「AI 一律杠」，即原本就会执行抢杠胡。
- 自摸路径（`checkSpecialActions`）：暗杠的 `tiles[0]` 来自手中 4 张同牌，走正常比较；补杠的 `tiles[0]` 是碰牌，而 core 保证手里有第 4 张（matchingTile），也走正常比较。
- 兜底 (a)（补杠形但手里没有这张）：core 不会产出这种情况。弃牌路径下，自己已碰过的牌不会再有第 4 张被别人打出来让你明杠或抢杠；自摸补杠时手里一定有第 4 张。所以 (a) 只是防御分支，返回 true 与原行为一致。
- 推断成立；没有发现某个兜底返回 true 是错误的场景。

**改动**（`src/majiang/strategy/heuristics/call-evaluator.ts`）
- 补杠分支加上 `if (!inHand[0]) return true;` 并写中文注释，不再依赖 `cur <= cur`。
- 在 `inHand.length < 3` 兜底处写中文注释：非明/暗/补杠形（如抢杠 QIANG）保持一律杠，不要改成 false。

**测例**：`tests/majiang/call-evaluator.test.ts`「杠」组新增「非明/暗/补杠形（如抢杠：手中不足三张）保持一律杠」。

**命令与结果**
- focused（call-evaluator + p1-call-flow）：16 passing
- `npm test`：3616 passing，0 failing
- 提交：81bbd71 `refactor(majiang): 补充 shouldGang 兜底分支说明并加测例`，已推送
