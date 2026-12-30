// 📌 시즌 3 상점 「개기일식 세트」 카드 테두리(ec_multi, 2026-12-25 다시 그림 — 운영자 "여명의 운해보다 퀄리티가 떨어져 보인다")
//   카드가 달이고, 위 오른쪽 뒤에서 초승 모양 햇빛이 새어 나온다. 아래 왼쪽은 보랏빛 그늘 · 빛이 가늘어지는 두 끝은 구슬
//   ⚠️ .claude/mockups/season-stage/eclipse2.mjs 를 옮긴 것(_port_corona.mjs) — 손으로 고치지 말 것. lib 와 bot/src 는 같은 파일이다(DOM · 파일 의존 없음)
import { ringAt } from "./round.js";
function grid(w, h) {
  const m = new Map();
  const key = (x, y) => x + "," + y;
  const g = {
    w, h, m,
    put(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h && c) m.set(key(x, y), c); },
    get(x, y) { return m.get(key(x, y)); },
    del(x, y) { m.delete(key(x, y)); },
    has(x, y) { return m.has(key(x, y)); },
    // rows: 문자열 줄 · pal: 글자→색 이름(S3) · "." 투명
    stamp(rows, x0, y0, pal) { rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== "." && ch !== " ") g.put(x0 + i, y0 + j, pal ? pal[ch] : ch); })); },
    // 빈 칸 중 채워진 칸과 4방향으로 닿는 칸에 외곽
    outline(c, diag = false) {
      const add = [];
      for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
        if (g.has(x, y)) continue;
        const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].concat(diag ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : []);
        if (n.some(([a, b]) => g.has(x + a, y + b))) add.push([x, y]);
      }
      add.forEach(([x, y]) => g.put(x, y, c));
    },
  };
  return g;
}
const hyp = Math.hypot, fl = Math.floor, PI2 = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), sm = (t) => t * t * (3 - 2 * t);
const h2 = (a, b) => { let n = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y) => { const a = fl(x), b = fl(y), u = sm(x - a), v = sm(y - b), m = (p, q, t) => p + (q - p) * t; return m(m(h2(a, b), h2(a + 1, b), u), m(h2(a, b + 1), h2(a + 1, b + 1), u), v); };
// 빛 — 달 가장자리(흰빛)에서 바깥으로: 흰 → 금 → 주황 → 붉은 갈색 → 자두 → 밤
const SUN = ["#fffaf0", "#ffefb8", "#ffd25e", "#f79f35", "#d9652b", "#9c3a35", "#5e2540", "#331a3c"], O = "#120a1c";
const band = (v, x, y) => { const q = clamp(v) * (SUN.length - 1), f = fl(q), z = q - f; return SUN[Math.min(SUN.length - 1, z > 0.62 || (z > 0.4 && (x + y) % 2 === 0) ? f + 1 : f)]; };

