// 📌 12/30 보스전 시작 애니 — 운영자 "보스전 시작 전에 애니 하나 나와야 하니까" · "일단 만들어"
//   어둠 속 기함이 다가옴 → 뒤에서 앞으로 불이 켜짐 → 포탑이 나를 겨눔 → 전투. 첫 도전 때 한 번 · 건너뛸 수 있음
//   전투 3D 판(boss3d)이 같은 기함 모형으로 그린다. 여기는 시간 → 카메라 · 기함 자리 · 불 켜진 만큼만(순수 함수라 harness.mjs 로 빌드 없이 확인)
import { HANGAR, HANGAR_OUT, HANGAR_SIDE, N0, MOON_R } from "./bossStation";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, k) => a + (b - a) * k;
const mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const ease = (k) => k * k * (3 - 2 * k);

export const FILM_SEC = 8.2;
const CUT_B = 3.2, CUT_C = 6.0;
// 불은 토막마다 툭툭 — [켜지는 때(초), 모형 앞뒤 자리(여기까지 켜짐)]
const WAKE = [[3.5, -46], [3.85, -26], [4.15, -8], [4.4, 14], [4.62, 36], [4.8, 80]];
// 소리 — BossFight 가 때가 되면 한 번씩 울림
export const FILM_CUES = [[0.3, "drone"], ...WAKE.map(([t], i) => [t, i === WAKE.length - 1 ? "on" : "clank"]), [6.25, "servo"], [7.45, "lock"]];

export function bossFilm(t) {
  const fade = t < 0.9 ? 1 - ease(clamp(t / 0.9, 0, 1)) : Math.max(0, 1 - Math.abs(t - CUT_B) / 0.12) * 0.9;
  let wake = -90;
  for (const [at, x] of WAKE) if (t >= at) wake = mix(wake, x, clamp((t - at) / 0.14, 0, 1));
  const out = { t, fade, wake, flame: wake > -60 ? 1 : 0.18, pos: [0, 0, 0], aim: [0, 60, 1500] };
  if (t < CUT_B) {
    // 1 — 아래에서 올려다봄 · 불 꺼진 배가 머리 위로 다가옴
    const k = clamp(t / CUT_B, 0, 1), z = mix(-1500, 190, 1 - (1 - k) * (1 - k));
    out.pos = [0, 0, z]; out.C = [130, mix(-95, -70, k), 440]; out.T = [0, mix(20, 0, k), z + 60];
  } else if (t < CUT_C) {
    // 2 — 옆구리를 뒤에서 앞으로 훑음
    const k = ease(clamp((t - CUT_B) / (CUT_C - CUT_B), 0, 1));
    out.C = mix3([330, 95, -330], [300, 60, 330], k); out.T = mix3([0, 10, -130], [0, 5, 110], k);
  } else {
    // 3 — 포탑이 돌아 이쪽을 겨눔
    const k = clamp((t - CUT_C) / (FILM_SEC - CUT_C), 0, 1);
    out.C = mix3([-86, 52, 62], [-78, 46, 48], ease(k)); out.T = [-44, 28, -20];
    out.aim = t < 6.25 ? [600, 60, 300] : out.C;
  }
  return out;
}

