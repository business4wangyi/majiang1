const {
  ACTION_ORDER,
  createTableViewModelFromSnapshot,
  createDefaultLobbyState,
  createDefaultSessionScore,
  shouldShowSessionChip,
  formatSessionScoreDisplay,
  applyResultToSessionScore,
  formatSessionResultLine,
  createDefaultTableSnapshot,
  createResultSummary,
  buildRecentGameEntry,
  pushRecentGame,
  formatReplaySeatLine,
} = window.MajiangViewModelAdapter;
const UiCopy = window.MajiangUiCopy;
const PAGE_PARAMS = new URLSearchParams(window.location.search);
const IS_ACCEPTANCE_MODE = PAGE_PARAMS.get("acceptance") === "1";
const TILE_SPRITE_HREF = "assets/mahjong-tiles.svg";
const USE_SVG_TILES = PAGE_PARAMS.get("svgTiles") === "1";
/** Path A：自研 PNG 图集（整牌含陶瓷壳）；?svgTiles=1 回退 SVG 印花 */
const TILE_ATLAS = {
  href: "assets/mahjong-tiles-atlas.png",
  cols: 9,
  rows: 4,
};
const TILE_ATLAS_INDEX = (() => {
  const index = {};
  const list = [
    ...Array.from({ length: 9 }, (_, i) => `face-dots-${i + 1}`),
    ...Array.from({ length: 9 }, (_, i) => `face-bamboo-${i + 1}`),
    ...Array.from({ length: 9 }, (_, i) => `face-chars-${i + 1}`),
    "face-wind-东",
    "face-wind-南",
    "face-wind-西",
    "face-wind-北",
    "face-dragon-中",
    "face-dragon-发",
    "face-dragon-白",
  ];
  list.forEach((symbol, i) => {
    index[symbol] = { col: i % TILE_ATLAS.cols, row: Math.floor(i / TILE_ATLAS.cols) };
  });
  return index;
})();
document.body.classList.toggle("acceptance-mode", IS_ACCEPTANCE_MODE);

const appState = {
  lobby: createDefaultLobbyState(),
  /** 会话累计仅内存；关页清零；有局才显（F-08）；结算写入见 applySessionFromResult */
  sessionScore: createDefaultSessionScore(),
  /** 防重复写入：同一 gameId 只累加一次 */
  sessionAppliedGameId: null,
  /** F-09：清空二次确认是否展开 */
  clearConfirmOpen: false,
  /** F-27：复盘弹窗数据 { timeline, seats, selfSeatId, title, meta, index } */
  replayView: null,
  route: "lobby", // lobby | table
  phase: "lobby_idle", // lobby_idle | creating_game | lobby_error | table_loading | table
  tableSnapshot: createDefaultTableSnapshot(),
  selectedTileIndex: null,
  drawnPrimeKey: "",
  selectedActionId: null,
  submitting: false,
  inlineError: null,
  lastLobbyError: null,
  toastTimer: null,
  countdownTimer: null,
  actionHandler: null,
  gameCreationHandler: null,
  contextExpanded: false,
  diagnosticsExpanded: false,
  lobbyDiagnosticsExpanded: false,
  sideTab: "events",
  sidePanelExpanded: false,
  lastActionScope: "none",
  disabledReasonExpanded: false,
  actionExplainDrawerOpen: false,
  lastLatestActionKey: "",
  lastHighlightedTile: null,
  lastFocusedElement: null,
  lastAnnouncedText: "",
  lastPhaseForA11y: "",
  debugTextTiles: false,
  pendingFocusTargetId: null,
  /** 吃组按钮复用键：组合列表 + 响应身份；倒计时 tick 不变则不拆 DOM */
  chiCombinationRenderKey: "",
  /** AI 辅助理由卡展开态（换局、关闭辅助、托管或终局时自动收起） */
  aiAdviceExpanded: false,
  lastAiAdviceGameId: "",
};

function nowTag() {
  return new Date().toLocaleTimeString("zh-CN", { hour12: false });
}

function normalizeTileLabel(label) {
  const value = String(label || "").trim();
  const digitMap = { 1: "一", 2: "二", 3: "三", 4: "四", 5: "五", 6: "六", 7: "七", 8: "八", 9: "九" };
  const suitMatch = value.match(/^([1-9一二三四五六七八九])([万筒条])$/);
  if (suitMatch) return `${digitMap[suitMatch[1]] || suitMatch[1]}${suitMatch[2]}`;
  const windMatch = value.match(/^(东|南|西|北)风?$/);
  if (windMatch) return windMatch[1];
  if (/^(中|红中|中箭)$/.test(value)) return "中";
  if (/^(发|发财|发箭)$/.test(value)) return "发";
  if (/^(白|白板|白箭)$/.test(value)) return "白";
  return value;
}

function parseTileLabel(label) {
  const value = normalizeTileLabel(label);
  const suitMatch = value.match(/^([一二三四五六七八九])([万筒条])$/);
  if (suitMatch) {
    const rankMap = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
    return {
      raw: value,
      kind: "suit",
      rankText: suitMatch[1],
      rankValue: rankMap[suitMatch[1]],
      suit: suitMatch[2],
    };
  }
  const honorMap = {
    东: { kind: "wind", short: "东", display: "东" },
    南: { kind: "wind", short: "南", display: "南" },
    西: { kind: "wind", short: "西", display: "西" },
    北: { kind: "wind", short: "北", display: "北" },
    中: { kind: "dragon", short: "中", display: "中" },
    发: { kind: "dragon", short: "发", display: "发" },
    白: { kind: "dragon", short: "白", display: "白" },
    红中: { kind: "dragon", short: "中", display: "中" },
    白板: { kind: "dragon", short: "白", display: "白" },
  };
  if (honorMap[value]) {
    return {
      raw: value,
      kind: honorMap[value].kind,
      honorShort: honorMap[value].short,
      honorDisplay: honorMap[value].display,
    };
  }
  return { raw: value, kind: "fallback" };
}

/** 经典 3×3 印花格位（1=左上 … 9=右下），贴竞品图案主语言而非点数堆叠 */
const TILE_FACE_CELLS = {
  dots: {
    1: [5],
    2: [1, 9],
    3: [1, 5, 9],
    4: [1, 3, 7, 9],
    5: [1, 3, 5, 7, 9],
    6: [1, 3, 4, 6, 7, 9],
    7: [1, 3, 4, 5, 6, 7, 9],
    8: [1, 2, 3, 4, 6, 7, 8, 9],
    9: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  },
  bamboo: {
    1: [5],
    2: [2, 8],
    3: [2, 5, 8],
    4: [1, 3, 7, 9],
    5: [1, 3, 5, 7, 9],
    6: [1, 3, 4, 6, 7, 9],
    7: [1, 3, 4, 5, 6, 7, 9],
    8: [1, 2, 3, 4, 6, 7, 8, 9],
    9: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  },
};

function tileSpriteSymbolId(parsed) {
  if (parsed.kind === "suit") {
    if (parsed.suit === "筒") return `face-dots-${parsed.rankValue}`;
    if (parsed.suit === "条") return `face-bamboo-${parsed.rankValue}`;
    if (parsed.suit === "万") return `face-chars-${parsed.rankValue}`;
  }
  if (parsed.kind === "wind") return `face-wind-${parsed.honorShort}`;
  if (parsed.kind === "dragon") return `face-dragon-${parsed.honorShort}`;
  return null;
}

function createTileSpriteHtml(symbolId) {
  // ponytail: 外链 sprite；file:// 下 <use> 可能失败 → 用 ?debugTiles=1 降级；升级=内联 symbol 或 data-URI
  return `<svg class="tile-sprite" viewBox="0 0 36 48" focusable="false"><use href="${TILE_SPRITE_HREF}#${symbolId}" xlink:href="${TILE_SPRITE_HREF}#${symbolId}"></use></svg>`;
}

function createTileAtlasHtml(symbolId) {
  const pos = TILE_ATLAS_INDEX[symbolId];
  if (!pos) return createTileSpriteHtml(symbolId);
  return `<span class="tile-atlas" style="--atlas-col:${pos.col};--atlas-row:${pos.row}" role="presentation"></span>`;
}

// ponytail: 布局表是硬编码；?selfcheck=1 校验 1–9 点/条数与格位数一致，升级路径=抽到独立 fixture
if (PAGE_PARAMS.has("selfcheck")) {
  Object.entries(TILE_FACE_CELLS).forEach(([kind, map]) => {
    for (let rank = 1; rank <= 9; rank += 1) {
      const cells = map[rank];
      if (!cells || cells.length !== rank) {
        throw new Error(`tile-face selfcheck failed: ${kind}/${rank}`);
      }
    }
  });
  console.info("tile-face selfcheck ok");
  [
    ["2万", "face-chars-2"],
    ["二万", "face-chars-2"],
    ["1筒", "face-dots-1"],
    ["8条", "face-bamboo-8"],
    ["南风", "face-wind-南"],
    ["南", "face-wind-南"],
    ["中箭", "face-dragon-中"],
    ["发箭", "face-dragon-发"],
    ["白箭", "face-dragon-白"],
  ].forEach(([label, symbol]) => {
    if (tileSpriteSymbolId(parseTileLabel(label)) !== symbol) {
      throw new Error(`tile-label selfcheck failed: ${label}`);
    }
  });
  console.info("tile-label selfcheck ok");
}

function createTileAssetNode(label, className) {
  const parsed = parseTileLabel(label);
  const node = document.createElement("span");
  node.className = className;
  node.setAttribute("data-tile-kind", parsed.kind);
  node.setAttribute("aria-hidden", "true");
  const symbolId = tileSpriteSymbolId(parsed);
  if (symbolId) {
    if (parsed.kind === "suit") {
      node.setAttribute("data-tile-suit", parsed.suit);
      node.setAttribute("data-tile-rank", String(parsed.rankValue));
    } else {
      node.setAttribute("data-tile-honor", parsed.honorShort);
    }
    const useAtlas = !USE_SVG_TILES && TILE_ATLAS_INDEX[symbolId];
    node.setAttribute("data-tile-source", useAtlas ? "png-atlas" : "svg-sprite");
    node.setAttribute("data-tile-symbol", symbolId);
    node.innerHTML = useAtlas ? createTileAtlasHtml(symbolId) : createTileSpriteHtml(symbolId);
    return node;
  }
  node.setAttribute("data-tile-fallback", "true");
  node.setAttribute("data-tile-source", "text-fallback");
  node.innerHTML = `<span class="tile-asset-fallback">${parsed.raw || "?"}</span>`;
  return node;
}

function applyTileVisual(container, label, options = {}) {
  const fallback = options.forceText || appState.debugTextTiles;
  container.innerHTML = "";
  container.classList.remove("has-tile-atlas");
  if (!fallback) {
    const asset = createTileAssetNode(label, options.assetClassName || "tile-asset");
    container.appendChild(asset);
    if (asset.getAttribute("data-tile-source") === "png-atlas") {
      container.classList.add("has-tile-atlas");
    }
  }
  const text = document.createElement("span");
  text.className = fallback ? "tile-text-fallback" : "tile-text-sr";
  text.textContent = String(label || "");
  container.appendChild(text);
}

function renderSeatActionSignal(node) {
  if (!node) return;
  node.innerHTML = "";
  node.classList.remove("is-source-action", "is-self-response");
  node.classList.add("hidden");
}

function getPhasePrimaryActionId(model, actionMap) {
  if (!model) return null;
  if (model.phase === "player_turn") {
    const discard = actionMap.get("discard");
    if (discard && discard.available && appState.selectedTileIndex !== null) return "discard";
    const confirm = actionMap.get("confirm");
    if (confirm && confirm.available && appState.selectedTileIndex !== null) return "confirm";
    const cancel = actionMap.get("cancel");
    if (cancel && cancel.available && appState.selectedTileIndex !== null) return "cancel";
    return "discard";
  }
  if (model.phase === "response_window") {
    const hu = actionMap.get("hu");
    if (hu && hu.available) return "hu";
    const peng = actionMap.get("peng");
    if (peng && peng.available) return "peng";
    const gang = actionMap.get("gang");
    if (gang && gang.available) return "gang";
    const chi = actionMap.get("chi");
    if (chi && chi.available) return "chi";
    // 仅「过」或无可调用作：不设主路径，避免「过」镀金
    return null;
  }
  return null;
}

function getResponseVisibleActionIds(actionMap) {
  /* 响应窗合同：胡 > 碰 > 杠 > 吃 > 过（过永不主路径） */
  const order = ["hu", "peng", "gang", "chi", "pass"];
  return order.filter((actionId) => {
    const action = actionMap.get(actionId);
    return action && action.available;
  });
}

function getChiCombinations(model) {
  const chi = ((model && model.availableActions) || []).find((action) => action && action.id === "chi" && action.available);
  if (!chi || !Array.isArray(chi.chiCombinations)) return [];
  return chi.chiCombinations.filter((combo) => Array.isArray(combo) && combo.length === 3).map((combo) => combo.slice());
}

function chiCombinationRenderSignature(model, combos, calledTile) {
  const rc = (model && model.responseContext) || {};
  const ev = (model && model.latestEvent) || {};
  return JSON.stringify({
    combos,
    calledTile,
    source: rc.sourcePlayerId || "",
    actor: ev.actor || "",
    verb: ev.verb || "",
    tile: ev.tile || "",
  });
}

function getActiveAiAdvice(model) {
  if (!model || model.phase === "ended" || model.autoHost || !model.aiAssistEnabled) return null;
  const advice = model.aiAdvice;
  if (!advice || typeof advice !== "object") return null;
  return advice;
}

function syncChiChoiceAiHighlight(btn, idx, recommendedChiIndex) {
  const isRecommended = recommendedChiIndex !== null && idx === recommendedChiIndex;
  const comboText = btn.dataset.chiComboText || "";
  const aiAriaSuffix = (UiCopy.aiAssist && UiCopy.aiAssist.recommendedAriaSuffix) || "，AI 推荐";
  const aiBadgeText = (UiCopy.aiAssist && UiCopy.aiAssist.badgeText) || "荐";
  btn.classList.toggle("chi-choice--ai-recommended", isRecommended);
  btn.setAttribute("aria-label", `吃 ${comboText}${isRecommended ? aiAriaSuffix : ""}`);
  const existingBadge = btn.querySelector(".action-ai-badge");
  if (isRecommended) {
    if (!existingBadge) {
      const badge = document.createElement("span");
      badge.className = "action-ai-badge";
      badge.textContent = aiBadgeText;
      badge.setAttribute("aria-hidden", "true");
      btn.appendChild(badge);
    }
  } else if (existingBadge) {
    existingBadge.remove();
  }
}

function renderChiCombinationChoices(model, lockAllActions) {
  const chiChoicesEl = document.getElementById("chiCombinationChoices");
  if (!chiChoicesEl) return;
  const inResponse = model && model.phase === "response_window";
  const combos = inResponse ? getChiCombinations(model) : [];
  chiChoicesEl.classList.toggle("hidden", combos.length === 0);
  const locked = Boolean(lockAllActions || (model && model.submitting) || appState.submitting);
  if (!combos.length) {
    chiChoicesEl.innerHTML = "";
    appState.chiCombinationRenderKey = "";
    return;
  }

  const aiAdvice = getActiveAiAdvice(model);
  let recommendedChiIndex = null;
  if (aiAdvice && aiAdvice.recommendedAction === "chi") {
    if (Number.isInteger(aiAdvice.recommendedChiIndex)) {
      recommendedChiIndex = aiAdvice.recommendedChiIndex;
    } else if (combos.length === 1) {
      recommendedChiIndex = 0;
    }
  }

  const calledTile = normalizeTileLabel(
    (model.responseContext && model.responseContext.tile) || (model.latestEvent && model.latestEvent.tile) || ""
  );
  const renderKey = chiCombinationRenderSignature(model, combos, calledTile);
  const existing = chiChoicesEl.querySelectorAll("[data-chi-combination-index]");
  if (appState.chiCombinationRenderKey === renderKey && existing.length === combos.length) {
    existing.forEach((btn, idx) => {
      btn.disabled = locked;
      syncChiChoiceAiHighlight(btn, idx, recommendedChiIndex);
    });
    return;
  }

  chiChoicesEl.innerHTML = "";
  combos.forEach((combo, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chi-combination-btn";
    btn.setAttribute("data-chi-combination-index", String(idx));
    btn.dataset.chiComboText = combo.join(" ");
    btn.disabled = locked;

    let calledMarked = false;
    combo.forEach((tileLabel) => {
      const tileNode = document.createElement("span");
      tileNode.className = "chi-combination-tile";
      applyTileVisual(tileNode, tileLabel, { assetClassName: "tile-asset tile-asset--chi-choice" });
      if (!calledMarked && calledTile && normalizeTileLabel(tileLabel) === calledTile) {
        tileNode.classList.add("chi-combination-tile--called");
        calledMarked = true;
      }
      btn.appendChild(tileNode);
    });

    syncChiChoiceAiHighlight(btn, idx, recommendedChiIndex);

    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      submitAction("chi", idx);
    });
    chiChoicesEl.appendChild(btn);
  });
  appState.chiCombinationRenderKey = renderKey;
}

function showToast(message, type) {
  const node = document.getElementById("toast");
  node.textContent = message;
  node.classList.remove("hidden", "error");
  if (type === "error") node.classList.add("error");
  if (appState.toastTimer) clearTimeout(appState.toastTimer);
  appState.toastTimer = setTimeout(() => node.classList.add("hidden"), 2200);
  announceForScreenReader(message);
}

