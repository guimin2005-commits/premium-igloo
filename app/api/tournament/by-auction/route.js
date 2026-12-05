export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getSession } from "@/lib/apiAuth";
import { isAdminViewer } from "@/lib/adminViewServer";
import Post from "@/models/Post";

// 📌 경매 → 묶인 대회(대회 ⊃ 경매 A안). 경매 방 머리 「대회로」가 쓴다. 안 묶였으면 postId 가 빈 값
export async function GET(request) {
  try {
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!/^[0-9a-f]{24}$/i.test(id)) return NextResponse.json({ success: true, postId: "", title: "" });
    await connectToDatabase();
    const p = await Post.findOne({ category: "대회", tournamentAuctionId: id }, { title: 1, hidden: 1, publishAt: 1 }).lean();
    const closed = p && (p.hidden || (!!p.publishAt && new Date(p.publishAt) > new Date()));
    if (!p || (closed && !(await isAdminViewer(await getSession())))) return NextResponse.json({ success: true, postId: "", title: "" });
    return NextResponse.json({ success: true, postId: String(p._id), title: p.title || "" });
  } catch {
    return NextResponse.json({ success: false, postId: "", title: "" }, { status: 500 });
  }
}
