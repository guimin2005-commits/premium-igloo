// 📌 문지기 1인칭 쌍포(11/16 운영자 "매끈한 3D" · "3D 갈거면 좀 더 디테일 요소 집어넣어 · 색이나 명암이나")
//   기체 맞춤(11/16 "이거 기체에 달려있는 거 맞지?" · "이걸로 넣어"): 아래 가운데 기수(V자 두 면) + 어깨에 받침대로 달린 각진 포드(육각 단면)
//   색은 고른 기체를 따른다(은빛 날개 · 그림자 날개 — CRAFT_PAL). 에너지(방열구 · 가속 레일) = 분홍, 등 = 시안
//   오른쪽 반(포 한 문 + 기수 오른쪽 면)을 3D 조각으로 짜서 기기 픽셀로 한 번 굽는다. 왼쪽은 좌우 뒤집어 그린다.
//   칠: 면마다 한 색(빛 세기 다섯 단을 이음) · 위쪽 모서리 밝은 테 · 틈 그늘 · 먼 쪽 살짝 어둡게 · 면 이음선 · 가장자리 부드럽게(겹쳐 찍기)
//   광택 그라데이션 · 흐린 빛 번짐은 쓰지 않는다. 시안: .claude/mockups/season3/gun/gun.html ?v=P11&craft=silver|shadow
//   코일 심 색 = 분홍(평소) · 꺼짐(과열 — BossFight 가 깜빡임) → 두 장 구워 둔다.

// 포구 화면 자리(가운데에서 가로 · 세로 비율) — 굽기와 쏘기(BossFight)가 같은 값을 쓴다
// 12/30 폰은 가로로 눕혀 그림 — 자리는 PC 와 같고(GUN(false)), 납작하고 긴 화면에서 너무 당겨 보이지 않게 세로 시야 49도를 지킴
export const GUN = (phone) => ({ x: phone ? 0.25 : 0.224, y: phone ? 0.8 : 0.763 });
export const landF = (w, h) => Math.min(w / 2 / Math.tan((35 * Math.PI) / 180), h / 2 / Math.tan((24.5 * Math.PI) / 180));
export const GUN_FOV = (phone) => (phone ? 60 : 70);
const MZ = 31.6; // 포구 깊이(카메라 앞, 포 단위)

const PALS = {
  plate: ["#ffffff", "#e4e1f4", "#c9c5e2", "#a7a3c9", "#8a86ad"],
  steel: ["#9a95c0", "#7f7aa6", "#67638d", "#524e78", "#3c3960"],
  dark: ["#3a3560", "#2c2854", "#221e44", "#1b1838", "#14112b"],
  glow: ["#c8feff", "#c8feff", "#00f0ff", "#00f0ff", "#0b6f86"],
  hull: ["#e4e1f4", "#c9c5e2", "#a7a3c9", "#8a86ad", "#6e6a93"],
  navy: ["#6a64a3", "#524c88", "#3e396e", "#2e2a57", "#211d42"],
  gold: ["#ffe9a8", "#ffd06a", "#ffc35a", "#d99a2b", "#9a6510"],
  gun: ["#8a86b0", "#6c6893", "#524e78", "#3d3960", "#2a2748"],
  pink: ["#ffd0e4", "#ff8ac0", "#ff3d8b", "#ff3d8b", "#8e1650"],
  off: ["#7a2450", "#6a1f45", "#4a1030", "#4a1030", "#2c0a1f"],
};
// 기체 색(은빛 날개 · 그림자 날개) — hull 몸 · acc 보라 판 · line 판 줄
const CRAFT_PAL = {
  silver: { hull: ["#ffffff", "#e4e1f4", "#c9c5e2", "#a7a3c9", "#8a86ad"], acc: ["#9b84e6", "#7f66cf", "#6a50b8", "#553f99", "#3f2e78"], line: ["#9a95c0", "#9a95c0", "#8a86ad", "#8a86ad", "#6e6a93"] },
  shadow: { hull: ["#8584ad", "#6f6d97", "#5d5b82", "#4a4870", "#34324f"], acc: ["#4a4870", "#3d3b60", "#34324f", "#25233b", "#1a1830"], line: ["#7a78a3", "#7a78a3", "#6a6893", "#5d5b82", "#4a4870"] },
};
const LIGHT = (() => { const v = [0, 0.85, -0.45], n = Math.hypot(...v); return v.map((x) => x / n); })();
const hex3 = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// 단면 c0(z0) → c1(z1) 각기둥
const prism = (z0, c0, z1, c1, m, flat) => {
  const A = c0.map(([x, y]) => [x, y, z0]), B = c1.map(([x, y]) => [x, y, z1]), n = A.length, faces = [A, B];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([A[i], A[j], B[j], B[i]]); }
  const all = [...A, ...B], cen = [0, 1, 2].map((k) => all.reduce((s, p) => s + p[k], 0) / all.length);
  return { faces, cen, m, flat };
};

