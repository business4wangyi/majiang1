### Task 2: AIPlayer.decideCall + 流程接入

**Files:**
- Modify: `src/majiang/strategy/agents/ai-player.ts`（import 区第 7-9 行；第 41-43 行 `getDiscardStrategy` 之后新增方法）
- Modify: `src/majiang/ui/game-event-handler.ts`（第 68-71 行 `getGhostTile` 之后新增私有方法；第 1118-1121 行、第 1137-1139 行 `checkSpecialActions`；第 1400-1406 行杠段、第 1432-1438 行碰段、第 1462-1468 行吃段）
- Modify: `tests/majiang/call-evaluator.test.ts`（追加 `decideCall` 测例）
- Create: `tests/majiang/p1-call-flow.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `shouldPeng` / `bestChiIndex` / `shouldGang`
- Produces:
  - `AIPlayer.decideCall(action: 'peng' | 'gang', tile: Tile): boolean`
  - `AIPlayer.decideCall(action: 'chi', tile: Tile): number | undefined`（P1：组合下标或 `-1` 表示不吃；非 P1：`undefined` 表示沿用 `handleChi` 原选组逻辑）
  - `GameEventHandler` 私有 `aiDeclinesCall(player: Player, action: 'peng' | 'gang', tile: Tile): boolean`

- [ ] **Step 1: 在 `tests/majiang/call-evaluator.test.ts` 末尾追加 `decideCall` 失败测试**

文件顶部 import 区追加：

```ts
import { AIPlayer } from '../../src/majiang/strategy/agents/ai-player';
```

文件末尾追加：

```ts
describe('AIPlayer.decideCall', () => {
  const tenpaiShanpon = (): Tile[] => hand([
    [W, 1], [W, 2], [W, 3], [S, 4], [S, 5], [S, 6],
    [P, 7], [P, 8], [P, 9], [F, 1], [F, 1], [F, 2], [F, 2],
  ]);

  it('P1：已听牌不碰', () => {
    const ai = new AIPlayer('P1', 'p1');
    ai.handTiles = tenpaiShanpon();
    expect(ai.decideCall('peng', tile(F, 2))).to.equal(false);
  });

  it('legacy：一律做（碰 / 杠 true，吃 undefined）', () => {
    const ai = new AIPlayer('legacy', 'legacy');
    ai.handTiles = tenpaiShanpon();
    expect(ai.decideCall('peng', tile(F, 2))).to.equal(true);
    expect(ai.decideCall('gang', tile(F, 2))).to.equal(true);
    expect(ai.decideCall('chi', tile(W, 4))).to.equal(undefined);
  });

  it('P1：吃返回最优组合下标', () => {
    const ai = new AIPlayer('P1', 'p1');
    ai.handTiles = hand([
      [W, 1], [W, 1], [W, 2], [W, 4], [S, 7], [S, 8], [S, 9],
      [P, 1], [P, 2], [P, 3], [F, 1], [F, 1], [F, 4],
    ]);
    expect(ai.decideCall('chi', tile(W, 3))).to.equal(1);
  });
});
```

- [ ] **Step 2: 写流程失败测试 `tests/majiang/p1-call-flow.test.ts`**

```ts
import { expect } from 'chai';
import sinon from 'sinon';
import { Game } from '../../src/majiang/core/game';
import { Tile, TileType } from '../../src/majiang/core/tile';
import { TileManager } from '../../src/majiang/core/tile-manager';
import { AIPlayer } from '../../src/majiang/strategy/agents/ai-player';
import { GameEventHandler } from '../../src/majiang/ui/game-event-handler';

const W = TileType.WAN;
const S = TileType.TIAO;
const P = TileType.TONG;
const F = TileType.FENG;
const J = TileType.JIAN;

let nextId = 1;
function hand(spec: Array<[TileType, number]>): Tile[] {
  return spec.map(([type, value]) => new Tile(type, value, nextId++));
}
/** 13 张互不成对、不能对 3万 / 南 作任何响应的散牌 */
const junk = (): Tile[] => hand([
  [S, 1], [S, 4], [S, 7], [P, 2], [P, 5], [P, 8], [F, 3],
  [F, 4], [J, 1], [J, 2], [J, 3], [S, 9], [P, 9],
]);

/** 0 号座位出牌；p1Seat 为 P1，其余 legacy */
function table(hands: Tile[][], p1Seat: number) {
  const game = new Game();
  hands.forEach((h, i) => {
    const p = new AIPlayer(`AI${i}`, i === p1Seat ? 'p1' : 'legacy');
    p.handTiles = h;
    game.addPlayer(p);
  });
  game.setCurrentPlayerIndex(0);
  const players = game.getAllPlayers();
  const handler = new GameEventHandler(game, TileManager.getInstance(), players);
  return { handler, players };
}

