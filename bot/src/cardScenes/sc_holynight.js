// 📌 카드 배경 「홀리 나이트」(sc_holynight) — 크리스마스 신화(2026-11-03 시안 · GIF, 2026-12-17 이식). 눈 내리는 밤 언덕 오른쪽에 큰 전나무(칸 3px, 360 × 558).
//    움직이는 배경(사이트만): 평소 불 꺼진 트리에 눈 → 눈송이가 나선으로 트리를 감아 오름 → 아래부터 전구가 켜짐 → 꼭대기 별 · 빛살 · 금빛 눈 → 흩어져 평소로(144장 × 120ms = 17.28초).
//    anim: 사이트 겹(app/components/SceneBack) — base(불 꺼진 장면 · 칸 1px) → live(바탕과 다른 칸만 · 무한 반복 webp · 칸 1px). 움직임 줄이기는 멈춘 그림 src(평소 장면)
//    그림은 scripts/gen-holynight-scene.mjs 가 만든다. 레벨 막대는 기본 막대(bar "")
//    봇 · 서버 가로 카드 그림은 하늘 · 먼 숲 · 언덕만(트리 · 별 · 눈은 가로 카드 글 줄에 걸려 뺀 봇 벌 — assets/card-scenes/sc_holynight-bot.png)
//    clear: 50 — 구석 글이 있는 봇 카드는 위 50칸을 건너뛰어 숲 · 눈 언덕이 아래에 걸리게(가운데 정렬 레벨업 · 역할 지급은 0칸부터)
export const meta = {
  key: "sc_holynight",
  label: "홀리 나이트",
  src: "/card-scenes/sc_holynight.png",
  w: 360,
  h: 558,
  bg: "#04070d",
  foot: "#0b111c",
  glow: 0.6,
  bar: "",
  clear: 50,
  anim: { base: "/card-scenes/sc_holynight-base.png", live: "/card-scenes/sc_holynight-live.webp" },
};
