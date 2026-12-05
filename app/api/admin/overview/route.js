export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import { levelOverview } from "@/lib/levelOverview";

// 📌 2026-11-14 관리 › 현황(app/admin/overview) — 세션 · 핫타임 일정 · 기간제 부스트의 진행 중 · 예정 · 준비 중과 바로잡을 것. 읽기만 한다. 관리자 전용.
//    GET → { success, today, alerts: [{ key, text, action }], live, soon, prep } (lib/levelOverview.js)
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return auth.deny;
    await connectToDatabase();
    return NextResponse.json({ success: true, ...(await levelOverview()) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[admin/overview]", e);
    return NextResponse.json({ success: false, message: "현황을 불러오지 못했습니다.", error: "현황을 불러오지 못했습니다." }, { status: 500 });
  }
}
