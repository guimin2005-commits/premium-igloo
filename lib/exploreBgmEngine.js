// 📌 항해 배경 음악 엔진 — 음원 파일 없이 Web Audio 로 짓는다. 다른 파일을 불러오지 않는다(미리듣기 도구 .claude/mockups/season3/bgmpreview.mjs 가 이 파일만 떼어 굽는다).
//    11/7 이력: 패드 "아숩다" → 아르페지오 "전자 피아노 소리가 너무 많아 · 몽환적이지도 않음" → "아 귀아퍼" → 오르간 "시끄러운 느낌이 아니라구" → 여백 오르간 "별로"
//    → 여섯째: 운영자 "그 몽환적인 피아노 느낌으로" — 어쿠스틱 피아노 결(전자 피아노 방울 소리 아님):
//      줄 두 가닥이 살짝 어긋난 맥놀이 · 배음은 위로 갈수록 살짝 높아지고(현의 뻣뻣함) 높은 배음부터 먼저 잦아듦 · 처음 빠르게 줄고 길게 남는 두 단 감쇠 · 소리가 갈수록 어두워짐 ·
//      페달을 밟은 채(끊지 않음) · 아주 작은 해머 소리. 느린 분산 화음 + 띄엄띄엄 선율 + 가끔 높은 한 음, 8초 어두운 잔향에 깊게. 뒤에 아주 옅은 패드.
//      선율 · 진행은 새로 지은 것(영화 음악을 옮기지 않는다). A 단조 쪽 Am9 – Fmaj7(#11) – Cmaj7 – Em9, 56 BPM, 화음 하나 = 여덟 박.
//    네 바퀴 묶음: ① 왼손 + 분산 화음 ② + 선율 ③ + 다른 선율 · 높은 한 음 ④ 숨 고르기(왼손 · 패드만)
const BPM = 56;
const BEAT = 60 / BPM;
const CHORD = BEAT * 8;
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const PROG = [
  { lh: [45, 52], arp: [59, 64, 60, 64, 59], melA: [71, 72], melB: 76, pad: [57, 60, 64] }, // Am9
  { lh: [41, 48], arp: [57, 64, 59, 64, 57], melA: [69, 71], melB: 76, pad: [57, 60, 64] }, // Fmaj7(#11)
  { lh: [48, 55], arp: [59, 64, 62, 64, 59], melA: [67, 74], melB: 71, pad: [55, 59, 64] }, // Cmaj7
  { lh: [40, 47], arp: [55, 62, 66, 62, 55], melA: [71, 67], melB: 74, pad: [55, 59, 62] }, // Em9
];

function reverbBuf(ctx, sec, decay) {
  const len = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) { lp = lp * 0.8 + (Math.random() * 2 - 1) * 0.2; d[i] = lp * Math.pow(1 - i / len, decay); } // 어두운 꼬리
  }
  return buf;
}

