// 📌 카드 배경 「귀환」(sc_echome) — 시즌 3 항해 진 엔딩 전용 · 신화(2026-12-30 운영자 "그냥 달을 메인으로 해서 그려" → "이걸로 가기"). 큰 달 하나.
//    움직이는 배경(사이트만): 그늘 쪽에 등불 켜진 달 → 그늘이 걷히며 보름달 → 다시 그늘 → 등불이 하나씩(100장 × 100ms). 움직임 줄이기 · 봇은 멈춘 그림
//    그림은 .claude/mockups/season3-events/_port_home.mjs(원본 moon.mjs)가 만든다. 봇 · 서버 가로 카드 벌은 assets/card-scenes/sc_echome-bot(-clear).png → scripts/gen-card-scenes.mjs
export const meta = {
  key: "sc_echome",
  label: "귀환",
  src: "/card-scenes/sc_echome.png",
  w: 378,
  h: 639,
  bg: "#070914",
  foot: "#0a0d1c",
  glow: 0,
  bar: "",
  anim: { base: "/card-scenes/sc_echome.png", live: "/card-scenes/sc_echome-live.webp" },
  // 폰 벌 — 폰 카드 글자 자리에 맞춘 그림(app/components/SceneBack)
  m: { src: "/card-scenes/sc_echome-m.png", w: 351, h: 603, anim: { base: "/card-scenes/sc_echome-m.png", live: "/card-scenes/sc_echome-m-live.webp" } },
};
