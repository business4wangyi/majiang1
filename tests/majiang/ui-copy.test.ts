import { expect } from 'chai';
import path from 'path';

describe('ui-copy 状态句式（最小设计系统试点）', () => {
  const UiCopy = require(path.resolve(
    __dirname,
    '../../docs/majiang/web-ui-prototype/ui-copy.js'
  )) as {
    UNWIRED: string;
    formatLoadError: (what: string, reason: string) => string;
    emptyState: (objectName: string, nextAction: string) => string;
    busyState: (action: string) => string;
    unwiredLabel: (featureId?: string) => string;
    lobby: { emptyRecent: string; ctaBusy: string; friendsUnwiredFeatureId: string; errorRetry: string };
  };

  it('加载失败句式为「发生了什么：中文原因」且不重复前缀', () => {
    expect(UiCopy.formatLoadError('创建对局失败', '未连接对局 API')).to.equal(
      '创建对局失败：未连接对局 API'
    );
    expect(
      UiCopy.formatLoadError('创建对局失败', '创建对局失败：未连接对局 API')
    ).to.equal('创建对局失败：未连接对局 API');
  });

  it('空态 / 忙态 / 未接入固定词', () => {
    expect(UiCopy.emptyState('最近对局', '开始一局后会在这里显示')).to.match(
      /^还没有最近对局，/
    );
    expect(UiCopy.lobby.emptyRecent).to.equal(
      UiCopy.emptyState('最近对局', '开始一局后会在这里显示')
    );
    expect(UiCopy.busyState('创建对局')).to.equal('正在创建对局…');
    expect(UiCopy.lobby.ctaBusy).to.equal('正在创建对局…');
    expect(UiCopy.UNWIRED).to.equal('未接入');
    expect(UiCopy.lobby.friendsUnwiredFeatureId).to.equal('F-06');
    expect(UiCopy.unwiredLabel('F-06')).to.equal('未接入（F-06）');
    expect(UiCopy.lobby.errorRetry).to.equal('重试');
  });
});
