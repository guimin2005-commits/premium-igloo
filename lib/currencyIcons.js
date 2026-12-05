// 📌 재화 도트 아이콘 — 빙옥 = 투명 구슬(2026-10-03 운영자가 고른 「A 투명 구슬」(.claude/mockups/currency6.html)을
//    2026-10-11 「유리 구슬」과 합친 판 「합침 B」를 다듬은 것 — 밝게 빛나는 속(오른쪽 아래 반은 하늘색) · 오른쪽 아래로 짙어지는 파란 테 · 2×2 흰 반짝임 + 작은 점 · 아래 안쪽 비치는 빛. 시안 .claude/mockups/빙옥-투명구슬+유리구슬.png).
//    XP 는 lib/itemArt 의 "xp-bolt"(번개 도트)를 그대로 쓴다(XP 결정 그림은 운영자가 접음).
//    rows 의 글자 = pal 의 키, "." = 빈 칸(16 × 16, 실루엣 좌우 대칭 · 1칸 짙은 테 · 왼쪽 위 빛). 그리는 곳: app/level/page.js 시즌 패스 보상 칸(crispEdges · 정수 배율)
export const CURRENCY_PIXEL = {
  // 📌 11/15 시즌 3 항해 연료 — 시안 색 연료 셀(뚜껑 + 세 칸 불빛). 시안 .claude/mockups/season3/real/연료-시안.png("이대로 만들어")
  fuel: {
    pal: { o: "#0b2a3d", D: "#14708f", M: "#2fb6d6", L: "#7fe9ff", H: "#d6fbff", w: "#ffffff" },
    rows: [
      "................",
      "......oooo......",
      ".....oHLLMo.....",
      "...oooooooooo...",
      "...oHwLLLLLMo...",
      "...oHLLLLLLMo...",
      "...oDDDDDDDDo...",
      "...oHLLLLLLMo...",
      "...oLLLLLLLMo...",
      "...oDDDDDDDDo...",
      "...oHLLLLLLMo...",
      "...oLLLLLLMMo...",
      "...oMMMMMMMDo...",
      "...oooooooooo...",
      "................",
      "................",
    ],
  },
  // 📌 11/15 연료 탱크 업그레이드 — 연료 셀보다 넓은 통 + 가운데 짙은 「+」 + 받침 발(같은 색 한 벌)
  tank: {
    pal: { o: "#0b2a3d", D: "#14708f", M: "#2fb6d6", L: "#7fe9ff", H: "#d6fbff", w: "#ffffff" },
    rows: [
      "................",
      ".....oooooo.....",
      "....oHLLLLMo....",
      "..oooooooooooo..",
      "..oHwLLLLLLLMo..",
      "..oHLLLDDLLLMo..",
      "..oHLLLDDLLLMo..",
      "..oHLDDDDDDLMo..",
      "..oHLDDDDDDLMo..",
      "..oHLLLDDLLLMo..",
      "..oLLLLDDLLLMo..",
      "..oLLLLLLLLMMo..",
      "..oMMMMMMMMMDo..",
      "..oooooooooooo..",
      "...oo......oo...",
      "................",
    ],
  },
  point: {
    pal: { o: "#142046", D: "#1f5aa8", M: "#3a9fe2", L: "#8fd9f6", H: "#d8f6ff", w: "#ffffff" },
    rows: [
      "................",
      ".....oooooo.....",
      "...ooHLLLLMoo...",
      "..oLHwwHHHHLMo..",
      ".oLHHwwHHHHHLMo.",
      ".oLwHHHHHHHLLMo.",
      "oLHHHHHHHHHLLLMo",
      "oLHHHHHHHHLLLMMo",
      "oLHHHHHHHLLLLMMo",
      "oMLHHHHHLLLLMMDo",
      ".oMLHHHLLLLMMDo.",
      ".oMLLHLLLLLHMDo.",
      "..oDMLLLLHHMDo..",
      "...ooDDMMMDoo...",
      ".....oooooo.....",
      "................",
    ],
  },
};
