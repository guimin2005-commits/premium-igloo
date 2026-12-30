// 📌 보스 3D 그리기 판(WebGL2) — 11/19 운영자 "모델링 적용은 왜 안 했어 · 눈까리도 3d로 만들랬지"
//   기함(flag5 승인 모형) · 입체 눈을 매끈한 3D 로 그리고, 승인 시안과 같은 칠(5단 색 · 가로 이음선 · 끊긴 금속 반짝임 · 묵은 얼룩)
//   + 뒤 처리(바깥 테 · 면 꺾임 이음선 · 틈 그늘 · 뒤쪽 빛 테 · 위 모서리 밝은 테)를 화면에서 한 번에 한다
//   하늘(사건의 지평선 블랙홀 · 별 휘어짐)도 여기서 그리고, 도트 판 두 장(A 별 · 성운 / B 잔해 · 보스 뒤 탄)을 받아 사이에 끼운다
//   쌓는 순서: 하늘 색 → A(블랙홀 둘레는 휘어 보임) → 블랙홀 → B → 보스 → (보호막 막) · 그 위 DOM 도트 판(앞쪽 탄 · 효과)
//   WebGL2 가 없으면 null → bossFP 가 예전처럼 도트로 그린다
import { flagMesh, FLAMES } from "./bossFlagModel";
import { craftMesh } from "./bossCraftModel";
import { GUN } from "./bossGun3D";
import { makeFx } from "./boss3dFx";
import { stationMesh, VS_STA, FS_STA, MOON_R, HANGAR, HANGAR_OUT } from "./bossStation";
import { eyeMesh } from "./bossEyeModel";

const FLAG_S = 3, EYE_R = 230, BUBBLE_R = 260;
const norm = (a) => { const n = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 하늘의 블랙홀 방향(처음 자리에서 보스 뒤로 보이게) · 빛(위 앞쪽)
export const BH_DIR = norm([-0.38, 0.2, -0.9]);
const LIGHT = norm([0.35, 0.85, 0.4]);
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
// 재질 다섯 단(bossFlagModel FLAG_MAT 순서) — flag5 시안 색 그대로 + 16 달아오름
const PAL = [
  ["#6a7090", "#565c78", "#454b65", "#363b53", "#252a3d"], // steel
  ["#e6e3f0", "#c9c6d8", "#a6a3bb", "#84819b", "#62607a"], // plate
  ["#343852", "#2a2e44", "#22263a", "#1b1e30", "#12141f"], // dark
  ["#6a4a9a", "#5a3d8a", "#4a2f78", "#3d2466", "#2f1b52"], // nozzle
  ["#2a2230", "#221b28", "#1b1520", "#141019", "#0d0a12"], // burnt
  ["#c8f6ff"], ["#7fe9ff"], ["#ff4d5e"], ["#ffc35a"], ["#ff5fae"], ["#bfefff"], ["#fff3c2"], ["#ffb03a"], ["#c2410c"], ["#5fe0ff"], ["#eafeff"],
  ["#ffd0e8", "#ff8ac4", "#ff5fae", "#e0479a", "#c23a80"], // 16 hot
  ["#ff5fae"], // 17 날개 끝 등(왼쪽 분홍 · 오른쪽 초록은 셰이더)
  ["#9c88e0", "#6a54b4", "#45337f", "#2c205a", "#170f35"], // 18 결정(눈꺼풀 · 가시) — 11/20 밤 깎은 흑요석(어둡게 · 면 끝만 라벤더)
  ["#fff2c8", "#ffd27a", "#dc9e44", "#9c6029", "#56311b"], // 19 금속 금(눈 양 끝 바늘 · 깃 고리) — 칠하는 금색
].flatMap((t) => Array.from({ length: 5 }, (_, k) => hex(t[Math.min(k, t.length - 1)]))).flat();

const HG3 = HANGAR.map((v, i) => (v + HANGAR_OUT[i] * 10).toFixed(2)).join(", "); // 격납고 안쪽 등 자리
const VS_FLAG = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in float aMat; layout(location=3) in float aGrp; layout(location=4) in vec3 aPiv; layout(location=5) in vec3 aCen; layout(location=6) in float aFid;
uniform mat3 uM; uniform vec3 uB; uniform vec3 uC, uRt, uUp, uF; uniform vec2 uFxy, uZab;
uniform vec4 uTur, uTurDead, uCell, uTurKick, uGunA; uniform float uFlame, uSplit, uRing; uniform vec2 uLook; uniform float uTime, uGate, uMini, uFlat, uBarrel, uGuilS; uniform mat3 uGuilM;
out vec3 vQ; out vec3 vNM; out vec3 vN; out vec3 vW; flat out float vMat; flat out float vGrp; flat out float vFid; flat out float vDead; flat out float vPx;
vec3 rZ(vec3 v, float a){ float c=cos(a), s=sin(a); return vec3(v.x*c-v.y*s, v.x*s+v.y*c, v.z); }
vec3 rY(vec3 v, float a){ float c=cos(a), s=sin(a); return vec3(v.x*c-v.z*s, v.y, v.x*s+v.z*c); }
vec3 rX(vec3 v, float a){ float c=cos(a), s=sin(a); return vec3(v.x, v.y*c-v.z*s, v.y*s+v.z*c); }
vec3 rotA(vec3 v, vec3 a, float t){ float c = cos(t), s = sin(t); return v * c + cross(a, v) * s + a * dot(a, v) * (1. - c); }
void main(){
  vec3 q = aPos, n = aNrm; float dead = 0.;
  int gi = int(aGrp + .5);
  if (gi >= 1 && gi <= 4) {
    float ang = uTur[gi-1]; dead = uTurDead[gi-1];
    vec3 r = rZ(q - aPiv, ang) - rZ(vec3(uTurKick[gi-1] * 1.6, 0., 0.), ang); n = rZ(n, ang);
    if (dead > .5) { r = rY(r, -.24); n = rY(n, -.24); }
    q = aPiv + r;
  }
  if (gi == 8) q = aPiv; // 엔진 불꽃 원뿔(수정 가시처럼 보임 · 11/21 "이 불꽃 디자인은 대체 뭐고") — 접어서 안 그림, 위 판 불꽃 줄기(boss3dFx 27 · 54)가 대신
  if (gi == 10 || gi == 16) { q = aPiv + rY(q - aPiv, uCell.w) + uCell.xyz; n = rY(n, uCell.w); } // 탄창(몸 10 · 충전 띠 16) — 장전 때 튀어 나가고 새로 꽂힘
  if (gi == 14) { float sg = aPiv.y > 0. ? 1. : -1.; q = aPiv + rX(q - aPiv, uGunA.x * sg); n = rX(n, uGunA.x * sg); }
  if (gi == 12) { q = aPiv + rY(q - aPiv, uRing * (aPiv.y > 0. ? 1. : -1.)); n = rY(n, uRing * (aPiv.y > 0. ? 1. : -1.)); }
  if (gi == 21) q.xy += uLook * .07; // 홍채 — 눈 굴림
  // 11/22 시안 고리의 문지기 — 고리 셋이 평면 안의 축(위 · 옆 · 대각)을 중심으로 각자 구르고 축도 천천히 돎 · uGate 1 이면 셋 다 정면으로 겹쳐 「문」
  if (gi >= 28 && gi <= 30) { float fg = float(gi - 27); vec3 ax = rZ(gi == 28 ? vec3(0., 1., 0.) : gi == 29 ? vec3(1., 0., 0.) : vec3(.7071, .7071, 0.), uTime * .11 * fg); float a0 = mod(uTime * (gi == 28 ? .55 : gi == 29 ? -.42 : .33) + (gi == 28 ? .9 : gi == 29 ? 2.1 : 4.), 6.2831853), ang = mix(a0, a0 > 3.1415927 ? 6.2831853 : 0., uGate); q = rotA(q, ax, ang); n = rotA(n, ax, ang); } // 11/22 "고리가 지 멋대로 날뜀" — 쌓인 각(수십 바퀴)에 (1 − 문)을 곱해 문 될 때 고리가 수십 바퀴 휙 돌던 것 → 한 바퀴 안으로 접고 가까운 쪽으로만 돎
  if (gi >= 28 && gi <= 30 && uFlat > 0.) { float fs = uTime * (gi == 28 ? 2.6 : gi == 29 ? -3.1 : 3.6); vec3 qf = rY(rX(aPos, 1.5707963), fs), nf = rY(rX(aNrm, 1.5707963), fs); q = mix(q, qf, uFlat); n = normalize(mix(n, nf, uFlat)); } // 11/22 지평선 흡입 — 고리가 납작하게 누워(XZ 판) 빠르게 돎
  if (gi >= 28 && gi <= 30 && uBarrel > 0.) q.z += uBarrel * (gi == 28 ? 1.4 : gi == 29 ? 2.5 : 3.6); // 11/22 심연 포격 — 고리 셋이 눈 앞(+z)에 포신처럼 줄 섬
  if (gi == 30 && uGuilS > 0.) { q = uGuilM * vec3(aPos.xy * uGuilS, aPos.z * 1.6); n = normalize(uGuilM * aNrm); } // 11/22 고리 참수 — 바깥 고리가 떨어져 나와 커지고 휩씀(uGuilM = 고리 판 축 · uGuilS = 배율)
  // 가시(22) — 공에 박힌 원뿔 대신 바깥으로 살짝 띄워 중력에 부유하는 파편처럼 숨 쉬게
  if (gi == 22) {
    vec3 dir = normalize(length(aCen) > .01 ? aCen : aPos);
    float bob = .065 + .022 * sin(uTime * 2.2 + dot(aCen, vec3(12.9, 7.1, 3.3)) * 1.7);
    q += dir * bob;
  }
  vPx = aPiv.x;
  if (uSplit > 0.) {
    float side = aCen.x > -12. ? 1. : -1.;
    vec3 r = q - vec3(-12., 0., 0.);
    r = rX(rY(r, uSplit * .5 * side), uSplit * .3 * side); n = rX(rY(n, uSplit * .5 * side), uSplit * .3 * side);
    float k = fract(sin(dot(aCen, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    q = vec3(-12., 0., 0.) + r + vec3(side * uSplit * 42., (k - .5) * uSplit * 10., -uSplit * 10. * side);
  }
  vQ = aPos; vNM = n;
  if (uMini > .5 && (gi == 22 || gi >= 28)) q = vec3(0.); // 11/22 작은 눈(감시자 · 눈 구슬 · 신경 마디)은 눈알만 — 고리 · 칼날 · 금 깃은 큰 보스만
  vec3 w = uB + uM * q; vec3 nw = normalize(uM * n);
  vW = w; vN = nw; vMat = aMat; vGrp = aGrp; vFid = aFid; vDead = dead;
  vec3 d = w - uC; float z = dot(d, uF);
  gl_Position = vec4(dot(d, uRt) * uFxy.x, dot(d, uUp) * uFxy.y, z * uZab.x + uZab.y, z);
}`;

const FS_COMMON = `
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p), u = f*f*(3.-2.*f); float r = 0.;
  for (int k = 0; k < 8; k++) { vec3 o = vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1)); r += h3(i + o) * (o.x > .5 ? u.x : 1.-u.x) * (o.y > .5 ? u.y : 1.-u.y) * (o.z > .5 ? u.z : 1.-u.z); }
  return r; }
vec4 idOut(float id){ return vec4(mod(id, 256.) / 255., floor(id / 256.) / 255., 0., 1.); }
`;

const FS_FLAG = `#version 300 es
precision highp float;
in vec3 vQ; in vec3 vNM; in vec3 vN; in vec3 vW; flat in float vMat; flat in float vGrp; flat in float vFid; flat in float vDead; flat in float vPx;
uniform vec3 uC, uL, uK; uniform vec3 uPal[100]; uniform float uLid, uIris, uGaze, uTear; uniform float uCraft, uNav, uFire; uniform vec4 uGunA; uniform vec2 uLook; uniform float uDecal, uCellC;
uniform float uTime, uHot, uCore, uPort, uFlash, uStun, uBurn, uTurHot, uBossLit, uGunLit, uRingEyes; uniform mat3 uM, uVW; uniform vec4 uWarp; uniform vec3 uWarpAx; uniform vec2 uWake;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oN; layout(location=2) out vec4 oI;
${FS_COMMON}
// 12/23 깨진 조각 — 가까운 점 둘까지 거리(x 금까지 · y 조각 번호). 여덟 칸만 봄
vec2 shardCell(vec3 p){ vec3 i = floor(p - .5); float a = 9., b = 9., id = 0.;
  for (int k = 0; k < 8; k++) { vec3 o = i + vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1)); vec3 q = o + .5 + (vec3(h3(o), h3(o + 17.), h3(o + 43.)) - .5) * .8 - p; float d = dot(q, q); if (d < a) { b = a; a = d; id = h3(o + 5.); } else if (d < b) b = d; }
  return vec2(sqrt(b) - sqrt(a), id); }
// 강착 원반 색(하늘 블랙홀과 같은 단 — 11/20 크림 → 옅은 금 → 살구 → 장미 → 자홍 → 보라)
vec3 dcol(float v){ return v > .86 ? vec3(1., .97, .9) : v > .72 ? vec3(1., .87, .62) : v > .58 ? vec3(1., .71, .56) : v > .45 ? vec3(.95, .5, .6) : v > .33 ? vec3(.73, .3, .62) : v > .22 ? vec3(.45, .2, .54) : vec3(.24, .12, .37); }
float lidHole(float x){ return .3 * uLid * pow(max(0., 1. - pow(abs(x) / 1.44, 1.8)), .8); }
// 눈꺼풀 결정 사이 작은 눈 자리(x · y · 반지름 — 구멍과 껍데기 끝 사이 띠 가운데)
const vec3 MEYE[6] = vec3[6](vec3(-1., .3, .062), vec3(-.5, .42, .066), vec3(.5, .43, .066), vec3(1., .31, .06), vec3(-.3, -.44, .062), vec3(.75, -.365, .058));
vec3 pal(int m, float li){ float t = clamp((li + .35) / 1.2, 0., 1.), pos = (1. - t) * 4.; int k0 = int(floor(pos)); int k1 = min(4, k0 + 1); return mix(uPal[m*5+k0], uPal[m*5+k1], pos - float(k0)); }
// 11/22 비친 하늘(보스 금속) — 하늘 W 와 같은 자리의 띠: 지평선 흰 심 + 금 테 · 위 휘어진 띠(.44) · 아래 띠(-.34) · 나머지는 짙은 우주. 경계는 또렷하게(화면 1px 남짓)
vec3 skyRefl(vec3 R){ float y = R.y, a = abs(y), fy = max(fwidth(y), 1e-4);
  vec3 c = y > 0. ? vec3(.05, .04, .09) : vec3(.03, .02, .05);
  c = mix(c, vec3(.95, .62, .42), 1. - smoothstep(.13 - fy, .13 + fy, a));
  c = mix(c, vec3(1., .86, .6), 1. - smoothstep(.07 - fy, .07 + fy, a));
  c = mix(c, vec3(1., .97, .9), 1. - smoothstep(.025 - fy, .025 + fy, a));
  c = mix(c, vec3(.92, .55, .6), 1. - smoothstep(.04 - fy, .04 + fy, abs(y - .44)));
  c = mix(c, vec3(.75, .42, .52), (1. - smoothstep(.02 - fy, .02 + fy, abs(y + .34))) * .8);
  return c; }
