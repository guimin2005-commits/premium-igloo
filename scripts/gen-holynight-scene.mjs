// 📌 카드 배경 「홀리 나이트」(sc_holynight) 그림 원본 — 크리스마스 신화(2026-11-03 시안 · GIF, 2026-12-17 이식). 눈 내리는 밤 언덕의 큰 전나무.
//    시안 .claude/mockups/christmas/holynight.mjs(anim · frame)를 그대로 옮겼다 — 그림을 고칠 땐 시안과 같이.
//    이야기(신화 빌드업): 평소(불 꺼진 전나무 · 눈) → 모임(눈송이가 나선으로 트리를 감아 오름) → 켜짐(아래부터 전구) → 절정(꼭대기 별 · 빛살 · 고리 · 금빛 눈) → 흩어짐(금가루 · 전구가 잦아듦) → 평소
//    120 × 186칸(1칸 = 사이트 3px) · 한 바퀴 N = 144칸 × STEP 120ms = 17.28초(평소 0~23 · 모임 24 · 켜짐 48 · 절정 84 · 흩어짐 100 · 평소 132)
//    글 자리(TEXT_CELLS): 테스트 사이트 카드(PC 1440 · 폰 390 — 배경을 낀 카드)에서 잰 글 · 아이콘 · 막대 · 칩 네모 + 둘레 1칸(2026-12-17 다시 잼). 별 · 눈 · 금가루 · 빛살이 피한다
//    실행: node scripts/gen-holynight-scene.mjs   (그림을 고치면 다시 돌리고 node scripts/gen-card-scenes.mjs 도)
//    만드는 것(public/card-scenes/):
//      sc_holynight.png        멈춘 그림(360 × 558 · 칸 3px) — 움직임 줄이기(시안 「평소」 장면)
//      sc_holynight-base.png   바탕(하늘 · 별 · 숲 · 언덕 · 불 꺼진 트리 — 120 × 186 · 칸 1px)
//      sc_holynight-live.webp  움직이는 겹(바탕과 다른 칸만 · 투명 · 칸 1px · N칸 · STEP ms · 무한 반복)
//    겹 순서: base → live (app/components/SceneBack — meta.anim)
//    + assets/card-scenes/sc_holynight-bot.png — 봇 · 서버 가로 카드 원본(scripts/gen-card-scenes.mjs). 하늘 · 먼 숲 · 언덕만(트리 · 별 · 눈은 가로 카드 글 줄에 걸려서 뺀다)
import { createRequire } from "module";
import { writeFileSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const sharp = createRequire(join(ROOT, "package.json"))("sharp");

export const SW = 120, SH = 186, CELL = 3;
export const N = 144, STEP = 120;
export const FOOT = "#0b111c";
export const BG = "#04070d";
const HOR = 101; // 언덕 능선 바탕 높이

// ───────── 칸 그림판(시안 xm.mjs · season3/px.mjs 와 같은 규칙 — 좌표 반올림 · 밖은 버림) ─────────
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
// 색 이름(글자 = 재료 · 숫자 0 외곽 ~ 4 빛 — 시안 XM 그대로) — 전구 · 금빛 · 흰 빛. 그 밖은 #hex 그대로
const TONE = {
  r0: "#3f0a14", r1: "#8a1626", r2: "#c42a36", r3: "#ec5050", r4: "#ff9c8c",
  g0: "#0a2618", g1: "#174a30", g2: "#256f42", g3: "#3f9c58", g4: "#86d27e",
  y0: "#4a2c06", y1: "#a0601a", y2: "#e0a030", y3: "#ffd060", y4: "#fff3b8",
  w0: "#34405e", w1: "#8a9cc0", w2: "#c4d4ec", w3: "#e8f1ff", w4: "#ffffff",
  i0: "#0c2c4c", i1: "#2a68a4", i2: "#54a4e0", i3: "#9cd6ff", i4: "#e0f6ff",
  p0: "#4a1036", p1: "#a02a6e", p2: "#e0509a", p3: "#ff8cc4", p4: "#ffd0e6",
};
export const hexOf = (c) => TONE[c] || c;

// 밤 색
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
// 글 자리 — [x0, y0, x1, y1](장면 칸, 양끝 포함 · 둘레 1칸 포함). PC 1440(카드 378.66 × 641) · 폰 390(350 × 600) 두 카드를 합친 것
//   잰 방법: .claude/mockups/christmas/port/measure.mjs(시안 holynight-gif.mjs MEASURE — 글자 범위 · svg · 둥근 칸, 장면 칸 = 카드 폭 / 120)
const TEXT_CELLS = [
  [19, 18, 28, 29], [44, 12, 68, 24], [48, 26, 59, 33], [57, 26, 64, 33], [63, 26, 67, 33], [65, 26, 72, 33], [79, 26, 88, 33], [86, 26, 93, 33], [91, 26, 96, 33], [7, 55, 25, 61],
  [7, 59, 44, 84], [21, 85, 39, 94], [7, 108, 41, 115], [76, 108, 82, 115], [80, 108, 88, 115], [86, 108, 96, 115], [94, 108, 106, 115], [104, 108, 112, 115], [13, 135, 29, 142], [38, 135, 55, 142],
  [68, 135, 77, 142], [93, 135, 102, 142], [7, 154, 21, 161], [7, 161, 55, 174], [53, 167, 60, 173], [7, 177, 23, 183], [7, 183, 26, 192], [43, 177, 59, 183], [43, 183, 51, 192], [50, 185, 55, 191],
  [79, 177, 95, 183], [79, 183, 90, 192], [89, 185, 97, 191], [7, 7, 40, 40], [12, 12, 35, 35], [44, 25, 75, 34], [76, 25, 100, 34], [7, 102, 112, 107], [7, 102, 59, 107], [59, 178, 63, 182],
  [17, 16, 25, 26], [40, 10, 61, 20], [44, 23, 56, 30], [55, 23, 61, 30], [61, 23, 65, 30], [63, 23, 70, 30], [78, 23, 88, 30], [86, 23, 93, 30], [91, 23, 97, 30], [5, 51, 24, 57],
  [5, 55, 40, 79], [20, 81, 39, 90], [5, 106, 41, 113], [75, 106, 82, 113], [80, 106, 88, 113], [86, 106, 96, 113], [94, 106, 107, 113], [105, 106, 114, 113], [11, 135, 28, 142], [37, 135, 55, 142],
  [68, 135, 78, 142], [95, 135, 104, 142], [5, 156, 20, 163], [5, 163, 57, 177], [55, 169, 62, 176], [5, 180, 22, 187], [5, 187, 25, 196], [43, 180, 59, 187], [43, 187, 51, 196], [50, 189, 56, 196],
  [80, 180, 97, 187], [80, 187, 92, 196], [91, 189, 100, 196], [5, 5, 37, 37], [9, 9, 33, 33], [40, 21, 74, 32], [75, 21, 100, 32], [5, 99, 114, 104], [5, 99, 59, 104], [59, 182, 63, 186],
];
export const AVOID_KEYS = (() => { const s = new Set(); for (const [x0, y0, x1, y1] of TEXT_CELLS) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) s.add(x + "," + y); return s; })();
let AVOID = AVOID_KEYS;
const free = (x, y) => !AVOID.has(Math.round(x) + "," + Math.round(y));
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const rnd = (s) => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ───────── 바탕: 하늘(디더 띠) · 별 · 먼 숲 · 언덕 ─────────
//   stars: false — 봇 벌(별 없이)
function base({ stars = true } = {}) {
  const g = grid(SW, SH);
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
    if (y > HOR + 12) { g.put(x, y, C.hillD); continue; }
    const f = Math.min(1, y / (HOR + 4)) * (C.sky.length - 1);
    const i = Math.floor(f), fr = f - i;
    g.put(x, y, C.sky[Math.min(C.sky.length - 1, i + (fr * 16 > BAYER[y % 4][x % 4] ? 1 : 0))]);
  }
  // 별 — 작은 점, 드문드문 큰 별(+)
  if (stars) {
    for (let k = 0; k < 46; k++) {
      const x = Math.floor(rnd(k) * SW), y = Math.floor(rnd(k + 99) * 82);
      if (free(x, y)) g.put(x, y, rnd(k + 7) > 0.7 ? "#9cb2d4" : "#4e6488");
    }
    for (const [x, y] of BIG_STARS) { if (!free(x, y)) continue; g.put(x, y, "#c8d8f0"); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.put(x + a, y + b, "#4e6488"); }
  }
  // 먼 숲 — 눈 얹은 전나무 실루엣 띠
  for (let k = 0; k < 26; k++) {
    const cx = k * 5 + rnd(k + 3) * 4 - 2, h = 7 + rnd(k + 21) * 9, b = HOR + 2;
    for (let y = Math.floor(b - h); y <= b; y++) {
      const w = ((y - (b - h)) / h) * (2.2 + h * 0.18);
      for (let x = Math.floor(cx - w); x <= cx + w; x++) {
        if (x < 0 || x >= SW) continue;
        const tip = y - (b - h) < 1.5 || (Math.abs(x - (cx - w)) < 1 && (y % 3 === 0));
        g.put(x, y, tip ? C.farSnow : C.far);
      }
    }
  }
  // 언덕 — 두 겹 능선(뒤 · 앞), 능선 한 칸 밝게, 드문 눈 반짝
  const ridge = (x, o, a) => HOR + o + a * Math.sin(x * 0.055 + o) + 1.4 * Math.sin(x * 0.16 + o * 2);
  for (let x = 0; x < SW; x++) {
    const r1 = Math.round(ridge(x, 1, 2.2)), r2 = Math.round(ridge(x, 6, 3));
    for (let y = r1; y < SH; y++) g.put(x, y, y === r1 ? C.crest2 : C.hill);
    for (let y = r2; y < SH; y++) g.put(x, y, y === r2 ? C.crest : y < r2 + 3 && (x + y) % 5 === 0 ? C.crest2 : y > HOR + 14 ? C.hillD : C.hill);
  }
  for (let k = 0; k < 18; k++) { const x = Math.floor(rnd(k + 300) * SW), y = HOR + 8 + Math.floor(rnd(k + 400) * 22); if (g.get(x, y) !== C.crest) g.put(x, y, C.crest2); }
  return g;
}
const BIG_STARS = [[14, 8], [58, 6], [104, 12], [36, 40], [70, 30]];

