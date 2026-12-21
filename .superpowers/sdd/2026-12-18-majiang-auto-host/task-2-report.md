# Task 2 Report: 元动作 `auto_host` 开/关（尚无托管环）

**Status:** DONE  
**Branch:** `feat/majiang-auto-host`  
**Commits:** none（policy / 用户未要求提交）  
**Date:** 2026-12-18

## Summary

按 TDD 完成 Session 元动作 `auto_host` 开/关：

- `SessionActionInput.enabled?: boolean`
- `applyAction` 在 `availableActions` / fingerprint 校验**之前**分支到 `applyAutoHostMeta`
- 开：仅 `computeCanEnableAutoHost()` 为真；关：仅当前 `autoHost===true`
- 成功只翻标志并返回快照；**未**调用托管环（留 `// Task 3：await this.runAutoHostLoop();`）

## Files changed

| File | Change |
|------|--------|
| `tests/majiang/auto-host.test.ts` | **追加** brief 三例：未开不自动胡 / 非法开 400 / 可开关 |
| `src/majiang/session/game-session.ts` | `enabled` 字段 + `applyAutoHostMeta` + `applyAction` 早分支 |

## TDD evidence

### RED（Step 1–2）

Brief 命令 `npx mocha -r ts-node/register …` 在本仓会先撞 ESM 解析（同 Task 1）。断言级 RED 改用内联 CJS Mocha（与 Task 1 report 一致）：

```bash
node -e "
const Mocha = require('mocha');
require('ts-node/register');
const mocha = new Mocha({ timeout: 60000 });
mocha.addFile(require('path').resolve('tests/majiang/auto-host.test.ts'));
mocha.grep(/向听不为|已听时可开关|未开时能胡/);
mocha.run(f => { process.exitCode = f ? 1 : 0; });
"
```

**RED 输出（实现前）：**

```
TSError: Object literal may only specify known properties, and 'enabled' does not exist in type 'SessionActionInput'.
```

（`enabled` 未进接口 → 编译失败；根因仍是「元动作未实现」。）

### GREEN（Step 3–4）

实现后全文件：

```
自动托管 auto-host（Session 托管环）
  ✔ 快照默认 autoHost=false，且含 canEnableAutoHost 布尔字段
  ✔ tsumo-ready：可开托管；未开时能胡不自动终局
  ✔ 向听不为 0 时 enabled:true → SessionActionError 400，autoHost 仍为 false
  ✔ 已听时可开关：enabled true → autoHost true；再 false → 关闭

4 passing (42ms)
```

## Implementation notes

### `applyAction` 早返回

```typescript
if (action.id === 'auto_host') {
  return this.applyAutoHostMeta(action.enabled);
}
```

须在 `availableActions` 查找与末尾 fingerprint「无状态变化则 400」之前 return；关托管只改 Session 标志，fingerprint 不变。

### `applyAutoHostMeta`

与 brief 原文一致：`enabled` 非 boolean → 400；开失败不脏写；关时 `autoHost` 已 false → 400；开成功后注释占位环调用点。

## Self-review

- [x] 未改 `src/majiang/core/` 权威判定
- [x] `auto_host` 不在 core legal action 表；不查 `availableActions`
- [x] 未实现托管环（Task 3）
- [x] 未提交
- [x] brief 测试原文落地；Task 1–2 用例全绿

## Concerns

1. **Brief 的 `npx mocha -r ts-node/register` 在 Node 22 下仍易走 ESM 路径**；单文件验证继续用内联 CJS Mocha（同 Task 1）。
2. **关托管 fingerprint 不变**已由早 return 豁免；若后续有人把元动作挪到 fingerprint 检查之后会回归 400。
3. **`computeCanEnableAutoHost` 无人类守卫**仍为 Task 1 偏离（必要）；本任务消费该门闩，未再改语义。

## Follow-ups

- Task 3：接通 `runAutoHostLoop`；「已听可开关」用例在环接通后可能需按 brief 改断言。
