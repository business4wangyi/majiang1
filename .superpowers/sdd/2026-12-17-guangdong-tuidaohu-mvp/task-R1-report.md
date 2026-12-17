# Task R1 Report: `enableGhost` + 翻鬼算法（R-01）

**Status:** DONE_WITH_CONCERNS  
**Date:** 2026-12-17

## Summary

在 core 立下鬼牌局合同：`enableGhost` 开关、翻指示牌后按「同花色下一序数」定鬼，并在发牌结束、庄家第一手前接线。单测覆盖数牌 9→1 与风/箭循环。

## Acceptance

| 条款 | 结果 |
|------|------|
| `enableGhost: true`：发完牌、第一手前翻指示牌；鬼=同花色下一序数（数牌 9→1；风箭固定序循环） | ✅ |
| `enableGhost: false`：不翻鬼、无鬼状态 | ✅ |
| 单测覆盖数牌边界与风箭循环至少各 1 例 | ✅ |

## Implementation

```mermaid
flowchart LR
  Deal["dealInitialTiles"] --> Flip["Game.flipGhostAfterDeal"]
  Flip --> On{"enableGhost"}
  On -->|true| Draw["牌山翻指示牌"]
  Draw --> Ghost["computeGhostFromIndicator"]
  Ghost --> State["ghostIndicator + ghostTile"]
  On -->|false| Clear["清空鬼状态"]
  State --> First["庄家摸第一手"]
  Clear --> First
```

### Files

| 路径 | 变更 |
|------|------|
| `src/majiang/core/ghost.ts` | 新增：`GhostIdentity`、`computeGhostFromIndicator`、`isGhostTile` |
| `src/majiang/core/game.ts` | `enableGhost` / 鬼状态、`setEnableGhost`、`flipGhostAfterDeal`、`reset` 清鬼 |
| `src/majiang/core/index.ts` | 导出 `ghost` |
| `src/majiang/ui/game-event-handler.ts` | `startGame`：发牌后、第一手前调用 `flipGhostAfterDeal` |
| `tests/majiang/ghost.test.ts` | 翻鬼算法 + enableGhost 合同单测（9 例） |
| `src/majiang/session/game-session.ts` | 附带：打破 `while(PLAYING)` 收窄导致的 TS2367，否则 all-tier mocha 无法编译 |

### 序数约定（固定序）

- 数牌：1→…→9→1  
- 风：东→南→西→北→东  
- 箭：中→发→白→中  

鬼身份存在 `Game.ghostTile`，**未**写入 `flowerTiles` / `handleHuaPai`。

## Tests

```text
npx mocha -r ts-node/register tests/majiang/ghost.test.ts
→ 9 passing (20ms)
```

覆盖：

- 数牌边界：9 万 → 1 万；普通 5 条 → 6 条  
- 风循环：北 → 东；东 → 南  
- 箭循环：白 → 中；中 → 发  
- `enableGhost: false` 不抽牌、无鬼状态  
- `enableGhost: true` 翻指示并写入鬼；`reset` 清鬼保留开关  

## Self-review

- 合同落在 core，UI 只调用、不重写判定。  
- 与花牌路径分离，满足「禁止复用 flowerTiles 当鬼」。  
- 默认 `enableGhost=false`，不影响既有无鬼对局。  
- R2（代用/碰杠限制）、大厅双入口接线未做（本任务范围外）。

## Concerns

1. **附带修复** `game-session.ts` TS2367：本仓 all-tier 测试加载会编译该文件；未修则 `npm test` 无法跑。属 harness 解锁，非 R-01 产品语义。  
2. **本地** `node_modules/diff` 曾缺文件导致 mocha 起不来，已用 `npm install` 修复；**未**把 `node_modules` / lock 变更打进本提交。  
3. 鬼代用与 UI「本局鬼」展示留给后续 Wave。

## Commits

（提交后回填 SHA）