void main(){
  int m = int(vMat + .5), gi = int(vGrp + .5);
  // 11/22 잡몹 빌드업(uWarp.x: 0 끔 · 1 + 진행 = 몸이 축을 따라 한 조각씩 맞춰짐, 방금 맞춰진 조각은 빛남 · 2 ~ 2.08 온몸 번쩍, y 시작 · z 길이 · w 1 = 분홍 / 0 = 시안)
  float wE = 0.;
  if (uWarp.x > .5) { float wp = uWarp.x - 1.; if (wp < 1.) { float hp = (dot(vQ, uWarpAx) - uWarp.y) / max(uWarp.z, 1e-3) + (h3(vec3(vFid, 4., 1.)) - .5) * .16, dW = wp * 1.22 - .12 - hp; if (dW < 0.) discard; wE = 1. - smoothstep(0., .13, dW); } else wE = clamp(1. - (wp - 1.) / .08, 0., 1.); }
  if (gi == 20 && vQ.z > 0. && abs(vQ.y) < lidHole(vQ.x)) discard; // 눈꺼풀 구멍
  if (uCraft > .5) { if (m == 1) m = 0; else if (m == 0) m = 2; } // 그림자 기체 — 한 단 어둡게
  float dq = max(length(fwidth(vQ)), 1e-4); // 한 칸(px)이 모형 자로 얼마인가 — 갈림 밖에서 구한다
  vec3 n = normalize(vN);
  bool emit = m >= 5 && m < 18, glow = false; // 18 결정 = 칠하는 재질 · glow = 칠하는 재질인데 빛남(작은 눈)
  // 11/22 운영자 "뒷면에 어두운 보라 거친 노이즈(범프 · 거칠기)" — 눈 껍데기 · 장갑판 법선을 잡음 기울기로 흔듦(모형 좌표 두 겹 → 세계 좌표)
  float rough = .5;
  if (uBossLit > .5 && (gi == 20 || gi == 24 || gi == 27)) {
    vec3 qb = vQ * (gi == 24 ? 7. : gi == 27 ? 8.5 : 10.), ex = vec3(.35, 0., 0.), ey = vec3(0., .35, 0.), ez = vec3(0., 0., .35);
    float h0 = vnoise(qb) * .65 + vnoise(qb * 2.7 + 5.) * .35;
    float hx = vnoise(qb + ex) * .65 + vnoise((qb + ex) * 2.7 + 5.) * .35, hy = vnoise(qb + ey) * .65 + vnoise((qb + ey) * 2.7 + 5.) * .35, hz = vnoise(qb + ez) * .65 + vnoise((qb + ez) * 2.7 + 5.) * .35;
    vec3 gw = uM * (vec3(hx - h0, hy - h0, hz - h0) / .35); gw /= max(length(uM[0]), 1e-4);
    n = normalize(n - (gw - dot(gw, n) * n) * (gi == 24 ? .28 : gi == 27 ? .1 : .5)); rough = h0;
  }
  vec3 c;
  if (emit) {
    c = uPal[m*5];
    if (gi == 32 && vFid > 48001.5 && vFid < 48002.5) { // 12/24 충격파 공 — 둘레 테 + 겉을 타고 번지는 갈라진 빛 물결, 나머지는 비침
      vec3 p = normalize(vQ); float fb = 1. - abs(dot(normalize(vN), normalize(uC - vW)));
      float an = atan(p.z, p.x), y = asin(clamp(p.y, -1., 1.)) * 4.4 + .3 * sin(an * 3. + uTime * 2.) + .16 * sin(an * 7. - uTime * 3.), id = floor(y), v2 = abs(fract(y) - .5) * 2.;
      float seg2 = .5 + .5 * sin(an * (2. + mod(abs(id), 2.)) + id * 2.4 + uTime * (mod(abs(id), 2.) < .5 ? 2.6 : -2.2)), th = max(0., seg2 - .28) * (.5 + .5 * fb);
      if (fb < .86 && v2 > th) discard;
      c = fb > .95 ? vec3(.7, .14, .46) : fb > .86 ? vec3(1., .8, .93) : v2 < th * .3 ? vec3(1., .93, .97) : v2 < th * .68 ? vec3(.95, .42, .7) : vec3(.62, .12, .46);
    }
    else if (gi == 32 && (vFid < 48000.5 || vFid > 48002.5) && dot(normalize(vN), uC - vW) >= 0.) { // 12/24 분홍 빔 — 금빛 회전 레이저와 같은 결(가운데는 흰빛)
      float an = atan(vQ.y, vQ.x) / 6.2832, L = vQ.z * 2600., fb = 1. - abs(dot(normalize(vN), normalize(uC - vW)));
      float s1 = abs(fract(an * 3. + L * .0042 - uTime * 3.4) - .5), s2 = abs(fract(an * 7. - L * .009 + uTime * 5.2) - .5), s3 = abs(fract(an * 4. + L * .016 - uTime * 7.) - .5), vv = fb * (1.06 - .1 * pow(.5 + .5 * sin(L * .02 - uTime * 20.), 6.));
      c = vv > .9 ? vec3(.26, .04, .2) : vv > .68 ? vec3(.68, .12, .46) : vv > .3 ? vec3(.86, .3, .62) : vec3(.93, .54, .78);
      if (vv < .9) { if (s2 < .09) c = mix(c, vec3(.6, .1, .44), .8); if (s1 < .15) c = vec3(.97, .74, .88); if (s1 < .075) c = vec3(1., .96, .98); if (s3 < .035 && vv < .68) c = vec3(1., .85, .94); }
    }
    else if (gi == 32 && vFid > 48000.5 && vFid < 48001.5) { // 12/24 회전 레이저 통 — 잉크 테 · 주황 · 금 · 크림 심, 겉을 감고 달리는 굵고 가는 가닥(가까이서도 결이 보이게)
      float an = atan(vQ.y, vQ.x) / 6.2832, L = vQ.z * 2600., fb = 1. - abs(dot(normalize(vN), normalize(uC - vW)));
      float s1 = abs(fract(an * 3. + L * .0042 - uTime * 3.4) - .5), s2 = abs(fract(an * 7. - L * .009 + uTime * 5.2) - .5), s3 = abs(fract(an * 4. + L * .016 - uTime * 7.) - .5), pul = pow(.5 + .5 * sin(L * .02 - uTime * 20.), 6.);
      if (dot(normalize(vN), uC - vW) < 0.) { if (s1 > .06) discard; c = vec3(.85, .4, .1); }
      else {
        float vv = fb * (1.06 - .1 * pul);
        c = vv > .9 ? vec3(.3, .08, .05) : vv > .68 ? vec3(.78, .3, .1) : vv > .3 ? vec3(.9, .5, .17) : vec3(.93, .63, .33);
        if (vv < .9) { if (s2 < .09) c = mix(c, vec3(.74, .3, .12), .8); if (s1 < .15) c = vec3(.95, .74, .48); if (s1 < .075) c = vec3(1., .98, .88); if (s3 < .035 && vv < .68) c = vec3(1., .95, .75); }
      }
    }
    else if (gi == 32 && dot(normalize(vN), uC - vW) < 0.) { float an = atan(vQ.y, vQ.x), uu = vQ.z * 26., st2 = abs(fract(uu * .35 - uTime * 4.5 + an / 6.2832 * 3.) - .5), k0 = 0.; if (st2 > .035) discard; float q2 = fract(uu * .9 - uTime * 6.); c = st2 > .026 ? vec3(.36, .06, .26) : (q2 < .3 && st2 < .014) ? vec3(1., .92, .97) : st2 > .012 ? vec3(.66, .18, .48) : vec3(.86, .36, .63); }
    else if (gi == 32) { vec3 Vb = normalize(uC - vW); float fb = 1. - abs(dot(normalize(vN), Vb)), an = atan(vQ.y, vQ.x), uu = vQ.z * 26., pulse = pow(.5 + .5 * sin(uu * 1.4 - uTime * 18.), 8.), strand = abs(fract(uu * .35 - uTime * 4.5 + an / 6.2832 * 3.) - .5), vv = fb * (1.08 - .12 * pulse); c = vv > .92 ? vec3(.36, .05, .24) : vv > .74 ? vec3(.86, .16, .56) : vv > .34 ? (strand < .14 ? vec3(1., .86, .96) : vec3(1., .4, .74)) : vv > .13 ? vec3(1., .8, .94) : vec3(1.); } // 11/22 다시(운영자 "그래픽도 구려") — 레이저 결 D 와 같은 층: 잉크 테 · 자홍 · 흐르는 빛 가닥(세 갈래 나선) · 분홍 · 흰 심 + 앞으로 달려 나가는 맥박 // 11/22 눈 빛 기둥(통) — 운영자 "2d로 레이저 쏘는 게 아니라 통으로": 원통 · 정면 흰 심 → 분홍 → 가장자리 자홍 · 비틀려 흐르는 띠
    if (vDead > .5) c = vec3(.1, .08, .12);
    else if (m == 7) c = fract(uTime * 1.6) < .5 ? c : c * .45; // 포탑 경고등 깜빡
    if (gi == 7 || gi == 9) { c = mix(c, uPal[16*5 + 1], uHot); if (uStun > 0. && fract(uTime * 9. + vFid * .37) < .5) c *= .25; }
    if (gi == 5) { float on = uCore * (.82 + .18 * sin(uTime * 14.)); c = mix(c * vec3(.32, .2, .2), c, on); if (on > .5 && m == 11) c = mix(c, vec3(1.), .35 * (.5 + .5 * sin(uTime * 22.))); }
    if (gi == 6) { c = mix(c * vec3(.3, .22, .25), c, .25 + .75 * uPort); if (uPort > .6) c = mix(c, vec3(1., .82, .92), .5 * (.5 + .5 * sin(uTime * 30.))); }
    if (gi == 8) {
      float tt = clamp((vPx - vQ.x) / (m == 14 ? 15. : 9.), 0., 1.), fr = abs(dot(n, normalize(uC - vW)));
      float band = tt * .85 + (1. - fr) * .5 + .05 * sin(uTime * 40. + vFid);
      c = band < .3 ? vec3(.92, 1., 1.) : band < .55 ? vec3(.45, .9, 1.) : band < .82 ? vec3(.12, .6, .95) : vec3(.42, .28, .78);
      if (abs(fract(tt * 3. - uTime * 2.5) - .5) < .07 && fr > .45 && tt < .7) c = vec3(.86, 1., 1.); // 충격 마름모 띠
      c = mix(c, m == 14 ? uPal[16*5 + 2] : uPal[16*5], uHot);
    }
    if (m == 17) c = uNav > .5 ? vec3(.24, 1., .6) : uPal[17*5];
    if (gi == 21) {
      // 11/20 밤 홍채 — 블랙홀 그림자 · 가는 광자 테 · 짙은 틈 · 도는 섬유 두 겹(안쪽 크림 · 금 → 바깥 장미 · 자홍 · 보라) · 홍채 움(짙은 구멍) · 짙은 바깥 테
      vec2 p = vQ.xy / .42; float r = length(p), a = atan(p.y, p.x);
      float pr = mix(.3, .46, uIris) * (1. - .3 * uGaze);
      if (r < pr) c = vec3(.01, .005, .025);
      else if (r < pr + .024) c = uIris > .5 && fract(uTime * 4.) < .5 ? vec3(1., .87, .62) : vec3(1., .97, .9);
      else if (r < pr + .05) c = vec3(.07, .025, .09);
      else {
        float tt = clamp((r - pr - .05) / (.95 - pr - .05), 0., 1.), sw = a + uTime * .22 + tt * 1.7;
        vec2 cs = vec2(cos(sw), sin(sw));
        float f1 = vnoise(vec3(cs * 9. + 5., tt * 2.2)), f2 = vnoise(vec3(cs * 26. + 9., tt * 5. + 3.)), f3 = vnoise(vec3(cs * 60. + 2., tt * 9. + 7.));
        float fib = f1 * .45 + f2 * .33 + f3 * .22;
        c = dcol(.97 - tt * .78 + (fib - .5) * .34);
        float cr = vnoise(vec3(cs * 7. + 1., tt * 2.6 + 2.)), f4 = vnoise(vec3(cs * 120. + 4., tt * 5.));
        if (f4 > .68) c *= .8; else if (f4 < .24) c = min(c * 1.14 + .02, vec3(1.)); // 12/23 실처럼 가는 결
        if (cr > .72 && tt > .18 && tt < .84) c = mix(c, vec3(.2, .05, .26), .7); else if (cr > .69 && tt > .18 && tt < .84) c = mix(c, vec3(1., .93, .96), .5); // 홍채 움 + 밝은 가장자리
        if (abs(tt - .34 - (f1 - .5) * .12) < .014) c = mix(c, vec3(1., .98, .92), .7); // 안쪽 물결 테
        if (tt > .9) c = vec3(.1, .035, .13);
        c = mix(c, vec3(1., .3, .42), uGaze * .6);
      }
    }
    // 11/22 눈 등 에너지 코어 — 흰 · 분홍 심 → 자홍 → 보라 테, 맥박 · 도는 빛살
    if (gi == 25) { float r = length(vQ.xy) / .12, pu = .5 + .5 * sin(uTime * 3.2), sw = fract(atan(vQ.y, vQ.x) / 6.2832 * 6. + uTime * .4); c = r < .3 ? vec3(1., .93, .98) : r < .55 ? vec3(1., .5, .82) : r < .8 ? vec3(.9, .22, .66) : vec3(.5, .1, .45); c *= .8 + .35 * pu; if (r > .55 && sw < .12) c *= 1.25; }
    if (gi == 11) c = mix(c * .3, vec3(1.), uFire);
    // 장전 — 배기 속 달아오름(주황 → 흰) · 충전 빛이 뒤(0)에서 총구(1)로 차오름
    if (gi == 15) c = mix(vec3(.08, .05, .1), mix(vec3(1., .42, .12), vec3(1., .9, .7), step(.75, uGunA.y)), uGunA.y);
    // 탄창 충전 띠(11/21) — 새 탄창이 꽂히면 뒤에서 앞으로 차례로 켜짐(uCellC) · 빈 탄창은 꺼짐
    if (gi == 16) { float tb = (vQ.x + 34.) / 10.; c = tb < uCellC ? (uCellC - tb < .14 ? vec3(1.) : vec3(.55, .96, 1.)) : c * .14; }
    if (gi == 13) { float tq = (vQ.x + 56.) / 56.; vec3 hc = mix(c, vec3(1., .5, .16), uGunA.y); c = uGunA.z < 1. ? (tq < uGunA.z ? (uGunA.z - tq < .08 ? vec3(1.) : vec3(.5, .95, 1.)) : c * .18) : hc; }
  } else {
    int mm = vDead > .5 ? 4 : m;
    if (gi == 9) mm = m;
    vec3 V = normalize(uC - vW);
    // 11/20 원반 빛 — 블랙홀 쪽(uK)이 주 빛 · 내 쪽 · 위는 채움 / 받는 면은 따뜻하게 두 단, 그늘은 차갑게
    float kd = dot(n, uK), li;
    if (uBossLit > .5) {
      // 11/22 운영자 "뒷면이 밝아 뿌옇게 뜸 · 앰비언트 확 낮추고 정면 위 강한 주광" — 주광 = 정면 위(uL) · 내 쪽 채움 빛은 아주 조금 · 블랙홀 쪽 따뜻한 빛은 약하게(뒤 갈색 뜸 없앰)
      float ld = dot(n, uL); li = max(ld, 0.) * 1.08 + max(kd, 0.) * .16 + dot(n, V) * .08 - .24;
      c = pal(mm, li);
      if (ld > .6) c = mix(c, c * vec3(1.1, 1.05, .96), .6); else if (ld < 0.) c *= vec3(.84, .86, 1.06);
    } else {
      li = max(kd, 0.) * .72 + dot(n, V) * .36 + dot(n, uL) * .26 - .06;
      c = pal(mm, li);
      if (kd > .55) c = mix(c, c * vec3(1.3, 1.02, .78) + vec3(.07, .03, 0.), .8); else if (kd > .2) c = mix(c, c * vec3(1.14, 1., .86), .6); else c *= vec3(.9, .93, 1.1);
    }
    if (gi == 9 && uHot > 0.) c = mix(c, pal(16, li), uHot);
    if (gi >= 1 && gi <= 4 && uTurHot > 0. && vDead < .5) c = mix(c, vec3(1., .5, .22), uTurHot * (.5 + .25 * sin(uTime * 18.))); // 포탑 과열(약점)
    // 판 — 앞뒤 14칸마다 가로 이음선(면이 앞뒤를 향하면 없음) · 판마다 색조
    float seg = floor((vQ.x + 3.) / 14.), fx = fract((vQ.x + 3.) / 14.);
    c *= .96 + h3(vec3(seg, mod(vFid, 5.), 1.)) * .07;
    if (abs(vNM.x) < .75) { float dd = min(fx, 1. - fx) * 14., w = max(.11, fwidth(vQ.x) * .9); c = mix(c, vec3(14., 12., 28.) / 255., .4 * (1. - smoothstep(w * .5, w, dd))); }
    // 묵은 얼룩(앞뒤로 길게 끌린 결)
    float nz = vnoise(vQ * vec3(.06, .35, .35)); if (nz > .58) c = mix(c, vec3(20., 16., 34.) / 255., (nz - .58) * .55);
    // 금속 반짝임 — 끊어서
    vec3 H = normalize(uL + V); float sp = pow(max(0., dot(n, H)), mm == 1 ? 26. : 40.); // sp 는 아래 금빛 바늘(묶음 23)도 씀
    if (uBossLit > .5 && gi < 20 && m != 19) {
      // 11/22 운영자 "선발대 기함 그래픽도 좀 올려줘"(눈 보스 E "레전드") — 기함도 금속 = 비친 하늘 × 재질 색조(흰 판은 밝은 은 · 강철은 푸른 쇠 · 짙은 판은 검은 쇠) + 칠은 조금만 남겨 판 구분 + 또렷한 반짝임
      vec3 R = reflect(-V, n); float fr = pow(1. - max(dot(n, V), 0.), 4.);
      vec3 tint = mm == 1 ? vec3(.86, .87, .97) : mm == 2 ? vec3(.36, .37, .5) : mm == 3 ? vec3(.55, .42, .8) : mm == 4 ? vec3(.22, .19, .26) : vec3(.6, .63, .8);
      c = c * .32 + skyRefl(R) * tint * (.62 + .38 * fr) + vec3(.02, .02, .035);
      c += vec3(1., .98, .95) * smoothstep(.45, .7, pow(max(0., dot(n, H)), mm == 1 ? 160. : 220.)) * (mm == 1 ? .8 : .6);
    } else if (uBossLit > .5 && m == 19) {
      // 11/22 "금속이 아니라 플라스틱" → 금 = 비친 하늘 × 금빛(바탕색 거의 없음) + 또렷한 주광 반짝임 · 고리가 돌면 빛 줄이 표면을 타고 미끄러짐
      vec3 R = reflect(-V, n); float fr = pow(1. - max(dot(n, V), 0.), 4.);
      c = skyRefl(R) * mix(vec3(1., .74, .36), vec3(1., .92, .75), fr) * (gi >= 26 ? .94 : .85 + .15 * vnoise(vec3(atan(vQ.y, vQ.x) * 40., length(vQ.xy) * 240., 1.))) + vec3(.045, .025, .01);
      if (gi >= 26) {
        // 12/23 눈의 금 — 비친 빛이 없는 곳도 새까맣지 않게 묵은 금 네 단을 밑에 깔고, 한 번 더 흐리게 비친 띠를 겹침
        float lg = max(dot(n, uL), 0.) * .8 + max(kd, 0.) * .3 + dot(n, V) * .22;
        vec3 gb = mix(vec3(.09, .055, .06), vec3(.185, .115, .085), smoothstep(.27, .4, lg)); gb = mix(gb, vec3(.36, .225, .12), smoothstep(.52, .68, lg)); gb = mix(gb, vec3(.66, .44, .21), smoothstep(.78, .92, lg));
        c = mix(c, dot(c, vec3(.35, .5, .15)) * vec3(1.42, 1.02, .5), .6); // 붉은 주황 조각 대신 한 가지 금빛
        float ry = abs(R.y); gb = mix(gb, vec3(.8, .55, .28), (1. - smoothstep(.15, .3, ry)) * .3);
        c = max(c, gb * (.94 + .12 * h3(vec3(vFid, 2., 9.))));
        float vis = 1. - smoothstep(.006, .02, dq), an = atan(vQ.y, vQ.x), rr = length(vQ.xy), e = 9.;
        if (gi == 31 && rr < .62 && vFid < 490.5) e = abs(fract(an / 6.2832 * 48.) - .5) * 6.2832 / 48. * rr - .004;           // 받침 고리 — 빗살
        else if (gi == 26 && vFid < 471.5 && rr > .465) e = abs(fract(an / 6.2832 * 60.) - .5) * 6.2832 / 60. * rr - .003;      // 홍채 테 — 톱니 새김
        else if (gi >= 28 && gi <= 30 && vFid < 486.) { float Rk = gi == 28 ? 1. : gi == 29 ? 1.32 : 1.64, hh = gi == 28 ? .045 : gi == 29 ? .04 : .035, zz = abs(vQ.z) / hh; if (zz < .2) e = abs(fract(an / 6.2832 * (gi == 28 ? 90. : gi == 29 ? 120. : 150.)) - .5) * 6.2832 / 90. - .012; }
        c = mix(c, c * .5, (1. - smoothstep(0., dq * 1.2, e)) * vis);
        if (gi == 31 && vFid > 490.5 && rr > .7) { // 후광 가시 — 검은 결정: 면마다 비친 하늘, 등줄은 가는 금빛, 끝은 보라로 비침
          float bk = an / 6.2832 * 16. - .5, sd = (fract(bk + .5) - .5) * 6.2832 / 16. * rr, Lb = mod(floor(bk + .5), 2.) < .5 ? 1.26 : .98, tb = clamp((rr - .7) / (Lb - .7), 0., 1.);
          c = vec3(.05, .032, .075) * (.7 + 1.1 * max(lg, 0.)) + skyRefl(R) * vec3(.6, .5, .66) * (.4 + .5 * fr) + vec3(.2, .08, .3) * tb * tb * .7;
          c = mix(c, vec3(.86, .62, .32), (1. - smoothstep(.0025, .0025 + dq, abs(sd))) * vis * (1. - tb * .6));
        }
      }
      c += vec3(1., .95, .82) * smoothstep(.45, .7, pow(max(0., dot(n, H)), 220.)) * (gi == 31 && vFid > 490.5 ? .3 : 1.);
    } else {
      if (sp > .55) c = mix(c, vec3(1.), mm == 1 ? .42 : .3); else if (sp > .22) c = mix(c, vec3(1.), mm == 1 ? .16 : .1);
      if (uGunLit > .5) { vec3 Rg = uVW * reflect(-V, n); float frg = pow(1. - max(dot(n, V), 0.), 4.); vec3 tg = mm == 1 ? vec3(.88, .89, .98) : mm == 2 ? vec3(.34, .35, .47) : vec3(.6, .63, .8); c = c * .4 + skyRefl(Rg) * tg * (.6 + .4 * frg) + vec3(.02, .02, .035); c += vec3(1., .98, .95) * smoothstep(.45, .7, pow(max(0., dot(n, H)), mm == 1 ? 160. : 220.)) * .55; } // 11/22 운영자 "총구도 마찬가지" — 내 총도 비친 하늘 금속
    }
    c = mix(c, uPal[4*5 + 2], uBurn * .55);
    if (gi == 20) {
      // 11/20 밤 — 깎은 흑요석: 면마다(납작한 면 법선으로 고른) 밝기 · 가끔 라벤더 빛 받은 면
      if (uBossLit > .5) { c = mix(c, c * vec3(.62, .5, .78), smoothstep(.55, .25, rough) * .55); c *= .9 + .2 * rough; } // 11/22 거친 결 — 골은 짙은 보라
      else { float fh = h3(floor(vNM * 7.3 + 3.)); c *= .84 + .32 * fh; if (fh > .86) c = mix(c, vec3(.8, .72, 1.), .22); }
      if (dot(n, V) < 0.) {
        // 안쪽 = 젖은 흰자 자리 — 짙은 보라 살(구멍 테 쪽 붉게) + 굵은 핏줄 · 가는 핏줄
        float hb = max(lidHole(vQ.x), .01), ed = abs(vQ.y) / hb;
        c = mix(vec3(.11, .04, .14), vec3(.3, .06, .18), smoothstep(.5, 1., ed));
        float an = atan(vQ.y, vQ.x), vv = abs(sin(an * 9. + vnoise(vQ * 6.) * 5.)), v2 = abs(sin(an * 23. + vnoise(vQ * 11. + 2.) * 7.));
        if (vv < .07) c = vec3(.5, .09, .24); else if (v2 < .04 && ed > .3) c = vec3(.36, .07, .2);
      } else if (vQ.z > 0.) {
        float dd = abs(vQ.y) - lidHole(vQ.x);
        if (dd < .016) c = vec3(1., .86, .93);                    // 구멍 테 — 달아오른 솔기(가늘게)
        else if (dd < .052) c = vec3(.7, .13, .33);               // 젖은 붉은 안쪽 살
        else if (dd < .075) c = mix(c, vec3(.08, .03, .12), .6);  // 살과 결정 사이 그늘
        // 작은 눈들 — 결정 사이에 박혀 따로 깜빡이며 나를 봄(눈꺼풀이 열렸을 때만)
        if (uLid > .3) for (int i = 0; i < 6; i++) {
          vec3 me = MEYE[i]; vec2 q = (vQ.xy - me.xy) / me.z; float L = length(q);
          if (L > 1.5) continue;
          float bl = fract(uTime * (.16 + .045 * float(i)) + float(i) * .37), op = bl < .07 ? abs(bl - .035) / .035 : 1.;
          float lo = .74 * max(0., 1. - q.x * q.x), lh = .6 * op * max(0., 1. - q.x * q.x);
          if (abs(q.y) < lh) { float pd = length((q - uLook * .35) * vec2(2.4, 1.)); c = pd < .2 ? vec3(.02, .01, .03) : pd < .5 ? vec3(1., .26, .32) : vec3(1., .93, .88); glow = uBossLit > .5; } // 11/22 작은 눈도 빛남(블룸)
          else if (abs(q.y) < lo && abs(q.x) < 1.) c = op < .5 && abs(q.y) < .07 ? vec3(.07, .03, .1) : vec3(.48, .08, .2);
          else if (abs(q.y) < lo + .14 && abs(q.x) < 1.12) c = vec3(.07, .03, .1);
          else if (uBossLit > .5 && L < 1.45) { float sk = 1. - smoothstep(1.1, 1.45, L); c = mix(c, vec3(.04, .015, .07), .6 * sk); if (q.y > 0. && L > 1.16 && L < 1.34) c = mix(c, vec3(.7, .58, .98), .3); } // 11/22 「스티커 같다」 — 눈 둘레 파인 홈(짙게) + 위 테만 빛 받음 = 박혀 있음
        }
      }
      if (uTear > 0. && abs(vnoise(vQ * 5.) - .5) < .025 * uTear) c = vec3(1., .37, .68);
    }
    // 11/22 시안 고리의 문지기 — 눈알: 홍채에서 뻗는 가는 자홍 핏줄(빛남) / 고리 앞뒤 면: 짙은 법랑 + 박힌 작은 눈(빛남) · 금빛 룬 · 새긴 테
    if (gi == 27) {
      // 11/22 "플라스틱 · 조잡" — 얼룩 무늬 없앰: 매끈한 흑요석(짙은 바탕 + 하늘 비침 + 가장자리 보라 빛 + 또렷한 반짝임) · 굵은 빛 핏줄 일곱(가운데 밝고 가장자리 짙게)
      // 12/23 깎인 흑요석 — 조각마다 살짝 기운 면이라 비친 하늘이 조각나고, 사이엔 가는 금
      vec2 sc = shardCell(vQ * 5.2 + (vnoise(vQ * 7.) - .5) * .5); float ck = sc.x / 5.2, cw = dq * 1.1;
      n = normalize(n + (vec3(fract(sc.y * 7.3), fract(sc.y * 31.7), fract(sc.y * 91.1)) - .5) * .2);
      vec3 R3 = reflect(-V, n); float fr3 = pow(1. - max(dot(n, V), 0.), 2.5);
      c = vec3(.04, .026, .07) + skyRefl(R3) * (.12 + .7 * fr3) + vec3(.5, .38, 1.) * fr3 * .18;
      c += vec3(1., .96, 1.) * smoothstep(.5, .75, pow(max(dot(n, H), 0.), 260.)) * .9;
      c *= .86 + .3 * sc.y;
      c = mix(c, vec3(.42, .34, .66), (1. - smoothstep(cw * .5, cw * 1.5, abs(ck - .012 - cw))) * .4 * (.35 + .65 * max(dot(n, uL), 0.)));  // 금 옆 깎인 모서리 빛
      c = mix(c, vec3(.012, .006, .025), 1. - smoothstep(.006, .006 + cw, ck));
      vec3 nd = normalize(vQ); float va = atan(nd.y, nd.x), vv = abs(sin(va * 3.5 + vnoise(vQ * 3.) * 3.)), vw = .07 * smoothstep(-.9, .2, nd.z);
      if (vv < vw) { c = mix(vec3(.5, .07, .32), vec3(1., .5, .82), 1. - vv / vw); glow = uBossLit > .5 && vv < vw * .45; }
      else { // 12/23 굵은 핏줄에서 갈라진 잔 핏줄 — 금을 따라 스미고, 홍채에서 바깥으로 맥이 흐름
        float nr = smoothstep(.42, .0, vv) * smoothstep(-.6, .3, nd.z), pl = .55 + .45 * sin(nd.z * 9. + uTime * 2.6);
        if (nr > .05 && ck < .009 + cw * .5) c = mix(c, vec3(.95, .26, .62), nr * (.35 + .5 * pl));
      }
      if (nd.z < -.35) {
        float rb = length(nd.xy), pu = .82 + .18 * sin(uTime * 3.4);
        if (rb < .15) { c = mix(vec3(1., .92, .98), vec3(.95, .28, .66), rb / .15) * pu; glow = uBossLit > .5; }
        else if (abs(rb - .26) < .018 || abs(rb - .44) < .016) { c = vec3(.95, .74, .38); glow = uBossLit > .5 && abs(rb - .26) < .018; }
        else if (rb > .28 && rb < .42 && fract((va / 6.2832) * 12. + uTime * .08) < .28) { c = vec3(1., .78, .42) * pu; glow = uBossLit > .5; }
      }
    }
    if (gi >= 28 && gi <= 30 && m == 18) {
      float Rc = gi == 28 ? 1. : gi == 29 ? 1.32 : 1.64, hw = gi == 28 ? .075 : gi == 29 ? .07 : .065, N = gi == 28 ? 6. : gi == 29 ? 8. : 10.;
      float an = atan(vQ.y, vQ.x), rr = length(vQ.xy), cell = an / 6.2832 * N, k = floor(cell + .5), da = (cell - k) / N * 6.2832 * Rc;
      vec2 q = vec2(da, rr - Rc) / (hw * .85); float L = length(q * vec2(.8, 1.));
      { vec3 R2 = reflect(-V, n); c = skyRefl(R2) * vec3(.5, .47, .62) * .75 + vec3(.035, .03, .05) + vec3(.9, .88, 1.) * smoothstep(.45, .7, pow(max(0., dot(n, H)), 160.)) * .6; } // 11/22 쇳빛 = 비친 하늘
      float bl = fract(uTime * (.13 + .04 * mod(k, 3.)) + k * .37 + float(gi)), op = bl < .06 ? abs(bl - .03) / .03 : 1.;
      float lh = .6 * op * max(0., 1. - q.x * q.x), lo = .76 * max(0., 1. - q.x * q.x);
      if (abs(q.y) < lh && abs(q.x) < 1.) { float pd = length((q - uLook * .3) * vec2(2.2, 1.)); c = pd < .22 ? vec3(.03, .01, .04) : pd < .52 ? vec3(1., .3, .42) : vec3(1., .94, .9);
        { vec2 qe = q - uLook * .3; float pa = atan(qe.y, qe.x * 2.2), vs = 1. - smoothstep(.02, .06, dq / hw); // 12/23 홍채 결 · 짙은 테 · 눈꺼풀 그늘 · 눈빛
          if (pd >= .22 && pd < .52) c = mix(c, pd > .45 ? vec3(.5, .06, .2) : fract(pa * 3.5) < .4 ? vec3(1., .56, .5) : vec3(.86, .16, .34), vs);
          else if (pd >= .52) { if (abs(qe.y + .12 * sin(qe.x * 9.)) < .03 && abs(q.x) > .55) c = mix(c, vec3(.9, .4, .5), vs * .8); }
          if (q.y > lh - .16) c = mix(c, c * vec3(.62, .45, .6), vs);
          if (length((qe - vec2(-.09, .16)) * vec2(1.4, 1.)) < .075) c = mix(c, vec3(1.), vs); }
        if (uRingEyes > 0.) c = mix(c, pd < .22 ? vec3(1., .96, .98) : pd < .52 ? vec3(1., .85, .9) : vec3(1., .16, .36), uRingEyes); glow = uBossLit > .5; } // 11/22 고리 눈 일제 사격 예고 — 고리 눈이 붉게 뜸
      else if (abs(q.y) < lo + .16 && abs(q.x) < 1.12) c = vec3(.05, .02, .08);
      else if (abs(q.y) < lo + .3 && abs(q.x) < 1.3) c = q.y > 0. ? vec3(.93, .7, .36) : vec3(.5, .3, .15); // 12/23 눈 둘레 금테(위는 밝고 아래는 그늘)
      else if (L < 1.3) { c = mix(c, vec3(.035, .015, .07), .55); if (q.y > 0. && L > 1.08) c = mix(c, vec3(.75, .6, 1.), .25); }
      else { float ph = fract(cell * 5.), hq = h3(vec3(floor(cell * 5.), float(gi), 3.)), yy = (rr - Rc) / hw, yc = (h3(vec3(floor(cell * 5.), float(gi), 7.)) - .5) * .6; bool st = (abs(ph - .5) < .03 && abs(yy) < .5) || (abs(yy - yc) < .06 && abs(ph - .5) < .13) || (hq > .5 && abs((ph - .5) - (yy - yc) * .12) < .025 && abs(yy) < .45); if (st) { c = hq > .72 ? vec3(1., .62, .86) : vec3(.78, .58, .3); glow = uBossLit > .5 && hq > .72; } } // 11/22 룬 = 새긴 글자(세로 획 · 가로 획 · 빗금), 몇 개만 분홍으로 빛남
      { float vs = 1. - smoothstep(.006, .02, dq), y2 = abs(rr - Rc) / hw, cg = abs(fract(cell * 5.) - .5), jn = (.5 - cg) / 5. / N * 6.2832 * Rc; // 12/23 판 이음 홈 + 안쪽 눈금
        if (L > 1.45 && y2 < .74) { c = mix(c, c * .3, (1. - smoothstep(.002, .002 + dq, jn)) * vs); c = mix(c, c + vec3(.12, .1, .17), (1. - smoothstep(0., dq, abs(jn - .006))) * vs);
          if (y2 > .62 && fract(cell * 40.) < .3) c = mix(c, vec3(.55, .4, .22), vs * .8); } }
      if (abs(abs(rr - Rc) - hw * .8) < hw * .045) c = vec3(.9, .7, .36); // 가는 금 상감 둘
    }
    // 기수 칠(11/20 밤) — 옆면 한 톤 어둡게 · 윗면 능선 양옆 짙은 통풍 판(가로 결 · 밝은 모서리) · 끝 쪽 가는 금색 띠
    if (uDecal > .5 && m == 1) {
      float ax = vQ.x, ay = abs(vQ.y), wx = ax < 40. ? mix(64., 38., ax / 40.) : mix(38., 14., clamp((ax - 40.) / 55., 0., 1.));
      if (vNM.z < .45) c *= .76;
      else {
        float x0 = 30. + ay * .35, x1 = 86. - ay * .9, yo = wx * .52, dE = min(min(ax - x0, x1 - ax), min(ay - 4.6, yo - ay));
        if (dE > 0.) { c = dE < .55 ? vec3(.07, .06, .14) : mix(vec3(.15, .16, .27), vec3(.22, .24, .38), step(.55, fract(ax / 6.5))); if (dE > .55 && dE < 1.05 && ay > (4.6 + yo) * .5) c = vec3(.44, .47, .64); }
        if (ax > 100. && ax < 103.5 && ay < wx * .62) c = mix(c, vec3(.96, .74, .24), .9);
      }
    }
    // 기함 겉면(12/23 디테일) — 판마다 다른 톤 · 이음 홈 · 못 · 뒤로 흐른 그을음. 화면에서 가늘어지면(dq) 저절로 옅어져 멀리서 지저분하지 않다
    if (uDecal > 2.5 && m <= 2) {
      vec3 an = abs(vNM); vec2 pq = an.y > an.z && an.y > an.x ? vQ.xz : an.z > an.x ? vQ.xy : vQ.yz;
      c *= .9 + .2 * h3(vec3(vFid, 5., 2.));
      // 큰 판 — 줄마다 폭이 다르고, 변마다 홈이 있기도 없기도(벽돌담처럼 보이지 않게)
      float rowH = 3.6, row = floor(pq.y / rowH), wd = 6. + 7. * h3(vec3(row, 8., 2.)), px = pq.x + h3(vec3(row, 3., 1.)) * 9., col = floor(px / wd), fx = px - col * wd, fy = pq.y - row * rowH, vis = 1. - smoothstep(.18, .55, dq);
      float hx = h3(vec3(col, row, 4.)), dV = min(fx, 9.), dHz = h3(vec3(floor(pq.x / 11.), row, 6.)) > .55 ? fy : 9.;
      if (gi == 12) { dV = 9.; dHz = 9.; }
      float dE = min(dV, dHz);
      c *= mix(1., .9 + .2 * hx, 1. - smoothstep(.6, 1.6, dq));
      c = mix(c, c * .58, (1. - smoothstep(.05, .05 + dq, dE)) * vis);
      c = mix(c, c * 1.3 + .015, (1. - smoothstep(.04, .04 + dq, abs(dE - .16))) * vis * .5);
      if (hx > .72 && fx > 1. && fx < 3.2 && fy > 1. && fy < 2.5) { float dB = min(min(fx - 1., 3.2 - fx), min(fy - 1., 2.5 - fy)); c = mix(c, c * (dB < .12 ? .55 : .8), vis); } // 점검 덮개
      c *= 1. - .22 * smoothstep(.52, .8, vnoise(vec3(vQ.x * .1, vQ.y * .9, vQ.z * .9))) * (1. - smoothstep(.8, 2., dq));
    }
    // 기함 창 줄(11/20 밤) — 옆면(강철 · 짙은 판)에 작은 창이 줄지어 켜짐(따뜻한 크림 · 가끔 시안) · 많이 맞을수록(uBurn) 꺼짐
    if (uDecal > 2.5 && gi == 0 && (m == 0 || m == 2) && abs(vNM.y) > .62) {
      float wxi = floor(vQ.x / 2.1), wxf = fract(vQ.x / 2.1), wzi = floor((vQ.z + 20.) / 1.9), wzf = fract((vQ.z + 20.) / 1.9);
      if (wxf > .28 && wxf < .6 && wzf > .4 && wzf < .6 && h3(vec3(wxi, wzi, sign(vQ.y))) > .87 + uBurn * .12) c = h3(vec3(wxi, wzi, 7.)) > .82 ? vec3(.62, .95, 1.) : vec3(1., .88, .64);
    }
    // 쌍포 칠(11/20 밤 · 모양은 승인 그대로) — 흰 덮개 윗면 홈 두 줄 · 뒤쪽 짙은 점검 덮개 · 옆 금색 띠 / 짙은 부품은 방열 홈
    if (uDecal > 1.5) {
      float gy = abs(vQ.y);
      if (m == 1) {
        if (vNM.z > .55 && abs(gy - 1.25) < .075) c *= .56;
        if (vNM.z > .55 && vQ.x > -51. && vQ.x < -43. && gy < .95) { float dP = min(min(vQ.x + 51., -43. - vQ.x), .95 - gy); c = dP < .22 ? vec3(.07, .06, .14) : vec3(.17, .18, .3); }
        if (abs(vNM.y) > .5 && vQ.x > -47.5 && vQ.x < -45. && vQ.z > -.3 && vQ.z < 1.1) c = mix(c, vec3(.96, .74, .24), .9);
      }
      if (m == 2 && fract(vQ.x / 1.15) < .28) c *= .68;
    }
    // 12/23 잡몹 · 내 총 겉면 — 판 이음 · 면마다 톤 · 모서리 닳음 · 그을음(가늘어지면 저절로 옅어짐). 묶음 번호: 총 · 기수 30000~ / 함재기 40000 · 드론 41000 · 기뢰 42000 · 잔해 45000
    if (uBossLit < 2. && gi < 20 && m <= 4 && ((vFid >= 30000. && vFid < 31500.) || (vFid >= 40000. && vFid < 43000.) || (vFid >= 45000. && vFid < 46000.))) {
      bool gun = vFid < 40000.; float nose = gun && uDecal < 1.5 ? 1. : 0.;
      vec3 an = abs(vNM); vec2 pq = an.y > an.z && an.y > an.x ? vQ.xz : an.z > an.x ? vQ.xy : vQ.yz; if (gun) pq = vQ.xy * vec2(1., 1.) + vec2(0., an.y > .75 ? vQ.z : 0.);
      if (nose > .5) pq = vec2(vQ.x, abs(vQ.y)); float S = nose > .5 ? 7. : gun ? 2.6 : 3.2; vec2 pp2 = pq / S; float du = dq / S, vis = 1. - smoothstep(.05, .16, du);
      float row = floor(pp2.y), wd = 1.5 + 1.8 * h3(vec3(row, 8., 2.)), px = pp2.x + h3(vec3(row, 3., 1.)) * 5., col = floor(px / wd), fx = px - col * wd, fy = pp2.y - row, hx = h3(vec3(col, row, 4.));
      float dV = min(fx, wd - fx), dH = h3(vec3(floor(pp2.x / 3.), row, 6.)) > .5 ? fy : 9., dE = min(dV, dH);
      if (nose < .5 || vNM.z > .3) {
        if (nose < .5) c *= .92 + .15 * h3(vec3(vFid, 5., 2.)); c *= mix(1., .93 + .14 * hx, vis);
        c = mix(c, c * .55, (1. - smoothstep(.014, .014 + du, dE)) * vis * (nose > .5 ? .7 : 1.));
        c = mix(c, c * 1.28 + .02, (1. - smoothstep(.01, .01 + du, abs(dE - .055))) * vis * .45);
        vec2 bt = vec2(dV, min(fy, 1. - fy)) - .16; if (hx > .45 && nose < .5) c = mix(c, c * .5, (1. - smoothstep(.035, .035 + du, length(bt))) * vis); // 못
        float wr = vnoise(vQ * (gun ? 1.6 : 1.1) + 7.); if (m == 1 && !gun) c = mix(c, vec3(.34, .33, .44), smoothstep(.7, .74, wr) * .3 * vis); // 칠 벗겨짐(잡몹만)
        c *= 1. - .2 * smoothstep(.5, .8, vnoise(vec3(vQ.x * .12, vQ.y * .8, vQ.z * .8) + 3.)) * (nose > .5 ? 0. : gun ? .5 : 1.);
      }
      if (gun && nose < .5) c *= mix(1., .5, smoothstep(-6., -.5, vQ.x) * .7); // 총구 쪽 그을림
      if (vFid >= 45000. && vNM.z < 0.) c *= .8;
    }
    // 가시 — 결정 조각 면마다 밝기 들쭉날쭉 · 금빛 바늘 — 반짝임 크림
    if (gi == 22) {
      c *= .78 + .32 * h3(vec3(vFid, 2., 9.));
      float tip = smoothstep(.78, 1.08, length(vQ));
      if (tip > .01) { c = mix(c, vec3(.95, .38, .78), tip * .65); if (tip > .55) glow = uBossLit > .5; }
    }
    if (gi == 23 && sp > .22) c = mix(c, vec3(1., .96, .84), sp > .55 ? .6 : .3);
  }
  c = mix(c, vec3(1.), uFlash * .22);
  if (wE > 0.) { vec3 wc = uWarp.w > .5 ? vec3(1., .4, .73) : vec3(.45, .95, 1.); c = mix(c, mix(wc, vec3(1.), wE * wE * .7), min(1., wE * 1.15)); if (wE > .3) { emit = true; glow = true; } } // 11/22 빌드업 빛남
  // 12/30 시작 애니 — 아직 불이 안 켜진 토막(모형 앞뒤 uWake.x 앞쪽)은 어둡게 · 빛남 끔
  if (uWake.y > .5) { float on = vQ.x < uWake.x ? 1. : 0.; c *= mix(.1, 1., on); if (on < .5) { emit = false; glow = false; } else if (uWake.x > 900. && emit && c.r > c.g * 1.2) c = mix(vec3(1., .66, .24), vec3(1., .95, .8), smoothstep(.3, .8, c.g)); } 
  if (uWake.x > 900.) { vec3 q = vec3(${HG3}) - vW; float l2 = dot(q, q); if (!emit) c = c * 1.45 + vec3(.012, .014, .03); if (!emit) c += c * vec3(1., .5, .16) * 5200. / (l2 + 2600.); } // 선발대의 작은 배 불빛은 등불색 · 하늘빛 받아 조금 밝게 · 격납고 불빛(적 함재기는 분홍 그대로)
  // 법선 판 알파 — 0 빈 곳 · .5 빛남 · 1 칠함(보스는 .4 빛남 · .9 칠함: 뒤 처리가 보라 림을 · 블룸이 보스 빛만 고르게)
  oC = vec4(c, 1.); oN = vec4(n * .5 + .5, uBossLit > .5 ? (emit || glow ? .4 : .9) : (emit ? .5 : 1.)); oI = idOut(vFid);
}`;

// 눈 — 단위 공(앞 = +z). 0 눈알 · 1 눈꺼풀 껍데기(아몬드 구멍) · 2 검은 껍질(5단계)
const VS_EYE = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform vec3 uE; uniform float uR; uniform mat3 uEB;
uniform vec3 uC, uRt, uUp, uF; uniform vec2 uFxy, uZab;
out vec3 vD; out vec3 vN; out vec3 vW;
void main(){ vD = aPos; vec3 nw = uEB * aPos; vec3 w = uE + nw * uR; vN = nw; vW = w; vec3 d = w - uC; float z = dot(d, uF); gl_Position = vec4(dot(d, uRt) * uFxy.x, dot(d, uUp) * uFxy.y, z * uZab.x + uZab.y, z); }`;

