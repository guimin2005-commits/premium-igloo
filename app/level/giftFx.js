// 📌 2026-12-25 크리스마스 선물 연출 그림(캔버스) — 운영자 "SYSTEM : LEVEL 들어가면 선물 주는 연출 띄우자"
//    밤하늘을 썰매가 지나가며 선물 상자를 떨어뜨림 → 이글루 앞 눈밭에 내려앉음 → 누르면 들썩이다 뚜껑이 튀어 오름(선물 셋은 GiftScene 의 DOM)
//    캔버스 1px = 그림 1칸, CSS 로 s 배 키움(pixelated). 색 · 붓은 산타 주머니(./xmasPouchFx)와 같은 것. render(mode, ms) 는 시각만으로 정해져 아무 때나 다시 그릴 수 있다
import { XM, colorOf, grid, each, over, obj, outlineAll, inPoly, inEll, nearPath, bez, hash, hexRGB, spark } from "./xmasPouchFx";

// 차례(ms) — 썰매가 지나감 · 상자를 놓음 · 떨어짐 · 열기 전 들썩임 · 뚜껑이 튀어 오름
export const T = { SLEIGH: 3000, DROP: 1350, FALL: 900, SHAKE: 1150, LID: 900 };
export const LAND_AT = T.DROP + T.FALL;
export const BURST_AT = T.SHAKE;

const ICE = ["#4a5b84", "#6f82ac", "#93a7cf", "#bccdec", "#e4eeff"];
const BULBS = ["#ec5050", "#ffd060", "#3f9c58", "#5aa7f0"], BULB_DIM = ["#8a1626", "#a0601a", "#174a30", "#2a4f86"];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// ── 이글루(가운데 · 바닥 기준) ──
const IG = { w: 100, h: 62, cx: 50, by: 56, a: 43, b: 42 };
function igloo() {
  const { w, h, cx, by, a, b } = IG, g = grid(w, h);
  const brick = (px, py, A, B, rows, step) => {
    const ny = clamp((by - py) / B, 0, 0.999), phi = Math.asin(ny), nx = (px - cx) / (A * Math.cos(phi) || 1);
    if (Math.abs(nx) > 1) return null;
    const row = Math.floor((phi / (Math.PI / 2)) * rows), v = (phi / (Math.PI / 2)) * rows - row, lam = Math.asin(clamp(nx, -1, 1)), st = step * (1 + row * 0.26), u = lam / st + (row % 2) * 0.5 + 40, k = u - Math.floor(u);
    return { row, v, k, id: Math.floor(u) * 7 + row * 13, nx: (px - cx) / A, ny, edgeV: 1 / (B * 0.33), du: 1 / (A * Math.cos(phi) * Math.cos(lam) * st + 0.01) };
  };
  over(g, obj(w, h, (px, py) => {
    if (py > by || !inEll(px, py, cx, by, a, b)) return null;
    const q = brick(px, py, a, b, 5, 0.5); if (!q) return null;
    const nz = Math.sqrt(Math.max(0, 1 - q.nx * q.nx - q.ny * q.ny));
    let n = Math.round(clamp((-0.62 * q.nx + 0.5 * q.ny + 0.34 * nz) * 3.1 + 1.1, 1, 4));
    if (hash(q.id, 3) > 0.72) n = Math.max(1, n - 1);
    if (q.v < 0.13 || q.k < q.du * 1.05) return ICE[Math.max(0, n - 2)];
    if (q.v > 0.84) return ICE[Math.min(4, n + 1)];
    return ICE[n];
  }, { bevel: false, outline: false }));
  // 앞으로 나온 문 굴 — 둥근 벽돌 테 + 따뜻한 안쪽
  over(g, obj(w, h, (px, py) => {
    if (py > by + 2 || py < 0) return null;
    const o = Math.hypot((px - cx) / 18, (py - by - 2) / 27), i = Math.hypot((px - cx) / 11.5, (py - by - 2) / 19.5);
    if (o > 1) return null;
    if (i > 1) { const th = Math.atan2(by + 2 - py, px - cx), u = (th / Math.PI) * 9, k = u - Math.floor(u); return k < 0.13 ? ICE[1] : o > 0.93 ? (px < cx + 4 ? ICE[4] : ICE[3]) : i < 1.12 ? ICE[2] : px < cx + 3 ? ICE[4] : ICE[3]; }
    if (px > cx + 7.6 - (py - by) * 0.02 && i > 0.72) return "#7a4212";
    return i > 0.88 ? "#7a4212" : i > 0.7 ? "#c47a20" : py > by - 5 && Math.abs(px - cx) < 6 ? "#fff3b8" : i > 0.45 ? "#e9a838" : "#ffd060";
  }, { bevel: false, outline: false }));
  outlineAll(g, { color: "#26365c" });
  // 문 위 화환
  const wx = cx, wy = by - 25.5;
  over(g, obj(w, h, (px, py) => { const d = Math.hypot(px - wx, py - wy); if (d > 5.4 || d < 2.1) return null; const t = Math.atan2(py - wy, px - wx), s = Math.floor(t * 4 + d * 1.4 + 20) % 3; return s === 0 ? "g1" : s === 1 ? "g2" : "g3"; }, { bevel: false }));
  for (const [x, y] of [[-4, -1], [3, -3], [4, 2], [-2, -4]]) g.put(wx + x, wy + y, "r3");
  for (const [x, y, c] of [[-3, 5, "r2"], [-2, 5, "r3"], [-1, 4, "r3"], [0, 4, "r4"], [1, 4, "r2"], [2, 5, "r2"], [-3, 6, "r1"], [-1, 6, "r2"], [1, 6, "r1"], [-2, 7, "r2"], [2, 6, "r1"], [2, 7, "r1"]]) g.put(wx + x, wy + y, c);
  // 바닥 눈더미
  over(g, obj(w, h, (px, py) => { const m = Math.max(4.4 * (1 - ((px - 13) / 15) ** 2), 5.6 * (1 - ((px - 82) / 17) ** 2), 3 * (1 - ((px - 30) / 9) ** 2)); if (m <= 0 || py < by + 2.6 - m || py > by + 3) return null; return py < by + 3.6 - m ? "#e4eeff" : py < by + 5 - m ? "#bccdec" : "#93a7cf"; }, { bevel: false, outline: false }));
  return g;
}
// 줄 전구 자리 — 지붕을 두른 늘어진 줄(전구만 깜박인다)
const WIRE = [bez([10.5, 40], [18, 46], [27, 29], 18), bez([27, 29], [36, 38], [50, 21], 20), bez([50, 21], [64, 38], [73, 29], 20), bez([73, 29], [82, 46], [89.5, 40], 18)];
const BULB_AT = WIRE.flatMap((P) => [3, 7, 11, 15].map((i) => P[Math.min(P.length - 1, i)]));