// 카드 테두리 — W × H 칸. t 0~1 한 바퀴. 위 오른쪽 = 햇빛 초승 · 아래 왼쪽 = 보랏빛 그늘 초승 · 빛이 가늘어지는 두 끝은 구슬(달 골짜기로 새는 빛)
const NIGHT = ["#b49be6", "#8159c4", "#5b3a98", "#40276f", "#2a184c", "#1a0f30"];
const nband = (v, x, y) => { const q = clamp(v) * (NIGHT.length - 1), f = fl(q), z = q - f; return NIGHT[Math.min(NIGHT.length - 1, z > 0.62 || (z > 0.4 && (x + y) % 2 === 0) ? f + 1 : f)]; };
export function borderCorona({ W, H, thin = 0, scale = 1, t = 0, out = false }) {
  const g = grid(W, H), TOP = (thin ? 5 : 7.6) * scale, R = (thin ? 14 : 25) * scale, a0 = Math.cos(t * PI2), b0 = Math.sin(t * PI2);
  const LX = W * 0.8, LY = H * 0.62; // 햇빛이 닿는 길이(위 · 오른쪽)
  const taper = (f) => (f > 1 ? 0 : (1 - f) ** 1.15);
  const top = (x) => Math.max(0, TOP * taper((W - x) / LX)), right = (y) => Math.max(0, TOP * taper(y / LY));
  const depth = (x, y) => { const u = W - x - 0.5 - right(y), v = y + 0.5 - top(x); if (u < R && v < R) return hyp(R - u, R - v) - R; return Math.max(-u, -v); };
  // 그늘 초승(아래 왼쪽) — 같은 꼴을 뒤집어 얇게
  const NT = (thin ? 2.4 : 3.4) * scale, NR = (thin ? 10 : 13) * scale, nx = W * 0.95, ny = H * 0.8, BASE = 2;
  const bot = (x) => BASE + NT * taper(x / nx), left = (y) => BASE + NT * taper((H - y) / ny);
  const nd = (x, y) => { const u = x + 0.5 - left(y), v = H - y - 0.5 - bot(x); const c1 = u < NR && v < NR ? hyp(NR - u, NR - v) - NR : Math.max(-u, -v);
    const u2 = W - x - 0.5 - BASE, v2 = y + 0.5 - BASE, q = 9; // 나머지 두 모서리 · 두 변
    const e = (p, r, k) => (p < k && r < k ? hyp(k - p, k - r) - k : Math.max(-p, -r)); return Math.max(c1, e(u2, v2, q), e(u, v2, q), e(u2, v, q)); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = nd(x, y); if (d < -1.05) continue; if (d < -0.05) { g.put(x, y, O); continue; }
    const s = clamp(((W - x) / W) * 0.45 + (y / H) * 0.75); const n = noise(x * 0.12 + a0, y * 0.12 + b0) - 0.5; g.put(x, y, d < 0.95 ? (s > 0.72 ? NIGHT[0] : s > 0.4 ? NIGHT[1] : NIGHT[2]) : nband(0.3 + d / (9 * scale) + n * 0.35 + (0.7 - s) * 0.4, x, y)); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const far = Math.max((W - x) / LX, y / LY); if (far > 1) continue; const d = depth(x, y), far2 = (W - x) > y ? (W - x) / LX : y / LY; if (far2 > 1) continue;
    if (d < -1.2) continue; if (d < -0.2) { if (far2 < 0.93) g.put(x, y, O); continue; }
    const arc = x - (W - y), n = noise(arc * 0.13 + d * 0.22 + 20 + a0 * 1.2, d * 0.3 + 9 + b0 * 1.2) - 0.5, n2 = noise(arc * 0.34 - d * 0.5 + 60 - b0, d * 0.5 + 40 + a0) - 0.5, fade = far2 ** 1.7;
    const v = d / (10 * scale) + n * 0.66 + n2 * 0.3 + fade * 0.34;
    g.put(x, y, d < 0.95 ? (fade < 0.55 ? SUN[0] : SUN[1]) : band(Math.max(0.1, v), x, y));
  }
  // 구슬 — 햇빛 끝에서 점점 작아지며 띄엄띄엄
  const bead = (x, y, r, k) => { const on = Math.sin(t * PI2 * 2 - k * 1.1) > -0.55; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const d = hyp(i, j); if (d <= r + 0.9) g.put(x + i, y + j, d <= r - 0.6 ? (on ? SUN[0] : SUN[2]) : d <= r ? (on ? SUN[2] : SUN[3]) : O); } };
  const ex = Math.round(W - LX * 0.93), ey = Math.round(LY * 0.95); [[4, 1.9], [12, 1.5], [19, 1.1]].forEach(([k, r], i) => { bead(ex - k, 2, r, i); bead(W - 3, ey + k, r, i); });
  if (out) for (const k of [...g.m.keys()]) { const [x, y] = k.split(",").map(Number); if (ringAt(x, y, W, H, 0, 10) < 0) g.m.delete(k); } // 카드 밖으로(2026-12-27) — 그림은 그대로, 판만 카드보다 사방 2칸 크고 둥근 모서리 밖 칸만 뺀다
  return g;
}
