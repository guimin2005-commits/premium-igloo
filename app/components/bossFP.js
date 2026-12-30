// 📌 보스 「문지기」 1인칭 그리기 — 도트(11/15 운영자 "이대로 만들어 · 틀은 없어도 · 도트 형식이어도 돼 게임이니까")
//   3D 장면(기함 모형 · 눈 · 탄 · 잔해)을 낮은 해상도 판에 그리고 정수 배로 키운다 → 모든 것이 같은 도트 크기
//   기함은 모형 조각을 직접 칸칸이 칠한다(깊이 판 + 면이 바뀌는 자리 짙은 이음선 — 승인된 기함 세 각도 그림과 같은 결)
//   흐린 번짐 · 광택 그라데이션 없음: 평평한 색 + 또렷한 테, 사라짐 · 그늘은 바둑 점
import { landF } from "./bossGun3D";
import { flagMesh, FLAG_PTS } from "./bossFlagModel";
import { FX_MESH_KINDS, FX_OVER_KINDS } from "./boss3dFx";

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bay = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
const rnd = (a, b) => a + Math.random() * (b - a);
export const V3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]), norm: (a) => { const n = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / n, a[1] / n, a[2] / n]; },
};
export const PAL = {
  ink: "#05040c", edge: "#07070f",
  cy: "#00f0ff", cyL: "#c8feff", cyM: "#7fe9ff", cyD: "#0b6f86", cyO: "#043b48",
  vio: "#7d4fc0", vioL: "#b98cff", vioW: "#f1e4ff", vioO: "#1a0b33",
  mag: "#ff5fae", magL: "#ffd0e8", magD: "#c23a80", magO: "#3a0820",
  gold: "#ffc35a", goldD: "#e8892e", goldO: "#2a1204", cream: "#fff6dc",
  smoke: "#3b1e54", smokeD: "#24133f",
};
// 기함 재질 — 빛 세기 다섯 단(flagship3d.mjs 와 같은 색)
const MAT = {
  steel: ["#565c78", "#454b65", "#363b53", "#292d42", "#1c1f31"],
  plate: ["#dcd9e8", "#bdbacd", "#9b98b0", "#7a7790", "#5c5a72"],
  dark: ["#2a2e44", "#22263a", "#1b1e30", "#151726", "#0f111d"],
  glow: ["#c8f6ff", "#c8f6ff", "#7fe9ff", "#7fe9ff", "#7fe9ff"],
  rail: ["#7fe9ff", "#7fe9ff", "#3c8fb0", "#3c8fb0", "#3c8fb0"],
  nozzle: ["#5a3d8a", "#4a2f78", "#3d2466", "#2f1b52", "#24133f"],
  warn: ["#ff8a8a", "#ff6a6a", "#e04848", "#e04848", "#b03030"],
  hot: ["#ffd0e8", "#ff8ac4", "#ff5fae", "#ff5fae", "#c23a80"],
  crystal: ["#f1e4ff", "#c6a2ff", "#9a6ee0", "#6d3fb0", "#3d1f63"],
  gold: ["#fff3c2", "#ffc35a", "#ffb03a", "#e8892e", "#c2410c"],
};
const pack = (h) => { const r = parseInt(h.slice(1, 3), 16), g = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16); return (255 << 24) | (b << 16) | (g << 8) | r; };
const MATP = Object.fromEntries(Object.entries(MAT).map(([k, v]) => [k, v.map(pack)]));
const EDGE = pack(PAL.edge);
// 기함 모형(flag5 승인안 · bossFlagModel) — WebGL2 가 없을 때만 도트로 칠함. 재질 번호 → 도트 색 이름
const FMAT = ["steel", "plate", "dark", "nozzle", "dark", "glow", "rail", "warn", "gold", "hot", "glow", "gold", "gold", "gold", "glow", "glow"];
export const FLAG_S = 3; // 세계 / 모형
const LIGHT = V3.norm([-0.5, 0.75, -0.45]);

// 화면 → 키우는 배수(기기 픽셀). PC 1440×900 → 2(판 720×450) · 폰 390 폭 dpr 2~3 → 2~3(판 390 폭)
export const pixelScale = (dw, dh, phone) => Math.max(1, Math.round(Math.min(dw, dh) / (phone ? 390 : 450)));

// 카메라 — 내 자리에서 보스를 바라봄
//   up — 내 머리 위 방향(공 모양으로 돌면 위아래가 뒤집힐 수 있어 따로 들고 다닌다)
export function camBasis(pos, target, up = [0, 1, 0]) {
  const F = V3.norm(V3.sub(target, pos));
  let r = V3.cross(up, F);
  if (V3.len(r) < 1e-4) r = V3.cross([0, 0, 1], F);
  const Rt = V3.norm(r), Up = V3.cross(F, Rt);
  return { C: pos, F, Rt, Up };
}
// 모형 좌표 → 세계(보스 자리 · 머리 방향 yaw)
// 모형 좌표 → 세계(보스 자리 · 머리 방향 yaw · 들림 pitch)
export const flagWorld = (b, q) => {
  const sy = Math.sin(b.yaw), cy = Math.cos(b.yaw), sp = Math.sin(b.pitch || 0), cp = Math.cos(b.pitch || 0), sr = Math.sin(b.roll || 0), cr = Math.cos(b.roll || 0);
  const fx = sy * cp, fy = sp, fz = cy * cp, lx0 = -cy, ly0 = 0, lz0 = sy, ux0 = -sy * sp, uy0 = cp, uz0 = -cy * sp;
  // 11/19 기울기(roll) — 왼쪽 · 위 축을 앞 축 둘레로 돌림
  const lx = lx0 * cr + ux0 * sr, ly = ly0 * cr + uy0 * sr, lz = lz0 * cr + uz0 * sr, ux = ux0 * cr - lx0 * sr, uy = uy0 * cr - ly0 * sr, uz = uz0 * cr - lz0 * sr;
  return [b.x + (fx * q[0] + lx * q[1] + ux * q[2]) * FLAG_S, b.y + (fy * q[0] + ly * q[1] + uy * q[2]) * FLAG_S, b.z + (fz * q[0] + lz * q[1] + uz * q[2]) * FLAG_S];
};

const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const RGB = {};
const rgb = (h) => RGB[h] || (RGB[h] = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
function bake(w, h, fn, ol) {
  const c = mk(w, h), x = c.getContext("2d"), im = x.createImageData(w, h), d = im.data, on = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const col = fn(i + 0.5 - w / 2, j + 0.5 - h / 2, i, j); if (!col) continue; const [r, g, b] = rgb(col), p = (j * w + i) * 4; d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255; on[j * w + i] = 1; }
  if (ol) { const [r, g, b] = rgb(ol); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if (on[j * w + i]) continue; if ((i > 0 && on[j * w + i - 1]) || (i < w - 1 && on[j * w + i + 1]) || (j > 0 && on[(j - 1) * w + i]) || (j < h - 1 && on[(j + 1) * w + i])) { const p = (j * w + i) * 4; d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255; } } }
  x.putImageData(im, 0, 0);
  return c;
}
const rots = (n, w, h, fn, ol) => Array.from({ length: n }, (_, k) => { const a = (k / n) * TAU, s = Math.sin(a), c = Math.cos(a); return bake(w, h, (x, y, i, j) => fn(x * s - y * c, x * c + y * s, i, j), ol); });

