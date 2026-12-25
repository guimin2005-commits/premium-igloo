export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireUser, denyIfMaintenance } from "@/lib/apiAuth";
import { LEVEL_GIFT } from "@/lib/levelGift";
import Purchase from "@/models/Purchase";

// 📌 선물 상자를 열었다(2026-12-25) — LEVEL 선물 연출(app/level/GiftScene)에서 상자가 열리는 순간 부른다. 내 지급 건의 gift 표시를 "본 것"으로 바꾼다(lib/levelGift)
export async function POST() {
  try {
    const auth = await requireUser();
    if (auth.deny) return auth.deny;
    const maint = await denyIfMaintenance(auth.session);
    if (maint) return maint;
    if (!auth.userId) return NextResponse.json({ success: false, error: "디스코드 계정을 확인할 수 없습니다." }, { status: 400 });
    await connectToDatabase();
    await Purchase.updateMany({ userId: auth.userId, gift: LEVEL_GIFT.key }, { $set: { gift: `${LEVEL_GIFT.key}:seen` } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("선물 연출 기록 실패:", error);
    return NextResponse.json({ success: false, error: "저장하지 못했습니다." }, { status: 500 });
  }
}
