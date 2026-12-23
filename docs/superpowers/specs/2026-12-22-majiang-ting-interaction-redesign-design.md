# 设计：听牌交互重设计（听口条 + 出牌听提示 + 托管入口）

> **状态**：设计已人批；实施计划见 [2026-12-23 计划](../plans/2026-12-23-majiang-ting-interaction-redesign.md)  
> **日期**：2026-12-22  
> **前置**：[听牌后自动托管](2026-12-18-majiang-auto-host-design.md)（托管环语义不变，本规格只改入口、信息与文案）  
> **已修缺陷**：开托管后服务端打到终局，前端 `submitAutoHost` 不弹结算、残留选牌 → 卡死（同日已修，见 §8）

## 1. 问题

| 问题 | 现状 |
|------|------|
| 入口弱 | 手牌标题旁一个小勾选框 +「已听牌」角标 + 一次性提示，难发现、不像正式麻将产品 |
| 信息缺 | 不显示听哪几张、各剩几张；14 张出牌时不提示打哪张能听 |
| 文案与时机乱 | 「已听牌」「托管」说法不统一；终局后仍可能弹「已听牌，可勾选托管」 |

**不在本次范围**：托管过程逐步播放（仍一次请求跑完，终局直接弹结算）。

## 2. 目标与验收

| 目标 | 可观察验收 |
|------|------------|
| 听口条常驻 | 13 张且已听：手牌上方显示「听 5条 剩3 · 8条 剩2」；剩 0 灰显；状态变化实时更新 |
| 出牌听提示 | 14 张轮到自己：打出后能听的手牌带「听」角标；选中该牌浮出「打出后 听 …」 |
| 托管入口 | 听口条末尾「托管」按钮；托管中整条变托管色，按钮为「托管中 · 取消」 |
| 文案统一 | 听口前缀用「听」；删除「已听牌」角标与手牌标题旁勾选框 |
| 提示时机 | 仅首次进入听牌时提示一次；终局 / 加载中 / 托管中不提示 |
| 口径一致 | 可开托管 ⇔ 听口条有内容（同一数据源） |
| 分层 | UI 不算听口、不算剩余、不重写 core 胡牌判定 |

## 3. 交互

### 3.1 布局

```
            [ 听  5条 剩3 · 8条 剩2 ]  [ 托管 ]        ← 听口条（13 张已听时常驻）
 [1条][2条][3条][4条][4条][6条][7条]                   ← 手牌

 打出后  听 5条 剩3 · 8条 剩2                           ← 选中带角标的牌时浮出
 [1条][2条][3条][4条][4条][6条][7条]  [8万]             ← 14 张出牌
                                      └听┘             ← 打出后能听的牌带角标
```

### 3.2 状态流转

```mermaid
stateDiagram-v2
  [*] --> 未听
  未听 --> 出牌可听: 摸牌后有能听的打法
  出牌可听 --> 听牌: 打出带听角标的牌
  出牌可听 --> 未听: 打出其他牌
  听牌 --> 托管中: 点托管
  托管中 --> 听牌: 点托管中 取消
  托管中 --> 终局: 代打到胡或流局或他家胡
  听牌 --> 未听: 吃碰后不再听
  终局 --> [*]: 弹结算
```

### 3.3 元素规则

| 元素 | 规则 |
|------|------|
| 听口条 | `tingWaits` 非空时显示；每项牌面 +「剩N」；`remaining === 0` 灰显 |
| 托管按钮 | 位于听口条末尾；`canEnableAutoHost` 为真可点；托管中始终可取消；托管中手牌禁点 |
| 出牌角标 | `discardTingHints` 中的 `tileIndex` 对应手牌加「听」角标；选中时在手牌上方浮出该项 `waits` |
| 提示消息 | `tingWaits` 由空变非空且非终局、非托管时提示一次「已听牌，可点托管自动胡牌」 |
| 删除 | `#autoHostToggle` 勾选框、`#tingBadge`「已听牌」角标 |
| 终局 | 托管返回 `phase === 'ended'` 时立即弹结算并清空选牌 |

## 4. 文案

