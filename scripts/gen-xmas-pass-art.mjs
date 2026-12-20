// 📌 2026-12-17 이벤트 패스 크리스마스 판(「홀리 나이트」 — 이벤트 키 holy-night) 창 그림 — public/event-pass/holy-night/
//    유령 펭귄 판(scripts/gen-event-pass-art.mjs)과 같은 자리 · 같은 치수, 그림만 새로:
//    · header-pc.png(1100 × 256) · header-m.png(640 × 256) — 남색 밤하늘 · 오로라(홀리 나이트 대회 배너 B 결) · 먼 숲 · 눈 · 먼 나무 전구
//    · hero.png(41 × 53, 칸 1px) — 머리 오른쪽(3배): 금 끈에 매달린 금별 + 별 아래 소원 쪽지(홀리 나이트 배너 C 의 소원 쪽지 · 금별)
//    · me.png(41 × 53) — 길 위 지금 자리(1배): 작은 금별(가운데가 길 높이 ME_K 35 줄)
//    · bulb-on-0~3.png(빨강 · 초록 · 금 · 파랑) · bulb-off.png · bulb-flame.png(7 × 11) — 길 위 랜턴 자리의 크리스마스 전구(전선은 5번 줄 — 소켓이 길에 꿰인다)
//    · ground-pc.png(1100 × 328) · tree-l.png · tree-r.png(136 × 248) · fade.png — PC 창 아래 장면(눈 마을 · 전구 단 전나무 · 선물)
//    제목은 그림 없이 글자(app/level/EventPassModal.js Title — 관리자가 정한 패스 제목 그대로)
//    실행: node scripts/gen-xmas-pass-art.mjs
//    📌 운영자 결 — 도트 · 단색 · 흐린 빛 없음(창 바탕으로 녹이는 것도 바둑판 디더)
import { mkdirSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import sharp from "sharp";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "event-pass", "holy-night");
const CELL = 4;
// 📌 창 바탕 — app/level/EventPassModal.js 크리스마스 판 panel 과 같은 값(바꾸면 같이)
export const PANEL = "#0c1329";

