# Final Review — majiang auto-host（整分支）

**Reviewer:** Senior Code Reviewer (read-only)  
**Date:** 2026-12-18  
**Base:** `7bf41401aa2c0ce1d9726f1da819efe530629c66`  
**HEAD:** WORKING_TREE（无 commits）  
**Controller verification:** 52 passing（auto-host + web-table-v3 + meld-fixture + table-snapshot）— 本评审未重跑全套  
**Package:** `.superpowers/sdd/2026-12-18-majiang-auto-host/final-review-package.md`  
**Against:**  
- Spec: `docs/superpowers/specs/2026-12-18-majiang-auto-host-design.md`  
- Plan: `docs/superpowers/plans/2026-12-18-majiang-auto-host.md`

---

## Overall verdict

**merge-ready**（功能验收与全局硬约束成立；无 Critical）

建议合并前记一条 Important 跟进（Session/UI 在 `autoHost===true` 时对人手动作的防御），但不阻塞本波 U1 合入：主路径单测覆盖规格 §9，生产响应窗必含 `pass`，卡死可靠「关托管」恢复。

---

## Architecture map（实现是否落在正确层）

```mermaid
graph TB
  UI["Web 原型开关"] -->|"auto_host + enabled"| Bridge["api-bridge"]
  Bridge --> API["api-server 透传 body"]
  API --> Meta["applyAutoHostMeta"]
  Meta --> Loop["runAutoHostLoop"]
  Loop --> Step["tryAutoHostOneStep"]
  Step -->|"hu / pass"| ApplyR["applyHumanResponse"]
  Step -->|"discard"| ApplyD["applyHumanDiscard + pickDiscardIndex"]
  ApplyR --> AI["advanceAiUntilHumanOrEnd"]
  ApplyD --> AI
  AI --> Loop
  Snap["autoHost / canEnableAutoHost"] --> UI
  Core["RuleEngine.calculateShanten / canHu"] -.->|"只读调用"| Meta
  Core -.->|"不感知托管"| Step
```

---

## Global constraints checklist

| 约束 | 结论 | 证据 |
|------|------|------|
| 禁止改 core 胡碰杠公式 | **PASS** | diff 无 `src/majiang/core/`；仅 Session 调用既有 `calculateShanten` / `canHu` |
| 禁止人类改成 AIPlayer / 与 `AUTO_PLAY_MODE` 混开关 | **PASS** | 人类仍 `PlayerType.HUMAN`；`AUTO_PLAY_MODE` 仅既有 AI 续走临时抬起；独立 `autoHost` 字段与元动作 |
| 逻辑在 Session，禁止 UI 定时假点 | **PASS** | 代胡/代过/代出在 `runAutoHostLoop`；UI 只提交开关 + 禁手牌点击 |
| 文案「托管」勿「立直」主标签 | **PASS** | 可见文案为「托管」；合同测禁「立直」；`title="听牌后可托管"` 为 tooltip（计划原文），见 Suggestions |
| `auto_host` 为 Session 元动作 | **PASS** | `applyAction` 在 `availableActions` 校验前分支；不进 core 合法动作表 |

---

## Spec §9 acceptance mapping

| # | 规格验收 | 覆盖 | 结论 |
|---|----------|------|------|
| 1 | 听牌开托管无需人手 discard → 终局 | `ting-discard-ready` / tsumo / hu-ready | PASS |
| 2 | 向听≠0 → 400，`autoHost` 仍 false | 散牌 + fingerprint 未脏写 | PASS |
| 3 | 关托管后停人手决策、不再自动执行 | `ting-off-ready` + fingerprint 静置 | PASS（夹具人为无 pass，见 parked） |
| 4 | 响应窗不能胡 → 自动过、无人类碰 | `ting-peng-ready` | PASS |
| 5 | 未开托管能胡不自动终局 | `tsumo-ready` 未开用例 | PASS |
| 6 | 快照字段与开关一致 | 默认字段 + ting-off 开关一致 | PASS（默认用例未钉死 `canEnable` 真值，见 minors） |

---

## Findings

### Critical

（无）

### Important

