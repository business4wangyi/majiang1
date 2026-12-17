# Task R3 Report: 抢杠胡语义（R-03）

## Status

DONE

## Summary

锁定抢杠胡：仅补杠/加杠可抢、暗杠不可抢；抢成按点炮类且补杠不成立；产品/UI/日志主文案统一「抢杠胡」。

## Changes

| 区域 | 内容 |
|------|------|
| `src/majiang/core/robbing-kong.ts` | 新增 `canRobKong` / `checkQiangGang` / `resolveRobKongOutcome` 与产品文案常量 |
| `rule-engine.ts` | `checkBuGang` 恒返回补杠类型；`checkQiangGang` 委托 robbing-kong（可传鬼） |
| `game-event-handler.ts` | 补杠前先查抢；抢成走点炮类 `handlePlayerHu(..., { isRobbingKong })`，不落地补杠 |
| `score-calculator` / `win-conditions_robbing-kong` / 相关 | 对外主文案「抢杠胡」 |
| `tests/majiang/robbing-kong-semantics.test.ts` | R-03 正/负面单测 |

## Acceptance

- [x] 仅补杠（加杠）可抢；暗杠不可抢
- [x] 抢成按点炮类胡；补杠不成立（碰组保持 PENG）
- [x] 产品/UI/日志主文案统一「抢杠胡」（`HuType.ROBBING_KONG` 等内部标识保留）

## Tests

`npm run test:unit` — 3370 passing（含 R-03 共 5 条）

## Self-review

- 补杠被抢时当前实现为**即时结算**（找到可抢者即胡），未做多家可抢时的响应窗优先级；人机 MVP 够用。
- `checkQiangGang` 已接 ghost；其它 AI/player `canHu` 省略 ghost 的路径仍属 R2 parked，本任务未扩改。
- 未改 `node_modules` / 无关 docs。

## Commit

见本任务提交（中文 message）；**未 push**（任务合同）。

---

## Fix round 1/5

### What changed

1. **抢成牌权**：`handleQiangGang` 在 `handlePlayerHu` 入抢家前，先从杠家（`currentPlayer`）手牌 `splice` 掉该张，避免同一 `Tile` 双边持有。
2. **handler 级断言**：`handleBuGang` 抢成路径单测——补杠不落地（PENG 仍在）、牌权移交、`getLastWinKind()==='ron'`。
3. **Minor**：`resolveRobKongOutcome` 已接入 `handleQiangGang`；`win-conditions_robbing-kong.ts` 注释/注册行改为「抢杠胡」。多家可抢即时结算仍留 MVP。

### Covering tests

- `tests/majiang/robbing-kong-semantics.test.ts`

### Command + output

```
$ npm run test:unit
3371 passing (580ms)
```

```
$ node scripts/test/run-mocha-cjs.js tests/majiang/robbing-kong-semantics.test.ts
  R-03 抢杠胡语义
    ✔ 仅补杠（加杠）可抢…
    ✔ 暗杠不可抢…
    ✔ 抢成按点炮类…
    ✔ handleBuGang 抢成：补杠不落地、牌权移交、点炮类
    ✔ 产品/UI 主文案统一「抢杠胡」
    ✔ 补杠检测对杠家仍返回补杠类型…
  6 passing
```
