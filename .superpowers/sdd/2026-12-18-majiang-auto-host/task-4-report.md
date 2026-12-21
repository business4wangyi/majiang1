# Task 4 Report: 夹具补齐 + 规格 §9 全验收

**Status:** DONE  
**Branch:** `develop`（工作树未提交）  
**Commits:** none（用户明确要求不提交）  
**Date:** 2026-12-18

## Summary

补齐托管验收夹具，并追加规格 §9 相关用例：

- `ting-discard-ready`：14 张已听、不可自摸胡、须出牌；抽空牌山 → 开托管代打至 `ended`
- `ting-peng-ready`：响应窗可碰不可胡 → 开托管自动过，不形成人类碰
- 关停用 `ah-off-meta` / `ting-peng-ready` 路径（避免空山代出即流局导致「开再关」不稳）
- 快照字段与开关一致性用例

## Files changed

| File | Change |
|------|--------|
| `src/majiang/session/game-session.ts` | `SessionFixtureId` / `MELD_FIXTURE_IDS` / `start()` 增加两夹具；`installTingDiscardReadyFixture` / `installTingPengReadyFixture` |
| `tests/majiang/auto-host.test.ts` | 追加 §9 四例；加固「向听不为 0」用例（强制高向听散牌） |
| `.superpowers/sdd/2026-12-18-majiang-auto-host/task-4-report.md` | 本报告 |

## TDD evidence

### RED（Step 1–2）

Brief 的 `npx mocha -r ts-node/register …` 本仓撞 ESM（同 Task 1–3）。用内联 CJS Mocha：

```bash
node -e "
const Mocha = require('mocha');
require('ts-node/register');
const mocha = new Mocha({ timeout: 60000 });
mocha.addFile(require('path').resolve('tests/majiang/auto-host.test.ts'));
mocha.run(f => { process.exitCode = f ? 1 : 0; });
"
```

**RED：** 未知 fixture 导致 TS2820（`ting-discard-ready` / `ting-peng-ready` 不在 `SessionFixtureId`）。

### GREEN（Step 3–4）

同上命令，全文件：

```
自动托管 auto-host（Session 托管环）
  ✔ 快照默认 autoHost=false，且含 canEnableAutoHost 布尔字段
  ✔ tsumo-ready：可开托管；未开时能胡不自动终局
  ✔ 向听不为 0 时 enabled:true → SessionActionError 400，autoHost 仍为 false
  ✔ 已听时可开关：enabled true → autoHost true；再 false → 关闭
  ✔ tsumo-ready：开托管后无需人手 hu，对局进入 ended
  ✔ hu-ready：开托管后响应窗自动荣和至 ended
  ✔ ting-discard-ready：开托管后无需人手 discard，推进至 ended（流局或胡）
  ✔ 关托管：enabled false 后 autoHost=false，且不再自动执行
  ✔ ting-peng-ready：托管中响应窗不能胡 → 自动过，未形成人类碰
  ✔ 快照 autoHost 与 canEnableAutoHost 与开关一致

10 passing (95ms)
```

### Regression

```bash
node -e "
const Mocha = require('mocha');
require('ts-node/register');
const path = require('path');
const mocha = new Mocha({ timeout: 60000 });
['tests/majiang/meld-fixture.test.ts','tests/majiang/score-settlement.test.ts','tests/majiang/table-snapshot.test.ts']
  .forEach(f => mocha.addFile(path.resolve(f)));
mocha.run(f => { process.exitCode = f ? 1 : 0; });
"
```

```
24 passing (3s)
```

## Implementation notes

### ting-peng 牌面微调

Brief 原稿 `55条 + 2筒 + …` 在本仓 `calculateShanten` 下约为 `0.2`（`!== 0`，无法开托管）。  
按 brief「以安装断言为准、不改 core」：改为 **455 条**（仍两张 5 条可碰、不可胡），向听为 `0`。

### 关停用例

未用空山 `ting-discard-ready` 的「开再关」（代出即流局）。采用 brief 备选：`ting-peng-ready` + `ah-off-meta`；自动过后若已 `ended` 则断言开过时进入终局。

### 既有用例加固

「向听不为 0」原用「14 张一万」作兜底，本仓 shanten 仍为 `0`。改为固定高向听散牌，消除偶发红。

### 未做

- 未改 core 向听/胡公式
- 未 commit（用户要求）

---

## Round 1/5 fix：关托管非空断言（未终局路径）

**Finding:** `ting-peng-ready` 抽空牌山 → 开托管自动过后必 `ended`，「关托管」与字段用例总走 ended 分支，断言空转。

**Fix（方案 2）：** 新增夹具 `ting-off-ready`——同听/可碰不可胡牌面，响应窗**只给 PENG、不给 PASS**，不抽空牌山。开托管后环无法代步，停在未终局响应窗；再 `enabled:false` 断言 `autoHost=false` 与 fingerprint 稳定。  
`ting-peng-ready` 仍抽空，专测自动过。

**Covering tests:**
- `关托管：enabled false 后 autoHost=false，且不再自动执行`（`fixture: ting-off-ready`，强制 `phase !== ended`）
- `快照 autoHost 与 canEnableAutoHost 与开关一致`（同上，强制 `on.autoHost === true`）

**Command:**

```bash
TS_NODE_TRANSPILE_ONLY=1 node -e "
const Mocha = require('mocha');
require('ts-node/register');
const path = require('path');
const mocha = new Mocha({ timeout: 60000 });
mocha.addFile(path.resolve('tests/majiang/auto-host.test.ts'));
mocha.run(f => { process.exitCode = f ? 1 : 0; });
"
```

**Output:**

```
自动托管 auto-host（Session 托管环）
  ✔ …（含关托管 / 字段一致 / ting-peng 自动过）
10 passing (111ms)
```

**Regression（同前三文件）：** `24 passing (2s)`

**Commits:** none