export function createBgm(ctx, dest) {
  const master = ctx.createGain();
  master.gain.value = 0.85; // 미리듣기 실측 최고 0.15 안팎(가벼운 판)
  const top = ctx.createBiquadFilter();
  top.type = "lowpass";
  top.frequency.value = 4200;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.ratio.value = 2;
  master.connect(top);
  top.connect(comp);
  comp.connect(dest);
  const rv = ctx.createConvolver();
  rv.buffer = reverbBuf(ctx, 5, 2.2); // 11/8 "브금이 지지직 거림" — 잔향 8초 → 5초(소리 계산이 밀리지 않게)
  const pre = ctx.createDelay(0.3);
  pre.delayTime.value = 0.06;
  const wet = ctx.createGain();
  wet.gain.value = 0.85;
  pre.connect(rv);
  rv.connect(wet);
  wet.connect(master);
  const pianoBus = ctx.createGain(), dry = ctx.createGain(), send = ctx.createGain();
  dry.gain.value = 0.55;
  send.gain.value = 1;
  pianoBus.connect(dry);
  dry.connect(master);
  pianoBus.connect(send);
  send.connect(pre);
  const padBus = ctx.createGain(), padLp = ctx.createBiquadFilter();
  padLp.type = "lowpass";
  padLp.frequency.value = 700;
  padBus.gain.value = 1;
  padBus.connect(padLp);
  padLp.connect(pre);
  const NB = (() => {
    const len = Math.floor(ctx.sampleRate * 0.03), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    return b;
  })();

  // 피아노 배음 — 한 파형에 담는다(예전엔 배음마다 발진기를 따로 둬 음 하나에 11개 → 겹치면 200개 가까이 울려 지지직거림)
  const pianoWave = ctx.createPeriodicWave(new Float32Array(9), new Float32Array([0, 1, 0.42, 0.24, 0.13, 0.08, 0.05, 0.03, 0.02]));
  // 피아노 한 음 — vel 0~1(여리게 칠수록 어둡고 작게). 줄 두 가닥(살짝 어긋난 발진기 둘)만
  function piano(m, t, vel) {
    const f0 = hz(m);
    const T1 = Math.max(1.8, Math.min(8, 8 - (m - 40) * 0.1)); // 낮은 음일수록 길게 울림
    const out = ctx.createGain(), lp = ctx.createBiquadFilter(), pan = ctx.createStereoPanner();
    out.gain.value = vel * 0.16;
    lp.type = "lowpass";
    lp.Q.value = 0.2;
    lp.frequency.setValueAtTime(700 + vel * 2600, t);
    lp.frequency.exponentialRampToValueAtTime(380 + vel * 700, t + T1 * 0.8); // 갈수록 어두워짐
    pan.pan.value = Math.max(-0.45, Math.min(0.45, (m - 62) / 40));
    out.connect(lp);
    lp.connect(pan);
    pan.connect(pianoBus);
    const end = t + T1 + 0.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + 0.006);
    g.gain.setTargetAtTime(0.38, t + 0.006, 0.16); // 처음 빠르게 줄고
    g.gain.setTargetAtTime(0.00001, t + 0.45, T1 / 6); // 길게 남는다
    g.connect(out);
    for (const k of [1 - 0.00045, 1 + 0.00045]) {
      const o = ctx.createOscillator(), sg = ctx.createGain();
      o.setPeriodicWave(pianoWave);
      o.frequency.value = f0 * k;
      sg.gain.value = 0.5;
      o.connect(sg);
      sg.connect(g);
      o.start(t);
      o.stop(end);
    }
    // 해머 — 아주 작게
    const h = ctx.createBufferSource(), hb = ctx.createBiquadFilter(), hg = ctx.createGain();
    h.buffer = NB;
    hb.type = "bandpass";
    hb.frequency.value = Math.min(2400, f0 * 3);
    hb.Q.value = 1.2;
    hg.gain.value = 0.05 * vel;
    h.connect(hb);
    hb.connect(hg);
    hg.connect(out);
    h.start(t);
  }
  // 뒤 패드 — 아주 옅게(사인 두 겹, 천천히 피고 잦아듦)
  function pad(notes, t) {
    const end = t + CHORD + 6;
    notes.forEach((m, i) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.012, t + 4);
      g.gain.setValueAtTime(0.012, t + CHORD - 1);
      g.gain.linearRampToValueAtTime(0, end);
      g.connect(padBus);
      for (const d of [-5, 5]) {
        const o = ctx.createOscillator();
        o.frequency.value = hz(m);
        o.detune.value = d + i;
        o.connect(g);
        o.start(t);
        o.stop(end + 0.1);
      }
    });
  }

  const rub = () => (Math.random() - 0.5) * 0.08; // 손으로 친 듯 살짝 어긋남
  function chord(c, t, part, cycle) {
    pad(c.pad, t);
    // 왼손 — 뿌리음, 반 박 뒤 5도
    piano(c.lh[0], t, 0.5);
    piano(c.lh[1], t + BEAT * 0.5 + rub(), 0.34);
    if (part === 3) {
      piano(c.lh[1] + 12, t + BEAT * 4 + rub(), 0.22);
      return;
    }
    // 분산 화음 — 1 · 2 · 3박, 5 · 6박
    [1, 2, 3, 5, 6].forEach((b, i) => piano(c.arp[i], t + BEAT * b + rub(), [0.3, 0.27, 0.3, 0.24, 0.21][i]));
    // 선율
    if (part === 1) {
      piano(c.melA[0], t + BEAT * 4 + rub(), 0.44);
      piano(c.melA[1], t + BEAT * 6.5 + rub(), 0.34);
    } else if (part === 2) {
      piano(c.melB, t + BEAT * 2 + rub(), 0.42);
      if ((cycle + c.melB) % 2 === 0) piano(c.melB + 12, t + BEAT * 7 + rub(), 0.17); // 가끔 높은 한 음
    }
  }

  let next = 0, step = 0;
  return {
    scheduleUntil(t, from = ctx.currentTime + 0.1) {
      if (!next) next = from;
      while (next < t) {
        const cycle = Math.floor(step / PROG.length), part = cycle % 4;
        chord(PROG[step % PROG.length], next, part, cycle);
        next += CHORD;
        step++;
      }
    },
    master,
  };
}
