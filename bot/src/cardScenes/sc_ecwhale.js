// 📌 카드 배경 「밤을 나르는 고래」(sc_ecwhale) — 시즌 상점 「여명의 운해 세트」 · 신화(2026-12-25 운영자 「전부 등록」). 해가 뜨면 고래가 밤을 등에 지고 구름 바다 아래로 사라진다.
//    움직이는 배경(사이트만): 꼬리를 저으며 떠 있음 → 머리부터 구름 속으로 잠김 → 해가 밝아짐 → 솟구쳐 오름 → 평소(150장 × 90ms · 헤엄은 season3-dawn/swim.mjs). 그림은 .claude/mockups/season3-dawn/_port_dawn.mjs 가 만든다(칸 하나 = 1px, 화면이 늘려 그린다 — 126 × 213칸)
//    움직임 줄이기 · 봇은 멈춘 그림. 봇 · 서버 가로 카드 그림은 구름 바다 · 고래를 가로 카드 안에 맞춘 벌(assets/card-scenes/sc_ecwhale-bot.png → scripts/gen-card-scenes.mjs)
//    등급 빛은 얹지 않는다(glow 0)
export const meta = {
  key: "sc_ecwhale",
  label: "밤을 나르는 고래",
  src: "/card-scenes/sc_ecwhale.png",
  w: 378,
  h: 639,
  bg: "#120c20",
  foot: "#170f29",
  glow: 0,
  bar: "",
  anim: { base: "/card-scenes/sc_ecwhale.png", live: "/card-scenes/sc_ecwhale-live.webp" },
  // 폰 벌 — 폰 카드 글자 자리에 맞춘 그림(app/components/SceneBack)
  m: { src: "/card-scenes/sc_ecwhale-m.png", w: 351, h: 603, anim: { base: "/card-scenes/sc_ecwhale-m.png", live: "/card-scenes/sc_ecwhale-m-live.webp" } },
};
