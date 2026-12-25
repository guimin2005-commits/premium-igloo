// 📌 2026-12-20 산타 주머니 무대(캔버스) — 운영자 "뽑기창도 만든 거로 적용 좀 하고"
//    시안 .claude/mockups/xmas-event/pouch-big.mjs(84 × 88칸 큰 자루) · pouch-anim.mjs(여는 연출)를 브라우저로 옮긴 것. 그림 · 차례는 시안 그대로.
//    흐름: 코인이 자루에 쏙 → 흔들림(응답을 기다리는 동안 계속) → 닫힌 채 천 틈으로 등급 빛이 샘(등급마다 한 칸씩)
//          → (전설 이상) 하얗게 달아오르며 움츠림 → 매듭이 터지며 입구로 빛 → 상자가 결과 카드 자리로 내려앉고 무대가 어두워짐
//          → 낮은 등급부터 상자가 열리며 그 자리에서 실제 카드(DOM) → 끝(확인 단추)
//    ⚠ 12/20 반려 이력: 빛이 주머니 입구 원판에서 나오던 것 · 입구 타원판 · 결과 판이 무대를 통째로 덮던 것 · 남색 판 가운데 눈 더미 받침
//    캔버스 두 장 — base(장면 · 자루 · 어둡게 · 상자) 아래, 결과 카드(DOM) 가운데, fx(반짝이 · 빛줄기) 위. 캔버스 1px = 그림 1칸, CSS 로 s 배 키움(pixelated)

// ── 색(시안 christmas/xm.mjs 와 같은 값) ──
const XM = {
  r0: "#3f0a14", r1: "#8a1626", r2: "#c42a36", r3: "#ec5050", r4: "#ff9c8c",
  g0: "#0a2618", g1: "#174a30", g2: "#256f42", g3: "#3f9c58", g4: "#86d27e",
  y0: "#4a2c06", y1: "#a0601a", y2: "#e0a030", y3: "#ffd060", y4: "#fff3b8",
  w0: "#34405e", w1: "#8a9cc0", w2: "#c4d4ec", w3: "#e8f1ff", w4: "#ffffff",
  c0: "#5a3c22", c1: "#d3b68a", c2: "#f2dfc0", c3: "#fff6e6", c4: "#ffffff",
};
const colorOf = (c) => XM[c] || c;
const isTone = (c) => typeof c === "string" && /^[a-z][0-4]$/.test(c) && !!XM[c];
const tone = (c, d) => (isTone(c) ? c[0] + Math.max(1, Math.min(4, +c[1] + d)) : c);
export const RAR = ["#9aa3b2", "#3ccf6a", "#45b4ff", "#a35cff", "#ffb020", "#e0409a", "#3fe0d0"]; // lib/rarity.js 색
const hexRGB = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => { const A = hexRGB(a), B = hexRGB(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
const light = (c) => mix(c, "#ffffff", 0.55), dark = (c) => mix(c, "#000000", 0.38);

// ── 칸 그림 ──
function grid(w, h) {
  const m = new Map();
  const g = {
    w, h, m,
    put(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h && c) m.set(y * w + x, c); },
    get(x, y) { return x < 0 || y < 0 || x >= w || y >= h ? undefined : m.get(y * w + x); },
    has(x, y) { return g.get(x, y) !== undefined; },
  };
  return g;
}
const each = (g, fn) => { for (const [k, c] of g.m) fn(k % g.w, (k / g.w) | 0, c); };
function over(dst, src, dx = 0, dy = 0) { each(src, (x, y, c) => dst.put(x + dx, y + dy, c)); return dst; }
function shadeEdges(g, { by = "any" } = {}) {
  const src = new Map(g.m), at = (x, y) => (x < 0 || y < 0 || x >= g.w || y >= g.h ? undefined : src.get(y * g.w + x));
  for (const [k, c] of src) {
    if (!isTone(c) || c[1] === "0") continue;
    const x = k % g.w, y = (k / g.w) | 0;
    const o = (a, b) => { const v = at(x + a, y + b); return !v || (by === "same" && v[0] !== c[0]); };
    const d = o(1, 0) || o(0, 1) ? -1 : o(-1, 0) || o(0, -1) ? 1 : 0;
    if (d) g.put(x, y, tone(c, d));
  }
}
function outlineAll(g, { color = null } = {}) {
  const add = [];
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    if (g.has(x, y)) continue;
    for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { const v = g.get(x + a, y + b); if (v) { add.push([x, y, color || (isTone(v) ? v[0] + "0" : "#120c10")]); break; } }
  }
  for (const [x, y, c] of add) g.put(x, y, c);
}
function obj(w, h, test, { bevel = true, outline = true, by = "any" } = {}) {
  const g = grid(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = test(x + 0.5, y + 0.5, x, y); if (c) g.put(x, y, c); }
  if (bevel) shadeEdges(g, { by });
  if (outline) outlineAll(g);
  return g;
}
const inPoly = (px, py, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c; } return c; };
const inEll = (px, py, cx, cy, a, b, tilt = 0) => { const dx = px - cx, dy = py - cy, c = Math.cos(tilt), s = Math.sin(tilt); const u = dx * c + dy * s, v = -dx * s + dy * c; return (u * u) / (a * a) + (v * v) / (b * b) <= 1; };
const dSeg = (px, py, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1))); return Math.hypot(px - ax - vx * t, py - ay - vy * t); };

