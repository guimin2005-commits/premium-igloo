// 📌 신화의 새해 아이스 카드 테두리 그림(2026-12-25) — .claude/mockups/base-deco 합격 시안에서 옮긴 것(_port_myth.mjs). 손으로 고치지 말 것 · lib 와 bot/src 는 같은 파일(DOM 의존 없음)
import { grid, seeded, band, merge, poly, hyp, line } from "./core.js";
const I = ["#06101f", "#0f2844", "#1d4a78", "#3480b8", "#66b8e6", "#a9e2fa", "#e6fbff", "#ffffff"];
const spike = (g, x, y, h, w, k, P) => { const tip = [x + k * h, y - h], a = [x - w / 2, y], b = [x + w / 2, y], m = [x + w * 0.12, y], sh = [x - w / 2 + k * h * 0.72, y - h * 0.78], sr = [x + w / 2 + k * h * 0.72, y - h * 0.7], sm = [x + w * 0.12 + k * h * 0.72, y - h * 0.66]; const t = grid(g.w, g.h); poly(t, [a, m, sm, sh], P[1]); poly(t, [m, b, sr, sm], P[2]); poly(t, [sh, sm, tip], P[0]); poly(t, [sm, sr, tip], P[1]); line(t, a[0], a[1] - 1, sh[0], sh[1], P[0]); line(t, sm[0], sm[1], m[0], m[1] - 1, P[0]); t.outline(P[3]); merge(g, t); };
function border(W, H, t = 0, ph = W < 120) {
  const g = grid(W, H), T = t * Math.PI * 2, r = seeded(17); const O = I[0];
  // 판 마디 — 둘레를 따라 어긋나게 잘린 조각(비스듬한 이음)
  const cuts = {}; for (const [s, n] of [["t", W], ["b", W], ["l", H], ["r", H]]) { const L = []; for (let p = 0; p < n + 30; p += 9 + r() * 15) L.push([p, r() > 0.5 ? 1 : -1, Math.floor(r() * 3)]); cuts[s] = L; }
  const gl = t * (W + H) * 1.3 - 30;
  band(g, W, H, 0, 7, 8, (e, s, x, y) => { if (e === 0 || e === 6) return O; const p = s === "t" || s === "b" ? x : y; let c = cuts[s][0], d = 99; for (const q of cuts[s]) { const v = p - (q[0] + q[1] * (e - 3) * 0.9); if (v >= 0) { c = q; d = v; } } const lit = s === "t" || s === "l"; if (d < 1) return I[2]; if (d < 2) return I[7]; const u = x + y - gl; if (u > 0 && u < 5) return I[7]; const base = [4, 5, 3][c[2]]; return e === 1 ? I[lit ? 7 : 5] : e === 2 ? I[Math.min(6, base + (lit ? 1 : 0))] : e === 3 ? I[base] : e === 4 ? I[base - 1] : I[lit ? 2 : 5]; });
  const P = [I[7], I[5], I[3], O], Q = [I[6], I[4], I[2], O];
  // 고드름 — 위 테에서 매달림. 오른쪽으로 갈수록 길다
  const ici = (x, h, w, q) => { const t2 = grid(W, H); for (let j = 0; j < h; j++) { const ww = w * (1 - j / h) ** 0.75; for (let i = -Math.ceil(ww); i <= Math.ceil(ww); i++) if (Math.abs(i + 0.0) <= ww) t2.put(x + i, 5 + j, i < -ww * 0.3 ? q[0] : i < ww * 0.35 ? q[1] : q[2]); } t2.outline(O); merge(g, t2); };
  for (const [x, h, w, q] of [[W - 41, 5, 1.6, Q], [W - 30, ph ? 4 : 8, 2, Q], [W - (ph ? 12 : 14), ph ? 24 : 30, 3, Q], [W - 35, ph ? 5 : 8, 2.2, P], [W - (ph ? 22 : 25), ph ? 6 : 10, 2.4, P], [W - 6, ph ? 30 : 38, 3.4, P], [W - (ph ? 17 : 20), ph ? 17 : 23, 2.4, P], ...(ph ? [[9, 5, 2, P], [13, 3, 1.4, Q]] : [[15, 6, 1.6, Q], [10, 9, 2.2, P], [21, 5, 1.4, P]])]) ici(x, h, w, q);
  // 눈 결정 문장(지금 아이스의 문장을 이어받아 크게)
  { const X = Math.floor(W / 2), Y = ph ? 4 : 5, f = grid(W, H), e = ph ? 5.4 : 6.6; for (const s of [-1, 1]) for (const [y, l, u] of [[Y + 1.5, 17, 5], [Y - 1.5, 13, 6]]) { const q = grid(W, H), a = [X + s * 4, y - 2.4], b = [X + s * 4, y + 2.4], m = [X + s * 4, y], p = [X + s * l, y - (y < Y ? 2.4 : -1)]; poly(q, [a, m, p], I[7]); poly(q, [m, b, p], I[u - 1]); q.outline(O); merge(g, q); }
    const P = Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i - Math.PI / 2; return [X + Math.cos(a) * e, Y + Math.sin(a) * e]; }), C = [5, 3, 2, 3, 6, 7]; for (let i = 0; i < 6; i++) poly(f, [[X, Y], P[i], P[(i + 1) % 6]], I[C[i]]); poly(f, P.map(([x, y]) => [X + (x - X) * 0.5, Y + (y - Y) * 0.5]), I[6]); f.put(X - 1, Y - 2, I[7]); f.put(X - 2, Y - 1, I[7]); f.put(X - 1, Y - 1, I[7]); f.outline(O); merge(g, f); }
  { const X = W - (ph ? 9 : 13), Y = ph ? 10 : 13, f = grid(W, H); for (let y = -11; y <= 10; y++) for (let x = -11; x <= 10; x++) { const a = Math.abs(x + 0.5) - 0.5, b = Math.abs(y + 0.5) - 0.5, d = Math.floor((a + 1) / 2); const arm = a === 0 && b <= 10, dia = a <= 9 && (b === d || b === d + 1) && a > 0, tw = (a <= 3 && a > 0 && b === 6 + Math.floor((a + 1) / 2)) || (a === 6 && b > 4 && b <= 8) || (a > 6 && a <= 9 && b === 4 - Math.ceil((a - 6) / 2)); if (hyp(a, b) < (ph ? 9.3 : 11) && (arm || dia || tw || a + b < 4)) f.put(X + x, Y + y, a + b < 3 ? I[7] : tw ? I[5] : y < 0 && x < 1 ? I[7] : I[6]); } f.outline(I[2]); f.outline(O); merge(g, f); }
  // 아래 결정 — 왼쪽은 낮고 넓게, 오른쪽은 높게
  for (const [x, h, w, k, q] of [[W - 3, 30, 12, -0.06, Q], [W - 12, 22, 10, -0.1, P], [W - 21, 13, 8, -0.2, Q], [W - 6, 14, 10, -0.02, P], [W - 29, 8, 7, -0.3, P], [W - 16, 9, 8, -0.05, Q], [2, 17, 8, 0.08, Q], [8, 10, 8, 0.18, P], [16, 9, 8, 0.3, Q], [24, 7, 7, 0.4, P], [3, 9, 8, 0.05, P]]) spike(g, x, H - 1, ph ? h * (x > W - 10 || x < 4 ? 0.88 : 0.72) : h * 0.94, w, k, q);
  // 반짝임
  for (const [x, y, p] of [[W - 8, 36, 0], [8, 28, 2], [W - 12, H - 38, 4]]) { const v = Math.sin(T + p); if (v > -0.3) { const n = v > 0.5 ? 2 : 1; for (let j = -n; j <= n; j++) { g.put(x + j, y, j ? I[5] : I[7]); g.put(x, y + j, j ? I[5] : I[7]); } } }
  return g;
}
export { border, I, spike };
