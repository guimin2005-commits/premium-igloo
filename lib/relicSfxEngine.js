// 📌 유물 「사건의 지평선」 전용 효과음(2026-11-13 운영자 "전용 효과음(레벨업 / 아이콘 클릭 사운드 등)") — 음원 파일 없이 Web Audio 로. 다른 파일을 불러오지 않는다
//    (미리듣기 도구 .claude/mockups/season3/relicsfx.mjs 가 이 파일만 떼어 굽는다)
//    relicSfx(ctx, dest, name, t, { i }) — t 에 울린다. 크기는 dest(바깥 크기 칸)가 맡는다
//      levelUp 4.5초 — 카드 레벨업 연출(RelicLayers LV_MS)과 같은 시간표: 차오름(0.36~1.35) → 눌림 · 빨려 듦(1.35~1.9) → 끝점 반짝(1.9) → 빛 덩이 날아감(2.1~2.7) → 특이점 · 폭발(2.8) → 잔빛(3.3~)
//      xp · icon 카드 단추 넷(i 0~3 — 음 높이만 다름) — 11/14 A 「중력」으로 바꿈(아래 CARD) / tick 칸 고르기 / dice 주사위 / apply 적용 · 착용
const NOISE = new WeakMap();
const noiseOf = (ctx) => {
  let b = NOISE.get(ctx);
  if (!b) {
    const len = Math.floor(ctx.sampleRate * 1.5);
    b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    NOISE.set(ctx, b);
  }
  return b;
};
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// 유리 종(FM 1 : 3.5) — 처음만 반짝
function bell(ctx, out, m, t, vol, dec = 0.6, pan = 0) {
  const f = hz(m), c = ctx.createOscillator(), mo = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain(), p = ctx.createStereoPanner();
  c.frequency.value = f;
  mo.frequency.value = f * 3.5;
  mg.gain.setValueAtTime(f * 1.2, t);
  mg.gain.exponentialRampToValueAtTime(f * 0.04, t + dec * 1.2);
  mo.connect(mg);
  mg.connect(c.frequency);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.004);
  g.gain.setTargetAtTime(0.00001, t + 0.004, dec);
  p.pan.value = pan;
  c.connect(g);
  g.connect(p);
  p.connect(out);
  const end = t + dec * 6;
  c.start(t);
  mo.start(t);
  c.stop(end);
  mo.stop(end);
}
// 미끄러지는 음(사인 · 세모) — f0 → f1
function glide(ctx, out, f0, f1, t, dur, vol, type = "sine", attack = 0.02) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.setValueAtTime(vol, t + Math.max(attack, dur * 0.7));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}
// 걸러 낸 잡음(바람 · 휙) — 띠 가운데가 f0 → f1
function whoosh(ctx, out, f0, f1, t, dur, vol, q = 2.5, shape = "mid") {
  const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseOf(ctx);
  bp.type = "bandpass";
  bp.Q.value = q;
  bp.frequency.setValueAtTime(f0, t);
  bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const peak = shape === "end" ? t + dur * 0.92 : shape === "start" ? t + 0.01 : t + dur * 0.5;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, peak);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(bp);
  bp.connect(g);
  g.connect(out);
  s.start(t, Math.random() * 0.3);
  s.stop(t + dur + 0.05);
}
// 낮은 쿵(사인 뚝 떨어짐)
function boom(ctx, out, t, vol, f0 = 120, f1 = 38, dur = 1.1) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}
// 짧은 메아리 · 잔향 없이 메아리 한 줄(효과음은 짧고 또렷하게)
function echoBus(ctx, dest, time = 0.18, fbAmt = 0.32) {
  const inG = ctx.createGain(), d = ctx.createDelay(1), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain();
  d.delayTime.value = time;
  fb.gain.value = fbAmt;
  lp.type = "lowpass";
  lp.frequency.value = 3200;
  wet.gain.value = 0.5;
  inG.connect(dest);
  inG.connect(d);
  d.connect(lp);
  lp.connect(fb);
  fb.connect(d);
  lp.connect(wet);
  wet.connect(dest);
  return inG;
}

