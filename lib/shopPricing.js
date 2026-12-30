import { xpToPoint, pointToXp, POINT_RATE } from "./pointRate.js";

// 📌 빙옥 전용 결제(ShopItem.pointOnly) — XP 로는 못 사는 상품(기프트카드 같은 시즌 상품).
//    가격은 그대로 XP 로 저장한다(1 빙옥 = 10,000 XP 의 배수). 할인 · 기간 · 카드 규칙(cardPick · cardFrom)은 XP 값으로 똑같이 돌리고,
//    보여 줄 때만 xpToPoint(올림)로 바꿔 "N 빙옥"이라 적는다 — 결제 API(lib/shopPay.js)도 같은 올림으로 뺀다.
//    📌 할인가는 빙옥 단위로 내린다(applyDiscount) — 올림에 묻혀 할인이 표시만 되던 것(아래)
export const isPointOnly = (item) => !!item?.pointOnly;
// 표기 숫자 · 단위 — 빙옥 전용이면 빙옥, 아니면 XP 그대로
export const shownPrice = (item, xp) => (isPointOnly(item) ? xpToPoint(xp) : Math.max(0, Number(xp) || 0));
export const priceUnit = (item) => (isPointOnly(item) ? "빙옥" : "XP");
export const priceText = (item, xp) => `${shownPrice(item, xp).toLocaleString()} ${priceUnit(item)}`;
// 📌 살 수 있는 값인가 — cardPick 의 조건으로 쓴다. 빙옥 전용은 빙옥만, 일반은 XP + 빙옥 × 1,000
//    값이 둘인 상품(isDual)은 섞어 내지 않는다 — XP 만으로 되거나 빙옥 값만으로 되거나
//    pct: 내 ARCTIC 할인 %(아래 perkPrice) — 결제 때 깎일 값으로 잰다
export const affordFor = (item, xp, point, pct = 0) =>
  isPointOnly(item)
    ? (p) => xpToPoint(perkPrice(item, p, pct)) <= Math.max(0, Number(point) || 0)
    : isDual(item)
      ? (p) => perkPrice(item, p, pct) <= Math.max(0, Number(xp) || 0) || xpToPoint(perkPrice(payView(item, "point"), pointToXp(altPointOf(item, p)), pct)) <= Math.max(0, Number(point) || 0)
      : (p) => perkPrice(item, p, pct) <= Math.max(0, Number(xp) || 0) + pointToXp(point ?? 0);

// 📌 2026-12-30 ARCTIC 할인(아이템 효과 shopDiscount — 가진 동안 모든 상품 −%, 운영자 「ARCTIC 3% 할인」 · 「만들기」) — 상품 할인 다음, 쿠폰 앞에 깎는다.
//    깎는 값은 버림. 빙옥으로 내는 상품(빙옥 전용 · 값이 둘인 상품의 빙옥 쪽)은 빙옥 단위로 버린다 — 130 빙옥의 3% 는 3 빙옥, 33 빙옥까지는 0.
//      (상품 할인 applyDiscount 처럼 할인가를 내리면 3 빙옥짜리가 3% 로 2 빙옥이 된다 — 여기서는 깎는 값을 내린다)
//    이벤트 코인(eventCoin — 상점 결제가 아니라 코인 지갑)은 깎지 않는다. 결제 API · 결제 화면 · 장바구니가 모두 이 함수로 같은 값을 낸다
export const PERK_DISCOUNT_MAX = 50; // lib/itemEffects shopDiscount cap 과 같다
export const perkCutOf = (item, price, pct) => {
  const p = Math.max(0, Math.floor(Number(price) || 0));
  const k = Math.min(PERK_DISCOUNT_MAX, Math.max(0, Math.floor(Number(pct) || 0)));
  if (!p || !k || item?.eventCoin) return 0;
  const cut = Math.floor((p * k) / 100);
  return isPointOnly(item) ? Math.floor(cut / POINT_RATE) * POINT_RATE : cut;
};
export const perkPrice = (item, price, pct) => Math.max(0, Math.floor(Number(price) || 0)) - perkCutOf(item, price, pct);

