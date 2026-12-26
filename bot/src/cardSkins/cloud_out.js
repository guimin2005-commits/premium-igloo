// 꽃구름(ec_cloud) 카드 밖으로 — 카드 안은 원래 색과 음영 그대로, 동그란 송이 대신 옆으로 길게 흐르는 결. 카드 밖에서는 외곽선도 봉우리도 없이 가로로 길게 찢기며 풀려 떨어져 나간다(번짐 · 후광 아님 — 칸마다 또렷한 네 단)
//   운영자 12/27 「테두리를 안 넣고 떨어지게 … 연하게 사라지게」 「너무 뭉게뭉게 느낌이라」. W · H = 카드 칸 + 4, 판 밖 4칸까지(= 카드 끝에서 6칸 18px)
//   ⚠️ 원본 .claude/mockups/base-deco/cloud7-art.mjs — 고치면 _port_cloud.cjs 로 다시 옮긴다. lib/cardSkins 와 bot/src/cardSkins 는 같은 파일(봇은 카드 안에만 있는 borderCloud 를 쓴다)
import { roundRing } from "./round.js";
const TAU = Math.PI * 2, hyp = Math.hypot, O = "#1a0f26", S = ["#ffcf78", "#f0a04a", "#cc6d4c", "#9a4a56", "#6b335a", "#4a2752"], R = 8, OUT = 6, REV = 4;
const WARM = ["#fff6dc", "#ffd98f", "#f0a65a", "#c26a52", "#7d3f5a", "#5a2a50"], PINK = ["#ffe9d2", "#f5b796", "#d98370", "#a4525f", "#643058", "#45204a"];
function grid(w, h, E = 0) { const m = new Map(), key = (x, y) => x + "," + y; return { w, h, m, put(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= -E && y >= -E && x < w + E && y < h + E && c) m.set(key(x, y), c); }, has: (x, y) => m.has(key(x, y)) }; }
// 흐르는 결 — 원래 송이를 칠하던 식(빛 쪽 크림 테 → 금빛 → 살구 → 주황갈색 → 자두, 경계 점 섞기)은 그대로, 송이 모양만 옆으로 길게 늘인 결. L [x, y, 반너비, 반두께, 종류(1 갈래 · 2 속 겹), 꼬리 쪽(±1)] — 카드 가운데 쪽부터 모서리 쪽으로 겹친다
function flows(g, L, P, up) {
  const W = g.w, H = g.h, on = new Map(), s = up ? -1 : 1;
  L.forEach(([px, py, rx, ry, z, dir], i) => { const R = []; for (let x = Math.floor(px - rx); x <= px + rx; x++) { const n = ((x + 0.5 - px) / rx) * dir; if (n * n >= 1 || x < 0 || x >= W) continue; const wv = Math.sin((x - px) * 0.37 + i * 2.3), h = z === 1 ? ry * (n < 0 ? 1 : (1 - n) ** 0.6) : ry * (1 - Math.abs(n) ** 2.2) ** (n > 0 ? 0.72 : 0.55) + (Math.abs(n) < 0.8 ? wv * 0.45 : 0); if (h < 0.4) continue;
    const cy = z === 1 ? py + s * (h - ry) * 0.4 : py, w = Math.sin((x - px) * 0.23 + i * 2.1) * 0.13 + Math.sin((x - px) * 0.51 + i) * 0.06, y0 = Math.round(cy - h), y1 = Math.max(y0 + 1, Math.round(cy + h)); R.push([x, y0, y1, n, cy, h * 0.5 + ry * 0.5, w]); }
    for (let k = 1; k < R.length - 1; k++) { const [a, b, c] = [R[k - 1], R[k], R[k + 1]]; if (b[1] < a[1] && b[1] < c[1]) b[1] = Math.min(a[1], c[1]); if (b[2] > a[2] && b[2] > c[2]) b[2] = Math.max(a[2], c[2]); } // 한 칸짜리 뿔은 눌러 편다
    for (const [x, y0, y1, n, cy, hh, w] of R) for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) on.set(x + "," + y, [i, n, (s * (y + 0.5 - cy)) / hh, w]); });
  const has = (x, y) => on.has(x + "," + y) || x < 0 || y < 0 || x >= W || y >= H;
  const over = (x, y, i) => { const o = on.get(x + "," + y); return o && o[0] > i && L[o[0]][4] !== 1 && o[2] < 0 ? (L[o[0]][4] ? 3 : 4) : 0; }; // 앞 겹 바로 아래 골
  for (const [key, [i, n, ny, w]] of on) { const [x, y] = key.split(",").map(Number), z = L[i][4], ao = over(x, y + s, i), l = ny + n * -0.18 + w * (z === 2 ? 0.4 : 1) + (z === 2 ? 0.36 : 0.1), d = z !== 2 && !ao && (x + y) % 2 === 0 && Math.sin((x - L[i][0]) * 0.42 + i * 1.7 + y * 0.35) > -0.1 ? 0.15 : 0, k = l - d;
    let c = k < -0.5 ? P[1] : k < -0.02 ? P[2] : k < 0.45 ? P[3] : P[4]; if (z === 1) c = ny < 0 ? P[1] : P[2]; else if (ao) c = P[Math.max(P.indexOf(c), Math.min(ao, P.indexOf(c) + 1))];
    if (!has(x, y - s)) c = z === 1 && n > 0.72 ? P[1] : P[0]; else { const o = on.get(x + "," + (y - s)); if (o && o[0] !== i && ny < 0) c = z === 2 ? (Math.abs(n) < 0.45 ? P[1] : P[2]) : l < -0.45 && Math.abs(n) < 0.6 ? P[0] : P[1]; } g.put(x, y, c); }
  for (const [key, [i, n]] of on) { if (L[i][4] === 1 && n > 0.72) continue; const [x, y] = key.split(",").map(Number); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!has(x + a, y + b)) g.put(x + a, y + b, O); }
}
// 네 구름의 결 [모서리에서 옆, 모서리에서 아래(위), 반너비, 반두께, 종류] — 두께와 길이는 원래 구름과 같게
const FLOW = {
  tr: [[38, 9, 14, 1.6, 1], [19, 16.6, 11, 1.6, 1], [62, 0, 11, 4.5], [46, 0.5, 18, 7], [27, 2.5, 14, 9], [38, -1, 10, 4, 2], [11, 7, 17, 10.5], [20, 0, 10, 5, 2], [0, 16, 10, 8.8], [-1, 23, 6, 5]],
  tl: [[18, -0.5, 10, 4.5], [5, 1.5, 11, 6], [0, 8, 6, 5.5]],
  bl: [[28, 8.4, 13, 1.6, 1], [48, -0.5, 11, 4.5], [36, 0.5, 14, 6.5], [18, 2.5, 16, 8], [28, -1.5, 10, 4.6, 2], [3, 5, 13, 5.7], [-1, 13, 7, 6.8]],
  br: [[27, 9, 13, 1.6, 1], [41, -0.5, 10, 4.5], [27, 1, 15, 7], [11, 3.5, 15, 8.5], [21, -1, 9, 4.6, 2], [1, 8, 10, 8.5], [-1, 16, 5.5, 6]],
};
const drift = (L, t, ph) => (t == null ? L : L.map(([u, v, a, b, z], i) => [u + Math.sin(t * TAU + ph + i * 0.7) * (z ? 2.4 : Math.min(1.8, a * 0.15)), v + Math.sin(t * TAU + ph + i * 1.3) * 0.5, a + Math.sin(t * TAU + i * 1.7 + ph) * Math.min(0.8, a * 0.07), b, z]));
const CLOUDS = (W, H, q, qb = q) => { const X = (v) => W - v * q, Yt = (v) => v * q, Yb = (v) => H - v * q; return [
  ["tr", [[X(66), Yt(0), 4], [X(59), Yt(0.5), 5.5], [X(50), Yt(0), 6], [X(42), Yt(1), 7], [X(31), Yt(1), 8], [X(20), Yt(4), 9], [X(9), Yt(7), 10], [X(1), Yt(14), 8], [X(-1), Yt(23), 5]].map(([a, b, r, z]) => [a, b, r * q, z]), WARM, true, [0], 1, -1],
  ["tl", [[-1, Yt(8), 5], [2, Yt(1), 6], [11, 0, 5.5], [19, -1, 4.5]].map(([a, b, r]) => [a * q, b, r * q]), PINK, true, [2.1, 1.2, 0.6], -1, -1],
  ["bl", ((q, Yb) => [[2 * q, Yb(17), 5], [2, Yb(8), 7.5], [12, Yb(4), 7], [22, Yb(2), 7.5], [33, Yb(1), 6.5], [42, Yb(1), 5.5], [50, Yb(-1), 5]].map(([a, b, r, z]) => [a * q, b, r * q, z]))(qb, (v) => H - v * qb), PINK, false, [3.4], -1, 1],
  ["br", [[X(44), Yb(-1), 4.5], [X(36), Yb(0), 6], [X(26), Yb(1), 7], [X(15), Yb(3), 8.5], [X(4), Yb(7), 8.5], [X(-1), Yb(17), 5]].map(([a, b, r, z]) => [a, b, r * q, z]), WARM, false, [5], 1, 1]]; };
