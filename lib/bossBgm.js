// 📌 보스전 배경 음악 — 운영자가 준 곡 두 개(11/22)
//    기함 단계(1 ~ 3) 「Omen of the Solar Tide」(public/music/omen-of-the-solar-tide.mp3) · 눈 단계(4 · 5) 「The Star Eater's Reach」(public/music/the-star-eaters-reach.mp3) — 둘 다 3분쯤 · 되풀이
//    기함 → 눈으로 넘어가면(setBossBgmLevel(_, true)) 앞 곡이 1.2초에 잦아들고 뒤 곡이 1.8초에 피어난다
//    두 곡 크기는 거의 같음(K 가중 평균 -11.0 · -11.1). 11/22 운영자 "배경음악 · 효과음 같은 칸이면 똑같이 들리게" → 실제 싸움(계속 쏨 · 7칸 · 7칸)에서
//      효과음 평균 -18.7 · 곡 평균 -22.5 로 곡이 4dB 작았음 → NORM 0.37 → 0.55(같은 칸 = 같은 크기)
//    크기 · 끄기는 항해 음악과 같은 설정(lib/exploreBgm, 이 기기에 기억). 보스전 멈춤 창에서 바꾸면 applyBossBgmVolume 으로 바로 따라감
//    보스전이 열리면 항해 음악은 ExploreWindow 가 멈추고(bossOn), 이 음악이 2초에 피어난다. 닫히면 잦아들고 항해 음악이 다시 흐른다
import { playTone } from "@/lib/sfx";
import { isBgmMuted, getBgmVolume } from "@/lib/exploreBgm";

const SRCS = { flag: "/music/omen-of-the-solar-tide.mp3", eye: "/music/the-star-eaters-reach.mp3" }, NORM = 0.55;
let state = null; // { ctx, out, el, kind }
let active = false; // 보스전 화면이 열려 있는 동안
let want = "flag"; // 지금 흘러야 할 곡(기함 · 눈)
const gainNow = () => (isBgmMuted() ? 0.0001 : Math.max(0.0001, (NORM * getBgmVolume()) / 7));

// 크기 옮기기 — 11/22 운영자 "눈 보스로 넘어갈 때 배경음악 갑자기 커짐": 막 만든 게인에서 .value 를 읽으면 예약한 0.0001 이 아니라 기본값 1 이 나와
//   새 곡이 최대(평소의 약 2배)로 시작해 2초 동안 내려왔음 → 지금 흐르는 값을 그대로 붙잡는 cancelAndHoldAtTime 을 쓰고, 처음 켤 땐 0.0001 에서 직접 올림
function ramp(s, to, sec) {
  try {
    const t = s.ctx.currentTime, gn = s.out.gain;
    if (gn.cancelAndHoldAtTime) gn.cancelAndHoldAtTime(t);
    else { gn.cancelScheduledValues(t); gn.setValueAtTime(Math.max(0.0001, gn.value), t); }
    gn.linearRampToValueAtTime(Math.max(0.0001, to), t + sec);
  } catch {}
}

// 틀기 — 브라우저가 자동 재생을 막으면(사람 손이 아닌 열림 · 아이폰 등) 다음 클릭 · 터치 · 키 입력 때 바로 다시 틀기
function tryPlay(el) {
  const p = el.play();
  if (!p || !p.catch) return;
  p.catch(() => {
    const go = () => {
      off();
      if (!state || state.el !== el || isBgmMuted()) return;
      if (state.ctx.state === "suspended") state.ctx.resume().catch(() => {});
      el.play().catch(() => {});
    };
    const off = () => { window.removeEventListener("pointerdown", go, true); window.removeEventListener("keydown", go, true); };
    window.addEventListener("pointerdown", go, true);
    window.addEventListener("keydown", go, true);
  });
}

function open(kind, fadeIn = 2) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!playTone.ctx) playTone.ctx = new Ctx();
    const ctx = playTone.ctx;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const el = new Audio(SRCS[kind] || SRCS.flag);
    el.loop = true; el.preload = "auto";
    const out = ctx.createGain(), t0 = ctx.currentTime;
    out.gain.value = 0.0001; // 기본값 1 로 한 순간이라도 나가지 않게
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(gainNow(), t0 + fadeIn);
    ctx.createMediaElementSource(el).connect(out);
    out.connect(ctx.destination);
    state = { ctx, out, el, kind };
    tryPlay(el);
  } catch {
    state = null;
  }
}

// 잦아들며 닫기(곡 바꿈 · 보스전 닫힘)
function close(s, fade) {
  ramp(s, 0.0001, fade);
  setTimeout(() => { try { s.el.pause(); s.el.removeAttribute("src"); s.el.load(); s.out.disconnect(); } catch {} }, (fade + 0.3) * 1000);
}

// kind — "flag"(1 ~ 3단계) · "eye"(4 · 5단계부터 도전)
export function startBossBgm(kind = "flag") {
  if (typeof window === "undefined") return;
  active = true;
  want = kind === "eye" ? "eye" : "flag";
  if (state || isBgmMuted()) return;
  open(want);
}

// 멈춤 창에서 크기 · 끄기를 바꾸면 — 꺼졌으면 0.3초에 잦아들고 멈춤, 켜졌으면 다시 흐름(처음 켜는 거면 그때 엶)
export function applyBossBgmVolume() {
  if (!active) return;
  if (isBgmMuted()) { if (state) { ramp(state, 0.0001, 0.3); const s = state; setTimeout(() => { if (isBgmMuted() && s === state) try { s.el.pause(); } catch {} }, 350); } return; }
  if (!state) { open(want); return; }
  if (state.el.paused) tryPlay(state.el);
  ramp(state, gainNow(), 0.2);
}

// 단계마다 부름 — 두 번째 값이 눈 단계면 눈 곡으로, 아니면 기함 곡으로(이미 그 곡이면 그대로)
export function setBossBgmLevel(_lv, eye) {
  if (!active) return;
  const kind = eye ? "eye" : "flag";
  if (kind === want && (!state || state.kind === kind)) return;
  want = kind;
  if (state) { const s = state; state = null; close(s, isBgmMuted() ? 0.3 : 1.6); }
  if (!isBgmMuted()) open(kind, 3); // 11/22 눈 곡은 3초에 걸쳐 천천히 피어남
}

export function stopBossBgm(fade = 1.6) {
  active = false;
  if (!state) return;
  const s = state;
  state = null;
  close(s, fade);
}
