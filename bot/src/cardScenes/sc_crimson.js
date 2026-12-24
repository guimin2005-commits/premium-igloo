// 📌 카드 배경 「불사조」(sc_crimson) — 상점 테마 「신화의 새해」 · 전설(2026-12-25 운영자 합격). 불의 고리 앞에서 날개를 편 불사조, 아래는 불길.
//    사이트는 40장 × 90ms 잔잔한 반복, 움직임 줄이기 · 봇은 멈춘 그림. 그림은 .claude/mockups/base-deco/_port_myth.mjs 가 만든다(칸 하나 = 1px, 화면이 늘려 그린다 — 126 × 213칸)
//    봇 · 서버 가로 카드 그림은 동물을 가로 카드 안에 맞춘 벌(assets/card-scenes/sc_crimson-bot.png · -bot-clear.png → scripts/gen-card-scenes.mjs)
export const meta = {
  key: "sc_crimson",
  label: "불사조",
  src: "/card-scenes/sc_crimson.png",
  w: 378,
  h: 639,
  bg: "#0d0306",
  foot: "#160309",
  glow: 0,
  bar: "",
  anim: { base: "/card-scenes/sc_crimson.png", live: "/card-scenes/sc_crimson-live.webp" },
  // 폰 벌 — 폰 카드 글자 자리에 맞춘 그림(app/components/SceneBack)
  m: { src: "/card-scenes/sc_crimson-m.png", w: 351, h: 603, anim: { base: "/card-scenes/sc_crimson-m.png", live: "/card-scenes/sc_crimson-m-live.webp" } },
};
