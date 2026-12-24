// 📌 상품 카드 배경(도트 장면 64×64) — public/backdrops/<key>.png. 관리자가 상품마다 고른다(ShopItem.backdrop, "" 이면 기본 바탕).
//    그림 원본은 작업 폴더의 장면 코드에서 뽑았다(2026-09-30 — "아이콘만 달랑 있어 없어 보인다" → "여러 개 제작").
//    화면은 image-rendering: pixelated 로 키운다(도트가 번지지 않게). 키를 바꾸면 저장된 상품의 배경이 사라지니 키는 고정.
export const BACKDROP_GROUPS = [
  { g: "arctic", label: "북극" },
  { g: "game", label: "게임" },
  { g: "season", label: "계절" },
  { g: "city", label: "도시 · 실내" },
  { g: "fantasy", label: "판타지" },
  { g: "special", label: "특별" },
  { g: "halloween", label: "할로윈" },
  { g: "season3", label: "시즌 3" },
  { g: "myth", label: "신화의 새해" },
];
export const BACKDROPS = [
  {
    key: "snowfield",
    label: "맑은 설원",
    group: "arctic"
  },
  {
    key: "igloo-village",
    label: "이글루 마을",
    group: "arctic"
  },
  {
    key: "pine-forest",
    label: "눈 내리는 숲",
    group: "arctic"
  },
  {
    key: "aurora-night",
    label: "오로라 밤",
    group: "arctic"
  },
  {
    key: "moon-ice",
    label: "달밤 호수",
    group: "arctic"
  },
  {
    key: "sunset-berg",
    label: "노을 빙산",
    group: "arctic"
  },
  {
    key: "ice-cave",
    label: "얼음 동굴",
    group: "arctic"
  },
  {
    key: "ocean-berg",
    label: "빙산 바다",
    group: "arctic"
  },
  {
    key: "crystal-altar",
    label: "크리스탈 제단",
    group: "arctic"
  },
  {
    key: "cozy-shop",
    label: "아늑한 상점",
    group: "game"
  },
  {
    key: "festival",
    label: "축제 밤",
    group: "game"
  },
  {
    key: "premium-gold",
    label: "빙옥 프리미엄",
    group: "game"
  },
  {
    key: "cherry-park",
    label: "벚꽃 공원",
    group: "season"
  },
  {
    key: "summer-beach",
    label: "여름 해변",
    group: "season"
  },
  {
    key: "autumn-forest",
    label: "가을 단풍 숲",
    group: "season"
  },
  {
    key: "neon-city",
    label: "네온 도시",
    group: "city"
  },
  {
    key: "cozy-cafe",
    label: "카페 창가",
    group: "city"
  },
  {
    key: "arcade",
    label: "오락실",
    group: "city"
  },
  {
    key: "castle-field",
    label: "성과 초원",
    group: "fantasy"
  },
  {
    key: "treasure-dungeon",
    label: "던전 보물방",
    group: "fantasy"
  },
  {
    key: "sky-island",
    label: "하늘섬",
    group: "fantasy"
  },
  {
    key: "outer-space",
    label: "우주",
    group: "special"
  },
  {
    key: "under-sea",
    label: "바닷속",
    group: "special"
  },
  {
    key: "concert-stage",
    label: "콘서트 무대",
    group: "special"
  },
  // 📌 할로윈(2026-10-11 운영자 합격) — 그림 원본 .claude/mockups/src/backdrops-hw/<키>.mjs → public/backdrops/<키>.png
  {
    key: "hw-pumpkin-moon",
    label: "호박 밭 달밤",
    group: "halloween"
  },
  {
    key: "hw-graveyard",
    label: "달빛 묘지",
    group: "halloween"
  },
  {
    key: "hw-haunted-house",
    label: "유령의 집",
    group: "halloween"
  },
  {
    key: "hw-spooky-forest",
    label: "으스스한 숲",
    group: "halloween"
  },
  {
    key: "hw-witch-room",
    label: "마녀의 방",
    group: "halloween"
  },
  {
    key: "hw-candy-shop",
    label: "사탕 가게",
    group: "halloween"
  },
  {
    key: "hw-party",
    label: "할로윈 파티",
    group: "halloween"
  },
  {
    key: "hw-vampire-castle",
    label: "흡혈귀 성",
    group: "halloween"
  },
  // 📌 시즌 3(2026-12-25) — 그림 원본 .claude/mockups/season3-shop · season3-dawn backdrops.mjs
  {
    key: "ec-totality",
    label: "개기일식",
    group: "season3"
  },
  {
    key: "ec-observatory",
    label: "관측소",
    group: "season3"
  },
  {
    key: "ec-dawn",
    label: "여명의 구름 바다",
    group: "season3"
  },
  {
    key: "ec-bluehour",
    label: "새벽 등대",
    group: "season3"
  },
  // 📌 신화의 새해(2026-12-25 운영자 「전용 상품 배경」) — 그림 원본 .claude/mockups/base-deco/backdrops.mjs
  {
    key: "my-gold",
    label: "금빛 구름 물결",
    group: "myth"
  },
  {
    key: "my-aurora",
    label: "오로라 호수",
    group: "myth"
  },
  {
    key: "my-ice",
    label: "보름달 얼음산",
    group: "myth"
  },
  {
    key: "my-crimson",
    label: "용암 화산",
    group: "myth"
  }
];
export const BACKDROP_OF = Object.fromEntries(BACKDROPS.map((b) => [b.key, b]));
export const isBackdropKey = (k) => Object.prototype.hasOwnProperty.call(BACKDROP_OF, String(k || ""));
export const backdropSrc = (k) => (isBackdropKey(k) ? `/backdrops/${k}.png` : "");
