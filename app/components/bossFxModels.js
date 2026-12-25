// 📌 보스전 잡몹 · 수리 키트 · 기뢰 · 잔해 3D 모형(11/19 승인 「전부 기함과 같은 3D」 · 운영자 "힐팩과 잡몹 디자인 전부 대충")
//   기함과 같은 칠(boss3d P_FLAG · 재질 번호 = bossFlagModel FLAG_MAT). 좌표: x 앞 · y 왼쪽 · z 위, 크기는 세계 단위 그대로(배율 1)
//   함재기: 기함 축소판 결 — 칠각 몸 + 뒤로 젖힌 날개 + 분홍 엔진 · 결정 드론: 팔면체 결정 + 허리 고리 · 기뢰: 가시 달린 결정
//   발전 드론: 금빛 노심 + 도는 고리 · 수리 키트: 흰 통 + 초록 십자판 넷 + 시안 띠 · 잔해: 찢긴 장갑 덩이 · 촉수 마디: 앞으로 좁아지는 팔각
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const M = { steel: 0, plate: 1, dark: 2, nozzle: 3, burnt: 4, glow: 5, warnY: 8, crack: 9, core: 11, coreM: 12, coreD: 13, hot: 16, nav: 17, gold: 19 };
function builder() {
  const parts = [];
  const add = (faces, mat, grp = 0) => { const all = faces.flat(), cen = [0, 1, 2].map((k) => all.reduce((s, p) => s + p[k], 0) / all.length); parts.push({ faces, cen, mat, grp }); };
  const loft = (secs, mat, grp = 0) => { const n = secs[0][1].length, faces = [], P = secs.map(([x, pts]) => pts.map(([y, z]) => [x, y, z])); for (let s = 0; s < P.length - 1; s++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([P[s][i], P[s][j], P[s + 1][j], P[s + 1][i]]); } faces.push(P[0]); faces.push(P[P.length - 1]); add(faces, mat, grp); };
  const hslab = (poly, th, zc, mat) => { const A = poly.map(([u, v]) => [u, v, zc - th / 2]), B = poly.map(([u, v]) => [u, v, zc + th / 2]); const faces = [A, B]; for (let i = 0; i < poly.length; i++) { const j = (i + 1) % poly.length; faces.push([A[i], A[j], B[j], B[i]]); } add(faces, mat); };
  const box = (x0, x1, y0, y1, z0, z1, mat) => loft([[x0, [[y0, z0], [y1, z0], [y1, z1], [y0, z1]]], [x1, [[y0, z0], [y1, z0], [y1, z1], [y0, z1]]]], mat);
  const hept = (w, top, bot, zc = 0, yc = 0) => [[yc + w, zc], [yc + w * 0.62, zc + top * 0.82], [yc, zc + top], [yc - w * 0.62, zc + top * 0.82], [yc - w, zc], [yc - w * 0.42, zc - bot], [yc + w * 0.42, zc - bot]];
  const ring = (r, n, yc = 0, zc = 0, rot = 0) => Array.from({ length: n }, (_, k) => { const an = (k / n) * Math.PI * 2 + rot; return [yc + Math.cos(an) * r, zc + Math.sin(an) * r]; });
  // 팔면체(위아래 늘림)
  const octa = (c, rx, ry, rz, mat) => { const [x, y, z] = c, P = [[x + rx, y, z], [x, y + ry, z], [x - rx, y, z], [x, y - ry, z]], T = [x, y, z + rz], B = [x, y, z - rz]; const faces = []; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; faces.push([P[i], P[j], T]); faces.push([P[j], P[i], B]); } add(faces, mat); };
  // 가시(밑면 셋 · 끝 하나)
  const spike = (c, d, len, w, mat) => { const n = Math.hypot(...d), u = d.map((v) => v / n), a = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], t1 = [u[1] * a[2] - u[2] * a[1], u[2] * a[0] - u[0] * a[2], u[0] * a[1] - u[1] * a[0]], l1 = Math.hypot(...t1), t = t1.map((v) => v / l1), b = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]]; const base = [0, 1, 2].map((k) => { const an = (k / 3) * Math.PI * 2; return [0, 1, 2].map((q) => c[q] + (t[q] * Math.cos(an) + b[q] * Math.sin(an)) * w); }), tip = [0, 1, 2].map((q) => c[q] + u[q] * len); add([[base[0], base[1], tip], [base[1], base[2], tip], [base[2], base[0], tip], [base[2], base[1], base[0]]], mat); };
  // 11/20 밤 부품 — 각진 공(위도 · 경도) · 아무 방향 통 · z 축 둘레 띠 · 두께 있는 3D 판 · 들쭉날쭉 판(가운데서 부채꼴)
  const sph = (c, r, nu, nv, mat, sc = [1, 1, 1]) => {
    const P = [];
    for (let j = 0; j <= nv; j++) { const th = (j / nv) * Math.PI, row = []; for (let i = 0; i < nu; i++) { const ph = (i / nu) * Math.PI * 2 + (j % 2 ? Math.PI / nu : 0); row.push([c[0] + Math.cos(ph) * Math.sin(th) * r * sc[0], c[1] + Math.sin(ph) * Math.sin(th) * r * sc[1], c[2] + Math.cos(th) * r * sc[2]]); } P.push(row); }
    const faces = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const i2 = (i + 1) % nu; faces.push([P[j][i], P[j + 1][i], P[j + 1][i2]]); faces.push([P[j][i], P[j + 1][i2], P[j][i2]]); }
    add(faces.filter((f) => Math.hypot(...cross3(sub(f[1], f[0]), sub(f[2], f[0]))) > 1e-6), mat);
  };
  const tube = (c0, d, len, r0, r1, n, mat, cap = true) => {
    const u = nrm3(d), a = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], t = nrm3(cross3(u, a)), b = cross3(u, t);
    const at = (s, r) => Array.from({ length: n }, (_, k) => { const an = (k / n) * Math.PI * 2; return [0, 1, 2].map((q) => c0[q] + u[q] * s + (t[q] * Math.cos(an) + b[q] * Math.sin(an)) * r); });
    const A = at(0, r0), Bq = at(len, r1), faces = [];
    for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; faces.push([A[k], A[k2], Bq[k2], Bq[k]]); }
    if (cap) { faces.push(A); faces.push(Bq); }
    add(faces, mat);
  };
  const band = (r0, r1, z0, z1, n, mat, rot = 0) => { const A = [], Bq = []; for (let k = 0; k < n; k++) { const an = (k / n) * Math.PI * 2 + rot; A.push([Math.cos(an) * r0, Math.sin(an) * r0, z0]); Bq.push([Math.cos(an) * r1, Math.sin(an) * r1, z1]); } const faces = []; for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; faces.push([A[k], A[k2], Bq[k2], Bq[k]]); } add(faces, mat); };
  const thick = (pts, th, mat) => { const nn = nrm3(cross3(sub(pts[1], pts[0]), sub(pts[2], pts[0]))), A = pts, Bq = pts.map((p) => [p[0] + nn[0] * th, p[1] + nn[1] * th, p[2] + nn[2] * th]); const faces = [A, Bq]; for (let i = 0; i < A.length; i++) { const j = (i + 1) % A.length; faces.push([A[i], A[j], Bq[j], Bq[i]]); } add(faces, mat); };
  const jag = (pts, th, zc, mat) => { const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length; const A = pts.map(([x, y]) => [x, y, zc - th / 2]), Bq = pts.map(([x, y]) => [x, y, zc + th / 2]), ca = [cx, cy, zc - th / 2], cb = [cx, cy, zc + th / 2], faces = []; for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; faces.push([ca, A[j], A[i]]); faces.push([cb, Bq[i], Bq[j]]); faces.push([A[i], A[j], Bq[j], Bq[i]]); } add(faces, mat); };
  return { parts, add, loft, hslab, box, hept, ring, octa, spike, sph, tube, band, thick, jag };
}
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function toMesh(parts, base) {
  const P = [], N = [], Mt = [], G = [], V = [], C = [], F = [];
  let fid = 0;
  for (const p of parts) for (const face of p.faces) {
    let n = [0, 0, 0]; for (let i = 0; i < face.length; i++) { const a = face[i], b = face[(i + 1) % face.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }
    const l = Math.hypot(n[0], n[1], n[2]); if (!(l > 1e-6)) continue; n = [n[0] / l, n[1] / l, n[2] / l];
    const fc = face.reduce((a, c) => [a[0] + c[0] / face.length, a[1] + c[1] / face.length, a[2] + c[2] / face.length], [0, 0, 0]);
    if (dot(n, sub(fc, p.cen)) < 0) n = [-n[0], -n[1], -n[2]];
    fid++;
    for (let t = 1; t < face.length - 1; t++) for (const q of [face[0], face[t], face[t + 1]]) { P.push(q[0], q[1], q[2]); N.push(n[0], n[1], n[2]); Mt.push(p.mat); G.push(p.grp); V.push(0, 0, 0); C.push(p.cen[0], p.cen[1], p.cen[2]); F.push(base + fid); }
  }
  return { pos: new Float32Array(P), nrm: new Float32Array(N), mat: new Float32Array(Mt), grp: new Float32Array(G), piv: new Float32Array(V), cen: new Float32Array(C), fid: new Float32Array(F), count: P.length / 3 };
}
// 함재기(길이 ~44) — 앞 +x · 11/20 밤 다시: 칠각 몸 + 눈물방울 조종석 + 뒤로 젖힌 흰 날개(앞전 짙은 띠 · 끝 분홍 등) + 날개 뿌리 아래 엔진 둘(분홍 노즐) + 바깥으로 기운 꼬리 날개 둘 + 옆 흡입구
function fighter() {
  const B = builder();
  B.loft([[-20, 2.4, 2.0, 1.8], [-10, 4.2, 3.2, 2.4], [2, 3.9, 3.0, 2.2], [14, 2.3, 2.0, 1.5], [24, 0.35, 0.35, 0.3]].map(([x, w, t, b]) => [x, B.hept(w, t, b)]), M.steel);
  B.loft([[-1, [[1.7, 2.5], [0, 4.0], [-1.7, 2.5]]], [7, [[1.35, 2.25], [0, 3.55], [-1.35, 2.25]]], [13, [[0.45, 1.9], [0, 2.3], [-0.45, 1.9]]]], M.glow); // 조종석 창
  for (const s of [1, -1]) {
    B.hslab([[5, s * 3.6], [-19, s * 19], [-23.5, s * 18.4], [-9, s * 4.0]], 0.8, -0.6, M.plate); // 주 날개
    B.hslab([[5, s * 3.55], [-19, s * 19.05], [-19.9, s * 17.9], [3.3, s * 3.55]], 0.98, -0.6, M.dark); // 앞전 띠
    B.box(-23.2, -19.4, s * 18.5 - 0.55, s * 18.5 + 0.55, -1.2, 0.05, M.crack); // 날개 끝 등
    B.loft([[-21, B.ring(1.9, 8, s * 6.2, -2.0)], [-8, B.ring(2.25, 8, s * 6.2, -2.0)], [-1, B.ring(1.3, 8, s * 6.2, -2.0)]], M.dark); // 엔진 통
    B.loft([[-21.7, B.ring(1.45, 8, s * 6.2, -2.0)], [-21, B.ring(1.45, 8, s * 6.2, -2.0)]], M.crack); // 노즐 빛
    B.thick([[-20.5, s * 1.9, 1.4], [-11, s * 1.7, 2.3], [-16, s * 4.6, 7.8], [-21, s * 5.0, 7.8]], 0.5, M.steel); // 꼬리 날개
    B.box(-21, -19.6, s * 4.9 - 0.3, s * 4.9 + 0.3, 7.4, 8.2, 7); // 꼬리 끝 붉은 등
    B.box(-6, 3, s * 3.55 - (s > 0 ? 0 : 0.7), s * 3.55 + (s > 0 ? 0.7 : 0), -0.9, 0.9, M.dark); // 옆 흡입구
    // 12/23 디테일 — 날개 덧판 · 뒷전 조종면 · 날개 밑 포(총구 빛) · 엔진 테 · 흡입구 살 · 볼 등
    B.hslab([[-3.5, s * 7.2], [-13.2, s * 13.6], [-17.2, s * 13.2], [-9.4, s * 7.2]], 1.15, -0.6, M.steel);
    B.hslab([[-10.3, s * 5.2], [-15.6, s * 10.4], [-17.3, s * 10.2], [-12.4, s * 5.2]], 1.3, -0.6, M.dark); B.hslab([[-17.2, s * 11.2], [-21.8, s * 17], [-23.3, s * 16.8], [-19.0, s * 11.2]], 1.2, -0.6, M.dark);
    B.tube([-13, s * 11.6, -2.1], [1, 0, 0], 13, 0.75, 0.6, 8, M.dark); B.tube([0, s * 11.6, -2.1], [1, 0, 0], 4.2, 0.36, 0.3, 6, M.steel); B.tube([4.1, s * 11.6, -2.1], [1, 0, 0], 0.5, 0.3, 0.2, 6, M.crack); B.box(-9, -4, s * 11.6 - 0.25, s * 11.6 + 0.25, -1.6, -0.6, M.steel);
    for (const x of [-18.6, -14.6, -5.2]) B.loft([[x, B.ring(x < -15 ? 2.25 : 2.5, 8, s * 6.2, -2.0)], [x + 0.9, B.ring(x < -15 ? 2.3 : 2.5, 8, s * 6.2, -2.0)]], M.steel);
    B.loft([[-1.1, B.ring(0.75, 8, s * 6.2, -2.0)], [1.1, B.ring(0.08, 8, s * 6.2, -2.0)]], M.steel); // 엔진 앞 원뿔
    for (let i = 0; i < 4; i++) B.box(-5.2 + i * 2.1, -4.5 + i * 2.1, s * 4.28 - 0.12, s * 4.28 + 0.12, -0.75, 0.75, M.steel);
    B.box(13.2, 17.6, s * 2.0 - 0.28, s * 2.0 + 0.28, -0.9, -0.35, M.dark); B.box(17.6, 19.6, s * 1.75 - 0.14, s * 1.75 + 0.14, -0.78, -0.5, M.steel);
    B.thick([[-19.6, s * 2.6, 2.7], [-14.2, s * 2.3, 2.9], [-17.6, s * 4.0, 6.2], [-20.2, s * 4.3, 6.2]], 0.75, M.dark); // 꼬리 날개 속판
    B.box(-18.4, -17.2, s * 15.5 - 0.3, s * 15.5 + 0.3, -0.2, 0.0, M.warnY);
  }
  B.box(-17, -3, -0.55, 0.55, 2.6, 3.9, M.dark); for (let i = 0; i < 4; i++) B.box(-15.6 + i * 3, -14.4 + i * 3, -0.95, 0.95, 2.9, 4.05, M.steel); // 등줄
  B.loft([[2.6, [[1.75, 2.45], [0, 4.02], [-1.75, 2.45]]], [3.3, [[1.72, 2.42], [0, 3.98], [-1.72, 2.42]]]], M.dark); B.loft([[7.6, [[1.4, 2.2], [0, 3.58], [-1.4, 2.2]]], [8.2, [[1.36, 2.16], [0, 3.48], [-1.36, 2.16]]]], M.dark); // 창틀
  B.tube([23.6, 0, 0], [1, 0, 0], 4.6, 0.22, 0.05, 5, M.steel); B.box(-20.8, -20, -1.1, 1.1, -0.6, 1.1, M.crack);
  return B.parts;
}
// 결정 드론(반지름 ~18) — 11/20 밤 다시: 각진 검은 공 + 흰 갑옷 꽃잎 셋 + 앞 붉은 눈 렌즈(짙은 테 · 검은 심) + 뒤로 뻗은 보라 결정 셋 + 옆 날 둘
function drone() {
  const B = builder();
  B.sph([0, 0, 0], 8.4, 10, 7, M.dark);
  for (let k = 0; k < 3; k++) {
    const an = (k / 3) * Math.PI * 2 + Math.PI / 2, ny = Math.cos(an), nz = Math.sin(an), ty = -Math.sin(an), tz = Math.cos(an), R = 8.1;
    const P = (x, v, h) => [x, ny * (R + h) + ty * v, nz * (R + h) + tz * v];
    B.thick([P(4.5, -4.2, -0.6), P(4.5, 4.2, -0.6), P(-5.5, 5.2, 0.4), P(-5.5, -5.2, 0.4)], 1.0, M.plate);
  }
  B.tube([6.6, 0, 0], [1, 0, 0], 2.6, 5.0, 4.4, 12, M.steel);
  B.tube([9.1, 0, 0], [1, 0, 0], 0.7, 3.7, 3.0, 12, 7);
  B.tube([9.7, 0, 0], [1, 0, 0], 0.3, 1.3, 1.0, 10, M.dark);
  // 12/23 디테일 — 눈 둘레 조임쇠 여덟 · 꽃잎 덧판과 못 · 꽃잎 사이 붉은 틈빛 · 허리 띠 · 결정 받침 · 작은 결정
  for (let k = 0; k < 8; k++) { const an = (k / 8) * Math.PI * 2 + 0.2, c = Math.cos(an), s = Math.sin(an); B.tube([8.2, c * 4.7, s * 4.7], [1, -c * 0.45, -s * 0.45], 2.1, 0.75, 0.42, 5, M.plate); }
  B.tube([6.2, 0, 0], [1, 0, 0], 1.0, 5.9, 5.7, 16, M.dark);
  for (let k = 0; k < 3; k++) {
    const an = (k / 3) * Math.PI * 2 + Math.PI / 2, ny = Math.cos(an), nz = Math.sin(an), ty = -Math.sin(an), tz = Math.cos(an), R = 8.1, P = (x, v, h) => [x, ny * (R + h) + ty * v, nz * (R + h) + tz * v];
    B.thick([P(3.2, -2.6, 0.5), P(3.2, 2.6, 0.5), P(-3.6, 3.3, 1.2), P(-3.6, -3.3, 1.2)], 0.7, M.steel); B.thick([P(1.6, -0.5, 1.3), P(1.6, 0.5, 1.3), P(-2.4, 0.5, 1.75), P(-2.4, -0.5, 1.75)], 0.35, 7);
    for (const [x, v] of [[3.8, -3.4], [3.8, 3.4], [-4.7, -4.3], [-4.7, 4.3]]) B.tube(P(x, v, x > 0 ? 0.3 : 1.2), [0, ny, nz], 0.55, 0.42, 0.34, 6, M.dark);
    const a2 = an + Math.PI / 3; { const cy = Math.cos(a2), cz = Math.sin(a2), Q = (th, h) => [-Math.cos(th) * (8.2 + h), cy * Math.sin(th) * (8.2 + h), cz * Math.sin(th) * (8.2 + h)]; for (let i = 0; i < 4; i++) { const p = Q(0.95 + i * 0.27, 0.1), q = Q(1.19 + i * 0.27, 0.1), d = sub(q, p); B.tube(p, d, Math.hypot(...d), 0.36, 0.36, 5, 7); } for (const th of [0.85, 2.05]) B.tube(Q(th, -0.6), Q(th, 0), 1.3, 1.0, 0.75, 6, M.steel); } // 갑옷 사이 붉은 틈빛 한 줄 + 양 끝 물림쇠
  }
  for (const [c, d, w] of [[[-5, 0, 5], [-0.55, 0, 1], 3.1], [[-6, 4.2, -2], [-0.75, 0.6, -0.25], 2.6], [[-6, -4.2, -1.5], [-0.75, -0.62, -0.2], 2.7]]) B.tube(c, d, 1.8, w, w * 0.82, 6, M.steel);
  B.spike([-7, 2.4, 2.6], [-1, 0.35, 0.4], 6.5, 1.2, 18); B.spike([-7, -2.6, 2.2], [-1, -0.4, 0.3], 5.5, 1.1, 18); B.spike([-7.4, 0, -2.6], [-1, 0, -0.5], 7, 1.3, 18);
  B.spike([-5, 0, 5], [-0.55, 0, 1], 15, 2.6, 18); B.spike([-6, 4.2, -2], [-0.75, 0.6, -0.25], 11, 2.1, 18); B.spike([-6, -4.2, -1.5], [-0.75, -0.62, -0.2], 12, 2.2, 18);
  for (const s of [1, -1]) { B.thick([[3, s * 7.4, 0.4], [-6.5, s * 15, 1.6], [-9.5, s * 14, 0.6], [-3, s * 7.6, -0.6]], 0.6, M.steel); B.thick([[1.4, s * 8.4, 0.15], [-5.6, s * 13.6, 1.05], [-7.4, s * 13, 0.5], [-1.8, s * 8.5, -0.45]], 1.1, M.dark); B.tube([-6.6, s * 14.6, 1.2], [-0.4, s, 0.1], 0.9, 0.5, 0.3, 5, M.crack); }
  return B.parts;
}
// 기뢰(반지름 ~16) — 11/20 밤 다시: 각진 검은 공 + 붉은 허리띠 + 가시 열(강철 기둥 · 끝 분홍 빛 알)
function mine() {
  const B = builder();
  B.sph([0, 0, 0], 7.4, 12, 8, M.dark);
  B.band(7.75, 7.75, -0.85, 0.85, 20, 7);
  // 12/23 디테일 — 띠 위아래 쇠테 · 띠 죔쇠 · 위아래 덮개 · 틈빛 · 뿌리 물림쇠 · 가시 테
  B.band(7.7, 7.95, 0.85, 1.5, 20, M.steel); B.band(7.95, 7.6, 1.5, 2.0, 20, M.steel); B.band(7.95, 7.7, -1.5, -0.85, 20, M.steel); B.band(7.6, 7.95, -2.0, -1.5, 20, M.steel);
  for (let k = 0; k < 8; k++) { const an = (k / 8) * Math.PI * 2 + Math.PI / 8, c = Math.cos(an), s = Math.sin(an), P = (r, v, z) => [c * r - s * v, s * r + c * v, z]; B.thick([P(7.6, -0.75, -1.9), P(7.6, 0.75, -1.9), P(7.6, 0.75, 1.9), P(7.6, -0.75, 1.9)], 0.9, M.plate); }
  for (let k = 0; k < 8; k++) for (const s of [1, -1]) { const an = (k / 8) * Math.PI * 2 + (s > 0 ? Math.PI / 8 : 0), th = 0.62, d = [Math.cos(an) * Math.sin(th), Math.sin(an) * Math.sin(th), s * Math.cos(th)]; B.tube(d.map((v) => v * 6.9), d, 0.75, 0.75, 0.6, 6, k % 2 ? 7 : M.steel); }
  const dirs = [[0, 0, 1], [0, 0, -1]];
  for (let k = 0; k < 4; k++) { const an = (k / 4) * Math.PI * 2; dirs.push(nrm3([Math.cos(an), Math.sin(an), 0.55])); dirs.push(nrm3([Math.cos(an + Math.PI / 4), Math.sin(an + Math.PI / 4), -0.55])); }
  for (const d of dirs) { B.tube(d.map((v) => v * 6.2), d, 6.6, 1.05, 0.7, 6, M.steel); B.sph(d.map((v) => v * 13.4), 1.65, 8, 6, M.crack);
    B.tube(d.map((v) => v * 6.7), d, 1.5, 2.1, 1.5, 8, M.plate); B.tube(d.map((v) => v * 9.4), d, 0.6, 1.25, 1.25, 8, M.dark); B.tube(d.map((v) => v * 11.6), d, 1.2, 0.9, 1.75, 6, M.steel);
    const a = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], t1 = nrm3(cross3(d, a)), b1 = cross3(d, t1); for (let q = 0; q < 3; q++) { const an = (q / 3) * Math.PI * 2, o = [0, 1, 2].map((i) => t1[i] * Math.cos(an) + b1[i] * Math.sin(an)); B.tube(d.map((v, i) => v * 12.3 + o[i] * 1.35), d.map((v, i) => v - o[i] * 0.12), 2.6, 0.34, 0.12, 4, M.steel); } } // 빛 알을 쥔 발톱 셋
  return B.parts;
}
// 발전 드론(반지름 ~26) — 11/22 운영자 "새로 생긴 거 제발 그래픽 퀄리티 있게"(회색 원판 + 노란 피라미드로 보였음: 고리를 loft 로 만들어 막힌 원판이 됐었음)
//   → 방어막 발생기 등대: 길쭉한 시안 결정 심(빛남) + 둘레 휘어진 갈비 셋(은 금속) + 위아래 육각 마개 셋 단(짙은 쇠 · 은) + 허리 금 고리 둘(속 빈 고리) + 아래 꼬리 날개 넷. 긴 축 = x(boss3dFx 가 세워서 돌림)
function gen() {
  const B = builder(), hex = (r, rot = Math.PI / 6) => B.ring(r, 6, 0, 0, rot);
  B.octa([0, 0, 0], 15.5, 6.2, 6.2, M.glow); B.octa([0, 0, 0], 9, 3.4, 3.4, M.core);
  for (const s of [1, -1]) { B.loft([[s * 11.5, hex(4.2)], [s * 13.2, hex(7.4)], [s * 15.4, hex(7.4)], [s * 17.2, hex(4.6)], [s * 18.4, hex(2.2)]], M.dark); B.loft([[s * 13.6, hex(7.9)], [s * 15, hex(7.9)]], M.plate); }
  for (let k = 0; k < 3; k++) { const an = (k / 3) * Math.PI * 2, cy = Math.cos(an), cz = Math.sin(an), N = 8; let prev = null;
    for (let i = 0; i <= N; i++) { const x = -13 + (26 * i) / N, r = 10.5 - 4.2 * (x / 13) * (x / 13), p = [x, cy * r, cz * r]; if (prev) B.tube(prev, [p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]], Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]), 1.05, 1.05, 6, M.plate); prev = p; } }
  for (const [x0, ri, ro, hw] of [[-2.2, 11.4, 13.4, 0.9], [2.2, 11.4, 13.4, 0.9]]) { const N = 24; for (let k = 0; k < N; k++) { const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2, P = (an, r) => [x0 - hw, Math.cos(an) * r, Math.sin(an) * r]; B.thick([P(a0, ri), P(a1, ri), P(a1, ro), P(a0, ro)], hw * 2, M.gold); } }
  for (let k = 0; k < 4; k++) { const an = (k / 4) * Math.PI * 2 + Math.PI / 4, cy = Math.cos(an), cz = Math.sin(an); B.thick([[-15, cy * 7, cz * 7], [-24, cy * 12.5, cz * 12.5], [-21, cy * 13.5, cz * 13.5], [-12.5, cy * 7.6, cz * 7.6]].map((p) => p), 1.1, M.dark); }
  return B.parts;
}
// 수리 키트(크기 ~34) — 11/22 운영자 "힐팩 디자인도 좀 개선" → 한눈에 「회복」: 두께 있는 흰 십자(세 토막 · 겹침 없음) + 앞뒤 민트 빛 십자(0.5 솟음)
//   + 네 팔 끝 짙은 마개 + 둘레 금 고리(지름 31). 예전 육각 통은 「배터리 · 깡통」처럼 보였고 십자판이 통 면과 겹쳐 깨져 보였음
//   좌표: 십자 면이 x(앞) 쪽 — boss3dFx 가 x 를 나를 향하게 놓고 좌우로 천천히 돌림
function kit() {
  const B = builder(), T = 3.4, aw = 4.6, L = 12, ia = 1.9, iL = 9.4;
  B.box(-T, T, -aw, aw, -L, L, M.plate); B.box(-T, T, aw, L, -aw, aw, M.plate); B.box(-T, T, -L, -aw, -aw, aw, M.plate);
  for (const sx of [1, -1]) { const x0 = sx > 0 ? T : -T - 0.5, x1 = sx > 0 ? T + 0.5 : -T; B.box(x0, x1, -ia, ia, -iL, iL, M.nav); B.box(x0, x1, ia, iL, -ia, ia, M.nav); B.box(x0, x1, -iL, -ia, -ia, ia, M.nav); }
  const c = 0.3, e = 1.25;
  B.box(-T - c, T + c, -aw - c, aw + c, L - e, L + c, M.dark); B.box(-T - c, T + c, -aw - c, aw + c, -L - c, -L + e, M.dark);
  B.box(-T - c, T + c, L - e, L + c, -aw - c, aw + c, M.dark); B.box(-T - c, T + c, -L - c, -L + e, -aw - c, aw + c, M.dark);
  const N = 28, ri = 14.2, ro = 15.8, hw = 1.0; for (let k = 0; k < N; k++) { const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2, P = (an, r) => [-hw, Math.cos(an) * r, Math.sin(an) * r]; B.thick([P(a0, ri), P(a1, ri), P(a1, ro), P(a0, ro)], hw * 2, M.gold); } // 둘레 금 고리(토막 28 · 속이 빈 고리 · 11/22 E 금)
  return B.parts;
}
// 잔해(크기 ~26) — 11/20 밤 다시: 들쭉날쭉 찢긴 장갑판 두 겹(겉 강철 · 속 그을림) + 드러난 뼈대 셋 + 끊긴 시안 배선
function chunk() {
  const B = builder(), rr = [12.5, 8.4, 13.6, 9.2, 11.4, 6.8, 12.2, 8.8, 10.4], outer = rr.map((r, k) => { const an = (k / rr.length) * Math.PI * 2 + 0.2; return [Math.cos(an) * r, Math.sin(an) * r * 0.85]; });
  B.jag(outer, 2.2, 0.6, M.steel);
  B.jag(outer.map(([x, y], k) => [x * (0.72 + 0.08 * (k % 2)) + 0.8, y * 0.74 - 0.4]), 1.4, -1.2, M.burnt);
  for (const y of [-5.2, 0.4, 5.6]) B.box(-11 + Math.abs(y) * 0.3, 12.5 - Math.abs(y) * 0.2, y - 0.7, y + 0.7, -2.9, -1.3, M.dark);
  // 12/23 디테일 — 찢긴 덧판 · 가로 뼈대 · 굽은 관 · 못 · 휜 철근 · 불씨
  B.jag([[-7.5, -5.2], [-2.2, -6.6], [1.4, -4.2], [0.2, 0.6], [-4.4, 1.6], [-8.6, -1]], 0.7, 2.0, M.plate); B.jag([[2.6, 1.2], [7.6, 0.2], [9.2, 3.6], [5.2, 6.4], [2.2, 4.6]], 0.6, 1.95, M.dark);
  for (const x of [-6.4, 1.2, 7.4]) B.box(x - 0.55, x + 0.55, -6.6, 6.8, -3.3, -2.3, M.steel);
  B.tube([-9, 3.2, -2.9], [1, 0.12, -0.05], 9, 0.62, 0.62, 7, M.steel); B.tube([-0.1, 4.3, -3.3], [0.75, 0.6, -0.5], 6.4, 0.62, 0.5, 7, M.steel); B.tube([4.6, 8.1, -5.8], [0.75, 0.6, -0.5], 0.3, 0.42, 0.4, 7, M.hot);
  for (const [x, y] of [[-6.6, -4.2], [-2.4, -5.4], [-0.6, -0.4], [-7.2, -1.2], [4.2, 1.6], [7.8, 1.4]]) B.tube([x, y, 2.2], [0, 0, 1], 0.5, 0.42, 0.34, 6, M.steel);
  B.tube([11, -3, 0.4], [1, -0.25, 0.3], 5.2, 0.35, 0.12, 5, M.dark); B.tube([10.2, -4.6, 0.2], [0.9, -0.5, -0.2], 4, 0.3, 0.1, 5, M.dark); B.tube([-10.6, 4.4, 0.4], [-0.9, 0.4, 0.35], 4.6, 0.32, 0.1, 5, M.dark);
  B.box(-4.8, -3.2, 5.6, 6.6, -1.7, -0.4, M.hot); B.box(6.2, 7.4, -5.4, -4.6, -1.8, -0.6, M.hot);
  B.box(10.2, 15.8, 2.2, 2.8, -2.2, -1.6, M.glow); B.box(-15.2, -10.5, -3.3, -2.7, -2.0, -1.4, M.glow);
  return B.parts;
}
// 촉수 마디(길이 1 · 반지름 1 → 셰이더 배율) — 팔각, 끝으로 좁아짐
function tseg() { const B = builder(); B.loft([[0, B.ring(1, 8)], [1, B.ring(0.78, 8)]], M.nozzle); B.loft([[0.42, B.ring(1.02, 8)], [0.5, B.ring(0.95, 8)]], M.crack); B.loft([[0.02, B.ring(1.07, 8)], [0.14, B.ring(1.09, 8)], [0.2, B.ring(0.98, 8)]], M.dark); B.loft([[0.62, B.ring(0.98, 8)], [0.7, B.ring(0.97, 8)]], M.dark); for (let k = 0; k < 4; k++) { const an = (k / 4) * Math.PI * 2 + Math.PI / 8, c = Math.cos(an), s = Math.sin(an); B.spike([0.3, c * 0.92, s * 0.92], [-0.35, c, s], 0.42, 0.13, M.dark); } return B.parts; }