// ── 전나무 — 층마다 톱니 아랫단 · 왼쪽 위 눈 ──
function pine(h, lit) {
  const w = Math.round(h * 0.66) + 6, g = grid(w, h + 12), cx = w / 2, top = 8, N = Math.max(3, Math.round(h / 11));
  over(g, obj(w, h + 12, (px, py) => (Math.abs(px - cx) < Math.max(1.6, h * 0.045) && py > top + h * 0.86 && py < top + h + 2 ? (px < cx ? "c1" : "c0") : null), { bevel: false, outline: false }));
  for (let k = N - 1; k >= 0; k--) {
    const y0 = top + (k / N) * h * 0.8, y1 = top + ((k + 1.45) / N) * h * 0.72 + h * 0.1, hw = (w / 2 - 3) * (0.34 + 0.66 * ((k + 1) / N));
    over(g, obj(w, h + 12, (px, py) => {
      const v = (py - y0) / (y1 - y0), saw = 1.7 * Math.abs(((px - cx + 60) / (hw * 0.42)) % 1 - 0.5) * 2; if (v < 0 || py > y1 - saw) return null;
      const m = v ** 0.85 * hw, u = (px - cx) / (m || 1); if (Math.abs(u) > 1) return null;
      if (u < -0.18 - v * 0.16 && v < 0.62 && u > -0.96 && hash(Math.floor(px / 2), Math.floor(py / 2) + k) > 0.2) return u < -0.55 ? "#e4eeff" : "#bccdec";
      if (py > y1 - saw - 1.6) return "g0";
      return u < -0.3 ? "g3" : u < 0.32 ? "g2" : "g1";
    }, { bevel: false, outline: false }));
  }
  outlineAll(g, { color: "#0c2130" });
  const bulbs = [];
  if (lit) {
    for (let k = 0; k < N; k++) { const y = top + ((k + 1) / N) * h * 0.74 + 1, hw = (w / 2 - 5) * (0.3 + 0.64 * ((k + 1) / N)), n = 2 + k; for (let i = 0; i < n; i++) bulbs.push([cx - hw + ((i + 0.5) / n) * hw * 2, y - Math.sin(((i + 0.5) / n) * Math.PI) * -2]); }
    const ST = ["....a....", "...aab...", "...abb...", "aaaabbbbb", ".aabbbbc.", "..abbbc..", "..abbcc..", ".aab.bcc.", ".a.....c."], P = { a: "y4", b: "y3", c: "y2" };
    const st = grid(w, h + 12); ST.forEach((r, j) => [...r].forEach((c, i) => P[c] && st.put(Math.floor(cx) - 4 + i, j + 1, P[c]))); outlineAll(st, { color: "y0" }); over(g, st);
  }
  return { g, bulbs, foot: top + h + 2 };
}

