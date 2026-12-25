// 📌 카드 배경 「홀리 나이트」(sc_holynight) 봇 · 서버 가로 카드 그림(2026-12-26 운영자 「그래도 신화인데 볼품 없잖아」 — 예전 봇 벌은 트리 · 별 · 눈을 빼서 어두운 언덕만 남았다)
//    절정 순간을 가로 판(240칸 · 칸 5px = 1200px)으로 새로 그린다 — 불 켜진 전나무 · 꼭대기 별빛 · 금빛 나선 · 별 무리 · 별똥별 · 눈밭. 숫자 줄은 눈밭 위
//      level  /레벨 — 트리는 이름과 레벨 숫자 사이(630px)
//      up     레벨업 · 역할 지급(가운데 정렬) — 트리는 오른쪽(630px)
//      list   글이 많은 나머지 카드 — 트리 없이 밤하늘 · 숲 · 눈밭. 카드 높이가 저마다라 아래 끝에 맞춰 깐다(foot, 1150px)
//    만드는 것: lib/cardScenes/sc_holynight.data.js · bot/src/cardScenes/sc_holynight.data.js(같은 파일) — lib/cardScenes/art.js wide 가 카드 종류로 고른다
//    실행: node scripts/gen-holynight-bot.mjs   (사이트 세로 그림은 scripts/gen-holynight-scene.mjs — 트리 그리는 법이 같다)
import { createRequire } from "module";
import { writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const sharp = createRequire(join(ROOT, "package.json"))("sharp");

const SW = 240, PX = 5, TOP = 15, BOT = 68, TH = BOT - TOP, SY = TOP - 3, SR = 6.5;
// 판마다 바뀌는 값 — 높이(칸) · 능선 · 트리 자리(없으면 트리 없는 판) · 글 자리(별 · 빛이 피한다)
const KINDS = {
  level: { sh: 126, hor: 66, tx: 143, text: [[13, 10, 63, 66], [70, 21, 118, 49], [166, 17, 228, 53], [13, 74, 228, 97], [13, 107, 228, 117]] },
  up: { sh: 126, hor: 66, tx: 193, text: [[93, 7, 147, 68], [90, 73, 150, 85], [66, 85, 172, 107], [15, 109, 225, 118]] },
  list: { sh: 230, hor: 204, tx: 0, text: [], foot: true },
};
let SH = 126, HOR = 66, TX = 143, SX = 143, TREE = true, UP = false, AVOID = new Set();
function setup(name) {
  const q = KINDS[name];
  SH = q.sh; HOR = q.hor; TREE = !!q.tx; TX = SX = q.tx || 143; UP = name === "up"; AVOID = new Set();
  for (const [x0, y0, x1, y1] of q.text) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) AVOID.add(x + "," + y);
}