function makeSprites() {
  const P = PAL;
  // 동그란 탄 — 반지름 1~22 도트(멀수록 작게)
  const orbSet = (o, m, l, c) => Array.from({ length: 23 }, (_, R) => { const r = Math.max(1, R), sz = r * 2 + 3; return bake(sz, sz, (x, y) => { const d = Math.hypot(x, y); if (d > r + 0.3) return null; if (r <= 1) return l; if (d < r * 0.36) return c; if (d < r * 0.68) return l; return x + y < -r * 0.8 ? l : m; }, r >= 2 ? o : null); });
  const S = {
    orbV: orbSet(P.vioO, P.vio, P.vioL, P.vioW),
    orbM: orbSet(P.magO, P.magD, P.mag, P.magL),
    orbG: Array.from({ length: 23 }, (_, R) => { const r = Math.max(1, R), sz = r * 2 + 3; return bake(sz, sz, (x, y) => { const d = Math.hypot(x, y); if (d > r + 0.3) return null; if (r <= 1) return P.gold; if (d < r * 0.42) return P.ink; if (d < r * 0.6) return P.cream; if (d < r * 0.84) return P.gold; return P.goldD; }, r >= 2 ? P.goldO : null); }),
    shard: rots(16, 27, 27, (al, pe) => { const A = Math.abs(al); if (A > 10.5) return null; const w = A > 3 ? (4.6 * (10.5 - A)) / 7.5 : 4.6; if (Math.abs(pe) > w) return null; if (pe < -0.7) return al > 4 ? P.vioW : "#c6a2ff"; if (pe > 0.7) return "#6d3fb0"; return "#9a6ee0"; }, P.vioO),
    spark: [3, 2, 1].map((L) => bake(9, 9, (x, y) => { const ax = Math.abs(x), ay = Math.abs(y); if (!((ax < 0.6 && ay < L + 0.5) || (ay < 0.6 && ax < L + 0.5))) return null; return ax + ay < 1 ? "#ffffff" : ax + ay < L ? P.cyL : P.cy; })),
    sparkG: [3, 2, 1].map((L) => bake(9, 9, (x, y) => { const ax = Math.abs(x), ay = Math.abs(y); if (!((ax < 0.6 && ay < L + 0.5) || (ay < 0.6 && ax < L + 0.5))) return null; return ax + ay < 1 ? "#ffffff" : ax + ay < L ? P.cream : P.gold; })),
    cross: bake(27, 27, (x, y) => { const d = Math.hypot(x, y), ax = Math.abs(x), ay = Math.abs(y); if (d < 1) return P.cyL; if (Math.abs(d - 7) < 0.75 && ax > 2.5 && ay > 2.5) return P.cy; if ((ax < 0.6 && ay > 9 && ay < 12.5) || (ay < 0.6 && ax > 9 && ax < 12.5)) return P.cy; return null; }, P.cyO),
    lock: [0, 1].map((f) => bake(31, 31, (x, y) => { const ax = Math.abs(x), ay = Math.abs(y), k = 12 - f * 3; if (((ax > k - 1 && ax < k + 1 && ay > 4 && ay < k + 1) || (ay > k - 1 && ay < k + 1 && ax > 4 && ax < k + 1))) return P.mag; if (Math.hypot(x, y) < 1.6) return P.magL; return null; }, P.magO)),
    // 약점 꺾쇠(금색) · 장갑 불꽃(회색)
    wk: [0, 1].map((f) => bake(31, 31, (x, y) => { const ax = Math.abs(x), ay = Math.abs(y), k = 12 - f * 2; if ((ax > k - 1 && ax < k + 1 && ay > 5 && ay < k + 1) || (ay > k - 1 && ay < k + 1 && ax > 5 && ax < k + 1)) return ax > k - 0.2 || ay > k - 0.2 ? P.gold : P.cream; return null; }, P.goldO)),
    sparkA: [3, 2, 1].map((L) => bake(9, 9, (x, y) => { const ax = Math.abs(x), ay = Math.abs(y); if (!((ax < 0.6 && ay < L + 0.5) || (ay < 0.6 && ax < L + 0.5))) return null; return ax + ay < 1 ? "#ffffff" : ax + ay < L ? "#c9c5e2" : "#8a86ad"; })),
    // 눈 뒷모습 — 짙은 살 덩이 + 핏줄 + 가운데 붉은 신경 덩어리(뛰는 두 장)
    eyeBack: [0, 1].map((ph) => bake(103, 71, (x, y, i, j) => {
      const ex = x / 50, ey = y / 34, e = ex * ex + ey * ey; if (e > 1) return null;
      const kd = Math.hypot(x, y * 1.25), kr = ph ? 13 : 11;
      if (kd < kr * 0.45) return "#ffd0dc"; if (kd < kr) return "#ff3d5a"; if (kd < kr + 4) return bay(i, j) < 0.5 ? "#9a1c3c" : "#5a0f2a";
      const an = Math.atan2(y, x), r = Math.sqrt(e);
      if (r > 0.28 && Math.abs(Math.sin(an * 6 + r * 7 + (ph ? 0.3 : 0))) < 0.1 + 0.08 * (1 - r)) return r < 0.7 ? "#b02a4c" : "#6a1638";
      const lit = -ey * 0.6 - ex * 0.3 + (1 - r) * 0.5;
      return lit > 0.55 ? "#3a2058" : lit > 0.2 ? (bay(i, j) < lit ? "#3a2058" : "#24133c") : lit > -0.2 ? "#24133c" : "#160b26";
    }, P.ink)),
    // 수리 키트 — 흰 판 위 초록 십자(작은 상자) · 화면 밖이면 초록 화살
    kit: bake(15, 15, (x, y) => { const ax = Math.abs(x), ay = Math.abs(y); if (ax > 6.5 || ay > 6.5) return null; if ((ax < 1.6 && ay < 4.6) || (ay < 1.6 && ax < 4.6)) return "#3dff9a"; return ax > 5.4 || ay > 5.4 ? "#c9c5e2" : "#ffffff"; }, P.ink),
    warnK: rots(16, 15, 15, (al, pe) => (al > -1 && al < 5 && Math.abs(pe) < 5 - al ? (Math.abs(pe) < 1.4 ? "#d6ffe9" : "#3dff9a") : null), "#05240f"),
    // 함재기 — 화살촉 몸 · 뒤 넓은 날개 · 분홍 엔진 · 밝은 조종석(앞 = 화살 방향)
    fighter: rots(16, 23, 23, (al, pe) => { const Pp = Math.abs(pe); if (al > 9 || al < -7) return null; const w = al > 0 ? (9 - al) * 0.45 : 4 + -al * 0.8; if (Pp > w) return null; if (al < -4.6 && Pp < 2) return P.mag; if (Pp < 1.1 && al > 1.5 && al < 6) return P.magL; return pe < 0 ? "#4a4468" : "#2a2542"; }, P.ink),
    warn: rots(16, 15, 15, (al, pe) => (al > -1 && al < 5 && Math.abs(pe) < 5 - al ? (Math.abs(pe) < 1.4 ? P.magL : P.mag) : null), P.magO),
    warnG: rots(16, 15, 15, (al, pe) => (al > -1 && al < 5 && Math.abs(pe) < 5 - al ? (Math.abs(pe) < 1.4 ? P.cream : P.gold) : null), P.goldO),
  };
  // 폭발 — 불덩이 여럿이 부풀고 식으며 바둑 점으로 흩어짐(장 10)
  const boom = (R, n = 10) => {
    const sd = (k) => { const v = Math.sin(k * 91.7 + R * 12.9) * 43758.5; return v - Math.floor(v); };
    const puffs = Array.from({ length: 7 }, (_, k) => ({ a: k * 0.9 + R * 0.37, d: k ? R * (0.18 + sd(k) * 0.32) : 0, r: R * (k ? 0.34 + sd(k + 9) * 0.2 : 0.55) }));
    const deb = Array.from({ length: 9 }, (_, k) => ({ a: (k / 9) * TAU + sd(k + 20), v: 0.9 + sd(k + 30) * 0.9 }));
    return Array.from({ length: n }, (_, f) => {
      const t = f / (n - 1), sz = Math.ceil(R * 3.7) | 1, grow = 0.55 + 0.6 * (1 - Math.pow(1 - t, 2)), shrink = t < 0.55 ? 1 : 1 - (t - 0.55) * 0.9;
      return bake(sz, sz, (x, y, i, j) => {
        if (t < 0.09) return Math.hypot(x, y) < R * 0.5 ? "#ffffff" : null;
        for (const d of deb) { const r = R * (0.5 + 1.25 * t * d.v); if (t < 0.6 && Math.abs(x - Math.cos(d.a) * r) < 0.8 && Math.abs(y - Math.sin(d.a) * r) < 0.8) return t < 0.3 ? P.cream : P.gold; }
        if (t > 0.05 && t < 0.42 && Math.abs(Math.hypot(x, y) - R * (0.7 + 1.5 * t)) < 0.75) return t < 0.22 ? P.cream : P.gold;
        let q = -1;
        for (const p of puffs) { const pr = p.r * grow * shrink, cx = Math.cos(p.a) * p.d * (0.8 + 0.7 * t), cy = Math.sin(p.a) * p.d * (0.8 + 0.7 * t) - t * R * 0.22, v = 1 - Math.hypot(x - cx, y - cy) / pr; if (v > q) q = v; }
        if (q <= 0) return null;
        if (t > 0.42 && bay(i, j) < (t - 0.42) / 0.58 + (1 - q) * 0.25) return null;
        if (q < 0.13) return P.smokeD;
        const heat = q * 1.5 * (1 - t) + (1 - t) * 0.25;
        return heat > 1 ? "#ffffff" : heat > 0.78 ? P.cream : heat > 0.56 ? P.gold : heat > 0.38 ? P.goldD : heat > 0.24 ? P.magD : P.smoke;
      });
    });
  };
  S.boom = { S: boom(9), M: boom(20), L: boom(40) };
  // 선발대 잔해(멀리 떠도는 판)
  S.wreck = Array.from({ length: 7 }, (_, k) => {
    const n = 7, r = 8 + (k % 4) * 5, pts = Array.from({ length: n }, (_, q) => { const a = (q / n) * TAU + Math.sin(k * 3 + q) * 0.3; const rr = r * (0.55 + ((k * 13 + q * 7) % 10) / 22); return [Math.cos(a) * rr * 1.5, Math.sin(a) * rr * 0.8]; });
    const ang = k * 0.9, ca = Math.cos(ang), sa = Math.sin(ang);
    const inPoly = (x, y) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
    const sz = r * 3 + 6;
    return bake(sz, sz, (x, y) => { const lx = x * ca + y * sa, ly = -x * sa + y * ca; if (!inPoly(lx, ly)) return null; if (Math.abs(ly) < 0.6 && lx > -r * 0.6) return "#20243a"; if (k % 3 === 0 && Math.abs(lx - r * 0.4) < 0.8 && Math.abs(ly + 1) < 0.8) return "#3c8fb0"; return ly < -1 ? "#2a2e44" : ly > 2 ? "#141624" : "#1c1f31"; }, "#06060d");
  });
  // 검은 태양(멀리 · 기함 단계 하늘)
  S.sun = bake(97, 97, (x, y, i, j) => { const d = Math.hypot(x, y), a = Math.atan2(y, x); if (d < 13) return "#05030c"; if (d < 14.6) return P.cream; if (d < 16) return P.goldD; const ray = Math.pow(Math.abs(Math.sin(a * 7 + 0.4) * Math.sin(a * 3)), 0.6), reach = 16 + ray * 30; if (d < reach && bay(i, j) < 1 - (d - 16) / (reach - 16)) return d < 24 ? "#f39a5c" : d < 34 ? "#b0567c" : "#5b2c73"; return null; });
  return S;
}
// 성운 덩이 하나 — 값 잡음 × 둥근 감쇠, 바둑 점으로 단 나눔(가장자리는 비침)
function cloudSprite(size, cols, seed) {
  const h = (x, y, p) => { x = ((x % p) + p) % p; y = ((y % p) + p) % p; const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
  const vn = (x, y, p) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); const a = h(xi, yi, p), b = h(xi + 1, yi, p), c = h(xi, yi + 1, p), d = h(xi + 1, yi + 1, p); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  return bake(size, size, (x, y, i, j) => { const r = Math.hypot(x, y) / (size / 2); if (r >= 1) return null; let v = 0, amp = 0.55, tot = 0; for (const p of [4, 8, 16, 32]) { v += vn((i / size) * p, (j / size) * p, p) * amp; tot += amp; amp *= 0.5; } v = (v / tot) * (1 - r * r); const L = (v - 0.12) / 0.09; return cols[Math.max(0, Math.min(cols.length - 1, Math.floor(L + bay(i, j))))]; });
}

export function loadBossArt(eyeSrc = "/explore/boss/eye16.png") {
  return new Promise((res) => { const im = new Image(); im.onload = () => res({ eye: im }); im.onerror = () => res({}); im.src = eyeSrc; });
}

// 눈 그림 칸(eye16.png — 410 × 278 · 16장: 0~7 뜨기, 8~15 홍채 돌기). 렌즈 반폭 154 도트 = 세계 EYE_R
const EYE_W = 410, EYE_H = 278, EYE_LENS = 154;
export const EYE_R = 230;