// ── 큰 자루(시안 pouch-big.mjs) ──
const W = 84, H = 88, CX = 42;
let OP = 0, TIED = true, MOUTH = null, LEAK = null;
const LEAK_ORDER = [9, 11, 10, 1, 7, 0, 8, 2, 6, 3, 5, 4];
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const bez = (a, b, c, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]; });
const T = (m, n) => m + Math.max(1, Math.min(4, n));
const nearPath = (px, py, P) => { let best = 99, bi = 1; for (let i = 1; i < P.length; i++) { const d = dSeg(px, py, P[i - 1][0], P[i - 1][1], P[i][0], P[i][1]); if (d < best) { best = d; bi = i; } } const [ax, ay] = P[bi - 1], [bx, by] = P[bi]; return { d: best, t: bi / (P.length - 1), side: (bx - ax) * (py - ay) - (by - ay) * (px - ax) }; };
const BOX = [[11, 52], [11.5, 41], [19.5, 34.5], [28.5, 37.5], [21.5, 54]];
const BOX_RIDGE = [[19.5, 34.5], [21, 45.5], [21.5, 54]];
const BALL = [66, 60, 8.6, 8.2];
const CREASES = [];
for (let k = -4; k <= 4; k++) {
  const sx = CX + k * 1.4, sy = 37.4, a = Math.PI / 2 - k * 0.3, L = k % 2 ? 7 : 10.5;
  CREASES.push(bez([sx, sy], [sx + Math.cos(a) * L * 0.5 + k * 0.4, sy + Math.sin(a) * L * 0.5], [sx + Math.cos(a) * L, sy + Math.sin(a) * L]));
}
CREASES.push(bez([37.5, 38], [28, 47], [23.5, 62]), bez([41, 39], [38.5, 53], [36.5, 69]), bez([46.5, 38], [55, 46], [57.5, 57]));
const SAG = bez([18, 72], [42, 78.5], [66, 71]);
const inBody = (px, py) => {
  if (py > 80.5) return false;
  const a = 30 + Math.max(0, py - 60) * 0.18, nx = (px - CX) / a, ny = (py - 57) / 24;
  return nx * nx + ny * ny < 1 || inPoly(px, py, BOX) || inEll(px, py, BALL[0], BALL[1], BALL[2], BALL[3]);
};
function body() {
  return obj(W, H, (px, py) => {
    if (!inBody(px, py)) return null;
    const ex = (px - CX) / 34, ey = (py - 56) / 26, n2 = Math.min(0.98, ex * ex + ey * ey), nz = Math.sqrt(1 - n2);
    let lit = -0.62 * ex - 0.55 * ey + 0.56 * nz;
    if (inPoly(px, py, BOX)) { const r = nearPath(px, py, BOX_RIDGE); lit = r.side > 0 ? 0.95 : 0.45; if (r.d < 0.6) lit = 1; }
    if (inEll(px, py, BALL[0], BALL[1], BALL[2], BALL[3])) lit = -0.5 * (px - BALL[0]) / 8.6 - 0.6 * (py - BALL[1]) / 8.2 + 0.3;
    let n = lit > 0.9 ? 4 : lit > 0.62 ? 3 : lit > 0.22 ? 2 : 1;
    if (n === 1 && (px - CX) / 32 > 0.8 && py < 72) n = 2;
    if (!inPoly(px, py, BOX) && inPoly(px + 1, py - 1, BOX)) n = 1;
    if (!inEll(px, py, BALL[0], BALL[1], BALL[2], BALL[3]) && inEll(px + 1.2, py, BALL[0], BALL[1], BALL[2], BALL[3]) && px < BALL[0]) n -= 1;
    for (let ci = 0; ci < CREASES.length; ci++) {
      const C = CREASES[ci], { d, t, side } = nearPath(px, py, C);
      if (t > 0.94) continue;
      const w = 0.8 - t * 0.4;
      if (LEAK && LEAK_ORDER.indexOf(ci) < LEAK.n && t < LEAK.reach) { if (d < w + 0.45) return LEAK.hot; if (d < w + 1.5) return LEAK.c; }
      if (d < w) n = Math.min(n, 2) - 1;
      else if (d < w + 1.2 && side < 0) n += 1;
    }
    if (nearPath(px, py, SAG).d < 0.6 && Math.abs(px - CX) < 21) { if (LEAK && LEAK.sag) return LEAK.c; n -= 1; }
    return T("r", n);
  });
}
function patch() {
  const c = 0.14, s = Math.sin(c), co = Math.cos(c), cx = 53, cy = 67.5, hx = 5.6, hy = 4.6;
  return obj(W, H, (px, py) => {
    const u = (px - cx) * co + (py - cy) * s, v = -(px - cx) * s + (py - cy) * co;
    if (Math.abs(u) > hx || Math.abs(v) > hy) return null;
    const edgeU = Math.abs(Math.abs(u) - (hx - 1)) < 0.5 && Math.abs(v) < hy - 1, edgeV = Math.abs(Math.abs(v) - (hy - 1)) < 0.5 && Math.abs(u) < hx - 1;
    if ((edgeU && Math.floor(v + 10) % 2 === 0) || (edgeV && Math.floor(u + 10) % 2 === 0)) return "y3";
    const lu = Math.floor(u + 21) % 3 === 0, lv = Math.floor(v + 21) % 3 === 0;
    return lu && lv ? "g1" : lu || lv ? "g2" : "g3";
  }, { bevel: false });
}
function neck() {
  return obj(W, H, (px, py) => {
    if (py < 29 || py > 38) return null;
    const hw = 4.6 + (py - 29) * 0.3 + OP * 3.5;
    if (Math.abs(px - CX) > hw) return null;
    const k = Math.floor(px - CX + 30) % 3;
    if (k === 0 && LEAK && LEAK.neck) return LEAK.hot;
    return k === 0 ? "r1" : k === 1 && px < CX + 2 ? "r3" : "r2";
  }, { bevel: false });
}
const LOBES0 = [
  { tx: CX - 6.2, ty: 9.6, r: 6.4, nx: CX - 1.2, back: true, ox: -4.6, oy: 3.2 },
  { tx: CX + 6.2, ty: 9.6, r: 6.4, nx: CX + 1.2, back: true, ox: 4.6, oy: 3.2 },
  { tx: CX - 15.4, ty: 15.2, r: 6, nx: CX - 3, back: false, ox: -6, oy: 5.4 },
  { tx: CX + 15.4, ty: 15.2, r: 6, nx: CX + 3, back: false, ox: 6, oy: 5.4 },
  { tx: CX, ty: 14.4, r: 6, nx: CX, back: false, ox: 0, oy: 11.5 },
];
const lobesAt = () => LOBES0.map((L) => ({ ...L, tx: L.tx + L.ox * OP, ty: L.ty + L.oy * OP, nx: L.nx + Math.sign(L.ox) * OP * 3.2, r: L.r - (L.ox === 0 ? OP * 1.6 : 0) }));
function mouth() {
  const P = [[CX - 13 * OP, 24], [CX - 10.5 * OP, 15.5], [CX - 4 * OP, 12.6], [CX + 4 * OP, 12.6], [CX + 10.5 * OP, 15.5], [CX + 13 * OP, 24]];
  return obj(W, H, (px, py) => {
    if (!inPoly(px, py, P)) return null;
    const ang = Math.atan2(px - CX, 31 - py), ridge = Math.floor(ang * 9 + 40) % 2 === 0;
    if (MOUTH && py > 21) return ridge ? MOUTH.core : MOUTH.edge;
    if (MOUTH && py > 17.5) return ridge ? MOUTH.edge : "r0";
    return ridge ? "r1" : "r0";
  }, { bevel: false, outline: false });
}
function lobe(L) {
  const g = grid(W, H);
  const NY = 31.8, poly = [[L.nx - 3.2, NY], [L.tx - L.r, L.ty], [L.tx + L.r, L.ty], [L.nx + 3.2, NY]];
  over(g, obj(W, H, (px, py) => {
    if (py > NY || !(inPoly(px, py, poly) || Math.hypot(px - L.tx, py - L.ty) < L.r)) return null;
    const k = Math.max(0, Math.min(1, (NY - py) / (NY - L.ty))), mx = L.nx + (L.tx - L.nx) * k, hw = 3.2 + (L.r - 3.2) * k, u = (px - mx) / hw;
    let n = u < -0.45 ? 3 : u > 0.4 ? 1 : 2;
    if (u < -0.62 && py < L.ty + 6) n = 4;
    if (Math.abs(u - 0.1) < 0.12 && k > 0.15 && k < 0.8) { if (LEAK && LEAK.lobes && !L.back) return LEAK.c; n = Math.min(n, 2) - 1; }
    if (L.back) n -= 1;
    return T("r", n);
  }));
  over(g, obj(W, H, (px, py) => {
    const dx = px - L.tx, dy = py - L.ty, d = Math.hypot(dx, dy), th = Math.atan2(dy, dx);
    if (dy > -0.6 - (L.back ? 0 : 0.5)) return null;
    const out = L.r + 0.7 + 0.7 * Math.abs(Math.sin(th * 4.5)), inn = L.r - 1.7 - 0.5 * Math.abs(Math.sin(th * 4.5 + 1));
    if (d > out || d < inn) return null;
    const lit = -0.65 * (dx / d) - 0.75 * (dy / d), edge = (d - inn) / (out - inn);
    let c = lit > 0.55 && edge > 0.3 ? "w4" : lit > -0.25 ? "w3" : "w2";
    if (edge < 0.25) c = "w2";
    if (hash(Math.floor(px), Math.floor(py)) > 0.9) c = "w2";
    if (L.back) c = c === "w4" ? "w3" : c === "w3" ? "w2" : "w1";
    return c;
  }));
  return g;
}
function ruffle(which = "all") {
  const g = grid(W, H), Ls = lobesAt();
  if (which !== "front") { for (const L of Ls.filter((x) => x.back)) over(g, lobe(L)); if (OP > 0.2) over(g, mouth()); }
  if (which !== "back") for (const L of Ls.filter((x) => !x.back)) over(g, lobe(L));
  return g;
}
const ropeY = (px) => 32.6 + OP * 0.8 + ((px - CX) / (7 + OP * 3)) ** 2 * 0.8;
const twist = (px, py) => Math.floor(px + py + 40) % 3;
function rope() {
  return obj(W, H, (px, py) => {
    if (Math.abs(px - CX) > 6.6 + OP * 3.6) return null;
    const d = py - ropeY(px);
    if (Math.abs(d) > 1.7) return null;
    const s = twist(px, py);
    if (d < -0.7 && s !== 0) return "y4";
    return s === 0 ? "y1" : s === 1 ? "y3" : "y2";
  });
}
const TAILS = [bez([40.6, 35], [37.5, 40], [38.2, 46]), bez([43.6, 35], [47.6, 40], [46.4, 47.2])];
function bow() {
  const g = grid(W, H);
  for (const P of TAILS) {
    over(g, obj(W, H, (px, py) => {
      const { d } = nearPath(px, py, P);
      if (d > 1.05) return null;
      return twist(px, py * 1.3) === 0 ? "y1" : px < P[P.length - 1][0] ? "y3" : "y2";
    }));
    const [ex, ey] = P[P.length - 1];
    over(g, obj(W, H, (px, py) => {
      const dx = px - ex, dy = py - ey;
      if (dy > -0.4 && dy < 1.6 && Math.abs(dx) < 2.1) return dx < 0 ? "y4" : "y3";
      if (dy >= 1.6 && dy < 8.6 + 0.9 * Math.sin(px * 2.3) && Math.abs(dx) < 1.8 + (dy - 1.6) * 0.24) return dx > 1.1 ? "y1" : Math.floor(px + 20) % 2 ? "y3" : "y2";
      return null;
    }));
  }
  if (!TIED) return g;
  for (const [cx, tilt, flip] of [[36.4, -0.32, false], [47.6, 0.32, true]]) {
    over(g, obj(W, H, (px, py) => {
      if (!inEll(px, py, cx, 31.6, 4.8, 2.9, tilt) || inEll(px, py, cx + (flip ? 0.5 : -0.5), 31.4, 2.4, 1, tilt)) return null;
      const s = twist(px, py);
      if (py < 31 && s !== 0) return "y4";
      return s === 0 ? "y1" : (px < cx) !== flip ? "y3" : "y2";
    }));
  }
  over(g, obj(W, H, (px, py) => {
    const d = Math.hypot((px - CX) / 2.5, (py - 33) / 2.2);
    if (d > 1) return null;
    return d < 0.5 && px < CX ? "y4" : twist(px * 0.8, py) === 0 ? "y1" : "y3";
  }));
  return g;
}
function holly() {
  const g = grid(W, H);
  const LEAF = ["..a...a....", ".aaa.aaa.a.", "abbbbbbbbbb", "vvvvvvvvvv.", "ccccccccccc", ".ccc.ccc.c.", "..c...c...."];
  const pal = { a: "g4", b: "g3", v: "g2", c: "g2" };
  const stamp = (x0, y0, flip) => { const leaf = grid(W, H); LEAF.forEach((row, j) => [...row].forEach((ch, i) => { if (pal[ch]) leaf.put(x0 + (flip ? row.length - 1 - i : i), y0 + j, pal[ch]); })); outlineAll(leaf); return leaf; };
  over(g, stamp(24, 23, false));
  over(g, stamp(33, 22, true));
  for (const [x, y] of [[33.4, 26.2], [36, 26.2], [34.7, 24]]) over(g, obj(W, H, (px, py) => { const d = Math.hypot(px - x, py - y); return d > 1.6 ? null : px < x - 0.2 && py < y - 0.2 ? "r4" : "r3"; }, { bevel: false }));
  return g;
}
function tag() {
  const g = grid(W, H);
  for (const [x, y] of bez([48.5, 34.4], [53, 35.5], [55.6, 39.4], 10)) g.put(x, y, "w2");
  const t = -0.12, c = Math.cos(t), s = Math.sin(t), cx = 57.6, cy = 45.4;
  over(g, obj(W, H, (px, py) => {
    const u = (px - cx) * c + (py - cy) * s, v = -(px - cx) * s + (py - cy) * c;
    if (Math.abs(u) > 4 || Math.abs(v) > 5.6) return null;
    if (v < -3.2 && Math.abs(u) > 4 - (-3.2 - v) * 1.3) return null;
    if (Math.hypot(u, v + 3.7) < 0.75) return null;
    return u < -2.7 ? "c3" : "c2";
  }));
  const ST = ["..#..", ".###.", "#####", ".###.", ".#.#."];
  ST.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === "#") g.put(Math.round(cx - 2.5 + i), Math.round(cy - 1.5 + j), "r2"); }));
  return g;
}
function sackAt({ open = 0, tied = true, mouth: m = null, leak = null, part = "all" } = {}) {
  OP = open; TIED = tied; MOUTH = m; LEAK = leak;
  const g = grid(W, H);
  if (part !== "front") { over(g, body()); over(g, patch()); over(g, neck()); over(g, ruffle("back")); }
  if (part !== "back") { over(g, ruffle("front")); over(g, rope()); over(g, bow()); over(g, holly()); over(g, tag()); }
  OP = 0; TIED = true; MOUTH = null; LEAK = null;
  return g;
}
function squash(g, sx, sy) {
  if (sx === 1 && sy === 1) return g;
  const out = grid(g.w, g.h), bx = CX, by = 81;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) { const c = g.get(Math.round(bx + (x - bx) / sx), Math.round(by + (y - by) / sy)); if (c) out.put(x, y, c); }
  return out;
}

