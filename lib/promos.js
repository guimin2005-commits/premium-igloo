// 📌 상품 홍보 배너(2026-12-25 운영자 「홍보 배너도 만들고, 메인 홈 배너에도 · SYSTEM : LEVEL 팝업에도」)
//    메인 홈 배너 띠(app/page.tsx)와 LEVEL 팝업(app/level/EventPopup.js)이 같이 읽는다. 이벤트 글이 없는 홍보만 여기에 — 누르면 href 로 간다.
//    그림은 1984×868(16:7). PC 홈은 가운데만 남겨 낮게 자르니 글 · 주인공은 위 14% ~ 아래 19% 안쪽에. 원본 .claude/mockups/base-deco/promo.mjs
const PROMOS = [
  { key: "myth-newyear", title: "신화의 새해", src: "/notices/myth-newyear-2026-12.webp", href: "/arctic?type=myth", from: "2026-12-25T00:00:00+09:00", until: "2027-02-01T00:00:00+09:00" },
];

// 📌 2027-01-01 LEVEL 팝업에만 거는 이벤트(운영자 「이번에 추가된 이벤트 배너도 좀 넣고」) — 홈은 이벤트 글 배너가 이미 떠서 여기 것은 안 건다.
//    open = 누르면 여는 LEVEL 창(pass 시즌 패스 · hot 핫타임), 그 창을 못 열면(둘러보기 등) href 이벤트 글로
const POPS = [
  { key: "s3-pass-sale", title: "시즌 패스 할인", src: "/notices/s3-pass-sale-2027-01.webp", open: "pass", href: "/event/6b36a1000e03a1b8371653d6", from: "2027-01-01T00:00:00+09:00", until: "2027-04-01T00:00:00+09:00" },
  { key: "s3-hot-time", title: "새해 HOT TIME", src: "/notices/s3-hot-time-2027-01.webp", open: "hot", href: "/event/6b36a100fb9c7b12516bc69f", from: "2027-01-01T00:00:00+09:00", until: "2027-01-08T00:00:00+09:00" },
];

const inTime = (now) => (/** @type {{ from: string, until: string }} */ p) => now >= Date.parse(p.from) && now < Date.parse(p.until);
/** 지금 걸 홍보 — 기간 안의 것만 */
export const promosNow = (now = Date.now()) => PROMOS.filter(inTime(now));
/** LEVEL 팝업에 걸 것 — 새 이벤트가 앞, 상품 홍보가 뒤 */
export const popsNow = (now = Date.now()) => [...POPS.filter(inTime(now)), ...PROMOS.filter(inTime(now))];
