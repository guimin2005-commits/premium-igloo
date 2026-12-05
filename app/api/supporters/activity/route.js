export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import { isSupporterViewer } from "@/lib/adminViewServer";
import { monthKeyKST, prevMonthKey, getActivityDetail } from "@/lib/supporters";

// ── [조회] 내 활동 상세 — 「활동」 탭 · 달력 그날 창. 본인 것만, 이번 달과 지난 달만(재료 보관 기간) ──
export async function GET(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.name) {
      return NextResponse.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });
    }
    if (!(await isSupporterViewer(session))) {
      return NextResponse.json({ success: false, error: "서포터즈 전용입니다." }, { status: 403 });
    }
    const current = monthKeyKST();
    const month = new URL(req.url).searchParams.get("month") || current;
    if (month !== current && month !== prevMonthKey(current)) {
      return NextResponse.json({ success: false, error: "볼 수 없는 달입니다." }, { status: 400 });
    }
    await connectToDatabase();
    const detail = await getActivityDetail(session.user.id || "", month);
    if (!detail) {
      return NextResponse.json({ success: false, error: "조회 중 오류가 발생했습니다." }, { status: 400 });
    }
    return NextResponse.json({ success: true, ...detail });
  } catch (e) {
    console.error("서포터즈 활동 상세 조회 오류:", e);
    return NextResponse.json({ success: false, error: "조회 중 오류가 발생했습니다." }, { status: 500 });
  }
}
