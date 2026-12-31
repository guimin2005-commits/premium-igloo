// 📌 SYSTEM : LEVEL 배경 음악 — 2027-01-01 운영자 곡 「Glass Walls and Silence」(크리스마스 곡 December Velvet 에서 교체, "소리는 좀 조정해서 넣어") · 12/25 "사운드 많이 많이 줄여" — LEVEL 에 있는 동안 되풀이. 선물 연출에서도 처음부터 흐르고 그대로 이어진다
//    · 원본이 크게 녹음돼 있어 BASE(6%)로 낮춘다. 크기 · 끄기는 ♪ 의 「배경 음악」(lib/music). 꺼 둔 사람은 파일도 받지 않는다
//    · 브라우저가 소리를 막아 두었으면(주소로 바로 들어온 때) 첫 누름에 시작한다 · 다른 탭으로 가면 멎고, 돌아오면 듣던 자리부터
//    · 항해(자기 음악이 따로 있음)처럼 비켜야 할 때는 holdLevelBgm(이름, true)
//    · <audio> 가 아니라 받아서 푼 소리로 튼다 — 아이폰은 <audio> 크기를 못 바꾸고, 안드로이드는 <audio> 가 듣고 있던 다른 앱 음악을 끊는다. 풀 때 32kHz 로 줄여 메모리를 아낀다(약 45MB)
import { playTone } from "@/lib/sfx";
import { musicMuted, musicOut, subscribeMusic } from "@/lib/music";

const SRC = "/music/glass-walls-and-silence.mp3";
const BASE = 0.06, RATE = 32000;
const HEAD = 0.05, TAIL = 2.6; // 초 — 앞뒤 빈 소리는 건너뛰고 되풀이
const EVEN = 0.2; // 이 크기를 가운데로 조용한 데는 키우고 큰 데는 낮춘다(차이를 절반으로)
let want = false, prep = false, buf = null, loading = false, fails = 0, pos = 0, bound = false;
let cur = null; // { ctx, src, g, at } — 지금 흐르는 것
const holds = new Set();

export const levelBgmPlaying = () => !!cur;
const touched = () => !navigator.userActivation || navigator.userActivation.hasBeenActive;
const context = () => {
  if (!playTone.ctx) { if (!touched()) return null; playTone.ctx = new (window.AudioContext || window.webkitAudioContext)(); }
  if (playTone.ctx.state !== "running" && touched()) playTone.ctx.resume().catch(() => {});
  return playTone.ctx.state === "running" || touched() ? playTone.ctx : null;
};

// 곡 안의 크기 차이 줄이기 — 앞부분은 조용하고 가운데가 3배 넘게 커서, 작게 틀면 앞은 안 들리고 가운데만 튀었다. 2초마다 잰 크기를 앞뒤로 고르게 해 한 번만 곱해 둔다
function evenOut(b) {
  const ch = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i)), step = b.sampleRate * 2, n = Math.ceil(b.length / step), pow = [];
  for (let k = 0; k < n; k++) { let sum = 0, c = 0; for (let i = k * step, e = Math.min(b.length, i + step); i < e; i += 8) { sum += ch[0][i] * ch[0][i]; c++; } pow.push(sum / Math.max(1, c)); }
  const gain = pow.map((_, k) => { let sum = 0, c = 0; for (let j = Math.max(0, k - 2); j <= Math.min(n - 1, k + 2); j++) { sum += pow[j]; c++; } return Math.min(1.7, Math.max(0.8, Math.sqrt(EVEN / Math.max(1e-4, Math.sqrt(sum / c))))); });
  for (const d of ch) for (let i = 0; i < d.length; i++) { const p = i / step - 0.5, k = Math.max(0, Math.floor(p)), t = Math.min(1, Math.max(0, p - k)), a = gain[k], z = gain[Math.min(n - 1, k + 1)]; d[i] *= a + (z - a) * t; }
  return b;
}
async function load() {
  if (buf || loading || fails > 2 || navigator.connection?.saveData) return;
  loading = true;
  try {
    const a = await (await fetch(SRC)).arrayBuffer();
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const b = await new Promise((ok, no) => { const p = new Off(1, 1, RATE).decodeAudioData(a, ok, no); p?.then?.(ok, no); }); // 옛 사파리는 콜백만 받는다
    if (want || prep) buf = evenOut(b);
  } catch { fails++; }
  loading = false;
  if (buf && want) sync();
}
function begin(ctx) {
  const src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime, end = buf.duration - TAIL;
  if (pos < HEAD || pos >= end) pos = HEAD;
  src.buffer = buf; src.loop = true; src.loopStart = HEAD; src.loopEnd = end;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(BASE, t + 0.5);
  src.connect(g); g.connect(musicOut(ctx)); src.start(t, pos);
  cur = { ctx, src, g, at: t };
}
function end(fade = 0.8) {
  const s = cur;
  if (!s) return;
  cur = null;
  try {
    const t = s.ctx.currentTime, span = s.src.loopEnd - HEAD;
    pos = HEAD + ((pos - HEAD + t - s.at) % span);
    s.g.gain.cancelScheduledValues(t); s.g.gain.setValueAtTime(s.g.gain.value, t); s.g.gain.linearRampToValueAtTime(0, t + fade);
    s.src.stop(t + fade + 0.05);
    s.src.onended = () => { try { s.g.disconnect(); } catch {} };
  } catch {}
}
function sync() {
  const should = want && !holds.size && !document.hidden && !musicMuted();
  if (!should) return end();
  if (cur) return;
  const ctx = context();
  if (!ctx) return;
  if (!buf) { load(); return; }
  begin(ctx);
}
// 미리 받아 두기 — 선물 연출의 첫 누름에 바로 나오게
export function prepLevelBgm(on) {
  prep = on;
  if (on && !musicMuted()) load();
}
// LEVEL 화면이 켜고 끈다
export function setLevelBgm(on) {
  if (typeof window === "undefined" || want === on) return;
  want = on;
  if (on && !bound) {
    bound = true;
    document.addEventListener("visibilitychange", sync);
    subscribeMusic(sync);
    ["pointerup", "click", "keydown"].forEach((e) => window.addEventListener(e, () => { if (!want) return; if (!cur) sync(); else if (cur.ctx.state !== "running") cur.ctx.resume().catch(() => {}); }, true));
  }
  sync();
  if (!on) buf = null; // 나가면 메모리를 돌려준다(다시 오면 브라우저에 남은 파일로)
}
export function holdLevelBgm(key, on) {
  if (typeof window === "undefined") return;
  if (on) holds.add(key); else holds.delete(key);
  if (want) sync();
}
