export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import { isSupporterViewer } from "@/lib/adminViewServer";
import { monthKeyKST } from "@/lib/supporters";
import { monthInRange, scheduleView } from "@/lib/supporterSchedule";

// ── [조회] 서포터즈 홈 달력 — ?month=YYYY-MM (없으면 이번 달, 이번 달 앞뒤 24개월까지) ──
//    items: 그 달에 걸친 일정 · upcoming: 아직 안 끝난 일정 가까운 순 12개 (lib/supporterSchedule.js)
export async function GET(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.name) {
      return NextResponse.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });
    }
    if (!(await isSupporterViewer(session))) {
      return NextResponse.json({ success: false, error: "서포터즈 전용입니다." }, { status: 403 });
    }

    const raw = new URL(request.url).searchParams.get("month");
    const month = raw ? monthInRange(raw) : monthKeyKST();
    if (!month) {
      return NextResponse.json({ success: false, error: "월 형식이 올바르지 않습니다." }, { status: 400 });
    }
    await connectToDatabase();

    return NextResponse.json({ success: true, ...(await scheduleView(month)) });
  } catch (e) {
    console.error("서포터즈 일정 조회 오류:", e);
    return NextResponse.json({ success: false, error: "조회 중 오류가 발생했습니다." }, { status: 500 });
  }
}
