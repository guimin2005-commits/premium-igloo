// 📌 2026-12-31 시즌 3 안내 글을 낮에 먼저 공개 — 0시에 들어올 새 아이템의 글 속 표시만 미리 적어 둔 값(테스트 사이트 /api/items/tags 답 그대로).
//    시즌 3 시작(2027-01-01 0시) 전에만 쓴다. 0시부터는 본 사이트 아이템 값. 글 표시뿐 — 아이템 · 상품 · 효과는 건드리지 않는다
const UNTIL = Date.parse("2027-01-01T00:00:00+09:00");
const ITEMS = {
  "6af755cd43a72162e6e404be": {
    "name": "강화 할인권",
    "category": "아이템",
    "icon": "art:forge-coupon",
    "imageUrl": "",
    "color": "",
    "type": "item",
    "rarity": "rare",
    "effect": [
      "다음 강화 1번 비용 −20%"
    ],
    "scope": "",
    "product": null
  },
  "6b2be56078300e53d1155cab": {
    "name": "일식 고글",
    "category": "아이템",
    "icon": "art:ec-goggles",
    "imageUrl": "",
    "color": "",
    "type": "item",
    "rarity": "rare",
    "effect": [
      "퀘스트 XP +3%"
    ],
    "scope": "",
    "product": null
  },
  "6b2be56078300e53d1155cac": {
    "name": "관측 일지",
    "category": "아이템",
    "icon": "art:ec-journal",
    "imageUrl": "",
    "color": "",
    "type": "item",
    "rarity": "epic",
    "effect": [
      "매일 음성 60분 +1,500 XP"
    ],
    "scope": "",
    "product": null
  },
  "6b2be56078300e53d1155cad": {
    "name": "중력 렌즈",
    "category": "아이템",
    "icon": "art:ec-lens",
    "imageUrl": "",
    "color": "",
    "type": "item",
    "rarity": "epic",
    "effect": [
      "음성 채널 30분 유지 시마다 XP +1% (최대 10% 중첩)"
    ],
    "scope": "",
    "product": null
  },
  "6b2be56078300e53d1155cae": {
    "name": "암흑 물질",
    "category": "아이템",
    "icon": "art:ec-darkmatter",
    "imageUrl": "",
    "color": "",
    "type": "item",
    "rarity": "legendary",
    "effect": [
      "채팅 5% 확률 +5,000 XP"
    ],
    "scope": "",
    "product": null
  },
  "6b2d3d8a413c5237448c4bff": {
    "name": "태양 돛",
    "category": "아이템",
    "icon": "art:ec-sail",
    "imageUrl": "",
    "color": "",
    "type": "item",
    "rarity": "epic",
    "effect": [
      "시즌 패스 진행 +5%"
    ],
    "scope": "",
    "product": null
  },
  "6b2d3d8a413c5237448c4c00": {
    "name": "새벽 등대",
    "category": "아이템",
    "icon": "art:ec-lighthouse",
    "imageUrl": "",
    "color": "",
    "type": "item",
    "rarity": "epic",
    "effect": [
      "음성 XP +300 · 0~6시"
    ],
    "scope": "",
    "product": null
  },
  "6b2d3d8a413c5237448c4c01": {
    "name": "용연향",
    "category": "아이템",
    "icon": "art:ec-ambergris",
    "imageUrl": "",
    "color": "",
    "type": "item",
    "rarity": "epic",
    "effect": [
      "출석 15% 확률 XP +300%"
    ],
    "scope": "",
    "product": null
  },
  "6b2d3d8a413c5237448c4c02": {
    "name": "구름 부표",
    "category": "아이템",
    "icon": "art:ec-buoy",
    "imageUrl": "",
    "color": "",
    "type": "item",
    "rarity": "rare",
    "effect": [
      "출석 XP +2,500"
    ],
    "scope": "",
    "product": null
  },
  "6b34ca02b1c37b30a83182db": {
    "name": "ARCTIC 할인권 10%",
    "category": "아이템",
    "icon": "art:arctic-coupon",
    "imageUrl": "",
    "color": "",
    "type": "item",
    "rarity": "rare",
    "effect": [
      "ARCTIC 결제 1번 −10%"
    ],
    "scope": "",
    "product": null
  },
  "6b34ca02b1c37b30a83182dc": {
    "name": "ARCTIC 할인권 20%",
    "category": "아이템",
    "icon": "art:arctic-coupon",
    "imageUrl": "",
    "color": "",
    "type": "item",
    "rarity": "epic",
    "effect": [
      "ARCTIC 결제 1번 −20%"
    ],
    "scope": "",
    "product": null
  }
};
export const noticePreviewOf = (ids, now = Date.now()) => (now < UNTIL ? Object.fromEntries(ids.filter((id) => ITEMS[id]).map((id) => [id, ITEMS[id]])) : {});