function grid(w, h) {
  const m = new Map();
  const key = (x, y) => x + "," + y;
  return {
    w, h, m,
    put(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h && c) m.set(key(x, y), c); },
    get(x, y) { return m.get(key(x, y)); },
    has(x, y) { return m.has(key(x, y)); },
  };
}
function over(dst, src) { for (const [k, c] of src.m) { const [x, y] = k.split(",").map(Number); dst.put(x, y, c); } return dst; }
const inPoly = (px, py, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c; } return c; };
const TONE = {
  r0: "#3f0a14", r1: "#8a1626", r2: "#c42a36", r3: "#ec5050", r4: "#ff9c8c",
  g0: "#0a2618", g1: "#174a30", g2: "#256f42", g3: "#3f9c58", g4: "#86d27e",
  y0: "#4a2c06", y1: "#a0601a", y2: "#e0a030", y3: "#ffd060", y4: "#fff3b8",
  w0: "#34405e", w1: "#8a9cc0", w2: "#c4d4ec", w3: "#e8f1ff", w4: "#ffffff",
  i0: "#0c2c4c", i1: "#2a68a4", i2: "#54a4e0", i3: "#9cd6ff", i4: "#e0f6ff",
  p0: "#4a1036", p1: "#a02a6e", p2: "#e0509a", p3: "#ff8cc4", p4: "#ffd0e6",
};
const hexOf = (c) => TONE[c] || c;
const C = {
  sky: ["#04070d", "#060a13", "#08101b", "#0a1522", "#0c1a29", "#0f2030"],
  far: "#0b1a20", farSnow: "#1a2c3a",
  hill: "#0d1524", hillD: "#0b111c", crest: "#24314a", crest2: "#18233a", glint: "#3c4d6e",
  t0: "#03100b", t1: "#0a2417", t2: "#11331f", t3: "#1a4a2b", t4: "#2a6a3c",
  snow: "#6f84a8", snowHi: "#a9bcd8", trunk: "#2a1a10",
  wire: "#2c2312", wireLit: "y2",
  star: "#3a2e14", starHi: "#5c4920",
  flake: "#9fb2d0", flakeHi: "#e8f1ff",
};
const free = (x, y) => !AVOID.has(Math.round(x) + "," + Math.round(y));
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const rnd = (s) => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const TIERS = [[0, 0.2, 6], [0.12, 0.36, 10], [0.27, 0.53, 14], [0.43, 0.7, 18], [0.58, 0.86, 21], [0.73, 1, 24]].map(([a, b, w]) => [TOP + a * TH, TOP + b * TH, w]);
function tierOf(px, py) {
  for (let i = TIERS.length - 1; i >= 0; i--) {
    const [t0, t1, W] = TIERS[i];
    if (py < t0 || py > t1 + 1.6) continue;
    const half = 1.2 + ((Math.min(py, t1) - t0) / (t1 - t0)) * W, dx = px - TX;
    if (Math.abs(dx) > half) continue;
    const k = Math.abs(Math.sin((dx / W) * Math.PI * (2 + i * 0.5)));
    if (py > t1 - 0.4 + 1.8 * k) continue;
    return { i, t0, t1, W, half, dx };
  }
  return null;
}
function treeMask() { const m = new Set(); for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) if (tierOf(x + 0.5, y + 0.5)) m.add(x + "," + y); return m; }
// rim — 절정에 별빛이 왼쪽 가장자리에 금빛으로 맺힘(2 진하게 · 1 옅게) · par — 두 칸마다 자리 바꿔 반짝
function tree(rim = 0, par = 0) {
  const g = grid(SW, SH);
  // 줄기 · 발치 눈 더미
  for (let y = BOT - 2; y <= BOT + 3; y++) for (let x = TX - 2; x <= TX + 2; x++) g.put(x, y, x < TX ? "#3a2616" : C.trunk);
  for (let x = TX - 12; x <= TX + 12; x++) { const h = 2.6 * Math.cos(((x - TX) / 12) * (Math.PI / 2)); for (let y = Math.round(BOT + 3 - h); y <= BOT + 3; y++) g.put(x, y, y === Math.round(BOT + 3 - h) ? C.snow : C.crest); }
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
    const q = tierOf(x + 0.5, y + 0.5);
    if (!q) continue;
    const { i, t0, t1, half, dx } = q, py = y + 0.5;
    const under = i > 0 && py < t0 + 3;
    const f = dx / half, edge = half - Math.abs(dx);
    let c;
    if (dx < 0 && edge < 1.5 && py < t1 - 1 && !under) c = py < t0 + (t1 - t0) * 0.5 ? C.snowHi : C.snow;
    else if (py > t1 - 1.3 && f < 0.25 && Math.abs(Math.sin((dx / q.W) * Math.PI * (2 + i * 0.5))) < 0.35) c = C.snow;
    else if (under) c = C.t1;
    else {
      const hatch = (x * 2 + y * 3) % 13 === 0;
      c = f < -0.35 ? (hatch ? C.t4 : C.t3) : f > 0.45 ? (hatch ? C.t2 : C.t1) : hatch ? C.t3 : C.t2;
    }
    if (rim && dx < 0 && edge < 1.2 && (x + y + par) % 2 === 0) c = rim > 1 ? "y3" : "y2";
    g.put(x, y, c);
  }
  // 외곽 — 바깥 한 칸 짙은 초록
  const add = [];
  for (const [k] of g.m) { const [x, y] = k.split(",").map(Number); for (const [a, b] of [[1, 0], [-1, 0], [0, -1]]) if (!g.has(x + a, y + b) && y + b < BOT) add.push([x + a, y + b]); }
  for (const [x, y] of add) g.put(x, y, C.t0);
  return g;
}
function bulbs() {
  const out = [], wire = [];
  const LIT = ["r", "y", "i", "p", "g"];
  let n = 0;
  [...TIERS.slice(1)].reverse().forEach(([t0, t1, W]) => {
    const y0 = t0 + (t1 - t0) * 0.4, x0 = TX - W * 0.85, x1 = TX + W * 0.85;
    for (let x = x0; x <= x1; x += 1) {
      const u = (x - x0) / (x1 - x0);
      const y = Math.round(y0 + u * (t1 - t0) * 0.36 + 2.4 * Math.sin(u * Math.PI));
      const xx = Math.round(x);
      if (!tierOf(xx + 0.5, y + 0.5)) continue;
      const step = Math.round(x - x0);
      if (step % 5 === 2) out.push({ x: xx, y, L: LIT[n++ % 5] });
      else wire.push({ x: xx, y });
    }
  });
  out.sort((a, b) => b.y - a.y || a.x - b.x);
  return { out, wire };
}
const DIM = { r: "#4a1820", y: "#4a3a18", i: "#16304a", p: "#44183a", g: "#163a22" };
function drawBulb(g, b, lit) {
  if (!lit) { g.put(b.x, b.y, DIM[b.L]); return; }
  g.put(b.x, b.y, lit > 2 ? "w4" : b.L + "4");
  if (lit > 1) for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!g.get(b.x + a, b.y + c)?.startsWith(b.L)) g.put(b.x + a, b.y + c, b.L + "2");
}
const star8 = (px, py, R, r) => { const P = []; for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 8, q = i % 2 ? r : i % 4 === 0 ? R : R * 0.58; P.push([SX + q * Math.cos(a), SY + q * Math.sin(a)]); } return inPoly(px, py, P); };
function star(g, lit) {
  const lv = lit === true ? 2 : lit || 0;
  for (let y = SY - 9; y <= SY + 9; y++) for (let x = SX - 9; x <= SX + 9; x++) {
    if (!star8(x + 0.5, y + 0.5, SR, SR * 0.4)) continue;
    const lt = x < SX && y < SY + 1;
    g.put(x, y, lv > 1 ? (lt ? "y4" : x < SX || y < SY ? "y3" : "y2") : lv ? (lt ? "y3" : x < SX || y < SY ? "y2" : "y1") : lt ? C.starHi : C.star);
  }
  if (lv > 1) g.put(SX, SY, "w4");
}
const plus = (g, x, y, c1, c2, big = false) => { if (!free(x, y) || !free(x - 2, y) || !free(x + 2, y) || !free(x, y - 2) || !free(x, y + 2)) return; g.put(x, y, c1); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.put(x + a, y + b, c2); if (big) for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) g.put(x + a, y + b, c2); };
const bay = (x, y) => (BAYER[((y % 4) + 4) % 4][((x % 4) + 4) % 4] + 0.5) / 16;

