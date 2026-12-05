// 📌 골든 카드(경매 올 포지션 매물) 등장 효과음 — public/sfx/golden-*.wav 7개를 합성해 굽는다(app/auction/[id]/page.tsx 가 lib/sfxFiles.js 로 튼다)
//    실행: node scripts/gen-golden-sfx.mjs   (소리를 고치면 다시 돌려 WAV 를 같이 올린다)
//    2026-11-22 운영자 "골든 카드 애니메이션을 전체적으로 수정해 · 효과음도": playTone 비프(촤르르 · 휘파람 · 팡파레) 대신
//    괴담회 뽑기처럼 실제 물체(종이 카드 · 팀파니 · 교회종 · 쇠 막대) 소리. DSP 도구는 scripts/gen-goedam-sfx.mjs 에서 그대로 옮겨 왔다(그 파일은 건드리지 않는다).
//    모노 16bit 44.1kHz · 직류 0 · 앞뒤 딸깍 없음 · 시드 고정 · 크기는 파일에 굽는다
import { mkdirSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const SR = 44100;
const TAU = Math.PI * 2;
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "sfx");

// ── 기본 도구(gen-promo-sfx.mjs 와 같음) ───────────────────────────────
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
// 시드 난수(mulberry32) — 0 이상 1 미만
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const len = (sec) => Math.round(sec * SR);
const midi = (m) => 440 * 2 ** ((m - 69) / 12);
const cents = (c) => 2 ** (c / 1200);
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const expTo = (a, b, t) => a * (b / a) ** clamp01(t); // a → b 지수 곡선(t 0~1)
const peakOf = (x) => { let p = 0; for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i])); return p; };
const rmsOf = (x) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / x.length); };
const scale = (x, g) => { for (let i = 0; i < x.length; i++) x[i] *= g; return x; };
const toPeak = (x, p = 1) => scale(x, p / (peakOf(x) || 1));
const toRms = (x, v) => scale(x, v / (rmsOf(x) || 1));
const mix = (dst, src, g = 1) => { for (let i = 0; i < dst.length && i < src.length; i++) dst[i] += src[i] * g; return dst; };

// 상태 변수 필터(TPT SVF) — 컷오프를 샘플마다 움직여도 안정적. lp · bp(가운데 이득 1) · hp
class SVF {
  constructor() { this.s1 = 0; this.s2 = 0; this.lp = 0; this.bp = 0; this.hp = 0; }
  tick(x, fc, q = Math.SQRT1_2) {
    const g = Math.tan((Math.PI * Math.min(fc, SR * 0.45)) / SR), k = 1 / q;
    const a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
    const v3 = x - this.s2, v1 = a1 * this.s1 + a2 * v3, v2 = this.s2 + a2 * this.s1 + a3 * v3;
    this.s1 = 2 * v1 - this.s1;
    this.s2 = 2 * v2 - this.s2;
    this.lp = v2; this.bp = k * v1; this.hp = x - k * v1 - v2;
    return this;
  }
}
// 분홍 잡음(Paul Kellet 근사) — 흰 잡음보다 아래가 두꺼워 천 · 바람 소리가 덜 '쉬익'
function pinkNoise(r) {
  let b0 = 0, b1 = 0, b2 = 0;
  return () => { const w = r() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; return (b0 + b1 + b2 + w * 0.1848) * 0.25; };
}

// 잔향 — Freeverb 짜임(병렬 빗살 8 + 직렬 올패스 4)을 간격을 조금 달리해 두 벌 겹침(모노라 밀도를 올림).
//    빗살마다 되먹임을 잔향 시간(RT60)에 맞추고, 되먹임 안 low-pass(damp)로 꼬리가 갈수록 어두워진다. 들어가는 소리는 hp ~ lp 만
const COMBS = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], APS = [556, 441, 341, 225];
function reverb(x, { rt = 1.5, size = 1, damp = 0.3, pre = 0.02, hp = 150, lp = 9000 } = {}) {
  const n = x.length, inp = new Float64Array(n), out = new Float64Array(n), pn = len(pre);
  const h = new SVF(), l = new SVF();
  let ein = 0;
  for (let i = 0; i < n; i++) { inp[i] = l.tick(h.tick(i >= pn ? x[i - pn] : 0, hp).hp, lp).lp; ein += inp[i] * inp[i]; }
  for (const spread of [0, 23]) {
    const cs = COMBS.map((d) => { const L = Math.round((d + spread) * size); return { b: new Float64Array(L), L, i: 0, z: 0, g: 10 ** ((-3 * L) / (SR * rt)) }; });
    const as = APS.map((d) => { const L = Math.max(1, Math.round((d + spread) * size)); return { b: new Float64Array(L), L, i: 0 }; });
    for (let i = 0; i < n; i++) {
      const s = inp[i];
      let acc = 0;
      for (const c of cs) { const y = c.b[c.i]; c.z = y * (1 - damp) + c.z * damp; c.b[c.i] = s + c.z * c.g; if (++c.i >= c.L) c.i = 0; acc += y; }
      for (const a of as) { const bo = a.b[a.i]; a.b[a.i] = acc + bo * 0.5; if (++a.i >= a.L) a.i = 0; acc = bo - acc; }
      out[i] += acc;
    }
  }
  return { out, ein };
}
// 마른 소리에 잔향을 섞는다 — wet 는 잔향에 들어간 소리 대비 에너지 비(0.5 = -6dB)
function withVerb(dry, opts, wet) {
  const { out, ein } = reverb(dry, opts);
  let ew = 0; for (let i = 0; i < out.length; i++) ew += out[i] * out[i];
  return mix(dry, out, wet * Math.sqrt(ein / (ew || 1)));
}

