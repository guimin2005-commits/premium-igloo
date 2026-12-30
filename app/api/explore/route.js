export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import { isAdminViewer } from "@/lib/adminViewServer";
import { denyIfLevelClosed } from "@/lib/levelAccess";
import { getExploreView, exploreOpeningPeek } from "@/lib/explore";
import { serverNickName } from "@/lib/exploreApi";
import { EXPLORE_ON } from "@/lib/wip";

// 📌 시즌 3 항해 조회 — lib/explore.js getExploreView(연료를 넣고 지금 모습을 준다).
//    ?peek=1 — LEVEL 카드 입구용: 열려 있는지(on) · 시즌 3 시작 영상을 틀 차례인지(opening — 12/30) · 폰 띠에 보일 지금 자리(spot — 12/30)만(문서를 만들지 않는다 · 호출을 가볍게)
export async function GET(request) {
  // 📌 EXPLORE_ON(lib/wip — 본 사이트는 아직 꺼 둠) 이 false 면 세션 · DB 보다 먼저 닫힘(관리자 시험판도 없음)
  if (!EXPLORE_ON) return NextResponse.json({ ok: false, on: false, error: "지금은 항해를 할 수 없습니다." }, { status: 404 });
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ ok: false, on: false, error: "로그인이 필요합니다." }, { status: 401 });
    await connectToDatabase();
    const closed = await denyIfLevelClosed(session);
    if (closed) return NextResponse.json({ ok: true, on: false });
    const isAdmin = await isAdminViewer(session);
    if (new URL(request.url).searchParams.get("peek")) return NextResponse.json({ ok: true, ...(await exploreOpeningPeek({ userId: session.user.id, isAdmin })) });
    // 서버 부스터 매일 연료(11/15) — 세션의 부스터 여부(디스코드를 다시 묻지 않는다)
    return NextResponse.json(await getExploreView({ userId: session.user.id, userName: serverNickName(session), isAdmin, isBooster: !!session.user.isBooster }));
  } catch (e) {
    console.error("항해 조회 오류:", e);
    return NextResponse.json({ ok: false, error: "조회 중 오류가 발생했습니다." }, { status: 500 });
  }
}