function announceForScreenReader(message) {
  if (!message || message === appState.lastAnnouncedText) return;
  appState.lastAnnouncedText = message;
  const sr = document.getElementById("screenReaderAnnouncements");
  sr.textContent = message;
}

function closeOverlay(overlayId, focusTargetId) {
  const overlay = document.getElementById(overlayId);
  if (!overlay || overlay.classList.contains("hidden")) return false;
  overlay.classList.add("hidden");
  if (overlayId === "actionExplainDrawer") appState.actionExplainDrawerOpen = false;
  appState.suppressOverlayAutofocus = true;
  if (focusTargetId) appState.pendingFocusTargetId = focusTargetId;
  if (focusTargetId) {
    const focusTarget = document.getElementById(focusTargetId);
    if (focusTarget) focusTarget.focus();
  } else if (appState.lastFocusedElement && typeof appState.lastFocusedElement.focus === "function") {
    appState.lastFocusedElement.focus();
  }
  // 焦点恢复可能需要时间，确保在移动设备上也正确执行
  return true;
}

function hasOpenOverlay() {
  const ghostModal = document.getElementById("ghostDiscardModal");
  return (
    !document.getElementById("actionExplainDrawer").classList.contains("hidden") ||
    !document.getElementById("replayModal").classList.contains("hidden") ||
    !document.getElementById("resultModal").classList.contains("hidden") ||
    Boolean(ghostModal && !ghostModal.classList.contains("hidden"))
  );
}

function openGhostDiscardConfirm(tileIndex, tile) {
  const modal = document.getElementById("ghostDiscardModal");
  if (!modal) {
    submitAction("discard", undefined, { confirmedGhostDiscard: true });
    return;
  }
  appState.pendingGhostDiscard = { tileIndex, tile };
  appState.lastFocusedElement = document.activeElement;
  const titleEl = document.getElementById("ghostDiscardTitle");
  const msgEl = document.getElementById("ghostDiscardMessage");
  const tileEl = document.getElementById("ghostDiscardTile");
  const cancelBtn = document.getElementById("ghostDiscardCancelBtn");
  const confirmBtn = document.getElementById("ghostDiscardConfirmBtn");
  const label = normalizeTileLabel(tile);
  if (titleEl) titleEl.textContent = (UiCopy.table && UiCopy.table.ghostDiscardTitle) || "确认打出鬼牌？";
  if (msgEl) {
    const hint = (UiCopy.table && UiCopy.table.ghostDiscardHint) || "鬼牌可代替任意牌凑胡，打出后不可撤销。";
    msgEl.textContent = `「${label}」是本局鬼牌，${hint}`;
  }
  if (cancelBtn) cancelBtn.textContent = (UiCopy.table && UiCopy.table.ghostDiscardCancel) || "取消";
  if (confirmBtn) confirmBtn.textContent = (UiCopy.table && UiCopy.table.ghostDiscardConfirm) || "确认打出";
  if (tileEl) {
    tileEl.innerHTML = "";
    applyTileVisual(tileEl, tile, { assetClassName: "tile-asset tile-asset--target" });
  }
  modal.classList.remove("hidden");
  // 默认聚焦「取消」，避免连按 Enter 误打鬼牌
  if (cancelBtn) cancelBtn.focus();
}

function closeGhostDiscardConfirm() {
  appState.pendingGhostDiscard = null;
  return closeOverlay("ghostDiscardModal");
}

function getVisibleActionButtons() {
  const bar = document.querySelector("#tablePage .action-bar");
  if (!bar) return [];
  return Array.from(bar.querySelectorAll("[data-action-id], [data-chi-combination-index]")).filter((btn) => {
    if (btn.hidden) return false;
    if (btn.classList.contains("hidden-by-phase")) return false;
    if (btn.closest(".chi-combination-choices.hidden")) return false;
    return true;
  });
}

const SEAT_ORDER = ["east", "south", "west", "north"];
const VISUAL_DELTA = { south: 0, west: 1, north: 2, east: 3 };

function seatIdAtVisual(visualId, selfSeatId) {
  const self = Math.max(0, SEAT_ORDER.indexOf(selfSeatId || "south"));
  const delta = VISUAL_DELTA[visualId] ?? 0;
  return SEAT_ORDER[(self + delta) % 4];
}

function seatById(model, seatId) {
  return (model.seats || []).find((seat) => seat.id === seatId) || null;
}

/** 响应窗出牌者相对自己的称呼（按出牌顺序：下家 / 对家 / 上家） */
function responseSourceLabel(model) {
  const self = SEAT_ORDER.indexOf(model.selfSeatId || "south");
  const source = SEAT_ORDER.indexOf((model.responseContext && model.responseContext.sourcePlayerId) || "");
  if (self < 0 || source < 0 || source === self) return "他家";
  return ["", "下家", "对家", "上家"][(source - self + 4) % 4];
}

/** 响应窗当前可做的动作文案，如「可胡/碰」；只读快照 availableActions */
function responseOptionsText(model) {
  const labels = (model.availableActions || [])
    .filter((a) => a.available && ["hu", "gang", "peng", "chi"].includes(a.id))
    .map((a) => a.label);
  return labels.length ? `可${labels.join("/")}` : "可响应";
}

function primeDrawnSelection(model) {
  if (!model || model.phase !== "player_turn") {
    appState.drawnPrimeKey = "";
    return;
  }
  const hand = model.selfHand || [];
  const key = `${model.gameId}|${model.phase}|${hand.join(",")}|${model.drawnTileIndex}`;
  if (appState.drawnPrimeKey === key) return;
  appState.drawnPrimeKey = key;
  if (Number.isInteger(model.drawnTileIndex) && model.drawnTileIndex >= 0 && model.drawnTileIndex < hand.length) {
    appState.selectedTileIndex = model.drawnTileIndex;
    return;
  }
  // GD-CONV-09：吃/碰/杠后须出牌且无摸牌索引时，默认抬最右一张
  const mustDiscard = (model.availableActions || []).some((a) => a.id === "discard" && a.available);
  appState.selectedTileIndex = mustDiscard && hand.length > 0 ? hand.length - 1 : null;
}

function handDisplayOrder(model) {
  const indexes = (model.selfHand || []).map((_, idx) => idx);
  const drawn = model.drawnTileIndex;
  if (!Number.isInteger(drawn) || drawn < 0 || drawn >= indexes.length) return indexes;
  return indexes.filter((idx) => idx !== drawn).concat(drawn);
}

function getVisibleAvailableActionButtons() {
  return getVisibleActionButtons().filter((btn) => !btn.disabled);
}

function getPrimaryActionForPhase(model) {
  const visibleAvailable = getVisibleAvailableActionButtons();
  if (!visibleAvailable.length) return null;
  const explicitPrimary = visibleAvailable.find((btn) => btn.classList.contains("action-main-path"));
  if (explicitPrimary) return explicitPrimary;
  if (model.phase === "player_turn" && appState.selectedTileIndex === null) return null;
  // 响应窗无主路径印章时不回落到可见首钮，避免 Enter 点到「过」或擅自选吃组
  if (model.phase === "response_window") return null;
  return visibleAvailable[0];
}

function setInlineError(err) {
  const node = document.getElementById("inlineError");
  if (!err) {
    node.classList.add("hidden");
    node.textContent = "";
    return;
  }
  node.classList.remove("hidden");
  const msg = String(err.message || "");
  node.textContent = msg.includes("：") ? msg : UiCopy.formatLoadError("操作失败", msg || "请重试");
}

function setGlobalSyncError(err) {
  const bar = document.getElementById("globalSyncError");
  if (!err) {
    bar.classList.add("hidden");
    document.getElementById("globalSyncErrorText").textContent = "";
    return;
  }
  bar.classList.remove("hidden");
  document.getElementById("globalSyncErrorText").textContent = err.message;
}

function getCurrentViewModel() {
  return createTableViewModelFromSnapshot({
    ...appState.tableSnapshot,
    submitting: appState.submitting,
    recoverable:
      Boolean(appState.tableSnapshot.recoverable) ||
      Boolean(appState.inlineError && appState.inlineError.recoverable) ||
      Boolean(appState.tableSnapshot.globalError && appState.tableSnapshot.globalError.recoverable),
    retryAction:
      appState.tableSnapshot.retryAction ||
      (appState.inlineError && appState.inlineError.retryAction) ||
      (appState.tableSnapshot.globalError && appState.tableSnapshot.globalError.retryAction) ||
      null,
    diagnosticContext:
      appState.tableSnapshot.diagnosticContext ||
      (appState.inlineError && appState.inlineError.diagnosticContext) ||
      (appState.tableSnapshot.globalError && appState.tableSnapshot.globalError.diagnosticContext) ||
      null,
  });
}

function renderRoute() {
  const lobby = document.getElementById("lobbyPage");
  const table = document.getElementById("tablePage");
  lobby.classList.toggle("hidden", appState.route !== "lobby");
  table.classList.toggle("hidden", appState.route !== "table");

  const loading = document.getElementById("tableLoadingPanel");
  const lock = appState.phase === "table_loading";
  document.getElementById("tablePage").setAttribute("aria-busy", lock ? "true" : "false");
  loading.classList.toggle("hidden", !lock);
  const loadingTitle = document.getElementById("tableLoadingTitle");
  const loadingBody = document.getElementById("tableLoadingBody");
  if (loadingTitle) loadingTitle.textContent = UiCopy.table.loadingTitle;
  if (loadingBody) loadingBody.textContent = UiCopy.table.loadingBody;
  table.querySelectorAll(".topbar, .table-layout, .hand-panel, .action-bar, .action-reason-list-panel, .action-reason-panel, #inlineError, #interactionFeedback").forEach((node) => {
    node.classList.toggle("hidden", lock);
  });
}

function selectLobbyMode(enableGhost) {
  appState.lobby.enableGhost = enableGhost === true;
  if (appState.phase === "lobby_error") {
    appState.phase = "lobby_idle";
    appState.lastLobbyError = null;
  }
  rerender();
}

const VALID_AI_PROFILES = ["p1_enhanced", "p1_ev", "legacy"];

function selectLobbyAiProfile(profile) {
  if (!VALID_AI_PROFILES.includes(profile)) return;
  appState.lobby.aiProfile = profile;
  if (appState.phase === "lobby_error") {
    appState.phase = "lobby_idle";
    appState.lastLobbyError = null;
  }
  rerender();
}

function syncLobbyFromCurrentTable() {
  const snap = appState.tableSnapshot;
  if (!snap || typeof snap !== "object") return;
  if (VALID_AI_PROFILES.includes(snap.aiProfile)) {
    appState.lobby.aiProfile = snap.aiProfile;
  }
  if (typeof snap.aiAssistEnabled === "boolean") {
    appState.lobby.enableAiAssist = snap.aiAssistEnabled;
  }
}

/** 对照 lobby-hifi desk-tiles：弱预览底部装饰牌（只构图，不参与交互） */
const LOBBY_DESK_PREVIEW_TILES = [
  { label: "发", ghost: true },
  { label: "五万" },
  { label: "六万" },
  { label: "二筒" },
  { label: "八条" },
  { label: "红中" },
  { label: "白板" },
];

function ensureLobbyDeskHero() {
  const root = document.getElementById("lobbyDeskTiles");
  if (!root || root.dataset.ready === "1") return;
  root.innerHTML = "";
  LOBBY_DESK_PREVIEW_TILES.forEach((item) => {
    const node = document.createElement("span");
    node.className = item.ghost ? "tile-mini tile-mini--ghost" : "tile-mini";
    applyTileVisual(node, item.label, { assetClassName: "tile-asset tile-asset--mini" });
    root.appendChild(node);
  });
  root.dataset.ready = "1";
}

function renderLobby() {
  ensureLobbyDeskHero();
  const ghostOn = appState.lobby.enableGhost === true;
  const modeGhost = document.getElementById("modeGhost");
  const modePlain = document.getElementById("modePlain");
  if (modeGhost && modePlain) {
    modeGhost.classList.toggle("selected", ghostOn);
    modePlain.classList.toggle("selected", !ghostOn);
    modeGhost.setAttribute("aria-pressed", ghostOn ? "true" : "false");
    modePlain.setAttribute("aria-pressed", ghostOn ? "false" : "true");
  }
  const ruleLine = document.getElementById("ruleLine");
  if (ruleLine) {
    ruleLine.textContent = ghostOn ? UiCopy.lobby.ruleGhost : UiCopy.lobby.rulePlain;
  }
  const ctaSub = document.getElementById("ctaSub");
  if (ctaSub) {
    ctaSub.textContent = ghostOn
      ? `当前：${UiCopy.lobby.modeGhostLabel}`
      : `当前：${UiCopy.lobby.modePlainLabel}`;
  }

  const activeAiProfile = VALID_AI_PROFILES.includes(appState.lobby.aiProfile)
    ? appState.lobby.aiProfile
    : "p1_enhanced";
  document.querySelectorAll("#aiProfileGroup [data-ai-profile]").forEach((btn) => {
    const selected = btn.getAttribute("data-ai-profile") === activeAiProfile;
    btn.classList.toggle("selected", selected);
    btn.setAttribute("aria-pressed", selected ? "true" : "false");
  });
  const aiAssistToggle = document.getElementById("lobbyAiAssistToggle");
  if (aiAssistToggle) {
    aiAssistToggle.checked = Boolean(appState.lobby.enableAiAssist);
  }
  const noTimeoutToggle = document.getElementById("lobbyNoTimeoutToggle");
  if (noTimeoutToggle) {
    noTimeoutToggle.checked = Boolean(appState.lobby.noTimeout);
  }

  const sessionChip = document.getElementById("sessionChip");
  if (sessionChip) {
    const show = shouldShowSessionChip(appState.sessionScore);
    sessionChip.classList.toggle("hidden", !show);
    if (show) {
      document.getElementById("sessionGames").textContent = String(appState.sessionScore.gamesPlayed);
      document.getElementById("sessionScore").textContent = formatSessionScoreDisplay(
        appState.sessionScore.playerTotal
      );
    }
  }

  const startBtn = document.getElementById("startGameBtn");
  const statusNode = document.getElementById("lobbyStatus");
  const errorNode = document.getElementById("lobbyError");
  if (appState.phase === "creating_game") {
    startBtn.disabled = true;
    startBtn.setAttribute("aria-busy", "true");
    startBtn.textContent = UiCopy.lobby.ctaBusy;
    if (statusNode) {
      statusNode.className = "lobby-status busy";
      statusNode.textContent = UiCopy.lobby.statusBusy;
    }
  } else if (appState.phase === "lobby_error") {
    startBtn.disabled = false;
    startBtn.removeAttribute("aria-busy");
    startBtn.textContent = UiCopy.lobby.ctaRetry;
    if (statusNode) {
      statusNode.className = "lobby-status error";
      statusNode.textContent = "";
    }
  } else {
    startBtn.disabled = false;
    startBtn.removeAttribute("aria-busy");
    startBtn.textContent = UiCopy.lobby.ctaStart;
    if (statusNode) {
      statusNode.className = "lobby-status";
      statusNode.textContent = "";
    }
  }
  const errorText = document.getElementById("lobbyErrorText");
  const errorRetryBtn = document.getElementById("lobbyErrorRetry");
  if (appState.phase === "lobby_error") {
    errorNode.classList.remove("hidden");
    if (errorText) {
      errorText.textContent =
        appState.lastLobbyError ||
        UiCopy.formatLoadError(UiCopy.lobby.createFailedWhat, UiCopy.lobby.createFailedFallbackReason);
    }
    if (errorRetryBtn) {
      errorRetryBtn.textContent = UiCopy.lobby.errorRetry;
      errorRetryBtn.classList.remove("hidden");
    }
  } else {
    errorNode.classList.add("hidden");
    if (errorText) errorText.textContent = "";
    if (errorRetryBtn) errorRetryBtn.classList.add("hidden");
  }

  const recentEmpty = document.getElementById("recentGamesEmpty");
  const recentList = document.getElementById("recentGamesList");
  const recentGames = appState.lobby.recentGames;
  recentEmpty.textContent = UiCopy.lobby.emptyRecent;
  recentEmpty.classList.toggle("hidden", recentGames.length > 0);
  recentList.classList.toggle("hidden", recentGames.length === 0);
  // 列表不变时不重建，关闭复盘后焦点能回到原按钮
  const recentKey = recentGames.map((g) => `${g.gameId}#${g.gameIndex}`).join("|");
  if (recentList.dataset.key !== recentKey) {
    recentList.dataset.key = recentKey;
    recentList.innerHTML = "";
    recentGames.forEach((g) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "recent-item";
      const label = document.createElement("span");
      label.textContent = `第 ${g.gameIndex} 局 · ${g.enableGhost ? UiCopy.result.modeGhost : UiCopy.result.modePlain}`;
      const outcome = document.createElement("span");
      outcome.textContent = g.outcomeText;
      const delta = document.createElement("strong");
      delta.textContent = formatSessionScoreDisplay(g.selfDelta);
      if (g.selfDelta > 0) delta.className = "up";
      else if (g.selfDelta < 0) delta.className = "down";
      btn.append(label, outcome, delta);
      btn.addEventListener("click", () => openReplayView(replayViewFromRecent(g), btn));
      li.appendChild(btn);
      recentList.appendChild(li);
    });
  }

  const friendsPlaceholder = document.getElementById("lobbyFriendsPlaceholder");
  if (friendsPlaceholder) {
    const featureId = UiCopy.lobby.friendsUnwiredFeatureId;
    friendsPlaceholder.dataset.featureId = featureId;
    friendsPlaceholder.innerHTML = `好友房：<em class="lobby-unwired-em">${UiCopy.UNWIRED}</em>（${featureId}）`;
  }
  const clearBtn = document.getElementById("clearSessionBtn");
  const clearConfirm = document.getElementById("clearSessionConfirm");
  if (clearBtn && clearConfirm) {
    clearBtn.textContent = UiCopy.lobby.clearSession;
    document.getElementById("clearSessionConfirmText").textContent = UiCopy.lobby.clearConfirm;
    document.getElementById("clearSessionYes").textContent = UiCopy.lobby.clearYes;
    document.getElementById("clearSessionNo").textContent = UiCopy.lobby.clearNo;
    clearBtn.disabled = !(appState.sessionScore.gamesPlayed > 0 || recentGames.length > 0);
    clearBtn.classList.toggle("hidden", appState.clearConfirmOpen);
    clearConfirm.classList.toggle("hidden", !appState.clearConfirmOpen);
  }

  const diagDetails = document.getElementById("lobbyDiagDetails");
  const diagOutput = document.getElementById("lobbyDiagOutput");
  if (diagDetails) {
    diagDetails.open = !!appState.lobbyDiagnosticsExpanded;
  }
  if (appState.lobbyDiagnosticsExpanded) {
    diagOutput.classList.remove("hidden");
    diagOutput.textContent = JSON.stringify(
      {
        phase: appState.phase,
        error: appState.lastLobbyError,
        lobby: appState.lobby,
        sessionScore: appState.sessionScore,
      },
      null,
      2
    );
  } else {
    diagOutput.classList.add("hidden");
  }
}

