import { expect } from 'chai';
import { setAutoPlayMode } from '../../../src/majiang/config/runtime-state';
import { createHarness } from '../../../scripts/training/majiang/selfplay/harness';

describe('selfplay · 复式对局 harness', function () {
  this.timeout(180_000);
  after(() => setAutoPlayMode(false));

  it('同一种子打两遍逐局一致；庄家固定座位 0；挑战者 4 个座位各坐一次；结算零和完整', async () => {
    const h = createHarness();
    const a = await h.playSeed(11, { strategy: 'p1' }, { strategy: 'legacy' });
    const b = await h.playSeed(11, { strategy: 'p1' }, { strategy: 'legacy' });
    expect(a).to.deep.equal(b);
    expect(a.every((o) => !o.softFail)).to.equal(true);
    expect(a.map((o) => o.challengerSeat)).to.deep.equal([0, 1, 2, 3]);
    expect(a.every((o) => o.bankerSeat === 0 && o.seed === 11)).to.equal(true);
    expect(a.every((o) => o.enableGhost === false)).to.equal(true);
    for (const o of a) {
      expect(o.deltas).to.be.an('array').with.lengthOf(4);
      const sum = o.deltas!.reduce((s, d) => s + d, 0);
      expect(sum).to.equal(0);
      expect(o.challengerDelta).to.equal(o.deltas![o.challengerSeat]);
      if (o.winners.length === 0) {
        expect(o.winKind).to.equal('draw');
        expect(o.loserSeat).to.equal(null);
      } else {
        expect(['tsumo', 'ron']).to.include(o.winKind);
        if (o.winKind === 'ron') {
          expect(o.loserSeat).to.be.within(0, 3);
          expect(o.deltas![o.loserSeat!]).to.be.lessThan(0);
        } else {
          expect(o.loserSeat).to.equal(null);
        }
      }
    }
  });

  it('支持鬼牌局模式（enableGhost=true）且可复现、零和结算', async () => {
    const h = createHarness({ enableGhost: true });
    const a = await h.playSeed(11, { strategy: 'p1' }, { strategy: 'p1' });
    const b = await h.playSeed(11, { strategy: 'p1' }, { strategy: 'p1' });
    expect(a).to.deep.equal(b);
    expect(a.every((o) => !o.softFail && o.enableGhost === true)).to.equal(true);
    // 镜像局：4 个座位轮换后净得分和严格为 0
    const challengerSum = a.reduce((s, o) => s + (o.challengerDelta ?? 0), 0);
    expect(challengerSum).to.equal(0);
  });
});