const face = (pts, cen, m, flat) => ({ faces: [pts], cen, m, flat });
// 육각 단면(가로로 넓고 위가 평평 · 옆 모서리가 뾰족한 스텔스 결)
const hexS = (cx, cy, w, h) => [[cx + w, cy], [cx + w * 0.62, cy + h], [cx - w * 0.62, cy + h], [cx - w, cy], [cx - w * 0.62, cy - h * 0.7], [cx + w * 0.62, cy - h * 0.7]];
// 오른쪽 반 — (ax, ay) = 포신 축(카메라 기준, 포 단위). heat = "pink" | "off"
function gunParts(ax, ay, heat, craft) {
  const C = CRAFT_PAL[craft] || CRAFT_PAL.silver, P = [];
  const pod = (z) => { const k = (z - 5) / 17; return { cx: ax + 0.7 - 0.45 * k, cy: ay - 0.35 + 0.2 * k, w: 2.3 - 0.85 * k, h: 1.15 - 0.35 * k }; };
  const box = (z0, x0, x1, y0, y1, z1, m, flat) => prism(z0, [[x1, y0], [x1, y1], [x0, y1], [x0, y0]], z1, [[x1, y0], [x1, y1], [x0, y1], [x0, y0]], m, flat);
  // 받침대(포드 아래 → 기체 어깨)
  { const a0 = pod(8), a1 = pod(18); P.push(prism(8, [[a0.cx + 0.75, a0.cy - 0.7], [a0.cx + 0.75, -12.5], [a0.cx - 0.15, -12.5], [a0.cx - 0.15, a0.cy - 0.7]], 18, [[a1.cx + 0.55, a1.cy - 0.5], [a1.cx + 0.55, -12.5], [a1.cx - 0.05, -12.5], [a1.cx - 0.05, a1.cy - 0.5]], C.acc)); }
  // 포드 몸통(육각 · 앞으로 좁아짐) → 앞 깎임
  { const a0 = pod(5), a1 = pod(22); P.push(prism(5, hexS(a0.cx, a0.cy, a0.w, a0.h), 22, hexS(a1.cx, a1.cy, a1.w, a1.h), C.hull)); P.push(prism(22, hexS(a1.cx, a1.cy, a1.w, a1.h), 24.6, hexS(ax, ay, 0.8, 0.5), C.hull)); }
  // 안쪽 옆 모서리 시안 등줄
  { const a0 = pod(9), a1 = pod(21.5); P.push(prism(9, [[a0.cx - a0.w - 0.04, a0.cy + 0.1], [a0.cx - a0.w + 0.12, a0.cy + 0.14], [a0.cx - a0.w + 0.12, a0.cy - 0.06], [a0.cx - a0.w - 0.04, a0.cy - 0.1]], 21.5, [[a1.cx - a1.w - 0.04, a1.cy + 0.08], [a1.cx - a1.w + 0.1, a1.cy + 0.11], [a1.cx - a1.w + 0.1, a1.cy - 0.05], [a1.cx - a1.w - 0.04, a1.cy - 0.08]], "glow", 1)); }
  // 윗면 — 가운데 보라 등줄 · 판 이음 넷 · 분홍 방열구 셋 · 호박색 표식 · 볼트
  { const a0 = pod(7), a1 = pod(20), t0 = a0.cy + a0.h, t1 = a1.cy + a1.h; P.push(prism(7, [[a0.cx + 0.45, t0 - 0.02], [a0.cx + 0.25, t0 + 0.32], [a0.cx - 0.25, t0 + 0.32], [a0.cx - 0.45, t0 - 0.02]], 20, [[a1.cx + 0.3, t1 - 0.02], [a1.cx + 0.18, t1 + 0.22], [a1.cx - 0.18, t1 + 0.22], [a1.cx - 0.3, t1 - 0.02]], C.acc)); }
  for (const z of [11, 13.6, 19.6, 21.2]) { const p = pod(z), t = p.cy + p.h; P.push(box(z, p.cx - p.w * 0.62, p.cx + p.w * 0.62, t - 0.02, t + 0.03, z + 0.1, "dark", 3)); }
  for (const z of [15.6, 17.1, 18.6]) { const p = pod(z), t = p.cy + p.h; P.push(box(z, p.cx - p.w * 0.55, p.cx - 0.45, t - 0.02, t + 0.04, z + 0.75, heat, 2)); }
  { const p0 = pod(21.9), p1 = pod(22); P.push(prism(21.9, hexS(p0.cx, p0.cy, p0.w + 0.03, p0.h + 0.03), 22.15, hexS(p1.cx, p1.cy, p1.w + 0.03, p1.h + 0.03), "dark", 3)); }
  for (const x of [0.25, 0.6]) { const p = pod(20.4), t = p.cy + p.h; P.push(box(20.3, p.cx + x, p.cx + x + 0.22, t - 0.02, t + 0.04, 20.9, "gold", 1)); }
  for (const z of [16.2, 18.2]) { const p = pod(z), t = p.cy + p.h; P.push(box(z, p.cx + p.w * 0.45, p.cx + p.w * 0.45 + 0.16, t - 0.02, t + 0.08, z + 0.2, "steel")); }
  // 포신(어두운 강철 · 육각) + 분홍 가속 레일 둘(위 · 안쪽) + 윗면 홈 + 고리 둘
  P.push(prism(24, hexS(ax, ay, 0.78, 0.52), 30.3, hexS(ax, ay, 0.72, 0.48), "gun"));
  P.push(box(24.6, ax - 0.2, ax + 0.2, ay + 0.5, ay + 0.64, 30, heat, 2));
  P.push(box(24.6, ax - 0.9, ax - 0.74, ay - 0.1, ay + 0.14, 30, heat, 2));
  for (const z of [25.4, 26.6, 27.8]) P.push(box(z, ax - 0.62, ax - 0.3, ay + 0.47, ay + 0.55, z + 0.6, "dark", 3));
  for (const z of [26.2, 28.8]) P.push(prism(z, hexS(ax, ay, 0.86, 0.6), z + 0.3, hexS(ax, ay, 0.86, 0.6), "steel"));
  // 포구(넓은 끌 모양) · 홈 · 비스듬한 날개 둘 · 끝 시안 등
  P.push(prism(30.2, hexS(ax, ay, 1.1, 0.66), 31.6, hexS(ax, ay + 0.04, 0.92, 0.55), "steel"));
  P.push(prism(30.75, hexS(ax, ay, 1.12, 0.68), 30.95, hexS(ax, ay, 1.12, 0.68), "dark", 3));
  for (const d of [-1, 1]) P.push(prism(29.6, [[ax + d * 0.55, ay + 0.5], [ax + d * 1.15, ay + 1.0], [ax + d * 1.05, ay + 1.08], [ax + d * 0.45, ay + 0.56]], 31.4, [[ax + d * 0.5, ay + 0.5], [ax + d * 0.85, ay + 0.8], [ax + d * 0.78, ay + 0.86], [ax + d * 0.42, ay + 0.55]], C.acc));
  P.push(box(30.5, ax + 0.72, ax + 0.95, ay + 0.36, ay + 0.52, 31.4, "glow", 1));
  // 기수 오른쪽 면 — 가운데 능선(포 축보다 2.9 아래)에서 바깥으로 내려감 · 앞전과 나란한 판 줄 둘 · 보라 갈매기 무늬 · 끝 시안 등(반쪽)
  // 기수 높이 = 포 높이 따라(폰은 포가 더 아래)
  const Y = (x) => ay - 2.925 - 0.075 * Math.abs(x), TIP = 33, LE = (z) => ((TIP - z) * 40) / 33;
  P.push(face([[-0.08, Y(0), TIP], [LE(12), Y(LE(12)), 12], [-0.08, Y(0), 12]], [0, -20, 20], C.hull)); // 카메라 앞(z 12)까지만 · 가운데를 살짝 넘겨 좌우 반쪽이 겹치게(이음 줄 없게)
  for (const d of [2.2, 5.4]) { const z0 = 30 - d, z1 = 13, x0 = Math.max(0, LE(z0) - d), x1 = LE(z1) - d, w = 0.08; P.push(face([[x0, Y(x0) + 0.02, z0], [x1, Y(x1) + 0.02, z1], [x1, Y(x1) + 0.02, z1 - w * 4], [x0, Y(x0) + 0.02, z0 - w * 4]], [0, -20, 10], C.line, 3)); }
  P.push(face([[0, Y(0) + 0.03, 29.5], [3.2, Y(3.2) + 0.03, 27.6], [3.2, Y(3.2) + 0.03, 26.9], [0, Y(0) + 0.03, 28.8]], [0, -20, 10], C.acc));
  P.push(prism(32.2, [[0.18, Y(0)], [0.18, Y(0) + 0.12], [0, Y(0) + 0.12], [0, Y(0)]], 32.9, [[0.12, Y(0)], [0.12, Y(0) + 0.1], [0, Y(0) + 0.1], [0, Y(0)]], "glow", 1));
  return P;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = (a) => { const n = Math.hypot(...a) || 1; return a.map((x) => x / n); };

// 포 한 장 굽기 — dw · dh = 화면 기기 픽셀, heat = "pink" | "off", craft = "silver" | "shadow"
//   돌려줌: { cv, x, y, mx, my } — cv 를 (x, y)에 그린다(오른쪽 포). (mx, my) = 포구 기기 픽셀 자리
export function bakeGun(dw, dh, phone, heat = "pink", craft = "silver", land = false) {
  const SS = dw * dh > 2.2e6 ? 1 : 2; // 큰 화면(고해상 폰 · 4K)은 겹쳐 찍기 생략
  const fov = GUN_FOV(phone), F = (land ? landF(dw, dh) : dw / 2 / Math.tan((fov * Math.PI) / 360)) * SS, cx = (dw / 2) * SS, cy = (dh / 2) * SS;
  const gp = GUN(phone), ax = (gp.x * dw * SS * MZ) / F, ay = (-(gp.y - 0.5) * dh * SS * MZ) / F;
  const parts = gunParts(ax, ay, heat, craft);
  const proj = (p) => [cx + (p[0] * F) / p[2], cy - (p[1] * F) / p[2], 1 / p[2]];
  // 굽는 칸 = 화면에 보이는 부분(바깥 테 2칸 여유)
  const R = 2, SW = dw * SS, SH = dh * SS;
  let bx0 = SW, bx1 = 0, by0 = SH, by1 = 0;
  for (const { faces } of parts) for (const F0 of faces) for (const v of F0) { const [x, y] = proj(v); bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
  const X0 = Math.max(Math.floor(SW / 2) - R - 2, Math.floor(bx0) - R - 2, 0), X1 = Math.min(SW - 1, Math.ceil(bx1) + R + 2), Y0 = Math.max(0, Math.floor(by0) - R - 2), Y1 = Math.min(SH - 1, Math.ceil(by1) + R + 2);
  const BW = X1 - X0 + 1, BH = Y1 - Y0 + 1;
  const zb = new Float32Array(BW * BH), fid = new Int32Array(BW * BH).fill(-1), col = new Uint32Array(BW * BH), FN = [], FE = [], FL = [];
  let id = 0;
  for (const { faces, cen, m, flat } of parts) {
    const T = (PALS[m] || m).map(hex3);
    for (const P of faces) {
      let n = nrm(cr(sub(P[1], P[0]), sub(P[2], P[0])));
      if (!isFinite(n[0])) continue;
      const fc = [0, 1, 2].map((k) => P.reduce((s, p) => s + p[k], 0) / P.length);
      if (dot(n, sub(fc, cen)) < 0) n = n.map((x) => -x);
      if (dot(n, fc) >= 0) continue; // 카메라를 등진 면
      id++; FN[id] = n; FE[id] = flat != null && flat < 3; FL[id] = dot(n, LIGHT);
      let c;
      if (flat != null) c = T[flat];
      else { const t = Math.max(0, Math.min(1, (FL[id] + 0.35) / 1.2)), pos = (1 - t) * (T.length - 1), k0 = Math.floor(pos), k1 = Math.min(T.length - 1, k0 + 1), f = pos - k0; c = [0, 1, 2].map((k) => Math.round(T[k0][k] + (T[k1][k] - T[k0][k]) * f)); }
      const cc = (c[0] << 16) | (c[1] << 8) | c[2];
      const S = P.map((v) => { const q = proj(v); return [q[0] - X0, q[1] - Y0, q[2]]; });
      for (let t = 1; t < S.length - 1; t++) {
        const a = S[0], b = S[t], d = S[t + 1];
        const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], d[0]))), x1 = Math.min(BW - 1, Math.ceil(Math.max(a[0], b[0], d[0]))), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], d[1]))), y1 = Math.min(BH - 1, Math.ceil(Math.max(a[1], b[1], d[1])));
        const den = (b[1] - d[1]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[1] - d[1]); if (Math.abs(den) < 1e-9) continue;
        for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
          const x = px + 0.5, y = py + 0.5, w1 = ((b[1] - d[1]) * (x - d[0]) + (d[0] - b[0]) * (y - d[1])) / den, w2 = ((d[1] - a[1]) * (x - d[0]) + (a[0] - d[0]) * (y - d[1])) / den, w3 = 1 - w1 - w2;
          if (w1 < -1e-6 || w2 < -1e-6 || w3 < -1e-6) continue;
          const iz = w1 * a[2] + w2 * b[2] + w3 * d[2], i = py * BW + px;
          if (iz > zb[i]) { zb[i] = iz; fid[i] = id; col[i] = cc; }
        }
      }
    }
  }
  const EDGE = 0x1b1538, FOG = [0x24, 0x1f, 0x48], AO = [16, 12, 40], out = new Uint32Array(BW * BH), has = new Uint8Array(BW * BH);
  const mix = (c, t, k) => [c[0] + (t[0] - c[0]) * k, c[1] + (t[1] - c[1]) * k, c[2] + (t[2] - c[2]) * k];
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]], RAD = [2 * SS, 4 * SS, 7 * SS], RW = [1, 0.6, 0.35];
  for (let py = 0; py < BH; py++) for (let px = 0; px < BW; px++) {
    const i = py * BW + px, f = fid[i];
    if (f < 0) { // 바깥 테 — 칠한 칸이 2칸 안에 있으면(가운데 왼쪽은 뒤집은 반쪽이 채우므로 테 없음)
      if (X0 + px < SW / 2) continue;
      let near = false;
      for (let dy = -R; dy <= R && !near; dy++) for (let dx = -R; dx <= R; dx++) { const x = px + dx, y = py + dy; if (x < 0 || y < 0 || x >= BW || y >= BH || Math.abs(dx) + Math.abs(dy) > R) continue; if (fid[y * BW + x] >= 0) { near = true; break; } }
      if (near) { out[i] = EDGE; has[i] = 1; }
      continue;
    }
    const dep = 1 / zb[i];
    // 이음선 — 깊이가 끊기거나 면 방향이 바뀌는 자리
    let e = false;
    for (const j of [px < BW - 1 ? i + 1 : -1, py < BH - 1 ? i + BW : -1, px > 0 ? i - 1 : -1, py > 0 ? i - BW : -1]) {
      if (j < 0 || fid[j] < 0 || fid[j] === f) continue;
      if (zb[j] > zb[i] && dep - 1 / zb[j] > 0.5) { e = true; break; }
      if (j > i && dot(FN[fid[j]], FN[f]) < 0.9) { e = true; break; }
    }
    if (e) { out[i] = EDGE; has[i] = 1; continue; }
    let c = [col[i] >> 16, (col[i] >> 8) & 255, col[i] & 255];
    if (!FE[f]) {
      // 틈 그늘 — 둘레에 더 가까운(앞) 면이 있으면 어둡게
      let occ = 0;
      for (const [dx, dy] of DIRS) for (let r = 0; r < 3; r++) { const x = Math.round(px + dx * RAD[r]), y = Math.round(py + dy * RAD[r]); if (x < 0 || y < 0 || x >= BW || y >= BH) continue; const j = y * BW + x; if (fid[j] >= 0 && 1 / zb[j] < dep - 0.3) { occ += RW[r]; break; } }
      c = mix(c, AO, Math.min(0.5, occ * 0.09));
      // 먼 쪽은 살짝 어둡게
      c = mix(c, FOG, Math.max(0, Math.min(1, (dep - 17) / 16)) * 0.3);
      // 위쪽 모서리 밝은 테
      const open = (j) => j >= 0 && (fid[j] < 0 || 1 / zb[j] > dep + 0.3);
      if (FN[f][1] > -0.3) { let o = false; for (let k = 1; k <= 1 + SS; k++) if (py >= k && open(i - k * BW)) { o = true; break; } if (o) c = mix(c, [255, 255, 255], FL[f] > 0.3 ? 0.55 : 0.35); }
    }
    out[i] = (Math.round(c[0]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[2]); has[i] = 1;
  }
  // 겹쳐 찍은 칸 → 기기 픽셀(덮인 만큼 투명도)
  const ox = Math.floor(X0 / SS), oy = Math.floor(Y0 / SS), OW = Math.ceil((X1 + 1) / SS) - ox, OH = Math.ceil((Y1 + 1) / SS) - oy;
  const cv = document.createElement("canvas"); cv.width = Math.max(1, OW); cv.height = Math.max(1, OH);
  const cx2 = cv.getContext("2d"), im = cx2.createImageData(cv.width, cv.height), d = im.data;
  for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const X = (ox + x) * SS + sx - X0, Y = (oy + y) * SS + sy - Y0;
      if (X < 0 || Y < 0 || X >= BW || Y >= BH) continue;
      const i = Y * BW + X; if (!has[i]) continue;
      const c = out[i]; r += c >> 16; g += (c >> 8) & 255; b += c & 255; n++;
    }
    if (!n) continue;
    const o = (y * OW + x) * 4; d[o] = r / n; d[o + 1] = g / n; d[o + 2] = b / n; d[o + 3] = Math.round((255 * n) / (SS * SS));
  }
  cx2.putImageData(im, 0, 0);
  return { cv, x: ox, y: oy, mx: dw / 2 + gp.x * dw, my: dh / 2 + (gp.y - 0.5) * dh };
}

