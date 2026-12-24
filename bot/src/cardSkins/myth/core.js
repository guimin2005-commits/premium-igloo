// 📌 신화의 새해 공용 도구 그림(2026-12-25) — .claude/mockups/base-deco 합격 시안에서 옮긴 것(_port_myth.mjs). 손으로 고치지 말 것 · lib 와 bot/src 는 같은 파일(DOM 의존 없음)
function grid(w, h) {
  const a = new Array(w * h);
  let x0 = w, y0 = h, x1 = -1, y1 = -1; // 채운 자리의 둘레
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h && (y | 0) === y ? a[y * w + x] : undefined);
  const g = {
    w, h,
    put(x, y, c) { x = Math.round(x); y = Math.round(y); if (!c || !(x >= 0 && y >= 0 && x < w && y < h)) return; a[y * w + x] = c; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; },
    get: at,
    has(x, y) { return at(x, y) !== undefined; },
    del(x, y) { if (at(x, y) !== undefined) a[y * w + x] = undefined; },
    // 채운 칸마다 fn(x, y, 색)
    each(fn) { for (let y = y0; y <= y1; y++) for (let x = x0, i = y * w + x0; x <= x1; x++, i++) if (a[i] !== undefined) fn(x, y, a[i]); },
    get m() { const m = new Map(); g.each((x, y, c) => m.set(x + "," + y, c)); return m; },
    stamp(rows, X, Y, pal) { rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== "." && ch !== " ") g.put(X + i, Y + j, pal ? pal[ch] : ch); })); },
    // 빈 칸 중 채워진 칸과 4방향(diag 면 8방향)으로 닿는 칸에 외곽
    outline(c, diag = false) {
      const add = [];
      for (let y = Math.max(0, y0 - 1); y <= Math.min(h - 1, y1 + 1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(w - 1, x1 + 1); x++) {
        if (a[y * w + x] !== undefined) continue;
        if (at(x + 1, y) || at(x - 1, y) || at(x, y + 1) || at(x, y - 1) || (diag && (at(x + 1, y + 1) || at(x + 1, y - 1) || at(x - 1, y + 1) || at(x - 1, y - 1)))) add.push(x, y);
      }
      for (let i = 0; i < add.length; i += 2) g.put(add[i], add[i + 1], c);
    },
  };
  return g;
}
const merge = (g, h, dx = 0, dy = 0, clip = null) => { h.each((x, y, c) => { if (!clip || clip(x + dx, y + dy)) g.put(x + dx, y + dy, c); }); return g; };
const hyp = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2;
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bay = (x, y) => (BAY[(((y % 4) + 4) % 4) * 4 + (((x % 4) + 4) % 4)] + 0.5) / 16;
const spline = (P, n = 14) => { const o = []; for (let i = 0; i < P.length - 1; i++) { const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push(p1.map((_, q) => 0.5 * (2 * p1[q] + (p2[q] - p0[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * t2 + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * t3))); } } o.push(P.at(-1)); return o; };
const inPoly = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const poly = (g, P, col) => { const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]); for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) if (inPoly(P, x + 0.5, y + 0.5)) { const c = typeof col === "function" ? col(x, y) : col; if (c) g.put(x, y, c); } };
const line = (g, x0, y0, x1, y1, c) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) g.put(Math.floor(x0 + ((x1 - x0) * i) / n), Math.floor(y0 + ((y1 - y0) * i) / n), typeof c === "function" ? c(i / n) : c); };
const step = (R, q) => R[clamp(Math.floor(q * R.length), 0, R.length - 1)];
function tube(path, { over = 12, s0 = 0, raw = false } = {}) {
  const S = raw ? path : spline(path, 30), m = new Map(); let s = s0; // 자리(정수) → 칸 값, 끝에 "x,y" 로
  for (let i = 0; i < S.length; i++) { const [x, y, r] = S[i], q = S[Math.min(S.length - 1, i + 1)], p = S[Math.max(0, i - 1)]; const tx = q[0] - p[0], ty = q[1] - p[1], L = hyp(tx, ty) || 1, nx = -ty / L, ny = tx / L; if (i) s += hyp(x - S[i - 1][0], y - S[i - 1][1]);
    for (let Y = Math.floor(y - r - 1); Y <= y + r + 1; Y++) for (let X = Math.floor(x - r - 1); X <= x + r + 1; X++) { const dx = X + 0.5 - x, dy = Y + 0.5 - y, d = hyp(dx, dy); if (d > r) continue; const k = (Y + 4096) * 8192 + X + 4096, o = m.get(k); if (!o || s - o.s > over || d / r < o.d / o.r) m.set(k, { s, v: (dx * nx + dy * ny) / r, nx, ny, d, r, c: [x, y] }); } }
  const o = new Map(); for (const [k, e] of m) { const Y = Math.floor(k / 8192); o.set(k - Y * 8192 - 4096 + "," + (Y - 4096), e); }
  return o;
}
function band(g, W, H, off, n, R, fn) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const l = x - off, r = W - 1 - off - x, t = y - off, b = H - 1 - off - y; const ex = Math.min(l, r), ey = Math.min(t, b); let e = Math.min(ex, ey); if (e < 0) continue; if (ex < R && ey < R) { e = Math.floor(R - hyp(R - ex - 0.5, R - ey - 0.5) + 0.35); if (e < 0) continue; } if (e >= n) continue; const side = ex < ey || (ex === ey && false) ? (l < r ? "l" : "r") : t < b ? "t" : "b"; const c = fn(e, side, x, y); if (c) g.put(x, y, c); }
}
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, q) => { const A = rgb(a), B = rgb(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * q).toString(16).padStart(2, "0")).join(""); };
const over = (g, x, y, c, a, n = 6, soft = 0.7) => { x = Math.round(x); y = Math.round(y); const o = g.get(x, y); if (!o || a <= 0) return; const v = clamp(a, 0, 1) * n, f = Math.floor(v), q = (f + ((v - f - 0.5) / soft + 0.5 > bay(x, y) ? 1 : 0)) / n; if (q > 0) g.put(x, y, mix(o, c, Math.min(1, q))); };
export { grid, band, clamp, tube, hyp, merge, seeded, bay, mix, poly, line, spline, inPoly, step };