// 📌 값이 둘인 상품(ShopItem.pointPrice — 2026-12-25 「신화의 새해」, 운영자 「XP 가격은 늘려야지」) — XP 값(price)과 빙옥 값(pointPrice, 개수)을 따로 매기고
//    둘 중 하나로만 전부 낸다(섞어 내지 않는다). pointPrice 가 0 이면 예전 그대로(XP 값 하나, 1 빙옥 = 10,000 XP 로 섞어 냄).
//    빙옥 전용 · 기간제 상품은 pointPrice 를 보지 않는다
export const isDual = (item) => !isPointOnly(item) && !isTimed(item) && Math.floor(Number(item?.pointPrice) || 0) > 0;
// 어느 쪽으로 낼지 정한 보기 — "point" 는 빙옥 전용 상품처럼(가격 = 빙옥 값 × 10,000), "xp" 는 빙옥을 못 섞는 줄(xpOnly — lib/shopPay)로.
//    가격 · 표기 · 결제 계산이 모두 이미 있는 길을 그대로 탄다. 값이 하나인 상품은 받은 그대로. mongoose 문서도 받는다(결제 API)
/** @returns {any} */
export const payView = (item, by) => {
  if (!isDual(item)) return item;
  const plain = typeof item.toObject === "function" ? item.toObject() : item;
  return by === "point"
    ? { ...plain, price: pointToXp(Math.floor(Number(plain.pointPrice))), pointOnly: true, dualPay: "point" }
    : { ...plain, xpOnly: true, dualPay: "xp" };
};
// 화면에 같이 적을 빙옥 값 — 값이 하나면 0. xpPrice(이 사람이 낼 XP 값)가 판매가보다 작으면(가진 구성을 뺀 세트) 같은 비율로, 최소 1
export const altPointOf = (item, xpPrice) => {
  if (!isDual(item)) return 0;
  const p = xpToPoint(salePrice(payView(item, "point")));
  const full = salePrice(item);
  const mine = xpPrice == null ? full : Math.max(0, Number(xpPrice) || 0);
  return p > 0 && full > 0 && mine < full ? Math.max(1, Math.round((p * mine) / full)) : p;
};

// 📌 기간제 상품 — 기간마다 값을 따로 매긴다. 옵션이 없으면 영구 상품.
export const isTimed = (item) => Array.isArray(item?.durations) && item.durations.length > 0;

// 기간 옵션 (짧은 기간부터, 무제한은 맨 뒤)
//   days 0 = 무제한 — 기간 옵션과 나란히 팔 수 있다
export const durationOptions = (item) =>
  isTimed(item)
    ? [...item.durations]
        .filter((d) => d && d.days >= 0 && d.price > 0)
        .sort((a, b) => (a.days === 0 ? 1 : b.days === 0 ? -1 : a.days - b.days))
    : [];

// 기간 하나의 정가 — 없는 기간이면 null
export const durationPrice = (item, days) => {
  const hit = durationOptions(item).find((d) => Number(d.days) === Number(days));
  return hit ? Math.max(0, Number(hit.price) || 0) : null;
};

// 📌 할인 — 할인율(discountPct)과 종료 시각(discountUntil, 비면 기한 없음). 종료 시각이 지나면 할인이 저절로 끝난다.
//    판매가(salePrice)가 이 값을 쓰므로 카드 · 상세 · 장바구니 · 결제 API 가 모두 같은 순간에 할인을 끝낸다
export const discountActive = (item, now = Date.now()) => {
  const pct = Math.max(0, Math.min(100, Number(item?.discountPct) || 0));
  if (!pct) return false;
  if (!item?.discountUntil) return true;
  const t = new Date(item.discountUntil).getTime();
  return !Number.isFinite(t) || t > now;
};
export const discountPctOf = (item, now) => (discountActive(item, now) ? Math.max(0, Math.min(100, Number(item?.discountPct) || 0)) : 0);

// 할인 종료 표기 — "9월 30일 23:59까지" (KST). 기한이 없거나 할인 중이 아니면 ""
export const discountUntilLabel = (item) => {
  if (!discountActive(item) || !item?.discountUntil) return "";
  const d = new Date(item.discountUntil);
  if (!Number.isFinite(d.getTime())) return "";
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(d).map((x) => [x.type, x.value])
  );
  return `${p.month}월 ${p.day}일 ${p.hour}:${p.minute}까지`;
};