// 마무리 — gen-promo-sfx.mjs 의 finish 에 peak(dBFS) 하나만 더함: 소리마다 최고점을 약속 표대로 굽는다.
//    앞 3ms 비움(때리는 소리의 첫 순간이 페이드에 깎이지 않게) · 18Hz 하이패스 · 앞뒤 코사인 페이드 ·
//    남은 평균을 페이드 창 모양으로 빼 직류 0(끝은 그대로 0) · TPDF 디더 16bit(페이드 끝은 정확히 0)
function finish(name, src, { lead = 0.003, fadeIn = 0.003, fadeOut = 0.05, peak = -1 } = {}) {
  const x = new Float64Array(len(lead) + src.length), n = x.length, h = new SVF();
  x.set(src, len(lead));
  for (let i = 0; i < n; i++) x[i] = h.tick(x[i], 18).hp;
  const fi = Math.max(len(0.002) + 1, len(fadeIn)), fo = len(fadeOut);
  const fade = (i) => (i < fi ? 0.5 - 0.5 * Math.cos((Math.PI * i) / fi) : 1) * (i >= n - fo ? 0.5 - 0.5 * Math.cos((Math.PI * (n - 1 - i)) / fo) : 1);
  let sx = 0, sw = 0;
  for (let i = 0; i < n; i++) { x[i] *= fade(i); sx += x[i]; sw += fade(i); }
  for (let i = 0; i < n; i++) x[i] -= (sx / sw) * fade(i);
  const g = (10 ** (peak / 20) * 32767) / (peakOf(x) || 1);
  const r = rng(hash(name + ":dither")), pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) pcm[i] = Math.max(-32767, Math.min(32767, Math.round(x[i] * g + (r() - r()) * fade(i))));
  return pcm;
}

// ── 이 파일에서 더한 재료 ─────────────────────────────────────────────
// 감쇠 사인 한 줄 — t0 초부터 a · sin · exp(-t/dec), 처음 att 초는 반 코사인으로 올림(딸깍 없이 또렷하게).
//    1/10000 로 줄면 멈춘다. 17.5kHz 넘는 부분음은 버림(접힘 잡음 방지)
function ring(x, t0, f, a, dec, { att = 0.0005, p0 = 0 } = {}) {
  if (!a || !(f > 0) || f >= 17500) return x;
  const s = len(t0), na = Math.max(1, len(att)), end = Math.min(x.length, s + na + len(dec * 9.2));
  const w = (TAU * f) / SR, d = Math.exp(-1 / (SR * dec));
  for (let i = s, e = 1; i < end; i++) {
    const k = i - s;
    x[i] += a * e * (k < na ? 0.5 - 0.5 * Math.cos((Math.PI * k) / na) : 1) * Math.sin(p0 + w * k);
    e *= d;
  }
  return x;
}
// 잡음 터짐 — t0 초부터 흰 잡음을 SVF(lp · bp · hp)로 걸러 exp(-t/dec) 로 줄인다. fc 는 숫자나 (t) → Hz
function burst(r, x, t0, { fc, q = Math.SQRT1_2, type = "bp", dec, amp = 1, att = 0 }) {
  const s = len(t0), m = Math.min(x.length - s, len(dec * 9) + len(att)), f = new SVF(), na = len(att);
  const fcAt = typeof fc === "function" ? fc : () => fc;
  for (let k = 0; k < m; k++) {
    const t = k / SR;
    x[s + k] += amp * f.tick(r() * 2 - 1, fcAt(t), q)[type] * Math.exp(-t / dec) * (k < na ? 0.5 - 0.5 * Math.cos((Math.PI * k) / na) : 1);
  }
  return x;
}
// 봉우리 누르개 — 앞 look 초 안의 최고값이 thr 를 넘는 만큼만 이득을 내리고(바로) rel 초에 걸쳐 풂, 다시 look 길이로 평균해 계단 없이.
//    타격 첫 봉우리만 눌러 종 · 꼬리가 최고점 맞춤에 묻히지 않게(tanh 처럼 소리를 찌그러뜨리지 않음)
function limit(x, thr, { look = 0.0015, rel = 0.08 } = {}) {
  const n = x.length, L = Math.max(1, len(look)), rc = Math.exp(-1 / (SR * rel)), gr = new Float64Array(n), out = new Float64Array(n);
  let g = 1;
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (let j = i, e = Math.min(n, i + L); j < e; j++) { const v = Math.abs(x[j]); if (v > m) m = v; }
    const want = m > thr ? thr / m : 1;
    g = want < g ? want : want - (want - g) * rc;
    gr[i] = g;
  }
  let acc = 0;
  for (let i = 0; i < n; i++) { acc += gr[i]; if (i >= L) acc -= gr[i - L]; out[i] = x[i] * (acc / Math.min(i + 1, L)); }
  return out;
}
// 4차 low-pass(버터워스 — SVF 두 단 q 0.541 · 1.307). 📌 2026-10-25 검토: hp 로 거른 흰 잡음이 나이퀴스트(22kHz)까지 평평해
//    종이 '탁' · '착'에 디지털 지글거림('칙' — 16kHz 위 6%, 이웃 샘플 차가 최고점보다 큼) → 종이 소리 고역 끝만 둥글게 깎는다
function lp4(x, fc) {
  const a = new SVF(), b = new SVF();
  for (let i = 0; i < x.length; i++) x[i] = b.tick(a.tick(x[i], fc, 0.541).lp, fc, 1.307).lp;
  return x;
}

