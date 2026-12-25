// 📌 보스 「선발대 기함」 모형 — 11/17 운영자 「이걸로 가」 시안(.claude/mockups/season3/flagship2/flag5.mjs) 그대로 옮김
//   단면(칠각 · 다이아몬드)을 이어 붙인 날카로운 몸 · 두 갈래 뱃머리 · 함교 탑 · 양옆 포 꾸러미 · 날개 끝 엔진 몸통 + 고리
//   진짜 포탑 넷(돌아감) · 뒤 갑판 찢긴 노심(1단계 약점) · 뱃머리 레일포 충전구(3단계 약점) · 엔진 불꽃
//   좌표: x 앞(뱃머리 +) · y 옆 · z 위. 세계 = 이 값 × FLAG_S(3)
//   내보냄: FLAG_MESH(삼각형 묶음 — 3D 판) · FLAG_PTS(약점 · 포탑 · 포구 자리) · FLAG_HIT(맞는 공)
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = (a) => { const n = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };

// 재질 번호(셰이더와 같은 순서)
export const FLAG_MAT = { steel: 0, plate: 1, dark: 2, nozzle: 3, burnt: 4, glow: 5, rail: 6, warn: 7, warnY: 8, crack: 9, win: 10, core: 11, coreM: 12, coreD: 13, flame: 14, flameIn: 15 };
// 묶음 번호 — 0 몸 · 1~4 포탑 · 5 노심 · 6 충전구 · 7 빛줄 · 8 불꽃 · 9 노즐
export const FLAG_GRP = { body: 0, core: 5, port: 6, glow: 7, flame: 8, nozzle: 9 };

const TURRETS = [[-6, 16, 4.6], [-6, -16, 4.6], [-4, 0, 8.2], [7, 0, 7.4]];
export const FLAG_PTS = {
  // 포탑 — 맞는 자리(돌아가는 받침 가운데)
  turrets: TURRETS.map(([x, y, z]) => [x, y, z + 2.4]),
  core: [-41, 0, 7.6], // 찢긴 노심
  nose: [51.6, 0, -1], // 레일포 충전구 · 포구
  bridge: [-18, 0, 19], // 함교 창(회전 레이저)
  hangar: [-41, 0, 9], // 함재기 나오는 자리(노심 위)
  hullTop: [[-40, 3, 9], [-20, -6, 8], [0, 4, 8], [14, -3, 6.5], [-30, 8, 8], [8, 6, 7.5]],
};
// 맞는 공 [x, y, z, 반지름] — 몸 · 뱃머리 둘 · 함교 · 포 꾸러미 · 날개 · 엔진 고리
export const FLAG_HIT = [
  [-44, 0, 2, 11], [-30, 0, 3, 13], [-14, 0, 3, 13], [2, 0, 2, 11], [16, 0, 1, 8],
  [30, 7.2, 0.4, 5], [30, -7.2, 0.4, 5], [45, 7.2, 0.4, 4], [45, -7.2, 0.4, 4], [58, 7.2, 0.4, 3], [58, -7.2, 0.4, 3],
  [-22, 0, 15, 6], [-4, 16, 1.5, 5], [-4, -16, 1.5, 5], [14, 16, 1.5, 3.5], [14, -16, 1.5, 3.5],
  [-61, 28, 0, 9], [-61, -28, 0, 9], [-52, 18, 0, 6], [-52, -18, 0, 6],
];
// 엔진 불꽃 자리(노즐 가운데 · 반지름)
export const FLAMES = [[-59.6, -3.6, 0.4, 1.25], [-59.6, 0, 0.4, 1.25], [-59.6, 3.6, 0.4, 1.25], [-68.6, 28, 0, 1.2], [-68.6, -28, 0, 1.2]];

