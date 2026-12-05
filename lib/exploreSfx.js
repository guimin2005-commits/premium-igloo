// 📌 항해 효과음(2026-11-07 운영자 "효과음도 너무 뾱 뾱 이런 느낌이라 좀 별로") — 네모파 삑 소리 대신
//    사인 · 삼각파의 부드러운 울림 + 걸러 낸 바람 소리(잡음) + 짧은 잔향(되울림). lib/sfx playTone 과 같은 AudioContext 를 쓴다
import { playTone, sfxOut } from "@/lib/sfx";

let bus = null;
function audio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!playTone.ctx) playTone.ctx = new Ctx();
    const ctx = playTone.ctx;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    if (!bus || bus.ctx !== ctx) {
      // 출력 — 고음을 살짝 깎고(쨍하지 않게) 되울림(지연 0.19초 · 되먹임 0.32 · 더 깎은 고음)을 섞는다
      const out = ctx.createGain();
      out.gain.value = 0.9;
      const tone = ctx.createBiquadFilter();
      tone.type = "lowpass";
      tone.frequency.value = 5200;
      const wet = ctx.createGain();
      wet.gain.value = 0.28;
      const delay = ctx.createDelay(1);
      delay.delayTime.value = 0.19;
      const fb = ctx.createGain();
      fb.gain.value = 0.32;
      const damp = ctx.createBiquadFilter();
      damp.type = "lowpass";
      damp.frequency.value = 2400;
      out.connect(tone);
      tone.connect(sfxOut(ctx)); // 효과음 크기 칸(lib/sfx — 11/13)
      tone.connect(wet);
      wet.connect(delay);
      delay.connect(damp);
      damp.connect(fb);
      fb.connect(delay);
      damp.connect(sfxOut(ctx));
      bus = { ctx, out };
    }
    return bus;
  } catch {
    return null;
  }
}

// 한 음 — 부드럽게 올라와(attack) 천천히 사라진다(decay). glide 면 음높이가 미끄러진다
function tone(freq, { type = "sine", vol = 0.05, attack = 0.008, decay = 0.4, at = 0, glide = 0, detune = 0 } = {}) {
  const b = audio();
  if (!b) return;
  const { ctx, out } = b;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + attack + decay * 0.8);
  if (detune) o.detune.value = detune;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  o.connect(g);
  g.connect(out);
  o.start(t);
  o.stop(t + attack + decay + 0.05);
}

// 바람 — 흰 잡음을 띠 거르개로 쓸어 올리거나 내린다
let noiseBuf = null;
function whoosh({ from = 400, to = 2000, dur = 0.7, vol = 0.05, q = 1.2, at = 0 } = {}) {
  const b = audio();
  if (!b) return;
  const { ctx, out } = b;
  if (!noiseBuf || noiseBuf.sampleRate !== ctx.sampleRate) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.45);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f);
  f.connect(g);
  g.connect(out);
  src.start(t);
  src.stop(t + dur + 0.05);
}

const chord = (notes, opt = {}, gap = 0) => notes.forEach((f, i) => tone(f, { ...opt, at: (opt.at || 0) + i * gap }));

// 엔진 — 날아가는 동안 낮게 웅웅(걸러 낸 잡음 + 낮은 두 음이 맥놀이) · 처음 0.4초에 올라오고 끝 0.6초에 잦아든다
function engine(dur = 2.5) {
  const b = audio();
  if (!b) return;
  const { ctx, out } = b;
  if (!noiseBuf || noiseBuf.sampleRate !== ctx.sampleRate) whoosh({ vol: 0.0001, dur: 0.05 }); // 잡음 버퍼 만들기
  const t = ctx.currentTime, end = t + dur;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, t);
  master.gain.exponentialRampToValueAtTime(1, t + 0.4);
  master.gain.setValueAtTime(1, Math.max(t + 0.4, end - 0.6));
  master.gain.exponentialRampToValueAtTime(0.0001, end);
  master.connect(out);
  // 잡음 — 낮은 웅웅
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(220, t);
  lp.frequency.linearRampToValueAtTime(420, t + dur * 0.5);
  lp.frequency.linearRampToValueAtTime(260, end);
  const ng = ctx.createGain();
  ng.gain.value = 0.07;
  src.connect(lp);
  lp.connect(ng);
  ng.connect(master);
  src.start(t);
  src.stop(end + 0.05);
  // 낮은 두 음(맥놀이) + 느린 떨림
  const lp2 = ctx.createBiquadFilter();
  lp2.type = "lowpass";
  lp2.frequency.value = 340;
  const og = ctx.createGain();
  og.gain.value = 0.035;
  const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
  lfo.frequency.value = 7.5;
  lfoG.gain.value = 0.012;
  lfo.connect(lfoG);
  lfoG.connect(og.gain);
  lp2.connect(og);
  og.connect(master);
  for (const f of [69, 69.9, 138.4]) {
    const o = ctx.createOscillator();
    o.type = f > 100 ? "sine" : "triangle";
    o.frequency.setValueAtTime(f, t);
    o.frequency.linearRampToValueAtTime(f * 1.12, t + dur * 0.5);
    o.frequency.linearRampToValueAtTime(f * 0.96, end);
    o.connect(lp2);
    o.start(t);
    o.stop(end + 0.05);
  }
  lfo.start(t);
  lfo.stop(end + 0.05);
}