export function makeBossFP(imgs, { phone = false, land = false } = {}) {
  const S = makeSprites();
  const neb = { flag: [0, 1, 2, 3, 4, 5].map((k) => cloudSprite(150 + (k % 3) * 40, [null, "#0d0a22", "#140e30", "#1c1442", "#271a55"], 3 + k)), eye: [0, 1, 2, 3, 4, 5].map((k) => cloudSprite(150 + (k % 3) * 40, [null, "#120826", "#1b0c33", "#281143", "#391852"], 11 + k)) };
  // 성운 덩이 — 기운 띠(은하수처럼) 둘레에 몰리게
  const BAND = V3.norm([0.3, 1, -0.2]);
  const clouds = Array.from({ length: 64 }, (_, k) => { let d; for (;;) { d = V3.norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]); if (Math.abs(V3.dot(d, BAND)) < (k < 46 ? 0.3 : 1)) break; } return { d, k: k % 6, s: rnd(1.1, 1.5) }; });
  // 맞을 때 눈만 하얗게(눈 그림 모양 그대로)
  const eyeW = imgs.eye ? (() => { const c = mk(imgs.eye.width, imgs.eye.height), x = c.getContext("2d"); x.drawImage(imgs.eye, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); return c; })() : null;
  // 눈 뒷모습 하얀 판(맞을 때 모양 그대로 번쩍)
  const eyeBackW = S.eyeBack.map((im) => { const c = mk(im.width, im.height), x = c.getContext("2d"); x.drawImage(im, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); return c; });
  // 낮은 해상도 판 = 받은 캔버스 그대로(BossFight 가 sizeFor 크기로 만든다 · CSS 로 키움). low 는 무늬 만들기용
  const low = mk(8, 8), L0 = low.getContext("2d");
  let L = L0;
  const shipC = mk(8, 8), SX = shipC.getContext("2d");
  let iw = 0, ih = 0, PX = 1, f = 400, fBase = 400, img = null, u32 = null, zb = null, fid = null, FN = [];
  const CHK = {};
  const checker = (col) => { if (CHK[col]) return CHK[col]; const c = mk(2, 2), x = c.getContext("2d"); x.fillStyle = col; x.fillRect(0, 0, 1, 1); x.fillRect(1, 1, 1, 1); return (CHK[col] = L0.createPattern(c, "repeat")); };
  const resize = (dw, dh) => {
    PX = pixelScale(dw, dh, phone); iw = Math.ceil(dw / PX); ih = Math.ceil(dh / PX);
    shipC.width = iw; shipC.height = ih;
    f = fBase = land ? landF(iw, ih) : iw / 2 / Math.tan((phone ? 60 : 70) * Math.PI / 360);
    img = SX.createImageData(iw, ih); u32 = new Uint32Array(img.data.buffer); zb = new Float32Array(iw * ih); fid = new Int32Array(iw * ih).fill(-1);
  };
  // 별 · 잔해 · 먼지
  const stars = Array.from({ length: 520 }, () => { const u = rnd(-1, 1), a = rnd(0, TAU), r = Math.sqrt(1 - u * u); return { d: [Math.cos(a) * r, u, Math.sin(a) * r], big: Math.random() < 0.08, tw: rnd(0, TAU), col: Math.random() < 0.2 ? "#c6a2ff" : Math.random() < 0.25 ? "#9fefff" : Math.random() < 0.5 ? "#8e89b8" : "#ffffff" }; });
  const wrecks = Array.from({ length: 18 }, (_, k) => { const a = rnd(0, TAU), d = rnd(1300, 2600); return { p: [Math.cos(a) * d, rnd(-500, 500), Math.sin(a) * d], s: k % 7 }; });
  const dust = Array.from({ length: 70 }, () => [rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]);
  const SUN_DIR = V3.norm([-0.6, 0.32, -0.75]);
  // 전장 공 벽 점(피보나치 공 · 2600개)
  const SPH = Array.from({ length: 2600 }, (_, i) => { const y = 1 - (i + 0.5) * (2 / 2600), r = Math.sqrt(1 - y * y), a = i * 2.39996323; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  let cam = camBasis([0, 0, -500], [0, 0, 0]), lastC = null;
  const proj = (P) => { const d = V3.sub(P, cam.C), z = V3.dot(d, cam.F); if (z < 6) return null; return [iw / 2 + (V3.dot(d, cam.Rt) * f) / z, ih / 2 - (V3.dot(d, cam.Up) * f) / z, z]; };
  const projDir = (D) => { const z = V3.dot(D, cam.F); if (z < 0.05) return null; return [iw / 2 + (V3.dot(D, cam.Rt) * f) / z, ih / 2 - (V3.dot(D, cam.Up) * f) / z]; };
  // 도트 숫자(3 × 5) — 피해 숫자
  const DIG = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001", "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111"];
  const drawNum = (v, X, Y, sc, col) => {
    const str = String(v), w = str.length * 4 * sc - sc, x0 = Math.round(X - w / 2), y0 = Math.round(Y - 2.5 * sc);
    for (const pass of [0, 1]) {
      L.fillStyle = pass ? col : "#05040c";
      for (let k = 0; k < str.length; k++) { const gl = DIG[str.charCodeAt(k) - 48]; if (!gl) continue; for (let i = 0; i < 15; i++) if (gl[i] === "1") { const x = x0 + k * 4 * sc + (i % 3) * sc, y = y0 + Math.floor(i / 3) * sc; if (pass) L.fillRect(x, y, sc, sc); else L.fillRect(x - 1, y - 1, sc + 2, sc + 2); } }
    }
  };
  const spr = (im, X, Y) => im && L.drawImage(im, Math.round(X - im.width / 2), Math.round(Y - im.height / 2));
  const sprScaled = (im, X, Y, k) => { if (!im || !isFinite(X) || !isFinite(Y) || !isFinite(k)) return; const w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k)); L.drawImage(im, Math.round(X - w / 2), Math.round(Y - h / 2), w, h); };
  const pxLine = (x0, y0, x1, y1, col, th = 1, dash, ph = 0) => {
    if (!isFinite(x0) || !isFinite(y0) || !isFinite(x1) || !isFinite(y1)) return;
    const o = th % 2 ? 0.5 : 0;
    L.strokeStyle = col; L.lineWidth = th; L.lineCap = "butt";
    if (dash) { L.setLineDash(dash); L.lineDashOffset = -ph; }
    L.beginPath(); L.moveTo(Math.round(x0) + o, Math.round(y0) + o); L.lineTo(Math.round(x1) + o, Math.round(y1) + o); L.stroke();
    if (dash) L.setLineDash([]);
  };
  // 세계 선분을 화면으로(앞쪽만 잘라서)
  const segProj = (A, B, near = 7) => { const za = V3.dot(V3.sub(A, cam.C), cam.F), zb2 = V3.dot(V3.sub(B, cam.C), cam.F); if (za < near && zb2 < near) return null; let a = A, b = B; if (za < near) a = V3.add(A, V3.mul(V3.sub(B, A), (near - za) / (zb2 - za))); if (zb2 < near) b = V3.add(A, V3.mul(V3.sub(B, A), (near - za) / (zb2 - za))); const pa = proj(a), pb = proj(b); return pa && pb ? [pa, pb] : null; };
  const tube = (A0, dir, len, rad, cols) => {
    const pts = [], step = Math.max(6, rad * 1.2);
    for (let s = 0; s <= len; s += step) { const P = V3.add(A0, V3.mul(dir, s)), q = proj(P); if (q && q[0] > -600 && q[1] > -600 && q[0] < iw + 600 && q[1] < ih + 600) pts.push([q[0], q[1], Math.min(900, (rad * f) / q[2])]); }
    L.lineCap = "round";
    for (const [m, col] of cols) { L.strokeStyle = col; for (let i = 1; i < pts.length; i++) { const [x0, y0, r0] = pts[i - 1], [x1, y1, r1] = pts[i]; L.lineWidth = Math.max(1, (r0 + r1) * m); L.beginPath(); L.moveTo(x0, y0); L.lineTo(x1, y1); L.stroke(); } if (pts.length === 1) { const [x, y, r] = pts[0]; L.fillStyle = col; L.beginPath(); L.arc(x, y, Math.max(1, r * m), 0, TAU); L.fill(); } }
    L.lineCap = "butt";
  };

  // ── 기함 — 칸칸이 칠하기 ──
  let bb = null;
  function rasterFlag(b, hot, flash) {
    if (bb) { for (let y = bb[1]; y <= bb[3]; y++) { const o = y * iw; for (let x = bb[0]; x <= bb[2]; x++) { u32[o + x] = 0; zb[o + x] = 0; fid[o + x] = -1; } } }
    let x0 = iw, y0 = ih, x1 = -1, y1 = -1, id = 0;
    FN = [];
    const tri = (a, c, d, col, fi) => {
      const minX = Math.max(0, Math.floor(Math.min(a[0], c[0], d[0]))), maxX = Math.min(iw - 1, Math.ceil(Math.max(a[0], c[0], d[0]))), minY = Math.max(0, Math.floor(Math.min(a[1], c[1], d[1]))), maxY = Math.min(ih - 1, Math.ceil(Math.max(a[1], c[1], d[1])));
      if (minX > maxX || minY > maxY) return;
      const den = (c[1] - d[1]) * (a[0] - d[0]) + (d[0] - c[0]) * (a[1] - d[1]);
      if (Math.abs(den) < 1e-9) return;
      if (minX < x0) x0 = minX; if (maxX > x1) x1 = maxX; if (minY < y0) y0 = minY; if (maxY > y1) y1 = maxY;
      for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
        const x = px + 0.5, y = py + 0.5, w1 = ((c[1] - d[1]) * (x - d[0]) + (d[0] - c[0]) * (y - d[1])) / den, w2 = ((d[1] - a[1]) * (x - d[0]) + (a[0] - d[0]) * (y - d[1])) / den, w3 = 1 - w1 - w2;
        if (w1 < -1e-6 || w2 < -1e-6 || w3 < -1e-6) continue;
        const iz = w1 * a[2] + w2 * c[2] + w3 * d[2], i = py * iw + px; // 1/z(클수록 가까움)
        if (iz > zb[i]) { zb[i] = iz; u32[i] = col; fid[i] = fi; }
      }
    };
    const FM = flagMesh(), Pm = FM.pos, Nm = FM.nrm, o0 = flagWorld(b, [0, 0, 0]);
    void id;
    for (let i = 0; i < FM.count; i += 3) {
      if (FM.grp[i] === 8) continue;
      const V = [0, 1, 2].map((k) => flagWorld(b, [Pm[(i + k) * 3], Pm[(i + k) * 3 + 1], Pm[(i + k) * 3 + 2]])), PJ = V.map(proj);
      if (PJ.some((q) => !q)) continue;
      const n = V3.norm(V3.sub(flagWorld(b, [Nm[i * 3], Nm[i * 3 + 1], Nm[i * 3 + 2]]), o0)), fc = V3.mul(V3.add(V3.add(V[0], V[1]), V[2]), 1 / 3);
      if (V3.dot(n, V3.sub(cam.C, fc)) <= 0) continue;
      const fi = FM.fid[i]; FN[fi] = n;
      const mn = FMAT[FM.mat[i]], mat = hot && (mn === "rail" || mn === "nozzle") ? "hot" : mn, T = MATP[mat] || MATP.steel;
      const li = V3.dot(n, LIGHT), k = li > 0.75 ? 0 : li > 0.45 ? 1 : li > 0.15 ? 2 : li > -0.2 ? 3 : 4;
      const SP = PJ.map((q) => [q[0], q[1], 1 / q[2]]);
      tri(SP[0], SP[1], SP[2], T[Math.max(0, k - (flash ? 1 : 0))], fi);
    }
    if (x1 < 0) { bb = null; SX.clearRect(0, 0, iw, ih); return; }
    x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(iw - 1, x1 + 1); y1 = Math.min(ih - 1, y1 + 1);
    // 이음선 — 빈 칸이 칠한 칸에 닿으면(바깥 테) · 면이 바뀌고 깊이나 방향이 다르면
    const out = [];
    for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
      const i = py * iw + px;
      if (fid[i] < 0) { if ((px > 0 && fid[i - 1] >= 0) || (px < iw - 1 && fid[i + 1] >= 0) || (py > 0 && fid[i - iw] >= 0) || (py < ih - 1 && fid[i + iw] >= 0)) out.push(i); continue; }
      for (const j of [px < iw - 1 ? i + 1 : -1, py < ih - 1 ? i + iw : -1]) { if (j < 0 || fid[j] < 0 || fid[j] === fid[i]) continue; const za = 1 / zb[i], zc = 1 / zb[j]; if (Math.abs(za - zc) > 3 || V3.dot(FN[fid[j]], FN[fid[i]]) < 0.97) { out.push(za < zc ? j : i); break; } }
    }
    for (const i of out) u32[i] = EDGE;
    SX.clearRect(0, 0, iw, ih);
    SX.putImageData(img, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    bb = [x0, y0, x1, y1];
    for (const i of out) if (fid[i] < 0) { u32[i] = 0; }
  }

  // ── 한 장 그리기 ──
  // view: { dw, dh(기기 px), dpr, aim:{x,y}(CSS px), stick, dt }
  function draw(ctx, g, view) {
    const { dw, dh, dpr = 1 } = view;
    if (PX !== pixelScale(dw, dh, phone) || Math.ceil(dw / PX) !== iw || Math.ceil(dh / PX) !== ih) resize(dw, dh);
    const t = g.t, b = g.boss, eye = g.bossKind === "eye", HUD = !g.noHud;
    f = fBase; // 11/22 "부스터 갈겼을 때 배경 조각남" — 부스터 때 시야를 2.5% 넓히면 하늘 별 칸 · 빛줄기 간격이 매 장 다시 깔리고(셰이더가 시야 값으로 칸을 나눔) 도트 하늘이 통째로 꿈틀거렸음 → 시야 고정(속도감은 속도선 · 먼지 · 흔들림)
    cam = camBasis(g.camPos, g.camTarget, g.camUp);
    if (g.shake) { const s = g.shake * 0.0016, up = cam.Up; cam.F = V3.norm(V3.add(cam.F, V3.add(V3.mul(cam.Rt, rnd(-s, s)), V3.mul(cam.Up, rnd(-s, s))))); cam.Rt = V3.norm(V3.cross(up, cam.F)); cam.Up = V3.cross(cam.F, cam.Rt); }
    L = ctx;
    L.setTransform(1, 0, 0, 1, 0, 0); L.imageSmoothingEnabled = false; L.globalAlpha = 1;
    // 11/19 3D 판(boss3d)이 있으면 — 하늘 색 · 블랙홀 · 보스는 3D 판이 그리고, 여기선 판 셋에 나눠 그린다
    const LY = view.layers;
    if (LY) { for (const c of [LY.a, LY.b, ctx]) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.imageSmoothingEnabled = false; c.clearRect(0, 0, iw, ih); } L = LY.a; }
    // 1) 하늘 — 성운 판을 바라보는 방향만큼 밀기
    if (!LY) { L.fillStyle = eye ? "#0a0518" : "#08061a"; L.fillRect(0, 0, iw, ih); }
    if (!LY) { const set = eye ? neb.eye : neb.flag; for (const cl of clouds) { const q = projDir(cl.d); if (!q) continue; const im = set[cl.k], w = im.width * cl.s; if (q[0] < -w || q[1] < -w || q[0] > iw + w || q[1] > ih + w) continue; sprScaled(im, q[0], q[1], cl.s); } }
    if (!LY) for (const s of stars) { const q = projDir(s.d); if (!q || q[0] < -2 || q[1] < -2 || q[0] > iw + 2 || q[1] > ih + 2) continue; const X = Math.round(q[0]), Y = Math.round(q[1]); L.fillStyle = s.col; L.fillRect(X, Y, 1, 1); if (s.big && Math.sin(t * 2 + s.tw) > 0.5) { L.fillRect(X - 1, Y, 3, 1); L.fillRect(X, Y - 1, 1, 3); } }
    if (!eye && !LY) { const q = projDir(SUN_DIR); if (q) spr(S.sun, q[0], q[1]); }
    if (LY) L = LY.b;
    // 2) 잔해(멀리)
    // 11/21 운영자 "배경이 깨지는 듯이 움직여" — 3D 판이면 도트 잔해(낮은 해상도라 2~3px씩 튐) 대신 3D 판이 잔해 모형으로 그림(g.bgWrecks)
    if (LY) g.bgWrecks = wrecks;
    else for (const w of wrecks) { const q = proj(w.p); if (!q) continue; const k = clamp((f / q[2]) * 2.2, 0.15, 1.6); sprScaled(S.wreck[w.s], q[0], q[1], k); }
    // 3) 강착 원반(눈 단계) — 기운 고리, 뒤 반쪽
    const disk = (front) => { if (!eye || LY) return; for (const [rad, th, col] of [[560, 3, PAL.magD], [500, 2, PAL.goldD], [455, 2, PAL.gold], [430, 1, PAL.cream]]) { L.fillStyle = col; const n = 220; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + t * (0.18 + 60 / rad), sa = Math.sin(a); if ((sa > 0) !== front) continue; if (((i + Math.floor(t * 12)) % 9) === 0) continue; const P = [b.x + Math.cos(a) * rad, b.y + sa * rad * 0.3, b.z + sa * rad * 0.95], q = proj(P); if (!q) continue; L.fillRect(Math.round(q[0]), Math.round(q[1]), th, th); } } };
    disk(false);
    // 4) 탄(보스 뒤) · 보스 · 탄(앞) — 깊이 순
    const bq = proj([b.x, b.y, b.z]), bz = bq ? bq[2] : 1e9;
    const shots = g.eb.map((e) => ({ e, z: V3.dot(V3.sub([e.x, e.y, e.z], cam.C), cam.F) })).filter((s) => s.z > 6).sort((a, c) => c.z - a.z);
    const drawShot = (e, z) => {
      if (LY && (FX_MESH_KINDS.has(e.kind) || FX_OVER_KINDS.has(e.kind))) return;
      const q = proj([e.x, e.y, e.z]); if (!q) return;
      const r = (e.r * f) / z;
      if (q[0] < -40 || q[1] < -40 || q[0] > iw + 40 || q[1] > ih + 40) return;
      if (e.kind === "dart") { if (z < 70) return; const q2 = proj([e.x - e.vx * 0.05, e.y - e.vy * 0.05, e.z - e.vz * 0.05]); if (!q2) return; const th = clamp(Math.round(r * 0.9), 1, 4); pxLine(q2[0], q2[1], q[0], q[1], PAL.magD, th + 2); pxLine(q2[0], q2[1], q[0], q[1], PAL.mag, th); pxLine((q[0] + q2[0]) / 2, (q[1] + q2[1]) / 2, q[0], q[1], "#ffffff", Math.max(1, th - 1)); return; }
      if (e.kind === "shard") { sprScaled(S.shard[((Math.round((e.spin / TAU) * 16) % 16) + 16) % 16], q[0], q[1], clamp(r / 10, 0.15, 3)); return; }
      // 결정 기뢰 — 큰 결정, 가까이 가면 분홍으로 깜빡
      if (e.kind === "mine") { const k = clamp(r / 10, 0.2, 4); sprScaled(S.shard[((Math.round((e.spin / TAU) * 16) % 16) + 16) % 16], q[0], q[1], k); sprScaled(S.shard[(((Math.round((e.spin / TAU) * 16) + 4) % 16) + 16) % 16], q[0], q[1], k * 0.8); if (e.arm && Math.floor(t * 16) % 2) { const rr = Math.max(3, Math.round(r * 1.3)); L.fillStyle = PAL.mag; for (let i = 0; i < 24; i++) { const an = (i / 24) * TAU; L.fillRect(Math.round(q[0] + Math.cos(an) * rr), Math.round(q[1] + Math.sin(an) * rr), 2, 2); } } return; }
      // 결정 드론 — 도는 결정 + 분홍 고리
      if (e.kind === "drone") { const k = clamp(r / 9, 0.3, 4); sprScaled(S.shard[((Math.round((e.spin / TAU) * 16) % 16) + 16) % 16], q[0], q[1], k); const rr = Math.max(3, Math.round(r * 1.1)); L.fillStyle = PAL.magL; for (let i = 0; i < 16; i++) { const an = (i / 16) * TAU + t * 4; L.fillRect(Math.round(q[0] + Math.cos(an) * rr), Math.round(q[1] + Math.sin(an) * rr * 0.5), 2, 2); } return; }
      // 함재기 · 잔해 · 눈 구슬 · 촉수(11/17)
      if (e.kind === "fighter") { const q2 = proj([e.x + e.vx * 0.2, e.y + e.vy * 0.2, e.z + e.vz * 0.2]); const an = q2 ? Math.atan2(q2[1] - q[1], q2[0] - q[0]) : 0; sprScaled(S.fighter[((Math.round(((an + Math.PI / 2) / TAU) * 16) % 16) + 16) % 16], q[0], q[1], clamp(r / 7, 0.35, 3.2)); return; }
      if (e.kind === "chunk" || e.kind === "slab") { sprScaled(S.wreck[(e.id || 0) % 7], q[0], q[1], clamp(r / 9, 0.3, 4)); return; }
      // 감시자 눈(11/19) — 분홍 눈알 + 겨누는 동안 붉은 점선 예고 · 쏠 때 짧은 빛줄기
      if (e.kind === "watcher") { const R2 = clamp(Math.round(r * 1.1), 2, 22); spr(S.orbM[R2], q[0], q[1]); L.fillStyle = PAL.ink; L.fillRect(Math.round(q[0] - R2 * 0.25), Math.round(q[1] - R2 * 0.25), Math.max(1, Math.round(R2 * 0.5)), Math.max(1, Math.round(R2 * 0.5))); if (e.aim) { const sp = segProj([e.x, e.y, e.z], V3.add([e.x, e.y, e.z], V3.mul(e.aim, 2400))); if (sp) pxLine(sp[0][0], sp[0][1], sp[1][0], sp[1][1], Math.floor(t * 14) % 2 ? PAL.mag : PAL.magL, e.aimT < 0.3 ? 3 : 1, e.aimT < 0.3 ? null : [6, 5], Math.floor(-t * 50)); } if (e.shotT > 0 && e.aim) tube([e.x, e.y, e.z], e.aim, 2400, 14, [[1, PAL.magO], [0.7, PAL.mag], [0.3, "#ffffff"]]); return; }
      // 신경 마디(초신성) — 크게 뛰는 붉은 덩이 + 둘레 점 고리
      if (e.kind === "node") { const R2 = clamp(Math.round(r * (1.1 + 0.15 * Math.sin(t * 9))), 2, 22); spr(S.orbM[R2], q[0], q[1]); const rr = R2 + 4; L.fillStyle = Math.floor(t * 8) % 2 ? PAL.magL : PAL.gold; for (let i = 0; i < 14; i++) { const an = (i / 14) * TAU + t * 3; L.fillRect(Math.round(q[0] + Math.cos(an) * rr), Math.round(q[1] + Math.sin(an) * rr), 2, 2); } return; }
      if (e.kind === "eyeorb") { const R2 = Math.round(r * 1.2); if (R2 <= 22) spr(S.orbM[Math.max(1, R2)], q[0], q[1]); else sprScaled(S.orbM[22], q[0], q[1], R2 / 22); if ((e.t || 0) > 2.2 && Math.floor(t * 14) % 2) { const rr = Math.max(4, Math.round(r * 1.7)); L.fillStyle = PAL.magL; for (let i = 0; i < 20; i++) { const an = (i / 20) * TAU; L.fillRect(Math.round(q[0] + Math.cos(an) * rr), Math.round(q[1] + Math.sin(an) * rr), 2, 2); } } return; }
      if (e.kind === "tentacle") { const kk = clamp(r / 9, 0.4, 5), i0 = ((Math.round((e.spin / TAU) * 16) % 16) + 16) % 16; sprScaled(S.shard[i0], q[0], q[1], kk * 1.3); sprScaled(S.shard[(i0 + 5) % 16], q[0], q[1], kk); sprScaled(S.shard[(i0 + 11) % 16], q[0], q[1], kk * 0.8); const rr = Math.max(2, Math.round(r * 0.35)); L.fillStyle = Math.floor(t * 6) % 2 ? PAL.mag : PAL.magL; L.fillRect(Math.round(q[0] - rr / 2), Math.round(q[1] - rr / 2), rr, rr); return; }
      // 유도 미사일 — 금빛 몸 + 분홍 머리
      if (e.kind === "missile") { const q2 = proj([e.x - e.vx * 0.07, e.y - e.vy * 0.07, e.z - e.vz * 0.07]); if (!q2) return; const th = clamp(Math.round(r * 0.8), 1, 5); pxLine(q2[0], q2[1], q[0], q[1], PAL.goldO, th + 2); pxLine(q2[0], q2[1], q[0], q[1], PAL.gold, th); L.fillStyle = PAL.mag; L.fillRect(Math.round(q[0] - th / 2), Math.round(q[1] - th / 2), th + 1, th + 1); return; }
      const set = e.col === 2 ? S.orbG : e.col === 1 ? S.orbM : S.orbV, R = Math.round(r);
      if (R <= 22) spr(set[Math.max(1, R)], q[0], q[1]); else sprScaled(set[22], q[0], q[1], r / 22);
    };
    for (const { e, z } of shots) if (z > bz) drawShot(e, z);
    // 눈 빛 기둥(뒤쪽)
    const beams = () => { if (LY) return; for (const bm of g.beams || []) { const A = bm.oPos || [b.x, b.y, b.z], B = V3.add(A, V3.mul(bm.dir, 2600)), sp = segProj(A, B); if (!sp) continue; const [p0, p1] = sp; if (bm.warn) { pxLine(p0[0], p0[1], p1[0], p1[1], bm.sweep ? (Math.floor(t * 12) % 2 ? PAL.mag : PAL.magL) : Math.floor(t * 12) % 2 ? PAL.gold : PAL.goldD, 2, [6, 5], Math.floor(-t * 40)); continue; } tube(V3.add(A, V3.mul(bm.dir, 150)), bm.dir, 2450, (bm.sweep ? 42 : 30) * (0.94 + 0.06 * (Math.floor(t * 24) % 2)), bm.sweep ? [[1, PAL.magO], [0.86, PAL.magD], [0.6, PAL.mag], [0.28, "#ffffff"]] : [[1, PAL.goldO], [0.86, PAL.goldD], [0.6, PAL.gold], [0.28, PAL.cream]]); } };
    // 3D 판이면 — 눈 빛 기둥은 B(눈 뒤), 나머지는 앞 판
    if (LY) { if (eye && !(g.won && g.deadT > 0.5)) beams(); L = ctx; }
    if (!(g.won && g.deadT > 0.5)) {
      if (!eye) {
        const hot = g.stage === 2 || !!b.ram;
        if (!LY) { rasterFlag(b, hot, g.flash > 0 && Math.floor(t * 30) % 2 === 0); L.drawImage(shipC, 0, 0); }
        const seen = (q) => { const x = Math.round(q[0]), y = Math.round(q[1]); if (x < 0 || y < 0 || x >= iw || y >= ih) return false; return zb[y * iw + x] <= 1 / q[2] + 1e-4; };
        const fl = Math.floor(t * 20) % 3;
        if (!LY) for (const yy of [-3.6, 0, 3.6]) { const a0 = proj(flagWorld(b, [-60, yy, 0.4])), a1 = proj(flagWorld(b, [-68 - fl * 2 - (yy ? 0 : 3), yy, 0.4])); if (a0 && a1) { const th = clamp(Math.round((7 * f) / a0[2]), 1, 6); pxLine(a0[0], a0[1], a1[0], a1[1], hot ? PAL.magD : PAL.cyD, th + 1); pxLine(a0[0], a0[1], (a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2, hot ? PAL.magL : PAL.cyL, Math.max(1, th - 1)); } }
        // 단계 공략 — 약점은 금색 꺾쇠(11/16 개편)
        const disc = (cx, cy, r) => { for (let yy = -r; yy <= r; yy++) { const hw = Math.sqrt(r * r - yy * yy); L.fillRect(Math.round(cx - hw), Math.round(cy + yy), Math.round(hw * 2), 1); } };
        const seenL = (qq, slack) => { const x = Math.round(qq[0]), y = Math.round(qq[1]); if (x < 0 || y < 0 || x >= iw || y >= ih) return false; return zb[y * iw + x] <= 1 / Math.max(6, qq[2] - slack) + 1e-4; };
        const wkAt = (P, kk = 1) => { if (!HUD) return null; const qq = proj(P); if (!qq) return null; sprScaled(S.wk[Math.floor(t * 6) % 2], qq[0], qq[1], clamp((kk * 60 * f) / qq[2] / 12, 0.6, 2.6)); return qq; };
        const bar = (cx, cy, w, fr, col) => { if (!HUD) return; L.fillStyle = "#05040c"; L.fillRect(Math.round(cx - w / 2) - 1, Math.round(cy) - 1, Math.round(w) + 2, 4); L.fillStyle = col; L.fillRect(Math.round(cx - w / 2), Math.round(cy), Math.round(w * clamp(fr, 0, 1)), 2); };
        if (g.stage === 0 && !LY) {
          for (const tr of g.turrets || []) {
            const w = flagWorld(b, tr.q), qq = proj(w); if (!qq || !seenL(qq, 14 * FLAG_S)) continue;
            const rr = clamp(Math.round((6 * FLAG_S * f) / qq[2]), 2, 14);
            if (tr.hp > 0) { L.fillStyle = PAL.edge; disc(qq[0], qq[1], rr + 1); L.fillStyle = PAL.magD; disc(qq[0], qq[1], rr); L.fillStyle = Math.floor(t * 8) % 2 ? PAL.mag : PAL.magL; disc(qq[0], qq[1], Math.max(1, Math.round(rr * 0.45))); wkAt(w, 0.75); bar(qq[0], qq[1] - rr - 7, Math.max(10, rr * 2.4), tr.hp / 45, PAL.gold); }
            else { L.fillStyle = "#14101f"; disc(qq[0], qq[1], rr); if (Math.floor(t * 9 + tr.q[1]) % 3 === 0) { L.fillStyle = PAL.smoke; L.fillRect(Math.round(qq[0] + rnd(-rr, rr)), Math.round(qq[1] - rr - rnd(0, rr * 2)), 2, 2); } }
          }
          if (g.coreOpen || g.hangarOpen > 0) { const w = flagWorld(b, FLAG_PTS.core), qq = proj(w); if (qq) { const rr = clamp(Math.round(((14 * FLAG_S * f) / qq[2]) * (0.85 + 0.15 * Math.sin(t * 10))), 3, 44); L.fillStyle = PAL.goldO; disc(qq[0], qq[1], rr + 1); L.fillStyle = PAL.goldD; disc(qq[0], qq[1], rr); L.fillStyle = PAL.gold; disc(qq[0], qq[1], Math.round(rr * 0.7)); L.fillStyle = PAL.cream; disc(qq[0], qq[1], Math.round(rr * 0.35)); wkAt(w, 1.6); } }
        }
        if (g.stage === 1) {
          if (g.shieldUp && bq && !(b.stunT > 0) && !LY) { const rr = (260 * f) / bq[2], n = Math.max(24, Math.ceil((TAU * rr) / 4)); L.fillStyle = g.shieldPing > 0 ? PAL.cyL : PAL.cyM; for (let i = 0; i < n; i++) { if ((i + Math.floor(t * 10)) % 4 === 0) continue; const an = (i / n) * TAU + t * 0.25; L.fillRect(Math.round(bq[0] + Math.cos(an) * rr), Math.round(bq[1] + Math.sin(an) * rr), 2, 2); } L.fillStyle = PAL.cyD; for (let i = 0; i < n; i += 3) { const an = (i / n) * TAU - t * 0.4; L.fillRect(Math.round(bq[0] + Math.cos(an) * rr * 0.93), Math.round(bq[1] + Math.sin(an) * rr * 0.93), 1, 1); } }
          for (const gn of g.gens || []) {
            if (gn.hp <= 0) continue;
            const w = [b.x + Math.cos(gn.a) * 330, b.y + Math.sin(gn.a * 2) * 70 + gn.h * 120, b.z + Math.sin(gn.a) * 330], qq = proj(w); if (!qq) continue;
            if (bq && g.shieldUp) pxLine(qq[0], qq[1], bq[0], bq[1], PAL.cyD, 1, [3, 4], Math.floor(t * 30));
            const rr = clamp(Math.round((18 * f) / qq[2]), 2, 22); if (!LY) spr(S.orbG[Math.max(1, Math.min(22, rr))], qq[0], qq[1]);
            if (!LY) L.fillStyle = PAL.cyL; if (!LY) for (let i = 0; i < 12; i++) { const an = (i / 12) * TAU + t * 5; L.fillRect(Math.round(qq[0] + Math.cos(an) * (rr + 4)), Math.round(qq[1] + Math.sin(an) * (rr + 4) * 0.45), 2, 2); }
            wkAt(w, 0.8); bar(qq[0], qq[1] - rr - 8, Math.max(10, rr * 2.4), gn.hp / 30, PAL.gold);
          }
          if (!g.shieldUp) wkAt([b.x, b.y + 10, b.z], 3.4);
        }
        if (g.stage === 2 && b.stunT > 0) wkAt([b.x, b.y + 10, b.z], 3.4);
        if (!LY) for (const sd of [1, -1]) { const q = proj(flagWorld(b, [-69, sd * 28, 0])); if (q && seen(q)) { const rr = clamp(Math.round((10 * f) / q[2]), 2, 18); L.fillStyle = hot ? PAL.mag : PAL.cyM; for (let yy = -rr; yy <= rr; yy++) { const hw = Math.sqrt(rr * rr - yy * yy) * (fl ? 1 : 0.85); L.fillRect(Math.round(q[0] - hw), Math.round(q[1] + yy), Math.round(hw * 2), 1); } L.fillStyle = "#ffffff"; const r2 = Math.max(1, Math.round(rr * 0.45)); L.fillRect(Math.round(q[0] - r2), Math.round(q[1] - r2), r2 * 2, r2 * 2); } }
      }
      else if (imgs.eye && bq && !LY) {
        beams();
        const fr = b.open < 1 ? Math.min(7, Math.floor(b.open * 7.99)) : 8 + (Math.floor(t * 9) % 8), k = (EYE_R / EYE_LENS) * (f / bq[2]), w = Math.round(EYE_W * k), h = Math.round(EYE_H * k);
        // 눈이 보는 쪽(b.face)과 나 사이 — 앞이면 눈, 뒤면 뒷모습. 옆으로 갈수록 가로로 좁아짐(돌아보는 느낌)
        const fv = b.face ? V3.dot(b.face, V3.norm(V3.sub(cam.C, [b.x, b.y, b.z]))) : 1, sx = 0.22 + 0.78 * Math.min(1, Math.abs(fv)), ww = Math.max(2, Math.round(w * sx));
        if (fv >= 0) {
          L.drawImage(imgs.eye, fr * EYE_W, 0, EYE_W, EYE_H, Math.round(bq[0] - ww / 2), Math.round(bq[1] - h / 2), ww, h);
          if (eyeW && g.flash > 0 && Math.floor(t * 30) % 2 === 0) { L.globalAlpha = 0.16; L.drawImage(eyeW, fr * EYE_W, 0, EYE_W, EYE_H, Math.round(bq[0] - ww / 2), Math.round(bq[1] - h / 2), ww, h); L.globalAlpha = 1; }
        } else { const bs = S.eyeBack[Math.floor(t * 4) % 2], kk = (EYE_R / 50) * (f / bq[2]), bw = Math.max(2, Math.round(bs.width * kk * sx)), bh = Math.round(bs.height * kk); L.drawImage(bs, Math.round(bq[0] - bw / 2), Math.round(bq[1] - bh / 2), bw, bh); if (g.flash > 0 && Math.floor(t * 30) % 2 === 0) { L.globalAlpha = 0.2; L.drawImage(eyeBackW[Math.floor(t * 4) % 2], Math.round(bq[0] - bw / 2), Math.round(bq[1] - bh / 2), bw, bh); L.globalAlpha = 1; } }
        // 4단계 — 뒤통수 약점 자리(앞에서 보면 흐린 점선 마름모, 뒤에서 보면 금색 꺾쇠)
        if (g.stage === 3 && b.face && HUD) { const w2 = V3.add([b.x, b.y, b.z], V3.mul(b.face, -170)), q2 = proj(w2); if (q2) { if (fv < 0.25) sprScaled(S.wk[Math.floor(t * 6) % 2], q2[0], q2[1], 2.4); else if (Math.floor(t * 4) % 2) { L.fillStyle = PAL.gold; for (const [dx, dy] of [[0, -5], [5, 0], [0, 5], [-5, 0]]) L.fillRect(Math.round(q2[0] + dx), Math.round(q2[1] + dy), 2, 2); } } if (b.frozenT > 0 && Math.floor(t * 10) % 2) { L.fillStyle = PAL.cream; const rr = Math.round((EYE_R * f) / bq[2]); for (let i = 0; i < 10; i++) { const an = (i / 10) * TAU + t * 2; L.fillRect(Math.round(bq[0] + Math.cos(an) * rr * 0.9), Math.round(bq[1] + Math.sin(an) * rr * 0.6), 2, 2); } } }
        // 5단계 — 검은 껍질(깨면 10초 노출 · 금색 꺾쇠)
        if (g.stage === 4 && b.shell) {
          const sh = b.shell;
          if (sh.open <= 0) {
            const grow = sh.regrow > 0 ? 1 - sh.regrow / 1.2 : 1, rx = Math.round(((EYE_R * 1.05 * f) / bq[2]) * grow), ry = Math.round(rx * 0.7);
            if (rx > 1) {
              L.fillStyle = "#07050f"; for (let yy = -ry; yy <= ry; yy++) { const hw = rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry))); L.fillRect(Math.round(bq[0] - hw), Math.round(bq[1] + yy), Math.round(hw * 2), 1); }
              L.fillStyle = checker("#1a1030"); for (let yy = -ry; yy <= ry; yy += 2) { const hw = rx * 0.8 * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry))); L.fillRect(Math.round(bq[0] - hw), Math.round(bq[1] + yy - ry * 0.2), Math.round(hw * 2), 1); }
              const n = Math.max(24, Math.ceil(TAU * rx / 3)); for (let i = 0; i < n; i++) { const an = (i / n) * TAU + t * 0.6; L.fillStyle = i % 3 ? PAL.gold : PAL.cream; L.fillRect(Math.round(bq[0] + Math.cos(an) * (rx + 1)), Math.round(bq[1] + Math.sin(an) * (ry + 1)), 2, 2); }
              L.fillStyle = PAL.cream; for (let c = 0; c < 6 - sh.hp; c++) { const an = c * 1.7 + 0.4; pxLine(bq[0], bq[1], bq[0] + Math.cos(an) * rx * 0.85, bq[1] + Math.sin(an) * ry * 0.85, PAL.cream, 1); }
            }
          } else if (HUD) { const qq = proj([b.x, b.y, b.z]); if (qq) sprScaled(S.wk[Math.floor(t * 6) % 2], qq[0], qq[1], clamp((EYE_R * 2.2 * f) / qq[2] / 26, 1, 6)); }
        }
      }
    } else if (eye && !LY) beams();
    disk(true);
    // 노려보기 — 눈이 붉게 테 두르고(겨눔) → 시선 줄을 쏨
    // 11/21 3D 판이면 노려보기 충전 · 빛줄기 · 가장자리 테는 boss3dFx · bossHud 가 매끈하게(낮은 해상도 도트 점 · 체크무늬 테가 움직일 때 깨져 보임)
    if (eye && b.gaze && bq && !LY) {
      const k = b.gaze.t, locked = k <= 1.0;
      if (k > 0.6) { const rr = Math.round((EYE_R * f) / bq[2] * (0.62 + 0.08 * Math.sin(t * 20))); L.fillStyle = locked ? PAL.mag : PAL.magD; const n = Math.ceil(TAU * rr / 3); for (let i = 0; i < n; i++) { const an = (i / n) * TAU; L.fillRect(Math.round(bq[0] + Math.cos(an) * rr), Math.round(bq[1] + Math.sin(an) * rr * 0.62), 2, 2); } if (locked || Math.floor(t * 8) % 2) { L.fillStyle = checker(PAL.mag); const th = locked ? 6 : 3; L.fillRect(0, 0, iw, th); L.fillRect(0, ih - th, iw, th); L.fillRect(0, 0, th, ih); L.fillRect(iw - th, 0, th, ih); } }
      else tube([b.x, b.y, b.z], b.gaze.dir, 2600, 26, [[1, PAL.magO], [0.8, PAL.magD], [0.55, PAL.mag], [0.25, "#ffffff"]]);
    }
    if (eye && b.pull > 0 && !LY) { L.fillStyle = PAL.vioL; for (let i = 0; i < 70; i++) { const an = i * 2.39996, rr = (1 - ((t * 0.9 + i * 0.137) % 1)) * Math.hypot(iw, ih) * 0.55, x = (bq ? bq[0] : iw / 2) + Math.cos(an) * rr, y = (bq ? bq[1] : ih / 2) + Math.sin(an) * rr; L.fillRect(Math.round(x), Math.round(y), 2, 1); } }
    // 들이받기 예고선 — 붉은 점선(내 쪽으로)
    if (!eye && b.ram && b.ram.ph === "warn" && !LY) { const A0 = [b.x, b.y, b.z], B0 = V3.add(A0, V3.mul(b.ram.dir, 2200)), sp = segProj(A0, B0); if (sp) pxLine(sp[0][0], sp[0][1], sp[1][0], sp[1][1], Math.floor(t * 12) % 2 ? PAL.mag : PAL.magL, 3, [8, 6], Math.floor(-t * 60)); }
    // 회전 레이저(기함 단계) — 함교에서
    if (!eye) beams();
    // 궁극기 코로나 광선 — 내 앞으로
    if ((g.ultBeam || g.ultMode) && g.p && !LY) { const A0 = V3.add(g.p.pos, V3.mul(g.p.F, 70)); tube(A0, g.p.F, 3150, 40 * (0.9 + 0.1 * (Math.floor(t * 30) % 2)), [[1, PAL.cyO], [0.85, PAL.cyD], [0.62, PAL.cy], [0.32, PAL.cyL], [0.12, "#ffffff"]]); }
    // 레일포 — 포구에 모이는 빛 · 내 자리 겨눔 표시 · 쏨
    if (!eye && b.rail) {
      const nose = flagWorld(b, FLAG_PTS.nose), q = proj(nose);
      if (b.rail.t > 0.5 && LY) b.rail.chargeAt = nose; // 11/21 3D 판 — 충전 빛 · 겨눔 줄은 boss3dFx, 잠김 테는 bossHud
      else if (b.rail.t > 0.5) {
        const k = clamp(1 - (b.rail.t - 0.5) / 1.4, 0, 1), locked = b.rail.t <= 0.9;
        if (q) { L.fillStyle = PAL.magL; for (let i = 0; i < 18; i++) { const an = i * 2.4 + t * 3, r = (1 - ((k * 3 + i / 18) % 1)) * 46; L.fillRect(Math.round(q[0] + Math.cos(an) * r), Math.round(q[1] + Math.sin(an) * r), 2, 2); } const rr = 3 + k * 9; L.fillStyle = Math.floor(t * 16) % 2 ? PAL.mag : PAL.magL; for (let yy = -rr; yy <= rr; yy++) { const hw = Math.sqrt(rr * rr - yy * yy); L.fillRect(Math.round(q[0] - hw), Math.round(q[1] + yy), Math.round(hw * 2), 1); } }
        if (q && HUD) { sprScaled(S.wk[Math.floor(t * 6) % 2], q[0], q[1], 1.6); const need = 28, fr = clamp((b.cut || 0) / need, 0, 1), rr = 22, n = 40; for (let i = 0; i < n; i++) { const an = -Math.PI / 2 + (i / n) * TAU; L.fillStyle = i / n < fr ? PAL.gold : "rgba(255,195,90,.25)"; L.fillRect(Math.round(q[0] + Math.cos(an) * rr), Math.round(q[1] + Math.sin(an) * rr), 2, 2); } }
        const dir = V3.norm(V3.sub(b.rail.target, nose)), lq = proj(V3.sub(b.rail.target, V3.mul(dir, 160))); if (lq) sprScaled(S.lock[Math.floor(t * 10) % 2], lq[0], lq[1], locked ? 2.4 : 1.6);
        if (locked || Math.floor(t * 8) % 2) { L.fillStyle = checker(PAL.mag); const th = locked ? 6 : 3; L.fillRect(0, 0, iw, th); L.fillRect(0, ih - th, iw, th); L.fillRect(0, 0, th, ih); L.fillRect(iw - th, 0, th, ih); }
      } else if (!LY) { const dir = V3.norm(V3.sub(b.rail.target, nose)); tube(nose, dir, 2800, 22 * (0.9 + 0.1 * (Math.floor(t * 30) % 2)), [[1, PAL.magO], [0.8, PAL.magD], [0.55, PAL.mag], [0.25, "#ffffff"]]); }
    }
    for (const { e, z } of shots) if (z <= bz) drawShot(e, z);
    // 5) 내 탄 — 양 날개 포에서 조준 쪽으로
    if (!LY) for (const s of g.pb) { const sp = segProj([s.x - s.vx * 0.022, s.y - s.vy * 0.022, s.z - s.vz * 0.022], [s.x, s.y, s.z], 60); if (!sp) continue; const [a, c] = sp, th = Math.max(1, Math.min(4, Math.round((5 * f) / Math.max(20, c[2])))) + (s.big ? 2 : 0); pxLine(a[0], a[1], c[0], c[1], s.big ? PAL.goldO : PAL.cyD, th + 1); pxLine(a[0], a[1], c[0], c[1], s.big ? PAL.gold : PAL.cy, th); pxLine((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, c[0], c[1], "#ffffff", Math.max(1, th - 1)); }
    // 5-2) 내 미사일 — 크림 몸 + 흰 머리
    if (!LY) { for (const lt of g.light || []) { const q = proj([lt.x, lt.y, lt.z]); if (q) { const s2 = lt.big ? 4 : 2; L.fillStyle = lt.big ? PAL.cream : PAL.gold; L.fillRect(Math.round(q[0] - s2 / 2), Math.round(q[1] - s2 / 2), s2, s2); } } if (g.p && g.p.absT > 0) { const rr = Math.round(ih * (0.16 + (0.4 - g.p.absT) * 0.08)), n = Math.max(32, Math.ceil((TAU * rr) / 3)); L.fillStyle = PAL.cyL; for (let i = 0; i < n; i++) { const an = (i / n) * TAU; L.fillRect(Math.round(iw / 2 + Math.cos(an) * rr), Math.round(ih / 2 + Math.sin(an) * rr), 2, 2); } } }
    if (!LY) for (const m of g.pm || []) { const sp = segProj([m.x - m.v[0] * 0.03, m.y - m.v[1] * 0.03, m.z - m.v[2] * 0.03], [m.x, m.y, m.z], 30); if (!sp) continue; const [a0, c0] = sp, th = clamp(Math.round((7 * f) / Math.max(20, c0[2])), 1, 5); pxLine(a0[0], a0[1], c0[0], c0[1], PAL.goldO, th + 2); pxLine(a0[0], a0[1], c0[0], c0[1], PAL.cream, th); L.fillStyle = "#ffffff"; L.fillRect(Math.round(c0[0] - th / 2), Math.round(c0[1] - th / 2), th + 1, th + 1); }
    // 6) 효과 — 맞은 불꽃 · 폭발
    for (const e of g.fx) {
      if (LY && (e.kind === "boom" || e.kind === "spark")) continue;
      if (e.kind === "boom") { const q = proj([e.x, e.y, e.z]); if (!q) continue; const fr = S.boom[e.size || "M"], kk = 1 - e.life / e.max, im = fr[Math.min(fr.length - 1, Math.floor(kk * fr.length))], base = e.size === "L" ? 40 : e.size === "S" ? 9 : 20; sprScaled(im, q[0], q[1], clamp(((e.R || 30) * f) / q[2] / base, 0.2, 4)); }
      else if (e.kind === "num") { if (!HUD) continue; const q = proj([e.x, e.y, e.z]); if (!q) continue; const k = 1 - e.life / e.max; if (k > 0.75 && Math.floor(t * 20) % 2) continue; drawNum(e.v, q[0] + e.jx, q[1] - 6 - k * 14, e.gold ? 3 : 2, e.gold ? PAL.gold : e.gray ? "#9a96b8" : "#ffffff"); }
      else if (e.kind === "spark") { const q = proj([e.x, e.y, e.z]); if (!q) continue; spr((e.gold ? S.sparkG : e.gray ? S.sparkA : S.spark)[e.life > e.max * 0.6 ? 0 : e.life > e.max * 0.3 ? 1 : 2], q[0], q[1]); }
    }
    // 전장 공 벽 — 가장자리 140 안쪽부터 점 그물(5단계 줄어들면 분홍)
    if (g.arena && V3.len(cam.C) > g.arena - 260 && !LY) { const R0 = g.arena, col = g.edgeHot ? PAL.mag : PAL.vioL; L.fillStyle = col; for (const u of SPH) { const P = V3.mul(u, R0); if (V3.len(V3.sub(P, cam.C)) > 420) continue; const q = proj(P); if (!q) continue; L.fillRect(Math.round(q[0]), Math.round(q[1]), q[2] < 160 ? 2 : 1, q[2] < 160 ? 2 : 1); } }
    // 7) 가까운 먼지(움직임)
    if (lastC && !LY) { const mv = V3.sub(cam.C, lastC); L.fillStyle = "#8e89b8"; for (const d of dust) { const P = [cam.C[0] + d[0] * 240, cam.C[1] + d[1] * 240, cam.C[2] + d[2] * 240], q = proj(P), q2 = proj(V3.sub(P, V3.mul(mv, 3))); if (q && q2 && q[2] > 40) pxLine(q2[0], q2[1], q[0], q[1], "#8e89b8", 1); } }
    lastC = cam.C;
    // 수리 키트 — 위아래로 둥실 · 둘레 초록 점 고리 · 끝 3초는 깜빡 · 화면 밖이면 초록 화살
    for (const k of g.kits || []) {
      if (k.life < 3 && Math.floor(t * 8) % 2) continue;
      const P = [k.x, k.y + Math.sin(t * 2.2 + (k.ph || 0)) * 4, k.z], qq = proj(P); // 11/22 끌려오며 바뀌는 k.x 를 위상에 쓰면 떨림
      const d = V3.sub(P, cam.C), z = V3.dot(d, cam.F), x = V3.dot(d, cam.Rt), y = -V3.dot(d, cam.Up), on = qq && qq[0] > 8 && qq[1] > 8 && qq[0] < iw - 8 && qq[1] < ih - 8;
      if (on && !LY) { const kk = clamp((26 * f) / qq[2] / 15, 0.6, 3); sprScaled(S.kit, qq[0], qq[1], kk); L.fillStyle = "#3dff9a"; const rr = Math.round(15 * kk * 0.8); for (let i = 0; i < 16; i++) { const an = (i / 16) * TAU + t * 2; L.fillRect(Math.round(qq[0] + Math.cos(an) * rr), Math.round(qq[1] + Math.sin(an) * rr), 2, 2); } }
      else if (HUD) { const an = Math.atan2(z > 0 ? y : -y, z > 0 ? x : -x), ex = clamp(iw / 2 + Math.cos(an) * (iw / 2 - 18), 14, iw - 14), ey = clamp(ih / 2 + Math.sin(an) * (ih / 2 - 18), 14, ih - 14); sprScaled(S.warnK[((Math.round(((an + Math.PI / 2) / TAU) * 16) % 16) + 16) % 16], ex, ey, 1.4); }
    }
    // 8) 화면 밖에서 오는 탄 — 가장자리 화살
    if (HUD) {
    // 11/16 "뭐에 맞는지 모르겠어" — 동그란 탄도 나를 스쳐 갈 것(가장 가까이 60 안)이면 화살
    const close = (e) => { const r = V3.sub([e.x, e.y, e.z], cam.C), v = [e.vx, e.vy, e.vz], vv = V3.dot(v, v) || 1, tt = -V3.dot(r, v) / vv; return tt > 0 && V3.len(V3.add(r, V3.mul(v, tt))) < 60; };
    const near = g.eb.filter((e) => e.kind !== "mine" && close(e)).map((e) => [e, V3.len(V3.sub([e.x, e.y, e.z], cam.C))]).filter(([, d]) => d < 460).sort((x, y) => x[1] - y[1]).slice(0, 10);
    for (const [e] of near) {
      const d = V3.sub([e.x, e.y, e.z], cam.C);
      const z = V3.dot(d, cam.F), x = V3.dot(d, cam.Rt), y = -V3.dot(d, cam.Up);
      const sx = z > 6 ? iw / 2 + (x * f) / z : null, sy = z > 6 ? ih / 2 + (y * f) / z : null;
      if (sx !== null && sx > 6 && sy > 6 && sx < iw - 6 && sy < ih - 6) continue;
      const a = Math.atan2(y, x), ex = iw / 2 + Math.cos(a) * (iw / 2 - 12), ey = ih / 2 + Math.sin(a) * (ih / 2 - 12);
      spr(S.warn[((Math.round(((a + Math.PI / 2) / TAU) * 16) % 16) + 16) % 16], clamp(ex, 10, iw - 10), clamp(ey, 10, ih - 10));
    }
    }
    // 보스가 화면 밖이면 가장자리에 금빛 화살 · 고정(오른쪽 클릭) 중이면 보스 둘레 괄호
    if (HUD) { const BP = [b.x, b.y, b.z], d = V3.sub(BP, cam.C), z = V3.dot(d, cam.F), x = V3.dot(d, cam.Rt), y = -V3.dot(d, cam.Up), sx = z > 6 ? iw / 2 + (x * f) / z : null, sy = z > 6 ? ih / 2 + (y * f) / z : null;
      const on = sx !== null && sx > 12 && sy > 12 && sx < iw - 12 && sy < ih - 12;
      if (!on && !(g.won && g.deadT > 0.5)) { const an = Math.atan2(y, x), ex = clamp(iw / 2 + Math.cos(an) * (iw / 2 - 18), 14, iw - 14), ey = clamp(ih / 2 + Math.sin(an) * (ih / 2 - 18), 14, ih - 14); sprScaled(S.warnG[((Math.round(((an + Math.PI / 2) / TAU) * 16) % 16) + 16) % 16], ex, ey, 1.4); }
      else if (on && g.lockOn) { const k = 14 + Math.round(Math.sin(t * 12) * 2); L.fillStyle = PAL.gold; for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { L.fillRect(Math.round(sx + dx * k - (dx > 0 ? 6 : 0)), Math.round(sy + dy * k), 7, 2); L.fillRect(Math.round(sx + dx * k), Math.round(sy + dy * k - (dy > 0 ? 6 : 0)), 2, 7); } } }
    // 9) 코로나 폭발 — 가운데서 퍼지는 금빛 고리 + 바둑 점 번쩍
    // 궁극기 모으기 — 화면이 어두워지고 금빛이 조준점으로 모임
    if (((g.ultFx && g.ultFx.t < 0.45) || (g.torp && g.torp.ph === "charge")) && LY) { L.globalAlpha = 0.5; L.fillStyle = "#05040c"; L.fillRect(0, 0, iw, ih); L.globalAlpha = 1; } // 11/22 일식 어뢰 모음도 어둡게
    else if (g.ultFx && g.ultFx.t < 0.45) { const k = g.ultFx.t / 0.45; L.fillStyle = checker("#05040c"); L.fillRect(0, 0, iw, ih); for (let i = 0; i < 60; i++) { const an = i * 2.39996 + t * 0.5, rr = (1 - ((k * 1.6 + i / 60) % 1)) * Math.hypot(iw, ih) * 0.5; L.fillStyle = i % 3 ? PAL.cy : PAL.cyL; L.fillRect(Math.round(iw / 2 + Math.cos(an) * rr), Math.round(ih / 2 + Math.sin(an) * rr), 2, 2); } const r0 = Math.round(10 + k * 26); L.fillStyle = PAL.cyL; for (let i = 0; i < 48; i++) { const an = (i / 48) * TAU; L.fillRect(Math.round(iw / 2 + Math.cos(an) * r0), Math.round(ih / 2 + Math.sin(an) * r0), 2, 2); } }
    // 궁극기 충격파 — 보스 자리에서 퍼지는 금빛 고리(세계 크기 1100까지)
    if (g.wave && !LY) { const qq = proj(g.wave.at); if (qq) { const k = g.wave.t / 0.9, R0 = (k * 1100 * f) / qq[2]; for (const [m, th, col] of [[1, 4, PAL.cream], [0.94, 3, PAL.gold], [0.86, 2, PAL.goldD]]) { const rr = R0 * m, n = Math.max(24, Math.ceil((TAU * rr) / 3)); L.fillStyle = col; for (let i = 0; i < n; i++) { if (k > 0.55 && (i + Math.floor(t * 20)) % 3 === 0) continue; const an = (i / n) * TAU; L.fillRect(Math.round(qq[0] + Math.cos(an) * rr), Math.round(qq[1] + Math.sin(an) * rr * 0.9), th, th); } } } }
    if (g.bombT > 0 && !LY) { const k = 1 - g.bombT / 1.1, r = k * Math.hypot(iw, ih) * 0.75, cx = iw / 2, cy = ih / 2; L.fillStyle = PAL.cream; for (const [rr, th, col] of [[r, 3, PAL.cream], [r * 0.92, 2, PAL.gold], [r * 0.82, 1, PAL.goldD]]) { L.fillStyle = col; const n = Math.max(16, Math.ceil(TAU * rr / 2)); for (let i = 0; i < n; i++) { const a = (i / n) * TAU; L.fillRect(Math.round(cx + Math.cos(a) * rr), Math.round(cy + Math.sin(a) * rr), th, th); } } }
    if (g.screenFlash > 0 && LY) { L.globalAlpha = Math.min(0.4, g.screenFlash * 2.5); L.fillStyle = g.screenFlashCol || PAL.cream; L.fillRect(0, 0, iw, ih); L.globalAlpha = 1; }
    else if (g.screenFlash > 0) { const col = g.screenFlashCol || PAL.cream; L.fillStyle = g.screenFlash > 0.12 ? col : checker(col); L.fillRect(0, 0, iw, ih); }
    // 맞음 — 화면 가장자리 붉은 테(짧게) · 방어막 켜진 동안 시안 테
    const frame = (col, th) => { L.fillStyle = checker(col); L.fillRect(0, 0, iw, th); L.fillRect(0, ih - th, iw, th); L.fillRect(0, 0, th, ih); L.fillRect(iw - th, 0, th, ih); };
    if (g.redT > 0 && !LY) frame("#ff4d6d", 4);
    if (g.p && g.p.shieldT > 0 && !LY && (g.p.shieldT > 0.5 || Math.floor(t * 10) % 2)) { frame(PAL.cy, 5); L.fillStyle = PAL.cyL; for (let i = 0; i < 40; i++) { const an = (i / 40) * TAU + t; L.fillRect(Math.round(iw / 2 + Math.cos(an) * ih * 0.46), Math.round(ih / 2 + Math.sin(an) * ih * 0.46), 1, 1); } }
    // 10) 조준점 · 폰 스틱
    const toLow = (x, y) => [Math.round((x * dpr) / PX), Math.round((y * dpr) / PX)];
    if (view.aim && HUD) {
      const [X, Y] = toLow(view.aim.x, view.aim.y);
      spr(S.cross, X, Y);
      // 궁극기 — 조준점 둘레 금색 고리(차오른 만큼 · 다 차면 깜빡)
      { const u = clamp(g.ult || 0, 0, 1), rr = phone ? 36 : 33, n = 72, full = u >= 1, on = Math.floor(t * 6) % 2; for (let i = 0; i < n; i++) { const an = -Math.PI / 2 + (i / n) * TAU, lit = i / n < u; if (!lit && i % 3) continue; const x = Math.round(X + Math.cos(an) * rr), y = Math.round(Y + Math.sin(an) * rr); if (lit) { L.fillStyle = "#05040c"; L.fillRect(x - 1, y - 1, 4, 4); L.fillStyle = full ? (on ? "#ffffff" : PAL.cream) : PAL.gold; L.fillRect(x, y, 2, 2); } else { L.fillStyle = "rgba(255,195,90,.35)"; L.fillRect(x, y, 1, 1); } } }
      // 맞은 쪽 — 조준점 둘레 붉은 호(공격이 날아온 방향 · 뒤면 아래)
      if (g.hurtT > 0 && g.hurtDir && (g.hurtT > 0.3 || Math.floor(t * 12) % 2)) {
        const dx = V3.dot(g.hurtDir, cam.Rt), dy = -V3.dot(g.hurtDir, cam.Up), dz = V3.dot(g.hurtDir, cam.F);
        const an = Math.hypot(dx, dy) < 0.08 ? (dz > 0 ? -Math.PI / 2 : Math.PI / 2) : Math.atan2(dy, dx), R0 = phone ? 44 : 40;
        for (let i = -9; i <= 9; i++) { const aa = an + i * 0.05, x = Math.round(X + Math.cos(aa) * R0), y = Math.round(Y + Math.sin(aa) * R0); L.fillStyle = "#05040c"; L.fillRect(x - 2, y - 2, 5, 5); }
        for (let i = -9; i <= 9; i++) { const aa = an + i * 0.05, x = Math.round(X + Math.cos(aa) * R0), y = Math.round(Y + Math.sin(aa) * R0); L.fillStyle = Math.abs(i) < 4 ? "#ffd0dc" : "#ff4d6d"; L.fillRect(x - 1, y - 1, 3, 3); }
      }
      // 맞힘 X 표(맞힐 때마다 0.1초)
      if (g.hitT > 0) { L.fillStyle = "#05040c"; for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) for (let k = 5; k <= 9; k++) L.fillRect(X + sx * k - 1, Y + sy * k - 1, 3, 3); L.fillStyle = "#ffffff"; for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) for (let k = 5; k <= 9; k++) L.fillRect(X + sx * k, Y + sy * k, 1, 1); }
      // 조준점 오른쪽 세로 = 남은 탄 · 아래 가로 = 부스터 남은 게이지(왼쪽부터 · 쓰는 동안 흰색 · 다 써서 잠기면 분홍) — B 결: 바탕 가는 실선 위 띠 · 양 끝 눈금(11/16 과열 → 장전)
      const pl = g.p;
      if (pl) {
        const len = phone ? 30 : 28, th = 2, gap = 21, line = "rgba(201,195,255,.45)", tick = "#c9c3ff", edge = "#05040c";
        // 오른쪽 세로 = 남은 탄(위에서부터 줄어듦) · 장전 중엔 흰 띠가 아래부터 차오름
        const MAGN = 60, RLD = 1.4, hx = X + gap, hy = Y - len / 2;
        L.fillStyle = line; L.fillRect(hx, hy, 1, len);
        L.fillStyle = tick; L.fillRect(hx - 2, hy - 1, 5, 1); L.fillRect(hx - 2, hy + len, 5, 1);
        const am = pl.reloadT > 0 ? 1 - pl.reloadT / RLD : clamp((pl.ammo ?? MAGN) / MAGN, 0, 1), af = Math.round(len * am);
        if (af) { L.fillStyle = edge; L.fillRect(hx - 1, hy + len - af - 1, th + 2, af + 2); L.fillStyle = pl.reloadT > 0 ? "#ffffff" : am < 0.25 ? PAL.gold : PAL.cyL; L.fillRect(hx, hy + len - af, th, af); }
        const bf = clamp(pl.boostE ?? 1, 0, 1), ready = !pl.boostLock;
        const bx = X - len / 2, by = Y + gap, bw = Math.round(len * bf);
        L.fillStyle = line; L.fillRect(bx, by, len, 1);
        L.fillStyle = tick; L.fillRect(bx - 1, by - 2, 1, 5); L.fillRect(bx + len, by - 2, 1, 5);
        if (bw) { L.fillStyle = edge; L.fillRect(bx - 1, by - 1, bw + 2, th + 2); L.fillStyle = !ready ? PAL.magD : pl.boosting ? "#ffffff" : PAL.cyL; L.fillRect(bx, by, bw, th); }
      }
    }
    const s = view.stick?.move;
    if (s) { const [ox, oy] = toLow(s.ox, s.oy), [x, y] = toLow(s.x, s.y), R = Math.round((46 * dpr) / PX), dx = x - ox, dy = y - oy, m = Math.hypot(dx, dy), q = m > R ? R / m : 1; L.fillStyle = PAL.cyD; const n = Math.ceil(TAU * R); for (let i = 0; i < n; i += 2) { const a = (i / n) * TAU; L.fillRect(Math.round(ox + Math.cos(a) * R), Math.round(oy + Math.sin(a) * R), 1, 1); } const kr = Math.round((16 * dpr) / PX); L.fillStyle = checker(PAL.cyD); for (let yy = -kr; yy <= kr; yy++) { const hw = Math.sqrt(kr * kr - yy * yy); L.fillRect(Math.round(ox + dx * q - hw), Math.round(oy + dy * q + yy), Math.round(hw * 2), 1); } }
    // 키워 옮기기
  }
  // 기기 픽셀 크기 → 낮은 해상도 판 크기(캔버스 크기로 쓴다)
  const sizeFor = (dw, dh) => { const px = pixelScale(dw, dh, phone); return [Math.ceil(dw / px), Math.ceil(dh / px), px]; };
  // 11/17 매끈한 화면 표시(bossHud)가 쓰는 카메라 · 투영(낮은 해상도 판 좌표 → BossFight 가 기기 픽셀로 키움)
  return { draw, sizeFor, proj: (P) => proj(P), get cam() { return cam; }, get iw() { return iw; }, get ih() { return ih; }, get f() { return f; }, get PX() { return PX; } };
}