function build(fine) {
  const parts = []; // { faces, cen, mat, grp, piv }
  let GRP = 0, PIV = [0, 0, 0];
  const add = (faces, mat) => { const all = faces.flat(), cen = [0, 1, 2].map((k) => all.reduce((s, p) => s + p[k], 0) / all.length); parts.push({ faces, cen, mat, grp: mat === "glow" && GRP === 0 ? FLAG_GRP.glow : mat === "nozzle" && GRP === 0 ? FLAG_GRP.nozzle : GRP, piv: PIV }); };
  const loft = (secs, mat, caps = true) => {
    const n = secs[0][1].length, faces = [], P = secs.map(([x, pts]) => pts.map(([y, z]) => [x, y, z]));
    for (let s = 0; s < P.length - 1; s++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([P[s][i], P[s][j], P[s + 1][j], P[s + 1][i]]); }
    if (caps) { faces.push(P[0]); faces.push(P[P.length - 1]); }
    add(faces, mat);
  };
  const slab = (poly, th, axis, c, mat) => {
    const A = poly.map(([u, v]) => (axis === "z" ? [u, v, c - th / 2] : [u, c - th / 2, v])), B = poly.map(([u, v]) => (axis === "z" ? [u, v, c + th / 2] : [u, c + th / 2, v]));
    const faces = [A, B]; for (let i = 0; i < poly.length; i++) { const j = (i + 1) % poly.length; faces.push([A[i], A[j], B[j], B[i]]); } add(faces, mat);
  };
  const box = (x0, x1, y0, y1, z0, z1, mat) => loft([[x0, [[y0, z0], [y1, z0], [y1, z1], [y0, z1]]], [x1, [[y0, z0], [y1, z0], [y1, z1], [y0, z1]]]], mat);
  const strut = (a, b, w, mat) => { const d = norm(sub(b, a)), t = norm(Math.abs(d[2]) < 0.9 ? cross(d, [0, 0, 1]) : cross(d, [1, 0, 0])), u = cross(t, d), q = (c) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s1, s2]) => [c[0] + (t[0] * s1 + u[0] * s2) * w, c[1] + (t[1] * s1 + u[1] * s2) * w, c[2] + (t[2] * s1 + u[2] * s2) * w]); const A = q(a), B = q(b); const faces = [A, B]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; faces.push([A[i], A[j], B[j], B[i]]); } add(faces, mat); };
  const pair = (fn) => { fn(1); fn(-1); };
  const hept = (w, top, bot, zc = 0, yc = 0) => [[yc + w, zc], [yc + w * 0.62, zc + top * 0.82], [yc, zc + top], [yc - w * 0.62, zc + top * 0.82], [yc - w, zc], [yc - w * 0.42, zc - bot], [yc + w * 0.42, zc - bot]];

  // ── 몸통 ──
  const HULL = [[-56, 7, 4.5, 3.5], [-46, 11.5, 7, 5.5], [-30, 13.5, 8, 6.5], [-8, 13.5, 7.5, 6], [12, 10, 5.8, 4.5], [24, 7, 4, 3]];
  loft(HULL.map(([x, w, t, b]) => [x, hept(w, t, b)]), "steel");
  loft([[-38, 4, 6.6], [-24, 6.2, 7.6], [-6, 6.2, 7.2], [12, 4.2, 5.5], [22, 2.6, 3.9]].map(([x, w, z]) => [x, [[w, z], [w * 0.5, z + 0.9], [-w * 0.5, z + 0.9], [-w, z], [-w * 0.6, z - 0.4], [w * 0.6, z - 0.4]]]), "plate");
  pair((s) => loft(HULL.slice(1, 5).map(([x, w]) => [x, [[s * (w + 0.05), 0.25], [s * (w + 0.05), -0.25], [s * (w - 0.5), -0.3], [s * (w - 0.5), 0.3]]]), "glow"));
  // 두 갈래 뱃머리
  pair((s) => {
    loft([[18, 4.4, 4.6, 3.4], [40, 3.8, 3.8, 2.8], [56, 2.6, 2.6, 1.8], [70, 0.25, 0.3, 0.25]].map(([x, w, t, b]) => [x, hept(w, t, b, 0.4, s * 7.2)]), "plate");
    loft([[22, 0.35], [60, 0.2]].map(([x, h]) => [x, [[s * 4.0, 1.4 + h], [s * 4.0, 1.4 - h], [s * 3.6, 1.4 - h], [s * 3.6, 1.4 + h]]]), "glow");
  });
  box(18, 58, -2.8, 2.8, -2.4, -1.2, "dark"); box(20, 52, -0.7, 0.7, -1.2, -0.7, "rail");
  // 레일포 충전구(3단계 약점)
  GRP = FLAG_GRP.port; box(50, 52.4, -2.6, 2.6, -2.6, 0.6, "coreM"); box(50.6, 53.2, -1.5, 1.5, -2, 0, "core"); GRP = 0;
  // 함교 탑
  loft([[-34, 3, 9], [-26, 5.4, 15.5], [-18, 5, 14.5], [-10, 1.6, 8]].map(([x, w, H]) => [x, [[w, 6.4], [w * 0.75, 6.4 + H * 0.78], [0, 6.4 + H], [-w * 0.75, 6.4 + H * 0.78], [-w, 6.4], [-w * 0.6, 6], [w * 0.6, 6]]]), "steel");
  loft([[-25.5, 5.6, 17.6], [-18.6, 5.2, 16.6]].map(([x, w, z]) => [x, [[w * 0.86, z - 0.7], [w * 0.8, z], [-w * 0.8, z], [-w * 0.86, z - 0.7]]]), "win");
  slab([[-30, 21], [-24, 21.4], [-34, 30], [-36.5, 29.5]], 0.6, "y", 0, "plate");
  // 양옆 포 꾸러미
  pair((s) => {
    loft([[-26, 1.6, 2, 1.6], [-8, 3.6, 3.8, 2.8], [12, 3, 3, 2.2], [30, 0.4, 0.5, 0.4]].map(([x, w, t, b]) => [x, hept(w, t, b, 1, s * 16)]), "steel");
    for (const dy of [-1.2, 1.2]) box(14, 36, s * 16 + dy - 0.5, s * 16 + dy + 0.5, 1.6, 2.6, "dark");
    for (const dy of [-1.2, 1.2]) box(35, 37.4, s * 16 + dy - 0.7, s * 16 + dy + 0.7, 1.4, 2.8, "glow");
  });
  // 꼬리 날개 + 날개 끝 엔진 몸통 + 고리
  pair((s) => {
    // 11/22 운영자 "추진체 링 연결부 더 두껍고 견고하게" — 얇은 날개 판(1.1) → 두꺼운 판(2.6) + 아래위 굵은 버팀대 둘 + 엔진 통을 감싸는 받침 고리
    slab([[-36, s * 12.6], [-49, s * 10.9], [-61, s * 26.5], [-55, s * 27]], 2.6, "z", 0, "steel");
    strut([-37.5, s * 13.2, 1.5], [-55.5, s * 26.4, 1.5], 0.18, "glow");
    strut([-38.5, s * 12.2, -1.6], [-57.5, s * 25.2, -1.4], 1.15, "dark"); // 끝은 도는 링(y 26.4 ~ 29.6) 밖에서 엔진 통 아래쪽에 닿음
    strut([-44, s * 11.4, 2.4], [-62.5, s * 25.3, 1.8], 0.95, "steel");
    box(-51, -46.5, s * 28 - 3.1, s * 28 + 3.1, -3.1, 3.1, "dark"); // 받침 고리 — 링 바깥(앞쪽)에서 엔진 통을 감쌈
    const ny = s * 28, oc = (r, rz = r) => Array.from({ length: 8 }, (_, k) => { const an = (k / 8) * Math.PI * 2 + Math.PI / 8; return [ny + Math.cos(an) * r, Math.sin(an) * rz]; });
    loft([[-68, oc(1.6)], [-64, oc(2.6)], [-56, oc(2.8)], [-50, oc(1.2)]], "steel");
    loft([[-68.6, oc(1.3)], [-68, oc(1.3)]], "nozzle");
    const cx = -61, cy = ny, cz = 0, R0 = 6.8, R1 = 9.2, half = 1.6, N = 16;
    GRP = 12; PIV = [cx, cy, cz];
    for (let i = 0; i < N; i++) { const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, P = (r, an, y) => [cx + r * Math.cos(an), cy + y, cz + r * Math.sin(an)]; const A = [P(R0, a0, -half), P(R0, a0, half), P(R1, a0, half), P(R1, a0, -half)], B = [P(R0, a1, -half), P(R0, a1, half), P(R1, a1, half), P(R1, a1, -half)]; add([A, B, [A[0], A[1], B[1], B[0]], [A[1], A[2], B[2], B[1]], [A[2], A[3], B[3], B[2]], [A[3], A[0], B[0], B[3]]], "steel"); }
    for (let k = 0; k < 4; k++) { const an = (k / 4) * Math.PI * 2 + Math.PI / 4; strut([cx + Math.cos(an) * 2.6, cy, cz + Math.sin(an) * 2.6], [cx + Math.cos(an) * R0, cy, cz + Math.sin(an) * R0], 0.85, "plate"); } // 11/22 바퀴살 굵게(0.45 → 0.85)
    for (let i = 0; i < N; i += 2) { const an = (i / N) * Math.PI * 2; GRP = 12; box(cx + Math.cos(an) * (R1 - 0.2) - 0.3, cx + Math.cos(an) * (R1 - 0.2) + 0.3, cy - half - 0.05, cy + half + 0.05, cz + Math.sin(an) * (R1 - 0.2) - 0.3, cz + Math.sin(an) * (R1 - 0.2) + 0.3, "glow"); }
    GRP = 0; PIV = [0, 0, 0];
  });
  loft([[-37, [[4.8, 6.1], [4.2, 7.2], [-4.2, 7.2], [-4.8, 6.1]]], [-8, [[3, 6.0], [2.4, 7.0], [-2.4, 7.0], [-3, 6.0]]]], "plate");
  slab([[-50, 4.4], [-40, 6.6], [-46, 14], [-51, 13.2]], 0.8, "y", 0, "steel");
  slab([[-30, -5.4], [-2, -5.6], [-22, -13.5], [-34, -12.2]], 0.9, "y", 0, "steel");
  for (const y of [-3.6, 0, 3.6]) { loft([[-59, [[y + 1.8, -1.6], [y + 1.8, 2.4], [y - 1.8, 2.4], [y - 1.8, -1.6]]], [-56, [[y + 1.4, -1.2], [y + 1.4, 2], [y - 1.4, 2], [y - 1.4, -1.2]]]], "dark"); box(-59.6, -59, y - 1.3, y + 1.3, -1.1, 1.9, "nozzle"); }
  pair((s) => { for (let x = -34; x <= 6; x += 3.4) { const w = 13.3; box(x, x + 1.2, s * (w * 0.78) - 0.15, s * (w * 0.78) + 0.15, 3.3, 3.9, "win"); } });

  // ── 진짜 포탑 넷(묶음 1~4 · 받침 가운데를 축으로 돌아감) ──
  TURRETS.forEach(([cx, cy, cz], ti) => {
    GRP = 1 + ti; PIV = [cx, cy, cz];
    loft([[cx - 3.4, [[cy + 3.2, cz], [cy + 3.2, cz + 0.8], [cy - 3.2, cz + 0.8], [cy - 3.2, cz]]], [cx + 3.4, [[cy + 3.2, cz], [cy + 3.2, cz + 0.8], [cy - 3.2, cz + 0.8], [cy - 3.2, cz]]]], "steel");
    loft([[cx - 3.2, [[cy + 2.9, cz + 0.8], [cy + 2.4, cz + 4.4], [cy - 2.4, cz + 4.4], [cy - 2.9, cz + 0.8]]], [cx + 3.2, [[cy + 2.2, cz + 0.8], [cy + 1.6, cz + 2.8], [cy - 1.6, cz + 2.8], [cy - 2.2, cz + 0.8]]]], "plate");
    for (const s of [-1, 1]) { box(cx + 2.6, cx + 12, cy + s * 1.15 - 0.45, cy + s * 1.15 + 0.45, cz + 1.7, cz + 2.6, "dark"); box(cx + 11.2, cx + 12.8, cy + s * 1.15 - 0.7, cy + s * 1.15 + 0.7, cz + 1.5, cz + 2.8, "steel"); }
    box(cx + 2.4, cx + 2.9, cy - 0.8, cy + 0.8, cz + 2.9, cz + 3.6, "warn");
    GRP = 0; PIV = [0, 0, 0];
  });

  // ── 타격점 — 뒤 갑판 장갑이 찢겨 노심이 드러남 ──
  const BZ = 6.2;
  box(-46, -36, -4.6, 4.6, BZ - 0.6, BZ, "dark");
  GRP = FLAG_GRP.core; box(-44.8, -37.2, -3.2, 3.2, BZ - 0.3, BZ + 1.8, "coreD"); box(-44, -38, -2.3, 2.3, BZ, BZ + 2.3, "coreM"); box(-42.6, -39.4, -1.4, 1.4, BZ + 0.3, BZ + 2.8, "core"); GRP = 0;
  for (const x of [-45, -41.7, -38.4]) box(x, x + 0.7, -4.4, 4.4, BZ + 1.9, BZ + 2.4, "dark");
  for (let k = 0; k < 5; k++) { const x = -46 + k * 2; box(x, x + 1, -5.3, -4.7, BZ + 1.5, BZ + 1.9, k % 2 ? "dark" : "warnY"); box(x, x + 1, 4.7, 5.3, BZ + 1.5, BZ + 1.9, k % 2 ? "warnY" : "dark"); }
  const shard = (p, th, mat) => { const n = norm(cross(sub(p[1], p[0]), sub(p[3], p[0]))), o = n.map((v) => v * th), B = p.map((q) => [q[0] + o[0], q[1] + o[1], q[2] + o[2]]); const faces = [p, B]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; faces.push([p[i], p[j], B[j], B[i]]); } add(faces, mat); };
  shard([[-46, -4.8, BZ + 1.6], [-41, -4.8, BZ + 1.7], [-40, -8.4, BZ + 5], [-45.6, -8, BZ + 4.4]], 0.45, "plate");
  shard([[-40, 4.8, BZ + 1.7], [-36, 4.8, BZ + 1.8], [-37, 8.6, BZ + 4.6], [-41, 8.2, BZ + 5.4]], 0.45, "plate");
  shard([[-36, -2.8, BZ + 1.8], [-36, 2.4, BZ + 1.8], [-32, 1.8, BZ + 4.4], [-32.4, -3.2, BZ + 5.2]], 0.45, "burnt");
  shard([[-46.2, 0.8, BZ + 1.5], [-46.2, 4.4, BZ + 1.5], [-49.4, 4, BZ + 3.8], [-49.8, 0.2, BZ + 3.3]], 0.45, "burnt");
  const crack = (pts, z) => { for (let i = 0; i < pts.length - 1; i++) strut([pts[i][0], pts[i][1], z], [pts[i + 1][0], pts[i + 1][1], z], 0.16, "crack"); };
  crack([[-34, -3], [-31.5, -1.8], [-29.8, -3.6], [-27, -2.4]], 7.45); crack([[28, -6.6], [31, -5.6], [33.6, -7], [37, -6]], 4.55);


  // ── 디테일판(12/23) — 겹친 장갑판 · 함교 층과 창 · 안테나 · 갑판 배관 · 고리 안쪽 기계. 구도 · 맞는 자리 · 포탑 · 노심은 그대로, 3D 판에만 붙는다 ──
  if (fine) {
    const lerp = (a, b, t) => a + (b - a) * t;
    const secAt = (T, x) => { let i = 0; while (i < T.length - 2 && x > T[i + 1][0]) i++; const A = T[i], B = T[i + 1], t = (x - A[0]) / (B[0] - A[0]); return A.map((v, k) => lerp(v, B[k], t)); };
    // 겉면에 덧댄 판 — face(x) = [아래 점, 위 점](y · z), v0~v1 높이 비율. 바깥 면을 조금 좁혀 비스듬한 모서리가 생김
    const tile = (face, x0, x1, v0, v1, th, mat, o = {}) => {
      const at = (x, v) => { const [a, c] = face(x); return [x, lerp(a[0], c[0], v), lerp(a[1], c[1], v)]; };
      const sl = o.slant || 0, q = [at(x0, v0), at(x1, v0), at(x1 - sl, v1), at(x0 - sl, v1)], c = [0, 1, 2].map((k) => (q[0][k] + q[1][k] + q[2][k] + q[3][k]) / 4);
      let n = norm(cross(sub(q[1], q[0]), sub(q[3], q[0]))); if (dot(n, sub(c, [c[0], o.yc || 0, o.zc || 0])) < 0) n = n.map((v) => -v);
      const bv = o.bevel ?? 0.4, up = q.map((p) => { const d = sub(c, p), l = Math.hypot(...d) || 1; return p.map((v, k) => v + (d[k] / l) * bv + n[k] * th); });
      const lo = q.map((p) => p.map((v, k) => v - n[k] * 0.2)), faces = [up]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; faces.push([lo[i], lo[j], up[j], up[i]]); } add(faces, mat);
    };
    pair((s) => {
      // 옆구리 — 위아래 두 줄 장갑판(길이 들쭉날쭉 · 뒤로 기운 이음새)
      const hi = (x) => { const [, w, t] = secAt(HULL, x); return [[s * w, 0], [s * w * 0.62, t * 0.82]]; }, lo = (x) => { const [, w, , bt] = secAt(HULL, x); return [[s * w, 0], [s * w * 0.42, -bt]]; };
      [[-45, -38], [-37.4, -27], [-26.4, -19], [-18.4, -7], [-6.4, 1], [1.6, 10], [10.6, 20]].forEach(([a, c], i) => { tile(hi, a, c, 0.13, i % 2 ? 0.62 : 0.8, 0.55, i % 3 === 1 ? "plate" : "steel", { slant: 1.4 }); });
      [[-44, -33], [-32.4, -24], [-23.4, -11], [-10.4, -2], [-1.4, 11]].forEach(([a, c], i) => { tile(lo, a, c, 0.12, 0.66, 0.5, i % 2 ? "steel" : "dark", { slant: -1.2 }); });
      // 옆구리 통풍 칸 — 짙은 칸 안에 살 다섯
      tile(hi, -25.4, -20, 0.24, 0.62, 0.75, "dark", { bevel: 0.2 });
      for (let k = 0; k < 5; k++) tile(hi, -25 + k * 1, -24.6 + k * 1, 0.28, 0.58, 1.0, "steel", { bevel: 0.05 });
      // 뱃머리 두 갈래 — 겹치는 등판 셋 · 바깥 옆판 · 안쪽 레일 받침
      const NB = [[18, 4.4, 4.6, 3.4], [40, 3.8, 3.8, 2.8], [56, 2.6, 2.6, 1.8], [70, 0.25, 0.3, 0.25]], yc = s * 7.2;
      const nout = (x) => { const [, w, t] = secAt(NB, x); return [[yc + s * w, 0.4], [yc + s * w * 0.62, 0.4 + t * 0.82]]; }, ntop = (x) => { const [, w, t] = secAt(NB, x); return [[yc + s * w * 0.62, 0.4 + t * 0.82], [yc, 0.4 + t]]; };
      [[22, 31, "steel"], [31.6, 40, "plate"], [40.6, 51, "steel"], [51.6, 58, "dark"]].forEach(([a, c, mt]) => tile(nout, a, c, 0.1, 0.86, 0.38, mt, { yc, zc: 0.4, slant: 1.2, bevel: 0.3 }));
      [[25, 33], [35, 42], [44, 50]].forEach(([a, c]) => tile(ntop, a, c, 0.1, 0.8, 0.35, "dark", { yc, zc: 0, bevel: 0.25 }));
      for (let x = 24; x <= 48; x += 6) box(x, x + 1.3, s * 2.7 - 0.5, s * 2.7 + 0.5, -1.4, 0.6, "steel"); // 레일 조임쇠
      // 포 꾸러미 — 허리띠 셋 · 등판
      const PD = [[-26, 1.6, 2, 1.6], [-8, 3.6, 3.8, 2.8], [12, 3, 3, 2.2], [30, 0.4, 0.5, 0.4]], py = s * 16;
      for (const x of [-15, 3.5, 13]) { const [, w, t, bt] = secAt(PD, x); loft([[x, hept(w + 0.4, t + 0.4, bt + 0.4, 1, py)], [x + 1.4, hept(w + 0.4, t + 0.4, bt + 0.4, 1, py)]], "dark"); }
      const pout = (x) => { const [, w, t] = secAt(PD, x); return [[py + s * w, 1], [py + s * w * 0.62, 1 + t * 0.82]]; };
      tile(pout, -13, -3, 0.1, 0.85, 0.35, "plate", { yc: py, zc: 1, bevel: 0.3 }); tile(pout, 5.5, 12, 0.1, 0.85, 0.35, "steel", { yc: py, zc: 1, bevel: 0.3 });
      strut([-7, s * 12.6, 2.6], [-7, s * 13.6, 2.4], 0.9, "dark"); strut([4, s * 11, 1.8], [4, s * 14, 2], 0.8, "dark"); // 몸통과 잇는 팔
      // 갑판 배관 — 등 양옆 굵은 관 둘 + 마디
      const pz = (x, y) => { const [, w, t] = secAt(HULL, x), k = Math.min(1, y / (w * 0.62)); return lerp(t, t * 0.82, k) + 0.25; };
      const PX = [-33, -22, -12, 0, 9]; for (let i = 0; i < PX.length - 1; i++) strut([PX[i], s * 7, pz(PX[i], 7)], [PX[i + 1], s * 7, pz(PX[i + 1], 7)], 0.32, "dark");
      for (const x of [-29, -16, -8, 4]) box(x, x + 1.2, s * 7 - 0.65, s * 7 + 0.65, pz(x, 7) - 0.4, pz(x, 7) + 0.6, "steel");
      // 배 밑 — 길쭉한 연료통과 매단 띠
      loft([[-34, 0.3], [-31, 1.5], [-16, 1.5], [-13, 0.4]].map(([x, r]) => [x, Array.from({ length: 6 }, (_, k) => [s * 5.4 + Math.cos((k / 6) * 6.2832) * r, -7.2 + Math.sin((k / 6) * 6.2832) * r])]), "steel");
      for (const x of [-29, -20]) box(x, x + 1, s * 5.4 - 1.75, s * 5.4 + 1.75, -8.9, -5.4, "dark");
    });
    // 함교 — 층 띠 둘 · 옆 창 두 줄 · 앞면 덧판 · 양옆 관측 날개 · 지붕 안테나 숲
    const BR = [[-34, 3, 9], [-26, 5.4, 15.5], [-18, 5, 14.5], [-10, 1.6, 8]];
    const bz = (x, v) => { const [, w, H] = secAt(BR, x); return [lerp(w, w * 0.75, v), 6.4 + H * 0.78 * v]; };
    for (const [z, th, X] of [[10.4, 0.5, [-31, -26, -18, -13.6]], [16.2, 0.6, [-26.6, -26, -18, -17.4]]]) for (const s of [1, -1]) for (let i = 0; i < 3; i++) {
      const wy = (x) => { const [, w, H] = secAt(BR, x); return lerp(w, w * 0.75, Math.min(1, (z - 6.4) / (H * 0.78))); }, a = wy(X[i]), c = wy(X[i + 1]);
      const lo = [[X[i], s * (a - 0.5), z], [X[i + 1], s * (c - 0.5), z], [X[i + 1], s * (c + th), z], [X[i], s * (a + th), z]], up = lo.map(([x, y, q]) => [x, y, q + 0.5]), F = [lo, up]; for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; F.push([lo[k], lo[j], up[j], up[k]]); } add(F, "dark");
    }
    for (const s of [1, -1]) {
      const side = (x) => { const a = bz(x, 0), c = bz(x, 1); return [[s * a[0], a[1]], [s * c[0], c[1]]]; }, o = { yc: 0, zc: 12 };
      tile(side, -25.6, -18.6, 0.42, 0.66, 0.4, "dark", { ...o, bevel: 0.15 }); for (let k = 0; k < 5; k++) tile(side, -25.1 + k * 1.3, -24.1 + k * 1.3, 0.47, 0.6, 0.52, "win", { ...o, bevel: 0.05 });
      tile(side, -30.5, -27, 0.4, 0.68, 0.35, "plate", { ...o, bevel: 0.25 }); tile(side, -17, -13.6, 0.4, 0.68, 0.35, "plate", { ...o, bevel: 0.25 });
      tile(side, -27.5, -20.5, 0.06, 0.27, 0.35, "steel", { ...o, bevel: 0.25 }); tile(side, -19.8, -14, 0.06, 0.27, 0.35, "plate", { ...o, bevel: 0.25 });
      for (let k = 0; k < 3; k++) tile(side, -26.4 + k * 2, -25.6 + k * 2, 0.12, 0.2, 0.5, "win", { ...o, bevel: 0.04 });
      // 관측 날개 — 팔 끝에 작은 방
      strut([-22, s * 4.4, 17.2], [-22, s * 8, 17.2], 0.45, "steel"); box(-23.6, -20.4, s * 8.6 - 0.9, s * 8.6 + 0.9, 16.4, 18.2, "plate"); box(-20.5, -20.2, s * 8.6 - 0.65, s * 8.6 + 0.65, 17.1, 17.7, "win");
      strut([-27.5, s * 2.6, 20.6], [-28.5, s * 3, 27], 0.16, "dark"); strut([-23, s * 1.8, 20.4], [-23, s * 1.8, 24], 0.14, "dark");
    }
    // 레이더 — 기둥 · 넓은 판 · 가로 막대 셋
    strut([-20.5, 0, 20], [-20.5, 0, 24.4], 0.4, "steel"); box(-20.9, -20.3, -3.4, 3.4, 23.6, 26, "dark"); for (const z of [24, 24.8, 25.6]) box(-20.3, -20, -3.2, 3.2, z - 0.12, z + 0.12, "steel"); box(-20.8, -20.2, -0.3, 0.3, 26, 27.2, "warn");
    // 등 — 앞 갑판 덮개 · 짧은 방공포 둘
    for (const [x, w] of [[14, 2.4], [18.4, 1.9]]) box(x, x + 3, -w, w, 4.4, 5.7 - (x - 14) * 0.12, "steel");
    pair((s) => { const x = 12.5, y = s * 5.6; box(x - 1.2, x + 1.2, y - 1, y + 1, 4.4, 5.8, "dark"); for (const d of [-0.4, 0.4]) strut([x + 0.8, y + d, 5.6], [x + 4.6, y + d, 6.7], 0.16, "steel"); });
    // 배 밑 등뼈
    loft([[-44, 1.2, -5.6, -7], [-30, 1.8, -6.3, -8.2], [-6, 1.6, -5.8, -7.4], [14, 0.7, -4.2, -5.2]].map(([x, w, z1, z0]) => [x, [[w, z1], [w * 0.6, z0], [-w * 0.6, z0], [-w, z1]]]), "dark");
    // 엔진 — 통 띠 · 뒤 꽃잎 / 고리 — 바깥 덮개 여덟 · 안쪽 코일 열여섯 · 살마다 누름대
    pair((s) => {
      const ny = s * 28, oc = (r) => Array.from({ length: 8 }, (_, k) => { const an = (k / 8) * Math.PI * 2 + Math.PI / 8; return [ny + Math.cos(an) * r, Math.sin(an) * r]; });
      for (const [x, r] of [[-57.4, 3.05], [-65.4, 2.65]]) loft([[x, oc(r)], [x + 0.9, oc(r)]], "dark");
      for (let k = 0; k < 6; k++) { const an = (k / 6) * Math.PI * 2, c = Math.cos(an), d = Math.sin(an); strut([-66.4, ny + c * 2.3, d * 2.3], [-69.8, ny + c * 1.75, d * 1.75], 0.34, "steel"); }
      const cx = -61, half = 1.6, seg = (a0, a1, r0, r1, h, mat) => { const P = (r, an, y) => [cx + r * Math.cos(an), ny + y, r * Math.sin(an)], A = [P(r0, a0, -h), P(r0, a0, h), P(r1, a0, h), P(r1, a0, -h)], B = [P(r0, a1, -h), P(r0, a1, h), P(r1, a1, h), P(r1, a1, -h)]; add([A, B, [A[0], A[1], B[1], B[0]], [A[1], A[2], B[2], B[1]], [A[2], A[3], B[3], B[2]], [A[3], A[0], B[0], B[3]]], mat); };
      GRP = 12; PIV = [cx, ny, 0]; const T = Math.PI * 2;
      for (let k = 0; k < 8; k++) { const a = ((k + 0.5) / 8) * T; seg(a - 0.24, a, 7.5, 9.75, half + 0.4, k % 2 ? "plate" : "steel"); seg(a, a + 0.24, 7.5, 9.75, half + 0.4, k % 2 ? "plate" : "steel"); }
      for (let k = 0; k < 16; k++) { const a = ((k + 0.5) / 16) * T; seg(a - 0.09, a + 0.09, 6.2, 6.9, 1.1, k % 4 === 0 ? "glow" : "dark"); }
      for (let k = 0; k < 4; k++) { const a = (k / 4) * T + Math.PI / 4, c = Math.cos(a), d = Math.sin(a), px = -d * 1.25, pz2 = c * 1.25; strut([cx + c * 3 + px, ny, d * 3 + pz2], [cx + c * 6.6 + px, ny, d * 6.6 + pz2], 0.3, "steel"); strut([cx + c * 3 + px, ny, d * 3 + pz2], [cx + c * 4.8 + px, ny, d * 4.8 + pz2], 0.5, "dark"); }
      GRP = 0; PIV = [0, 0, 0];
    });
    // 포탑 — 옆 덧판 · 뒤 탄약통(함께 돎)
    TURRETS.forEach(([x, y, z], ti) => { GRP = 1 + ti; PIV = [x, y, z]; for (const s of [-1, 1]) box(x - 2.2, x + 1.6, y + s * 2.95 - 0.3, y + s * 2.95 + 0.3, z + 1.1, z + 2.9, "steel"); box(x - 4.3, x - 3, y - 1.7, y + 1.7, z + 1, z + 3.4, "dark"); for (const s of [-1, 1]) box(x + 6, x + 8.4, y + s * 1.15 - 0.62, y + s * 1.15 + 0.62, z + 1.55, z + 2.75, "steel"); GRP = 0; PIV = [0, 0, 0]; });
  }

  // ── 엔진 불꽃(묶음 8 · 길이는 셰이더가 늘였다 줄임) — 바깥 시안 + 안쪽 흰 빛 ──
  for (const [x, y, z, r] of FLAMES) {
    GRP = FLAG_GRP.flame; PIV = [x, y, z];
    for (const [mat, rr, L] of [["flame", r * 1.15, 15], ["flameIn", r * 0.6, 9]]) {
      const N = 8, ring = Array.from({ length: N }, (_, k) => { const an = (k / N) * Math.PI * 2; return [x, y + Math.cos(an) * rr, z + Math.sin(an) * rr]; }), tip = [x - L, y, z];
      const faces = [ring.slice().reverse()]; for (let k = 0; k < N; k++) faces.push([ring[k], ring[(k + 1) % N], tip]);
      add(faces, mat);
    }
    GRP = 0; PIV = [0, 0, 0];
  }
  return parts;
}

