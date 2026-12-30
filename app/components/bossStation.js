// 📌 12/30 항해 엔딩 — 달과 초승 정거장 3D(운영자 "달은 2D인데 제트기들 들어가는 모션도 어색하고" · "빛 디테일도 부족")
//   항해 첫 정박지 그림의 구조 그대로: 달을 앞에서 감싼 초승 모양 몸통 · 왼쪽 끝 태양판 · 주황빛 격납고 · 유리 돔 · 접시 · 오른쪽 끝 안테나
//   세계 좌표로 구운 모형 하나(달 = 원점, 반지름 MOON_R) + 자기 셰이더. 빛: 해 · 달 그림자 · 정거장이 달에 드리운 그늘 · 격납고 불빛 · 배 엔진 빛
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a) => { const n = Math.hypot(...a) || 1; return a.map((v) => v / n); };
export const MOON_R = 300, RING_R = 356, ARC = 1.95, MID = 0.76; // 초승은 가운데(MID)에서 양쪽으로 ARC
export const N0 = norm([-0.24, 0.92, -0.32]), F0 = norm(sub([0, 0, -1], mul(N0, -N0[2]))), R0 = cross(F0, N0);
// 초승 몸통 위 한 점(각 a · 반지름 r · 높이 h) → 세계
export const at = (a, r = RING_R, h = 0) => add(add(mul(F0, Math.cos(a) * r), mul(R0, Math.sin(a) * r)), mul(N0, h));
const frame = (a) => [norm(add(mul(F0, Math.cos(a)), mul(R0, Math.sin(a)))), norm(add(mul(F0, -Math.sin(a)), mul(R0, Math.cos(a)))), N0]; // 바깥 · 옆 · 위
export const HANGAR_A = -0.3, HANGAR_R = RING_R + 48;
const SOLX = norm(add(frame(MID - ARC)[0], mul(frame(MID - ARC)[1], -0.55))), SOLY = norm(cross(N0, SOLX));
export const HANGAR = at(HANGAR_A, HANGAR_R), HANGAR_OUT = frame(HANGAR_A)[0], HANGAR_SIDE = frame(HANGAR_A)[1];
const M = { hull: 0, dark: 1, win: 2, solar: 3, bay: 4, strip: 5, red: 6, dome: 7, hazard: 8, guide: 9, moon: 10, steel: 11, core: 12, cyan: 13, pad: 14, band: 15 };