// ───────── 큰 전나무(오른쪽 띠) ─────────
const TX = 91, TOP = 49, BOT = 103;
const TH = BOT - TOP;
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

// 전구 줄 — 층마다 왼쪽 위 → 오른쪽 아래로 처지는 줄. 전구 자리(아래 층부터 켜지는 순서)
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
// lit — 0 꺼짐 · 1 켜짐 · 2 빛(둘레 한 칸) · 3 막 켜짐(흰 칸)
function drawBulb(g, b, lit) {
  if (!lit) { g.put(b.x, b.y, DIM[b.L]); return; }
  g.put(b.x, b.y, lit > 2 ? "w4" : b.L + "4");
  if (lit > 1) for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!g.get(b.x + a, b.y + c)?.startsWith(b.L)) g.put(b.x + a, b.y + c, b.L + "2");
}
// 꼭대기 별 — 여덟 갈래
const SX = TX, SY = TOP - 3, SR = 6.5;
const star8 = (px, py, R, r) => { const P = []; for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 8, q = i % 2 ? r : i % 4 === 0 ? R : R * 0.58; P.push([SX + q * Math.cos(a), SY + q * Math.sin(a)]); } return inPoly(px, py, P); };
// lit — true · 2 다 켜짐, 1 반쯤(켜지기 직전 깜빡 · 꺼지는 중)
function star(g, lit) {
  const lv = lit === true ? 2 : lit || 0;
  for (let y = SY - 9; y <= SY + 9; y++) for (let x = SX - 9; x <= SX + 9; x++) {
    if (!star8(x + 0.5, y + 0.5, SR, SR * 0.4)) continue;
    const lt = x < SX && y < SY + 1;
    g.put(x, y, lv > 1 ? (lt ? "y4" : x < SX || y < SY ? "y3" : "y2") : lv ? (lt ? "y3" : x < SX || y < SY ? "y2" : "y1") : lt ? C.starHi : C.star);
  }
  if (lv > 1) g.put(SX, SY, "w4");
}
// 빛살 · 고리(절정) — s 빛살 길이 몫 · R 고리 반지름(0 이면 없음) · lv 밝기(2 → 0 잦아듦)
function burst(g, s = 1, R = 10 * s, lv = 2) {
  const P = lv > 1 ? ["w4", "y4", "y3"] : lv ? ["y4", "y3", "y2"] : ["y3", "y2", "y1"];
  const L = Math.round(14 * s);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 7; k <= (dy < 0 ? L - 4 : L); k++) if (free(SX + dx * k, SY + dy * k)) g.put(SX + dx * k, SY + dy * k, k < 10 ? P[0] : k < 13 ? P[1] : P[2]);
  for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) for (let k = 5; k <= Math.round(9 * s); k++) if (free(SX + dx * k, SY + dy * k)) g.put(SX + dx * k, SY + dy * k, k < 7 ? P[1] : P[2]);
  if (R > 0) for (let a = 0; a < 360; a += 4) { if (Math.floor(a / 12) % 2) continue; const x = Math.round(SX + R * Math.cos((a * Math.PI) / 180)), y = Math.round(SY + R * Math.sin((a * Math.PI) / 180)); if (free(x, y) && !g.get(x, y)?.startsWith("w")) g.put(x, y, P[2]); }
}
const plus = (g, x, y, c1, c2, big = false) => { if (!free(x, y) || !free(x - 2, y) || !free(x + 2, y) || !free(x, y - 2) || !free(x, y + 2)) return; g.put(x, y, c1); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.put(x + a, y + b, c2); if (big) for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) g.put(x + a, y + b, c2); };
// 발치 불빛 — 트리 아래 눈 능선 · 눈 더미에만 금빛 칸(디더, 막대 · 글 자리 위로는 안 내려감)
function footLight(g, warm) {
  for (let y = BOT - 2; y < BOT + 5; y++) for (let x = TX - 30; x <= TX + 28; x++) {
    const c = g.get(x, y); if (!free(x, y) || !(c === C.crest || c === C.crest2 || c === C.snow)) continue;
    const e = ((x - TX) / 28) ** 2 + ((y - BOT - 2) / 5) ** 2; if (e > 1) continue;
    if ((1 - e) * 16 * warm <= BAYER[y % 4][x % 4]) continue;
    g.put(x, y, c === C.snow ? (warm > 0.9 ? "y2" : "#9a7a3e") : warm > 0.9 && e < 0.4 ? "#9a7a3e" : "#5a4a2c");
  }
}

