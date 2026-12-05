export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { exploreChoose } from "@/lib/explore";
import { exploreGate, exploreFail } from "@/lib/exploreApi";

// 📌 항해 사건 고르기 — body { choice }(번호). 결과 · 보상은 lib/explore.js exploreChoose 가 서버에서 굴린다
export async function POST(request) {
  try {
    const g = await exploreGate();
    if (g.deny) return g.deny;
    const b = await request.json().catch(() => ({}));
    const r = await exploreChoose({ userId: g.userId, userName: g.userName, isAdmin: g.isAdmin, choice: b?.choice });
    if (!r.ok) return exploreFail(r.status || 400, r.error);
    return NextResponse.json(r);
  } catch (e) {
    console.error("항해 사건 오류:", e);
    return exploreFail(500, "처리 중 오류가 발생했습니다.");
  }
}
