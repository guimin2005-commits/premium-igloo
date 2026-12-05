// 📌 보스 「문지기」 배경 음악 엔진 — 음원 파일 없이 Web Audio 로 짓는다(미리듣기 .claude/mockups/season3/bossbgmpreview.mjs 가 이 파일만 떼어 굽는다 — createBgm 같은 이름)
//    11/16 이력: 신스 판 "왕~~ · 하모니카" 반려 → 오케스트라 → "우주느낌 빼" → "슈베르트의 마왕 같은 느낌"(⚠ 방향 = 클래식 · 마왕 분위기, 이미 알려 준 것 — 다시 묻지 말 것)
//      → 셋잇단 같은 음 옥타브 연타 + 치솟는 동기 판 "걍 베꼈잖아" 반려(대표 음형 금지) → 탄식 베이스 판 "안 긴박" → 영화식 16분 몰아치기 판 "보스전이랑 하나도 안 어울려"
//    → 낭만파 피아노가 이끄는 결(마왕처럼 피아노가 몰아치는 극적인 가곡 반주 느낌, 음형은 새로):
//      왼손 = 셋잇단 분산 화음이 파도처럼 오르내림(같은 음 연타 아님) · 오른손 = 옥타브 선율(새로 지음) · 감7 화음 부딪힘
//      · 네 마디마다 높은 외침이 반음씩 올라감(긴장이 차오름) · 현 · 팀파니 · 호른이 받침 · 눈 단계 「우」 합창(사인)
//    → "좀 뾰뵤봉 하는 느낌 쓰지마 · 전자피아노 같은 거" — 피아노를 빼고 전부 현악 · 금관으로(⚠ 톡 튀는 종 · 피아노 결 금지)
//    E 단조 150 BPM. ⚠ 빠른 거름 쓸기 · 좁은 소리 띠(「왕」 · 하모니카) · 우주 느낌 · 영화식 16분 현 몰아치기 금지
//    단계 — setLevel(0~3, eye): 0 시작(왼손 파도) · 1 기함(+ 선율 · 팀파니 · 낮은 현) · 2 함교 붕괴 · 눈뜸(+ 현 트레몰로 · 호른 · 외침) · 3 지평선 붕괴(+ 감7 강타 · 팀파니 굴림 · 금관)
const BPM = 150;
const BEAT = 60 / BPM, BAR = BEAT * 4, TRI = BEAT / 3;
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
// 여덟 마디 — 왼손 화음(낮은 뿌리부터 위로) · 현 화음
const PROG = [
  { lh: [40, 47, 52, 55, 59], str: [64, 67, 71] }, // Em
  { lh: [36, 43, 48, 52, 55], str: [64, 67, 72] }, // C
  { lh: [33, 40, 45, 48, 52], str: [64, 69, 72] }, // Am
  { lh: [35, 42, 47, 51, 57], str: [63, 66, 69] }, // B7
  { lh: [40, 47, 52, 55, 59], str: [64, 67, 71] }, // Em
  { lh: [39, 45, 48, 51, 54], str: [63, 66, 69, 72] }, // D♯dim7 — 부딪힘
  { lh: [36, 45, 48, 52, 57], str: [64, 69, 72] }, // Am/C
  { lh: [35, 42, 47, 51, 57], str: [63, 66, 69] }, // B7
];
// 왼손 파도 — 한 박 셋잇단(화음 번호), 네 박: 오르고 · 내리고 · 오르고 · 넘어감
const WAVE = [[0, 1, 2], [3, 4, 3], [2, 1, 2], [3, 2, 1]];
// 오른손 선율 — 여덟 마디(마디마다 [음, 셋잇단 칸 수] …, 0 은 쉼), 옥타브로 친다
const MEL = [
  [[71, 6], [72, 3], [71, 3]], [[76, 9], [74, 3]],
  [[72, 3], [71, 3], [69, 6]], [[71, 9], [0, 3]],
  [[71, 3], [76, 3], [79, 6]], [[78, 6], [75, 6]],
  [[76, 3], [72, 3], [69, 3], [72, 3]], [[71, 12]],
];

function reverbBuf(ctx, sec, decay) {
  const len = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { lp = lp * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = lp * Math.pow(1 - i / len, decay); } }
  return buf;
}

