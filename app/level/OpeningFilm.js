"use client";
// 📌 2026-12-30 시즌 3 시작 영상 — 운영자 "시즌 3 딱 시작하고 system : level 들어가면 이 영상이 나오게 하고 항해로 갈 수 있게 유도 … 항해를 들어가면 딱 프롤로그 글 보이게" · "소리도 좀 적당히 줄이고"
//    항해 프롤로그 「끊기지 않은 신호」 앞에 붙는 32초 애니(원본 · 다시 굽기: .claude/mockups/season3/anime). 언제 트는지는 app/level/page.js opening 설명(계정당 한 번 · 서버가 정한다)
//    차례: (소리가 막혀 있으면 「재생」 단추부터) → 영상 → 끝 장면. 오른쪽 위 「건너뛰기」 · Esc 는 끝 장면으로
//    📌 끝 장면(12/30 운영자 "아예 화면이 어두워졌다가 시즌3 로고 나오면서 아래 항해를 시작하시겠습니까? 예 가 뜨면 좋겠음 · 한글자 한글자가 나오면서" · "건너뛰기를 해도 … 볼 수 있게")
//       영상은 마지막 등불까지 꺼지며 끝난다(건너뛰면 그 자리에서 어둠으로 꺼진다) → 어두운 채 잠깐 → 시즌 3 로고가 떠오르고 → 그 아래 글이 한 글자씩 → 「예」.
//       단추 상자 · 「닫기」는 없다(처음 판의 하늘색 단추 줄은 "아쉬움"). 항해로 안 가고 닫는 길은 Esc 뿐. 항해가 닫혀 있으면(관리자 미리보기) 글 없이 「닫기」
//    「예」 — onGo 로 항해를 열고, 항해 첫 화면(프롤로그 글)이 서면(landed) 그때 걷힌다 — 대시보드가 빠지는 모습 없이 바로 프롤로그로
//    📌 그림과 소리를 따로 튼다 — <video> 는 늘 소리 없이(muted) 그림만, 소리(.mp3)는 풀어서 효과음 칸(lib/sfx sfxOut)으로.
//       그래야 LEVEL ♪ 「효과음」 크기 · 끄기를 아이폰에서도 따르고(아이폰은 <video> 크기를 못 바꾼다), 안드로이드에서 듣던 다른 앱 음악을 끊지 않는다(lib/levelBgm 과 같은 까닭).
//       소리는 그림 시각(video.currentTime)에 맞춰 붙이고, 멈추면(버퍼링 · 다른 탭) 같이 멈췄다가 그 자리부터 다시 붙는다
//    파일(public/video): s3-opening-12.mp4 그림만(소리 줄 없음) · -bgm.mp3 소리 · -poster.jpg 「재생」 뒤 그림. 다시 구우면 이름의 번호를 올린다(주소가 같으면 예전 파일이 남는다)
//    📌 소리 = 디스코드 티저와 같은 믹스(12/30 운영자 "사이트에도 동일하게 올리고") — 효과음(원본의 절반 크기) + 브금 「Apex of the Eclipse」.
//       첫 신호부터 점점 커지고 발진에 터져, 28.6초 마지막 화음 뒤 잔향이 화면과 함께 사라진다. 만든 곳 · 다시 만드는 법: .claude/mockups/season3/anime/teaser-bgm/README.txt
//       효과음만 든 예전 소리는 s3-opening-12.mp3 로 남겨 뒀다 — 되돌릴 땐 SOUND 를 그 파일로, VOL 을 0.36 으로
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { playTone, sfxMuted, sfxOut } from "@/lib/sfx";
import { exploreSfx } from "@/lib/exploreSfx";
import { soundOpen } from "@/lib/music";

