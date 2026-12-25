// 📌 보스 「문지기」 효과음(11/16 운영자 "효과음 브금도 제작 필요 · 긴박한 걸로 · 웅장 + 긴박 + 우주느낌")
//    음원 파일 없이 Web Audio 로 짓는다. lib/sfx 의 AudioContext · 효과음 크기 칸(sfxOut)을 같이 쓴다.
//    자주 나는 소리(쏘기 · 맞힘)는 작게 + 간격 제한, 경고(레일포 · 빛 기둥 · 노려보기)는 귀에 띄게
import { playTone, sfxOut } from "@/lib/sfx";

let bus = null;
function audio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!playTone.ctx) playTone.ctx = new Ctx();
    const ctx = playTone.ctx;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    if (!bus || bus.ctx !== ctx) {
      const out = ctx.createGain();
      out.gain.value = 0.9;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 3;
      // 짧은 우주 잔향(지연 두 갈래)
      const wet = ctx.createGain(); wet.gain.value = 0.22;
      const d1 = ctx.createDelay(1); d1.delayTime.value = 0.13;
      const d2 = ctx.createDelay(1); d2.delayTime.value = 0.29;
      const fb = ctx.createGain(); fb.gain.value = 0.3;
      const damp = ctx.createBiquadFilter(); damp.type = "lowpass"; damp.frequency.value = 2200;
      out.connect(comp); comp.connect(sfxOut(ctx));
      out.connect(wet); wet.connect(d1); wet.connect(d2); d1.connect(damp); d2.connect(damp); damp.connect(fb); fb.connect(d1); damp.connect(sfxOut(ctx));
      bus = { ctx, out, noise: null };
    }
    return bus;
  } catch {
    return null;
  }
}
function noiseBuf(b) {
  if (b.noise) return b.noise;
  const len = b.ctx.sampleRate * 2, buf = b.ctx.createBuffer(1, len, b.ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return (b.noise = buf);
}
// 살짝 포화(tanh) 곡선 — 총소리 아래 울림에 배음을 붙임(11/22)
let SAT = null;
const satCurve = () => { if (SAT) return SAT; const n = 1024, c = new Float32Array(n), k = 2.2; for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); } return (SAT = c); };
// 음 하나 — 음높이 미끄러짐(glide) · 오르고 사라짐
function osc(freq, { type = "sine", vol = 0.05, attack = 0.005, decay = 0.3, at = 0, glide = 0, dest = null } = {}) {
  const b = audio(); if (!b) return;
  const { ctx, out } = b, t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, glide), t + attack + decay);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  o.connect(g); g.connect(dest || out); o.start(t); o.stop(t + attack + decay + 0.05);
}
// 11/19 "효과음 맥아리 없음" — 묵직한 아래 울림(킥 드럼처럼 높은 데서 확 떨어지는 사인) · 터지는 순간 짧은 「딱」
const thump = (f0, f1, vol, decay, at = 0) => osc(f0, { type: "sine", vol, attack: 0.003, decay, glide: f1, at });
const crack = (vol, at = 0) => hiss({ vol, dur: 0.03, at, type: "highpass", from: 3800, to: 2400, q: 0.7, attack: 0.002 });
// 12/24 쇠판 울림 — 배수가 어긋난 세 음(1 : 1.58 : 2.4), 높을수록 작고 빨리 사라짐
const metal = (f, vol, decay, at = 0) => [[1, 1], [1.58, 0.6], [2.4, 0.34]].forEach(([m, v]) => osc(f * m, { type: "sine", vol: vol * v, attack: 0.001, decay: decay / Math.sqrt(m), at }));
// 부서지는 조각 — 짧은 높은 잡음이 띄엄띄엄 흩어짐
const debris = (vol, n, from, gap) => { for (let i = 0; i < n; i++) hiss({ vol: vol * (1 - i / (n + 1)), dur: 0.018 + Math.random() * 0.02, at: from + i * gap * (0.7 + Math.random() * 0.6), type: "highpass", from: 2600 + Math.random() * 2400, to: 2400, q: 0.8, attack: 0.001 }); };
// 걸러 낸 잡음 — 바람 · 폭발 · 쉭
function hiss({ vol = 0.05, dur = 0.4, at = 0, type = "bandpass", from = 1200, to = 1200, q = 1, attack = 0.01 } = {}) {
  const b = audio(); if (!b) return;
  const { ctx, out } = b, t = ctx.currentTime + at, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noiseBuf(b); src.loop = true;
  f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(out); src.start(t, Math.random()); src.stop(t + dur + 0.05);
}
// 📌 11/16 파일 효과음 — Kenney Sci-fi Sounds · Impact Sounds(CC0 · kenney.nl) 중 고른 28개(public/explore/boss/sfx).
//    보스전이 열릴 때 받아 디코드(loadBossSamples). 못 받거나 못 읽으면(일부 사파리는 ogg 못 읽음) 아래 합성 소리를 그대로 쓴다
const SFX_DIR = "/explore/boss/sfx/";
const SAMPLE = {
  hit: ["impactMetal_medium_001", "impactMetal_medium_002", "impactMetal_medium_004"],
  crit: ["impactPunch_heavy_002", "impactPunch_heavy_003"],
  ting: ["impactMetal_light_001", "impactMetal_light_002", "impactMetal_light_004"],
  glass: ["impactGlass_light_000", "impactGlass_light_001"],
  boomS: ["explosionCrunch_000"],
  boomM: ["explosionCrunch_001", "explosionCrunch_003"],
  boomL: ["lowFrequency_explosion_001", "explosionCrunch_004"],
  boomXL: ["lowFrequency_explosion_000"],
  hurt: ["impactPlate_heavy_001", "impactPlate_heavy_003"],
  thrust: ["thrusterFire_003", "thrusterFire_001"],
  field: ["forceField_000", "forceField_002"],
  glassH: ["impactGlass_heavy_003"],
  clack: ["impactMetal_medium_000"],
  clank: ["impactMetal_heavy_000"],
  laserL: ["laserLarge_001"],
};
const BUF = {};
let loading = null;
export function loadBossSamples() {
  if (loading) return loading;
  const b = audio(); if (!b) return Promise.resolve();
  const names = [...new Set(Object.values(SAMPLE).flat())];
  loading = Promise.all(names.map((n) => fetch(SFX_DIR + n + ".ogg").then((r) => (r.ok ? r.arrayBuffer() : null)).then((ab) => (ab ? new Promise((res) => b.ctx.decodeAudioData(ab, res, () => res(null))) : null)).then((d) => { if (d) BUF[n] = d; }).catch(() => {})));
  return loading;
}
// 파일 소리 한 번 — 고른 것 중 하나 · 빠르기 살짝 흔듦 · dur 이면 그만큼만(끝은 짧게 줄임). 못 틀면 false(합성으로)
function play(key, { vol = 0.5, rate = 1, jitter = 0.05, at = 0, dur = 0, fade = 0.08 } = {}) {
  const b = audio(); if (!b) return false;
  const list = (SAMPLE[key] || []).filter((n) => BUF[n]); if (!list.length) return false;
  const { ctx, out } = b, t = ctx.currentTime + at, s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = BUF[list[Math.floor(Math.random() * list.length)]]; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jitter);
  g.gain.setValueAtTime(vol, t);
  if (dur) { g.gain.setValueAtTime(vol, t + Math.max(0.01, dur - fade)); g.gain.linearRampToValueAtTime(0.0001, t + dur); }
  s.connect(g); g.connect(out); s.start(t); if (dur) s.stop(t + dur + 0.03);
  return true;
}
const gate = {};
const every = (k, sec) => { const n = performance.now(); if (gate[k] && n - gate[k] < sec * 1000) return false; gate[k] = n; return true; };

