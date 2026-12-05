export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { exploreSeenGuide } from "@/lib/explore";
import { exploreGate, exploreFail } from "@/lib/exploreApi";

// 📌 항해 첫 안내(11/15 코치마크)를 끝냈거나 건너뛰었다고 적는다 — body { kind: stage | win }(lib/explore.js exploreSeenGuide)
export async function POST(req) {
  try {
    const g = await exploreGate();
    if (g.deny) return g.deny;
    const body = await req.json().catch(() => ({}));
    const r = await exploreSeenGuide({ userId: g.userId, isAdmin: g.isAdmin, kind: body?.kind });
    if (!r.ok) return exploreFail(r.status || 400, r.error);
    return NextResponse.json(r);
  } catch (e) {
    console.error("항해 첫 안내 오류:", e);
    return exploreFail(500, "처리 중 오류가 발생했습니다.");
  }
}
