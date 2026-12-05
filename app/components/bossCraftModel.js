// 📌 내 기체(1인칭) — 날개 뿌리 쌍포 + 기수 · 11/19 운영자 "기체 총구부터 제발 다시 디자인하자" · "장전 모션도 구리고"
//   기함(flag5)과 같은 3D 칠 · 단면 잇기(칠각). 좌표: x 앞(총구 +) · y 왼쪽 · z 위 — 화면에선 boss3d 가 시점 공간에 놓는다
//   총: 몸통 덮개(칠각 단면, 앞으로 좁아짐) · 위 등뼈(검은 레일 + 시안 줄) · 에너지 탄창(장전 때 튀어 올라 빠지고 새로 꽂힘 = 묶음 10)
//       · 옆 배기 틈 · 아래 용골 · 총구 제동기(옆 틈 시안 빛) + 세 갈래 총구 · 날개 끝 등(왼쪽 분홍 · 오른쪽 초록 = 재질 17)
//   기수: 칠각 단면이 앞으로 뾰족 · 가운데 능선 시안 줄 · 조종석 앞 눈부심 막이(검은 판)
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const M = { steel: 0, plate: 1, dark: 2, nozzle: 3, glow: 5, nav: 17 };
// 묶음 — 0 몸 · 11 총구 빛(쏠 때 밝아짐) · 13 충전 빛(코일 · 탄창 띠 — 장전 때 뒤에서 앞으로 차오름) · 14 배기판(위 모서리 축으로 열림) · 15 배기 속(달아오름)
function builder() {
  const parts = [];
  let GRP = 0, PIV = [0, 0, 0];
  const add = (faces, mat) => { const all = faces.flat(), cen = [0, 1, 2].map((k) => all.reduce((s, p) => s + p[k], 0) / all.length); parts.push({ faces, cen, mat, grp: GRP, piv: PIV }); };
  const loft = (secs, mat, caps = true) => { const n = secs[0][1].length, faces = [], P = secs.map(([x, pts]) => pts.map(([y, z]) => [x, y, z])); for (let s = 0; s < P.length - 1; s++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([P[s][i], P[s][j], P[s + 1][j], P[s + 1][i]]); } if (caps) { faces.push(P[0]); faces.push(P[P.length - 1]); } add(faces, mat); };
  const slab = (poly, th, c, mat) => { const A = poly.map(([u, v]) => [u, c - th / 2, v]), B = poly.map(([u, v]) => [u, c + th / 2, v]); const faces = [A, B]; for (let i = 0; i < poly.length; i++) { const j = (i + 1) % poly.length; faces.push([A[i], A[j], B[j], B[i]]); } add(faces, mat); };
  const box = (x0, x1, y0, y1, z0, z1, mat) => loft([[x0, [[y0, z0], [y1, z0], [y1, z1], [y0, z1]]], [x1, [[y0, z0], [y1, z0], [y1, z1], [y0, z1]]]], mat);
  const hept = (w, top, bot, zc = 0, yc = 0) => [[yc + w, zc], [yc + w * 0.62, zc + top * 0.82], [yc, zc + top], [yc - w * 0.62, zc + top * 0.82], [yc - w, zc], [yc - w * 0.42, zc - bot], [yc + w * 0.42, zc - bot]];
  const oct = (r, yc, zc) => Array.from({ length: 8 }, (_, k) => { const an = (k / 8) * Math.PI * 2 + Math.PI / 8; return [yc + Math.cos(an) * r, zc + Math.sin(an) * r]; });
  const hslab = (poly, th, zc, mat) => { const A = poly.map(([u, v]) => [u, v, zc - th / 2]), B = poly.map(([u, v]) => [u, v, zc + th / 2]); const faces = [A, B]; for (let i = 0; i < poly.length; i++) { const j = (i + 1) % poly.length; faces.push([A[i], A[j], B[j], B[i]]); } add(faces, mat); };
  return { parts, add, loft, slab, hslab, box, hept, oct, set: (g, p) => { GRP = g; PIV = p; } };
}
function toMesh(parts) {
  const P = [], N = [], Mt = [], G = [], V = [], C = [], F = [];
  let fid = 0;
  for (const p of parts) for (const face of p.faces) {
    let n = [0, 0, 0]; for (let i = 0; i < face.length; i++) { const a = face[i], b = face[(i + 1) % face.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }
    const l = Math.hypot(n[0], n[1], n[2]); if (!(l > 1e-6)) continue; n = [n[0] / l, n[1] / l, n[2] / l];
    const fc = face.reduce((a, c) => [a[0] + c[0] / face.length, a[1] + c[1] / face.length, a[2] + c[2] / face.length], [0, 0, 0]);
    if (dot(n, sub(fc, p.cen)) < 0) n = [-n[0], -n[1], -n[2]];
    fid++;
    for (let t = 1; t < face.length - 1; t++) for (const q of [face[0], face[t], face[t + 1]]) { P.push(q[0], q[1], q[2]); N.push(n[0], n[1], n[2]); Mt.push(p.mat); G.push(p.grp); V.push(p.piv[0], p.piv[1], p.piv[2]); C.push(p.cen[0], p.cen[1], p.cen[2]); F.push(30000 + fid); }
  }
  return { pos: new Float32Array(P), nrm: new Float32Array(N), mat: new Float32Array(Mt), grp: new Float32Array(G), piv: new Float32Array(V), cen: new Float32Array(C), fid: new Float32Array(F), count: P.length / 3 };
}

// 총 한 자루 — 총구 끝 x = 0(총구 자리에 맞춰 놓기 쉽게), 뒤로 −56 까지
export const GUN_LEN = 56;
function gunParts() {
  const B = builder(), { box, loft, slab, hslab, hept, oct } = B;
  const X = (x) => x - 56; // 뒤 0 → 앞 56 을 총구 0 기준으로
  // 몸통 덮개 — 칠각 단면, 앞으로 좁아짐(가장 넓은 옆 모서리가 칼날)
  loft([[0, 3.6, 3.0, 2.8], [12, 3.4, 2.9, 2.6], [28, 2.9, 2.4, 2.1], [40, 2.4, 2.0, 1.7], [46, 2.1, 1.8, 1.5]].map(([x, w, t, b]) => [X(x), hept(w, t, b)]), M.plate);
  // 아래 용골(날개 뿌리로 내려감)
  slab([[X(2), -2.6], [X(30), -2.0], [X(22), -4.4], [X(4), -5.6]], 0.9, 0, M.steel);
  box(X(-8), X(10), -2.2, 2.2, -7.5, -4.6, M.dark); // 날개 뿌리 받침(화면 밖으로)
  loft([[X(18), oct(1.35, 0, -1.6)], [X(47), oct(1.15, 0, -1.4)]], M.dark);
  B.set(13, [0, 0, 0]); for (const x of [21, 26, 31, 36, 41]) loft([[X(x - 0.5), oct(1.5, 0, -1.55)], [X(x + 0.5), oct(1.45, 0, -1.5)]], M.glow); B.set(0, [0, 0, 0]);
  // 날개 뿌리 — 바깥 뒤로 뻗는 흰 날개(기체 삼각 날개) · 앞전 시안 줄 · 끝 등
  hslab([[X(-30), -3.0], [X(14), -2.5], [X(-6), -30], [X(-34), -30]], 1.0, -2.4, M.plate);
  hslab([[X(14), -2.5], [X(12.6), -2.5], [X(-7.4), -30], [X(-6), -30]], 0.3, -1.75, M.glow);
  box(X(-9), X(-5.5), -30.6, -29.2, -2.9, -1.9, M.nav);
  // 위 등뼈 — 검은 레일 + 시안 줄
  box(X(3), X(19.5), -0.7, 0.7, 2.75, 3.35, M.dark); box(X(34.5), X(42), -0.7, 0.7, 2.2, 2.75, M.dark);
  box(X(5), X(19), -0.2, 0.2, 3.35, 3.48, M.glow); box(X(35), X(41), -0.2, 0.2, 2.75, 2.88, M.glow);
  // 옆 배기판(양쪽 넷) — 위 모서리를 축으로 바깥으로 열림 · 그 밑 배기 속은 장전 때 주황으로 달아오름
  for (const s of [1, -1]) {
    B.set(15, [0, 0, 0]); box(X(32.6), X(45.4), s * 2.35 - 0.25, s * 2.35 + 0.25, -0.3, 1.0, M.glow); B.set(0, [0, 0, 0]);
    for (let i = 0; i < 4; i++) { const x0 = 32.8 + i * 3.15; B.set(14, [X(x0 + 1.4), s * 2.72, 1.05]); box(X(x0), X(x0 + 2.8), s * 2.72 - 0.15, s * 2.72 + 0.15, -0.35, 1.05, M.steel); B.set(0, [0, 0, 0]); }
  }
  // 탄창 받침 집게(앞뒤)
  box(X(20), X(21.4), -1.6, 1.6, 2.5, 4.4, M.dark); box(X(32.6), X(34), -1.6, 1.6, 2.2, 4.2, M.dark);
  // 총구 제동기 — 검은 칠각 + 옆 틈 빛 + 세 갈래 총구
  loft([[X(46), hept(2.15, 1.85, 1.55)], [X(53.5), hept(1.75, 1.5, 1.25)]], M.dark);
  for (const s of [1, -1]) box(X(47.5), X(51.5), s * 1.92 - 0.1, s * 1.92 + 0.1, -0.35, 0.45, M.glow);
  for (const [y, z] of [[0, 1.05], [1.05, -0.45], [-1.05, -0.45]]) loft([[X(53.5), oct(0.42, y, z)], [X(56), oct(0.14, y * 0.8, z * 0.8)]], M.steel);
  // 날개 끝 등(바깥쪽 뒤) — 왼쪽 분홍 · 오른쪽 초록(셰이더가 고름)
  box(X(1), X(3), -3.75, -3.35, 0.6, 1.4, M.nav);
  // 총구 속 빛(쏠 때 밝아짐 · 묶음 11)
  B.set(11, [0, 0, 0]); box(X(53.4), X(53.7), -0.5, 0.5, -0.3, 0.7, M.glow); B.set(0, [0, 0, 0]);
  // 에너지 탄창(위 · 박혀 있음) — 팔각 통 + 충전 띠 셋
  // 11/21 장전 다시 — 탄창 몸은 묶음 10 · 충전 띠는 묶음 16(둘 다 탄창 가운데를 축으로 같이 움직임 · boss3d uCell) · 양 끝 짙은 마개
  const MAGP = [X(27), 0, 3.5];
  B.set(10, MAGP); loft([[X(21.6), oct(1.15, 0, 3.5)], [X(32.4), oct(1.15, 0, 3.5)]], M.steel);
  for (const x of [21.3, 31.9]) loft([[X(x), oct(1.3, 0, 3.5)], [X(x + 0.8), oct(1.3, 0, 3.5)]], M.dark);
  B.set(16, MAGP); for (const x of [23.5, 27, 30.5]) loft([[X(x - 0.35), oct(1.22, 0, 3.5)], [X(x + 0.35), oct(1.22, 0, 3.5)]], M.glow); B.set(0, [0, 0, 0]);
  return B.parts;
}
// 기수 — 조종석 앞으로 길게, 가운데 능선 · 눈부심 막이
function noseParts() {
  const B = builder(), { loft, box, hept } = B;
  loft([[0, 64, 3.4, 4], [40, 38, 2.8, 3.0], [95, 14, 1.8, 2.0], [140, 0.6, 0.3, 0.3]].map(([x, w, t, b]) => [x, hept(w, t, b)]), M.plate);
  loft([[0, [[6, 3.0], [3.5, 3.5], [-3.5, 3.5], [-6, 3.0]]], [26, [[4.4, 2.75], [2.4, 3.15], [-2.4, 3.15], [-4.4, 2.75]]]], M.dark); // 눈부심 막이
  loft([[26, [[0.5, 3.16], [-0.5, 3.16], [-0.5, 2.9], [0.5, 2.9]]], [95, [[0.22, 1.86], [-0.22, 1.86], [-0.22, 1.7], [0.22, 1.7]]]], M.glow); // 능선 시안 줄
  return B.parts;
}
let cache = null;
export const craftMesh = () => cache || (cache = { gun: toMesh(gunParts()), nose: toMesh(noseParts()) });
