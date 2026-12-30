// 📌 랭커 카드 테두리 「사자 문고리」 그림(2026-12-30 운영자 "넣어") — .claude/mockups/ranker/_port_lion.mjs 가 시안에서 옮긴 것. 손으로 고치지 말 것 · lib 와 bot/src 는 같은 파일(DOM 의존 없음)
import { grid, merge, tube, hyp, clamp, poly, spline } from "../myth/core.js";
// R 금속 0(외곽)~6(빛) · E 눈빛 [짙은, 중간, 밝은] · P 홈에 낀 색(은 = 검푸른 상감, 동 = 푸른 녹)
const RANK = {
  1: { R: ["#1b0a07", "#4c200d", "#8a4710", "#c97d17", "#f3b02e", "#ffd96b", "#fff7d2"], E: ["#8c0f1c", "#ff3b30", "#ffd0a8"], P: null, mane: 3 },
  2: { R: ["#090c15", "#222b42", "#465675", "#768aaa", "#abbfd6", "#dde9f5", "#ffffff"], E: ["#0a4a8c", "#38c8ff", "#e2fbff"], P: null, mane: 2 },
  3: { R: ["#150806", "#3f190e", "#73331a", "#a8572b", "#d3834c", "#f2b688", "#ffe9d2"], E: ["#0d5a3a", "#3fe08e", "#dcffe6"], P: ["#1f5a4c", "#3f9a80"], mane: 1 },
};
// 얼굴 왼쪽 반(12칸, 끝 칸이 가운데) — 숫자 금속 단계 · q w e 눈 · N n 코 · T t 이빨
const UP = [
  ".......23344",
  ".....2334454",
  "...223344254",
  "..2234454254",
  ".22345554354",
  ".23455555435",
  "223000455535",
  "2230qw004535",
  "223310we0145",
  "223332100135",
  "223444321255",
  "123455321255",
  "123455322145",
  "1234553110NN",
  ".223454 0Nnn".replace(" ", "1"),
  ".22345420NNN",
  ".122455310NN",
  "122455554310",
  "124525525531",
  "124555255431",
  ".12455555431",
  "..1244554431",
  "...011122100",
  "....0Tt00000",
  "....0Tt0....",
  "....0Tt0....",
  ".....0T0....",
  "......0.....",
];
const JAW = [
  "...000000000",
  "..0100000000",
  "..0100000000",
  "..0100000000",
  "..0100000000",
  "..0200T00000",
  "..0230T20000",
  "...023333222",
  "...023444443",
  "....02344444",
  ".....0233344",
  "......000222",
];
function stampHalf(g, map, X, Y, K, { shade = true } = {}) {
  const { R, E } = K, n = map[0].length;
  map.forEach((row, j) => { for (let i = 0; i < n * 2 - 1; i++) { const right = i >= n, ch = row[right ? 2 * (n - 1) - i : i]; if (!ch || ch === ".") continue; let c;
    if (ch >= "0" && ch <= "6") { let t = +ch; const off = i - (n - 1); if (shade && t > 1) { if (off > 5 && t > 2) t -= 1; if (off > 1 && off <= 5 && t === 5 && j > 9) t -= 1; if (off < -2 && t === 5) t = j < 8 || (j > 16 && j < 20) ? 6 : 5; } c = R[t]; }
    else c = { q: E[0], w: E[1], e: E[2], N: R[0], n: right ? R[1] : R[3], T: right ? R[5] : "#ffffff", t: R[4] }[ch];
    g.put(X + i, Y + j, c); } });
}
// 갈기 한 가닥 — 굵은 데서 시작해 끝이 말린다. base 로 앞뒤 밝기
function lock(g, P, K, { base = 0.45, over = 40, hi = true, clip = null } = {}) {
  const { R } = K, t = grid(g.w, g.h), m = tube(P, { over }); let smax = 0; for (const e of m.values()) smax = Math.max(smax, e.s);
  for (const [k, e] of m) { const [x, y] = k.split(",").map(Number); if (clip && !clip(x, y)) continue; const lit = (e.nx * -0.5 + e.ny * -0.86) * e.v, u = e.s / smax; let q = base + lit * 0.5 - (u < 0.16 ? 0.18 : 0) + (u > 0.42 && u < 0.7 ? 0.1 : 0);
    let n = q > 0.88 ? 6 : q > 0.66 ? 5 : q > 0.42 ? 4 : q > 0.2 ? 3 : q > 0.02 ? 2 : 1;
    if (e.r > 2.2) { const w = e.v * e.r; if (w > 0.35 && w <= 1.35 && u > 0.1 && u < 0.8) n = Math.max(1, n - 1); } // 결 한 줄
    if (!hi) n = Math.min(n, 4); t.put(x, y, K.P && (n === 1 || (n === 2 && u < 0.3)) ? K.P[(x * 7 + y * 3) % 5 ? 0 : 1] : R[n]); }
  t.outline(R[0]); merge(g, t);
}
function headUp(g, X, Y, K) { stampHalf(g, UP, X, Y, K); }
function jaw(g, X, Y, K) { stampHalf(g, JAW, X, Y, K); }

