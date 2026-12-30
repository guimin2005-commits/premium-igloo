export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import { denyIfLevelClosed } from "@/lib/levelAccess";
import { denyIfMaintenance } from "@/lib/apiAuth";
import { denyIfXpStopped } from "@/lib/xpStop";
import BotSetting from "@/models/BotSetting";
import { claimHotReward } from "@/lib/hotReward";

// 📌 핫타임 참여 보상 받기 — body { id, ymd, min }. 참여 시간은 lib/hotReward.js 가 기록으로 다시 센다(보낸 값은 어느 칸인지만)
const fail = (status, error) => NextResponse.json({ success: false, error }, { status });
const relay = async (res) => {
  const j = await res.clone().json().catch(() => ({}));
  return fail(res.status, j?.error || j?.message || "지금은 받을 수 없습니다.");
};

export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return fail(401, "로그인이 필요합니다.");
    const maint = await denyIfMaintenance(session);
    if (maint) return relay(maint);
    const b = await request.json().catch(() => null);
    const id = String(b?.id || ""), ymd = String(b?.ymd || ""), min = Number(b?.min);
    if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(ymd) || !Number.isInteger(min)) return fail(400, "요청이 올바르지 않습니다.");
    await connectToDatabase();
    const closed = await denyIfLevelClosed(session);
    if (closed) return relay(closed);
    const stopped = await denyIfXpStopped(session.user.id);
    if (stopped) return relay(stopped);
    const setting = await BotSetting.findOne({ key: "main" }, { hotTimes: 1 }).lean();
    const r = await claimHotReward({ userId: session.user.id, setting, hotId: id, ymd, min });
    if (!r.ok) return fail(r.status, r.error);
    return NextResponse.json({ success: true, reward: r.reward, rewards: r.state });
  } catch (e) {
    console.error("[xp/hot-time/claim]", e);
    return fail(500, "보상을 받지 못했습니다. 다시 눌러 주세요.");
  }
}