// 자유-자유 막대 고유 진동(1 · 2.756 · 5.404 · 8.933 배 — 정수배가 아니라 '삑' 이 아닌 '팅') — [배수, 세기, 감쇠 배수]
const GLASS = [[1, 1, 1], [2.756, 0.5, 0.38], [5.404, 0.28, 0.16], [8.933, 0.12, 0.08]]; // 유리 — 위 모드도 또렷
const GLOCK = [[1, 1, 1], [2.756, 0.42, 0.3], [5.404, 0.2, 0.12], [8.933, 0.08, 0.05]]; // 글로켄 — 쇠 막대, 기본음이 길게
// 📌 2026-10-25 검토: low 의 첫 40ms 날이 무뎌(2k 위 3.5%) 2.756 모드 0.2 → 0.32
const CELESTA = [[1, 1, 1], [2, 0.1, 0.45], [2.756, 0.32, 0.28], [5.404, 0.07, 0.1], [8.933, 0.025, 0.05]]; // 공명통이 기본음을 키워 둥글고 맑음
function bar(r, x, t0, f, { amp = 1, dec = 0.5, modes = GLASS, click = 0.15, att = 0.0003 } = {}) {
  for (const [ratio, a, dm] of modes) ring(x, t0, f * ratio * (1 + (r() - 0.5) * 0.0015), amp * a, dec * dm, { att, p0: r() * TAU });
  if (click) burst(r, x, t0, { fc: Math.min(8000, f * 3.2), q: 0.9, dec: 0.0005, amp: amp * click }); // 채가 닿는 아주 짧은 '틱'
  return x;
}

// 교회종 배음(단3도 종) — [배수, 세기, 감쇠 초]. 허밍이 가장 오래 남고 높은 배음일수록 빨리 사라진다.
//    2.52 는 두 옥타브 위 장3도(종 안에 단3도 · 장3도가 같이 있어 '종' 결 + 장화음에 잘 섞임)
const BELL = [
  [0.5, 0.5, 3.0], // 허밍(hum)
  [1, 0.5, 1.9], // 기본(prime)
  [1.2, 0.34, 1.4], // 단3도(tierce)
  [1.5, 0.17, 1.0], // 5도(quint)
  [2, 0.8, 1.05], // 명목(nominal) — 때릴 때 귀에 꽂히는 음
  [2.52, 0.3, 0.62],
  [3, 0.27, 0.46],
  [4.2, 0.2, 0.28],
  [5.4, 0.14, 0.18],
  [6.8, 0.08, 0.11],
];
function bell(r, x, t0, f, { amp = 1, size = 1, hum = 1, tierce = 1, bright = 1, strike = 0.3 } = {}) {
  for (const [ratio, a0, d0] of BELL) {
    const a = amp * a0 * (ratio === 0.5 ? hum : ratio === 1.2 ? tierce : ratio > 2.5 ? bright : 1), dec = d0 * size;
    const att = ratio < 1 ? 0.008 : ratio < 2 ? 0.0015 : 0.0004; // 허밍은 살짝 늦게 피어남
    const beat = 0.4 + 1.4 * r(); // 종이 완전히 둥글지 않아 부분음이 둘로 갈라짐 — 초당 0.4~1.8번 '웅웅' 출렁
    ring(x, t0, f * ratio - beat / 2, a * 0.56, dec, { att, p0: r() * TAU });
    ring(x, t0, f * ratio + beat / 2, a * 0.44, dec * (0.85 + 0.3 * r()), { att, p0: r() * TAU });
  }
  if (strike) {
    // 때리는 순간 — 쇠 추가 닿는 잡음 한 겹 + 금방 사라지는 높은 쨍 부분음 셋
    burst(r, x, t0, { fc: Math.min(6500, f * 6), q: 0.8, dec: 0.004, amp: amp * strike });
    for (const q of [7.3, 9.1, 11.6]) ring(x, t0, f * q * (1 + (r() - 0.5) * 0.03), amp * strike * 0.25, 0.015 + 0.02 * r(), { att: 0.0003, p0: r() * TAU });
  }
  return x;
}

