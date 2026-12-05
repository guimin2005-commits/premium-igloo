export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { exploreBossStart, exploreBossEnd } from "@/lib/explore";
import { exploreGate, exploreFail } from "@/lib/exploreApi";

// 📌 보스 「문지기」(11/15 개인 보스 · 360도 직접 조작) — body { action: "start" } → 도전권 · { action: "end", id, cleared, won, corona } → 결과
//    판정 · 이어하기 · 보상은 서버가 다시 거른다(lib/explore.js exploreBossStart · exploreBossEnd)
export async function POST(request) {
  try {
    const g = await exploreGate();
    if (g.deny) return g.deny;
    let b = {};
    try {
      b = await request.json();
    } catch {}
    const r = b?.action === "end"
      ? await exploreBossEnd({ userId: g.userId, userName: g.userName, isAdmin: g.isAdmin, id: b.id, cleared: b.cleared, won: b.won, corona: b.corona })
      : await exploreBossStart({ userId: g.userId, isAdmin: g.isAdmin });
    if (!r.ok) return exploreFail(r.status || 400, r.error);
    return NextResponse.json(r);
  } catch (e) {
    console.error("항해 보스 오류:", e);
    return exploreFail(500, "처리 중 오류가 발생했습니다.");
  }
}
