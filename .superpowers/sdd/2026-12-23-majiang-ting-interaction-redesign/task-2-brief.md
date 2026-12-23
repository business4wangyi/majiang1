### Task 2: 托管夹具换成真听牌手牌

**Files:**
- Modify: `src/majiang/session/game-session.ts:1139-1153`（`installTingPengReadyFixture` 手牌）
- Modify: `src/majiang/session/game-session.ts:1196-1210`（`installTingOffReadyFixture` 手牌）
- Test: `tests/majiang/ting-waits.test.ts`

**Interfaces:**
- Consumes: `RuleEngine.getWaitingTiles`（Task 1）
- Produces: `ting-peng-ready` / `ting-off-ready` 人类手牌 = `111 234 567万 55条 78筒`，真实听口 `['6筒', '9筒']`，碰 5条 不胡。

- [ ] **Step 1: 写失败测试**

在 `tests/majiang/ting-waits.test.ts` 顶部 import 区追加：

```ts
import sinon from 'sinon';
import { GameSession } from '../../src/majiang/session/game-session';
import * as input from '../../src/majiang/ui/input';
import { setAutoPlayMode } from '../../src/majiang/config/runtime-state';
```

文件末尾追加：

```ts
describe('托管夹具为真听牌', function () {
  this.timeout(60000);
  let logStub: sinon.SinonStub;
  let askStub: sinon.SinonStub;
  beforeEach(() => {
    logStub = sinon.stub(console, 'log');
    askStub = sinon.stub(input, 'askQuestion').resolves('n');
    setAutoPlayMode(false);
  });
  afterEach(() => {
    logStub.restore();
    askStub.restore();
  });

  for (const fixture of ['ting-peng-ready', 'ting-off-ready'] as const) {
    it(`${fixture}：人类 13 张手牌 canHu 真听 6筒 9筒`, () => {
      const session = GameSession.create({ mode: 'api', gameId: `tw-${fixture}`, fixture });
      session.start();
      const human = session.game.getAllPlayers().find((p) => p.type === PlayerType.HUMAN)!;
      expect(labels(RuleEngine.getWaitingTiles(human, session.game.ghostTile))).to.deep.equal([
        '6筒',
        '9筒',
      ]);
    });
  }
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts`
Expected: FAIL，实际听口为 `[]`

- [ ] **Step 3: 换手牌**

`installTingPengReadyFixture` 中 `human.handTiles = [...]` 整段替换为：

```ts
    human.handTiles = [
      new Tile(TileType.WAN, 1, 9901),
      new Tile(TileType.WAN, 1, 9902),
      new Tile(TileType.WAN, 1, 9903),
      new Tile(TileType.WAN, 2, 9904),
      new Tile(TileType.WAN, 3, 9905),
      new Tile(TileType.WAN, 4, 9906),
      new Tile(TileType.WAN, 5, 9907),
      new Tile(TileType.WAN, 6, 9908),
      new Tile(TileType.WAN, 7, 9909),
      new Tile(TileType.TIAO, 5, 9910),
      new Tile(TileType.TIAO, 5, 9911),
      new Tile(TileType.TONG, 7, 9912),
      new Tile(TileType.TONG, 8, 9913),
    ];
```

同时把该方法上方注释里的 `ponytail: brief 的 55+孤张 向听≠0；改为 455 条（仍两张 5 条）以过安装断言，不改 core。` 改为：

```ts
   * 手牌 111 234 567万 55条 78筒：真听 6筒/9筒，碰 5条 不胡。
```

`installTingOffReadyFixture` 中 `human.handTiles = [...]` 整段替换为（id 9921 起）：

```ts
    human.handTiles = [
      new Tile(TileType.WAN, 1, 9921),
      new Tile(TileType.WAN, 1, 9922),
      new Tile(TileType.WAN, 1, 9923),
      new Tile(TileType.WAN, 2, 9924),
      new Tile(TileType.WAN, 3, 9925),
      new Tile(TileType.WAN, 4, 9926),
      new Tile(TileType.WAN, 5, 9927),
      new Tile(TileType.WAN, 6, 9928),
      new Tile(TileType.WAN, 7, 9929),
      new Tile(TileType.TIAO, 5, 9930),
      new Tile(TileType.TIAO, 5, 9931),
      new Tile(TileType.TONG, 7, 9932),
      new Tile(TileType.TONG, 8, 9933),
    ];
```

两个夹具原有「向听 0」「需可碰不可胡」安装断言保留不动。

- [ ] **Step 4: 跑测试确认通过，托管用例不回退**

Run: `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts tests/majiang/auto-host.test.ts`
Expected: 全部 PASS

- [ ] **Step 5: Commit（须用户授权）**

```bash
git add src/majiang/session/game-session.ts tests/majiang/ting-waits.test.ts
git commit -m "fix(majiang): ting-peng-ready 与 ting-off-ready 夹具改为真听牌手牌"
git push
```

---