// ───────── 멈춘 그림 — 시안 frame("rest") 그대로(불 꺼진 트리 · 내리는 눈) ─────────
function snowfall(g, t, { gold = 0, skipTree = null, count = 34 } = {}) {
  for (let k = 0; k < count; k++) {
    const sp = 0.6 + rnd(k + 50) * 0.6, x0 = rnd(k + 10) * SW, y = ((rnd(k + 30) + t * sp * 2) % 1) * (SH - 10);
    const x = Math.round(x0 + 2 * Math.sin(y * 0.08 + k));
    const yy = Math.round(y);
    if (skipTree && skipTree.has(x + "," + yy)) continue;
    const big = rnd(k + 70) > 0.78;
    const g1 = gold && rnd(k + 90) < gold;
    if (big) plus(g, x, yy, g1 ? "y4" : C.flakeHi, g1 ? "y2" : "#5d7194");
    else if (free(x, yy)) g.put(x, yy, g1 ? "y3" : C.flake);
  }
}
// 불 꺼진 장면(바탕 + 트리 + 꺼진 줄 · 전구 · 별)
function unlit() {
  const g = base();
  const { out: B, wire } = bulbs();
  over(g, tree(0));
  for (const w of wire) g.put(w.x, w.y, C.wire);
  B.forEach((b) => drawBulb(g, b, 0));
  star(g, 0);
  return g;
}
export function still() {
  const g = unlit();
  snowfall(g, 0.1);
  return g;
}

