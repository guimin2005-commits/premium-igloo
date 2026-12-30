// 📌 새로 생긴 것 알림 배지 「NEW」 — 2026-12-31 운영자 "이벤트 위 버튼이나 항해 쪽에 NEW! 해서 기간 정해서". 기간(KST)은 여기만 고친다. until 그 시각부터 안 보인다
export const NEW_BADGES = {
  event: { from: "2027-01-01T00:00:00+09:00", until: "2027-01-08T00:00:00+09:00" },
  voyage: { from: "2027-01-01T00:00:00+09:00", until: "2027-01-08T00:00:00+09:00" },
};
export const isNewBadge = (key, now = Date.now()) => {
  const b = NEW_BADGES[key];
  return !!b && now >= Date.parse(b.from) && now < Date.parse(b.until);
};
