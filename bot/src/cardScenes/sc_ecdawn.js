// 📌 카드 배경 「여명의 운해」(sc_ecdawn) — 시즌 3 패스 한 벌 「다이아몬드 링」(2026-11-07 실제 카드 시안 합격). 달 없이 위 오른쪽 모서리 빛 + 빛줄기 셋 + 아래 구름 바다 두 겹(금빛 테).
//    그림은 .claude/mockups/season3/_port_ec.mjs 가 만든다(칸 하나 = 1px, 화면이 늘려 그린다 — 126 × 213칸). 봇 · 서버 가로 카드 그림은 구름을 가로 카드 안에 올린 벌(scripts/gen-card-scenes.mjs)
//    등급 빛은 얹지 않는다(glow 0 — 합격 시안 그대로)
export const meta = {
  key: "sc_ecdawn",
  label: "여명의 운해",
  src: "/card-scenes/sc_ecdawn.png",
  w: 378,
  h: 639,
  bg: "#0a0814",
  foot: "#0c0915",
  glow: 0,
  bar: "",
  // 폰 벌 — 폰 카드 스탯 아래 여백에 맞춰 구름을 내린 그림(app/components/SceneBack)
  m: { src: "/card-scenes/sc_ecdawn-m.png", w: 351, h: 603 },
};