// 일식 어뢰(길이 ~27 · 11/22) — 깎은 흑요석 팔각 몸 + 뾰족한 머리 + 금 띠 둘 + 옆 크림 빛 줄 넷(날개 사이) + 꼬리 날개 넷(짙은 강철 · 끝 금) + 보라 노즐 · 크림 심
// 일식 어뢰(11/22 다시 — 운영자 "궁극기의 디자인 수정 필요"(로켓 같았음)): 앞 = 검은 해(공) + 금 왕관 고리 + 크림 빛 테(작은 일식) · 몸 = 뒤로 가늘어지는 흑요석 팔각 창대 + 금 상감 둘
//   꼬리 = 뒤로 젖힌 금 결정 날 셋 + 꼬리 고리(다이아몬드 반지: 금 고리 + 흰 빛 알). x 앞(+) · 길이 ~30
function torp() {
  const B = builder(), oct = (r) => B.ring(r, 8, 0, 0, Math.PI / 8), ann = (x0, ri, ro, hw, mat, N = 24) => { for (let k = 0; k < N; k++) { const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2, P = (an, r) => [x0 - hw, Math.cos(an) * r, Math.sin(an) * r]; B.thick([P(a0, ri), P(a1, ri), P(a1, ro), P(a0, ro)], hw * 2, mat); } };
  B.sph([9.6, 0, 0], 3.1, 14, 9, M.dark);
  ann(9.9, 3.35, 4.5, 0.45, M.gold); ann(10.6, 3.12, 3.34, 0.12, M.core, 28);
  for (let k = 0; k < 6; k++) { const an = (k / 6) * Math.PI * 2, c = Math.cos(an), s = Math.sin(an); B.thick([[9.4, c * 4.4, s * 4.4], [12.6, c * 3.7, s * 3.7], [12.2, c * 5.4, s * 5.4], [9.1, c * 5.0, s * 5.0]].map((p) => p), 0.3, M.gold); }
  B.loft([[7.0, oct(2.05)], [2.2, oct(1.7)], [-6, oct(1.25)], [-11.2, oct(0.95)]], M.dark);
  B.loft([[1.3, oct(1.8)], [2.0, oct(1.8)]], M.gold); B.loft([[-4.5, oct(1.43)], [-3.8, oct(1.43)]], M.gold);
  for (let k = 0; k < 3; k++) { const an = (k / 3) * Math.PI * 2 + Math.PI / 6, c = Math.cos(an), s = Math.sin(an), P = (x, r) => [x, c * r, s * r]; B.thick([P(-5, 1.15), P(-12.4, 0.95), P(-15, 5.9), P(-9.4, 4.4)], 0.32, M.gold); B.thick([P(-5.2, 1.3), P(-9.6, 4.6), P(-9.9, 4.9), P(-5.5, 1.5)].map((q) => [q[0], q[1] * 1.01, q[2] * 1.01]), 0.36, M.core); B.thick([P(-6.4, 1.2), P(-11.6, 1.05), P(-12.9, 3.6), P(-9.2, 2.9)], 0.42, M.dark); }
  ann(-12.2, 4.3, 4.9, 0.3, M.gold, 28); ann(-12.55, 4.05, 4.3, 0.1, M.core, 28);
  B.sph([-12.2, 0, 4.62], 0.75, 8, 6, M.core);
  B.loft([[-11.9, oct(1.05)], [-11.2, oct(0.95)]], M.nozzle);
  return B.parts;
}
// Q 유도 미사일(11/22 운영자 "Q 로켓 디자인도") — 은빛 몸(E 은) + 시안 빛 머리 + 금 띠 + 꼬리 날개 넷 + 노즐 · 길이 ~15(그릴 때 1.7배)
function mis() {
  const B = builder(), oct = (r) => B.ring(r, 8, 0, 0, Math.PI / 8);
  B.loft([[-6, oct(1.0)], [2.6, oct(1.05)]], M.plate);
  B.loft([[2.6, oct(1.05)], [5.2, oct(0.78)], [7.4, oct(0.1)]], M.glow);
  B.loft([[0.4, oct(1.12)], [1.1, oct(1.12)]], M.gold); B.loft([[-3.1, oct(1.08)], [-2.6, oct(1.08)]], M.gold);
  for (let k = 0; k < 4; k++) { const an = (k / 4) * Math.PI * 2 + Math.PI / 4, c = Math.cos(an), s = Math.sin(an), P = (x, r) => [x, c * r, s * r]; B.thick([P(-6, 0.85), P(-2.6, 0.85), P(-5, 2.7), P(-6.6, 2.7)], 0.2, M.dark); }
  B.loft([[-6.9, oct(0.68)], [-6, oct(0.9)]], M.nozzle);
  return B.parts;
}

let cache = null;
export const fxMeshes = () => cache || (cache = { fighter: toMesh(fighter(), 40000), drone: toMesh(drone(), 41000), mine: toMesh(mine(), 42000), gen: toMesh(gen(), 43000), kit: toMesh(kit(), 44000), chunk: toMesh(chunk(), 45000), tseg: toMesh(tseg(), 46000), torp: toMesh(torp(), 47000), mis: toMesh(mis(), 49000) });
