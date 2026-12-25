// 📌 11/22 「고리의 문지기」로 바꿈(운영자 "눈깔 보스 디자인 바꾸기 · 1 고리의 문지기 · B 후광 칼날") — 예전 아몬드 눈 · 매끈 외피판은 .claude/mockups/season3/gl3d/models/bk-before-1122
// 📌 「지평선의 눈」 모형 — 11/20 운영자 "눈 디자인도 개별로고 걍 원형이고" → 11/15 처음 정한 결로 되돌림
//   블랙홀이 눈을 뜬다: 아몬드 모양 결정 눈꺼풀(각진 면) + 위아래 가시 + 양 끝 금빛 바늘 · 눈동자 = 블랙홀(광자 테) · 홍채 = 도는 금빛 강착 원반
//   11/20 밤 운영자 "보스전 모델링 · 아이콘 다 고퀄리티로" → 결정 눈꺼풀은 면마다 들쭉날쭉(깎은 흑요석) · 가시는 세모 결정 조각(길이 · 기울기 · 굵기 제각각 + 사이 잔가시)
//     · 금빛 바늘은 깃 고리 달린 금속(칠하는 금색 19) — 그리기 규칙은 boss3d FS_FLAG 묶음 20~23
//   좌표: x 오른쪽 · y 위 · z 앞(나를 봄) · 단위 = 눈 반지름(boss3d 가 EYE_R 배로 키움)
//   묶음 20 눈꺼풀 껍데기(앞쪽 구멍은 셰이더가 뚫음 · 안쪽 뒷면 = 흰자 자리) · 21 홍채 판 · 22 가시 · 23 금빛 바늘
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const hsh = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export const EYE_W = 1.6, EYE_H = 0.62, EYE_D = 0.55, IRIS_R = 0.42, IRIS_Z = 0.22;
const taper = (u) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 1.8)), 0.7);
// 눈꺼풀 구멍(앞에서 본 아몬드) — 셰이더와 같은 식
export const holeH = (x, open) => 0.3 * open * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / (EYE_W * 0.9), 1.8)), 0.8);

