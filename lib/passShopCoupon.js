// 📌 2026-12-30 시즌 패스 「ARCTIC 할인권」 — 효과 shopCoupon 이 붙은 아이템 보상은 쿠폰함(UserCoupon)에 한 장 넣는다.
//    쿠폰 문서는 아이템마다 하나(코드 PASS-<아이템 id>), 받은 사람만 쓴다(ownedOnly — 결제 app/api/shop/checkout 이 쿠폰함의 한 장을 먼저 잡는다)
import Coupon from "@/models/Coupon";
import UserCoupon from "@/models/UserCoupon";
import { normalizeEffects } from "@/lib/itemEffects";

/** 이 아이템이 ARCTIC 할인권이면 할인 %(아니면 0) */
export const shopCouponPct = (item) =>
  normalizeEffects(item?.effects).filter((e) => e.on === "shopCoupon").reduce((m, e) => Math.max(m, Number(e.amount) || 0), 0);

export async function issuePassShopCoupon(userId, userName, item, pct) {
  const code = `PASS-${String(item._id).toUpperCase()}`;
  const set = { name: item.name, value: pct };
  const make = () => Coupon.findOneAndUpdate(
    { code },
    { $set: set, $setOnInsert: { kind: "discount", type: "percent", payScope: "both", perUserLimit: 0, maxUses: 0, ownedOnly: true, active: true } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  ).lean();
  // 두 사람이 동시에 처음 받으면 한쪽은 11000 — 그 사이 만들어진 문서를 다시 집는다
  const coupon = await make().catch((e) => { if (e?.code === 11000) return make(); throw e; });
  await UserCoupon.create({ userId, userName: userName || "", couponId: String(coupon._id), code, source: "pass" });
  return coupon;
}