const FILM = "/video/s3-opening-12";
const SOUND = "/video/s3-opening-12-bgm.mp3";
const FW = 1280, FH = 720;
// 소리 크기 — 효과음이 브금을 넣기 전(효과음만 든 파일에 0.36)과 같은 크기로 들리는 값. 이 파일엔 효과음이 절반 크기로 섞여 있어 두 배쯤이다.
//    효과음 7칸(기본)에서 이 값 그대로, 칸을 바꾸면 따라간다. 크기를 고칠 땐 이 값만
const VOL = 0.71;
// 끝 장면 — 로고가 바뀌면 이 파일만 바꾼다(가로세로 비가 달라지면 LW · LH 도). 투명 바탕 · 가장자리는 빛이 네모로 끊기지 않게 흐려 둔 것
const LOGO = "/banners/season3-logo.webp";
const LW = 1280, LH = 406; // 12/31 「SEASON 3」 글자를 뺀 로고(만든 곳 .claude/mockups/season3-logo/logo-film2.mjs)
const ASK = "항해를 시작하시겠습니까?";
const DARK_MS = 450; // 영상이 어둠으로 꺼지는 시간(끝까지 봤으면 영상이 이미 어둡다)
const HOLD_MS = 550; // 어두운 채로 더 머무는 시간
const LOGO_MS = 1100; // 로고가 떠오르는 시간
const ASK_AT = 800; // 로고가 뜨기 시작하고 이만큼 뒤부터 글을 찍는다
const LOGO_WAIT = 2500; // 로고 그림이 늦게 오면 이만큼까지만 기다리고 글로 넘어간다
const TYPE_MS = 75; // 한 글자(프롤로그 글보다 느리게 — 한 줄뿐이라 빨리 찍으면 한꺼번에 뜬 것처럼 보인다)
const YES_AT = 380; // 글이 다 찍히고 이만큼 뒤 「예」
const TAP_MS = 280; // 「예」가 뜬 직후의 헛누름은 받지 않는다
const OUT_MS = 350; // 걷히는 시간
const GO_MAX = 7000; // 「항해 시작」 뒤 항해 첫 화면을 이만큼 기다리고도 안 서면 그냥 걷는다
// 바탕 = 영상 첫 장 · 끝 장 색 — 화면비가 달라 생기는 위아래(양옆) 띠가 장면과 이어지고, 끝 장면의 어둠도 이 색이다. 「재생」 단추는 항해 화면 색(ExploreWindow SP)
// 📌 뿌리(.s3film)는 뜰 때 투명도를 건드리지 않는다(바탕색만 스며든다) — ScrollLock 이 뜬 순간의 opacity 로 뒤 화면을 잠글지 정해서, 0 에서 시작하면 뒤 화면이 굴러간다
const CSS = `
.s3film { position: fixed; inset: 0; z-index: 600; overflow: hidden; background: #06040e; user-select: none; -webkit-user-select: none; animation: s3filmBg .3s ease-out; }
.s3film.out { opacity: 0; transition: opacity ${OUT_MS}ms ease-in; pointer-events: none; }
.s3film-box { position: absolute; overflow: hidden; animation: s3filmIn .3s ease-out; }
.s3film-box.off { opacity: 0; transition: opacity ${DARK_MS}ms ease; }
.s3film-box > video, .s3film-box > img, .s3film-box > i { position: absolute; left: 0; top: 0; width: 100%; height: 100%; display: block; }
.s3film-box > video, .s3film-box > img { object-fit: contain; }
.s3film-box > img, .s3film-box > i { opacity: 0; transition: opacity .4s ease; pointer-events: none; }
.s3film-box > i { background: rgba(6,4,14,.46); }
.s3film-box > .on { opacity: 1; }
.s3film button { font-family: inherit; -webkit-tap-highlight-color: transparent; }
.s3film-main { height: 52px; width: 180px; padding: 0; border: 0; background: #7fe9ff; color: #06101e; font-size: 17px; line-height: 24px; font-weight: 900; cursor: pointer; clip-path: polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px); transition: background-color .15s; }
.s3film-main:hover { background: #b0f2ff; }
.s3film-skip { position: absolute; right: 18px; top: 14px; height: 44px; padding: 0 10px; display: flex; align-items: center; gap: 6px; border: 0; background: none; color: #93a6cf; font-size: 14px; line-height: 20px; font-weight: 800; cursor: pointer; transition: color .15s; }
.s3film-skip:hover { color: #e6efff; }
.s3film-row { position: absolute; display: flex; align-items: center; gap: 4px; animation: s3filmUp .4s ease .15s both; }
.s3film-end { position: absolute; display: flex; flex-direction: column; align-items: center; pointer-events: none; }
.s3film-end > * { flex: none; }
.s3film-logo { display: block; opacity: 0; transition: opacity ${LOGO_MS}ms ease-out; }
.s3film-logo.on { opacity: 1; }
.s3film-q { margin: 0; color: #ece7f5; font-weight: 800; white-space: nowrap; text-align: center; transition: opacity .25s ease; }
.s3film-q.done { opacity: .42; }
.s3film-q > .rest { visibility: hidden; }
.s3film-yes { min-width: 96px; padding: 0 28px; display: inline-flex; align-items: center; justify-content: center; border: 0; background: none; color: #fff8e7; font-weight: 900; cursor: pointer; visibility: hidden; pointer-events: auto; transition: color .15s; }
.s3film-yes.on { visibility: visible; animation: s3filmIn .3s ease-out; }
.s3film-yes > span { position: relative; display: block; }
.s3film-yes > span > i { position: absolute; right: 100%; top: 50%; width: 0; height: 0; margin: -6px 10px 0 0; border-left: 9px solid #f3c56b; border-top: 6px solid transparent; border-bottom: 6px solid transparent; animation: s3filmBlink 1.1s steps(1) infinite; }
.s3film-yes:hover, .s3film-yes:focus-visible, .s3film-yes.done { color: #ffd98c; }
.s3film-yes.done { cursor: default; }
.s3film-yes.done > span > i { animation: none; }
.s3film-load { position: absolute; left: 0; right: 0; margin: 0; text-align: center; color: #93a6cf; font-size: 14px; line-height: 20px; font-weight: 800; pointer-events: none; animation: s3filmIn .3s ease-out; }
.s3film button:focus-visible { outline: 2px solid rgba(255,255,255,.6); outline-offset: 3px; }
@keyframes s3filmIn { from { opacity: 0; } }
@keyframes s3filmBg { from { background-color: rgba(6,4,14,0); } }
@keyframes s3filmUp { from { opacity: 0; translate: 0 6px; } }
@keyframes s3filmBlink { 50% { opacity: 0; } }
@media (max-width: 639px) { .s3film-skip { right: 6px; top: 6px; } }
@media (prefers-reduced-motion: reduce) { .s3film, .s3film * { animation: none !important; transition: none !important; } }
`;
const calm = () => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 소리 길이 열려 있나 — 닫힌 채(브라우저가 막음) 걸어 둔 소리는 열리는 순간 한꺼번에 쏟아지므로, 끝 장면의 톡 소리 · 키로 낸 소리는 열려 있을 때만 낸다
const ctxOn = () => playTone.ctx?.state === "running";
// 소리가 스피커에 닿기까지 걸리는 시간(블루투스는 0.2초쯤) — 그만큼 앞선 자리부터 틀어 그림과 맞춘다
const lagOf = (ctx) => Math.min(0.3, Math.max(0, (Number(ctx.outputLatency) || 0) + (Number(ctx.baseLatency) || 0)));

