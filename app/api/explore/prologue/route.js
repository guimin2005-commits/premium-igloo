export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { exploreSeenPrologue } from "@/lib/explore";
import { exploreGate, exploreFail } from "@/lib/exploreApi";

// 📌 항해 프롤로그 「끊기지 않은 신호」를 봤다고 적는다(출항 · 건너뛰기) — 다음부터는 처음 들어와도 띄우지 않는다(lib/explore.js exploreSeenPrologue)
export async function POST() {
  try {
    const g = await exploreGate();
    if (g.deny) return g.deny;
    const r = await exploreSeenPrologue({ userId: g.userId, isAdmin: g.isAdmin });
    if (!r.ok) return exploreFail(r.status || 400, r.error);
    return NextResponse.json(r);
  } catch (e) {
    console.error("항해 프롤로그 오류:", e);
    return exploreFail(500, "처리 중 오류가 발생했습니다.");
  }
}