const FS_EYE = `#version 300 es
precision highp float;
in vec3 vD; in vec3 vN; in vec3 vW;
uniform vec3 uC, uL; uniform int uMode; uniform float uOpen, uTime, uFlash, uGaze, uFrozen, uCracks, uBack, uMini; uniform vec2 uLook;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oN; layout(location=2) out vec4 oI;
${FS_COMMON}
const vec3 SC[5] = vec3[5](vec3(.94,.86,.82), vec3(.85,.74,.72), vec3(.7,.56,.58), vec3(.49,.35,.42), vec3(.29,.18,.27));
const vec3 LD[5] = vec3[5](vec3(.36,.18,.36), vec3(.28,.13,.3), vec3(.21,.09,.24), vec3(.15,.06,.18), vec3(.09,.035,.12));
// 눈꺼풀 살에 박힌 작은 눈 자리(앞 반구 가장자리)
const vec3 MINI[7] = vec3[7](vec3(-.5,.66,.56), vec3(.52,.64,.56), vec3(0.,.8,.6), vec3(-.48,-.68,.55), vec3(.5,-.66,.56), vec3(-.86,.3,.42), vec3(.86,-.28,.42));
const vec3 SH[5] = vec3[5](vec3(.2,.17,.27), vec3(.15,.125,.21), vec3(.106,.086,.153), vec3(.075,.059,.11), vec3(.043,.031,.067));
vec3 p5(in vec3 T[5], float li){ float t = clamp((li + .35) / 1.2, 0., 1.), pos = (1. - t) * 4.; int k0 = int(floor(pos)); int k1 = min(4, k0 + 1); return mix(T[k0], T[k1], pos - float(k0)); }
float lidH(float x){ return uOpen * .6 * max(0., 1. - (x / .93) * (x / .93)); }
void main(){
  vec3 d = normalize(vD), n = normalize(vN);
  float li = dot(n, uL), rho = acos(clamp(d.z, -1., 1.)), phi = atan(d.y, d.x);
  vec3 c; bool emit = false; float id = 60001.;
  if (uMode == 1) {
    id = 60002.;
    float x = d.x, ay = abs(d.y), hb = lidH(x);
    // 이빨 — 위아래 눈꺼풀 가장자리에서 구멍 쪽으로 돋은 삼각 이빨(큰 눈만)
    float tooth = uMini > .5 || uOpen < .2 ? 0. : .075 * uOpen * (1. - abs(fract(x * 7. + (d.y > 0. ? 0. : .5)) * 2. - 1.)) * step(abs(x), .82);
    bool inHole = d.z > 0. && abs(x) < .93 && ay < hb;
    if (inHole && ay < hb - tooth) discard;
    if (d.z < -.42) discard; // 뒤통수는 눈알 그대로(붉은 신경 덩어리 · 핏줄이 보이게)
    c = p5(LD, li);
    float dist = d.z > 0. && abs(x) < .93 ? ay - hb : 9.;
    if (inHole) { c = mix(vec3(.93, .89, .8), vec3(.72, .66, .58), step(.6, (hb - ay) / max(tooth, 1e-3))); } // 이빨(뼈 색)
    else if (dist < .08) c = mix(vec3(.62, .1, .2), vec3(.9, .3, .38), step(.03, dist) * step(dist, .055)); // 젖은 붉은 안쪽 살
    else if (d.z > .1 && dist < .24 && mod(dist, .08) < .012) c *= .62; // 구멍 둘레 주름
    // 작은 눈들 — 살에 박혀 따로 깜빡이며 앞(나)을 봄
    if (uMini < .5 && d.z > .1) for (int i = 0; i < 7; i++) {
      vec3 e = normalize(MINI[i]); float dd = acos(clamp(dot(d, e), -1., 1.)), rr = .13 + .03 * float(i % 3);
      if (dd < rr * 1.25) {
        vec3 tx = normalize(cross(vec3(0., 1., 0.), e)), ty = cross(e, tx); vec2 q = vec2(dot(d - e, tx), dot(d - e, ty)) / rr;
        float bl = fract(uTime * (.18 + .05 * float(i)) + float(i) * .37), op = bl < .06 ? abs(bl - .03) / .03 : 1.; // 깜빡
        float lh = .62 * op * max(0., 1. - q.x * q.x);
        if (abs(q.y) < lh) { vec2 lk = normalize(vec2(-e.x, -e.y) + vec2(.001)) * .3 + uLook * .2; float pd = length((q - lk) * vec2(2.2, 1.)); c = pd < .18 ? vec3(.03, .01, .03) : pd < .5 ? vec3(.86, .14, .2) : vec3(.92, .84, .8); emit = pd < .5; }
        else if (abs(q.y) < lh + .14 && length(q) < 1.15) c = vec3(.55, .09, .2);
        else if (length(q) < 1.25) c *= .7;
      }
    }
    // 눈꺼풀 핏줄(가늘게 · 띄엄띄엄)
    if (d.z > -.3) { float vn = vnoise(d * 5.); if (abs(sin(phi * 5. + rho * 9. + vn * 5.)) < .035 && vn > .45) c = mix(c, vec3(.55, .12, .3), .55); }
    // 뒤통수 쪽 핏줄
    if (d.z < -.2 && abs(sin(phi * 6. + rho * 7.)) < .05 + .06 * (-d.z)) c = mix(c, vec3(.42, .086, .22), .8);
    if (uFrozen > 0.) c = mix(c, vec3(.79, .77, .89), .18);
  } else if (uMode == 2) {
    id = 60003.;
    c = p5(SH, li);
    float k = mod(rho, .42); if (k < .02) c *= .55;
    for (int i = 0; i < 6; i++) { if (float(i) >= uCracks) break; float fi = float(i) * 1.7 + .4 + .16 * sin(rho * 13. + float(i) * 2.1) + .07 * sin(rho * 31. + float(i)), ad = abs(mod(phi - fi + 3.14159, 6.28318) - 3.14159); if (ad * sin(rho) < .011 + .006 * sin(rho * 9. + float(i)) && rho < 1.25 + .3 * sin(float(i) * 2.7)) { c = vec3(1., .765, .353); emit = true; } }
  } else {
    // 눈알 — 앞: 소용돌이 금빛 홍채 · 검은 눈동자(빛 고리) / 둘레: 어두운 보랏빛 흰자 · 핏줄 / 뒤: 붉은 신경 덩어리
    // 세로로 찢어진 눈동자 — 숨 쉬듯 벌어졌다 좁아짐, 노려보면 바늘처럼 · 둘레 얇은 빛 테(지평선)
    vec2 pq = d.xy / max(d.z, .2);
    float dil = .06 + .1 * (.5 + .5 * sin(uTime * 1.7 + sin(uTime * 4.3) * .6)), pw = mix(dil, .025, uGaze), ph = .3 + .04 * sin(uTime * 2.);
    float slit = abs(pq.x) / max(1e-3, pw * max(0., 1. - (pq.y / ph) * (pq.y / ph)));
    if (d.z > 0. && slit < 1. && abs(pq.y) < ph) { c = vec3(.02, .01, .03); emit = true; }
    else if (d.z > 0. && slit < 1.35 && abs(pq.y) < ph * 1.05) { c = vec3(1., .93, .78); emit = true; }
    else if (rho < .6) {
      // 홍채 — 금빛 섬유(바깥으로 뻗는 결) · 눈동자 둘레 밝은 띠 · 바깥 짙은 테
      float fib = vnoise(vec3(phi * 14., rho * 6., 1.)) * .6 + .4 * sin(phi * 38. + vnoise(vec3(phi * 4., 0., 2.)) * 6.);
      c = fib > .55 ? vec3(1., .82, .42) : fib > .2 ? vec3(.95, .6, .2) : vec3(.66, .31, .1);
      if (rho < .2) c = mix(c, vec3(1., .9, .55), .5);
      if (rho > .5) c = vec3(.24, .08, .04);
      c = mix(c, vec3(1., .3, .42), uGaze * .8);
      c *= .8 + .2 * clamp(li + .4, 0., 1.); emit = true;
    } else if (rho < 2.55) {
      // 흰자 — 창백한 살빛 · 핏발(바깥은 굵고 홍채 쪽으로 가늘게 · 갈라짐) · 가장자리 붉게 충혈
      c = p5(SC, li);
      c = mix(c, vec3(.86, .5, .55), smoothstep(.9, 1.6, rho) * .55);
      float w0 = vnoise(d * 3.), w1 = vnoise(d * 9. + 3.);
      float v1 = abs(sin(phi * 9. + w0 * 7. + rho * 2.)), v2 = abs(sin(phi * 23. + w1 * 9. - rho * 4.));
      float th = (rho - .6) * .05;
      if (v1 < .02 + th) c = vec3(.55, .05, .14); else if (v2 < .012 + th * .6 && rho > .75) c = mix(c, vec3(.75, .12, .2), .85);
    } else {
      // 신경 덩어리 — 과녁처럼 보이지 않게 울퉁불퉁한 살덩이 + 사방으로 뻗는 굵은 핏줄(11/17 "여기 때리세요" 반려)
      float rb = 3.14159 - rho, pulse = .5 + .5 * sin(uTime * (5. + 6. * uBack)), nz = vnoise(d * 7. + vec3(0., uTime * .4, 0.)), rr = rb * (1. + (nz - .5) * .8);
      if (rr < .07 + .03 * pulse) { c = vec3(1., .78, .84); emit = true; }
      else if (rr < .2 + .02 * pulse) { c = mix(vec3(1., .24, .35), vec3(.85, .16, .3), step(.6, nz)); emit = true; }
      else if (rr < .27) { c = vec3(.5, .08, .2); emit = true; }
      else { c = p5(SC, li); if (abs(sin(phi * 9. + nz * 4.)) < .16 * (1. - rb / .62)) { c = vec3(.62, .1, .25); emit = true; } }
      c = mix(c, vec3(1.), uBack * pulse * .22 * float(emit));
    }
    // 젖은 반짝임 — 끊어서 작은 한 점(번들거리는 큰 빛 없음)
    vec3 V = normalize(uC - vW), H = normalize(uL + V); float sp = pow(max(0., dot(n, H)), 90.);
    if (sp > .9) c = mix(c, vec3(1.), .8);
  }
  c = mix(c, vec3(1.), uFlash * .25);
  oC = vec4(c, 1.); oN = vec4(n * .5 + .5, emit ? .5 : 1.); oI = idOut(id);
}`;

