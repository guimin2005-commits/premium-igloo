// 📌 카드 배경 「잃어버린 궤도」(sc_ecrogue) — 시즌 3 상점 떠도는 행성 세트(2026-11-07). 항성이 있던 자리(카드 밖 아래 왼쪽)를 중심으로 동심 점선 궤도, 그중 한 줄이 카드 테두리의 행성을 지나고 그 가까이만 시안으로 빛난다.
//    그림은 .claude/mockups/season3/_port_ec.mjs 가 만든다(칸 하나 = 1px, 화면이 늘려 그린다 — PC 126 × 213칸 · 폰 117 × 201칸). 봇 · 서버 가로 카드 그림은 궤도 중심을 가로 카드에 맞춘 벌(scripts/gen-card-scenes.mjs)
//    등급 빛은 얹지 않는다(glow 0 — 합격 시안 그대로)
export const meta = {
  key: "sc_ecrogue",
  label: "잃어버린 궤도",
  src: "/card-scenes/sc_ecrogue.png",
  w: 378,
  h: 639,
  bg: "#06050b",
  foot: "#0d0a19",
  glow: 0,
  bar: "",
  // 폰 벌 — 폰 카드 글자 자리에 맞춘 그림(app/components/SceneBack)
  m: { src: "/card-scenes/sc_ecrogue-m.png", w: 351, h: 603 },
};
