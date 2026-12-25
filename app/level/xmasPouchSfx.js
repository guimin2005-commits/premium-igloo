// 📌 12/20 산타 주머니 뽑기 효과음 — 운영자 "뽑기 무슨 효과음이 뭐 다 단조롭냐", "효과음 바꿔라"
//    예전: 떨어짐 · 흔들림 · 오름 · 터짐 · 톡 · 끝이 전부 네모 · 세모파 「삑」 한 음(결이 다 같음)
//    지금: 사건마다 결이 다른 소리 + 겨울 울림(되울림)
//      land  동전 — 금속 배음 「쨍」(동전마다 높이 조금씩 다름) + 자루에 묻히는 「툭」
//      shake 자루 — 천 부스럭(걸러 낸 잡음) 두세 번 + 작은 썰매 방울
//      step  등급 오름 — 종이 한 칸씩 올라가고, 단이 오를수록 겹이 는다(5도 · 반짝임 · 낮은 울림 · 방울). 전설 이상은 마지막 단에서 터지기 직전까지 차오름
//      burst 터짐 — 「휙」 + 「쿵」 + 종 화음(높은 등급일수록 음이 많고, 전설 이상은 금관 화음)
//      pop   카드 — 나무 실로폰, 나올 때마다 한 칸씩 올라감(희귀 이상은 종을 겹침)
//      top   마지막 카드 — 등급별 마무리(일반 짧게 · 희귀 펼친 화음 · 영웅 신비 → 밝음 · 전설 금관 + 방울 · 신화 이상 세 화음 진행 + 긴 여운)
//    pouchSfx(ctx, dest, name, t, o) 는 다른 파일을 불러오지 않는다(미리듣기 HTML 이 이 함수만 떼어 쓴다). 크기는 dest(효과음 크기 칸)가 맡는다
import { playTone, sfxOut, sfxMuted } from "@/lib/sfx";

const NOISE = new WeakMap();
const noiseOf = (ctx) => {
  let b = NOISE.get(ctx);
  if (!b) {
    const len = Math.floor(ctx.sampleRate * 2);
    b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    NOISE.set(ctx, b);
  }
  return b;
};
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// 출력 — 고음을 살짝 깎고 · 짧은 겨울 되울림을 섞는다
//   ⚠ 되울림은 자동 맞춤(normalize) 끔 — 켜면 잡음(반짝임 · 방울)이 7배로 불어남(12/20 실측). 되울림엔 낮은 소리만 보낸다
//   ⚠ 누르개(compressor) 안 씀 — 작은 소리를 제멋대로 키워(희귀 마무리 2배) 등급별 크기 차례가 뒤집힘. 크기는 부품 값으로 맞춤(가장 큰 전설 · 신화가 0.3~0.45)
const BUS = new WeakMap();
function busOf(ctx, dest) {
  const m = BUS.get(ctx);
  if (m && m.dest === dest) return m.in;
  const inp = ctx.createGain();
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 9000;
  const len = Math.floor(ctx.sampleRate * 1.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3) * 0.004; }
  const rev = ctx.createConvolver();
  rev.normalize = false;
  rev.buffer = ir;
  const damp = ctx.createBiquadFilter();
  damp.type = "lowpass";
  damp.frequency.value = 3200;
  const wet = ctx.createGain();
  wet.gain.value = 1;
  const out = ctx.createGain();
  out.gain.value = 0.75;
  inp.connect(lp);
  lp.connect(out);
  lp.connect(damp);
  damp.connect(rev);
  rev.connect(wet);
  wet.connect(out);
  out.connect(dest);
  BUS.set(ctx, { dest, in: inp });
  return inp;
}

