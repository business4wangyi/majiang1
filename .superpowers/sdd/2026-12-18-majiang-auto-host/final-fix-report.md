# Final Fix Report — majiang auto-host

**Date:** 2026-12-18  
**Scope:** Final-review Important #1 only（托管中仍受理人手动作 → soft-stick）  
**Commit:** 否（按指示不提交）

---

## Finding

`autoHost===true` 时 `applyAction` 仍受理 peng/chi/discard/hu/pass；人手路径只 `advanceAiUntilHumanOrEnd`，不重入 `runAutoHostLoop`。UI 禁手牌未禁动作条 → 托管中人手碰后可能卡住，需关托管才恢复。

## Spec check

`docs/superpowers/specs/2026-12-18-majiang-auto-host-design.md`：产品意图为「托管代打」；关托管后才等人手。无「托管中可不关开关直接人手覆盖」要求 → **采用拒绝路径**，不采用 reentrancy 环重入。

## Fix

**文件：** `src/majiang/session/game-session.ts` — `applyAction`

在 `auto_host` 元动作分支之后、合法动作校验之前：

- 若 `this.autoHost === true` → 抛 `SessionActionError` 400，文案 `托管中请先关闭托管`
- `auto_host` `enabled:false` 仍走元动作，可关
- 托管环内部走 `applyHuman*` / `applyHumanResponse`，**不经** `applyAction`，不受影响
- **无 core 改动**

**测试：** `tests/majiang/auto-host.test.ts` — 新增「托管中拒绝人手 peng/discard；关托管仍可关」（`ting-off-ready`）

## Verification

### auto-host 单套

```text
npx mocha -r ts-node/register tests/majiang/auto-host.test.ts
```

```text
  自动托管 auto-host（Session 托管环）
    ✔ 快照默认 autoHost=false，且含 canEnableAutoHost 布尔字段
    ✔ tsumo-ready：可开托管；未开时能胡不自动终局
    ✔ 向听不为 0 时 enabled:true → SessionActionError 400，autoHost 仍为 false
    ✔ 已听时可开关：enabled true → autoHost true；再 false → 关闭
    ✔ tsumo-ready：开托管后无需人手 hu，对局进入 ended
    ✔ hu-ready：开托管后响应窗自动荣和至 ended
    ✔ ting-discard-ready：开托管后无需人手 discard，推进至 ended（流局或胡）
    ✔ 关托管：enabled false 后 autoHost=false，且不再自动执行
    ✔ 托管中拒绝人手 peng/discard；关托管仍可关
    ✔ ting-peng-ready：托管中响应窗不能胡 → 自动过，未形成人类碰
    ✔ 快照 autoHost 与 canEnableAutoHost 与开关一致
    ✔ api-bridge：auto_host 请求体包含 enabled

  12 passing (112ms)
```

### 相关套（final-review 同口径）

```bash
node -e "
const Mocha = require('mocha');
require('ts-node/register');
const path = require('path');
const mocha = new Mocha({ timeout: 60000, reporter: 'spec' });
['tests/majiang/auto-host.test.ts','tests/majiang/web-table-v3.test.ts','tests/majiang/meld-fixture.test.ts','tests/majiang/table-snapshot.test.ts']
  .forEach(f => mocha.addFile(path.resolve(f)));
mocha.run(f => { process.exitCode = f ? 1 : 0; });
"
```

```text
  53 passing (1s)
```

（含新增「托管中拒绝人手」共 12 条 auto-host + web-table-v3 / meld-fixture / table-snapshot）

## Deferred（未改）

- 手牌标题可见性视觉验收（人工）
- 其余 deferred minors
