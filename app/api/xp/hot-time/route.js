export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import BotSetting from "@/models/BotSetting";
import XpLog from "@/models/XpLog";
import { hotTimeOutlook, hotTimeDays, hotTimeMults } from "@/lib/hotTime";
import { hotClaimEntry, hotRewardState } from "@/lib/hotReward";
import { hotClaimUntil } from "@/lib/hotRewardRules";

// 📌 핫타임 진행도 — 레벨 화면 카드 아래 핫타임 띠를 누르면 뜨는 창(app/level/HotTime.js). 2026-10-25 운영자 "클릭하면 핫타임 이벤트 진행도가 보이게"
//    기간 · 날마다 배수(lib/hotTime hotTimeDays) + 이번 핫타임 동안 내가 더 받은 XP(XpLog.hot — 봇 bot/src/xp.js 가 채팅 · 음성 줄에 남긴다).
//    XpLog.hot 은 핫타임 몫에 그 몫의 패스 가속까지 더한 값이라(이벤트 패스 진행도에서 빼려고) 줄마다 amount / (amount + passBoost) 를 곱해 XP 몫만 센다
const KST = 9 * 3600e3;
const kstDayStart = (now) => {
  const k = new Date(now + KST);
  return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate()) - KST);
};

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });
    }

    await connectToDatabase();
    const setting = await BotSetting.findOne(
      { key: "main" },
      { hotTimeOn: 1, hotTimeName: 1, hotTimeFrom: 1, hotTimeUntil: 1, hotTimeWeekdayMult: 1, hotTimeWeekendMult: 1, hotTimes: 1 },
    ).lean();
    const now = Date.now();
    // 📌 2026-12-05 예고 — 시간대 밖(wait) · 기간 전(soon)에도 그 일정으로 창을 채운다(on 은 「보여 줄 일정 있음」, state 로 나눔). soon 이면 더 받은 XP 는 셀 게 없다
    let h = hotTimeOutlook(setting, now);
    // 📌 2026-12-31 끝났지만 참여 보상을 받을 수 있는 동안 — 그 일정으로 채운다(state "claim")
    const ended = h.state === "none" ? hotClaimEntry(setting, now) : null;
    if (ended) h = { state: "claim", entry: ended, name: ended.name, mult: Math.max(ended.weekdayMult, ended.weekendMult), weekend: false, from: ended.from, until: ended.until, next: null };
    if (h.state === "none") return NextResponse.json({ success: true, on: false });

    const today = kstDayStart(now);
    const rewards = await hotRewardState(session.user.id, h.entry, now);
    const rows = h.state === "soon" ? [] : await XpLog.aggregate([
      { $match: { userId: session.user.id, hot: { $gt: 0 }, createdAt: { $gte: new Date(h.from), $lt: new Date(h.until) } } },
      {
        $group: {
          _id: { r: "$reason", t: { $gte: ["$createdAt", today] } },
          xp: { $sum: { $round: [{ $divide: [{ $multiply: ["$hot", "$amount"] }, { $max: [1, { $add: ["$amount", { $ifNull: ["$passBoost", 0] }] }] }] }, 0] } },
        },
      },
    ]);
    const xp = { total: 0, today: 0, chat: 0, voice: 0 };
    for (const r of rows) {
      const v = Math.max(0, Math.round(Number(r.xp) || 0));
      xp.total += v;
      if (r._id?.t) xp.today += v;
      if (r._id?.r === "chat") xp.chat += v;
      else if (r._id?.r === "voice") xp.voice += v;
    }

    return NextResponse.json({
      success: true,
      on: true,
      state: h.state,
      next: h.next,
      name: h.name,
      mult: h.mult,
      weekend: h.weekend,
      from: h.from,
      until: h.until,
      // 📌 2026-11-14 핫타임 일정 — 지금 걸린 일정 한 줄 기준(기간 · 날마다 배수). 기간은 일정 전체(시간대와 상관없이)
      mults: hotTimeMults(h.entry),
      days: hotTimeDays(h.entry),
      xp,
      id: h.entry.id,
      claimUntil: h.state === "claim" ? hotClaimUntil(h.entry) : null,
      rewards, // 참여 보상 { claimUntil, steps, days } · 보상 없는 일정이면 null
    });
  } catch (e) {
    console.error("[xp/hot-time]", e);
    return NextResponse.json({ success: false, error: "핫타임 정보를 불러오지 못했습니다." }, { status: 500 });
  }
}
