// 📌 2026-12-25 전 유저 크리스마스 선물 — 운영자 "특별 선물이 지급되었다 하고 … SYSTEM : LEVEL 들어가면 선물 주는 연출 띄우자"
//    지급은 스크립트가 먼저 한다(코인 지갑 + 아이템 둘 — Purchase.gift 에 key 를 적는다). LEVEL 은 그 건이 있으면 연출을 한 번 띄우고(app/level/GiftScene.js),
//    상자가 열린 순간 app/api/xp/gift-seen 이 gift 를 "<key>:seen" 으로 바꿔 다시 뜨지 않는다. 코인 사용 기한이 지나면 안 뜬다(물건은 인벤토리에 그대로)
export const LEVEL_GIFT = {
  key: "xmas-2026",
  until: Date.parse("2027-01-04T23:59:59+09:00"),
  coins: 2000,
  frame: "xmf_hat",
  badgeIcon: "art:emblem-christmas-2026",
};

// 내 보유 건(gift 칸 포함) · 아이템 목록 → 아직 안 연 선물 { key, badgeId } 또는 null
export function giftOf(purchases, items, now = Date.now()) {
  if (now > LEVEL_GIFT.until) return null;
  const refs = new Set((purchases || []).filter((p) => p.gift === LEVEL_GIFT.key).map((p) => String(p.itemRef || "")));
  if (!refs.size) return null;
  const badge = (items || []).find((it) => refs.has(String(it._id)) && it.icon === LEVEL_GIFT.badgeIcon);
  return { key: LEVEL_GIFT.key, badgeId: badge ? String(badge._id) : "" };
}
