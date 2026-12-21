# Task 1 Report: 快照字段 · `autoHost` / `canEnableAutoHost`

**Status:** DONE_WITH_CONCERNS  
**Branch:** `feat/majiang-auto-host`  
**Commits:** none（policy / 用户未要求提交）  
**Date:** 2026-12-18

## Summary

按 TDD 完成 Session 快照字段出口骨架：

- `TableSnapshot.autoHost` / `TableSnapshot.canEnableAutoHost`
- `BuildTableSnapshotOptions` 可选注入
- `buildTableSnapshotFromGame` 默认 `false`
- `GameSession` 私有 `autoHost = false` + `computeCanEnableAutoHost()` + `getTableSnapshot` 注入

未实现 meta-action / 托管环（属后续 Task）。

## Files changed

| File | Change |
|------|--------|
| `tests/majiang/auto-host.test.ts` | **新增** — 字段默认值用例（brief 原文） |
| `src/majiang/session/table-snapshot.ts` | 接口 + options + return 默认值 |
| `src/majiang/session/game-session.ts` | 私有状态 + `computeCanEnableAutoHost` + 快照出口 |

## TDD evidence

### RED（Step 1–2）

命令（brief）：

```bash
npx mocha -r ts-node/register tests/majiang/auto-host.test.ts --grep "快照默认" -v
```

**现象 1（无 TRANSPILE_ONLY）：**  
`snap.canEnableAutoHost` 尚不在 `TableSnapshot` 类型上 → ts-node 编译失败（TS2339）；mocha 随后走 ESM 解析，表面错误为 `Cannot find module '.../core/game'`。根因仍是「字段未实现」。

**现象 2（`TS_NODE_TRANSPILE_ONLY=1`，断言级 RED）：**

```
1 failing
AssertionError: expected { gameId: 'ah-snap-default', …(19) } to have property 'autoHost'
```

结论：RED 成立（缺字段 / undefined）。

### GREEN（Step 3–4）

实现后同一 brief 命令：

```
自动托管 auto-host（Session 托管环）
  ✔ 快照默认 autoHost=false，且含 canEnableAutoHost 布尔字段

1 passing (27–31ms)
```

### 回归抽检

```bash
npx mocha -r ts-node/register tests/majiang/table-snapshot.test.ts -v
```

实现 brief 原文 `getHumanPlayer()` 时，`mode: 'auto'` 无人类 → `getTableSnapshot` 抛 `SessionActionError: no human player in api session`，`MJ-ACC-SNAP-01` 失败。

修正后：`5 passing`。

## Implementation notes

### `table-snapshot.ts`

- `TableSnapshot` 末尾增加 `autoHost` / `canEnableAutoHost`
- `BuildTableSnapshotOptions` 增加可选同名字段
- `buildTableSnapshotFromGame` return：`options.* ?? false`

### `game-session.ts`

- `private autoHost = false`
- `getTableSnapshot` defaults 注入 `autoHost` + `computeCanEnableAutoHost()`
- `computeCanEnableAutoHost`：终局 → `false`；无人类 → `false`；否则 `RuleEngine.calculateShanten(human) === 0`

**相对 brief 的一处必要偏离：**  
brief 写 `const human = this.getHumanPlayer()`。在 `auto` 模式（4 AI）会抛错，打断所有快照出口。改为 `find(HUMAN)`，缺省返回 `false`，语义仍符合「向听=0 且未终局且存在可托管人类」。

## Self-review

- [x] 未改 `src/majiang/core/` 胡/碰/杠公式；core 不知托管
- [x] 未把人类改成 `AIPlayer` / 未混用 `AUTO_PLAY_MODE`
- [x] 无托管环 / 无 `auto_host` meta-action（Task 3+）
- [x] 未提交
- [x] brief 测试原文落地；GREEN 用 brief mocha 命令
- [x] auto 模式快照回归已修

## Concerns

1. **`computeCanEnableAutoHost` 相对 brief 多了无人类守卫**（必要，见上）。后续 Task 若坚持 `getHumanPlayer()`，须同步改 auto 模式调用链。
2. **`docs/.../view-model-adapter.js` 的 `createDefaultTableSnapshot` 尚未补字段**（Task 1 未要求；UI 任务再接）。
3. **无 TRANSPILE_ONLY 时，缺类型字段的 RED 表面是 ESM 模块错误**；实现后 brief 命令可直接 GREEN。建议后续 Task 写「访问尚未存在的类型字段」时默认 `TS_NODE_TRANSPILE_ONLY=1` 看断言级 RED。

## Test summary

`快照默认`：**1 passing**；`table-snapshot`：**5 passing**（含 auto 模式回归修复后）。
