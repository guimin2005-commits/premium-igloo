export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { exploreSeenOpening } from "@/lib/explore";
import { exploreGate, exploreFail } from "@/lib/exploreApi";

// 📌 2026-12-30 시즌 3 시작 영상(app/level/OpeningFilm)을 봤다고 적는다(끝까지 봄 · 건너뜀) — 다음부터는 LEVEL 에 들어와도 틀지 않는다(lib/explore.js exploreSeenOpening)
//    보상이 없는 기록이라 XP 획득 중단인 사람도 적는다(xpStop: false)
export async function POST() {
  try {
    const g = await exploreGate({ xpStop: false });
    if (g.deny) return g.deny;
    const r = await exploreSeenOpening({ userId: g.userId, isAdmin: g.isAdmin });
    if (!r.ok) return exploreFail(r.status || 400, r.error);
    return NextResponse.json(r);
  } catch (e) {
    console.error("항해 시작 영상 오류:", e);
    return exploreFail(500, "처리 중 오류가 발생했습니다.");
  }
}