export function createBgm(ctx, dest, opts = {}) {
  const master = ctx.createGain();
  master.gain.value = 1.0;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.ratio.value = 2.5; comp.attack.value = 0.01; comp.release.value = 0.25;
  const top = ctx.createBiquadFilter(); top.type = "lowpass"; top.frequency.value = 7000;
  master.connect(top); top.connect(comp); comp.connect(dest);
  const rv = ctx.createConvolver(); rv.buffer = reverbBuf(ctx, 2.8, 2.4);
  const wet = ctx.createGain(); wet.gain.value = 0.5; rv.connect(wet); wet.connect(master);
  const send = (node, amt) => { const g = ctx.createGain(); g.gain.value = amt; node.connect(g); g.connect(rv); };
  let noise = null;
  const nbuf = () => { if (noise) return noise; const len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; return (noise = b); };

  let level = 0, eye = false;
  const levelAt = opts.levelAt || (() => ({ level, eye }));
  const env = (g, t, a, peak, hold, rel) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + a + hold); g.gain.linearRampToValueAtTime(0.0001, t + a + hold + rel); };
  const vibrato = (t, dur, depth = 7, rate = 5, delay = 0.35) => { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = rate; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(depth, t + delay + 0.3); l.connect(lg); l.start(t); l.stop(t + dur + 0.6); return lg; };

  // ── 활 현 한 음 — 셋잇단 파도 · 선율용(톱니 셋, 부드럽게 들어가 활처럼 이어짐 — 종 · 피아노처럼 톡 튀지 않음) ──
  function bowed(m, t, vel, len, cut = 1500) {
    const g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = cut + vel * 700; lp.Q.value = 0.4;
    const a = Math.min(0.045, len * 0.3);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 * vel, t + a); g.gain.setValueAtTime(0.05 * vel, t + Math.max(a, len - 0.05)); g.gain.linearRampToValueAtTime(0.0001, t + len + 0.06);
    for (const det of [-6, 6]) { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = hz(m); o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + len + 0.1); }
    lp.connect(g); g.connect(master); send(g, 0.45);
  }
  // 현악 합주 · trem 이면 트레몰로
  function strings(t, dur, notes, { vol = 0.025, cut = 2600, attack = 0.25, trem = 0 } = {}) {
    const g = ctx.createGain(), lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = cut; lp.Q.value = 0.5; hp.type = "highpass"; hp.frequency.value = 110;
    env(g, t, attack, vol, Math.max(0, dur - attack - 0.25), 0.4);
    const vib = vibrato(t, dur);
    let out = g;
    if (trem) { const tg = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = trem; lg.gain.value = 0.5; tg.gain.value = 0.5; l.connect(lg); lg.connect(tg.gain); l.start(t); l.stop(t + dur + 1); g.connect(tg); out = tg; }
    for (const m of notes) for (const det of [-9, 0, 9]) { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = hz(m); o.detune.value = det; vib.connect(o.detune); o.connect(lp); o.start(t); o.stop(t + dur + 0.8); }
    lp.connect(hp); hp.connect(g); out.connect(master); send(out, 0.6);
  }
  function horn(t, dur, notes, vol = 0.04) {
    const g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1150; lp.Q.value = 0.4;
    env(g, t, Math.min(0.12, dur * 0.3), vol, Math.max(0, dur - 0.25), 0.25);
    const vib = vibrato(t, dur, 5, 4.5, 0.3);
    for (const m of notes) for (const [type, det, k] of [["sawtooth", -5, 1], ["sawtooth", 5, 1], ["triangle", 0, 1.4]]) { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = type; o.frequency.value = hz(m); o.detune.value = det; og.gain.value = k; vib.connect(o.detune); o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 0.4); }
    lp.connect(g); g.connect(master); send(g, 0.55);
  }
  function timp(t, m, v = 1, len = 0.9) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.setValueAtTime(hz(m) * 1.03, t); o.frequency.exponentialRampToValueAtTime(hz(m), t + 0.07);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3 * v, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(master); send(g, 0.5);
    const n = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), ng = ctx.createGain(); n.buffer = nbuf(); lp.type = "lowpass"; lp.frequency.value = 750; ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(0.1 * v, t + 0.003); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); n.connect(lp); lp.connect(ng); ng.connect(master);
    o.start(t); n.start(t, Math.random()); o.stop(t + len + 0.1); n.stop(t + 0.15);
  }
  function cymbal(t, dur, swell) {
    const n = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = nbuf(); n.loop = true; hp.type = "highpass"; hp.frequency.value = 5000;
    if (swell) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.05); }
    else { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
    n.connect(hp); hp.connect(g); g.connect(master); send(g, 0.6); n.start(t, Math.random()); n.stop(t + dur + 0.1);
  }
  function choir(t, dur, notes) {
    const g = ctx.createGain(); env(g, t, 0.6, 0.026, Math.max(0, dur - 1), 0.6);
    const vib = vibrato(t, dur, 9, 5, 0.5);
    for (const m of notes) for (const det of [-8, 0, 8]) { const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = hz(m); o.detune.value = det; vib.connect(o.detune); o.connect(g); o.start(t); o.stop(t + dur + 0.8); }
    g.connect(master); send(g, 1);
  }

  // ── 한 마디 짓기 ──
  let barNo = 0, next = null, cry = 0;
  function bar(t) {
    const { level: lv, eye: ey } = levelAt(t), cyc = barNo % 8, ch = PROG[cyc];
    // 왼손 파도 — 셋잇단 분산 화음(마디 첫 음은 한 옥타브 아래로 깊게)
    const lhv = lv === 0 ? 0.6 : lv === 1 ? 0.72 : 0.85;
    WAVE.forEach((grp, b) => grp.forEach((k, j) => { const i = b * 3 + j; bowed(ch.lh[k], t + i * TRI, lhv * (j === 0 ? 1 : 0.8), TRI * 1.05, 1200); }));
    strings(t, BAR, [ch.lh[0] - 12], { vol: 0.03 * lhv, cut: 700, attack: 0.08 }); // 콘트라베이스 깊게
    if (lv >= 1) {
      // 오른손 선율 — 옥타브로(위 음 + 한 옥타브 아래)
      let k = 0; for (const [m, n] of MEL[cyc]) { if (m) { const v = lv >= 2 ? 0.95 : 0.85; strings(t + k * TRI, n * TRI, [m, m - 12], { vol: 0.03 * v, cut: 3600, attack: 0.05 }); } k += n; }
      strings(t, BAR, [ch.lh[0], ch.lh[0] + 12], { vol: 0.022, cut: 900, attack: 0.2 }); // 낮은 현
      timp(t, ch.lh[0] + 12, 0.9);
      if (cyc === 3 || cyc === 7) timp(t + BEAT * 3, ch.lh[0] + 12, 0.7, 0.5);
    }
    if (lv >= 2) {
      strings(t, BAR, ch.str, { vol: 0.02, cut: 3200, attack: 0.15, trem: 12 });
      let k = 0; for (const [m, n] of MEL[cyc]) { if (m) horn(t + k * TRI, n * TRI - 0.03, [m - 12], lv >= 3 ? 0.04 : 0.032); k += n; }
      // 외침 — 네 마디마다 높은 옥타브 두 음이 반음씩 올라감
      if (cyc === 3 || cyc === 7) { const c = 79 + (cry % 6); cry++; strings(t + BEAT * 2, BEAT * 2, [c, c - 12], { vol: 0.03, cut: 4500, attack: 0.04 }); strings(t + BEAT * 2, BEAT * 2, [c + 1], { vol: 0.012, cut: 4500, attack: 0.3 }); }
      if (cyc === 7) cymbal(t, BAR, true);
      if (cyc === 0) cymbal(t, 1.8, false);
    }
    if (lv >= 3) {
      // 감7 강타 · 팀파니 굴림
      if (cyc === 5 || cyc === 1) { strings(t, BEAT * 1.2, [...ch.str, ...ch.str.map((m) => m - 12)], { vol: 0.03, cut: 3800, attack: 0.02 }); horn(t, BEAT * 1.5, ch.str.map((m) => m - 12), 0.05); }
      for (let i = 0; i < 6; i++) timp(t + BEAT * 2 + i * TRI, ch.lh[0] + 12, 0.35 + i * 0.08, 0.3);
    }
    if (ey && cyc % 2 === 0) choir(t, BAR * 2, [ch.str[0] + 12, ch.str[2]]);
    barNo++;
  }
  return {
    setLevel(lv, ey = false) { level = lv; eye = ey; },
    scheduleUntil(until, start = ctx.currentTime + 0.1) {
      if (next == null) next = start;
      while (next < until) { bar(next); next += BAR; }
    },
  };
}