// ── 선물 상자 — 모서리가 앞을 보는 상자(왼쪽 면 밝게 · 오른쪽 면 어둡게) ──
const GB = { w: 64, h: 72, cx: 32, by: 68, R: 23, K: 0.5, H: 27, LR: 25.5, LH: 8 };
const LIDY = GB.by - GB.H; // 뚜껑 아랫변(앞 모서리)
function facePaint(u, v, hgt, base) {
  // u: 앞 모서리에서 옆으로 0~1, v: 위에서 아래 0~1 — 종이 무늬(작은 눈송이) · 리본 띠
  const rb = Math.abs(u - 0.5);
  if (rb < 0.125) return rb > 0.09 ? "y1" : base === 2 ? (u < 0.47 ? "y4" : "y3") : "y2";
  if (rb < 0.165) return base === 2 ? "r1" : "r0";
  return null;
}
const FLAKE_AT = [[-19, 17], [-19, 7], [-5, 14], [-4, 5], [4, 16], [5, 7], [18, 18], [18, 8]];
const flakeAt = (x, y) => { const a = ((x % 9) + 9) % 9, b = ((y % 9) + 9) % 9; return (a === 4 && b >= 3 && b <= 5) || (b === 4 && a >= 3 && a <= 5); };
function boxBody(light = 0) {
  const { w, h, cx, by, R, K, H } = GB;
  const g = obj(w, h, (px, py) => {
    const u = px - cx, au = Math.abs(u); if (au > R) return null;
    const yb = by - au * K, yt = by - H - au * K; if (py > yb || py < yt) return null;
    const left = u < 0, v = (py - yt) / H, f = facePaint(au / R, v, H, left ? 2 : 1);
    if (light && v < 0.1 + light * 0.1) return v < 0.05 + light * 0.05 ? "y4" : "y3";
    if (v < 0.2) return f ? (left ? "y2" : "y1") : left ? "r1" : "r0"; // 뚜껑 그늘
    if (f) return f;
    if (au < 0.9) return left ? "r3" : "r2";
    if (v > 0.93) return left ? "r1" : "r0";
    return left ? "r2" : "r1";
  }, { bevel: false });
  for (const [u, y] of FLAKE_AT) { const x = cx + u, Y = Math.round(by - Math.abs(u) * K - y), c = u < 0 ? "r4" : "r3"; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (/^r[12]$/.test(g.get(x + a, Y + b) || "")) g.put(x + a, Y + b, c); }
  return g;
}
function boxInside(light) {
  const { w, h, cx, R, K } = GB, cy = LIDY - R * K;
  return obj(w, h, (px, py) => { const d = Math.abs(px - cx) / R + Math.abs(py - cy) / (R * K); if (d > 1) return null; if (d > 0.86) return px < cx ? "r3" : "r2"; return light ? (d > 0.62 ? "y3" : "y4") : d > 0.6 ? "r0" : "#1d050a"; }, { bevel: false });
}
function lid() {
  const { w, h, cx, LR, K, LH } = GB, g = grid(w, h), B = LIDY + 3.5, cy = B - LH - LR * K;
  over(g, obj(w, h, (px, py) => {
    const u = px - cx, au = Math.abs(u);
    if (au <= LR && py <= B - au * K && py >= B - LH - au * K) {
      const left = u < 0, v = (py - (B - LH - au * K)) / LH, f = facePaint(au / LR, v, LH, left ? 2 : 1);
      if (f) return f; if (v < 0.16) return left ? "r4" : "r3"; if (v > 0.84) return left ? "r1" : "r0"; if (au < 0.9) return left ? "r4" : "r3"; return left ? "r2" : "r1";
    }
    const dx = u / LR, dy = (py - cy) / (LR * K); if (Math.abs(dx) + Math.abs(dy) > 1) return null;
    const a = (dx + dy) / 2, b = (dx - dy) / 2, ra = Math.abs(a), rb = Math.abs(b); // 윗면 두 방향
    if (ra < 0.064 || rb < 0.064) return (ra < 0.064 ? a : b) < -0.02 ? "y4" : "y3";
    if (ra < 0.09 || rb < 0.09) return "r2";
    if (flakeAt(Math.floor((a + 1) * 26), Math.floor((b + 1) * 26))) return "r4";
    return Math.abs(dx) + Math.abs(dy) > 0.95 && dy < 0 ? "r4" : "r3";
  }, { bevel: false }));
  // 리본 — 큰 고리 둘 · 꼬리 둘 · 매듭
  const ky = cy + 0.5;
  for (const s of [-1, 1]) {
    const P = s < 0 ? bez([cx - 1, ky], [cx - 3.5, ky + 6], [cx - 8, ky + 13.5], 14) : bez([cx + 1, ky], [cx + 5, ky + 4.5], [cx + 5.5, ky + 11.5], 14);
    over(g, obj(w, h, (px, py) => { const q = nearPath(px, py, P), hw = 1.3 + q.t * 1.5, [ex, ey] = P[14], [bx, by] = P[12], dl = Math.hypot(ex - bx, ey - by), out = ((px - ex) * (ex - bx) + (py - ey) * (ey - by)) / dl; if (q.d > hw || out > 0.2 || (out > -2.6 && q.d < (out + 2.6) * 0.62)) return null; return q.t < 0.2 ? "y1" : s < 0 ? (q.side > 0 ? "y3" : "y4") : q.side > 0 ? "y1" : "y2"; }, { bevel: false }));
  }
  for (const s of [-1, 1]) {
    over(g, obj(w, h, (px, py) => {
      const X = cx + s * 9.4, Y = ky - 6; if (!inEll(px, py, X, Y, 9.6, 5.9, s * -0.42)) return null;
      if (inEll(px, py, X + s * 1.6, Y + 0.7, 5, 2.4, s * -0.42)) return py < Y - 0.2 ? "y0" : "y1";
      const t = Math.hypot(px - X + s * 1, py - Y - 4); return py < Y - 2.4 ? (s < 0 ? "y4" : "y3") : Math.floor(t * 0.55 + px * 0.12) % 3 === 0 ? "y2" : s < 0 ? "y3" : py > Y + 2 ? "y1" : "y2";
    }, { bevel: false }));
  }
  over(g, obj(w, h, (px, py) => { const d = Math.hypot((px - cx) / 4, (py - ky + 3) / 3.7); return d > 1 ? null : px < cx - 1 && py < ky - 3 ? "y4" : px > cx + 1.6 ? "y2" : "y3"; }, { bevel: false }));
  return g;
}

