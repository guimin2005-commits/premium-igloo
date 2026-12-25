export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import { getPassState } from "@/lib/seasonPass";
import { isDraftMode } from "@/lib/catalogDraft";

// ── [조회] 내 시즌 패스 진행도 ──
//    진행도·해금·수령 여부는 전부 서버가 계산한다. 화면은 받은 그대로 그리기만 하면 된다.
//    📌 ?preview=<시즌 번호> — 다음 시즌 패스 미리보기(보기만, 받기 · 해금 잠김). 테스트 사이트(localhost 초안 모드)에서만 듣고 본 사이트는 무시한다
export async function GET(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, message: "로그인이 필요합니다." }, { status: 401 });
    }

    await connectToDatabase();
    const pv = Math.floor(Number(new URL(request.url).searchParams.get("preview")) || 0);
    const state = await getPassState(session.user.id, pv >= 3 && isDraftMode() ? { preview: pv } : {});
    return NextResponse.json({ success: true, ...state });
  } catch (e) {
    console.error("시즌 패스 조회 오류:", e);
    return NextResponse.json({ success: false, message: "조회 중 오류가 발생했습니다." }, { status: 500 });
  }
}
