// 📌 보스전 3D 효과(11/19 승인 「전부 기함과 같은 3D」) — boss3d 가 부름
//   G 판(칠 · 테두리 · 그늘을 기함과 같이): 함재기 · 결정 드론 · 기뢰 · 발전 드론 · 수리 키트 · 잔해 · 촉수 · 감시자 눈 · 눈 구슬 · 신경 마디
//   위 판(마지막 화면 위 · 보스 깊이로 가림): 레이저(평평한 색 겹 + 흐르는 무늬) · 예고선(점선) · 내 탄 · 적 탄 · 미사일 꼬리 · 동그란 탄 · 나오는 자리 섬광
//   운영자 지적: "레이저 디자인 성의 없음 · 힐팩과 잡몹 디자인 전부 대충 · 과부하 색깔놀이"
import { fxMeshes } from "./bossFxModels";

const norm = (a) => { const n = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const hsh = (x) => { const s = Math.sin(x * 127.1) * 43758.5453; return s - Math.floor(s); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// 앞 방향 f 로 보는 축(열: 앞 · 왼쪽 · 위) — 모형 x 앞 · y 왼쪽 · z 위
const basis = (f, upHint = [0, 1, 0], roll = 0) => { const F = norm(f); let Lf = cross(upHint, F); if (Math.hypot(...Lf) < 1e-3) Lf = cross([1, 0, 0], F); Lf = norm(Lf); let U = cross(F, Lf); if (roll) { const c = Math.cos(roll), s = Math.sin(roll), L2 = add(mul(Lf, c), mul(U, s)), U2 = add(mul(U, c), mul(Lf, -s)); Lf = L2; U = U2; } return [F, Lf, U]; };
const spinB = (t, a, b) => { const ca = Math.cos(t * a), sa = Math.sin(t * a), cb = Math.cos(t * b), sb = Math.sin(t * b); return [[ca * cb, sa * cb, sb], [-sa, ca, 0], [-ca * sb, -sa * sb, cb]]; };
const BUL_DEFAULT = 0; // 적 탄 결 — 0 일식 탄(검은 심 · 흰 고리) · 1 플라스마 탄(흰 심)
// 터짐 뒤 남는 연기 심기 — 시간으로만 그림(심은 때 · 처음 자리 · 속도), 불덩이가 식을 무렵(30%쯤)부터 보임
function boomSmoke(g, P0, R, sd, start, max) {
  const L = (g._smk = g._smk || []), n = R >= 60 ? 3 : 2;
  for (let j = 0; j < n; j++) {
    const dir = norm([hsh(sd * 31 + j) * 2 - 1, hsh(sd * 37 + j) * 2 - 0.6, hsh(sd * 41 + j) * 2 - 1]);
    L.push({ p: add(P0, mul(dir, R * 0.3)), v: add(mul(dir, R * 0.9), [0, R * 0.2, 0]), born: start + (max || 0.6) * (0.3 + 0.12 * hsh(sd * 43 + j)), life: 1.2 + 0.5 * hsh(sd * 47 + j), r: R * (0.3 + 0.14 * hsh(sd * 53 + j)), sd: Math.floor(sd * 10 + 7 + j) });
  }
  if (L.length > 140) L.splice(0, L.length - 140);
}

// 📌 11/21 효과 한 벌 다시(운영자 "물방울 같은 그래픽 · 연기 표현 · 불꽃 디자인은 대체 뭐고 · 이게 정녕 최대일까?")
//   동그라미 · 띠를 그대로 겹치던 것(물방울 · 비눗방울 · 테이프) → 노이즈로 모양을 만들고(울퉁불퉁 · 갈라짐 · 구멍 나며 사라짐) 색 선을 두르고 가장자리를 1px 부드럽게(겹침 섞기)
//   적 탄 = 빛나는 불꽃 테(반짝이 · 그늘 띠 걷음) · 터짐 = 섬광 별 + 덩이 구름 불덩이(식으며 연기) + 끊기는 충격 고리 + 파편 줄기 · 연기 = 덩이 구름
//   엔진 = 수정 원뿔 대신 흐르는 불꽃 줄기(충격 마름모 · 혀처럼 갈라지는 끝) · 일식 광선 = 흰 심 + 쐐기 무늬 + 감기는 두 가닥, 닿은 자리 = 일식 불꽃
const NOISE = `
float h1(float n){ return fract(sin(n * 91.3458) * 47453.5453); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), u.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), u.x), u.y); }
float fbm(vec2 p){ return vn(p) * .55 + vn(p * 2.13 + 7.31) * .3 + vn(p * 4.37 + 3.17) * .15; }
`;
const VS_RIB = `#version 300 es
precision highp float;
layout(location=0) in vec3 aA; layout(location=1) in vec3 aB; layout(location=2) in vec4 aP;
uniform vec3 uC, uRt, uUp, uF; uniform vec2 uFxy, uZab;
out vec2 vUV; out float vLen; flat out float vStyle; out float vZ; flat out float vSeed; out float vWid;
void main(){
  int id = gl_VertexID; float s = (id == 1 || id == 3) ? 1. : 0., side = id < 2 ? -1. : 1.;
  vec3 P = mix(aA, aB, s), dir = normalize(aB - aA + vec3(1e-5)), toC = normalize(uC - P), perp = normalize(cross(dir, toC) + vec3(1e-6));
  float w = aP.x * mix(aP.z, 1., s);
  // 화면 굵기 상한 · 하한(가까이 오면 지나치게 굵어지지 않게) — 탄 0.007 · 예고선 0.004 · 레이저 0.05 · 일식 광선 0.05 · 엔진 불꽃 0.25 · 미사일 연기 0.02(화면 반폭 비율)
  float zc = max(dot(P - uC, uF), 1.), wmax = aP.y > 23.5 && aP.y < 24.5 ? .05 : (aP.y > 26.5 && aP.y < 27.5) || (aP.y > 70.5 && aP.y < 71.5) ? .25 : (aP.y > 71.5 && aP.y < 73.5) || (aP.y > 21.5 && aP.y < 22.5) ? .022 : aP.y > 27.5 && aP.y < 28.5 ? .012 : aP.y > 22.5 && aP.y < 23.5 ? .02 : aP.y >= 20. ? .007 : aP.y >= 10. ? .004 : .05, wmin = aP.y >= 10. && aP.y < 20. ? .0018 : .0012; // 28 = 일식 어뢰 꼬리(11/22)
  w = clamp(w, wmin * zc / uFxy.x, wmax * zc / uFxy.x); vWid = w; // 11/22 레이저 머리(<====) 길이를 굵기에 맞추려고 넘김
  vec3 W = P + perp * side * w, d = W - uC; float z = dot(d, uF);
  gl_Position = vec4(dot(d, uRt) * uFxy.x, dot(d, uUp) * uFxy.y, z * uZab.x + uZab.y, z);
  vUV = vec2(s, side); vLen = length(aB - aA); vStyle = aP.y; vZ = z; vSeed = aP.w;
}`;
const FS_DEPTH = `
uniform sampler2D tD; uniform float uNear, uFar; uniform int uSS;
float lin(float d){ return 2. * uNear * uFar / (uFar + uNear - (2. * d - 1.) * (uFar - uNear)); }
bool hidden(float z){ float sd = lin(texelFetch(tD, ivec2(gl_FragCoord.xy) * uSS, 0).r); return z > sd + 4.; }
`;
// 레이저 · 탄 색(바깥 · 가운데 · 안 · 심)
const FS_RIB = `#version 300 es
precision highp float;
in vec2 vUV; in float vLen; flat in float vStyle; in float vZ; flat in float vSeed; in float vWid;
uniform float uTime; uniform int uLaser;
${FS_DEPTH}
${NOISE}
out vec4 o;
void main(){
  float pxv = max(fwidth(vUV.y), 1e-4); // 가로 한 픽셀(가장자리 부드럽게) — discard 전에 구함
  int st = int(vStyle + .5); float v = abs(vUV.y), u = vUV.x * vLen, sv = vUV.y;
  if (hidden(vZ - (st == 27 || st == 71 ? 10. : 0.))) discard;
  if (st == 71) { // 11/22 운영자 "엔진 불꽃 = 원뿔 대신 겹친 글로우(더하기 · 투명도 그라데이션)" — vSeed 정수 = 겹(0 바깥 파랑 · 1 가운데 하늘 · 2 흰 심) + 10 = 달아오름(분홍) · 소수 = 엔진마다 흔들림
    float L = mod(floor(vSeed + .001), 10.), hotF = step(9.5, vSeed), sd = fract(vSeed) * 10., s = vUV.x, len = 1. - s;
    float fl = vn(vec2(s * 5. - uTime * 18., sd * 3. + L)), fl2 = vn(vec2(s * 11. - uTime * 31., sd * 5. + L * 2.));
    float prof = pow(max(len, 0.), L > 1.5 ? .9 : .6) * (.82 + .3 * fl), r = v / max(prof, .03);
    float a = exp(-r * r * (L > 1.5 ? 3. : L > .5 ? 2. : 1.5)) * smoothstep(0., .22, len) * pow(max(len, 0.), L > 1.5 ? 1.5 : .85) * smoothstep(0., L > 1.5 ? .04 : .14, s); // 노즐 쪽 시작도 부드럽게(넓은 겹의 네모 끝이 안 보이게)
    if (L < .5) a *= .55 + .45 * fl2;
    if (L > 1.5) a *= .7 + .55 * pow(.5 + .5 * cos(s * 30. - uTime * 5.), 4.); // 흰 심의 충격 마름모(밝고 어두움이 줄지어)
    vec3 col = L > 1.5 ? (hotF > .5 ? vec3(1., .93, .97) : vec3(.92, 1., 1.)) : L > .5 ? (hotF > .5 ? vec3(1., .45, .76) : vec3(.32, .84, 1.)) : (hotF > .5 ? vec3(.78, .16, .52) : vec3(.18, .32, 1.));
    float k = L > 1.5 ? 1.15 : L > .5 ? .85 : .62;
    o = vec4(col * clamp(a * k, 0., 1.), 0.); return; // 알파 0 = 더하기(뒤 색은 그대로 두고 빛만 얹음)
  }
  vec3 c0, c1, c2;
  if (st == 0 || st == 10) { c0 = vec3(.91, .54, .18); c1 = vec3(1., .765, .353); c2 = vec3(1., .953, .76); }
  else if (st == 1 || st == 11) { c0 = vec3(.76, .23, .5); c1 = vec3(1., .37, .68); c2 = vec3(1., .82, .91); }
  else if (st == 2) { c0 = vec3(0., .55, .75); c1 = vec3(0., .94, 1.); c2 = vec3(.78, .996, 1.); }
  else if (st == 20) { c0 = vec3(0., .6, .85); c1 = vec3(0., .94, 1.); c2 = vec3(.85, 1., 1.); }
  else if (st == 21) { c0 = vec3(1., .5, .15); c1 = vec3(1., .82, .35); c2 = vec3(1., .98, .86); }
  else if (st == 22) { c0 = vec3(.76, .23, .5); c1 = vec3(1., .37, .68); c2 = vec3(1., .86, .93); }
  else if (st == 72) { c0 = vec3(.49, .31, .75); c1 = vec3(.73, .55, 1.); c2 = vec3(.93, .88, 1.); }
  else if (st == 73) { c0 = vec3(.91, .54, .18); c1 = vec3(1., .765, .353); c2 = vec3(1., .96, .82); }
  else if (st == 23) { c0 = vec3(.45, .5, .62); c1 = vec3(.78, .82, .9); c2 = vec3(.95, .97, 1.); }
  else { c0 = vec3(.76, .23, .5); c1 = vec3(1., .76, .35); c2 = vec3(1., .96, .86); }
  if (st >= 10 && st < 20) { // 예고선 — 흐르는 점선(11/21 충전될수록 빨리 흐르고 끝 무렵 깜빡이며 이어짐 · vSeed = 충전 0~1)
    float kk = clamp(vSeed, 0., 1.);
    bool solid = kk > .78 && fract(uTime * 12.) < .5;
    if (!solid && fract(u / 36. - uTime * (1.4 + 6. * kk)) > .55) discard;
    o = vec4(v < .45 ? c2 : c1, 1.); return;
  }
  if (st == 75) { float B = clamp((1. - v) / pxv + .5, 0., 1.); o = vec4((v > .5 ? vec3(1., .34, .66) : vec3(1., .84, .93)) * B, B); return; } // 12/24 조준 길 고정
  if (st == 74) { float B = clamp((1. - v) / pxv + .5, 0., 1.); o = vec4((v > .6 ? vec3(.3, .1, .06) : vec3(1., .78, .3)) * B, B); return; } // 12/24 쓸고 가는 길 = 테 두른 금 선
  if (st == 29) { // 12/24 두 톤 · 흐르는 빛
    float A = clamp((1. - v) / pxv + .5, 0., 1.); if (A <= 0.) discard; float q = fract(u / 150. - uTime * 3.);
    vec3 k = v > .72 ? vec3(.45, .06, .3) : (q < .3 && v < .4) ? vec3(1., .93, .98) : sv > 0. ? vec3(1., .42, .76) : vec3(.82, .24, .6);
    o = vec4(k * A, A); return;
  }
  if (st == 129) { // 11/22 심연 포격 둘레 나선 가닥 — 가는 분홍 줄 · 흰 심 · 흐르며 끊김
    float A = clamp((1. - v) / pxv + .5, 0., 1.); if (A <= 0.) discard;
    o = vec4((v < .4 ? vec3(1., .93, .98) : vec3(1., .42, .76)) * A, A); return;
  }
  if (st == 25) { // 적 탄 꼬리(11/21) — 탄 색(vSeed 0 보라 · 1 분홍 · 2 금) · 꼬리로 갈수록 가늘고 끊겨 흐름
    int ci = int(vSeed + .5); vec3 t0 = ci == 1 ? vec3(.76, .23, .5) : ci == 2 ? vec3(.91, .54, .18) : vec3(.49, .31, .75), t1 = ci == 1 ? vec3(1., .37, .68) : ci == 2 ? vec3(1., .765, .353) : vec3(.73, .55, 1.);
    float h = vUV.x, A = clamp((.15 + h * .85 - v) / pxv + .5, 0., 1.); if (A <= 0.) discard; if (h < .55 && fract(u / 12. - uTime * 9.) < .35) discard;
    o = vec4((v < h * .5 ? t1 : t0) * A, A); return;
  }
  if (st == 26) { float A = clamp((.35 - v) / pxv + .5, 0., 1.) * vUV.x * .5; if (A <= 0.) discard; o = vec4(vec3(.78, .76, .95) * A, A); return; } // 움직일 때 먼지 줄 — 11/22 "움직일 때 이상한 네모": 두꺼운 납작한 막대 대신 가는 줄 · 머리 쪽만 보이고 꼬리로 갈수록 투명
  if (st == 27) { // 엔진 불꽃(11/21 — 수정 원뿔 대신): 흰 심 · 하늘 · 파랑 · 보라 · 색 선, 충격 마름모가 이어지고 끝은 혀처럼 갈라져 흐름(vSeed 10~ = 뜨거운 분홍)
    float s = vUV.x, hot = step(9.5, vSeed) * (1. - step(19.5, vSeed)), gold = step(19.5, vSeed), sd = mod(vSeed, 10.); // vSeed 20~ = 일식 어뢰 금 불꽃(11/22)
    float n = vn(vec2(s * 6. - uTime * 15., sv * 1.4 + sd * 7.)), n2 = vn(vec2(s * 13. - uTime * 27., sv * 2.6 + sd * 3.));
    float md = .5 + .5 * cos(s * 22.), prof = pow(max(1. - s, 0.), .5) * (.8 + .2 * md) * (.88 + .24 * n);
    float ins = min(prof - v, ((1. - s) * 1.5 - n2 * .62) * .5), A = clamp(ins / pxv + .5, 0., 1.);
    if (A <= 0.) discard;
    float heat = (1. - s) * 1.05 - (v / max(prof, .02)) * .75 + (n - .5) * .3 + pow(md, 6.) * (1. - s) * .45;
    vec3 k1 = hot > .5 ? vec3(1., .95, .97) : vec3(.94, 1., 1.), k2 = hot > .5 ? vec3(1., .62, .82) : vec3(.52, .93, 1.), k3 = hot > .5 ? vec3(1., .37, .68) : vec3(.16, .62, 1.), k4 = hot > .5 ? vec3(.76, .23, .5) : vec3(.42, .3, .9), kl = hot > .5 ? vec3(.36, .05, .2) : vec3(.12, .14, .46);
    if (gold > .5) { k1 = vec3(1., .98, .9); k2 = vec3(1., .86, .52); k3 = vec3(1., .66, .26); k4 = vec3(.93, .4, .2); kl = vec3(.4, .07, .2); }
    vec3 col = heat > .78 ? k1 : heat > .5 ? k2 : heat > .24 ? k3 : k4;
    col = mix(kl, col, clamp((ins - pxv * 1.3) / pxv + .5, 0., 1.));
    o = vec4(col * A, A); return;
  }
  if (st == 28) { // 일식 어뢰 꼬리(11/22) — 흰 · 크림 심 · 금 · 주황 · 자홍 테, 오래된 쪽(vSeed 0)일수록 가늘고 흐르며 끊김
    float k = clamp(vSeed, 0., 1.), w = .3 + .7 * k, d = w - v, A = clamp(d / pxv + .5, 0., 1.);
    if (A <= 0.) discard;
    if (fract(u / 18. - uTime * 7.) < .6 * (1. - k)) discard;
    vec3 col = v < w * .3 ? (k > .6 ? vec3(1., .95, .8) : vec3(1., .8, .45)) : v < w * .62 ? vec3(1., .7, .32) : vec3(.9, .4, .22);
    col = mix(vec3(.42, .07, .24), col, clamp((d - pxv * 1.3) / pxv + .5, 0., 1.));
    o = vec4(col * A, A); return;
  }
  if (st == 23) { // 미사일 연기 줄(11/21) — 울퉁불퉁한 테 · 두 톤 · 오래된 쪽부터 구멍 나며 흩어짐(vSeed 1 새것 ~ 0 오래됨)
    float age = 1. - clamp(vSeed, 0., 1.), n = vn(vec2(u * .09 + vSeed * 17., sv * 1.3)), n2 = vn(vec2(u * .05 + 3.1, sv * 2. + vSeed * 9.));
    float ins = min(.78 + .22 * n - v, (n2 - age * .85) * .6), A = clamp(ins / pxv + .5, 0., 1.);
    if (A <= 0.) discard;
    vec3 col = sv > .1 + (n - .5) * .5 ? vec3(.9, .93, 1.) : vec3(.66, .71, .86);
    col = mix(vec3(.32, .34, .52), col, clamp((ins - pxv * 1.3) / pxv + .5, 0., 1.));
    o = vec4(col * A, A); return;
  }
  if (st == 24) { // 일식 광선(11/21 "이게 정녕 최대일까?" — 검은 심 띠 · 넓은 줄무늬 걷음): 흰 심 · 흐르는 쐐기 무늬 · 금 · 주황 · 색 선 + 감기며 앞으로 달리는 두 가닥 · 맥박
    float wob = .045 * sin(u * .05 - uTime * 34.) + .03 * sin(u * .13 + uTime * 21.), bul = pow(.5 + .5 * sin(u * .022 - uTime * 24.), 5.);
    float vv = (v + wob) * (1.1 - .18 * bul), A = clamp((1. - vv) / (pxv * 1.1) + .5, 0., 1.);
    if (A <= 0.) discard;
    float sp = u * .032 - uTime * 19., strand = min(abs(sv - .68 * sin(sp)), abs(sv + .68 * sin(sp))), chev = fract(u / 54. - uTime * 7.5 - v * .55);
    vec3 col = vv < .34 ? vec3(1.) : vv < .52 ? (chev < .45 ? vec3(1., .97, .88) : vec3(1., .9, .66)) : vv < .8 ? (chev < .3 ? vec3(1., .84, .45) : vec3(1., .74, .3)) : vec3(.97, .48, .2);
    if (strand < .075 && vv > .16 && vv < .86) col = vec3(1., .98, .9);
    col = mix(col, vec3(.58, .12, .3), clamp((vv - (1. - pxv * 1.6)) / pxv + .5, 0., 1.));
    o = vec4(col * A, A); return;
  }
  if (st >= 20) { // 탄 — 머리 쪽이 밝고 꼬리로 갈수록 바깥 색
    if (st == 22 || st == 72 || st == 73) {
      float W = max(vWid, 1e-3), x = (1. - vUV.x) * vLen / W, T = min(vLen / W, 26.);
      if (T > 5.) {
        // 머리 = 앞이 뾰족하고 뒤가 갈라진 빛 촉 · 뒤로 꼬이는 두 가닥
        float hw = x < 4. ? pow(x / 4., .85) : 1. - smoothstep(4., 8.5, x) * .55, notch = (x - 6.) * .28, hd = min(hw - v, v - notch);
        if (x > 9.5) hd = -1.;
        float tl = clamp((x - 6.) / max(T - 6., 1.), 0., 1.), tw = x * .75 + uTime * 22., am = .55 * (1. - .6 * tl), th = .32 * (1. - tl * .8), sd = min(abs(sv - am * sin(tw)), abs(sv + am * sin(tw)));
        float st2 = x > 5. ? th - sd : -1., core = x > 3. ? .24 * (1. - tl) - v : -1., B = clamp(max(hd, max(st2, core)) / pxv + .5, 0., 1.);
        if (B <= 0.) discard;
        vec3 k = core > st2 ? c2 : c1;
        if (hd > -pxv * .5) { float q = v / max(hw, .05); k = q < .3 ? vec3(1.) : q < .56 ? c2 : sv > 0. ? c1 : mix(c1, c0, .75); k = mix(c0 * .25, k, clamp((hd - .1) / pxv + .5, 0., 1.)); }
        o = vec4(k * B, B); return;
      }
    }
    float h = vUV.x, A = clamp((1. - v) / pxv + .5, 0., 1.);
    if (st == 22 || st == 72 || st == 73) { float hd = clamp((1. - h) * vLen / max(vWid * 5., 1e-3), 0., 1.); A *= clamp((hd - v) / pxv + .5, 0., 1.); if (A <= 0.) discard; } // 11/22 운영자 "레이저 ===== 말고 <==== 로" — 적 레이저 머리를 뾰족하게
    vec3 col = v > .66 ? c0 : v > .3 ? c1 : (h > .55 ? vec3(1.) : c2);
    if (h < .2 && v > .5) discard;
    o = vec4(col * A, A); return;
  }
  // 레이저 결 B — 하얀 심 + 두 가닥이 꼬이며 흐름(가닥 밖은 비움)
  if (uLaser == 1) {
    float h = .62 * sin(u / 38. - uTime * 14. + vSeed * 5.), d1 = abs(sv - h), d2 = abs(sv + h);
    if (v < .16) { o = vec4(1.); return; }
    if (v < .3) { o = vec4(c2, 1.); return; }
    float dm = min(d1, d2);
    if (dm < .11) { o = vec4(c1, 1.); return; }
    if (dm < .17) { o = vec4(c0, 1.); return; }
    discard;
  }
  // 레이저 결 C — 하얀 심을 따라 마름모 빛 덩이가 연달아 흘러감
  if (uLaser == 2) {
    float ph = fract(u / 64. - uTime * 3.2 + vSeed), dia = .95 * (1. - abs(ph * 2. - 1.) * 1.15);
    if (v < .12) { o = vec4(1.); return; }
    if (v < dia * .55) { o = vec4(c2, 1.); return; }
    if (v < dia * .85) { o = vec4(c1, 1.); return; }
    if (v < dia) { o = vec4(c0, 1.); return; }
    discard;
  }
  // 레이저 결 D(11/21 운영자 "레이저나.. 공격 모션들 제발") — 짙은 잉크 테 · 바깥 · 비스듬히 흐르는 빛 가닥 · 밝은 안 · 하얀 심
  //   + 맥박(굵어짐이 빛줄기를 따라 달려 나감) · 가장자리 잔떨림. 켜짐 · 꺼짐 굵기는 boss3dFx 가 넘김
  float pulse = pow(.5 + .5 * sin(u * .045 - uTime * 22. + vSeed * 6.), 6.);
  float wob = .035 * sin(u * .11 - uTime * 41. + vSeed * 9.);
  float vv = (v + wob) * (1.12 - .14 * pulse), A = clamp((1. - vv) / (pxv * 1.12) + .5, 0., 1.);
  { float hd = clamp((1. - vUV.x) * vLen / max(vWid * 6., 1e-3), 0., 1.), hs = clamp(vUV.x * vLen / max(vWid * 7., 1e-3), 0., 1.); A *= clamp((min(hd, hs) - v) / pxv + .5, 0., 1.); } // 11/22 운영자 "레이저 나오는 부분을 뾰족하게"(그림 = 기함 다리에서 셋이 나오는 자리) — 나오는 쪽 끝을 창끝처럼 한 점에서 벌어지게(<====) · 앞 끝도 뾰족
  if (A <= 0.) discard;
  float strand = abs(fract(u / 30. - uTime * 5.5 + sv * 1.7 + vSeed) - .5);
  vec3 col = vv > .9 ? c0 * .38 : vv > .66 ? c0 : vv > .36 ? (strand < .12 ? c2 : c1) : vv > .15 ? c2 : vec3(1.);
  o = vec4(col * A, A);
}`;
// 동그란 것들(겹침 섞기 · 1px 부드러운 테) — 적 탄 · 섬광 · 터짐 덩이 구름 · 연기 · 엔진 구멍 빛 · 일식 불꽃 · 눈 구슬은 G 판 모형이라 여기 없음
const VS_ORB = `#version 300 es
precision highp float;
layout(location=0) in vec4 aC; layout(location=1) in vec2 aS;
uniform vec3 uC, uRt, uUp, uF; uniform vec2 uFxy, uZab;
out vec2 vUV; flat out float vStyle; out float vZ; flat out float vRot; flat out float vRad;
void main(){
  int id = gl_VertexID; vec2 q = vec2(id == 1 || id == 3 ? 1. : -1., id < 2 ? -1. : 1.);
  vec3 W = aC.xyz + (uRt * q.x + uUp * q.y) * aC.w, d = W - uC; float z = dot(d, uF);
  gl_Position = vec4(dot(d, uRt) * uFxy.x, dot(d, uUp) * uFxy.y, z * uZab.x + uZab.y, z);
  vUV = q; vStyle = aS.x; vZ = z; vRot = aS.y; vRad = aC.w;
}`;
const FS_ORB = `#version 300 es
precision highp float;
in vec2 vUV; flat in float vStyle; in float vZ; flat in float vRot; flat in float vRad;
uniform float uTime; uniform int uBul;
${FS_DEPTH}
${NOISE}
out vec4 o;
// 덩이 구름 — 공 다섯을 겹친 높이 지도: 제일 높은 공이 보이고(빛 = 그 공의 법선) · 공끼리 맞닿는 곳에 색 선 · ero 만큼 구멍이 번짐
//   돌려줌 x = 바깥 테까지 거리(+ 안) · y = 구멍까지 거리 · z = 빛 · w = 이음 선(0~1), flick = 불일수록 테가 혀처럼 갈라짐
vec4 cloud(vec2 p, float sd, float ero, float px, float flick) {
  float e = -9., top = -9., sec = -9., lit = 0.;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec2 c = i == 0 ? vec2(0.) : (vec2(h1(sd + fi * 3.7), h1(sd * 1.31 + fi * 5.1)) * 2. - 1.) * .4;
    float rr = i == 0 ? .52 : .3 + .17 * h1(sd * 2.17 + fi * 1.9);
    rr -= max(0., length(c) + rr - .96);
    vec2 d = p - c; float dd = dot(d, d), q = rr * rr - dd;
    e = max(e, rr - sqrt(dd));
    if (q > 0.) { float sq = sqrt(q), hz = sq + .2 * h1(sd * 4.3 + fi); if (hz > top) { sec = top; top = hz; lit = dot(vec3(d, sq) / rr, vec3(-.52, .6, .6)); } else if (hz > sec) sec = hz; }
  }
  float n1 = fbm(p * (3.1 + 2.5 * flick) + sd * 1.7);
  e += (n1 - .5) * (.1 + .16 * flick);
  float hole = (fbm(p * 2.7 + sd * 3.1 + 11.) - ero * 1.08 + (1. - length(p)) * .35 * ero) * .55;
  lit += (fbm(p * 4.6 + sd * .7) - .5) * .6;
  float seam = sec > -8. ? 1. - smoothstep(px * 1.2, px * 2.6, top - sec) : 0.;
  return vec4(e, hole, lit, seam);
}
void main(){
  float px = max(length(fwidth(vUV)) * .75, 1e-4); // 한 픽셀(UV) — discard 전에 구함
  int st = int(vStyle + .5); float r = length(vUV), a = atan(vUV.y, vUV.x) + (st == 40 ? 0. : vRot);
  // 깊이 — 터짐(42 · 43 · 44)은 보스 몸 안에서도 보이게 그대로, 연기 · 불씨 · 일식 불꽃은 크기만큼 너그럽게
  bool noDepth = st == 40 || st == 32 || st == 42 || st == 43 || st == 44 || st == 52 || st == 53 || st == 60 || st == 61 || st == 57 || st == 58 || st == 59;
  float soft = (st == 45 || st == 46 || st == 47 || st == 55) ? vRad * .9 : st == 54 ? vRad * .5 : st == 56 ? vRad * .6 : 0.;
  if (!noDepth && hidden(vZ - soft)) discard;
  if (st == 51) { float k = fract(vRot); float core = .42 + .1 * k; if (r < core) { o = vec4(.012, .006, .03, 1.); return; } if (r < core + .03) { o = vec4(1., .965, .863, 1.); return; }
    float a3 = atan(vUV.y, vUV.x), ray = .5 + .5 * sin(a3 * 14. + floor(vRot) * 1.3) * sin(a3 * 5. - uTime * 2.), R2 = core + .03 + (.25 + .3 * ray) * (1. - k * .4);
    if (r < R2) { float tt = (r - core) / (R2 - core); o = vec4(tt < .35 ? vec3(1., .82, .45) : tt < .7 ? vec3(1., .62, .24) : vec3(.95, .4, .3), 1.); if (k > .6 && fract(a3 * 2.2 + k * 3.) < (k - .6) * 1.6) discard; return; }
    discard; }
  // 충전 빛(11/21) — 52 금(레이저) · 53 분홍(레일포 · 노려보기 · 시선 쓸기): 커지는 흰 심 · 짙은 테 · 안으로 오그라드는 고리 셋 · 모여드는 빛살 여덟(vRot = 충전 0~1)
  if (st == 52 || st == 53) {
    float k = fract(vRot), cr = .2 + .32 * k, a0 = atan(vUV.y, vUV.x);
    vec3 ca = st == 52 ? vec3(1., .76, .35) : vec3(1., .37, .68), cb = st == 52 ? vec3(1., .95, .8) : vec3(1., .86, .93);
    if (r < cr * .6) { o = vec4(1.); return; }
    if (r < cr) { o = vec4(cb, 1.); return; }
    if (r < cr + .05) { o = vec4(ca * .45, 1.); return; }
    for (int i = 0; i < 3; i++) { float rr = cr + (1. - cr) * (1. - fract(uTime * (1.4 + 1.6 * k) + float(i) / 3.)); if (abs(r - rr) < .025 + .02 * k && r < .98) { o = vec4(ca, 1.); return; } }
    float a8 = abs(fract(a0 / 6.2832 * 8. + uTime * .3) - .5);
    if (a8 < .028 && r < .98 && fract(r * 1.6 + uTime * (2.2 + 3. * k)) < .45) { o = vec4(cb, 1.); return; }
    discard;
  }
  if (st == 50) { float ring = abs(r - .88); if (ring < .045) { o = vec4(.78, .98, 1., 1.); return; } float a2 = atan(vUV.y, vUV.x); if (abs(r - .64) < .022 && fract(a2 * 1.909859 + uTime * .8) < .55) { o = vec4(.5, .91, 1., 1.); return; } discard; }
  if (st == 40) {
    float k = fract(vRot), sd = floor(vRot), wob = .5 + .5 * sin(a * 7. + sd * 1.7) * sin(a * 3. - sd), R = 1. - .22 * wob;
    if (k < .08) { if (r > .62) discard; o = vec4(1.); return; }
    float ring = abs(r - (.55 + k * .9)); if (k < .45 && ring < .035) { o = vec4(k < .25 ? vec3(1., .96, .86) : vec3(1., .76, .35), 1.); return; }
    float core = mix(.85, .15, k), fire = mix(1., .55, k);
    float hole = vn(vUV * 3.2 + sd) ; if (k > .5 && hole < (k - .5) * 1.6) discard;
    if (r > R * fire) discard;
    vec3 col = r < R * core * .45 ? vec3(1.) : r < R * core * .75 ? vec3(1., .96, .86) : r < R * core ? vec3(1., .76, .35) : r < R * fire * .88 ? (k < .55 ? vec3(.91, .54, .18) : vec3(.76, .23, .5)) : vec3(.23, .12, .33);
    o = vec4(col, 1.); return;
  }
  if (st == 60 || st == 61) { // 11/22 충전 빛 새로 — 운영자 "레이저 모일 때 물방울 디자인 갖다 버리랬지": 겹 동그라미 · 흰 원판 대신 가늘고 긴 빛살 별(넷 길게 · 넷 짧게) + 작은 흰 심, 충전될수록 빛살이 길어지고 천천히 돎(vRot = 충전 0 ~ 1)
    float k = fract(vRot), an = atan(vUV.y, vUV.x) + uTime * .5 + k * 1.3, core = .04 + .045 * k;
    vec3 ca = st == 60 ? vec3(1., .74, .32) : vec3(1., .36, .67), cb = st == 60 ? vec3(1., .96, .84) : vec3(1., .88, .95);
    if (r < core) { o = vec4(1.); return; }
    if (r < core + .035) { o = vec4(cb, 1.); return; }
    float q = 1.5708, dl = abs(mod(an + q * .5, q) - q * .5) * r, ds = abs(mod(an, q) - q * .5) * r;
    float Ll = .5 + .48 * k, Ls = .24 + .22 * k, wl = (.055 + .02 * k) * max(0., 1. - r / Ll), ws = .04 * max(0., 1. - r / Ls);
    if (dl < wl + px * .5 && r < Ll) { o = vec4(r < Ll * .45 ? cb : ca, 1.); return; }
    if (ds < ws + px * .5 && r < Ls) { o = vec4(ca, 1.); return; }
    discard;
  }
  if (st == 43) { // 터짐 섬광(11/21) — 길이가 제각각인 뾰족한 별 · 흰 심 · 크림 · 금 테(0.1초 남짓)
    float k = fract(vRot), sd = floor(vRot) * .7, an = atan(vUV.y, vUV.x) + sd, sec = an / 6.28318 * 9. + 9.;
    float id = mod(floor(sec), 9.), tri = abs(fract(sec) - .5) * 2.;
    float R = mix(.55 + .45 * h1(id + sd * 13.), .22, pow(tri, .65)) * (1. - k * .5), d = R - r, A = clamp(d / px + .5, 0., 1.);
    if (A <= 0.) discard;
    vec3 col = mix(vec3(1., .95, .8), vec3(1.), clamp((R * .45 - r) / px + .5, 0., 1.));
    col = mix(vec3(1., .72, .3), col, clamp((d - px * 1.8) / px + .5, 0., 1.));
    o = vec4(col * A, A); return;
  }
  if (st == 42) { // 충격 고리(11/21) — 굵기가 고르지 않고 군데군데 끊기며 퍼짐
    float k = fract(vRot), sd = floor(vRot), an = atan(vUV.y, vUV.x); vec2 cs = vec2(cos(an), sin(an));
    float w = .036 * (1. - k) * (.55 + .9 * vn(cs * 1.7 + sd)) + .006, d = w - abs(r - .86);
    float ins = min(d, (vn(cs * 2.6 + sd * 3. + k * 1.5) - k * .85) * .25), A = clamp(ins / px + .5, 0., 1.);
    if (A <= 0.) discard;
    vec3 col = mix(vec3(1., .96, .86), vec3(1., .64, .28), smoothstep(.2, .8, k));
    o = vec4(col * A, A); return;
  }
  if (st >= 44 && st <= 47) { // 덩이 구름(11/21 "연기 표현도 그렇고") — 44 터짐 불덩이 · 45 남는 연기 · 46 망가진 자리 불씨(뜨거웠다 식어 연기) · 47 엷은 연기
    //   불 = 이음 선 없이 한 덩이 · 테가 혀처럼 갈라짐 / 연기 = 짙은 남보라 · 살짝 비침 · 바깥부터 깎이며 사라짐(구멍 테 없음)
    float k = fract(vRot), sd = floor(vRot) * .618 + 1.3;
    float ero = st == 47 ? smoothstep(.2, 1., k) : st == 45 ? smoothstep(.3, 1., k) : smoothstep(.4, 1., k);
    float h0 = st == 44 ? 1.4 - k * 2.2 : st == 46 ? 1.2 - k * 2.4 : st == 45 ? .45 - k * 2. : -1.;
    vec4 cl = cloud(vUV * 1.03, sd, ero, px, clamp(h0, 0., 1.));
    float A = clamp(min(cl.x, cl.y) / px + .5, 0., 1.);
    if (A <= 0.) discard;
    float heat = h0 + (1. - r) * .32 + cl.z * .16;
    float b1 = smoothstep(.5, .56, cl.z), b2 = smoothstep(-.1, -.04, cl.z);
    vec3 fire = mix(vec3(.95, .45, .2), mix(vec3(1., .78, .36), vec3(1., .98, .88), b1), b2);
    vec3 emb = mix(vec3(.62, .17, .34), mix(vec3(.92, .42, .22), vec3(1., .7, .32), b1), b2);
    vec3 smk = st == 47 ? mix(vec3(.53, .57, .75), mix(vec3(.74, .79, .92), vec3(.93, .95, 1.), b1), b2) : mix(vec3(.17, .13, .27), mix(vec3(.29, .24, .4), vec3(.44, .4, .58), b1), b2);
    float wF = smoothstep(.68, .74, heat), wE = smoothstep(.36, .42, heat);
    vec3 col = mix(mix(smk, emb, wE), fire, wF);
    vec3 ln = mix(mix(st == 47 ? vec3(.36, .38, .56) : vec3(.1, .07, .17), vec3(.4, .08, .2), wE), vec3(.82, .26, .18), wF);
    col = mix(col, ln, max(1. - clamp((cl.x - px * 1.4) / px + .5, 0., 1.), cl.w * .45 * (1. - wE) * (1. - b1)));
    A *= mix(.9, 1., wE);
    o = vec4(col * A, A); return;
  }
  if (st == 56) { // 11/22 수리 키트 표시 — 또렷한 민트 고리 둘(안쪽 여섯 토막 고리가 돎 · 바깥 고리가 퍼지며 가늘어짐) · 흐린 빛 없음
    float an = atan(vUV.y, vUV.x), kp = fract(uTime * .8), w = .016 + px;
    if (abs(r - .66) < w && fract(an / 6.2832 * 6. + uTime * .3) < .66) { o = vec4(.3, 1., .62, 1.); return; }
    float rp = .7 + .28 * kp; if (kp < .85 && abs(r - rp) < w * (1. - kp * .6)) { o = vec4(mix(vec3(.8, 1., .9), vec3(.3, 1., .62), kp), 1.); return; }
    discard;
  }
  if (st == 54) { // 엔진 구멍 빛 — 11/22 운영자 "부스터에 물방울 그래픽" → 잉크 테 두른 불투명 둥근 판 대신 더하기 빛(흰 심 + 하늘 · 파랑 번짐 + 짧은 빛살 여섯) · 테 없음(vRot 10~ = 뜨거운 분홍)
    bool hot = vRot >= 9.5; float fl = .5 + .5 * sin(uTime * 37. + vRot * 5.);
    vec3 kc = hot ? vec3(1., .9, .95) : vec3(.9, 1., 1.), kg = hot ? vec3(1., .4, .75) : vec3(.3, .75, 1.);
    float core = exp(-r * r * 40.), glow = exp(-r * r * 6.) * (.75 + .25 * fl), a3 = atan(vUV.y, vUV.x), ray = pow(max(0., cos(a3 * 3. + vRot)), 24.) * exp(-r * 3.) * .6;
    o = vec4(kc * core * 1.2 + kg * (glow * .8 + ray), 0.); return;
  }
  if (st == 55) { // 일식 광선이 닿은 자리(11/21) — 검은 심 · 흰 고리 · 크림 · 금 · 주황 불꽃 테(돌며 일렁임) · 색 선
    float an = atan(vUV.y, vUV.x); vec2 cs = vec2(cos(an - uTime * 1.5), sin(an - uTime * 1.5));
    float fl = fbm(cs * 2.2 + vec2(uTime * 4., 0.)), spk = pow(max(0., sin(an * 7. - uTime * 6.)), 4.);
    float Ro = .56 + .3 * fl + .14 * spk, d = Ro - r, A = clamp(d / px + .5, 0., 1.);
    if (A <= 0.) discard;
    float vo = .24 + .02 * sin(uTime * 30.);
    vec3 col = mix(vec3(.03, .01, .05), vec3(1.), clamp((r - vo) / px + .5, 0., 1.));
    col = mix(col, vec3(1., .93, .7), clamp((r - vo - .07) / px + .5, 0., 1.));
    col = mix(col, vec3(1., .72, .28), clamp((r - (.42 + .1 * fl)) / px + .5, 0., 1.));
    col = mix(col, vec3(.95, .42, .2), clamp((r - (.58 + .15 * fl)) / px + .5, 0., 1.));
    col = mix(vec3(.55, .1, .28), col, clamp((d - px * 1.5) / px + .5, 0., 1.));
    o = vec4(col * A, A); return;
  }
  if (st == 57) { // 11/22 일식 어뢰 블랙홀 — 검은 지평선 · 흰 광자 테 · 짙은 틈 · 안으로 감겨 드는 강착 팔 셋(하늘 블랙홀과 같은 단: 크림 → 금 → 살구 → 장미 → 자홍 → 보라) · 자홍 먹 선 · 안으로 오그라드는 고리
    float an = atan(vUV.y, vUV.x), lr = log(max(r, .03)), rh = .3, kc = fract(vRot); // kc = 터지기 전 조여듦(0~1)
    float Ro = mix(.86 + .08 * fbm(vec2(an * 1.6 + uTime * .8, uTime * 1.1)), rh + .12, kc * kc), dOut = Ro - r;
    float sw = an + lr * 3.4 + uTime * (6.5 + 22. * kc), s3 = fract(sw * .4775), nn = fbm(vec2(s3 * 5. + r * 3., r * 6. - uTime * 2.8)), tt = clamp((r - .35) / (Ro - .35), 0., 1.);
    float arm = (.6 - .42 * tt) - abs(s3 - .5) * 2. + (nn - .5) * .5, aw = max(fwidth(arm), 1e-4);
    float A = clamp(dOut / px + .5, 0., 1.);
    if (A <= 0.) discard;
    if (r < rh + px) { float ai = clamp((rh - r) / px + .5, 0., 1.); o = vec4(mix(vec3(1.), vec3(.012, .006, .03), ai), 1.); return; }
    if (r < rh + .034) { o = vec4(1., .98, .92, 1.); return; }
    if (r < rh + .056) { o = vec4(.1, .02, .1, 1.); return; }
    float rr2 = .37 + .55 * (1. - fract(uTime * 2.4)), ring = 1. - clamp((abs(r - rr2) - .006) / px + .5, 0., 1.);
    float Aa = clamp(arm / aw + .5, 0., 1.) * A;
    if (Aa <= .001 && ring <= .001) discard;
    float v = 1. - tt * .92 - (nn - .5) * .22;
    vec3 c = v > .86 ? vec3(1., .97, .9) : v > .72 ? vec3(1., .87, .62) : v > .58 ? vec3(1., .71, .56) : v > .45 ? vec3(.95, .5, .6) : v > .33 ? vec3(.73, .3, .62) : v > .22 ? vec3(.45, .2, .54) : vec3(.24, .12, .37);
    c = mix(vec3(.24, .04, .2), c, clamp((min(arm, dOut) - aw * 1.4) / aw + .5, 0., 1.));
    float ra = ring * .85 * (1. - Aa);
    o = vec4(c * Aa + vec3(1., .9, .7) * ra, Aa + ra); return;
  }
  if (st == 58) { // 11/22 일식 폭발 A(운영자 고름) — 반짝 플레어: 가로로 긴 가시 · 세로 가시 · 대각 가는 가시 · 흰 심 · 크림 · 금 테 · 먹 선
    float k = fract(vRot), ax = abs(vUV.x), ay = abs(vUV.y);
    float dh = (1. - ax) * .075 - ay, dv = (1. - ay / .62) * .075 - ax;
    vec2 q = vec2(vUV.x + vUV.y, vUV.x - vUV.y) * .7071;
    float sd1 = (1. - abs(q.x) / .46) * .04 - abs(q.y), sd2 = (1. - abs(q.y) / .46) * .04 - abs(q.x), core = .16 * (1. - k * .4) - r;
    float d = max(max(dh, dv), max(max(sd1, sd2), core)), A = clamp(d / px + .5, 0., 1.);
    if (A <= 0.) discard;
    vec3 col = mix(vec3(1., .76, .34), vec3(1., .96, .86), clamp((d - px * 2.2) / px + .5, 0., 1.));
    col = mix(col, vec3(1.), clamp((d - .028) / px + .5, 0., 1.));
    col = mix(vec3(.55, .12, .3), col, clamp((d - px * 1.2) / px + .5, 0., 1.));
    o = vec4(col * A, A); return;
  }
  if (st == 59) { // 11/22 일식 폭발 A — 풀려 나가는 강착 팔: 블랙홀 팔이 돌며 바깥으로 풀리고(가운데부터 비어 감) 갈라져 흩어짐 · 하늘 블랙홀과 같은 단 · 자홍 먹 선
    float k = fract(vRot), sd = floor(vRot), an = atan(vUV.y, vUV.x), lr = log(max(r, .03)), rin = .06 + .5 * k * k, Ro = .97;
    float sw = an + lr * (3.4 - 2.4 * k) - k * 4.2 + sd * 1.3, s3 = fract(sw * .4775), nn = fbm(vec2(s3 * 5. + r * 3., r * 6. + sd)), tt = clamp((r - rin) / (Ro - rin), 0., 1.);
    float arm = (.62 - .34 * tt) * (1. - k * .5) - abs(s3 - .5) * 2. + (nn - .5) * .55 - k * k * .35, aw = max(fwidth(arm), 1e-4);
    float A = clamp(arm / aw + .5, 0., 1.) * clamp((r - rin) / px + .5, 0., 1.) * clamp((Ro - r) / px + .5, 0., 1.);
    if (A <= .001) discard;
    float v = 1. - tt * .9 - k * .15 - (nn - .5) * .2;
    vec3 c = v > .86 ? vec3(1., .97, .9) : v > .72 ? vec3(1., .87, .62) : v > .58 ? vec3(1., .71, .56) : v > .45 ? vec3(.95, .5, .6) : v > .33 ? vec3(.73, .3, .62) : v > .22 ? vec3(.45, .2, .54) : vec3(.24, .12, .37);
    c = mix(vec3(.24, .04, .2), c, clamp((arm - aw * 1.5) / aw + .5, 0., 1.));
    o = vec4(c * A, A); return;
  }
  if (st == 32) { float dm = abs(vUV.x) + abs(vUV.y) * .7, d = 1. - dm, A = clamp(d / (px * 1.2) + .5, 0., 1.); if (A <= 0.) discard; o = vec4((dm < .5 ? vec3(1., .93, .7) : vec3(1., .55, .18)) * A, A); return; }
  if (st >= 10 && st <= 13) { // 불꽃 튐 — 여섯 갈래 가는 빛살 + 작은 흰 심
    float ray = pow(abs(cos(a * 3.)), 18.), R = .2 + .8 * ray, d = R - r, A = clamp(d / px + .5, 0., 1.);
    if (A <= 0.) discard;
    vec3 c = st == 10 ? vec3(0., .94, 1.) : st == 11 ? vec3(1., .37, .68) : st == 13 ? vec3(.62, .6, .78) : vec3(1., .765, .353);
    o = vec4((r < .18 ? vec3(1.) : r < R * .55 ? mix(c, vec3(1.), .5) : c) * A, A); return;
  }
  if (st <= 3) {
    // 적 탄(11/21 "물방울 같은 그래픽") — 반짝이 점 · 아래 그늘 띠(유리구슬로 보이게 하던 것) 걷음
    //   uBul 0 = 육각 결정 탄(면마다 밝기가 달라 돌 때 반짝 · 흰 심 · 네 갈래 가는 빛살) · 1 = 둥근 빛 탄(같은 결 · 둥근 몸)
    vec3 c0, c1, c2;
    if (st == 0) { c0 = vec3(.17, .07, .32); c1 = vec3(.58, .38, .95); c2 = vec3(.84, .74, 1.); }
    else if (st == 1) { c0 = vec3(.4, .05, .22); c1 = vec3(1., .3, .62); c2 = vec3(1., .8, .9); }
    else if (st == 2) { c0 = vec3(.45, .17, .04); c1 = vec3(1., .62, .2); c2 = vec3(1., .9, .62); }
    else { c0 = vec3(.02, .26, .36); c1 = vec3(0., .82, 1.); c2 = vec3(.76, 1., 1.); }
    float rot = vRot + uTime * 1.3, an = atan(vUV.y, vUV.x), fa = mod(an - rot, 1.0472), hd = r * cos(fa - .5236);
    float shape = uBul == 0 ? hd / .866 : r, spk = pow(abs(cos(2. * (an + rot * .6))), 36.);
    float dB = .74 - shape, dS = (.6 + .4 * spk) - r, A = clamp(max(dB, dS) / px + .5, 0., 1.);
    if (A <= 0.) discard;
    float pul = .03 * sin(uTime * 11. + vRot * 3.), fid = floor(mod(an - rot, 6.2832) / 1.0472), fl = cos(rot + fid * 1.0472 + .5236 - 2.2);
    vec3 col = uBul == 0 ? (fl > .5 ? mix(c1, c2, .45) : fl > -.3 ? c1 : mix(c1, c0, .3)) : c1;
    if (uBul == 0) { float spoke = min(fa, 1.0472 - fa) * r; col = mix(col, c0, .55 * (1. - clamp((spoke - px * .6) / px + .5, 0., 1.)) * step(.46, r)); }
    col = mix(c2, col, clamp((r - (.46 + pul)) / px + .5, 0., 1.));
    col = mix(vec3(1.), col, clamp((r - (.32 + pul)) / px + .5, 0., 1.));
    col = mix(c0, col, clamp((dB - px * 1.5) / px + .5, 0., 1.));
    if (dB < 0.) col = mix(c2, vec3(1.), smoothstep(.5, 1., spk));
    o = vec4(col * A, A); return;
  }
  discard;
}`;

export function makeFx(gl, { prog, mkVao, P_FLAG, PAL, LIGHT, BH, EYE, camU }) {
  const P_RIB = prog(VS_RIB, FS_RIB), P_ORB = prog(VS_ORB, FS_ORB);
  const MS = fxMeshes(), VA = Object.fromEntries(Object.entries(MS).map(([k, m]) => [k, mkVao(m)]));
  // 11/22 눈 빛 기둥(통) — 운영자 "2d로 레이저 쏘는 게 아니라 통으로": 원통(묶음 32 · 재질 5 빛남, 색은 boss3d FS 가 정면 흰 심 → 분홍 → 자홍 테 + 비틀려 흐르는 띠)
  const CYL = (() => { const N = 28, P = [], Nn = [], M = [], G = [], V = [], C = [], F = [], push = (x, y, z, nx, ny) => { P.push(x, y, z); Nn.push(nx, ny, 0); M.push(5); G.push(32); V.push(0, 0, 0); C.push(0, 0, 0.5); F.push(48000); };
    for (let i = 0; i < N; i++) { const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1); push(c0, s0, 0, c0, s0); push(c1, s1, 0, c1, s1); push(c1, s1, 1, c1, s1); push(c0, s0, 0, c0, s0); push(c1, s1, 1, c1, s1); push(c0, s0, 1, c0, s0); }
    const m = { pos: new Float32Array(P), nrm: new Float32Array(Nn), mat: new Float32Array(M), grp: new Float32Array(G), piv: new Float32Array(V), cen: new Float32Array(C), fid: new Float32Array(F), count: P.length / 3 }; return { m, vao: mkVao(m) }; })();
  const CYL2 = (() => { const N = 24, Z = [[0, 0.06], [0.02, 0.42], [0.05, 0.78], [0.1, 1], [1, 1]], P = [], Nn = [], M = [], G = [], V = [], C = [], F = [], push = (a, k) => { const c = Math.cos(a), s = Math.sin(a), [z, rr] = Z[k]; P.push(c * rr, s * rr, z); Nn.push(c, s, 0); M.push(5); G.push(32); V.push(0, 0, 0); C.push(0, 0, 0.5); F.push(48001); };
    for (let k = 0; k < Z.length - 1; k++) for (let i = 0; i < N; i++) { const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2; push(a0, k); push(a1, k); push(a1, k + 1); push(a0, k); push(a1, k + 1); push(a0, k + 1); }
    const m = { pos: new Float32Array(P), nrm: new Float32Array(Nn), mat: new Float32Array(M), grp: new Float32Array(G), piv: new Float32Array(V), cen: new Float32Array(C), fid: new Float32Array(F), count: P.length / 3 }; return { m, vao: mkVao(m) }; })();
  const PINK = (() => { const F = new Float32Array(CYL2.m.count).fill(48003), m = { ...CYL2.m, fid: F }; return { m, vao: mkVao(m) }; })(); // 12/24 조준 빔(레일포 · 노려보기 · 감시자) = 분홍 통
  const SHELL = (() => { const NA = 40, NB = 20, P = [], Nn = [], M = [], G = [], V = [], C = [], F = [], push = (i, j) => { const a = (i / NA) * Math.PI * 2, b = (j / NB) * Math.PI, x = Math.sin(b) * Math.cos(a), y = Math.cos(b), z = Math.sin(b) * Math.sin(a); P.push(x, y, z); Nn.push(x, y, z); M.push(5); G.push(32); V.push(0, 0, 0); C.push(0, 0, 0); F.push(48002); };
    for (let j = 0; j < NB; j++) for (let i = 0; i < NA; i++) { push(i, j); push(i + 1, j); push(i + 1, j + 1); push(i, j); push(i + 1, j + 1); push(i, j + 1); }
    const m = { pos: new Float32Array(P), nrm: new Float32Array(Nn), mat: new Float32Array(M), grp: new Float32Array(G), piv: new Float32Array(V), cen: new Float32Array(C), fid: new Float32Array(F), count: P.length / 3 }; return { m, vao: mkVao(m) }; })(); // 12/24 충격파 = 부풀어 오르는 공
  // 인스턴스 버퍼
  const ribVao = gl.createVertexArray(), ribBuf = gl.createBuffer();
  gl.bindVertexArray(ribVao); gl.bindBuffer(gl.ARRAY_BUFFER, ribBuf);
  [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([loc, n, off]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 40, off); gl.vertexAttribDivisor(loc, 1); });
  const orbVao = gl.createVertexArray(), orbBuf = gl.createBuffer();
  gl.bindVertexArray(orbVao); gl.bindBuffer(gl.ARRAY_BUFFER, orbBuf);
  [[0, 4, 0], [1, 2, 16]].forEach(([loc, n, off]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 24, off); gl.vertexAttribDivisor(loc, 1); });
  gl.bindVertexArray(null);
  let ribArr = new Float32Array(400 * 10), orbArr = new Float32Array(400 * 6);
  // 먼지 — 내 둘레 공 안 점들(bossFP dust 와 같은 결) · 지난 장 카메라 자리
  const DUST = Array.from({ length: 64 }, (_, i) => { const u = hsh(i * 3.1 + 1) * 2 - 1, a = hsh(i * 7.7 + 2) * Math.PI * 2, r = Math.sqrt(1 - u * u), k = 0.35 + 0.65 * hsh(i * 1.3 + 5); return [Math.cos(a) * r * k, u * k, Math.sin(a) * r * k]; });
  let dustLast = null;

  // ── G 판 — 모형들 ──
  // 11/22 잡몹 빌드업 다시(운영자 "빌드업 그래픽 제발") — 과녁 같은 빛 원반 대신: 0 ~ 30% 사방에서 빛줄기가 빨려 듦(충전 빛) → 30 ~ 90% 몸이 축을 따라 빛나는 조각부터 한 장씩 맞춰짐(FS uWarp) → 90 ~ 100% 온몸 번쩍 → 움직임
  const WARP_AX = { fighter: [-1, 0, 0], drone: [0, 0, 1], tseg: [1, 0, 0], eye: [0, -1, 0] };
  const bnd = (m, ax) => { let lo = 1e9, hi = -1e9; for (let i = 0; i < m.pos.length; i += 3) { const v = m.pos[i] * ax[0] + m.pos[i + 1] * ax[1] + m.pos[i + 2] * ax[2]; if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, Math.max(1e-3, hi - lo)]; };
  const WARP_B = { fighter: bnd(MS.fighter, WARP_AX.fighter), drone: bnd(MS.drone, WARP_AX.drone), tseg: bnd(MS.tseg, WARP_AX.tseg), eye: [-0.75, 1.5] };
  const warpK = (e) => (e.warp > 0 ? 1 - e.warp / (e.warpMax || 1) : 1), warpU = (k) => (k >= 1 ? 0 : k < 0.9 ? 1 + Math.max(0, (k - 0.3) / 0.6) : 2 + ((k - 0.9) / 0.1) * 0.08);
  function gbuffer(g, cam, fx, fy, t) {
    let any = false;
    const flagSet = (u) => { gl.uniform4f(u.uGunA, 0, 0, 1, 0); gl.uniform4f(u.uTurKick, 0, 0, 0, 0); gl.uniform1f(u.uRing, 0); gl.uniform4f(u.uTur, 0, 0, 0, 0); gl.uniform4f(u.uTurDead, 0, 0, 0, 0); gl.uniform1f(u.uFlame, 1); gl.uniform1f(u.uSplit, 0); gl.uniform1f(u.uHot, 0); gl.uniform1f(u.uCore, 1); gl.uniform1f(u.uPort, 0); gl.uniform1f(u.uFlash, 0); gl.uniform1f(u.uStun, 0); gl.uniform1f(u.uBurn, 0); gl.uniform1f(u.uCraft, 0); gl.uniform1f(u.uFire, 0); gl.uniform4f(u.uCell, 0, 0, 0, 0); gl.uniform1f(u.uNav, 1); };
    gl.useProgram(P_FLAG.p); const u = P_FLAG.u; camU(u, cam, fx, fy); gl.uniform3fv(u.uL, LIGHT); if (BH) gl.uniform3fv(u.uK, BH); gl.uniform3fv(u.uPal, PAL); gl.uniform1f(u.uTime, t); flagSet(u);
    const draw = (vao, n, pos, B3, sc = 1) => { gl.uniformMatrix3fv(u.uM, false, [...B3[0], ...B3[1], ...B3[2]].map((v) => v * sc)); gl.uniform3f(u.uB, pos[0], pos[1], pos[2]); gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, n); any = true; };
    const P = g.p ? g.p.pos : cam.C;
    for (const e of g.eb || []) {
      if (e.life <= 0) continue;
      const pos = [e.x, e.y, e.z];
      if (dot(sub(pos, cam.C), cam.F) < 10) continue;
      const wk = warpK(e), ws = 1; if (wk < 0.3) continue;
      const setWarp = (kind, x = warpU(wk)) => { if (!u.uWarp) return; const ax = WARP_AX[kind], B = WARP_B[kind]; gl.uniform4f(u.uWarp, x, B[0], B[1], e.kind === "tentacle" || e.kind === "watcher" ? 1 : 0); gl.uniform3f(u.uWarpAx, ax[0], ax[1], ax[2]); };
      if (u.uWarp) gl.uniform4f(u.uWarp, 0, 0, 0, 0);
      if (e.kind === "fighter") { setWarp("fighter"); const v = Math.hypot(e.vx, e.vy, e.vz) > 1 ? [e.vx, e.vy, e.vz] : sub(P, pos); draw(VA.fighter, MS.fighter.count, pos, basis(v, [0, 1, 0], Math.sin(t * 2 + e.id) * 0.5), ws); }
      else if (e.kind === "drone") { setWarp("drone"); draw(VA.drone, MS.drone.count, pos, spinB(t + e.id, 1.6, 0.4), ws); }
      else if (e.kind === "mine") draw(VA.mine, MS.mine.count, pos, spinB(t + e.id, 0.9, 0.7), e.arm && Math.floor(t * 16) % 2 ? 1.15 : 1);
      else if (e.kind === "chunk") draw(VA.chunk, MS.chunk.count, pos, spinB(e.spin, 1, 0.6), 1.1);
      else if (e.kind === "slab") draw(VA.chunk, MS.chunk.count, pos, spinB(e.spin + e.id, 1, 0.6), (e.r / 24) * 1.1);
      else if (e.kind === "tentacle") {
        // 촉수 — 박힌 자리에서 나를 향해 굽이치는 여섯 마디(끝으로 갈수록 가늘게)
        const dir = norm(sub(P, pos)), [F, Lf, U] = basis(dir); let at = pos, pd = F;
        gl.uniform1f(u.uHot, 0.6);
        for (let k = 0; k < 7; k++) { const len = (26 - k * 2.2) * ws, rad = (14 - k * 1.7) * ws, wv = Math.sin(t * 3.2 - k * 0.8 + e.id) * 0.38, wv2 = Math.cos(t * 2.4 - k * 0.6 + e.id) * 0.3; const d = norm(add(add(mul(F, 1), mul(Lf, wv)), mul(U, wv2))); const B3 = basis(d), sx = wk >= 1 ? 0 : wk >= 0.9 ? warpU(wk) : (() => { const loc = Math.max(0, Math.min(1, (((wk - 0.3) / 0.6) * 8.2 - k) / 1.4)); return loc <= 0 ? -1 : 1 + loc; })(); if (sx >= 0) { setWarp("tseg", sx); draw(VA.tseg, MS.tseg.count, at, [mul(B3[0], len), mul(B3[1], rad), mul(B3[2], rad)], 1); } at = add(at, mul(d, len * 0.92)); pd = d; }
        void pd; gl.uniform1f(u.uHot, 0);
      }
    }
    if (u.uWarp) gl.uniform4f(u.uWarp, 0, 0, 0, 0);
    { const beam3 = (O, dir, L, r) => { const [F, Lf, U] = basis(dir); draw(CYL.vao, CYL.m.count, O, [mul(Lf, r), mul(U, r), mul(F, L)], 1); }, b = g.boss || {};
      const pink = (O, dir, L, rr, env) => { if (env < 0.02) return; const q = rr * (0.25 + 0.75 * env), [F, Lf, U] = basis(dir); draw(PINK.vao, PINK.m.count, O, [mul(Lf, q), mul(U, q), mul(F, L)], 1); };
      if (b.rail && b.rail.t > 0 && b.rail.t < 0.5 && b.rail.nose && b.rail.dir) pink(b.rail.nose, b.rail.dir, b.rail.len || 2800, 24, Math.min(clamp01((0.5 - b.rail.t) / 0.06), clamp01(b.rail.t / 0.14)));
      if (g.bossKind === "eye" && b.gaze && b.gaze.t > 0 && b.gaze.t <= 0.6) { const gd = b.gaze.dir || [0, 0, 1]; pink(add([b.x, b.y, b.z], mul(gd, 112)), gd, 2500, 26, Math.min(clamp01((0.6 - b.gaze.t) / 0.07), clamp01(b.gaze.t / 0.16))); }
      for (const e of g.eb || []) if (e.kind === "watcher" && e.life > 0 && e.aim && e.shotT > 0) pink([e.x, e.y, e.z], e.aim, 2600, 24, clamp01(e.shotT / 0.08));
      const ball = (c, R) => { if (R > 1) draw(SHELL.vao, SHELL.m.count, c, [[R, 0, 0], [0, R, 0], [0, 0, R]], 1); };
      if (b.rwave && b.rwave.t >= 0) ball(b.rwave.c, b.rwave.R);
      if (b.suck && b.suck.ph === "spit" && b.suck.R > 0) ball([b.x, b.y, b.z], b.suck.R);
      if (b.abyss && b.abyss.on && b.abyss.O && b.abyss.L > 1) beam3(b.abyss.O, b.abyss.dir, b.abyss.L, 95 * (0.94 + 0.06 * Math.sin(t * 31)));
      for (const bm of g.beams || []) { if (bm.sweep || bm.warn || !bm.oPos || !bm.dir) continue; const bt = bm.t ?? 9, wt = bm.warnT ?? 0, swT = bm.swT ?? 99, env = Math.min(clamp01((bt - wt) / 0.07), clamp01((wt + swT - bt) / 0.16)), ex = clamp01((bt - wt) / 0.38), L = 2600 * (0.04 + 0.96 * (1 - (1 - ex) * (1 - ex))); if (env > 0.02) { const rr = 36 * (0.25 + 0.75 * env), [F, Lf, U] = basis(bm.dir); draw(CYL2.vao, CYL2.m.count, bm.oPos, [mul(Lf, rr), mul(U, rr), mul(F, L)], 1); } } // 12/24 회전 레이저도 통(반지름 36 = 맞는 크기)
      for (const bm of g.beams || []) { if (!bm.sweep || bm.warn || !bm.oPos || !bm.dir) continue; const bt = bm.t ?? 9, wt = bm.warnT ?? 0, swT = bm.swT ?? 99, on = clamp01((bt - wt) / 0.07), off = clamp01((wt + swT - bt) / 0.16), env = Math.min(on, off), ex = clamp01((bt - wt) / 0.38), L = 2600 * (0.04 + 0.96 * (1 - (1 - ex) * (1 - ex))); if (env > 0.02) beam3(bm.oPos, bm.dir, L, 46 * (0.3 + 0.7 * env)); } } // 11/22 눈 빛 기둥 = 원통
    for (const m of g.pm || []) { const P = [m.x, m.y, m.z], vv = m.v && Math.hypot(...m.v) > 1 ? m.v : m.trail && m.trail.length ? sub(P, m.trail[m.trail.length - 1]) : [0, 0, 1]; if (dot(sub(P, cam.C), cam.F) > 8) draw(VA.mis, MS.mis.count, P, basis(vv, [0, 1, 0], t * 5 + (m.id || 0)), 1.7); } // 11/22 Q 미사일 3D 모형
    for (const gn of g.gens || []) if (gn.hp > 0 && gn.pos) { const a = t * 1.1 + gn.a; draw(VA.gen, MS.gen.count, gn.pos, [[0, 1, 0], [Math.cos(a), 0, Math.sin(a)], [Math.sin(a), 0, -Math.cos(a)]], 1); } // 11/22 발생기 등대 — 세워서 긴 축으로 돎
    // 11/22 일식 어뢰(날아가는 동안) — 흑요석 몸 · 금 띠 · 꼬리 날개(꺾을 때 기울어짐)
    { const T = g.torp; if (T && T.ph === "fly" && T.pos && T.F && dot(sub(T.pos, cam.C), cam.F) > 4) draw(VA.torp, MS.torp.count, T.pos, basis(T.F, [0, 1, 0], T.roll || 0), 1); }
    // 12/30 엔딩 — 선발대의 작은 배(함재기 모형). 불이 꺼져 있으면 어둡게(uWake)
    for (const q of (g.film && g.film.boats) || []) { if (dot(sub(q.p, cam.C), cam.F) < 10) continue; if (u.uWake) gl.uniform2f(u.uWake, q.on ? 999 : -999, 1); draw(VA.fighter, MS.fighter.count, q.p, basis(q.d, q.up || [0, 1, 0], q.roll || 0), q.sc); }
    if (u.uWake) gl.uniform2f(u.uWake, 0, 0);
    // 11/21 배경 잔해(bossFP g.bgWrecks) — 낮은 해상도 도트(움직일 때 2~3px씩 튐 · 운영자 "배경이 깨지는 듯이") 대신 잔해 모형 · 천천히 돎
    for (const w of g.bgWrecks || []) { if (dot(sub(w.p, cam.C), cam.F) < 80) continue; draw(VA.chunk, MS.chunk.count, w.p, spinB(t * 0.07 + w.s * 1.9, 0.8, 0.35), 2.2 + (w.s % 3) * 0.7); }
    // 11/22 수리 키트 새 모형 — 보스 조명(어둡게 · 하늘 비친 금속) 대신 보통 조명으로 하얗게, 민트 십자(uNav 1) · 십자 면이 나를 보며 좌우로 천천히 돎
    if (g.kits && g.kits.length) { gl.uniform1f(u.uNav, 1); // 11/22 "지금도 플라스틱" — 보스 조명(E 금속: 몸 은 · 마개 검은 쇠 · 고리 금)으로 그림, 민트 십자는 빛남
      for (const k of g.kits) { if (k.life < 3 && Math.floor(t * 8) % 2) continue; if (k.ph == null) k.ph = Math.random() * 6.283; const dk = k.lt != null ? Math.min(0.1, Math.max(0, t - k.lt)) : 0; k.lt = t; const kp = [k.x, k.y + Math.sin(t * 2.2 + k.ph) * 4, k.z], want = norm(sub(P, kp)); k.fd = k.fd ? norm(add(k.fd, mul(sub(want, k.fd), Math.min(1, dk * 2.5)))) : want; const yw = Math.sin(t * 1.1 + k.ph) * 0.55, cy = Math.cos(yw), sy = Math.sin(yw), to = k.fd, f = norm([to[0] * cy - to[2] * sy, to[1], to[0] * sy + to[2] * cy]); draw(VA.kit, MS.kit.count, kp, basis(f, [0, 1, 0], Math.sin(t * 0.8 + k.ph * 1.7) * 0.1), 1.1); } // 11/22 운영자 "얘가 겁나 날뛰냐" — 흔들림 위상에 끌려오며 바뀌는 k.x 를 넣어 초당 수십 번 흔들렸음 → 키트마다 고정 위상(k.ph) · 나를 보는 방향은 천천히 따라옴(k.fd)
      gl.uniform1f(u.uNav, 0); }
    // 눈 모양 잡몹 — 감시자 눈(겨눌 땐 그쪽을 봄) · 눈 구슬(나를 봄) · 신경 마디(뒤통수 = 붉은 덩이가 나를 향함)
    const eyes = (g.eb || []).filter((e) => e.life > 0 && (e.kind === "watcher" || e.kind === "eyeorb" || e.kind === "node") && dot(sub([e.x, e.y, e.z], cam.C), cam.F) > 10);
    if (eyes.length && EYE) {
      // 11/20 — 큰 눈과 같은 아몬드 결정 눈(감시자 = 겨눌 때 붉음 · 눈 구슬 = 작게 · 신경 마디 = 감긴 눈 + 분홍 금)
      gl.uniform1f(u.uNav, 0); gl.uniform1f(u.uCore, 0); if (u.uMini) gl.uniform1f(u.uMini, 1); if (u.uGate) gl.uniform1f(u.uGate, 0);
      for (const e of eyes) {
        const pos = [e.x, e.y, e.z], toP = norm(sub(P, pos)), node = e.kind === "node", fw = e.kind === "watcher" && e.aim ? e.aim : toP;
        let rt = cross([0, 1, 0], fw); if (Math.hypot(...rt) < 1e-3) rt = [1, 0, 0]; rt = norm(rt); const up = cross(fw, rt);
        const wk2 = warpK(e); if (wk2 < 0.3) continue; const R = node ? 26 * (1 + 0.1 * Math.sin(t * 9)) : e.kind === "watcher" ? 30 : 16; if (u.uWarp) { if (wk2 < 1) { gl.uniform4f(u.uWarp, warpU(wk2), WARP_B.eye[0], WARP_B.eye[1], 1); gl.uniform3f(u.uWarpAx, 0, -1, 0); } else gl.uniform4f(u.uWarp, 0, 0, 0, 0); }
        gl.uniform1f(u.uLid, node ? 0 : 1); gl.uniform1f(u.uGaze, (e.kind === "watcher" && e.aim) || (e.kind === "eyeorb" && e.t > 2.2) ? 1 : 0.3); gl.uniform1f(u.uIris, 0); gl.uniform1f(u.uTear, node ? 1 : 0);
        draw(EYE.vao, EYE.count, pos, [rt, up, fw], R);
      }
      gl.uniform1f(u.uLid, 0); gl.uniform1f(u.uGaze, 0); gl.uniform1f(u.uTear, 0); if (u.uMini) gl.uniform1f(u.uMini, 0); if (u.uWarp) gl.uniform4f(u.uWarp, 0, 0, 0, 0);
    }
    return any;
  }

  // ── 위 판 — 레이저 · 탄 · 섬광 ──
  function overlay(g, cam, fx, fy, t, depthTex, SS, near, far, extra) {
    const rib = [], orb = [];
    const near2 = 9;
    const seg = (A, B, w, style, taper = 1, seed = 0) => { let a = A, b = B; const za = dot(sub(a, cam.C), cam.F), zb = dot(sub(b, cam.C), cam.F); if (za < near2 && zb < near2) return; if (za < near2) a = add(a, mul(sub(b, a), (near2 - za) / (zb - za))); if (zb < near2) b = add(a, mul(sub(b, a), (near2 - za) / (zb - za))); rib.push(a[0], a[1], a[2], b[0], b[1], b[2], w, style, taper, seed); };
    const dotP = (P, r, style, rot = 0) => { if (dot(sub(P, cam.C), cam.F) < near2) return; orb.push(P[0], P[1], P[2], r, style, rot); };
    // 11/22 충전 빛(물방울 대신) — 빛살 별(60 금 · 61 분홍) + 사방에서 빨려 드는 뾰족 빛줄기 여섯(73 금 · 22 분홍, 머리가 가운데로)
    const chargeFx = (A, k, R, pink, sd = 0) => {
      dotP(A, R * (0.5 + 0.5 * k), pink ? 61 : 60, Math.min(0.999, k));
      for (let i = 0; i < 6; i++) {
        const h1 = Math.sin((i + 1) * 12.9898 + sd * 78.233) * 43758.5453, h2 = Math.sin((i + 1) * 39.346 + sd * 11.135) * 24634.6345, u1 = h1 - Math.floor(h1), u2 = h2 - Math.floor(h2);
        const th = u1 * Math.PI * 2, z = u2 * 1.6 - 0.8, rr = Math.sqrt(1 - z * z), d = add(add(mul(cam.Rt, rr * Math.cos(th)), mul(cam.Up, rr * Math.sin(th))), mul(cam.F, z * 0.4));
        const ph = (t * (1.1 + 1.5 * k) + i / 6) % 1, r0 = R * (0.35 + 2.4 * (1 - ph)), r1 = r0 + R * (0.45 + 0.5 * k);
        seg(add(A, mul(d, r1)), add(A, mul(d, r0)), 1.3 + 1.7 * k, pink ? 22 : 73, 1);
      }
    };
    const plane = (C0, a, rr) => add(C0, add(mul(cam.Rt, Math.cos(a) * rr), mul(cam.Up, Math.sin(a) * rr))); // 화면과 나란한 판 위 한 점
    const b = g.boss;
    const lane = (A, dir, R, L, k, lk) => { const [F, Lf, U] = basis(dir); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, o = add(A, add(mul(Lf, Math.cos(a) * R), mul(U, Math.sin(a) * R))); seg(o, add(o, mul(F, L)), lk ? 3.4 : 1.4 + 1.2 * k, lk ? 75 : 11, 1, k); } };
    // 보스 레이저 — 회전 레이저(금) · 시선 쓸기(분홍) · 빛 기둥(금) + 나오는 자리 섬광
    // 📌 11/21 레이저 연출 다시(운영자 "레이저나.. 공격 모션들 제발") — 충전(예고선이 점점 빨리 흐르고 굵어짐 · 끝 무렵 깜빡이며 이어짐 + 나오는 자리에 빛이 모여듦)
    //   → 발사(빛줄기가 0.1초에 뻗어 나감 · 켜지는 순간 포구 섬광 크게 · 굵기가 맥박치며 달림) → 꺼짐(0.16초에 가늘어지며 사라짐)
    // 12/24 쓸고 가는 길 — 맞는 폭(위아래 36)만큼 두 줄 레일 + 쓸고 가는 쪽으로 달리는 갈매기. 부채 하나에 한 번(가운데 빛줄기 off 0)
    for (const bm of g.beams || []) {
      if (bm.sweep || bm.off || !bm.n0 || !bm.oPos || !bm.warn) continue;
      const A = bm.oPos, D = Math.max(220, Math.hypot(...sub(cam.C, A)) * 0.7), bt = bm.t ?? 0, wt = bm.warnT, k = clamp01(bt / wt), sw = clamp01((bt - wt) / bm.swT), sg = Math.sign(bm.a1 - bm.a0), at = (a, o, q = 1) => add(A, add(mul(add(mul(bm.n0, Math.cos(a)), mul(bm.ax, Math.sin(a))), D * q), mul(bm.side, o * 0.7)));
      const from = bm.warn ? bm.a0 - 0.55 * sg : bm.a0 + (bm.a1 - bm.a0) * sw - 0.55 * sg, to = bm.a1 + 0.55 * sg; if ((to - from) * sg < 0.05) continue;
      const n = 26; for (const o of [-36, 36]) { let pv = null; for (let i = 0; i <= n; i++) { const q = at(from + ((to - from) * i) / n, o); if (pv) seg(pv, q, bm.warn ? 2.2 + 1.4 * k : 2, 74, 1); pv = q; } }
      const gap = 0.2, ph = (t * (bm.warn ? 1.2 + 1.6 * k : 1.6)) % 1; for (let i = 0; i < 16; i++) { const a = from + sg * (i + ph) * gap; if ((to - a) * sg < 0.06) break; for (const o of [-20, 20]) seg(at(a - sg * 0.045, o), at(a, 0), bm.warn ? 4 : 2.6, 74, 1); }
    }
    for (const bm of g.beams || []) {
      const A = bm.oPos || [b.x, b.y, b.z], dir = bm.dir || [0, 0, 1], st = bm.sweep ? 1 : 0, bt = bm.t ?? 9, wt = bm.warnT ?? 0, swT = bm.swT ?? 99;
      if (bm.warn) {
        const k = clamp01(bt / Math.max(0.01, wt));
        seg(A, add(A, mul(dir, 2600)), 1.6 + 2.8 * k * k, 10 + st, 1, k);
        chargeFx(A, k, 44, st === 1, 1 + (bm.off || 0) * 3);
        continue;
      }
      const on = clamp01((bt - wt) / 0.07), off = clamp01((wt + swT - bt) / 0.16), env = Math.min(on, off), ex = clamp01((bt - wt) / 0.38), L = 2600 * (0.04 + 0.96 * (1 - (1 - ex) * (1 - ex))); void L; // 11/22 운영자 "레이저 나올 때 <=== 로 안 나온다니까" — 0.1초에 다 뻗어 뾰족한 머리가 화면 밖에만 있었음 → 0.38초에 걸쳐 머리가 앞장섬
      dotP(A, ((bm.sweep ? 80 : 58) * (0.88 + 0.12 * Math.sin(t * 40)) * (0.55 + 0.45 * env) + (1 - on) * 40), st ? 61 : 60, 0.999); // 11/22 나오는 자리 = 둥근 원판 대신 가는 빛살 별
    }
    // 📌 11/22 눈 새 패턴 겉 빛
    { const bb = g.boss || {}, A = bb.abyss, Sk = bb.suck, E0 = [bb.x || 0, bb.y || 0, bb.z || 0], fwE = norm(bb.face || [0, 0, 1]), Pu = add(E0, mul(fwE, 112));
      if (A && A.O && !A.on) { const k = clamp01(A.t / 1.4); chargeFx(A.O, k, 70 + 70 * k, true, 7); seg(A.O, add(A.O, mul(A.dir, 2600)), 1.6 + 3.4 * k * k, 11, 1, k); lane(A.O, A.dir, 103, 2200, k, A.t > 0.9); }
      const inA = A && A.on && A.O && (() => { const q = sub(cam.C, A.O), h = dot(q, A.dir); return h > 0 && Math.hypot(...sub(q, mul(A.dir, h))) < 100; })(); // 빛기둥 안에서는 큰 고리 · 나선을 안 그림(화면이 통째로 분홍이 됨)
      if (A && A.on && A.O && !inA) { dotP(A.O, 150 * (0.9 + 0.1 * Math.sin(t * 40)), 61, 0.999); const [F, Lf, U] = basis(A.dir), Lh = Math.min(A.L || 0, 2600); const Lx = Math.min(Lh, 1100); for (let k = 0; k < 2; k++) { let prev = null; for (let sI = 0; sI <= 64; sI++) { const sd = (Lx * sI) / 64, th = (sd / 330) * Math.PI * 2 - t * 8 + k * Math.PI, R = 122 + 8 * Math.sin(sd * 0.012 + t * 6), Q = add(add(A.O, mul(F, sd)), add(mul(Lf, Math.cos(th) * R), mul(U, Math.sin(th) * R))); if (prev) seg(prev, Q, 3.6 * (1 - (0.6 * sd) / 1100), 29, 1, k * 0.5); prev = Q; } } for (let j = 0; j < 3; j++) { const ph = (t * 1.6 + j / 3) % 1; dotP(add(A.O, mul(A.dir, 60 + ph * 520)), 130 + 60 * ph, 42, 40 + j + Math.min(0.999, ph)); } } // 11/22 둘레 나선 가닥 셋 · 앞으로 밀려 나가는 충격 고리
      if (Sk && Sk.ph === "pull") { const k = clamp01(Sk.t / 3); dotP(Pu, 130 + 70 * k, 57, Math.min(0.999, k * 0.6));
        for (let i = 0; i < 26; i++) { const a = i * 2.39996 + t * 0.6, ph = (t * (0.8 + 0.6 * k) + i / 26) % 1, r0 = 170 + 820 * (1 - ph), d = add(mul(cam.Rt, Math.cos(a + (1 - ph) * 1.2)), mul(cam.Up, Math.sin(a + (1 - ph) * 1.2))), d2 = add(mul(cam.Rt, Math.cos(a + (1 - ph) * 1.2 + 0.25)), mul(cam.Up, Math.sin(a + (1 - ph) * 1.2 + 0.25))); seg(add(Pu, mul(d2, r0 + 200)), add(Pu, mul(d, r0)), 3 + 3 * k, i % 3 ? 22 : 73, 1); } }
      const arc3 = (c, X1, Y1, R, a0, a1, n, w, st, sd) => { let pv = null; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n, q = add(c, add(mul(X1, Math.cos(a) * R), mul(Y1, Math.sin(a) * R))); if (pv) seg(pv, q, w, st, 1, sd); pv = q; } };
      if (Sk && Sk.ph === "pull") arc3(E0, cam.Rt, cam.Up, 300, 0, Math.PI * 2, 40, 3, 11, 0.5); // 12/23 이 선 안으로 들어가면 맞음
      const Gl = bb.guil; if (Gl && Gl.Aw && Gl.t < 1.25) { const k = clamp01(Gl.t / 1.25); arc3(E0, Gl.dW, Gl.Aw, Gl.R, -0.45, 0.45, 16, Gl.lk ? 6 : 1.8 + 2.4 * k, 11, Gl.lk ? 1 : k); } // 고리가 지나갈 자리(고정되면 굵어짐)
    }
    // 레일포 — 충전(포구에 빛이 모여듦 + 내 쪽 겨눔 줄이 점점 빨리 · 굵게, 11/21) → 쏘는 동안 분홍 굵은 줄 + 포구 섬광
    if (b.rail && b.rail.t > 0.5 && b.rail.chargeAt) { const kc = clamp01(1 - (b.rail.t - 0.5) / 1.4); chargeFx(b.rail.chargeAt, kc, 56, true, 2); if (b.rail.target) seg(b.rail.chargeAt, b.rail.target, 1.2 + 2.6 * kc * kc, 11, 1, kc); if (b.rail.target) { const rd = sub(b.rail.target, b.rail.chargeAt); lane(b.rail.chargeAt, norm(rd), 30, Math.hypot(...rd) + 500, kc, b.rail.t < 0.9); } }
    if (b.rail && b.rail.t < 0.5 && b.rail.nose && b.rail.dir) { const on = clamp01((0.5 - b.rail.t) / 0.06), off = clamp01(b.rail.t / 0.14), env = Math.min(on, off); dotP(b.rail.nose, 64 * (0.6 + 0.4 * env) + (1 - on) * 40, 61, 0.999); }
    // 들이받기 예고(11/21) — 기함 앞으로 분홍 예고선(점점 빨리 · 굵게, 0.35초 전부터 깜빡이며 이어짐)
    if (g.bossKind !== "eye" && b.ram && b.ram.ph === "warn" && b.ram.dir) { const k = clamp01(1 - b.ram.t), A0 = [b.x, b.y, b.z]; seg(A0, add(A0, mul(b.ram.dir, 2200)), 1.8 + 3 * k * k, 11, 1, k);
      const W = b.ram.w || 110, lk = !!b.ram.lk, [F, Lf, U] = basis(b.ram.dir); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, o = add(A0, add(mul(Lf, Math.cos(a) * W), mul(U, Math.sin(a) * W))); seg(o, add(o, mul(F, 748 + W)), lk ? 4.5 : 2, 11, 1, lk ? 1 : k); }
      for (let j = 1; j <= 3; j++) { let pv = null; const c = add(A0, mul(F, (748 * j) / 3)); for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI * 2, q = add(c, add(mul(Lf, Math.cos(a) * W), mul(U, Math.sin(a) * W))); if (pv) seg(pv, q, lk ? 3.6 : 1.6, 11, 1, lk ? 1 : k); pv = q; } } } // 12/23 들이받는 길 = 실제로 맞는 굵기
    if (b.rwave) { const w = b.rwave; if (w.t < 0) { if (Math.hypot(...sub(w.c, cam.C)) > 220) chargeFx(w.c, clamp01(1 + w.t / 0.7), 60, true, 9); } }
    // 노려보기(11/21) — 충전(눈동자 앞에 빛이 모여듦 + 겨눔 줄) → 빛줄기(0.07초 켜짐 · 0.16초 꺼짐)
    if (g.bossKind === "eye" && b.gaze) {
      const gt = b.gaze.t, E = [b.x, b.y, b.z], gd = b.gaze.dir || [0, 0, 1];
      if (gt > 0.6) { const kc = clamp01((2 - gt) / 1.4), O = add(E, mul(gd, 120)); chargeFx(O, kc, 74, true, 3); seg(O, add(E, mul(gd, 2600)), 1.4 + 2.8 * kc * kc, 11, 1, kc); lane(O, gd, 34, 2000, kc, gt < 1.0); }
      else dotP(add(E, mul(gd, 116)), 90 * clamp01(gt / 0.16), 61, 0.999); // 11/22 눈동자에서 나감 · 둥근 빛 덩이 뺌
    }
    // 감시자 눈 — 예고선(분홍 점선) · 쏠 때 짧은 줄
    for (const e of g.eb || []) if (e.kind === "watcher" && e.life > 0 && e.aim) { const o = [e.x, e.y, e.z]; if (e.shotT > 0) dotP(o, 60, 61, 0.999); else lane(o, e.aim, 32, 1600, clamp01(1 - e.aimT), e.aimT < 0.3), seg(o, add(o, mul(e.aim, 2400)), e.aimT < 0.3 ? 3.5 : 1.8, 11); }
    // 📌 11/22 일식 어뢰(6초 광선 자리 · 운영자 "궁극기 좀 제발 그냥 바꿔라") — 모음: 두 포구 앞 한 점에 검은 해가 맺힘 + 포구에서 가는 줄 둘 + 안으로 모여드는 빛 줄기
    //   날아감: 흑요석 어뢰(G 판) + 꼬리 검은 해 엔진 + 금 불꽃 + 지나온 길 금 꼬리 / 블랙홀: 지평선 · 광자 테 · 감겨 드는 강착 팔(57) + 빨려 드는 빛 줄기
    //   폭발: 블랙홀이 0.1초에 한 점으로 오그라든 뒤 섬광 별 · 끊기는 고리 · 일식 물결(51 크게) · 터짐 여섯(BossFight)
    const TP = g.torp;
    if (TP) {
      if (TP.ph === "charge" && extra && extra.muzzles && extra.muzzles[0] && extra.muzzles[1]) {
        const k = clamp01(TP.t / 0.35), m0 = extra.muzzles[0], m1 = extra.muzzles[1], M = add(mul(add(m0, m1), 0.5), mul(cam.F, 16));
        for (const m of [m0, m1]) seg(m, M, 0.6 + 0.6 * k, 24, 0.4);
        for (let j = 0; j < 8; j++) { const a = j * 0.785 + t * 3, ph = (t * 3.2 + j / 8) % 1, rr = 9 * (1 - ph) + 1.6, d = add(mul(cam.Rt, Math.cos(a)), mul(cam.Up, Math.sin(a))); seg(add(M, mul(d, rr)), add(M, mul(d, rr * 0.6 + 0.8)), 0.25 + 0.3 * ph, 21, 0.3); }
        dotP(M, 1 + 4.2 * k * k, 55, 0);
      }
      if (TP.ph === "fly" && TP.pos && TP.F) {
        const F = TP.F, tail = sub(TP.pos, mul(F, 12.6)), n = TP.trail ? TP.trail.length : 0;
        if (n > 1) for (let i = 1; i < n; i++) seg(TP.trail[i - 1], i === n - 1 ? tail : TP.trail[i], 0.35 + 1.05 * (i / n) ** 1.6, 28, 1, i / (n - 1)); // 끝은 꼬리(몸 위로 안 그어지게)
        seg(tail, sub(tail, mul(F, 4.5 + 2 * Math.sin(t * 37))), 1.3, 27, 1, 20 + (Math.floor(t * 9) % 9)); // 짧게(뒤에서 보면 화면 아래로 길게 늘어져 덮음)
        dotP(tail, 1.75 + 0.15 * Math.sin(t * 41), 55, 0);
        if (TP.t < 0.14 && TP.from) { const k = TP.t / 0.14; dotP(TP.from, 16 * (0.6 + k), 43, 7 + Math.min(0.999, k)); dotP(TP.from, 10 + 24 * k, 42, 7 + Math.min(0.999, k)); }
      }
      // 블랙홀(11/22) — 끝 0.35초 동안 팔이 조여들며 빨리 돎(터지기 전 예고) + 빨려 드는 빛 줄기(조여들수록 빠르게)
      if (TP.ph === "hole" && TP.H) {
        const H = TP.H, col = clamp01((TP.t - 0.85) / 0.35), grow = 1 - (1 - clamp01(TP.t / 0.18)) ** 3, R = 120 * grow * (1 - 0.3 * col * col) * (1 + 0.04 * Math.sin(t * 23));
        dotP(H, R, 57, Math.min(0.999, col));
        for (let j = 0; j < 26; j++) { const ph = (t * (1.5 + 2.5 * col) + j / 26) % 1, a = j * 2.39996 + ph * 3.2, rr = 40 + 480 * (1 - ph) ** 1.5, a2 = a + 0.16, rr2 = Math.max(36, rr - 16 - 26 * ph); seg(plane(H, a, rr), plane(H, a2, rr2), 0.7 + 1.1 * ph, 21, 0.3); }
      }
    }
    // 📌 11/22 일식 폭발 A 「소용돌이 풀림」(운영자 "그래픽 터질때가 좀 아쉽고" → 시안 A 고름) — g.ecl(BossFight burst 가 심음 · 진짜 시간 bt · 어뢰가 끝나도 끝까지 그림)
    //   블랙홀이 한 점으로 오그라듦(0.12초) → 흰 십자 반짝(58) · 가는 흰 충격 고리 → 블랙홀 팔이 은하처럼 풀려 나가며 갈라져 흩어짐(59 둘) · 나선 파편 줄기 → 보라 회색 연기(45)
    const EC = g.ecl;
    if (EC && EC.H) {
      const H = EC.H, bt = EC.bt;
      if (bt < 0.12) dotP(H, 84 * clamp01(1 - bt / 0.12) ** 2, 57, 0.999);
      if (bt > 0.04 && bt < 0.36) { const k = (bt - 0.04) / 0.32, s = k < 0.18 ? k / 0.18 : 1 - (k - 0.18) / 0.82; dotP(H, 320 * Math.max(0.05, s), 58, Math.min(0.999, k)); }
      for (const [d0, du, Rm, sd] of [[0.05, 0.85, 470, 1], [0.12, 0.9, 330, 4]]) { const k = (bt - d0) / du; if (k > 0 && k < 1) dotP(H, Rm * (0.3 + 0.7 * (1 - (1 - k) ** 2)), 59, sd + Math.min(0.999, k)); }
      if (bt > 0.05 && bt < 0.4) { const k = (bt - 0.05) / 0.35; dotP(H, 60 + 300 * Math.sqrt(k), 42, 21 + Math.min(0.999, k)); }
      if (bt > 0.08 && bt < 0.95) { const k = (bt - 0.08) / 0.87; for (let j = 0; j < 18; j++) { const a0 = j * 0.349 + hsh(j) * 0.3, sp = 0.8 + 0.4 * hsh(j + 9), r1 = 50 + 560 * sp * (1 - (1 - k) ** 2), r0 = Math.max(30, r1 - 90 * (1 - k)); seg(plane(H, a0 - 1.1 * (r0 / 560), r0), plane(H, a0 - 1.1 * (r1 / 560), r1), 4.5 * (1 - k) + 0.8, 28, 1, 1 - k * 0.8); } }
      if (bt > 0.28) for (let j = 0; j < 8; j++) { const age = bt - 0.28 - j * 0.03; if (age <= 0 || age > 1.4) continue; const rr = 120 + 60 * hsh(j * 2.3) + age * 40; dotP(add(plane(H, j * 0.785 + 0.3, rr), [0, age * 20, 0]), 34 + 30 * Math.sqrt(age / 1.4), 45, j * 7 + 3 + Math.min(0.999, 0.3 + 0.7 * (age / 1.4))); }
    }
    // 적 탄 — 동그란 탄(보라 · 분홍 · 금) · 다트 · 미사일
    for (const e of g.eb || []) {
      if (e.life <= 0) continue; const P = [e.x, e.y, e.z];
      if (e.kind === "orb" || e.kind === "ringorb") {
        // 11/21 — 나오는 순간 작게 번쩍 + 0.14초에 커지며 생김 · 날아가는 쪽 반대로 짧은 꼬리(속도감)
        const ci = e.col === 2 ? 2 : e.col === 1 ? 1 : 0, age = e.born != null ? t - e.born : 1, pop = age < 0.14 ? 0.3 + 0.7 * (age / 0.14) : 1, sp = Math.hypot(e.vx, e.vy, e.vz);
        if (e.kind === "orb") { // 11/22 운영자 "기함이 쏠 때 나오는 동그라미 물방울 디자인 집어치워" → 둥근 구슬 · 나올 때 둥근 섬광 대신 뾰족한 빛 탄(<===, 보라 72 · 분홍 22 · 금 73)
          const v = sp > 40 ? [e.vx / sp, e.vy / sp, e.vz / sp] : norm(sub(P, [b.x, b.y, b.z])), L = Math.max((e.r || 9) * 5.5, Math.min(120, sp * 0.12)) * pop;
          seg(sub(P, mul(v, L)), add(P, mul(v, (e.r || 9) * 0.6)), (e.r || 9) * 0.85 * pop, ci === 1 ? 22 : ci === 2 ? 73 : 72, 0.8);
        } else {
        if (sp > 40) { const v = [e.vx / sp, e.vy / sp, e.vz / sp]; seg(sub(P, mul(v, Math.min(80, sp * 0.14))), P, (e.r || 9) * 0.95 * pop, 25, 0.08, ci); }
        if (age < 0.08) dotP(P, (e.r || 9) * 2.6 * (1 - age / 0.08) + 4, ci === 1 ? 11 : 12, e.spin || 0);
        dotP(P, (e.r || 9) * 1.15 * pop, ci, e.spin || 0);
        }
      }
      else if (e.kind === "dart" || e.kind === "shard") { const v = norm([e.vx, e.vy, e.vz]); seg(sub(P, mul(v, 46)), P, 4.5, 22, 0.8); }
      else if (e.kind === "missile") { const v = norm([e.vx, e.vy, e.vz]); seg(P, sub(P, mul(v, 64)), 5.5, 27, 1, 10 + (e.id % 9)); dotP(P, 7, 1); }
    }
    // 내 탄 — 시안 빛 탄(과부하면 굵은 금빛 탄 + 긴 꼬리) · 미사일(연기 줄 — 오래된 쪽이 굵고 구멍 나며 흩어짐 + 짧은 불꽃 + 시안 머리)
    for (const s of g.pb || []) { const v = norm([s.vx, s.vy, s.vz]), P = [s.x, s.y, s.z], L0 = s.refl ? 120 : s.ctr ? 110 : 95, L = s.o0 ? Math.min(Math.hypot(...sub(P, s.o0)), L0 + 125 * Math.max(0, 1 - (0.45 - s.life) / 0.12)) : L0; seg(sub(P, mul(v, L)), P, s.refl ? 7 : s.ctr ? 6.4 : 5.2, s.refl || s.ctr ? 21 : 20, 0.25); } // 11/22 반격(완벽 회피 뒤) 탄은 금빛 · 굵게 // 11/22 반격(완벽 회피 뒤) 탄은 금빛 · 굵게
    for (const m of g.pm || []) { const P = [m.x, m.y, m.z], n = m.trail ? m.trail.length : 0; if (n > 1) for (let i = 1; i < n; i++) seg(m.trail[i - 1], m.trail[i], 1.2 + (n - i) * 0.35, 23, 1, i / (n - 1)); if (n) { const v = norm(sub(P, m.trail[n - 1])); dotP(sub(P, mul(v, 12)), 9, 54, 0); } } // 11/22 꼬리 가늘게 · 머리 납작 띠 대신 3D 모형 + 엔진 빛
    // 포구 섬광(내 쪽은 bossGun3D 2D 별) — 적 포탑은 쏠 때 g.muzzleFx
    for (const f of g.muzzleFx || []) dotP(f.at, f.r || 26, f.col === 1 ? 11 : 12, f.rot || 0);
    // 11/22 잡몹 빌드업 — 생길 자리에 충전 빛(오그라드는 고리 셋 · 모여드는 빛살 · 커지는 흰 심): 기함 쪽 금 · 눈 쪽 분홍, 끝에 g.muzzleFx 섬광
    for (const e of g.eb || []) if (e.warp > 0 && e.life > 0) { const k = 1 - e.warp / (e.warpMax || 1); if (k >= 0.34) continue; const sz = e.kind === "tentacle" ? 40 : e.kind === "watcher" ? 34 : e.kind === "drone" ? 22 : 26; chargeFx([e.x, e.y, e.z], Math.min(1, k / 0.3), sz, e.kind === "tentacle" || e.kind === "watcher", (e.id % 97) * 0.37); } // 11/22 빌드업 앞 30% — 빛줄기가 빨려 듦
    for (const e of g.fx || []) {
      if (e.kind === "boom") {
        // 11/21 터짐 다시(운영자 "이게 정녕 최대일까?" — 동그라미 겹침 걷음): 뾰족한 섬광 별(0~.16) → 덩이 구름 불덩이 일곱(가운데 + 밀려나는 여섯 · 식으며 연기 · 구멍 나며 사라짐)
        //   + 끊기는 충격 고리 + 파편 줄기 여섯 · 불씨 넷, 처음 볼 때 남는 연기(g._smk)를 심어 둠(터짐이 끝나도 1.3~1.8초 떠다님)
        const k = clamp01(1 - e.life / e.max), R = e.R || 30, sd = (e.seed = e.seed || 1 + Math.floor(Math.random() * 50)), P0 = [e.x, e.y, e.z];
        if (!e.sm3) { e.sm3 = true; boomSmoke(g, P0, R, sd, t - (e.max - e.life), e.max); }
        if (k < 0.16) dotP(P0, R * (0.75 + k * 2.5), 43, sd + Math.min(0.999, k / 0.16));
        if (k < 0.3) dotP(P0, R * (0.45 + 1.05 * Math.sqrt(k / 0.3)), 42, sd + Math.min(0.999, k / 0.3));
        for (let j = 0; j < 7; j++) {
          const h1 = hsh(sd * 7 + j), h2 = hsh(sd * 13 + j), h3 = hsh(sd * 3 + j), dir = j ? norm([h1 * 2 - 1, h2 * 2 - 1, h3 * 2 - 1]) : [0, 0, 0];
          const kk = clamp01(k * (0.82 + 0.36 * h3)), ek = 1 - (1 - kk) ** 3, out = j ? R * (0.2 + 0.7 * ek) * (0.6 + 0.5 * h1) : 0, rr = R * (j ? 0.4 + 0.2 * h2 : 0.6) * (0.5 + 0.65 * (1 - (1 - Math.min(1, kk / 0.6)) ** 2));
          if (kk < 0.999) dotP(add(P0, mul(dir, out)), rr, 44, sd * 10 + j + Math.min(0.999, kk));
        }
        if (k < 0.5) for (let j = 0; j < 6; j++) { const dir = norm([hsh(sd * 5 + j) * 2 - 1, hsh(sd * 11 + j) * 2 - 1, hsh(sd * 17 + j) * 2 - 1]), ek = 1 - (1 - k / 0.5) ** 2, a0 = R * (0.35 + 1.6 * ek), a1 = a0 + R * 0.5 * (1 - k * 2); seg(add(P0, mul(dir, a0)), add(P0, mul(dir, a1)), 2.2 * (1 - k * 1.5) + 0.6, 21, 0.25); }
        if (k > 0.1 && k < 0.95) for (let j = 0; j < 4; j++) { const dir = norm([hsh(sd * 19 + j) * 2 - 1, hsh(sd * 23 + j) * 2 - 0.7, hsh(sd * 29 + j) * 2 - 1]); dotP(add(P0, mul(dir, R * (0.5 + 1.8 * Math.sqrt(k)))), 2.8 * (1 - k) + 0.6, 32, 0); }
      }
      else if (e.kind === "spark") { const k = 1 - e.life / e.max; dotP([e.x, e.y, e.z], (e.gold ? 24 : 16) * (1 - k * 0.6), e.gray ? 13 : e.gold ? 12 : 10, (e.x + e.y) * 0.1); }
    }
    // 터짐 뒤 남는 연기 — 시간으로만 그림(심은 때 · 처음 자리 · 속도, 끌림으로 느려지며 위로 뜸)
    if (g._smk && g._smk.length) {
      g._smk = g._smk.filter((s) => t - s.born < s.life && t - s.born > -3);
      for (const s of g._smk) { const age = t - s.born; if (age < 0) continue; const kq = age / s.life, dr = (1 - Math.exp(-age * 2.2)) / 2.2; dotP(add(add(s.p, mul(s.v, dr)), [0, age * s.r * 0.35, 0]), s.r * (0.35 + 0.85 * Math.sqrt(kq)), 45, s.sd + Math.min(0.999, kq)); }
    }
    // 기함 망가진 자리 불씨(boss3d) — 뜨겁게 나와 식으며 연기로(덩이 구름 46)
    for (const sm of (extra && extra.smoke) || []) { const k = clamp01(1 - sm.life / sm.max); dotP(sm.p, sm.r * (0.45 + 1.15 * Math.sqrt(k)), 46, Math.floor(sm.rot || 0) + Math.min(0.999, k)); }
    // 기함 엔진 불꽃(11/21 "이 불꽃 디자인은 대체 뭐고" — 수정 원뿔 모형 대신): 흐르는 불꽃 줄기 + 뒤에서 볼 때 둥근 구멍 빛
    for (const fl of (extra && extra.flames) || []) { if (fl.len < 2) continue; const sdF = (fl.hot ? 10 : 0) + fl.i, hz = fl.hot ? 10 : 0, jf = ((fl.i * 0.137) % 1) * 0.9 + 0.05; // 11/22 겹친 글로우 불꽃(71): 바깥 파랑(넓고 김) → 하늘 → 흰 심(가늘고 짧음)
      seg(fl.p, add(fl.p, mul(fl.d, fl.len * 1.2)), fl.w * 5, 71, 1, hz + 0 + jf); seg(fl.p, add(fl.p, mul(fl.d, fl.len * 0.9)), fl.w * 2.7, 71, 1, hz + 1 + jf); seg(fl.p, add(fl.p, mul(fl.d, fl.len * 0.55)), fl.w * 1.15, 71, 1, hz + 2 + jf); const vis = clamp01((dot(norm(sub(cam.C, fl.p)), fl.d) - 0.2) / 0.6); dotP(add(fl.p, mul(fl.d, 1.2)), fl.w * (0.45 + 0.6 * vis), 54, sdF); }
    if (g.wave) { const k = Math.min(0.999, g.wave.t / 0.9); dotP(g.wave.at, g.wave.big ? 200 + k * 620 : 120 + k * 300, 51, 3 + k); } // big = 일식 어뢰 폭발
    if (g.p && g.p.absT > 0) dotP(add(g.p.pos, mul(g.p.F, 80)), 12 + (0.4 - g.p.absT) * 10, 50, 0);
    for (const lt of g.light || []) dotP([lt.x, lt.y, lt.z], lt.big ? 8 : 2.4, 12, lt.t * 6);
    // 움직일 때 가까운 먼지 줄(11/21 — bossFP 도트 줄이 낮은 해상도라 「배경이 깨지는 듯」 보여서 3D 판으로)
    if (dustLast) { const mv = sub(cam.C, dustLast); if (Math.hypot(mv[0], mv[1], mv[2]) > 3) for (const d of DUST) { const P = add(cam.C, mul(d, 240)); if (dot(sub(P, cam.C), cam.F) < 40) continue; seg(sub(P, mul(mv, 5)), P, 0.4, 26, 1); } } // 11/22 빨리 움직일 때만 · 짧은 토막(네모) 안 생기게 더 길게
    dustLast = cam.C.slice();
    for (const pf of (extra && extra.puffs) || []) { const k = clamp01(1 - pf.life / pf.max); dotP(pf.p, 1.2 + k * 3.2, 47, Math.floor(pf.rot || 0) + Math.min(0.999, k)); }
    // 그리기 — 겹침 섞기(곱한 알파 · 가장자리 1px 부드럽게) · 구슬은 먼 것부터(앞 덩이가 뒤 덩이를 덮음)
    if (!rib.length && !orb.length) return;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const dep = (u) => { if (u.uLaser) gl.uniform1i(u.uLaser, g.laserStyle || 0); if (u.uBul) gl.uniform1i(u.uBul, g.bulletStyle ?? BUL_DEFAULT); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, depthTex); gl.uniform1i(u.tD, 3); gl.uniform1f(u.uNear, near); gl.uniform1f(u.uFar, far); gl.uniform1i(u.uSS, SS); gl.uniform1f(u.uTime, t); };
    if (rib.length) { if (rib.length > ribArr.length) ribArr = new Float32Array(rib.length * 2); ribArr.set(rib); gl.useProgram(P_RIB.p); camU(P_RIB.u, cam, fx, fy); dep(P_RIB.u); gl.bindVertexArray(ribVao); gl.bindBuffer(gl.ARRAY_BUFFER, ribBuf); gl.bufferData(gl.ARRAY_BUFFER, ribArr.subarray(0, rib.length), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, rib.length / 10); }
    if (orb.length) {
      const n = orb.length / 6; if (orb.length > orbArr.length) orbArr = new Float32Array(orb.length * 2);
      const zz = new Float32Array(n), idx = new Uint32Array(n);
      for (let i = 0; i < n; i++) { idx[i] = i; zz[i] = (orb[i * 6] - cam.C[0]) * cam.F[0] + (orb[i * 6 + 1] - cam.C[1]) * cam.F[1] + (orb[i * 6 + 2] - cam.C[2]) * cam.F[2]; }
      idx.sort((x, y) => zz[y] - zz[x]);
      for (let j = 0; j < n; j++) { const s = idx[j] * 6; for (let q = 0; q < 6; q++) orbArr[j * 6 + q] = orb[s + q]; }
      gl.useProgram(P_ORB.p); camU(P_ORB.u, cam, fx, fy); dep(P_ORB.u); gl.bindVertexArray(orbVao); gl.bindBuffer(gl.ARRAY_BUFFER, orbBuf); gl.bufferData(gl.ARRAY_BUFFER, orbArr.subarray(0, orb.length), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    }
    gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
  return { gbuffer, overlay };
}
// G 판에 그리는 적 종류(도트 판은 3D 판이 있으면 이것들을 안 그림)
export const FX_MESH_KINDS = new Set(["fighter", "drone", "mine", "chunk", "slab", "tentacle", "watcher", "eyeorb", "node"]);
export const FX_OVER_KINDS = new Set(["orb", "ringorb", "dart", "shard", "missile"]);
