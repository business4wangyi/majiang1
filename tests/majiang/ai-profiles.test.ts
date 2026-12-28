import { expect } from 'chai';
import {
  AI_PROFILE_IDS,
  DEFAULT_AI_PROFILE,
  getAiProfileConfig,
  parseAiProfile,
  resolveAiProfileFromStrategy,
} from '../../src/majiang/strategy/heuristics/ai-profiles';
import { DEFAULT_P1_PARAMS } from '../../src/majiang/strategy/heuristics/p1-params';

describe('ai-profiles 策略档位预设', () => {
  it('应包含三档预设且 p1_enhanced 与 DEFAULT_P1_PARAMS 完全对齐，默认仍是 p1_enhanced', () => {
    expect(DEFAULT_AI_PROFILE).to.equal('p1_enhanced');
    expect(AI_PROFILE_IDS).to.deep.equal(['p1_enhanced', 'legacy', 'p1_mc']);
    const enhanced = getAiProfileConfig('p1_enhanced');
    expect(enhanced.strategy).to.equal('p1');
    expect(enhanced.label).to.equal('新 AI');
    expect(enhanced.p1Params).to.deep.equal(DEFAULT_P1_PARAMS);
    expect(enhanced.p1Params.callQualityGate).to.equal(1);
    expect(enhanced.p1Params.waitEaseWeight).to.equal(1);
    expect(enhanced.p1Params.earlyShapeTiebreak).to.equal(1);
    expect(enhanced.p1Params.opponentDefenseModel).to.equal(2);
  });

  it('p1_mc 测试档应映射到搜索策略并保留默认参数', () => {
    const mc = getAiProfileConfig('p1_mc');
    expect(mc.strategy).to.equal('p1_mc');
    expect(mc.label).to.equal('搜索试打');
    expect(mc.p1Params).to.deep.equal(DEFAULT_P1_PARAMS);
    mc.p1Params.callQualityGate = 0;
    expect(DEFAULT_P1_PARAMS.callQualityGate).to.equal(1);
  });

  it('legacy 应映射到旧策略且返回参数副本', () => {
    const leg = getAiProfileConfig('legacy');
    expect(leg.strategy).to.equal('legacy');
    expect(leg.label).to.equal('经典旧 AI');
    leg.p1Params.callQualityGate = 0;
    expect(DEFAULT_P1_PARAMS.callQualityGate).to.equal(1);
  });

  it('parseAiProfile 应校验合法值、忽略空值、拒绝已下线和非法值', () => {
    expect(parseAiProfile(undefined)).to.equal(undefined);
    expect(parseAiProfile(null)).to.equal(undefined);
    expect(parseAiProfile('')).to.equal(undefined);
    expect(parseAiProfile('p1_enhanced')).to.equal('p1_enhanced');
    expect(parseAiProfile('legacy')).to.equal('legacy');
    expect(parseAiProfile('p1_mc')).to.equal('p1_mc');
    expect(() => parseAiProfile('p1_ev')).to.throw();
    expect(() => parseAiProfile('unknown')).to.throw();
    expect(() => parseAiProfile(123)).to.throw();
  });

  it('resolveAiProfileFromStrategy 应与 DiscardStrategy 严格一一对应', () => {
    expect(resolveAiProfileFromStrategy('legacy')).to.equal('legacy');
    expect(resolveAiProfileFromStrategy('p1')).to.equal('p1_enhanced');
    expect(resolveAiProfileFromStrategy('p1_mc')).to.equal('p1_mc');
  });
});