export default function OpeningFilm({ canGo = false, landed = false, onSeen, onGo, onClose }) {
  const rootRef = useRef(null);
  const videoRef = useRef(null);
  const yesRef = useRef(null);
  const [box, setBox] = useState(null); // 화면 크기 { W, H }
  // boot 소리를 낼 수 있는지 묻는 0.25초 → (막혔으면 call 「재생」) → play → end 끝 장면(어둠 → 로고 → 글 → 「예」) → (go 항해 첫 화면을 기다림) → out
  const [phase, setPhase] = useState("boot");
  const phaseRef = useRef("boot");
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  const [rolling, setRolling] = useState(false); // 그림이 실제로 돌고 있나(아니면 받는 중)
  // 같은 값을 소리 쪽이 바로 읽게 — playing ~ waiting · pause · ended 사이만 참. play() 직후나 받는 중에는 paused 가 거짓이어도 그림은 서 있다(그때 소리를 붙이면 첫 소리가 두 번 나거나 멈춘 그림 밑에서 소리만 돈다)
  const rollRef = useRef(false);
  const [slow, setSlow] = useState(false);
  // 끝 장면 차례 — 0 어두워짐 · 1 로고가 떠오름 · 2 글을 찍는 중 · 3 「예」가 떠서 누를 수 있음
  const [step, setStep] = useState(0);
  const stepRef = useRef(0);
  useEffect(() => {
    stepRef.current = step;
  }, [step]);
  const [typed, setTyped] = useState(0); // 찍힌 글자 수
  const [logoOk, setLogoOk] = useState(false); // 로고 그림을 받았나(받은 뒤에 떠오르기 시작)
  const [logoBad, setLogoBad] = useState(false); // 못 받았으면 로고 없이 글만
  const okAt = useRef(0); // 이 시각부터 「예」를 받는다
  const [went, setWent] = useState(false); // 「예」를 눌렀다(고른 표시)
  const ask = canGo ? ASK : ""; // 항해가 닫혀 있으면(관리자 미리보기) 물을 것이 없다 — 「닫기」만
  const [poster, setPoster] = useState(0); // 「재생」 뒤 그림 — 0 없음 · 1 보임(누른 뒤 첫 장이 돌 때까지) · 2 걷힘
  // 데이터 절약 · 움직임 줄이기 — 저절로 틀지 않고 「재생」부터. 절약이면 누르기 전엔 영상 · 소리를 받지도 않는다
  const [mode] = useState(() => {
    let save = false;
    try {
      save = !!navigator.connection?.saveData;
    } catch {}
    return { save, manual: save || calm() };
  });
  const alive = useRef(true);
  const seen = useRef(false);
  const waitShow = useRef(false);
  const cbs = useRef({ onSeen, onGo, onClose });
  useEffect(() => {
    cbs.current = { onSeen, onGo, onClose };
  });

  // ── 소리 — 풀어 둔 한 곡을 그림 시각에 맞춰 효과음 칸으로 ──
  const snd = useRef({ buf: null, src: null, gain: null, at: 0, off: 0, ready: null });
  const stopSound = useCallback((fade = 0.08) => {
    const a = snd.current, ctx = playTone.ctx;
    if (!a.src || !ctx) return;
    const src = a.src, gain = a.gain;
    a.src = null;
    a.gain = null;
    try {
      const t = ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
      gain.gain.linearRampToValueAtTime(0.0001, t + fade);
      src.stop(t + fade + 0.02);
    } catch {}
    setTimeout(() => {
      try {
        src.disconnect();
        gain.disconnect();
      } catch {}
    }, (fade + 0.2) * 1000);
  }, []);
  const startSound = useCallback(() => {
    const v = videoRef.current, a = snd.current, ctx = playTone.ctx;
    // 📌 소리가 막힌 컨텍스트에는 걸지 않는다 — 걸어 두면 풀리는 순간 그림과 어긋난 채 쏟아진다. 그림이 서 있을 때도(rollRef) 걸지 않는다
    if (!v || !a.buf || !ctx || ctx.state !== "running" || !rollRef.current || v.paused || v.ended || phaseRef.current !== "play") return;
    stopSound(0.03);
    const off = v.currentTime + lagOf(ctx);
    if (off >= a.buf.duration - 0.05) return;
    try {
      const g = ctx.createGain(), s = ctx.createBufferSource(), t = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(VOL, t + 0.04);
      s.buffer = a.buf;
      s.connect(g);
      g.connect(sfxOut(ctx));
      s.start(0, Math.max(0, off));
      a.src = s;
      a.gain = g;
      a.at = t;
      a.off = Math.max(0, off);
    } catch {}
  }, [stopSound]);
  const loadSound = useCallback(async () => {
    if (sfxMuted()) return; // 효과음을 꺼 둔 사람은 받지도 않는다
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!playTone.ctx) playTone.ctx = new Ctx();
      const ctx = playTone.ctx;
      const r = await fetch(SOUND);
      if (!r.ok) return;
      const raw = await r.arrayBuffer();
      const buf = await new Promise((ok, no) => {
        const p = ctx.decodeAudioData(raw, ok, no); // 옛 사파리는 콜백만 받는다
        p?.then?.(ok, no);
      });
      if (!alive.current) return;
      snd.current.buf = buf;
      startSound(); // 그림이 먼저 돌고 있었으면 그 자리부터 붙는다
    } catch {}
  }, [startSound]);

  // 소리 길이 닫혀 있으면 다시 연다 — 돌아왔을 때 · 화면을 눌렀을 때(아이폰은 전화 · 앱 전환 뒤 닫힌 채 남기도 한다). 열리면 그 자리부터 붙는다
  const wake = useCallback(() => {
    try {
      const ctx = playTone.ctx;
      if (ctx && ctx.state !== "running" && snd.current.buf) ctx.resume().then(() => startSound(), () => {});
    } catch {}
  }, [startSound]);

  // ── 차례 ──
  const begin = useCallback((tap) => {
    const v = videoRef.current;
    if (!v) return;
    phaseRef.current = "play";
    setPhase("play");
    // 누름 안에서 바로 — 기다렸다 부르면 아이폰이 「누른 것」으로 쳐 주지 않는다. 소리 길이 열리면 그 자리부터 붙는다
    if (tap) {
      try {
        const ctx = playTone.ctx;
        if (ctx && ctx.state !== "running") ctx.resume().then(() => startSound(), () => {});
      } catch {}
    }
    v.muted = true;
    let p;
    try {
      p = v.play();
    } catch {
      p = Promise.reject();
    }
    // 저절로는 못 트는 기기(아이폰 저전력 등) — 「재생」 단추부터. 누르고도 안 되면 영상 오류(onError)가 끝 장면으로 넘긴다
    p?.catch?.((e) => {
      if (!alive.current || phaseRef.current !== "play" || v.error) return;
      if (tap || e?.name === "AbortError") return; // AbortError = 트는 중에 우리가 멈춤(다른 탭으로 감) — 돌아오면 이어서 튼다
      phaseRef.current = "call";
      setPoster(1);
      setPhase("call");
    });
  }, [startSound]);
  // 끝 장면으로 — 끝까지 봤든(영상이 끝남) 건너뛰었든 같은 길. 영상을 세우고(건너뛴 자리의 그림은 어둠으로 꺼진다 — .s3film-box.off) 차례는 아래 「끝 장면 차례」가 잇는다
  //    ok false = 영상을 못 틀었다(파일 오류) — 끝 장면은 그대로 보이고 봤다고 적지 않는다(다음에 들어오면 다시 튼다)
  const finish = useCallback((ok = true) => {
    if (phaseRef.current === "end" || phaseRef.current === "go" || phaseRef.current === "out") return;
    phaseRef.current = "end";
    try {
      videoRef.current?.pause();
    } catch {}
    // 건너뛴 자리의 소리도 그림과 같은 시간(DARK_MS)에 걸쳐 꺼진다 — 달리던 브금이 뚝 끊기지 않게. 끝까지 봤으면 소리는 이미 끝나 있다
    stopSound(DARK_MS / 1000);
    setPhase("end");
    if (ok && !seen.current) {
      seen.current = true;
      cbs.current.onSeen?.();
    }
  }, [stopSound]);
  const close = useCallback(() => {
    if (phaseRef.current === "out") return;
    phaseRef.current = "out";
    stopSound(0.12);
    setPhase("out");
    setTimeout(() => cbs.current.onClose?.(), calm() ? 0 : OUT_MS);
  }, [stopSound]);
  // 키(Esc)로 눌렀을 땐 소리 길이 열려 있을 때만 소리를 낸다 — Esc 는 「누른 것」으로 쳐 주지 않아 닫힌 길을 못 열고, 걸어 둔 소리는 나중에(「예」를 누를 때) 뒤늦게 난다
  const skip = (key) => {
    if (!key || ctxOn()) playTone(620, 0.04, "sine", 0.025);
    finish(true);
  };
  const go = () => {
    if (phaseRef.current !== "end") return;
    phaseRef.current = "go";
    setWent(true);
    setPhase("go");
    cbs.current.onGo?.(); // 들어가는 소리는 항해 쪽이 낸다(page.js startVoyage · openExplore)
  };
  const shut = (key) => {
    if (phaseRef.current !== "end") return;
    if (!key || ctxOn()) playTone(392, 0.08, "square", 0.012);
    close();
  };
  // 「예」(항해가 닫혀 있으면 「닫기」) — 다 뜬 뒤, 뜬 직후의 헛누름이 지난 뒤에만
  const answer = () => {
    if (phaseRef.current !== "end" || stepRef.current < 3 || Date.now() < okAt.current) return;
    if (canGo) go();
    else shut();
  };
  const answerRef = useRef(answer);
  useEffect(() => {
    answerRef.current = answer;
  });

  // 시작 — 소리는 미리 받아 두고(끈 사람 빼고), 소리를 낼 수 있으면 바로 · 막혀 있으면 「재생」부터
  useEffect(() => {
    alive.current = true;
    let live = true;
    const a = snd.current;
    a.ready = mode.save ? null : loadSound(); // 데이터 절약이면 누른 뒤에 받는다
    (async () => {
      const ok = mode.manual ? false : sfxMuted() ? true : await soundOpen();
      if (!live || phaseRef.current !== "boot") return; // 그사이 건너뛰었으면 그대로
      if (!ok) {
        phaseRef.current = "call";
        setPoster(1);
        setPhase("call");
        return;
      }
      await Promise.race([a.ready, sleep(2500)]); // 첫 소리부터 맞게 — 소리 파일이 늦으면 그림 먼저(소리는 그 자리부터 붙는다)
      if (!live || phaseRef.current !== "boot") return;
      if (document.hidden) waitShow.current = true; // 다른 탭에서 열렸다 — 혼자 틀고 끝나지 않게, 보일 때 시작(아래 visibilitychange)
      else begin(false);
    })();
    return () => {
      live = false;
      alive.current = false;
      stopSound(0.05);
      a.buf = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const tapPlay = () => {
    if (phaseRef.current !== "call") return;
    if (!snd.current.ready) snd.current.ready = loadSound();
    begin(true);
  };

  // 그림과 소리가 어긋나면(두 번 이어서 0.12초 넘게) 다시 붙인다
  useEffect(() => {
    if (phase !== "play") return undefined;
    let bad = 0;
    const id = setInterval(() => {
      const v = videoRef.current, a = snd.current, ctx = playTone.ctx;
      if (!v || !ctx || !rollRef.current || v.paused || v.ended) { bad = 0; return; }
      if (!a.src) { if (a.buf && ctx.state === "running") startSound(); return; } // 누름 뒤에 소리 길이 열렸거나 소리가 늦게 옴
      const gap = a.off + (ctx.currentTime - a.at) - (v.currentTime + lagOf(ctx));
      if (Math.abs(gap) > 0.12) { if (++bad >= 2) { bad = 0; startSound(); } } else bad = 0;
    }, 700);
    return () => clearInterval(id);
  }, [phase, startSound]);
  // 끝 장면 차례 — 어두워진 뒤 로고, 그 아래 글이 한 글자씩(프롤로그와 같은 톡 소리), 다 찍히면 「예」. 움직임 줄이기면 한 번에
  useEffect(() => {
    if (phase !== "end" || step >= 3) return undefined;
    if (calm()) {
      setTyped(ask.length);
      setStep(3);
      return undefined;
    }
    if (step === 1) return undefined; // 로고 → 글은 바로 아래에서(로고를 받은 때부터 센다)
    let id;
    if (step === 0) id = setTimeout(() => setStep(1), DARK_MS + HOLD_MS);
    else if (typed < ask.length) {
      id = setTimeout(() => {
        // 톡 소리는 소리 길이 열려 있을 때만 — 닫힌 채 걸어 두면 열리는 순간(「예」를 누를 때) 열두 번이 한꺼번에 난다
        try {
          if (ask[typed] !== " " && ctxOn()) exploreSfx.type();
        } catch {}
        setTyped((n) => n + 1);
      }, TYPE_MS);
    } else id = setTimeout(() => setStep(3), ask.length ? YES_AT : 0);
    return () => clearTimeout(id);
  }, [phase, step, typed, ask]);
  // 로고 → 글 — 로고 그림을 받아 뜨기 시작한 때부터 센다(느린 연결에서 글이 로고보다 먼저 찍히지 않게). 못 받았으면 바로, 늦으면 LOGO_WAIT 까지만
  useEffect(() => {
    if (phase !== "end" || step !== 1) return undefined;
    const id = setTimeout(() => setStep(2), logoBad ? 0 : logoOk ? ASK_AT : LOGO_WAIT);
    return () => clearTimeout(id);
  }, [phase, step, logoOk, logoBad]);
  // 「예」가 뜨면 초점 — 뜬 직후의 누름(건너뛰기를 누르던 손 · 키)은 TAP_MS 동안 받지 않는다
  useEffect(() => {
    if (phase !== "end" || step < 3) return;
    okAt.current = Date.now() + TAP_MS;
    yesRef.current?.focus({ preventScroll: true });
  }, [phase, step]);
  // 로고는 처음부터 받아 둔다 — 끝 장면에서 바로 떠오르게(어느 길로 가도 끝 장면에 닿으니 데이터 절약이어도 받는다 · 0.2MB)
  useEffect(() => {
    try {
      new Image().src = LOGO;
    } catch {}
  }, []);
  // 받는 중이 길면 알림 글
  useEffect(() => {
    if (phase !== "play" || rolling) { setSlow(false); return undefined; }
    const id = setTimeout(() => setSlow(true), 1500);
    return () => clearTimeout(id);
  }, [phase, rolling]);
  // 다른 탭으로 가면 멈췄다가 돌아오면 이어서
  useEffect(() => {
    const on = () => {
      const v = videoRef.current;
      if (!document.hidden && waitShow.current && phaseRef.current === "boot") {
        waitShow.current = false;
        begin(false);
        return;
      }
      if (!v || phaseRef.current !== "play") return;
      if (document.hidden) v.pause();
      else {
        wake();
        v.play()?.catch?.(() => {});
      }
    };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, [begin, wake]);
  // 항해 첫 화면이 섰다 → 걷는다(안 서도 GO_MAX 뒤엔 걷는다)
  useEffect(() => {
    if (phase !== "go") return undefined;
    if (landed) { close(); return undefined; }
    const id = setTimeout(close, GO_MAX);
    return () => clearTimeout(id);
  }, [phase, landed, close]);
  // Esc — 끝 장면으로 건너뛰기, 끝 장면에서는 닫기. 영상이 떠 있는 동안 키는 여기까지 — 아래 화면(대시보드 · 항해 · 창)이 같이 먹지 않게 먼저 잡아 더 내려보내지 않는다
  //    (단추의 Enter · Space 는 브라우저 기본 동작이라 그대로 된다). 넘어가는 동안(go · out)은 단추 누름까지 막는다
  //    꾹 누르고 있는 키(repeat)는 받지 않는다 — 건너뛰려고 누른 Esc 가 그대로 끝 장면을 닫거나, Enter 가 그대로 「예」가 되지 않게
  //    끝 장면의 Esc 는 「예」가 뜬 뒤에만 닫는다 — 건너뛰려고 연달아 누른 Esc 가 어두운 1초 사이에 끝 장면까지 닫으면 로고도 물음도 못 본다
  //    Tab 은 영상 안의 단추끼리만 돈다 — 초점이 영상 뒤 화면의 단추로 빠지지 않게
  useEffect(() => {
    const onKey = (e) => {
      const ph = phaseRef.current;
      const act = e.key === "Enter" || e.key === " ";
      e.stopPropagation();
      if (e.key === "Tab" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const list = [...(rootRef.current?.querySelectorAll("button:not(:disabled)") || [])].filter((b) => getComputedStyle(b).visibility !== "hidden");
        const at = list.indexOf(document.activeElement);
        list[(at + (e.shiftKey ? -1 : 1) + list.length) % list.length]?.focus({ preventScroll: true });
        return;
      }
      if (ph === "go" || ph === "out") {
        if (act || e.key === "Escape") e.preventDefault();
        return;
      }
      if (ph === "end") {
        if (e.key === "Escape") {
          e.preventDefault();
          if (!e.repeat && stepRef.current >= 3 && Date.now() >= okAt.current) shut(true);
        } else if (act) {
          // 글이 다 뜨기 전 · 뜬 직후 · 꾹 누른 키는 버린다. 초점이 「예」에 있으면 브라우저가 누르고, 다른 데 있어도 Enter · Space 는 「예」
          if (e.repeat || stepRef.current < 3 || Date.now() < okAt.current) e.preventDefault();
          else if (document.activeElement !== yesRef.current) {
            e.preventDefault();
            answerRef.current();
          }
        }
        return;
      }
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (!e.repeat) skip(true);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // 화면 크기 · 오른쪽 스크롤 막대 자리까지 덮기(GiftScene 과 같다)
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return undefined;
    const fit = () => setBox({ W: el.clientWidth, H: el.clientHeight });
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    const html = document.documentElement, was = html.style.scrollbarGutter;
    html.style.scrollbarGutter = "auto";
    return () => {
      ro.disconnect();
      html.style.scrollbarGutter = was;
    };
  }, []);

  // ── 자리 — 영상은 화면에 맞춰 통째로(잘리지 않게). 끝 장면은 영상 칸이 아니라 화면 한가운데(세로 폰은 영상 칸이 작다) — 로고 · 글 · 「예」 한 줄기 ──
  const W = box?.W || 0, H = box?.H || 0;
  const k = Math.min(W / FW, H / FH) || 0;
  const vw = Math.round(FW * k), vh = Math.round(FH * k), vx = Math.round((W - vw) / 2), vy = Math.round((H - vh) / 2);
  const ending = phase === "end" || phase === "go" || phase === "out";
  const small = W < 640;
  // 로고 — 화면 폭 · 높이 안에서 가장 크게(640 까지). 짝수 폭 + 내림한 왼쪽 자리 — 가운데에 놓을 때 반 픽셀에 걸치지 않게(자리는 전부 정수로 잡는다)
  const logoFit = Math.max(160, Math.min(640, Math.round(W * 0.88), Math.round((H * 0.44 * LW) / LH)));
  const logoW = logoFit - (logoFit % 2);
  const logoH = Math.round((logoW * LH) / LW);
  const askSize = small ? 18 : 22;
  const askLine = askSize + 10, yesGap = small ? 14 : 20, yesH = 48;
  // 로고 아래 빛살 자리(그림의 1/4)가 글과의 사이다 — 더 끌어올리면 작은 별에 닿는다
  const pull = 0;
  const stackH = (logoBad ? 0 : logoH - pull) + (ask ? askLine + yesGap : 0) + yesH;
  const sx = Math.floor((W - logoW) / 2), sy = Math.max(8, Math.round((H - stackH) / 2 - H * 0.025));
  // 보이는 글자 수 — 「예」가 뜬 뒤에는 늘 전부(찍는 사이 물을 글이 바뀌어도 빈 줄로 남지 않게)
  const shown = step >= 3 ? ask.length : Math.min(typed, ask.length);

  return createPortal(
    <div ref={rootRef} className={`s3film fixed inset-0${phase === "out" ? " out" : ""}`} role="dialog" aria-modal="true" aria-label="시즌 3 시작 영상" onContextMenu={(e) => e.preventDefault()} onPointerDown={() => { if (phaseRef.current === "play") wake(); }}>
      <style>{CSS}</style>
      {box && (
        <div className={`s3film-box${ending ? " off" : ""}`} style={{ left: vx, top: vy, width: vw, height: vh }}>
          <video
            ref={videoRef}
            src={`${FILM}.mp4`}
            muted
            playsInline
            preload={mode.save ? "none" : "auto"}
            width={FW}
            height={FH}
            tabIndex={-1}
            aria-hidden="true"
            disablePictureInPicture
            disableRemotePlayback
            onPlaying={() => { rollRef.current = true; setRolling(true); setPoster((p) => (p ? 2 : 0)); startSound(); }}
            onWaiting={() => { rollRef.current = false; setRolling(false); stopSound(); }}
            onPause={() => { rollRef.current = false; stopSound(); }}
            onEnded={() => { rollRef.current = false; finish(true); }}
            onError={() => finish(false)}
          />
          {poster > 0 && <img alt="" src={`${FILM}-poster.jpg`} className={poster === 1 ? "on" : ""} />}
          {poster > 0 && <i aria-hidden className={phase === "call" ? "on" : ""} />}
        </div>
      )}
      {box && slow && <p className="s3film-load" style={{ top: vy + Math.round(vh / 2) - 10 }}>불러오는 중</p>}
      {box && phase === "call" && (
        <div className="s3film-row" style={{ left: 0, right: 0, top: vy + Math.round(vh / 2) - 26, justifyContent: "center" }}>
          <button type="button" className="s3film-main" autoFocus onClick={tapPlay}>재생</button>
        </div>
      )}
      {(phase === "boot" || phase === "call" || phase === "play") && (
        <button type="button" className="s3film-skip" onClick={() => skip()}>
          건너뛰기
          <svg aria-hidden viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 5l7 7-7 7M13 5l7 7-7 7" /></svg>
        </button>
      )}
      {box && ending && (
        <div className="s3film-end" style={{ left: sx, top: sy, width: logoW }}>
          {!logoBad && (
            <img
              alt="시즌 3 TOTALITY"
              src={LOGO}
              width={logoW}
              height={logoH}
              draggable={false}
              className={`s3film-logo${step >= 1 && logoOk ? " on" : ""}`}
              style={{ width: logoW, height: logoH }}
              onLoad={() => setLogoOk(true)}
              onError={() => setLogoBad(true)}
            />
          )}
          {!!ask && (
            <p className={`s3film-q${went ? " done" : ""}`} style={{ marginTop: -pull, fontSize: askSize, lineHeight: `${askLine}px` }}>
              <span id="s3film-ask" className="sr-only">{ask}</span>
              <span aria-hidden="true">{ask.slice(0, shown)}</span>
              <span aria-hidden="true" className="rest">{ask.slice(shown)}</span>
            </p>
          )}
          <button
            ref={yesRef}
            type="button"
            className={`s3film-yes${step >= 3 ? " on" : ""}${went ? " done" : ""}`}
            style={{ marginTop: ask ? yesGap : -pull, height: yesH, fontSize: askSize, lineHeight: "28px" }}
            disabled={phase !== "end"}
            aria-describedby={ask ? "s3film-ask" : undefined}
            onClick={answer}
          >
            <span>
              <i aria-hidden="true" />
              {canGo ? "예" : "닫기"}
            </span>
          </button>
        </div>
      )}
    </div>,
    document.body
  );
}
