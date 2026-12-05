// 📌 카드 배경 「결정 동굴」(sc_eccave) — 시즌 3 상점 각성 결정 세트(2026-11-07). 어두운 동굴 벽에 먼 큰 결정 그림자, 글자 없는 오른쪽 끝에 결정 기둥, 떠오르는 파편과 시안 티끌.
//    그림은 .claude/mockups/season3/_port_ec.mjs 가 만든다(칸 하나 = 1px, 화면이 늘려 그린다 — PC 126 × 213칸 · 폰 117 × 201칸). 봇 · 서버 가로 카드 그림은 결정을 가로 카드 크기로 줄인 벌(scripts/gen-card-scenes.mjs)
//    등급 빛은 얹지 않는다(glow 0 — 합격 시안 그대로)
export const meta = {
  key: "sc_eccave",
  label: "결정 동굴",
  src: "/card-scenes/sc_eccave.png",
  w: 378,
  h: 639,
  bg: "#08060e",
  foot: "#07060c",
  glow: 0,
  bar: "",
  // 폰 벌 — 폰 카드 글자 자리에 맞춘 그림(app/components/SceneBack)
  m: { src: "/card-scenes/sc_eccave-m.png", w: 351, h: 603 },
};