function scene(name) {
  setup(name);
  const g = grid(SW, SH);
  // 하늘 — 별빛이 번지는 동심 띠(디더). 별에서 멀수록 밤 남색
  const NIGHT = ["#04070d", "#070d19", "#0a1322", "#0d1a2c", "#112338", "#162d45"];
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, t) => "#" + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, "0")).join(""), STEPS = 9;
  const glow = (c, t) => (t < 0.45 ? mix(c, "#4a3f3c", t / 0.45 * 0.8) : mix(mix(c, "#4a3f3c", 0.8), "#e0ac4c", (t - 0.45) / 0.55));
  for (let y = 0; y < HOR + 10; y++) for (let x = 0; x < SW; x++) {
    const f = Math.min(0.999, y / (HOR + 4)) * (NIGHT.length - 1), i = Math.floor(f);
    let c = NIGHT[i + (f - i > bay(x, y) ? 1 : 0)];
    const d = Math.hypot((x - SX) * 0.8, y - SY), q = !TREE ? 0 : Math.max(0, 1 - d / 62) ** 2.3 * STEPS, j = Math.floor(q), k = Math.min(STEPS, j + (q - j > bay(x + 1, y + 2) ? 1 : 0));
    g.put(x, y, k ? glow(NIGHT[i], k / STEPS) : c);
  }
  if (!TREE) for (let k = 0; k < 150; k++) { const x = Math.floor(rnd(k + 2000) * SW), y = Math.floor(rnd(k + 2100) * (HOR - 16)); g.put(x, y, rnd(k + 2400) > 0.9 ? "#7f97bd" : "#2f4262"); } // 목록 카드 — 글 줄 뒤라 작고 옅은 별만
  // 은하수 — 왼쪽 위에서 오른쪽으로 비낀 별 띠 + 흩어진 별
  if (TREE) for (let k = 0; k < 330; k++) {
    const u = rnd(k + 2000), v = (rnd(k + 2100) + rnd(k + 2200) + rnd(k + 2300)) / 1.5 - 1, x = Math.floor(u * SW), y = Math.floor(6 + 26 * (1 - Math.abs(u - 0.5) * 0.9) * 0.5 + v * 20 + (u - 0.5) * -14);
    if (y < 0 || y > HOR - 14 || !free(x, y) || Math.hypot(x - SX, y - SY) < 17) continue;
    g.put(x, y, rnd(k + 2400) > 0.86 ? "#dfe9fb" : rnd(k + 2500) > 0.5 ? "#7f97bd" : "#3f557a");
  }
  if (TREE) for (const [x, y] of [[8, 6], [66, 8], [92, 13], [112, 6], [178, 8], [198, 5], [232, 12], [233, 44], [68, 58], [108, 56]]) { if (!free(x, y)) continue; g.put(x, y, "#ffffff"); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (free(x + a, y + b)) g.put(x + a, y + b, "#8fa8cf"); }
  // 별똥별 — 오른쪽 위
  const MX = UP ? 66 : 224, MY = 4, met = (k) => [MX - k, MY + Math.round(k * 0.5)];
  if (TREE) for (let k = -2; k < 27; k++) { const [x, y] = met(k); for (let j = -3; j <= 3; j++) if (free(x, y + j)) { const f = Math.min(0.999, (y + j) / (HOR + 4)) * (NIGHT.length - 1); g.put(x, y + j, NIGHT[Math.max(0, Math.floor(f))]); } }
  if (TREE) for (let k = 0; k < 24; k++) { const [x, y] = met(k); if (!free(x, y)) break; g.put(x, y, k < 5 ? "#ffffff" : k < 11 ? "#cfe0fb" : k < 17 ? "#7f97bd" : "#3f557a"); if (k < 7) g.put(x, y + 1, k < 3 ? "#cfe0fb" : "#7f97bd"); }
  // 먼 숲 두 겹 — 트리 쪽은 낮게 비켜 선다
  const firs = (n, gap, hMin, hAdd, base, body, tip, sd) => { for (let k = 0; k < n; k++) {
    const cx = k * gap + rnd(k + sd) * gap - 2, near = TREE ? Math.min(1, Math.abs(cx - TX) / 46) : 1, h = (hMin + rnd(k + sd + 20) * hAdd) * (0.45 + 0.55 * near), b = base;
    for (let y = Math.floor(b - h); y <= b; y++) { const lay = ((y - (b - h)) % 4) / 4, w = ((y - (b - h)) / h) * (1.6 + h * 0.2) + lay * 0.9; for (let x = Math.ceil(cx - w); x <= cx + w; x++) { const top = y - (b - h) < 1.6, snow = (y - Math.floor(b - h)) % 4 === 3 && x < cx - w + 1.8, near2 = TREE && Math.abs(cx - TX) < 52; g.put(x, y, top || snow ? (near2 ? "#4d4a48" : tip) : body); } } } };
  firs(44, 5.6, 9, 7, HOR + 1, "#0c1c28", "#21384c", 3); firs(26, 9.6, 12, 8, HOR + 4, "#081520", "#2c4560", 61);
  // 눈밭 — 능선 세 겹, 트리 둘레는 금빛 불빛(디더). 숫자 자리(75칸 아래)는 결을 줄여 깨끗하게
  const ridge = (x, o, a, m) => HOR + o + a * Math.sin(x * 0.03 + m) + 0.9 * Math.sin(x * 0.085 + m * 2);
  const SNOW = ["#2a3f60", "#223452", "#1b2a45", "#152138", "#101a2e", "#0d1526"], GOLD = [null, "#3a3a4a", "#5c4c3c", "#8a6a3a", "#c49a4c", "#ffe09a"];
  for (let x = 0; x < SW; x++) {
    const r1 = Math.round(ridge(x, 2.5, 1.4, 0.6)), r2 = Math.round(ridge(x, 5.5, 1.6, 2.4)), r3 = Math.round(ridge(x, 36, 2, 4.2));
    for (let y = r1; y < SH; y++) {
      const f = Math.min(0.999, (y - HOR) / 34) * (SNOW.length - 1), i = Math.max(0, Math.floor(f)); let c = SNOW[Math.min(SNOW.length - 1, i + (f - i > bay(x, y) ? 1 : 0))];
      if (y === r1) c = "#4d6890"; else if (y === r2) c = "#3d5578"; else if (y >= r3) c = y === r3 ? "#1c2c48" : y > r3 + 9 ? "#090f1c" : "#0b1322";
      const e = 1 - Math.hypot((x - TX) / 66, (y - BOT - 2) / (y < BOT + 2 ? 8 : 8)); if (TREE && e > 0 && y < r3) { const q = e ** 1.25 * 5.2 + (y === r1 || y === r2 ? 0.9 : 0), j = Math.floor(q), k = Math.min(5, j + (q - j > bay(x + 2, y + 1) ? 1 : 0)); if (GOLD[k]) c = GOLD[k]; }
      g.put(x, y, c);
    }
  }
  for (let k = 0; k < 40; k++) { const x = Math.floor(rnd(k + 300) * SW), y = HOR + 6 + Math.floor(rnd(k + 400) * 50); if (free(x, y)) g.put(x, y, TREE && Math.abs(x - TX) < 46 && y < 80 ? "#ffe9b0" : "#6f8ab4"); }
  if (!TREE) return g;
  // 나선 — 뒤쪽(트리 뒤) → 트리 → 앞쪽
  const mask = treeMask(), path = []; const TURNS = 3.25, y0 = BOT + 1, H = BOT + 1 - (SY + 2);
  for (let s = 0; s <= 1; s += 0.0012) { const ph = s * Math.PI * 2 * TURNS + 0.9, q = (1 - s) ** 0.9 * 31 + 1.5; path.push([SX + 0.5 + Math.sin(ph) * q, y0 - s * H + Math.cos(ph) * ((1 - s) * 5.2 + 0.8), Math.cos(ph) > 0, s]); }
  const ribbon = (front, upTo = 1) => path.forEach(([x, y, f, s], i) => { if (f !== front || s > upTo) return; const X = Math.round(x), Y = Math.round(y); if (!free(X, Y)) return; if (!front) { if (!mask.has(X + "," + Y)) g.put(X, Y, "#a0701e"); return; } if (g.get(X, Y + 1) !== "w4") g.put(X, Y + 1, s < 0.06 ? "y1" : "y2"); g.put(X, Y, Math.floor(i / 9) % 5 === 0 ? "w4" : "y4"); });
  ribbon(false);
  over(g, tree(2, 0));
  const { out: B, wire } = bulbs(); wire.forEach((w) => g.put(w.x, w.y, "y1")); B.forEach((b, i) => drawBulb(g, b, 2));
  ribbon(true);
  for (let x = TX - 17; x <= TX + 17; x++) { const h = 3.6 * Math.cos(((x - TX) / 17) * (Math.PI / 2)), t = Math.round(BOT + 4 - h); for (let y = t; y <= BOT + 4; y++) g.put(x, y, y === t ? "#fff0c0" : y === t + 1 ? "#f0c878" : (x + y) % 3 ? "#c49a5c" : "#d8b070"); }
  ribbon(true, 0.07);
  // 금가루 — 나선에서 흩어지는 빛
  for (let k = 0; k < 70; k++) { const [px, py, , s0] = path[Math.floor(rnd(k + 1500) * path.length)], x = Math.round(px + (rnd(k + 1600) - 0.5) * 13), y = Math.round(py + (rnd(k + 1700) - 0.3) * 6); if (free(x, y) && !mask.has(x + "," + y) && y < BOT) g.put(x, y, k % 3 ? "#e0a030" : "#fff3b8"); }
  // 별 — 큰 별 + 긴 빛살(가로가 더 길다) + 끊어진 고리
  const ray = (dx, dy, len, from) => { for (let k = from; k <= len; k++) { const x = SX + dx * k, y = SY + dy * k; if (!free(x, y)) continue; const u = k / len; if (u > 0.72 && k % 2) continue; g.put(x, y, u < 0.3 ? "w4" : u < 0.6 ? "y4" : "y3"); if (u < 0.28 && dx && !dy) { g.put(x, y - 1, "y3"); g.put(x, y + 1, "y3"); } if (u < 0.28 && dy && !dx && dy < 0) { g.put(x - 1, y, "y3"); g.put(x + 1, y, "y3"); } } };
  ray(1, 0, 34, 6); ray(-1, 0, 34, 6); ray(0, -1, 12, 6); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) ray(a, b, 11, 4);
  for (let a = 0; a < 360; a += 2) { if (Math.floor((a + 9) / 18) % 2) continue; const x = Math.round(SX + 16 * Math.cos((a * Math.PI) / 180)), y = Math.round(SY + 16 * Math.sin((a * Math.PI) / 180)); if (free(x, y) && !mask.has(x + "," + y)) g.put(x, y, "#e0a030"); }
  star(g, 2);
  // 금빛 눈 — 별 둘레에 많고 멀수록 흰 눈
  for (let k = 0; k < 150; k++) { const x = Math.floor(rnd(k + 700) * SW), y = Math.floor(rnd(k + 760) * (HOR - 3)), d = Math.hypot(x - SX, y - SY), gold = rnd(k + 820) < Math.max(0.06, 1.15 - d / 60); if (!free(x, y) || mask.has(x + "," + y) || d < 9) continue; if (rnd(k + 900) > 0.86) plus(g, x, y, gold ? "y4" : "#ffffff", gold ? "y2" : "#7f97bd"); else g.put(x, y, gold ? "y3" : "#a9bcd8"); }
  return g;
}

