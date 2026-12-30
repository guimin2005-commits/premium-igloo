export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { exploreHyper } from "@/lib/explore";
import { exploreGate, exploreFail } from "@/lib/exploreApi";

// 📌 항행 중 초고속 전환(12/30 운영자 "항해 간에 갑자기 시간을 줄이고 싶을 수 있으니까 중간 연료 소모 가능하게도") — body 없음.
//    연료 · 남은 시간은 lib/explore.js exploreHyper 가 서버에서 판정한다
export async function POST() {
  try {
    const g = await exploreGate();
    if (g.deny) return g.deny;
    const r = await exploreHyper({ userId: g.userId, isAdmin: g.isAdmin });
    if (!r.ok) return exploreFail(r.status || 400, r.error);
    return NextResponse.json(r);
  } catch (e) {
    console.error("항해 초고속 전환 오류:", e);
    return exploreFail(500, "전환 중 오류가 발생했습니다.");
  }
}
