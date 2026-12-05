export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import { isSupporterViewer } from "@/lib/adminViewServer";
import { clampLimit, listSanctions, publicSanction } from "@/lib/supporterSanctions";

// ── [조회] 제재 기록 — 관리자가 공개한 것만, 시작 시각 최신순. ?limit= (기본 50, 최대 100) ──
export async function GET(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.name) {
      return NextResponse.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });
    }
    if (!(await isSupporterViewer(session))) {
      return NextResponse.json({ success: false, error: "서포터즈 전용입니다." }, { status: 403 });
    }
    await connectToDatabase();

    const limit = clampLimit(new URL(request.url).searchParams.get("limit"));
    const now = new Date();
    const rows = await listSanctions({ visibleOnly: true, limit });
    return NextResponse.json({ success: true, items: rows.map((d) => publicSanction(d, now)) });
  } catch (e) {
    console.error("서포터즈 제재 기록 조회 오류:", e);
    return NextResponse.json({ success: false, error: "조회 중 오류가 발생했습니다." }, { status: 500 });
  }
}