// ───────── 움직임 — N칸 × STEP ms 한 바퀴. 끝 칸 → 첫 칸이 튀지 않게: 눈은 칸마다 한 바퀴에 정수 번 내림, 반짝도 N 의 약수 주기 ─────────
const T = { gather: 24, light: 48, peak: 84, scatter: 100, rest: 132 };
let CACHE = null;
const cache = () => {
  if (CACHE) return CACHE;
  const { out: B, wire } = bulbs();
  // 줄 칸마다 가장 가까운 전구 — 그 전구가 켜져 있으면 금빛
  const near = wire.map((w) => B.reduce((bi, b, i) => ((b.x - w.x) ** 2 + (b.y - w.y) ** 2 < (B[bi].x - w.x) ** 2 + (B[bi].y - w.y) ** 2 ? i : bi), 0));
  // 꺼지는 차례 — 무작위
  const rank = B.map((_, i) => i).sort((a, b) => rnd(a + 5) - rnd(b + 5)).reduce((r, i, k) => ((r[i] = k), r), []);
  CACHE = { base: base(), mask: treeMask(), trees: { "0": tree(0), "1,0": tree(1, 0), "1,1": tree(1, 1), "2,0": tree(2, 0), "2,1": tree(2, 1) }, B, wire, near, rank };
  return CACHE;
};
const clamp = (v) => Math.max(0, Math.min(1, v));
function snowAt(g, f, gold = 0) {
  for (let k = 0; k < 32; k++) {
    const big = rnd(k + 70) > 0.78, loops = big ? 2 : 1; // 큰 눈(가까움)은 두 바퀴
    const x0 = rnd(k + 10) * SW, y = ((rnd(k + 30) + (f / N) * loops) % 1) * (SH - 10);
    const x = Math.round(x0 + 2 * Math.sin(y * 0.08 + k)), yy = Math.round(y);
    const g1 = gold && rnd(k + 90) < gold;
    if (big) plus(g, x, yy, g1 ? "y4" : C.flakeHi, g1 ? "y2" : "#5d7194");
    else if (free(x, yy)) g.put(x, yy, g1 ? "y3" : C.flake);
  }
}
export function anim(f) {
  const { base: B0, mask, trees, B, wire, near, rank } = cache();
  const g = grid(SW, SH);
  over(g, B0);
  // 하늘 큰 별 다섯 — 48칸마다 한 번씩 반짝
  BIG_STARS.forEach(([x, y], j) => { if (free(x, y) && (f + j * 29) % 48 < 3) { g.put(x, y, "#ffffff"); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.put(x + a, y + b, "#9cb2d4"); } });
  const pk = f - T.peak, uS = (f - T.scatter) / (T.rest - T.scatter);
  // 트리 — 절정에 왼쪽 가장자리 금빛(두 칸마다 자리 바꿔 반짝), 흩어짐 앞쪽까지 옅게
  const rim = pk >= 0 && pk < 14 ? 2 : pk >= 14 && f < T.scatter + 14 ? 1 : 0;
  over(g, trees[rim ? rim + "," + (Math.floor(f / 2) % 2) : "0"]);
  // 전구 — 아래부터 켜짐 구간에 고르게, 막 켜진 칸은 흰 칸 → 빛 · 흩어짐에 무작위 차례로 깜빡이다 꺼짐
  const onAt = (i) => T.light + Math.round(((i + 1) / B.length) * (T.peak - T.light - 4));
  const offAt = (i) => T.scatter + 4 + Math.round((rank[i] / B.length) * (T.rest - T.scatter - 8));
  const litOf = (i) => {
    if (f < onAt(i) || f >= offAt(i)) return 0;
    if (offAt(i) - f <= 3) return (offAt(i) - f) % 2; // 꺼지기 직전 깜빡
    const d = f - onAt(i);
    if (d === 0) return 3;
    if (d < 3) return 2;
    if (pk >= 0 && pk < 12) return (i + Math.floor(pk / 2)) % 3 ? 2 : 1; // 절정 — 반짝반짝
    return 1;
  };
  const lit = B.map((_, i) => litOf(i));
  wire.forEach((w, j) => g.put(w.x, w.y, lit[near[j]] ? "y1" : C.wire));
  B.forEach((b, i) => drawBulb(g, b, lit[i]));
  // 별 — 켜짐 끝에 두 번 깜빡 → 절정에 켜짐 → 흩어짐 끝에 반쯤 → 꺼짐
  const sl = f >= T.peak - 5 && f < T.peak ? (f % 2 ? 0 : 1) : f >= T.peak && f < T.rest - 5 ? 2 : f >= T.rest - 5 && f < T.rest ? 1 : 0;
  star(g, sl);
  // 발치 불빛
  const warm = f >= T.light && f < T.peak ? 0.4 * clamp((f - T.light) / (T.peak - T.light)) : pk >= 0 && f < T.scatter ? 1 : f >= T.scatter && f < T.rest ? 0.8 * (1 - uS) : 0;
  if (warm > 0.02) footLight(g, warm);
  // 나선 눈바람 — 모임에 하나씩 나타나 트리를 감아 오르고(꼭대기에 닿으면 별로 빨려 들어가 아래에서 다시), 켜짐엔 켜진 높이 아래로는 내려앉아 사라짐
  if (f >= T.gather && f < T.peak) {
    let upTo = SH;
    for (let i = 0; i < B.length; i++) if (lit[i] || f >= onAt(i)) upTo = Math.min(upTo, B[i].y - 2);
    for (let k = 0; k < 90; k++) {
      if (f < T.gather + rnd(k + 1000) * 18) continue;
      const v = 1 / 48, s = (rnd(k + 1100) + (f - T.gather) * v) % 1;
      const pos = (s) => { const y = BOT + 2 - s * (TH + 6), q = (1 - s) * 26 + 3, ph = s * Math.PI * 7; return [Math.round(TX + Math.sin(ph) * q), Math.round(y), Math.cos(ph) > 0]; };
      const [x, y, front] = pos(s);
      if (y > upTo) continue;
      if (!front && mask.has(x + "," + y)) continue;
      if (rnd(k + 1200) > 0.86 && front) { plus(g, x, y, C.flakeHi, "#5d7194"); continue; }
      if (!free(x, y)) continue;
      g.put(x, y, front ? C.flakeHi : C.flake);
      // 앞쪽 눈송이는 한 칸 꼬리
      const [tx, ty] = pos(s - v * 0.6);
      if (front && (tx !== x || ty !== y) && free(tx, ty) && !g.get(tx, ty)?.match(/^[a-z]\d$/)) g.put(tx, ty, C.flake);
    }
  }
  // 절정 — 빛살이 뻗었다 잦아들고, 고리가 퍼지며 끊어짐, 둘레 반짝이 차례로
  if (pk >= 0 && pk < 12) {
    const s = [0.55, 0.8, 1, 1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.55, 0.5][pk], lv = pk < 6 ? 2 : pk < 9 ? 1 : 0;
    const R = pk >= 1 && pk <= 8 ? 5 + pk * 1.4 : 0;
    burst(g, s, R, lv);
  }
  if (pk >= 2 && pk < 26) [[70, 50], [110, 60], [66, 84], [114, 92], [80, 30], [104, 26]].forEach(([x, y], j) => { const d = pk - 2 - j * 3; if (d >= 0 && d < 2) plus(g, x, y, "y4", "y2", true); else if (d >= 2 && d < 4) plus(g, x, y, "y3", "y1"); });
  // 금가루 — 별에서 퍼졌다가 눈과 함께 천천히 내려앉으며 하나씩 사라짐
  if (pk >= 2 && f < T.rest) {
    const tau = (f - T.peak - 2) / (T.rest - T.peak - 2);
    for (let k = 0; k < 30; k++) {
      if (tau > 0.45 + rnd(k + 800) * 0.55) continue;
      const a = rnd(k + 500) * Math.PI * 2, r = 12 + rnd(k + 600) * 26, e = 1 - (1 - clamp(tau * 2.5)) ** 2;
      const x = Math.round(SX + Math.cos(a) * r * e + 2 * Math.sin(tau * 9 + k)), y = Math.round(SY + Math.sin(a) * r * 0.9 * e + 52 * tau ** 1.4 * (0.6 + rnd(k + 900) * 0.6));
      if (mask.has(x + "," + y) || !free(x, y)) continue;
      g.put(x, y, tau > 0.7 ? "y1" : (k + f) % 4 < 2 ? "y3" : "y2");
    }
  }
  // 내리는 눈 — 절정에 금빛으로 물들었다 흩어짐 동안 하나씩 흰 눈으로
  const gold = pk < 0 ? 0 : pk < 3 ? (0.75 * (pk + 1)) / 3 : f < T.scatter ? 0.75 : f < T.rest ? 0.75 * clamp(1 - uS * 1.25) : 0;
  snowAt(g, f, gold);
  return g;
}

