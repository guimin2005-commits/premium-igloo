export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { exploreTankBuy } from "@/lib/explore";
import { exploreGate, exploreFail } from "@/lib/exploreApi";

// 📌 연료 탱크 빙옥 업그레이드(11/15 운영자 "연료 담는 통 업그레이드하면 칸 수가 늘어나는 것도") — 한 단계씩. body { expect: 화면이 본 값 }
//    값 · 단계 · 빙옥 차감은 서버가 다시 판정한다(lib/explore.js exploreTankBuy)
export async function POST(request) {
  try {
    const g = await exploreGate();
    if (g.deny) return g.deny;
    let body = {};
    try {
      body = await request.json();
    } catch {}
    const r = await exploreTankBuy({ userId: g.userId, userName: g.userName, isAdmin: g.isAdmin, expect: body?.expect });
    if (!r.ok) return exploreFail(r.status || 400, r.error, r.code ? { code: r.code } : {});
    return NextResponse.json(r);
  } catch (e) {
    console.error("연료 탱크 업그레이드 오류:", e);
    return exploreFail(500, "처리 중 오류가 발생했습니다.");
  }
}