// 하프 줄 — Karplus-Strong(지연 줄 + 두 칸 평균으로 갈수록 어두워짐), 남는 소수 지연은 1차 올패스로 맞춰 높은 음도 음정이 정확.
//    튕김은 부드러운(1극 lp) 잡음 한 주기 + 튕기는 자리 빗살(줄 13% 지점) — 쇳소리 없이 둥근 하프 결
function pluck(r, x, t0, f, { amp = 1, dec = 1.5, soft = 0.5, pos = 0.13 } = {}) {
  const P = SR / f, L = Math.max(2, Math.floor(P - 0.6)), d = P - 0.5 - L, C = (1 - d) / (1 + d), g = Math.exp(-1 / (f * dec));
  const s = len(t0), N = Math.min(x.length - s, len(dec * 7));
  if (N <= 0) return x;
  const E = Math.round(P), exc = new Float64Array(E), y = new Float64Array(N), B = Math.max(1, Math.round(pos * P));
  let lp = 0, mean = 0;
  for (let k = 0; k < E; k++) { lp += (1 - soft) * (r() * 2 - 1 - lp); exc[k] = lp; mean += lp / E; }
  const ex = (k) => (k < E ? exc[k] - mean : 0) - (k >= B && k - B < E ? exc[k - B] - mean : 0);
  let ax = 0, ay = 0;
  for (let i = 0; i < N; i++) {
    const v = 0.5 * ((i >= L ? y[i - L] : 0) + (i > L ? y[i - L - 1] : 0));
    const ap = C * v + ax - C * ay; ax = v; ay = ap;
    y[i] = ex(i) + g * ap;
  }
  toPeak(y, amp);
  const fo = Math.min(N, len(0.01));
  for (let k = 0; k < fo; k++) y[N - 1 - k] *= 0.5 - 0.5 * Math.cos((Math.PI * k) / fo); // 잘리는 끝 딸깍 없게
  for (let i = 0; i < N; i++) x[s + i] += y[i];
  return x;
}

// 팀파니 막 모드 — [배수, 세기, 감쇠 초]. (0,1) 모드(0.63)는 공기에 눌려 금방 죽는 '둥' 바닥, 1 · 1.5 · 1.98 · 2.44 · 2.94 가 음높이를 만든다.
//    그 위 비정수 가죽 모드(3.4~5.9)는 금방 사라지는 '가죽 결' — 이게 없으면 300Hz 위가 비어 폰 스피커에서 롤이 안 들린다(1차 측정: 중심 103Hz)
//    📌 2026-10-25 검토: 그래도 500Hz 위가 0.3% · 폰(300Hz hp)에서 RMS 13dB 빠짐 · 22Hz 타격 결이 안 섬('드르르'가 아니라 '웅') →
//    가죽 모드 세기 3배, 기본음 감쇠 0.75 → 0.45s(타격 사이를 덜 메움). 측정: 폰(300Hz hp) RMS 빠짐 13.2 → 7.3dB · 22Hz 결 +0.2 → +7.4dB
const TIMP = [[0.63, 0.5, 0.05], [1, 1, 0.45], [1.5, 0.6, 0.5], [1.98, 0.42, 0.36], [2.44, 0.3, 0.26], [2.94, 0.22, 0.19],
  [3.42, 0.48, 0.12], [3.88, 0.39, 0.09], [4.41, 0.3, 0.07], [5.1, 0.24, 0.05], [5.93, 0.18, 0.04]];
