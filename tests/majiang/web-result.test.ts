import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import vm from 'vm';

/**
 * F-Result：结算单列信息链 + 会话累计 + 再来同模式（F-20…F-26）
 * 对照 result-hifi；无买马；累计仅内存关页清零。
 */
describe('CAP-WEB-RESULT / F-Result 结算与再来', () => {
  const protoRoot = path.resolve(__dirname, '../../docs/majiang/web-ui-prototype');
  const html = fs.readFileSync(path.join(protoRoot, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(protoRoot, 'styles.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(protoRoot, 'app.js'), 'utf8');
  const uiCopyJs = fs.readFileSync(path.join(protoRoot, 'ui-copy.js'), 'utf8');
  const adapterJs = fs.readFileSync(path.join(protoRoot, 'view-model-adapter.js'), 'utf8');

  type SessionScore = {
    gamesPlayed: number;
    playerTotal: number;
    totalsByPlayer: Record<string, number>;
  };

  type AdapterApi = {
    createDefaultSessionScore: () => SessionScore;
    applyResultToSessionScore: (
      s: SessionScore,
      summary: { type?: string; rows?: Array<{ player: string; delta?: string }> },
      opts?: { selfPlayerName?: string }
    ) => SessionScore;
    formatSessionResultLine: (s: {
      playerTotal?: number;
      totalsByPlayer?: Record<string, number>;
    }) => string;
    createResultSummary: (type: string) => {
      type: string;
      fanLines?: Array<{ name: string; mul: string }>;
      winningTiles?: string[];
      isRobbingKong?: boolean;
      rows: Array<{ player: string; delta: string }>;
    };
    formatSessionScoreDisplay: (n: number) => string;
  };

  function loadAdapter(): AdapterApi {
    const sandbox: { window: Record<string, unknown> } = { window: {} };
    vm.runInNewContext(adapterJs, sandbox);
    return sandbox.window.MajiangViewModelAdapter as AdapterApi;
  }

  function resultModalBlock() {
    const modal = html.match(/id=["']resultModal["'][\s\S]*?<\/div>\s*<div id=["']replayModal["']/);
    expect(modal, '须能截取 resultModal 段').to.exist;
    return modal![0];
  }

  it('单列信息链 DOM：谁赢/模式 → 英雄分 → 牌面 → 番型/分卡 → 会话 → 再来主回大厅次', () => {
    const block = resultModalBlock();
    expect(block).to.match(/id=["']resultHeadline["']/);
    expect(block).to.match(/id=["']resultModeBadge["']/);
    expect(block).to.match(/id=["']resultHeroScore["']/);
    expect(block).to.match(/id=["']resultWinningTiles["']/);
    expect(block).to.match(/id=["']resultFanList["']/);
    expect(block).to.match(/id=["']resultScoreCards["']/);
    expect(block).to.match(/id=["']resultSessionBar["']/);
    expect(block).to.match(/id=["']resultSessionGames["']/);
    expect(block).to.match(/id=["']restartBtn["']/);
    expect(block).to.match(/id=["']backLobbyBtn["']/);
    // 再来为主、回大厅为次：restart 在 secondary 之前
    const restartAt = block.indexOf('id="restartBtn"');
    const backAt = block.indexOf('id="backLobbyBtn"');
    expect(restartAt).to.be.greaterThan(-1);
    expect(backAt).to.be.greaterThan(restartAt);
    expect(css).to.match(/\.result-modal-panel\s*\{[^}]*grid-template-columns:\s*1fr/);
    expect(css).to.match(/\.result-session-bar/);
    expect(css).to.match(/\.result-hero-score/);
    // 矮视口：面板限高并可纵向滚动，避免会话累计/按钮被裁切
    expect(css).to.match(
      /#resultModal\s+\.result-modal-panel\s*\{[^}]*max-height:\s*calc\(100dvh\s*-\s*32px\)[^}]*overflow-y:\s*auto|#resultModal\s+\.result-modal-panel\s*\{[^}]*overflow-y:\s*auto[^}]*max-height:\s*calc\(100dvh\s*-\s*32px\)/
    );
  });

  it('可区分鬼/无鬼；结算区无买马', () => {
    const block = resultModalBlock();
    expect(block).to.match(/id=["']resultModeBadge["']/);
    expect(block).to.match(/id=["']resultModeLine["']/);
    expect(uiCopyJs).to.match(/modeGhost:\s*["']鬼牌局["']/);
    expect(uiCopyJs).to.match(/modePlain:\s*["']无鬼局["']/);
    expect(appJs).to.match(/UiCopy\.result\.modeGhost|UiCopy\.result\.modePlain/);
    // 结算弹窗无马分区节点；文案口径在 ui-copy 声明「无买马」
    expect(block, '无马分区节点').to.not.match(/id=["'][^"']*(maiMa|horse|maPai|maFen)[^"']*["']/i);
    expect(block).to.not.match(/马牌|马分/);
    expect(appJs, '无马分接线').to.not.match(/马牌|马分|maiMa/);
    expect(uiCopyJs).to.match(/noMaiMa:\s*["']无买马["']/);
  });

  it('会话累计：结算写入、abort 不计、同局不重复；关页仅内存无 localStorage', () => {
    const adapter = loadAdapter();
    const empty = adapter.createDefaultSessionScore();
    expect(empty.gamesPlayed).to.equal(0);
    expect(empty.totalsByPlayer).to.deep.equal({});

    const tsumo = adapter.createResultSummary('tsumo');
    const once = adapter.applyResultToSessionScore(empty, tsumo, { selfPlayerName: '玩家1' });
    expect(once.gamesPlayed).to.equal(1);
    expect(once.playerTotal).to.equal(2400);
    expect(once.totalsByPlayer['玩家1']).to.equal(2400);
    expect(once.totalsByPlayer['玩家2']).to.equal(-800);

    const abort = adapter.createResultSummary('abort');
    const afterAbort = adapter.applyResultToSessionScore(once, abort);
    expect(afterAbort.gamesPlayed).to.equal(1);
    expect(afterAbort.playerTotal).to.equal(2400);

    const twice = adapter.applyResultToSessionScore(once, tsumo, { selfPlayerName: '玩家1' });
    expect(twice.gamesPlayed).to.equal(2);
    expect(twice.playerTotal).to.equal(4800);

    expect(adapter.formatSessionResultLine(twice)).to.match(/玩家1\s*\+4800/);
    expect(appJs).to.match(/applySessionFromResult|applyResultToSessionScore/);
    expect(appJs).to.match(/sessionAppliedGameId/);
    expect(appJs).to.not.match(/localStorage\.(setItem|getItem).*sessionScore|sessionScore.*localStorage/);
    expect(adapterJs).to.match(/关页清零|禁止 localStorage/);
  });

  it('再来同模式：restart→createGame 沿用 lobby.enableGhost；回大厅不清累计', () => {
    expect(appJs).to.match(/restartBtn[\s\S]{0,400}createGame/);
    expect(appJs).to.match(/再来一局：沿用 lobby\.enableGhost|handler\(\{\s*lobby:\s*appState\.lobby\s*\}\)/);
    expect(appJs).to.match(/sessionAppliedGameId\s*=\s*null/);
    // backLobby 只改 route/phase，不重置 sessionScore
    const backFn = appJs.match(
      /getElementById\(["']backLobbyBtn["']\)\.addEventListener\(["']click["'],\s*\(\)\s*=>\s*\{[\s\S]*?\}\);/
    );
    expect(backFn, '须有回大厅监听').to.exist;
    expect(backFn![0]).to.match(/route\s*=\s*["']lobby["']/);
    expect(backFn![0]).to.not.match(/sessionScore\s*=\s*createDefaultSessionScore/);
  });

  it('番型 + 抢杠胡摘要字段；演示 summary 含 fanLines', () => {
    const adapter = loadAdapter();
    const tsumo = adapter.createResultSummary('tsumo');
    expect(tsumo.fanLines && tsumo.fanLines.length).to.be.greaterThan(0);
    expect(tsumo.winningTiles && tsumo.winningTiles.length).to.be.greaterThan(0);
    const rob = adapter.createResultSummary('rob_kong');
    expect(rob.isRobbingKong).to.equal(true);
    expect(rob.type).to.equal('ron');
    expect(appJs).to.match(/resultFanList|fanLines/);
    expect(appJs).to.match(/抢杠胡/);
  });
});