// 📌 할인 적용 — 정가(XP) × (100 − 할인율)%, 버림. 할인이 없으면 정가 그대로.
//    📌 빙옥 전용은 할인가를 빙옥 단위(10,000 XP)로 한 번 더 내린다 — 2026-10-04 "할인가를 빙옥 단위로 내려서 4 빙옥만 받습니다".
//       XP 로 깎은 값을 빙옥으로 바꿀 때 올림(xpToPoint)이라, 5 빙옥에 15% 를 걸면 42,500 XP → 5 빙옥으로 할인이 표시만 되고 내는 값은 그대로였다.
//       이제 42,500 → 40,000 XP = 4 빙옥(상점이 조금 덜 받는다).
//    📌 하한 — 정가가 1 빙옥 이상이면 할인가도 최소 1 빙옥(pointSaleFloor). 내림 때문에 1 빙옥 상품이 할인 1% 만으로 0 빙옥(무료)이 되지 않게.
//       100% 할인(XP 로 깎은 값이 0)은 일반 상품처럼 무료 그대로
export const pointSaleFloor = (base, sale) => {
  const b = Math.max(0, Math.floor(Number(base) || 0));
  const s = Math.max(0, Math.floor(Number(sale) || 0));
  const floored = Math.floor(s / POINT_RATE) * POINT_RATE;
  return s > 0 && b >= POINT_RATE ? Math.max(POINT_RATE, floored) : floored;
};
export const applyDiscount = (item, base, now) => {
  const pct = discountPctOf(item, now);
  if (!pct) return base;
  const sale = Math.max(0, Math.floor(((Number(base) || 0) * (100 - pct)) / 100));
  return isPointOnly(item) ? pointSaleFloor(base, sale) : sale;
};

// 📌 상품 판매가 계산 — 할인이 살아 있으면 적용 (사이트·API 공용)
//    기간제는 고른 기간의 값을, 기간을 안 골랐으면 가장 짧은 기간의 값을 기준으로 삼는다.
export const salePrice = (item, days) => {
  let base = item?.price || 0;
  if (isTimed(item)) {
    const picked = days != null ? durationPrice(item, days) : null;
    base = picked != null ? picked : (durationOptions(item)[0]?.price ?? base);
  }
  return applyDiscount(item, base);
};

// 📌 정가(할인 전) — salePrice 와 같은 기준으로 고른 기간의 값. 취소선 표기용
export const basePrice = (item, days) => {
  let base = item?.price || 0;
  if (isTimed(item)) {
    const picked = days != null ? durationPrice(item, days) : null;
    base = picked != null ? picked : (durationOptions(item)[0]?.price ?? base);
  }
  return Math.max(0, Number(base) || 0);
};

// 기간 옵션이 둘 이상인가
export const hasOptions = (item) => durationOptions(item).length >= 2;

// 📌 카드에 걸 가격 — { days, price, list } (기간제가 아니면 days 는 undefined). 조건을 통과하는 게 없으면 null.
//    기본은 무제한(없으면 가장 긴 기간) — 상품의 제값을 크게 보여 준다(사용자 결정 2026-09-26).
//    ok(판매가) 를 주면(가격 필터 · 살 수 있는 것만) 통과하는 기간 중 무제한 > 가장 긴 기간을 건다 —
//    "100만 미만"을 고르면 무제한은 빠지고 7일 · 30일 값이 카드에 뜬다. 필터 · 정렬 · 카드가 모두 이 값을 본다.
export const cardPick = (item, ok) => {
  const opts = durationOptions(item); // 짧은 기간 → 긴 기간, 무제한은 맨 뒤
  const cands = opts.length ? opts.map((o) => o.days) : [undefined];
  for (let i = cands.length - 1; i >= 0; i--) {
    const days = cands[i];
    const price = salePrice(item, days);
    if (!ok || ok(price)) return { days, price, list: basePrice(item, days) };
  }
  return null;
};

// 카드 아래 작은 줄 — 가장 싼 기간 { days, price }. 걸린 기간보다 싼 게 있을 때만("7일 154,000 XP부터")
export const cardFrom = (item, pick) => {
  if (!pick) return null;
  let best = null;
  for (const o of durationOptions(item)) {
    const price = salePrice(item, o.days);
    if (!best || price < best.price) best = { days: o.days, price };
  }
  return best && best.days !== pick.days && best.price < pick.price ? best : null;
};

// 옛 이름 — 조건 없는 카드 가격(무제한 기준)
export const cardDays = (item) => cardPick(item)?.days;
export const cardPrice = (item) => cardPick(item)?.price ?? 0;
export const cardListPrice = (item) => cardPick(item)?.list ?? 0;

// 기간 표기 — 7 → "7일", 30 → "30일"
export const durationLabel = (days) => (days > 0 ? `${days}일` : "무제한");

// 남은 기간 표기 — 만료 시각으로부터 "3일 5시간 남음" 같은 문구
export const remainLabel = (expiresAt) => {
  if (!expiresAt) return "";
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return "기간 만료";
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  if (d > 0) return `${d}일 ${h}시간 남음`;
  const m = Math.floor((ms % 3600000) / 60000);
  return h > 0 ? `${h}시간 ${m}분 남음` : `${m}분 남음`;
};

