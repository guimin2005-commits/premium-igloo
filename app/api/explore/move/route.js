export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { exploreMove } from "@/lib/explore";
import { exploreGate, exploreFail } from "@/lib/exploreApi";

// 📌 항해 출발 — body { to, mode: "base" | "hyper" }. 이어진 항로 · 연료 · 도착 예정 시각은 lib/explore.js exploreMove 가 서버에서 판정한다.
//    도착(첫 도착 · 사건)은 도착 시각이 지난 뒤 GET /api/explore 가 처리한다(11/7 실제 도착 시간)
export async function POST(request) {
  try {
    const g = await exploreGate();
    if (g.deny) return g.deny;
    const b = await request.json().catch(() => ({}));
    const r = await exploreMove({ userId: g.userId, userName: g.userName, isAdmin: g.isAdmin, to: b?.to, mode: b?.mode });
    if (!r.ok) return exploreFail(r.status || 400, r.error);
    return NextResponse.json(r);
  } catch (e) {
    console.error("항해 이동 오류:", e);
    return exploreFail(500, "이동 중 오류가 발생했습니다.");
  }
}