function renderGhostPill(model) {
  const pill = document.getElementById("ghostPill");
  const tileNode = document.getElementById("ghostPillTile");
  if (!pill || !tileNode) return;
  const ghostOn = model.enableGhost === true && Boolean(model.ghostTileLabel);
  pill.classList.toggle("hidden", !ghostOn);
  const text = pill.querySelector(".ghost-pill-text");
  if (text) text.textContent = (UiCopy.table && UiCopy.table.ghostPillLabel) || "本局鬼";
  const indicatorWrap = document.getElementById("ghostIndicatorWrap");
  const indicatorTile = document.getElementById("ghostIndicatorTile");
  const indicatorOn = ghostOn && Boolean(model.ghostIndicatorLabel);
  if (indicatorWrap) indicatorWrap.classList.toggle("hidden", !indicatorOn);
  if (indicatorTile) {
    indicatorTile.innerHTML = "";
    if (indicatorOn) applyTileVisual(indicatorTile, model.ghostIndicatorLabel, { assetClassName: "tile-asset tile-asset--mini" });
  }
  if (ghostOn) {
    tileNode.innerHTML = "";
    applyTileVisual(tileNode, model.ghostTileLabel, { assetClassName: "tile-asset tile-asset--mini" });
    const indicatorText = indicatorOn ? `翻出 ${normalizeTileLabel(model.ghostIndicatorLabel)}，` : "";
    pill.setAttribute("aria-label", `${indicatorText}本局鬼 ${normalizeTileLabel(model.ghostTileLabel)}`);
  } else {
    tileNode.innerHTML = "";
    pill.removeAttribute("aria-label");
  }
}

function renderTurnTimer(model) {
  const node = document.getElementById("turnTimer");
  if (!node) return;
  const ms = model.responseContext && model.responseContext.remainingMs;
  const on = Number.isFinite(ms) && isTimedPhase(model.phase);
  node.classList.toggle("hidden", !on);
  node.classList.toggle("warning", on && ms <= 5000);
  node.textContent = on ? String(Math.ceil(ms / 1000)) : "";
}

function renderStatus(model) {
  const wallEmpty = Number(model.wallCount) === 0;
  const wallText = wallEmpty
    ? (UiCopy.table && UiCopy.table.wallEmptyLabel) || "空"
    : String(model.wallCount);
  document.getElementById("turnHint").textContent = model.turnHint;
  document.getElementById("wallCount").textContent = wallText;
  document.getElementById("roundInfo").textContent = model.roundInfo;
  document.getElementById("centerRoundInfo").textContent = model.roundInfo;
  document.getElementById("centerWallCount").textContent = wallText;
  const scoreCoreWall = document.getElementById("scoreCoreWall");
  scoreCoreWall.textContent = wallText;
  const scoreWall = scoreCoreWall.closest(".score-wall");
  if (scoreWall) scoreWall.classList.toggle("is-wall-empty", wallEmpty);
  document.getElementById("tablePage").classList.toggle("is-wall-empty", wallEmpty);
  renderGhostPill(model);
  renderTurnTimer(model);

  const latestMain = `${model.latestEvent.actor} ${model.latestEvent.verb} ${model.latestEvent.tile}`.trim();
  const latestSub = `${model.latestEvent.target}：${model.latestEvent.responseHint}`;
  const latestActionMainNode = document.getElementById("latestActionMain");
  latestActionMainNode.textContent = latestMain;
  const latestActionKey = `${model.latestEvent.actor}|${model.latestEvent.verb}|${model.latestEvent.tile}|${model.latestEvent.target}`;
  if (appState.lastLatestActionKey && latestActionKey !== appState.lastLatestActionKey) {
    latestActionMainNode.classList.remove("recent-hit");
    latestActionMainNode.classList.remove("recent-hit-strong");
    void latestActionMainNode.offsetWidth;
    const isStrong = ["胡", "自摸", "杠", "碰"].some((keyword) => latestMain.includes(keyword) || String(model.latestEvent.responseHint || "").includes(keyword));
    latestActionMainNode.classList.add(isStrong ? "recent-hit-strong" : "recent-hit");
  }
  appState.lastLatestActionKey = latestActionKey;
  document.getElementById("latestActionSub").textContent =
    model.phase === "response_window" ? "响应窗口" : latestSub;
  document.getElementById("responseLinkHint").textContent =
    model.phase === "response_window" ? `${responseSourceLabel(model)}目标牌：${model.responseContext.tile || "未知"}，当前你${responseOptionsText(model)}` : "";
  document.getElementById("stageActor").textContent = model.latestEvent.actor || "系统";
  document.getElementById("stageVerb").textContent = model.phase === "response_window" ? "打" : (model.latestEvent.verb || "等待");
  const targetTileNode = document.getElementById("responseTargetTile");
  applyTileVisual(targetTileNode, model.responseContext.tile || model.latestEvent.tile || "—", { assetClassName: "tile-asset tile-asset--target" });
  document.getElementById("stageToYou").textContent = model.phase === "response_window" ? responseOptionsText(model) : model.phase === "player_turn" ? "你" : "待";
  const priorityTag = document.getElementById("stagePriorityTag");
  const stageMainPath = document.getElementById("stageMainPath");
  if (model.phase === "response_window") {
    const secondsLeft = Number.isFinite(model.responseContext.remainingMs) ? Math.ceil(model.responseContext.remainingMs / 1000) : null;
    const primary = (model.availableActions || []).find((a) => a.available && a.id !== "pass");
    priorityTag.textContent = `主动作：${primary ? primary.label : "过"}`;
    stageMainPath.textContent = `${responseSourceLabel(model)}打出${model.responseContext.tile || "目标牌"}，${responseOptionsText(model)}${secondsLeft === null ? "" : `（剩余 ${secondsLeft}s）`}`;
  } else if (model.phase === "player_turn") {
    priorityTag.textContent = "主路径：选牌→出牌";
    stageMainPath.textContent = appState.selectedTileIndex === null ? "主路径：先选一张手牌。" : "主路径：点主动作完成出牌。";
  } else if (model.phase === "waiting_ai") {
    priorityTag.textContent = "主路径：等待";
    stageMainPath.textContent = "主路径：观察最近动作，等待系统推进。";
  } else if (model.phase === "ended") {
    priorityTag.textContent = "主路径：结算";
    stageMainPath.textContent = "主路径：查看结算与复盘解释。";
  } else {
    priorityTag.textContent = "主路径：等待";
    stageMainPath.textContent = "主路径：等待状态同步。";
  }
  const centerNode = document.querySelector(".table-center");
  centerNode.classList.toggle("is-response-window", model.phase === "response_window");
  const primaryFocus = document.getElementById("primaryFocusHint");
  if (model.phase === "response_window") {
    primaryFocus.textContent = `${responseSourceLabel(model)}打出${model.responseContext.tile || model.latestEvent.tile || "目标牌"}，${responseOptionsText(model)}`;
  } else if (model.phase === "player_turn") {
    primaryFocus.textContent = "你的回合：先选牌，再执行出牌/确认";
  } else if (model.phase === "waiting_ai") {
    primaryFocus.textContent = "等待 AI 行动，请关注最近动作";
  } else if (model.phase === "ended") {
    primaryFocus.textContent = "本局结束：请查看结算和复盘";
  } else {
    primaryFocus.textContent = model.turnHint;
  }

  const countdown = document.getElementById("responseCountdown");
  if (!Number.isFinite(model.responseContext.remainingMs) || !isTimedPhase(model.phase)) {
    countdown.textContent = "当前无倒计时";
    countdown.classList.remove("warning");
  } else {
    const label = model.phase === "response_window" ? "响应倒计时（超时自动过）" : "出牌倒计时（超时打出摸牌）";
    countdown.textContent = `${label} ${(model.responseContext.remainingMs / 1000).toFixed(1)}s`;
    countdown.classList.toggle("warning", model.responseContext.remainingMs <= 5000);
  }

  const seatScoreMap = {
    north: { score: "scoreNorth", wind: ".score-wind-n" },
    east: { score: "scoreEast", wind: ".score-wind-e" },
    south: { score: "scoreSouth", wind: ".score-wind-s" },
    west: { score: "scoreWest", wind: ".score-wind-w" },
  };
  const selfSeatId = model.selfSeatId || "south";
  Object.keys(seatScoreMap).forEach((visualId) => {
    const seat = seatById(model, seatIdAtVisual(visualId, selfSeatId));
    const slot = seatScoreMap[visualId];
    const node = document.getElementById(slot.score);
    if (node && seat) node.textContent = String(seat.score);
    const windHost = document.querySelector(slot.wind);
    if (windHost && seat && windHost.childNodes[0]) windHost.childNodes[0].textContent = seat.windLabel || "";
  });
}

function renderFeedback(model) {
  const feedback = document.getElementById("interactionFeedback");
  const text = document.getElementById("feedbackText");
  feedback.classList.remove("interaction-feedback--normal", "interaction-feedback--submitting", "interaction-feedback--error", "interaction-feedback--waiting");
  if (appState.phase === "table_loading") {
    feedback.classList.add("interaction-feedback--waiting");
    text.textContent = UiCopy.table.loadingFeedback;
    announceForScreenReader(UiCopy.table.loadingFeedback);
    return;
  }
  if (model.phase === "ended") {
    feedback.classList.add("interaction-feedback--waiting");
    text.textContent = "本局已结束，请查看结算/复盘";
    announceForScreenReader("本局已结束，请查看结算或复盘");
    return;
  }
  if (model.submitting) {
    // 出牌后其他玩家会依次吃碰杠并续走，等待期间给出明确说明，避免误以为卡死
    const copy = appState.selectedActionId === "discard"
      ? "已打出，其他玩家响应中…"
      : UiCopy.busyState("提交操作");
    feedback.classList.add("interaction-feedback--submitting");
    text.textContent = copy;
    announceForScreenReader(copy);
    return;
  }
  if (appState.inlineError) {
    feedback.classList.add("interaction-feedback--error");
    text.textContent = "操作失败：请点击【过】继续，或重新选牌后再点主操作";
    return;
  }
  if (model.phase === "waiting_ai") {
    feedback.classList.add("interaction-feedback--waiting");
    text.textContent = "AI 思考中";
    announceForScreenReader("AI 思考中");
    return;
  }
  feedback.classList.add("interaction-feedback--normal");
  text.textContent = model.turnHint;
}

function renderOpponentHands(model) {
  const hosts = {
    north: document.querySelector('[data-opp-hand="north"]'),
    west: document.querySelector('[data-opp-hand="west"]'),
    east: document.querySelector('[data-opp-hand="east"]'),
  };
  const selfSeatId = model.selfSeatId || "south";
  Object.keys(hosts).forEach((visualId) => {
    const host = hosts[visualId];
    if (!host) return;
    const seat = seatById(model, seatIdAtVisual(visualId, selfSeatId));
    const raw = Number(seat && seat.handCount);
    const count = Number.isFinite(raw) ? Math.max(0, Math.min(14, raw)) : 13;
    if (host.childElementCount === count) return;
    host.replaceChildren();
    for (let i = 0; i < count; i += 1) {
      const tile = document.createElement("span");
      tile.className = "opp-tile";
      host.appendChild(tile);
    }
  });
}

function renderSeats(model) {
  renderOpponentHands(model);
  const sourceSeatId = model.responseContext.sourcePlayerId || "";
  const selfSeatId = model.selfSeatId || "south";
  ["north", "west", "east", "south"].forEach((visualId) => {
    const seat = seatById(model, seatIdAtVisual(visualId, selfSeatId));
    const target = document.getElementById(`seat-${visualId}`);
    if (!target || !seat) return;
    const isSelfSeat = seat.id === selfSeatId;
    const avatar = target.querySelector(".seat-avatar");
    if (avatar) {
      avatar.classList.remove("seat-avatar--north", "seat-avatar--west", "seat-avatar--east", "seat-avatar--south");
      avatar.classList.add(`seat-avatar--${seat.id}`);
    }
    target.querySelector(".name").textContent = seat.name;
    target.querySelector(".score").textContent = String(seat.score);
    const seatMeta = target.querySelector(".seat-meta");
    seatMeta.textContent = "";
    seatMeta.classList.add("hidden");
    const latestActionNode = target.querySelector(".seat-latest-action");
    renderSeatActionSignal(latestActionNode, seat, model);
    const windChip = target.querySelector(".seat-wind");
    if (windChip && seat.windLabel) windChip.textContent = seat.windLabel;
    target.querySelector(".seat-hand-back")?.remove();
    if (!isSelfSeat) {
      const backRow = document.createElement("div");
      backRow.className = "seat-hand-back";
      const visibleBacks = Math.max(4, Math.min(8, seat.handCount || 0));
      for (let i = 0; i < visibleBacks; i += 1) {
        const backTile = document.createElement("span");
        backTile.className = "tile-back";
        backRow.appendChild(backTile);
      }
      target.insertBefore(backRow, target.querySelector(".meld-list"));
    }
    target.classList.toggle("is-active", seat.id === model.currentPlayerId);
    target.setAttribute("data-seat-id", seat.id);
    target.classList.toggle("is-opportunity", isSelfSeat && model.phase === "response_window");
    target.classList.toggle("is-risk", seat.id === sourceSeatId && model.phase === "response_window");

    const meldGroups = Array.isArray(seat.meldGroups) ? seat.meldGroups : [];
    const seatMeldList = target.querySelector(".meld-list");
    if (isSelfSeat) {
      // 己方副露落到牌桌左下角手牌行左侧（GD-CONV-01），座位内副露槽清空
      if (seatMeldList) {
        seatMeldList.innerHTML = "";
        seatMeldList.classList.add("hidden");
      }
      fillMeldList(document.getElementById("selfMeldList"), meldGroups);
    } else {
      fillMeldList(seatMeldList, meldGroups);
      if (seatMeldList) seatMeldList.classList.toggle("hidden", meldGroups.length === 0);
    }
  });
}

/** GD-CONV-02：副露只亮牌面，不写「吃/碰/杠」字 */
function fillMeldList(meldList, meldGroups) {
  if (!meldList) return;
  meldList.innerHTML = "";
  const groups = Array.isArray(meldGroups) ? meldGroups : [];
  groups.forEach((group) => {
    const tiles = Array.isArray(group) ? group : (group && group.tiles) || [];
    const node = document.createElement("div");
    node.className = "meld-zone";
    tiles.forEach((tile) => {
      const t = document.createElement("span");
      if (tile === "BACK") {
        t.className = "tile-mini tile-back";
        t.setAttribute("aria-label", "暗杠牌背");
      } else {
        t.className = "tile-mini";
        applyTileVisual(t, tile, { assetClassName: "tile-asset tile-asset--mini" });
      }
      node.appendChild(t);
    });
    meldList.appendChild(node);
  });
  meldList.classList.toggle("hidden", groups.length === 0);
}

function renderRiver(model) {
  const selfSeatId = model.selfSeatId || "south";
  ["north", "west", "east", "south"].forEach((visualId) => {
    const seatId = seatIdAtVisual(visualId, selfSeatId);
    const container = document.getElementById(`river-${visualId}`);
    const lane = container.parentElement;
    if (lane) {
      lane.classList.add("river-lane", `river-lane--${visualId}`);
      const label = lane.querySelector(".river-label");
      const seat = seatById(model, seatId);
      if (label) label.textContent = visualId === "south" ? "你" : `${(seat && seat.windLabel) || ""}家`;
    }
    container.innerHTML = "";
    (model.discardRiver[seatId] || []).forEach((tile, index) => {
      const node = document.createElement("span");
      node.className = "tile-mini";
      if (index === (model.discardRiver[seatId] || []).length - 1) {
        node.classList.add("tile-mini--latest");
      }
      if (seatId === model.responseContext.highlightedRiverSeatId && tile === model.responseContext.tile) {
        node.classList.add("tile-mini--response-target");
      }
      applyTileVisual(node, tile, { assetClassName: "tile-asset tile-asset--mini" });
      container.appendChild(node);
    });
  });
}