// ───────── 굽기 ─────────
// 칸 그림 → RGBA(칸 1px). alpha: 빈 칸 투명(아니면 BG)
export function rawOf(g, alpha = false) {
  const buf = Buffer.alloc(SW * SH * 4);
  if (!alpha) { const v = parseInt(BG.slice(1), 16); for (let i = 0; i < SW * SH; i++) { buf[i * 4] = v >> 16; buf[i * 4 + 1] = (v >> 8) & 255; buf[i * 4 + 2] = v & 255; buf[i * 4 + 3] = 255; } }
  for (const [k, c] of g.m) {
    const [x, y] = k.split(",").map(Number), v = parseInt(hexOf(c).slice(1), 16), p = (y * SW + x) * 4;
    buf[p] = v >> 16; buf[p + 1] = (v >> 8) & 255; buf[p + 2] = v & 255; buf[p + 3] = 255;
  }
  return buf;
}
const pngOf = (raw, scale) => sharp(raw, { raw: { width: SW, height: SH, channels: 4 } }).resize(SW * scale, SH * scale, { kernel: "nearest" }).png({ compressionLevel: 9 }).toBuffer();
// 움직이는 겹 — 칸 f 전체 그림에서 바탕(STATIC)과 같은 칸은 비운다
function liveRaw(full, stat) {
  const out = Buffer.alloc(SW * SH * 4);
  for (let i = 0; i < SW * SH; i++) {
    const p = i * 4;
    if (full[p] === stat[p] && full[p + 1] === stat[p + 1] && full[p + 2] === stat[p + 2]) continue;
    full.copy(out, p, p, p + 4);
  }
  return out;
}

