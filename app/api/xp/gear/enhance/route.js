export const dynamic = "force-dynamic";

import { randomInt } from "crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import { denyIfLevelClosed } from "@/lib/levelAccess";
import { denyIfMaintenance } from "@/lib/apiAuth";
import { getLevelByXp } from "@/lib/leveling";
import { xpToPoint } from "@/lib/pointRate";
import { logWallet } from "@/lib/wallet";
import { getPerks } from "@/lib/itemPerks";
import { discountedCost } from "@/lib/itemEffects";
import { enhanceCouponsOf, pickCoupon, useEnhanceCoupon, returnEnhanceCoupon, withCoupon } from "@/lib/enhanceCoupon";
import { gearCostOf, gearFailOf, gearLvOf, gearMaxOf, gearRoll } from "@/lib/itemGear";
import { toLv } from "@/lib/itemGearView";
import { gearOpen, loadGear } from "@/lib/itemGearServer";
import UserXp from "@/models/UserXp";

// 📌 2026-12-27 아이템 강화 — body { id, payMethod: "xp" | "point", expectedLevel, expectedCost, coupon? }. 값 · 확률은 lib/itemGear.js
//    실패하면 낸 값이 사라지고, 낮은 확률로 한 단계 떨어진다(12/30 — gearRoll). 할인 · 쿠폰 · 차감 순서는 채팅 · 음성 강화(app/api/xp/enhance)와 같다 — 쿠폰은 실패해도 한 장 쓰인다
//    응답 { success, up(성공했나), down(한 단계 떨어졌나), item: { id, lv, fails, max }, balance, coupons }
const FIELDS = { xp: 1, point: 1, gear: 1 };
const fail = (message, status, extra) => NextResponse.json({ success: false, message, error: message, ...extra }, { status });
const balanceOf = (doc) => ({ xp: doc?.xp ?? 0, point: doc?.point ?? 0 });

export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return fail("로그인이 필요합니다.", 401);
    const maint = await denyIfMaintenance(session);
    if (maint) return maint;
    if (!gearOpen()) return fail("공개 전입니다.", 403);

    const body = await request.json().catch(() => ({}));
    const id = String(body?.id || "");
    const payMethod = body?.payMethod === "point" ? "point" : body?.payMethod === "xp" ? "xp" : "";
    if (!/^[0-9a-f]{24}$/i.test(id) || !payMethod) return fail("아이템과 결제 수단을 골라 주세요.", 400);

    await connectToDatabase();
    const closed = await denyIfLevelClosed(session);
    if (closed) return closed;
    const userId = session.user.id;
    const [doc, perks, coupons] = await Promise.all([
      UserXp.findOne({ userId }, FIELDS).lean(),
      getPerks(userId),
      enhanceCouponsOf(userId).catch(() => []),
    ]);
    const { own, itemOf } = await loadGear(userId, doc?.gear);
    const it = itemOf.get(id);
    if (!own.has(id) || !it) return fail("강화할 수 없는 아이템입니다.", 400);

    const lv = gearLvOf(doc?.gear, id), fails = gearFailOf(doc?.gear, id), max = gearMaxOf(it.rarity);
    const now = (d = doc) => ({ item: { id, lv: gearLvOf(d?.gear, id), fails: gearFailOf(d?.gear, id), max }, balance: balanceOf(d) });
    if (lv >= max) return fail("최대 단계입니다.", 400, now());
    if (body?.expectedLevel != null && Number(body.expectedLevel) !== lv) return fail("단계가 바뀌었습니다. 다시 확인해 주세요.", 409, now());
    const coupon = pickCoupon(coupons, typeof body?.coupon === "string" ? body.coupon : "");
    if (coupon === undefined) return fail("고른 쿠폰이 없습니다. 다시 골라 주세요.", 409, { code: "COUPON_GONE", coupons, ...now() });
    const baseCost = gearCostOf(it.rarity, lv);
    const pct = withCoupon(perks.enhanceDiscount || 0, coupon?.pct);
    const cost = discountedCost(baseCost, pct);
    if (body?.expectedCost != null && Number(body.expectedCost) !== cost) return fail("비용이 바뀌었습니다. 다시 확인해 주세요.", 409, { code: "PRICE_CHANGED", coupons, ...now() });

    const field = payMethod;
    const charged = field === "point" ? xpToPoint(cost) : cost;
    const shortMsg = field === "point" ? "보유 빙옥이 부족합니다." : "보유 XP가 부족합니다.";
    if ((doc?.[field] ?? 0) < charged) return fail(shortMsg, 400, now());
    let used = null;
    if (coupon) {
      used = await useEnhanceCoupon(userId, coupon.id);
      if (!used) return fail("고른 쿠폰이 없습니다. 다시 골라 주세요.", 409, { code: "COUPON_GONE", coupons: await enhanceCouponsOf(userId).catch(() => []), ...now() });
    }

    // 결과를 먼저 뽑고, 단계 · 실패 수 · 잔액이 그대로일 때만 한 번에 적는다 — 연타 · 동시 요청은 하나만 통과
    //    떨어져도 실패 수는 는다 — (단계, 실패 수)가 매번 달라져야 겹친 요청이 걸러진다
    const roll = gearRoll(lv, randomInt(100)), up = roll > 0, down = roll < 0 && lv > 0;
    const zeroOr = (v) => (v === 0 ? { $in: [0, null] } : v);
    let updated = null;
    try {
      updated = await UserXp.findOneAndUpdate(
        { userId, [`gear.lv.${id}`]: zeroOr(lv), [`gear.fail.${id}`]: zeroOr(fails), [field]: { $gte: charged } },
        {
          $inc: { [field]: -charged, ...(field === "xp" ? { passBaseXp: -charged } : {}), [`gear.paid.${field}`]: charged, ...(up ? { [`gear.lv.${id}`]: 1 } : { [`gear.fail.${id}`]: 1, ...(down ? { [`gear.lv.${id}`]: -1 } : {}) }) },
          $set: { updatedAt: new Date(), ...(up ? { [`gear.fail.${id}`]: 0 } : {}) },
        },
        { new: true, projection: FIELDS }
      ).lean();
    } catch (e) {
      await returnEnhanceCoupon(used);
      throw e;
    }
    if (!updated) {
      await returnEnhanceCoupon(used);
      const cur = await UserXp.findOne({ userId }, FIELDS).lean();
      const moved = gearLvOf(cur?.gear, id) !== lv || gearFailOf(cur?.gear, id) !== fails;
      return fail(moved ? "단계가 바뀌었습니다. 다시 확인해 주세요." : shortMsg, moved ? 409 : 400, now(cur));
    }

    await logWallet({
      userId, currency: field, amount: -charged, kind: "enhance",
      label: `강화 · ${it.name} +${lv + 1}${up ? "" : down ? ` 실패, ${toLv(lv - 1)} 하락` : " 실패"}`,
      meta: { kind: "item", itemId: id, level: lv + 1, up, ...(down ? { down } : {}), ...(pct > 0 ? { baseCost, discountPct: pct } : {}), ...(used ? { couponPct: coupon.pct } : {}) },
    });
    if (field === "xp") await UserXp.updateOne({ userId }, { $set: { level: getLevelByXp(updated.xp ?? 0), needsRoleSync: true } });
    return NextResponse.json({
      success: true, up, down, charged, payMethod,
      couponName: used ? coupon.name : "",
      coupons: used ? await enhanceCouponsOf(userId).catch(() => coupons) : coupons,
      ...now(updated),
    });
  } catch (e) {
    console.error("아이템 강화 오류:", e);
    return fail("강화 중 오류가 발생했습니다.", 500);
  }
}