export const exploreSfx = {
  // 행성 고르기 — 유리잔 같은 맑은 한 번
  pick: () => { tone(1046.5, { vol: 0.035, decay: 0.45 }); tone(1568, { vol: 0.012, decay: 0.3, at: 0.01 }); },
  // 비행 중 엔진(초)
  engine: (sec) => engine(sec),
  // 탐사 광선 — 위로 훑어 올라가는 소리 + 맑은 두 음
  // 탐사 지점 고름 — 「윙」(바람 + 위로 미끄러지는 울림). 11/8 "윙 윙 윙 세번" · "뾰롱 세 번" 시도 뒤 "빌드 전 소리 나게 하고" → 원래 소리로
  scan: () => { whoosh({ from: 700, to: 3200, dur: 0.95, vol: 0.04, q: 2.2 }); tone(880, { vol: 0.02, attack: 0.05, decay: 0.9, glide: 1318.5 }); },
  // 보너스 발견 — 반짝이며 오르는 화음
  found: () => { chord([783.99, 987.77, 1318.5, 1567.98, 2093], { vol: 0.03, decay: 0.8 }, 0.06); chord([392, 587.33], { type: "triangle", vol: 0.02, attack: 0.08, decay: 1.2 }, 0); },
  // 출발 — 바람이 쓸려 올라가며 낮은 울림
  go: () => { whoosh({ from: 260, to: 2200, dur: 0.9, vol: 0.06 }); tone(110, { vol: 0.045, attack: 0.12, decay: 0.9, glide: 165 }); chord([392, 587.3], { vol: 0.018, attack: 0.05, decay: 0.7, at: 0.15 }, 0.09); },
  // 도착 — 따뜻한 화음이 천천히 퍼진다
  arrive: () => { chord([261.6, 392, 523.3, 659.3, 987.8], { type: "triangle", vol: 0.022, attack: 0.22, decay: 1.9 }, 0.07); tone(1318.5, { vol: 0.012, attack: 0.3, decay: 1.4, at: 0.35 }); },
  // 글자 — 아주 작은 톡
  type: () => tone(1760, { vol: 0.006, attack: 0.002, decay: 0.035 }),
  // 고르기 — 부드럽게 퉁
  choose: () => { tone(659.3, { type: "triangle", vol: 0.04, decay: 0.32 }); tone(987.8, { vol: 0.015, decay: 0.28, at: 0.03 }); },
  // 상자 — 반짝이는 오르는 소리
  chest: () => { chord([784, 987.8, 1174.7, 1568, 1975.5], { vol: 0.03, decay: 0.6 }, 0.075); whoosh({ from: 3000, to: 6000, dur: 0.5, vol: 0.012, q: 0.8, at: 0.05 }); },
  // 보상 한 줄 — 작은 종
  row: () => { tone(1318.5, { vol: 0.022, decay: 0.42 }); tone(1975.5, { vol: 0.008, decay: 0.3, at: 0.02 }); },  // 안 됨 — 낮게 둔탁하게
  bad: () => tone(196, { type: "triangle", vol: 0.05, attack: 0.005, decay: 0.24, glide: 140 }),
  // 항해로 들어감 / 나옴(PC LEVEL 바탕)
  //   11/7 운영자 "처음에 쨍하는 거 너무 귀아파" — 높이 쓸어 올리던 바람(1800Hz)을 낮고 작게, 화음도 한 옥타브 아래로
  enter: () => { whoosh({ from: 140, to: 620, dur: 1.1, vol: 0.03, q: 0.8 }); chord([146.8, 220, 293.7], { vol: 0.016, attack: 0.35, decay: 1.4, at: 0.25 }, 0.08); },
  exit: () => { whoosh({ from: 620, to: 140, dur: 0.8, vol: 0.026, q: 0.8 }); chord([293.7, 220], { vol: 0.013, attack: 0.08, decay: 0.7, at: 0.05 }, 0.08); },
};