describe('P1 鸣牌流程接入', () => {
  afterEach(() => sinon.restore());

  it('P1 一向听可碰南 → 调用 handlePeng', async () => {
    const p1Hand = hand([
      [W, 1], [W, 2], [W, 3], [S, 4], [S, 5], [S, 6],
      [P, 7], [P, 9], [F, 1], [F, 1], [F, 2], [F, 2], [F, 3],
    ]);
    const { handler, players } = table([junk(), junk(), p1Hand, junk()], 2);
    const peng = sinon.stub(handler, 'handlePeng').resolves(true);
    const handled = await handler.checkOtherPlayersResponse(new Tile(F, 2, nextId++));
    expect(handled).to.equal(true);
    expect(peng.calledOnceWith(players[2])).to.equal(true);
  });

  it('P1 拒碰 3万 后，下家 legacy 仍可吃', async () => {
    // P1：33万 456条 789筒 123筒 56万，听 4万/7万，碰 3万 不降向听
    const p1Hand = hand([
      [W, 3], [W, 3], [S, 4], [S, 5], [S, 6], [P, 7], [P, 8],
      [P, 9], [P, 1], [P, 2], [P, 3], [W, 5], [W, 6],
    ]);
    const nextHand = hand([
      [W, 1], [W, 2], [S, 1], [S, 4], [S, 7], [P, 2], [P, 5],
      [P, 8], [F, 3], [F, 4], [J, 1], [J, 2], [J, 3],
    ]);
    const { handler, players } = table([junk(), nextHand, p1Hand, junk()], 2);
    const peng = sinon.stub(handler, 'handlePeng').resolves(true);
    const chi = sinon.stub(handler, 'handleChi').resolves(true);
    const handled = await handler.checkOtherPlayersResponse(new Tile(W, 3, nextId++));
    expect(handled).to.equal(true);
    expect(peng.called).to.equal(false);
    expect(chi.calledOnce).to.equal(true);
    expect(chi.firstCall.args[0]).to.equal(players[1]);
    expect(chi.firstCall.args[2]).to.equal(undefined);
  });

  it('P1 作下家吃 3万：把最优组合下标传给 handleChi', async () => {
    const p1Hand = hand([
      [W, 1], [W, 1], [W, 2], [W, 4], [S, 7], [S, 8], [S, 9],
      [P, 1], [P, 2], [P, 3], [F, 1], [F, 1], [F, 4],
    ]);
    const { handler, players } = table([junk(), p1Hand, junk(), junk()], 1);
    const chi = sinon.stub(handler, 'handleChi').resolves(true);
    await handler.checkOtherPlayersResponse(new Tile(W, 3, nextId++));
    expect(chi.calledOnce).to.equal(true);
    expect(chi.firstCall.args[0]).to.equal(players[1]);
    expect(chi.firstCall.args[2]).to.equal(1);
  });

  it('P1 暗杠会升向听 → checkSpecialActions 不杠', async () => {
    const p1Hand = hand([
      [W, 1], [W, 1], [W, 1], [W, 1], [W, 2], [W, 3], [S, 4],
      [S, 5], [S, 6], [P, 7], [P, 8], [P, 9], [F, 1], [F, 2],
    ]);
    const { handler, players } = table([p1Hand, junk(), junk(), junk()], 0);
    players[0].lastDrawnTile = p1Hand[13];
    const gang = sinon.stub(handler, 'handleGang').resolves(true);
    const handled = await handler.checkSpecialActions(players[0]);
    expect(handled).to.equal(false);
    expect(gang.called).to.equal(false);
  });
});
```

- [ ] **Step 3: 运行确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/call-evaluator.test.ts tests/majiang/p1-call-flow.test.ts --timeout 20000`
Expected: FAIL — ts-node 报 `Property 'decideCall' does not exist on type 'AIPlayer'`

- [ ] **Step 4: `ai-player.ts` 新增 `decideCall`**

import 区第 9 行之后追加：

```ts
import { bestChiIndex, shouldGang, shouldPeng } from '../heuristics/call-evaluator';
```

第 41-43 行 `getDiscardStrategy` 方法之后追加：

```ts
  /** 鸣牌意愿：P1 按向听评估；其他策略一律做（吃返回 undefined 即沿用原选组） */
  public decideCall(action: 'peng' | 'gang', tile: Tile): boolean;
  public decideCall(action: 'chi', tile: Tile): number | undefined;
  public decideCall(action: 'peng' | 'gang' | 'chi', tile: Tile): boolean | number | undefined {
    if (this.discardStrategy !== 'p1') return action === 'chi' ? undefined : true;
    const sets = this.revealedSets ?? [];
    if (action === 'chi') return bestChiIndex(this.handTiles, sets, tile, this.ghostTile);
    if (action === 'peng') return shouldPeng(this.handTiles, sets, tile, this.ghostTile);
    return shouldGang(this.handTiles, sets, tile, this.ghostTile);
  }
```

