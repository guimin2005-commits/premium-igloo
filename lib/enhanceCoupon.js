// 📌 2026-12-20 강화 쿠폰(효과 enhanceCoupon — 소모형, lib/itemEffects TRIGGERS) — 운영자 "할인권 같은 건 기간제 없이 소모품으로".
//    다음 강화 1번 비용 −%. 강화 API(app/api/xp/enhance)가 강화할 때 1개 쓴다(실패하면 되돌림).
//    · 📌 2026-12-21 유저가 강화 창에서 고른 쿠폰 하나만 쓴다(「사용 안 함」 가능). 고른 값을 안 보내는 옛 화면은 가장 큰 % 로 · 상시 할인(enhanceDiscount)과 합해 50% 까지(COUPON_CAP)
//    · 1개씩 쓰는 규칙(후보 · 순서 · 조건부 소모)은 lib/itemConsume consumeOne 그대로 — 역할 없는 소모형이라 ×N 으로 쌓인다(lib/unitSale)
//    · 봇은 모르는 효과를 건너뛴다(봇 수정 없음)
import Item from "@/models/Item";
import { normalizeEffects } from "@/lib/itemEffects";
import { consumeOne, unconsume, liveUnitsOf } from "@/lib/itemConsume";

export const COUPON_CAP = 50;
// 상시 할인 + 쿠폰 → 다음 1번에 쓰는 %
export const withCoupon = (discount, couponPct) => Math.min(COUPON_CAP, (Number(discount) || 0) + (Number(couponPct) || 0));

const pctOf = (it) => normalizeEffects(it.effects).filter((e) => e.on === "enhanceCoupon").reduce((m, e) => Math.max(m, Number(e.amount) || 0), 0);

// 📌 2026-12-21 강화 창에 보일 쿠폰 표기(이름 · 아이콘) — /api/xp/me 와 강화 응답이 같은 모양을 준다
export const couponItemView = (d) => ({ name: d?.name || "강화 쿠폰", icon: d?.icon || "", imageUrl: d?.imageUrl || "", type: d?.type || "", color: d?.color || "" });

// 쿠폰 아이템 — 30초 기억(아이템 목록은 자주 안 바뀐다)
let cache = { at: 0, list: null };
async function couponItems() {
  if (cache.list && Date.now() - cache.at < 30_000) return cache.list;
  const docs = await Item.find({ "effects.on": "enhanceCoupon" }, { effects: 1, name: 1, icon: 1, imageUrl: 1, type: 1, color: 1 }).lean();
  const list = docs.map((d) => ({ id: String(d._id), pct: pctOf(d), item: couponItemView(d) })).filter((x) => x.pct > 0).sort((a, b) => b.pct - a.pct);
  cache = { at: Date.now(), list };
  return list;
}

/** 이 유저가 가진 강화 쿠폰 — 종류마다 한 줄 [{ id, pct, have(개수), name, icon, imageUrl, type, color }], 할인 큰 순 */
export async function enhanceCouponsOf(userId, now = new Date()) {
  if (!userId) return [];
  const items = await couponItems();
  if (!items.length) return [];
  const counts = await Promise.all(items.map((x) => liveUnitsOf(userId, `i:${x.id}`, now).then((r) => r.length).catch(() => 0)));
  return items.map((x, k) => ({ id: x.id, pct: x.pct, have: counts[k], ...x.item })).filter((c) => c.have > 0);
}

/** 이번 강화에 쓸 쿠폰 — want: 쿠폰 id · "" 사용 안 함 · null(안 보냄 = 옛 화면) 가장 큰 %. 반환 null = 안 씀 · undefined = 고른 쿠폰이 없음 */
export const pickCoupon = (list, want) => (want == null ? list[0] || null : want === "" ? null : list.find((c) => c.id === want));

/** 쿠폰 1개 쓰기 — 성공하면 { id, at }(되돌릴 때 씀), 그 사이 없어졌으면 null */
export async function useEnhanceCoupon(userId, id) {
  const at = new Date();
  const r = await consumeOne({ userId, thing: `i:${id}`, by: "enhance", now: at });
  return r ? { id: r.id, at } : null;
}
export const returnEnhanceCoupon = (used) => (used ? unconsume(used.id, used.at) : false);