// ───────────────────────── 칸 그림판 ─────────────────────────
function grid() {
  const m = new Map();
  const k = (x, y) => x + "," + y;
  const g = {
    m,
    set(x, y, c) { if (c) m.set(k(x, y), c); return g; },
    get(x, y) { return m.get(k(x, y)); },
    outline(c) {
      const add = [];
      for (const key of m.keys()) {
        const [x, y] = key.split(",").map(Number);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!m.has(k(x + dx, y + dy))) add.push(k(x + dx, y + dy));
      }
      for (const a of add) m.set(a, c);
      return g;
    },
  };
  return g;
}
function canvas(W, H) {
  const px = new Array(W * H).fill(null);
  const cv = {
    W, H, px,
    set(x, y, c) { x = Math.round(x); y = Math.round(y); if (c && x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = c; },
    get(x, y) { return x >= 0 && y >= 0 && x < W && y < H ? px[y * W + x] : null; },
    put(g, ox = 0, oy = 0) { for (const [key, c] of g.m) { const [x, y] = key.split(",").map(Number); cv.set(ox + x, oy + y, c); } },
    async png(scale, clear = false) {
      const buf = Buffer.alloc(W * H * 4);
      px.forEach((c, i) => {
        const v = parseInt((c || "#000000").slice(1), 16);
        buf[i * 4] = v >> 16; buf[i * 4 + 1] = (v >> 8) & 255; buf[i * 4 + 2] = v & 255; buf[i * 4 + 3] = clear && !c ? 0 : 255;
      });
      return sharp(buf, { raw: { width: W, height: H, channels: 4 } }).resize(W * scale, H * scale, { kernel: "nearest" }).png({ compressionLevel: 9 }).toBuffer();
    },
  };
  return cv;
}
const spr = (cv, rows, pal, ox, oy) => rows.forEach((row, y) => [...row].forEach((ch, x) => { if (pal[ch]) cv.set(ox + x, oy + y, pal[ch]); }));
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const dith = (x, y) => (BAYER[((y % 4) + 4) % 4][((x % 4) + 4) % 4] + 0.5) / 16;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hexRgb = (h) => { const v = parseInt(h.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; };
const rgbHex = (r, g, b) => "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => { const [r0, g0, b0] = hexRgb(a), [r1, g1, b1] = hexRgb(b); return rgbHex(r0 + (r1 - r0) * t, g0 + (g1 - g0) * t, b0 + (b1 - b0) * t); };

// ───────────────────────── 색 ─────────────────────────
const SKY = ["#060b1a", "#080e21", "#0a1228", "#0d1630", "#101b39", "#142143", "#19284e", "#1f305a"];
const STAR = { w: "#fff7d6", l: "#9fb2e6" };
const PINE = ["#16224a", "#101a3a", "#0b1329"];
const PINE_SNOW = ["#5a6fa6", "#7d92c8", "#b9c8ec"];
// 전구 넷 — 빨강 · 초록 · 금 · 파랑(켜진 유리 셋 단 + 반짝 칸)
export const BULB = [
  { name: "red", d: "#9c1f2c", m: "#e23d4b", l: "#ff8a8f", w: "#ffe3e3" },
  { name: "green", d: "#1d6b3c", m: "#2fb36a", l: "#8af0b0", w: "#e6fff0" },
  { name: "gold", d: "#a8701a", m: "#f2c14e", l: "#ffe08a", w: "#fff8dc" },
  { name: "blue", d: "#21569e", m: "#4f8fe0", l: "#a8ccff", w: "#eef5ff" },
];
const GOLD = { o: "#3b2306", d: "#a8701a", m: "#e2a83a", l: "#f6d77a", h: "#fff1b8", w: "#ffffff" };

// ───────────────────────── 머리 장면 ─────────────────────────
function sky(cv, R, stops) {
  const { W, H } = cv;
  for (let y = 0; y < H; y++) {
    let i = 0;
    while (i + 1 < stops.length && y >= stops[i + 1]) i++;
    for (let x = 0; x < W; x++) {
      let c = SKY[i];
      const next = stops[i + 1];
      if (next != null && y >= next - 3) { const f = (y - (next - 4)) / 4; if (f > dith(x, y)) c = SKY[i + 1]; }
      cv.set(x, y, c);
    }
  }
  for (let n = 0; n < W * H * 0.004; n++) {
    const x = Math.floor(R() * W), y = Math.floor(R() * H * 0.6);
    cv.set(x, y, R() < 0.55 ? STAR.l : STAR.w);
  }
  // 큰 별 몇 개(십자 5칸)
  for (let n = 0; n < Math.round(W / 60); n++) {
    const x = 6 + Math.floor(R() * (W - 12)), y = 3 + Math.floor(R() * H * 0.4);
    cv.set(x, y, STAR.w); cv.set(x - 1, y, STAR.l); cv.set(x + 1, y, STAR.l); cv.set(x, y - 1, STAR.l); cv.set(x, y + 1, STAR.l);
  }
}
// 오로라 — 대회 배너 B 와 같은 결(위 밝은 줄 → 아래로 바둑판 디더로 엷어짐), 두 줄기
function aurora(cv, W) {
  const band = (y0, amp, ph, len, cols, f0 = 0.32) => {
    for (let x = 0; x < W; x++) {
      const top = Math.round(y0 + amp * Math.sin(x * 0.035 + ph) + 2.5 * Math.sin(x * 0.11 + ph * 1.7));
      const fade = f0 + 0.3 * Math.sin(x * 0.05 + ph * 0.7);
      for (let d = 0; d < len; d++) {
        const v = (1 - d / len) * fade * 16;
        if (v <= BAYER[((top + d) % 4 + 4) % 4][x % 4]) continue;
        cv.set(x, top + d, cols[Math.min(cols.length - 1, Math.floor((d / len) * cols.length))]);
      }
    }
  };
  band(4, 5, 0.4, 16, ["#5fcfa8", "#2f9a86", "#1d6070", "#163a58"]);
  band(16, 4, 2.1, 11, ["#4fb8c8", "#2a7e9c", "#1d4f78", "#152f58"], 0.22);
}
function pine(cv, cx, base, h, layer, lights = false, R = Math.random) {
  const col = PINE[layer], snow = PINE_SNOW[layer];
  const tiers = Math.max(3, Math.round(h / 6));
  for (let i = 0; i < tiers; i++) {
    const ty = base - h + Math.round((i * h) / tiers), th = Math.round(h / tiers) + 3;
    for (let y = 0; y < th; y++) {
      const half = Math.round(((i + 1) / tiers) * (h * 0.28) * ((y + 1) / th) + 0.5);
      for (let x = -half; x <= half; x++) cv.set(cx + x, ty + y, col);
      if (y === th - 1) {
        for (let x = -half + 1; x <= half - 1; x += 3) cv.set(cx + x, ty + y - 1, snow);
        // 전구 — 단 끝마다 색 한 칸씩(드문드문)
        if (lights) for (let x = -half + 1; x <= half - 1; x += 2 + (i % 2)) if (R() < 0.55) cv.set(cx + x, ty + y, BULB[Math.floor(R() * 4)].m);
      }
    }
  }
  cv.set(cx, base - 1, col); cv.set(cx, base, col);
}
function snowfall(cv, R, n, maxY = 0.85) {
  for (let i = 0; i < n; i++) { const x = Math.floor(R() * cv.W), y = Math.floor(R() * cv.H * maxY); cv.set(x, y, R() < 0.5 ? "#ffffff" : "#dfe8ff"); }
}
function meltInto(cv, y0, y1) {
  const STEP = [0, 1 / 3, 2 / 3, 1];
  for (let y = y0; y < cv.H; y++) for (let x = 0; x < cv.W; x++) {
    if (y >= y1) { cv.set(x, y, PANEL); continue; }
    const t = ((y - y0) / (y1 - y0)) * 3;
    const lv = Math.min(3, Math.floor(t) + (t - Math.floor(t) > dith(x, y) ? 1 : 0));
    const c = cv.get(x, y);
    if (c) cv.set(x, y, lv >= 3 ? PANEL : mix(c, PANEL, STEP[lv]));
  }
}
async function head(W, H, seed, melt) {
  const cv = canvas(W, H);
  const R = rng(seed);
  sky(cv, R, [0, 9, 18, 26, 34, 41, 48, 55]);
  aurora(cv, W);
  // 먼 숲 — 두 겹(뒤는 흐린 남색 · 앞은 짙게, 앞 겹 몇 그루에 전구)
  const farB = (x) => H - 12 + Math.round(Math.sin(x / 23) * 1.6);
  for (let i = 0; i < Math.ceil(W / 9); i++) pine(cv, 2 + i * 9 + ((i * 5) % 4), farB(i * 9), 7 + ((i * 7) % 6), 0);
  const nearB = (x) => H - 6 + Math.round(Math.sin(x / 17 + 1) * 1.4);
  for (let i = 0; i < Math.ceil(W / 14); i++) { const x = 6 + i * 14 + ((i * 3) % 5); pine(cv, x, nearB(x), 9 + ((i * 5) % 7), 1, i % 3 === 1, R); }
  snowfall(cv, R, Math.round(W * 0.14));
  meltInto(cv, melt[0], melt[1]);
  return cv.png(CELL);
}

// ───────────────────────── 금별 · 소원 쪽지 ─────────────────────────
// 다섯 뿔 별 — 칸 가운데가 다각형 안이면 칠한다. 빛은 위 왼쪽(밝게) → 아래 오른쪽(어둡게)
function starGrid(R, r, light = true) {
  const g = grid();
  const pts = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r : R; return [Math.cos(a) * rr, Math.sin(a) * rr]; });
  const inside = (x, y) => { let c = false; for (let i = 0, j = 9; i < 10; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const n = Math.ceil(R) + 1;
  for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) {
    if (!inside(x, y + 0.5)) continue;
    const l = light ? (-x - y) / R : 0;
    const c = l > 0.55 ? GOLD.h : l > 0.15 ? GOLD.l : l > -0.35 ? GOLD.m : GOLD.d;
    g.set(x, y, c);
  }
  // 가운데 반짝 칸
  g.set(-1, -1, GOLD.w); g.set(0, -1, GOLD.h); g.set(-1, 0, GOLD.h);
  g.outline(GOLD.o);
  return g;
}
const SPARK = [".a.", "aWa", ".a."];
const SPARK_PAL = { a: GOLD.l, W: GOLD.w };
const NOTE = ["...k...", ".ooooo.", "oPPPPPo", "oPLLLPo", "oPPPPSo", "oPLLPSo", "oPPPPSo", "oPLLSSo", "oSSSSSo", ".ooooo."];
const NOTE_PAL = { k: "#c9a24a", o: "#2a1d0c", P: "#f3ead2", L: "#b9a77a", S: "#cfc1a0" };
function heroArt() {
  const W = 41, H = 53;
  const cv = canvas(W, H);
  const cx = 20;
  // 금 끈 — 위 끝에서 별 위 뿔까지
  for (let y = 0; y <= 6; y++) cv.set(cx, y, y % 2 ? "#c9a24a" : "#8a6a2a");
  const st = starGrid(17, 7.2);
  cv.put(st, cx, 25);
  // 별 아래 짧은 끈 + 소원 쪽지
  for (let y = 40; y <= 42; y++) cv.set(cx, y, "#8a6a2a");
  spr(cv, NOTE, NOTE_PAL, cx - 3, 42);
  // 반짝이
  spr(cv, SPARK, SPARK_PAL, 1, 9); spr(cv, SPARK, SPARK_PAL, 37, 36); cv.set(4, 40, GOLD.l); cv.set(36, 8, GOLD.l); cv.set(31, 49, GOLD.h);
  return cv.png(1, true);
}
function meArt() {
  const W = 41, H = 53;
  const cv = canvas(W, H);
  // 작은 금별 — 가운데가 35 줄(길 높이)
  cv.put(starGrid(8, 3.4), 20, 35);
  spr(cv, SPARK, SPARK_PAL, 6, 24); cv.set(33, 28, GOLD.l); cv.set(31, 44, GOLD.h); cv.set(9, 41, GOLD.l);
  return cv.png(1, true);
}

// ───────────────────────── 전구(길 위 랜턴 자리, 7 × 11) ─────────────────────────
// 전선이 5번 줄을 지난다 — 소켓(2~4줄) 바로 아래로 둥근 유리(5~10줄)가 매달린다(전선은 유리 목 뒤로 지나간다)
const BULB_ROWS = [".......", ".......", "..sss..", "..SsS..", "..sss..", ".oMMMo.", "oMhMMMo", "oMhMMDo", "oMMMMDo", ".oMMDo.", "..oDo.."];
const bulbPal = (b) => ({ s: "#5d6b8c", S: "#8a97b8", o: "#14080a", M: b.m, h: b.l, D: b.d });
const BULB_OFF = { s: "#3a4560", S: "#4a5674", o: "#070b16", M: "#1c2742", h: "#2a375a", D: "#131c33" };
// 깜빡임 겹 — 켜진 전구 위에 흰 칸 둘(반짝 칸이 커졌다 줄었다 — 흐린 빛 없이 칸이 바뀐다)
const FLASH = [[3, 6, "#ffffff"], [2, 8, "#ffffff"]];
async function bulb(pal, extra = null) {
  const cv = canvas(7, 11);
  if (pal) spr(cv, BULB_ROWS, pal, 0, 0);
  if (extra) for (const [x, y, c] of extra) cv.set(x, y, c);
  return cv.png(1, true);
}

// ───────────────────────── PC 창 아래 장면 ─────────────────────────
const GC = {
  far: "#0f1834", farTop: "#18264a", farSnow: "#2a3c6e",
  fog0: "#111b3a", fog1: "#162248",
  mid: "#101936", midTop: "#1b2950", midSnow: "#2c3e72",
  gnd: "#15214a", gndLo: "#111a3c", snow0: "#26376a", snow1: "#3a4f8c", spark: "#5d72b8",
  ink: "#060a16", roof: "#2c3e72", wall: "#1a2650", wallLo: "#131d40", win: "#ffcf6a", winLo: "#ff9a3c", door: "#0c1229",
  tree: "#0b1329", treeHi: "#1f305a", treeSnow: "#5a6fa6",
};
function groundArt() {
  const W = 275, H = 82;
  const g = canvas(W, H);
  const R = rng(1224);
  const yFar = (x) => 12 + Math.round(1.8 * Math.sin(x / 23) + 1.3 * Math.sin(x / 9 + 1));
  const yMid = (x) => 30 + Math.round(1.6 * Math.sin(x / 15 + 0.4) + 0.7 * Math.sin(x / 5));
  const yG = (x) => Math.round(48 - 4 * Math.exp(-(((x - 62) / 42) ** 2)) - 5 * Math.exp(-(((x - 212) / 46) ** 2)) + 0.8 * Math.sin(x / 11));
  for (let x = 0; x < W; x++) {
    const f = yFar(x), m = yMid(x), n = yG(x);
    for (let y = f; y < H; y++) g.set(x, y, GC.far);
    g.set(x, f, GC.farTop);
    if (dith(x, f) < 0.35) g.set(x, f, GC.farSnow);
    for (let y = f + 2; y < m; y++) {
      const t = 1 - (y - (f + 2)) / Math.max(1, m - f - 2);
      const band = Math.sin((x + y * 3) / 13) * 0.16;
      if (t * 0.6 + band > dith(x, y)) g.set(x, y, t > 0.6 ? GC.fog1 : GC.fog0);
    }
    for (let y = m; y < H; y++) g.set(x, y, GC.mid);
    g.set(x, m, GC.midTop);
    if (dith(x, m) < 0.4) g.set(x, m, GC.midSnow);
    for (let y = m + 4; y < n; y++) { const t = (y - (m + 4)) / Math.max(1, n - m - 4); if (t * 0.45 > dith(x, y)) g.set(x, y, GC.fog0); }
    for (let y = n; y < H; y++) g.set(x, y, y > n + 6 && dith(x, y) < Math.min(0.75, (y - n - 6) / 14) ? GC.gndLo : GC.gnd);
    g.set(x, n, GC.snow1); g.set(x, n + 1, GC.snow0);
    if (dith(x, n + 2) < 0.4) g.set(x, n + 2, GC.snow0);
  }
  for (let i = 0; i < 170; i++) { const x = Math.floor(R() * W); const y = yG(x) + 2 + Math.floor(R() * 30); g.set(x, y, R() < 0.2 ? GC.spark : R() < 0.5 ? GC.snow1 : GC.snow0); }
  // 먼 능선 — 작은 전나무 실루엣
  for (const x of [14, 40, 71, 118, 147, 176, 239, 262]) {
    const b = yFar(x);
    for (let y = 0; y < 5; y++) { const half = Math.floor(y / 2); for (let dx = -half; dx <= half; dx++) g.set(x + dx, b - 5 + y, GC.farTop); }
    g.set(x, b - 6, GC.farSnow);
  }
  // 중간 능선 — 눈 덮인 오두막(불 켜진 창) · 전나무
  const house = (x0, w, h) => {
    const base = Math.max(...Array.from({ length: w }, (_, i) => yMid(x0 + i))) + 1;
    for (let y = base - h; y <= base; y++) for (let x = x0; x < x0 + w; x++) g.set(x, y, y > base - 2 ? GC.wallLo : GC.wall);
    // 지붕 — 두 줄 경사 + 처마 눈
    const rh = Math.ceil(w / 2);
    for (let i = 0; i < rh; i++) for (let x = x0 - 1 + i; x <= x0 + w - i; x++) g.set(x, base - h - 1 - i, i === rh - 1 || x === x0 - 1 + i || x === x0 + w - i ? GC.midSnow : GC.roof);
    for (let x = x0 - 1; x <= x0 + w; x++) g.set(x, base - h - 1, "#7d92c8");
    const wy = base - Math.ceil(h / 2);
    for (let x = x0 + 1; x < x0 + w - 1; x += 3) { g.set(x, wy, GC.win); g.set(x + 1, wy, GC.win); g.set(x, wy + 1, GC.winLo); g.set(x + 1, wy + 1, GC.winLo); }
  };
  const smallPine = (cx, h, base, lights) => {
    for (let y = 0; y < h; y++) {
      const half = Math.floor(((y + 1) / h) * (h * 0.36));
      for (let dx = -half; dx <= half; dx++) g.set(cx + dx, base - h + y, GC.tree);
      if (y % 3 === 2) { g.set(cx - half, base - h + y, GC.treeSnow); if (lights && half > 1) g.set(cx + ((y * 7) % (half * 2 + 1)) - half, base - h + y - 1, BULB[(cx + y) % 4].m); }
    }
    g.set(cx, base - h - 1, lights ? GOLD.l : GC.treeSnow);
    g.set(cx, base, GC.tree);
  };
  for (const [x, w, h] of [[24, 9, 6], [62, 11, 7], [96, 8, 5], [150, 10, 7], [190, 8, 5], [228, 11, 7]]) house(x, w, h);
  for (const x of [38, 52, 80, 112, 134, 168, 206, 248, 262]) smallPine(x, 8 + (x % 5), yMid(x) + 1, x % 2 === 0);
  // 앞 땅 — 전구 단 전나무 · 선물 상자
  for (const x of [44, 86, 196, 236]) smallPine(x, 13 + (x % 4), yG(x) + 1, true);
  const GIFT = ["..y.y..", "...y...", "ooooooo", "oRRyRRo", "oRRyRRo", "oyyyyyo", "oRRyRRo", "ooooooo"];
  const giftAt = (cx, body, rib) => {
    const base = Math.max(yG(cx - 3), yG(cx), yG(cx + 3));
    spr(g, GIFT, { o: GC.ink, R: body, y: rib }, cx - 3, base - 6);
    for (let i = -4; i <= 4; i++) g.set(cx + i, base + 1, GC.snow1);
  };
  giftAt(60, "#b3263a", "#f2c14e"); giftAt(70, "#1f7a48", "#e23d4b"); giftAt(212, "#2c5fae", "#f2c14e"); giftAt(222, "#b3263a", "#ffffff");
  for (let i = 0; i < 90; i++) { const x = Math.floor(R() * W), y = Math.floor(R() * 44); if (y < yFar(x) || R() < 0.3) g.set(x, y, R() < 0.5 ? "#ffffff" : "#dfe8ff"); }
  return g.png(CELL, true);
}
// 양 끝 큰 전나무(34 × 62) — 눈 얹은 단 · 전구 줄 · 오른쪽 나무 꼭대기엔 금별
function treeArt(flip, withStar) {
  const TW = 34, TH = 62;
  const t = canvas(TW, TH);
  const put = (x, y, c) => t.set(flip ? TW - 1 - x : x, y, c);
  const R = rng(flip ? 77 : 41);
  const cx = 4; // 줄기 가운데 — 창 가장자리 쪽(반은 창 밖으로 잘린 느낌)
  const tiers = 6;
  for (let i = 0; i < tiers; i++) {
    const ty = 6 + i * 8, th = 12;
    for (let y = 0; y < th; y++) {
      const half = Math.round((5 + i * 4.2) * ((y + 1) / th));
      for (let x = cx - half; x <= cx + half; x++) put(x, ty + y, GC.tree);
      put(cx + half, ty + y, GC.treeHi);
      if (y === th - 1) for (let x = cx - half + 1; x <= cx + half - 1; x++) if (dith(x, ty + y) < 0.6) put(x, ty + y - 1, GC.treeSnow);
    }
    // 전구 줄 — 단마다 아래로 처지는 곡선
    const half = Math.round(5 + i * 4.2);
    for (let x = cx - half + 2; x <= cx + half - 1; x++) {
      const u = (x - (cx - half)) / (half * 2);
      const y = ty + 6 + Math.round(Math.sin(u * Math.PI) * 3);
      put(x, y, "#2a375a");
      if ((x + i) % 3 === 0) { const b = BULB[Math.floor(R() * 4)]; put(x, y + 1, b.m); put(x, y + 2, b.d); }
    }
  }
  for (let y = 54; y < TH; y++) for (let x = cx - 1; x <= cx + 2; x++) put(x, y, GC.tree);
  if (withStar) { const s = starGrid(4, 1.8, false); for (const [key, c] of s.m) { const [x, y] = key.split(",").map(Number); put(cx + x, 4 + y, c); } }
  else put(cx, 5, GC.treeSnow);
  return t.png(CELL, true);
}
function fadeArt() {
  const f = canvas(4, 4);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (dith(x, y) < (y + 1) / 5) f.set(x, y, "#000000");
  return f.png(CELL, true);
}

// ───────────────────────── 내보내기 ─────────────────────────
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "header-pc.png"), await head(275, 64, 1225, [34, 62]));
writeFileSync(join(OUT, "header-m.png"), await head(160, 64, 1226, [30, 60]));
writeFileSync(join(OUT, "hero.png"), await heroArt());
writeFileSync(join(OUT, "me.png"), await meArt());
for (let i = 0; i < BULB.length; i++) writeFileSync(join(OUT, `bulb-on-${i}.png`), await bulb(bulbPal(BULB[i])));
writeFileSync(join(OUT, "bulb-off.png"), await bulb(BULB_OFF));
writeFileSync(join(OUT, "bulb-flame.png"), await bulb(null, FLASH));
writeFileSync(join(OUT, "ground-pc.png"), await groundArt());
writeFileSync(join(OUT, "tree-l.png"), await treeArt(false, false));
writeFileSync(join(OUT, "tree-r.png"), await treeArt(true, true));
writeFileSync(join(OUT, "fade.png"), await fadeArt());
console.log("ok", OUT);
