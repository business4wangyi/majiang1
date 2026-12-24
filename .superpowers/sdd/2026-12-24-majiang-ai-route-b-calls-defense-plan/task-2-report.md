# Task 2 报告：AIPlayer.decideCall + 流程接入

**Status:** DONE
**Commit:** `f473f9c feat(majiang): P1 吃碰杠前先评估向听，拒绝时视为该座位过`（已 push 到 `feature/majiang-shanten-fix`，4f4b3e5..f473f9c）

## 实现

```mermaid
graph TB
  D["对手出牌 checkOtherPlayersResponse"] --> G["杠段 AI 分支"]
  D --> PE["碰段 AI 分支"]
  D --> C["吃段 AI 分支"]
  S["自摸后 checkSpecialActions"] --> SG["自杠 AI 分支"]
  G --> A["aiDeclinesCall gang"]
  PE --> B["aiDeclinesCall peng"]
  SG --> A2["aiDeclinesCall gang 传 selfGang.tiles 0"]
  C --> DC["decideCall chi 返回下标 或 -1 或 undefined"]
  A --> X["AIPlayer.decideCall"]
  B --> X
  A2 --> X
  DC --> X
  X --> P1["p1：call-evaluator 向听评估"]
  X --> L["legacy / p2：一律做，吃返回 undefined"]
```

- `src/majiang/strategy/agents/ai-player.ts`：import `bestChiIndex/shouldGang/shouldPeng`；`getDiscardStrategy` 后新增重载 `decideCall`（与 brief 逐字一致）。
- `src/majiang/ui/game-event-handler.ts`：
  - `getGhostTile` 后新增私有 `aiDeclinesCall`（非 AIPlayer 一律 false；调用前同步本局鬼）。
  - `checkSpecialActions`：`RuleEngine.canGang(...)` 结果存为 `selfGang`（与选择分支同一函数作用域，可见），AI 分支改为 `GANG && !aiDeclinesCall(player,'gang',selfGang.tiles![0])`，拒绝时落到 PASS → 返回 false。
  - `checkOtherPlayersResponse` 杠 / 碰 / 吃三段 AI 分支按 brief 替换；吃段把 `chiIndex` 传给 `handleChi`（其第 3 参数 `selectedCombinationIndex?` 已存在）；`-1` 时视为不吃。
  - 人类分支、胡分支、`src/majiang/core/` 均未改动。
- 补杠核对：`RuleEngine.checkBuGang` 返回 `tiles: [...set.tiles, matchingTile]`，`tiles[0]` 是副露里那张而非手牌；但 `shouldGang` 用 `sameKind`（按花色+点数）匹配手牌与碰组，所以传 `tiles[0]` 能正确识别补杠并找到手里第 4 张。暗杠 `tiles` 为手中 4 张，同样正确。

## TDD 证据

### RED（实现前）
命令：
```
node -e "require('ts-node/register');const M=require('mocha');const m=new M({timeout:30000});['tests/majiang/call-evaluator.test.ts','tests/majiang/p1-call-flow.test.ts'].forEach(f=>m.addFile(require('path').resolve(f)));m.run(f=>process.exitCode=f?1:0)"
```
输出（节选）：
```
TSError: ⨯ Unable to compile TypeScript:
tests/majiang/call-evaluator.test.ts(111,15): error TS2339: Property 'decideCall' does not exist on type 'AIPlayer'.
... (共 5 处同类错误)
```
符合 brief 预期。

### GREEN（实现后）
命令（brief Step 8 列出的 5 个文件，用 global-constraints 的 node -e 形式）：
```
node -e "require('ts-node/register');...['tests/majiang/call-evaluator.test.ts','tests/majiang/p1-call-flow.test.ts','tests/majiang/discard-ranker.test.ts','tests/majiang/api-game.test.ts','tests/majiang/rob-kong-session.test.ts']..."
```
输出：EXIT=0，`31 passing (682ms)`，含：
```
✔ P1：已听牌不碰
✔ legacy：一律做（碰 / 杠 true，吃 undefined）
✔ P1：吃返回最优组合下标
✔ P1 一向听可碰南 → 调用 handlePeng
✔ P1 拒碰 3万 后，下家 legacy 仍可吃
✔ P1 作下家吃 3万：把最优组合下标传给 handleChi
✔ P1 暗杠会升向听 → checkSpecialActions 不杠
```

### 全量
`npm test` → EXIT=0，`3606 passing (7s)`，0 failing。

## 改动文件
| 文件 | 变更 |
|---|---|
| src/majiang/strategy/agents/ai-player.ts | +12 |
| src/majiang/ui/game-event-handler.ts | +45 / −17 |
| tests/majiang/call-evaluator.test.ts | +31（import + decideCall 3 例） |
| tests/majiang/p1-call-flow.test.ts | 新建 100 行（4 例） |

## 测试 setup 适配
无。brief 中的 `new Game()`、`addPlayer`、`setCurrentPlayerIndex`、`getAllPlayers`、`new GameEventHandler(game, TileManager.getInstance(), players)`、`new AIPlayer(name, strategy)` 与真实 API 一致，测试逐字使用。

## 自审
- 只有 `discardStrategy === 'p1'` 的 AIPlayer 会拒绝鸣牌；legacy / p2 碰杠恒 true、吃返回 undefined → `handleChi(..., undefined)` 与原调用等价；人类非 AIPlayer → `aiDeclinesCall` false 且人类分支未动。
- 拒碰后流程自然落到下一段（吃段），流程测试 2 验证了 legacy 下家仍可吃。
- 杠段拒绝后不 return，继续检查碰——同一玩家（持 3 张）可能接着被问碰，P1 会再按 shouldPeng 评估，这是 brief 设计的行为。
- 未暂存 `.superpowers/sdd/.gitignore` 与未跟踪的计划文件。

## 疑虑
- 无阻塞问题。小提示：杠段被 P1 拒绝后，同一 P1 玩家会进入碰段再评估一次碰（按设计；向听不降则也不碰）。
