export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import { denyIfLevelClosed } from "@/lib/levelAccess";
import { denyIfMaintenance } from "@/lib/apiAuth";
import { getLevelByXp } from "@/lib/leveling";
import { logWallet } from "@/lib/wallet";
import { xpToPoint } from "@/lib/pointRate";
import { gearStateOf } from "@/lib/itemGear";
import { GEAR_FROM, gearOpen, gearViewOf, loadGear } from "@/lib/itemGearServer";
import UserXp from "@/models/UserXp";

// 📌 2026-12-27 아이템 장착 — body { op: "on" | "off", id } 장착 · 해제, { op: "slot", payMethod: "xp" | "point", expectedCost(XP 값) } 다음 칸 열기(빙옥은 lib/pointRate 환율 — 운영자 12/27). 규칙은 lib/itemGear.js
//    응답 gear = { on, slots, free, nextCost }(인벤토리 응답 gear 와 같은 모양). 봇에는 1분 안에 반영된다(bot/src/itemEffects.js)
const FIELDS = { xp: 1, point: 1, gear: 1 };
const fail = (message, status, extra) => NextResponse.json({ success: false, message, error: message, ...extra }, { status });

export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return fail("로그인이 필요합니다.", 401);
    const maint = await denyIfMaintenance(session);
    if (maint) return maint;
    if (!gearOpen()) return fail("공개 전입니다.", 403);

    const body = await request.json().catch(() => ({}));
    const op = ["on", "off", "slot"].includes(body?.op) ? body.op : "";
    const id = String(body?.id || "");
    if (!op || (op !== "slot" && !/^[0-9a-f]{24}$/i.test(id))) return fail("요청을 읽을 수 없습니다.", 400);

    await connectToDatabase();
    const closed = await denyIfLevelClosed(session);
    if (closed) return closed;
    const userId = session.user.id;
    const doc = await UserXp.findOne({ userId }, FIELDS).lean();
    const { own, state } = await loadGear(userId, doc?.gear);
    const viewWith = (gear) => gearViewOf(gearStateOf({ own, gear, from: GEAR_FROM }));

    if (op === "slot") {
      const cost = state.nextCost;
      if (cost == null) return fail("칸을 모두 열었습니다.", 400, { gear: gearViewOf(state) });
      if (body?.expectedCost != null && Number(body.expectedCost) !== cost) return fail("값이 바뀌었습니다. 다시 확인해 주세요.", 409, { gear: gearViewOf(state) });
      const cur = Math.max(0, Math.floor(Number(doc?.gear?.slots) || 0));
      const nth = state.slots + 1;
      const field = body?.payMethod === "point" ? "point" : "xp";
      const charged = field === "point" ? xpToPoint(cost) : cost;
      // 원자 갱신 한 번 — 산 칸 수 가드 + 잔액 가드. 시즌 패스 기준선도 같은 폭으로 내린다(app/api/xp/enhance 와 같게)
      const updated = await UserXp.findOneAndUpdate(
        { userId, "gear.slots": cur === 0 ? { $in: [0, null] } : cur, [field]: { $gte: charged } },
        { $inc: { [field]: -charged, ...(field === "xp" ? { passBaseXp: -charged } : {}), "gear.slots": 1, [`gear.paid.${field}`]: charged }, $set: { updatedAt: new Date() } },
        { new: true, projection: FIELDS }
      ).lean();
      if (!updated) {
        const now = await UserXp.findOne({ userId }, FIELDS).lean();
        const moved = Math.max(0, Math.floor(Number(now?.gear?.slots) || 0)) !== cur;
        return fail(moved ? "칸 수가 바뀌었습니다. 다시 확인해 주세요." : field === "point" ? "보유 빙옥이 부족합니다." : "보유 XP가 부족합니다.", moved ? 409 : 400, { gear: viewWith(now?.gear) });
      }
      await logWallet({ userId, currency: field, amount: -charged, kind: "gear-slot", label: `장비 ${nth}번째 칸`, meta: { slot: nth } });
      if (field === "xp") await UserXp.updateOne({ userId }, { $set: { level: getLevelByXp(updated.xp ?? 0), needsRoleSync: true } });
      return NextResponse.json({ success: true, message: `${nth}번째 칸을 열었습니다`, gear: viewWith(updated.gear), balance: { xp: updated.xp ?? 0, point: updated.point ?? 0 } });
    }

    if (!own.has(id)) return fail("장착할 수 없는 아이템입니다.", 400, { gear: gearViewOf(state) });
    let on = state.on;
    if (op === "on" && !on.includes(id)) {
      if (on.length >= state.slots) return fail("장비 칸이 다 찼습니다.", 400, { code: "FULL", gear: gearViewOf(state) });
      on = [...on, id];
    }
    if (op === "off") on = on.filter((x) => x !== id);
    // 지금 가진 것 가운데 안 낀 것은 off 로 — 새로 얻는 아이템만 빈 칸에 저절로 들어가게
    const off = state.ids.filter((x) => !on.includes(x));
    const updated = await UserXp.findOneAndUpdate(
      { userId },
      { $set: { "gear.on": on, "gear.off": off, updatedAt: new Date() } },
      { new: true, projection: FIELDS, ...(doc ? {} : { upsert: true, setDefaultsOnInsert: true }) }
    ).lean();
    return NextResponse.json({ success: true, gear: viewWith(updated?.gear) });
  } catch (e) {
    console.error("아이템 장착 오류:", e);
    return fail("처리 중 오류가 발생했습니다.", 500);
  }
}