function isGhostHandTile(tile, model) {
  if (!model || !model.enableGhost || !model.ghostTileLabel) return false;
  return normalizeTileLabel(tile) === normalizeTileLabel(model.ghostTileLabel);
}

function renderHand(model) {
  const hand = document.getElementById("handTiles");
  hand.innerHTML = "";
  const lockHand = model.phase === "ended" || appState.phase === "table_loading" || appState.submitting;
  const hosting = Boolean(model.autoHost);
  const canDiscard =
    !hosting &&
    model.phase === "player_turn" &&
    (model.availableActions || []).some((a) => a.id === "discard" && a.available);
  const huReady = (model.availableActions || []).some((a) => a.id === "hu" && a.available);
  const tingHintIndexes = new Set((model.discardTingHints || []).map((h) => h.tileIndex));
  const aiAdvice = getActiveAiAdvice(model);
  const recommendedTileIndex =
    aiAdvice && aiAdvice.recommendedAction === "discard" && Number.isInteger(aiAdvice.recommendedTileIndex)
      ? aiAdvice.recommendedTileIndex
      : null;
  const aiBadgeText = (UiCopy.aiAssist && UiCopy.aiAssist.badgeText) || "荐";
  const aiAriaSuffix = (UiCopy.aiAssist && UiCopy.aiAssist.recommendedAriaSuffix) || "，AI 推荐";
  handDisplayOrder(model).forEach((idx) => {
    const tile = model.selfHand[idx];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tile";
    btn.dataset.handIndex = String(idx);
    if (idx === model.drawnTileIndex) btn.classList.add("tile--drawn");
    if (isGhostHandTile(tile, model)) btn.classList.add("tile--ghost");
    if (model.phase === "response_window" && tile === model.responseContext.tile) btn.classList.add("tile--response-match");
    if (appState.selectedTileIndex === idx && model.phase === "response_window") btn.classList.add("tile--response-focus");
    if (appState.selectedTileIndex === idx) btn.classList.add("selected");
    applyTileVisual(btn, tile, { assetClassName: "tile-asset tile-asset--hand" });
    const tingHint = tingHintIndexes.has(idx);
    if (tingHint) {
      btn.classList.add("tile--ting-hint");
      const mark = document.createElement("span");
      mark.className = "tile-ting-mark";
      mark.textContent = "听";
      mark.setAttribute("aria-hidden", "true");
      btn.appendChild(mark);
    }
    const aiRecommended = recommendedTileIndex === idx;
    if (aiRecommended) {
      btn.classList.add("tile--ai-recommended");
      const aiMark = document.createElement("span");
      aiMark.className = "tile-ai-mark";
      aiMark.textContent = aiBadgeText;
      aiMark.setAttribute("aria-hidden", "true");
      btn.appendChild(aiMark);
    }
    const ghostMark = isGhostHandTile(tile, model) ? "，鬼" : "";
    const tingMark = tingHint ? "，打出可听" : "";
    const aiAriaMark = aiRecommended ? aiAriaSuffix : "";
    btn.setAttribute("aria-label", `手牌 ${tile}${ghostMark}${tingMark}${aiAriaMark}${appState.selectedTileIndex === idx ? "，已选中" : ""}`);
    btn.setAttribute("aria-pressed", appState.selectedTileIndex === idx ? "true" : "false");
    btn.disabled = lockHand || hosting;
    if (hosting) btn.setAttribute("aria-disabled", "true");
    btn.addEventListener("click", () => {
      appState.inlineError = null;
      // 托管中禁选手牌出牌（只读快照 autoHost，不在 UI 算向听）
      if (model.autoHost) return;
      if (canDiscard && appState.selectedTileIndex === idx && !huReady) {
        submitAction("discard");
        return;
      }
      appState.selectedTileIndex = idx;
      rerender();
    });
    hand.appendChild(btn);
  });
}

function appendTingWaits(container, waits) {
  waits.forEach((w) => {
    const item = document.createElement("span");
    item.className = w.remaining === 0 ? "ting-wait is-exhausted" : "ting-wait";
    item.setAttribute("aria-label", `${w.tile} 剩${w.remaining}`);

    const tileNode = document.createElement("span");
    tileNode.className = "ting-wait__tile";
    applyTileVisual(tileNode, w.tile, { assetClassName: "tile-asset tile-asset--ting-wait" });

    const countNode = document.createElement("span");
    countNode.className = "ting-wait__count";
    countNode.textContent = `剩${w.remaining}`;

    item.appendChild(tileNode);
    item.appendChild(countNode);
    container.appendChild(item);
  });
}

function renderTingBar(model) {
  const bar = document.getElementById("tingBar");
  const waitsEl = document.getElementById("tingWaits");
  const btn = document.getElementById("autoHostBtn");
  if (!bar || !waitsEl || !btn) return;
  const waits = model.tingWaits || [];
  const discardHints = model.discardTingHints || [];
  const hosting = Boolean(model.autoHost);
  const hasWaits = waits.length > 0;
  const hasDiscardTing = !hasWaits && discardHints.length > 0;
  const selectedHint = hasDiscardTing
    ? discardHints.find((h) => h.tileIndex === appState.selectedTileIndex) || null
    : null;
  // 托管中即使听口为空也要留着「取消」入口；14 张可打出听牌时也显示听牌托管按钮
  bar.classList.toggle("hidden", model.phase === "ended" || (!hasWaits && !hasDiscardTing && !hosting));
  bar.classList.toggle("is-hosting", hosting);
  waitsEl.textContent = "";
  if (hasWaits) {
    const label = document.createElement("span");
    label.className = "ting-bar__label";
    label.textContent = "听";
    waitsEl.appendChild(label);
    appendTingWaits(waitsEl, waits);
  } else if (selectedHint) {
    const label = document.createElement("span");
    label.className = "ting-bar__label";
    label.textContent = "打出后听";
    waitsEl.appendChild(label);
    appendTingWaits(waitsEl, selectedHint.waits);
  } else if (hasDiscardTing) {
    const label = document.createElement("span");
    label.className = "ting-bar__label";
    label.textContent = "可听牌";
    waitsEl.appendChild(label);
  }
  btn.textContent = hosting ? "托管中 · 取消" : hasDiscardTing ? "听牌托管" : "托管";
  btn.disabled = appState.submitting || (!hosting && !model.canEnableAutoHost);
  btn.setAttribute("aria-pressed", hosting ? "true" : "false");
  // 只在「刚进入听牌」时提示一次（听口来自快照，UI 不算向听）
  const quiet = model.phase === "ended" || appState.phase === "table_loading" || hosting;
  if ((hasWaits || hasDiscardTing) && !appState.lastTingHint && !quiet) showToast("已可听牌，可点听牌托管自动胡牌");
  appState.lastTingHint = hasWaits || hasDiscardTing;
}

function renderDiscardTingTip(model) {
  const tip = document.getElementById("discardTingTip");
  if (!tip) return;
  // 14 张可听牌提示已合并到 tingBar 中与「听牌托管」按钮同行展示，避免重复两行
  tip.classList.add("hidden");
  tip.textContent = "";
}

function bindAutoHostBtn() {
  const btn = document.getElementById("autoHostBtn");
  if (!btn || btn.dataset.bound === "1") return;
  btn.dataset.bound = "1";
  btn.addEventListener("click", () => {
    submitAutoHost(!(appState.tableSnapshot && appState.tableSnapshot.autoHost));
  });
}

async function submitAutoHost(enabled) {
  const handler = appState.actionHandler || defaultActionHandler;
  appState.submitting = true;
  rerender();
  try {
    const result = await handler({
      actionId: "auto_host",
      payload: { enabled },
      model: getCurrentViewModel(),
    });
    if (!result.ok) {
      showToast((result.error && result.error.message) || "托管切换失败", "error");
      if (result.snapshot || result.nextModel) {
        appState.tableSnapshot = result.snapshot || result.nextModel;
      }
      return;
    }
    appState.selectedTileIndex = null;
    appState.tableSnapshot = result.nextModel;
    if (result.openResult) {
      document.getElementById("resultModal").classList.remove("hidden");
    }
  } finally {
    appState.submitting = false;
    rerender();
  }
}

function formatAiShanten(shanten) {
  if (typeof shanten !== "number" || !Number.isFinite(shanten)) return "";
  if (shanten <= -1) return "已胡";
  if (shanten === 0) return "已听牌";
  return `${shanten} 向听`;
}

function renderAiAdvice(model) {
  const enableBtn = document.getElementById("enableAiAssistBtn");
  const bar = document.getElementById("aiAdviceBar");
  const stanceEl = document.getElementById("aiAdviceStance");
  const summaryEl = document.getElementById("aiAdviceSummary");
  const toggleDetailBtn = document.getElementById("toggleAiAdviceDetailBtn");
  const disableBtn = document.getElementById("disableAiAssistBtn");
  const detailEl = document.getElementById("aiAdviceDetail");
  const metaEl = document.getElementById("aiAdviceDetailMeta");
  const extraNoteEl = document.getElementById("aiAdviceExtraNote");
  const candidatesEl = document.getElementById("aiAdviceCandidates");
  if (!enableBtn || !bar || !stanceEl || !summaryEl || !toggleDetailBtn || !disableBtn || !detailEl || !metaEl || !extraNoteEl || !candidatesEl) {
    return;
  }

  const currentGameId = String((model && model.gameId) || "");
  if (currentGameId !== appState.lastAiAdviceGameId) {
    appState.lastAiAdviceGameId = currentGameId;
    appState.aiAdviceExpanded = false;
  }

  const copy = UiCopy.aiAssist || {};
  const busy = Boolean(appState.submitting || appState.phase === "table_loading");
  const suppressed = !model || model.phase === "ended" || Boolean(model.autoHost);

  if (suppressed) {
    appState.aiAdviceExpanded = false;
    enableBtn.classList.add("hidden");
    bar.classList.add("hidden");
    detailEl.classList.add("hidden");
    toggleDetailBtn.setAttribute("aria-expanded", "false");
    return;
  }

  if (!model.aiAssistEnabled) {
    appState.aiAdviceExpanded = false;
    bar.classList.add("hidden");
    detailEl.classList.add("hidden");
    toggleDetailBtn.setAttribute("aria-expanded", "false");
    enableBtn.textContent = copy.enableBtn || "开启 AI 辅助";
    enableBtn.disabled = busy;
    enableBtn.classList.remove("hidden");
    return;
  }

  enableBtn.classList.add("hidden");
  const advice = getActiveAiAdvice(model);
  if (!advice) {
    appState.aiAdviceExpanded = false;
    bar.classList.add("hidden");
    detailEl.classList.add("hidden");
    toggleDetailBtn.setAttribute("aria-expanded", "false");
    return;
  }

  const stanceKey = ["attack", "cautious", "defense"].includes(advice.stance) ? advice.stance : "attack";
  const stanceLabel = (copy.stanceLabels && copy.stanceLabels[stanceKey]) || stanceKey;
  stanceEl.className = `ai-advice-stance ai-advice-stance--${stanceKey}`;
  stanceEl.textContent = stanceLabel;

  const summaryText = typeof advice.summary === "string" ? advice.summary : "";
  summaryEl.textContent = summaryText;
  summaryEl.title = summaryText;

  const showReasonText = copy.showReason || "看理由";
  const hideReasonText = copy.hideReason || "收起理由";
  toggleDetailBtn.textContent = appState.aiAdviceExpanded ? `${hideReasonText} ▴` : `${showReasonText} ▾`;
  toggleDetailBtn.setAttribute("aria-expanded", appState.aiAdviceExpanded ? "true" : "false");

  disableBtn.textContent = copy.toggleOn || "辅助：开";
  disableBtn.disabled = busy;

  bar.classList.remove("hidden");
  detailEl.classList.toggle("hidden", !appState.aiAdviceExpanded);

  metaEl.textContent = "";
  const profileLabel =
    advice.profileLabel ||
    (copy.profiles && copy.profiles[advice.profileId]) ||
    (copy.profiles && copy.profiles[model.aiProfile]) ||
    advice.profileId ||
    "";
  if (profileLabel) {
    const profileChip = document.createElement("span");
    profileChip.className = "ai-advice-meta__profile";
    profileChip.textContent = profileLabel;
    metaEl.appendChild(profileChip);
  }
  const shantenText = formatAiShanten(advice.currentShanten);
  if (shantenText) {
    const shantenChip = document.createElement("span");
    shantenChip.className = "ai-advice-meta__shanten";
    shantenChip.textContent = `当前 ${shantenText}`;
    metaEl.appendChild(shantenChip);
  }
  if (advice.stanceReason) {
    const stanceReasonSpan = document.createElement("span");
    stanceReasonSpan.className = "ai-advice-meta__stance-reason";
    stanceReasonSpan.textContent = String(advice.stanceReason);
    metaEl.appendChild(stanceReasonSpan);
  }

  if (advice.extraNote) {
    extraNoteEl.textContent = String(advice.extraNote);
    extraNoteEl.classList.remove("hidden");
  } else {
    extraNoteEl.textContent = "";
    extraNoteEl.classList.add("hidden");
  }

  candidatesEl.textContent = "";
  const candidates = Array.isArray(advice.candidates) ? advice.candidates : [];
  const handLength = Array.isArray(model.selfHand) ? model.selfHand.length : 0;
  const badgeText = copy.badgeText || "荐";
  const riskLabels = copy.riskLabels || { safe: "安全", medium: "中", high: "高危" };

  candidates.forEach((candidate) => {
    if (!candidate || typeof candidate !== "object") return;
    const isDiscardSelectable =
      candidate.kind === "discard" &&
      Number.isInteger(candidate.tileIndex) &&
      candidate.tileIndex >= 0 &&
      candidate.tileIndex < handLength;

    const row = document.createElement(isDiscardSelectable ? "button" : "div");
    if (isDiscardSelectable) {
      row.type = "button";
      row.className = "ai-candidate-row ai-candidate-row--selectable";
      row.dataset.candidateTileIndex = String(candidate.tileIndex);
      const isSelected = appState.selectedTileIndex === candidate.tileIndex;
      if (isSelected) row.classList.add("ai-candidate-row--selected");
      row.setAttribute("aria-pressed", isSelected ? "true" : "false");
    } else {
      row.className = "ai-candidate-row";
    }
    if (candidate.isRecommended) {
      row.classList.add("ai-candidate-row--recommended");
    }

    const head = document.createElement("div");
    head.className = "ai-candidate-row__head";

    const titleGroup = document.createElement("span");
    titleGroup.className = "ai-candidate-row__title";
    if (candidate.isRecommended) {
      const recBadge = document.createElement("span");
      recBadge.className = "ai-candidate-badge";
      recBadge.textContent = badgeText;
      titleGroup.appendChild(recBadge);
    }
    const labelSpan = document.createElement("span");
    labelSpan.className = "ai-candidate-label";
    labelSpan.textContent = String(candidate.label || candidate.tileLabel || "");
    titleGroup.appendChild(labelSpan);

    if (isDiscardSelectable) {
      const hintSpan = document.createElement("span");
      hintSpan.className = "ai-candidate-hint";
      hintSpan.textContent = "点选抬牌";
      titleGroup.appendChild(hintSpan);
    }
    head.appendChild(titleGroup);

    const metricsGroup = document.createElement("span");
    metricsGroup.className = "ai-candidate-row__metrics";
    const candShanten = formatAiShanten(candidate.shantenAfter);
    if (candShanten) {
      const chip = document.createElement("span");
      chip.className = "ai-metric-chip";
      chip.textContent = candShanten;
      metricsGroup.appendChild(chip);
    }
    if (typeof candidate.ukeire === "number" && Number.isFinite(candidate.ukeire)) {
      const chip = document.createElement("span");
      chip.className = "ai-metric-chip";
      chip.textContent = `进张 ${candidate.ukeire}`;
      metricsGroup.appendChild(chip);
    }
    if (["safe", "medium", "high"].includes(candidate.riskLevel)) {
      const riskPill = document.createElement("span");
      riskPill.className = `ai-risk-pill ai-risk-pill--${candidate.riskLevel}`;
      riskPill.textContent = riskLabels[candidate.riskLevel] || candidate.riskLevel;
      metricsGroup.appendChild(riskPill);
    }
    if (typeof candidate.evScore === "number" && Number.isFinite(candidate.evScore)) {
      const evChip = document.createElement("span");
      evChip.className = "ai-metric-chip ai-metric-chip--ev";
      evChip.textContent = `综合 ${candidate.evScore.toFixed(2)}`;
      metricsGroup.appendChild(evChip);
    }
    head.appendChild(metricsGroup);
    row.appendChild(head);

    const tags = Array.isArray(candidate.tags) ? candidate.tags : [];
    const reasonText = typeof candidate.reason === "string" ? candidate.reason : "";
    if (tags.length > 0 || reasonText) {
      const body = document.createElement("div");
      body.className = "ai-candidate-row__body";
      tags.forEach((tag) => {
        if (!tag) return;
        const tagSpan = document.createElement("span");
        tagSpan.className = "ai-candidate-tag";
        tagSpan.textContent = String(tag);
        body.appendChild(tagSpan);
      });
      if (reasonText) {
        const reasonSpan = document.createElement("span");
        reasonSpan.className = "ai-candidate-reason";
        reasonSpan.textContent = reasonText;
        body.appendChild(reasonSpan);
      }
      row.appendChild(body);
    }

    if (isDiscardSelectable) {
      row.addEventListener("click", () => {
        if (model.autoHost || model.phase === "ended") return;
        appState.inlineError = null;
        appState.selectedTileIndex = candidate.tileIndex;
        announceForScreenReader(`已选中建议打牌 ${candidate.tileLabel || candidate.label || ""}`);
        rerender();
      });
    }

    candidatesEl.appendChild(row);
  });
}

