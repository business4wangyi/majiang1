# 麻将 P1 AI 进攻端优化设计：补全对手副露明牌与鸣牌有效牌择优

- 日期：2026-12-24
- 分支：`develop`
- 背景：6000 局中盘防守实测表明，在当前「胜局占比（和牌率）」评测体系下，中盘防守会拖慢听牌速度；本轮转向进攻端最直接的两个短板。

## 1. 问题定位

1. **漏算对手副露明牌**：`game-event-handler.ts` 的 `collectVisibleDiscards()` 只收集弃牌，未包含其他 3 家已亮出的吃/碰/杠副露牌（每局约 10~15 张明牌）。P1 计算有效牌（`ukeire`）时会把已被对手碰/杠光的牌误判为牌山仍有余量，导致听死牌。
2. **鸣牌不看有效牌**：`call-evaluator.ts` 中 `bestChiIndex` 在多个吃法都能降向听时仅取第一个，不比较吃后剩余有效牌数量；`shouldPeng` 与 `bestChiIndex` 也未拦住「鸣牌后有效牌为 0（死听）」的动作。

## 2. 设计方案

```mermaid
graph LR
  A["collectOpponentMeldTiles 收集对手副露明牌"] --> B["countSeen 扣减已见牌 避免听死牌"]
  A --> C["call-evaluator 吃碰按有效牌择优并拦住 0 进张死听"]
  B --> D["1000 局复式对局实测和牌率"]
  C --> D
```

### 2.1 对手副露明牌通道（与熟张弃牌解耦）
- `GameEventHandler#collectOpponentMeldTiles(excludePlayer: Player): Tile[]`：收集除 `excludePlayer` 外其他玩家 `revealedSets` 中的全部牌。
- `DiscardRankContext` 新增可选字段 `visibleMelds?: Tile[]`（不混入 `visibleDiscards`，保持 `scoreDanger` 熟张判定语义纯净）。
- `countSeen(ctx)` 将 `ctx.visibleMelds ?? []` 纳入已见牌计数。
- `AIPlayer` 新增 `visibleMelds: Tile[]` 缓存，在 `makeDecision` / `decideCall` 前同步。

### 2.2 鸣牌有效牌择优与防死听
- `discard-ranker.ts` 导出 `countUkeireForHand(rest, meldCount, shanten, seen, ghost)` 供 `call-evaluator.ts` 复用。
- `shouldPeng(hand, sets, tile, ghost, visibleTiles?)`：碰后打一张的最小向听严格小于当前向听，**且**该最小向听下的最大剩余有效牌 `> 0`。
- `bestChiIndex(hand, sets, tile, ghost, visibleTiles?)`：在所有能严格降向听的吃法中，先选向听最小者，同向听下选剩余有效牌最多者，且要求剩余有效牌 `> 0`；否则返回 `-1`。
- `visibleTiles` 为可选参数，不传时仅按手牌+自身副露构建 `seen`，保持向后兼容。

## 3. 验证门禁

1. 单元测试：覆盖对手副露扣减有效牌、多种吃法按有效牌择优、碰/吃后 0 进张放弃鸣牌。
2. 1000 局复式对局实测：新 P1 对 3 个旧版 AI、以及新 P1 对 3 个改前基准（或旧策略）的和牌率对比。