// 한 장 그리기 — 두 문(오른쪽 그대로 · 왼쪽 뒤집기) + 반동 + 포구 불꽃. px = 게임 도트 한 칸(기기 픽셀)
// 포구 불꽃 — 또렷한 별 모양(평평한 색 두 겹 · 흐린 빛 없음), 쏠 때마다 크기 · 각도 바뀜(11/19 반동 · 불꽃 키움)
const star = (ctx, x, y, R, r, n, rot, col) => { ctx.fillStyle = col; ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * Math.PI * 2, rr = i % 2 ? r : R * (0.7 + 0.3 * ((i * 7) % 3) / 2); ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); };
export function drawGuns(ctx, spr, dw, { kick = 0, flash = false, dip = 0, ox = 0, oy = 0, flashOnly = false, flashLeft = null, flashAt = null } = {}) {
  const ux = spr.mx - dw / 2, uy = spr.my - ctx.canvas.height / 2, ul = Math.hypot(ux, uy) || 1, kx = (ux / ul) * kick, ky = (uy / ul) * kick;
  const u = Math.min(dw / 1440, ctx.canvas.height / 900), R0 = (24 + Math.random() * 14) * u, rot = Math.random() * Math.PI;
  for (const side of [1, -1]) {
    ctx.setTransform(side, 0, 0, 1, (side < 0 ? dw : 0) + ox, oy);
    if (!flashOnly) ctx.drawImage(spr.cv, spr.x + kx, spr.y + ky + dip);
    if (flash && !flashAt && (flashLeft === null || ((side > 0 ? spr.mx : dw - spr.mx) < dw / 2) === flashLeft)) {
      const fx = spr.mx + kx - (ux / ul) * 10 * u, fy = spr.my + ky + dip - (uy / ul) * 10 * u;
      const dx = -ux / ul, dy = -uy / ul, px = -dy, py = dx; void rot;
      const dia = (L0, W0, back, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(fx + dx * L0, fy + dy * L0); ctx.lineTo(fx + px * W0, fy + py * W0); ctx.lineTo(fx - dx * back, fy - dy * back); ctx.lineTo(fx - px * W0, fy - py * W0); ctx.closePath(); ctx.fill(); };
      dia(R0 * 1.9, R0 * 0.42, R0 * 0.35, "#7fe9ff"); dia(R0 * 1.25, R0 * 0.26, R0 * 0.2, "#e8fdff"); dia(R0 * 0.7, R0 * 0.13, R0 * 0.1, "#ffffff");
      ctx.fillStyle = "#c8feff"; for (const sg of [1, -1]) { ctx.beginPath(); ctx.moveTo(fx + px * sg * R0 * 0.95, fy + py * sg * R0 * 0.95); ctx.lineTo(fx + dx * R0 * 0.18, fy + dy * R0 * 0.18); ctx.lineTo(fx - dx * R0 * 0.18, fy - dy * R0 * 0.18); ctx.closePath(); ctx.fill(); }
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // 11/22 3D 총 — 섬광을 3D 총구 화면 자리(flashAt)에 바로: 흔들림 · 반동은 3D 총이 이미 탔으니 더하지 않음, 앞(화면 가운데) 쪽으로 뾰족
  if (flash && flashAt) {
    const ux = flashAt[0] - dw / 2, uy = flashAt[1] - ctx.canvas.height / 2, ul = Math.hypot(ux, uy) || 1, dx = -ux / ul, dy = -uy / ul, px = -dy, py = dx, fx = flashAt[0] + dx * 5 * u, fy = flashAt[1] + dy * 5 * u;
    const dia = (L0, W0, back, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(fx + dx * L0, fy + dy * L0); ctx.lineTo(fx + px * W0, fy + py * W0); ctx.lineTo(fx - dx * back, fy - dy * back); ctx.lineTo(fx - px * W0, fy - py * W0); ctx.closePath(); ctx.fill(); };
    dia(R0 * 1.9, R0 * 0.42, R0 * 0.35, "#7fe9ff"); dia(R0 * 1.25, R0 * 0.26, R0 * 0.2, "#e8fdff"); dia(R0 * 0.7, R0 * 0.13, R0 * 0.1, "#ffffff");
    ctx.fillStyle = "#c8feff"; for (const sg of [1, -1]) { ctx.beginPath(); ctx.moveTo(fx + px * sg * R0 * 0.95, fy + py * sg * R0 * 0.95); ctx.lineTo(fx + dx * R0 * 0.18, fy + dy * R0 * 0.18); ctx.lineTo(fx - dx * R0 * 0.18, fy - dy * R0 * 0.18); ctx.closePath(); ctx.fill(); }
  }
}