export const bossSfx = {
  // 쏘기 — 낮은 「퉁」(11/16 운영자 "너무 뾰뵤뵥임" — 네모파 삑 소리 뺌, 거른 잡음 + 낮은 사인 한 번)
  // 11/22 운영자 "평타 효과음도 개선해" — 연사 빨라진(초당 13발) 에너지 탄: 또렷한 「딱」(높은 잡음 0.03초) + 묵직한 아래 울림(170 → 62Hz) + 짧은 에너지 결(톱니 820 → 260Hz · 낮은 거름) + 공기 꼬리(0.09초)
  //   총이 번갈아 쏘니 왼쪽 · 오른쪽으로 살짝 나눠 들림(side ±1) · 한 발마다 음높이 ±5%(기관총처럼 뭉개지지 않게) · 예전 「뽕뽕」 장난감 레이저 반려(11/17) 피함
  // 11/22 운영자 "찹찹찹 강아지 발바닥 asmr" — 예전 소리는 800 ~ 2kHz 잡음(박수 같은 「찹」)이 몫의 대부분이었음(.claude/mockups/season3/shotlab.mjs 로 잼) →
  //   「딱」 0.7ms 만에 솟는 고역 잡음 18ms + 「탕」 520 → 260Hz 대역 잡음 36ms + 「퉁」 230 → 62Hz 사인 50ms + 「찌잉」 사각파 1600 → 380Hz 둘(2.6k → 1k 대역) + 「팅」 3150 · 4720Hz 금속 울림
  //   전체를 살짝 포화(tanh) — 작은 스피커에서도 아래 울림 배음이 들리게 · 연사 크기는 예전과 거의 같게(배경음악 · 효과음 같은 칸 균형 유지)
  shot: (side = 0) => {
    if (!every("shot", 0.055)) return;
    const b = audio(); if (!b) return;
    const { ctx, out } = b, t = ctx.currentTime, pr = 0.96 + Math.random() * 0.08, nz = noiseBuf(b);
    let dest = out; try { const pn = ctx.createStereoPanner(); pn.pan.value = Math.max(-1, Math.min(1, side * 0.32)); pn.connect(out); dest = pn; } catch {}
    const env = (g, peak, a, d, t0 = t) => { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d); };
    const bus = ctx.createGain(), sh = ctx.createWaveShaper(), og = ctx.createGain(); sh.curve = satCurve(); sh.oversample = "2x"; og.gain.value = 0.9; bus.connect(sh); sh.connect(og); og.connect(dest);
    { const sc = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), pk = ctx.createBiquadFilter(), g = ctx.createGain(); sc.buffer = nz; hp.type = "highpass"; hp.frequency.value = 1800; pk.type = "peaking"; pk.frequency.value = 5200; pk.gain.value = 6; pk.Q.value = 1; env(g, 0.15, 0.0007, 0.018); sc.connect(hp); hp.connect(pk); pk.connect(g); g.connect(bus); sc.start(t, Math.random()); sc.stop(t + 0.04); }
    { const sc = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain(); sc.buffer = nz; bp.type = "bandpass"; bp.frequency.setValueAtTime(520, t); bp.frequency.exponentialRampToValueAtTime(260, t + 0.04); bp.Q.value = 0.9; env(g, 0.2, 0.0008, 0.036); sc.connect(bp); bp.connect(g); g.connect(bus); sc.start(t, Math.random()); sc.stop(t + 0.06); }
    { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.setValueAtTime(230 * pr, t); o.frequency.exponentialRampToValueAtTime(62, t + 0.04); env(g, 0.17, 0.0015, 0.05); o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.08); }
    for (const dt of [1, 1.012]) { const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = "square"; o.frequency.setValueAtTime(1600 * pr * dt, t); o.frequency.exponentialRampToValueAtTime(380 * pr * dt, t + 0.045); f.type = "bandpass"; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(1000, t + 0.05); f.Q.value = 1.3; env(g, 0.065, 0.001, 0.048); o.connect(f); f.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.07); }
    for (const [fq, v] of [[3150, 0.012], [4720, 0.008]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.value = fq * pr; env(g, v, 0.001, 0.045); o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.06); }
  },
  // 맞힘 — 또렷한 「탁」(11/16 "뭘 맞는지도 모르겠고" — 삑 소리 없이 거른 잡음 둘)
  // 11/22 운영자 "평타 소리보다 맞힐 때 효과음이 더 문제" — 맞을 때마다 금속 「쨍」 샘플(초당 13번 가까이)이 귀를 긁던 것 → 짧고 가벼운 「톡」(높은 잡음 딸깍 0.015초 + 520→300Hz 작은 울림) · 음높이 ±8% · 간격 0.07초
  // 12/24 "총 맞을 때 효과음" — 「톡」 하나뿐이라 힘이 없던 것 → 아주 짧은 「딱」 + 짧고 단단한 「퉁」(250 → 96Hz) + 쇠판 울림 셋(배수가 어긋난 음이라 쇠처럼 들림). 800 ~ 2kHz 잡음(「찹」)은 안 씀
  // 12/24 운영자 "눈 보스 때릴 때랑 함재기 때릴 때 소리가 달라야" → 재질마다: steel 기함(두꺼운 쇠) · light 함재기(얇은 쇠판) · crystal 드론(결정) · eye 눈 보스(살 + 속이 빈 울림) · flesh 촉수 · 감시자 · 작은 눈 · rock 기뢰 · 잔해
  hit: (m = "steel") => {
    if (!every("hit", 0.07)) return;
    const pr = 0.92 + Math.random() * 0.16;
    if (m === "eye") { // 물컹하게 눌리는 「뭉」 + 아래로 처지는 빈 울림 둘(살짝 어긋나 떨림)
      osc(178 * pr, { type: "sine", vol: 0.2, attack: 0.004, decay: 0.12, glide: 58 });
      hiss({ vol: 0.2, dur: 0.075, type: "lowpass", from: 900, to: 170, q: 3, attack: 0.004 });
      osc(392 * pr, { type: "sine", vol: 0.04, attack: 0.006, decay: 0.15, glide: 300 }); osc(407 * pr, { type: "sine", vol: 0.034, attack: 0.006, decay: 0.15, glide: 306 });
      return;
    }
    if (m === "flesh") { osc(300 * pr, { type: "sine", vol: 0.17, attack: 0.003, decay: 0.07, glide: 105 }); hiss({ vol: 0.17, dur: 0.045, type: "lowpass", from: 1300, to: 280, q: 3, attack: 0.003 }); return; }
    if (m === "light") { // 얇은 쇠판 — 높고 짧은 「탱」, 아래 울림 거의 없음
      hiss({ vol: 0.13, dur: 0.01, type: "highpass", from: 5200, to: 4400, q: 0.7, attack: 0.001 });
      osc(540 * pr, { type: "triangle", vol: 0.15, attack: 0.001, decay: 0.032, glide: 300 }); metal(1960 * pr, 0.05, 0.085);
      return;
    }
    if (m === "crystal") { osc(2637 * pr, { type: "sine", vol: 0.06, attack: 0.001, decay: 0.12 }); osc(4186 * pr, { type: "sine", vol: 0.032, attack: 0.001, decay: 0.09 }); osc(700 * pr, { type: "triangle", vol: 0.09, attack: 0.001, decay: 0.025, glide: 480 }); hiss({ vol: 0.09, dur: 0.009, type: "highpass", from: 6000, to: 5200, q: 0.7, attack: 0.001 }); return; }
    if (m === "rock") { osc(190 * pr, { type: "triangle", vol: 0.2, attack: 0.002, decay: 0.045, glide: 110 }); hiss({ vol: 0.2, dur: 0.028, type: "lowpass", from: 1000, to: 340, q: 0.8, attack: 0.002 }); return; }
    hiss({ vol: 0.15, dur: 0.014, type: "highpass", from: 4200, to: 3400, q: 0.7, attack: 0.001 });
    osc(215 * pr, { type: "triangle", vol: 0.23, attack: 0.0015, decay: 0.065, glide: 82 });
    metal(860 * pr, 0.034, 0.075);
  },
  // 장전 — 빠지는 「철컥」 · 끝나며 꽂히는 「착」(삑 소리 없이 거른 잡음 + 낮은 울림)
  // 11/22 운영자 "장전 효과음도 있어야" — 장전 동작(0.8초)에 맞춰: 0 탄창 풀림 「틱」 · 0.06 빠지는 「쉭」 · 0.42 새 탄창 「철컥」 · 0.56 잠금 「쿵」 · 0.6~0.86 충전 「윙」(올라가는 음)
  reload: () => {
    play("clack", { vol: 0.3, rate: 1.3 });
    hiss({ vol: 0.035, dur: 0.2, at: 0.06, type: "bandpass", from: 2600, to: 800, q: 1.1 });
    if (!play("clack", { vol: 0.45, at: 0.42, rate: 0.92 })) hiss({ vol: 0.04, dur: 0.05, at: 0.42, type: "bandpass", from: 1800, to: 900, q: 3 });
    thump(130, 55, 0.08, 0.09, 0.56); play("clank", { vol: 0.32, at: 0.56, rate: 1.15 });
    osc(300, { type: "triangle", vol: 0.026, attack: 0.24, decay: 0.04, glide: 1150, at: 0.6 });
  },
  reloaded: () => { osc(1568, { type: "sine", vol: 0.034, decay: 0.12 }); osc(2349, { type: "sine", vol: 0.02, decay: 0.1, at: 0.035 }); }, // 11/22 준비 「띵」
  // 약점 맞힘 — 묵직한 「퍽」(낮은 울림 + 거친 잡음) · 장갑 「팅」(좁게 거른 높은 잡음 — 쇠 울림) · 방어막에 막힘
  crit: (m = "steel") => { if (!every("crit", 0.07)) return; if (m === "eye") { osc(205, { type: "sine", vol: 0.24, attack: 0.003, decay: 0.2, glide: 46 }); hiss({ vol: 0.26, dur: 0.12, type: "lowpass", from: 1500, to: 150, q: 4, attack: 0.003 }); osc(660, { type: "sine", vol: 0.05, attack: 0.004, decay: 0.22, glide: 410 }); osc(692, { type: "sine", vol: 0.042, attack: 0.004, decay: 0.22, glide: 418 }); play("glass", { vol: 0.16, rate: 0.8 }); return; } thump(165, 42, 0.13, 0.13); crack(0.06); metal(620, 0.026, 0.13); if (!play("crit", { vol: 0.28 })) hiss({ vol: 0.04, dur: 0.05, type: "lowpass", from: 900, to: 200, q: 0.7 }); }, // 12/24 약점 — 기함 = 쇠가 우그러지는 「쾅」 · 눈동자 = 깊게 터지는 「푹」 + 비명처럼 처지는 두 음
  ting: () => { if (!every("ting", 0.07)) return; osc(205, { type: "triangle", vol: 0.13, attack: 0.002, decay: 0.045, glide: 150 }); hiss({ vol: 0.14, dur: 0.03, type: "lowpass", from: 650, to: 260, q: 0.7, attack: 0.002 }); osc(2350, { type: "sine", vol: 0.014, attack: 0.001, decay: 0.05 }); }, // 12/24 장갑에 막힘 = 먹먹한 「툭」(안 통한다는 게 소리로 갈림)
  shieldHit: () => { thump(170, 62, 0.09, 0.16); osc(1900, { type: "sawtooth", vol: 0.016, attack: 0.001, decay: 0.13, glide: 280 }); if (play("glassH", { vol: 0.34, rate: 1.15 })) { play("field", { vol: 0.28, dur: 0.35, rate: 1.4 }); return; } hiss({ vol: 0.04, dur: 0.18, type: "bandpass", from: 2600, to: 900, q: 4 }); },
  // 방어막 켬 · 미사일 나감
  shieldOn: () => { if (play("field", { vol: 0.5 })) return; hiss({ vol: 0.04, dur: 0.4, type: "bandpass", from: 500, to: 2400, q: 3, attack: 0.05 }); osc(140, { vol: 0.03, attack: 0.04, decay: 0.35, glide: 260 }); },
  missileOut: () => { if (play("thrust", { vol: 0.32, dur: 0.32, rate: 1.35, fade: 0.2 })) return; hiss({ vol: 0.03, dur: 0.22, type: "bandpass", from: 900, to: 2600, q: 1.5 }); osc(70, { vol: 0.02, decay: 0.12, glide: 50 }); },
  // 궁극기 — 다 참(쇠 「착」 + 짧은 역장) · 모으기(낮게 깔린 추진 + 역장) — 음높이 오르내리는 소리 없이
  ultReady: () => { if (play("clank", { vol: 0.45, rate: 1.25 })) { play("field", { vol: 0.32, rate: 1.4, dur: 0.35, fade: 0.15 }); return; } hiss({ vol: 0.04, dur: 0.3, type: "bandpass", from: 1800, to: 3000, q: 3 }); },
  ultCharge: () => { if (play("thrust", { vol: 0.5, rate: 0.7, dur: 0.48, fade: 0.08 })) { play("field", { vol: 0.45, rate: 0.55, dur: 0.48, fade: 0.08 }); return; } hiss({ vol: 0.06, dur: 0.45, type: "lowpass", from: 300, to: 1600, q: 1, attack: 0.3 }); },
  // 과부하 사격 켬(쇠 「철컥」 둘 + 추진 붙음) · 수리 키트 뜸(작은 역장) · 주움(쇠 「착」 + 역장 높게)
  overdrive: () => { if (play("clank", { vol: 0.5, rate: 0.85 })) { play("clack", { vol: 0.4, at: 0.08 }); play("thrust", { vol: 0.35, rate: 1.2, dur: 0.5, fade: 0.3, at: 0.05 }); return; } hiss({ vol: 0.05, dur: 0.4, from: 400, to: 2400, q: 1 }); },
  kit: () => { if (play("field", { vol: 0.25, rate: 1.6, dur: 0.4, fade: 0.2 })) return; hiss({ vol: 0.02, dur: 0.3, type: "bandpass", from: 2000, to: 3000, q: 4 }); },
  heal: () => { if (play("clank", { vol: 0.4, rate: 1.4 })) { play("field", { vol: 0.35, rate: 1.8, dur: 0.45, fade: 0.25 }); return; } hiss({ vol: 0.03, dur: 0.3, type: "bandpass", from: 1500, to: 3500, q: 3 }); },
  // 포 과열 · 다시 쏠 수 있음
  heat: () => { osc(900, { type: "sawtooth", vol: 0.03, decay: 0.45, glide: 180 }); hiss({ vol: 0.03, dur: 0.7, type: "highpass", from: 3000, to: 6000, q: 0.5 }); },
  cool: () => { osc(880, { type: "triangle", vol: 0.018, decay: 0.08 }); osc(1320, { type: "triangle", vol: 0.014, decay: 0.1, at: 0.07 }); },
  // 부스터 — 쉭 + 낮은 밀어붙임
  boost: () => { if (play("thrust", { vol: 0.42, dur: 0.75, fade: 0.4 })) { osc(70, { type: "sawtooth", vol: 0.02, attack: 0.02, decay: 0.4, glide: 150 }); return; } hiss({ vol: 0.05, dur: 0.5, from: 380, to: 2600, q: 0.9, attack: 0.02 }); osc(70, { type: "sawtooth", vol: 0.03, attack: 0.02, decay: 0.4, glide: 150 }); },
  // 맞음 — 둔탁한 쿵 + 금속 부서짐
  // 12/24 내가 맞음 — 세게 맞을수록 깊고 길게: 선체 「쿵」 + 우그러짐 + 튀는 불꽃 + 큰 피해는 짧은 경고 둘
  hurt: (dmg = 20) => {
    const k = Math.max(0, Math.min(1, (dmg - 8) / 32));
    thump(135 - 25 * k, 30, 0.13 + 0.08 * k, 0.24 + 0.28 * k); crack(0.05 + 0.03 * k); metal(310, 0.03, 0.22 + 0.12 * k, 0.012);
    hiss({ vol: 0.06 + 0.05 * k, dur: 0.3 + 0.3 * k, type: "lowpass", from: 1100, to: 90, q: 0.7, attack: 0.003 });
    debris(0.05 + 0.02 * k, 3 + Math.round(3 * k), 0.07, 0.055);
    if (k > 0.6) for (const at of [0.2, 0.36]) osc(466, { type: "triangle", vol: 0.04, attack: 0.004, decay: 0.09, at });
    if (play("hurt", { vol: 0.55 + 0.2 * k, rate: 1 - 0.12 * k })) play("boomS", { vol: 0.16 + 0.16 * k, rate: 1.25 - 0.3 * k });
  },
  // 폭발(크기 0~2)
  boom: (k = 1) => { if (!every("boom" + k, k ? 0.12 : 0.05)) return; if (!k) { osc(240, { type: "triangle", vol: 0.07, attack: 0.002, decay: 0.14, glide: 58 }); debris(0.045, 4, 0.05, 0.045); } thump(k >= 2 ? 70 : 85, k >= 2 ? 26 : 34, 0.07 + k * 0.05, 0.25 + k * 0.35); crack(0.03 + k * 0.02); if (play(k >= 2 ? "boomL" : k ? "boomM" : "boomS", { vol: k >= 2 ? 0.85 : k ? 0.6 : 0.36 })) return; hiss({ vol: 0.04 + k * 0.03, dur: 0.4 + k * 0.45, type: "lowpass", from: 2400, to: 140, q: 0.6 }); osc(70 - k * 12, { vol: 0.05 + k * 0.025, decay: 0.35 + k * 0.4, glide: 28 }); },
  // 레일포 충전(1.4초 오르는 울림) · 겨눔 고정 · 쏨
  railCharge: () => { osc(220, { type: "sawtooth", vol: 0.018, attack: 1.2, decay: 0.25, glide: 1200 }); hiss({ vol: 0.02, dur: 1.4, from: 400, to: 3000, q: 4, attack: 1 }); },
  lock: () => { osc(1568, { type: "square", vol: 0.012, decay: 0.06 }); osc(1568, { type: "square", vol: 0.012, decay: 0.06, at: 0.12 }); },
  railFire: () => { thump(70, 28, 0.12, 0.7); if (play("laserL", { vol: 0.6, rate: 0.85 })) return; osc(1400, { type: "sawtooth", vol: 0.05, decay: 0.7, glide: 60 }); hiss({ vol: 0.06, dur: 0.6, from: 6000, to: 400, q: 0.8 }); osc(55, { vol: 0.06, decay: 0.6, glide: 30 }); },
  // 빛 기둥 예고 · 쏨
  beamWarn: () => { for (let i = 0; i < 3; i++) osc(880, { type: "triangle", vol: 0.016, decay: 0.12, at: i * 0.22 }); },
  beam: () => { osc(110, { type: "sawtooth", vol: 0.03, attack: 0.05, decay: 1.1 }); osc(220.5, { type: "sawtooth", vol: 0.016, attack: 0.05, decay: 1.1 }); hiss({ vol: 0.025, dur: 1.2, from: 900, to: 1600, q: 2 }); },
  // 노려보기 — 섬뜩하게 어긋난 두 음이 가라앉음
  gaze: () => { osc(330, { vol: 0.03, attack: 0.3, decay: 1.2, glide: 220 }); osc(337, { vol: 0.03, attack: 0.3, decay: 1.2, glide: 224 }); hiss({ vol: 0.018, dur: 1.4, from: 2500, to: 600, q: 6, attack: 0.4 }); },
  // 끌어당기기 — 낮은 우르릉이 커짐
  pull: () => { osc(40, { type: "sawtooth", vol: 0.04, attack: 1.2, decay: 1.6, glide: 70 }); hiss({ vol: 0.03, dur: 2.6, type: "lowpass", from: 200, to: 900, q: 1, attack: 1.4 }); },
  // 미사일 · 기뢰 · 드론 · 탄 벽 · 고리
  missile: () => { if (!every("missile", 0.05)) return; hiss({ vol: 0.03, dur: 0.3, from: 1500, to: 600, q: 1.2 }); },
  mine: () => { osc(1500, { type: "square", vol: 0.008, decay: 0.05 }); },
  mineArm: () => { if (!every("arm", 0.1)) return; osc(1760, { type: "square", vol: 0.014, decay: 0.05 }); osc(1760, { type: "square", vol: 0.014, decay: 0.05, at: 0.1 }); },
  // 11/22 잡몹 빌드업 — 모이는 「위잉」(대역 잡음 + 세모파가 올라감 0.8초) · 다 모이면 「퐁」(맑은 두 음 + 딸깍)
  warp: () => { if (!every("warp", 0.3)) return; hiss({ vol: 0.022, dur: 0.85, from: 500, to: 2600, q: 3, attack: 0.7 }); osc(260, { type: "triangle", vol: 0.016, attack: 0.75, decay: 0.08, glide: 820 }); },
  warpPop: () => { if (!every("warpPop", 0.1)) return; osc(880, { type: "sine", vol: 0.03, attack: 0.002, decay: 0.12, glide: 1320 }); osc(1760, { type: "sine", vol: 0.012, attack: 0.002, decay: 0.08 }); crack(0.03); },
  drone: () => { osc(600, { type: "triangle", vol: 0.02, decay: 0.2, glide: 1400 }); },
  wall: () => { osc(98, { type: "sawtooth", vol: 0.025, attack: 0.3, decay: 0.9 }); hiss({ vol: 0.02, dur: 1, from: 300, to: 1200, q: 2, attack: 0.5 }); },
  ring: () => { if (!every("ring", 0.2)) return; osc(196, { type: "triangle", vol: 0.02, decay: 0.35, glide: 392 }); },
  edge: () => { if (!every("edge", 0.6)) return; osc(440, { type: "square", vol: 0.012, decay: 0.08 }); osc(330, { type: "square", vol: 0.012, decay: 0.08, at: 0.1 }); },
  // 코로나 폭발 — 땅 꺼지는 낮은 울림 + 밝은 화음
  bomb: () => { thump(60, 24, 0.16, 1.1); crack(0.06); if (play("boomXL", { vol: 0.95 })) { play("field", { vol: 0.35, rate: 0.8 }); [293.7, 440, 587.3].forEach((f2, i) => osc(f2, { type: "triangle", vol: 0.012, attack: 0.05, decay: 1.2, at: 0.05 + i * 0.03 })); return; } osc(48, { vol: 0.08, decay: 1.6, glide: 26 }); hiss({ vol: 0.07, dur: 1.4, type: "lowpass", from: 5000, to: 200, q: 0.5 }); [293.7, 440, 587.3, 740, 880].forEach((f, i) => osc(f, { type: "triangle", vol: 0.016, attack: 0.05, decay: 1.4, at: 0.05 + i * 0.03 })); },
  // 단계 깸 — 금관 같은 화음 한 번
  stage: () => { [146.8, 220, 293.7, 349.2].forEach((f) => osc(f, { type: "sawtooth", vol: 0.016, attack: 0.03, decay: 0.9 })); osc(587.3, { type: "triangle", vol: 0.02, decay: 1, at: 0.08 }); },
  // 기함 격파 → 눈뜸 — 깊은 폭발 뒤 합창이 오름
  transition: () => { thump(55, 22, 0.16, 2.4); play("boomXL", { vol: 0.8, rate: 0.8 }); play("boomL", { vol: 0.6, at: 0.7, rate: 0.9 }); play("boomL", { vol: 0.6, at: 1.5, rate: 0.75 }); osc(36, { vol: 0.08, decay: 2.5, glide: 24 }); hiss({ vol: 0.06, dur: 2.2, type: "lowpass", from: 3000, to: 150, q: 0.5 }); [220, 261.6, 329.6].forEach((f, i) => osc(f, { type: "sine", vol: 0.02, attack: 1.4, decay: 1.6, at: 1 + i * 0.1 })); },
  // 격파 — 올라가는 화음
  win: () => { [[293.7, 370, 440], [329.6, 415.3, 493.9], [440, 554.4, 659.3, 880]].forEach((ch, i) => ch.forEach((f) => osc(f, { type: "triangle", vol: 0.02, attack: 0.04, decay: i === 2 ? 2.2 : 0.5, at: i * 0.32 }))); osc(55, { vol: 0.05, decay: 2.5, at: 0.64 }); },
  absorb: () => { if (play("field", { vol: 0.32, rate: 1.8, dur: 0.32, fade: 0.2 })) { osc(660, { type: "triangle", vol: 0.02, decay: 0.25, glide: 990 }); return; } osc(660, { type: "triangle", vol: 0.03, decay: 0.25, glide: 990 }); },
  absorbTick: () => { if (!every("absT", 0.035)) return; osc(1320 + Math.random() * 500, { type: "triangle", vol: 0.012, decay: 0.08 }); },
  reflect: () => { if (!every("refl", 0.05)) return; thump(120, 50, 0.05, 0.1); if (play("glass", { vol: 0.35, rate: 1.3 })) return; osc(1760, { type: "square", vol: 0.012, decay: 0.08 }); },
  ultSeg: (n = 1) => { const k = n >= 2 ? 1.26 : 1; osc(523 * k, { type: "triangle", vol: 0.04, decay: 0.35 }); osc(784 * k, { type: "triangle", vol: 0.03, decay: 0.45, at: 0.06 }); play("clank", { vol: 0.3, rate: 1.5 }); },
  // 12/24 멈춤 창 — 엶(내려앉는 두 음) · 닫음(올라가는 두 음) · 누름 · 막대 한 칸
  uiOpen: () => { osc(660, { type: "triangle", vol: 0.060, attack: 0.003, decay: 0.09 }); osc(440, { type: "triangle", vol: 0.068, attack: 0.003, decay: 0.16, at: 0.07 }); hiss({ vol: 0.027, dur: 0.16, type: "lowpass", from: 1600, to: 260, q: 0.7 }); },
  uiClose: () => { osc(440, { type: "triangle", vol: 0.060, attack: 0.003, decay: 0.08 }); osc(740, { type: "triangle", vol: 0.068, attack: 0.003, decay: 0.15, at: 0.06 }); },
  uiPress: () => { osc(520, { type: "triangle", vol: 0.108, attack: 0.002, decay: 0.05, glide: 390 }); hiss({ vol: 0.060, dur: 0.012, type: "highpass", from: 4000, to: 3000, q: 0.7, attack: 0.001 }); },
  uiTick: (k = 0.5) => { if (!every("uiTick", 0.03)) return; osc(420 + 380 * k, { type: "triangle", vol: 0.084, attack: 0.002, decay: 0.045 }); },
  bad: () => osc(196, { type: "triangle", vol: 0.04, decay: 0.2, glide: 140 }),
  // 11/22 치명타 부위(헤드샷) — 맑은 「딩」 / 콤보 단 오름 — 단마다 조금씩 높아지는 두 음(5단은 쇳소리 더함)
  head: () => { if (!every("head", 0.045)) return; osc(1975.5, { type: "triangle", vol: 0.034, decay: 0.14 }); osc(2959.9, { type: "sine", vol: 0.016, decay: 0.2, at: 0.008 }); play("glass", { vol: 0.22, rate: 1.75, jitter: 0.03 }); },
  comboUp: (t = 1) => { const k = Math.pow(1.122, t); osc(523.3 * k, { type: "triangle", vol: 0.03, decay: 0.22 }); osc(784 * k, { type: "triangle", vol: 0.026, decay: 0.3, at: 0.06 }); if (t >= 5) play("clank", { vol: 0.3, rate: 1.6 }); },
  // 11/22 F 위상 회피 — 짧게 찢기는 바람 + 위로 튀는 음 / 완벽 회피 — 맑은 두 음 + 낮은 쿵 + 유리
  phase: () => { if (!every("phase", 0.08)) return; hiss({ vol: 0.05, dur: 0.2, type: "bandpass", from: 700, to: 3600, q: 1.6, attack: 0.004 }); osc(660, { type: "triangle", vol: 0.022, decay: 0.16, glide: 1500 }); play("field", { vol: 0.22, rate: 2.3, dur: 0.18, fade: 0.1 }); },
  perfect: () => { thump(130, 46, 0.09, 0.3); osc(1318.5, { type: "triangle", vol: 0.035, decay: 0.55 }); osc(1975.5, { type: "triangle", vol: 0.026, decay: 0.7, at: 0.05 }); osc(659.3, { type: "sine", vol: 0.03, attack: 0.02, decay: 0.8, at: 0.02 }); play("glass", { vol: 0.32, rate: 1.15 }); },
  // 11/22 X 일식 어뢰 — 모음(낮게 차오름) · 발사(깊은 쿵 + 분사) · 블랙홀(가라앉으며 빨아들이는 울림) · 일식 폭발(땅 꺼짐 + 밝은 화음)
  torpCharge: () => { osc(55, { type: "sawtooth", vol: 0.035, attack: 0.25, decay: 0.2, glide: 150 }); if (play("field", { vol: 0.4, rate: 0.5, dur: 0.38, fade: 0.06 })) return; hiss({ vol: 0.03, dur: 0.35, type: "bandpass", from: 300, to: 1500, q: 2, attack: 0.2 }); },
  torpLaunch: () => { thump(72, 22, 0.17, 0.7); crack(0.05); if (play("boomL", { vol: 0.62, rate: 1.25 })) { play("thrust", { vol: 0.55, rate: 0.62, dur: 1.1, fade: 0.5 }); return; } osc(60, { vol: 0.07, decay: 0.8, glide: 30 }); hiss({ vol: 0.05, dur: 0.9, type: "lowpass", from: 3000, to: 300, q: 0.6 }); },
  torpHole: () => { thump(90, 30, 0.1, 0.4); osc(42, { type: "sawtooth", vol: 0.045, attack: 0.9, decay: 0.35, glide: 96 }); hiss({ vol: 0.04, dur: 1.2, type: "lowpass", from: 180, to: 1400, q: 0.8, attack: 0.9 }); play("field", { vol: 0.5, rate: 0.42, dur: 1.2, fade: 0.2 }); },
  eclipse: () => { thump(48, 18, 0.2, 1.6); crack(0.07); if (play("boomXL", { vol: 1 })) { play("boomL", { vol: 0.7, at: 0.12, rate: 0.85 }); play("field", { vol: 0.4, rate: 0.7 }); } else { osc(44, { vol: 0.09, decay: 1.8, glide: 22 }); hiss({ vol: 0.08, dur: 1.6, type: "lowpass", from: 5000, to: 160, q: 0.5 }); } [293.7, 440, 587.3, 880].forEach((f, i) => osc(f, { type: "triangle", vol: 0.014, attack: 0.04, decay: 1.5, at: 0.06 + i * 0.04 })); },
};
