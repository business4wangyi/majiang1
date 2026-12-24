import { expect } from 'chai';
import { setAutoPlayMode } from '../../../src/majiang/config/runtime-state';
import { createHarness } from '../../../scripts/training/majiang/selfplay/harness';

describe('selfplay · 复式对局 harness', function () {
  this.timeout(180_000);
  after(() => setAutoPlayMode(false));

  it('同一种子打两遍逐局一致；庄家固定座位 0；挑战者 4 个座位各坐一次', async () => {
    const h = createHarness();
    const a = await h.playSeed(11, { strategy: 'p1' }, { strategy: 'legacy' });
    const b = await h.playSeed(11, { strategy: 'p1' }, { strategy: 'legacy' });
    expect(a).to.deep.equal(b);
    expect(a.every((o) => !o.softFail)).to.equal(true);
    expect(a.map((o) => o.challengerSeat)).to.deep.equal([0, 1, 2, 3]);
    expect(a.every((o) => o.bankerSeat === 0 && o.seed === 11)).to.equal(true);
  });
});
