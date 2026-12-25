export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { denyIfNotAdmin } from "@/lib/apiAuth";
import { drawPage } from "@/lib/adminDraws";

// ── [조회] 뽑기 내역 (관리자) — ?src=pouch|goedam|fail(미지급만) · ?before · ?since · ?until=<시각 ms>. 응답 { data, next, fails(첫 쪽 — 미지급 수) } ──
export async function GET(request) {
  try {
    const deny = await denyIfNotAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const sp = new URL(request.url).searchParams;
    const src = ["pouch", "goedam", "fail"].includes(sp.get("src")) ? sp.get("src") : "";
    const ms = (k) => Math.max(0, Math.floor(Number(sp.get(k)) || 0));
    const { rows, ...rest } = await drawPage({ src, before: ms("before"), since: ms("since"), until: ms("until") });
    return NextResponse.json({ success: true, data: rows, ...rest });
  } catch (e) {
    console.error("뽑기 내역 조회 오류:", e?.message || e);
    return NextResponse.json({ success: false, data: [] }, { status: 500 });
  }
}
