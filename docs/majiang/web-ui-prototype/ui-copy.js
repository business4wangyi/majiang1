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
    ctaStart: "开始对局",
    ctaRetry: "重试创建",
    ctaBusy: busyState("创建对局"),
    emptyRecent: emptyState("最近对局", "开始一局后会在这里显示"),
    createFailedWhat: "创建对局失败",
    createFailedFallbackReason: "请重试或查看诊断",
    friendsUnwiredFeatureId: "F-pilot-friends",
  };

  const table = {
    loadingTitle: busyState("加载牌桌"),
    loadingBody: busyState("同步对局状态"),
    loadingFeedback: busyState("加载牌桌"),
  };

  return {
    UNWIRED,
    formatLoadError,
    emptyState,
    busyState,
    unwiredLabel,
    lobby,
    table,
  };
});
