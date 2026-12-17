/**
 * 竞品级 hifi 牌面系统（学欢乐麻将实体牌结构，不拓印素材）
 * 用法：元素加 data-mj="三万" | "发" | "back"，调用 MjTile.hydrate(root)
 */
(function (global) {
  const NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  const NUM_CN = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

  function parse(label) {
    if (!label || label === "back") return { kind: "back" };
    const s = String(label).trim();
    if (s === "发" || s === "發財" || s === "发财") return { kind: "honor", key: "fa" };
    if (s === "中" || s === "红中") return { kind: "honor", key: "zhong" };
    if (s === "白" || s === "白板") return { kind: "honor", key: "bai" };
    if (s === "东" || s === "东风") return { kind: "honor", key: "dong" };
    if (s === "南" || s === "南风") return { kind: "honor", key: "nan" };
    if (s === "西" || s === "西风") return { kind: "honor", key: "xi" };
    if (s === "北" || s === "北风") return { kind: "honor", key: "bei" };
    const m = s.match(/^([一二三四五六七八九1-9])(万|筒|条|饼|索)$/);
    if (m) {
      const n = NUM[m[1]] || Number(m[1]);
      const suit = m[2] === "万" ? "m" : m[2] === "筒" || m[2] === "饼" ? "p" : "s";
      return { kind: "suited", suit, n };
    }
    return { kind: "text", text: s };
  }

  function dots(n) {
    const layouts = {
      1: [[50, 50]],
      2: [[50, 28], [50, 72]],
      3: [[50, 24], [50, 50], [50, 76]],
      4: [[32, 28], [68, 28], [32, 72], [68, 72]],
      5: [[32, 28], [68, 28], [50, 50], [32, 72], [68, 72]],
      6: [[32, 24], [68, 24], [32, 50], [68, 50], [32, 76], [68, 76]],
      7: [[32, 22], [68, 22], [50, 38], [32, 54], [68, 54], [32, 78], [68, 78]],
      8: [[32, 20], [68, 20], [32, 40], [68, 40], [32, 60], [68, 60], [32, 80], [68, 80]],
      9: [[28, 22], [50, 22], [72, 22], [28, 50], [50, 50], [72, 50], [28, 78], [50, 78], [72, 78]],
    };
    const pts = layouts[n] || layouts[1];
    const r = n === 1 ? 11 : n >= 7 ? 6.2 : 7.5;
    return pts
      .map(([cx, cy], i) => {
        const hot = n === 5 && i === 2;
        const fill = hot ? "#c62828" : "#1e5aa8";
        return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>
          <circle cx="${cx - r * 0.28}" cy="${cy - r * 0.28}" r="${r * 0.35}" fill="rgba(255,255,255,0.45)"/>`;
      })
      .join("");
  }

  function bamboo(n) {
    const sticks = {
      1: [[50, 50, 1.35]],
      2: [[50, 30, 1], [50, 70, 1]],
      3: [[50, 24, 0.95], [50, 50, 0.95], [50, 76, 0.95]],
      4: [[35, 30, 0.95], [65, 30, 0.95], [35, 70, 0.95], [65, 70, 0.95]],
      5: [[35, 28, 0.9], [65, 28, 0.9], [50, 50, 0.9], [35, 72, 0.9], [65, 72, 0.9]],
      6: [[35, 24, 0.85], [65, 24, 0.85], [35, 50, 0.85], [65, 50, 0.85], [35, 76, 0.85], [65, 76, 0.85]],
      7: [[35, 20, 0.8], [65, 20, 0.8], [50, 38, 0.8], [35, 56, 0.8], [65, 56, 0.8], [35, 78, 0.8], [65, 78, 0.8]],
      8: [[32, 20, 0.75], [50, 20, 0.75], [68, 20, 0.75], [41, 50, 0.75], [59, 50, 0.75], [32, 80, 0.75], [50, 80, 0.75], [68, 80, 0.75]],
      9: [[32, 20, 0.72], [50, 20, 0.72], [68, 20, 0.72], [32, 50, 0.72], [50, 50, 0.72], [68, 50, 0.72], [32, 80, 0.72], [50, 80, 0.72], [68, 80, 0.72]],
    };
    const list = sticks[n] || sticks[1];
    return list
      .map(([cx, cy, sc], i) => {
        const green = n === 1 || (n === 5 && i === 2) ? "#1b7a32" : "#2d8f3a";
        const h = 16 * sc;
        const w = 7 * sc;
        return `<g transform="translate(${cx},${cy})">
          <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="2.2" fill="${green}"/>
          <ellipse cx="0" cy="${-h / 2 + 2}" rx="${w * 0.55}" ry="2.2" fill="#4caf50"/>
          <ellipse cx="0" cy="${h / 2 - 2}" rx="${w * 0.55}" ry="2.2" fill="#145a28"/>
          <rect x="${-w * 0.18}" y="${-h * 0.2}" width="${w * 0.36}" height="${h * 0.4}" rx="1" fill="rgba(255,255,255,0.25)"/>
        </g>`;
      })
      .join("");
  }

  function wanFace(n) {
    const cn = NUM_CN[n] || String(n);
    const color = n === 5 ? "#c62828" : "#1a1a1a";
    return `<text x="50" y="38" text-anchor="middle" font-size="28" font-weight="800" fill="${color}" font-family="Noto Sans SC, PingFang SC, sans-serif">${cn}</text>
      <text x="50" y="72" text-anchor="middle" font-size="22" font-weight="700" fill="#b71c1c" font-family="Noto Serif SC, Songti SC, serif">万</text>`;
  }

  function honorFace(key) {
    const map = {
      zhong: { t: "中", c: "#c62828", size: 42 },
      fa: { t: "发", c: "#1b7a32", size: 42 },
      bai: { t: "", c: "#1565c0", size: 36 },
      dong: { t: "东", c: "#1a1a1a", size: 40 },
      nan: { t: "南", c: "#1a1a1a", size: 40 },
      xi: { t: "西", c: "#1a1a1a", size: 40 },
      bei: { t: "北", c: "#1a1a1a", size: 40 },
    };
    const h = map[key] || { t: "?", c: "#333", size: 36 };
    if (key === "bai") {
      return `<rect x="22" y="22" width="56" height="56" rx="4" fill="none" stroke="#1565c0" stroke-width="5"/>`;
    }
    return `<text x="50" y="62" text-anchor="middle" font-size="${h.size}" font-weight="900" fill="${h.c}" font-family="Noto Serif SC, Songti SC, serif">${h.t}</text>`;
  }

  function faceInner(info) {
    if (info.kind === "suited") {
      if (info.suit === "m") return wanFace(info.n);
      if (info.suit === "p") return dots(info.n);
      return bamboo(info.n);
    }
    if (info.kind === "honor") return honorFace(info.key);
    if (info.kind === "text") {
      return `<text x="50" y="58" text-anchor="middle" font-size="18" font-weight="800" fill="#222" font-family="Noto Sans SC, sans-serif">${info.text}</text>`;
    }
    return "";
  }

  let uid = 0;
  function nextId(prefix) {
    uid += 1;
    return prefix + uid;
  }

  function shell(inner, opts) {
    const fg = nextId("fg");
    const sg = nextId("sg");
    const sh = nextId("sh");
    const ghost = opts.ghost
      ? `<rect x="6" y="6" width="22" height="14" rx="3" fill="#2f74e0"/>
         <text x="17" y="16.5" text-anchor="middle" font-size="9" font-weight="800" fill="#fff" font-family="Noto Sans SC, sans-serif">鬼</text>`
      : "";
    return `<svg viewBox="0 0 100 132" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="${fg}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fffef9"/>
          <stop offset="55%" stop-color="#f6f0e4"/>
          <stop offset="100%" stop-color="#ebe2d0"/>
        </linearGradient>
        <linearGradient id="${sg}" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#d8cbb4"/>
          <stop offset="100%" stop-color="#b9ab93"/>
        </linearGradient>
        <filter id="${sh}" x="-20%" y="-10%" width="140%" height="140%">
          <feDropShadow dx="0" dy="3" stdDeviation="2.2" flood-color="#000" flood-opacity="0.35"/>
        </filter>
      </defs>
      <g filter="url(#${sh})">
        <rect x="4" y="6" width="92" height="120" rx="10" fill="url(#${sg})"/>
        <rect x="7" y="4" width="86" height="114" rx="9" fill="url(#${fg})" stroke="#e4d8c4" stroke-width="1.5"/>
        <rect x="11" y="8" width="78" height="106" rx="6" fill="none" stroke="rgba(180,160,120,0.35)" stroke-width="1"/>
        <g transform="translate(0,2)">${inner}</g>
        ${ghost}
      </g>
    </svg>`;
  }

  function backShell() {
    const bg = nextId("bg");
    const bw = nextId("bw");
    const bs = nextId("bs");
    return `<svg viewBox="0 0 100 132" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="${bg}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#3dd97f"/>
          <stop offset="45%" stop-color="#1aad5e"/>
          <stop offset="100%" stop-color="#0d6b3a"/>
        </linearGradient>
        <pattern id="${bw}" width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M0 5 H10 M5 0 V10" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>
        </pattern>
        <filter id="${bs}" x="-20%" y="-10%" width="140%" height="140%">
          <feDropShadow dx="0" dy="3" stdDeviation="2" flood-color="#000" flood-opacity="0.4"/>
        </filter>
      </defs>
      <g filter="url(#${bs})">
        <rect x="4" y="6" width="92" height="120" rx="10" fill="#0a4a2c"/>
        <rect x="7" y="4" width="86" height="114" rx="9" fill="url(#${bg})" stroke="#0a5a34" stroke-width="1.5"/>
        <rect x="14" y="12" width="72" height="98" rx="6" fill="url(#${bw})" stroke="rgba(255,255,255,0.18)" stroke-width="1.5"/>
        <rect x="22" y="22" width="56" height="78" rx="4" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1.2"/>
      </g>
    </svg>`;
  }

  function render(label, opts) {
    opts = opts || {};
    const info = parse(label);
    if (info.kind === "back") return backShell();
    return shell(faceInner(info), opts);
  }

  function hydrate(root) {
    const scope = root || document;
    scope.querySelectorAll("[data-mj]").forEach((el) => {
      if (el.dataset.mjHydrated === "1") return;
      const label = el.getAttribute("data-mj");
      const ghost = el.classList.contains("ghost") || el.dataset.ghost === "1";
      el.innerHTML = render(label, { ghost });
      el.dataset.mjHydrated = "1";
      if (!el.getAttribute("aria-label") && label !== "back") {
        el.setAttribute("aria-label", ghost ? label + "（鬼）" : label);
      }
    });
  }

  global.MjTile = { parse, render, hydrate };
})(typeof window !== "undefined" ? window : globalThis);
