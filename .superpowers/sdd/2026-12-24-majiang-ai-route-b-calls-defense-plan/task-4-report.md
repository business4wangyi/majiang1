# Task 4 报告：strategy · 危险模式判定 + 排序分支

**Status:** DONE
**Commit:** `12e4ede` feat(majiang): 新增后期危险模式判定，危险模式下出牌安全度优先（已 push 到 origin/feature/majiang-shanten-fix）

## 实现
- 新建 `src/majiang/strategy/heuristics/defense-mode.ts`：`DefenseModeInput` + `isDefenseMode`，阈值 `tilesLeft <= 24 && opponentMeldCounts.some(n => n >= 2) && ownShanten >= 2`，逐字带 `ponytail:` 注释。
- `src/majiang/strategy/heuristics/discard-ranker.ts`：`DiscardRankContext` 在 `ghost?` 后追加 `defense?: boolean`；`scoreDiscardCandidates` 排序比较器首行插入 `if (ctx.defense && a.danger !== b.danger) return a.danger - b.danger;`，其余不动，`scoreDanger` 未改。
- 新建 `tests/majiang/defense-mode.test.ts`：逐字采用 brief 中的 6 个用例。

## TDD
RED（node -e ts-node/register 形式，仅 defense-mode.test.ts）：
```
error TS2307 (Cannot find module '../../src/majiang/strategy/heuristics/defense-mode')
error TS2353: 'defense' does not exist in type 'DiscardRankContext'  (x2)
diagnosticCodes: [ 2307, 2353, 2353 ]
```
GREEN（defense-mode.test.ts + discard-ranker.test.ts）：`14 passing (66ms)`

全量 `npm test`：`3612 passing`，退出码 0。

## 改动文件
- src/majiang/strategy/heuristics/defense-mode.ts（新）
- src/majiang/strategy/heuristics/discard-ranker.ts（+3 行）
- tests/majiang/defense-mode.test.ts（新）

## 自审
- defense 未传/为 false 时比较器行为与原来完全一致（新行短路）。
- scatteredHand 的预期在真实 ranker 上成立：defense=true 选东（现物，danger 0），默认排序不选东；未调阈值、未改断言。
- 未触碰 AIPlayer、`.superpowers/sdd/.gitignore`、未跟踪的计划文件。

## Concerns
无。