1. **托管开启后仍受理人手 `applyAction`，且不续环（Scheme A）+ UI 只锁手牌**  
   - **Where:** `game-session.ts` `applyAction`（非 `auto_host` 分支无 `autoHost` 门禁）；`app.js` `renderHand` 禁点击，但 `renderActionBar` **不**读 `autoHost`。  
   - **Risk:** 若客户端在 `autoHost===true` 时仍打出碰/杠/胡（或测试夹具 `ting-off-ready` 故意无 pass 停住后点碰），碰后进入须出牌态：手牌已锁、环已退出 → **软卡死**，只能关托管恢复。  
   - **Production note:** `listHumanResponseActions` 在有吃碰杠时总会加 `PASS`，正常开托管会代过，主路径不易触发；API/脚本客户端仍可绕过 UI。  
   - **Fix direction（择一即可）:**  
     - Session：`autoHost===true` 时拒绝非 `auto_host` 动作；或  
     - 人手动作成功后若仍 `autoHost` 则再进 `runAutoHostLoop`（注意与 try 内 apply* 的重入）；或  
     - UI：`autoHost` 时锁整条动作条（含响应钮）。  
   - **Merge:** 不阻塞 U1；建议开 follow-up，勿当「已彻底防呆」。

2. **手牌标题行从视觉隐藏 → 常显（含移动端原 `display:none` 改为 flex）**  
   - **Where:** `styles.css` `.hand-head`；移动端注释已承认布局变化。  
   - **Risk:** U1 贴槽必要，但属可见布局变更；规格 §10 明确不做视觉冲顶。  
   - **Merge:** 代码可合；**产品/人工视觉（U2/冲顶）仍须人验**，自动化通过 ≠ 冲顶通过。

### Suggestions

- `title="听牌后可托管"`：可见主标签已是「托管」，但 PRD 对「听牌」主文案敏感；可改「听口就绪后可托管」或去掉「听牌」字样（计划 Task 6 原文如此，非回归）。  
- `defaultActionHandler` 离线演示只写 `autoHost`、不维护 `canEnableAutoHost`——仅本地 mock，可接受。  
- `auto-host.test.ts` 仍留 Task 2/3 阶段注释，合并前可清一次以免误导后续读者。  
- bridge 合同 `/enabled/` 过宽：建议收窄到 `auto_host` 邻域（见 deferred）。

---

## Deferred minors triage

| 项 | 判定 | 理由 |
|----|------|------|
| 默认快照测未断言 `canEnableAutoHost` 真值 | **ok-to-ship** | 类型/存在性已测；真值有 ting / 散牌用例钉死 |
| early tests 未用 imports | **ok-to-ship** | 卫生项；不挡功能 |
| contract `/enabled/` regex 过松 | **ok-to-ship** | 有 `auto_host` 断言并列；收紧为 nice-to-have |
| hand-head 可见性变更须人验 | **ok-to-ship（代码）/ 合入后必人验** | 非逻辑缺陷；冲顶门禁另走，不挡本功能 merge |
| 仅合同 UI 测、无浏览器 E2E | **ok-to-ship** | 规格验收单测优先；E2E 属后续矩阵 |
| `ting-off-ready` 故意无 pass | **ok-to-ship** | 注释已标明；专为未终局关托管；勿当生产窗行为 |

**must-fix-before-merge（deferred 列表内）：无**

---

## Diff hygiene / scope

| 区域 | 评价 |
|------|------|
| Session + snapshot + tests + prototype | 落点与计划一致 |
| 未改 `api-server` 专用分支 | OK：`SessionActionInput` 透传 `enabled` |
| 未改 core / AIPlayer | OK |
| 三套 ting 夹具 + MELD_FIXTURE_IDS | OK；`ting-off` 人为缺口有文档 |
| 工作区另有 `.codegraph/`、本 plan/spec 未跟踪 | 合入时按产物策略：plan/spec 应入库；`.codegraph/` 勿当本功能 diff |

---

## Residual risks（合入后仍成立）

1. 长对局在单次 `auto_host enabled:true` 请求内同步跑环至终局/卡住——关托管无法中断该次请求中途（同步模型固有；规格「立刻跑环」一致）。  
2. Scheme A 不重入：人手在托管态成功动作后不会自动续代打（见 Important #1）。  
3. 视觉：手牌头行常显后的桌面/移动密度与竞品对齐，须人工冲顶。

---

## Recommendation

**可以按功能分支合入（merge-ready）。**  
合并说明建议点名：Session 托管环 + 快照字段 + 原型开关；硬约束未破；Important #1 记 follow-up；布局变更挂人工视觉验收，不宣称冲顶通过。
