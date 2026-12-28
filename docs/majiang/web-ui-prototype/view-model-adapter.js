(function initMajiangViewModelAdapter(global) {
  const ACTION_ORDER = ["hu", "pass", "peng", "gang", "chi", "discard", "confirm", "cancel"];
  const PHASE_ACTION_SCOPE = {
    response_window: ["hu", "gang", "peng", "chi", "pass"],
    // 出牌回合：可出牌；亦可自摸胡 / 暗杠补杠（引擎 availableActions 为准）
    player_turn: ["discard", "hu", "gang", "confirm", "cancel"],
    waiting_ai: [],
    ended: [],
    table_loading: [],
  };

  function normalizeSeat(seat) {
    return {
      id: seat.id,
      name: seat.name || seat.id,
      windLabel: seat.windLabel || "",
      score: Number.isFinite(seat.score) ? seat.score : 0,
      handCount: Number.isFinite(seat.handCount) ? seat.handCount : 0,
      meldGroups: Array.isArray(seat.meldGroups) ? seat.meldGroups : [],
      latestAction: seat.latestAction || "等待中",
    };
  }

  function normalizeAction(action) {
    return {
      id: action.id,
      label: action.label || action.id,
      available: Boolean(action.available),
      reasonText: action.reasonText || "核心状态未提供原因",
      isPrimaryPath: Boolean(action.isPrimaryPath),
      // 服务端透传的吃法明细（core 计算结果），界面只展示/回传下标，不自造判定
      chiCombinations: Array.isArray(action.chiCombinations)
        ? action.chiCombinations.map((combo) => (Array.isArray(combo) ? combo.slice() : []))
        : undefined,
    };
  }

  function createTableViewModelFromSnapshot(snapshot) {
    const source = snapshot || {};
    const seats = (source.seats || []).map(normalizeSeat);
    const rawActions = (source.availableActions || []).map(normalizeAction).sort((a, b) => ACTION_ORDER.indexOf(a.id) - ACTION_ORDER.indexOf(b.id));
    const responseContext = source.responseContext || {};
    // 服务端快照不单发事件流：回落到复盘关键节点（最新在上）与结算行的本局分变化
    const replayTimeline = source.replay && Array.isArray(source.replay.timeline) ? source.replay.timeline : [];
    const eventTimeline = Array.isArray(source.eventTimeline) ? source.eventTimeline : replayTimeline.slice().reverse();
    const resultRows = source.resultSummary && Array.isArray(source.resultSummary.rows) ? source.resultSummary.rows : [];
    const scoreDeltaTimeline = Array.isArray(source.scoreDeltaTimeline)
      ? source.scoreDeltaTimeline
      : resultRows.map((row) => ({
          text: `${row.player} ${row.reason || ""}`.trim(),
          delta: String(row.delta),
          trend: String(row.delta).startsWith("-") ? "down" : "up",
        }));

    const phase = source.phase || "table_loading";
    const scopedActionIds = PHASE_ACTION_SCOPE[phase] || [];
    const actions = rawActions.filter((action) => scopedActionIds.includes(action.id));
    const scopedActionMap = new Map(actions.map((action) => [action.id, action]));
    scopedActionIds.forEach((id) => {
      if (scopedActionMap.has(id)) return;
      actions.push({
        id,
        label: id,
        available: false,
        reasonText: "当前阶段不可操作",
        isPrimaryPath: false,
      });
    });

    const modelError = source.globalError || null;
    const recoverable = Boolean(
      source.recoverable ||
        (source.inlineError && source.inlineError.recoverable) ||
        (modelError && modelError.recoverable)
    );
    const retryAction =
      source.retryAction ||
      (source.inlineError && source.inlineError.retryAction) ||
      (modelError && modelError.retryAction) ||
      null;
    const diagnosticContext =
      source.diagnosticContext ||
      (source.inlineError && source.inlineError.diagnosticContext) ||
      (modelError && modelError.diagnosticContext) ||
      null;

    const enableGhost = Boolean(source.enableGhost);
    const isRobbingKong = Boolean(source.isRobbingKong);
    if (isRobbingKong) {
      const hu = actions.find((a) => a.id === "hu" && a.available);
      if (hu && (!hu.label || hu.label === "hu" || hu.label === "胡")) {
        hu.label = "抢杠胡";
      }
    }

    return {
      gameId: source.gameId || "demo-round-001",
      phase,
      currentPlayerId: source.currentPlayerId || "south",
      selfSeatId: source.selfSeatId || "south",
      enableGhost,
      ghostTileLabel: enableGhost && source.ghostTileLabel ? String(source.ghostTileLabel) : null,
      ghostIndicatorLabel:
        enableGhost && source.ghostIndicatorLabel ? String(source.ghostIndicatorLabel) : null,
      isRobbingKong,
      wallCount: Number.isFinite(source.wallCount) ? source.wallCount : 0,
      roundInfo: source.roundInfo || "东一局",
      turnHint: source.turnHint || "等待状态更新",
      seats,
      selfHand: Array.isArray(source.selfHand) ? source.selfHand : [],
      drawnTileIndex: Number.isInteger(source.drawnTileIndex) ? source.drawnTileIndex : null,
      discardRiver: source.discardRiver || { north: [], west: [], east: [], south: [] },
      availableActions: actions,
      latestEvent: source.latestEvent || { actor: "系统", verb: "等待", tile: "", target: "你", responseHint: "" },
      responseContext: {
        sourcePlayerId: responseContext.sourcePlayerId || "",
        tile: responseContext.tile || "",
        highlightedRiverSeatId: responseContext.highlightedRiverSeatId || "",
        remainingMs: Number.isFinite(responseContext.remainingMs) ? responseContext.remainingMs : null,
      },
      eventTimeline,
      scoreDeltaTimeline,
      resultSummary: source.resultSummary || null,
      diagnostics: source.diagnostics || {},
      replay: source.replay || { timeline: [] },
      globalError: modelError,
      submitting: Boolean(source.submitting),
      recoverable,
      retryAction,
      diagnosticContext,
      autoHost: Boolean(source.autoHost),
      canEnableAutoHost: Boolean(source.canEnableAutoHost),
      tingWaits: Array.isArray(source.tingWaits) ? source.tingWaits : [],
      discardTingHints: Array.isArray(source.discardTingHints) ? source.discardTingHints : [],
      aiProfile: source.aiProfile || "p1_enhanced",
      aiAssistEnabled: Boolean(source.aiAssistEnabled),
      aiAdvice:
        source.aiAdvice && typeof source.aiAdvice === "object" && !Array.isArray(source.aiAdvice)
          ? source.aiAdvice
          : null,
    };
  }

  function createDefaultLobbyState() {
    return {
      players: 4,
      aiType: "RuleBased + AlphaZero Adapter",
      ruleSet: "广东推倒胡",
      baseScore: 25000,
      editable: false,
      /** 主入口默认鬼牌局；开局经 applyTuidaohuRules / API enableGhost */
      enableGhost: true,
      /** AI 策略档位（同时作为军师与对手策略） */
      aiProfile: "p1_enhanced",
      /** 默认开启 AI 辅助指引 */
      enableAiAssist: true,
      /** 默认不限时思考（透传 turnTimeoutMs: 0；URL ?turnTimeoutMs= 优先） */
      noTimeout: true,
      recentGames: [],
    };
  }

  /** 会话累计：仅内存；有局才在大厅展示（F-08）；禁止 localStorage；关页清零（F-26） */
  function createDefaultSessionScore() {
    return {
      gamesPlayed: 0,
      playerTotal: 0,
      totalsByPlayer: {},
    };
  }

  function shouldShowSessionChip(sessionScore) {
    return Number(sessionScore && sessionScore.gamesPlayed) > 0;
  }

  function formatSessionScoreDisplay(playerTotal) {
    const n = Number(playerTotal) || 0;
    return n > 0 ? `+${n}` : String(n);
  }

  function parseScoreDelta(delta) {
    const raw = String(delta == null ? "0" : delta)
      .replace(/,/g, "")
      .trim();
    const n = Number(raw.replace(/^\+/, ""));
    return Number.isFinite(n) ? n : 0;
  }

  /**
   * 整局结算后写入会话累计（abort 不计）。同一会话池不拆鬼/无鬼。
   * @param {{ gamesPlayed?: number, playerTotal?: number, totalsByPlayer?: Record<string, number> }} sessionScore
   * @param {{ type?: string, rows?: Array<{ player: string, delta?: string }> } | null} summary
   * @param {{ selfPlayerName?: string }} [opts]
   */
  function applyResultToSessionScore(sessionScore, summary, opts) {
    const prev = sessionScore || createDefaultSessionScore();
    const next = {
      gamesPlayed: Number(prev.gamesPlayed) || 0,
      playerTotal: Number(prev.playerTotal) || 0,
      totalsByPlayer: Object.assign({}, prev.totalsByPlayer || {}),
    };
    if (!summary || summary.type === "abort") return next;
    const rows = Array.isArray(summary.rows) ? summary.rows : [];
    if (!rows.length) return next;
    next.gamesPlayed += 1;
    const selfName =
      (opts && opts.selfPlayerName) || (rows[0] && rows[0].player) || "玩家1";
    rows.forEach((row) => {
      const key = String(row.player || "");
      if (!key) return;
      next.totalsByPlayer[key] =
        (Number(next.totalsByPlayer[key]) || 0) + parseScoreDelta(row.delta);
    });
    next.playerTotal = Number(next.totalsByPlayer[selfName]) || 0;
    return next;
  }

  function formatSessionResultLine(sessionScore) {
    const totals = (sessionScore && sessionScore.totalsByPlayer) || {};
    const keys = Object.keys(totals);
    if (!keys.length) {
      return `你 ${formatSessionScoreDisplay(sessionScore && sessionScore.playerTotal)}`;
    }
    return keys
      .map((k) => `${k} ${formatSessionScoreDisplay(totals[k])}`)
      .join(" · ");
  }

  /** F-06：由结算 model 生成最近对局条目；seats / timeline 为拷贝，供 F-28 回看 */
  function buildRecentGameEntry(model, gameIndex, selfName) {
    const summary = (model && model.resultSummary) || {};
    const rows = Array.isArray(summary.rows) ? summary.rows : [];
    const selfRow = rows.find((r) => r.player === selfName) || rows[0] || {};
    const winnerRow = rows.find((r) => r.role === "胡牌者");
    let outcomeText = "流局";
    if (winnerRow) {
      if (winnerRow === selfRow) outcomeText = summary.type === "ron" ? "你胡牌" : "你自摸";
      else if (selfRow.role === "点炮方") outcomeText = "你点炮";
      else outcomeText = `${winnerRow.player}胡牌`;
    }
    return {
      gameId: model.gameId,
      gameIndex,
      enableGhost: Boolean(model.enableGhost),
      outcomeText,
      selfDelta: parseScoreDelta(selfRow.delta),
      seats: (model.seats || []).map((s) => ({ id: s.id, name: s.name })),
      selfSeatId: model.selfSeatId || "south",
      timeline: ((model.replay && model.replay.timeline) || []).slice(),
    };
  }

  /** 最新在上；同 gameId 去重；最多 max 局（仅内存） */
  function pushRecentGame(list, entry, max) {
    return [entry]
      .concat((list || []).filter((g) => g.gameId !== entry.gameId))
      .slice(0, max || 5);
  }

  /** 复盘桌面座位行：「东家 100 分 · 手牌 13 张 · 打出 东风」 */
  function formatReplaySeatLine(seatSummary, seatName) {
    const s = seatSummary || {};
    const line = `${seatName} ${Number(s.score) || 0} 分 · 手牌 ${Number(s.handCount) || 0} 张`;
    return s.latestAction && s.latestAction !== "等待" ? `${line} · ${s.latestAction}` : line;
  }

  function createDefaultTableSnapshot() {
    return {
      gameId: "demo-round-001",
      phase: "response_window",
      currentPlayerId: "south",
      selfSeatId: "south",
      enableGhost: true,
      ghostTileLabel: "发",
      ghostIndicatorLabel: "中",
      isRobbingKong: false,
      wallCount: 36,
      roundInfo: "东风局",
      turnHint: "右家打出三万，你可胡",
      seats: [
        { id: "north", name: "玩家3", windLabel: "北", score: 24200, handCount: 13, meldGroups: [], latestAction: "等待" },
        { id: "west", name: "玩家2", windLabel: "西", score: 21800, handCount: 13, meldGroups: [], latestAction: "已出牌" },
        { id: "east", name: "玩家4", windLabel: "东", score: 25600, handCount: 13, meldGroups: [], latestAction: "当前出牌" },
        { id: "south", name: "玩家1", windLabel: "南", score: 28400, handCount: 14, meldGroups: [], latestAction: "可胡" },
      ],
      selfHand: ["一万", "二万", "三万", "五万", "五万", "一筒", "二筒", "三筒", "一条", "二条", "三条", "四条", "发", "中"],
      drawnTileIndex: 13,
      discardRiver: {
        north: ["一万", "六万", "三万", "五万", "六万", "七万"],
        west: ["九筒", "白", "三条", "八条", "七筒", "一万"],
        east: ["二筒", "五筒", "三筒", "九筒", "六筒", "三万"],
        south: ["八万", "东", "四条", "九条", "五条", "二条"],
      },
      latestEvent: { actor: "玩家4", verb: "打出", tile: "三万", target: "你", responseHint: "右家打出三万，可胡" },
      responseContext: { sourcePlayerId: "east", tile: "三万", highlightedRiverSeatId: "east", remainingMs: 6200 },
      availableActions: [
        { id: "hu", label: "胡", available: true, reasonText: "右家打出三万，满足可胡条件", isPrimaryPath: true },
        { id: "gang", label: "杠", available: true, reasonText: "可杠当前目标组" },
        { id: "peng", label: "碰", available: true, reasonText: "你已有两张三万" },
        { id: "pass", label: "过", available: true, reasonText: "放弃本次响应" },
        { id: "discard", label: "出牌", available: true, reasonText: "请选择一张手牌后出牌" },
        { id: "confirm", label: "确认", available: true, reasonText: "确认当前出牌选择" },
        { id: "cancel", label: "取消", available: true, reasonText: "取消当前选择" },
      ],
      eventTimeline: [
        { id: "e1", text: "玩家4 打出 三万（你可胡）", scoreDelta: "", marker: "first_response", seats: "你可胡" },
      ],
      scoreDeltaTimeline: [{ text: "当前无分数变化", delta: "+0", trend: "up" }],
      resultSummary: null,
      diagnostics: { message: "系统已就绪" },
      replay: { timeline: [] },
      globalError: null,
      submitting: false,
      recoverable: false,
      retryAction: null,
      diagnosticContext: null,
      aiProfile: "p1_enhanced",
      aiAssistEnabled: false,
      aiAdvice: null,
    };
  }

  function createResultSummary(type) {
    if (type === "ron" || type === "rob_kong") {
      const isRob = type === "rob_kong";
      return {
        type: "ron",
        winningTiles: ["1万", "1万", "1万", "2筒", "3筒", "4筒", "5条", "6条", "7条", "东", "东", "中", "5万"],
        winningTile: "5万",
        isRobbingKong: isRob,
        title: isRob ? "抢杠胡" : "点炮胡",
        reason: isRob ? "你抢杠胡了：补杠被抢" : "你胡了玩家4打出的五万",
        fanLines: isRob
          ? [
              { name: "抢杠胡", mul: "×1" },
              { name: "平胡", mul: "×1" },
            ]
          : [
              { name: "点炮", mul: "×1" },
              { name: "平胡", mul: "×1" },
            ],
        rows: [
          {
            player: "玩家1",
            delta: isRob ? "+3600" : "+3900",
            total: isRob ? 32000 : 32300,
            role: "胡牌者",
            reason: isRob ? "抢杠胡" : "点炮胡",
          },
          {
            player: "玩家4",
            delta: isRob ? "-3600" : "-3900",
            total: isRob ? 22000 : 21700,
            role: "点炮方",
            reason: isRob ? "被抢杠支付" : "放炮支付",
          },
          { player: "玩家2", delta: "0", total: 21800, role: "旁家", reason: "无支付" },
          { player: "玩家3", delta: "0", total: 24200, role: "旁家", reason: "无支付" },
        ],
      };
    }
    if (type === "draw") {
      return {
        type,
        title: "流局",
        reason: "牌山耗尽，按流局规则结算",
        fanLines: [],
        rows: [
          { player: "玩家1", delta: "0", total: 28400, role: "流局", reason: "未发生胡牌" },
          { player: "玩家2", delta: "0", total: 21800, role: "流局", reason: "未发生胡牌" },
          { player: "玩家3", delta: "0", total: 24200, role: "流局", reason: "未发生胡牌" },
          { player: "玩家4", delta: "0", total: 25600, role: "流局", reason: "未发生胡牌" },
        ],
      };
    }
    if (type === "abort") {
      return {
        type,
        title: "异常终止",
        reason: "状态同步失败，已中止本局（不计分）",
        fanLines: [],
        rows: [
          { player: "玩家1", delta: "0", total: 28400, role: "中止", reason: "未结算·不计分" },
          { player: "玩家2", delta: "0", total: 21800, role: "中止", reason: "未结算·不计分" },
          { player: "玩家3", delta: "0", total: 24200, role: "中止", reason: "未结算·不计分" },
          { player: "玩家4", delta: "0", total: 25600, role: "中止", reason: "未结算·不计分" },
        ],
      };
    }
    return {
      type: "tsumo",
      title: "自摸胡牌",
      reason: "你自摸胡牌：平胡（三家共同支付）",
      fanLines: [
        { name: "自摸", mul: "×2" },
        { name: "平胡", mul: "×1" },
      ],
      rows: [
        { player: "玩家1", delta: "+2400", total: 30800, role: "胡牌者", reason: "自摸" },
        { player: "玩家2", delta: "-800", total: 21000, role: "支付方", reason: "自摸支付" },
        { player: "玩家3", delta: "-800", total: 23400, role: "支付方", reason: "自摸支付" },
        { player: "玩家4", delta: "-800", total: 24800, role: "支付方", reason: "自摸支付" },
      ],
      winningTiles: ["2万", "3万", "4万", "5筒", "5筒", "5筒", "6条", "7条", "8条", "南", "南", "白", "白"],
      winningTile: "白",
    };
  }

  global.MajiangViewModelAdapter = {
    ACTION_ORDER,
    PHASE_ACTION_SCOPE,
    createTableViewModelFromSnapshot,
    createDefaultLobbyState,
    createDefaultSessionScore,
    shouldShowSessionChip,
    formatSessionScoreDisplay,
    parseScoreDelta,
    applyResultToSessionScore,
    formatSessionResultLine,
    buildRecentGameEntry,
    pushRecentGame,
    formatReplaySeatLine,
    createDefaultTableSnapshot,
    createResultSummary,
  };
})(window);