const VS_FULL = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

// 뒤 처리 — 바깥 테 · 꺾임 이음선 · 틈 그늘 · 뒤쪽 빛 테 · 위 모서리 밝은 테(시안 flag5 와 같은 규칙, 반경은 기기 배율 uU)
const FS_POST = `#version 300 es
precision highp float;
uniform sampler2D tC, tN, tI, tD; uniform float uU, uNear, uFar, uEdgeZ, uAoZ; uniform vec3 uRim, uUpW, uL, uRimV; uniform ivec2 uSize;
out vec4 o; // 법선 판 알파 .6 = 12/30 정거장 · 달(멀면 면 꺾임 선을 안 그림)
const vec3 EDGE = vec3(27., 21., 56.) / 255., AO = vec3(16., 12., 40.) / 255., RIM = vec3(255., 226., 180.) / 255.; // 뒤쪽 테 = 원반 빛(따뜻한 크림)
const vec3 RIMB = vec3(.6, .55, 1.); // 11/22 보스 림 — 뒤에서 실루엣만 보라 · 파란빛
float lin(float d){ return 2. * uNear * uFar / (uFar + uNear - (2. * d - 1.) * (uFar - uNear)); }
bool inside(ivec2 q){ return q.x >= 0 && q.y >= 0 && q.x < uSize.x && q.y < uSize.y; }
float fill(ivec2 q){ return inside(q) ? texelFetch(tN, q, 0).a : 0.; }
float did(ivec2 q){ vec4 v = texelFetch(tI, q, 0); return floor(v.r * 255. + .5) + floor(v.g * 255. + .5) * 256.; }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 N0 = texelFetch(tN, p, 0);
  // 11/20 잉크 선(격납고 그림) — 바깥 테는 둥근 붓 굵기(기기 배율 1.4배) · 안쪽 앞뒤 겹침은 두 칸 · 면 꺾임은 한 칸(가늘게)
  float Rf = max(1.2, uU * 1.4);
  if (N0.a < .25) {
    for (int dy = -4; dy <= 4; dy++) for (int dx = -4; dx <= 4; dx++) { if (float(dx * dx + dy * dy) > Rf * Rf) continue; if (fill(p + ivec2(dx, dy)) > .25) { o = vec4(EDGE, 1.); return; } }
    o = vec4(0.); return;
  }
  float d0 = lin(texelFetch(tD, p, 0).r), id0 = did(p); vec3 n0 = N0.xyz * 2. - 1.; bool sta = N0.a > .53 && N0.a < .7; float eZ = uEdgeZ * (sta ? 1. + d0 * .012 : 1.);
  ivec2 nb[4] = ivec2[4](ivec2(1, 0), ivec2(0, -1), ivec2(-1, 0), ivec2(0, 1));
  int Rj = uU > 1.5 ? 2 : 1;
  for (int k = 0; k < 4; k++) for (int s = 1; s <= 2; s++) { if (s > Rj) break; ivec2 q = p + nb[k] * s; if (fill(q) < .25) continue; if (did(q) == id0) continue; float dq = lin(texelFetch(tD, q, 0).r); if (dq < d0 - eZ) { o = vec4(EDGE, 1.); return; } if (s == 1 && k < 2 && (!sta || d0 < 330.) && dot(texelFetch(tN, q, 0).xyz * 2. - 1., n0) < .94) { o = vec4(EDGE, 1.); return; } }
  vec3 c = texelFetch(tC, p, 0).rgb;
  if (N0.a > .75) {
    int r3 = max(2, int(uU * 1.5 + .5));
    if (N0.a < .95) { float fz = abs(dot(n0, uRimV)); if (fz < .62) { bool sil = false; for (int k = 0; k < 4; k++) if (fill(p + nb[k] * r3) < .25) sil = true; if (sil) c = mix(c, RIMB, .7 * (1. - fz / .62)); } } // 11/22 보스(알파 .9) — 시선과 거의 직각인 실루엣 둘레만 보라 림
    else if (dot(n0, uRim) > .05) { bool sil = false; for (int k = 0; k < 4; k++) if (fill(p + nb[k] * r3) < .25) sil = true; if (sil) c = mix(c, RIM, .55); }
    float occ = 0.;
    vec2 D8[8] = vec2[8](vec2(1, 0), vec2(-1, 0), vec2(0, 1), vec2(0, -1), vec2(.7, .7), vec2(-.7, .7), vec2(.7, -.7), vec2(-.7, -.7));
    vec2 RW[3] = vec2[3](vec2(4., 1.), vec2(9., .6), vec2(16., .35));
    for (int a = 0; a < 8; a++) for (int r = 0; r < 3; r++) { ivec2 q = p + ivec2(floor(D8[a] * RW[r].x * uU * .5 + .5)); if (!inside(q)) continue; if (fill(q) > .25 && did(q) != id0 && lin(texelFetch(tD, q, 0).r) < d0 - uAoZ) { occ += RW[r].y; break; } }
    c = mix(c, AO, min(.5, occ * .09));
    if (dot(n0, uUpW) > -.3) { int t3 = max(1, int(uU * 1.5 + .5)); bool op = false; for (int k = 1; k <= 4; k++) { if (k > t3) break; ivec2 q = p + ivec2(0, k); if (!inside(q) || fill(q) < .25 || (did(q) != id0 && lin(texelFetch(tD, q, 0).r) > d0 + uAoZ)) { op = true; break; } } if (op) c = mix(c, vec3(1.), dot(n0, uL) > .3 ? .5 : .3); }
  }
  o = vec4(c, 1.);
}`;

