// 📌 효과음 — 오실레이터 한 번 (경매 페이지 playTone 패턴). 레벨 · 내 정보 · ARCTIC 의 인벤토리 팝업이 같이 쓴다
// 📌 2026-11-13 효과음 크기(운영자 "효과음 수치 조절 가능한 기능을 넣으라구" — 모두에게) — 1 ~ 10칸(기본 7 = 예전 크기) + 끄기, 이 기기에 기억(localStorage).
//    사이트 효과음은 전부 sfxOut(ctx) 한 곳(큰 소리 칸)을 거쳐 나간다: playTone · lib/sfxFiles(승급 화면) · lib/exploreSfx(항해) · 유물 전용 효과음.
//    크기 단추는 LEVEL 상단 바 ♪(app/components/SfxVolume.js). 배경 음악(항해 lib/exploreBgm)은 따로
// 📌 유물 「사건의 지평선」 전용 효과음(lib/relicSfxEngine) — 입었을 때만 레벨업 · XP · 카드 단추 · 커스텀 창에서 playRelicSfx 로
import { relicSfx } from "./relicSfxEngine";

const VOL_KEY = "sfx-vol";
const OFF_KEY = "sfx-off";
export const SFX_STEPS = 10;
export const SFX_DEFAULT = 7;
let st = null; // { vol, off }
let master = null; // { ctx, node }
const subs = new Set();
const gainOf = (s) => (s.off ? 0 : s.vol / SFX_DEFAULT);

function load() {
  if (st) return st;
  let vol = SFX_DEFAULT, off = false;
  try {
    const raw = window.localStorage.getItem(VOL_KEY), v = Number(raw);
    if (raw != null && Number.isInteger(v) && v >= 1 && v <= SFX_STEPS) vol = v;
    off = window.localStorage.getItem(OFF_KEY) === "1";
    // 다른 탭에서 바꾸면 따라간다(듣기는 한 번만)
    if (!load.on) { load.on = true; window.addEventListener("storage", (e) => { if (e.key === VOL_KEY || e.key === OFF_KEY) { st = null; apply(); } }); }
  } catch {}
  st = { vol, off };
  return st;
}
function apply() {
  const s = load();
  if (master) try { master.node.gain.setTargetAtTime(gainOf(s), master.ctx.currentTime, 0.02); } catch {}
  subs.forEach((f) => { try { f({ ...s }); } catch {} });
}
// 지금 크기 { vol: 1~10, off }
export const getSfx = () => (typeof window === "undefined" ? { vol: SFX_DEFAULT, off: false } : { ...load() });
// 바꾸기 — { vol } · { off }. 크기를 고르면 꺼져 있어도 켠다(부르는 쪽이 off: false 를 같이 넘긴다)
export function setSfx(patch) {
  const s = { ...load(), ...patch };
  s.vol = Math.max(1, Math.min(SFX_STEPS, Math.round(Number(s.vol) || SFX_DEFAULT)));
  s.off = !!s.off;
  st = s;
  try {
    window.localStorage.setItem(VOL_KEY, String(s.vol));
    window.localStorage.setItem(OFF_KEY, s.off ? "1" : "0");
  } catch {}
  apply();
}
export const subscribeSfx = (f) => { subs.add(f); return () => subs.delete(f); };
// 효과음이 나가는 큰 소리 칸 — 컨텍스트마다 하나
export function sfxOut(ctx) {
  if (master && master.ctx === ctx) return master.node;
  const g = ctx.createGain();
  g.gain.value = gainOf(load());
  g.connect(ctx.destination);
  master = { ctx, node: g };
  return g;
}
export const sfxMuted = () => typeof window !== "undefined" && gainOf(load()) === 0;
function audioCtx() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!playTone.ctx) playTone.ctx = new Ctx();
  const ctx = playTone.ctx;
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

export const playTone = (freq = 880, dur = 0.12, type = "sine", vol = 0.04) => {
  try {
    if (sfxMuted()) return;
    const ctx = audioCtx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(sfxOut(ctx));
    o.start();
    o.stop(ctx.currentTime + dur);
  } catch {}
};

// 유물 전용 효과음 — levelUp(4.5초 · 카드 레벨업 연출과 같은 시간표) · xp · icon({ i }) · tick · dice · apply
export const playRelicSfx = (name, opts = {}) => {
  try {
    if (sfxMuted()) return;
    const ctx = audioCtx();
    relicSfx(ctx, sfxOut(ctx), name, ctx.currentTime + 0.02, opts);
  } catch {}
};
