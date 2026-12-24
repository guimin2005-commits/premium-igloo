// 📌 판매 종료(2026-10-11 운영자 "할인 종료처럼 판매 종료 기간도 — 자동으로 판매 종료 되게") — ShopItem.saleUntil(없으면 끝 없음).
//    그 시각이 지나면: 상점 목록 · 검색 · 홈 · 추천에서 빠지고(목록 · 추천 API 가 거른다), 상세는 「판매 종료」로 보이며 구매가 잠기고,
//    바로 구매 · 장바구니 결제 · 세트 견적 API 가 막는다. 관리 목록에는 「판매 종료」 딱지. 판매 중(active) 토글은 그대로 둔다(기간이 지나 저절로 안 보일 뿐)
export const saleUntilMs = (it) => {
  const t = it?.saleUntil ? new Date(it.saleUntil).getTime() : NaN;
  return Number.isFinite(t) ? t : null;
};
export const saleEnded = (it, now = Date.now()) => {
  const t = saleUntilMs(it);
  return t != null && t <= now;
};
export const SALE_ENDED_MSG = "판매가 끝난 상품입니다.";
// 📌 판매 시작(2026-12-25 운영자 「저절로 열리게」 — 시즌 3 상품이 1월 1일 0시에) — ShopItem.saleFrom(없으면 바로).
//    그 시각 전에는 상품이 없는 것과 같다: 목록 · 검색 · 홈 · 추천에 안 나오고 상세 주소로 들어와도 없는 상품, 결제 API 도 막는다. 관리자에게만 「판매 예정」으로 보인다
export const saleFromMs = (it) => {
  const t = it?.saleFrom ? new Date(it.saleFrom).getTime() : NaN;
  return Number.isFinite(t) ? t : null;
};
export const saleNotStarted = (it, now = Date.now()) => {
  const t = saleFromMs(it);
  return t != null && t > now;
};
export const SALE_NOT_STARTED_MSG = "아직 판매 전인 상품입니다.";
// 지금 파는 시간인가 — 시작했고 끝나지 않았다(판매 중 토글 active 는 따로 본다)
export const inSaleWindow = (it, now = Date.now()) => !saleNotStarted(it, now) && !saleEnded(it, now);
// 상점에 나온 시각(ms) — 새 상품 표시 · 최신순. 미리 등록해 둔 상품은 판매를 시작한 때부터 새 상품이다
export const releasedMs = (it) => Math.max(new Date(it?.createdAt || 0).getTime() || 0, saleFromMs(it) || 0);

// 📌 배너 노출 기간(2026-12-25) — ShopBanner.showFrom · showUntil(없으면 그쪽 끝 없음). 상품 판매 기간과 같은 모양
const bannerWindow = (b) => ({ saleFrom: b?.showFrom, saleUntil: b?.showUntil });
export const bannerNotStarted = (b, now = Date.now()) => saleNotStarted(bannerWindow(b), now);
export const bannerEnded = (b, now = Date.now()) => saleEnded(bannerWindow(b), now);
export const inBannerWindow = (b, now = Date.now()) => inSaleWindow(bannerWindow(b), now);
export const bannerFromLabel = (b) => saleFromLabel(bannerWindow(b));
export const bannerUntilLabel = (b) => saleUntilLabel(bannerWindow(b));

// 표기 — "10월 31일 23:59" (KST). 시각이 없으면 ""
export const saleFromLabel = (it) => kstLabelOf(saleFromMs(it));
export const saleUntilLabel = (it) => kstLabelOf(saleUntilMs(it));
const kstLabelOf = (t) => {
  if (t == null) return "";
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(t)).map((x) => [x.type, x.value])
  );
  return `${p.month}월 ${p.day}일 ${p.hour}:${p.minute}`;
};