function bindAiAssistControls() {
  const enableBtn = document.getElementById("enableAiAssistBtn");
  if (enableBtn && enableBtn.dataset.bound !== "1") {
    enableBtn.dataset.bound = "1";
    enableBtn.addEventListener("click", () => {
      toggleAiAssist(true);
    });
  }
  const disableBtn = document.getElementById("disableAiAssistBtn");
  if (disableBtn && disableBtn.dataset.bound !== "1") {
    disableBtn.dataset.bound = "1";
    disableBtn.addEventListener("click", () => {
      toggleAiAssist(false);
    });
  }
  const toggleDetailBtn = document.getElementById("toggleAiAdviceDetailBtn");
  if (toggleDetailBtn && toggleDetailBtn.dataset.bound !== "1") {
    toggleDetailBtn.dataset.bound = "1";
    toggleDetailBtn.addEventListener("click", () => {
      appState.aiAdviceExpanded = !appState.aiAdviceExpanded;
      rerender();
    });
  }
}

async function toggleAiAssist(enabled) {
  if (appState.submitting) return;
  const handler = appState.actionHandler || defaultActionHandler;
  appState.submitting = true;
  rerender();
  try {
    const result = await handler({
      actionId: "ai_assist",
      payload: { enabled: Boolean(enabled) },
      model: getCurrentViewModel(),
    });
    if (!result.ok) {
      showToast((result.error && result.error.message) || "AI 辅助切换失败", "error");
      if (result.snapshot || result.nextModel) {
        appState.tableSnapshot = result.snapshot || result.nextModel;
        syncLobbyFromCurrentTable();
      }
      return;
    }
    if (result.nextModel) {
      appState.tableSnapshot = result.nextModel;
      syncLobbyFromCurrentTable();
    }
    if (!enabled) {
      appState.aiAdviceExpanded = false;
    }
  } finally {
    appState.submitting = false;
    rerender();
  }
}

function renderActionBar(model) {
  const sortedActions = [...model.availableActions].sort((a, b) => ACTION_ORDER.indexOf(a.id) - ACTION_ORDER.indexOf(b.id));
  const actionMap = new Map(sortedActions.map((a) => [a.id, a]));
  const availableReasonList = document.getElementById("availableActionReasons");
  const actionStageSummary = document.getElementById("actionStageSummary");
  const disabledReasons = [];
  availableReasonList.innerHTML = "";

  const lockAllActions = model.phase === "ended" || appState.phase === "table_loading";
  const scope = model.phase === "response_window" ? "response" : model.phase === "player_turn" ? "turn" : "none";
  if (scope !== appState.lastActionScope) {
    appState.lastActionScope = scope;
  }

  const primaryActionId = getPhasePrimaryActionId(model, actionMap);
  const responseVisibleActionIds = scope === "response" ? getResponseVisibleActionIds(actionMap) : [];

  // GD-CONV-04/05：只显示当前可执行动作；不设「更多动作」折叠
  const shouldShowByPriority = (actionId) => {
    if (scope === "none") return false;
    if (scope === "response") {
      if (actionId === "chi" && getChiCombinations(model).length > 0) return false;
      return responseVisibleActionIds.includes(actionId);
    }
    if (scope === "turn") {
      if (actionId === "confirm" || actionId === "cancel" || actionId === "discard") return false;
      if (actionId === "hu" || actionId === "gang") {
        const action = actionMap.get(actionId);
        return Boolean(action && action.available);
      }
      return false;
    }
    return true;
  };

  renderChiCombinationChoices(model, lockAllActions);
  document.getElementById("availableActionTitle").textContent = scope === "response" ? "可响应：" : scope === "turn" ? "可操作：" : "当前动作：";
  const robKongLabel = (UiCopy.table && UiCopy.table.robKongLabel) || "抢杠胡";
  const aiAdvice = getActiveAiAdvice(model);
  const recommendedAction =
    aiAdvice && ["hu", "gang", "peng", "chi", "pass"].includes(aiAdvice.recommendedAction)
      ? aiAdvice.recommendedAction
      : null;
  const aiBadgeText = (UiCopy.aiAssist && UiCopy.aiAssist.badgeText) || "荐";
  const aiAriaSuffix = (UiCopy.aiAssist && UiCopy.aiAssist.recommendedAriaSuffix) || "，AI 推荐";
  const actionLabelFallback = { hu: "胡", pass: "过", peng: "碰", gang: "杠", chi: "吃", discard: "出牌", confirm: "确认", cancel: "取消" };
  document.querySelectorAll("[data-action-id]").forEach((btn) => {
    const actionId = btn.getAttribute("data-action-id");
    const action = actionMap.get(actionId) || { label: actionLabelFallback[actionId] || actionId, available: false, reasonText: "当前不可用" };
    let labelText = action.label && action.label !== actionId ? action.label : (actionLabelFallback[actionId] || action.label || actionId);
    // 抢杠胡：快照/引擎标 isRobbingKong 或 label 已是产品文案；UI 不自算可否抢
    if (actionId === "hu" && action.available && (model.isRobbingKong || labelText === robKongLabel)) {
      labelText = robKongLabel;
    }
    btn.textContent = labelText;
    btn.removeAttribute("aria-label");
    btn.classList.toggle("action-seal--long", labelText.length > 1);
    btn.classList.remove("action-primary", "action-main-path", "action-available", "action-disabled", "hidden-by-phase");
    btn.removeAttribute("data-primary");
    const phaseScope = (btn.getAttribute("data-phase-scope") || "").split(",");
    const hiddenByPhase = scope === "none" || !phaseScope.includes(scope) || actionId === "confirm" || actionId === "cancel";
    if (hiddenByPhase) {
      btn.classList.add("hidden-by-phase");
      btn.disabled = true;
      return;
    }

    // 能吃时吃钮改由牌组承担
    if (actionId === "chi" && getChiCombinations(model).length > 0) {
      btn.classList.add("hidden-by-phase");
      btn.disabled = true;
      return;
    }

    const shouldShow = shouldShowByPriority(actionId);
    if (!shouldShow) {
      btn.classList.add("hidden-by-phase");
      btn.disabled = true;
      return;
    }

    let disabled = lockAllActions || model.submitting || !action.available;
    let reasonText = action.reasonText;
    if (scope === "turn" && actionId === "discard" && appState.selectedTileIndex === null) {
      disabled = true;
      reasonText = "请先选择一张手牌再出牌";
    }
    btn.disabled = disabled;
    if (disabled) {
      btn.classList.add("action-disabled");
      disabledReasons.push(`${action.label}：${reasonText}`);
    } else {
      btn.classList.add("action-available");
    }
    if (actionId === primaryActionId) {
      btn.classList.add("action-main-path");
      btn.setAttribute("data-primary", "true");
      if (!disabled) btn.classList.add("action-primary");
    }
    if (scope === "response" && actionId !== primaryActionId && actionId !== "pass") {
      btn.classList.add("action-secondary-choice");
    }
    if (!disabled && recommendedAction === actionId) {
      const badge = document.createElement("span");
      badge.className = "action-ai-badge";
      badge.textContent = aiBadgeText;
      badge.setAttribute("aria-hidden", "true");
      btn.appendChild(badge);
      btn.setAttribute("aria-label", `${labelText}${aiAriaSuffix}`);
    }

    if (action.available && ["hu", "gang", "peng"].includes(actionId)) {
      const li = document.createElement("li");
      li.textContent = action.label;
      availableReasonList.appendChild(li);
    }
  });

  if (scope === "response") {
    const targetTile = model.responseContext.tile || model.latestEvent.tile || "目标牌";
    if (model.isRobbingKong) {
      actionStageSummary.textContent = `可抢杠胡（${targetTile}）。主动作【抢杠胡】；次动作【过】。`;
    } else {
      const primary = (model.availableActions || []).find((a) => a.available && a.id !== "pass");
      actionStageSummary.textContent = `${responseSourceLabel(model)}打出${targetTile}，${responseOptionsText(model)}。主动作【${primary ? primary.label : "过"}】；次动作【过】。`;
    }
  } else if (scope === "turn") {
    actionStageSummary.textContent = `出牌阶段：点已抬起的牌即可打出；换牌时先点按抬起，再点一次打出。`;
  } else {
    actionStageSummary.textContent = "当前不可操作：请等待系统推进到可行动阶段。";
  }

  const conventionNote = document.getElementById("responseConventionNote");
  if (conventionNote) {
    conventionNote.textContent =
      (UiCopy.table && UiCopy.table.responseConventionNote) ||
      "响应条按 GD-CONV 暂定排布 · 缺真机静帧 · 待人验";
    const showConventionNote = IS_ACCEPTANCE_MODE && scope === "response";
    conventionNote.classList.toggle("hidden", !showConventionNote);
  }

  const resultButton = document.getElementById("openResult");
  resultButton.classList.remove("hidden-by-phase");

  if (!availableReasonList.childElementCount) {
    const li = document.createElement("li");
    li.textContent = scope === "response" ? "无" : scope === "turn" ? "无" : "无";
    availableReasonList.appendChild(li);
  }

  const phaseHint = scope === "response" ? "响应阶段" : scope === "turn" ? "出牌阶段" : "不可操作";
  const disabledReasonText = `${phaseHint} ${disabledReasons.join("；") || "当前无禁用动作"}`;
  document.getElementById("disabledActionReason").textContent = disabledReasonText;
  document.getElementById("mobileDisabledActionReason").textContent = disabledReasonText;
  document.getElementById("actionExplainStageText").textContent = actionStageSummary.textContent;
  document.getElementById("mobileAvailableActionTitle").textContent = document.getElementById("availableActionTitle").textContent;
  const mobileList = document.getElementById("mobileAvailableActionReasons");
  mobileList.innerHTML = availableReasonList.innerHTML;
  // 响应窗让胶囊动作条自解释；出牌阶段仅在已选牌时显示，避免「等待操作」类 Web 副文案抢视线
  const actionReason = document.getElementById("actionReason");
  if (model.phase === "response_window") {
    actionReason.textContent = "";
  } else if (appState.selectedTileIndex !== null) {
    actionReason.textContent = `已选：${model.selfHand[appState.selectedTileIndex]}`;
  } else {
    actionReason.textContent = "";
  }
}

function renderTimeline(model) {
  const eventList = document.getElementById("eventTimeline");
  const scoreList = document.getElementById("scoreDeltaTimeline");
  eventList.innerHTML = "";
  scoreList.innerHTML = "";

  model.eventTimeline.slice(0, 8).forEach((entry) => {
    const li = document.createElement("li");
    li.textContent = `${entry.ts || nowTag()} ${entry.text}`;
    eventList.appendChild(li);
  });
  const sidePanelPeek = document.getElementById("sidePanelPeek");
  if (sidePanelPeek) {
    const latest = model.eventTimeline[0];
    sidePanelPeek.textContent = latest ? `最近事件：${latest.text}` : "最近事件：暂无";
  }

  model.scoreDeltaTimeline.forEach((entry) => {
    const li = document.createElement("li");
    const deltaEl = document.createElement("span");
    deltaEl.className = entry.trend === "down" ? "score-down" : "score-up";
    deltaEl.textContent = entry.delta;
    li.append(`${entry.text} `, deltaEl);
    scoreList.appendChild(li);
  });

  const bridge = model.scoreDeltaTimeline[0];
  document.getElementById("scoreBridge").textContent = bridge ? `本手变化：${bridge.text}（${bridge.delta}） -> 结算见弹窗` : "本手过程变化暂无";
}

function renderDiagnostics(model) {
  document.getElementById("diagnosticsOutput").textContent = JSON.stringify(
    {
      roundId: model.gameId,
      phase: model.phase,
      currentPlayer: model.currentPlayerId,
      wallCount: model.wallCount,
      latestEvent: model.latestEvent,
      globalError: model.globalError,
      inlineError: appState.inlineError,
      submitting: model.submitting,
      recoverable: model.recoverable,
      retryAction: model.retryAction,
      diagnosticContext: model.diagnosticContext,
    },
    null,
    2
  );
}

/** 结算完成后写入会话累计（同 gameId 只写一次；abort 不计） */
function applySessionFromResult(model) {
  const summary = model && model.resultSummary;
  if (!summary) return;
  const gameId = model.gameId || "unknown";
  if (appState.sessionAppliedGameId === gameId) return;
  const rows = Array.isArray(summary.rows) ? summary.rows : [];
  const selfSeat =
    (model.seats || []).find((s) => s.id === model.selfSeatId) ||
    (model.seats || [])[0];
  const seatName = selfSeat && selfSeat.name;
  const selfName =
    (seatName && rows.some((r) => r.player === seatName) && seatName) ||
    (rows[0] && rows[0].player) ||
    "玩家1";
  const prevGames = appState.sessionScore.gamesPlayed;
  appState.sessionScore = applyResultToSessionScore(appState.sessionScore, summary, {
    selfPlayerName: selfName,
  });
  if (summary.type !== "abort" && appState.sessionScore.gamesPlayed > prevGames) {
    appState.sessionAppliedGameId = gameId;
    appState.lobby.recentGames = pushRecentGame(
      appState.lobby.recentGames,
      buildRecentGameEntry(model, appState.sessionScore.gamesPlayed, selfName)
    );
  }
}

