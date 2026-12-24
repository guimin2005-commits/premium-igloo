// 📌 신화의 새해 골드 카드 테두리 그림(2026-12-25) — .claude/mockups/base-deco 합격 시안에서 옮긴 것(_port_myth.mjs). 손으로 고치지 말 것 · lib 와 bot/src 는 같은 파일(DOM 의존 없음)
import { grid, band, clamp, tube, hyp, merge, poly, step } from "./core.js";
const G = ["#1c0e05", "#4a270c", "#86501a", "#c4832a", "#efb545", "#ffdf87", "#fff8dd"];
const J = ["#0b3a44", "#138a8c", "#4fdcc8", "#d8fff4"];
const M = ["#6b3a18", "#c97f3a", "#f6d59a", "#fff6e0"];
function paintBody(g, m, { belly = 1, L = [-0.5, -0.86], fin = 6, gap = 12, glint = -99, R = G, sc = 3.4, mane = M } = {}) {
  let smax = 0; for (const e of m.values()) smax = Math.max(smax, e.s);
  // 등 지느러미 먼저(몸 뒤)
  if (fin) { const rows = new Map(); for (const e of m.values()) { const n = Math.floor(e.s / 0.5); if (!rows.has(n)) rows.set(n, e); } for (let n = 1; n * fin < smax - 3; n++) { const e = rows.get(Math.floor((n * fin) / 0.5)); if (!e || e.r < 1.6) continue; const [cx, cy] = e.c, sg = -belly, tx = e.ny, ty = -e.nx, h = e.r + Math.min(3.6, e.r * 0.62), w = Math.min(2.6, e.r * 0.45); const at = (o, q) => [cx + tx * o + e.nx * sg * q, cy + ty * o + e.ny * sg * q]; const P = [at(-w, e.r * 0.7), at(w, e.r * 0.7), at(-w * 1.5, h)]; const t = grid(g.w, g.h); poly(t, P, (x, y) => { const o = m.get(x + "," + y); return o && e.s > o.s + gap ? mane[2] : o ? null : (hyp(x + 0.5 - P[2][0], y + 0.5 - P[2][1]) < 1.6 ? mane[3] : mane[2]); }); merge(g, t); } }
  for (const [k, e] of m) { const [x, y] = k.split(",").map(Number); const b = e.v * belly; const lit = (e.nx * L[0] + e.ny * L[1]) * e.v; let q = 0.5 + lit * 0.42, c; const gl = Math.abs(e.s - glint) < 3.5 ? 1 : 0;
    if (b > 0.4 && e.r > 1.8) { const z = (e.s % 3.4) / 3.4; c = b < 0.54 ? R[1] : z < 0.3 ? R[2] : q > 0.55 ? R[6] : q > 0.34 ? R[5] : R[4]; }
    else if (e.r < 2.6) c = step([R[3], R[4], R[5]], q);
    else { const u = e.s / sc, w = (e.v * e.r) / (sc * 0.72), row = Math.round(w), a = u + (row & 1 ? 0.5 : 0), fx = a - Math.floor(a) - 0.5, fy = w - row, d = hyp(fx, fy * 0.95); let n = q > 0.8 ? 5 : q > 0.44 ? 4 : q > 0.2 ? 3 : 2; if (d > 0.42 && fx < 0.05) n -= 1; else if (d < 0.26 && fx < 0 && q > 0.44) n += 1; if (Math.abs(e.v) > 0.86 && lit > 0.3) n = 6; c = R[clamp(n + gl, 1, 6)]; }
    g.put(x, y, c); }
  const add = []; for (const [k, e] of m) { const [x, y] = k.split(",").map(Number); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = m.get(x + a + "," + (y + b)); if (o && e.s - o.s > gap) add.push([x + a, y + b]); } } add.forEach(([x, y]) => g.put(x, y, R[0]));
}
function pearl(g, x, y, r, t = 0) { for (let Y = Math.floor(y - r); Y <= y + r; Y++) for (let X = Math.floor(x - r); X <= x + r; X++) { const dx = X + 0.5 - x, dy = Y + 0.5 - y, d = hyp(dx, dy); if (d > r) continue; const l = hyp(dx + r * 0.35, dy + r * 0.4) / r; g.put(X, Y, l < 0.34 ? "#ffffff" : l < 0.66 ? J[3] : l < 1.05 ? J[2] : J[1]); } }
function metal(g, m, R = G, base = 0.46) { for (const [k, e] of m) { const [x, y] = k.split(",").map(Number); const lit = (e.nx * -0.55 + e.ny * -0.83) * e.v; const q = base + lit * 0.62; g.put(x, y, R[clamp(q > 0.86 ? 6 : q > 0.62 ? 5 : q > 0.36 ? 4 : q > 0.12 ? 3 : 2, 1, 6)]); } }
function volute(g, cx, cy, r, L, { ax = "x", fx = 1, fy = 1, w = 1.7, ball = null } = {}) {
  const P = [[-L, -r + 0.4, 0.6], [-L * 0.55, -r - 0.1, w * 0.75], [0, -r, w], [r * 0.72, -r * 0.72, w], [r, 0, w], [r * 0.68, r * 0.7, w], [0, r * 0.94, w * 0.95], [-r * 0.6, r * 0.52, w * 0.9], [-r * 0.76, -r * 0.06, w * 0.85], [-r * 0.4, -r * 0.5, w * 0.8], [r * 0.12, -r * 0.46, w * 0.75], [r * 0.4, -r * 0.02, w * 0.7]];
  const Q = P.map(([x, y, q]) => { const [u, v] = ax === "x" ? [x, y] : [y, x]; return [cx + u * fx, cy + v * fy, q]; });
  const t = grid(g.w, g.h); metal(t, tube(Q, { over: r * 2.2 })); const br = ball ? Math.min(3.4, r * 0.42) : Math.max(1, r * 0.26); const bx = cx + (ball ? 0 : 0), by = cy + r * 0.12; 
  if (ball) pearl(t, bx, by, br); else for (let y = Math.floor(by - br); y <= by + br; y++) for (let x = Math.floor(bx - br); x <= bx + br; x++) if (hyp(x + 0.5 - bx, y + 0.5 - by) <= br) t.put(x, y, x + 0.5 - bx + y + 0.5 - by < 0 ? G[6] : G[4]);
  t.outline(G[0]); merge(g, t);
}
const diamond = (g, x, y, r, P) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = Math.abs(i) + Math.abs(j); if (d > r) continue; g.put(x + i, y + j, d === r ? P[0] : d === r - 1 ? P[1] : i + j < 0 ? P[4] : i + j === 0 ? P[3] : P[2]); } };
const JP = [G[0], G[5], "#138a8c", "#4fdcc8", "#d8fff4"];
const vine = (g, P, base = 0.5) => { const t = grid(g.w, g.h); metal(t, tube(P, { over: 60 }), G, base); t.outline(G[0]); merge(g, t); };
function corner(g, W, H, ph) { const k = ph ? 0.86 : 1, B = (x, y) => [x * k, H - y * k]; const V = (L, b) => vine(g, L.map(([x, y, r]) => [...B(x, y), r * (ph ? 0.95 : 1)]), b);
  // 한 바퀴만 말린 순 — 가운데 금 알
  const curl = (x, y, r, L, w, side) => { const P = [[-L, -r * 0.9, 0.7], [-L * 0.55, -r - 0.2, w * 0.85], [0, -r, w], [r * 0.72, -r * 0.72, w], [r, 0, w], [r * 0.68, r * 0.7, w], [0, r * 0.96, w * 0.95], [-r * 0.66, r * 0.62, w * 0.85], [-r * 0.92, 0, 0.7]]; const [cx, cy] = B(x, y); vine(g, P.map(([u, v, q]) => (side ? [cx + v * -k, cy - u * k, q] : [cx - u * k, cy - v * k, q])), 0.5); const e = r > 3.6 ? 1.5 : 1.1; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (hyp(i, j) <= e) g.put(Math.floor(cx) + i, Math.floor(cy) + j, i + j < 0 ? G[6] : i + j === 0 ? G[5] : G[3]); };
  curl(3.9, 50, 2.6, 12, 1, 1); curl(3.7, 37.4, 3, 13, 1.15, 1); curl(3.3, 23.4, 3.5, 13, 1.35, 1);
  curl(48, 4.2, 2.8, 12, 1.1, 0); curl(37, 4.8, 3.6, 13, 1.3, 0); curl(23.6, 5.6, 4.7, 14, 1.6, 0);
  // 여의주를 감싼 고리
  V([[20, 1.4, 1.4], [13, 1.6, 2.2], [8, 0.8, 2.3], [2.4, 1.8, 2.3], [0.2, 6.4, 2.2], [1.8, 10.8, 2], [5.6, 12.2, 1.7], [9.8, 9.8, 1.4], [11, 6.6, 0.8]], 0.5);
  const p = grid(W, H); pearl(p, ...B(5.7, 6.4), 3.7 * k); p.outline("#062b33"); merge(g, p); }
