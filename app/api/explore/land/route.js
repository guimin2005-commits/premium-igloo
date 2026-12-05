export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { exploreLand } from "@/lib/explore";
import { exploreGate, exploreFail } from "@/lib/exploreApi";

// 📌 항해 탐사 지점 고르기(첫 도착) — body { spot }(0~2). 보너스 자리 · 보상은 lib/explore.js exploreLand 가 서버에서 정한다
export async function POST(request) {
  try {
    const g = await exploreGate();
    if (g.deny) return g.deny;
    const b = await request.json().catch(() => ({}));
    const r = await exploreLand({ userId: g.userId, userName: g.userName, isAdmin: g.isAdmin, spot: b?.spot });
    if (!r.ok) return exploreFail(r.status || 400, r.error);
    return NextResponse.json(r);
  } catch (e) {
    console.error("항해 탐사 오류:", e);
    return exploreFail(500, "처리 중 오류가 발생했습니다.");
  }
}