// ── 엔딩(12/30 운영자 "보스전 3D로") ── 이긴 뒤 결산에서 「계속」 → 여기 → 보상 화면
//   door 「문 너머」: 문이 열리고 등불 하나가 깜빡이다 → 닿기 전에 문이 닫힘 → 「아직 다 오지 않았다.」 + 기록을 모아 오라는 말
//   true 「귀환」: 문을 지나 → 불 꺼진 작은 배들(선발대가 기함을 버리고 옮겨 탄 배)이 하나씩 불을 켬 → 초승 정거장으로, 창이 하나씩 켜짐
//   글은 lib/exploreStory EXPLORE_ENDINGS 의 lines 차례 — 여기는 언제 뜨고 걷히는지만
const seg = (t, a, b) => ease(clamp((t - a) / (b - a), 0, 1));
export const END_SEC = { door: 13.6, true: 31 };
export const END_LINES = {
  door: [[1.0, 4.0, 0, 1], [4.4, 7.4, 1, 2], [9.2, 13.2, 2, 3], [10.6, 13.2, 3, 4]],
  true: [[0.9, 4.4, 0, 1], [7.4, 11.2, 1, 2], [15.6, 18.2, 2, 3], [25.4, 30.2, 3, 4]],
};
const BOATS = [[-150, 26, 330], [120, -34, 300], [-48, -56, 420], [54, 62, 460], [-250, -20, 520], [236, 40, 540], [96, 74, 620]];
const LIGHT_AT = BOATS.map((_, i) => 9.0 + i * 0.32);
const WIN_AT = Array.from({ length: 9 }, (_, i) => 15.3 + i * 0.32);
export const END_CUES = {
  door: [[1.0, "open"], [4.4, "beep"], [5.4, "beep"], [6.4, "beep"], [7.3, "shut"], [8.7, "thud"]],
  true: [[0.9, "open"], [4.2, "fly"], [7.3, "beep"], ...LIGHT_AT.map((t) => [t, "lamp"]), [12.4, "fly"], [14.2, "fly"], ...WIN_AT.map((t) => [t, "lamp"]), [18.5, "fly"], [24.6, "home"]],
};
const Z = [0, 0, 1];
export function bossEnding(kind, t) {
  const o = { t, noBoss: true, wake: 90, flame: 1, pos: [0, 0, 0], aim: [0, 0, 0], C: [0, 0, 0], T: [0, 0, 100], calm: 0, gate: null, lamp: null, boats: [], glows: [], station: -1, fade: 0 };
  if (kind === "door") {
    const open = seg(t, 1.0, 2.8), near = seg(t, 2.6, 8.0), shut = Math.pow(clamp((t - 7.3) / 1.4, 0, 1), 2);
    o.gate = [...Z, (0.3 * open + 0.2 * near) * (1 - shut)];
    const on = t > 4.4 && t < 7.0 && (t * 1.0 - 4.4) % 1 < 0.55;
    o.lamp = [0.02, -0.03, 1, on ? 0.7 + near * 0.5 : 0];
    o.C = [0, 0, near * 60]; o.T = [Math.sin(t * 0.5) * 6, Math.sin(t * 0.37 + 1) * 5, 1000];
    if (t > 8.2 && t < 9.6) o.glows = [{ dir: Z, px: 0.9 * Math.exp(-(t - 8.55) * (t - 8.55) * 14), k: 0, i: 0.95 }]; // 문이 닫히는 순간의 번쩍임
    o.fade = Math.max(1 - seg(t, 0, 1), seg(t, 8.4, 9.2) * 0.72, seg(t, 13.0, 13.6));
    return o;
  }
  o.ship3 = true;
  if (t < 5.4) {
    const open = seg(t, 0.9, 2.6), k = clamp((t - 2.9) / 2.5, 0, 1);
    o.gate = [...Z, 0.3 * open + 2.4 * k * k * k];
    o.lamp = [0.02, -0.03, 1, t > 2.4 ? 0.8 * (1 - seg(t, 4.4, 5.2)) : 0];
    o.C = [0, 0, k * k * k * 1500]; o.T = [0, 0, 9000]; // 문으로 빨려 들 듯 — 먼지가 줄로 흐름
    o.fade = Math.max(1 - seg(t, 0, 0.9), seg(t, 5.1, 5.4));
    if (o.gate[3] > 1.9) o.calm = 1;
    return o;
  }
  o.calm = 1; 
  if (t < 13.4) {
    // 불 꺼진 작은 배들 사이로 천천히
    const k = (t - 5.4) / 8, go = Math.max(0, t - 12.2);
    o.C = [0, 4, mix(-150, 60, ease(clamp(k, 0, 1)))]; o.T = [0, 0, o.C[2] + 400];
    o.boats = BOATS.map((p, i) => {
      const on = t - LIGHT_AT[i], g2 = Math.max(0, t - 12.0 - i * 0.07), sd = Math.sign(p[0]), up = g2 * g2;
      return { p: [p[0] + Math.sin(t * 0.4 + i * 1.7) * 2.5 - sd * up * 10, p[1] + Math.sin(t * 0.7 + i) * 3 + up * 16, p[2] + up * 300], d: [-0.12 * sd * (1 - seg(g2, 0, 0.5)), seg(g2, 0, 0.6) * 0.12, 1], roll: Math.sin(t * 0.5 + i * 2) * 0.12 + sd * seg(g2, 0, 0.7) * 0.5, on: on >= 0 && !(on > 0.09 && on < 0.17), sc: 2.2, burn: on < 0.25 ? 0 : g2 > 0 ? 1 + Math.min(1, g2) : 0.3 + 0.25 * Math.exp(-(on - 0.25) * 3) };
    });
    // 등불이 켜지는 순간 — 확 밝았다가 잦아듦
    o.glows = o.boats.flatMap((q, i) => { const on = t - LIGHT_AT[i]; if (on < 0) return []; const pop = Math.exp(-on * 3.2); return [{ p: [q.p[0], q.p[1] + 6, q.p[2] + 10], s: 34 + 150 * pop, k: 0, i: q.on ? 0.42 + 0.55 * pop : 0.1 }]; });
    o.lampAll = true;
    o.fade = Math.max(1 - seg(t, 5.4, 6.0), seg(t, 13.0, 13.4));
    return o;
  }
  // 3막 — 달과 초승 정거장(3D · bossStation)
  //   가: 멀리서 다가감, 배들이 내 곁을 지나 앞서가고 정거장 불이 왼쪽부터 켜짐 → 나: 격납고 앞, 배들이 하나씩 들어감 → 다: 달 뒤에서 해가 떠오름
  o.boats = BOATS.map((_, i) => boatAt(i, t)).filter(Boolean);
  o.glows = o.boats.filter((q) => q.burn > 0.05).map((q) => ({ p: q.p.map((v, k) => v - q.d[k] * 25 * q.sc), s: 15 + 12 * q.burn, k: 1, i: 0.35 + 0.25 * Math.min(1.4, q.burn) }));
  o.station = WIN_AT.reduce((n, a) => n + seg(t, a, a + 0.16), 0) / WIN_AT.length;
  o.sun = nrm([-0.78, 0.5, -0.42]); o.day = 1;
  const hang = seg(t, WIN_AT[3], WIN_AT[3] + 0.5);
  if (t < CUT_NEAR) {
    const k = clamp((t - 13.4) / (CUT_NEAR - 13.4), 0, 1);
    o.C = mix3([-190, -40, -1560], [-150, -215, -1120], ease(k) * 0.6 + k * 0.4); o.T = mix3([30, 0, 0], [-10, -70, 0], k);
    if (hang > 0) o.glows.push({ p: along(HANGAR, HANGAR_OUT, 8), s: 120 + 160 * Math.exp(-(t - WIN_AT[3]) * 2.5), k: 0, i: 0.4 * hang });
    o.fade = Math.max(1 - seg(t, 13.4, 14.1), seg(t, CUT_NEAR - 0.12, CUT_NEAR) * 0.9);
  } else if (t < CUT_SUN) {
    const k = (t - CUT_NEAR) / (CUT_SUN - CUT_NEAR), e = ease(k);
    o.C = along(along(along(HANGAR, HANGAR_OUT, mix(420, 330, k)), HANGAR_SIDE, mix(190, 120, k)), N0, mix(96, 58, k));
    o.T = along(along(along(HANGAR, HANGAR_OUT, mix(40, 4, e)), HANGAR_SIDE, mix(4, 0, e)), N0, mix(4, 2, e)); o.zoom = mix(1.45, 1.85, e);
    o.glows.push({ p: along(HANGAR, HANGAR_OUT, -60), s: 90, k: 0, i: 0.22 });
    for (let j = 0; j < 4; j++) for (const s of [1, -1]) { const r = (((t * 1.1 + j / 4) % 1) + 1) % 1; o.glows.push({ p: along(along(along(HANGAR, HANGAR_OUT, 26 + j * 42), HANGAR_SIDE, s * (50 + j * 6)), N0, -22 - j * 3), s: 13, k: 1, i: 0.22 + 0.6 * r * r * r }); } // 유도등 — 바깥에서 안쪽으로 흐름
    o.fade = Math.max(1 - seg(t, CUT_NEAR, CUT_NEAR + 0.2), seg(t, CUT_SUN - 0.4, CUT_SUN));
  } else {
    const k = clamp((t - CUT_SUN) / (END_SEC.true - CUT_SUN), 0, 1);
    o.C = mix3([330, -60, -1130], [150, -30, -1330], ease(k) * 0.5 + k * 0.5); o.T = [0, 14, 0];
    const f = nrm(o.T.map((v, j) => v - o.C[j])), r = nrm([f[2], 0, -f[0]]), u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
    const D = Math.hypot(...o.C), limb = Math.asin(MOON_R / D), th = limb + mix(-0.075, 0.03, ease(clamp((t - CUT_SUN - 0.4) / 5.6, 0, 1))), out = seg(th, limb - 0.02, limb + 0.022);
    o.sun = f.map((v, j) => v * Math.cos(th) + (r[j] * 0.8 + u[j] * 0.6) * Math.sin(th)); o.day = 0.75 + 0.5 * out;
    o.glows = [{ dir: o.sun, px: 0.35 + 0.65 * out, k: 2, i: 0.98 * out }, { p: along(HANGAR, HANGAR_OUT, 4), s: 130, k: 0, i: 0.4 }];
    o.fade = Math.max(1 - seg(t, CUT_SUN, CUT_SUN + 0.7), seg(t, END_SEC.true - 0.7, END_SEC.true));
  }
  return o;
}
const CUT_NEAR = 18.5, CUT_SUN = 23.9;
const nrm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const along = (p, d, k) => p.map((v, j) => v + d[j] * k);
// 배가 나는 길 — 내 뒤에서 나와 아래로 크게 돌아 격납고 앞에서 줄을 맞추고, 속도를 줄여 들어간 뒤 바닥과 함께 내려감
const FORM = [[70, -34], [-80, -46], [150, 6], [-150, 20], [40, -92], [-60, 52], [190, -60]];
const PATHS = FORM.map(([ox, oy], i) => {
  const s = i % 2 ? -1 : 1, H = (o, sd, n) => along(along(along(HANGAR, HANGAR_OUT, o), HANGAR_SIDE, sd), N0, n);
  const K = [[-215 + ox * 1.1, 10 + oy, -2150], [-190 + ox * 1.05, -52 + oy * 0.9, -1600], [-165 + ox * 1.5, -118 + oy * 1.1, -1220], H(400, s * 120 + ox * 0.5, 46 + oy * 0.7), H(200, s * 22, 6), H(60, 0, 0), H(-40, 0, 0), H(-125, 0, 0)];
  const pts = []; for (let j = 0; j < K.length - 1; j++) for (let q = 0; q < 24; q++) { const a = K[Math.max(0, j - 1)], b = K[j], c = K[j + 1], d = K[Math.min(K.length - 1, j + 2)], x = q / 24; pts.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * x + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * x * x + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * x * x * x))); } pts.push(K[K.length - 1]);
  const len = [0]; for (let j = 1; j < pts.length; j++) len.push(len[j - 1] + Math.hypot(...pts[j].map((v, k) => v - pts[j - 1][k])));
  // 머리 방향 · 기울기 — 길을 넓게 재고 고르게 펴서 튀지 않게(도는 쪽으로 미리 눕고 천천히 폄)
  const N = pts.length, soft = (a, w) => a.map((_, j) => { let n = 0, v = 0; for (let k = -w; k <= w; k++) { const c = w + 1 - Math.abs(k); v += a[clamp(j + k, 0, N - 1)] * c; n += c; } return v / n; });
  const raw = pts.map((_, j) => nrm(pts[Math.min(N - 1, j + 2)].map((v, k) => v - pts[Math.max(0, j - 2)][k]))), ax = [0, 1, 2].map((k) => soft(raw.map((d) => d[k]), 4)), dir = pts.map((_, j) => nrm([ax[0][j], ax[1][j], ax[2][j]]));
  const bend = pts.map((_, j) => { const a = Math.max(0, j - 5), b = Math.min(N - 1, j + 9), p = dir[a], q = dir[b]; return ((p[2] * q[0] - p[0] * q[2]) / (len[b] - len[a] || 1)) * 300; });
  const roll = soft(soft(bend, 14), 12).map((v) => clamp(v, -0.8, 0.8));
  return { pts, len, dir, roll };
});
const on = ({ len }, pts, s) => { s = clamp(s, 0, len[len.length - 1]); let j = 1; while (j < len.length - 1 && len[j] < s) j++; const k = (s - len[j - 1]) / (len[j] - len[j - 1] || 1); return Array.isArray(pts[j]) ? mix3(pts[j - 1], pts[j], k) : mix(pts[j - 1], pts[j], k); };
const FLY = 7.2, GAP = 0.72, KEEP = 0.34; // KEEP = 끝까지 남기는 빠르기(격납고 앞에서 엉키지 않게)
function boatAt(i, t) {
  const h = t - 12.3 - i * GAP, x = h / FLY, P = PATHS[i], L = P.len[P.len.length - 1]; if (h < 0) return null;
  if (x >= 1) return null; // 빛의 막 뒤로 들어감
  const s = L * ((1 - KEEP) * (1 - Math.pow(1 - x, 2.1)) + KEEP * x), v = Math.pow(1 - x, 1.1);
  const p = on(P, P.pts, s), dir = nrm(on(P, P.dir, s)), near = clamp((260 - (L - s)) / 200, 0, 1);
  return { p: along(p, [Math.sin(t * 2.1 + i), Math.cos(t * 1.7 + i * 2), 0], 1.2 * (1 - near)), d: dir, up: nrm(mix3([0, 1, 0], N0, ease(near))), roll: on(P, P.roll, s) * (1 - ease(near)), on: true, sc: 0.74, burn: 0.2 + 1.5 * v };
}
// 초승 정거장(항해의 첫 정박지 그림 그대로) — 불 꺼진 판 위에 왼쪽부터 토막토막 켜진 판. 도트 판에 1:1 로 그린다
let ST = null;
export function loadStation() {
  if (ST || typeof document === "undefined") return;
  ST = { ok: false };
  const im = new Image();
  im.onload = () => {
    const w = 380, h = 340, mk = () => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
    const lit = mk(), dark = mk(), a = lit.getContext("2d"), b = dark.getContext("2d");
    a.drawImage(im, 0, 0, w, h, 0, 0, w, h);
    const d = a.getImageData(0, 0, w, h), p = d.data;
    for (let i = 0; i < p.length; i += 4) if (p[i] > 95 && p[i] > p[i + 2] + 45 && p[i + 1] > p[i + 2]) { const k = p[i] / 255; p[i] = 30 + 22 * k; p[i + 1] = 26 + 18 * k; p[i + 2] = 46 + 26 * k; }
    b.putImageData(d, 0, 0);
    ST = { ok: true, lit, dark, w, h };
  };
  im.onerror = () => { ST = null; setTimeout(loadStation, 700); }; // 못 받으면 다시(한 번 놓치면 달이 끝까지 안 뜨던 것)
  im.src = "/explore/big/base-pc.png";
}
export const stationReady = () => !!ST?.ok;
export function drawStation(ctx, iw, ih, m) {
  if (!ST?.ok || !(m.station >= 0)) return;
  const x = Math.round((iw - ST.w) / 2), y = Math.round(ih * 0.46 - ST.h / 2) - (m.drift || 0) + 6, cut = Math.round(ST.w * m.station);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = false;
  ctx.drawImage(ST.dark, x, y);
  if (cut > 0) ctx.drawImage(ST.lit, 0, 0, cut, ST.h, x, y, cut, ST.h);
}