// ── 썰매 · 순록(작은 그림) ──
const SP = { a: "#d3b68a", b: "#a06a3c", c: "#7a4a26", e: "#2a1408", n: "#ff5a4a", r: "#c42a36", R: "#8a1626", p: "#ec5050", w: "#e8f1ff", W: "#ffffff", f: "#f2c6a0", y: "#ffd060", Y: "#e0a030", g: "#256f42", G: "#3f9c58", k: "#3f0a14", s: "#5a3c22" };
const spr = (rows) => { const g = grid(Math.max(...rows.map((r) => r.length)), rows.length); rows.forEach((r, y) => [...r].forEach((c, x) => SP[c] && g.put(x, y, SP[c]))); return g; };
const DEER = [[
  "..........a..a..", "...........aa.a.", "............aa..", "...........bbb..", "..........bbebn.", ".b.......bbbbb..", "wbbbbbbbybb.....", ".bbbbbbbybb.....", ".cbbbbbbybb.....", ".cc......bcc....", "cc.........cc...", "c............c..",
], [
  "..........a..a..", "...........aa.a.", "............aa..", "...........bbb..", "..........bbebn.", ".b.......bbbbb..", "wbbbbbbbybb.....", ".bbbbbbbybb.....", ".cbbbbbbybb.....", "..ccb...bbc.....", "...cc..cc.......", "....c.c.........",
]].map(spr);
const SLED = spr([
  "...........rrr..........", "..........prrrr.........", ".........wwwwwrW........", "..gG.y...wffeffW........", ".gGGyyG..wwfnfw.........", ".GGyGGgG.wwwwww.........", "gGGyGGgGrpwWwrrr......y.", "kkkkkkkkrprrrrrrf....yY.", "prrrrrrrrrrrrrrrsssssyR.", "RrrryrrrryrrrryrrrrrrrR.", ".RrrrrrrrrrrrrrrrrrrrR..", "..RRRRRRRRRRRRRRRRRRR...", "....Y....Y....Y...Y.....", "YyyyyyyyyyyyyyyyyyyyyyY.",
]);

