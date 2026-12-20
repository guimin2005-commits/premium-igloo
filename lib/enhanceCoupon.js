// 📌 2026-12-20 강화 쿠폰(효과 enhanceCoupon — 소모형, lib/itemEffects TRIGGERS) — 운영자 "할인권 같은 건 기간제 없이 소모품으로".
//    다음 강화 1번 비용 −%. 강화 API(app/api/xp/enhance)가 강화할 때 저절로 1개 쓴다(실패하면 되돌림).
//    · 가진 쿠폰 중 가장 큰 % 하나만 쓴다 · 상시 할인(enhanceDiscount)과 합해 50% 까지(COUPON_CAP)
//    · 1개씩 쓰는 규칙(후보 · 순서 · 조건부 소모)은 lib/itemConsume consumeOne 그대로 — 역할 없는 소모형이라 ×N 으로 쌓인다(lib/unitSale)
//    · 봇은 모르는 효과를 건너뛴다(봇 수정 없음)
import Item from "@/models/Item";
import { normalizeEffects } from "@/lib/itemEffects";
import { consumeOne, unconsume, liveUnitsOf } from "@/lib/itemConsume";

export const COUPON_CAP = 50;
// 상시 할인 + 쿠폰 → 다음 1번에 쓰는 %
export const withCoupon = (discount, couponPct) => Math.min(COUPON_CAP, (Number(discount) || 0) + (Number(couponPct) || 0));

const pctOf = (it) => normalizeEffects(it.effects).filter((e) => e.on === "enhanceCoupon").reduce((m, e) => Math.max(m, Number(e.amount) || 0), 0);

// 쿠폰 아이템 — 30초 기억(아이템 목록은 자주 안 바뀐다)
let cache = { at: 0, list: null };
async function couponItems() {
  if (cache.list && Date.now() - cache.at < 30_000) return cache.list;
  const docs = await Item.find({ "effects.on": "enhanceCoupon" }, { effects: 1 }).lean();
  const list = docs.map((d) => ({ id: String(d._id), pct: pctOf(d) })).filter((x) => x.pct > 0).sort((a, b) => b.pct - a.pct);
  cache = { at: Date.now(), list };
  return list;
}

/** 이 유저가 다음 강화에 쓸 쿠폰 — { pct, thing, count(가진 쿠폰 전부) } 또는 { pct: 0 } */
export async function enhanceCouponOf(userId, now = new Date()) {
  if (!userId) return { pct: 0, thing: "", count: 0 };
  const items = await couponItems();
  if (!items.length) return { pct: 0, thing: "", count: 0 };
  const counts = await Promise.all(items.map((x) => liveUnitsOf(userId, `i:${x.id}`, now).then((r) => r.length).catch(() => 0)));
  const k = counts.findIndex((n) => n > 0);
  if (k < 0) return { pct: 0, thing: "", count: 0 };
  return { pct: items[k].pct, thing: `i:${items[k].id}`, count: counts.reduce((t, n) => t + n, 0) };
}

/** 쿠폰 1개 쓰기 — 성공하면 { id, at }(되돌릴 때 씀), 그 사이 없어졌으면 null */
export async function useEnhanceCoupon(userId, thing) {
  const at = new Date();
  const r = await consumeOne({ userId, thing, by: "enhance", now: at });
  return r ? { id: r.id, at } : null;
}
export const returnEnhanceCoupon = (used) => (used ? unconsume(used.id, used.at) : false);
