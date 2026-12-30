// 📌 골드 카드 테두리, 카드 밖으로(2026-12-26 운영자 합격) — .claude/mockups/base-deco 시안에서 옮긴 것(_port_out.cjs). 손으로 고치지 말 것 · 사이트 전용(봇 카드는 ../myth)
import { grid, band, clamp, tube, hyp, merge, poly, step } from "../myth/core.js";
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
  const t = grid(g.w, g.h); metal(t, tube(Q, { over: r * 2.2 })); const br = ball ? 3.3 : Math.max(1, r * 0.26); const bx = cx + (ball ? 0 : 0), by = cy + r * 0.12; 
  if (ball) pearl(t, bx, by, br); else for (let y = Math.floor(by - br); y <= by + br; y++) for (let x = Math.floor(bx - br); x <= bx + br; x++) if (hyp(x + 0.5 - bx, y + 0.5 - by) <= br) t.put(x, y, x + 0.5 - bx + y + 0.5 - by < 0 ? G[6] : G[4]);
  t.outline(G[0]); merge(g, t);
}
const diamond = (g, x, y, r, P) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = Math.abs(i) + Math.abs(j); if (d > r) continue; g.put(x + i, y + j, d === r ? P[0] : d === r - 1 ? P[1] : i + j < 0 ? P[4] : i + j === 0 ? P[3] : P[2]); } };
const JP = [G[0], G[5], "#138a8c", "#4fdcc8", "#d8fff4"];
const vine = (g, P, base = 0.5) => { const t = grid(g.w, g.h); metal(t, tube(P, { over: 60 }), G, base); t.outline(G[0]); merge(g, t); };

const OUT = 2; // 테가 카드 밖으로 나가는 칸
// 왼쪽 아래 — 여의주를 감싼 둥근 고리 + 테를 타고 바깥으로 말리는 순
function corner(g, a, h, ph, short) {
  const X = a, Y = a + h, c = 2.5; // 테 상자의 왼쪽 · 아래, 순 가운데가 테 끝에서 들어온 칸
  const curl = (at, r, L, wd, side) => {
    const P = [[-L, -r * 0.6, 0.7], [-L * 0.5, -r * 0.85, wd * 0.95], [-r * 0.3, -r, wd], [r * 0.72, -r * 0.72, wd], [r, 0, wd], [r * 0.68, r * 0.7, wd], [0, r * 0.96, wd * 0.95], [-r * 0.7, r * 0.5, wd * 0.85], [-r * 0.72, -r * 0.1, 0.7]];
    const cx = side ? X + c : X + at, cy = side ? Y - at : Y - c;
    vine(g, P.map(([u, v, q]) => (side ? [cx - v, cy - u, q] : [cx + u, cy + v, q])), 0.5);
    for (const [k, j, n] of [[0, 0, 5], [-1, 0, 6], [0, -1, 6], [0, 1, 3], [1, 0, 3]]) if (r > 3.1 || !k && !j) g.put(Math.floor(cx) + k, Math.floor(cy) + j, G[n]);
  };
  if (!short) { const d = ph ? 4 : 1.5; curl(51.5 - d, 2.8, 10, 1.15, 1); curl(39.5 - d, 3.1, 11, 1.3, 1); curl(26.5 - d, 3.4, 9, 1.45, 1); }
  curl(ph ? 39.5 : 44, 2.9, 9, 1.2, 0); curl(ph ? 27 : 31, 3.4, 9, 1.45, 0);
  if (ph) volute(g, X + 6.1, Y - 6.2, 5.7, 12, { fx: -1, fy: -1, w: 1.8, ball: 1 }); else volute(g, X + 7.5, Y - 7.4, 6.8, 13, { fx: -1, fy: -1, w: 2.1, ball: 1 });
}
function border(W, H, t = 0, ph = W < 120, m = 6) {
  const g = grid(W + m * 2, H + m * 2), O = G[0], a = m - OUT, w = W + OUT * 2, h = H + OUT * 2, R1 = a + w, B1 = a + h, short = H < 90; const gl = t * (W + H) * 1.25 - 30;
  const NW = [O, G[6], G[5], G[2], G[4], G[2], O], SE = [O, G[4], G[3], G[1], G[5], G[3], O], LOW = [O, G[2], G[2], G[1], G[2], G[1], O];
  band(g, W + m * 2, H + m * 2, a, 7, 8 + OUT, (e, s, x, y) => { const low = (s === "l" && !short && y > B1 - (ph ? 53 : 55)) || (s === "b" && x < a + (ph ? 44 : 49)); let c = (low ? LOW : s === "t" || s === "l" ? NW : SE)[e]; if (!low && e > 0 && e < 6 && e !== 3) { const u = x + y - gl; if (u > 0 && u < 6) c = G[6]; else if (u >= 6 && u < 9 && c !== G[6]) c = G[5]; } return c; });
  // 위아래 가운데 — 받침과 온전한 보석
  for (const [y, s] of [[a + 3, 1], [B1 - 4, -1]]) { const X = Math.floor((W + m * 2) / 2); for (let i = -15; i <= 15; i++) { const n = (Math.abs(i) > 12 ? 4 : Math.abs(i) > 8 ? 5 : 6) - (ph ? 1 : 0); for (let j = 1; j <= n; j++) g.put(X + i, y + s * j, j === n ? O : j === n - 1 ? G[s > 0 ? 2 : 6] : j === n - 2 ? G[s > 0 ? 4 : 5] : G[s > 0 ? 5 : 3]); } const d = grid(g.w, g.h); diamond(d, X, y, ph ? 5 : 6, JP); merge(g, d); }
  // 위 오른쪽 — 큰 소용돌이 무리
  const v = (x, r, L, wd, side = 1) => { volute(g, R1 - x, a + r + 1.7, r, L, { w: wd }); if (side) volute(g, R1 - r - 1.7, a + x, r, L, { ax: "y", fx: -1, fy: -1, w: wd }); };
  if (ph) { v(43.5, 3.8, 10, 1.2, !short); v(31, 4.8, 11, 1.5, !short); volute(g, R1 - 10.5, a + 10.4, 9.4, 18, { w: 2.3, ball: 1 }); }
  else { v(47.5, 4, 12, 1.3, !short); v(34, 5.4, 13, 1.65, !short); volute(g, R1 - 11.5, a + 11.4, 10.4, 20, { w: 2.5, ball: 1 }); }
  corner(g, a, h, ph, short);
  volute(g, a + 6.2, a + 6.2, 5, 14, { fx: -1, w: 1.7 }); volute(g, R1 - 6.2, B1 - 6.2, 5, 14, { fy: -1, w: 1.7 });
  return g;
}
export { border };