function renderResult(model) {
  const summary = model.resultSummary;
  if (!summary) return;

  applySessionFromResult(model);

  document.getElementById("resultTitle").textContent = "分数变化与角色";
  document.getElementById("resultReason").textContent = summary.reason || "";

  const hero = document.getElementById("resultHero");
  const badge = document.getElementById("resultTypeBadge");
  const headline = document.getElementById("resultHeadline");
  const heroScore = document.getElementById("resultHeroScore");
  const subline = document.getElementById("resultSubline");
  const modeBadge = document.getElementById("resultModeBadge");
  const modeLine = document.getElementById("resultModeLine");
  const gameIndex = document.getElementById("resultGameIndex");
  const tilesEl = document.getElementById("resultWinningTiles");
  const statusEl = document.getElementById("resultStatusBar");
  const fanList = document.getElementById("resultFanList");
  const cardsEl = document.getElementById("resultScoreCards");
  const sessionGames = document.getElementById("resultSessionGames");
  const sessionTotals = document.getElementById("resultSessionTotals");
  const diag = document.getElementById("resultDiag");

  const ghostOn = model.enableGhost === true;
  if (modeBadge) {
    modeBadge.textContent = ghostOn ? UiCopy.result.modeGhost : UiCopy.result.modePlain;
  }
  if (modeLine) {
    modeLine.textContent = ghostOn ? UiCopy.result.modeLineGhost : UiCopy.result.modeLinePlain;
  }
  if (gameIndex) {
    const n = Math.max(1, Number(appState.sessionScore.gamesPlayed) || 1);
    gameIndex.textContent = `第 ${n} 局`;
  }

  hero.classList.remove("is-tsumo", "is-ron", "is-draw", "is-abort");
  const isRob =
    summary.isRobbingKong === true ||
    /抢杠/.test(String(summary.reason || "")) ||
    /抢杠/.test(String(summary.title || ""));
  const typeClass =
    summary.type === "ron"
      ? "is-ron"
      : summary.type === "draw"
        ? "is-draw"
        : summary.type === "abort"
          ? "is-abort"
          : "is-tsumo";
  hero.classList.add(typeClass);

  const winnerRow = summary.rows.find((row) => row.role === "胡牌者") || summary.rows[0];
  const payerRows = summary.rows.filter((row) => String(row.delta).startsWith("-"));
  const payers = payerRows.map((row) => row.player).join("、");
  const discarderRow = summary.rows.find((row) => row.role === "点炮方");
  const humanPlayer = Array.isArray(model?.players)
    ? model.players.find((p) => p.isHuman)
    : null;
  const winnerName = (winnerRow && winnerRow.player) || "";
  const isHumanWinner = Boolean(
    winnerRow &&
      (humanPlayer ? winnerName === humanPlayer.name : /玩家/.test(winnerName))
  );

  if (summary.type === "ron") {
    badge.textContent = isRob ? "抢杠胡" : "点炮胡";
    headline.textContent = isRob
      ? isHumanWinner
        ? "你抢杠胡了"
        : `${winnerName || "对手"} 抢杠胡了`
      : isHumanWinner
        ? "你胡牌了"
        : `${winnerName || "对手"} 胡牌了`;
  } else if (summary.type === "draw") {
    badge.textContent = "流局";
    headline.textContent = "流局";
  } else if (summary.type === "abort") {
    badge.textContent = "异常终止";
    headline.textContent = "本局中止";
  } else {
    badge.textContent = "自摸";
    headline.textContent = isHumanWinner
      ? "你自摸了"
      : `${winnerName || "对手"} 自摸了`;
  }
  if (heroScore) {
    heroScore.textContent =
      summary.type === "draw" || summary.type === "abort"
        ? "0"
        : String((winnerRow && winnerRow.delta) || "0");
  }

  if (summary.type === "draw") {
    subline.textContent = summary.reason || "无人胡牌";
  } else if (summary.type === "abort") {
    subline.textContent = "本局不计分";
  } else if (summary.type === "ron") {
    subline.textContent = isRob
      ? `赢家：${winnerRow.player} · 补杠被抢`
      : `赢家：${winnerRow.player} · 放炮：${discarderRow?.player || "未知"}`;
  } else {
    subline.textContent = `赢家：${winnerRow.player} · 三家共同支付：${payers || "无"}`;
  }

  // 中间区：胡牌牌面 vs 非胡状态条（禁止流局/异常假牌）
  const tiles = Array.isArray(summary.winningTiles) ? summary.winningTiles : [];
  const showTiles = (summary.type === "ron" || summary.type === "tsumo") && tiles.length > 0;
  tilesEl.innerHTML = "";
  statusEl.textContent = "";
  if (showTiles) {
    tilesEl.hidden = false;
    statusEl.hidden = true;
    const winTile = summary.winningTile || null;
    tiles.forEach((label) => {
      const cell = document.createElement("div");
      cell.className = "result-win-tile";
      if (winTile && label === winTile) cell.classList.add("is-winning-tile");
      applyTileVisual(cell, label, { assetClassName: "tile-asset" });
      tilesEl.appendChild(cell);
    });
  } else {
    tilesEl.hidden = true;
    statusEl.hidden = false;
    if (summary.type === "draw") {
      statusEl.textContent = "无人胡牌 · 按流局规则结算";
    } else if (summary.type === "abort") {
      statusEl.textContent = "同步失败 · 建议再来一局或回大厅";
    } else {
      statusEl.textContent = summary.reason || "";
    }
  }

  // 番型（无买马）
  if (fanList) {
    fanList.innerHTML = "";
    const fans = Array.isArray(summary.fanLines) ? summary.fanLines : [];
    fanList.classList.toggle("is-empty", fans.length === 0);
    fans.forEach((fan) => {
      const li = document.createElement("li");
      const nameEl = document.createElement("span");
      nameEl.textContent = String(fan.name || "");
      const mulEl = document.createElement("span");
      mulEl.className = "result-fan-mul";
      mulEl.textContent = String(fan.mul || "");
      li.appendChild(nameEl);
      li.appendChild(mulEl);
      fanList.appendChild(li);
    });
  }

  // 2×2 分卡
  cardsEl.innerHTML = "";
  summary.rows.forEach((row) => {
    const card = document.createElement("article");
    card.className = "result-score-card";
    const isWinner = row.role === "胡牌者";
    const isDiscarder = row.role === "点炮方";
    const isAbort = summary.type === "abort" || row.role === "中止";
    if (isWinner) card.classList.add("is-winner");
    if (isDiscarder) card.classList.add("is-discarder");
    if (isAbort) card.classList.add("is-abort");
    const delta = String(row.delta || "0");
    const deltaClass = delta.startsWith("-") ? "is-neg" : delta.startsWith("+") ? "is-pos" : "is-zero";
    const deltaEl = document.createElement("p");
    deltaEl.className = `result-score-delta ${deltaClass}`;
    deltaEl.textContent = delta;
    const nameEl = document.createElement("p");
    nameEl.className = "result-score-name";
    nameEl.textContent = String(row.player ?? "");
    const metaEl = document.createElement("p");
    metaEl.className = "result-score-meta";
    metaEl.textContent = `${row.role ?? ""} · 总分 ${row.total ?? ""}`;
    card.append(deltaEl, nameEl, metaEl);
    cardsEl.appendChild(card);
  });

  if (sessionGames) sessionGames.textContent = String(appState.sessionScore.gamesPlayed || 0);
  if (sessionTotals) sessionTotals.textContent = formatSessionResultLine(appState.sessionScore);

  // sr-only 表：信息完整，不抢戏
  const tbody = document.getElementById("resultTableBody");
  tbody.innerHTML = "";
  summary.rows.forEach((row) => {
    const tr = document.createElement("tr");
    [row.player, row.delta, row.total, row.role, row.reason].forEach((val) => {
      const td = document.createElement("td");
      td.textContent = String(val ?? "");
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });

  // 长诊断不进主区：保持 hidden；短句已在 statusBar
  diag.classList.add("hidden");
  diag.textContent = "";
}

function replayViewFromRecent(g) {
  return {
    timeline: g.timeline,
    seats: g.seats,
    selfSeatId: g.selfSeatId,
    title: `复盘 · 第 ${g.gameIndex} 局`,
    meta: `${g.enableGhost ? UiCopy.result.modeGhost : UiCopy.result.modePlain} · ${g.outcomeText} ${formatSessionScoreDisplay(g.selfDelta)}`,
    index: 0,
  };
}

const REPLAY_SEAL = { start: "开", first_response: "应", hu: "胡", draw: "荒" };

function replayViewFromModel(model) {
  return {
    timeline: (model.replay && model.replay.timeline) || [],
    seats: (model.seats || []).map((s) => ({ id: s.id, name: s.name })),
    selfSeatId: model.selfSeatId || "south",
    title: UiCopy.replay.titleCurrent,
    meta: model.enableGhost ? UiCopy.result.modeLineGhost : UiCopy.result.modeLinePlain,
    index: 0,
  };
}

function openReplayView(view, opener) {
  appState.replayView = view;
  appState.lastFocusedElement = opener || document.activeElement;
  document.getElementById("replayModal").classList.remove("hidden");
  renderReplay();
  document.querySelector("#replayModal .modal-content").focus();
}

function stepReplay(delta) {
  const view = appState.replayView;
  if (!view || !view.timeline.length) return;
  const active = document.activeElement;
  const list = document.getElementById("replayTimeline");
  const prevBtn = document.getElementById("replayPrev");
  const nextBtn = document.getElementById("replayNext");
  const wasInTimeline = Boolean(list && active && list.contains(active));
  const wasOnStepper = active === prevBtn || active === nextBtn;
  view.index = Math.min(view.timeline.length - 1, Math.max(0, view.index + delta));
  renderReplay();
  if (wasInTimeline || (wasOnStepper && active.disabled)) {
    const cur = list && list.querySelector('[aria-current="step"]');
    if (cur) cur.focus();
  }
}

function replayTile(label) {
  const el = document.createElement("span");
  if (label === "BACK") {
    el.className = "tile replay-tile tile-back";
    el.setAttribute("aria-label", "暗杠牌背");
    return el;
  }
  el.className = "tile replay-tile";
  applyTileVisual(el, label);
  return el;
}

const SEAT_FALLBACK_NAME = { east: "东家", south: "南家", west: "西家", north: "北家" };

function renderReplayBoard(entry, view, boardEl, handEl) {
  const board = entry.board;
  if (!board) {
    boardEl.textContent = UiCopy.replay.noBoard;
    return;
  }
  ["south", "west", "north", "east"].forEach((visualId) => {
    const seatId = seatIdAtVisual(visualId, view.selfSeatId);
    const seat = (view.seats || []).find((s) => s.id === seatId) || {
      name: SEAT_FALLBACK_NAME[seatId] || seatId,
    };
    const summary = (entry.seatSummary || {})[seatId] || {};
    const seatEl = document.createElement("div");
    seatEl.className = "replay-seat";
    seatEl.dataset.pos = visualId;
    if (summary.latestAction && summary.latestAction !== "等待") seatEl.classList.add("is-actor");
    const line = document.createElement("div");
    line.className = "replay-seat-line";
    line.textContent = formatReplaySeatLine(summary, seat.name);
    const melds = document.createElement("div");
    melds.className = "replay-melds";
    ((board.meldGroups || {})[seatId] || []).forEach((group) => {
      const g = document.createElement("span");
      g.className = "replay-meld";
      group.forEach((t) => g.appendChild(replayTile(t)));
      melds.appendChild(g);
    });
    const river = document.createElement("div");
    river.className = "replay-river";
    river.setAttribute("aria-label", `${seat.name} 弃牌`);
    ((board.discardRiver || {})[seatId] || []).forEach((t) => river.appendChild(replayTile(t)));
    seatEl.append(line, melds, river);
    boardEl.appendChild(seatEl);
  });
  const center = document.createElement("div");
  center.className = "replay-center";
  center.textContent = `牌山剩 ${board.wallCount} 张`;
  boardEl.appendChild(center);
  (board.selfHand || []).forEach((t) => handEl.appendChild(replayTile(t)));
}

function renderReplay() {
  const view = appState.replayView;
  if (!view) return;
  const list = document.getElementById("replayTimeline");
  const boardEl = document.getElementById("replayBoard");
  const handEl = document.getElementById("replaySelfHand");
  const hintEl = document.getElementById("replayHint");
  const timeline = view.timeline || [];
  const total = timeline.length;
  document.getElementById("replayTitle").textContent = view.title;
  document.getElementById("replayMeta").textContent = view.meta;
  document.getElementById("replayPrev").disabled = view.index <= 0;
  document.getElementById("replayNext").disabled = view.index >= total - 1;
  if (hintEl) hintEl.classList.toggle("hidden", !total);
  list.innerHTML = "";
  boardEl.innerHTML = "";
  handEl.innerHTML = "";
  if (!total) {
    document.getElementById("replayProgress").textContent = UiCopy.replay.empty;
    return;
  }
  document.getElementById("replayProgress").textContent = `第 ${view.index + 1} / ${total} 步`;
  timeline.forEach((entry, i) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "replay-step";
    if (i === view.index) btn.setAttribute("aria-current", "step");
    const no = document.createElement("span");
    no.className = "replay-no";
    no.textContent = String(i + 1);
    const text = document.createElement("span");
    text.textContent = entry.text;
    const when = document.createElement("span");
    when.className = "replay-when";
    when.textContent = entry.ts;
    text.appendChild(when);
    btn.append(no, text);
    const seal = REPLAY_SEAL[entry.marker];
    if (seal) {
      const s = document.createElement("span");
      s.className = "replay-seal";
      s.setAttribute("aria-label", "关键节点");
      s.textContent = seal;
      btn.appendChild(s);
    }
    btn.addEventListener("click", () => {
      view.index = i;
      renderReplay();
      list.querySelector('[aria-current="step"]').focus();
    });
    li.appendChild(btn);
    list.appendChild(li);
  });
  const current = list.querySelector('[aria-current="step"]');
  if (current && current.scrollIntoView) current.scrollIntoView({ block: "nearest" });
  renderReplayBoard(timeline[view.index], view, boardEl, handEl);
}

function renderResponseBeam(model) {
  // R2：禁止大斜向箭头/光柱教学层；链路改由目标牌光效 + 中心盘右缘脉冲表达
  const beam = document.getElementById("responseBeam");
  if (beam) beam.classList.add("hidden");
}

function renderResponseCallout(model) {
  // R2：禁止「右家打出」气泡/说明条
  const callout = document.getElementById("responseCallout");
  if (callout) callout.classList.add("hidden");
}

function rerender() {
  renderRoute();
  renderLobby();
  if (appState.route !== "table") return;
  const model = getCurrentViewModel();
  primeDrawnSelection(model);
  const tablePage = document.getElementById("tablePage");
  tablePage.classList.toggle("is-response-window", model.phase === "response_window");
  setGlobalSyncError(model.globalError);
  setInlineError(appState.inlineError);
  renderStatus(model);
  renderFeedback(model);
  renderSeats(model);
  renderRiver(model);
  renderHand(model);
  renderAiAdvice(model);
  renderTingBar(model);
  renderDiscardTingTip(model);
  renderActionBar(model);
  renderTimeline(model);
  renderDiagnostics(model);
  renderResult(model);
  renderResponseBeam(model);
  renderResponseCallout(model);
  const secondary = document.getElementById("secondaryContext");
  secondary.classList.toggle("hidden", !appState.contextExpanded);
  document.getElementById("toggleContextBtn").textContent = appState.contextExpanded ? "收起局势细节" : "展开局势细节";
  const diagnosticsContent = document.getElementById("diagnosticsContent");
  diagnosticsContent.classList.toggle("hidden", !appState.diagnosticsExpanded);
  document.getElementById("toggleDiagnosticsBtn").textContent = appState.diagnosticsExpanded ? "收起诊断内容" : "展开诊断内容";
  document.getElementById("eventsPanelBody").classList.toggle("hidden", appState.sideTab !== "events");
  document.getElementById("scoresPanelBody").classList.toggle("hidden", appState.sideTab !== "scores");
  document.getElementById("tabEvents").classList.toggle("is-active", appState.sideTab === "events");
  document.getElementById("tabScores").classList.toggle("is-active", appState.sideTab === "scores");
  const sidePanel = document.getElementById("sidePanel");
  sidePanel.classList.toggle("side-panel--collapsed", !appState.sidePanelExpanded);
  document.getElementById("sidePanelBody").classList.toggle("hidden", !appState.sidePanelExpanded);
  document.getElementById("sidePanelPeek").classList.toggle("hidden", appState.sidePanelExpanded);
  document.getElementById("toggleSidePanelBtn").textContent = appState.sidePanelExpanded ? "收起" : "展开";
  document.getElementById("disabledReasonPanel").classList.toggle("hidden", !appState.disabledReasonExpanded);
  document.getElementById("toggleDisabledReasonBtn").textContent = appState.disabledReasonExpanded ? "收起不可用说明" : "为什么不能做？";
  document.getElementById("actionExplainDrawer").classList.toggle("hidden", !appState.actionExplainDrawerOpen);
  document.getElementById("openActionExplainDrawerBtn").classList.toggle("hidden", window.innerWidth > 820);
  if (appState.lastPhaseForA11y !== model.phase) {
    appState.lastPhaseForA11y = model.phase;
    announceForScreenReader(`轮次状态更新：${model.phase}`);
  }
  if (appState.suppressOverlayAutofocus) {
    appState.suppressOverlayAutofocus = false;
  } else {
    if (!document.getElementById("resultModal").classList.contains("hidden")) {
      document.querySelector("#resultModal .modal-content").focus();
    }
    if (!document.getElementById("replayModal").classList.contains("hidden")) {
      document.querySelector("#replayModal .modal-content").focus();
    }
    if (!document.getElementById("actionExplainDrawer").classList.contains("hidden")) {
      document.querySelector("#actionExplainDrawer .action-explain-sheet").focus();
    }
  }
  if (appState.pendingFocusTargetId) {
    const node = document.getElementById(appState.pendingFocusTargetId);
    if (node) node.focus();
    appState.pendingFocusTargetId = null;
  }
}

function withTableUpdate(nextSnapshotPartial) {
  appState.tableSnapshot = { ...appState.tableSnapshot, ...nextSnapshotPartial };
  rerender();
}

function makeRecoverableError(message) {
  return {
    recoverable: true,
    retryAction: "retry_last_action",
    message,
    diagnosticContext: { at: nowTag(), lastAction: appState.selectedActionId },
  };
}

async function defaultGameCreationHandler({ lobby } = {}) {
  await new Promise((resolve) => setTimeout(resolve, 700));
  const base = createDefaultTableSnapshot();
  const enableGhost = !!(lobby && lobby.enableGhost);
  const aiProfile =
    lobby && VALID_AI_PROFILES.includes(lobby.aiProfile) ? lobby.aiProfile : "p1_enhanced";
  const aiAssistEnabled = Boolean(lobby && lobby.enableAiAssist);
  const noTimeout = Boolean(lobby && lobby.noTimeout);
  return {
    ok: true,
    tableSnapshot: {
      ...base,
      gameId: `demo-round-${Date.now()}`,
      enableGhost,
      ghostTileLabel: enableGhost ? base.ghostTileLabel || "发" : null,
      ghostIndicatorLabel: enableGhost ? base.ghostIndicatorLabel || "中" : null,
      isRobbingKong: false,
      aiProfile,
      aiAssistEnabled,
      aiAdvice: null,
      responseContext: noTimeout
        ? { ...(base.responseContext || {}), remainingMs: null }
        : base.responseContext,
      phase: "player_turn",
      turnHint: "轮到你出牌",
      availableActions: (base.availableActions || []).map((action) => {
        if (["discard", "confirm", "cancel"].includes(action.id)) {
          return { ...action, available: true };
        }
        if (["hu", "gang", "peng", "pass"].includes(action.id)) {
          return { ...action, available: false };
        }
        return action;
      }),
      eventTimeline: [{ id: "g0", ts: nowTag(), text: "对局创建成功，进入牌桌", marker: "start", seatSummary: { south: { score: 100 } } }],
      replay: {
        timeline: [
          { id: "r0", ts: nowTag(), text: "开局发牌", marker: "start", seatSummary: { south: { score: 100, handCount: 14 }, north: { score: 100 }, west: { score: 100 }, east: { score: 100 } } },
        ],
      },
    },
  };
}

async function defaultActionHandler({ actionId, payload, model }) {
  await new Promise((resolve) => setTimeout(resolve, 420));
  const next = structuredClone(model);
  const ts = nowTag();

  const addEvent = (text, marker, scoreDelta, seatSummary) => {
    const selfId = next.selfSeatId || "south";
    const fullSummary = Object.fromEntries(
      (next.seats || []).map((s) => {
        const extra = (seatSummary && seatSummary[s.id]) || null;
        return [
          s.id,
          {
            ...(extra || {}),
            score: extra && extra.score !== undefined ? extra.score : (s.score || 0),
            handCount: s.id === selfId ? (next.selfHand || []).length : (s.handCount || 0),
            latestAction: extra ? (extra.latestAction || text) : "等待",
          },
        ];
      })
    );
    next.eventTimeline.unshift({ id: `e-${Date.now()}`, ts, text, marker, scoreDelta, seatSummary: fullSummary });
    next.replay.timeline.push({
      id: `r-${Date.now()}`,
      ts,
      text,
      marker,
      seatSummary: fullSummary,
      board: {
        wallCount: next.wallCount,
        discardRiver: structuredClone(next.discardRiver),
        meldGroups: Object.fromEntries((next.seats || []).map((s) => [s.id, structuredClone(s.meldGroups || [])])),
        selfHand: next.selfHand.slice(),
      },
    });
  };

  if (actionId === "auto_host") {
    next.autoHost = Boolean(payload && payload.enabled);
    return { ok: true, nextModel: next };
  }

  if (actionId === "ai_assist") {
    next.aiAssistEnabled = Boolean(payload && payload.enabled);
    if (!next.aiAssistEnabled) next.aiAdvice = null;
    return { ok: true, nextModel: next };
  }

  if (actionId === "cancel") {
    addEvent("你 取消当前选择", "", "", { south: { selected: false } });
    next.phase = "player_turn";
    return { ok: true, nextModel: next };
  }

  if (actionId === "confirm") {
    addEvent("你 确认本次动作", "", "", { south: { confirmed: true } });
    return { ok: true, nextModel: next };
  }

  if (actionId === "pass") {
    addEvent("你 选择过，放弃本次响应", "first_response", "", { south: { action: "pass" } });
    next.phase = "waiting_ai";
    next.turnHint = "等待 AI 出牌";
    next.availableActions = next.availableActions.map((a) => ({ ...a, available: false }));
    return { ok: true, nextModel: next };
  }

  if (actionId === "peng") {
    addEvent("你 碰了 AI-北 的 三万", "first_response", "+1", { south: { action: "peng", score: 113 } });
    next.scoreDeltaTimeline.unshift({ text: "你 碰牌得势", delta: "+1", trend: "up" });
    next.phase = "waiting_ai";
    next.turnHint = "你已碰，等待 AI-西";
    return { ok: true, nextModel: next };
  }

  if (actionId === "discard") {
    if (appState.selectedTileIndex === null) {
      return { ok: false, error: makeRecoverableError("请先选择一张手牌再出牌") };
    }
    const tile = next.selfHand[appState.selectedTileIndex];
    next.selfHand.splice(appState.selectedTileIndex, 1);
    next.discardRiver.south = [...next.discardRiver.south, tile];
    addEvent(`你 打出 ${tile}`, "", "", { south: { action: "discard", tile } });
    next.phase = "waiting_ai";
    next.turnHint = "出牌完成，等待 AI";
    return { ok: true, nextModel: next };
  }

  if (actionId === "gang") {
    addEvent("你 杠牌成功，摸补牌", "", "+4", { south: { action: "gang", score: 116 } });
    next.scoreDeltaTimeline.unshift({ text: "你 杠牌加分", delta: "+4", trend: "up" });
    next.phase = "player_turn";
    next.turnHint = "杠后继续出牌";
    return { ok: true, nextModel: next };
  }

  if (actionId === "hu") {
    addEvent("你 自摸胡牌", "hu", "+24", { south: { action: "hu", score: 124 } });
    next.phase = "ended";
    next.resultSummary = createResultSummary("tsumo");
    return { ok: true, nextModel: next, openResult: true };
  }

  return { ok: false, error: makeRecoverableError(`未支持动作：${actionId}`) };
}

async function createGame() {
  appState.phase = "creating_game";
  appState.clearConfirmOpen = false;
  appState.inlineError = null;
  appState.lastLobbyError = null;
  rerender();
  const handler = appState.gameCreationHandler || defaultGameCreationHandler;

  try {
    // 先在大厅等 API 结果，避免未就绪时渲染默认演示快照导致误操作
    // 再来一局：沿用 lobby.enableGhost（同模式）；会话累计不在此清零（F-23/F-26）
    const result = await handler({ lobby: appState.lobby, sessionScore: appState.sessionScore });
    if (!result.ok) throw new Error(result.message || "创建失败");

    appState.route = "table";
    appState.tableSnapshot = result.tableSnapshot;
    appState.phase = "table";
    appState.sessionAppliedGameId = null;
    appState.selectedTileIndex = null;
    appState.inlineError = null;
    appState.lastLobbyError = null;
    rerender();
  } catch (err) {
    appState.phase = "lobby_error";
    appState.route = "lobby";
    const reason = String(err && err.message ? err.message : err);
    appState.lastLobbyError = UiCopy.formatLoadError(UiCopy.lobby.createFailedWhat, reason);
    rerender();
  }
}

async function submitAction(actionId, chiCombinationIndex, options) {
  if (appState.phase === "table_loading" || appState.tableSnapshot.phase === "ended") {
    appState.inlineError = makeRecoverableError("本局已结束或仍在加载，当前不可提交动作");
    showToast("当前不可操作", "error");
    rerender();
    return;
  }
  if (actionId === "discard" && !(options && options.confirmedGhostDiscard)) {
    const currentModel = getCurrentViewModel();
    const selectedIndex = appState.selectedTileIndex;
    const selectedTile = selectedIndex === null ? null : currentModel.selfHand[selectedIndex];
    if (selectedTile && isGhostHandTile(selectedTile, currentModel)) {
      openGhostDiscardConfirm(selectedIndex, selectedTile);
      return;
    }
  }
  if (actionId === "chi" && !Number.isInteger(chiCombinationIndex)) {
    const currentModel = getCurrentViewModel();
    const combos = getChiCombinations(currentModel);
    if (combos.length === 1) {
      chiCombinationIndex = 0;
    } else if (combos.length > 1) {
      announceForScreenReader("先选一组牌");
      return;
    }
  }
  appState.selectedActionId = actionId;
  appState.submitting = true;
  appState.inlineError = null;
  rerender();

  const handler = appState.actionHandler || defaultActionHandler;
  try {
    const model = getCurrentViewModel();
    const payload = {
      selectedTileIndex: appState.selectedTileIndex,
      selectedTile: appState.selectedTileIndex === null ? null : model.selfHand[appState.selectedTileIndex],
    };
    if (Number.isInteger(chiCombinationIndex)) payload.chiCombinationIndex = chiCombinationIndex;
    const result = await handler({ actionId, payload, model });

    if (!result.ok) {
      appState.inlineError = result.error || makeRecoverableError("操作失败");
      // 被服务端拒绝时采纳服务端最新快照恢复界面，避免停留在旧态冻结
      const serverSnapshot =
        result.snapshot ||
        result.nextModel ||
        (result.error &&
          result.error.diagnosticContext &&
          result.error.diagnosticContext.snapshot);
      if (serverSnapshot) {
        appState.tableSnapshot = serverSnapshot;
        appState.selectedTileIndex = null;
      }
      withTableUpdate({ diagnostics: { ...appState.tableSnapshot.diagnostics, lastError: appState.inlineError } });
      showToast(appState.inlineError.message, "error");
      return;
    }

    appState.inlineError = null;
    appState.selectedTileIndex = null;
    appState.tableSnapshot = result.nextModel;
    showToast("操作成功", "normal");

    if (result.openResult) {
      document.getElementById("resultModal").classList.remove("hidden");
    }
  } catch (err) {
    appState.inlineError = makeRecoverableError("状态同步失败，请重试");
    withTableUpdate({
      globalError: {
        recoverable: true,
        retryAction: "sync",
        message: "状态同步失败，请重试同步",
        diagnosticContext: { detail: String(err && err.message ? err.message : err) },
      },
      diagnostics: { ...appState.tableSnapshot.diagnostics, syncError: String(err && err.message ? err.message : err) },
    });
    showToast("状态同步失败", "error");
  } finally {
    appState.submitting = false;
    rerender();
  }
}

function bindEvents() {
  bindAutoHostBtn();
  bindAiAssistControls();
  document.getElementById("startGameBtn").addEventListener("click", createGame);
  const lobbyErrorRetry = document.getElementById("lobbyErrorRetry");
  if (lobbyErrorRetry) {
    lobbyErrorRetry.addEventListener("click", createGame);
  }
  const modeGhost = document.getElementById("modeGhost");
  const modePlain = document.getElementById("modePlain");
  if (modeGhost) {
    modeGhost.addEventListener("click", () => selectLobbyMode(true));
  }
  if (modePlain) {
    modePlain.addEventListener("click", () => selectLobbyMode(false));
  }
  document.querySelectorAll("#aiProfileGroup [data-ai-profile]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectLobbyAiProfile(btn.getAttribute("data-ai-profile"));
    });
  });
  const lobbyAiAssistToggle = document.getElementById("lobbyAiAssistToggle");
  if (lobbyAiAssistToggle) {
    lobbyAiAssistToggle.addEventListener("change", () => {
      appState.lobby.enableAiAssist = lobbyAiAssistToggle.checked;
      if (appState.phase === "lobby_error") {
        appState.phase = "lobby_idle";
        appState.lastLobbyError = null;
      }
      rerender();
    });
  }
  const lobbyNoTimeoutToggle = document.getElementById("lobbyNoTimeoutToggle");
  if (lobbyNoTimeoutToggle) {
    lobbyNoTimeoutToggle.addEventListener("change", () => {
      appState.lobby.noTimeout = lobbyNoTimeoutToggle.checked;
      if (appState.phase === "lobby_error") {
        appState.phase = "lobby_idle";
        appState.lastLobbyError = null;
      }
      rerender();
    });
  }
  const clearSessionBtn = document.getElementById("clearSessionBtn");
  clearSessionBtn.addEventListener("click", () => {
    appState.clearConfirmOpen = true;
    rerender();
    document.getElementById("clearSessionNo").focus();
  });
  document.getElementById("clearSessionNo").addEventListener("click", () => {
    appState.clearConfirmOpen = false;
    rerender();
    clearSessionBtn.focus();
  });
  document.getElementById("clearSessionYes").addEventListener("click", () => {
    appState.sessionScore = createDefaultSessionScore();
    appState.lobby.recentGames = [];
    appState.clearConfirmOpen = false;
    rerender();
    document.getElementById("startGameBtn").focus();
    showToast(UiCopy.lobby.clearDone, "normal");
  });
  const lobbyDiagDetails = document.getElementById("lobbyDiagDetails");
  if (lobbyDiagDetails) {
    lobbyDiagDetails.addEventListener("toggle", () => {
      appState.lobbyDiagnosticsExpanded = lobbyDiagDetails.open;
      if (!lobbyDiagDetails.open) {
        document.getElementById("lobbyDiagOutput").classList.add("hidden");
      }
      rerender();
    });
  }
  document.getElementById("lobbyDiagBtn").addEventListener("click", () => {
    appState.lobbyDiagnosticsExpanded = true;
    const out = document.getElementById("lobbyDiagOutput");
    out.classList.remove("hidden");
    out.textContent = JSON.stringify(
      { lobby: appState.lobby, sessionScore: appState.sessionScore, phase: appState.phase },
      null,
      2
    );
    if (lobbyDiagDetails) lobbyDiagDetails.open = true;
    rerender();
  });

  document.querySelectorAll("[data-action-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      submitAction(btn.getAttribute("data-action-id"));
    });
  });

  document.getElementById("openSnapshot").addEventListener("click", () => {
    appState.diagnosticsExpanded = true;
    document.getElementById("diagnosticsOutput").textContent = JSON.stringify(getCurrentViewModel(), null, 2);
    rerender();
  });
  document.getElementById("toggleContextBtn").addEventListener("click", () => {
    appState.contextExpanded = !appState.contextExpanded;
    rerender();
  });
  document.getElementById("toggleDiagnosticsBtn").addEventListener("click", () => {
    appState.diagnosticsExpanded = !appState.diagnosticsExpanded;
    rerender();
  });
  document.getElementById("tabEvents").addEventListener("click", () => {
    appState.sideTab = "events";
    rerender();
  });
  document.getElementById("tabScores").addEventListener("click", () => {
    appState.sideTab = "scores";
    rerender();
  });
  document.getElementById("toggleSidePanelBtn").addEventListener("click", () => {
    appState.sidePanelExpanded = !appState.sidePanelExpanded;
    rerender();
  });
  document.getElementById("toggleDisabledReasonBtn").addEventListener("click", () => {
    appState.disabledReasonExpanded = !appState.disabledReasonExpanded;
    rerender();
  });
  document.getElementById("openActionExplainDrawerBtn").addEventListener("click", () => {
    appState.lastFocusedElement = document.activeElement;
    appState.actionExplainDrawerOpen = true;
    rerender();
  });
  document.getElementById("closeActionExplainDrawerBtn").addEventListener("click", () => {
    closeOverlay("actionExplainDrawer", "openActionExplainDrawerBtn");
    rerender();
  });
  document.getElementById("actionExplainDrawer").addEventListener("click", (event) => {
    if (event.target.id !== "actionExplainDrawer") return;
    appState.actionExplainDrawerOpen = false;
    rerender();
  });

  document.getElementById("copyLogs").addEventListener("click", async () => {
    const text = getCurrentViewModel().eventTimeline.map((e) => `${e.ts || ""} ${e.text}`).join("\n");
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      }
      showToast("日志已复制", "normal");
      document.getElementById("diagnosticsOutput").textContent = text;
    } catch (_err) {
      document.getElementById("diagnosticsOutput").textContent = text;
      showToast("复制失败，请手动复制", "error");
    }
  });

  document.getElementById("globalRetryBtn").addEventListener("click", async () => {
    const bridge = window.__majiangApiBridgeInstalled && window.majiangApiBridge;
    if (!bridge || typeof bridge.fetchSnapshot !== "function") {
      withTableUpdate({ globalError: null });
      showToast("已重试同步", "normal");
      return;
    }
    let result;
    try {
      result = await bridge.fetchSnapshot();
    } catch (err) {
      result = { ok: false, error: makeRecoverableError(String(err && err.message ? err.message : err)) };
    }
    if (!result.ok) {
      showToast(`同步仍失败：${(result.error && result.error.message) || "请稍后重试"}`, "error");
      return;
    }
    appState.tableSnapshot = result.snapshot;
    appState.selectedTileIndex = null;
    appState.inlineError = null;
    withTableUpdate({ globalError: null });
    showToast("已重新同步", "normal");
  });
  document.getElementById("globalDiagBtn").addEventListener("click", () => {
    appState.diagnosticsExpanded = true;
    document.getElementById("diagnosticsOutput").textContent = JSON.stringify(getCurrentViewModel().globalError, null, 2);
    rerender();
  });

  const resultModal = document.getElementById("resultModal");
  const replayModal = document.getElementById("replayModal");
  document.getElementById("openResult").addEventListener("click", () => {
    appState.lastFocusedElement = document.activeElement;
    resultModal.classList.remove("hidden");
    rerender();
  });
  document.getElementById("openReplay").addEventListener("click", (event) => {
    const model = getCurrentViewModel();
    const entry = appState.lobby.recentGames.find((g) => g.gameId === model.gameId);
    openReplayView(entry ? replayViewFromRecent(entry) : replayViewFromModel(model), event.currentTarget);
  });
  document.getElementById("replayPrev").addEventListener("click", () => stepReplay(-1));
  document.getElementById("replayNext").addEventListener("click", () => stepReplay(1));
  document.getElementById("closeReplay").addEventListener("click", () => {
    closeOverlay("replayModal");
    rerender();
  });

  document.getElementById("backLobbyBtn").addEventListener("click", () => {
    closeOverlay("resultModal", "startGameBtn");
    syncLobbyFromCurrentTable();
    appState.route = "lobby";
    appState.phase = "lobby_idle";
    rerender();
  });

  document.getElementById("restartBtn").addEventListener("click", async () => {
    closeOverlay("resultModal", "startGameBtn");
    syncLobbyFromCurrentTable();
    await createGame();
  });

  replayModal.addEventListener("click", (event) => {
    if (event.target === replayModal) {
      closeOverlay("replayModal");
      rerender();
    }
  });

  const ghostDiscardModal = document.getElementById("ghostDiscardModal");
  const ghostDiscardCancelBtn = document.getElementById("ghostDiscardCancelBtn");
  const ghostDiscardConfirmBtn = document.getElementById("ghostDiscardConfirmBtn");
  if (ghostDiscardModal) {
    ghostDiscardModal.addEventListener("click", (event) => {
      if (event.target === ghostDiscardModal) {
        closeGhostDiscardConfirm();
      }
    });
  }
  if (ghostDiscardCancelBtn) {
    ghostDiscardCancelBtn.addEventListener("click", () => {
      closeGhostDiscardConfirm();
    });
  }
  if (ghostDiscardConfirmBtn) {
    ghostDiscardConfirmBtn.addEventListener("click", async () => {
      const pending = appState.pendingGhostDiscard;
      closeGhostDiscardConfirm();
      if (!pending) return;
      const currentModel = getCurrentViewModel();
      const canDiscard =
        !currentModel.autoHost &&
        currentModel.phase === "player_turn" &&
        (currentModel.availableActions || []).some((a) => a.id === "discard" && a.available);
      if (!canDiscard) return;
      appState.selectedTileIndex = pending.tileIndex;
      await submitAction("discard", undefined, { confirmedGhostDiscard: true });
    });
  }

  const handleKeyboardShortcut = (event) => {
    const model = getCurrentViewModel();
    if (event.key === "Escape") {
      if (closeGhostDiscardConfirm()) {
        event.preventDefault();
        rerender();
        return;
      }
      const detailEl = document.getElementById("aiAdviceDetail");
      if (appState.aiAdviceExpanded && detailEl && !detailEl.classList.contains("hidden")) {
        appState.aiAdviceExpanded = false;
        announceForScreenReader("已收起 AI 辅助理由");
        event.preventDefault();
        rerender();
        const toggleBtn = document.getElementById("toggleAiAdviceDetailBtn");
        if (toggleBtn && !toggleBtn.classList.contains("hidden")) toggleBtn.focus();
        return;
      }
      const closed =
        closeOverlay("actionExplainDrawer", "openActionExplainDrawerBtn") ||
        closeOverlay("replayModal") ||
        closeOverlay("resultModal", "openResult");
      if (closed) {
        event.preventDefault();
        rerender();
        return;
      }
      if (appState.clearConfirmOpen) {
        appState.clearConfirmOpen = false;
        event.preventDefault();
        rerender();
        const clearBtn = document.getElementById("clearSessionBtn");
        if (clearBtn) clearBtn.focus();
        return;
      }
      if (appState.selectedTileIndex !== null) {
        appState.selectedTileIndex = null;
        announceForScreenReader("已取消当前选牌");
        event.preventDefault();
        rerender();
        return;
      }
      if (appState.disabledReasonExpanded || appState.contextExpanded) {
        appState.disabledReasonExpanded = false;
        appState.contextExpanded = false;
        announceForScreenReader("已收起二级说明");
        event.preventDefault();
        rerender();
      }
      return;
    }
    const replayOpen = !document.getElementById("replayModal").classList.contains("hidden");
    if (replayOpen && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      stepReplay(event.key === "ArrowLeft" ? -1 : 1);
      event.preventDefault();
      return;
    }

    if (hasOpenOverlay() || appState.route !== "table" || appState.phase === "table_loading" || model.phase === "ended") return;

    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      if (!model.selfHand.length) return;
      const step = event.key === "ArrowRight" ? 1 : -1;
      const currentIndex = appState.selectedTileIndex === null ? (step > 0 ? -1 : 0) : appState.selectedTileIndex;
      const nextIndex = (currentIndex + step + model.selfHand.length) % model.selfHand.length;
      appState.selectedTileIndex = nextIndex;
      announceForScreenReader(`已选中手牌 ${model.selfHand[nextIndex]}`);
      event.preventDefault();
      rerender();
      return;
    }

    if (event.key === "Enter") {
      // 响应窗吃组须先于出牌早退，保证 Enter 截取切片含 chiCombinations / 先选一组牌
      if (model.phase === "response_window") {
        const actionMap = new Map((model.availableActions || []).map((a) => [a.id, a]));
        const hu = actionMap.get("hu");
        const peng = actionMap.get("peng");
        const gang = actionMap.get("gang");
        if (!(hu && hu.available) && !(peng && peng.available) && !(gang && gang.available)) {
          const combos = getChiCombinations(model);
          if (combos.length === 1) {
            const chiChoiceBtn = document.querySelector('[data-chi-combination-index="0"]');
            if (appState.submitting || model.submitting || (chiChoiceBtn && chiChoiceBtn.disabled)) {
              event.preventDefault();
              return;
            }
            submitAction("chi", 0);
            event.preventDefault();
            return;
          }
          if (combos.length > 1) {
            announceForScreenReader("先选一组牌");
            event.preventDefault();
            return;
          }
        }
      }
      const hosting = Boolean(model.autoHost);
      const canDiscard =
        !hosting &&
        model.phase === "player_turn" &&
        (model.availableActions || []).some((a) => a.id === "discard" && a.available);
      const huReady = (model.availableActions || []).some((a) => a.id === "hu" && a.available);
      if (canDiscard && !huReady && appState.selectedTileIndex !== null) {
        submitAction("discard");
        event.preventDefault();
        return;
      }
      const primaryBtn = getPrimaryActionForPhase(model);
      // 过永不作为 Enter 主路径
      if (!primaryBtn || primaryBtn.getAttribute("data-action-id") === "pass") {
        announceForScreenReader("当前阶段没有可执行主动作");
        return;
      }
      primaryBtn.click();
      event.preventDefault();
      return;
    }

    if (/^[1-9]$/.test(event.key)) {
      const index = Number(event.key) - 1;
      const visibleButtons = getVisibleActionButtons();
      const target = visibleButtons[index];
      if (!target) return;
      if (target.disabled) {
        announceForScreenReader(`${target.getAttribute("aria-label") || target.textContent} 当前不可用`);
        event.preventDefault();
        return;
      }
      target.click();
      event.preventDefault();
    }
  };

  window.addEventListener("keydown", handleKeyboardShortcut, true);
}

