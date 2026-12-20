export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import { isAdminViewer } from "@/lib/adminViewServer";
import { getCoinState, getCoinMeta } from "@/lib/eventCoin";

// ── [조회] 이벤트 코인(크리스마스 코인) ──
//    ?meta=1 → { ok, on, title, coinName, phase, 기간, balance?, added?, claimable? } — 레벨 페이지 이벤트 단추 · 「코인 +N」 알림용(적립 맞추기 포함)
//    그 밖   → { ok, on, ...상태 } — 잔액 · 오늘 적립 · 이벤트 퀘스트 · 상점 · 산타 주머니 · 최근 내역. 비로그인은 guest(상점 · 주머니 목록만)
//    📌 적립은 조회할 때 기록으로 다시 세어 맞춘다(lib/eventCoin.js syncCoins — 20초에 한 번까지)
export async function GET(request) {
  try {
    const meta = new URL(request.url).searchParams.get("meta") === "1";
    const session = await getServerSession(authOptions);
    await connectToDatabase();
    const userId = session?.user?.id || "";
    const opts = { userName: session?.user?.name || "", isAdmin: session ? await isAdminViewer(session) : false };
    const state = meta ? await getCoinMeta(userId, opts) : await getCoinState(userId, opts);
    return NextResponse.json({ ok: true, ...state });
  } catch (e) {
    console.error("이벤트 코인 조회 오류:", e);
    return NextResponse.json({ ok: false, error: "조회 중 오류가 발생했습니다." }, { status: 500 });
  }
}
