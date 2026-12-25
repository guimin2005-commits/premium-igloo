export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import { adminScheduleView } from "@/lib/adminSchedule";

// 📌 관리 › 일정 — 핫타임 · 부스트 · 시즌/이벤트 · 손으로 적은 일정 전부(lib/adminSchedule.js). 읽기만 한다. 관리자 전용.
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return auth.deny;
    await connectToDatabase();
    return NextResponse.json({ success: true, ...(await adminScheduleView()) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[admin/schedule]", e);
    return NextResponse.json({ success: false, message: "일정을 불러오지 못했습니다.", error: "일정을 불러오지 못했습니다." }, { status: 500 });
  }
}