//    부드러운 말렛 롤 — 초당 rate 번, 타격마다 시각 ±4.5ms · 세기 ±12% 흔들림 + 두 손 차이, 점점 크게.
//    세게 칠수록 위 모드가 더 열리고(밝아짐), 말렛 펠트가 닿는 '퍽'(480Hz 아래) + 가죽에 닿는 '톡'(900Hz 언저리) 잡음
function timpaniRoll(r, n, { f0 = 98, rate = 22, end, a0 = 0.28 }) {
  const x = new Float64Array(n);
  let t = 0;
  for (let k = 0; t < end; k++) {
    // 첫 타격은 살짝 힘줘서(롤을 시작하는 손) — 첫 소리가 5ms 안에 또렷하게
    const u = t / end, a = k ? (a0 + (1 - a0) * u ** 1.5) * (0.88 + 0.24 * r()) * (k % 2 ? 0.93 : 1) : 0.55;
    for (const [ratio, m, dec] of TIMP) ring(x, t, f0 * ratio * (1 + (r() - 0.5) * 0.002), a * m * (ratio > 1.2 ? 0.55 + 0.45 * a : 1), dec, { att: k ? 0.0025 : 0.0015, p0: r() * TAU });
    burst(r, x, t, { fc: 480, type: "lp", dec: 0.006, amp: 0.35 * a, att: 0.0006 });
    // 📌 2026-10-25 검토: '톡'을 키우고(0.6 → 3 · 6 → 10ms) 1.4kHz 한 겹 더 — 타격마다 폰 스피커에 닿는 결
    burst(r, x, t, { fc: 900, q: 0.7, dec: 0.01, amp: 3.0 * a, att: 0.0006 });
    burst(r, x, t, { fc: 1400, q: 0.8, dec: 0.008, amp: 1.8 * a, att: 0.0006 });
    t = (k + 1) / rate + (r() - 0.5) * 0.009;
  }
  return x;
}
// 크기 다듬기 — 무작위 위상으로 겹친 타격은 서로 지워져 크기가 들쭉날쭉(1차 측정: 끝에서 7dB 꺼짐 → '정점에서 끊김'이 안 됨).
//    tau 로 부드럽게 잰 크기(앞 → 뒤, 뒤 → 앞 한 번씩 걸러 늦음 없음)로 나눠 원하는 곡선 target(t) 에 맞춘다. 타격마다의 '드르르' 결은 남음
function levelTo(x, target, tau = 0.04) {
  const n = x.length, p = new Float64Array(n), a = Math.exp(-1 / (SR * tau));
  let s = 0;
  for (let i = 0; i < n; i++) { s = a * s + (1 - a) * x[i] * x[i]; p[i] = s; }
  for (let i = n - 1; i >= 0; i--) { s = a * s + (1 - a) * p[i]; p[i] = s; }
  const floor = Math.sqrt(peakOf(p)) * 0.05;
  for (let i = 0; i < n; i++) x[i] *= target(i / SR) / Math.max(Math.sqrt(p[i]), floor);
  return x;
}

// 반짝이 알갱이 — 높은 오음 유리 방울. curve 가 클수록 앞쪽에 몰림(처음엔 촘촘 · 크게, 갈수록 드물고 작게)
function sparkle(r, x, { count, from, span, notes, amp = 1, dec = [0.06, 0.2], curve = 2 }) {
  for (let k = 0; k < count; k++) {
    const t0 = from + span * r() ** curve, m = notes[Math.floor(r() * notes.length)];
    const a = amp * (1 - (t0 - from) / (span * 1.1)) ** 1.5 * (0.4 + 0.6 * r());
    bar(r, x, t0, midi(m) * cents((r() - 0.5) * 8), { amp: a, dec: dec[0] + (dec[1] - dec[0]) * r(), modes: GLASS, click: 0 });
  }
  return x;
}


// ══ 골든 카드 소리 ═════════════════════════════════════════════════════════
//    그림 시간표(app/auction/[id]/page.tsx 골든 카드 등장 · .claude/mockups/golden/gx2.html)와 맞춘다 — 0ms = 연출 시작
//      80   gather  사방에서 금 불티가 빨려 듦: 공기가 차오르는 '쉬이' + 위로 오르는 유리 알갱이
//      520  drop    뒷면 카드가 판에 '착'
//      800~ pip     포지션 칸이 하나씩 켜짐: 첼레스타 '팅'(페이지가 rate 로 오음 사다리)
//      1520 charge  떨림: 팀파니 롤이 부풀고 끝 30ms 비움(곧 타격)
//      1900 flip    뒷면이 접히고 앞면이 펴짐: 종이 '휙 · 착'
//      2020 reveal  번쩍: 묵직한 타격 + 교회종 D 장화음 + 동전 같은 쇠 반짝이 + 큰 홀
//      3100 land    무대로 날아가 앉음: 내려앉는 '휙' + 작은 '팅'
//    goedam-* 과 재료(DSP)는 같고 소리는 새로 — 화음 뿌리 · 악기 · 박자가 다르다.