export function stationMesh() {
  const P = [], N = [], I = []; let id = 60; // I = 재질 · 조각 번호 · 켜지는 자리(왼쪽 끝 0 ~ 오른쪽 끝 1)
  const face = (pts, cen, mat, u, smooth) => {
    let n = norm(cross(sub(pts[1], pts[0]), sub(pts[pts.length - 1], pts[0]))); const fc = mul(pts.reduce(add), 1 / pts.length); if (dot(n, sub(fc, cen)) < 0) n = mul(n, -1);
    for (let i = 1; i < pts.length - 1; i++) for (const q of [0, i, i + 1]) { P.push(...pts[q]); N.push(...(smooth ? smooth[q] : n)); I.push(mat, id, u); }
  };
  // 상자 — 가운데 · 축 셋 · 반 길이 셋
  const box = (c, [X, Y, Z], [x, y, z], mat, u = 0.5) => { const v = (i, j, k) => add(c, add(mul(X, i * x), add(mul(Y, j * y), mul(Z, k * z)))); id++;
    for (const s of [1, -1]) { face([v(s, -1, -1), v(s, 1, -1), v(s, 1, 1), v(s, -1, 1)], c, mat, u); face([v(-1, s, -1), v(1, s, -1), v(1, s, 1), v(-1, s, 1)], c, mat, u); face([v(-1, -1, s), v(1, -1, s), v(1, 1, s), v(-1, 1, s)], c, mat, u); } };
  const ax = (d) => { const u = norm(d), h = Math.abs(dot(u, N0)) < 0.9 ? N0 : F0, a = norm(cross(u, h)); return [u, a, cross(u, a)]; };
  const tube = (A, B, r0, r1, n, mat, u = 0.5, cap = true) => { const d = sub(B, A), [, a, b] = ax(d), c = mul(add(A, B), 0.5); id++; const ring = (o, r) => Array.from({ length: n }, (_, k) => { const t = (k / n) * Math.PI * 2; return add(o, add(mul(a, Math.cos(t) * r), mul(b, Math.sin(t) * r))); }), p = ring(A, r0), q = ring(B, r1);
    for (let k = 0; k < n; k++) { const j = (k + 1) % n; face([p[k], p[j], q[j], q[k]], c, mat, u); } if (cap) { id++; if (r0 > 0.01) face(p, c, mat, u); if (r1 > 0.01) face(q, c, mat, u); } };
  const U = (a) => (a - MID + ARC) / (2 * ARC), W = (a) => 13 - 3.5 * Math.pow(Math.abs(a - MID) / ARC, 3);
  // 매끈한 회전 몸(축 위 [자리, 반지름] 여럿) — 캡슐 · 접시 · 축받이
  const turn = (o, d, prof, n, mat, u = 0.5, sq = 1) => { const [X, A, B] = ax(d); id++; const pt = (i, k) => { const t = (k / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), [x, r] = prof[i], a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], sl = -(b[1] - a[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1), co = Math.sqrt(Math.max(0, 1 - sl * sl)); return [add(o, add(mul(X, x), add(mul(A, c * r), mul(B, s * r * sq)))), norm(add(mul(X, sl), add(mul(A, c * co), mul(B, s * co))))]; };
    for (let i = 0; i < prof.length - 1; i++) for (let k = 0; k < n; k++) { const q = [pt(i, k), pt(i, k + 1), pt(i + 1, k + 1), pt(i + 1, k)], g = prof[i][1] < 0.01 ? q.slice(1) : prof[i + 1][1] < 0.01 ? q.slice(0, 3) : q; face(g.map((z) => z[0]), add(o, mul(X, (prof[i][0] + prof[i + 1][0]) / 2)), mat, u, g.map((z) => z[1])); } };
  // 몸통 — 둥근 관(면이 안 보이게 고르게 칠함) · 토막 이음 홈 · 바깥 허리를 따라 패인 짙은 창 띠
  const inBay = (a) => Math.abs(a - HANGAR_A) < 0.155, SEGN = 30, NS = 6, RN = 20, ring = (a, k, r) => { const t = (k / RN) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), f = frame(a); return [at(a, RING_R + c * r, s * r), norm(add(mul(f[0], c), mul(N0, s)))]; };
  for (let i = 0; i < SEGN; i++) {
    const a0 = MID - ARC + (i / SEGN) * 2 * ARC, a1 = a0 + (2 * ARC) / SEGN, am = (a0 + a1) / 2, u = U(am); id++; const my = id;
    for (let q = 0; q < NS; q++) { const b0 = a0 + ((a1 - a0) * q) / NS, b1 = b0 + (a1 - a0) / NS; if (inBay((b0 + b1) / 2)) continue; const g0 = q === 0 ? 0.0028 : 0, g1 = q === NS - 1 ? 0.0028 : 0;
      id = my; for (let k = 0; k < RN; k++) { if (k === 0 || k === RN - 1) continue; const p = [ring(b0 + g0, k, W(b0)), ring(b0 + g0, k + 1, W(b0)), ring(b1 - g1, k + 1, W(b1)), ring(b1 - g1, k, W(b1))]; face(p.map((z) => z[0]), at(am), M.hull, u, p.map((z) => z[1])); }
      id = my + 1000; for (const k of [-1, 0]) { const r0 = W(b0) - 1.3, r1 = W(b1) - 1.3, p = [ring(b0, k, r0), ring(b0, k + 1, r0), ring(b1, k + 1, r1), ring(b1, k, r1)]; face(p.map((z) => z[0]), at(am), M.band, u, p.map((z) => z[1])); }
      id = my; }
    if (!inBay(a1)) { const p = (k) => ring(a1 - 0.003, k, W(a1) - 1.5), q = (k) => ring(a1 + 0.003, k, W(a1) - 1.5); id += 2000; for (let k = 0; k < RN; k++) { const z = [p(k), p(k + 1), q(k + 1), q(k)]; face(z.map((v) => v[0]), at(a1), M.dark, u, z.map((v) => v[1])); } id = my; }
    // 창 — 띠 안에 둘씩 모여 드문드문
    for (let k = 0; k < 7; k++) { const h = Math.sin(i * 12.98 + Math.floor(k / 2) * 7.23) * 43758.5, a = a0 + ((k + 0.9) / 7.8) * (a1 - a0); if (h - Math.floor(h) < 0.42 || inBay(a)) continue; id = 3000 + i * 8 + k; box(at(a, RING_R + W(a) - 1.2, 0), frame(a), [0.35, 1.9, 1.25], M.win, U(a)); }
    id = my;
    if (!inBay(am) && i % 3 === 0) { id = 4000 + i; box(at(a0 + 0.012, RING_R + 1, W(am) + 0.1), frame(a0 + 0.012), [2.4, 0.7, 0.5], M.cyan, u); }
    if (!inBay(am) && i % 3 === 1) { id = 4100 + i * 3; box(at(am, RING_R - 2, W(am) + 0.7), frame(am), [4, 7, 1], M.steel, u); box(at(am, RING_R - 2, W(am) + 2), frame(am), [2.4, 4.6, 0.6], M.dark, u); }
    id = my;
  }
  id = 700;
  // 달에 닿은 버팀 트러스 — 두 줄 뼈대 + 지그재그
  for (const a of [-0.86, 0.2, 1.42, 2.1]) for (const h of [-6, 6]) { const A = at(a - 0.03, RING_R - 9, h), B = at(a + 0.03, RING_R - 9, h), C = at(a - 0.03, MOON_R - 5, h), D = at(a + 0.03, MOON_R - 5, h); tube(A, C, 1, 1, 6, M.steel, U(a)); tube(B, D, 1, 1, 6, M.steel, U(a)); for (let k = 0; k < 4; k++) { const p = (x, y) => add(mul(x, 1 - y), mul(y === undefined ? x : (x === A ? C : D), y)); tube(k % 2 ? p(A, k / 4) : p(B, k / 4), k % 2 ? p(B, (k + 1) / 4) : p(A, (k + 1) / 4), 0.6, 0.6, 5, M.dark, U(a)); } }
  // 격납고 — 두꺼운 흰 장갑 틀(모서리 깎음) · 세 단으로 좁아지는 깊은 굴 · 맨 안쪽 빛의 막. 배들은 막을 지나 안으로 사라짐
  { const f = frame(HANGAR_A), u = U(HANGAR_A), P3 = (x, y, z) => add(HANGAR, add(mul(f[0], x), add(mul(f[1], y), mul(f[2], z))));
    const oct = (x, w, h, c) => [[w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c], [-w + c, -h], [w - c, -h], [w, -h + c]].map(([y, z]) => P3(x, y, z));
    const skin = (A, B, cen, mat, uu = u, sep = true) => { for (let k = 0; k < 8; k++) { const j = (k + 1) % 8; if (sep) id++; face([A[k], A[j], B[j], B[k]], cen, mat, uu); } };
    const inn = (A, B, mat, x) => { for (let k = 0; k < 8; k++) { const j = (k + 1) % 8; id++; const m = mul([A[k], A[j], B[j], B[k]].reduce(add), 0.25), away = add(m, sub(m, P3(x, 0, 0))); face([A[k], A[j], B[j], B[k]], away, mat, u); } };
    // 겉 — 뒤에서 앞으로 두 단 · 앞 모서리 깎음
    const o = [oct(-94, 50, 26, 9), oct(-84, 58, 33, 11), oct(-40, 58, 33, 11), oct(-37, 64, 37, 12), oct(-5, 64, 37, 12), oct(0, 60, 33, 11)]; for (let i = 0; i < 5; i++) skin(o[i], o[i + 1], P3(-45, 0, 0), i === 1 ? M.steel : M.hull); id++; face(o[0], P3(-45, 0, 0), M.dark, u);
    // 앞면 틀 — 넓은 테두리에서 안쪽 입구로 비스듬히
    const m0 = oct(0, 60, 33, 11), m1 = oct(0, 46, 23.5, 7), m2 = oct(-7, 42, 20.5, 6); id++; for (let k = 0; k < 8; k++) { const j = (k + 1) % 8; face([m0[k], m0[j], m1[j], m1[k]], P3(-20, 0, 0), M.hull, u); } inn(m1, m2, M.steel, -4);
    // 굴 — 한 단씩 좁아지고 단마다 등 띠
    let prev = m2; [[-26, 42, 20.5], [-28, 38.5, 18.2], [-48, 38.5, 18.2], [-50, 35, 16], [-74, 35, 16]].forEach(([x, w, h], i) => { const n = oct(x, w, h, 6); inn(prev, n, i % 2 ? M.dark : M.bay, x); prev = n; }); id++; face(prev, P3(-120, 0, 0), M.core, u);
    for (const [x, w, h] of [[-27, 39.6, 19], [-49, 36, 16.8]]) for (const s of [1, -1]) { box(P3(x + 1.3, 0, s * h), f, [0.5, w - 9, 0.5], M.strip, u); box(P3(x + 1.3, s * w, 0), f, [0.5, 0.5, h - 8], M.strip, u); }
    // 굴 안 갈비 · 바닥 유도등 · 배관
    for (const x of [-12, -17, -22, -33, -38, -43, -55, -61, -67]) { const w = x > -27 ? 42 : x > -49 ? 38.5 : 35, h = x > -27 ? 20.5 : x > -49 ? 18.2 : 16; for (const s of [1, -1]) box(P3(x, s * (w - 0.6), 0), f, [0.8, 0.7, h - 7], M.pad, u); box(P3(x, 0, h - 0.5), f, [0.8, w - 7, 0.6], M.pad, u); }
    for (let k = 0; k < 11; k++) { const x = -5 - k * 6.2, h = x > -27 ? 20.5 : x > -49 ? 18.2 : 16; for (const s of [1, -1]) box(P3(x, s * 14, -h + 0.5), f, [1.5, 0.55, 0.45], M.guide, 1 - k / 11); }
    for (const s of [1, -1]) { tube(P3(-8, s * 37, 15.5), P3(-26, s * 37, 15.5), 1.2, 1.2, 8, M.dark, u); tube(P3(-8, s * 39.4, 11.5), P3(-26, s * 39.4, 11.5), 0.8, 0.8, 8, M.steel, u); }
    // 처마 — 노랑 검정 줄은 여기 한 줄만 · 작은 흰 등 한 줄
    const hz = [P3(0.3, -44, 25.2), P3(0.3, 44, 25.2), P3(0.3, 44, 31.2), P3(0.3, -44, 31.2)]; id++; face(hz, P3(-20, 0, 0), M.hazard, u); for (let k = 0; k < 9; k++) box(P3(-1.6, -32 + k * 8, 22.6), f, [0.5, 1.3, 0.45], M.strip, u);
    // 틀 앞면 부품 — 볼트 · 옆 기둥 통풍구 · 견인 팔 · 문턱
    for (const y of [-53, 53]) { for (const z of [-18, 18]) turn(P3(0, y, z), f[0], [[0, 2.1], [0.9, 2.1], [1.2, 1.5], [1.2, 0]], 10, M.steel, u); for (let k = 0; k < 6; k++) box(P3(0.2, y, -9 + k * 3.6), f, [0.5, 4.4, 0.8], M.dark, u); box(P3(0.4, y, 13), f, [0.5, 1, 1], M.cyan, u); }
    box(P3(2.4, 0, -26), f, [2.8, 41, 1.4], M.steel, u); for (let k = 0; k < 8; k++) box(P3(5.3, -36.7 + k * 10.5, -26), f, [0.3, 2, 0.6], M.guide, 1);
    // 지붕 · 옆 · 바닥 — 겹친 장갑판 · 냉각판 · 관제실
    for (const [y, w] of [[-34, 13], [-4, 14], [30, 16]]) { box(P3(-21, y, 38), f, [12, w, 1.1], M.hull, u); box(P3(-62, y, 34), f, [15, w, 1.1], M.steel, u); } for (let k = 0; k < 7; k++) box(P3(-52 - k * 4.2, 30, 36.4), f, [0.7, 11, 1.8], M.dark, u);
    for (const s of [1, -1]) { box(P3(-21, s * 64.8, 0), f, [11, 1, 17], M.hull, u); box(P3(-21, s * 66, 7), f, [7, 0.8, 4], M.dark, u); for (let k = 0; k < 3; k++) box(P3(-26 + k * 5, s * 66.6, 7), f, [1.5, 0.5, 2], M.win, u); box(P3(-62, s * 58.6, 0), f, [14, 1, 12], M.steel, u); tube(P3(-80, s * 60, -18), P3(-8, s * 65, -24), 2, 2, 10, M.steel, u); box(P3(-21, s * 30, -38), f, [12, 18, 1.1], M.hull, u); }
    { const c = [-30, -22]; box(P3(c[0], c[1], 42), f, [11, 15, 4], M.hull, u); box(P3(c[0] - 1, c[1], 47.6), f, [9, 13, 2], M.band, u); for (let k = 0; k < 6; k++) box(P3(c[0] + 8.2, c[1] - 10.5 + k * 4.2, 47.6), f, [0.4, 1.6, 1.3], M.win, u); box(P3(c[0] - 1, c[1], 50.7), f, [11.5, 15, 1.2], M.hull, u); turn(P3(c[0] - 4, c[1] + 6, 52), N0, [[0, 2.4], [3, 2.2], [3.6, 1], [15, 0.4], [16, 0.01]], 10, M.steel, u); box(P3(c[0] - 4, c[1] + 6, 68.4), f, [0.8, 0.8, 0.8], M.red, u); box(P3(-6, 58, 38.5), f, [1, 1, 1], M.red, u); box(P3(-6, -58, 38.5), f, [1, 1, 1], M.red, u); }
  }
  // 지휘실 — 흰 캡슐 · 유리 돔 · 큰 창 넷 · 시안 줄
  { const a = 0.62, f = frame(a), u = U(a), o = at(a, RING_R + 3, 1); turn(o, f[1], [[-54, 12], [-53, 17], [-48, 19.5], [-45, 19.5]], 28, M.steel, u); turn(o, f[1], [[-45, 18], [-43, 18]], 28, M.dark, u); turn(o, f[1], [[-43, 20.5], [-38, 23], [-20, 24.5], [12, 24.5], [30, 23], [40, 19.5]], 32, M.hull, u); turn(o, f[1], [[40, 18.4], [42, 18.4]], 28, M.dark, u); turn(o, f[1], [[42, 19.5], [48, 17.5], [53, 12.5]], 28, M.steel, u);
    const q = (y, t, r) => add(o, add(mul(f[1], y), add(mul(f[0], Math.cos(t) * r), mul(N0, Math.sin(t) * r)))), fr = (t) => [norm(add(mul(f[0], Math.cos(t)), mul(N0, Math.sin(t)))), f[1], norm(add(mul(f[0], -Math.sin(t)), mul(N0, Math.cos(t))))];
    [-24, -11, 2, 15].forEach((y, i) => { box(q(y, 0.24, 24.3), fr(0.24), [0.6, 4.6, 4.2], M.dark, u); box(q(y, 0.24, 25), fr(0.24), [0.4, 3.5, 3.1], i === 2 ? M.band : M.win, u); }); for (let k = 0; k < 14; k++) box(q(-36 + k * 5, -0.42, 24.2 - Math.abs(k - 5.6) * 0.16), fr(-0.42), [0.5, 2.55, 0.55], M.cyan, u);
    for (const y of [-33, 24]) for (let k = -3; k < 6; k++) box(q(y, k * 0.3, y < 0 ? 23.4 : 23.5), fr(k * 0.3), [0.25, 0.4, 3.6], M.dark, u); turn(q(-10, Math.PI / 2, 23), N0, [[0, 13], [2, 13], [2.6, 12]], 24, M.steel, u); turn(q(-10, Math.PI / 2, 25), N0, [[0, 11.4], [3, 10.8], [6, 8.8], [8.4, 5], [9.4, 0.01]], 24, M.dome, u); tube(q(26, 1.4, 22), q(26, 1.45, 44), 0.7, 0.3, 6, M.steel, u); box(q(26, 1.45, 45), f, [0.8, 0.8, 0.8], M.cyan, u); }
  // 왼쪽 끝 — 둥근 축받이 · 위아래 태양판
  { const a = MID - ARC, f = frame(a), e = at(a - 0.03), u = 0; turn(e, f[1], [[-19, 0.01], [-18, 9], [-13, 15.5], [2, 17], [9, 15], [11, 12]], 24, M.hull, u); for (const h of [-5, 5]) box(add(add(e, mul(f[0], 16.4)), add(mul(f[1], -4), mul(N0, h))), f, [0.6, 5, 0.8], M.dark, u); box(add(add(e, mul(f[0], 16.9)), mul(f[1], -4)), f, [0.5, 6, 0.8], M.cyan, u);
    const X = norm(add(mul(f[0], 1), mul(f[1], -0.55))), Y = norm(cross(N0, X)); for (const s of [1, -1]) { const c = add(e, mul(N0, s * 48)); turn(add(e, mul(N0, s * 15)), mul(N0, s), [[0, 5], [2, 5], [3, 2.4], [8, 2.4], [9, 9], [11, 9]], 14, M.steel, u); box(c, [X, Y, N0], [0.8, 24, 23], M.solar, u); for (const q of [1, -1]) { box(add(c, mul(Y, q * 24.8)), [X, Y, N0], [1.4, 1, 24.6], M.hull, u); box(add(c, mul(N0, q * 23.8)), [X, Y, N0], [1.4, 25.6, 1], M.hull, u); } box(add(c, mul(X, 1)), [X, Y, N0], [0.5, 24, 0.7], M.steel, u); } }
  // 접시 — 속이 비고 살이 있는 큰 접시 · 받침 상자
  { const a = 1.2, f = frame(a), b = at(a, RING_R + 4, 11), t = add(b, mul(N0, 27)), d = norm(add(add(mul(f[0], 0.55), mul(N0, 0.62)), mul(f[1], -0.45))), u = U(a); box(add(b, mul(N0, 5)), f, [8, 9, 6], M.steel, u); box(add(add(b, mul(N0, 6)), mul(f[0], 8.3)), f, [0.4, 5, 2], M.dark, u); turn(add(b, mul(N0, 10)), N0, [[0, 3.4], [2, 2.4], [18, 2], [20, 3]], 12, M.steel, u);
    turn(t, d, [[-3, 0.01], [-2.4, 5], [1, 15], [6, 23], [9, 26]], 30, M.hull, u); turn(add(t, mul(d, 0.8)), d, [[8.4, 25.6], [5.6, 22], [0.8, 14], [-1.4, 5], [-1.8, 0.01]], 30, M.pad, u); turn(add(t, mul(d, 8.6)), d, [[-0.6, 26.4], [0.8, 26.4], [0.8, 25]], 30, M.steel, u); const [, p, q] = ax(d); for (let k = 0; k < 3; k++) { const w = (k / 3) * Math.PI * 2; tube(add(add(t, mul(d, 8)), add(mul(p, Math.cos(w) * 24), mul(q, Math.sin(w) * 24))), add(t, mul(d, 30)), 0.5, 0.5, 5, M.dark, u); } turn(add(t, mul(d, 28)), d, [[0, 1.4], [3, 1.8], [4.4, 0.01]], 8, M.steel, u); box(add(t, mul(d, 33)), f, [0.8, 0.8, 0.8], M.red, u); }
  // 안테나 — 뒤로 돌아간 자리의 십자 등
  { const a = 1.95, f = frame(a), b = at(a, RING_R, 11), u = U(a); turn(b, N0, [[0, 4], [2, 4], [3, 1.6], [34, 1.1], [58, 0.5]], 10, M.steel, u); box(add(b, mul(N0, 34)), f, [0.6, 9, 0.6], M.steel, u); box(add(b, mul(N0, 60)), f, [0.8, 0.8, 9], M.cyan, 0.9); box(add(b, mul(N0, 60)), f, [0.8, 8, 0.8], M.cyan, 0.9); }
  // 달 — 매끈한 공
  id = 50; const SU = 96, SV = 60, sp = (i, j) => { const t = (i / SU) * Math.PI * 2, v = (j / SV) * Math.PI; return [Math.cos(t) * Math.sin(v), Math.cos(v), Math.sin(t) * Math.sin(v)]; };
  for (let j = 0; j < SV; j++) for (let i = 0; i < SU; i++) for (const tr of [[[i, j], [i + 1, j], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i, j + 1]]]) for (const [x, y] of tr) { const n = sp(x, y); P.push(...mul(n, MOON_R)); N.push(...n); I.push(M.moon, id, 0); }
  return { pos: new Float32Array(P), nrm: new Float32Array(N), inf: new Float32Array(I), count: P.length / 3 };
}

