export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { denyIfNotAdmin } from "@/lib/apiAuth";
import XpLog from "@/models/XpLog";

// ── [조회] XP 지급 로그 (관리자 전용, 페이지네이션 + 필터) ──
export async function GET(request) {
  try {
    const deny = await denyIfNotAdmin();
    if (deny) return deny;

    await connectToDatabase();
    const sp = new URL(request.url).searchParams;
    const limit = Math.min(200, Math.max(1, parseInt(sp.get("limit") || "50", 10) || 50));
    const skip = Math.max(0, parseInt(sp.get("skip") || "0", 10) || 0);
    const reason = sp.get("reason");
    const q = sp.get("q");
    // 📌 2026-11-15 지급·내역 — 이름 누른 유저만(userId) · 기간(since 포함 ~ until 미포함, ISO)
    const userId = sp.get("userId");
    const since = sp.get("since") ? new Date(sp.get("since")) : null;
    const until = sp.get("until") ? new Date(sp.get("until")) : null;

    const filter = {};
    if (reason && ["chat", "voice", "attend", "effect", "effect-levelup"].includes(reason)) filter.reason = reason;
    if (q?.trim()) {
      // 사용자명 부분 일치 (정규식 특수문자는 이스케이프)
      const safe = q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.displayName = { $regex: safe, $options: "i" };
    }
    if (userId && /^\d{5,25}$/.test(userId)) filter.userId = userId;
    if ((since && !isNaN(since)) || (until && !isNaN(until))) {
      filter.createdAt = {};
      if (since && !isNaN(since)) filter.createdAt.$gte = since;
      if (until && !isNaN(until)) filter.createdAt.$lt = until;
    }

    const [rows, total] = await Promise.all([
      XpLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      XpLog.countDocuments(filter),
    ]);

    return NextResponse.json({ success: true, data: rows, total });
  } catch (e) {
    console.error("XP 로그 조회 오류:", e);
    return NextResponse.json({ success: false, data: [], total: 0 }, { status: 500 });
  }
}