// ── gather ──────────────────────────────────────────────────────────────
function gather(name) {
  const r = rng(hash(name)), pink = pinkNoise(r), n = len(0.78), T = 0.72;
  const air = new Float64Array(n), gr = new Float64Array(n), hum = new Float64Array(n);
  const bA = new SVF(), lH = new SVF();
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, u = clamp01(t / T), e = smooth(0, 0.05, t) * (0.12 + 0.88 * u ** 1.8);
    air[i] = bA.tick(r() * 2 - 1, expTo(600, 5200, u), 1.6).bp * e;
    ph += (110 + 55 * u) / SR;
    hum[i] = ((Math.tanh(2 * Math.sin(TAU * ph)) / Math.tanh(2)) * 0.5 + lH.tick(pink(), 300 + 900 * u, 0.7).lp) * e * 0.8;
  }
  for (let k = 0; k < 30; k++) {
    const t0 = T * r() ** 0.6, u = t0 / T;
    bar(r, gr, t0, expTo(1500, 7000, u) * cents((r() - 0.5) * 200), { amp: (0.3 + 0.7 * u) * (0.5 + 0.5 * r()), dec: 0.03 + 0.05 * r(), modes: GLOCK, click: 0 });
  }
  const x = toPeak(air, 0.7);
  mix(x, toPeak(gr, 0.55)); mix(x, toPeak(hum, 0.35));
  const y = withVerb(x, { rt: 0.6, size: 0.6, damp: 0.3, pre: 0.008, hp: 300 }, 0.25);
  for (let i = 0; i < n; i++) y[i] *= 1 - smooth(T, T + 0.05, i / SR);
  return finish(name, y, { fadeIn: 0.02, fadeOut: 0.02, peak: -11 });
}

// ── drop: 뒷면이 판에 '착' ────────────────────────────────────────────
function drop(name) {
  const r = rng(hash(name)), n = len(0.3);
  const x = new Float64Array(n);
  burst(r, x, 0, { fc: 2400, type: "hp", dec: 0.0016, amp: 1 }); // 종이 모서리 '딱'
  burst(r, x, 0, { fc: 1200, q: 1.6, dec: 0.008, amp: 0.8 }); // 카드 몸통
  ring(x, 0, 150, 0.5, 0.05, { att: 0.0005 }); // 판이 받는 '툭'
  ring(x, 0, 300, 0.2, 0.03, { att: 0.0004 });
  bar(r, x, 0.004, midi(91), { amp: 0.12, dec: 0.12, modes: GLOCK, click: 0 }); // 금테 '팅' 살짝
  lp4(x, 11000);
  return finish(name, withVerb(x, { rt: 0.3, size: 0.45, damp: 0.3, pre: 0.003, hp: 250 }, 0.2), { fadeOut: 0.08, peak: -9 });
}

// ── pip: 포지션 칸 하나 ───────────────────────────────────────────────
//    첼레스타(둥글고 맑은 쇠 막대) G6 — 페이지가 rate 로 0 · 2 · 4 · 7 · 9 반음 사다리
function pip(name) {
  const r = rng(hash(name)), n = len(0.55), x = new Float64Array(n);
  bar(r, x, 0, midi(91), { amp: 1, dec: 0.32, modes: CELESTA, click: 0 });
  bar(r, x, 0, midi(103), { amp: 0.16, dec: 0.08, modes: GLASS, click: 0 }); // 위 옥타브 반짝
  burst(r, x, 0, { fc: 5200, q: 0.8, dec: 0.0005, amp: 0.3 });
  const la = new SVF(), lb = new SVF();
  for (let i = 0; i < n; i++) x[i] = lb.tick(la.tick(x[i], 9000).lp, 9000).lp; // 올려 틀어도 접힘 없게
  return finish(name, withVerb(x, { rt: 0.5, size: 0.55, damp: 0.3, pre: 0.004, hp: 500, lp: 8000 }, 0.28), { fadeOut: 0.2, peak: -10 });
}

// ── charge: 떨림 ──────────────────────────────────────────────────────
//    팀파니 롤(87Hz) 이 부풀고 위로 오르는 알갱이, 끝 28ms 비움 — 곧 flip · reveal
function chargeG(name) {
  const r = rng(hash(name)), n = len(0.4), T = 0.372;
  const roll = timpaniRoll(r, n, { f0: 87, rate: 24, end: T, a0: 0.25 });
  levelTo(roll, (t) => 0.2 + 0.8 * clamp01(t / T) ** 1.6);
  const gr = new Float64Array(n);
  for (let k = 0; k < 26; k++) {
    const t0 = T * r() ** 0.5, u = t0 / T;
    bar(r, gr, t0, expTo(1600, 7600, u) * cents((r() - 0.5) * 250), { amp: (0.3 + 0.7 * u) * (0.5 + 0.5 * r()), dec: 0.02 + 0.03 * r(), click: 0 });
  }
  const x = toPeak(roll, 1);
  mix(x, toPeak(gr, 0.4));
  const y = withVerb(x, { rt: 0.45, size: 0.6, damp: 0.3, pre: 0.005, hp: 200 }, 0.18);
  for (let i = 0; i < n; i++) y[i] *= 1 - smooth(T, T + 0.026, i / SR);
  return finish(name, y, { fadeOut: 0.01, peak: -6 });
}