// ── 연출 조각(시안 pouch-anim.mjs) ──
function coin(g, cx, cy, ph) {
  const a = [2.7, 1.8, 0.8, 1.8][ph % 4], b = 2.7;
  over(g, obj(9, 9, (px, py) => { const dx = px - 4.5, dy = py - 4.5; if ((dx / a) ** 2 + (dy / b) ** 2 > 1) return null; if (ph % 4 === 2) return "y2"; return dx + dy < -2 ? "y4" : dx + dy > 1.8 ? "y1" : "y3"; }, { bevel: false }), Math.round(cx - 4.5), Math.round(cy - 4.5));
}
function spark(g, x, y, n, c, core = "#ffffff") {
  x = Math.round(x); y = Math.round(y);
  for (let i = 1; i <= n; i++) { g.put(x + i, y, c); g.put(x - i, y, c); g.put(x, y + i, c); g.put(x, y - i, c); }
  g.put(x, y, core);
}
function gift(size, c) {
  const g = grid(size, size + 3), m = (size - 1) / 2, lid = 3 + Math.max(1, Math.floor(size / 4)), Lc = light(c), Dc = dark(c);
  for (let y = 3; y < size + 3; y++) for (let x = 0; x < size; x++) {
    let col = x === 0 || y === 3 ? Lc : x === size - 1 || y === size + 2 ? Dc : c;
    if (y === lid) col = Dc;
    if (Math.abs(x - m) < (size > 12 ? 1.5 : 0.6)) col = x < m ? "y4" : "y3";
    g.put(x, y, col);
  }
  for (const [a, b] of [[-1, 2], [-2, 1], [-3, 0], [-2, 0], [1, 2], [2, 1], [3, 0], [2, 0]]) g.put(m + a, b, a < 0 ? "y3" : "y2");
  g.put(m, 2, "y4");
  outlineAll(g);
  return g;
}
const giftCache = new Map();
const giftOf = (size, c) => { const k = size + c; if (!giftCache.has(k)) giftCache.set(k, gift(size, c)); return giftCache.get(k); };
function glowGift(size, C) { const k = "g" + size + C; if (giftCache.has(k)) return giftCache.get(k); const gs = giftOf(size, C), out = grid(gs.w, gs.h); each(gs, (x, y, c) => out.put(x, y, c === "#120c10" ? C : c === dark(C) ? light(C) : c)); giftCache.set(k, out); return out; }
function split(gs) { const cut = 3 + Math.max(1, Math.floor(gs.w / 4)) + 1, body = grid(gs.w, gs.h), lid = grid(gs.w, gs.h); each(gs, (x, y, c) => (y < cut ? lid : body).put(x, y, c)); return { body, lid }; }
const putC = (g, src, cx, cy) => over(g, src, Math.round(cx - src.w / 2), Math.round(cy - src.h / 2));
const bezPt = (a, c, b, t) => [(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]];
const ease = (t) => 1 - (1 - t) ** 2;

