// 📌 2026-12-17 크리스마스 카드 테두리 칸 그림 — 「황금 종소리」 · 「한밤의 썰매」(11/2 운영자 "좋네 음" 합격 판)
//   ⚠️ .claude/mockups/christmas 시안 코드를 옮겨 온 것(_port_xm.mjs) — 그림을 고치면 시안에서 고치고 다시 옮긴다. 손으로 고치지 말 것
//   lib/cardSkins/xm_art.js 와 bot/src/cardSkins/xm_art.js 는 같은 파일이다. 화면 · 봇이 같이 쓰므로 DOM · 파일 의존이 없어야 한다
//   칸 판 크기(CW · CH)와 폰 여부(THIN)는 setCard 로 넣고 곧바로 그린다(그리는 동안만 쓰는 값 — 비동기 없음)
import { roundRing } from "./round.js";
export let CW = 126, CH = 218, THIN = false, PCN = false, OUT = false; // OUT — 카드 밖으로(2026-12-27): 판이 카드보다 사방 2칸 크고 그 밖 4칸까지 그린다
export const setCard = (w, h, o = {}) => { CW = w; CH = h; THIN = o.thin ?? w < 120; PCN = !!o.pcNarrow; OUT = !!o.out; };
// 폰 카드(안쪽 여백이 좁다) — 테를 얇게 · 종 0.78배 · 썰매 1.05배
const thin = () => THIN;
// 좁은 PC 카드(1024 창 — 글자 시작 28px · 알약 두 줄) — 가랜드를 이름 뒤에서 시작 · 썰매를 작게
const pcNarrow = () => PCN;
export const XM = {
  r0: "#3f0a14", r1: "#8a1626", r2: "#c42a36", r3: "#ec5050", r4: "#ff9c8c", // 산타 빨강
  g0: "#0a2618", g1: "#174a30", g2: "#256f42", g3: "#3f9c58", g4: "#86d27e", // 전나무 초록
  y0: "#4a2c06", y1: "#a0601a", y2: "#e0a030", y3: "#ffd060", y4: "#fff3b8", // 금
  w0: "#34405e", w1: "#8a9cc0", w2: "#c4d4ec", w3: "#e8f1ff", w4: "#ffffff", // 눈 · 털
  i0: "#0c2c4c", i1: "#2a68a4", i2: "#54a4e0", i3: "#9cd6ff", i4: "#e0f6ff", // 얼음 파랑
  b0: "#341808", b1: "#74391a", b2: "#aa602a", b3: "#d48a46", b4: "#f2bc7a", // 생강 과자 · 나무
  k0: "#121016", k1: "#26222e", k2: "#3e3848", k3: "#625a70", k4: "#8e86a0", // 숯 · 쇠
  o0: "#5a1e06", o1: "#b8501a", o2: "#ee842a", o3: "#ffb058", o4: "#ffe0a8", // 당근 주황
  p0: "#4a1036", p1: "#a02a6e", p2: "#e0509a", p3: "#ff8cc4", p4: "#ffd0e6", // 분홍
  n0: "#3a2414", n1: "#6a4428", n2: "#94643c", n3: "#bc8a58", n4: "#e0b884", // 사슴뿔 · 갈색 털
  c0: "#5a3c22", c1: "#d3b68a", c2: "#f2dfc0", c3: "#fff6e6", c4: "#ffffff", // 크림(꼬리표 종이)
};
const isTone = (c) => typeof c === "string" && /^[a-z][0-4]$/.test(c) && XM[c];
const tone = (c, d) => (isTone(c) ? c[0] + Math.max(1, Math.min(4, +c[1] + d)) : c);
const K = (x, y) => x + "," + y;
export function grid(w, h) {
  const m = new Map(), E = OUT ? 4 : 0;
  const key = (x, y) => x + "," + y;
  const g = {
    w, h, m,
    put(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= -E && y >= -E && x < w + E && y < h + E && c) m.set(key(x, y), c); },
    get(x, y) { return m.get(key(x, y)); },
    del(x, y) { m.delete(key(x, y)); },
    has(x, y) { return m.has(key(x, y)); },
    // rows: 문자열 줄 · pal: 글자→색 이름(S3) · "." 투명
    stamp(rows, x0, y0, pal) { rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== "." && ch !== " ") g.put(x0 + i, y0 + j, pal ? pal[ch] : ch); })); },
    // 빈 칸 중 채워진 칸과 4방향으로 닿는 칸에 외곽
    outline(c, diag = false) {
      const add = [];
      for (let y = -1 - E; y <= h + E; y++) for (let x = -1 - E; x <= w + E; x++) {
        if (g.has(x, y)) continue;
        const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].concat(diag ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : []);
        if (n.some(([a, b]) => g.has(x + a, y + b))) add.push([x, y]);
      }
      add.forEach(([x, y]) => g.put(x, y, c));
    },
  };
  return g;
}
const hyp = Math.hypot;
const inPoly = (px, py, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c; } return c; };
const inEll = (px, py, cx, cy, a, b, tilt = 0) => { const dx = px - cx, dy = py - cy, c = Math.cos(tilt), s = Math.sin(tilt); const u = dx * c + dy * s, v = -dx * s + dy * c; return (u * u) / (a * a) + (v * v) / (b * b) <= 1; };
const dSeg = (px, py, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1))); return hyp(px - ax - vx * t, py - ay - vy * t); };
const dPath = (px, py, P) => { let m = 1e9; for (let i = 1; i < P.length; i++) m = Math.min(m, dSeg(px, py, P[i - 1][0], P[i - 1][1], P[i][0], P[i][1])); return m; };
const sdRR = (px, py, cx, cy, hx, hy, r) => { const qx = Math.abs(px - cx) - hx + r, qy = Math.abs(py - cy) - hy + r; return Math.min(Math.max(qx, qy), 0) + hyp(Math.max(qx, 0), Math.max(qy, 0)) - r; };
const sphere = (px, py, cx, cy, r, L, { hi = true } = {}) => {
  const nx = (px - cx) / r, ny = (py - cy) / r, n2 = nx * nx + ny * ny;
  if (n2 > 1) return null;
  const nz = Math.sqrt(1 - n2), lit = -0.55 * nx - 0.6 * ny + 0.58 * nz;
  return L + (hi && lit > 0.93 ? 4 : lit > 0.62 ? 3 : lit > 0.2 ? 2 : 1);
};
function obj(w, h, test, { bevel = true, outline = true, by = "any", ox = 0, oy = 0 } = {}) {
  const g = grid(w, h), E = OUT ? 4 : 0;
  for (let y = -E; y < h + E; y++) for (let x = -E; x < w + E; x++) { const c = test(x + 0.5 - ox, y + 0.5 - oy, x - ox, y - oy); if (c) g.put(x, y, c); }
  if (bevel) shadeEdges(g, { by });
  if (outline) outlineAll(g);
  return g;
}
function shadeEdges(g, { by = "any", keep = [] } = {}) {
  const src = new Map(g.m);
  for (const [k, c] of src) {
    if (!isTone(c) || c[1] === "0" || keep.includes(c[0])) continue;
    const [x, y] = k.split(",").map(Number);
    const o = (a, b) => { const v = src.get(K(x + a, y + b)); return !v || (by === "same" && v[0] !== c[0]); };
    const d = o(1, 0) || o(0, 1) ? -1 : o(-1, 0) || o(0, -1) ? 1 : 0;
    if (d) g.put(x, y, tone(c, d));
  }
}
function outlineAll(g, { diag = false, color = null } = {}) {
  const N = [[0, 1], [1, 0], [0, -1], [-1, 0]].concat(diag ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : []);
  const near = new Set();
  for (const k of g.m.keys()) { const [x, y] = k.split(",").map(Number); for (const [a, b] of N) if (!g.has(x - a, y - b)) near.add(K(x - a, y - b)); }
  const add = [];
  for (const k of near) {
    const [x, y] = k.split(",").map(Number);
    for (const [a, b] of N) { const v = g.get(x + a, y + b); if (v) { add.push([x, y, color || (isTone(v) ? v[0] + "0" : "#120c10")]); break; } }
  }
  for (const [x, y, c] of add) g.put(x, y, c);
}
function over(dst, src, dx = 0, dy = 0) { for (const [k, c] of src.m) { const [x, y] = k.split(",").map(Number); dst.put(x + dx, y + dy, c); } return dst; }
function sprite(rows, pal) { const h = rows.length, w = Math.max(...rows.map((r) => r.length)), g = grid(w, h); rows.forEach((r, j) => [...r].forEach((ch, i) => { if (pal[ch]) g.put(i, j, pal[ch]); })); return g; }
const flipX = (g) => { const out = grid(g.w, g.h); for (const [k, c] of g.m) { const [x, y] = k.split(",").map(Number); out.put(g.w - 1 - x, y, c); } return out; };
export function band(g, inset, t, r, col) {
  const hx = CW / 2 - inset, hy = CH / 2 - inset;
  const x0 = inset, y0 = inset, x1 = CW - inset, y1 = CH - inset, PW = x1 - x0, PH = y1 - y0;
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const d = sdRR(x + 0.5, y + 0.5, CW / 2, CH / 2, hx, hy, r);
    if (d > 0 || d <= -t) continue;
    const row = Math.floor(-d);
    const px = x + 0.5, py = y + 0.5;
    // 둘레 거리 — 위 테 왼→오, 오른쪽 위→아래, 아래 오→왼, 왼쪽 아래→위
    const dt = py - y0, db = y1 - py, dl = px - x0, dr = x1 - px, m = Math.min(dt, db, dl, dr);
    const s = m === dt ? px - x0 : m === dr ? PW + (py - y0) : m === db ? PW + PH + (x1 - px) : 2 * PW + PH + (y1 - py);
    const c = col(row, s, x, y, m === dt ? "t" : m === dr ? "r" : m === db ? "b" : "l");
    if (c) g.put(x, y, c);
  }
}
const HOLLY = [
  "...........gg.....",
  "..........gGg.g...",
  "......g..gGGggg...",
  ".....gg.gGGGgg....",
  "....ggGgGGGgg.....",
  "...gGGGGGGgg......",
  "..ggGGGGgRRr......",
  "g.gGGGGgRrRRr.....",
  ".gGGGGgRRRrRR.....",
  "gGGGGg..rRRRr.....",
  ".gGGg....rRr......",
  "gGGg..............",
  ".gg...............",
];
function holly(flip = false) {
  // 잎 두 장(아래 왼쪽 · 위 오른쪽) + 열매 셋. 잎맥은 밝은 줄
  let g = sprite(HOLLY, { g: "g2", G: "g3", R: "r3", r: "r2" });
  // 열매 반짝
  for (const [x, y] of [[9, 6], [8, 7], [11, 8], [10, 9]]) if (g.get(x, y) === "r3") { g.put(x, y, "r4"); break; }
  g.put(12, 8, "r4"); g.put(9, 10, "r4");
  // 잎맥
  for (const [x, y] of [[2, 10], [3, 9], [4, 8], [5, 7], [11, 3], [10, 4], [9, 5]]) g.put(x, y, "g4");
  if (flip) g = flipX(g);
  outlineAll(g);
  return g;
}
function fir(path, { len = 3.4, lean = 0.55, step = 1 } = {}) {
  const W = Math.max(140, CW), H = Math.max(230, CH), g = grid(W, H);
  const pts = [];
  for (let i = 1; i < path.length; i++) { const [ax, ay] = path[i - 1], [bx, by] = path[i], L = hyp(bx - ax, by - ay); for (let t = 0; t < L; t += 0.5) pts.push([ax + ((bx - ax) * t) / L, ay + ((by - ay) * t) / L, (bx - ax) / L, (by - ay) / L]); }
  const total = pts.length;
  pts.forEach(([x, y, dx, dy], i) => {
    if (i % Math.round(step * 2) !== 0) return;
    const k = 1 - i / total * 0.45; // 끝으로 갈수록 짧게
    for (const s of [-1, 1]) {
      // 바늘 방향 = 줄기 반대(뿌리) 쪽으로 기운 옆
      const nx = -dy * s - dx * lean, ny = dx * s - dy * lean, nl = hyp(nx, ny);
      for (let q = 0; q <= len * k; q += 0.5) g.put(x + (nx / nl) * q, y + (ny / nl) * q, s < 0 ? (q < len * k * 0.6 ? "g3" : "g2") : q < 1 ? "g2" : "g1");
    }
    g.put(x, y, "n2");
  });
  outlineAll(g);
  return g;
}
const rotP = (px, py, cx, cy, t) => { const c = Math.cos(t), s = Math.sin(t), dx = px - cx, dy = py - cy; return [dx * c + dy * s, -dx * s + dy * c]; };
const tw = (g, x, y, big = true, L = "y") => { g.put(x, y, L === "y" ? "y4" : "w4"); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.put(x + a, y + b, L + "3"); if (big) for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) g.put(x + a, y + b, L + "2"); };
export function bigBell(cx, top, h, t = 0) {
  return obj(CW, CH, (px, py) => {
    const [u, v] = rotP(px, py, cx, top, t);
    if (v < -2 || v > h + 4) return null;
    if (v < 0.6 && hyp(u, v + 0.6) < 1.8 && hyp(u, v + 0.6) > 0.8) return "y2"; // 고리
    const tt = Math.max(0, v) / h;
    const hw = h * (0.2 + 0.1 * tt + 0.36 * Math.pow(tt, 2.6));
    if (v >= 0 && v <= h) {
      if (v < h * 0.16 && hyp(u, v - h * 0.2) > h * 0.24) return null; // 둥근 어깨
      if (Math.abs(u) <= hw + (v > h - 2.2 ? 0.8 : 0)) {
        if (v > h - 2.2) return v < h - 1.1 ? "y4" : "y2";               // 입술 띠
        const k = u / hw;
        if (k > -0.62 && k < -0.42 && v > h * 0.12 && v < h * 0.75) return "w4"; // 세로 빛줄
        return k < -0.7 ? "y3" : k < -0.2 ? "y3" : k < 0.35 ? "y2" : "y1";
      }
    }
    if (v > h && v < h + 1.4 && Math.abs(u) < hw * 0.82) return "y0";        // 속 그늘
    if (hyp(u, v - h - 2) < 1.8) return hyp(u + 0.6, v - h - 1.4) < 0.7 ? "y4" : "y2"; // 추
    return null;
  }, { bevel: false });
}
export function velvetBow2(kx, ky, s = 1) {
  return obj(CW, CH, (px, py) => {
    const X = (px - kx) / s, Y = (py - ky) / s;
    if (sdRR(X, Y, 0, 0.4, 2.4, 2.8, 1.1) <= 0) return Y < -0.8 ? "r4" : X > 1 ? "r1" : "r3";
    const L = inEll(X, Y, -7.2, -1.6, 7.2, 4.6, -0.3), Lh = inEll(X, Y, -7.6, -1.2, 3.8, 1.6, -0.3);
    const R = inEll(X, Y, 7.2, -1.6, 7.2, 4.6, 0.3), Rh = inEll(X, Y, 7.6, -1.2, 3.8, 1.6, 0.3);
    if (Lh || Rh) return "r1";
    if (L || R) { const fold = Math.abs(X) < 3.4; return fold ? "r2" : Y < -3.6 ? "r4" : Y < -1 ? "r3" : "r2"; }
    // 짧은 꼬리 — 매듭 아래 양옆으로, 끝 V
    const tA = dPath(X, Y, [[-1, 2], [-4.5, 6.5], [-6, 9.5]]), tB = dPath(X, Y, [[1, 2], [4.5, 6], [5.5, 9]]);
    if ((tA < 1.7 && Y < 9.6 - (Math.abs(X + 6) < 0.8 ? 1.2 : 0)) || (tB < 1.7 && Y < 9.1 - (Math.abs(X - 5.5) < 0.8 ? 1.2 : 0))) return Y > 6 ? "r1" : "r2";
    return null;
  });
}
function garlandPath(path, offs = [0, 2.6, -2.2], len = [3.8, 3.4, 3.2]) {
  const g = grid(CW, CH);
  const L = []; for (let i = 1; i < path.length; i++) L.push(hyp(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const tot = L.reduce((a, b) => a + b, 0);
  const ptAt = (s) => { let acc = 0; for (let i = 0; i < L.length; i++) { if (s <= acc + L[i]) { const t = (s - acc) / L[i]; const [ax, ay] = path[i], [bx, by] = path[i + 1]; return [ax + (bx - ax) * t, ay + (by - ay) * t, -(by - ay) / L[i], (bx - ax) / L[i]]; } acc += L[i]; } const n = path.length - 1; return [...path[n], 0, 1]; };
  offs.forEach((o, li) => {
    for (let s = (li * 5) % 9; s < tot - 2; s += 9) {
      const seg = [];
      for (let k = 0; k <= 4; k++) { const [x, y, nx, ny] = ptAt(Math.min(tot, s + k * 2.6)); seg.push([x + nx * o + Math.sin(s + k) * 0.5, y + ny * o]); }
      const f = fir(seg, { len: len[li], lean: 0.45 });
      for (const [k, c] of [...f.m]) if (c === "n2") f.m.set(k, "g1");
      over(g, f);
    }
  });
  for (const [k, c] of [...g.m]) { const [x, y] = k.split(",").map(Number); if (c === "g3" && !g.has(x - 1, y - 1) && (x * 7 + y * 3) % 4 === 0) g.put(x, y, "w4"); }
  return g;
}
export function borderBells2({ dy = 0, bare = false } = {}) { // 봇 카드(밖으로 나온 판) — dy: 종을 아래로(칸) · bare: 테만
  const g = grid(CW, CH);
  const IN = OUT || thin() ? 1 : 2;
  if (OUT) roundRing(CW, CH, 0, 10, 5, (x, y, e) => g.put(x, y, ["y0", "y3", "y0", "y1", "y0"][e])); // 두 줄 사이 · 바깥을 짙은 금으로(흰 화면에서도 또렷하게)
  else { band(g, IN, 1, 5, () => "y3"); band(g, IN + 2, 1, 4, () => "y1"); }
  if (bare) return g;
  // ㄱ자 가랜드 — 위 테 오른쪽 절반 → 모서리 → 오른쪽 테 위쪽
  //   📌 12/17 실제 카드 맞춤 — 알약이 두 줄로 꺾이는 좁은 폰(카드 115칸 미만)은 이름이 위로 올라와, 가랜드를 이름 뒤(66칸)부터 시작
  //   좁은 PC 카드(pcNarrow — 1024 창)는 이름이 더 길게 뻗어(71칸까지) 75칸부터
  const C = CW - IN - 4, G0 = pcNarrow() ? Math.max(CW - 56, 75) : CW < 115 ? Math.max(CW - 56, 66) : CW - 56;
  //   📌 12/17 폰(얇은 테)은 오른쪽 가랜드를 한 칸 바깥으로 · 빨간 구슬을 알약 줄 위로 — 「상위 %」 알약 끝(107칸)에 가지 · 구슬이 붙어 보였다
  const VX = thin() ? 1 : 0, ORY = thin() ? 17 : 26;
  // 리본 끈 두 가닥 — 모서리 매듭에서 오른쪽 가랜드 밑을 타고 내려와, 가랜드 끝(알약 줄 아래)에서 종까지
  //   📌 12/17 실제 순위 글(「랭크 #152 / 1,284」)이 길면 「상위 %」 알약 끝이 PC 112칸 · 폰 107칸까지 와서, 곧게 늘어진 끈이 알약 뒤를 지났다 → 끈을 알약 줄 오른쪽(가랜드 밑)으로
  const T = thin(), BS = T ? 0.78 : 1;
  const KX = CW - (T ? 11 : 15), KY = IN + (T ? 6 : 8), YD = T ? 33 : 37;
  const BX1 = CW - (T ? 15 : 20), BY1 = (T ? 46 : 51) + dy, BX2 = CW - (OUT ? (T ? 6 : 8) : T ? 6 : 9), BY2 = (T ? 41 : 46) + dy;
  const strap = (pts) => obj(CW, CH, (px, py) => {
    let best = 9, side = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], d = dSeg(px, py, ax, ay, bx, by);
      if (d < best) { best = d; side = (bx - ax) * (py - ay) - (by - ay) * (px - ax); }
    }
    return best < 1.1 ? (side > 0 ? "r3" : "r2") : null;
  });
  over(g, strap([[KX - 2, KY + 3], [C - 1.8, KY + 9], [C - 1.8, YD], [BX1, BY1]]));
  over(g, strap([[KX + 2, KY + 3], [C + 0.6, KY + 7], [C + 0.6, YD - 3], [BX2, BY2]]));
  //   폰(얇은 테)은 오른쪽 가랜드를 알약 줄 위(20칸)에서 끝냄 — 아래로는 리본 끈만 내려옴
  over(g, garlandPath([[G0, IN + 3], [Math.max(CW - 30, G0 + 6), IN + 4], [C - 2 + VX, IN + 4.5], [C + VX, IN + 10], [C - 0.5 + VX, thin() ? 20 : 34]]));
  // 장식 구슬 · 열매 — 가랜드 위
  const orb = (x, y, R, L) => obj(CW, CH, (px, py) => (hyp(px - x, py - (y - R - 0.4)) < 0.9 ? "y3" : sphere(px, py, x, y, R, L)));
  over(g, orb(G0 + 10, IN + 7, 2.2, "r")); over(g, orb(G0 + 22, IN + 8, 2.4, "y")); over(g, orb(C - 1 + VX, ORY, 2.2, "r"));
  over(g, holly(), G0 + 26, IN - 1);
  // 큰 금종 한 쌍 — 서로 기대어(왼쪽 종이 앞)
  over(g, bigBell(BX2, BY2, Math.round(15 * BS), -0.2));
  over(g, bigBell(BX1, BY1, Math.round(17 * BS), 0.16));
  // 종 꼭대기 묶음 — 작은 호랑가시
  over(g, obj(CW, CH, (px, py) => {
    for (const [a, b] of [[-0.8, 0], [1.4, 0.6]]) { const v = sphere(px, py, (BX1 + BX2) / 2 + a, (BY1 + BY2) / 2 - 1 + b, 1.4, "r"); if (v) return v; }
    return inEll(px, py, (BX1 + BX2) / 2 - 3.6, (BY1 + BY2) / 2 - 1.6, 3.4, 1.4, -0.4) || inEll(px, py, (BX1 + BX2) / 2 + 3.8, (BY1 + BY2) / 2 - 2, 3.4, 1.4, 0.5) ? "g3" : null;
  }));
  over(g, velvetBow2(KX, KY, BS));
  // 반짝 — 종 옆 둘 · 가랜드 끝 하나
  tw(g, BX1 - 12, BY1 + 8); tw(g, BX2 + 4, BY2 + 24, false); tw(g, G0 - (CW < 115 ? 3 : 4), IN + 7, false);
  return g;
}
const SKIN = "#f5c9a5", SKIN_D = "#e0a888", CHEEK = "#f08c8c";
export function rudolph(rx, ry, s) {
  return obj(CW, CH, (qx, qy) => {
    const px = (qx - rx) / s, py = (qy - ry) / s; // 몸 기준 칸
    const nose = hyp(px - 12.9, py + 4.3);
    if (nose < 1.35) return nose < 0.6 ? "w4" : "r3";
    if (nose < 2.4 && (Math.floor(qx) + Math.floor(qy)) % 2 === 0) return "r2"; // 코 빛(체크)
    const ant = Math.min(dPath(px, py, [[8.4, -7], [7.4, -10.4], [5, -12.6]]), dPath(px, py, [[7.8, -9.6], [9.8, -12.4]]), dPath(px, py, [[9.8, -6.8], [10.8, -10], [13, -11.6]]), dPath(px, py, [[10.6, -9.2], [12, -9.6]]));
    if (ant < 0.8) return "c1";
    const legF = dPath(px, py, [[3.6, 1.4], [7.6, 3.4], [10.2, 2.4]]), legF2 = dPath(px, py, [[2, 2], [5, 5.4], [7.8, 5.6]]);
    const legB = dPath(px, py, [[-3.6, 1.4], [-8.2, 3], [-10.8, 2]]), legB2 = dPath(px, py, [[-2.4, 2], [-6, 5], [-9, 5.2]]);
    const legMin = Math.min(legF, legB), legMin2 = Math.min(legF2, legB2);
    if (legMin < 0.95) return Math.abs(px - 10.2) < 1.1 || Math.abs(px + 10.8) < 1.1 ? "k2" : "n3";
    if (legMin2 < 0.9) return Math.abs(px - 7.8) < 1.1 || Math.abs(px + 9) < 1.1 ? "k1" : "n2";
    if (inEll(px, py, 9.6, -5.2, 2.8, 2.1, -0.1)) { if (hyp(px - 10, py + 5.8) < 0.65) return "k0"; return "n3"; }
    if (dSeg(px, py, 10.6, -4.4, 12.4, -4.2) < 1.25) return "n4";
    if (dSeg(px, py, 4.4, -1, 8.4, -4.6) < 2) return px > 6.2 && py > -2.6 ? "n4" : "n3"; // 목 · 가슴 털
    if (inEll(px, py, 7.8, -7.6, 1.1, 1.8, 0.7)) return "n2";
    if (inEll(px, py, 0, 0, 6.6, 3.2, -0.15)) {
      if (Math.abs(px - 2.8) < 0.8) return "r2";                         // 마구 띠
      if (hyp(px - 2.8, py - 2.4) < 0.9) return "y3";                     // 방울
      return py > 1.2 ? "n4" : "n3";
    }
    if (inEll(px, py, -6.8, -1.6, 1.5, 1, 0.4)) return "w3";
    return null;
  });
}
export function sleighBig(sx, sy, s) {
  const L = (qx, qy) => [(qx - sx) / s, (qy - sy) / s];
  const sack = obj(CW, CH, (qx, qy) => {
    const [px, py] = L(qx, qy);
    if (px > -9.2 && px < -5.6 && py > -12.4 && py < -9.4) return Math.abs(px + 7.4) < 0.6 || Math.abs(py + 11) < 0.5 ? "y3" : "r3"; // 선물(빨강 · 금끈)
    if (px > -6 && px < -3.6 && py > -11.6 && py < -9.4) return Math.abs(px + 4.8) < 0.5 ? "r3" : "g3";
    if (inEll(px, py, -6.8, -6.4, 3.6, 3.8)) return Math.abs(py + 9.6) < 0.5 ? "n1" : "n3";
    return null;
  });
  const santa = obj(CW, CH, (qx, qy) => {
    let [px, py] = L(qx, qy);
    px = px / 1.22; py = -6 + (py + 6) / 1.22; // 산타만 한 번 더 키움(얼굴이 읽히게)
    if (hyp(px + 4.8, py + 14.2) < 1.4) return "w4";                              // 모자 방울
    if (inPoly(px, py, [[-2.6, -10.8], [2.4, -11], [-0.4, -13.6], [-4.6, -14.2]])) return px < -1 ? "r3" : "r2";
    if (py > -11.6 && py < -10.2 && Math.abs(px) < 3) return "w4";                // 털 챙
    if (inEll(px, py, 0.9, -7.2, 2.8, 2.2)) return py > -6.4 ? "w3" : "w4";        // 수염
    if (hyp(px, py + 8.9) < 2.3) { if (hyp(px - 0.9, py + 9.4) < 0.5) return "k1"; if (hyp(px - 1.6, py + 8.4) < 0.6) return CHEEK; return px > 0.8 && py > -9 ? SKIN_D : SKIN; }
    if (dSeg(px, py, 1.6, -5.2, 5.4, -6.4) < 1.15) return px > 4.6 ? "g2" : "r3";   // 팔 · 장갑
    if (inEll(px, py, -0.4, -4.4, 3.6, 2.8)) { if (Math.abs(py + 3.6) < 0.5) return Math.abs(px + 0.4) < 0.7 ? "y3" : "k1"; return Math.abs(px + 0.4) < 0.6 ? "w4" : "r3"; } // 허리띠 · 앞섶 털
    return null;
  });
  const body = obj(CW, CH, (qx, qy) => {
    const [px, py] = L(qx, qy);
    const B = [[-10.4, -7.6], [-7.8, -8.4], [-6.8, -2.6], [5, -2.6], [8.6, -5.8], [11.4, -6.8], [11.6, -4.4], [7.6, 2.2], [-8.6, 2.2], [-11, -1.6]];
    if (!inPoly(px, py, B)) return null;
    if (py < -1.4 && py > -3 && px > -7.2 && px < 6.2) return "y3";
    if (dPath(px, py, [[-6.2, 0.4], [-3.4, -1], [-0.6, 0.4], [2.2, -1], [4.8, 0.2]]) < 0.6) return "y3";
    return py > 1 ? "r1" : px < -7 ? "r3" : "r2";
  });
  const runner = obj(CW, CH, (qx, qy) => {
    const [px, py] = L(qx, qy);
    const d = dPath(px, py, [[-11.4, 4.8], [8.6, 4.8], [11.8, 3.2], [13, 0.6], [11.8, -1], [10.6, 0.2]]);
    const st = Math.min(dSeg(px, py, -5, 2, -5, 4.6), dSeg(px, py, 3.6, 2, 3.6, 4.6));
    return d < 0.8 || st < 0.65 ? "y3" : null;
  });
  const out = grid(CW, CH); over(out, sack); over(out, santa); over(out, body); over(out, runner);
  return out;
}
export function borderSleigh2({ dy = 0, bare = false } = {}) { // 봇 카드(밖으로 나온 판) — dy: 썰매를 아래로(칸) · bare: 테만
  const g = grid(CW, CH);
  const IN = OUT || thin() ? 1 : 2;
  if (OUT) roundRing(CW, CH, 0, 10, 4, (x, y, e, lit) => g.put(x, y, ["i0", lit ? "i3" : "i2", "i1", "i0"][e]));
  else band(g, IN, 1, 5, () => "i1");
  if (bare) return g;
  const S = pcNarrow() ? 0.9 : thin() ? 1.05 : 1.25;
  // 자리 — 알약 줄 아래 오른쪽 띠, 오른쪽으로 살짝 올라가며 남(루돌프 코 · 뿔까지 카드 안)
  //   📌 12/17 PC 는 두 칸 내림(66) — 긴 순위 글에서 루돌프 뿔 끝이 「상위 %」 알약 아래 끝(36칸)에 닿았다
  //   좁은 PC 카드(pcNarrow — 1024 창)는 작게(0.9배) — 두 줄로 꺾인 알약 아래 · 「120」 오른쪽 빈자리에
  const RX = Math.round(CW - IN - 4 - 14 * S) + (OUT ? 7 : 0), SX = RX - Math.round(24 * (S / 1.25)), SY = (pcNarrow() ? 58 : thin() ? 56 : 66) + dy, RY = SY - Math.round(10 * S);
  // 별가루 꼬리 — 썰매 뒤에서 왼쪽 아래로 짧게, 갈수록 성기게
  const x0 = SX - 12 * S, y0 = SY + 3 * S;
  //   📌 12/17 좁은 PC 카드(pcNarrow)는 꼬리를 짧게(7칸) — 「120」 오른쪽 위 끝에 닿았다
  const TL = pcNarrow() ? 7 : 13;
  for (let k = 0; k < TL; k++) {
    const x = Math.round(x0 - k), y = Math.round(y0 + k * 0.32 + 1.6 * Math.sin(k * 0.35));
    const c = k < 4 ? "y4" : k < 8 ? "y3" : k % 2 ? "y2" : null;
    if (c) g.put(x, y, c);
    if (k < 11 && k % 3 === 1) g.put(x, y + (k % 2 ? 2 : -2), k < 8 ? "y3" : "y2");
  }
  if (pcNarrow()) tw(g, Math.round(x0 - 3), Math.round(y0 - 1)); else tw(g, Math.round(x0 - 6), Math.round(y0 + 1));
  // 고삐
  for (let k = 0; k <= 20; k++) { const t = k / 20, x = SX + 5.4 * S + (RX - 2.6 * S - SX - 5.4 * S) * t, y = SY - 6.4 * S + (RY - 0.6 * S - SY + 6.4 * S) * t + Math.sin(t * Math.PI) * 1.4; g.put(Math.round(x), Math.round(y), "y2"); }
  over(g, sleighBig(SX, SY, S));
  over(g, rudolph(RX, RY, S));
  // 밤하늘 별 — 위 오른쪽 모서리 · 오른쪽 띠 드문드문
  //   📌 12/17 둘째 별(예전 CW-30, 22)은 알약 줄 위 왼쪽 끝에 걸려 옮김 — 알약이 두 줄로 꺾이는 좁은 폰은 순위 알약 오른쪽 아래로
  tw(g, CW - 14, 16, true, "i"); if (!pcNarrow()) tw(g, CW - (CW < 115 ? 24 : 36), CW < 115 ? 27 : 19, false, "i"); tw(g, CW - 7, 30, false, "i"); tw(g, CW - 50, 44, false, "i"); tw(g, CW - 8, 86, true, "i");
  return g;
}