function isTimedPhase(phase) {
  return phase === "player_turn" || phase === "response_window";
}

/** 倒计时归零：提交 timeout，由服务端决定默认动作（响应=过，出牌=打出摸牌） */
function submitTurnTimeout() {
  const snap = appState.tableSnapshot;
  const key = `${snap.gameId}|${snap.phase}|${(snap.selfHand || []).join(",")}|${(snap.discardRiver || []).length}`;
  if (appState.timeoutFiredKey === key) return;
  appState.timeoutFiredKey = key;
  closeGhostDiscardConfirm();
  announceForScreenReader(snap.phase === "response_window" ? "超时，自动过" : "超时，自动打出摸到的牌");
  submitAction("timeout");
}

function startCountdown() {
  if (appState.countdownTimer) clearInterval(appState.countdownTimer);
  appState.countdownTimer = setInterval(() => {
    if (appState.route !== "table") return;
    if (!isTimedPhase(appState.tableSnapshot.phase)) return;
    const rc = appState.tableSnapshot.responseContext;
    if (!rc || !Number.isFinite(rc.remainingMs)) return;
    rc.remainingMs = Math.max(0, rc.remainingMs - 200);
    if (rc.remainingMs === 0 && !appState.submitting && window.__majiangApiBridgeInstalled) submitTurnTimeout();
    rerender();
  }, 200);
}

