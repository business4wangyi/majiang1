# Task 4 Review — 夹具补齐 + 规格 §9 全验收

**Reviewer:** task-scoped gate (read-only)  
**Date:** 2026-12-18  
**Verdict:** Spec ✅ · Quality **Pass**（带 Important）

## Spec checklist

| 约束 / §9 | 结果 | 证据 |
|---|---|---|
| 夹具 `ting-discard-ready` / `ting-peng-ready` 入类型、白名单、`start()` | ✅ | `SessionFixtureId` / `MELD_FIXTURE_IDS` / 两 install + 分支 |
| §9.1 听牌代出至终局 | ✅ | `ting-discard-ready` → enable → `phase === 'ended'`；安装断言向听 0 且不可自摸胡 |
| §9.2 向听 ≠ 0 → 400 | ✅ | 既有例；手牌改为固定高向听散牌（消除 14 一万仍听） |
| §9.3 开后关 → 停决策点、人手出牌 | ⚠️→按 Brief 备选计 ✅ | `ah-off-meta` 用 brief 备选；**实测空山 ting-peng 开托管后恒 `ended`，关路径从不执行**（见 Important） |
| §9.4 不能胡 → 自动过、无人类碰 | ✅ | `ting-peng-ready`：可碰不可胡 → enable 后无 PENG、离开 response_window |
| §9.5 未开 + 能胡不自动终局 | ✅ | 既有 `tsumo-ready` 例（Task 2/3） |
| §9.6 快照字段与开关一致 | ⚠️ 弱 | 开前 `autoHost=false` / `canEnable=true` 有；开后因常 `ended` 跳过 `autoHost===true`（既有 toggle 例仍断言开后 true） |
| 牌面可微调、不改 core | ✅ | ting-peng 改 455 条；diff 仅 session + test |
| 不提交 | ✅ | 报告 Commits: none |

## Quality

夹具安装断言齐全；`ting-peng` 按 brief「向听断言为准」微调合理。代出 / 代过两条主路径有专测。回归与全文件 GREEN 报告可信（本审抽跑关停/字段例亦 PASS）。

## Findings

### Critical

无。

### Important

1. **§9.3「关停停在决策点」实质未覆盖** — `ting-peng-ready` 抽空牌山，开托管自动过后恒 `phase=ended`（本审复现：`ended:true`）。`关托管` 用例恒走 `else { expect(on.phase).to.equal('ended') }`，从不断言 `enabled:false` / fingerprint 静止 / 人手 discard。Brief 备选允许该逃逸，故不判 Spec ❌，但规格条文「开着后关 → 停在人类决策点」仍缺可执行断言。建议：关停夹具**留墙**，或「只开标志再关」的非空山路径，去掉 ended 逃逸。
2. **字段一致例开后断言可空转** — 同夹具开后常 ended，`if (on.phase !== 'ended') expect(autoHost)` 被跳过；依赖既有 `已听时可开关` 的 `expect(on.autoHost).to.equal(true)` 兜底，Task 4 本例对 §9.6「与开关一致」贡献弱。

### Notes（非门禁）

- mocha 内联 CJS 与前 Task 一致；不据此判 ❌。
- 「向听不为 0」散牌加固正确，属质量加分。

## Gate decision

**Pass** — 可收口 Task 4；建议跟进 Important #1 再补一条真关停用例（不挡本门禁）。
