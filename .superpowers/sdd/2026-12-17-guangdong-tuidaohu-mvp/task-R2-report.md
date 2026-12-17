# Task R2 Report: 鬼代用与碰杠限制（R-02）

## Status

DONE

## Summary

落地鬼代用凑面子/将，并禁止鬼作为被碰/明杠目标；不复用 `flowerTiles` / `handleHuaPai`。

## Changes

| 区域 | 内容 |
|------|------|
| `src/majiang/core/ghost.ts` | 新增 `canFormStandardHandWithGhost`（标准型 面子+将 鬼代用） |
| `win-conditions_ping-hu.ts` / `win-conditions-main.ts` | `extraOptions.ghost` 时走鬼代用平胡 |
| `rule-engine.ts` | `canPeng`/`canGang`/`canHu`/`getHuDetails`/`getAvailableActions` 接入鬼 |
| `game.ts` / `game-event-handler.ts` / `game-session.ts` / `table-snapshot.ts` | 运行时传入 `game.ghostTile` |
| `tests/majiang/ghost-meld.test.ts` | R-02 正/负面单测 |

## Acceptance

- [x] 鬼可代用凑面子/将（将、顺、刻各有单测；PingHu / canHu 贯通）
- [x] 鬼不可作为被碰/被杠目标；负面例锁定
- [x] 禁止复用 flowerTiles / handleHuaPai（胡判定断言 flowerTiles 仍为空）

## Tests

`npm run test:unit` — 3365 passing（含 R-02 共 9 条）

## Self-review

- 鬼代用仅接入**平胡**标准型；七对等其它基础型本任务未做鬼代用（推倒胡 MVP 够用）。
- 限制作用于**被碰/明杠目标**；暗杠/补杠不按「打出鬼作目标」拦截（符合 SSOT 表述）。
- 未改 `node_modules` / 无关 docs。

## Commit

见本任务提交（中文 message）；**未 push**（任务合同）。