export const VS_STA = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aInf;
uniform vec3 uC, uRt, uUp, uF; uniform vec2 uFxy, uZab;
out vec3 vW; out vec3 vN; flat out vec3 vI;
void main(){ vW = aPos; vN = aNrm; vI = aInf; vec3 d = aPos - uC; float z = dot(d, uF); gl_Position = vec4(dot(d, uRt) * uFxy.x, dot(d, uUp) * uFxy.y, z * uZab.x + uZab.y, z); }`;

const v3 = (a) => `vec3(${a.map((v) => v.toFixed(5)).join(", ")})`;
export const FS_STA = `#version 300 es
precision highp float;
in vec3 vW; in vec3 vN; flat in vec3 vI;
uniform vec3 uC, uS; uniform float uLit, uTime, uDay; uniform vec4 uBt[7];
layout(location=0) out vec4 oC; layout(location=1) out vec4 oN; layout(location=2) out vec4 oI;
const vec3 SY = ${v3(SOLY)}, NR = ${v3(N0)}, FR = ${v3(F0)}, RR = ${v3(R0)}, HG = ${v3(HANGAR)}, HO = ${v3(HANGAR_OUT)}, HS = ${v3(HANGAR_SIDE)};
const float MID = ${MID.toFixed(3)}, MR = ${MOON_R.toFixed(1)}, RG = ${RING_R.toFixed(1)}, ARC = ${ARC.toFixed(3)};
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p), u = f*f*(3.-2.*f); float r = 0.; for (int k = 0; k < 8; k++) { vec3 o = vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1)); r += h3(i + o) * (o.x > .5 ? u.x : 1.-u.x) * (o.y > .5 ? u.y : 1.-u.y) * (o.z > .5 ? u.z : 1.-u.z); } return r; }
// 구덩이 — 칸마다 하나, 바닥은 낮고 테는 솟음. 돌려주는 값 = 법선 기울기 · w 는 바닥 어둡기
vec4 crater(vec3 n, float s, float seed, float keep){ vec3 p = n * s, i = floor(p); vec4 o = vec4(0.);
  for (int k = 0; k < 27; k++) { vec3 c = i + vec3(float(k % 3), float((k / 3) % 3), float(k / 9)) - 1.; if (h3(c + seed) > keep) continue;
    vec3 q = c + .5 + (vec3(h3(c + 17. + seed), h3(c + 43. + seed), h3(c + 71. + seed)) - .5) * .4; float ql = length(q); if (abs(ql - s) > .45) continue; q /= ql; float R = (.2 + .22 * h3(c + 9. + seed)) / s; vec3 d = n - q; float x = length(d) / R; if (x > 1.45) continue;
    float g = x < .62 ? .12 : x < 1. ? smoothstep(.62, .82, x) * 1.25 : -(1. - smoothstep(1., 1.45, x)) * .75; o.xyz -= normalize(d + 1e-5) * g; o.w = max(o.w, 1. - smoothstep(.7, .95, x)); }
  return o; }
