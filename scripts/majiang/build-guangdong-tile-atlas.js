#!/usr/bin/env node
/**
 * 用广东/香港系开源印花叠到陶瓷牌壳，生成 mahjong-tiles-atlas.png。
 * 来源：samoheen/mahjong-tiles hongkong（Public Domain）
 * 用法：node scripts/majiang/build-guangdong-tile-atlas.js
 */
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..", "..");
const FACE_DIR = path.join(ROOT, "docs/majiang/web-ui-prototype/assets/tile-faces-gd");
const OUT_PNG = path.join(ROOT, "docs/majiang/web-ui-prototype/assets/mahjong-tiles-atlas.png");
const OUT_META = path.join(ROOT, "docs/majiang/web-ui-prototype/assets/mahjong-tiles-atlas.json");
const CHROME_BIN =
  process.env.MAJIANG_CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const COLS = 9;
const ROWS = 4;
const CELL_W = 160;
const CELL_H = 214;

/** 与 app.js TILE_ATLAS_INDEX 顺序一致 */
const TILE_FILES = [
  "17-circles-1.png",
  "18-circles-2.png",
  "19-circles-3.png",
  "20-circles-4.png",
  "21-circles-5.png",
  "22-circles-6.png",
  "23-circles-7.png",
  "24-circles-8.png",
  "25-circles-9.png",
  "26-bamboos-1.png",
  "27-bamboos-2.png",
  "28-bamboos-3.png",
  "29-bamboos-4.png",
  "30-bamboos-5.png",
  "31-bamboos-6.png",
  "32-bamboos-7.png",
  "33-bamboos-8.png",
  "34-bamboos-9.png",
  "08-characters-1.png",
  "09-characters-2.png",
  "10-characters-3.png",
  "11-characters-4.png",
  "12-characters-5.png",
  "13-characters-6.png",
  "14-characters-7.png",
  "15-characters-8.png",
  "16-characters-9.png",
  "04-east-wind.png",
  "05-south-wind.png",
  "06-west-wind.png",
  "07-north-wind.png",
  "03-red-dragon.png",
  "02-green-dragon.png",
  "01-white-dragon.png",
];

