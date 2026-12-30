// 📌 크림슨 카드 테두리, 카드 밖으로(2026-12-26 운영자 합격) — .claude/mockups/base-deco 시안에서 옮긴 것(_port_out.cjs). 손으로 고치지 말 것 · 사이트 전용(봇 카드는 ../myth)
import { wrap, round, RAD, grid, band, hyp, tube, clamp, merge, seeded, spline, poly, inPoly } from "./kit.js";
const R = ["#1a040a", "#4a0a1a", "#8a1228", "#c81e36", "#f0453c", "#ff8a3c", "#ffc85a", "#fff0b8"];
function feather(g, a, b, c, w, { dim = 0, heat = 1, eye = 0 } = {}) {
  const L = hyp(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; const at = (q) => { const k = 4 * q * (1 - q) * c; return [a[0] + (b[0] - a[0]) * q + nx * k, a[1] + (b[1] - a[1]) * q + ny * k]; };
  const P = []; const n = 14; for (let i = 0; i <= n; i++) { const q = i / n; P.push([...at(q), w * (q < 0.12 ? 0.55 + q * 3.7 : 1 - ((q - 0.12) / 0.88) ** 2.1 * 0.86)]); }
  const m = tube(P, { over: 99 }); const t = grid(g.w, g.h); for (const [k, e] of m) { const [x, y] = k.split(",").map(Number); const q = e.s / (L * 1.02); let i = 1.3 + q * 5.2 * heat + (e.v < -0.35 ? 0.9 : e.v > 0.4 ? -0.9 : 0) - dim; if (Math.abs(e.v) < 0.22 && e.r > 1.3 && q < 0.85) i -= 0.8; const f = Math.floor(i), z = i - f; t.put(x, y, R[clamp(z > 0.62 || (z > 0.38 && (x + y) % 2) ? f + 1 : f, 1, dim ? 5 : 7)]); } t.outline(R[0]);
  if (eye) { const [ex, ey] = at(0.86); for (let y = -eye; y <= eye; y++) for (let x = -eye; x <= eye; x++) { const d = hyp(x, y); if (d <= eye + 0.2) t.put(ex + x, ey + y, d > eye - 0.9 ? R[6] : d > eye - 1.9 ? R[2] : R[7]); } }
  merge(g, t);
}
function flame(g, x, y, w, h, k, P) { const mk = (q, u = 0) => spline([[x - w * 0.5 * q, y], [x - w * 0.56 * q, y - h * 0.2 * q], [x - w * 0.34 * q + k * 0.1, y - h * 0.46 * q], [x - w * 0.02 * q + k * 0.35, y - h * 0.72 * q], [x + k, y - h * q], [x + w * 0.2 * q + k * 0.55, y - h * 0.66 * q], [x + w * 0.3 * q + k * 0.1, y - h * 0.44 * q], [x + w * 0.56 * q, y - h * 0.2 * q], [x + w * 0.5 * q, y]], 8);
  const o = mk(1); poly(g, o, (X, Y) => (P[0] && (!inPoly(o, X + 0.5, Y - 0.6) || !inPoly(o, X - 0.5, Y + 0.5)) ? P[0] : P[1])); if (P[2]) poly(g, mk(0.66), P[2]); if (P[3]) poly(g, mk(0.36), P[3]); }
const GD = ["#5a2608", "#b0641c", "#efae3c", "#ffe08a", "#fff6cf"];
const ruby = (g, x, y, r) => { const t = grid(g.w, g.h); for (let j = -r - 2; j <= r + 2; j++) for (let i = -r - 2; i <= r + 2; i++) { const d = Math.abs(i) + Math.abs(j); if (d > r + 2) continue; t.put(x + i, y + j, d > r + 1 ? GD[i + j < 0 ? 4 : 1] : d > r ? GD[i + j < 0 ? 3 : 2] : d === r ? "#5a0a1c" : i + j < -r * 0.6 ? "#ffb0a8" : j < 0 && i <= 0 ? "#ff5a5a" : j < 0 ? "#e12b3e" : i < 0 ? "#c81e36" : "#8a1228"); } t.put(x - 1, y - Math.max(1, r - 2), "#ffffff"); t.outline(R[0]); merge(g, t); };
function draw(W, H, t, ph) {
  const g = grid(W, H), T = t * Math.PI * 2, O = R[0], gl = t * (W + H) * 1.25 - 30;
  const NW = [O, GD[3], R[3], R[2], R[1], GD[2], O], SE = [O, GD[2], R[2], R[2], R[3], GD[3], O];
  const z = ph ? 0.76 : 0.94, q2 = ph ? 0.8 : 0.92; band(g, W, H, 0, 7, RAD, (e, s, x, y) => { const c = (s === "t" || s === "l" ? NW : SE)[e]; const u = x + y - gl; if ((e === 1 || e === 5) && u > 0 && u < 7) return GD[4]; const p = s === "t" || s === "b" ? Math.abs(x - W / 2) : Math.abs(y - H / 2); if (e === 3 && p % 8 < 1) return GD[3]; if ((e === 2 || e === 4) && p % 8 < 1) return GD[1]; if (e === 3 && (p % 8 < 2 || p % 8 >= 7)) return GD[1]; return c; });
  // 깃 — 모서리에서 두 변을 따라 뻗는 날개. (x, y) 모서리 · 뒤집기
  const plume = (L) => { for (const [a, b, c, w, d = 0] of L) feather(g, a, b, c, w, { dim: d }); };
  const u = Math.sin(T) * 0.7;
  plume([ // 위 오른쪽 — 윗변을 따라
    [[W - 12, 3], [W - 60 * z, 3 + u], 3, 2.6, 1], [[W - 10, 5], [W - 50 * z, 8 * q2 + u], 4, 2.8, 0.6], [[W - 9, 7], [W - 40 * z, (ph ? 9.4 : 13) + u], ph ? 1.4 : 3.6, ph ? 2.5 : 2.9], [[W - 8, 8], [W - (ph ? 20 : 30 * z), (ph ? 14.6 : 18.4) + u], ph ? 1.6 : 3.4, 2.9],
    [[W - 4, 12], [W - 4 - u, 62 * z], -3, 2.6, 1], [[W - 6, 11], [W - 7 - u, 52 * z], -3, 2.8, 0.6], [[W - 7, 10], [W - 12 - u, 41 * z], -3.2, 2.9], [[W - 8, 10], [W - 19 * z - u, 32 * z], -3, 2.9], [[W - 8, 9], [W - 25 * z, 26 * z], 0, 2.6]]);
  ruby(g, W - 9, 8, ph ? 4 : 5);
  plume([ // 아래 왼쪽 — 글자 아래 여백만 쓰게 납작하게
    [[3.4, H - 12], [3.4 + u, H - 58], -2, 2.8, 0.6], [[4.4, H - 10], [5 + u * 0.6, H - 33], -1.2, 2.5], 
    [[12, H - 3], [58, H - 5 - u], 1.4, 2.2, 1], [[10, H - 4.4], [48, H - (ph ? 7 : 8) - u], 1.6, 2.4, 0.6], [[9, H - 5], [36, H - (ph ? 8 : 10.4) - u], 1, 2.4]]);
  // 바닥 불길
  const r = seeded(23), L = []; for (let x = 52; x < W + 4; x += 8.5 + r() * 4) { const p = r() * 6.28, q = 0.5 + r() * 0.5; L.push([x, q * (1 + Math.sin(T + p) * 0.14), 13 + r() * 4, (r() - 0.5) * 7 + Math.sin(T + p) * 1.4]); } L.sort((a, b) => b[1] - a[1]); const fire = grid(W, H); for (const [x, q, w, k] of L) { const h = (ph ? 0.62 : 1) * (6 + 14 * clamp((x - 50) / 70, 0, 1) ** 1.5) * q + 3; const tt = grid(W, H); flame(tt, x, H + 1, w, h, k, ["#ffc85a", "#f0453c", "#ff8a3c", "#ffe08a"]); tt.outline(O); merge(fire, tt); } merge(g, round(fire, W, H, O));
  ruby(g, 7, H - 6, ph ? 2 : 3);
  // 문장 — 위 가운데 루비와 작은 두 깃, 남은 모서리 작은 루비
  const X = Math.floor(W / 2) - (ph ? 10 : 8); for (const s of [-1, 1]) { feather(g, [X + s * 3, 4], [X + s * 16, ph ? 4 : 7], s * -(ph ? 1.2 : 2.2), 1.9); if (!ph) feather(g, [X + s * 3, 4], [X + s * 13, 10.4], s * -1.8, 1.7); } ruby(g, X, ph ? 4 : 5, ph ? 3 : 4); ruby(g, 6, 6, 3); ruby(g, W - 6, H - 6, 3);
  return g;
}
const border = wrap(draw);
export { border };