// ── 무대 ──
export function createGiftStage(cv, mkCanvas = () => document.createElement("canvas")) {
  const ctx = cv.getContext("2d");
  let L = null, bg = null, noMoon = null, still = null;
  const toCv = (g) => { const c = mkCanvas(); c.width = g.w; c.height = g.h; const x = c.getContext("2d"), im = x.createImageData(g.w, g.h), rgb = new Map(); each(g, (px, py, col) => { const h = colorOf(col); if (!rgb.has(h)) rgb.set(h, hexRGB(h)); const v = rgb.get(h), p = (py * g.w + px) * 4; im.data[p] = v[0]; im.data[p + 1] = v[1]; im.data[p + 2] = v[2]; im.data[p + 3] = 255; }); x.putImageData(im, 0, 0); return c; };
  const scaled = (g, kx, ky = kx, bx = g.w / 2, by = g.h) => { const w = Math.ceil(g.w * kx), h = Math.ceil(g.h * ky), o = grid(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = g.get(Math.floor((x + 0.5) / kx), Math.floor((y + 0.5) / ky)); if (c) o.put(x, y, c); } return o; };
  const cache = new Map(), of = (k, f) => { if (!cache.has(k)) cache.set(k, toCv(f())); return cache.get(k); };
  const whole = () => { const g = grid(GB.w, GB.h); over(g, boxBody()); over(g, lid()); return g; };
  const boxAt = (sx, sy) => of(`box${sx}_${sy}`, () => scaled(whole(), sx, sy));
  const dot = (x, y, c, w = 1, h = 1) => { ctx.fillStyle = colorOf(c); ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  const put = { put: (x, y, c) => dot(x, y, c) };

  function layout(W, H) {
    if (!(W > 0 && H > 0)) return null;
    const s = W >= 900 && H >= 840 ? 4 : H >= 560 || W < 640 ? 3 : 2, cols = Math.ceil(W / s), rows = Math.ceil(H / s), MX = Math.floor(cols / 2), wide = cols >= 200;
    const GY = Math.round(rows * (wide ? 0.765 : 0.7));
    L = { s, cols, rows, MX, GY, wide, moon: { x: MX + (wide ? -4 : 0), y: Math.round(rows * (wide ? 0.2 : 0.17)), r: wide ? 23 : 19 }, ig: { x: MX + (wide ? 84 : 43), y: GY + 2 }, tree: { x: MX - (wide ? 114 : 47), y: GY - 1, h: wide ? 66 : 54 }, box: { x: MX, y: GY + 13 } };
    cv.width = cols; cv.height = rows; cv.style.width = `${cols * s}px`; cv.style.height = `${rows * s}px`; ctx.imageSmoothingEnabled = false;
    build();
    return { s, groundPx: GY * s, boxTop: (L.box.y - 66) * s, boxBottom: (L.box.y + 3) * s, textY: Math.round(((L.moon.y + L.moon.r + 8 + L.box.y - 66) / 2) * s) };
  }
  function build() {
    const { cols, rows, MX, GY, moon, ig, tree, wide } = L, g = grid(cols, rows);
    const far = (x) => GY - 30 + 5 * Math.sin((x - MX) * 0.034 + 0.6) + 2.4 * Math.sin((x - MX) * 0.1), mid = (x) => GY - 13 + 4 * Math.sin((x - MX) * 0.042 + 2.5) + 1.4 * Math.sin((x - MX) * 0.15);
    const ground = (x) => GY + 1.6 * Math.sin((x - MX) * 0.03 + 1.2) + 0.8 * Math.sin((x - MX) * 0.11);
    const rnd = (i, k) => hash(i, k), bands = ["#0a1122", "#0c152a", "#0f1b34", "#132341", "#192c4f"];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const f = clamp(y / Math.max(1, GY - 26)) * 4, k = Math.min(4, Math.floor(f)), fr = f - k; let c = bands[Math.min(4, k + (fr > 0.82 && (x + y) % 2 ? 1 : 0))];
      const md = Math.hypot(x + 0.5 - moon.x, y + 0.5 - moon.y);
      if (md < moon.r + 9) c = bands[Math.min(4, k + 1)]; if (md < moon.r + 4) c = bands[Math.min(4, k + 2)];
      if (md < moon.r) { const cr = [[-7, -5, 5], [5, 4, 6.5], [-4, 9, 3.4], [9, -9, 3], [-13, 5, 2.6], [1, -13, 2.2]].some(([a, b, r]) => Math.hypot(x + 0.5 - moon.x - a, y + 0.5 - moon.y - b) < r); const sh = Math.hypot(x + 0.5 - moon.x + 5, y + 0.5 - moon.y + 4) > moon.r - 0.5; c = cr ? (sh ? "#c9bc92" : "#e2d8b2") : sh ? "#e2d8b2" : "#fbf5dc"; }
      const fy = far(x), my = mid(x), gy = ground(x);
      if (y >= fy) c = y < fy + 1.2 ? "#33487a" : y < fy + 6 ? "#1f3059" : "#1a294c";
      if (y >= my) c = y < my + 1.2 ? "#5571a6" : y < my + 5 ? "#2f4576" : "#273a66";
      if (y >= gy) {
        const d = y - gy; c = d < 1 ? "#e4eeff" : d < 4 ? "#bccdec" : d < 14 + 3 * Math.sin(x * 0.06) ? "#93a7cf" : d < 34 + 4 * Math.sin(x * 0.045 + 2) ? "#7c91bd" : "#67799f";
        const w = Math.hypot((x - ig.x) / 27, (y - ig.y - 5) / 7), warm = (x - ig.x) * 0.3 < 9; if (w < 1 && warm) c = w < 0.5 ? "#f3ddA0" : w < 0.8 ? "#d9cba6" : "#b9bfca";
        if (d > 3 && rnd(x, y) > 0.993) c = "#e4eeff";
      }
      g.put(x, y, c);
    }
    const nS = Math.round((cols * GY) / 520);
    for (let i = 0; i < nS; i++) { const x = Math.floor(rnd(i, 7) * cols), y = Math.floor(rnd(i, 13) * (GY - 40)); if (Math.hypot(x - moon.x, y - moon.y) > moon.r + 10) g.put(x, y, i % 4 === 0 ? "#c4d4ec" : i % 3 ? "#4f6494" : "#8196c6"); }
    // 먼 숲 — 가운데(상자 뒤)는 비운다
    const row = wide ? [-172, -160, -148, -98, -58, -47, 38, 128, 141, 156, 170] : [-62, -30, -22, 22, 62];
    for (const [i, dx] of row.entries()) { const h = 17 + Math.floor(rnd(i, 5) * 13), p = pine(h, false).g, x = MX + dx, y = Math.round(mid(x)) + 2; each(p, (px, py, c) => { const X = Math.round(x - p.w / 2 + px), Y = y - h - 9 + py, v = hexRGB(colorOf(c)), q = [31, 48, 89]; g.put(X, Y, "#" + v.map((a, j) => Math.round(a * 0.4 + q[j] * 0.6).toString(16).padStart(2, "0")).join("")); }); }
    if (wide) { const p = pine(38, false); over(g, p.g, Math.round(tree.x + 33 - p.g.w / 2), tree.y - p.foot + 2); }
    const t = pine(tree.h, true); L.treeBulbs = t.bulbs.map(([x, y]) => [Math.round(tree.x - t.g.w / 2 + x), Math.round(tree.y - t.foot + y)]); L.star = [tree.x, tree.y - t.foot + 5];
    over(g, t.g, Math.round(tree.x - t.g.w / 2), tree.y - t.foot);
    for (let i = -11; i <= 11; i++) { const m = 3.4 * (1 - (i / 12) ** 2); for (let j = 0; j < m; j++) g.put(tree.x + i, tree.y + 1 - j, j + 1 >= m ? "#e4eeff" : "#bccdec"); }
    const I = igloo(), ix = ig.x - IG.cx, iy = ig.y - IG.by; over(g, I, ix, iy);
    for (const P of WIRE) for (const [x, y] of P) g.put(ix + x, iy + y, "#1c2a4a");
    L.igBulbs = BULB_AT.map(([x, y]) => [Math.round(ix + x), Math.round(iy + y) + 1]);
    bg = toCv(g);
    // 달 없는 하늘 조각 — 상자가 열려 어두워질 때 이걸로 덮는다
    const R = moon.r + 10, sk = grid(R * 2, R * 2); for (let y = 0; y < R * 2; y++) for (let x = 0; x < R * 2; x++) { const Y = moon.y - R + y, f = clamp(Y / Math.max(1, GY - 26)) * 4, k = Math.min(4, Math.floor(f)); sk.put(x, y, bands[Math.min(4, k + (f - k > 0.82 && (moon.x - R + x + Y) % 2 ? 1 : 0))]); }
    noMoon = { cv: toCv(sk), x: moon.x - R, y: moon.y - R };
  }
  function live(ms) {
    const { cols, rows, GY } = L, f = Math.floor(ms / 520);
    const bulb = (x, y, i) => { const on = (i + f) % 3 !== 0, k = i % 4; dot(x, y, on ? BULBS[k] : BULB_DIM[k], 2, 2); if (on) dot(x, y, "#ffffff"); };
    L.igBulbs.forEach(([x, y], i) => bulb(x, y, i)); L.treeBulbs.forEach(([x, y], i) => bulb(x, y, i + 1));
    if (f % 2) spark(put, L.star[0], L.star[1], 6, "y4"); else spark(put, L.star[0], L.star[1], 4, "y4");
    if (still) return;
    const n = Math.round(cols / 4.2);
    for (let i = 0; i < n; i++) { const sp = 9 + (i % 5) * 4, y = (hash(i, 3) * rows + (ms / 1000) * sp) % rows, x = (hash(i, 9) * cols + Math.sin(ms / 900 + i) * 3 + cols) % cols; dot(x, y, i % 5 === 0 ? "#ffffff" : i % 2 ? "#8ea3d0" : "#c4d4ec", i % 9 === 0 ? 2 : 1, i % 9 === 0 ? 2 : 1); }
  }
  // 썰매 자리 — 왼쪽 아래에서 떠올라 달 앞을 지나 오른쪽 위로
  const sledAt = (ms) => { const { cols, moon } = L, k = ms / T.SLEIGH, x = -70 + (cols + 150) * k, u = (x - moon.x) / (cols * 0.5); return [x, moon.y + 6 + 9 * u * u - 6 * u - 2.4 * Math.sin(ms / 260)]; };
  function sleigh(ms) {
    if (ms < 0 || ms > T.SLEIGH) return;
    const [x, y] = sledAt(ms), f = Math.floor(ms / 130), D = DEER.map((g, i) => of("deer" + i, () => g)), S = of("sled", () => SLED);
    for (let i = 0; i < 22; i++) { const [tx, ty] = sledAt(ms - i * 34 - 60), a = hash(i, f % 5); if (a > 0.35) dot(tx - 24 - a * 3, ty + 4 + (a - 0.5) * 7 + i * 0.3, i < 7 ? "#fff3b8" : i < 14 ? "#e0a030" : "#7a5a2a"); }
    ctx.fillStyle = "#ffd060"; for (let i = 0; i < 40; i++) ctx.fillRect(Math.round(x + i), Math.round(sledAt(ms + i * 7)[1] - 1 + Math.sin(i / 6) * 0.8), 1, 1);
    ctx.drawImage(S, Math.round(x - 24), Math.round(y - 8));
    for (const [i, dx] of [[0, 9], [1, 27]]) ctx.drawImage(D[(f + i) % 2], Math.round(x + dx), Math.round(sledAt(ms + dx * 7)[1] - 8 + ((f + i) % 2)));
  }
  const putBox = (sx, sy, dx = 0, dy = 0) => { const c = boxAt(sx, sy); ctx.drawImage(c, Math.round(L.box.x - c.width / 2 + dx), Math.round(L.box.y - GB.by * sy + dy)); };
  function shadow(k) { for (const [rx, ry, dx, c] of [[33, 10, 0, "#6b7eab"], [27, 7.4, 3, "#53658f"]]) { ctx.fillStyle = c; for (let y = Math.ceil(-ry * k); y < ry * k; y++) { const w = Math.round(rx * k * Math.sqrt(Math.max(0, 1 - ((y + 0.5) / (ry * k)) ** 2))); if (w > 0) ctx.fillRect(Math.round(L.box.x + dx - w), L.box.y - 6 + y, w * 2, 1); } } }
  function puff(k) { if (k < 0 || k > 1) return; for (let i = 0; i < 72; i++) { const s = i % 2 ? 1 : -1, v = 0.25 + hash(i, 1) * 1.1, x = L.box.x + s * (15 + hash(i, 8) * 9 + (1 - (1 - k) ** 2) * 30 * v), y = L.box.y - 3 - (12 - Math.abs(x - L.box.x) * 0.2) * 0.8 - Math.sin(Math.min(1, k * 1.15) * Math.PI) * 20 * hash(i, 2) + k * 7, r = k < 0.45 && i % 4 === 0 ? 3 : k < 0.8 ? 2 : 1; dot(x, y, i % 3 ? "#e4eeff" : "#ffffff", r, r); } }
  // 열린 상자에서 솟는 반짝이 — 별 · 종이 조각(시각만으로)
  function burst(ms) {
    const y0 = L.box.y - GB.H - 12, C = ["#ffd060", "#fff3b8", "#ec5050", "#86d27e", "#ffffff"];
    for (let i = 0; i < 74; i++) { const t = (ms - hash(i, 4) * 260) / 1000; if (t < 0 || t > 1.9) continue; const a = -Math.PI / 2 + (hash(i, 5) - 0.5) * 1.9, v = 55 + hash(i, 6) * 95, x = L.box.x + Math.cos(a) * v * t * 1.1, y = y0 + Math.sin(a) * v * t + 58 * t * t; if (y > L.rows) continue; const c = C[i % 5]; if (i % 6 === 0) spark(put, x, y, t < 1.1 ? 2 : 1, c); else if (Math.floor(ms / 90 + i) % 3) dot(x, y, c, 2, 1); else dot(x, y, c, 1, 2); }
  }
  // mode: "in"(썰매 → 떨어짐) · "wait"(놓여 있음) · "open"(들썩임 → 열림 — 뒤로는 열린 채). dim: 0~1 뒤를 어둡게
  function render(mode, ms, clock = ms, dim = 0) {
    if (!L || !bg) return;
    let sx = 0, sy = 0;
    if (mode === "in") { const a = ms - LAND_AT; if (a > 0 && a < 220) sy = Math.floor(a / 55) % 2 ? 1 : 2; }
    ctx.clearRect(0, 0, L.cols, L.rows); ctx.drawImage(bg, sx, sy);
    const fk = mode === "in" ? clamp((ms - T.DROP) / T.FALL) : 1; if (fk > 0.35) shadow(((fk - 0.35) / 0.65) * 0.7 + (fk >= 1 ? 0.3 : 0));
    live(clock);
    if (dim > 0) { ctx.globalAlpha = clamp(dim / 0.6); ctx.drawImage(noMoon.cv, noMoon.x, noMoon.y); ctx.globalAlpha = 1; ctx.fillStyle = `rgba(6,10,22,${dim})`; ctx.fillRect(0, 0, L.cols, L.rows); }
    if (mode === "in") {
      sleigh(ms);
      const t = ms - T.DROP;
      if (t >= 0 && t < T.FALL) { // 멀리서 떨어지며 커진다
        const k = t / T.FALL, e = k * k, [x0, y0] = sledAt(T.DROP), z = [0.12, 0.2, 0.32, 0.46, 0.64, 0.82, 1][Math.min(6, Math.floor(e * 7))], c = boxAt(z, z), x = x0 - 12 + (L.box.x - x0 + 12) * k, y = y0 + 6 + (L.box.y - y0 - 6) * e; ctx.drawImage(c, Math.round(x - c.width / 2), Math.round(y - GB.by * z)); if (k < 0.7) spark(put, x - 3, y - GB.by * z - 3, 1, "#fff3b8");
      } else if (t >= T.FALL) { const a = t - T.FALL; if (a < 90) putBox(1.12, 0.82); else if (a < 190) putBox(0.94, 1.08, 0, -3); else if (a < 270) putBox(1.04, 0.95); else putBox(1, 1); puff(a / 700); }
    } else if (mode === "wait") { // 가만히 있다가 두 번 콩콩
      const p = ms % 1900, h = p < 160 ? 1 : p < 320 ? 2 : p < 400 ? 1 : p > 520 && p < 620 ? 1 : 0; if (still) putBox(1, 1); else if (p >= 400 && p < 470) putBox(1.04, 0.95); else putBox(1, 1, h === 2 ? (p < 240 ? -1 : 1) : 0, -h * 2);
      if (!still) for (let i = 0; i < 3; i++) { const q = (ms / 700 + i * 0.37) % 1; if (q < 0.6) spark(put, L.box.x + [-25, 22, 9][i], L.box.y - [34, 46, 62][i], q < 0.2 || q > 0.4 ? 1 : 2, "#ffd060"); }
    } else if (ms < T.SHAKE) { // 점점 세게 들썩 · 뚜껑 틈으로 빛
      const k = ms / T.SHAKE, n = Math.floor(ms / 45), lift = k > 0.35 ? Math.round((n % 2) * (1 + k * 2.4)) : 0, dx = Math.round((n % 2 ? 1 : -1) * k * 1.7), B = of("body" + (k > 0.5 ? 2 : k > 0.25 ? 1 : 0), () => boxBody(k > 0.5 ? 2 : k > 0.25 ? 1 : 0)), O = of("lid", lid), x = L.box.x - GB.cx + dx, y = L.box.y - GB.by;
      if (k > 0.35) ctx.drawImage(of("in1", () => boxInside(true)), x, y); ctx.drawImage(B, x, y); ctx.drawImage(O, x, y - lift);
      if (k > 0.4) for (let i = 0; i < 6; i++) { const a = hash(i, n); if (a > 0.4) spark(put, L.box.x + (hash(i, n + 3) - 0.5) * 58, L.box.y - GB.H - 4 - a * 22, 1, "#ffd060"); }
    } else { // 뚜껑이 튀어 올라 왼쪽 뒤로 떨어짐
      const t = ms - T.SHAKE, x = L.box.x - GB.cx, y = L.box.y - GB.by, k = t / T.LID, lx = -(L.wide ? 59 : 43) * k, ly = -150 * k + 177 * k * k, back = k > 0.5;
      const O = of("lid", lid), S = of("lidS", () => scaled(lid(), 1, 0.8)), lidY = y + ly;
      if (k < 1 && back) ctx.drawImage(S, Math.round(x + lx), Math.round(lidY));
      if (k >= 1) ctx.drawImage(S, Math.round(x - 43 - (L.wide ? 16 : 0)), Math.round(y + 27));
      ctx.drawImage(of("in1", () => boxInside(true)), x, y); ctx.drawImage(of("body2", () => boxBody(2)), x, y);
      if (k < 1 && !back) ctx.drawImage(O, Math.round(x + lx), Math.round(lidY));
      if (!still) burst(t);
    }
  }
  return { layout, render, setStill: (v) => { still = v; }, get L() { return L; } };
}
export { XM, inPoly };