// ── flip: 뒤집힘(접힘 '휙' → 펴짐 '착') ─────────────────────────────────
//    '착'은 파일 120ms 에(lead 포함) — 페이지는 접힘 시작에 튼다(접힘 120ms 뒤 앞면이 펴짐)
function flipG(name) {
  const r = rng(hash(name)), pink = pinkNoise(r), n = len(0.22), TC = 0.117;
  const sw = new Float64Array(n), ck = new Float64Array(n), tk = new Float64Array(n);
  burst(r, tk, 0, { fc: 3000, q: 1.2, dec: 0.001, amp: 1 });
  const b = new SVF(), l = new SVF();
  for (let i = 0, m = len(TC + 0.01); i < m; i++) { const u = i / SR / TC; sw[i] = (b.tick(r() * 2 - 1, expTo(700, 4200, u), 0.8).bp + 0.6 * l.tick(pink(), 1300, 0.7).lp) * Math.sin(Math.PI * clamp01(u) ** 0.7) ** 1.4; }
  burst(r, ck, TC, { fc: 2000, type: "hp", dec: 0.002, amp: 1 });
  burst(r, ck, TC, { fc: 950, q: 2, dec: 0.007, amp: 0.6 });
  const x = toPeak(ck, 1);
  mix(x, toPeak(sw, 0.42)); mix(x, toPeak(tk, 0.3));
  lp4(x, 11000);
  return finish(name, withVerb(x, { rt: 0.2, size: 0.4, damp: 0.3, pre: 0.003, hp: 400 }, 0.16), { fadeOut: 0.03, peak: -10 });
}

// ── reveal: 앞면이 펴진 순간 ──────────────────────────────────────────
//    t≈0 서브 드롭 + 큰 북 + 가죽 '퍽' + 크랙, 교회종 D 장화음(D4 A4 F#5 E6) → 0.16초 뒤 한 옥타브 위(D5 A5 F#6),
//    동전이 쏟아지듯 쇠(글로켄) 알갱이가 D 장오음으로 오르내리며 2초, 큰 홀 2.8초
function reveal(name) {
  const r = rng(hash(name)), n = len(3.4);
  const sub = new Float64Array(n), body = new Float64Array(n), crack = new Float64Array(n);
  const DRUM = [[1, 1, 0.22], [1.594, 0.5, 0.12], [2.136, 0.3, 0.08], [2.296, 0.24, 0.07], [2.653, 0.15, 0.05]];
  const dph = DRUM.map(() => r()), hC = new SVF(), bC = new SVF(), lS = new SVF();
  let p1 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, w = r() * 2 - 1;
    p1 += (40 + 50 * Math.exp(-t / 0.09)) / SR;
    sub[i] = (Math.tanh(2.2 * Math.sin(TAU * p1)) / Math.tanh(2.2)) * Math.min(1, t / 0.001) * (t < 0.05 ? 1 : Math.exp(-(t - 0.05) / 0.3));
    if (t < 1.2) {
      const bend = 1 + 0.2 * Math.exp(-t / 0.03);
      let s = 0;
      for (let j = 0; j < DRUM.length; j++) { dph[j] += (98 * DRUM[j][0] * bend) / SR; s += DRUM[j][1] * Math.exp(-t / DRUM[j][2]) * Math.sin(TAU * dph[j]); }
      body[i] = s * Math.min(1, t / 0.0006) + 0.4 * lS.tick(w, 650, 0.7).lp * Math.exp(-t / 0.03);
    }
    crack[i] = (hC.tick(w, 2400).hp * Math.exp(-t / 0.0024) + 0.6 * bC.tick(w, 3800, 1.4).bp * Math.exp(-t / 0.006)) * Math.min(1, t / 0.00025);
  }
  const low = toPeak(sub, 1);
  mix(low, toPeak(body, 0.7));
  const imp = limit(toPeak(low, 1), 0.7, { rel: 0.12 });
  mix(imp, toPeak(crack, 0.55));
  const bl = new Float64Array(n);
  bell(r, bl, 0, midi(62), { amp: 1, size: 1.2, tierce: 0.25, strike: 0.35 });
  bell(r, bl, 0.007, midi(69), { amp: 0.6, size: 1.0, tierce: 0.5, hum: 0.6, bright: 1.15 });
  bell(r, bl, 0.012, midi(78), { amp: 0.45, size: 1.1, tierce: 0.4, hum: 0.08, bright: 1.35 });
  bell(r, bl, 0.017, midi(88), { amp: 0.28, size: 0.6, tierce: 0.2, hum: 0.12, bright: 1.5 });
  bell(r, bl, 0.16, midi(74), { amp: 0.55, size: 0.85, tierce: 0.2, hum: 0.45, bright: 1.25, strike: 0.3 });
  bell(r, bl, 0.166, midi(81), { amp: 0.38, size: 0.7, tierce: 0.4, hum: 0.2, bright: 1.35 });
  bell(r, bl, 0.172, midi(90), { amp: 0.28, size: 0.55, tierce: 0.35, hum: 0.1, bright: 1.5 });
  // 동전 쇠 알갱이 — D 장오음(D E F# A B), 처음 0.5초는 위로 쏟아지고 그 뒤 드문드문
  const coins = new Float64Array(n);
  const PENTA = [86, 88, 90, 93, 95, 98, 100, 102, 105, 107];
  for (let k = 0; k < 34; k++) {
    const t0 = 0.05 + 0.5 * (k / 34) + (r() - 0.5) * 0.02, m = PENTA[Math.min(PENTA.length - 1, Math.floor((k / 34) * PENTA.length + r() * 2))];
    bar(r, coins, t0, midi(m) * cents((r() - 0.5) * 6), { amp: 0.5 + 0.5 * r(), dec: 0.12 + 0.18 * r(), modes: GLOCK, click: 0.05 });
  }
  sparkle(r, coins, { count: 50, from: 0.55, span: 1.8, notes: PENTA, dec: [0.1, 0.3], curve: 1.6, amp: 0.6 });
  const air = new Float64Array(n), bA = new SVF();
  for (let i = 0; i < n; i++) { const t = i / SR; air[i] = bA.tick(r() * 2 - 1, 7800, 0.8).bp * (1 - Math.exp(-t / 0.03)) * Math.exp(-t / 0.6); }
  const x = imp;
  mix(x, toPeak(bl, 0.58)); mix(x, toPeak(coins, 0.3)); mix(x, toPeak(air, 0.07));
  return finish(name, withVerb(x, { rt: 2.8, size: 1.25, damp: 0.3, pre: 0.03, hp: 200, lp: 9500 }, 0.5), { fadeOut: 0.6, peak: -1 });
}