// ── 소리 부품 ──
const panned = (ctx, out, pan) => { if (!pan || !ctx.createStereoPanner) return out; const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(out); return p; };
// 한 음 — 빨리 올라와 dec 동안 사라진다
function osc(ctx, out, f, t, { type = "sine", vol = 0.05, a = 0.004, dec = 0.3, pan = 0, to = 0, detune = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + dec * 0.9);
  if (detune) o.detune.value = detune;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  o.connect(g);
  g.connect(panned(ctx, out, pan));
  o.start(t);
  o.stop(t + a + dec + 0.05);
}
// 걸러 낸 잡음 — 띠 가운데가 f0 → f1
function hiss(ctx, out, t, dur, vol, { type = "bandpass", f0 = 1000, f1 = 0, q = 1, a = 0.01, pan = 0 } = {}) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseOf(ctx);
  s.loop = true;
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(a, dur * 0.8));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f);
  f.connect(g);
  g.connect(panned(ctx, out, pan));
  s.start(t, Math.random() * 1.5);
  s.stop(t + dur + 0.05);
}
// 유리 종(FM) — 처음만 반짝, 길게 울림
function bell(ctx, out, f, t, vol, dec = 0.7, pan = 0) {
  const c = ctx.createOscillator(), mo = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
  c.frequency.value = f;
  mo.frequency.value = f * 3.5;
  mg.gain.setValueAtTime(f * 1.1, t);
  mg.gain.exponentialRampToValueAtTime(f * 0.03, t + dec);
  mo.connect(mg);
  mg.connect(c.frequency);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dec * 2.2);
  c.connect(g);
  g.connect(panned(ctx, out, pan));
  c.start(t);
  mo.start(t);
  c.stop(t + dec * 2.2 + 0.05);
  mo.stop(t + dec * 2.2 + 0.05);
  osc(ctx, out, f * 2.76, t, { vol: vol * 0.18, dec: dec * 0.35, pan }); // 셀레스타 배음
}
// 동전 — 어긋난 배음 넷(금속) + 아주 짧은 「칙」
function clink(ctx, out, f, t, vol, pan = 0) {
  [[1, 1, 0.16], [2.32, 0.55, 0.1], [4.25, 0.35, 0.06], [6.8, 0.2, 0.035]].forEach(([r, v, d]) => osc(ctx, out, f * r, t, { vol: vol * v, a: 0.001, dec: d, pan }));
  hiss(ctx, out, t, 0.02, vol * 0.5, { type: "highpass", f0: 6000, a: 0.001, pan });
}
// 나무 실로폰 — 몸통 + 4배 배음(나무 결) + 두드림
function pluck(ctx, out, f, t, vol, pan = 0) {
  osc(ctx, out, f, t, { vol, a: 0.002, dec: 0.38, pan });
  osc(ctx, out, f * 4, t, { vol: vol * 0.28, a: 0.001, dec: 0.06, pan });
  osc(ctx, out, f * 9.2, t, { vol: vol * 0.1, a: 0.001, dec: 0.02, pan });
}
// 썰매 방울 — 높은 띠 잡음 · 높은 금속 음을 흩뿌린다
function jingle(ctx, out, t, vol, count = 4, spread = 0.22) {
  for (let i = 0; i < count; i++) {
    const tt = t + (i / Math.max(1, count - 1)) * spread + Math.random() * 0.02, pan = (Math.random() - 0.5) * 0.8;
    hiss(ctx, out, tt, 0.09, vol, { f0: 5200 + Math.random() * 2600, q: 9, a: 0.002, pan });
    osc(ctx, out, 2900 + Math.random() * 1400, tt, { vol: vol * 0.45, a: 0.001, dec: 0.07, pan });
  }
}
// 금관 화음 한 음 — 톱니 둘(살짝 어긋남) → 열렸다 닫히는 거르개
function brass(ctx, out, f, t, dur, vol, pan = 0) {
  const g = ctx.createGain(), lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = 1.2;
  lp.frequency.setValueAtTime(350, t);
  lp.frequency.exponentialRampToValueAtTime(2600, t + 0.08);
  lp.frequency.exponentialRampToValueAtTime(1200, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.05);
  g.gain.setValueAtTime(vol, t + dur * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  lp.connect(g);
  g.connect(panned(ctx, out, pan));
  for (const dt of [-7, 7]) {
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = f;
    o.detune.value = dt;
    o.connect(lp);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}
// 깔리는 울림 — 세모 둘 + 느린 떨림, 천천히 올라와 천천히 사라짐
function pad(ctx, out, f, t, dur, vol) {
  const g = ctx.createGain(), lp = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = ctx.createGain();
  lp.type = "lowpass";
  lp.frequency.value = 1800;
  lfo.frequency.value = 5;
  lg.gain.value = f * 0.006;
  lfo.connect(lg);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.25, dur * 0.4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  lp.connect(g);
  g.connect(out);
  for (const [type, dt] of [["triangle", -5], ["sawtooth", 6]]) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = dt;
    lg.connect(o.frequency);
    const og = ctx.createGain();
    og.gain.value = type === "sawtooth" ? 0.35 : 1;
    o.connect(og);
    og.connect(lp);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  lfo.start(t);
  lfo.stop(t + dur + 0.05);
}
// 쿵 — 아래로 떨어지는 낮은 사인 + 낮은 잡음
function boom(ctx, out, t, vol) {
  osc(ctx, out, 120, t, { vol, a: 0.005, dec: 0.55, to: 38 });
  hiss(ctx, out, t, 0.25, vol * 0.5, { type: "lowpass", f0: 260, q: 0.7, a: 0.004 });
}
// 반짝임 — 아주 높은 잡음이 살짝
const shimmer = (ctx, out, t, dur, vol) => hiss(ctx, out, t, dur, vol, { type: "highpass", f0: 7000, q: 0.5, a: dur * 0.3 });

// 음 이름(가온 다 = 60)
const STEP = [72, 76, 79, 84, 88, 91, 96]; // 등급 오름: 도 미 솔 도 미 솔 도
const RUN = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93]; // 카드 톡: 오음 음계로 한 칸씩

export function pouchSfx(ctx, dest, name, t, o = {}) {
  const out = busOf(ctx, dest);
  if (name === "land") {
    const i = o.i || 0, f = 2350 + ((i * 5) % 7) * 120;
    clink(ctx, out, f, t, 0.07, ((i % 5) - 2) * 0.15);
    hiss(ctx, out, t + 0.01, 0.07, 0.05, { type: "lowpass", f0: 420, q: 0.8, a: 0.004 });
    return;
  }
  if (name === "shake") {
    [0, 0.16, 0.32].forEach((d, i) => hiss(ctx, out, t + d, 0.11, 0.05, { f0: 900, f1: 1700, q: 1.4, a: 0.03, pan: i % 2 ? 0.25 : -0.25 }));
    jingle(ctx, out, t + 0.02, 0.022, 3, 0.36);
    return;
  }
  // 📌 2026-12-25 선물 연출(./GiftScene) — sleigh 지나가는 썰매 방울 · fall 떨어지는 휘파람 · thud 눈밭에 쿵
  if (name === "sleigh") { jingle(ctx, out, t, 0.02, 5, 0.42); bell(ctx, out, hz(84 + (o.k || 0)), t, 0.012, 0.25); return; }
  if (name === "fall") { osc(ctx, out, 1500, t, { vol: 0.02, a: 0.05, dec: 0.8, to: 420 }); hiss(ctx, out, t + 0.1, 0.75, 0.02, { f0: 2600, f1: 700, q: 2, a: 0.5 }); return; }
  if (name === "thud") { // 운영자 "떨굴 때도 툭 하는 효과음" — 예전 것은 38~120Hz 라 폰 스피커에서 안 들렸다. 상자 몸통(180~420Hz) 「툭」 + 눈 밟히는 소리
    osc(ctx, out, 420, t, { type: "triangle", vol: 0.115, a: 0.002, dec: 0.13, to: 180 });
    osc(ctx, out, 190, t, { vol: 0.115, a: 0.003, dec: 0.2, to: 90 });
    hiss(ctx, out, t, 0.06, 0.09, { f0: 1100, f1: 500, q: 0.8, a: 0.002 });
    hiss(ctx, out, t + 0.03, 0.26, 0.03, { f0: 2600, f1: 1200, q: 0.9, a: 0.02 });
    jingle(ctx, out, t + 0.08, 0.01, 3, 0.2);
    return;
  }
  if (name === "step") {
    const k = Math.max(0, Math.min(6, o.k || 0)), top = o.top ?? k, f = hz(STEP[k]), v = 0.06 + k * 0.008;
    bell(ctx, out, f, t, v, 0.45 + k * 0.05);
    if (k >= 1) bell(ctx, out, f * 1.5, t + 0.012, v * 0.4, 0.35, 0.3);
    if (k >= 2) shimmer(ctx, out, t, 0.3 + k * 0.04, 0.012 + k * 0.003);
    if (k >= 3) pad(ctx, out, hz(STEP[k] - 24), t, 0.5, 0.03);
    if (k >= 4) jingle(ctx, out, t + 0.03, 0.02, 3, 0.15);
    // 전설 이상 — 마지막 단에서 터지기 직전까지 차오름(그림: 단 2~3칸 + 숨 고르기 4칸)
    if (k === top && top >= 4) {
      const dur = 0.62;
      hiss(ctx, out, t + 0.05, dur, 0.06, { f0: 500, f1: 6500, q: 2.2, a: dur * 0.95 });
      osc(ctx, out, hz(STEP[k] - 12), t + 0.05, { type: "triangle", vol: 0.035, a: dur * 0.9, dec: dur, to: hz(STEP[k]) });
    }
    return;
  }
  if (name === "burst") {
    const top = Math.max(0, Math.min(6, o.top || 0));
    hiss(ctx, out, t, 0.32, 0.08 + top * 0.01, { f0: 300, f1: 3800, q: 1.1, a: 0.06 });
    boom(ctx, out, t, 0.07 + top * 0.02);
    const chord = [72, 76, 79, 84, 88, 91].slice(0, 2 + Math.min(4, top));
    chord.forEach((m, i) => bell(ctx, out, hz(m), t + 0.02 + i * 0.025, 0.05, 0.55, (i % 2 ? 0.3 : -0.3) * (i / chord.length)));
    if (top >= 4) [48, 55, 60, 64].forEach((m, i) => brass(ctx, out, hz(m), t, 0.55, 0.026, (i - 1.5) * 0.2));
    if (top >= 2) shimmer(ctx, out, t + 0.05, 0.6, 0.02);
    return;
  }
  if (name === "pop") {
    const i = o.i || 0, rank = o.rank || 0, f = hz(RUN[Math.min(RUN.length - 1, i)]), pan = ((i % 5) - 2) * 0.18;
    pluck(ctx, out, f, t, 0.075, pan);
    if (rank >= 2) bell(ctx, out, f * 2, t + 0.01, 0.025 + (rank - 2) * 0.01, 0.4, pan);
    if (rank >= 3) shimmer(ctx, out, t, 0.25, 0.015);
    return;
  }
  if (name === "top") {
    const r = Math.max(0, Math.min(6, o.rank || 0));
    if (r === 0) { // 일반 — 톡 + 짧은 종 둘
      pluck(ctx, out, hz(84), t, 0.08);
      bell(ctx, out, hz(91), t + 0.09, 0.04, 0.35);
      return;
    }
    if (r === 1) { // 고급 — 실로폰 셋 + 종
      [76, 79, 84].forEach((m, i) => pluck(ctx, out, hz(m), t + i * 0.075, 0.075, (i - 1) * 0.25));
      bell(ctx, out, hz(88), t + 0.22, 0.045, 0.5);
      return;
    }
    if (r === 2) { // 희귀 — 펼친 화음 다섯 + 낮게 깔림
      [72, 76, 79, 84, 88].forEach((m, i) => bell(ctx, out, hz(m), t + i * 0.06, 0.055, 0.6, (i - 2) * 0.2));
      pad(ctx, out, hz(48), t, 0.9, 0.035);
      pad(ctx, out, hz(55), t, 0.9, 0.025);
      shimmer(ctx, out, t + 0.1, 0.6, 0.018);
      return;
    }
    if (r === 3) { // 영웅 — 신비하게(라 단조 7) 펼쳤다가 밝게(다 장조) 내려앉음
      [69, 72, 76, 79, 83].forEach((m, i) => bell(ctx, out, hz(m), t + i * 0.055, 0.05, 0.55, (i - 2) * 0.2));
      pad(ctx, out, hz(45), t, 0.55, 0.035);
      [72, 76, 79, 84].forEach((m, i) => bell(ctx, out, hz(m + 12), t + 0.42 + i * 0.012, 0.045, 0.8, (i - 1.5) * 0.25));
      pad(ctx, out, hz(48), t + 0.4, 1.1, 0.04);
      jingle(ctx, out, t + 0.42, 0.025, 5, 0.3);
      shimmer(ctx, out, t + 0.4, 0.9, 0.022);
      return;
    }
    if (r === 4) { // 전설 — 쿵 + 금관 화음이 부풀고 + 종이 위로 쏟아짐 + 방울 + 긴 반짝임
      boom(ctx, out, t, 0.1);
      [48, 55, 60, 64, 67].forEach((m, i) => brass(ctx, out, hz(m), t + 0.02, 1.2, 0.024, (i - 2) * 0.2));
      [72, 76, 79, 84, 88, 91, 96].forEach((m, i) => bell(ctx, out, hz(m), t + 0.2 + i * 0.05, 0.045, 0.7, (i % 2 ? 1 : -1) * 0.3));
      jingle(ctx, out, t + 0.1, 0.03, 8, 0.7);
      shimmer(ctx, out, t + 0.1, 1.6, 0.025);
      return;
    }
    // 신화 · 유물 — 세 화음이 한 칸씩 올라가 다 장조에 닿고(라♭ → 시♭ → 도), 위로 종이 두 겹 쏟아지며 길게 남음
    boom(ctx, out, t, 0.13);
    const prog = [[44, 51, 56, 60], [46, 53, 58, 62], [48, 55, 60, 64, 67]];
    prog.forEach((ch, j) => ch.forEach((m, i) => brass(ctx, out, hz(m), t + j * 0.2, j === 2 ? 1.6 : 0.24, j === 2 ? 0.026 : 0.022, (i - 1.5) * 0.2)));
    boom(ctx, out, t + 0.4, 0.1);
    pad(ctx, out, hz(60), t + 0.4, 2.2, 0.03);
    pad(ctx, out, hz(67), t + 0.4, 2.2, 0.022);
    [72, 76, 79, 84, 88, 91, 96, 100].forEach((m, i) => bell(ctx, out, hz(m), t + 0.42 + i * 0.045, 0.05, 0.8, (i % 2 ? 1 : -1) * 0.35));
    [84, 88, 91, 96].forEach((m, i) => bell(ctx, out, hz(m + 12), t + 0.85 + i * 0.07, 0.03, 0.9, (i - 1.5) * 0.3));
    jingle(ctx, out, t + 0.4, 0.032, 12, 1.1);
    shimmer(ctx, out, t + 0.4, 2.2, 0.028);
  }
}

// 사이트에서 울리기 — lib/sfx 와 같은 AudioContext · 같은 크기 칸
export const playPouchSfx = (name, o = {}) => {
  try {
    if (sfxMuted()) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!playTone.ctx) playTone.ctx = new Ctx();
    const ctx = playTone.ctx;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    pouchSfx(ctx, sfxOut(ctx), name, ctx.currentTime + 0.01, o);
  } catch {}
};
