// 📌 카드 배경 「황금 용」(sc_gold) — 상점 테마 「신화의 새해」 · 전설(2026-12-25 운영자 합격). 여의주를 쫓는 금빛 용, 아래는 물결.
//    사이트는 40장 × 90ms 잔잔한 반복, 움직임 줄이기 · 봇은 멈춘 그림. 그림은 .claude/mockups/base-deco/_port_myth.mjs 가 만든다(칸 하나 = 1px, 화면이 늘려 그린다 — 126 × 213칸)
//    봇 · 서버 가로 카드 그림은 동물을 가로 카드 안에 맞춘 벌(assets/card-scenes/sc_gold-bot.png · -bot-clear.png → scripts/gen-card-scenes.mjs)
export const meta = {
  key: "sc_gold",
  label: "황금 용",
  src: "/card-scenes/sc_gold.png",
  w: 378,
  h: 639,
  bg: "#0e0704",
  foot: "#110905",
  glow: 0,
  bar: "",
  anim: { base: "/card-scenes/sc_gold.png", live: "/card-scenes/sc_gold-live.webp" },
  // 폰 벌 — 폰 카드 글자 자리에 맞춘 그림(app/components/SceneBack)
  m: { src: "/card-scenes/sc_gold-m.png", w: 351, h: 603, anim: { base: "/card-scenes/sc_gold-m.png", live: "/card-scenes/sc_gold-m-live.webp" } },
};
