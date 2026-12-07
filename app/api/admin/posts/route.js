export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { connectToDatabase } from "@/lib/mongodb";
import Post from "@/models/Post";

// 📌 2026-12-07 관리 › 콘텐츠 › 글 목록 — 쓴 글 전부(가린 글 · 예약 글 · 서포터즈 포함)를 목록에 필요한 칸만.
//    본문 · 배너 · 대진표 · 설문은 싣지 않는다(DB 전송이 초당 100KB 남짓이라 큰 칸을 읽으면 몇 초씩 걸린다 — lib/postBanner.js)
//    고치기 · 가리기 · 지우기는 글 API(app/api/posts/[id])를 그대로 쓴다
const FIELDS = "title category recruitSubCategory hidden publishAt createdAt isPinned noticeTag eventTag tournamentPhase";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.deny) return auth.deny;
  try {
    await connectToDatabase();
    const rows = await Post.find({}).select(FIELDS).sort({ createdAt: -1 }).lean();
    return NextResponse.json({ success: true, data: rows.map((p) => ({ ...p, _id: String(p._id) })) });
  } catch (e) {
    console.error("글 목록 오류:", e);
    return NextResponse.json({ success: false, message: "글 목록을 불러오지 못했습니다." }, { status: 500 });
  }
}
