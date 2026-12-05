export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { exploreCraft } from "@/lib/explore";
import { exploreGate, exploreFail } from "@/lib/exploreApi";

// 📌 기체 고르기 · 바꾸기(11/15 운영자 「기체 고르기」 "ㅇㅋ ㄱ") — body { craft: silver | shadow }. 처음은 어디서나, 그 뒤는 초승 정거장에서만(lib/explore.js exploreCraft)
export async function POST(request) {
  try {
    const g = await exploreGate();
    if (g.deny) return g.deny;
    let body = {};
    try {
      body = await request.json();
    } catch {}
    const r = await exploreCraft({ userId: g.userId, isAdmin: g.isAdmin, craft: body?.craft });
    if (!r.ok) return exploreFail(r.status || 400, r.error);
    return NextResponse.json(r);
  } catch (e) {
    console.error("기체 고르기 오류:", e);
    return exploreFail(500, "처리 중 오류가 발생했습니다.");
  }
}