// 작은 얼굴 왼쪽 반(9칸) — 프로필 테두리 · 배지
const UP2 = [
  "....23344",
  "..2334425",
  ".23455425",
  ".24555445",
  "230004555",
  "231we0145",
  "223000135",
  "234432145",
  "234542145",
  "234542000",
  "1234310Nn",
  "12344310N",
  "124555410",
  "125255531",
  "124555431",
  ".12444310",
  "..0111000",
  "..0Tt0000",
  "..0Tt0...",
  "...0T0...",
  "....0....",
];
const JAW2 = [
  "..0000000",
  "..0000000",
  "..0000000",
  "..0000000",
  "..0000000",
  "..0222111",
  "..0234433",
  "...023444",
  "....02333",
  ".....0222",
];
const headUp2 = (g, X, Y, K) => stampHalf(g, UP2, X, Y, K);
const jaw2 = (g, X, Y, K) => stampHalf(g, JAW2, X, Y, K);
// 카드 테두리 — 사자가 테를 문다. 판 = 카드 + 사방 M 칸, 카드 밖으로는 6칸(18px)까지
export const M = 7, OUT = 2; // 테 바깥 줄이 카드 밖으로 나가는 칸
// 둥근 쇠막대 — 가운데 줄 [x, y, 반지름, 꼬임 0|1]. 빛은 위 왼쪽
function bar(g, P, K, { cx = g.w / 2, cy = g.h / 2, twist = null } = {}) {
  const { R } = K, t = grid(g.w, g.h);
  for (const [k, e] of tube(P, { over: 9999, raw: true })) { const [x, y] = k.split(",").map(Number); let w = (e.nx * -0.6 + e.ny * -0.8) * e.v; w /= Math.max(Math.abs(e.nx * -0.6 + e.ny * -0.8), 0.5); // 막대를 가로질러 -1(그늘) ~ 1(빛)
    const out = (e.nx * (x - cx) + e.ny * (y - cy)) * e.v > 0, lit = w > 0 ? out : !out; // 빛 받는 쪽이 카드 바깥(왼쪽 · 위 변)인가
    let n = lit ? (w > 0.6 ? 5 : w > 0.2 ? 6 : w > -0.2 ? 4 : w > -0.6 ? 3 : 2) : w > 0.6 ? 4 : w > 0.2 ? 5 : w > -0.2 ? 3 : w > -0.6 ? 2 : 1;
    if (twist && twist(e.s)) { const f = (((e.s * 0.5 + e.v * e.r * 0.62) % 3) + 3) % 3; n = f < 0.62 ? 1 : clamp(n + (f < 1.4 ? 1 : f > 2.4 ? -1 : 0), 2, 6); }
    t.put(x, y, R[n]); }
  t.outline(R[0]); merge(g, t); return t;
}
const tidy = (P) => P.filter((p, i) => !i || hyp(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) > 0.05); // 겹친 점(방향이 안 나온다)을 뺀다
// 고리쇠(마디) — 막대를 두른 도톰한 띠. dir "v" 세로 변 · "h" 가로 변
function collar(g, x, y, dir, r, K, n = 5) {
  const { R } = K, t = grid(g.w, g.h), L = [3, 5, 4, 2, 3, 5, 3].slice(0, n + 2);
  for (let i = 0; i < L.length; i++) for (let j = -r; j <= r; j++) { const edge = i === 0 || i === L.length - 1, q = j / r; if (edge && Math.abs(j) === r) continue; const v = clamp(L[i] + (q < -0.5 ? 1 : q > 0.5 ? -1 : q > 0.1 ? 0 : 1) - 1, 1, 6); dir === "v" ? t.put(x + j, y + i, R[v]) : t.put(x + i, y + j, R[v]); }
  t.outline(R[0]); merge(g, t);
}
// 두드림쇠 — 문고리 아래쪽의 도톰한 배흘림. 양끝 마디 + 가운데 판
function striker(g, x, y, K) {
  const { R } = K, t = grid(g.w, g.h), n = 11;
  for (let i = -n; i <= n; i++) { const q = Math.abs(i) / n, h = 3 + 2.1 * Math.sqrt(1 - q * q); for (let j = Math.round(-h); j <= Math.round(h); j++) { const v = j / h; t.put(x + i, y + j, R[v < -0.72 ? 4 : v < -0.36 ? (i < 2 ? 6 : 5) : v < 0.05 ? 4 : v < 0.5 ? 3 : v < 0.82 ? 2 : 1]); } }
  for (const s of [-1, 1]) for (const [d, r, L] of [[n + 1, 5, 0], [n + 2, 4, 1], [n + 3, 5, 0]]) for (let j = -r; j <= r; j++) t.put(x + s * d, y + j, R[clamp((j < -r / 2 ? 5 : j < 1 ? 4 : j < r / 2 + 1 ? 3 : 2) - (L ? 2 : 0), 0, 6)]);
  t.outline(R[0]); merge(g, t);
}
// 귀 — 갈기 사이로 둥글게
function ear(g, x, y, s, K) { const { R } = K, t = grid(g.w, g.h); for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const d = hyp(i + 0.2, j * 0.92); if (d > 4.3) continue; const inn = hyp(i - s * 0.2, (j - 1) * 0.92) < 2.5; t.put(x + i, y + j, inn ? (j < 0 ? R[1] : R[2]) : R[s < 0 ? (i + j < -2 ? 6 : 4) : i - j > 3 ? 3 : 4]); } t.outline(R[0]); merge(g, t); }
export function border(W, H, rank, { ph = W < 120, mini = false } = {}) { // mini — 오른쪽 위에 글이 있는 봇 카드: 사자를 0.74배로 줄여 글 바깥 구석에
  const K = RANK[rank], { R } = K, g = grid(W + M * 2, H + M * 2), a = M - OUT, X0 = M, Y0 = M, X1 = M + W, Y1 = M + H, rich = K.mane;
  const Q = mini ? 0.74 : 1, hx = mini ? X1 - 6 : X1 - 11, hy = mini ? Y0 - 5 : Y0 - 3, RY = hy + (mini ? 18.9 : 25.5); // 얼굴 가운데 줄 · 얼굴 위 끝 · 물고 있는 테 가운데 줄
  const T = 3, xl = a + T, yt = a + T, xr = X1 + OUT - T, yb = Y1 + OUT - T, C = 9;
  const arc = (cx, cy, r, a0, a1, w) => { const o = []; for (let i = 0; i <= 18; i++) { const q = ((a0 + ((a1 - a0) * i) / 18) * Math.PI) / 180; o.push([cx + Math.cos(q) * r, cy + Math.sin(q) * r, w]); } return o; };
  const seg = (x0, y0, x1, y1) => { const n = Math.ceil(hyp(x1 - x0, y1 - y0) * 2), o = []; for (let i = 0; i <= n; i++) o.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, T]); return o; };
  const N = mini ? 2.6 : T, right = spline([[hx, RY, N], [hx + (mini ? 1.8 : 4.6), RY + 0.4, N], [xr - (mini ? 0.7 : 1.5), RY + 4.6 * Q, N], [xr, RY + 12 * Q, T], [xr, RY + 13, T]], 30);
  const left = spline([[hx - 38 * Q, yt, T], [hx - 29.6 * Q, yt + 0.4, T], [hx - 22.4 * Q, yt + 5 * Q, N], [hx - 18 * Q, RY - 5.6 * Q, N], [hx - 10.4 * Q, RY, N], [hx, RY, N]], 30);
  const main = tidy([...right, ...seg(xr, RY + 13, xr, yb - C), ...arc(xr - C, yb - C, C, 0, 90, T), ...seg(xr - C, yb, xl + C, yb), ...arc(xl + C, yb - C, C, 90, 180, T), ...seg(xl, yb - C, xl, yt + C), ...arc(xl + C, yt + C, C, 180, 270, T), ...seg(xl + C, yt, hx - 38 * Q, yt), ...left]);
  const at = (L, dx = hx, dy = hy) => L.map(([x, y, r]) => [x + dx, y + dy, r]);
  // 꼬리 — 왼쪽 아래 테를 한 번 감는다(뒤 → 앞)
  const tail = [[xl - 2, Y1 - 74, 1.5], [X0 + 4.6, Y1 - 69, 1.8], [xl, Y1 - 62, 1.9], [X0 - 3.2, Y1 - 55, 1.9], [xl, Y1 - 50, 1.9], [X0 + 4.9, Y1 - 45, 2], [xl, Y1 - 37.6, 2.1], [X0 - 3.3, Y1 - 31, 2.1], [xl, Y1 - 27, 2.1], [X0 + 5, Y1 - 23.4, 2.2], [xl + 1, Y1 - 17, 2.4], [X0 + 1, Y1 - 11, 2.8]];
  if (ph) tail.forEach((p) => { if (p[0] > xl + 1.5) { p[0] = X0 + 3.1; p[2] = 1.7; } });
  const TS = spline(tail, 20);
  const hair = (P, o) => lock(g, P, K, o), hd = (L) => at(L.map(([x, y, r]) => [x * Q, y * Q, r * Q])); // hd — 머리 둘레 갈기(mini 면 줄인다)
  const tube1 = (P) => { const t = grid(g.w, g.h); for (const [k, e] of tube(P, { over: 9, raw: true })) { const [x, y] = k.split(",").map(Number), w = (e.nx * -0.6 + e.ny * -0.8) * e.v, d = Math.abs(x + 0.5 - xl); let n = w > 0.62 ? 5 : w > 0.1 ? 4 : w > -0.45 ? 3 : 2; if (d > 3.2) n -= 1; if (d > 5) n -= 1; t.put(x, y, R[clamp(n, 1, 5)]); } t.outline(R[0]); merge(g, t); };
  tube1(TS);
  // 테 뒤로 흐르는 갈기(카드 밖으로 비어져 나온다)
  const back = [
    [[8, 18, 2.4], [11.6, 24, 2.8], [12.6, 30, 2.8], [13.8, 38, 1.8], [13, 47, 0.7]],
  ].filter(Boolean);
  back.forEach((P) => hair(hd(P), { base: 0.3 }));
  const BAR = bar(g, main, K, { cx: M + W / 2, cy: M + H / 2 });
  striker(g, Math.round(M + W / 2) + (ph ? 6 : 4), yb, K);
  // 테를 넘어 흐르는 갈기 — 위 변 · 오른쪽 변
  const top = [
    rich > 2 && [[-28, 6, 2.8], [-42, 2.4, 3], [-54, 5.4, 2.5], [-65, 2.4, 1.7], [-73, 4.8, 0.7]],
    rich > 2 && [[9, 34, 2.8], [12.8, 44, 3], [10.4, 56, 2.6], [13, 67, 1.8], [10.6, 77, 0.7]],
    rich > 1 && [[8, 30, 2.8], [10.4, 40, 3], [7.8, 50, 2.4], [9.4, 58, 1.6], [6.8, 65, 0.7]],
    rich > 1 && [[-10, 8, 3], [-22, 5.6, 3.1], [-34, 8.2, 2.6], [-45, 6, 1.8], [-53, 8.8, 0.7]],
    [[-6, 5, 3], [-15, 1.5, 3.2], [-26, 3.4, 3], [-37, 1, 2.1], [-46, 3.6, 0.8]],
  ].filter(Boolean);
  top.forEach((P, i) => hair(hd(P), { base: 0.34 + i * 0.05 }));
  // 볼 · 턱 갈기
  const cheek = [
    [[8, 26, 2.4], [9.6, 34, 2.6], [7, 43, 2.1], [8.6, 50, 0.8]],
    [[-3, 30, 2.6], [-2, 36, 2.8], [1.6, 41.6, 1.9], [0.4, 46, 0.7]],
    [[4.2, 28, 2.4], [5.6, 35, 2.2], [3.6, 41, 0.8]],
    [[-7, 26, 2.8], [-9, 33, 2.8], [-6.4, 39.4, 1.9], [-8, 44, 0.7]],
    !mini && [[-9, 24, 2.6], [-13.4, 29, 2.8], [-14, 35, 2], [-17.4, 39, 0.8]], // 글자 쪽으로 가장 뻗는 가닥 — 작은 사자는 뺀다
    [[-7, 16.6, 2.8], [-12, 17, 2.6], [-15.4, 19, 1.6], [-18, 18, 0.7]],
    [[-7, 10.4, 3], [-13, 10.4, 3], [-17.4, 13.2, 1.9], [-21, 12, 0.8]],
    [[-6, 6, 3], [-12.6, 6, 3], [-18, 9.4, 2.1], [-22.6, 8.4, 0.8]],
    [[7, 4, 2.6], [11.6, 9, 2.6], [12, 18, 1.9], [13.4, 25, 0.7]],
    [[2, 0.2, 1.8], [7, 0.7, 2.5], [11.6, 5, 2.4], [13.6, 12, 0.8]],
    [[-1, 0.4, 1.8], [-6.6, 0.7, 2.4], [-11.6, 4.4, 2.3], [-17, 4.4, 0.8]],
  ].filter(Boolean);
  const under = grid(g.w, g.h); poly(under, hd([[-6, 2, 0], [-26, 5, 0], [-20, 14, 0], [-13, 22, 0], [-11, 30, 0], [0, 38, 0], [9, 33, 0], [13, 26, 0], [13, 6, 0]]).map((p) => p.slice(0, 2)), R[1]); merge(g, under);
  cheek.forEach((P, i) => hair(hd(P), { base: i < 5 ? 0.46 : 0.4 }));
  // 물고 있는 테 — 얼굴 폭만큼 다시 앞으로
  if (mini) jaw2(g, hx - 8, hy + 16, K); else jaw(g, hx - 11, hy + 22, K);
  merge(g, BAR, 0, 0, (x, y) => (x <= hx ? x > hx - 29 * Q && y > yt - 3 + Math.max(0, hx - 25 * Q - x) && y < RY + 10 : y > RY - 5 && y < RY + 10));
  if (mini) headUp2(g, hx - 8, hy, K); else headUp(g, hx - 11, hy, K);
  // 꼬리 앞쪽 — 테 위를 넘는 두 자락
  const cross = (y0, y1) => tube1(TS.filter((p) => p[1] > Y1 - y0 && p[1] < Y1 - y1)); cross(69.6, 54.6); cross(45.6, 30.6); cross(24, 9);
  const tx = X0 + 1, ty = Y1 - 11, tuft = [
    [[0, 0, 2.6], [-2, 7, 3], [4, 12.4, 2.5], [13, 13.4, 1.7], [20, 11.6, 0.7]],
    [[1, 0, 2.8], [2, 7, 3.4], [10, 11.4, 3.2], [22, 10, 2.4], [31, 12.6, 1.6], [38, 10.4, 0.7]],
    ph ? [[1, 0, 2.4], [4, 5.6, 2.6], [13, 7.8, 2.4], [21, 6.6, 1.7], [27, 8.2, 0.7]] : [[1, -1, 2.6], [5, 4, 3], [13, 6.4, 2.8], [21, 5.4, 1.8], [27, 7.4, 0.7]],
  ]; tuft.forEach((P, i) => hair(at(P, tx, ty), { base: 0.42 + i * 0.06 }));
  collar(g, X0 + (ph ? 0 : 1), Y1 - 15, "v", 4, K);
  return g;
}
