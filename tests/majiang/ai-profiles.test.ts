import { expect } from 'chai';
import {
  AI_PROFILE_IDS,
  getAiProfileConfig,
  parseAiProfile,
  resolveAiProfileFromStrategy,
} from '../../src/majiang/strategy/heuristics/ai-profiles';

describe('ai-profiles 策略档位预设', () => {
  it('应包含三档预设且 p1_enhanced 启用增强 P1 参数', () => {
    expect(AI_PROFILE_IDS).to.deep.equal(['p1_enhanced', 'p1_ev', 'legacy']);
    const enhanced = getAiProfileConfig('p1_enhanced');
    expect(enhanced.strategy).to.equal('p1');
    expect(enhanced.p1Params.callQualityGate).to.equal(1);
    expect(enhanced.p1Params.waitEaseWeight).to.equal(1);
    expect(enhanced.p1Params.earlyShapeTiebreak).to.equal(1);
    expect(enhanced.p1Params.opponentDefenseModel).to.equal(2);
    expect(enhanced.p1Params.evDiscard).to.equal(0);
  });

  it('p1_ev 应在增强版基础上开启 evDiscard', () => {
    const ev = getAiProfileConfig('p1_ev');
    expect(ev.strategy).to.equal('p1');
    expect(ev.p1Params.evDiscard).to.equal(1);
    expect(ev.p1Params.callQualityGate).to.equal(1);
    expect(ev.p1Params.opponentDefenseModel).to.equal(2);
  });

  it('legacy 应映射到旧策略且不修改 DEFAULT_P1_PARAMS', () => {
    const leg = getAiProfileConfig('legacy');
    expect(leg.strategy).to.equal('legacy');
  });

  it('parseAiProfile 应校验合法值、忽略空值、拒绝非法值', () => {
    expect(parseAiProfile(undefined)).to.equal(undefined);
    expect(parseAiProfile(null)).to.equal(undefined);
    expect(parseAiProfile('')).to.equal(undefined);
    expect(parseAiProfile('p1_enhanced')).to.equal('p1_enhanced');
    expect(parseAiProfile('p1_ev')).to.equal('p1_ev');
    expect(parseAiProfile('legacy')).to.equal('legacy');
    expect(() => parseAiProfile('unknown')).to.throw();
    expect(() => parseAiProfile(123)).to.throw();
  });

  it('resolveAiProfileFromStrategy 应回落到闭合的 AiProfileId', () => {
    expect(resolveAiProfileFromStrategy('legacy')).to.equal('legacy');
    expect(resolveAiProfileFromStrategy('p1')).to.equal('p1_enhanced');
    expect(resolveAiProfileFromStrategy('p2')).to.equal('p1_ev');
  });
});
