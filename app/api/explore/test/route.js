export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { exploreTestTool } from "@/lib/explore";
import { exploreGate, exploreFail } from "@/lib/exploreApi";

// 📌 항해 화면 「연습 도구」 — body { action, to }. 연습 회차(항해를 켜기 전 관리자)의 연습 문서만 건드린다(lib/explore.js exploreTestTool)
//    action: fill 연료 채우기 · reset 처음부터 다시 · arrive 바로 도착 · warp 원하는 곳으로 이동(to) · bonus 보너스 자리 보기 · event 사건 다시 받기 · rescan 오늘 탐사 다시
export async function POST(request) {
  try {
    const g = await exploreGate();
    if (g.deny) return g.deny;
    if (!g.isAdmin) return exploreFail(403, "연습 모드에서만 사용할 수 있습니다.");
    const b = await request.json().catch(() => ({}));
    const r = await exploreTestTool({ userId: g.userId, isAdmin: g.isAdmin, action: b?.action, to: b?.to });
    if (!r.ok) return exploreFail(r.status || 400, r.error);
    return NextResponse.json(r);
  } catch (e) {
    console.error("항해 연습 도구 오류:", e);
    return exploreFail(500, "처리 중 오류가 발생했습니다.");
  }
}