// ── 대시보드 카드 소리(2026-11-14 운영자 "카드 대시보드 효과음만 좀 아쉬워" → 세 방향 중 A 「중력」 "a ㄱ") ──
//    묵직한 저음 · 빨려 드는 바람 · 큰 울림. 시안 .claude/mockups/season3/sfx/cardSfxVariants.js A 를 옮긴 것(고칠 땐 시안부터 · relicsfx2.mjs A 로 굽기)
//    이름이 겹치지 않게 한 덩어리 안에 둔다. 크기는 굽기 실측으로 맞춘 CARD_LV(예전 유물 소리와 비슷)
const CARD = (() => {
  const NOISE = new WeakMap(), VERB = new WeakMap();
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const noiseOf = (ctx) => {
    let b = NOISE.get(ctx);
    if (!b) { const len = Math.floor(ctx.sampleRate * 2); b = ctx.createBuffer(1, len, ctx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; NOISE.set(ctx, b); }
    return b;
  };
  // 잔향 — 크기 · 밝기마다 하나씩 만들어 둔다
  const verbOf = (ctx, sec, decay, bright) => {
    let m = VERB.get(ctx); if (!m) VERB.set(ctx, (m = new Map()));
    const k = sec + "|" + decay + "|" + bright;
    if (!m.has(k)) {
      const len = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { lp = lp * (1 - bright) + (Math.random() * 2 - 1) * bright; d[i] = lp * Math.pow(1 - i / len, decay); } }
      m.set(k, buf);
    }
    return m.get(k);
  };
  // 한 번 울릴 판 — 마른 소리 + 잔향(wet)
  function bus(ctx, dest, { sec = 1.6, decay = 2.4, bright = 0.35, wet = 0.35 } = {}) {
    const dry = ctx.createGain(), cv = ctx.createConvolver(), w = ctx.createGain();
    cv.buffer = verbOf(ctx, sec, decay, bright);
    w.gain.value = wet;
    dry.connect(dest); dry.connect(cv); cv.connect(w); w.connect(dest);
    return dry;
  }
  function env(g, t, a, peak, dec, hold = 0) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + Math.max(0.002, a));
    if (hold) g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + dec);
  }
  function tone(ctx, out, { type = "sine", f, f2 = 0, t, a = 0.005, dec = 0.3, hold = 0, vol = 0.03, glide = 0, detune = 0, pan = 0, lp = 0, lp2 = 0 }) {
    const o = ctx.createOscillator(), g = ctx.createGain(); let node = o;
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + (glide || a + hold + dec));
    if (lp) { const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.setValueAtTime(lp, t); if (lp2) fl.frequency.exponentialRampToValueAtTime(lp2, t + a + hold + dec); node.connect(fl); node = fl; }
    env(g, t, a, vol, dec, hold); node.connect(g);
    if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(out); } else g.connect(out);
    o.start(t); o.stop(t + a + hold + dec + 0.05);
  }
  function bell(ctx, out, m, t, vol, dec = 0.5, ratio = 3.5, index = 1.2, pan = 0) {
    const f = hz(m), c = ctx.createOscillator(), mo = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain(), p = ctx.createStereoPanner();
    c.frequency.value = f; mo.frequency.value = f * ratio;
    mg.gain.setValueAtTime(f * index, t); mg.gain.exponentialRampToValueAtTime(f * 0.03, t + dec * 1.4);
    mo.connect(mg); mg.connect(c.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.003); g.gain.setTargetAtTime(0.00001, t + 0.003, dec);
    p.pan.value = pan; c.connect(g); g.connect(p); p.connect(out);
    c.start(t); mo.start(t); c.stop(t + dec * 6); mo.stop(t + dec * 6);
  }
  function hiss(ctx, out, { t, dur, type = "bandpass", f0, f1 = 0, q = 1, vol = 0.03, peakAt = 0.5, pan = 0 }) {
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseOf(ctx); fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.max(0.004, dur * peakAt)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g);
    if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(out); } else g.connect(out);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  const boom = (ctx, out, t, vol, f0 = 130, f1 = 36, dec = 1.2) => tone(ctx, out, { f: f0, f2: f1, glide: dec * 0.5, t, a: 0.008, dec, vol });

  // ── A 중력 ──
  const A = {
    icon(ctx, dest, t, { i = 0 }) {
      const out = bus(ctx, dest, { sec: 1.4, decay: 2.8, bright: 0.25, wet: 0.4 }), m = [62, 65, 69, 72][i % 4];
      boom(ctx, out, t, 0.11, 150, 46, 0.26);
      hiss(ctx, out, { t, dur: 0.18, f0: 3200, f1: 260, q: 1.4, vol: 0.05, peakAt: 0.08 });
      bell(ctx, out, m + 12, t + 0.012, 0.03, 0.32, 2, 0.9);
      tone(ctx, out, { type: "triangle", f: hz(m - 12), t: t + 0.01, a: 0.004, dec: 0.22, vol: 0.03, lp: 900 });
    },
    xp(ctx, dest, t) {
      const out = bus(ctx, dest, { sec: 1.8, decay: 2.6, bright: 0.3, wet: 0.45 });
      tone(ctx, out, { f: hz(69), f2: hz(81), t, a: 0.2, dec: 0.04, vol: 0.028 }); // 빨려 드는 오름
      hiss(ctx, out, { t, dur: 0.24, type: "highpass", f0: 900, f1: 5000, q: 0.7, vol: 0.03, peakAt: 0.95 });
      boom(ctx, out, t + 0.22, 0.07, 120, 50, 0.3);
      bell(ctx, out, 81, t + 0.22, 0.03, 0.4, 2, 0.8, -0.2);
      bell(ctx, out, 88, t + 0.3, 0.022, 0.5, 2, 0.8, 0.2);
    },
    levelUp(ctx, dest, t) {
      const out = bus(ctx, dest, { sec: 3.2, decay: 2.2, bright: 0.22, wet: 0.5 });
      // ① 차오름 — 두 톱니 음이 낮은 데서 올라가며 걸러진 소리가 열림 + 바람
      for (const d of [-9, 9]) tone(ctx, out, { type: "sawtooth", f: 82, f2: 330, glide: 1.0, t: t + 0.36, a: 0.95, dec: 0.06, vol: 0.016, detune: d, lp: 260, lp2: 2600 });
      hiss(ctx, out, { t: t + 0.36, dur: 1.0, type: "highpass", f0: 400, f1: 6000, q: 0.6, vol: 0.026, peakAt: 0.97 });
      // ② 눌림 · 빨려 듦 — 음이 깊이 떨어지고 바람이 말려 듦
      tone(ctx, out, { type: "sawtooth", f: 330, f2: 41, glide: 0.5, t: t + 1.36, a: 0.01, dec: 0.5, vol: 0.022, lp: 2400, lp2: 140 });
      hiss(ctx, out, { t: t + 1.32, dur: 0.6, f0: 4200, f1: 180, q: 1.1, vol: 0.045, peakAt: 0.1 });
      // ③ 끝점 반짝
      bell(ctx, out, 93, t + 1.92, 0.022, 0.18, 3.5, 1);
      // ④ 빛 덩이 — 높아지는 바람 + 떨리는 높은 음
      hiss(ctx, out, { t: t + 2.06, dur: 0.7, f0: 500, f1: 5200, q: 2.4, vol: 0.04, peakAt: 0.92 });
      tone(ctx, out, { f: 1046, f2: 2093, glide: 0.7, t: t + 2.05, a: 0.6, dec: 0.08, vol: 0.01 });
      // ⑤ 폭발 — 큰 저음 + 터지는 잡음 + 넓은 화음(D)
      boom(ctx, out, t + 2.79, 0.17, 140, 32, 1.8);
      hiss(ctx, out, { t: t + 2.79, dur: 1.1, type: "lowpass", f0: 7000, f1: 400, q: 0.5, vol: 0.07, peakAt: 0.02 });
      [38, 45, 50, 54, 57, 62].forEach((m, k) => { for (const d of [-7, 7]) tone(ctx, out, { type: "sawtooth", f: hz(m), t: t + 2.8, a: 0.01, dec: 2.2, vol: 0.011, detune: d + k, lp: 3000, lp2: 500, pan: (k - 2.5) * 0.12 }); });
      // ⑥ 잔빛 — 위로 흩어지는 종
      [86, 90, 93, 98, 102].forEach((m, k) => bell(ctx, out, m, t + 3.3 + k * 0.11, 0.016, 0.4, 3.5, 1, k % 2 ? 0.4 : -0.4));
    },
  };
  return A;
})();
const CARD_LV = { icon: 0.55, xp: 0.55, levelUp: 0.78 };
const viaCard = (name) => (ctx, dest, t, opts = {}) => { const g = ctx.createGain(); g.gain.value = CARD_LV[name]; g.connect(dest); CARD[name](ctx, g, t, opts); };

