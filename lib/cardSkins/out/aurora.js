// 📌 오로라 카드 테두리, 카드 밖으로(2026-12-26 운영자 합격) — .claude/mockups/base-deco 시안에서 옮긴 것(_port_out.cjs). 손으로 고치지 말 것 · 사이트 전용(봇 카드는 ../myth)
import { wrap, round, RAD, grid, seeded, band, clamp, bay, mix, merge } from "./kit.js";
const A = ["#6a3fd0", "#5a6cf0", "#38b4ff", "#35e0d0", "#5ff5b0", "#d6ffe6"];
const O = "#050716";
const pine = (g, x, y, h, c, lit) => { for (let j = 0; j < h; j++) { const q = j / h, w = Math.max(0, Math.round((q * h * 0.34) * (0.55 + 0.45 * ((j % 4) / 3)))); for (let i = -w; i <= w; i++) g.put(x + i, y - h + j, i === -w && lit && j % 4 === 3 ? lit : c); } };
const AD = ["#3b2486", "#33409e", "#2070b0", "#1f8f98", "#2fa87c", "#7fe8b4"];
function draw(W, H, t, ph) {
  const g = grid(W, H), T = t * Math.PI * 2, rnd = seeded(19);
  // 옆 · 아래 테 — 색이 위 민트 → 아래 보라로, 밝은 토막이 흘러내림
  band(g, W, H, 0, 6, RAD, (e, s, x, y) => { if (s === "b") return null; if (e === 0 || e === 5) return O; const p = (s === "b" ? H + Math.abs(x - W / 2) * -0.3 + W * 0.15 : y) / (H + W * 0.15), q = clamp(4.6 - p * 4.9 + Math.sin(T + p * 9) * 0.5, 0, 4.999), n = Math.min(4, Math.floor(q + bay(x, y) * 0.7)); const z = ((p * 2 - t + 4) % 1), gl = Math.max(0, 1 - Math.abs(z - 0.5) / 0.2), up = gl + bay(x, y) * 0.6 > 0.85 ? 1 : 0; return e === 1 || e === 4 ? (up && e === 1 ? A[n] : AD[n]) : e === 2 ? (up ? mix(A[n], "#ffffff", 0.45) : A[n]) : up ? A[n] : mix(A[n], AD[n], 0.45); });
  // 위 자락 — 세로 주름이 진 빛 커튼. 오른쪽으로 갈수록 길다
  const crest = grid(W, H), lift = (x) => { const q = (x - W * 0.42) / (W * 0.5); return q <= 0 || q >= 1 ? 0 : Math.round(Math.sin(q * Math.PI) ** 0.7 * (1.3 + 1.2 * Math.sin(x * 0.27 + T) + 0.5 * Math.sin(x * 0.71 - T))); };
  const hem = (x) => (ph ? 5 : 7) - 2.6 * clamp((52 - x) / 14, 0, 1) + clamp((x / W - 0.7) / 0.3, 0, 1) ** 1.5 * 15 + Math.sin(x * 0.17 + 0.6 + Math.sin(T) * 0.5) * 1.5 + Math.sin(x * 0.41 + T) * 0.6;
  const veil = grid(W, H); for (let x = 0; x < W; x++) { const b = Math.round(hem(x)), f = Math.sin(x * 0.17 * 2.3 + 1 + Math.sin(T) * 0.5) * 0.6 + Math.sin(x * 0.93) * 0.4; const up = lift(x); for (let y = -up; y <= b + 1; y++) { if (y === -up && up) { crest.put(x, y, O); continue; } const d = b - y; if (d === -1) { veil.put(x, y, O); continue; } const q = d / Math.max(9, b); const n = clamp(4.7 - q * 5.4 + (bay(x, y) - 0.5) * 0.8, 0, 4.99); (up && y < 2 ? crest : veil).put(x, y, d === 0 ? "#eafff4" : d === 1 ? A[5] : f > 0.35 ? A[Math.floor(n)] : f > -0.35 ? mix(A[Math.floor(n)], AD[Math.floor(n)], 0.55) : AD[Math.floor(n)]); } } merge(g, round(veil, W, H, O)); crest.outline(O); crest.each((x, y, c) => { if (y < 1 || c !== O) g.put(x, y, c); });
  // 자락에 걸린 별
  for (const [x, y, n, p] of [[W - 14, 30, 3, 0], [W - 7, 41, 2, 2], [W - 21, ph ? 34 : 22, 2, 4]]) { const k = n - (Math.sin(T + p) < -0.4 ? 1 : 0); for (let j = -k; j <= k; j++) { g.put(x + j, y, Math.abs(j) > 1 ? "#8ff5e0" : "#ffffff"); g.put(x, y + j, Math.abs(j) > 1 ? "#8ff5e0" : "#ffffff"); } }
  // 아래 — 눈 언덕과 숲
  const snow = (x) => H - 4 - 5 * Math.exp(-(((x - W + 6) / 26) ** 2)) - 3 * Math.exp(-(((x - 4) / 20) ** 2)) + Math.sin(x * 0.23) * 0.8;
  const tree = (x, h, c, lit) => { const y = Math.round(snow(x)) + 2, tr = grid(W, H); pine(tr, x, y, h, c, lit); for (let j = 3; j < h; j += 4) { const w = Math.max(0, Math.round(((j / h) * h * 0.34) * 0.9)); tr.put(x - w + 1, y - h + j - 1, "#d9fff0"); tr.put(x - w, y - h + j, "#d9fff0"); tr.put(x - Math.floor(w / 2), y - h + j - 1, "#86b6e8"); } tr.outline(O); merge(g, tr); };
  if (ph) { tree(W - 6, 22, "#16325e", "#35e0d0"); tree(W - 15, 14, "#122a52", "#2aa8b8"); } else { tree(W - 7, 26, "#16325e", "#35e0d0"); tree(W - 17, 18, "#122a52", "#2aa8b8"); } tree(5, 15, "#122a52", "#2aa8b8"); 
  const hill = grid(W, H); for (let x = 0; x < W; x++) { const y0 = Math.round(snow(x)); hill.put(x, y0 - 1, O); for (let y = y0; y < H; y++) { const d = y - y0; hill.put(x, y, d === 0 ? "#e2fbff" : d === 1 ? "#9fd4f2" : d < 4 ? "#5f8fd4" : "#3f62ac"); } } merge(g, round(hill, W, H, O));
  return g;
}
const border = wrap(draw);
export { border };
