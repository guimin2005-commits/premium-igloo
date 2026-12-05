// 📌 항해 배경 음악 — 소리 짓기는 lib/exploreBgmEngine.js(미리듣기 도구와 같은 코드). 여기는 켜고 끄기 · 피어나고 잦아들기 · 크기 · 이 기기에 기억(localStorage)
//    항해 화면이 들어가 있는 동안만(ExploreWindow live) 흐르고 나오면 천천히 잦아든다
//    11/7 운영자 "브금 조절 가능한 것도 만들고" — 크기 1 ~ 10칸(기본 7 = 예전 크기), 끄기는 따로
import { playTone } from "@/lib/sfx";
import { createBgm } from "@/lib/exploreBgmEngine";

const KEY = "explore-bgm";
const VOL_KEY = "explore-bgm-vol";
export const BGM_STEPS = 10;
const BGM_DEFAULT = 7;
const gainOf = (step) => (0.8 * step) / BGM_DEFAULT;
let state = null; // { ctx, out, bgm, timer }

export function isBgmMuted() {
  try {
    return window.localStorage.getItem(KEY) === "off";
  } catch {
    return false;
  }
}

export function getBgmVolume() {
  try {
    const raw = window.localStorage.getItem(VOL_KEY);
    const v = Number(raw);
    return raw != null && Number.isInteger(v) && v >= 1 && v <= BGM_STEPS ? v : BGM_DEFAULT;
  } catch {
    return BGM_DEFAULT;
  }
}

export function startBgm() {
  if (typeof window === "undefined" || isBgmMuted() || state) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!playTone.ctx) playTone.ctx = new Ctx();
    const ctx = playTone.ctx;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    out.gain.linearRampToValueAtTime(gainOf(getBgmVolume()), ctx.currentTime + 4);
    out.connect(ctx.destination);
    const bgm = createBgm(ctx, out);
    bgm.scheduleUntil(ctx.currentTime + 16);
    const timer = setInterval(() => bgm.scheduleUntil(ctx.currentTime + 16), 2000);
    state = { ctx, out, bgm, timer };
  } catch {
    state = null;
  }
}

export function stopBgm(fade = 2.5) {
  if (!state) return;
  const s = state;
  state = null;
  clearInterval(s.timer);
  try {
    const t = s.ctx.currentTime;
    s.out.gain.cancelScheduledValues(t);
    s.out.gain.setValueAtTime(s.out.gain.value, t);
    s.out.gain.linearRampToValueAtTime(0.0001, t + fade);
    setTimeout(() => {
      try {
        s.out.disconnect();
      } catch {}
    }, (fade + 0.3) * 1000);
  } catch {}
}

// 끄기 / 켜기 — 이 기기에 기억. 켜면 바로 다시 흐른다(항해 화면 안에서만 부르므로)
//   quiet — 기억만 하고 항해 음악은 안 건드림(11/22 보스전 멈춤 창: 보스 음악이 흐르는 동안 항해 음악이 같이 켜지지 않게)
export function setBgmMuted(muted, { quiet = false } = {}) {
  try {
    window.localStorage.setItem(KEY, muted ? "off" : "on");
  } catch {}
  if (quiet) return;
  if (muted) stopBgm(0.8);
  else startBgm();
}

// 크기(1 ~ 10칸) — 흐르는 중이면 0.2초에 걸쳐 옮겨 간다
export function setBgmVolume(step) {
  const v = Math.max(1, Math.min(BGM_STEPS, Math.round(step)));
  try {
    window.localStorage.setItem(VOL_KEY, String(v));
  } catch {}
  if (!state) return;
  try {
    const t = state.ctx.currentTime;
    state.out.gain.cancelScheduledValues(t);
    state.out.gain.setValueAtTime(Math.max(0.0001, state.out.gain.value), t);
    state.out.gain.linearRampToValueAtTime(gainOf(v), t + 0.2);
  } catch {}
}