window.updateMajiangTableViewModel = function updateMajiangTableViewModel(nextModel) {
  appState.tableSnapshot = { ...appState.tableSnapshot, ...nextModel };
  appState.route = "table";
  appState.phase = "table";
  rerender();
};

window.setMajiangActionHandler = function setMajiangActionHandler(handler) {
  appState.actionHandler = handler;
};
window.setMajiangGameCreationHandler = function setMajiangGameCreationHandler(handler) {
  appState.gameCreationHandler = handler;
};

window.majiangNextModelExample = {
  ...createDefaultTableSnapshot(),
  phase: "response_window",
  roundInfo: "东风局",
  wallCount: 36,
  latestEvent: { actor: "玩家4", verb: "打出", tile: "三万", target: "你", responseHint: "右家打出三万，可胡" },
  responseContext: { sourcePlayerId: "east", tile: "三万", highlightedRiverSeatId: "east", remainingMs: 6200 },
  seats: [
    { id: "north", name: "玩家3", windLabel: "北", score: 24200, handCount: 13, meldGroups: [], latestAction: "等待" },
    { id: "west", name: "玩家2", windLabel: "西", score: 21800, handCount: 13, meldGroups: [], latestAction: "已出牌" },
    { id: "east", name: "玩家4", windLabel: "东", score: 25600, handCount: 13, meldGroups: [], latestAction: "当前出牌" },
    { id: "south", name: "玩家1", windLabel: "南", score: 28400, handCount: 14, meldGroups: [], latestAction: "可胡" },
  ],
  availableActions: [
    { id: "hu", label: "胡", available: true, reasonText: "右家打出三万，满足可胡条件", isPrimaryPath: true },
    { id: "gang", label: "杠", available: true, reasonText: "可杠当前目标组" },
    { id: "peng", label: "碰", available: true, reasonText: "你已有两张三万" },
    { id: "pass", label: "过", available: true, reasonText: "放弃本次响应" },
    { id: "discard", label: "出牌", available: false, reasonText: "当前为响应阶段，不能直接出牌" },
    { id: "confirm", label: "确认", available: false, reasonText: "当前为响应阶段，无需确认出牌" },
    { id: "cancel", label: "取消", available: false, reasonText: "当前为响应阶段，无需取消出牌" },
  ],
  replay: {
    timeline: [
      {
        id: "k1",
        ts: "T-12s",
        text: "右家打出三万，触发响应窗口",
        marker: "first_response",
        seatSummary: {
          north: { score: 24200, handCount: 13, latestAction: "等待" },
          west: { score: 21800, handCount: 13, latestAction: "已出牌" },
          east: { score: 25600, handCount: 13, latestAction: "当前出牌" },
          south: { score: 28400, handCount: 14, latestAction: "可胡" },
        },
      },
      {
        id: "k2",
        ts: "T-2s",
        text: "出现错误并恢复",
        marker: "error",
        seatSummary: {
          north: { score: 24200, handCount: 13, latestAction: "等待" },
          west: { score: 21800, handCount: 13, latestAction: "等待" },
          east: { score: 25600, handCount: 13, latestAction: "等待" },
          south: { score: 28400, handCount: 14, latestAction: "重试中" },
          system: { error: "recoverable" },
        },
      },
      {
        id: "k3",
        ts: "T+0s",
        text: "胡牌结算",
        marker: "hu",
        seatSummary: {
          north: { score: 23400, handCount: 13, latestAction: "支付" },
          west: { score: 21000, handCount: 13, latestAction: "支付" },
          east: { score: 24800, handCount: 13, latestAction: "支付" },
          south: { score: 30800, handCount: 13, latestAction: "胡牌" },
        },
      },
    ],
  },
};

window.majiangWinningModelExample = {
  ...window.majiangNextModelExample,
  latestEvent: { actor: "玩家4", verb: "打出", tile: "三万", target: "你", responseHint: "可胡：右家三万进张，满足平胡" },
  availableActions: [
    { id: "hu", label: "胡", available: true, reasonText: "满足平胡，可胡", isPrimaryPath: true },
    { id: "gang", label: "杠", available: true, reasonText: "可杠当前目标组" },
    { id: "peng", label: "碰", available: true, reasonText: "你有两张三万" },
    { id: "pass", label: "过", available: true, reasonText: "放弃响应" },
    { id: "discard", label: "出牌", available: false, reasonText: "当前为响应阶段，不能直接出牌" },
    { id: "confirm", label: "确认", available: false, reasonText: "当前为响应阶段，无需确认出牌" },
    { id: "cancel", label: "取消", available: false, reasonText: "当前为响应阶段，无需取消出牌" },
  ],
};

window.majiangResultExamples = {
  tsumo: createResultSummary("tsumo"),
  ron: createResultSummary("ron"),
  rob_kong: createResultSummary("rob_kong"),
  draw: createResultSummary("draw"),
  abort: createResultSummary("abort"),
};

window.showMajiangResultExample = function showMajiangResultExample(type) {
  const key = type || "tsumo";
  const summary = window.majiangResultExamples[key] || window.majiangResultExamples.tsumo;
  appState.tableSnapshot = { ...appState.tableSnapshot, phase: "ended", resultSummary: summary };
  if (key === "abort") {
    appState.tableSnapshot.globalError = {
      recoverable: true,
      retryAction: "sync",
      message: "状态同步失败，本局异常终止",
      diagnosticContext: { source: "showMajiangResultExample", type: "abort" },
    };
  }
  appState.route = "table";
  appState.phase = "table";
  rerender();
  document.getElementById("resultModal").classList.remove("hidden");
  window.requestAnimationFrame(() => {
    document.getElementById("resultHero").scrollIntoView({ block: "start", behavior: "smooth" });
  });
};

window.majiangGameCreationFailureExample = async function majiangGameCreationFailureExample() {
  await new Promise((resolve) => setTimeout(resolve, 500));
  throw new Error("模拟创建失败：服务暂不可用");
};

window.majiangSyncFailureActionHandlerExample = async function majiangSyncFailureActionHandlerExample() {
  throw new Error("模拟同步失败：网络中断");
};

window.triggerMajiangGlobalSyncErrorExample = function triggerMajiangGlobalSyncErrorExample() {
  appState.tableSnapshot = {
    ...appState.tableSnapshot,
    globalError: {
      recoverable: true,
      retryAction: "sync",
      message: "模拟同步失败：请点击重试或查看诊断",
      diagnosticContext: { source: "triggerMajiangGlobalSyncErrorExample", at: nowTag() },
    },
    diagnostics: {
      ...appState.tableSnapshot.diagnostics,
      syncError: "模拟同步失败：网络中断",
    },
  };
  appState.route = "table";
  appState.phase = "table";
  rerender();
};

window.majiangActionHandlerExample = async function majiangActionHandlerExample({ actionId, payload, model }) {
  if (actionId === "hu") {
    const next = structuredClone(model);
    next.phase = "ended";
    next.resultSummary = createResultSummary("ron");
    next.eventTimeline.unshift({ id: `ext-${Date.now()}`, ts: nowTag(), text: "外部 handler：点炮胡结算", marker: "hu", seatSummary: { east: { score: 21700 } } });
    return { ok: true, nextModel: next, openResult: true };
  }
  if (actionId === "pass") {
    if (model.phase === "response_window" && model.latestEvent.responseHint.includes("可胡")) {
      return { ok: false, error: makeRecoverableError("外部 handler：本次过牌失败，可重试") };
    }
    return defaultActionHandler({ actionId, payload, model });
  }
  return defaultActionHandler({ actionId, payload, model });
};

window.resetMajiangPrototype = function resetMajiangPrototype() {
  appState.lobby = createDefaultLobbyState();
  appState.sessionScore = createDefaultSessionScore();
  appState.sessionAppliedGameId = null;
  appState.clearConfirmOpen = false;
  appState.replayView = null;
  appState.route = "lobby";
  appState.phase = "lobby_idle";
  appState.tableSnapshot = createDefaultTableSnapshot();
  appState.selectedTileIndex = null;
  appState.selectedActionId = null;
  appState.submitting = false;
  appState.inlineError = null;
  appState.contextExpanded = false;
  appState.diagnosticsExpanded = false;
  appState.lobbyDiagnosticsExpanded = false;
  appState.sideTab = "events";
  appState.sidePanelExpanded = false;
  appState.lastActionScope = "none";
  appState.disabledReasonExpanded = false;
  appState.actionExplainDrawerOpen = false;
  appState.lastLatestActionKey = "";
  appState.lastHighlightedTile = null;
  appState.debugTextTiles = false;
  rerender();
};

window.runMajiangDemoFlow = async function runMajiangDemoFlow() {
  window.resetMajiangPrototype();
  appState.gameCreationHandler = null;
  appState.actionHandler = null;
  await createGame();
  const handLength = (appState.tableSnapshot.selfHand || []).length;
  if (handLength > 0) {
    appState.selectedTileIndex = handLength - 1;
  }
  await submitAction("discard");
  window.showMajiangResultExample("tsumo");
};

window.setMajiangTextTileFallback = function setMajiangTextTileFallback(enabled) {
  appState.debugTextTiles = Boolean(enabled);
  rerender();
};

/** Playwright e2e：经真实 handler 提交，避开牌面 atlas hit-test 抖动 */
window.__majiangE2e = {
  getPhase: () => (appState.tableSnapshot && appState.tableSnapshot.phase) || "",
  getHint: () => (appState.tableSnapshot && appState.tableSnapshot.turnHint) || "",
  getHandCount: () => ((appState.tableSnapshot && appState.tableSnapshot.selfHand) || []).length,
  getSelfHand: () => ((appState.tableSnapshot && appState.tableSnapshot.selfHand) || []).slice(),
  getInlineErrorMessage: () =>
    (appState.inlineError && appState.inlineError.message) ||
    (document.getElementById("inlineError")?.textContent || "").trim(),
  isSubmitting: () => Boolean(appState.submitting),
  getAvailableActionIds: () =>
    ((appState.tableSnapshot && appState.tableSnapshot.availableActions) || [])
      .filter((a) => a && a.available)
      .map((a) => a.id),
  getSeatScores: () =>
    ((appState.tableSnapshot && appState.tableSnapshot.seats) || []).map((s) => ({
      id: s.id,
      name: s.name,
      score: s.score,
    })),
  getResultSummary: () =>
    (appState.tableSnapshot && appState.tableSnapshot.resultSummary) || null,
  getChiCombinations: () => {
    const chiAction = ((appState.tableSnapshot && appState.tableSnapshot.availableActions) || []).find(
      (a) => a && a.id === "chi"
    );
    return chiAction && Array.isArray(chiAction.chiCombinations)
      ? chiAction.chiCombinations.map((combo) => combo.slice())
      : [];
  },
  getSelfMeldGroups: () => {
    const seats = (appState.tableSnapshot && appState.tableSnapshot.seats) || [];
    const self = seats[0];
    return self && Array.isArray(self.meldGroups)
      ? self.meldGroups.map((g) => (Array.isArray(g) ? g.slice() : g))
      : [];
  },
  async submit(actionId, chiCombinationIndex) {
    await submitAction(actionId, chiCombinationIndex);
  },
  async discardFirst() {
    if (!appState.tableSnapshot || !appState.tableSnapshot.selfHand.length) {
      throw new Error("no hand");
    }
    appState.selectedTileIndex = 0;
    await submitAction("discard", undefined, { confirmedGhostDiscard: true });
  },
  async discardIllegal() {
    appState.selectedTileIndex = 9999;
    await submitAction("discard");
  },
  async pass() {
    await submitAction("pass");
  },
};

// W4 合同：?debugTiles=1 强制文字牌降级（调试/占位）
if (PAGE_PARAMS.get("debugTiles") === "1") {
  appState.debugTextTiles = true;
}

bindEvents();
startCountdown();
rerender();