const SYMBOLS = [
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

function loadFaceDataUrls() {
  return TILE_FILES.map((file) => {
    const abs = path.join(FACE_DIR, file);
    if (!fs.existsSync(abs)) throw new Error(`missing face: ${abs}`);
    const b64 = fs.readFileSync(abs).toString("base64");
    return { file, dataUrl: `data:image/png;base64,${b64}` };
  });
}

async function main() {
  const faces = loadFaceDataUrls();
  if (faces.length !== SYMBOLS.length) {
    throw new Error(`face count ${faces.length} != symbols ${SYMBOLS.length}`);
  }

  const browser = await chromium.launch({
    headless: true,
    executablePath: CHROME_BIN,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage({
    viewport: { width: COLS * CELL_W, height: ROWS * CELL_H },
  });

  const dataUrl = await page.evaluate(
    async ({ cols, rows, cellW, cellH, symbols, faces }) => {
      const canvas = document.createElement("canvas");
      canvas.width = cols * cellW;
      canvas.height = rows * cellH;
      const ctx = canvas.getContext("2d");

      function roundRect(x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.arcTo(x + w, y, x + w, y + h, rr);
        ctx.arcTo(x + w, y + h, x, y + h, rr);
        ctx.arcTo(x, y + h, x, y, rr);
        ctx.arcTo(x, y, x + w, y, rr);
        ctx.closePath();
      }

      function drawShell(ox, oy) {
        const w = cellW;
        const h = cellH;

        ctx.save();
        ctx.fillStyle = "rgba(0,0,0,0.28)";
        ctx.beginPath();
        ctx.ellipse(ox + w * 0.5, oy + h - 8, w * 0.38, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        roundRect(ox + 10, oy + 16, w - 16, h - 22, 14);
        const bone = ctx.createLinearGradient(ox, oy + h, ox, oy + h - 30);
        bone.addColorStop(0, "#3a3224");
        bone.addColorStop(0.4, "#6a5a3c");
        bone.addColorStop(1, "#8a7850");
        ctx.fillStyle = bone;
        ctx.fill();

        roundRect(ox + 8, oy + 10, w - 14, h - 24, 13);
        const shelf = ctx.createLinearGradient(ox + w, oy, ox, oy + h);
        shelf.addColorStop(0, "#1a4030");
        shelf.addColorStop(0.35, "#2a6048");
        shelf.addColorStop(0.7, "#3f8a66");
        shelf.addColorStop(1, "#245a42");
        ctx.fillStyle = shelf;
        ctx.fill();

        ctx.save();
        roundRect(ox + 8, oy + 10, w - 14, h - 24, 13);
        ctx.clip();
        const leftLit = ctx.createLinearGradient(ox + 8, oy, ox + 28, oy);
        leftLit.addColorStop(0, "rgba(120,210,160,0.55)");
        leftLit.addColorStop(0.55, "rgba(60,140,100,0.2)");
        leftLit.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = leftLit;
        ctx.fillRect(ox + 8, oy + 10, 22, h - 24);
        const rightDim = ctx.createLinearGradient(ox + w - 28, oy, ox + w - 8, oy);
        rightDim.addColorStop(0, "rgba(0,0,0,0)");
        rightDim.addColorStop(1, "rgba(10,30,20,0.45)");
        ctx.fillStyle = rightDim;
        ctx.fillRect(ox + w - 30, oy + 10, 22, h - 24);
        ctx.restore();

        const fx = ox + 16;
        const fy = oy + 14;
        const fw = w - 36;
        const fh = h - 40;
        roundRect(fx, fy, fw, fh, 10);
        const face = ctx.createLinearGradient(fx, fy, fx + fw * 0.15, fy + fh);
        face.addColorStop(0, "#fffaf0");
        face.addColorStop(0.35, "#f7ebcf");
        face.addColorStop(0.75, "#ead8b4");
        face.addColorStop(1, "#d9c49a");
        ctx.fillStyle = face;
        ctx.fill();

        return { fx, fy, fw, fh };
      }

      function loadImage(src) {
        return new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error(`image load failed: ${src.slice(0, 48)}`));
          img.src = src;
        });
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = 0; i < symbols.length; i += 1) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const ox = col * cellW;
        const oy = row * cellH;
        const { fx, fy, fw, fh } = drawShell(ox, oy);
        const img = await loadImage(faces[i].dataUrl);

        ctx.save();
        roundRect(fx, fy, fw, fh, 10);
        ctx.clip();
        // 印花略内缩，避免贴边发糊
        const padX = fw * 0.06;
        const padY = fh * 0.05;
        ctx.drawImage(img, fx + padX, fy + padY, fw - padX * 2, fh - padY * 2);

        // 轻微高光，保持实体感
        const gloss = ctx.createLinearGradient(fx, fy, fx, fy + fh * 0.35);
        gloss.addColorStop(0, "rgba(255,255,255,0.28)");
        gloss.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = gloss;
        ctx.fillRect(fx, fy, fw, fh * 0.35);
        ctx.restore();
      }

      return canvas.toDataURL("image/png");
    },
    {
      cols: COLS,
      rows: ROWS,
      cellW: CELL_W,
      cellH: CELL_H,
      symbols: SYMBOLS,
      faces,
    }
  );

  const base64 = dataUrl.replace(/^data:image\/png;base64,/, "");
  fs.writeFileSync(OUT_PNG, Buffer.from(base64, "base64"));

  const index = {};
  SYMBOLS.forEach((symbol, i) => {
    index[symbol] = { col: i % COLS, row: Math.floor(i / COLS) };
  });
  fs.writeFileSync(
    OUT_META,
    JSON.stringify(
      {
        cols: COLS,
        rows: ROWS,
        cellW: CELL_W,
        cellH: CELL_H,
        image: "mahjong-tiles-atlas.png",
        symbols: index,
        note: "广东/香港系开源印花（samoheen/mahjong-tiles hongkong, CC0）叠陶瓷牌壳",
        source: "assets/tile-faces-gd/",
        version: 3,
      },
      null,
      2
    )
  );

  await browser.close();
  console.log(`wrote ${OUT_PNG} (${fs.statSync(OUT_PNG).size} bytes)`);
  console.log(`wrote ${OUT_META}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
