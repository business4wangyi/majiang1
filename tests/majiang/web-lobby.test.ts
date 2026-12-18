import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import vm from 'vm';

/**
 * F-Lobby：大厅双入口与会话条（对照 lobby-hifi 结构）
 * 契约：品牌 + 鬼牌局主 CTA + 无鬼次入口；开局带 enableGhost；
 * 忙/错重试；规则只读随入口；最近空态；会话有局才显；好友房/清空未接入不抢主 CTA。
 */
describe('CAP-WEB-LOBBY / F-Lobby 双入口与会话条', () => {
  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
  const html = fs.readFileSync(path.join(protoRoot, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(protoRoot, 'styles.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');
  const uiCopyJs = fs.readFileSync(path.join(protoRoot, 'ui-copy.js'), 'utf8');
  const adapterJs = fs.readFileSync(path.join(protoRoot, 'view-model-adapter.js'), 'utf8');
  const bridgeJs = fs.readFileSync(path.join(protoRoot, 'api-bridge.js'), 'utf8');

  function loadAdapter() {
    const sandbox: { window: Record<string, unknown> } = { window: {} };
    vm.runInNewContext(adapterJs, sandbox);
    return sandbox.window.MajiangViewModelAdapter as {
      createDefaultLobbyState: () => { enableGhost: boolean };
      createDefaultSessionScore: () => { gamesPlayed: number; playerTotal: number };
      shouldShowSessionChip: (s: { gamesPlayed: number }) => boolean;
      formatSessionScoreDisplay: (n: number) => string;
    };
  }

  it('品牌 + 主入口鬼牌局 + 次入口无鬼局 + 快速开局 CTA', () => {
    expect(html).to.match(/广东麻将/);
    expect(html).to.match(/推倒胡\s*·\s*本机人机/);
    expect(html).to.match(/id=["']modeGhost["']/);
    expect(html).to.match(/推倒胡\s*·\s*鬼牌局/);
    expect(html).to.match(/id=["']modePlain["']/);
    expect(html).to.match(/推倒胡\s*·\s*无鬼局/);
    expect(html).to.match(/主推/);
    expect(html).to.match(/id=["']startGameBtn["']/);
    expect(html).to.match(/快速开局/);
    expect(html, '禁止多主 CTA 并列').to.not.match(
      /id=["']startGameBtn["'][\s\S]*id=["']startGameBtn["']/
    );
  });

  it('开局接线 enableGhost；桥接 POST 带 enableGhost', () => {
    expect(appJs).to.match(/enableGhost/);
    expect(appJs).to.match(/selectLobbyMode/);
    expect(adapterJs).to.match(/enableGhost:\s*true/);
    expect(bridgeJs).to.match(/enableGhost:\s*!!\(ctx\s*&&\s*ctx\.lobby/);
    expect(bridgeJs).to.match(/POST["']\s*,\s*["']\/games["']/);
    expect(appJs, '禁止 UI 自算翻鬼序数').to.not.match(/下一序数.*=/);
  });

  it('忙态 / 失败重试 + 规则只读随入口 + 最近对局空态', () => {
    expect(uiCopyJs).to.match(/statusBusy/);
    expect(uiCopyJs).to.match(/ctaRetry/);
    expect(uiCopyJs).to.match(/ruleGhost/);
    expect(uiCopyJs).to.match(/rulePlain/);
    expect(html).to.match(/id=["']ruleLine["']/);
    expect(html).to.match(/id=["']lobbyStatus["']/);
    expect(html).to.match(/id=["']lobbyError["'][^>]*role=["']alert["']/);
    expect(html).to.match(/id=["']lobbyErrorRetry["']/);
    expect(html).to.match(/id=["']recentGamesEmpty["']/);
    expect(uiCopyJs).to.match(/emptyRecent/);
    expect(appJs).to.match(/UiCopy\.lobby\.errorRetry/);
    expect(css).to.match(/\.lobby-error\s*\{[^}]*background:/);
    expect(css).to.match(/\.lobby-mode-blurb\s*\{[^}]*display:\s*none/);
  });

  it('会话累计有局才显；好友房未接入；清空真接通且不与主 CTA 同级', () => {
    const adapter = loadAdapter();
    expect(adapter.shouldShowSessionChip({ gamesPlayed: 0 })).to.equal(false);
    expect(adapter.shouldShowSessionChip({ gamesPlayed: 2 })).to.equal(true);
    expect(adapter.formatSessionScoreDisplay(48)).to.equal('+48');
    expect(adapter.formatSessionScoreDisplay(0)).to.equal('0');
    expect(adapter.createDefaultLobbyState().enableGhost).to.equal(true);
    expect(adapter.createDefaultSessionScore().gamesPlayed).to.equal(0);

    expect(html).to.match(/id=["']sessionChip["']/);
    expect(html).to.match(/id=["']sessionGames["']/);
    expect(html).to.match(/id=["']sessionScore["']/);
    expect(appJs).to.match(/shouldShowSessionChip/);
    expect(appJs).to.match(/sessionScore:\s*createDefaultSessionScore/);
    expect(html).to.match(/id=["']lobbyFriendsPlaceholder["'][^>]*data-feature-id=["']F-07["']/);
    expect(html).to.match(/id=["']clearSessionBtn["'][^>]*data-feature-id=["']F-09["']/);
    expect(html).to.match(/好友房：[\s\S]*未接入/);
    expect(html, '清空不再标未接入').to.not.match(/清空本会话累计\s*·\s*未接入/);
    expect(html).to.match(/id=["']clearSessionBtn["'][^>]*disabled/);
    expect(html).to.match(/id=["']clearSessionConfirm["'][^>]*class=["'][^"']*\bhidden\b/);
    expect(html).to.match(/id=["']clearSessionYes["']/);
    expect(html).to.match(/id=["']clearSessionNo["']/);
    // 好友房/清空落在折叠「规则与其它」，不与主 CTA 同级
    expect(html).to.match(
      /<details[^>]*class=["'][^"']*\bmore-panel\b[\s\S]*id=["']lobbyFriendsPlaceholder["']/
    );
    expect(html).to.match(
      /<details[^>]*class=["'][^"']*\bmore-panel\b[\s\S]*id=["']clearSessionBtn["']/
    );
    expect(uiCopyJs).to.match(/friendsUnwiredFeatureId:\s*["']F-07["']/);
    expect(uiCopyJs).to.match(/clearConfirm:\s*["']确认清空累计分和最近对局？["']/);
  });

  it('诊断默认折叠；第一屏不被说明书长文占满', () => {
    expect(html).to.match(/id=["']lobbyDiagOutput["']/);
    const diagCollapsed =
      /<details[^>]*id=["']lobbyDiagDetails["'][^>]*>[\s\S]*id=["']lobbyDiagOutput["']/.test(html) ||
      /id=["']lobbyDiagOutput["'][^>]*class=["'][^"']*\bhidden\b/.test(html);
    expect(diagCollapsed, '诊断 JSON 须默认折叠').to.equal(true);
    expect(appJs).to.match(/lobbyDiagnosticsExpanded:\s*false/);
    expect(css, '禁止 lobby-cards 三栏主视觉').to.not.match(
      /\.lobby-cards\s*\{[^}]*grid-template-columns:\s*repeat\(\s*3\s*,/
    );
    expect(html).to.match(/class=["'][^"']*\blobby-mode-blurb\b/);
  });

  it('左弱预览毡桌对齐 hifi：水印 + 装饰牌槽', () => {
    expect(html).to.match(/class=["'][^"']*\blobby-desk-hero\b/);
    expect(html).to.match(/id=["']lobbyDeskTiles["']/);
    expect(css).to.match(/\.lobby-desk-hero::before\s*\{[^}]*content:\s*["']广东推倒胡["']/);
    expect(css).to.match(/\.lobby-desk-tiles\s*\{/);
    expect(appJs).to.match(/ensureLobbyDeskHero/);
    expect(appJs).to.match(/LOBBY_DESK_PREVIEW_TILES/);
  });
});