| 场景 | 文案 |
|------|------|
| 听口条 | 听 5条 剩3 · 8条 剩2 |
| 出牌浮层 | 打出后 听 5条 剩3 · 8条 剩2 |
| 手牌角标 | 听 |
| 托管按钮 | 托管 / 托管中 · 取消 |
| 首次提示 | 已听牌，可点托管自动胡牌 |

**PRD 同步**：`docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/prd.md` 与同目录 `ui/README.md` 的术语约定改为：允许「听」作听口文案；「立直」「荣和」仍禁用。

## 5. 架构分层

```mermaid
graph TB
  subgraph CORE["core 核心规则层"]
    C1["新增 RuleEngine.getWaitingTiles 返回听口牌"]
    C2["isTing 复用 getWaitingTiles 判定不变"]
  end
  subgraph SES["session 会话层"]
    S1["13张 计算 tingWaits 含剩余张数"]
    S2["14张 逐张试打 计算 discardTingHints"]
    S3["canEnableAutoHost 等于 tingWaits 非空且未终局"]
  end
  subgraph UI["UI 界面层"]
    U1["听口条 托管按钮 出牌角标 只读快照"]
  end
  C1 --> S1
  C1 --> S2
  S1 --> U1
  S2 --> U1
  S3 --> U1
```

| 层 | 职责 | 禁止 |
|----|------|------|
| core `RuleEngine` | `getWaitingTiles(player, ghost)`：按 34 种牌去重逐张 `canHu`，返回能胡的牌；`isTing` = 结果非空 | 感知 UI / 托管 |
| session `GameSession` / `table-snapshot` | 算剩余张数、逐张试打、写快照字段；按局面指纹缓存 | 改胡牌公式 |
| UI `app.js` / `index.html` / `styles.css` | 渲染听口条、托管按钮、角标与浮层 | 自算听口、剩余、向听 |

## 6. 快照字段

| 字段 | 类型 | 何时有值 |
|------|------|----------|
| `tingWaits` | `Array<{ tile: string; remaining: number }>` | 自己不需出牌（13 张态）且听口非空；否则 `[]` |
| `discardTingHints` | `Array<{ tileIndex: number; waits: Array<{ tile: string; remaining: number }> }>` | `player_turn` 且自己需出牌；只列打出后听口非空的手牌；否则 `[]` |
| `canEnableAutoHost` | `boolean` | 改口径：`tingWaits.length > 0` 且未终局（替换原「向听 0 或 isTing」） |

**剩余张数** = 4 −（自己手牌 + 四家牌河 + 四家明副露）中该牌数量；他家暗杠为牌背不计；最小为 0。  
**试打**：手牌按牌种去重，每种移出一张后调用 `getWaitingTiles`；同种牌的所有 `tileIndex` 共享结果。  
**性能**：最多 14 × 34 次 `canHu`；按 `fingerprint()` 缓存，同局面只算一次。

## 7. 测试

| 层 | 测试 |
|----|------|
| core | `getWaitingTiles`：门清单听 / 多面听、带副露、带鬼牌；`isTing` 行为不变 |
| session | `ting-discard-ready` 夹具断言 `discardTingHints` 非空且索引合法；`ting-peng-ready` 断言 `tingWaits` 与剩余张数；`canEnableAutoHost` 与 `tingWaits` 一致 |
| web 单测 | 结构断言：无 `#autoHostToggle` 勾选框与 `#tingBadge`；听口条与托管按钮存在；`submitAutoHost` 终局弹结算并清选牌 |
| web 浏览器 | 听牌夹具 → 点托管 → 终局弹结算；14 张出牌态角标可见 |
| 人工验收 | 自动化通过 ≠ 视觉通过；听口条、角标、托管态视觉须人工确认 |

## 8. 已修缺陷（同日）

开托管后 `GameSession.runAutoHostLoop` 一次跑到终局并返回 `phase: 'ended'`；前端 `submitAutoHost` 仅保存快照，不弹结算、不清选牌，导致手牌锁死、无弹窗、残留「已选」。已在 `submitAutoHost` 补「清空选牌 + `openResult` 时弹结算」，并在 `tests/majiang/web-table-v3.test.ts` 增加回归断言。

## 9. 范围边界

不做：托管过程逐步播放、托管环语义变更、复盘时间线改动、视觉冲顶。