const SFX = {
  // 대시보드 카드 — 레벨업(4.5초 · 카드 레벨업 연출 시간표) · XP · 카드 단추 넷(i 0~3)
  levelUp: viaCard("levelUp"),
  xp: viaCard("xp"),
  icon: viaCard("icon"),
  // 커스텀 창(11/13 그대로)
  tick(ctx, dest, t) {
    bell(ctx, dest, 93, t, 0.016, 0.05);
    glide(ctx, dest, 1400, 900, t, 0.06, 0.008, "sine", 0.003);
  },
  dice(ctx, dest, t) {
    for (let k = 0; k < 4; k++) bell(ctx, dest, 84 + Math.floor(Math.random() * 10), t + k * 0.065, 0.016, 0.06, (k % 2 ? 0.3 : -0.3));
  },
  apply(ctx, dest, t) {
    const out = echoBus(ctx, dest, 0.2, 0.3);
    whoosh(ctx, out, 300, 2600, t, 0.42, 0.04, 2, "end");
    glide(ctx, out, 110, 220, t, 0.42, 0.03, "triangle", 0.3);
    [74, 81, 86].forEach((m, k) => bell(ctx, out, m, t + 0.42 + k * 0.02, 0.026, 0.5, (k - 1) * 0.3));
    boom(ctx, out, t + 0.42, 0.06, 110, 45, 0.6);
  },
};
export const RELIC_SFX = Object.keys(SFX);
export function relicSfx(ctx, dest, name, t = ctx.currentTime, opts = {}) {
  const f = SFX[name];
  if (f) f(ctx, dest, t, opts);
}