// 📌 쿠폰 할인 범위(Coupon.payScope) — 상품의 "빙옥 전용"과 같은 말로: 결제 수단 기준이다.
//    both  = XP · 빙옥(주문 전체에서 — 예전 쿠폰은 값이 없어 이것)
//    xp    = XP 전용(XP 로 내는 금액에서만)
//    point = 빙옥 전용(빙옥으로 내는 금액에서만)
//    실제 할인액은 결제 수단이 나뉜 뒤에야 정해진다 — lib/shopPay.js planPayment 가 coupon 을 받아 잰다
export const COUPON_SCOPES = [
  { v: "both", l: "XP · 빙옥" },
  { v: "xp", l: "XP 전용" },
  { v: "point", l: "빙옥 전용" },
];
export const couponScope = (coupon) => (coupon?.payScope === "xp" || coupon?.payScope === "point" ? coupon.payScope : "both");
// 쿠폰 칩 꼬리 — 범위가 있을 때만 " · XP 전용" / " · 빙옥 전용"
export const couponScopeTail = (coupon) => {
  const s = couponScope(coupon);
  return s === "xp" ? " · XP 전용" : s === "point" ? " · 빙옥 전용" : "";
};

// 쿠폰 할인액 (주문 총액 기준 — 범위가 있는 쿠폰은 planPayment 가 그 결제 수단 금액을 total 로 넘긴다)
export const couponDiscount = (coupon, total) => {
  if (!coupon) return 0;
  if (coupon.type === "flat") return Math.min(total, Math.max(0, coupon.value));
  const raw = Math.floor((total * Math.max(0, coupon.value)) / 100);
  const capped = coupon.maxDiscount > 0 ? Math.min(raw, coupon.maxDiscount) : raw;
  return Math.min(total, capped);
};

// 쿠폰 사용 가능 여부 — 사용 불가 사유를 문자열로, 가능하면 null
export const couponError = (coupon, total, userId) => {
  if (!coupon || !coupon.active) return "유효하지 않은 쿠폰입니다.";
  // 보상형은 쿠폰함에서 등록하면 바로 지급된다 — 결제 코드로 받으면 할인 0 으로 통과해 보상만 소진된다
  if (coupon.kind === "reward") return "쿠폰함에서 등록하는 쿠폰입니다.";
  if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) return "만료된 쿠폰입니다.";
  if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) return "사용 한도가 초과된 쿠폰입니다.";
  if (coupon.minTotal > 0 && total < coupon.minTotal) {
    return `${coupon.minTotal.toLocaleString()} XP 이상 주문 시 사용할 수 있습니다.`;
  }
  if (coupon.perUserLimit > 0 && userId) {
    const mine = (coupon.usedBy || []).filter((u) => u === userId).length;
    if (mine >= coupon.perUserLimit) return "이미 사용한 쿠폰입니다.";
  }
  return null;
};

// 📌 쿠폰 사용권 선점 조건 — 한도 검사와 사용 기록({ $inc: usedCount, $push: usedBy })을 조건부 갱신 한 번으로 묶는다.
//    읽고 검사한 뒤 따로 기록하면 동시 요청이 모두 검사를 통과해 한도를 넘긴다. 한도는 couponError 와 같이 읽어 온 쿠폰 값으로 건다
export const couponClaimFilter = (coupon, userId) => {
  const and = [];
  if (coupon.maxUses > 0) and.push({ $expr: { $lt: [{ $ifNull: ["$usedCount", 0] }, coupon.maxUses] } });
  if (coupon.perUserLimit > 0) {
    const mine = { $size: { $filter: { input: { $ifNull: ["$usedBy", []] }, cond: { $eq: ["$$this", { $literal: userId }] } } } };
    and.push({ $expr: { $lt: [mine, coupon.perUserLimit] } });
  }
  return { _id: coupon._id, active: true, ...(and.length ? { $and: and } : {}) };
};

// 선점 되돌리기 — usedBy 에서 이 유저를 한 번만 뺀다($pull 은 1인 여러 회 쿠폰의 앞선 사용 기록까지 지운다).
//    파이프라인 갱신이라 { updatePipeline: true } 와 함께 쓴다
export const couponReleaseUpdate = (userId) => [{
  $set: {
    usedCount: { $max: [0, { $subtract: [{ $ifNull: ["$usedCount", 0] }, 1] }] },
    usedBy: {
      $let: {
        vars: { list: { $ifNull: ["$usedBy", []] } },
        in: {
          $let: {
            vars: { i: { $indexOfArray: ["$$list", { $literal: userId }] } },
            in: {
              $cond: [
                { $lt: ["$$i", 0] },
                "$$list",
                { $concatArrays: [{ $slice: ["$$list", "$$i"] }, { $slice: ["$$list", { $add: ["$$i", 1] }, { $size: "$$list" }] }] },
              ],
            },
          },
        },
      },
    },
  },
}];
