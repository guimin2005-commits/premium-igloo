// 📌 항해 행성 그림 띠 자료(2026-12-30 ExploreWindow 에서 옮김 — LEVEL 카드 아래 항해 띠 app/level/VoyageStrip.js 와 같이 쓴다)
//    public/explore/n/<곳>.png · big/<곳>-pc|m.png 는 SHEET_F 장을 옆으로 이은 띠(.claude/mockups/season3/_port_explore.mjs)
export const SHEET_F = 24;
// 한 바퀴 시간(초) — 도는 것은 느리게, 반짝이는 것은 빠르게
export const SPIN = { base: 4.8, obs: 4.8, gem: 6, rogue: 7.2, moons: 7.2, dawn: 6, meteor: 6, eclipse: 4.8, crystal: 7.2, lens: 7.2, swirl: 4.8, horizon: 3.6 };
// 📌 장 수를 늘린 행성(11/8 운영자 일곱 달 "툭툭툭 끊기는 느낌") — 한 줄은 늘 SHEET_F 장, 넘치면 아래 줄로 쌓는다(띠 폭을 그대로 둬 폰 그림 한도에 안 걸리게).
//    _port_explore.mjs FRAMES 와 같아야 한다. 정적 파일이라 서버 부담은 없고, 늘어나는 건 내려받는 크기 · 폰 메모리뿐 → 크게 움직이는 행성만
export const FRAMES = { moons: 72, crystal: 72, rogue: 72, lens: 72, obs: 48, dawn: 72, swirl: 72, horizon: 72, meteor: 72 };
export const rowsOf = (k) => Math.ceil((FRAMES[k] || SHEET_F) / SHEET_F);
// 장 수를 늘린 띠는 파일 이름을 따로(<키>-f<장>) — 이름이 같으면 새로고침 안 한 창이 옛 코드(한 줄)로 새 그림(여러 줄)을 그려 행성이 눌려 셋으로 보였다(11/8)
export const sheetFile = (k) => (FRAMES[k] ? `${k}-f${FRAMES[k]}` : k);
// 남은 시간 「2시간 30분」 · 「5분」 · 「40초」
export const fmtDur = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) return `${s}초`;
  const m = Math.ceil(s / 60), h = Math.floor(m / 60);
  return h ? `${h}시간${m % 60 ? ` ${m % 60}분` : ""}` : `${m}분`;
};