- [ ] **Step 5: `game-event-handler.ts` 新增私有判定方法**

第 68-71 行 `getGhostTile` 之后追加：

```ts
  /** P1 评估后不碰 / 不杠时返回 true；人类与其他策略一律 false（照旧执行） */
  private aiDeclinesCall(player: Player, action: 'peng' | 'gang', tile: Tile): boolean {
    if (!(player instanceof AIPlayer)) return false;
    player.setGhostTile(this.game.ghostTile);
    return !player.decideCall(action, tile);
  }
```

- [ ] **Step 6: `checkSpecialActions` 自杠分支接入**

第 1118-1121 行替换为：

```ts
    // 检查是否可以杠牌
    const selfGang = RuleEngine.canGang(player, null, { currentPlayer: player, allPlayers: this.game.getAllPlayers() });
    if (selfGang.canGang) {
      possibleActions.push(PlayerAction.GANG);
    }
```

第 1137-1139 行替换为：

```ts
      } else if (
        possibleActions.includes(PlayerAction.GANG) &&
        !this.aiDeclinesCall(player, 'gang', selfGang.tiles![0])
      ) {
        selectedAction = PlayerAction.GANG;
```

（暗杠 / 补杠时 `canGang` 必带 `tiles`；`handleGang(player, null)` 按同一顺序先暗杠后补杠，目标一致。）

- [ ] **Step 7: `checkOtherPlayersResponse` 杠 / 碰 / 吃三段接入**

第 1400-1406 行（杠段 AI 分支）替换为：

```ts
      if (gangPlayer.type === PlayerType.AI) {
        if (this.aiDeclinesCall(gangPlayer, 'gang', discardedTile)) {
          debugLog(`AI玩家 ${gangPlayer.name} 评估后不杠`);
        } else {
          // AI玩家自动杠牌
          debugLog(`AI玩家 ${gangPlayer.name} 自动选择杠牌`);
          const gangSuccess = await this.handleGang(gangPlayer, discardedTile);
          if (gangSuccess) {
            return true;
          }
        }
```

第 1432-1438 行（碰段 AI 分支）替换为：

```ts
      if (pengPlayer.type === PlayerType.AI) {
        if (this.aiDeclinesCall(pengPlayer, 'peng', discardedTile)) {
          debugLog(`AI玩家 ${pengPlayer.name} 评估后不碰`);
        } else {
          // AI玩家自动碰牌
          debugLog(`AI玩家 ${pengPlayer.name} 自动选择碰牌`);
          const pengSuccess = await this.handlePeng(pengPlayer, discardedTile);
          if (pengSuccess) {
            return true;
          }
        }
```

第 1462-1468 行（吃段 AI 分支）替换为：

```ts
      if (nextPlayer.type === PlayerType.AI) {
        let chiIndex: number | undefined;
        if (nextPlayer instanceof AIPlayer) {
          nextPlayer.setGhostTile(this.game.ghostTile);
          chiIndex = nextPlayer.decideCall('chi', discardedTile);
        }
        if (chiIndex === -1) {
          debugLog(`AI玩家 ${nextPlayer.name} 评估后不吃`);
        } else {
          // AI玩家自动吃牌
          debugLog(`AI玩家 ${nextPlayer.name} 自动选择吃牌`);
          const chiSuccess = await this.handleChi(nextPlayer, discardedTile, chiIndex);
          if (chiSuccess) {
            return true;
          }
        }
```

三段的 `} else {` 人类分支保持原样。替换前先 Read 对应行确认行号未漂移（Step 5、6 会使后续行号下移约 6~8 行）。

- [ ] **Step 8: 运行确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/call-evaluator.test.ts tests/majiang/p1-call-flow.test.ts tests/majiang/discard-ranker.test.ts tests/majiang/api-game.test.ts tests/majiang/rob-kong-session.test.ts --timeout 30000`
Expected: 全部 PASS

- [ ] **Step 9: Commit（用户要求提交后再执行）**

```bash
git add src/majiang/strategy/agents/ai-player.ts src/majiang/ui/game-event-handler.ts \
  tests/majiang/call-evaluator.test.ts tests/majiang/p1-call-flow.test.ts
git commit -m "$(cat <<'EOF'
feat(majiang): P1 吃碰杠前先评估向听，拒绝时视为该座位过

EOF
)"
```

---