// ── 캔버스 ──
const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
function gridCanvas(g) {
  const cv = document.createElement("canvas");
  cv.width = g.w; cv.height = g.h;
  const ctx = cv.getContext("2d"), img = ctx.createImageData(g.w, g.h);
  const rgb = new Map();
  each(g, (x, y, c) => { const hex = colorOf(c); if (!rgb.has(hex)) rgb.set(hex, hexRGB(hex)); const [r, gg, b] = rgb.get(hex), p = (y * g.w + x) * 4; img.data[p] = r; img.data[p + 1] = gg; img.data[p + 2] = b; img.data[p + 3] = 255; });
  ctx.putImageData(img, 0, 0);
  return cv;
}
// 기록해 뒀다가 차례대로 그리는 붓 — put(칸) · img(굽힌 그림)
const brush = () => { const ops = []; return { ops, put(x, y, c) { if (c) ops.push([Math.round(x), Math.round(y), c]); }, img(cv, x, y) { ops.push([cv, Math.round(x), Math.round(y)]); } }; };
function flush(ctx, ops) {
  for (const o of ops) {
    if (typeof o[0] === "object") ctx.drawImage(o[0], o[1], o[2]);
    else { ctx.fillStyle = colorOf(o[2]); ctx.fillRect(o[0], o[1], 1, 1); }
  }
}

