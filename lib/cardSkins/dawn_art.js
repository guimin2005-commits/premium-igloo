// 📌 시즌 3 상점 「여명의 운해 세트」 칸 그림 — 카드 테두리 「꽃구름」(ec_cloud) · 레벨바 「고래의 항적」(bar_ecwake).
//   ⚠️ .claude/mockups/season3-dawn 합격 시안 코드를 옮겨 온 것(_port_dawn.mjs) — 그림을 고치면 시안에서 고치고 다시 옮긴다. 손으로 고치지 말 것
//   lib/cardSkins/dawn_art.js 와 bot/src/cardSkins/dawn_art.js 는 같은 파일이다. 화면 · 봇이 같이 쓰므로 DOM · 파일 의존이 없어야 한다. 색은 헥스 그대로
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
const D = ["#120c20","#1c1230","#2a1940","#43244e","#673154","#934753","#c2664a","#eb9d43","#ffcf78","#fff0cd"];
const K = { o: "#0b0f2a", a: "#18204c", b: "#273574", c: "#3e55a5", d: "#7891da", e: "#c9d8ff", p0: "#5b4672", p1: "#a07893", p2: "#e3b3a6", p3: "#ffe3c4", rim: "#ffd98c", star: "#fff8e6", star2: "#a9bbf2" };
const hyp = Math.hypot, O = "#1a0f26";
// 구름 덩어리 — 송이 [x, y, r, 말림] 목록. up: 해가 아래에서 비춤(위 가장자리에 매달린 구름은 배가 금빛). P 색 여섯(테 · 밝음 · 몸 · 그늘 · 짙은 그늘 · 골)
const WARM = ["#fff6dc", "#ffd98f", "#f0a65a", "#c26a52", "#7d3f5a", "#5a2a50"], PINK = ["#ffe9d2", "#f5b796", "#d98370", "#a4525f", "#643058", "#45204a"];
function puffs(g, L, P, { up = false, clip = () => true } = {}) {
  const W = g.w, H = g.h, on = new Map();
  L.forEach(([px, py, r], n) => { for (let y = Math.floor(py - r); y <= py + r; y++) for (let x = Math.floor(px - r); x <= px + r; x++) if (hyp(x + 0.5 - px, y + 0.5 - py) <= r && x >= 0 && y >= 0 && x < W && y < H && clip(x, y)) on.set(x + "," + y, n); });
  const has = (x, y) => on.has(x + "," + y) || x < 0 || y < 0 || x >= W || y >= H;
  for (const [key, n] of on) { const [x, y] = key.split(",").map(Number), [px, py, r] = L[n]; const s = up ? -1 : 1, ny = (s * (y + 0.5 - py)) / r, nx = (x + 0.5 - px) / r, l = ny - nx * 0.22; // 작을수록 빛 쪽
    let c = l < -0.5 ? P[1] : l < -0.02 ? P[2] : l < 0.45 ? P[3] : P[4]; if (Math.abs(l + 0.5) < 0.09 && (x + y) % 2 === 0) c = P[1]; if (Math.abs(l + 0.02) < 0.09 && (x + y) % 2 === 0) c = P[2]; if (Math.abs(l - 0.45) < 0.1 && (x + y) % 2 === 0) c = P[3];
    if (!has(x, y - s)) c = P[0]; g.put(x, y, c);
    const under = on.get(x + "," + (y - s)); if (under != null && under !== n && ny < 0) g.put(x, y, l < -0.2 ? P[0] : P[1]); }
  // 말린 송이 — 한 바퀴 남짓 감긴 골(한 칸 줄 · 모서리 칸은 뺌)
  for (const [px, py, r, curl] of L) { if (!curl) continue; const s = up ? -1 : 1, path = []; for (let a = 0; a <= 430; a += 3) { const t = (a * Math.PI) / 180, rr = 1.2 + (a / 430) ** 0.85 * (r - 3.4); const x = Math.floor(px + curl * Math.cos(t) * rr), y = Math.floor(py - s * Math.sin(t) * rr); const l = path.at(-1); if (!l || l[0] !== x || l[1] !== y) path.push([x, y]); } for (let i = 1; i < path.length - 1; i++) { const [a, b, c] = [path[i - 1], path[i], path[i + 1]]; if (a[0] !== c[0] && a[1] !== c[1] && (a[0] === b[0] || a[1] === b[1]) && (c[0] === b[0] || c[1] === b[1])) { path.splice(i, 1); } } for (const [x, y] of path) if (on.has(x + "," + y)) { g.put(x, y, P[5]); if (on.has(x + "," + (y + s)) && !path.some(([a, b]) => a === x && b === y + s)) g.put(x, y + s, P[1]); } }
  for (const key of on.keys()) { const [x, y] = key.split(",").map(Number); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!has(x + i, y + j)) g.put(x + i, y + j, O); }
}
const star4 = (g, x, y, n) => { for (let i = -n; i <= n; i++) { g.put(x + i, y, Math.abs(i) > n - 2 ? "#9fc4ff" : "#ffffff"); g.put(x, y + i, Math.abs(i) > n - 2 ? "#9fc4ff" : "#ffffff"); } for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.put(x + a, y + b, "#d5e6ff"); };
// o: { W, H, thin(폰) }
// t 0~1 — 움직임 한 바퀴(없으면 멈춘 그림 그대로)
const TAU = Math.PI * 2; const sway = (L, t, ph, ax = 1.6, ay = 0.9) => (t == null ? L : L.map(([x, y, r, z], i) => [x + Math.sin(t * TAU + ph + i * 0.55) * ax, y + Math.sin(t * TAU * 2 + ph + i * 0.9) * ay, r + Math.sin(t * TAU + i * 1.7 + ph) * 0.35, z]));
export function borderCloud({ W, H, thin = 0, scale = 0, t = null }) {
  const g = grid(W, H), i = thin ? 2 : 3; // 테 자리
  // 세로 · 가로 줄 — 위 오른쪽(햇빛) 금 → 아래 왼쪽 자두빛. 바깥 짙은 줄 + 색 두 칸 + 안쪽 얇은 줄
  const S = ["#ffcf78", "#f0a04a", "#cc6d4c", "#9a4a56", "#6b335a", "#4a2752"]; const tone = (x, y) => S[Math.min(5, Math.max(0, Math.floor((((W - x) / W) * 0.4 + (y / H) * 0.7) * 6)))];
  const box = (n, r, fn) => { for (let x = n; x < W - n; x++) for (let y = n; y < H - n; y++) { const ex = Math.min(x - n, W - 1 - n - x), ey = Math.min(y - n, H - 1 - n - y); const cor = ex < r && ey < r; const on = cor ? Math.abs(hyp(r - ex, r - ey) - r) < 0.75 : ex === 0 || ey === 0; if (on) g.put(x, y, fn(x, y)); } };
  box(i - 1, 6, () => O); box(i, 5, tone); box(i + 1, 4, tone); box(i + 2, 4, () => O);
  // 위 오른쪽 — 모서리에 걸린 구름. 해가 아래에 있어 구름 배가 금빛
  const q = scale || (thin ? 0.7 : 1), X = (v) => W - v * q, Yt = (v) => v * q, Yb = (v) => H - v * q;
  puffs(g, sway([[X(66), Yt(0), 4], [X(59), Yt(0.5), 5.5], [X(50), Yt(0), 6], [X(42), Yt(1), 7], [X(31), Yt(1), 8], [X(20), Yt(4), 9], [X(9), Yt(7), 10], [X(1), Yt(14), 8], [X(-1), Yt(23), 5]].map(([a, b, r, z]) => [a, b, r * q, z]), t, 0), WARM, { up: true });
  // 위 왼쪽 — 작은 구름
  puffs(g, sway([[-1, Yt(8), 5], [2, Yt(1), 6], [11, 0, 5.5], [19, -1, 4.5]].map(([a, b, r]) => [a * q, b, r * q]), t, 2.1, 1.2, 0.6), PINK, { up: true });
  // 아래 왼쪽 — 피어오르는 구름(글자 아래 여백 안)
  puffs(g, sway([[X(-2) - W + 0, Yb(17), 5], [2, Yb(8), 7.5], [12, Yb(4), 7], [22, Yb(2), 7.5], [33, Yb(1), 6.5], [42, Yb(1), 5.5], [50, Yb(-1), 5]].map(([a, b, r, z]) => [a * q, b, r * q, z]), t, 3.4), PINK);
  // 아래 오른쪽
  puffs(g, sway([[X(44), Yb(-1), 4.5], [X(36), Yb(0), 6], [X(26), Yb(1), 7], [X(15), Yb(3), 8.5], [X(4), Yb(7), 8.5], [X(-1), Yb(17), 5]].map(([a, b, r, z]) => [a, b, r * q, z]), t, 5), WARM);
  // 샛별 — 구름에서 가는 줄로 매달림
  const sw = t == null ? 0 : Math.sin(t * TAU), hx = Math.round(X(thin ? 13 : 19)), hy = Math.round(Yt(25)); for (let y = Math.round(Yt(14)); y < hy - 3; y++) if (y % 2) g.put(hx + Math.round((sw * (y - Yt(14))) / 9), y, "#ffd98f"); star4(g, hx + Math.round(sw * 1.3), hy, (q < 0.7 ? 2 : 3) + (t != null && Math.sin(t * TAU * 3) > 0.6 ? 1 : 0));
  return g;
}
const MINI = ["..oo.....ooooooo.....", ".oddo..oocccccccoo...", ".obccoocbbsbbbbbbbo..", "..obbbobbbbbbbsbbbbbo", "...oabbbsbbbbbbbbbbbo", "....oaabbbbbsbbbewbbo", ".....oooabbbbpppppppo", "........obccopqpqpqo.", ".........obdoooooo...", "..........odo........", "...........o........."];
const MP = { o: K.o, a: K.a, b: K.b, c: K.c, d: K.d, s: K.star, e: K.o, w: K.star, p: K.p2, q: K.p1 };
// 레벨바 — pct 0~1, W 칸 폭. 판 (W + 24) × 19, 막대 가운데 줄 = 9
export function barWake(W, pct, t = null) {
  const ox = 12, oy = 9, g = grid(W + 24, 19), head = Math.round(9 + (W - 19) * pct); 
  // 구름 줄 — 송이를 이어 붙인 납작한 구름. 채운 쪽은 여명 빛(자두 → 금), 빈 쪽은 밤 구름
  const R0 = [3.4, 4.6, 3.8, 5.2, 3.6, 4.2, 5, 3.2], row = (x1, x2, dy, P, sc = 1) => { const L = []; let n = 0; const go = t == null ? 0 : t * 36.8 * sc; for (let x = x1 - (go ? go : 0); x <= x2 + (t == null ? 0 : 5); x += 4.6 * sc) { const r = R0[n++ % 8] * sc; L.push([(t == null ? Math.min(x2 - r + 1, Math.max(x1 + r - 1, x)) : x) + ox, oy + 2.2 + dy, r]); } puffs(g, L, P, { clip: (X, y) => y <= oy + 2 && X >= x1 + ox && X <= x2 + ox && (t == null || y >= oy - 1 || (X > x1 + ox && X < x2 + ox)) }); };
  const N1 = ["#6d5380", "#4e3764", "#3c2850", "#2e1d40", "#241633", "#1a0f26"]; row(Math.min(W - 6, head + 6), W - 1, 0.6, N1, 0.8);
  const ST = [["#c98a86", "#9a5668", "#743f5c", "#552d4c", "#43233f", "#2a1230"], ["#f0ac84", "#cf7560", "#a95254", "#7b3a52", "#5a2a4a", "#2a1230"], ["#ffd98f", "#f0a65a", "#cf7550", "#a04f52", "#6b3350", "#2a1230"], ["#fff6dc", "#ffd98f", "#f0a65a", "#c26a52", "#7d3f5a", "#2a1230"]];
  const t0 = t || 0, e = Math.max(4, head - 5); const tmp = grid(W + 24, 19); { const keep = g.m; ST.forEach((P, i) => { const t = grid(W + 24, 19); const L = []; let n = 0; for (let x = t == null ? 0 : -t0 * 36.8; x <= e + (t == null ? 0 : 5); x += 4.6) { const r = R0[n++ % 8]; L.push([(t == null ? Math.min(e - r + 1, Math.max(r - 1, x)) : x) + ox, oy + 2.2, r]); } puffs(t, L, P, { clip: (X, y) => y <= oy + 2 && X >= ox && X <= e + ox && (y >= oy - 1 || X > ox) }); for (const [k, c] of t.m) { const x = Number(k.split(",")[0]) - ox, y = Number(k.split(",")[1]), f = (x / Math.max(1, e)) * 4, seg = Math.min(3, Math.max(0, Math.floor(f + ((x + y) % 2 ? 0.12 : -0.12)))); if (seg === i) tmp.m.set(k, c); } }); for (const [k, c] of tmp.m) keep.set(k, c); }
  if (t == null) { g.stamp(MINI, head - 11 + ox, oy - 6, MP); for (const [a, b, c] of [[-14, -5, D[9]], [-18, -7, D[8]], [-22, -4, D[8]]]) g.put(head + a + ox, oy + b, c); return { g, ox, oy }; }
  // 헤엄 — 몸은 천천히 오르내리고 꼬리는 한 박자 늦게 크게 젓는다
  const bob = Math.round(Math.sin(t * TAU * 2) * 0.9), dy = (x) => bob + (x < 9 ? Math.round(Math.sin(t * TAU * 4 - 0.6) * 1.5 * (1 - x / 9)) : x > 15 ? Math.round(Math.sin(t * TAU * 2 + 0.9) * 0.55) : 0);
  MINI.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== ".") g.put(head - 11 + ox + i, oy - 6 + j + dy(i), MP[ch]); }));
  // 물뿜기 — 한 바퀴에 한 번
  const sp = (t - 0.5) / 0.24; if (sp > 0 && sp < 1) { const bx = head + 3 + ox, by = oy - 7 + bob, up = Math.min(2, Math.floor(sp * 8)); if (sp < 0.62) for (let k = 0; k <= up; k++) g.put(bx, by - k, k ? "#ffffff" : "#cfe0ff"); if (sp > 0.2 && sp < 0.88) { const q = (sp - 0.2) / 0.8; for (const [d, v] of [[-1, 1], [1, 1], [-1, 0.55], [1, 0.55]]) g.put(bx + Math.round(d * (1 + q * 4 * v)), by - 2 - Math.round(v * 1.2) + Math.round(5 * q * q), v > 0.8 ? "#ffffff" : "#cfe0ff"); } }
  // 뒤로 흩어지는 반짝이
  for (let i = 0; i < 6; i++) { const q = (t * 2 + i / 6) % 1, x = head - 12 - q * 20, y = oy - 4 - ((i * 5) % 4) - Math.sin(q * 3) * 1.2; if (x > 1 && q > 0.08 && q < 0.92) g.put(x + ox, y, q < 0.45 ? D[9] : q < 0.75 ? D[8] : D[7]); }
  return { g, ox, oy };
}