// 삼각형 묶음 — 면마다 평평한 법선(바깥) · 재질 · 묶음 · 축 · 조각 가운데 · 면 번호
function toMesh(parts) {
  const P = [], N = [], M = [], G = [], V = [], C = [], F = [];
  let fid = 0;
  for (const p of parts) {
    for (const face of p.faces) {
      let n = [0, 0, 0]; for (let i = 0; i < face.length; i++) { const a = face[i], b = face[(i + 1) % face.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }
      const l = Math.hypot(n[0], n[1], n[2]); if (!(l > 1e-6)) continue; n = [n[0] / l, n[1] / l, n[2] / l];
      const fc = face.reduce((a, c) => [a[0] + c[0] / face.length, a[1] + c[1] / face.length, a[2] + c[2] / face.length], [0, 0, 0]);
      if (dot(n, sub(fc, p.cen)) < 0) n = [-n[0], -n[1], -n[2]];
      fid++;
      for (let t = 1; t < face.length - 1; t++) for (const q of [face[0], face[t], face[t + 1]]) { P.push(q[0], q[1], q[2]); N.push(n[0], n[1], n[2]); M.push(FLAG_MAT[p.mat]); G.push(p.grp); V.push(p.piv[0], p.piv[1], p.piv[2]); C.push(p.cen[0], p.cen[1], p.cen[2]); F.push(fid); }
    }
  }
  return { pos: new Float32Array(P), nrm: new Float32Array(N), mat: new Float32Array(M), grp: new Float32Array(G), piv: new Float32Array(V), cen: new Float32Array(C), fid: new Float32Array(F), count: P.length / 3 };
}

let mesh = null, meshFine = null;
// fine — 3D 판용 디테일 모형. 도트 그리기(bossFP)는 삼각형마다 셈하므로 가벼운 원래 모형을 쓴다
export const flagMesh = (fine) => (fine ? meshFine || (meshFine = toMesh(build(true))) : mesh || (mesh = toMesh(build(false))));
