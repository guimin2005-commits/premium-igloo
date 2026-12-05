// 📌 카드 배경 「개기일식」(sc_eclipse) — 시즌 3 상점 개기일식 세트 · 신화(2026-11-07 실제 카드 시안 합격). 오른쪽에 큰 개기일식 · 왼쪽 아래 → 오른쪽 위로 성운 · 바닥에 흑요석 결정.
//    움직이는 배경(사이트만): 평소 코로나 일렁임 → 빨려 듦 → 고요 → 다이아몬드 링 → 충격파 → 평소(120장 × 110ms). 그림은 .claude/mockups/season3/_port_ec.mjs 가 만든다(칸 하나 = 1px, 화면이 늘려 그린다 — 126 × 213칸)
//    움직임 줄이기 · 봇은 멈춘 그림. 봇 · 서버 가로 카드 그림은 일식 높이 · 땅을 가로 카드 안에 맞춘 벌(assets/card-scenes/sc_eclipse-bot.png → scripts/gen-card-scenes.mjs)
//    등급 빛은 얹지 않는다(glow 0 — 합격 시안 그대로)
export const meta = {
  key: "sc_eclipse",
  label: "개기일식",
  src: "/card-scenes/sc_eclipse.png",
  w: 378,
  h: 639,
  bg: "#08070c",
  foot: "#09080d",
  glow: 0,
  bar: "",
  anim: { base: "/card-scenes/sc_eclipse.png", live: "/card-scenes/sc_eclipse-live.webp" },
  // 폰 벌 — 폰 카드 글자 자리에 맞춘 그림(app/components/SceneBack)
  m: { src: "/card-scenes/sc_eclipse-m.png", w: 351, h: 603, anim: { base: "/card-scenes/sc_eclipse-m.png", live: "/card-scenes/sc_eclipse-m-live.webp" } },
};