// 📌 무대 하나 — base · fx 캔버스, 소리 · 카드 · 끝을 알리는 손잡이
//    play({ n, onLand, onShake, onStep(k), onBurst, onReveal(i, rank) }) → { resolve(ranks, getCards), fail(), skip() }
export function createPouchStage(base, fx, { onCards, onDone } = {}) {
  const bctx = base.getContext("2d"), fctx = fx.getContext("2d");
  let L = null; // 자리
  let sceneCv = null;
  const sackCache = new Map();
  let timer = 0, t = 0, q = [], mode = "idle", run = null, dead = false;

  const sackCv = (o) => {
    const key = JSON.stringify([o.open || 0, o.tied !== false, o.mouth || 0, o.leak || 0, o.part || "all", o.sx || 1, o.sy || 1]);
    if (!sackCache.has(key)) sackCache.set(key, gridCanvas(squash(sackAt({ open: o.open || 0, tied: o.tied !== false, mouth: o.mouth || null, leak: o.leak || null, part: o.part || "all" }), o.sx || 1, o.sy || 1)));
    return sackCache.get(key);
  };
  const sack = (g, o = {}) => {
    const x = L.SX + (o.dx || 0), y = L.SY + (o.dy || 0);
    if (!o.fx) return g.img(sackCv({ ...o, part: "all" }), x, y);
    g.img(sackCv({ ...o, part: "back" }), x, y);
    o.fx(g);
    g.img(sackCv({ ...o, part: "front" }), x, y);
  };

  // 무대 밤 장면 — 하늘 띠 · 별 · 먼 언덕 · 전나무 그림자 · 가까운 언덕 · 무대 폭 전체 눈 바닥(평평한 단색 띠만)
  function buildScene() {
    const { cols, rows, MX, GY } = L, g = grid(cols, rows);
    const farY = (x) => GY - 24 + 4 * Math.sin(x * 0.045 + 1) + 2.5 * Math.sin(x * 0.12);
    const nearY = (x) => GY - 11 + 3.5 * Math.sin(x * 0.06 + 2.2) + 1.5 * Math.sin(x * 0.17);
    const groundY = (x) => (Math.abs(x - MX) < 44 ? GY : GY + 0.9 * Math.sin(x * 0.09) + 0.5);
    const sky = (y) => { const f = y / Math.max(1, GY - 24); return f < 0.45 ? "#0b1324" : f < 0.75 ? ((y % 2) && f < 0.5 ? "#0b1324" : "#0d172b") : (y % 2) && f < 0.8 ? "#0d172b" : "#101c33"; };
    const PINES = [[6, 7], [12, 9], [17, 6], [MX - 52, 8], [MX - 46, 6], [MX + 47, 9], [MX + 54, 7], [cols - 14, 8], [cols - 8, 10]];
    const pine = (x, y) => PINES.some(([px, h]) => { const b = farY(px) + 1, top = b - h, k = (y - top) / h; return y >= top && y <= b && Math.abs(x + 0.5 - px) < 0.5 + k * h * 0.32 && !(Math.floor(y - top) % 3 === 2 && Math.abs(x + 0.5 - px) > k * h * 0.22); });
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      let c = sky(y);
      if (y >= farY(x)) c = y < farY(x) + 1.2 ? "#2a3d62" : "#16243f";
      if (pine(x, y) && y < farY(x) + 2) c = "#0e1930";
      if (y >= nearY(x)) c = y < nearY(x) + 1.2 ? "#3a5584" : "#1d2f52";
      const gy = groundY(x);
      if (y >= gy) {
        const d = y - gy, pool = Math.hypot((x - MX) / 46, (y - GY - 2) / 6) < 1;
        c = d < 1 ? "#c4d4ec" : pool ? "#a9bcdf" : d < 5 ? "#8a9cc0" : d < 14 ? "#7486ad" : "#66779e";
        if (Math.hypot((x - MX - 2) / 33, (y - GY - 0.6) / 2.6) < 1) c = "#55678f";
        if (d > 1 && hash(x, y) > 0.985) c = "#e8f1ff";
      }
      g.put(x, y, c);
    }
    for (let i = 0; i < 46; i++) { const x = 2 + Math.floor(hash(i, 7) * (cols - 4)), y = 2 + Math.floor(hash(i, 13) * Math.max(1, GY - 30)); if (y < farY(x) - 2) g.put(x, y, i % 3 ? "#5a6f99" : "#9cb0d8"); }
    sceneCv = gridCanvas(g);
  }
  // 반짝이는 별 · 내리는 눈(1칸) — 칸마다
  function sceneLive(g, f) {
    const { cols, GY } = L;
    if (reduced()) return;
    for (let i = 0; i < 7; i++) { const x = 6 + ((i * 37) % Math.max(1, cols - 12)), y = 4 + ((i * 23) % Math.max(4, GY - 34)); if ((f + i * 2) % 6 < 3) spark(g, x, y, 1, "#9cb0d8", "#e8f1ff"); else g.put(x, y, "#9cb0d8"); }
    for (let i = 0; i < 22; i++) { const x = 2 + ((i * 41) % Math.max(1, cols - 4)), y = (i * 29 + f * (1 + (i % 2))) % GY; if (y < GY - 1) g.put(x + Math.round(Math.sin((f + i) * 0.4)), y, i % 3 ? "#8a9cc0" : "#c4d4ec"); }
  }

  // 한 칸 그리기 — 밑(장면 · 자루) → 어둡게 → 위(상자) / fx 판
  function paint(fr) {
    const g = brush(), top = brush(), fxL = brush(), meta = { dim: 0, cards: null, btn: false };
    sceneLive(g, t);
    fr.draw(g, top, fxL, meta);
    bctx.clearRect(0, 0, base.width, base.height);
    bctx.drawImage(sceneCv, 0, 0);
    flush(bctx, g.ops);
    if (meta.dim > 0) { bctx.fillStyle = `rgba(5,9,18,${meta.dim})`; bctx.fillRect(0, 0, base.width, base.height); }
    flush(bctx, top.ops);
    fctx.clearRect(0, 0, fx.width, fx.height);
    flush(fctx, fxL.ops);
    if (meta.cards) onCards?.(meta.cards);
    fr.sfx?.();
    t++;
  }
  const idleFrame = { draw: (g) => sack(g), delay: 110 };
  function loop() {
    if (dead) return;
    const visible = base.isConnected && base.offsetParent !== null && !document.hidden;
    let fr = q.shift();
    if (!fr) {
      if (mode === "wait") { q.push(...run.shake()); fr = q.shift(); }
      else if (mode === "play") { mode = "end"; onDone?.(); }
    }
    if (mode === "idle" || mode === "end") fr = fr || (mode === "idle" ? idleFrame : run?.last);
    if (fr && L && sceneCv && (visible || mode !== "idle")) paint(fr);
    timer = setTimeout(loop, fr?.delay || 110);
  }

  function layout(stageW, stageH, narrow) {
    if (!(stageW > 0 && stageH > 0)) return null; // 숨은 창(display none) — 보일 때 다시 잰다
    const s = narrow ? 2 : stageH >= 540 && stageW >= 420 ? 4 : stageH >= 400 ? 3 : 2;
    const cols = Math.ceil(stageW / s), rows = Math.ceil(stageH / s);
    const groundRow = Math.round(rows * 0.665), SY = groundRow - 80, SX = Math.round(cols / 2 - CX);
    const left = Math.floor((stageW - cols * s) / 2);
    L = { s, cols, rows, left, SX, SY, MX: SX + CX, MY: SY + 16.5, GY: SY + 80, CY: SY + 46 };
    for (const cv of [base, fx]) { cv.width = cols; cv.height = rows; cv.style.width = `${cols * s}px`; cv.style.height = `${rows * s}px`; cv.style.left = `${left}px`; }
    buildScene();
    if (mode === "play" || mode === "wait") skip();
    return { s, groundPx: L.GY * s, floorPx: (L.SY + H) * s };
  }

  // ── 차례 ──
  function play({ n, onLand, onShake }) {
    const { MX, SY } = L;
    const frames = [];
    const frame = (draw, delay = 80, sfx) => frames.push({ draw, delay, sfx });
    // 코인이 자루 위로 쏙 — 뽑은 수만큼(10번은 줄지어)
    const coins = Array.from({ length: n }, (_, k) => ({ x: MX + ((k * 5) % 7) - 3, t0: k }));
    const fallT = (tt) => -3 + 3 * tt + 0.9 * tt * tt, LAND = SY + 7;
    const landAt = (c) => { let tt = 0; while (fallT(tt) < LAND) tt++; return c.t0 + tt; };
    const endCoins = Math.max(...coins.map(landAt)) + 2;
    for (let f = 0; f < (reduced() ? 0 : endCoins); f++) {
      const hit = coins.some((c) => landAt(c) === f);
      frame((g) => {
        sack(g, hit ? { sx: 1.02, sy: 0.97 } : {});
        for (const c of coins) { const tt = f - c.t0; if (tt < 0) continue; if (f < landAt(c)) coin(g, c.x, fallT(tt), tt); else if (f === landAt(c)) spark(g, c.x, LAND - 2, 2, "y3"); }
      }, 80, hit ? onLand : undefined);
    }
    const SH = [[-2, 0], [2, -1], [-2, 0], [2, -1], [-1, 0], [1, 0]];
    const shake = () => reduced() ? [{ draw: (g) => sack(g), delay: 110 }] : SH.map(([dx, dy], i) => ({ draw: (g) => sack(g, { dx, dy }), delay: 80, sfx: i === 0 ? onShake : undefined }));
    q = [...frames, ...shake()];
    mode = "wait";
    run = { shake, last: null };
    if (!timer) loop();
  }

  // 응답이 오면 나머지 — ranks: 결과마다 등급 번호(0 일반 ~ 6 유물) · getCards(): 결과 카드 가운데(무대 px)
  function resolve(ranks, getCards, { onStep, onBurst, onPop, onTop } = {}) {
    const { MX, MY, SX, SY, CY, s } = L, n = ranks.length;
    const top = Math.max(...ranks), F = [];
    const frame = (draw, delay = 80, sfx) => F.push({ draw, delay, sfx });
    const per = n === 1 ? 3 : 2, big = top >= 4;
    const leakOf = (k, hotter) => ({ n: [1, 2, 3, 7, 11, 12, 12][k], reach: [0.45, 0.6, 0.8, 0.94, 0.94, 0.94, 0.94][k], c: RAR[k], hot: hotter ? "#ffffff" : light(RAR[k]), neck: k >= 2, lobes: k >= 3 });
    const GAPS = [[SX + CX - 10.8, SY + 7], [SX + CX + 10.8, SY + 7], [SX + CX, SY + 3]];
    const streaks = (g, k, len, tt) => GAPS.slice(0, k >= 2 ? 3 : k >= 1 ? 2 : 0).forEach(([x, y], i) => {
      const Ln = len - ((tt + i) % 2);
      for (let j = 0; j < Ln; j++) { if (j > Ln * 0.6 && (j + tt) % 2) continue; g.put(x, y - j, j < Ln * 0.4 ? light(RAR[k]) : RAR[k]); }
    });
    const rise = (g, k, tt, cnt) => { for (let i = 0; i < cnt; i++) { const bx = SX + 18 + ((i * 23) % 48), by = SY + 44 + ((i * 17) % 22), yy = by - ((tt * 2 + i * 5) % 18); g.put(bx, yy, i % 2 ? RAR[k] : light(RAR[k])); } };
    const motes = Array.from({ length: 18 }, (_, i) => ({ a: (i / 18) * Math.PI * 2 + (i % 3) * 0.3, r0: 56 + (i % 4) * 7 }));
    const drawMotes = (g, c, tt, Tt) => { for (const m of motes) { const r = m.r0 * (1 - Math.min(1, tt / Tt)) ** 1.4; if (r < 20) continue; const x = MX + Math.cos(m.a) * r, y = CY + Math.sin(m.a) * r * 0.8; g.put(x, y, "#ffffff"); g.put(x + 1, y, c); g.put(x - 1, y, c); g.put(x, y + 1, c); g.put(x, y - 1, c); } };
    let gT = 0;
    // 닫힌 채 천 틈으로 빛이 샌다 — 등급이 오를 때마다 새는 줄이 늘고 색이 바뀐다
    for (let k = 0; k <= top; k++) for (let j = 0; j < per; j++) {
      const fi = F.length, mt = big && k >= 3 ? gT++ : 0;
      frame((g) => {
        const shakeX = k >= 3 ? (fi % 2 ? 1 : -1) : 0;
        sack(g, { leak: leakOf(k), dx: shakeX, dy: j === 0 ? -1 : 0, sy: j === 0 ? 1.02 : 1 });
        streaks(g, k, 3 + k * 2, fi);
        rise(g, k, fi, 3 + k * 2);
        if (big && k >= 3) drawMotes(g, RAR[Math.min(k, top)], mt, 14);
      }, 80, j === 0 ? () => onStep?.(k) : undefined);
    }
    // (전설 이상) 숨 고르기 — 틈이 하얗게 달아오르고 자루가 떨며 움츠린다
    if (big) [[0.98, 1], [0.97, -1], [0.95, 2], [0.95, -2]].forEach(([sy, dx]) => { const fi = F.length, mt = gT++; frame((g) => { sack(g, { leak: leakOf(top, true), sy, dx }); streaks(g, top, 12, fi); drawMotes(g, RAR[top], mt, 14); }); });
    // 매듭이 터지며 자락이 확 벌어지고 입구로 빛이 쏟아진다
    const C = RAR[top];
    const mouthOf = (k, dimmed) => ({ edge: RAR[k], core: dimmed ? dark(RAR[k]) : light(RAR[k]), hot: dimmed ? RAR[k] : "#ffffff" });
    const fan = (g, c, h, tt) => {
      const Lc = light(c);
      for (let i = -5; i <= 5; i++) {
        const a = -Math.PI / 2 + i * 0.12, ln = h * (1 - Math.abs(i) * 0.07) * (0.82 + 0.09 * ((i * 7 + tt + 20) % 3)), dx = Math.cos(a), dy = Math.sin(a);
        for (let r = 0; r < ln; r++) {
          if (r > ln * 0.7 && (r + tt) % 2) continue;
          const x = MX + dx * r, y = MY + 3 + dy * r;
          if (i === 0) { g.put(x - 1, y, Lc); g.put(x, y, "#ffffff"); g.put(x + 1, y, Lc); } else g.put(x, y, Math.abs(i) % 2 ? c : Lc);
        }
      }
    };
    const rays = (g, c, len, thick, dotted, cx = MX, cy = MY, all = false) => {
      const Lc = light(c), DIRS = all ? [[-90, 1], [-45, 0.65], [0, 1], [45, 0.65], [90, 1], [135, 0.65], [180, 1], [-135, 0.65]] : [[-90, 1], [-55, 0.7], [-125, 0.7], [-22, 0.5], [-158, 0.5]];
      for (const [deg, m] of DIRS) {
        const a = (deg * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a), ln = len * m;
        for (let r = all ? 3 : 6; r < ln; r++) {
          if (dotted && Math.floor(r / 3) % 2) continue;
          const th = Math.max(0, Math.round(thick * (1 - r / ln))), x = cx + dx * r, y = cy + dy * r;
          for (let j = -th; j <= th; j++) g.put(x - dy * j, y + dx * j, Math.abs(j) === th && th > 0 ? c : r < ln * 0.45 ? "#ffffff" : Lc);
        }
      }
    };
    const POP = big ? [[0.55, 96, 3, 64], [1.1, 110, 2, 56], [1, 118, 1, 44], [1, 0, 0, 30]] : [[0.55, 30, 1, 34], [1.1, 38, 0, 28], [1, 0, 0, 18]];
    POP.forEach(([o, len, th, h], i) => { const fi = F.length; frame((g) => {
      if (len) rays(g, C, len, th, i >= 2);
      sack(g, { open: o, tied: false, mouth: mouthOf(top), leak: i === 0 ? leakOf(top, true) : null, dy: i === 0 ? -2 : 0, sy: i === 0 ? 1.04 : 1, fx: (gg) => fan(gg, C, h, fi) });
      for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + (k - 2.5) * 0.7, r = 4 + i * 6; if (i < 3) spark(g, MX + Math.cos(a) * r, SY + 33 + Math.sin(a) * r, 1, "y3", "y4"); }
      if (big) for (let p = 0; p < 22; p++) { const a = (p / 22) * Math.PI * 2, r = 12 + i * 14 + (p % 3) * 4, x = MX + Math.cos(a) * r, y = MY + Math.sin(a) * r * 0.85 + i * i; g.put(x, y, p % 3 ? C : "#ffffff"); g.put(x + 1, y, p % 2 ? light(C) : C); }
    }, 80, i === 0 ? onBurst : undefined); });
    // 상자가 결과 카드 자리로 내려앉고, 무대가 차츰 어두워진다
    let cards = null;
    const cardsAt = () => cards || (cards = (getCards() || []).map(([x, y]) => [(x - L.left) / s, y / s]));
    const OPEN = { open: 1, tied: false }, dimM = mouthOf(top, true), BOXN = n === 10 ? 13 : 21, DIM = 0.55;
    const FL = n === 10 ? 8 : 9, landF = n - 1 + FL;
    const sizeAt = (tt) => (n === 10 ? BOXN : 9 + Math.round(Math.min(1, Math.max(0, tt)) * 6) * 2);
    const posAt = (i, f) => { const tt = (f - i) / FL, [tx, ty] = cardsAt()[i] || [MX, MY], from = [MX, MY + 4], ctrl = [(MX + tx) / 2, Math.min(MY, ty) - (n === 10 ? 34 : 24)]; return { t: tt, xy: tt >= 1 ? [tx, ty] : bezPt(from, ctrl, [tx, ty], ease(tt)) }; };
    const stepDim = (v) => Math.round(v / 0.11) * 0.11;
    for (let f = 0; f <= landF + 1; f++) frame((g, topL, fxL, meta) => {
      meta.dim = stepDim(Math.min(DIM, Math.max(0, (f - 2) / Math.max(1, landF - 2)) * DIM));
      meta.cards = ranks.map(() => "");
      sack(g, { ...OPEN, mouth: dimM, dy: f < n && f % 2 === 0 ? -1 : 0, fx: (gg) => ranks.forEach((rk, i) => { const { t: tt, xy } = posAt(i, f); if (tt >= 0 && tt < 0.2) putC(gg, giftOf(sizeAt(tt), RAR[rk]), ...xy); }) });
      ranks.forEach((rk, i) => {
        const { t: tt, xy: [x, y] } = posAt(i, f);
        if (tt < 0.2) return;
        const gs = giftOf(sizeAt(tt), RAR[rk]);
        putC(topL, gs, x, y);
        if (tt >= 1 && tt < 1 + 1.5 / FL) for (const sd of [-1, 1]) { const bx = x + sd * (gs.w / 2 + 1), by = y + gs.h / 2 - 1; topL.put(bx, by, "#c4d4ec"); topL.put(bx + sd, by - 1, "#8a9cc0"); }
      });
    });
    // 낮은 등급부터 하나씩 톡 — 열린 자리에서 바로 결과 카드. 가장 높은 등급은 맨 끝에 한 박자 쉬며 떨고, 희귀 이상은 상자 테가 등급 색으로 달아오른다
    const order = ranks.map((rk, i) => [rk, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, i]) => i);
    const lastI = order[order.length - 1], openAt = new Map();
    let t0 = n === 10 ? 1 : 4;
    order.forEach((i) => { if (n === 10 && i === lastI) t0 += 4; openAt.set(i, t0); t0 += 2; });
    const ring = (gl, x, y, Cc, r, sparse) => { for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + r * 0.05, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * 0.85; if (sparse) gl.put(px, py, k % 2 ? Cc : "#ffffff"); else spark(gl, px, py, 1, Cc, k % 2 ? "#ffffff" : light(Cc)); } };
    const endF = Math.max(...openAt.values()) + 3;
    for (let f = 0; f <= endF; f++) {
      const opening = ranks.map((_, i) => f - openAt.get(i) === 0);
      frame((g, topL, fxL, meta) => {
        meta.dim = DIM;
        sack(g, { ...OPEN, mouth: dimM });
        meta.cards = ranks.map((rk, i) => { const o = f - openAt.get(i); return o < 1 ? "" : o === 1 ? "pop" : "on"; });
        ranks.forEach((rk, i) => {
          const [x, y] = cardsAt()[i] || [MX, MY], o = f - openAt.get(i), Cc = RAR[rk];
          if (o < 0) {
            const near = i === lastI && o >= -4, dx = near ? (f % 2 ? 1 : -1) : 0;
            putC(topL, near && rk >= 2 ? glowGift(BOXN, Cc) : giftOf(BOXN, Cc), x + dx, y);
            if (near && rk >= 3) for (let sd = -1; sd <= 1; sd++) for (let j = 1; j <= 2 + (4 + o); j++) if ((j + f) % 3) fxL.put(x + sd * Math.round(BOXN / 3), y - BOXN / 2 - 1 - j, j < 3 ? light(Cc) : Cc);
            return;
          }
          const { body: bd, lid } = split(giftOf(BOXN, Cc));
          if (o === 0) { putC(topL, bd, x, y + 1); putC(topL, lid, x, y - 3); ring(fxL, x, y, Cc, BOXN * 0.55, false); if (rk >= 4) rays(fxL, Cc, BOXN * 2.2, 2, false, x, y, true); return; }
          if (o === 1) { putC(fxL, lid, x + 5, y - BOXN); ring(fxL, x, y, Cc, BOXN * 0.95, false); if (rk >= 4) rays(fxL, Cc, BOXN * 2.8, 1, true, x, y, true); }
          if (o === 2) ring(fxL, x, y, Cc, BOXN * 1.25, true);
        });
      }, 80, opening.some(Boolean) ? () => { const i = opening.indexOf(true); (i === lastI ? onTop : onPop)?.(ranks[i]); } : undefined);
    }
    const last = { draw: (g, topL, fxL, meta) => { meta.dim = DIM; sack(g, { ...OPEN, mouth: dimM }); meta.cards = ranks.map(() => "on"); }, delay: 160 };
    F.push(last);
    run = { ...run, last };
    q = F;
    mode = "play";
    if (reduced()) skip();
  }
  function skip() {
    if (mode !== "play" && mode !== "wait") return;
    q = [];
    if (mode === "wait") { mode = "idle"; run = null; return; }
    mode = "end";
    paint(run.last);
    onDone?.();
  }
  function reset() { q = []; mode = "idle"; run = null; fctx.clearRect(0, 0, fx.width, fx.height); }
  function destroy() { dead = true; clearTimeout(timer); }
  return { layout, start: () => { if (!timer) loop(); }, play, resolve, skip, reset, destroy, get mode() { return mode; } };
}

// 📌 2026-12-25 그림 붓 — 크리스마스 선물 연출(./giftFx.js)이 같이 쓴다
export { XM, colorOf, grid, each, over, obj, outlineAll, inPoly, inEll, dSeg, nearPath, bez, hash, hexRGB, spark };