// 11/22 운영자 "보스 눈동자 · 작은 눈 · 기함 엔진 발광 + 블룸 약하게" — 법선 판 알파 .4(보스 빛나는 곳)만 골라 1/4 크기로 모으고(밝은 것만) 두 번 흐림
const FS_BLSRC = `#version 300 es
precision highp float;
uniform sampler2D tC, tN; uniform ivec2 uSize; uniform int uK;
out vec4 o;
void main(){
  ivec2 b0 = ivec2(gl_FragCoord.xy) * uK; vec3 s = vec3(0.); float n = 0.;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { if (x >= uK || y >= uK) continue; ivec2 q = min(b0 + ivec2(x, y), uSize - 1); float a = texelFetch(tN, q, 0).a; n += 1.; if (a > .3 && a < .45) { vec3 c = texelFetch(tC, q, 0).rgb; s += c * smoothstep(.3, .75, max(c.r, max(c.g, c.b))); } }
  o = vec4(s / max(n, 1.), 1.);
}`;
const FS_BLUR = `#version 300 es
precision highp float;
uniform sampler2D tS; uniform vec2 uDir, uInv;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy * uInv, d = uDir * uInv;
  vec3 s = texture(tS, uv).rgb * .227 + (texture(tS, uv + d * 1.385).rgb + texture(tS, uv - d * 1.385).rgb) * .316 + (texture(tS, uv + d * 3.231).rgb + texture(tS, uv - d * 3.231).rgb) * .07;
  o = vec4(s, 1.);
}`;

// 마지막 — 하늘 · 블랙홀 · 도트 판 A/B · 보스(2 × 2 평균)
const FS_FINAL = `#version 300 es
precision highp float;
uniform sampler2D tA, tB, tP; uniform vec2 uRes, uLow; uniform vec3 uSky; uniform float uTime, uEye, uBhK, uFd; uniform int uSS; uniform int uBoss;
uniform float uDeep; // 11/22 하늘 W — 단계가 오를수록(0 ~ 1) 조금 더 휘고 촘촘
uniform sampler2D tBl; uniform float uBloom; // 11/22 약한 블룸(보스 빛나는 곳만 1/4 크기로 번짐)
uniform vec3 uCF, uCR, uCU, uB;
uniform vec3 uCP; uniform float uAR, uAHot;
uniform vec4 uGl[16]; uniform vec4 uGt, uLp; uniform float uCalm, uAll; // 12/30 엔딩 — 문(방향 · 각반지름) · 등불(방향 · 세기) · 문 너머 하늘 · 온 하늘이 문 너머
out vec4 o;
// 11/20 하늘 다시(운영자 "그래픽이 너무 구려 · 다") — 도트 판 대신 기기 해상도 한 장: 또렷한 별 · 평평한 색 겹 성운 · 하늘을 가로지르는 큰 블랙홀(원반 띠 · 휘어 넘어온 고리 · 광자 테)
float hs(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p), u = f*f*(3.-2.*f); float r = 0.;
  for (int k = 0; k < 8; k++) { vec3 q = vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1)); r += hs(i + q) * (q.x > .5 ? u.x : 1.-u.x) * (q.y > .5 ? u.y : 1.-u.y) * (q.z > .5 ? u.z : 1.-u.z); }
  return r; }
vec4 tex(sampler2D t, vec2 lp){ ivec2 q = ivec2(floor(lp)); if (q.x < 0 || q.y < 0 || q.x >= int(uLow.x) || q.y >= int(uLow.y)) return vec4(0.); return texelFetch(t, q, 0); }
// 원반 색 — 11/20 격납고 그림 결(운영자 「약간 요런 거」): 주황을 걷고 크림 → 옅은 금 → 살구 → 장미 → 자홍 → 보라 → 남보라(일식 빛과 같은 결)
vec3 dcol(float v){ return v > .86 ? vec3(1., .97, .9) : v > .72 ? vec3(1., .87, .62) : v > .58 ? vec3(1., .71, .56) : v > .45 ? vec3(.95, .5, .6) : v > .33 ? vec3(.73, .3, .62) : v > .22 ? vec3(.45, .2, .54) : vec3(.24, .12, .37); }
// 하늘 원반은 한 단 어둡고 덜 쨍하게(눈 편하게)
vec3 dsky(float v){ vec3 c = dcol(v); return mix(c, vec3(.17, .1, .3), .16) * .92; }
// 별 — 정육면체 여섯 면 칸마다 하나(또렷한 점 · 큰 별은 십자)
//   11/21 운영자 "배경이 깨지는 듯이 움직여" — 1px 네모(화면 위치에 따라 켜졌다 꺼짐) 대신 픽셀 단위 둥근 점 + 1px 부드러운 가장자리(움직여도 밝기 그대로)
vec3 stars(vec3 d, float pa, out float on){
  vec3 a = abs(d); vec2 uv; float id, m;
  if (a.x > a.y && a.x > a.z) { uv = d.yz / a.x; id = d.x > 0. ? 0. : 1.; m = a.x; } else if (a.y > a.z) { uv = d.xz / a.y; id = d.y > 0. ? 2. : 3.; m = a.y; } else { uv = d.xy / a.z; id = d.z > 0. ? 4. : 5.; m = a.z; }
  float N = clamp(uFd * .12, 28., 200.); vec2 g = uv * N, ci = floor(g), cf = fract(g); on = 0.;
  float h = hs(vec3(ci, id)); if (h < .935) return vec3(0.);
  vec2 sp = vec2(hs(vec3(ci, id + 7.)), hs(vec3(ci, id + 13.))) * .5 + .25;
  vec2 dp = (cf - sp) / N * m * m / pa; float big = h > .988 ? 1. : 0.;
  float tw = .75 + .25 * sin(uTime * (1.5 + h * 3.) + h * 40.);
  on = clamp((big > .5 ? 1.3 : .72) + .5 - length(dp), 0., 1.);
  if (big > .5) { float ax = clamp(.8 - abs(dp.x), 0., 1.) * clamp(4.5 - abs(dp.y), 0., 1.), ay = clamp(.8 - abs(dp.y), 0., 1.) * clamp(4.5 - abs(dp.x), 0., 1.); on = max(on, max(ax, ay) * tw * .85); }
  if (on <= 0.) return vec3(0.);
  float c = hs(vec3(ci, id + 21.));
  return (c < .18 ? vec3(.78, .64, 1.) : c < .3 ? vec3(.62, .94, 1.) : c < .38 ? vec3(1., .86, .6) : vec3(1.)) * (big > .5 ? .95 : .4 + .35 * h);
}
// 원반 색 — 1px 사이 두 점 평균(단 경계가 계단처럼 떨리지 않게)
vec3 dskyA(float v, float fv){ return (dsky(v - fv * .5) + dsky(v + fv * .5)) * .5; }
// ── 11/22 운영자 "사건의 지평선에 들어왔다는 느낌 · 너무 1차원적" → 하늘 W 승인("이대로 넣어"): B 빛 고리(강착 원반이 전장을 360도로 둘러쌈) + 휘어 보이는 바깥 우주 · 하늘을 맴도는 별빛 자국 · 바닥으로 빨려 드는 빛 가닥 ──
// B 빛 고리 한가운데 — 강착 원반이 전장을 360도로 둘러쌈(가운데 굵은 띠) + 휘어 넘어온 위(두껍게) · 아래(가늘게) 띠 + 광자 테, 그 사이는 검은 지평선
vec3 skyB(vec3 d, float pa, vec3 bg, bool plain){
  float el = asin(clamp(d.y, -1., 1.)), az = atan(d.z, d.x);
  vec3 col = bg;
  if (plain) { float nb = vn(d * 3.) * .6 + vn(d * 7. + 2.) * .4; col = mix(col, vec3(.05, .025, .09), smoothstep(.55, .6, nb) * .8); }
  float a1 = az - uTime * .0135, a2 = az - uTime * .01; // 11/22 "배경 깨짐" — 방위를 그대로 곱하던 잡음은 뒤쪽(±180°)에서 끊겨 세로 금이 갔음 → 둘레를 도는 원 위에서 뽑아 이음매 없앰
  float str = vn(vec3(cos(a1) * 26., sin(a1) * 26., el * 46. + 1.)) * .65 + vn(vec3(cos(a2) * 70., sin(a2) * 70., el * 120. + 3.)) * .35;
  float w0 = .062 + .008 * (vn(vec3(cos(az) * 3., sin(az) * 3., 5.)) - .5), a0 = abs(el + .004 * sin(az * 5.)) / w0, fa = max(fwidth(a0), 1e-4), v0 = .8 - a0 * .72 + (str - .5) * .3, dop = .8 + .2 * cos(az - 1.2);
  col = mix(col, dsky(v0) * .66 * dop + vec3(.008, .004, .016), 1. - smoothstep(1. - fa, 1. + fa, a0)); // 11/22 "이게 최선?" — 띠 얇고 어둡게(분홍 탄이 묻히지 않게) · 한쪽이 더 밝음(다가오는 쪽)
  { float ac = abs(el) / .0055, fc = max(fwidth(ac), 1e-4); col = mix(col, vec3(1., .96, .88), (1. - smoothstep(1. - fc, 1. + fc, ac)) * .72 * dop); }
  for (int i = 0; i < 2; i++) { float c = i == 0 ? .44 : -.34, w = i == 0 ? .045 : .022, a = abs(el - c) / w, fa1 = max(fwidth(a), 1e-4), v = .74 - a * .55 + (str - .5) * .22; col = mix(col, dsky(v) * .6 * dop, 1. - smoothstep(1. - fa1, 1. + fa1, a)); }
  float fe = max(fwidth(el), 1e-5);
  for (int i = 0; i < 2; i++) { float c = i == 0 ? .64 : -.6; col = mix(col, vec3(.96, .92, .84), (1. - smoothstep(.0035 - fe, .0035 + fe, abs(el - c))) * .55); }
  return col;
}
// ── W 휘어진 시공간(B 빛 고리 바탕) — 바깥 우주가 없어지는 게 아니라 휘어 보임 · 고리 둘레를 맴도는 빛 · 바닥으로 빨려 드는 빛 가닥 · uDeep(0 ~ 1) 깊이 떨어질수록 더 휘고 더 촘촘
float wrapA(float a){ return a - 6.2831853 * floor((a + 3.1415927) / 6.2831853); }
vec3 nebOnly(vec3 dl){
  float n = vn(dl * 2.1) * .55 + vn(dl * 4.6 + 3.) * .3 + vn(dl * 9.5 + 7.) * .15 + (vn(dl * 30. + 11.) - .5) * .07;
  vec3 col = uSky, N1 = vec3(.05, .045, .14), N2 = vec3(.075, .065, .2), N3 = vec3(.105, .088, .27), N4 = vec3(.15, .12, .35), N5 = vec3(.21, .17, .44);
  float bw = max(fwidth(n) * .9, .0015);
  col = mix(col, N1, smoothstep(.5 - bw, .5 + bw, n)); col = mix(col, N2, smoothstep(.58 - bw, .58 + bw, n)); col = mix(col, N3, smoothstep(.65 - bw, .65 + bw, n));
  col = mix(col, N4, smoothstep(.72 - bw, .72 + bw, n)); col = mix(col, N5, smoothstep(.8 - bw, .8 + bw, n));
  return col;
}
// 성운 리본 — 극을 둘러 길게 늘어난 결(방위로는 느리고 극 쪽으로는 촘촘) · 비틀면 소용돌이 팔
vec3 nebRib(float c, float azn, float sg){
  float s = sin(min(c, 1.5708)) * mix(5.5, 1.7, smoothstep(0., .45, c));
  vec3 p = vec3(cos(azn) * s + .37, sin(azn) * s - .21, c * 5.5 * smoothstep(.1, .5, c) + sg * 3.);
  float n = vn(p) * .55 + vn(p * 2.2 + 3.) * .3 + vn(p * 4.5 + 7.) * .15 + (vn(p * 14. + 11.) - .5) * .07;
  vec3 col = uSky, N1 = vec3(.05, .045, .14), N2 = vec3(.075, .065, .2), N3 = vec3(.105, .088, .27), N4 = vec3(.15, .12, .35), N5 = vec3(.21, .17, .44);
  float bw = max(fwidth(n) * .9, .0015);
  col = mix(col, N1, smoothstep(.5 - bw, .5 + bw, n)); col = mix(col, N2, smoothstep(.58 - bw, .58 + bw, n)); col = mix(col, N3, smoothstep(.65 - bw, .65 + bw, n));
  col = mix(col, N4, smoothstep(.72 - bw, .72 + bw, n)); col = mix(col, N5, smoothstep(.8 - bw, .8 + bw, n));
  return col;
}
// 휘어 보이는 바깥 우주 — 위(들어온 쪽)는 파랗게 몰리며 소용돌이 · 아래(빠져나갈 수 없는 쪽)는 붉고 어둡게, 맨 아래는 까맣게 닫힘
//   성운은 크게 비틀고(소용돌이 팔) 별은 조금만 비틂(가늘게 찢어져 깜빡이지 않게)
vec3 warpedOuter(float el, float az, float pa){
  float ae = abs(el), sg = el >= 0. ? 1. : -1., c = 1.5708 - ae, M = 1.2 + .4 * uDeep;
  float tw = (2.4 + 1.6 * uDeep) * pow(c / 1.47, 1.2), cs = c * M;
  float azn = az + sg * tw - uTime * .015 * sg, azs = az + sg * tw * .22 - uTime * .015 * sg;
  vec3 ds = vec3(sin(cs) * cos(azs), sg * cos(cs), sin(cs) * sin(azs));
  vec3 o = nebRib(c, azn, sg);
  float son; vec3 sc = stars(ds, pa * M * 1.3, son); if (son > 0.) o = mix(o, sc, son * (sg > 0. ? .4 + .6 * smoothstep(.3, 1., ae) : .5));
  if (sg > 0.) o *= vec3(.8, .95, 1.25) * mix(.3, 1., smoothstep(.12, .7 + .3 * uDeep, ae)) * (1. - .3 * uDeep);
  else o *= vec3(1.6, .55, .6) * mix(.28, .6, smoothstep(.12, .6, ae)) * smoothstep(.02, .5, c);
  return o;
}
// 하늘을 맴도는 별빛 자국 — 위 · 아래 극을 둘러 동심 호(바깥 시간이 빨리 흘러 별이 줄을 그음) · 고리 가까울수록 길고 빠르고 촘촘 · 머리 밝고 꼬리 흐려짐
//   아래 테(-0.6) 안쪽은 소용돌이 자리라 비움
void trails(inout vec3 col, float el, float az, float pa, float cel){
  float ae = abs(el), sg = el >= 0. ? 1. : -1., c = 1.5708 - ae;
  if (ae < .115 || c < .025 || (sg < 0. && ae > .58)) return;
  float D = max(.0085, 7. * pa), q = c / D, i = floor(q), h = hs(vec3(i, sg, 3.));
  float near = 1. - smoothstep(.115, .5, ae), top = smoothstep(.9, 1.3, ae) * step(0., sg);
  if (h > .28 + (.4 + .15 * uDeep) * near + .3 * top) return;
  float ctr = .5 + (hs(vec3(i, sg, 5.)) - .5) * .4, dpx = abs(q - i - ctr) * D / pa, lw = .45 + .35 * hs(vec3(i, sg, 6.));
  float ln = 1. - smoothstep(lw - .55, lw + .55, dpx);
  if (ln <= 0.) return;
  float N = max(1., floor(6.2831853 * cel / mix(.14, .6, near) * (.7 + .6 * hs(vec3(i, sg, 8.)))));
  float w = (.015 + .035 * pow(.115 / ae, 1.2) * (1. + .6 * uDeep)) * (.8 + .4 * hs(vec3(i, sg, 9.)));
  float s = (az - uTime * w) * N / 6.2831853 + h * 17., j = floor(s), fs = s - j, jj = mod(j, N), hj = hs(vec3(i, jj, sg + 11.));
  if (hj < .3) return;
  float a = hs(vec3(i, jj, 12.)) * .3, len = .15 + .5 * hs(vec3(i, jj, 13.)), dsp = N / 6.2831853 * pa / cel;
  float seg = smoothstep(a, a + len, fs) * (1. - smoothstep(a + len - dsp, a + len + dsp, fs));
  vec3 lc = sg > 0. ? mix(vec3(.72, .82, 1.), vec3(1., .9, .78), near) : mix(vec3(.85, .5, .6), vec3(1., .78, .7), near);
  col = mix(col, lc, ln * seg * (.28 + .4 * hj) * (sg > 0. ? 1. : .75) * smoothstep(.03, .11, c));
}
// 바닥으로 빨려 드는 빛 가닥 — 아래 테(-0.6) 안쪽에서 소용돌이치며 바닥(특이점)으로 · 테 쪽은 굵고 밝게, 내려갈수록 가늘고 붉고 어둡게 · 뭉치가 흘러내림
void infall(inout vec3 col, float el, float az, float pa){
  if (el > -.58) return;
  float c = max(1.5708 + el, 1e-3), lc = log(c), sc = sin(c), tw = 1.3 + .5 * uDeep, sl = sc * tw / c, kk = sc / sqrt(1. + sl * sl) / pa;
  float fall = clamp(1. - c / .99, 0., 1.), fin = smoothstep(-.6, -.72, el) * smoothstep(.06, .2, c);
  for (int k = 0; k < 6; k++) {
    float fk = float(k), h = hs(vec3(fk, 9., 4.)), wd = mix(3.4, 1., fall) * (.8 + .4 * h);
    float dpx = abs(wrapA(az - (fk * 1.0472 + h * .6 + uTime * .03 - tw * lc))) * kk;
    float a = max(1. - smoothstep(wd - .6, wd + .6, dpx), (1. - smoothstep(wd * 2.2 - .6, wd * 2.2 + .6, dpx)) * .3) * fin;
    if (a <= 0.) continue;
    float cl = .15 + .85 * smoothstep(.42, .58, vn(vec3(lc * 4. + uTime * .5, fk * 4., 2.)));
    col = mix(col, dsky(mix(.74, .36, fall) + (cl - .5) * .2), a * cl * (.95 - .3 * fall));
  }
}
// 11/22 전장 끝 = 빛의 소용돌이(운영자 1안 「폭풍의 눈」) — 반지름 uAR 공 안쪽 면에서 시선이 닿는 자리(내 위치 uCP 기준 진짜 거리라 다가가면 커짐)
//   적도 쪽 = 짙은 소용돌이 띠(적도가 빨리 도는 차등 회전 · 옆으로 길게 늘어난 가닥) / 극 쪽 = 비틀려 모이는 나선 팔 셋, 팔 사이로 바깥 하늘이 비침
//   가까울수록 잔 가닥이 더 보이고, 벽을 밀고 들어가면 내 앞쪽이 달아오름(uAHot) · 흐르는 쪽 = 방위가 느는 쪽(BossFight 떠밀림과 같은 쪽)
float vh1(float x){ return fract(sin(x * 127.1 + 3.7) * 43758.5453); }
vec3 vortexWall(vec3 col, vec3 d){
  float R = uAR + 40., b = dot(uCP, d), c = dot(uCP, uCP) - R * R, h = b * b - c;
  if (uAR <= 0. || c >= 0. || h <= 0.) return col;
  float tt = -b + sqrt(h);
  vec3 n = (uCP + d * tt) / R;
  float el = asin(clamp(n.y, -1., 1.)), ael = abs(el), az = atan(n.z, n.x);
  float band = exp(-ael * ael / .05), nr = 1. - smoothstep(60., 700., tt), hot = uAHot * (1. - smoothstep(150., 900., tt)), nf = smoothstep(20., 260., tt);
  float w = uTime * (.04 + .05 * band);
  float wob = (vn(vec3(cos(az - w) * 2.5, sin(az - w) * 2.5, el * 3. + 1.)) - .5) * .16;
  float ve = ael + wob * .6, fe = max(fwidth(ve), 1e-4);
  float vb = (.36 * (1. - smoothstep(.08 - fe, .08 + fe, ve)) + .14 * (1. - smoothstep(.18 - fe, .18 + fe, ve)) + .1 * (1. - smoothstep(.3 - fe, .3 + fe, ve))) * mix(.6, 1., nf);
  float arm = .5 + .5 * sin(az * 3. - el * 9. - uTime * .25), armA = smoothstep(.62, .7, arm) * smoothstep(.35, .7, ael) * (1. - smoothstep(1.25, 1.5, ael)) * .3;
  vec3 o2 = mix(col, vec3(.2, .09, .27), clamp(vb + armA * nf, 0., .85)); o2 = mix(o2, vec3(.62, .3, .2), hot * .3);
  for (int L = 0; L < 3; L++) {
    float K = L == 0 ? 30. : L == 1 ? 110. : 400., q = (el + wob) * K, li = floor(q + .5), dl = abs(q - li), fq = max(fwidth(q), 1e-4);
    float hh = vh1(li + float(L) * 71.), wl = (L == 2 ? .05 + .18 * hh : .04 + .14 * hh) * (L == 0 ? .3 + .7 * band : 1.) + hot * .1;
    float Nl = 5. + floor(vh1(li + 13.) * 9.), u = fract((az - w * ((L == 2 ? 2.4 : 1.6) + hh)) / 6.2831853 * (L == 2 ? Nl * 4. : Nl) + vh1(li + 29.)), duty = .35 + .45 * band;
    // 12/23 빛줄기 — 흐르는 앞쪽은 둥글게 모이고 뒤는 길게 풀리는 꼬리. 가늘어지면 굵기 대신 옅어져서 깜빡이지 않음
    float sg2 = q - li, tq = clamp(u / duty, 0., 1.), id2 = vh1(li * 1.7 + floor((az - w * ((L == 2 ? 2.4 : 1.6) + hh)) / 6.2831853 * (L == 2 ? Nl * 4. : Nl) + vh1(li + 29.)) * 3.1 + float(L) * 9.);
    float pr = pow(smoothstep(0., .62 + .2 * id2, tq), 1.25) * sqrt(clamp((1. - tq) / .13, 0., 1.)) * (.72 + .5 * id2);
    float wd = wl * pr, cv = min(1., wd / (fq * .75)), wd2 = max(wd, fq * .75);
    float m = (1. - smoothstep(wd2 - fq * .7, wd2 + fq * .7, dl)) * cv * step(u, duty) * smoothstep(0., .3, tq);
    float x = clamp(sg2 / max(wd2, 1e-4), -1., 1.), see = smoothstep(2.5, 6., wd / fq); // 굵게 보일 때만 속결
    vec3 lc = hh > .88 ? vec3(.95, .86, .72) : hh > .5 ? vec3(.93, .55, .6) : vec3(.66, .28, .58);
    vec3 lo = hh > .88 ? vec3(.72, .5, .46) : hh > .5 ? vec3(.6, .25, .46) : vec3(.36, .14, .42);
    float fib = vn(vec3(x * 3.2 + li * 5., tq * 7. + id2 * 20., float(L) * 3.)), edge = abs(x + .22 * sin(tq * 9. + id2 * 6.));
    vec3 lc2 = mix(lc, lo, smoothstep(.45, .62, edge) * .75);                                     // 가장자리는 한 단 짙게
    lc2 = mix(lc2, lo, step(.56, fib) * (1. - tq * .6) * .6);                                       // 뒤로 갈수록 갈라지는 결
    lc2 = mix(lc2, min(lc * 1.12 + .06, vec3(1.)), (1. - smoothstep(.1, .24, edge)) * smoothstep(.35, .8, tq)); // 앞쪽 심
    lc = mix(mix(lo, lc, smoothstep(.0, .55, tq)), lc2, see);
    m *= mix(1., smoothstep(.62, .5, fib) * .55 + .45, see * (1. - smoothstep(.25, .6, tq)));       // 꼬리는 올이 풀림
    if (L == 0) { // 굵은 줄 곁을 따라가는 실 하나
      float of = (id2 > .5 ? 1. : -1.) * (wl + .1 + .08 * id2) , dh = abs(sg2 - of - .03 * sin(tq * 7.)), hw = max(.012, fq * .6);
      m = max(m, (1. - smoothstep(hw - fq * .6, hw + fq * .6, dh)) * step(u, duty) * smoothstep(.15, .5, tq) * (1. - smoothstep(.6, .92, tq)) * .5 * step(.35, id2));
    }
    lc = mix(lc, vec3(1., .78, .5), hot * .75);
    float lw = L == 0 ? (.18 + .6 * band) * (1. - smoothstep(.9, 1.45, ael)) * smoothstep(80., 400., tt) : L == 1 ? .6 * nr * smoothstep(15., 90., tt) : .7 * (1. - smoothstep(120., 420., tt));
    o2 = mix(o2, lc, m * lw);
  }
  return o2;
}
vec3 skyW(vec3 d, float pa){
  float el = asin(clamp(d.y, -1., 1.)), az = atan(d.z, d.x), cel = max(cos(el), .02);
  vec3 col = warpedOuter(el, az, pa);
  trails(col, el, az, pa, cel);
  infall(col, el, az, pa);
  return skyB(d, pa, col, false);
}
// 12/30 엔딩 — 문 너머 = 소용돌이 없는 고요한 별하늘 / 문 = 그 하늘이 비치는 둥근 구멍 + 크림 · 금 · 장미 테(하늘 고리와 같은 색 단)
vec3 calmSky(vec3 d, float pa){ vec3 c = nebOnly(d) * vec3(.8, .95, 1.15) + vec3(.004, .008, .02); float on; vec3 s = stars(d, pa, on); return mix(c, s, on); }
vec3 endSky(vec3 col, vec3 d, float pa){
  if (uCalm > .5) col = calmSky(d, pa);
  if (uGt.w > .001) {
    vec3 g = normalize(uGt.xyz), rt = normalize(cross(vec3(0., 1., 0.), g)), up = cross(g, rt);
    float a = acos(clamp(dot(d, g), -1., 1.)), ph = atan(dot(d, up), dot(d, rt)), w = uGt.w;
    float str = vn(vec3(cos(ph - a * 3. + uTime * .5) * 5., sin(ph - a * 3. + uTime * .5) * 5., a * 26. - uTime * .8));
    float x = (a - w) / (w * .2 + .012), v = .98 - x * .72 + (str - .5) * .42, fv = max(fwidth(x), 1e-4);
    float ring = 1. - smoothstep(1. - fv, 1. + fv, x + (str - .5) * .7);
    { float hx = max(x - 1., 0.), beam = vn(vec3(cos(ph) * 7., sin(ph) * 7., uTime * .25)) * .6 + vn(vec3(cos(ph) * 21., sin(ph) * 21., uTime * .4 + 4.)) * .4; // 문 둘레 빛 번짐 + 뻗는 빛살
      col += (vec3(1., .5, .42) * exp(-hx * .55) * .3 + vec3(1., .74, .5) * exp(-hx * .16) * smoothstep(.5, .86, beam) * .34) * smoothstep(0., .06, w); }
    col = mix(col, dcol(v), ring);
    col = mix(col, calmSky(d, pa) + vec3(1., .72, .5) * exp(min(x, 0.) * 5.) * .5, 1. - smoothstep(-fv, fv, x));
  }
  if (uLp.w > 0.) {
    vec3 g = normalize(uLp.xyz), rt = normalize(cross(vec3(0., 1., 0.), g)), up = cross(g, rt); vec2 q = vec2(dot(d, rt), dot(d, up)) / pa / (uRes.y / 900.) / uLp.w; float r = length(q);
    if (dot(d, g) > 0.) { col = mix(col, vec3(.55, .3, .12), (1. - smoothstep(25., 27., r)) * .35); col = mix(col, vec3(1., .72, .3), max(1. - smoothstep(9., 10.5, r), (1. - smoothstep(1., 2.2, min(abs(q.x), abs(q.y)))) * (1. - smoothstep(20., 38., r)))); col = mix(col, vec3(1., .96, .82), 1. - smoothstep(4.5, 6., r)); }
  }
  return col;
}
void main(){
  vec2 lp = floor(gl_FragCoord.xy / uRes * uLow) + .5;
  vec2 px = gl_FragCoord.xy - uRes * .5;
  vec3 d = normalize(uCF * uFd + uCR * px.x + uCU * px.y);
  float pa = 1. / uFd;
  vec3 col = uCalm > .5 ? vec3(0.) : vortexWall(skyW(d, pa), d); if (uAll > .5) col = endSky(col, d, pa); // 11/22 전장 끝 소용돌이 벽 · 하늘 W(예전 하늘 · 큰 블랙홀은 scratchpad old-sky-main.glsl 에 보관)
  vec4 Bb = tex(tB, lp); col = mix(col, Bb.rgb, Bb.a);
  if (uBoss == 1) {
    ivec2 pp = ivec2(gl_FragCoord.xy) * uSS; vec4 P = vec4(0.);
    for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { if (x >= uSS || y >= uSS) continue; P += texelFetch(tP, pp + ivec2(x, y), 0); }
    P /= float(uSS * uSS);
    col = P.rgb + col * (1. - P.a);
  }
  if (uBloom > 0.) col += texture(tBl, gl_FragCoord.xy / uRes).rgb * uBloom;
  if (uAll > .5) for (int i = 0; i < 16; i++) { // 12/30 엔딩 빛 — 등불 · 엔진 · 격납고 · 해(가운데 심 + 번짐 + 가로 빛줄기)
    vec4 g = uGl[i]; if (g.z <= 0.) break; int k = int(floor(g.w)); float I = fract(g.w); vec2 q = (gl_FragCoord.xy - g.xy) / g.z; float r = length(q); if (abs(q.y) > 1.2 || abs(q.x) > 3.) continue;
    vec3 gc = k == 0 ? vec3(1., .62, .26) : k == 1 ? vec3(.32, .64, 1.) : vec3(1., .86, .62); float v = exp(-r * r * 70.) * 1.2 + exp(-r * 6.5) * .55 + exp(-r * 2.6) * .16 * (1. - smoothstep(.8, 1.2, r)), st = exp(-abs(q.y) * (k == 2 ? 70. : 110.)) * exp(-abs(q.x) * 2.4) * .5;
    if (k == 2) { float a = atan(q.y, q.x), ry = pow(.5 + .5 * sin(a * 5. + 1. + sin(a * 2.) * .8), 14.) * .6 + pow(.5 + .5 * sin(a * 13. + 2.), 16.) * .25; v += ry * exp(-r * 5.) * .42; }
    vec3 ad = mix(gc, vec3(1., .97, .92), clamp((v * I - .5) * 1.3, 0., 1.)) * (v + st) * I; col = 1. - (1. - min(col, 1.)) * exp(-ad * 1.4);
  }
  // 가장자리 살짝 어둡게(움직이지 않는 화면 틀)
  vec2 vq = (gl_FragCoord.xy / uRes - .5) * vec2(uRes.x / uRes.y, 1.);
  col *= 1. - .2 * smoothstep(.62, 1.25, length(vq) * 1.3);
  o = vec4(col, 1.);
}`;

