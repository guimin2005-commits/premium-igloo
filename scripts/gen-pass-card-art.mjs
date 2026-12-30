// 📌 2026-12-25 봇 /시즌패스 카드 그림 — 사이트 시즌 패스 창(public/pass/s<번호>)과 같은 하늘 · 제목 · 재화 그림을 모듈로 담는다.
//    봇은 사이트 public/ · lib/ 을 못 읽어 lib/passCardArt.js 와 bot/src/passCardArt.js 두 곳에 같은 파일을 쓴다. 그림이 바뀌면 다시: node scripts/gen-pass-card-art.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { CURRENCY_PIXEL } from "../lib/currencyIcons.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const N = { kernel: "nearest" };
const uri = (b) => `data:image/png;base64,${b.toString("base64")}`;
const png = { palette: true, compressionLevel: 9, effort: 10 };
const solid = (width, height, background) => ({ create: { width, height, channels: 4, background } });

// 시즌 3 — 카드 위쪽 1200 × 480: 하늘 3배 · 일식 오른쪽 위(지평선 아래는 카드 바탕색 #190d22)
const s3 = async () => {
  const dir = path.join(ROOT, "public/pass/s3");
  const sky = await sharp(path.join(dir, "sky-pc.png")).resize(1800, 450, N).extract({ left: 414, top: 0, width: 1200, height: 450 }).png().toBuffer();
  const ecl = await sharp(path.join(dir, "ecl-pc.png")).resize(264, 200, N).png().toBuffer();
  const all = await sharp(solid(1200, 480, "#07060c"))
    .composite([{ input: solid(1200, 60, "#190d22"), left: 0, top: 420 }, { input: sky, left: 0, top: 24 }, { input: ecl, left: 860, top: 34 }])
    .png()
    .toBuffer();
  const title = await sharp(path.join(dir, "totality.png")).resize(486, 69, N).png(png).toBuffer();
  // 「시즌 패스 업그레이드」 표시의 작은 패스 카드(24 × 34칸 → 4배) — 사이트 창과 같은 public/pass/s3/card.png
  const card = await sharp(path.join(dir, "card.png")).png(png).toBuffer();
  return { card: uri(card), sky: uri(await sharp(all).removeAlpha().png(png).toBuffer()), skyW: 1200, skyH: 480, title: uri(title), titleW: 486, titleH: 69 };
};

// 재화 도트 — 한 줄에 이어진 같은 색 칸은 한 조각으로
const coin = ({ rows, pal }) => {
  let s = "";
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const c = row[x];
      let w = 1;
      while (row[x + w] === c) w += 1;
      if (pal[c]) s += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${pal[c]}"/>`;
      x += w;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges">${s}</svg>`;
};

const seasons = { 3: await s3() };
const coins = Object.fromEntries(["point", "fuel", "tank"].map((k) => [k, coin(CURRENCY_PIXEL[k])]));
const out = `// 📌 만들어진 파일 — scripts/gen-pass-card-art.mjs. 봇 /시즌패스 카드의 시즌 그림(하늘 · 제목) · 재화 도트. lib/passCardArt.js 와 bot/src/passCardArt.js 는 같은 파일
const SEASONS = ${JSON.stringify(seasons)};
const COINS = ${JSON.stringify(coins)};
// 카드가 쓰는 그림(botCards buildCard opts.pass) — 그 시즌 그림이 없으면 재화만
export const passCardArt = (season) => ({ ...(SEASONS[season] || null), coins: COINS });
`;
for (const f of ["lib/passCardArt.js", "bot/src/passCardArt.js"]) fs.writeFileSync(path.join(ROOT, f), out);
console.log("passCardArt.js", Math.round(out.length / 1024) + "KB", "sky", Math.round(seasons[3].sky.length / 1024) + "KB", "title", Math.round(seasons[3].title.length / 1024) + "KB");