// ── land: 무대로 날아가 앉음 ──────────────────────────────────────────
function land(name) {
  const r = rng(hash(name)), n = len(0.7), T = 0.36;
  const sw = new Float64Array(n), x = new Float64Array(n), b = new SVF();
  for (let i = 0, m = len(T); i < m; i++) { const u = i / SR / T; sw[i] = b.tick(r() * 2 - 1, expTo(4200, 900, u), 1.1).bp * Math.sin(Math.PI * u) ** 1.2; }
  ring(x, T, 220, 0.4, 0.05, { att: 0.0006 }); // 앉는 '톡'
  burst(r, x, T, { fc: 1600, q: 1.4, dec: 0.006, amp: 0.5 });
  bar(r, x, T + 0.004, midi(86), { amp: 0.5, dec: 0.3, modes: CELESTA, click: 0 });
  bar(r, x, T + 0.06, midi(93), { amp: 0.32, dec: 0.25, modes: CELESTA, click: 0 });
  mix(x, toPeak(sw, 0.45));
  lp4(x, 10000);
  return finish(name, withVerb(x, { rt: 0.6, size: 0.6, damp: 0.3, pre: 0.005, hp: 300 }, 0.25), { fadeIn: 0.01, fadeOut: 0.15, peak: -12 });
}

// ── 쓰기 ───────────────────────────────────────────────────────────────
function wav(pcm) {
  const b = Buffer.alloc(44 + pcm.length * 2);
  b.write("RIFF", 0, "ascii"); b.writeUInt32LE(36 + pcm.length * 2, 4); b.write("WAVE", 8, "ascii");
  b.write("fmt ", 12, "ascii"); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36, "ascii"); b.writeUInt32LE(pcm.length * 2, 40);
  for (let i = 0; i < pcm.length; i++) b.writeInt16LE(pcm[i], 44 + i * 2);
  return b;
}
const db = (v) => (v > 0 ? (20 * Math.log10(v / 32768)).toFixed(2) : "-inf");
const SOUNDS = {
  "golden-gather": gather, "golden-drop": drop, "golden-pip": pip, "golden-charge": chargeG,
  "golden-flip": flipG, "golden-reveal": reveal, "golden-land": land,
};
mkdirSync(OUT, { recursive: true });
let total = 0;
console.log("name              len(s)  peak dBFS  rms dBFS  onset ms  size");
for (const [name, fn] of Object.entries(SOUNDS)) {
  const pcm = fn(name), file = wav(pcm);
  writeFileSync(join(OUT, `${name}.wav`), file);
  total += file.length;
  let pk = 0, ss = 0;
  for (const v of pcm) { pk = Math.max(pk, Math.abs(v)); ss += v * v; }
  const on = pcm.findIndex((v) => Math.abs(v) >= pk * 10 ** (-30 / 20));
  console.log(`${name.padEnd(17)} ${(pcm.length / SR).toFixed(3)}   ${db(pk).padStart(7)}   ${db(Math.sqrt(ss / pcm.length)).padStart(7)}   ${((on / SR) * 1000).toFixed(1).padStart(6)}   ${(file.length / 1024).toFixed(0)} KB`);
}
console.log(`public/sfx — golden ${Object.keys(SOUNDS).length}개 · ${(total / 1024).toFixed(0)} KB`);
