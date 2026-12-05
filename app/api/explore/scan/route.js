export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { exploreScan } from "@/lib/explore";
import { exploreGate, exploreFail } from "@/lib/exploreApi";

// 📌 항해 탐사(행성마다 하루 1번) — 머무는 행성에서 오늘 아직 탐사하지 않았으면 탐사 지점 세 곳을 연다. 고르기는 /api/explore/land(lib/explore.js exploreScan)
export async function POST() {
  try {
    const g = await exploreGate();
    if (g.deny) return g.deny;
    const r = await exploreScan({ userId: g.userId, userName: g.userName, isAdmin: g.isAdmin });
    if (!r.ok) return exploreFail(r.status || 400, r.error);
    return NextResponse.json(r);
  } catch (e) {
    console.error("항해 탐사 시작 오류:", e);
    return exploreFail(500, "처리 중 오류가 발생했습니다.");
  }
}