// ───────── 내보내기 ─────────
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = (f) => join(ROOT, "public", "card-scenes", f);
  const STATIC = rawOf(unlit());
  writeFileSync(out("sc_holynight.png"), await pngOf(rawOf(still()), CELL));
  writeFileSync(out("sc_holynight-base.png"), await pngOf(STATIC, 1));
  // 봇 원본 — 하늘 · 먼 숲 · 언덕만(별 · 트리 · 눈 없음)
  mkdirSync(join(ROOT, "assets", "card-scenes"), { recursive: true });
  writeFileSync(join(ROOT, "assets", "card-scenes", "sc_holynight-bot.png"), await pngOf(rawOf(base({ stars: false })), CELL));
  const raws = [];
  for (let f = 0; f < N; f++) raws.push(liveRaw(rawOf(anim(f)), STATIC));
  const frames = await Promise.all(raws.map((r) => sharp(r, { raw: { width: SW, height: SH, channels: 4 } }).png().toBuffer()));
  const webp = await sharp(frames, { join: { animated: true } }).webp({ lossless: true, delay: frames.map(() => STEP), loop: 0, effort: 6 }).toBuffer();
  // 되읽어 칸이 그대로인지(무손실 · 투명 칸 포함) · 쪽 수 · 박자
  const back = await sharp(webp, { animated: true, pages: -1 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const meta = await sharp(webp, { animated: true }).metadata();
  if (back.info.pageHeight !== SH || back.data.length !== SW * SH * 4 * N || meta.pages !== N) throw new Error("webp 쪽 수가 다르다");
  if (!meta.delay || meta.delay.length !== N || meta.delay.some((d) => d !== STEP)) throw new Error("webp 박자가 다르다");
  for (let f = 0; f < N; f++) {
    const a0 = raws[f], b0 = back.data.subarray(f * SW * SH * 4, (f + 1) * SW * SH * 4);
    for (let i = 0; i < SW * SH; i++) {
      const aa = a0[i * 4 + 3], bb = b0[i * 4 + 3];
      if (aa !== bb || (aa && (a0[i * 4] !== b0[i * 4] || a0[i * 4 + 1] !== b0[i * 4 + 1] || a0[i * 4 + 2] !== b0[i * 4 + 2]))) throw new Error(`webp ${f}칸 (${i % SW}, ${Math.floor(i / SW)}) 이 원본과 다르다`);
    }
  }
  writeFileSync(out("sc_holynight-live.webp"), webp);
  console.log("sc_holynight", N + "칸 ×", STEP + "ms", "(한 바퀴", (N * STEP) / 1000 + "초)", "· live.webp", webp.length, "B");
}
