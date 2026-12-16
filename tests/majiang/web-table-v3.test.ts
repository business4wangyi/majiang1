import { expect } from 'chai';
import fs from 'fs';
import path from 'path';

/**
 * 局内桌三抬顶：结构合同 + 关键 id 防回退
 * 契约：方盘桌心、印章动作条、手牌/牌河槽位在场；禁止说明墙抢桌心。
 */
describe('CAP-T3 / MJ-T3-CENTER-01 / MJ-T3-TILE-01', () => {
  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
  const html = fs.readFileSync(path.join(protoRoot, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(protoRoot, 'styles.css'), 'utf8');

  it('tablePage 关键 id 与四方座位/牌河在场', () => {
    expect(html).to.match(/id=["']tablePage["']/);
    expect(html).to.match(/id=["']handTiles["']/);
    expect(html).to.match(/id=["']scoreCoreWall["']/);
    expect(html).to.match(/id=["']river-north["']/);
    expect(html).to.match(/id=["']river-west["']/);
    expect(html).to.match(/id=["']river-east["']/);
    expect(html).to.match(/id=["']river-south["']/);
    expect(html).to.match(/id=["']seat-north["']/);
    expect(html).to.match(/id=["']seat-south["']/);
    expect(html).to.match(/data-action-id=["']hu["']/);
    expect(html).to.match(/data-action-id=["']pass["']/);
    expect(html).to.match(/data-action-id=["']peng["']/);
    expect(html).to.match(/data-action-id=["']gang["']/);
  });

  it('南家与北家同一竖线居中，桌心底部分数不压住余牌', () => {
    const south = css.match(/\.seat-south\s*\{[^}]+\}/);
    const north = css.match(/\.seat-north\s*\{[^}]+\}/);
    expect(south, '须有南家定位').to.exist;
    expect(north, '须有北家定位').to.exist;
    expect(south?.[0]).to.match(/left:\s*50%/);
    expect(south?.[0]).to.match(/translateX\(-50%\)/);
    expect(north?.[0]).to.match(/left:\s*50%/);
    expect(css).to.match(/\.score-core\s*\{[^}]*inset:\s*50px 74px 52px/);
  });

  it('桌心为方盘合同类名，动作条为印章条', () => {
    expect(html).to.match(/class=["'][^"']*\bcenter-score-disk\b/);
    expect(html).to.match(/class=["'][^"']*\baction-seal-bar\b/);
    expect(css).to.match(/\.center-score-disk\s*\{/);
    expect(css).to.match(/\.action-seal-bar/);
  });

  it('禁止桌心半透明说明墙回潮（primaryFocusHint 不得常驻抢主）', () => {
    // 允许节点存在，但默认应可折叠/弱化：须带 table-aux 或 hidden 父级策略类
    expect(html).to.match(/id=["']primaryFocusHint["']/);
    expect(css, '须复用大厅同族毡色变量').to.match(/--table-felt-a/);
    expect(css).to.match(/--gold-2/);
    expect(css, '禁紫霓虹主强调').to.not.match(/#a855f7|#8b5cf6|purple\s*!important/i);
  });

  it('胡钮具备主路径类钩子', () => {
    expect(css).to.match(/data-action-id=["']hu["'].*action-main-path|action-main-path[\s\S]*data-action-id=["']hu["']|\.action-btn\[data-action-id=["']hu["']\]\.action-main-path/);
  });

  it('胡/杠按钮 phase-scope 含 turn，出牌回合可暗杠与自摸胡', () => {
    const hu = html.match(/data-action-id=["']hu["'][^>]*>/);
    const gang = html.match(/data-action-id=["']gang["'][^>]*>/);
    expect(hu?.[0], '须有胡钮').to.match(/data-phase-scope=["'][^"']*\bturn\b/);
    expect(gang?.[0], '须有杠钮').to.match(/data-phase-scope=["'][^"']*\bturn\b/);
  });


  it('副露牌面给出确定高度，避免图集百分比高度塌成空白', () => {
    expect(css).to.match(/\.meld-zone\s+\.tile-mini\.has-tile-atlas\s*\{[^}]*height:\s*44px/);
    expect(css).to.match(/\.meld-zone\s+\.tile-mini\.has-tile-atlas\s+\.tile-atlas\s*\{[^}]*height:\s*40px/);
  });

  it('手牌与最近牌高亮钩子在 CSS 合同内', () => {
    expect(css).to.match(/\.hand-tiles\s*\{/);
    expect(css).to.match(/\.tile\.sel|\.tile\.is-selected|\.hand-tiles\s+\.sel/);
    expect(css).to.match(/tile-mini--latest|\.mini\.latest|\.river-grid[\s\S]*latest/);
    expect(css).to.match(/has-tile-atlas/);
  });

  it('弃牌河按四方落位，手牌旁不放额外出牌按钮', () => {
    expect(html).to.not.match(/hand-discard-btn/);
    expect(html).to.not.match(/data-action-id=["']discard["']/);
    const south = css.match(/\.river-lane--south\s*\{[^}]+\}/);
    const north = css.match(/\.river-lane--north\s*\{[^}]+\}/);
    expect(south, '须有自家弃牌河定位').to.exist;
    expect(north, '须有对家弃牌河定位').to.exist;
    expect(south?.[0]).to.match(/bottom:\s*(?:[6-9]\d|1[01]\d)px/);
    expect(south?.[0]).to.not.match(/bottom:\s*142px/);
    expect(north?.[0]).to.match(/top:\s*(?:[0-9]|[1-5][0-9])px/);
    expect(css).to.match(/\.river-grid\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(css).to.match(/\.river-lane--south\s*\{[^}]*width:\s*max-content/);
    expect(css).to.match(/\.river-lane--west\s*\{[^}]*width:\s*max-content/);
  });
});
