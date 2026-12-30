// ARCTIC 할인(아이템 효과 shopDiscount · lib/shopPricing perkPrice) 시험 — node scripts/test-shop-discount.mjs (DB 없음)
import assert from "assert";
import { perkPrice, perkCutOf, affordFor, payView, salePrice, PERK_DISCOUNT_MAX } from "../lib/shopPricing.js";
import { planPayment } from "../lib/shopPay.js";
import { bundleQuote, splitAmount } from "../lib/bundle.js";
import { perksOfItems, TRIGGERS, describeEffect, previewEffectTemplate, normalizeEffects } from "../lib/itemEffects.js";
let n = 0;
const t = (name, f) => { f(); n++; console.log("✓", name); };
const B = 10000; // 1 빙옥
const xp = { price: 6500000 }, po = (p) => ({ price: p * B, pointOnly: true });
const ranker = { _id: "r", type: "item", effects: [{ on: "enhanceDiscount", mode: "percent", amount: 3 }, { on: "shopDiscount", mode: "percent", amount: 3 }] };

t("XP 상품 — 650만의 3% = 195,000, 끝전은 버림", () => {
  assert.equal(perkCutOf(xp, 6500000, 3), 195000);
  assert.equal(perkPrice(xp, 6500000, 3), 6305000);
  assert.equal(perkCutOf(xp, 99, 3), 2);
});
t("빙옥 상품 — 깎는 값을 빙옥 단위로 버림(130 → 127 · 33 → 33 · 34 → 33 · 3 → 3)", () => {
  assert.deepEqual([130, 119, 34, 33, 3, 1].map((p) => perkPrice(po(p), p * B, 3) / B), [127, 116, 33, 33, 3, 1]);
});
t("할인 없음 · 이상한 값 · 상한 · 이벤트 코인", () => {
  for (const v of [0, null, undefined, -5, "x", NaN]) assert.equal(perkPrice(xp, 6500000, v), 6500000);
  assert.equal(perkPrice(xp, 1000, 90), 1000 - (1000 * PERK_DISCOUNT_MAX) / 100);
  assert.equal(perkPrice({ price: 1000, eventCoin: { key: "x" } }, 1000, 3), 1000);
  assert.equal(TRIGGERS.find((x) => x.v === "shopDiscount").cap, PERK_DISCOUNT_MAX);
});
t("상품 할인 다음에 깎는다", () => {
  const it = { price: 1000000, discountPct: 20 };
  assert.equal(perkPrice(it, salePrice(it), 3), 776000);
});
t("쿠폰은 그다음 — 6,305,000 의 10% 쿠폰", () => {
  const price = perkPrice(xp, 6500000, 3);
  const pay = planPayment({ lines: [{ price, pointOnly: false }], coupon: { type: "percent", value: 10, payScope: "both" }, pointUse: 0 });
  assert.equal(pay.discount, 630500);
  assert.equal(pay.chargedXp, 5674500);
});
t("빙옥 전용 결제 — 뺄 빙옥 127 · XP 0", () => {
  const pay = planPayment({ lines: [{ price: perkPrice(po(130), 130 * B, 3), pointOnly: true }], pointUse: 0 });
  assert.deepEqual([pay.point, pay.chargedXp], [127, 0]);
});
t("값이 둘인 상품 — XP 쪽 · 빙옥 쪽 따로", () => {
  const dual = { price: 14900000, pointPrice: 225 };
  assert.equal(perkPrice(payView(dual, "xp"), salePrice(payView(dual, "xp")), 3), 14453000);
  assert.equal(perkPrice(payView(dual, "point"), salePrice(payView(dual, "point")), 3) / B, 219);
});
t("세트 — 가진 구성을 뺀 값에서 깎고, 나눠 적어도 합이 같다", () => {
  const set = { type: "bundle", price: 130 * B, pointOnly: true };
  const comps = [{ itemId: "a", value: 0 }, { itemId: "b", value: 0 }];
  const q = bundleQuote(set, comps, [{ state: "owned" }, { state: "new" }]);
  assert.equal(q.price, 65 * B);
  const p = perkPrice(set, q.price, 3);
  assert.equal(p, 64 * B);
  assert.equal(splitAmount(p, [3, 2, 1]).reduce((a, b) => a + b, 0), p);
});
t("살 수 있는지 — 깎인 값으로", () => {
  assert(!affordFor(xp, 6305000, 0)(6500000));
  assert(affordFor(xp, 6305000, 0, 3)(6500000));
  assert(!affordFor(po(130), 0, 127)(130 * B) && affordFor(po(130), 0, 127, 3)(130 * B));
  const dual = { price: 14900000, pointPrice: 225 };
  assert(affordFor(dual, 0, 219, 3)(14900000) && !affordFor(dual, 0, 218, 3)(14900000) && !affordFor(dual, 0, 219)(14900000));
});
t("아이템 효과 — 저장 정리 · 합산 · 상한 · 문구", () => {
  assert.equal(normalizeEffects(ranker.effects).length, 2);
  assert.equal(perksOfItems([ranker]).shopDiscount, 3);
  assert.equal(perksOfItems([ranker]).enhanceDiscount, 3);
  assert.equal(perksOfItems([ranker, { ...ranker, _id: "s" }]).shopDiscount, 6);
  assert.equal(perksOfItems([]).shopDiscount, 0);
  assert.equal(describeEffect({ on: "shopDiscount", mode: "percent", amount: 3 }), "ARCTIC 할인 3%");
  assert.equal(previewEffectTemplate("shopDiscount", ""), "ARCTIC 할인 3%");
});
console.log(`${n}개 통과`);