// 보호막 — 앞 반구만, 육각 판 + 가장자리 진하게 + 맞은 자리 물결(11/17 "보호막이라는 걸 구분을 못하겠어")
const VS_SHIELD = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform vec3 uE; uniform float uR; uniform vec3 uC, uRt, uUp, uF; uniform vec2 uFxy, uZab;
out vec3 vD; out vec3 vW;
void main(){ vD = aPos; vec3 w = uE + aPos * uR; vW = w; vec3 d = w - uC; float z = dot(d, uF); gl_Position = vec4(dot(d, uRt) * uFxy.x, dot(d, uUp) * uFxy.y, z * uZab.x + uZab.y, z); }`;
const FS_SHIELD = `#version 300 es
precision highp float;
in vec3 vD; in vec3 vW;
uniform vec3 uC; uniform float uA, uTime, uIn, uHexN, uNear; uniform vec4 uHit[4], uGate; uniform vec3 uCol;
out vec4 o;
float hexD(vec2 p){ p = abs(p); return max(dot(p, normalize(vec2(1., 1.7320508))), p.x); }
void main(){
  vec3 d = normalize(vD), V = normalize(uC - vW);
  float fr = dot(d, V) * (uIn > .5 ? -1. : 1.); if (fr < 0.) discard;
  if (uGate.w > 0. && dot(d, uGate.xyz) > uGate.w) discard; // 돌파 구멍
  float gateRim = uGate.w > 0. ? 1. - smoothstep(0., .05, abs(dot(d, uGate.xyz) - uGate.w)) : 0.;
  float near = uIn > .5 ? 1. - smoothstep(uNear * .35, uNear, distance(vW, uC)) : 1.; if (near <= 0.) discard;
  vec3 ad = abs(d); vec2 uv; if (ad.x > ad.y && ad.x > ad.z) uv = d.yz / ad.x; else if (ad.y > ad.z) uv = d.xz / ad.y; else uv = d.xy / ad.z;
  uv *= uHexN; vec2 r = vec2(1., 1.7320508), h = r * .5, a = mod(uv, r) - h, b = mod(uv - h, r) - h, gv = dot(a, a) < dot(b, b) ? a : b;
  float e = .5 - hexD(gv), w = fwidth(uv.x) * 1.2;
  float line = uIn > .5 ? 1. - smoothstep(.016 + w, .016 + w * 2., e) : 1. - smoothstep(w, w * 2. + .02, e); // 전장 벽은 또렷한 선
  float rim = uIn > .5 ? 0. : fr < .22 ? 1. : fr < .4 ? .55 : .0;
  float rip = 0.;
  for (int i = 0; i < 4; i++) { if (uHit[i].w <= 0.) continue; float ang = acos(clamp(dot(d, uHit[i].xyz), -1., 1.)), age = uHit[i].w; float ring = abs(ang - age * 2.4); rip = max(rip, (1. - smoothstep(.0, .09, ring)) * (1. - age / .8)); rip = max(rip, (1. - smoothstep(0., .25, ang)) * max(0., 1. - age * 4.)); }
  vec3 col = mix(mix(uCol, vec3(1., .82, .4), gateRim), vec3(1.), rip);
  float al = (line * (uIn > .5 ? .85 : .5) + rim * .35 + (uIn > .5 ? .1 : .06) + rip * .8 + gateRim) * uA * near;
  o = vec4(col * al, al);
}`;

export function makeBoss3D(canvas, { phone = false } = {}) {
  let gl = null;
  try { gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: "high-performance" }); } catch { gl = null; }
  if (!gl) return null;
  try {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader"); return s; };
    const prog = (vs, fs) => {
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link");
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name.replace(/\[0\]$/, "")] = gl.getUniformLocation(p, info.name); }
      return { p, u };
    };
    const P_FLAG = prog(VS_FLAG, FS_FLAG), P_EYE = prog(VS_EYE, FS_EYE), P_POST = prog(VS_FULL, FS_POST), P_FINAL = prog(VS_FULL, FS_FINAL), P_SHIELD = prog(VS_SHIELD, FS_SHIELD), P_BLSRC = prog(VS_FULL, FS_BLSRC), P_BLUR = prog(VS_FULL, FS_BLUR);

    // 기함 모형
    const M = flagMesh(true);
    const vaoFlag = gl.createVertexArray(); gl.bindVertexArray(vaoFlag);
    [[0, M.pos, 3], [1, M.nrm, 3], [2, M.mat, 1], [3, M.grp, 1], [4, M.piv, 3], [5, M.cen, 3], [6, M.fid, 1]].forEach(([loc, arr, n]) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0); });
    // 공(위도 · 경도)
    const SEG = 72, RING = 48, sp = [], si = [];
    for (let j = 0; j <= RING; j++) { const v = j / RING, th = v * Math.PI; for (let i = 0; i <= SEG; i++) { const ph = (i / SEG) * Math.PI * 2; sp.push(Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)); } }
    for (let j = 0; j < RING; j++) for (let i = 0; i < SEG; i++) { const a = j * (SEG + 1) + i, b = a + SEG + 1; si.push(a, b, a + 1, a + 1, b, b + 1); }
    const vaoSph = gl.createVertexArray(); gl.bindVertexArray(vaoSph);
    { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sp), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(si), gl.STATIC_DRAW); }
    const sphN = si.length;
    const mkVao = (Mm) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); [[0, Mm.pos, 3], [1, Mm.nrm, 3], [2, Mm.mat, 1], [3, Mm.grp, 1], [4, Mm.piv, 3], [5, Mm.cen, 3], [6, Mm.fid, 1]].forEach(([loc, arr, n]) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0); }); return v; };
    const CM = craftMesh(), vaoGun = mkVao(CM.gun), vaoNose = mkVao(CM.nose);
    const EM = eyeMesh(), vaoEye = mkVao(EM);
    const vaoFull = gl.createVertexArray();
    gl.bindVertexArray(null);

    // 판(텍스처 · 틀)
    const tex = (w, h, ifmt, fmt, type, filt = gl.NEAREST) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    let W = 0, H = 0, SS = 2, FW = 0, FH = 0, uU = 2, G = null, Pf = null, Bl = null;
    const texA = tex(4, 4, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE), texB = tex(4, 4, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    const lowSize = { A: [0, 0], B: [0, 0] };
    const freeFbo = () => { if (G) { G.tex.forEach((t) => gl.deleteTexture(t)); gl.deleteFramebuffer(G.fb); } if (Pf) { gl.deleteTexture(Pf.tex); gl.deleteFramebuffer(Pf.fb); } if (Bl) { Bl.tex.forEach((t) => gl.deleteTexture(t)); Bl.fb.forEach((f) => gl.deleteFramebuffer(f)); } G = Pf = Bl = null; };
    const resize = (w, h, ss, cssScale) => {
      if (w === W && h === H && ss === SS && G) return;
      W = w; H = h; SS = ss; FW = w * ss; FH = h * ss; uU = Math.max(1, cssScale * ss);
      canvas.width = w; canvas.height = h;
      freeFbo();
      const c0 = tex(FW, FH, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE), c1 = tex(FW, FH, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE), c2 = tex(FW, FH, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE), dp = tex(FW, FH, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT);
      const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c0, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, c1, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, gl.TEXTURE_2D, c2, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dp, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("fbo");
      G = { fb, tex: [c0, c1, c2, dp] };
      const pt = tex(FW, FH, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE), pfb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, pfb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pt, 0);
      Pf = { fb: pfb, tex: pt };
      { const bw = Math.max(1, Math.ceil(FW / 4)), bh = Math.max(1, Math.ceil(FH / 4)), bt = [0, 1].map(() => tex(bw, bh, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR)), bf = bt.map((t) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; }); Bl = { w: bw, h: bh, tex: bt, fb: bf }; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };
    const upload = (t, key, cv) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); if (lowSize[key][0] !== cv.width || lowSize[key][1] !== cv.height) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv); lowSize[key] = [cv.width, cv.height]; } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); };

    // 포탑 — 나를 따라 돌기(앞쪽 반 바퀴 안)
    const turA = [0, 0, 0, 0];
    let lost = false;
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; });
    let staP = null;
    const NEAR = 4, FAR = 9000, zab = [(FAR + NEAR) / (FAR - NEAR), (-2 * FAR * NEAR) / (FAR - NEAR)];

    const camU = (u, cam, fx, fy) => { gl.uniform3fv(u.uC, cam.C); gl.uniform3fv(u.uRt, cam.Rt); gl.uniform3fv(u.uUp, cam.Up); gl.uniform3fv(u.uF, cam.F); gl.uniform2f(u.uFxy, fx, fy); gl.uniform2f(u.uZab, zab[0], zab[1]); };

    const FX = makeFx(gl, { prog, mkVao, P_FLAG, P_EYE, PAL, LIGHT, BH: BH_DIR, EYE: { vao: vaoEye, count: EM.count }, vaoSph, sphN, camU });
    let muzzles = null;
    // ── 내 기체 ──
    // 큰 눈 — 가끔 홱 굴림(눈동자 · 작은 눈들이 그쪽을 봄) + 눈알이 살짝 틀어짐
    const eyeSt = { lx: 0, ly: 0, tx: 0, ty: 0, next: 0 };
    // 기함 망가짐 — 체력 비율만큼 자리가 하나씩 켜져 불씨 · 보라 연기를 뿜음
    const DMG_PTS = [[-30, 6, 8], [10, -8, 5], [-12, 13, 3], [30, 7, 2], [-48, -6, 5], [-20, -12, 4], [4, 0, 7], [-38, 10, 6]];
    const smoke = []; let smokeT = 0;
    const gunSt = { kick: 0, puffs: [] }, VIEWC = { C: [0, 0, 0], Rt: [1, 0, 0], Up: [0, 1, 0], F: [0, 0, 1] }, VL = norm([-0.25, 0.85, -0.45]);
    function drawCraft(g, iw, ih, f, fx, fy, dt, cam) {
      const p = g.p || {}, gp = GUN(phone), zm = 60, sc = 0.95;
      gunSt.kickS = gunSt.kickS || [0, 0]; if (p.flashT > 0.04) gunSt.kickS[(p.lastSide || 1) > 0 ? 0 : 1] = 1; for (const i of [0, 1]) gunSt.kickS[i] *= Math.pow(0.0005, dt || 0.016); gunSt.kick = Math.max(gunSt.kickS[0], gunSt.kickS[1]);
      const rl = p.reloadT > 0 ? 1 - p.reloadT / (g.reloadMax || 0.8) : -1;
      const ez = (x) => 1 - (1 - x) * (1 - x), sm = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
      // 📌 장전(11/21 다시 — 운영자 "장전 모션부터 좀 수정하자": 증기 구름이 화면을 덮고 총이 바깥으로 크게 꺾이던 것 걷음)
      //   탄창 갈아 끼우기 0.8초: 0~.14 살짝 뒤로 · 안쪽 위로 들어 위 탄창이 보이게 → .06~.32 빈 탄창이 튀어 앞 · 바깥 · 위로 돌며 날아감(내 쪽으로 오면 화면을 가림)
      //   → .3~.56 새 탄창이 위에서 내려와 꽂힘 → .56~.66 철컥(살짝 눌림 · 띠 켜짐) → .62~.92 충전 빛이 코일을 타고 총구로 → 제자리
      const lift = rl < 0 ? 0 : rl < 0.14 ? ez(rl / 0.14) : rl < 0.8 ? 1 : 1 - sm(0.8, 1, rl);
      const ej = rl < 0.06 ? -1 : rl < 0.32 ? (rl - 0.06) / 0.26 : -1;
      const ins = rl < 0.3 ? -1 : rl < 0.56 ? (rl - 0.3) / 0.26 : -1;
      const snap = rl > 0.56 && rl < 0.68 ? Math.sin(((rl - 0.56) / 0.12) * Math.PI) : 0;
      const chg = rl < 0 ? 1 : rl < 0.62 ? 0 : clamp((rl - 0.62) / 0.3, 0, 1);
      const cellC = rl < 0 ? 1 : rl < 0.56 ? 0 : clamp((rl - 0.56) / 0.1, 0, 1);
      // 탄창 자리(모형 좌표: x 앞 · y 안쪽 · z 위) — 튀어 나감 = 위로 솟았다 바깥 · 뒤로 돌며 화면 밖 / 들어옴 = 위에서 내려와 꽂힘(끝에 살짝 튕김)
      const cell = ej >= 0 ? (() => { const k = ej, ek = ez(Math.min(1, k * 1.25)); return [9 * k, -6 * k - 16 * k * k, 7 * ek + 5 * k * k, -2.8 * k]; })()
        : ins >= 0 ? (() => { const k = ez(ins), bo = ins > 0.82 ? Math.sin(((ins - 0.82) / 0.18) * Math.PI) * 0.35 : 0; return [2.2 * (1 - k), 0, 11 * (1 - k) * (1 - k) - bo, -0.5 * (1 - k)]; })()
        : rl >= 0.06 && rl < 0.3 ? [0, -400, 400, 0] : [0, 0, 0, 0];
      const vent = 0, heat = 0;
      gl.useProgram(P_FLAG.p); const u = P_FLAG.u;
      camU(u, VIEWC, fx, fy);
      gl.uniform3fv(u.uL, VL); gl.uniform3fv(u.uPal, PAL); gl.uniform1f(u.uTime, g.t || 0);
      gl.uniform3fv(u.uK, cam ? norm([dot(BH_DIR, cam.Rt), dot(BH_DIR, cam.Up), dot(BH_DIR, cam.F)]) : VL);
      gl.uniform4f(u.uTur, 0, 0, 0, 0); gl.uniform4f(u.uTurDead, 0, 0, 0, 0); gl.uniform4f(u.uTurKick, 0, 0, 0, 0); gl.uniform4f(u.uGunA, 0, 0, 1, 0); gl.uniform1f(u.uRing, 0); gl.uniform1f(u.uFlame, 1); gl.uniform1f(u.uSplit, 0);
      gl.uniform1f(u.uHot, 0); gl.uniform1f(u.uCore, 1); gl.uniform1f(u.uPort, 0); gl.uniform1f(u.uFlash, 0); gl.uniform1f(u.uStun, 0); gl.uniform1f(u.uBurn, 0);
      gl.uniform1f(u.uCraft, g.craft === "shadow" ? 1 : 0); if (u.uBossLit) gl.uniform1f(u.uBossLit, 0); if (u.uGunLit) gl.uniform1f(u.uGunLit, 1); if (u.uVW) gl.uniformMatrix3fv(u.uVW, false, cam ? [...cam.Rt, ...cam.Up, ...cam.F] : [1, 0, 0, 0, 1, 0, 0, 0, 1]);
      gl.uniform1f(u.uFire, p.flashT > 0 ? 1 : p.ovT > 0 || p.ctrT > 0 ? 0.4 : 0); // 11/22 반격 동안 총 몸 빛
      gl.uniform4f(u.uCell, cell[0], cell[1], cell[2], cell[3]); gl.uniform4f(u.uGunA, vent, heat, chg, 0); gl.uniform1f(u.uCellC, cellC);
      const mx = (gp.x * iw * zm) / f, my = -((gp.y - 0.5) * ih * zm) / f;
      const um = g.ultMode || (g.torp && g.torp.ph === "charge") ? 1 : 0; // 11/22 일식 어뢰 모음 — 두 포신이 안쪽으로 모임
      gunSt.ult = (gunSt.ult || 0) + (um - (gunSt.ult || 0)) * Math.min(1, (dt || 0.016) * 6);
      if (gunSt.ult > 0.05) gl.uniform1f(u.uFire, Math.max(gunSt.ult, p.flashT > 0 ? 1 : 0));
      for (const side of [1, -1]) {
        const r = lift * 0.2 * side - gunSt.ult * 0.22 * side, cr = Math.cos(r), sr = Math.sin(r), pt = lift * 0.1 - snap * 0.03, yw = gunSt.ult * 0.07 * side + lift * 0.05 * side;
        const Xc = [-Math.sin(yw), Math.sin(pt), Math.cos(pt) * Math.cos(yw)], Y0 = [-side, 0, 0], Z0 = [0, Math.cos(pt), -Math.sin(pt)];
        const Yc = [0, 1, 2].map((k) => Y0[k] * cr + Z0[k] * sr), Zc = [0, 1, 2].map((k) => -Y0[k] * sr + Z0[k] * cr);
        gl.uniformMatrix3fv(u.uM, false, [...Xc, ...Yc, ...Zc].map((v) => v * sc));
        const bx = side * mx - side * lift * 1.6, by = my + lift * 2.2 - snap * 0.7, bz = zm - gunSt.kickS[side > 0 ? 0 : 1] * 2.6 - lift * 4.5 + snap * 0.9, mi = side > 0 ? 0 : 1;
        gl.uniform3f(u.uB, bx, by, bz);
        (g.muzV = g.muzV || [[0, 0, 0], [0, 0, 0]])[mi] = [bx, by, bz]; (g.muzS = g.muzS || [[0, 0], [0, 0]])[mi] = [0.5 + (f * bx) / (bz * iw), 0.5 - (f * by) / (bz * ih)]; // 11/22 "총구 밖에서 불빛" — 총구(모형 0점) 자리: 탄은 여기서 나가고 2D 섬광도 여기 그림
        if (gunSt.ult <= 0.05) gl.uniform1f(u.uFire, p.flashT > 0 && (p.lastSide || 1) === side ? 1 : p.ctrT > 0 ? 0.35 : 0);
        if (cam) { const vx = side * mx, vy = my, vz = zm + 2; const w = [0, 1, 2].map((k) => cam.C[k] + cam.Rt[k] * vx + cam.Up[k] * vy + cam.F[k] * vz); (muzzles = muzzles || [])[side > 0 ? 0 : 1] = w; }
        gl.uniform1f(u.uNav, side > 0 ? 1 : 0);
        gl.uniform1f(u.uDecal, 2);
        gl.bindVertexArray(vaoGun); gl.drawArrays(gl.TRIANGLES, 0, CM.gun.count);
        gl.uniform1f(u.uDecal, 0);
      }
      gl.uniform4f(u.uGunA, 0, 0, 1, 0);
      // 기수 — 끝이 화면 아래 가운데쯤
      const zt = 148, yn = ((phone ? 0.39 : 0.355) * ih * zt) / f;
      gl.uniform4f(u.uCell, 0, 0, 0, 0); gl.uniform1f(u.uFire, 0);
      gl.uniformMatrix3fv(u.uM, false, [0, 0, 1, -1, 0, 0, 0, 1, 0]);
      gl.uniform3f(u.uB, 0, -yn, 8);
      gl.uniform1f(u.uDecal, 1);
      gl.bindVertexArray(vaoNose); gl.drawArrays(gl.TRIANGLES, 0, CM.nose.count);
      gl.uniform1f(u.uDecal, 0);
    }
    // 한 장 — g(게임 상태) · R(bossFP: cam · f · iw · ih) · A/B 도트 판(캔버스)
    function render(g, R, cvA, cvB, dt = 0) {
      if (lost || !G) return false;
      const cam = R.cam, iw = R.iw, ih = R.ih, f = R.f * ((g.film && g.film.zoom) || 1), fx = (2 * f) / iw, fy = (2 * f) / ih, b = g.boss, t = g.t, eye = g.bossKind === "eye";
      upload(texA, "A", cvA); upload(texB, "B", cvB);
      const show = !!g.film || !(g.won && g.deadT > 0.5), craftOn = !!g.craft3d && !g.dead && !(g.won && g.deadT > 0.4) && !((g.torpView || 0) > 0.02) && !g.film; // 11/22 어뢰 시점이면 내 총 · 기수 안 그림
      let bossOn = false, fxAny = false, flamesW = null;
      gl.bindFramebuffer(gl.FRAMEBUFFER, G.fb); gl.viewport(0, 0, FW, FH);
      gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
      gl.depthMask(true); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 2, [0, 0, 0, 0]); gl.clearBufferfv(gl.DEPTH, 0, [1]);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.disable(gl.CULL_FACE);
      {
        if (!show || g.pre === "tut" || (g.film && g.film.noBoss)) { /* 보스 없음 */ } else if (!eye) {
          const sy = Math.sin(b.yaw), cy = Math.cos(b.yaw), sp2 = Math.sin(b.pitch || 0), cp = Math.cos(b.pitch || 0);
          const sr = Math.sin(b.roll || 0), cr = Math.cos(b.roll || 0), L0 = [-cy, 0, sy], U0 = [-sy * sp2, cp, -cy * sp2];
          const Fv = [sy * cp, sp2, cy * cp], Lv = [0, 1, 2].map((k) => L0[k] * cr + U0[k] * sr), Uv = [0, 1, 2].map((k) => U0[k] * cr - L0[k] * sr);
          const Mm = [...Fv, ...Lv, ...Uv].map((v) => v * FLAG_S);
          // 포탑 — 내 자리(모형 좌표)로 돌림
          const P = g.film ? g.film.aim : g.p ? g.p.pos : cam.C, dW = sub(P, [b.x, b.y, b.z]), pq = [dot(dW, Fv) / FLAG_S, dot(dW, Lv) / FLAG_S, dot(dW, Uv) / FLAG_S];
          const dead = [0, 0, 0, 0];
          (g.turrets || []).forEach((tr, i) => { if (i > 3) return; if (tr.hp <= 0) { dead[i] = 1; return; } const want = clamp(Math.atan2(pq[1] - tr.q[1], pq[0] - tr.q[0]), -1.6, 1.6); turA[i] += clamp(want - turA[i], -dt * (g.film ? 2 : 1.4), dt * (g.film ? 2 : 1.4)); });
          gl.useProgram(P_FLAG.p);
          const u = P_FLAG.u;
          camU(u, cam, fx, fy);
          gl.uniform1f(u.uCraft, 0); gl.uniform1f(u.uFire, 0); gl.uniform4f(u.uCell, 0, 0, 0, 0); gl.uniform4f(u.uGunA, 0, 0, 1, 0); if (u.uBossLit) gl.uniform1f(u.uBossLit, 1); if (u.uGunLit) gl.uniform1f(u.uGunLit, 0); // 11/22 보스 조명(낮은 채움 · 정면 위 주광 · 금속 · 보라 림)
          gl.uniformMatrix3fv(u.uM, false, Mm); gl.uniform3f(u.uB, b.x, b.y, b.z);
          gl.uniform4fv(u.uTur, turA); gl.uniform4fv(u.uTurDead, dead);
          gl.uniform4fv(u.uTurKick, [0, 1, 2, 3].map((i) => (g.turrets && g.turrets[i] ? g.turrets[i].kick || 0 : 0))); gl.uniform1f(u.uRing, g.stage >= 2 ? 0.4 : t * (b.ram && b.ram.ph === "go" ? 4 : 1.1));
          const hot = g.stage === 2 || !!b.ram, ramGo = b.ram && b.ram.ph === "go";
          const flK = (b.stunT > 0 ? 0.35 : ramGo || (b.flyby && b.flyby.ph === "run") ? 2.2 : b.flyby ? 1.5 : g.stage >= 2 ? 0.75 : 1) * (0.85 + 0.15 * Math.sin(t * 40) + 0.08 * Math.sin(t * 23)) * (g.film ? g.film.flame : 1);
          gl.uniform2f(u.uWake, g.film ? g.film.wake : 0, g.film ? 1 : 0);
          gl.uniform1f(u.uFlame, flK);
          const split = g.chain > 0 ? clamp(1 - g.chain / 2.4, 0, 1) : 0;
          gl.uniform1f(u.uSplit, split * split * (3 - 2 * split));
          // 엔진 불꽃(11/21 — 원뿔 모형은 VS 에서 접고 위 판 불꽃 줄기로): 노즐 세계 자리 · 뒤쪽 · 굵기 · 길이(두 동강 나는 동안은 끔)
          flamesW = split > 0.02 ? null : FLAMES.map(([x, y, z, r], i) => ({ p: [0, 1, 2].map((k) => [b.x, b.y, b.z][k] + (Fv[k] * x + Lv[k] * y + Uv[k] * z) * FLAG_S), d: [-Fv[0], -Fv[1], -Fv[2]], w: r * FLAG_S * 1.5, len: 24 * FLAG_S * flK, hot, i }));
          gl.uniform3fv(u.uL, LIGHT); gl.uniform3fv(u.uK, BH_DIR); gl.uniform3fv(u.uPal, PAL);
          gl.uniform1f(u.uTime, t); gl.uniform1f(u.uHot, hot ? 1 : 0);
          gl.uniform1f(u.uCore, g.stage === 0 && g.weakT > 0 && g.weakKind === "core" ? 1 : 0.12);
          gl.uniform1f(u.uTurHot, g.stage === 0 && g.weakT > 0 && g.weakKind === "turrets" ? 1 : 0);
          gl.uniform1f(u.uPort, g.weakT > 0 && g.weakKind === "port" ? 1 : b.rail && b.rail.t > 0.5 ? clamp(1 - (b.rail.t - 0.5) / 1.4, 0.2, 1) : 0);
          gl.uniform1f(u.uFlash, g.flash > 0 && Math.floor(t * 30) % 2 === 0 ? 1 : 0);
          gl.uniform1f(u.uStun, b.stunT > 0 ? 1 : 0);
          gl.uniform1f(u.uBurn, g.clearFx ? clamp(g.clearFx.t / 1.3, 0, 1) : Math.max(split, (1 - (Number.isFinite(g.hp) ? g.hp : g.hpMax || 1) / (g.hpMax || 1)) * 0.3));
          gl.uniform1f(u.uDecal, 3);
          gl.bindVertexArray(vaoFlag); gl.drawArrays(gl.TRIANGLES, 0, M.count); gl.uniform1f(u.uTurHot, 0); gl.uniform2f(u.uWake, 0, 0);
          gl.uniform1f(u.uDecal, 0);
          bossOn = true;
        } else if (b.open !== undefined) {
          const op = b.open, grow = 0.3 + 0.7 * (op < 0.45 ? (op / 0.45) * (op / 0.45) * (3 - 2 * (op / 0.45)) : 1), lidO = clamp((op - 0.35) / 0.65, 0, 1);
          if (t > eyeSt.next) { eyeSt.next = t + 0.5 + Math.random() * 1.6; eyeSt.tx = (Math.random() * 2 - 1) * (b.frozenT > 0 ? 0 : 1); eyeSt.ty = (Math.random() * 2 - 1) * 0.6; }
          const ek = Math.min(1, dt * 22); eyeSt.lx += (eyeSt.tx - eyeSt.lx) * ek; eyeSt.ly += (eyeSt.ty - eyeSt.ly) * ek;
          const E = [b.x, b.y, b.z], fw0 = b.face ? norm(b.face) : norm(sub(cam.C, E));
          let rt0 = cross([0, 1, 0], fw0); if (Math.hypot(...rt0) < 1e-3) rt0 = [1, 0, 0]; rt0 = norm(rt0); const up0 = cross(fw0, rt0);
          const fw = norm([0, 1, 2].map((k) => fw0[k] + rt0[k] * eyeSt.lx * 0.07 + up0[k] * eyeSt.ly * 0.07));
          let rt = cross([0, 1, 0], fw); if (Math.hypot(...rt) < 1e-3) rt = [1, 0, 0]; rt = norm(rt); const up = cross(fw, rt);
          gl.useProgram(P_FLAG.p); const u = P_FLAG.u; camU(u, cam, fx, fy);
          const R0 = EYE_R * grow, expose = g.weakT > 0 && g.weakKind === "pupil" ? 1 : 0;
          gl.uniformMatrix3fv(u.uM, false, [...rt, ...up, ...fw].map((v) => v * R0)); gl.uniform3fv(u.uB, E);
          gl.uniform4f(u.uTur, 0, 0, 0, 0); gl.uniform4f(u.uTurDead, 0, 0, 0, 0); gl.uniform4f(u.uTurKick, 0, 0, 0, 0); gl.uniform4f(u.uGunA, 0, 0, 1, 0); gl.uniform4f(u.uCell, 0, 0, 0, 0);
          gl.uniform1f(u.uRing, 0); gl.uniform1f(u.uFlame, 1); gl.uniform1f(u.uSplit, 0); gl.uniform1f(u.uCraft, 0); gl.uniform1f(u.uFire, 0); gl.uniform1f(u.uNav, 0); if (u.uBossLit) gl.uniform1f(u.uBossLit, 1); if (u.uGunLit) gl.uniform1f(u.uGunLit, 0);
          gl.uniform1f(u.uHot, 0); gl.uniform1f(u.uCore, 0); gl.uniform1f(u.uPort, 0); gl.uniform1f(u.uStun, 0); gl.uniform1f(u.uBurn, 0); gl.uniform1f(u.uTurHot, 0);
          gl.uniform3fv(u.uL, LIGHT); gl.uniform3fv(u.uK, BH_DIR); gl.uniform3fv(u.uPal, PAL); gl.uniform1f(u.uTime, t);
          gl.uniform1f(u.uFlash, g.flash > 0 && Math.floor(t * 30) % 2 === 0 ? 1 : 0);
          gl.uniform1f(u.uGaze, b.gaze && b.gaze.t > 0.6 ? clamp((2 - b.gaze.t) / 1.0, 0, 1) : b.sweeping ? 0.6 : 0);
          gl.uniform1f(u.uLid, Math.min(1.12, lidO * (expose ? 1.12 : 1))); gl.uniform1f(u.uIris, expose); gl.uniform1f(u.uTear, b.tear || 0);
          gl.uniform2f(u.uLook, eyeSt.lx, eyeSt.ly); if (u.uGate) gl.uniform1f(u.uGate, g.gateK || 0);
          if (u.uFlat) gl.uniform1f(u.uFlat, g.flatK || 0); if (u.uBarrel) gl.uniform1f(u.uBarrel, g.barrelK || 0); if (u.uRingEyes) gl.uniform1f(u.uRingEyes, g.ringEyesK || 0); if (u.uGuilS) gl.uniform1f(u.uGuilS, g.guilS || 0); if (u.uGuilM && g.guilM) gl.uniformMatrix3fv(u.uGuilM, false, g.guilM); // 11/22 새 패턴 자세
          gl.bindVertexArray(vaoEye); gl.drawArrays(gl.TRIANGLES, 0, EM.count);
          gl.uniform1f(u.uLid, 0); gl.uniform1f(u.uIris, 0); gl.uniform1f(u.uGaze, 0); gl.uniform1f(u.uTear, 0); gl.uniform2f(u.uLook, 0, 0);
          if (u.uFlat) gl.uniform1f(u.uFlat, 0); if (u.uBarrel) gl.uniform1f(u.uBarrel, 0); if (u.uRingEyes) gl.uniform1f(u.uRingEyes, 0); if (u.uGuilS) gl.uniform1f(u.uGuilS, 0);
          bossOn = true;
        }
        // ── 내 기체(1인칭) — 날개 뿌리 쌍포 + 기수. 시점 공간(나 = 원점, 앞 = +z)에 놓고 같은 G 판에 그림 ──
        if (P_FLAG.u.uBossLit) { gl.useProgram(P_FLAG.p); gl.uniform1f(P_FLAG.u.uBossLit, 1); if (P_FLAG.u.uGunLit) gl.uniform1f(P_FLAG.u.uGunLit, 0); } // 적 기체 · 잔해도 보스 조명
        fxAny = show ? FX.gbuffer(g, cam, fx, fy, t) : false;
        // 12/30 엔딩 — 달 · 초승 정거장(처음 쓸 때 한 번 만듦: 엔딩 첫 암전)
        if (g.film && g.film.noBoss && g.film.ship3) {
          if (!staP) { const m = stationMesh(), v = gl.createVertexArray(); gl.bindVertexArray(v); [m.pos, m.nrm, m.inf].forEach((arr, i) => { const bf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bf); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0); }); staP = { ...prog(VS_STA, FS_STA), vao: v, n: m.count }; }
          if (g.film.station >= 0) {
            const u = staP.u, bt = new Float32Array(28); (g.film.boats || []).slice(0, 7).forEach((q, i) => bt.set([...q.p.map((x, k) => x - q.d[k] * 18 * q.sc), Math.min(1.6, q.burn)], i * 4));
            gl.useProgram(staP.p); camU(u, cam, fx, fy); gl.uniform3fv(u.uS, g.film.sun); gl.uniform1f(u.uDay, g.film.day); gl.uniform1f(u.uLit, g.film.station); gl.uniform1f(u.uTime, t); gl.uniform4fv(u.uBt, bt);
            gl.bindVertexArray(staP.vao); gl.drawArrays(gl.TRIANGLES, 0, staP.n); fxAny = true;
          }
        }
        if (craftOn) drawCraft(g, iw, ih, f, fx, fy, dt, cam);
        gl.disable(gl.DEPTH_TEST);
        // 뒤 처리 — 보스 둘레 + (내 기체가 있으면) 아래 띠
        gl.bindFramebuffer(gl.FRAMEBUFFER, Pf.fb); gl.viewport(0, 0, FW, FH); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
        const post = (rect) => {
          if (rect) { gl.enable(gl.SCISSOR_TEST); gl.scissor(...rect); } else gl.disable(gl.SCISSOR_TEST);
          gl.useProgram(P_POST.p); const u = P_POST.u;
          [0, 1, 2, 3].forEach((i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, G.tex[i]); });
          gl.uniform1i(u.tC, 0); gl.uniform1i(u.tN, 1); gl.uniform1i(u.tI, 2); gl.uniform1i(u.tD, 3);
          gl.uniform1f(u.uU, uU); gl.uniform1f(u.uNear, NEAR); gl.uniform1f(u.uFar, FAR); gl.uniform1f(u.uEdgeZ, 2.4); gl.uniform1f(u.uAoZ, 1.8);
          gl.uniform3fv(u.uRim, BH_DIR); if (u.uRimV) gl.uniform3fv(u.uRimV, cam.F); gl.uniform3fv(u.uUpW, cam.Up); gl.uniform3fv(u.uL, LIGHT); gl.uniform2i(u.uSize, FW, FH);
          gl.bindVertexArray(vaoFull); gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.disable(gl.SCISSOR_TEST);
        };
        if (fxAny) post(null);
        else if (craftOn) post([0, 0, FW, Math.ceil(FH * (phone ? 0.3 : 0.36))]);
        if (bossOn && !fxAny) {
          const C0 = [b.x, b.y, b.z], d = sub(C0, cam.C), z = dot(d, cam.F), Rb = eye ? EYE_R * 2.3 : 80 * FLAG_S * (g.chain > 0 ? 1.6 : 1);
          if (z > Rb * 1.25 && !(eye && ((g.guilS || 0) > 0 || (g.barrelK || 0) > 0.02))) { const sx = iw / 2 + (dot(d, cam.Rt) * f) / z, syy = ih / 2 - (dot(d, cam.Up) * f) / z, k = FW / iw, rp = (Rb * f) / z * k * 1.15 + 16 * uU; const x0 = Math.floor(sx * k - rp), y0 = Math.floor((ih - syy) * k - rp); gl.enable(gl.SCISSOR_TEST); gl.scissor(clamp(x0, 0, FW), clamp(y0, 0, FH), clamp(Math.ceil(rp * 2), 0, FW), clamp(Math.ceil(rp * 2), 0, FH)); }
          gl.useProgram(P_POST.p); const u = P_POST.u;
          [0, 1, 2, 3].forEach((i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, G.tex[i]); });
          gl.uniform1i(u.tC, 0); gl.uniform1i(u.tN, 1); gl.uniform1i(u.tI, 2); gl.uniform1i(u.tD, 3);
          gl.uniform1f(u.uU, uU); gl.uniform1f(u.uNear, NEAR); gl.uniform1f(u.uFar, FAR); gl.uniform1f(u.uEdgeZ, 2.4); gl.uniform1f(u.uAoZ, 1.8);
          gl.uniform3fv(u.uRim, BH_DIR); if (u.uRimV) gl.uniform3fv(u.uRimV, cam.F); gl.uniform3fv(u.uUpW, cam.Up); gl.uniform3fv(u.uL, LIGHT); gl.uniform2i(u.uSize, FW, FH);
          gl.bindVertexArray(vaoFull); gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.disable(gl.SCISSOR_TEST);
        }
      }
      // 11/22 블룸 — 보스 빛나는 곳(법선 알파 .4)만 1/4 로 모아 가로 · 세로 두 번씩 흐림
      let bloomOn = false;
      if (Bl && G && show && (bossOn || fxAny)) {
        gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, Bl.fb[0]); gl.viewport(0, 0, Bl.w, Bl.h);
        gl.useProgram(P_BLSRC.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.tex[0]); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.tex[1]);
        gl.uniform1i(P_BLSRC.u.tC, 0); gl.uniform1i(P_BLSRC.u.tN, 1); gl.uniform2i(P_BLSRC.u.uSize, FW, FH); gl.uniform1i(P_BLSRC.u.uK, 4);
        gl.bindVertexArray(vaoFull); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.useProgram(P_BLUR.p); gl.uniform1i(P_BLUR.u.tS, 0); gl.uniform2f(P_BLUR.u.uInv, 1 / Bl.w, 1 / Bl.h);
        for (const [dx, dy, from, to] of [[1, 0, 0, 1], [0, 1, 1, 0], [2, 0, 0, 1], [0, 2, 1, 0]]) { gl.bindFramebuffer(gl.FRAMEBUFFER, Bl.fb[to]); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, Bl.tex[from]); gl.uniform2f(P_BLUR.u.uDir, dx, dy); gl.drawArrays(gl.TRIANGLES, 0, 3); }
        bloomOn = true;
      }
      // 마지막 — 화면
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND);
      gl.useProgram(P_FINAL.p);
      { const u = P_FINAL.u;
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texA); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texB); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, Pf.tex);
        if (u.tA) gl.uniform1i(u.tA, 0); gl.uniform1i(u.tB, 1); gl.uniform1i(u.tP, 2);
        gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uLow, iw, ih);
        { const m = g.film && g.film.noBoss ? g.film : null; gl.uniform1f(u.uAll, m ? 1 : 0); gl.uniform1f(u.uCalm, m ? m.calm : 0); gl.uniform4fv(u.uGt, m && m.gate ? m.gate : [0, 0, 1, 0]); gl.uniform4fv(u.uLp, m && m.lamp ? m.lamp : [0, 0, 1, 0]);
          if (m && u.uGl) { const a = new Float32Array(64), fp = f * (W / iw); let n = 0;
            for (const q of m.glows || []) { if (n > 15) break; const d = q.dir || sub(q.p, cam.C), z = dot(d, cam.F); if (z < (q.dir ? 0.05 : 6)) continue; let I = q.i, s = q.dir ? q.px * H : Math.min(H * 0.9, (q.s * fp) / z);
              if (!q.dir && m.station >= 0) { const L = Math.hypot(...d), e = d.map((v) => v / L), b0 = -dot(cam.C, e), c0 = Math.hypot(...cam.C.map((v, k) => v + e[k] * b0)); if (c0 < MOON_R && b0 > 0 && b0 < L) continue; }
              if (s < 1 || I <= 0.004) continue; a.set([W / 2 + (dot(d, cam.Rt) * fp) / z, H / 2 + (dot(d, cam.Up) * fp) / z, s, q.k + Math.min(0.99, I)], n++ * 4); }
            gl.uniform4fv(u.uGl, a); } }
        gl.uniform3fv(u.uSky, eye ? hex("#0b0516") : hex("#07051a"));
        gl.uniform3fv(u.uCF, cam.F); gl.uniform3fv(u.uCR, cam.Rt); gl.uniform3fv(u.uCU, cam.Up); gl.uniform3fv(u.uB, BH_DIR);
        gl.uniform1f(u.uFd, f * (W / iw)); gl.uniform1f(u.uBhK, eye && g.stage === 4 ? 1 + 0.7 * (g.bhNear || 0) : 1);
        gl.uniform1f(u.uTime, t); gl.uniform1f(u.uEye, eye ? 1 : 0); if (u.uCP) gl.uniform3f(u.uCP, cam.C[0], cam.C[1], cam.C[2]); if (u.uAR) gl.uniform1f(u.uAR, g.arena || 2600); if (u.uAHot) gl.uniform1f(u.uAHot, g.edgeHeat || 0); if (u.uDeep) gl.uniform1f(u.uDeep, Math.min(1, Math.max(0, (g.stage || 0) / 4)));
        gl.uniform1i(u.uSS, SS); gl.uniform1i(u.uBoss, (show && (bossOn || fxAny)) || craftOn ? 1 : 0);
        if (u.tBl) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, Bl ? Bl.tex[0] : texA); gl.uniform1i(u.tBl, 3); } if (u.uBloom) gl.uniform1f(u.uBloom, bloomOn ? (g.film && g.film.noBoss ? 0.6 : 0.55) : 0);
        gl.bindVertexArray(vaoFull); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      // 보호막(2단계)
      shieldA += ((!eye && g.stage === 1 && g.shieldUp && show ? 1 : 0) - shieldA) * Math.min(1, dt * 6);
      if (shieldA > 0.02) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(P_SHIELD.p); const u = P_SHIELD.u; camU(u, cam, fx, fy);
        const wv = g.shock && g.shock.ph === "wave" ? Math.min(1, g.shock.t / 0.7) : 0;
        gl.uniform3f(u.uE, b.x, b.y, b.z); gl.uniform1f(u.uR, g.shieldR || BUBBLE_R); gl.uniform1f(u.uA, shieldA * (1 - wv * 0.75) * (g.shock && g.shock.ph === "charge" ? 1.25 : 1)); gl.uniform1f(u.uTime, t);
        gl.uniform1f(u.uIn, 0); gl.uniform1f(u.uHexN, 4.2); gl.uniform1f(u.uNear, 1); gl.uniform3f(u.uCol, wv > 0 || g.shock ? 1 : 0.5, wv > 0 || g.shock ? 0.37 : 0.91, wv > 0 || g.shock ? 0.68 : 1);
        gl.uniform4f(u.uGate, ...(g.gate ? [...g.gate.dir, 0.77] : [0, 0, 1, 0]));
        const hits = (g.shieldHits || []).filter((h) => t - h.at < 0.8).slice(-4), arr = new Float32Array(16);
        hits.forEach((h, i) => { arr.set([...h.d, Math.max(0.001, t - h.at)], i * 4); });
        gl.uniform4fv(u.uHit, arr);
        gl.bindVertexArray(vaoSph); gl.drawElements(gl.TRIANGLES, sphN, gl.UNSIGNED_SHORT, 0);
        gl.disable(gl.BLEND);
      }
      // 11/22 전장 끝은 하늘 마지막 판(FS_FINAL vortexWall)이 그림 — 예전 육각 벽(보호막 결)은 뺌
      // 레이저 · 탄 · 섬광(보스 깊이로 가림)
      // 기함 망가진 자리 — 단계 체력이 줄수록(최대 8곳) · 단계 깸 연출 중엔 전부
      if (!eye && show && g.boss && g.flagWorld) {
        const H = g.hpMax || 1, fr = g.clearFx ? 1 : Math.max(0, Math.min(1, 1 - g.hp / H)), n = Math.min(DMG_PTS.length, Math.floor(fr * 9));
        smokeT -= dt;
        // 11/21 "연기 표현도 그렇고" — 불씨(혀 모양)와 연기(동그라미)를 따로 뿜던 것 → 한 덩이가 뜨겁게 나와 식으며 연기로(boss3dFx 덩이 구름 46)
        if (smokeT <= 0 && n > 0) { smokeT = 0.07; for (let i = 0; i < n; i++) { if (Math.random() < 0.5) continue; const w = g.flagWorld(g.boss, DMG_PTS[i]); smoke.push({ p: w, v: [Math.random() * 16 - 8, 30 + Math.random() * 20, Math.random() * 16 - 8], life: 1.5, max: 1.5, r: 10 + Math.random() * 6, rot: Math.floor(Math.random() * 400) }); } }
      }
      for (const sm of smoke) { sm.life -= dt; sm.p = [0, 1, 2].map((i) => sm.p[i] + sm.v[i] * dt); }
      for (let i = smoke.length - 1; i >= 0; i--) if (smoke[i].life <= 0) smoke.splice(i, 1);
      if (smoke.length > 220) smoke.splice(0, smoke.length - 220);
      for (const pf of gunSt.puffs) { pf.life -= dt; pf.p = [0, 1, 2].map((i) => pf.p[i] + pf.v[i] * dt); }
      gunSt.puffs = gunSt.puffs.filter((pf) => pf.life > 0).slice(-60);
      FX.overlay(g, cam, fx, fy, t, G.tex[3], SS, NEAR, FAR, { muzzles: craftOn ? muzzles : null, puffs: gunSt.puffs, smoke, flames: g.film && g.film.boats ? g.film.boats.filter((q) => q.burn > 0.45).flatMap((q, i) => { const l = Math.hypot(...q.d), d = q.d.map((v) => v / l), up = q.up || [0, 1, 0], c0 = norm(cross(up, d)), u0 = cross(d, c0), cr = Math.cos(q.roll || 0), sr = Math.sin(q.roll || 0), sd = c0.map((v, k) => v * cr + u0[k] * sr), U = u0.map((v, k) => v * cr - c0[k] * sr); return [6.2, -6.2].map((y, j) => ({ p: q.p.map((v, k) => v + (-21.5 * d[k] + y * sd[k] - 2 * U[k]) * q.sc), d: d.map((v) => -v), w: 1.35 * q.sc, len: (17 + 2 * Math.sin(t * 38 + i * 2 + j)) * q.sc * q.burn, hot: false, i: i * 2 + j })); }) : flamesW });
      gl.bindVertexArray(null);
      return true;
    }
    let shieldA = 0;
    return { render, resize, get ok() { return !lost; }, get ss() { return SS; } };
  } catch (e) {
    if (typeof console !== "undefined") console.warn("boss3d", e);
    return null;
  }
}
