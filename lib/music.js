// 📌 배경 음악 설정 한 곳(2026-12-25 운영자 "SYSTEM : LEVEL에 브금 흘러나오게 할 거니까 효과음 말고도 아예 소리 설정이 가능한 부분을 만들어")
//    크기 1 ~ 10칸(기본 1 — 운영자 "그 브금은 기본적으로 한 칸으로 설정해주고") + 끄기, 이 기기에 기억. 고르는 곳은 LEVEL 위쪽 ♪(app/components/SfxVolume.js) — 효과음(lib/sfx)과 따로다.
//    LEVEL 음악 · 선물 연출 음악(lib/levelBgm)이 musicOut(ctx) 으로 나간다. 항해 · 보스 음악은 항해 창 안의 자기 설정(lib/exploreBgm)을 그대로 쓴다
import { playTone } from "@/lib/sfx";

const OFF_KEY = "level-bgm"; // "off" | "on"
const VOL_KEY = "level-bgm-vol";
export const MUSIC_STEPS = 10;
const MUSIC_DEFAULT = 1;
const FULL = 7; // 이 칸이 곡의 정해 둔 크기(levelBgm BASE) — 효과음과 같은 눈금
let st = null; // { vol, off }
let master = null; // { ctx, node }
const subs = new Set();
const gainOf = (s) => (s.off ? 0 : s.vol / FULL);

function load() {
  if (st) return st;
  let vol = MUSIC_DEFAULT, off = false;
  try {
    const raw = window.localStorage.getItem(VOL_KEY), v = Number(raw);
    if (raw != null && Number.isInteger(v) && v >= 1 && v <= MUSIC_STEPS) vol = v;
    off = window.localStorage.getItem(OFF_KEY) === "off";
    // 다른 탭에서 바꾸면 따라간다(듣기는 한 번만)
    if (!load.on) { load.on = true; window.addEventListener("storage", (e) => { if (e.key === VOL_KEY || e.key === OFF_KEY) { st = null; apply(); } }); }
  } catch {}
  st = { vol, off };
  return st;
}
function apply() {
  const s = load();
  if (master) try { master.node.gain.setTargetAtTime(gainOf(s), master.ctx.currentTime, 0.05); } catch {}
  subs.forEach((f) => { try { f({ ...s }); } catch {} });
}
// 지금 값 { vol: 1~10, off }
export const getMusic = () => (typeof window === "undefined" ? { vol: MUSIC_DEFAULT, off: false } : { ...load() });
export const musicMuted = () => getMusic().off;
export function setMusic(patch) {
  const s = { ...load(), ...patch };
  s.vol = Math.max(1, Math.min(MUSIC_STEPS, Math.round(Number(s.vol) || MUSIC_DEFAULT)));
  s.off = !!s.off;
  st = s;
  try {
    window.localStorage.setItem(VOL_KEY, String(s.vol));
    window.localStorage.setItem(OFF_KEY, s.off ? "off" : "on");
  } catch {}
  apply();
}
export const subscribeMusic = (f) => { subs.add(f); return () => subs.delete(f); };
// 음악이 나가는 큰 소리 칸 — 컨텍스트마다 하나
export function musicOut(ctx) {
  if (master && master.ctx === ctx) return master.node;
  const g = ctx.createGain();
  g.gain.value = gainOf(load());
  g.connect(ctx.destination);
  master = { ctx, node: g };
  return g;
}
// 지금 소리를 낼 수 있나 — 주소로 바로 들어오면 브라우저가 첫 누름까지 소리를 막는다. 0.25초만 물어본다
export async function soundOpen() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return true;
    if (!playTone.ctx) playTone.ctx = new Ctx();
    const ctx = playTone.ctx;
    if (ctx.state !== "running") await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 250))]);
    return ctx.state === "running";
  } catch { return true; }
}
// 크기를 바꿨을 때 들려주는 짧은 두 음 — 흐르는 음악이 없어도 크기를 알 수 있게
export function musicTaste() {
  try {
    if (musicMuted()) return;
    if (!playTone.ctx) playTone.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const ctx = playTone.ctx;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    [[523.25, 0], [783.99, 0.09]].forEach(([f, d]) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + 0.03 + d;
      o.type = "triangle"; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      o.connect(g); g.connect(musicOut(ctx)); o.start(t); o.stop(t + 0.45);
    });
  } catch {}
}
