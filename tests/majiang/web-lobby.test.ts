import { expect } from 'chai';
import fs from 'fs';
import path from 'path';

/**
 * 大厅商业启动页 U0（A3+S1）+ 防回退
 * 契约：单主 CTA、只读配置芯片、诊断默认折叠、非三栏仪表盘。
 */
describe('CAP-WEB-LOBBY / MJ-WEB-LOBBY-01 / MJ-LOBBY-U0-01', () => {
  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
  const html = fs.readFileSync(path.join(protoRoot, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(protoRoot, 'styles.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');
  const uiCopyJs = fs.readFileSync(path.join(protoRoot, 'ui-copy.js'), 'utf8');

  it('品牌英雄级 + 单主 CTA + 只读配置芯片 id 在场', () => {
    expect(html).to.match(/广东麻将/);
    expect(html).to.match(/一局见真章/);
    expect(html).to.match(/id=["']startGameBtn["']/);
    expect(html).to.match(/开始对局/);
    expect(html).to.match(/id=["']cfgPlayers["']/);
    expect(html).to.match(/id=["']cfgAiType["']/);
    expect(html).to.match(/id=["']cfgRuleSet["']/);
    expect(html).to.match(/id=["']cfgBaseScore["']/);
    expect(html).to.match(/class=["'][^"']*\blobby-config-chips\b/);
    expect(html).to.match(/class=["'][^"']*\blobby-hero\b/);
    expect(html).to.match(/class=["'][^"']*\blobby-drawer\b/);
    expect(html, '禁止多主 CTA 并列').to.not.match(/id=["']startGameBtn["'][\s\S]*id=["']startGameBtn["']/);
  });

  it('底栏常显最近对局空态、诊断默认折叠，非三栏仪表盘', () => {
    expect(html).to.match(/class=["'][^"']*\blobby-drawer-heading\b/);
    expect(html).to.match(/id=["']recentGamesEmpty["']/);
    expect(html, '最近对局空态须底栏常显，不藏在折叠 details 内').to.not.match(
      /<details[^>]*>[\s\S]*id=["']recentGamesEmpty["']/
    );
    expect(html).to.match(/诊断次要/);
    expect(html).to.match(/id=["']lobbyDiagOutput["']/);
    const diagCollapsed =
      /<details[^>]*id=["']lobbyDiagDetails["'][^>]*>[\s\S]*id=["']lobbyDiagOutput["']/.test(html) ||
      /id=["']lobbyDiagOutput["'][^>]*class=["'][^"']*\bhidden\b/.test(html);
    expect(diagCollapsed, '诊断 JSON 须默认折叠（details 或 .hidden）').to.equal(true);
    expect(html).to.match(/<details[^>]*class=["'][^"']*\blobby-secondary\b/);
    expect(css, '禁止 lobby-cards 三栏主视觉').to.not.match(
      /\.lobby-cards\s*\{[^}]*grid-template-columns:\s*repeat\(\s*3\s*,/
    );
    expect(appJs).to.match(/lobbyDiagnosticsExpanded:\s*false/);
    expect(appJs, '创建失败不得自动展开诊断').to.not.match(
      /phase\s*=\s*["']lobby_error["'][\s\S]{0,120}lobbyDiagnosticsExpanded\s*=\s*true/
    );
  });

  it('renderLobby 在诊断未展开时不强制倾倒 JSON 到可见区', () => {
    expect(appJs).to.match(/function renderLobby\s*\(/);
    expect(appJs).to.match(/lobbyDiagnosticsExpanded/);
    const alwaysDump =
      /function renderLobby\s*\([^)]*\)\s*\{[\s\S]*?getElementById\(\s*["']lobbyDiagOutput["']\s*\)\.textContent\s*=\s*JSON\.stringify/.test(
        appJs
      ) && !/if\s*\(\s*appState\.lobbyDiagnosticsExpanded\s*\)/.test(appJs);
    expect(alwaysDump, 'renderLobby 不得在诊断折叠时无条件 JSON.stringify 到 lobbyDiagOutput').to.equal(
      false
    );
  });

  it('状态句式试点：ui-copy 入页 + 空/错/未接入节点在场', () => {
    expect(html).to.match(/src=["']\.\/ui-copy\.js["']/);
    expect(uiCopyJs).to.match(/formatLoadError/);
    expect(uiCopyJs).to.match(/UNWIRED\s*=\s*["']未接入["']/);
    expect(html).to.match(/id=["']recentGamesEmpty["'][^>]*>还没有最近对局/);
    expect(html).to.match(/id=["']lobbyError["'][^>]*role=["']alert["']/);
    expect(css).to.match(/\.lobby-error\s*\{[^}]*background:/);
    expect(css).to.match(/\.lobby-error-go\s*\{/);
    expect(html).to.match(/id=["']lobbyFriendsPlaceholder["'][^>]*data-feature-id=["']F-06["']/);
    expect(html).to.match(/id=["']lobbyErrorRetry["']/);
    expect(appJs).to.match(/UiCopy\.lobby\.errorRetry/);
    expect(appJs).to.not.match(/lobby_error\s*\?\s*UiCopy\.lobby\.ctaRetry/);
    expect(html).to.match(/id=["']lobbyFriendsPlaceholder["'][\s\S]*好友房：[\s\S]*未接入/);
    expect(appJs).to.match(/MajiangUiCopy/);
    expect(appJs).to.match(/formatLoadError/);
  });
});