// 해가 보이나 — 달에 가림(반지름 살짝 무르게)
float moonSh(vec3 p){ float b = dot(p, uS); if (b > 0.) return 1.; float d = length(p - uS * b); return smoothstep(MR - 5., MR + 7., d); }
// 정거장이 달 위에 드리운 그늘 — 해 쪽으로 가다 고리 판과 만나는 자리
float ringSh(vec3 p){ float dn = dot(uS, NR); if (abs(dn) < .02) return 1.; float t = -dot(p, NR) / dn; if (t < 0.) return 1.; vec3 q = p + uS * t; float r = length(q), a = atan(dot(q, RR), dot(q, FR)) - MID, w = 13.;
  float body = (1. - smoothstep(w - 4., w + 9., abs(r - RG))) * (1. - smoothstep(ARC, ARC + .02, abs(a)));
  vec2 h = vec2(dot(q - HG, HO), dot(q - HG, HS)); float box = (1. - smoothstep(0., 5., h.x)) * smoothstep(-92., -86., h.x) * (1. - smoothstep(60., 66., abs(h.y)));
  return 1. - .6 * max(body, box * .7) * exp(-t / 260.); }
vec3 warm(vec3 p, vec3 n, float on){ vec3 q = HG + HO * 26., d = q - p; float l = length(d); return vec3(1., .56, .2) * on * max(0., dot(n, d / l) * .8 + .2) * 2600. / (l * l + 1500.); }
void main(){
  int m = int(vI.x + .5); vec3 n = normalize(vN), V = normalize(uC - vW); float a = .6; vec3 c, no = n;
  float on = smoothstep(-.012, .012, uLit - vI.z) * step(.001, uLit), hon = smoothstep(.36, .44, uLit); // 왼쪽부터 켜짐 · 격납고
  vec3 bl = vec3(0.); for (int i = 0; i < 7; i++) { vec3 d = uBt[i].xyz - vW; float l2 = dot(d, d); bl += vec3(.3, .62, 1.) * uBt[i].w * max(0., dot(n, d) / sqrt(l2 + 1.) * .75 + .25) * 420. / (l2 + 240.); }
  if (m == 10) {
    vec4 k1 = crater(n, 2.6, 3., .5), k2 = crater(n, 6.2, 11., .4), k3 = crater(n, 15., 29., .3); float px = length(fwidth(n));
    float f3 = 1. - smoothstep(.006, .016, px); vec3 b = k1.xyz * .55 + k2.xyz * .42 + k3.xyz * .24 * f3; b -= dot(b, n) * n; vec3 nb = normalize(n + b);
    float sh = moonSh(vW * 1.002) , mu = dot(n, uS), li = max(0., dot(nb, uS)) * smoothstep(-.04, .14, mu) * ringSh(vW);
    float mare = smoothstep(.5, .62, vn(n * 2.1 + 4.) * .7 + vn(n * 5.3) * .3), gr = vn(n * 34.) * .5 + vn(n * 90.) * .5;
    vec3 al = mix(vec3(.8, .79, .86), vec3(.5, .49, .61), mare * .8); al *= .9 + .2 * (gr - .5) * 2. * .5; al *= 1. - .2 * max(k1.w, k2.w);
    c = al * (vec3(1.12, 1.05, .97) * li * uDay + vec3(.05, .052, .1) + vec3(.05, .05, .11) * max(0., dot(nb, V)) * .6);
    c += al * warm(vW, nb, hon) * .8 + al * bl * .6;
    c += vec3(.55, .6, 1.) * pow(1. - max(0., dot(n, V)), 5.) * (.1 + .5 * smoothstep(-.2, .5, mu) * uDay);
    { float bk = pow(max(0., dot(-V, uS)), 6.), sd = dot(n, normalize(uS + V * dot(-V, uS) + 1e-4)), e1 = 1. - max(0., dot(n, V)); c += vec3(1., .66, .38) * uDay * bk * smoothstep(-.1, .85, sd) * (pow(e1, 3.) * .9 + smoothstep(.72, .98, e1) * 1.1); } // 해가 달 뒤에 있을 때 — 가장자리만 타는 초승 빛
    no = n; oC = vec4(c, 1.); oN = vec4(no * .5 + .5, a); oI = vec4(50. / 255., 0., 0., 1.); return;
  }
  float sun = max(0., dot(n, uS)) * moonSh(vW), sky = .5 + .5 * n.y; vec3 H = normalize(uS + V); float sp = pow(max(0., dot(n, H)), 60.) * moonSh(vW);
  vec3 al = m == 0 ? vec3(.86, .85, .93) : m == 1 || m == 15 ? vec3(.15, .15, .24) : m == 11 ? vec3(.46, .49, .63) : m == 4 ? vec3(.5, .5, .58) : vec3(.6);
  vec3 q = vec3(dot(vW, FR), dot(vW, RR), dot(vW, NR)); float an = atan(q.y, q.x), rr = length(q.xy);
  if (m == 0 || m == 11) { float pl = h3(vec3(vI.y, 3., 1.)), fw = max(fwidth(q.z) + fwidth(an) * rr, .02); al *= .93 + .1 * pl; // 판 이음선 — 드문드문 세로 한 줄(벽돌처럼 보이지 않게)
    vec2 g = vec2(an * rr / 26., 0.); float e = abs(fract(g.x) - .5) * 26.; vec2 e2 = vec2(13. - e, 9.); al *= 1. - .2 * (1. - smoothstep(0., .16 + fw, min(e2.x, e2.y))) * (1. - smoothstep(.35, 1., fw)); al *= .93 + .1 * vn(vW * vec3(.1, .35, .1)); }
  if (m == 8) { float s = fract((dot(vW, HS) + dot(vW, NR)) * .072); al = s < .5 ? vec3(.9, .63, .2) : vec3(.13, .09, .24); }
  if (m == 3) { // 태양판 — 칸 금 · 비친 해
    vec3 e = vW - ${v3(at(MID - ARC - 0.03))}; vec2 g = vec2(dot(e, SY) + 24., dot(e, NR) - 25.) * vec2(6.4 / 12., 5.2 / 11.5); vec2 f = abs(fract(g / vec2(6.4, 5.2)) - .5); float gl = max(smoothstep(.44, .47, f.x), smoothstep(.44, .47, f.y)); al = mix(mix(vec3(.1, .2, .62), vec3(.16, .34, .86), h3(vec3(floor(g / vec2(6.4, 5.2)), 2.))), vec3(.62, .72, .95), gl * .7); sp = sp * 2. + pow(max(0., dot(n, H)), 14.) * .3 * moonSh(vW); }
  if (m == 3) sky += .9;
  c = al * (vec3(1.15, 1.07, .97) * sun * uDay + vec3(.085, .09, .17) * (.5 + .8 * sky) + vec3(.2, .2, .27) * max(0., dot(n, normalize(vW)) * -1.) * .5) + sp * vec3(1., .96, .88) * uDay * .7;
  if (m == 4 || m == 14) { // 굴 속 — 안쪽 빛의 막과 단마다 있는 등에서 번지는 주황 · 구석은 어둡게
    vec3 h = vec3(dot(vW - HG, HO), dot(vW - HG, HS), dot(vW - HG, NR)); if (h.x < 3. && h.x > -76. && abs(h.y) < 50. && abs(h.z) < 30.) {
    float dep = clamp(-h.x / 74., 0., 1.), w = h.x > -27. ? 42. : h.x > -49. ? 38.5 : 35., hh = h.x > -27. ? 20.5 : h.x > -49. ? 18.2 : 16.; vec3 LC = HG - HO * 73. - vW; float lc = length(LC);
    float k = (.25 + .75 * max(0., dot(n, LC / lc))) * 2600. / (lc * lc + 1500.); for (int i = 0; i < 2; i++) { float dx = h.x + (i == 0 ? 25.5 : 47.5); k += .5 * exp(-dx * dx / 60.); } float co = smoothstep(0., 9., hh - abs(h.z)) * .5 + smoothstep(0., 9., w - abs(h.y)) * .5; k *= .45 + .55 * co;
    vec3 am = mix(vec3(.68, .3, .1), vec3(1., .72, .34), clamp(k * .7, 0., 1.)); c = al * (m == 14 ? .55 : 1.) * am * k * hon * 1.35 + al * vec3(.03, .03, .055); float sm = min(abs(fract(h.y / 14.) - .5) * 14., abs(fract(h.x / 11.) - .5) * 11.); if (m == 4) c *= 1. - .4 * (1. - smoothstep(.1, .1 + max(.25, fwidth(h.y) + fwidth(h.x)), sm)); c += al * bl * .8; } }
  if (m != 4 && m != 14) c += al * warm(vW, n, hon) * .7;
  // 창 불빛이 둘레 장갑에 번짐
  if (m == 0) c += al * vec3(1., .7, .36) * on * .13 * (1. - smoothstep(.1, .55, abs(q.z) / 16.)) * step(RG, rr);
  c += al * bl; c += vec3(1., .74, .48) * uDay * pow(max(0., dot(-V, uS)), 5.) * pow(1. - max(0., dot(n, V)), 3.) * .7;
  if (m == 2) { float w0 = h3(vec3(vI.y, 7., 2.)), fl = smoothstep(0., 1., on); vec3 w = mix(vec3(.9, .54, .2), vec3(.98, .78, .52), w0 * w0); c = mix(vec3(.05, .05, .1) + sp * .4, w, fl); if (fl > .5) a = .4; }
  if (m == 5) { c = mix(vec3(.13, .11, .12), vec3(1., .74, .42), hon); if (hon > .5) a = .4; }
  if (m == 9) { float r = fract(vI.z + uTime * .9); c = mix(vec3(.08, .09, .12), mix(vec3(.1, .4, .5), vec3(.75, 1., 1.), pow(r, 5.)), hon); if (hon > .5 && r > .55) a = .4; }
  if (m == 6) { float b = step(.62, fract(uTime * .55 + h3(vec3(vI.y, 1., 5.)) * .6)); c = mix(vec3(.28, .05, .08), vec3(1., .3, .34), b); if (b > .5) a = .4; }
  if (m == 7) { float fr = pow(1. - max(0., dot(n, V)), 2.); c = mix(vec3(.05, .22, .3), vec3(.36, .92, .95), fr * .7 + on * .35) * (.35 + .4 * on + sun * .6 * uDay) + sp * 1.2 + vec3(.1, .5, .45) * on * .5; }
  if (m == 13) { c = mix(vec3(.04, .16, .2), vec3(.45, .97, 1.), on); if (on > .5) a = .4; }
  if (m == 12) { // 맨 안쪽 빛의 막 — 가운데 크림, 둘레 금 · 가로로 흐르는 결 · 배가 지나면 물결
    vec2 h = vec2(dot(vW - HG, HS) / 35., dot(vW - HG, NR) / 16.); float r = max(abs(h.x), abs(h.y)), rp = 0.; for (int i = 0; i < 7; i++) { vec3 d = uBt[i].xyz - (HG - HO * 74.); float gx = dot(d, HO); vec2 q2 = vec2(dot(vW - uBt[i].xyz, HS), dot(vW - uBt[i].xyz, NR)); float l = length(q2), tt = clamp(-gx / 40., 0., 1.); if (dot(d, d) < 3600. && gx < 14.) rp += (1. - tt) * exp(-pow((l - 8. - tt * 46.) / 3.5, 2.)); }
    float ln = .5 + .5 * sin(h.y * 26. - uTime * 3.); c = mix(vec3(1., .86, .64), vec3(.86, .43, .13), smoothstep(.2, 1., r + .05 * ln)); c = mix(c, vec3(1., .99, .95), min(1., rp)); c = mix(vec3(.07, .05, .07), c * .98, hon); if (hon > .5) a = .4; }
  oC = vec4(c, 1.); oN = vec4(no * .5 + .5, a); oI = vec4(mod(vI.y, 256.) / 255., floor(vI.y / 256.) / 255., 0., 1.);
}`;