function border(W, H, t = 0, ph = W < 120) {
  const g = grid(W, H), O = G[0]; const gl = t * (W + H) * 1.25 - 30;
  const NW = [O, G[6], G[5], G[2], G[4], G[2], O], SE = [O, G[4], G[3], G[1], G[5], G[3], O];
  band(g, W, H, 0, 7, 8, (e, s, x, y) => { let c = (s === "t" || s === "l" ? NW : SE)[e]; if (e > 0 && e < 6 && e !== 3) { const u = x + y - gl; if (u > 0 && u < 6) c = G[6]; else if (u >= 6 && u < 9 && c !== G[6]) c = G[5]; } return c; });
  for (const [y, s] of [[3, 1], [H - 4, -1]]) { const X = Math.floor(W / 2); for (let i = -17; i <= 17; i++) { const h = (Math.abs(i) > 13 ? 4 : Math.abs(i) > 9 ? 5 : 6) - (ph ? 1 : 0); for (let j = -4; j <= h; j++) { const yy = y + s * j; g.put(X + i, yy, j === h ? O : j === h - 1 ? G[s > 0 ? 2 : 6] : j === h - 2 ? G[s > 0 ? 4 : 5] : j <= 0 ? g.get(X + i, yy) : G[s > 0 ? 5 : 3]); } } diamond(g, X, y + s, ph ? 5 : 6, JP); }
  // 위 오른쪽 — 큰 소용돌이 무리
  if (ph) { volute(g, W - 41, 5, 3.4, 11, { w: 1.2 }); volute(g, W - 5.5, 41, 3.6, 12, { ax: "y", fx: -1, fy: -1, w: 1.2 }); volute(g, W - 30, 5.8, 4.2, 12, { w: 1.4 }); volute(g, W - 7, 29.5, 4.8, 13, { ax: "y", fx: -1, fy: -1, w: 1.5 }); volute(g, W - 12, 11.6, 8.2, 18, { w: 2.1, ball: 1 }); }
  else { volute(g, W - 45, 5.8, 4, 13, { w: 1.3 }); volute(g, W - 6, 45, 4, 13, { ax: "y", fx: -1, fy: -1, w: 1.3 }); volute(g, W - 32, 7.2, 5.4, 14, { w: 1.6 }); volute(g, W - 7.4, 32, 5.4, 14, { ax: "y", fx: -1, fy: -1, w: 1.6 }); volute(g, W - 13, 12.4, 9.4, 20, { w: 2.3, ball: 1 }); }
  // 아래 왼쪽
  corner(g, W, H, ph);
  // 남은 두 모서리 — 작은 소용돌이 하나씩
  volute(g, 6.5, 6.5, 4.6, 14, { fx: -1, w: 1.6 }); volute(g, W - 6.5, H - 6.5, 4.6, 14, { fy: -1, w: 1.6 });
  return g;
}
export { border, G, paintBody };