// 11/22 시안 「고리의 문지기」 — 운영자 "눈깔 보스 디자인 바꾸기 · 1 고리의 문지기"
//   가운데 검은 눈알(매끈 · 앞 구멍에 블랙홀 홍채) + 금테 / 둘레 고리 셋(반지름 1.0 · 1.32 · 1.64)이 자이로스코프처럼 각자 다른 축으로 돎(VS 묶음 28~30 · uGate 1 = 셋 다 정면으로 겹쳐 「문」)
//   고리 앞뒤 납작한 면 = 짙은 남보라 법랑 + 박힌 작은 눈 · 금빛 룬, 안쪽 · 바깥 둘레 = 금속 금 / 뒤쪽 후광 결정 가시 12
export function eyeMesh() {
  const parts = [];
  const add = (faces, mat, grp, cen, vn = null, one = 0) => parts.push({ faces, mat, grp, cen: cen || [0, 0, 0], vn, one });
  // 12/23 돌림판 — (반지름, z) 선을 축 z 로 돌린 띠. 마디마다 꺾인 면이라 비친 빛이 층층이 갈라진다
  const lathe = (pts, M, grp, id, sg = 1) => {
    const f = [], nn = [], sn = pts.slice(1).map(([r1, z1], i) => { const [r0, z0] = pts[i], l = Math.hypot(r1 - r0, z1 - z0) || 1; return [(-(z1 - z0) / l) * sg, ((r1 - r0) / l) * sg]; });
    const mixN = (i, j) => { const a = sn[i], b = sn[j] || a, x = a[0] + b[0] * 0.9, z = a[1] + b[1] * 0.9, l = Math.hypot(x, z) || 1; return [x / l, z / l]; }; // 이웃 면과 빛을 이어 네모 조각으로 끊기지 않게
    for (let i = 0; i < pts.length - 1; i++) {
      const [r0, z0] = pts[i], [r1, z1] = pts[i + 1], n0 = mixN(i, i - 1), n1 = mixN(i, i + 1);
      for (let k = 0; k < M; k++) {
        const a0 = (k / M) * Math.PI * 2, a1 = ((k + 1) / M) * Math.PI * 2, P = (r, an, z) => [Math.cos(an) * r, Math.sin(an) * r, z], N = (an, q) => [Math.cos(an) * q[0], Math.sin(an) * q[0], q[1]];
        f.push([P(r0, a0, z0), P(r0, a1, z0), P(r1, a1, z1)], [P(r0, a0, z0), P(r1, a1, z1), P(r1, a0, z1)]); nn.push([N(a0, n0), N(a1, n0), N(a1, n1)], [N(a0, n0), N(a1, n1), N(a0, n1)]);
      }
    }
    add(f, 19, grp, [0, 0, 0], nn, id);
  };
  // 눈알 — 반지름 0.62 구, 앞(+z) 홍채 자리는 비움(홍채 판이 막음)
  const RB = 0.62, IR = 0.4, zc = Math.sqrt(RB * RB - IR * IR), NT = 48, NP = 64, ball = [], ballN = [], th0 = Math.asin(IR / RB);
  const S = (th, ph) => [RB * Math.sin(th) * Math.cos(ph), RB * Math.sin(th) * Math.sin(ph), RB * Math.cos(th)];
  for (let i = 0; i < NT; i++) for (let j = 0; j < NP; j++) {
    const t0 = th0 + ((Math.PI - th0) * i) / NT, t1 = th0 + ((Math.PI - th0) * (i + 1)) / NT, p0 = (j / NP) * Math.PI * 2, p1 = ((j + 1) / NP) * Math.PI * 2;
    const a = S(t0, p0), b = S(t1, p0), c = S(t1, p1), d = S(t0, p1), nn = (v) => [v[0] / RB, v[1] / RB, v[2] / RB];
    ball.push([a, b, c], [a, c, d]); ballN.push([nn(a), nn(b), nn(c)], [nn(a), nn(c), nn(d)]);
  }
  add(ball, 18, 27, [0, 0, 0], ballN, 470);
  // 홍채 판(블랙홀) — 구멍 테에 딱 맞게
  const disc = []; for (let k = 0; k < 64; k++) { const an = (k / 64) * Math.PI * 2; disc.push([Math.cos(an) * IR, Math.sin(an) * IR, zc - 0.004]); }
  add([disc], 5, 21, [0, 0, zc - 1]);
  // 홍채 금테 — 구멍 둘레 두툼한 고리
  lathe([[IR - 0.005, zc - 0.02], [IR - 0.005, zc + 0.03], [IR + 0.008, zc + 0.044], [IR + 0.026, zc + 0.044], [IR + 0.034, zc + 0.026], [IR + 0.046, zc + 0.026], [IR + 0.054, zc + 0.034], [IR + 0.068, zc + 0.026], [IR + 0.092, zc - 0.06]], 72, 26, 471);
  // 금테에서 눈알을 움켜쥔 발톱 12(긴 것 · 짧은 것 번갈아) — 가운데 등줄이 솟음
  for (let k = 0; k < 12; k++) {
    const ph = (k / 12) * Math.PI * 2 + Math.PI / 12, t0 = 0.86, len = k % 2 ? 0.24 : 0.44, wd = k % 2 ? 0.034 : 0.05, SG = 4, f = [];
    const Q = (u, s, up) => { const th = t0 + len * u, r = RB + up, p2 = ph + (s * wd * (1 - u * u)) / Math.sin(th) / RB; return [r * Math.sin(th) * Math.cos(p2), r * Math.sin(th) * Math.sin(p2), r * Math.cos(th)]; };
    for (let i = 0; i < SG; i++) { const u0 = i / SG, u1 = (i + 1) / SG, h0 = 0.03 * (1 - u0 * 0.8), h1 = 0.03 * (1 - u1 * 0.8); for (const s of [-1, 1]) f.push([Q(u0, s, 0), Q(u1, s, 0), Q(u1, 0, h1)], [Q(u0, s, 0), Q(u1, 0, h1), Q(u0, 0, h0)]); }
    add(f, 19, 26, [0, 0, 0], null, 0);
  }
  // 고리 셋 — XY 평면(축 z)에 만들고 VS 가 돌림. 납작한 앞뒤 면(재질 18 · 법랑) + 안 · 바깥 둘레(재질 19 · 금)
  const ring = (R, w, h, grp, id) => {
    const M = 128, flat = [], flatN = [], wi = w * 0.9;
    for (let k = 0; k < M; k++) {
      const a0 = (k / M) * Math.PI * 2, a1 = ((k + 1) / M) * Math.PI * 2, P = (r, an, z) => [Math.cos(an) * r, Math.sin(an) * r, z];
      for (const z of [h, -h]) { const nz = [0, 0, Math.sign(z)]; flat.push([P(R - wi, a0, z), P(R + wi, a0, z), P(R + wi, a1, z)], [P(R - wi, a0, z), P(R + wi, a1, z), P(R - wi, a1, z)]); flatN.push([nz, nz, nz], [nz, nz, nz]); }
    }
    add(flat, 18, grp, [0, 0, 0], flatN, id);
    // 12/23 둘레 — 모서리를 깎고 가운데 홈을 팜(겉 치수 R ± w · ± h 는 그대로 = 맞는 판정 그대로)
    const pf = [[wi, h], [w, h * 0.6], [w, h * 0.34], [w - 0.016, h * 0.2], [w - 0.016, -h * 0.2], [w, -h * 0.34], [w, -h * 0.6], [wi, -h]];
    lathe(pf.map(([r, z]) => [R + r, z]), M, grp, id + 1, 1); lathe(pf.map(([r, z]) => [R - r, z]), M, grp, id + 1, -1);
    // 죔쇠 — 작은 눈과 눈 사이마다 고리를 감싼 금 매듭 + 가운데 징
    const N = grp === 28 ? 6 : grp === 29 ? 8 : 10;
    for (let k = 0; k < N; k++) {
      const an = ((k + 0.5) / N) * Math.PI * 2, cs = Math.cos(an), sn = Math.sin(an), W = w + 0.017, H = h + 0.013, bv = 0.02;
      const Q = (r, z, s) => [cs * (R + r) - sn * s, sn * (R + r) + cs * s, z];
      const oct = [[W - bv, H], [W, H - bv], [W, -H + bv], [W - bv, -H], [-W + bv, -H], [-W, -H + bv], [-W, H - bv], [-W + bv, H]];
      for (const [s0, s1, g] of [[-0.036, -0.016, 1], [-0.016, 0.016, 0.93], [0.016, 0.036, 1]]) {
        const f = [], O = oct.map(([r, z]) => [r * g, z * g]);
        for (let i = 0; i < 8; i++) { const a = O[i], b = O[(i + 1) % 8]; f.push([Q(a[0], a[1], s0), Q(b[0], b[1], s0), Q(b[0], b[1], s1), Q(a[0], a[1], s1)]); }
        if (g === 1) f.push(O.map(([r, z]) => Q(r, z, s0)), O.map(([r, z]) => Q(r, z, s1)));
        add(f, 19, grp, [0, 0, 0]);
      }
      for (const z of [1, -1]) { const b = 0.03, zb = z * H * 0.92, tp = Q(0, z * (H + 0.016), 0), c4 = [Q(b, zb, 0), Q(0, zb, b), Q(-b, zb, 0), Q(0, zb, -b)]; add([0, 1, 2, 3].map((i) => [c4[i], c4[(i + 1) % 4], tp]), 19, grp, [0, 0, 0]); }
    }
  };
  ring(1.0, 0.075, 0.045, 28, 480); ring(1.32, 0.07, 0.04, 29, 482); ring(1.64, 0.065, 0.035, 30, 484);
  // 뒤쪽 후광 — 결정 가시 12(눈알 뒤에서 바깥으로 · 길이 들쭉날쭉)
  const shard = (base, dir, len, w, twist) => {
    const out = nrm(dir), side = nrm(cross(out, [0, 0, 1])), up = nrm(cross(side, out));
    const tip = [base[0] + out[0] * len, base[1] + out[1] * len, base[2] + out[2] * len];
    const b = [0, 1, 2].map((k) => { const an = twist + (k / 3) * Math.PI * 2, cs = Math.cos(an) * w, sn = Math.sin(an) * w * 0.75; return [base[0] + side[0] * cs + up[0] * sn, base[1] + side[1] * cs + up[1] * sn, base[2] + side[2] * cs + up[2] * sn]; });
    const faces = []; for (let k = 0; k < 3; k++) faces.push([b[k], b[(k + 1) % 3], tip]); faces.push([b[2], b[1], b[0]]);
    add(faces, 18, 22, base);
  };
  // 후광(11/22 운영자 B 후광 칼날 · "연결 되는 부분이 너무 어색함") — 눈알 뒤에 금빛 받침 고리를 끼우고(안쪽 테가 눈알에 딱 맞음) 칼날 16이 받침 고리 바깥 테에서 뻗음 · 묶음 31(고정)
  { const zc0 = -0.42, rin = Math.sqrt(RB * RB - zc0 * zc0) - 0.004, rout = 0.7;
    lathe([[rin, zc0 + 0.022], [rin + 0.03, zc0 + 0.036], [rin + 0.06, zc0 + 0.036], [rin + 0.07, zc0 + 0.02], [rout - 0.07, zc0 + 0.012], [rout - 0.06, zc0 + 0.028], [rout - 0.02, zc0 + 0.024], [rout, zc0 + 0.004], [rout, zc0 - 0.044], [rout - 0.02, zc0 - 0.056], [rin, zc0 - 0.022]], 72, 31, 490);
    // 12/23 칼날 16 — 등줄이 솟은 네모뿔 결정(허리가 굵고 끝이 빠짐) + 뿌리 물림쇠. 자리 · 길이는 그대로
    for (let k = 0; k < 16; k++) {
      const an = (k / 16) * Math.PI * 2 + Math.PI / 16, L = k % 2 ? 0.98 : 1.26, w = k % 2 ? 0.046 : 0.064, cs = Math.cos(an), sn = Math.sin(an), tx = -sn, ty = cs, r0 = rout - 0.05;
      const Q = (r, s, dz) => [cs * r + tx * s, sn * r + ty * s, zc0 - 0.02 - (r - r0) * 0.2 + dz];
      const st = [[0, 0.62, 0.02], [0.2, 1.05, 0.034], [0.56, 0.6, 0.022], [1, 0, 0]].map(([u, a, t]) => [r0 + (L - r0) * u, w * a, t]);
      const f = [];
      for (let i = 0; i < 3; i++) { const [ra, wa, ta] = st[i], [rb, wb, tb] = st[i + 1]; for (const s of [-1, 1]) for (const z of [-1, 1]) f.push(i < 2 ? [Q(ra, s * wa, 0), Q(rb, s * wb, 0), Q(rb, 0, z * tb), Q(ra, 0, z * ta)] : [Q(ra, s * wa, 0), Q(rb, 0, 0), Q(ra, 0, z * ta)]); }
      add(f, 19, 31, Q(r0, 0, 0));
      const c = [], ww = w * 0.95, tt = 0.036, rr = [r0 - 0.02, r0 + 0.045], V8 = []; for (const r of rr) for (const s of [-1, 1]) for (const z of [-1, 1]) V8.push(Q(r, s * ww * (r === rr[1] ? 0.8 : 1), z * tt));
      for (const q of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) c.push(q.map((i) => V8[i]));
      add(c, 19, 31, Q(r0, 0, 0));
    }
  }
  // 메시로
  const Pp = [], Nn = [], Mt = [], G = [], V = [], C = [], F = [];
  let fid = 400;
  for (const p of parts) {
    const pc = p.faces.flat().reduce((a, c, _, arr) => [a[0] + c[0] / arr.length, a[1] + c[1] / arr.length, a[2] + c[2] / arr.length], [0, 0, 0]);
    p.faces.forEach((face, fi) => {
      let n = [0, 0, 0]; for (let i = 0; i < face.length; i++) { const a = face[i], b = face[(i + 1) % face.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }
      const l = Math.hypot(n[0], n[1], n[2]); if (!(l > 1e-9)) return; n = [n[0] / l, n[1] / l, n[2] / l];
      const fc = face.reduce((a, c) => [a[0] + c[0] / face.length, a[1] + c[1] / face.length, a[2] + c[2] / face.length], [0, 0, 0]);
      const ref = p.grp === 21 ? [0, 0, -10] : pc;
      if (dot(n, sub(fc, ref)) < 0) n = [-n[0], -n[1], -n[2]];
      fid++;
      const vns = p.vn ? p.vn[fi] : null, id = p.one || fid;
      for (let t = 1; t < face.length - 1; t++) for (const vi of [0, t, t + 1]) { const q = face[vi], nn = vns ? vns[vi] : n; Pp.push(q[0], q[1], q[2]); Nn.push(nn[0], nn[1], nn[2]); Mt.push(p.mat); G.push(p.grp); V.push(0, 0, 0); C.push(p.cen[0], p.cen[1], p.cen[2]); F.push(id); }
    });
  }
  return { pos: new Float32Array(Pp), nrm: new Float32Array(Nn), mat: new Float32Array(Mt), grp: new Float32Array(G), piv: new Float32Array(V), cen: new Float32Array(C), fid: new Float32Array(F), count: Pp.length / 3 };
}

// 고리 셋(묶음 28~30) — boss3d VS_FLAG 와 같은 식: 모형에서 XY 평면(축 z)에 만든 고리를 평면 안의 축(시간에 따라 천천히 도는 축)을 중심으로 굴림 · gate 1 = 셋 다 정면(축 z)으로 겹침
//   BossFight 가 탄이 고리에 맞는지 셀 때 씀(그림과 맞는 판정이 같은 각도)
export const RINGS = [
  { R: 1.0, w: 0.075, h: 0.045, ax: [0, 1, 0], sp: 0.55, ph: 0.9 },
  { R: 1.32, w: 0.07, h: 0.04, ax: [1, 0, 0], sp: -0.42, ph: 2.1 },
  { R: 1.64, w: 0.065, h: 0.035, ax: [0.7071, 0.7071, 0], sp: 0.33, ph: 4 },
];
export function ringNormal(i, t, gate = 0) {
  const r = RINGS[i], a0 = t * 0.11 * (i + 1), c0 = Math.cos(a0), s0 = Math.sin(a0);
  const ax = [r.ax[0] * c0 - r.ax[1] * s0, r.ax[0] * s0 + r.ax[1] * c0, r.ax[2]];
  const T = Math.PI * 2, aw = (((t * r.sp + r.ph) % T) + T) % T, an = aw + ((aw > Math.PI ? T : 0) - aw) * gate, c = Math.cos(an), s = Math.sin(an), v = [0, 0, 1]; // boss3d VS 와 같은 식(한 바퀴 안으로 접고 가까운 쪽으로)
  const cr = cross(ax, v), d = dot(ax, v);
  return [v[0] * c + cr[0] * s + ax[0] * d * (1 - c), v[1] * c + cr[1] * s + ax[1] * d * (1 - c), v[2] * c + cr[2] * s + ax[2] * d * (1 - c)];
}

// 📌 11/22 새 패턴(운영자 "고리를 적극 활용") — boss3d VS 와 같은 순서로 고리 위 점(모형 좌표): 굴림(축 · 각 · 문) → 납작(지평선 흡입: XZ 판에 누워 빠르게 돎) → 포신(심연 포격: +z 로 줄 섬)
export const RG_FLAT_SP = [2.6, -3.1, 3.6], RG_BARREL = [1.4, 2.5, 3.6], RING_EYES = [6, 8, 10];
const rotA3 = (v, ax, an) => { const c = Math.cos(an), s = Math.sin(an), cr = cross(ax, v), d = dot(ax, v); return [v[0] * c + cr[0] * s + ax[0] * d * (1 - c), v[1] * c + cr[1] * s + ax[1] * d * (1 - c), v[2] * c + cr[2] * s + ax[2] * d * (1 - c)]; };
export function ringPose(i, t, gate = 0) { const r = RINGS[i], a0 = t * 0.11 * (i + 1), c0 = Math.cos(a0), s0 = Math.sin(a0), ax = [r.ax[0] * c0 - r.ax[1] * s0, r.ax[0] * s0 + r.ax[1] * c0, r.ax[2]], T = Math.PI * 2, aw = (((t * r.sp + r.ph) % T) + T) % T; return { ax, an: aw + ((aw > Math.PI ? T : 0) - aw) * gate }; }
export function ringPoint(i, a, t, gate = 0, flat = 0, barrel = 0) {
  const r = RINGS[i], p0 = [Math.cos(a) * r.R, Math.sin(a) * r.R, 0], { ax, an } = ringPose(i, t, gate);
  let p = rotA3(p0, ax, an);
  if (flat > 0) { const sp = t * RG_FLAT_SP[i], c = Math.cos(sp), s = Math.sin(sp), q = [p0[0], -p0[2], p0[1]], qf = [q[0] * c - q[2] * s, q[1], q[0] * s + q[2] * c]; p = [0, 1, 2].map((k) => p[k] + (qf[k] - p[k]) * flat); }
  if (barrel > 0) p = [p[0], p[1], p[2] + barrel * RG_BARREL[i]];
  return p;
}
// 납작 · 포신까지 넣은 고리 법선 · 가운데(장갑 맞힘용)
export function ringFrame(i, t, gate = 0, flat = 0, barrel = 0) { const n0 = ringNormal(i, t, gate), n = [n0[0] * (1 - flat), n0[1] * (1 - flat) + flat, n0[2] * (1 - flat)], l = Math.hypot(...n) || 1; return { n: [n[0] / l, n[1] / l, n[2] / l], c: [0, 0, barrel * RG_BARREL[i]] }; }