// 칸 그림 → 칸 하나 = 5px 팔레트 PNG. 줄인 뒤에도 색이 그대로인지 되읽어 본다(256색 안)
async function pngOf(g) {
  const raw = Buffer.alloc(SW * SH * 4);
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { const c = g.get(x, y); if (!c) throw new Error(`빈 칸 ${x},${y}`); raw.writeUInt32BE(((parseInt(hexOf(c).slice(1), 16) << 8) | 255) >>> 0, (y * SW + x) * 4); }
  const big = await sharp(raw, { raw: { width: SW, height: SH, channels: 4 } }).resize(SW * PX, SH * PX, { kernel: "nearest" }).raw().toBuffer();
  const png = await sharp(big, { raw: { width: SW * PX, height: SH * PX, channels: 4 } }).png({ compressionLevel: 9, palette: true, effort: 10, colours: 256, dither: 0 }).toBuffer();
  if (Buffer.compare(await sharp(png).ensureAlpha().raw().toBuffer(), big) !== 0) throw new Error("팔레트 PNG 가 원본 색과 다르다(색이 256개를 넘었나)");
  return png;
}

const wide = [];
let first = "";
for (const name of Object.keys(KINDS)) {
  const png = await pngOf(scene(name)), uri = "data:image/png;base64," + png.toString("base64");
  if (name === "level") first = uri;
  wide.push(`  ${name}: { h: ${SH * PX}, foot: ${!!KINDS[name].foot}, src: ${name === "level" ? "png" : JSON.stringify(uri)} },`);
  console.log(name, SW * PX + "x" + SH * PX, (png.length / 1024).toFixed(1) + "KB");
}
const text = `// 📌 카드 배경 「sc_holynight」 그림(봇 · 서버 이미지 카드용) — scripts/gen-holynight-bot.mjs 가 만든다(손으로 고치지 말 것).
//    가로 카드 전용 판 셋(칸 5px · 폭 1200) — wide.level: /레벨 · wide.up: 레벨업 · 역할 지급 · wide.list: 나머지(foot — 카드 아래 끝에 맞춘다)
//    lib/cardScenes/art.js 만 읽는다(화면 · lib/botCards.js 는 import 하지 않는다). lib 와 bot/src 의 이 파일은 같은 파일이다
export const cw = 240;
export const ch = 126;
export const cell = 1.5;
export const px = 5;
export const png = ${JSON.stringify(first)};
export const wide = {
${wide.join("\n")}
};
`;
for (const d of ["lib", "bot/src"]) writeFileSync(join(ROOT, d, "cardScenes", "sc_holynight.data.js"), text);
