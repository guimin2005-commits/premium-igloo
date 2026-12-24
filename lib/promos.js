// 📌 상품 홍보 배너(2026-12-25 운영자 「홍보 배너도 만들고, 메인 홈 배너에도 · SYSTEM : LEVEL 팝업에도」)
//    메인 홈 배너 띠(app/page.tsx)와 LEVEL 팝업(app/level/EventPopup.js)이 같이 읽는다. 이벤트 글이 없는 홍보만 여기에 — 누르면 href 로 간다.
//    그림은 1984×868(16:7). PC 홈은 가운데만 남겨 낮게 자르니 글 · 주인공은 위 14% ~ 아래 19% 안쪽에. 원본 .claude/mockups/base-deco/promo.mjs
const PROMOS = [
  { key: "myth-newyear", title: "신화의 새해", src: "/notices/myth-newyear-2026-12.webp", href: "/arctic?type=myth", from: "2026-12-25T00:00:00+09:00", until: "2027-02-01T00:00:00+09:00" },
];

/** 지금 걸 홍보 — 기간 안의 것만 */
export const promosNow = (now = Date.now()) => PROMOS.filter((p) => now >= Date.parse(p.from) && now < Date.parse(p.until));
