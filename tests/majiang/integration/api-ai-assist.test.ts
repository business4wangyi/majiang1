import { expect } from 'chai';
import http from 'http';
import sinon from 'sinon';
import { setAutoPlayMode } from '../../../src/majiang/config/runtime-state';
import { GameSession } from '../../../src/majiang/session/game-session';
import { AIPlayer } from '../../../src/majiang/strategy/agents/ai-player';
import { getAiProfileConfig } from '../../../src/majiang/strategy/heuristics';
import { createMajiangApiApp } from '../../../src/majiang/ui/api-server';

function requestJson(
  server: http.Server,
  method: string,
  path: string,
  body?: unknown
): Promise<{ status: number; json: any }> {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    if (!addr || typeof addr === 'string') return reject(new Error('no port'));
    const data = body !== undefined ? JSON.stringify(body) : undefined;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path,
        method,
        headers: data
          ? {
              'content-type': 'application/json',
              'content-length': Buffer.byteLength(data),
            }
          : {},
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () =>
          resolve({ status: res.statusCode || 0, json: JSON.parse(raw || '{}') })
        );
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

describe('API AI 辅助指引集成测试', function () {
  this.timeout(30000);

  let server: http.Server;
  let logStub: sinon.SinonStub;

  before((done) => {
    const { app } = createMajiangApiApp({ servePrototype: false });
    server = app.listen(0, '127.0.0.1', done);
  });

  after((done) => {
    server.close(done);
  });

  beforeEach(() => {
    logStub = sinon.stub(console, 'log');
    setAutoPlayMode(false);
  });

  afterEach(() => {
    logStub.restore();
  });

  it('POST /games 支持 aiProfile + enableAiAssist + turnTimeoutMs=0 并下发 aiAdvice', async () => {
    const res = await requestJson(server, 'POST', '/games', {
      fixture: 'ting-discard-ready',
      aiProfile: 'p1_enhanced',
      enableAiAssist: true,
      turnTimeoutMs: 0,
    });
    expect(res.status).to.equal(201);
    const snap = res.json.snapshot;
    expect(snap.aiProfile).to.equal('p1_enhanced');
    expect(snap.aiAssistEnabled).to.equal(true);
    expect(snap.responseContext.remainingMs).to.equal(null);
    expect(snap.aiAdvice).to.be.an('object');
    expect(snap.aiAdvice.recommendedAction).to.equal('discard');
    expect(snap.aiAdvice.candidates.length).to.be.greaterThan(0);
  });

  it('POST /games/:id/actions 支持 ai_assist 局内开关且不增加复盘节点', async () => {
    const created = await requestJson(server, 'POST', '/games', {
      fixture: 'discard-ready',
      aiProfile: 'legacy',
      enableAiAssist: true,
    });
    expect(created.status).to.equal(201);
    const id = created.json.id;
    const replayLenBefore = created.json.snapshot.replay.timeline.length;

    const off = await requestJson(server, 'POST', `/games/${id}/actions`, {
      id: 'ai_assist',
      enabled: false,
    });
    expect(off.status).to.equal(200);
    expect(off.json.snapshot.aiAssistEnabled).to.equal(false);
    expect(off.json.snapshot.aiAdvice).to.equal(null);
    expect(off.json.snapshot.replay.timeline.length).to.equal(replayLenBefore);

    const on = await requestJson(server, 'POST', `/games/${id}/actions`, {
      id: 'ai_assist',
      enabled: true,
    });
    expect(on.status).to.equal(200);
    expect(on.json.snapshot.aiAssistEnabled).to.equal(true);
    expect(on.json.snapshot.aiAdvice).to.be.an('object');
    expect(on.json.snapshot.aiAdvice.profileId).to.equal('legacy');
    expect(on.json.snapshot.replay.timeline.length).to.equal(replayLenBefore);
  });

  it('非法或已下线的 aiProfile 或非法 enableAiAssist 应返回 400', async () => {
    const badProfile = await requestJson(server, 'POST', '/games', {
      aiProfile: 'invalid_x',
    });
    expect(badProfile.status).to.equal(400);

    const removedProfile = await requestJson(server, 'POST', '/games', {
      aiProfile: 'p1_ev',
    });
    expect(removedProfile.status).to.equal(400);

    const badToggle = await requestJson(server, 'POST', '/games', {
      enableAiAssist: 'yes',
    });
    expect(badToggle.status).to.equal(400);
  });

  it('开启托管后 aiAdvice 应被抑制为 null', async () => {
    const created = await requestJson(server, 'POST', '/games', {
      fixture: 'ting-discard-ready',
      aiProfile: 'p1_enhanced',
      enableAiAssist: true,
    });
    expect(created.status).to.equal(201);
    const id = created.json.id;
    const hosted = await requestJson(server, 'POST', `/games/${id}/actions`, {
      id: 'auto_host',
      enabled: true,
    });
    expect(hosted.status).to.equal(200);
    expect(hosted.json.snapshot.aiAdvice).to.equal(null);
  });

  it('GameSession.create 传入 aiProfile=p1_enhanced 时同步 3 名 AI 对手策略与参数', () => {
    const cfg = getAiProfileConfig('p1_enhanced');
    const session = GameSession.create({
      mode: 'api',
      gameId: 'sync-ai-profile',
      aiProfile: 'p1_enhanced',
      enableAiAssist: true,
    });
    const aiPlayers = session.game
      .getAllPlayers()
      .filter((p): p is AIPlayer => p instanceof AIPlayer);
    expect(aiPlayers).to.have.lengthOf(3);
    for (const ai of aiPlayers) {
      expect(ai.getDiscardStrategy()).to.equal(cfg.strategy);
      expect(ai.getP1Params()).to.deep.equal(cfg.p1Params);
    }

    const defaultSession = GameSession.create({
      mode: 'api',
      gameId: 'default-ai-profile',
    });
    const defaultSnap = defaultSession.getTableSnapshot();
    expect(defaultSnap.aiProfile).to.equal('p1_enhanced');
    expect(defaultSnap.aiAssistEnabled).to.equal(false);
    expect(defaultSnap.aiAdvice).to.equal(null);
  });

  it('GameSession.create 传入 aiProfile=p1_mc 时三家策略为 p1_mc，军师仍按 p1_enhanced 生成建议', async () => {
    const session = GameSession.create({
      mode: 'api',
      gameId: 'sync-ai-profile-mc',
      fixture: 'ting-discard-ready',
      aiProfile: 'p1_mc',
      enableAiAssist: true,
    });
    const aiPlayers = session.game
      .getAllPlayers()
      .filter((p): p is AIPlayer => p instanceof AIPlayer);
    expect(aiPlayers).to.have.lengthOf(3);
    for (const ai of aiPlayers) {
      expect(ai.getDiscardStrategy()).to.equal('p1_mc');
    }

    session.start();
    const snap = session.getTableSnapshot();
    expect(snap.aiProfile).to.equal('p1_mc');
    expect(snap.aiAssistEnabled).to.equal(true);
    expect(snap.aiAdvice).to.be.an('object');
    expect(snap.aiAdvice!.profileId).to.equal('p1_enhanced');
    expect(snap.aiAdvice!.candidates.length).to.be.greaterThan(0);
  });

  it('POST /games 支持可选档 p1_mc 且辅助建议仍按新 AI 画像生成', async () => {
    const res = await requestJson(server, 'POST', '/games', {
      fixture: 'ting-discard-ready',
      aiProfile: 'p1_mc',
      enableAiAssist: true,
      turnTimeoutMs: 0,
    });
    expect(res.status).to.equal(201);
    const snap = res.json.snapshot;
    expect(snap.aiProfile).to.equal('p1_mc');
    expect(snap.aiAssistEnabled).to.equal(true);
    expect(snap.aiAdvice).to.be.an('object');
    expect(snap.aiAdvice.profileId).to.equal('p1_enhanced');
    expect(snap.aiAdvice.recommendedAction).to.equal('discard');
    expect(snap.aiAdvice.candidates.length).to.be.greaterThan(0);
  });

  it('peng-ready 与 chi-multi-ready 响应窗快照返回合法的 response_window aiAdvice', async () => {
    for (const fixture of ['peng-ready', 'chi-multi-ready'] as const) {
      const res = await requestJson(server, 'POST', '/games', {
        fixture,
        aiProfile: 'p1_enhanced',
        enableAiAssist: true,
      });
      expect(res.status, fixture).to.equal(201);
      const snap = res.json.snapshot;
      expect(snap.phase, fixture).to.equal('response_window');
      expect(snap.aiAdvice, fixture).to.be.an('object');
      expect(snap.aiAdvice.decisionPhase, fixture).to.equal('response_window');
      expect(snap.aiAdvice.candidates.length, fixture).to.be.greaterThan(0);
    }
  });

  it('ai_assist 非布尔 enabled 或终局后切换返回 400 且不脏写状态', async () => {
    const created = await requestJson(server, 'POST', '/games', {
      fixture: 'tsumo-ready',
      aiProfile: 'p1_enhanced',
      enableAiAssist: true,
    });
    expect(created.status).to.equal(201);
    const id = created.json.id;

    const badEnabled = await requestJson(server, 'POST', `/games/${id}/actions`, {
      id: 'ai_assist',
      enabled: 'false',
    });
    expect(badEnabled.status).to.equal(400);
    expect(badEnabled.json.snapshot.aiAssistEnabled).to.equal(true);

    const won = await requestJson(server, 'POST', `/games/${id}/actions`, {
      id: 'hu',
    });
    expect(won.status).to.equal(200);
    expect(won.json.snapshot.phase).to.equal('ended');
    expect(won.json.snapshot.aiAdvice).to.equal(null);

    const afterEnded = await requestJson(server, 'POST', `/games/${id}/actions`, {
      id: 'ai_assist',
      enabled: false,
    });
    expect(afterEnded.status).to.equal(400);
    expect(afterEnded.json.snapshot.phase).to.equal('ended');
    expect(afterEnded.json.snapshot.aiAssistEnabled).to.equal(true);
  });
});
