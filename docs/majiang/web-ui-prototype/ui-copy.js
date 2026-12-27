/**
 * 麻将 Web UI 文案口径（最小设计系统 · 状态句式）
 * 约定见 docs/product/minimal-design-system.md
 *
 * 浏览器：挂 window.MajiangUiCopy
 * Node 测试：module.exports
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.MajiangUiCopy = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const UNWIRED = "未接入";

  function formatLoadError(what, reason) {
    const w = String(what || "").trim() || "加载失败";
    let r = String(reason || "").trim() || "请稍后重试";
    r = r.replace(/^Error:\s*/i, "");
    if (r.startsWith(`${w}：`) || r.startsWith(`${w}:`)) return r;
    return `${w}：${r}`;
  }

  function emptyState(objectName, nextAction) {
    return `还没有${objectName}，${nextAction}`;
  }

  function busyState(action) {
    return `正在${action}…`;
  }

  function unwiredLabel(featureId) {
    const id = featureId ? String(featureId).trim() : "";
    return id ? `${UNWIRED}（${id}）` : UNWIRED;
  }

  const lobby = {
    ctaStart: "快速开局",
    ctaBusy: busyState("开局"),
    ctaRetry: "重试开局",
    errorRetry: "重试",
    statusBusy: busyState("开局"),
    emptyRecent: emptyState("最近对局", "开始一局后会在这里显示"),
    createFailedWhat: "开局失败",
    createFailedFallbackReason: "请重试或查看诊断",
    modeGhostLabel: "推倒胡 · 鬼牌局",
    modePlainLabel: "推倒胡 · 无鬼局",
    ruleGhost: "鬼牌局：翻指示牌下一序数为鬼；下家可吃；可抢补杠；无花牌。",
    rulePlain: "无鬼局：不翻鬼；下家可吃；可抢补杠；无花牌。积分进同一会话累计。",
    friendsUnwiredFeatureId: "F-07",
    clearSession: "清空本会话累计",
    clearConfirm: "确认清空累计分和最近对局？",
    clearYes: "清空",
    clearNo: "取消",
    clearDone: "已清空本会话累计",
  };

  const table = {
    loadingTitle: busyState("加载牌桌"),
    loadingBody: busyState("同步对局状态"),
    loadingFeedback: busyState("加载牌桌"),
    ghostPillLabel: "本局鬼",
    wallEmptyLabel: "空",
    wallEmptyHint: "牌山已空",
    robKongLabel: "抢杠胡",
    ghostDiscardTitle: "确认打出鬼牌？",
    ghostDiscardHint: "鬼牌可代替任意牌凑胡，打出后不可撤销。",
    ghostDiscardConfirm: "确认打出",
    ghostDiscardCancel: "取消",
    /** 验收模式可显示；正式对局必须隐藏 */
    responseConventionNote: "响应条按 GD-CONV 暂定排布 · 缺真机静帧 · 待人验",
  };

  const result = {
    modeGhost: "鬼牌局",
    modePlain: "无鬼局",
    modeLineGhost: "推倒胡 · 鬼牌局",
    modeLinePlain: "推倒胡 · 无鬼局",
    sessionHint: "会话累计（关页清零）",
    restart: "再来一局",
    backLobby: "回大厅",
    fanTitle: "番型明细",
    scoreTitle: "四家本局分",
    noMaiMa: "无买马",
  };

  const replay = {
    titleCurrent: "复盘 · 本局",
    empty: "本局没有可复盘的记录",
    noBoard: "该步无牌面记录",
  };

  const aiAssist = {
    profiles: {
      p1_enhanced: "新 AI · 增强版",
      p1_ev: "新 AI · 期望值",
      legacy: "经典旧 AI",
    },
    profileHint: "同时作为你的军师与对手策略",
    lobbyAssistToggle: "AI 辅助指引",
    lobbyNoTimeoutToggle: "不限时思考",
    stanceLabels: {
      attack: "进攻",
      cautious: "谨慎",
      defense: "防守",
    },
    riskLabels: {
      safe: "安全",
      medium: "中",
      high: "高危",
    },
    showReason: "看理由",
    hideReason: "收起理由",
    toggleOn: "辅助：开",
    enableBtn: "开启 AI 辅助",
    badgeText: "荐",
    recommendedAriaSuffix: "，AI 推荐",
  };

  return {
    UNWIRED,
    formatLoadError,
    emptyState,
    busyState,
    unwiredLabel,
    lobby,
    table,
    result,
    replay,
    aiAssist,
  };
});