const star4 = (put, x, y, n) => { for (let i = -n; i <= n; i++) { put(x + i, y, Math.abs(i) > n - 2 ? "#9fc4ff" : "#ffffff"); put(x, y + i, Math.abs(i) > n - 2 ? "#9fc4ff" : "#ffffff"); } for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) put(x + a, y + b, "#d5e6ff"); };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, k) => { const p = rgb(a), q = rgb(b); return "#" + p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, "0")).join(""); };
const AL = [0.2, 0.42, 0.7, 1]; // 옅은 단 → 꽉 찬 단
// 모서리마다 풀리는 모양 — 자리는 모서리에서 잰 칸(PC 기준 · 폰은 0.7배), 음수는 모서리 밖
//   tongue 카드 끝에서 바람(모서리 쪽 바깥)으로 쓸려 나가는 갈래: [뿌리 시작, 뿌리 끝, 줄마다 앞서는 칸, 줄마다 줄어드는 칸, 줄마다 단]
//   side 옆으로 한 줄마다 뻗는 칸(위에서부터) · fly 떨어져 나간 조각 [줄, 시작, 길이, 단, 때, 흐르는 칸]
const FRAY = {
  tr: { tongue: [[50, 70, 4, 7, [3, 2, 1]], [19, 47, 3.6, 6.4, [3, 3, 3, 2, 1]], [-2, 15, -2.6, 5, [3, 3, 1]]],
    side: [2, 3, 3, 5, 5, 2, 1, 1, 3, 6, 4, 1, 1, 2, 2, 1, 4, 4, 1, 0, 1, 1, 3, 1, 0, 1, 0, 0],
    fly: [[5, 21, 9, 1, 0.12, -7], [5, 45, 8, 0, 0.62, -6], [6, 2, 7, 0, 0.36, -5], [4, 31, 7, 1, 0.86, -6]] },
  tl: { tongue: [[8, 23, 3, 4.6, [3, 3, 2, 1]], [-1, 6, -2.6, 2, [3, 1]]], side: [2, 2, 4, 5, 1, 1, 3, 1, 0, 1, 0, 0], fly: [[4, 7, 7, 1, 0.3, -5], [5, 0, 6, 0, 0.8, -4]] },
  bl: { tongue: [[37, 55, 3.6, 6.4, [3, 2, 1]], [11, 34, 3.4, 5.8, [3, 3, 3, 2, 1]], [-2, 9, -2.8, 3, [3, 2]]], side: [2, 3, 5, 3, 1, 1, 5, 4, 1, 1, 2, 0, 1, 4, 2, 1, 0, 1, 2, 0, 0], fly: [[5, 14, 8, 1, 0.2, -6], [5, 33, 7, 0, 0.7, -6], [4, -2, 6, 1, 0.48, -3]] },
  br: { tongue: [[27, 48, 3.8, 6.6, [3, 3, 2, 1]], [10, 24, 3, 4.4, [3, 2, 1]], [-2, 9, -2.4, 3, [3, 2]]], side: [2, 3, 3, 5, 2, 1, 1, 4, 4, 1, 0, 2, 1, 1, 3, 1, 0, 1, 1, 0, 0], fly: [[5, 8, 8, 1, 0.55, -6], [5, 27, 7, 0, 0.05, -6], [4, -3, 6, 1, 0.8, -3]] },
};
export function borderCloudOut({ W, H, thin = 0, t = null }) {
  const cw = W - 4, ch = H - 4, g = grid(W, H, 4), put = (x, y, c) => g.put(x + 2, y + 2, c), q = thin ? 0.7 : 1;
  const tone = (x, y) => S[Math.min(5, Math.max(0, Math.floor((((cw - x) / cw) * 0.4 + (y / ch) * 0.7) * 6)))];
  roundRing(W, H, 0, 10, 4, (x, y, e) => g.put(x, y, e === 0 || e === 3 ? O : tone(x - 2, y - 2)));
  // 카드 둥근 끝에서 얼마나 밖인가(칸) — 음수는 안쪽
  const gap = (x, y) => { const px = x + 0.5, py = y + 0.5, vx = px - Math.min(cw - R, Math.max(R, px)), vy = py - Math.min(ch - R, Math.max(R, py)); return vx && vy ? hyp(vx, vy) - R : Math.max(-px, px - cw, -py, py - ch); };
  for (const [name, L0, P, up, ph, sx, sy] of CLOUDS(cw, ch, q)) {
    const L = drift(FLOW[name], t, ph[0]).map(([u, v, rx, ry, z]) => [sx > 0 ? cw - u * q : u * q, sy > 0 ? ch - v * q : v * q, rx * q, ry * q, z, -sx]), b = grid(cw, ch), F = FRAY[name];
    flows(b, L, P, up);
    const w = grid(cw + REV * 2, ch + REV * 2); flows(w, L.map(([x, y, ...o]) => [x + REV, y + REV, ...o]), P, up); // 카드 끝에 가려져 있던 음영
    // 구름이 카드 끝에 닿은 길이(칸) — 위(아래)와 옆. 멈춘 그림 기준이라 움직여도 자리가 흔들리지 않는다
    const X = (u) => (sx > 0 ? cw - 1 - u : u), Y = (v) => (sy > 0 ? ch - 1 - v : v), ext = L0.reduce((m, [x, y, r]) => { const u = sx > 0 ? cw - x : x, v = sy > 0 ? ch - y : y; if (Math.abs(v) < r) m[0] = Math.max(m[0], u + Math.sqrt(r * r - v * v)); if (Math.abs(u) < r) m[1] = Math.max(m[1], v + Math.sqrt(r * r - u * u)); return m; }, [0, 0]), [T, V] = ext;
    // 구름이 덮은 구간의 테(카드 밖 두 칸)는 걷는다 — 구름 틈으로 테 줄이 비치지 않게
    for (let u = -2; u < T - 5; u++) for (let v = -2; v < R; v++) if (gap(X(u), Y(v)) > 0) g.m.delete(X(u) + 2 + "," + (Y(v) + 2));
    for (let v = -2; v < V - 3; v++) for (let u = -2; u < R; u++) if (gap(X(u), Y(v)) > 0) g.m.delete(X(u) + 2 + "," + (Y(v) + 2));
    for (const [k, c] of b.m) { const [x, y] = k.split(",").map(Number); if (gap(x, y) <= 0.3) put(x, y, c); }
    // 밖 칸 하나 — 원래 음영을 이어 쓰되 자두빛 칸은 한 단 밝게(흰 화면에서 탁하지 않게) · 단은 k
    const cell = (u, v, k, c0) => { const x = X(u), y = Y(v), d = gap(x, y); if (d <= 0.3 || d > OUT || x < -OUT || y < -OUT || x >= cw + OUT || y >= ch + OUT || k < 0) return;
      if (u < R && v < R) { if (d > 4.9) return; }
      let c = c0 || w.m.get(x + REV + "," + (y + REV)) || (d < 2.6 ? P[3] : P[2]); if (c === O) c = P[3]; if (!c0) { const i = P.indexOf(c); c = i >= 4 ? P[3] : i === 0 ? P[1] : c; if (-v > 2 && i >= 3) c = P[2]; }
      const key = x + 2 + "," + (y + 2), old = g.m.get(key), a = AL[Math.min(3, k)]; if (old && old.length === 9 && parseInt(old.slice(7), 16) >= a * 255) return;
      g.put(x + 2, y + 2, a === 1 ? c : old && old.length === 7 ? mix(old, c, a) : c + Math.round(a * 255).toString(16).padStart(2, "0")); };
    const wob = (i, n = 1) => (t == null ? 0 : Math.round(Math.sin(t * TAU + i * 1.9 + ph[0]) * n)), Q = (v) => (v < 0 ? v : v * q);
    // 갈래 — 뿌리는 구름 폭 그대로, 밖으로 갈수록 바람 쪽으로 쓸리며 가늘어지고 옅어진다. 양 끝은 한 단씩 옅다
    for (let u = 0; u < T - 8; u++) cell(u, -1, 2);
    F.tongue.forEach(([a, z, lead, shr, ks], i) => ks.forEach((k, r) => { const u0 = Math.round(Q(a) - lead * q * r + (r ? wob(i + r * 0.6) : 0)), u1 = Math.round(Q(z) - shr * q * r + (r ? wob(i + r * 0.6) : 0)), end = z * q > T - 6 && !r;
      for (let u = u0; u <= u1; u++) { const x = u1 - u, y = u - u0; cell(u, -r - 1, end && x < 6 ? (x >> 1) + (x < 2 ? 0 : 0) : Math.max(0, k - (x === 0 || (r > 1 && x < 3) || (r && y === 0) ? 1 : 0))); } }));
    F.side.forEach((n, i) => { const v = Math.round((i / F.side.length) * V), v1 = Math.round(((i + 1) / F.side.length) * V); for (let y = v; y < v1; y++) { const m = Math.max(1, n + (n > 1 && n < 5 ? wob(i * 0.4) : 0)); for (let u = R; u >= -m; u--) { const e = u + m; cell(u, y, m >= 4 ? (e < 1 ? 0 : e < 2 ? 1 : 3) : m >= 2 ? (e < 1 ? 1 : 3) : 3); } } });
    for (const [v, a, b2] of [[-3, 2, 1], [-2, 1, 0], [-1, 1, -1], [0, 0, -1]]) { const y = Math.round(V) + v; cell(-1, y, a); cell(-2, y, b2); } // 옆 끝 — 테 위로 옅게 풀리며 끝난다
    // 떨어져 나간 조각 — 바람 쪽으로 흘러가며 옅어지고 짧아졌다가 다시 난다
    F.fly.forEach(([row, a, len, k, p, go]) => { const s = t == null ? 0.45 : (t + p) % 1, dk = s < 0.12 || s > 0.86 ? 9 : s < 0.26 || s > 0.68 ? 1 : 0, n = Math.max(5, Math.round(len * (thin ? 0.85 : 1)) - (s > 0.62 ? 2 : 0)), u0 = Math.round(Q(a) + (s - 0.45) * go * (thin ? 0.8 : 1)); if (k < dk) return; for (let i = 0; i < n; i++) cell(u0 + i, -row, Math.max(0, k - dk - (i === 0 || i === n - 1 ? 1 : 0)), P[2]); });
  }
  const sw = t == null ? 0 : Math.sin(t * TAU), Yt = (v) => v * q, hx = Math.round(cw - (thin ? 13 : 19) * q), hy = Math.round(Yt(25));
  for (let y = Math.round(Yt(14)); y < hy - 3; y++) if (y % 2) put(hx + Math.round((sw * (y - Yt(14))) / 9), y, "#ffd98f"); star4(put, hx + Math.round(sw * 1.3), hy, (q < 0.7 ? 2 : 3) + (t != null && Math.sin(t * TAU * 3) > 0.6 ? 1 : 0));
  return g;
}
