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
  const js = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');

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

  it('响应窗主路径优先级为胡>碰>杠>吃，且源码中 pass 不得先于调用动作被标为主路径', () => {
    const fn = js.match(/function getPhasePrimaryActionId[\s\S]*?\n\}/);
    expect(fn, '须有 getPhasePrimaryActionId').to.exist;
    const body = fn![0];
    const responseBlock = body.match(/response_window[\s\S]*/);
    expect(responseBlock, '须有 response_window 分支').to.exist;
    const block = responseBlock![0];
    // 禁止旧合同：pass 出现在 peng/gang/chi 判定之前
    const passIdx = block.search(/actionMap\.get\(["']pass["']\)/);
    const pengIdx = block.search(/actionMap\.get\(["']peng["']\)/);
    const gangIdx = block.search(/actionMap\.get\(["']gang["']\)/);
    const chiIdx = block.search(/actionMap\.get\(["']chi["']\)/);
    expect(pengIdx, '须检查 peng').to.be.greaterThan(-1);
    expect(gangIdx, '须检查 gang').to.be.greaterThan(-1);
    expect(chiIdx, '须检查 chi').to.be.greaterThan(-1);
    if (passIdx !== -1) {
      expect(passIdx, 'pass 不得排在 peng/gang/chi 之前作为主路径候选').to.be.greaterThan(Math.max(pengIdx, gangIdx, chiIdx));
    }
    // 胡仍须优先
    const huIdx = block.search(/actionMap\.get\(["']hu["']\)/);
    expect(huIdx).to.be.greaterThan(-1);
    expect(huIdx).to.be.lessThan(pengIdx);
  });

  it('响应窗可见动作序为胡碰杠吃过（过在末）', () => {
    const fn = js.match(/function getResponseVisibleActionIds[\s\S]*?\n\}/);
    expect(fn, '须有 getResponseVisibleActionIds').to.exist;
    expect(fn![0]).to.match(/\[["']hu["']\s*,\s*["']peng["']\s*,\s*["']gang["']\s*,\s*["']chi["']\s*,\s*["']pass["']\]/);
  });

  it('印章条 DOM 视觉序：胡碰杠之后是吃组槽，过仍靠右', () => {
    const bar = html.match(/action-seal-bar[\s\S]*?<\/section>/);
    expect(bar, '须有 action-seal-bar').to.exist;
    const hu = bar![0].search(/data-action-id=["']hu["']/);
    const peng = bar![0].search(/data-action-id=["']peng["']/);
    const gang = bar![0].search(/data-action-id=["']gang["']/);
    const chi = bar![0].search(/data-action-id=["']chi["']/);
    const chiSlot = bar![0].search(/id=["']chiCombinationChoices["']/);
    const pass = bar![0].search(/data-action-id=["']pass["']/);
    expect(hu).to.be.lessThan(peng);
    expect(peng).to.be.lessThan(gang);
    expect(gang).to.be.lessThan(chi);
    expect(chi).to.be.lessThan(chiSlot);
    expect(chiSlot).to.be.lessThan(pass);
    expect(bar![0]).to.match(/id=["']chiCombinationChoices["'][^>]*aria-label=["']吃法牌组["']/);
  });

  it('过钮印章样式合同：小号暗印且无主路径镀金钩子绑在 pass 上', () => {
    expect(css).to.match(/\.action-btn\.action-seal\.action-pass|\.action-btn\.action-seal\[data-action-id=["']pass["']\]/);
    // pass 选择器块内不得出现 --gold-1 满填主钮口径（金色主路径只属于胡）
    const passBlock = css.match(/\.action-btn\.action-seal(?:\.action-pass|\[data-action-id=["']pass["']\])[^{]*\{[^}]+\}/);
    expect(passBlock, '须有 pass 印章覆盖规则').to.exist;
    expect(passBlock![0]).to.not.match(/var\(--gold-1\)/);
    expect(css).to.match(/action-pass[\s\S]{0,200}margin-inline-start|margin-inline-start[\s\S]{0,80}pass/);
  });

  it('吃组开窗即渲染实体牌，禁止吃法文字两步', () => {
    expect(js).to.match(/function renderChiCombinationChoices/);
    expect(js).to.match(/applyTileVisual\(/);
    expect(js).to.match(/chiCombinations/);
    expect(js).to.match(/aria-label["'\s,]+[`'"]吃 /);
    expect(js).to.not.match(/吃法\$\{/);
    expect(js).to.not.match(/吃法1/);
    expect(js).to.match(/submitAction\(\s*["']chi["']\s*,\s*idx\s*\)/);
  });

  it('响应窗能吃时隐藏吃钮，且一组吃也必须带下标 0', () => {
    expect(js).to.match(/actionId === ["']chi["'][\s\S]{0,200}hidden-by-phase|chiCombinations[\s\S]{0,400}hidden-by-phase/);
    expect(js).to.match(/chiCombinationIndex\s*=\s*0|submitAction\(\s*["']chi["']\s*,\s*0\s*\)/);
  });

  it('多组吃时 Enter 不得擅自选定一组', () => {
    expect(js).to.match(/先选一组牌/);
    const enter = js.match(/if \(event\.key === ["']Enter["']\)[\s\S]*?event\.preventDefault\(\);\s*return;/);
    expect(enter, '须能截取 Enter 分支').to.exist;
    expect(enter![0]).to.match(/先选一组牌|chiCombinations/);
  });

  it('过钮可读下限：字号不低于兄弟印 16px，高度接近碰杠', () => {
    const passBlock = css.match(/\.action-btn\.action-seal(?:\.action-pass|\[data-action-id=["']pass["']\])[^{]*\{[^}]+\}/);
    expect(passBlock, '须有 pass 印章覆盖规则').to.exist;
    expect(passBlock![0]).to.match(/font-size:\s*16px/);
    expect(passBlock![0]).to.match(/min-height:\s*44px/);
    expect(passBlock![0]).to.not.match(/var\(--gold-1\)/);
  });

  it('吃组浅金细边且焦点不用网页蓝框', () => {
    expect(css).to.match(/\.chi-combination-btn/);
    expect(css).to.match(/\.chi-combination-tile--called/);
    expect(css).to.match(/\.chi-combination-btn:focus-visible/);
    expect(css).to.match(/\.chi-combination-btn:focus-visible[\s\S]{0,180}(gold|--gold)/);
    expect(css).to.not.match(/\.chi-combination-btn:focus[^{]*\{[^}]*outline:\s*[^;]*blue/i);
  });

  it('胡/杠按钮 phase-scope 含 turn，出牌回合可暗杠与自摸胡', () => {
    const hu = html.match(/data-action-id=["']hu["'][^>]*>/);
    const gang = html.match(/data-action-id=["']gang["'][^>]*>/);
    expect(hu?.[0], '须有胡钮').to.match(/data-phase-scope=["'][^"']*\bturn\b/);
    expect(gang?.[0], '须有杠钮').to.match(/data-phase-scope=["'][^"']*\bturn\b/);
  });

  it('副露牌面给出确定高度，避免图集百分比高度塌成空白', () => {
    expect(css).to.match(/\.meld-zone\s+\.tile-mini\.has-tile-atlas[^{]*\{[^}]*height:\s*44px/);
    expect(css).to.match(/\.meld-zone\s+\.tile-mini\.has-tile-atlas\s+\.tile-atlas[^{]*\{[^}]*height:\s*40px/);
  });

  it('北/西/东副露贴各自桌边绝对定位，避免流式落入桌心遮挡牌河', () => {
    const north = css.match(/\.seat-north\s+\.meld-list\s*\{[^}]+\}/);
    const west = css.match(/\.seat-west\s+\.meld-list\s*\{[^}]+\}/);
    const east = css.match(/\.seat-east\s+\.meld-list\s*\{[^}]+\}/);
    expect(north, '须有北家副露定位').to.exist;
    expect(west, '须有西家副露定位').to.exist;
    expect(east, '须有东家副露定位').to.exist;
    expect(north?.[0]).to.match(/position:\s*absolute/);
    expect(west?.[0]).to.match(/position:\s*absolute/);
    expect(east?.[0]).to.match(/position:\s*absolute/);
    // 对家副露贴顶边、靠座位一侧，不得用 bottom 把组往桌心推
    expect(north?.[0]).to.match(/top:\s*\d+px/);
    expect(north?.[0]).to.not.match(/bottom:\s*/);
    // 左右家副露贴外侧，沿座位下方落，不伸进桌心
    expect(west?.[0]).to.match(/left:\s*0/);
    expect(east?.[0]).to.match(/right:\s*0/);
  });

  it('GD-CONV：己方副露在手牌行左侧；无吃碰杠字；无更多动作折叠', () => {
    expect(html).to.match(/id=["']selfMeldList["']/);
    expect(html).to.match(/meld-list--self/);
    expect(html).to.not.match(/id=["']toggleMoreActionsBtn["']/);
    expect(html).to.not.match(/更多动作/);
    expect(css).to.match(/\.meld-list--self\s*\{/);
    expect(css).to.match(/\.meld-tag\s*\{[^}]*display:\s*none/);
    expect(js).to.match(/function fillMeldList/);
    expect(js).to.match(/hand\.length\s*-\s*1/);
    expect(js).to.match(/GD-CONV-02/);
    expect(js).to.not.match(/showMoreActions/);
    expect(js).to.not.match(/textContent\s*=\s*type\s*===\s*["']peng["']\s*\?\s*["']碰["']/);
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
    const west = css.match(/\.river-lane--west\s*\{[^}]+\}/);
    expect(south, '须有自家弃牌河定位').to.exist;
    expect(north, '须有对家弃牌河定位').to.exist;
    expect(west, '须有左家弃牌河定位').to.exist;
    // 四方牌河用盘心清距变量 + transform 落位（不再用 bottom/top 像素钉死）
    expect(south?.[0]).to.match(/translateY\(\s*var\(--river-clear-y\)\s*\)/);
    expect(north?.[0]).to.match(/translateY\(\s*calc\(\s*-1\s*\*\s*var\(--river-clear-y\)\s*\)\s*\)/);
    expect(west?.[0]).to.match(/translateX\(\s*calc\(\s*-1\s*\*\s*var\(--river-clear-x\)\s*\)\s*\)/);
    expect(css).to.match(/\.river-grid\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(css).to.match(/--river-clear-y:/);
    expect(css).to.match(/--river-clear-x:/);
  });
});

/**
 * F-Table：鬼标 / 抢杠胡文案 / 牌山空 / GD-CONV 暂定注
 * 契约：UI 只读 enableGhost·ghostTileLabel·isRobbingKong；禁止前端算胡碰杠番。
 */
describe('F-Table 局内桌心与响应', () => {
  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
  const html = fs.readFileSync(path.join(protoRoot, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(protoRoot, 'styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');
  const adapter = fs.readFileSync(path.join(protoRoot, 'view-model-adapter.js'), 'utf8');
  const uiCopy = fs.readFileSync(path.join(protoRoot, 'ui-copy.js'), 'utf8');

  it('桌心有本局鬼 pill；默认 hidden，由 enableGhost+ghostTileLabel 驱动', () => {
    expect(html).to.match(/id=["']ghostPill["']/);
    expect(html).to.match(/ghost-pill/);
    expect(html).to.match(/本局鬼/);
    expect(html).to.match(/id=["']ghostPillTile["']/);
    expect(js).to.match(/function renderGhostPill/);
    expect(js).to.match(/enableGhost\s*===\s*true\s*&&\s*Boolean\(model\.ghostTileLabel\)/);
    expect(css).to.match(/\.ghost-pill\.hidden/);
  });

  it('view-model 透传 enableGhost / ghostTileLabel / isRobbingKong；无鬼清空鬼字段', () => {
    expect(adapter).to.match(/enableGhost/);
    expect(adapter).to.match(/ghostTileLabel/);
    expect(adapter).to.match(/isRobbingKong/);
    expect(adapter).to.match(/ghostTileLabel:\s*enableGhost\s*&&\s*source\.ghostTileLabel/);
    expect(js).to.match(/ghostTileLabel:\s*enableGhost\s*\?\s*base\.ghostTileLabel/);
    expect(js).to.match(/ghostTileLabel:\s*enableGhost\s*\?[\s\S]{0,80}:\s*null/);
  });

  it('抢杠胡：isRobbingKong 时胡钮产品文案；响应窗仅可执行可见', () => {
    expect(js).to.match(/robKongLabel|抢杠胡/);
    expect(js).to.match(/model\.isRobbingKong/);
    expect(js).to.match(/shouldShowByPriority/);
    expect(uiCopy).to.match(/robKongLabel:\s*["']抢杠胡["']/);
    expect(adapter).to.match(/hu\.label\s*=\s*["']抢杠胡["']/);
  });

  it('牌山空可读；正式对局不露 GD-CONV 调试注', () => {
    expect(js).to.match(/wallEmptyLabel|is-wall-empty/);
    expect(js).to.match(/wallCount\)\s*===\s*0|Number\(model\.wallCount\)\s*===\s*0/);
    expect(html).to.match(/id=["']responseConventionNote["']/);
    expect(css).to.match(/\.response-convention-note/);
    expect(js).to.match(/responseConventionNote/);
    expect(js).to.match(/IS_ACCEPTANCE_MODE/);
    expect(js).to.match(/conventionNote\.classList\.toggle\(\s*["']hidden["']\s*,/);
    expect(js).to.not.match(/conventionNote\.classList\.toggle\(\s*["']hidden["']\s*,\s*scope !== ["']response["']\s*\)/);
  });

  it('手牌鬼弱区分钩子在场；不引入前端 canHu/canPeng 规则计算', () => {
    expect(js).to.match(/tile--ghost/);
    expect(js).to.match(/function isGhostHandTile/);
    expect(css).to.match(/\.tile\.tile--ghost|tile--ghost/);
    // 禁止 UI 自造权威判定（允许读 availableActions / reasonText）
    expect(js).to.not.match(/RuleEngine\.can(Hu|Peng|Gang)/);
    expect(js).to.not.match(/computeGhostFromIndicator/);
  });

  it('鬼牌局打出鬼牌时触发二次确认弹窗；默认聚焦取消防误触', () => {
    const uiCopy = fs.readFileSync(path.join(protoRoot, 'ui-copy.js'), 'utf8');
    expect(html).to.match(/id=["']ghostDiscardModal["']/);
    expect(html).to.match(/id=["']ghostDiscardConfirmBtn["']/);
    expect(html).to.match(/id=["']ghostDiscardCancelBtn["']/);
    expect(js).to.match(/function openGhostDiscardConfirm/);
    expect(js).to.match(/actionId === ["']discard["'][\s\S]{0,320}isGhostHandTile/);
    expect(js).to.match(/confirmedGhostDiscard:\s*true/);
    expect(js).to.match(/cancelBtn\.focus\(\)/);
    expect(uiCopy).to.match(/ghostDiscardTitle:\s*["']确认打出鬼牌？["']/);
  });
});

describe('ResultModal 广东结算范式合同', () => {
  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
  const html = fs.readFileSync(path.join(protoRoot, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(protoRoot, 'styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');
  const adapter = fs.readFileSync(path.join(protoRoot, 'view-model-adapter.js'), 'utf8');

  it('DOM 四区骨架：结果头、中间区、分卡、主按钮在场，且表格不得作为主视觉', () => {
    const modal = html.match(/id=["']resultModal["'][\s\S]*?<\/div>\s*<div id=["']replayModal["']/);
    expect(modal, '须能截取 resultModal 段').to.exist;
    const block = modal![0];
    expect(block).to.match(/id=["']resultHero["']/);
    expect(block).to.match(/id=["']resultTypeBadge["']/);
    expect(block).to.match(/id=["']resultHeadline["']/);
    expect(block).to.match(/id=["']resultSubline["']/);
    expect(block).to.match(/id=["']resultMiddle["']/);
    expect(block).to.match(/id=["']resultWinningTiles["']/);
    expect(block).to.match(/id=["']resultStatusBar["']/);
    expect(block).to.match(/id=["']resultScoreCards["']/);
    expect(block).to.match(/id=["']restartBtn["']/);
    // 表格若保留须带 sr-only，不得裸露为主表达
    if (/<table[\s\S]*id=["']resultTableBody["']|id=["']resultTableBody["'][\s\S]*<\/table>/.test(block)) {
      expect(block).to.match(/class=["'][^"']*\bsr-only\b[^"']*["'][\s\S]{0,200}<table|class=["'][^"']*\bsr-only\b[^"']*["'][\s\S]{0,80}resultTable/);
    }
  });

  it('演示 createResultSummary：tsumo/ron 含 winningTiles，draw/abort 不含假牌面', () => {
    expect(adapter).to.match(/function createResultSummary/);
    expect(adapter).to.match(/winningTiles\s*:/);
    // tsumo/ron 分支附近应出现 winningTiles 数组
    const tsumo = adapter.match(/type:\s*["']tsumo["'][\s\S]{0,800}winningTiles\s*:\s*\[[^\]]+\]|winningTiles\s*:\s*\[[^\]]+\][\s\S]{0,400}type:\s*["']tsumo["']/);
    const ron = adapter.match(/type:\s*["']ron["'][\s\S]{0,800}winningTiles\s*:\s*\[[^\]]+\]|winningTiles\s*:\s*\[[^\]]+\][\s\S]{0,400}type:\s*["']ron["']/);
    expect(tsumo, 'tsumo 演示须有 winningTiles').to.exist;
    expect(ron, 'ron 演示须有 winningTiles').to.exist;
    const drawBlock = adapter.match(/if\s*\(\s*type\s*===\s*["']draw["']\s*\)\s*\{[\s\S]*?return\s*\{[\s\S]*?\};\s*\}/);
    const abortBlock = adapter.match(/if\s*\(\s*type\s*===\s*["']abort["']\s*\)\s*\{[\s\S]*?return\s*\{[\s\S]*?\};\s*\}/);
    expect(drawBlock![0], '流局不得填 winningTiles').to.not.match(/winningTiles\s*:\s*\[[^\]]+\]/);
    expect(abortBlock![0], '异常不得填 winningTiles').to.not.match(/winningTiles\s*:\s*\[[^\]]+\]/);
  });

  it('renderResult 须渲染牌面区或状态条，并填充分卡；主文案不用荣和', () => {
    const fn = js.match(/function renderResult\([\s\S]*?\n\}/);
    expect(fn, '须有 renderResult').to.exist;
    const body = fn![0];
    expect(body).to.match(/resultWinningTiles|winningTiles/);
    expect(body).to.match(/resultScoreCards|result-score-card/);
    expect(body).to.match(/resultStatusBar/);
    expect(body).to.not.match(/荣和/);
    expect(js).to.not.match(/["']荣和["']/);
  });

  it('庆功色板与主按钮合同：深褐底、金边、再来一局为主路径', () => {
    expect(css).to.match(/#1a120c|#2a1810/);
    expect(css).to.match(/#e8c57a/);
    expect(css).to.match(/#resultModal[\s\S]{0,400}\.modal-content|#resultModal\s+\.modal-content|\.result-modal-panel/);
    expect(css).to.match(/result-score-card|\.result-score-cards/);
    expect(css).to.match(/restartBtn|result-restart|#restartBtn/);
    // 禁止四列同级大按钮宫格继续绑在结算操作区
    const actions = css.match(/#resultModal[\s\S]{0,1200}\.modal-actions\s*\{[^}]+\}|\.result-modal-actions\s*\{[^}]+\}/);
    if (actions) {
      expect(actions[0]).to.not.match(/grid-template-columns:\s*repeat\(\s*4/);
    }
  });
});

describe('听口条与托管入口', () => {
  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
  const html = fs.readFileSync(path.join(protoRoot, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(protoRoot, 'styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');
  const adapter = fs.readFileSync(path.join(protoRoot, 'view-model-adapter.js'), 'utf8');

  it('删除旧勾选框与已听牌角标；听口条末尾为托管按钮', () => {
    expect(html).to.not.match(/id="autoHostToggle"/);
    expect(html).to.not.match(/id="tingBadge"/);
    expect(html).to.match(/id="tingBar"[\s\S]*?id="tingWaits"[\s\S]*?id="autoHostBtn"/);
    expect(html).to.not.match(/立直/);
  });

  it('适配层透传听口字段；app.js 只读快照，不自算听口', () => {
    expect(adapter).to.match(/tingWaits/);
    expect(js).to.match(/model\.tingWaits/);
    expect(js).to.match(/托管中 · 取消/);
    expect(js).to.match(/剩\$\{/);
    expect(js).to.not.match(/getWaitingTiles|calculateShanten|canHu/);
  });

  it('app.js：托管中禁止手牌出牌点击', () => {
    expect(js).to.match(/canEnableAutoHost/);
    expect(js).to.match(/autoHost[\s\S]{0,200}return/);
  });

  it('app.js：开托管后服务端打到终局，须清空选牌并弹结算（否则卡死在终局桌面）', () => {
    const body = js.match(/async function submitAutoHost[\s\S]*?\n}\n/)?.[0] || '';
    expect(body, '须能截取 submitAutoHost').to.not.equal('');
    expect(body).to.match(/selectedTileIndex\s*=\s*null/);
    expect(body).to.match(/openResult[\s\S]{0,120}resultModal/);
    expect(body).to.not.match(/autoHostToggle/);
  });

  it('首次听牌提示一次：终局 / 加载中 / 托管中不提示', () => {
    const body = js.match(/function renderTingBar[\s\S]*?\n}\n/)?.[0] || '';
    expect(body, '须能截取 renderTingBar').to.not.equal('');
    expect(body).to.match(/已可听牌，可点听牌托管自动胡牌/);
    expect(body).to.match(/lastTingHint/);
    expect(body).to.match(/ended/);
    expect(body).to.match(/table_loading/);
  });

  it('托管打到终局后听口条隐藏（autoHost 仍为 true）', () => {
    const body = js.match(/function renderTingBar[\s\S]*?\n}\n/)?.[0] || '';
    expect(body).to.match(/phase === "ended" \|\| \(!hasWaits && !hasDiscardTing && !hosting\)/);
  });

  it('样式：剩 0 灰显、托管态换色；旧角标样式已删', () => {
    expect(css).to.match(/\.ting-wait\.is-exhausted/);
    expect(css).to.match(/\.ting-bar\.is-hosting/);
    expect(css).to.not.match(/\.ting-badge/);
    expect(css).to.not.match(/\.auto-host-toggle/);
  });

  it('14 张出牌态：带听角标，听口栏合并展示牌面图与听牌托管按钮', () => {
    expect(html).to.match(/id="discardTingTip"/);
    expect(js).to.match(/discardTingHints/);
    expect(js).to.match(/tile-ting-mark/);
    expect(js).to.match(/打出后听/);
    expect(js).to.match(/tile-asset--ting-wait/);
    const body = js.match(/function renderTingBar[\s\S]*?\n}\n/)?.[0] || '';
    expect(body, '须能截取 renderTingBar').to.match(/selectedTileIndex/);
    expect(body).to.match(/appendTingWaits/);
    expect(css).to.match(/\.tile-ting-mark/);
    expect(css).to.match(/\.tile-asset--ting-wait/);
  });
});

describe('响应动作条：圆形印章钮', () => {
  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
  const html = fs.readFileSync(path.join(protoRoot, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(protoRoot, 'styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');

  it('renderSeatActionSignal 不再渲染「可」徽章，信号节点恒隐藏', () => {
    const fn = js.match(/function renderSeatActionSignal[\s\S]*?\n\}/);
    expect(fn, '须保留 renderSeatActionSignal').to.exist;
    expect(fn![0]).to.not.match(/seat-win-badge/);
    expect(fn![0]).to.match(/classList\.add\(["']hidden["']\)/);
    expect(js).to.not.match(/getResponseActionLabel/);
    expect(html).to.not.match(/seat-win-badge/);
    expect(css).to.not.match(/\.seat-win-badge/);
  });

  it('五颗响应钮为圆形且按 胡84 > 主72 > 次60 > 过48 分级', () => {
    const seal = String.raw`\.action-btn\.action-seal:is\(\[data-action-id="hu"\][^)]*\)`;
    const rule = (suffix: string) => css.match(new RegExp(seal + suffix + String.raw`\s*\{[^}]*\}`))?.[0];
    expect(rule(''), '须有圆钮基础规则').to.match(/border-radius:\s*50%/);
    expect(rule(':focus-visible'), '须有焦点规则').to.match(/outline:/);
    expect(rule(String.raw`:active:not\(\.action-disabled\)`), '按下内阴影须压过主路径与呼吸动画').to.match(
      /box-shadow:\s*inset[^;]*!important/,
    );
    const pass = css.match(/\.action-btn\.action-seal(?:\.action-pass|\[data-action-id=["']pass["']\])[^{]*\{[^}]+\}/);
    expect(pass, '须有过印章规则').to.exist;
    expect(pass![0]).to.match(/--seal-d:\s*48px/);
    expect(pass![0]).to.match(/margin-inline-start:\s*24px/);
    expect(pass![0]).to.not.match(/var\(--gold-1\)/);
    expect(css).to.match(/\[data-action-id=["']hu["']\]\.action-main-path[^{]*\{[^}]*--seal-d:\s*84px/);
    expect(css).to.match(/\.action-main-path:not\(\[data-action-id=["']hu["']\]\)[^{]*\{[^}]*--seal-d:\s*72px/);
    expect(css).to.match(/@keyframes\s+hu-breathe/);
    expect(css).to.match(/@keyframes\s+seal-rise/);
  });

  it('配对手牌上浮 8px 且金边加粗；手机断点过钮不低于 44px', () => {
    const match = css.match(/\.tile\.tile--response-match\s*\{[^}]+\}/);
    expect(match, '须有配对手牌规则').to.exist;
    expect(match![0]).to.match(/translateY\(-8px\)/);
    expect(match![0]).to.match(/0 0 0 2px/);
    const mobilePass = css.match(/圆钮 ×0\.8[\s\S]*?\.action-btn\.action-seal\.action-pass[^{]*\{[^}]*--seal-d:\s*(\d+)px/);
    expect(mobilePass, '手机断点须重设过钮直径').to.exist;
    expect(Number(mobilePass![1])).to.be.at.least(44);
  });

  it('多字胡标签（抢杠胡）单行缩字', () => {
    expect(css).to.match(/\.action-seal--long[^{]*\{[^}]*white-space:\s*nowrap/);
    expect(js).to.match(/action-seal--long/);
  });

  it('配对金边选择器特异性须压过牌图层', () => {
    expect(css).to.include('.hand-tiles .tile.has-tile-atlas.tile--response-match');
  });
});

/**
 * 吃组终审修复合同：图集壳、倒计时复用钮、一组吃 Enter 防连点。
 * 不改 Task 1 既有断言。
 */
describe('吃组牌面图集壳与响应窗复用', () => {
  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
  const css = fs.readFileSync(path.join(protoRoot, 'styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');

  it('默认 PNG 图集吃组牌面去掉 CSS 陶瓷壳，被吃张用 outline/shadow 高亮', () => {
    const atlasShell = css.match(/\.chi-combination-tile\.has-tile-atlas\s*\{[^}]+\}/);
    expect(atlasShell, '须有 .chi-combination-tile.has-tile-atlas 去壳规则').to.exist;
    expect(atlasShell![0]).to.match(/background:\s*transparent/);
    expect(atlasShell![0]).to.match(/border-color:\s*transparent/);
    expect(atlasShell![0]).to.match(/padding:\s*0/);
    const calledAtlas = css.match(
      /\.chi-combination-tile(?:--called\.has-tile-atlas|\.has-tile-atlas\.chi-combination-tile--called)[^{]*\{[^}]+\}/
    );
    expect(calledAtlas, '图集被吃张须单独高亮，避免再画一层壳').to.exist;
    expect(calledAtlas![0]).to.match(/outline/);
    expect(calledAtlas![0]).to.match(/box-shadow/);
    expect(calledAtlas![0]).to.match(/border-color:\s*transparent/);
  });

  it('倒计时重绘时吃组未变则复用按钮，禁止每次清空 innerHTML', () => {
    const fn = js.match(/function renderChiCombinationChoices[\s\S]*?\n\}/);
    expect(fn, '须有 renderChiCombinationChoices').to.exist;
    const body = fn![0];
    expect(body).to.not.match(/if\s*\(!chiChoicesEl\)\s*return;\s*chiChoicesEl\.innerHTML\s*=\s*"";/);
    expect(body).to.match(/querySelectorAll\(\s*["']\[data-chi-combination-index\]["']\s*\)/);
    expect(body).to.match(/\.disabled\s*=\s*locked/);
  });

  it('一组吃 Enter 在提交中或组合钮锁定时不得再次提交', () => {
    const enter = js.match(/if\s*\(event\.key\s*===\s*["']Enter["']\)[\s\S]*?if\s*\(combos\.length\s*>\s*1\)/);
    expect(enter, '须能截取一组吃 Enter 分支').to.exist;
    expect(enter![0]).to.match(/appState\.submitting/);
    expect(enter![0]).to.match(/\.disabled/);
  });
});
