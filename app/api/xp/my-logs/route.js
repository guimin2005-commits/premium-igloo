export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import XpLog from "@/models/XpLog";
import Payout from "@/models/Payout";
import WalletLog from "@/models/WalletLog";
import QuestClaim from "@/models/QuestClaim";
import { stripAdminTag } from "@/lib/admins";
import { currentSeason } from "@/lib/season";
import { usesPassXp, questPeriodOf } from "@/lib/passXp";
import { isDraftMode } from "@/lib/catalogDraft";

// KST 기준 오늘 00:00 / 이번 달 1일 00:00 (UTC Date로 반환) — leaderboard의 kstMonthStart와 동일 방식
const kstDayStart = () => {
  const kstNow = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const start = Date.UTC(kstNow.getUTCFullYear(), kstNow.getUTCMonth(), kstNow.getUTCDate(), 0, 0, 0);
  return new Date(start - 9 * 60 * 60 * 1000);
};
const kstMonthStart = () => {
  const kstNow = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const start = Date.UTC(kstNow.getUTCFullYear(), kstNow.getUTCMonth(), 1, 0, 0, 0);
  return new Date(start - 9 * 60 * 60 * 1000);
};

// 📌 보상 XP — 퀘스트 · 시즌 패스 · 운영진 지급 · 쿠폰 · 서포터즈 등 지급 대기열(Payout)로 들어온 XP.
//    봇 processPayouts 는 UserXp.xp 만 올리고 XpLog 를 쓰지 않아, XpLog 만 보면 피드 · '오늘 획득'에서 빠진다.
//    2026-10-04 "보상 XP도 같이 보여서 'XP가 어디서 늘었는지' 바로 알 수 있습니다" — 반영된(paid) 양수 XP 지급만 더한다.
//    운영진 회수 · 초기화(음수 · 0)는 '획득'이 아니라 넣지 않는다 — 초기화 기록(kind "reset" · 관리자 · 퇴장)은 금액과 상관없이 뺀다(랭킹 monthBoard 와 같다).
//    빙옥(currency "point")은 XP 가 아니라 뺀다.
//    줄 이름은 내역(app/api/xp/ledger)과 같다 — 사유(관리자 이름 꼬리는 뗀다), 비었으면 출처 이름
const FEED_LIMIT = 15;
const PAYOUT_SOURCE = {
  manual: "운영진 지급",
  admin: "운영진 지급",
  quest: "퀘스트 보상",
  pass: "시즌 패스 보상",
  "event-pass": "이벤트 패스 보상",
  explore: "항해", // 📌 2026-11-07 시즌 3 항해(lib/explore.js EXPLORE_SOURCE)
  goedam: "괴담회 추첨",
  booster: "부스터 보상",
  invite: "친구 초대",
  achievement: "업적 보상",
  code: "쿠폰 보상",
  supporter: "서포터즈 보상",
  referral: "초대 보상",
  "role-refund": "역할 환불",
};
const GAIN_PAYOUT = (userId) => ({ userId, status: "paid", currency: { $ne: "point" }, amount: { $gt: 0 }, kind: { $ne: "reset" } });

// ── [조회] 로그인한 유저 본인의 최근 XP 로그 + 오늘/이번 달 획득 합산 ──
//    내 대시보드(/level) 실시간 위젯용. 로그는 봇이 기록하며 100일 TTL(models/XpLog). 보상 XP(Payout)는 위 GAIN_PAYOUT 을 함께 센다.
export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });
    }

    await connectToDatabase();
    const userId = session.user.id;
    const dayStart = kstDayStart();
    const monthStart = kstMonthStart();
    // 📌 2026-10-25 XP 테이블 목표 계산기 「활동하면 약 N분」 — 활동할 때 속도. 최근 7일 활동 XP(XpLog — 채팅 · 음성 · 그 칸의 효과)를
    //    채팅 · 음성 XP 를 받은 5분 칸 수로 나눠 「활동 1분에 얼마」를 낸다(운영자 "나 몇 분만에 10,000XP 받는데" — 하루 평균은 24시간에 나눠 너무 느렸다).
    //    한꺼번에 들어오는 보상 XP(Payout — 퀘스트 · 패스 · 부스터 · 지급) · 출석 · 레벨업 효과는 뺀다
    const paceStart = new Date(Date.now() - 7 * 86400000);
    const PACE_BUCKET_MS = 5 * 60 * 1000;
    // 📌 2026-12-28 피드 줄의 「+N 패스 XP」 재료 — 시즌 3 부터(테스트 사이트는 다음 시즌 미리보기로 지금도)
    const passOn = usesPassXp(currentSeason()) || isDraftMode();

    const [logs, sums, pays, paySums, paceAgg, pointPays, claims] = await Promise.all([
      XpLog.find({ userId }, { amount: 1, reason: 1, channelName: 1, createdAt: 1, ...(passOn ? { sec: 1, passXp: 1 } : {}) })
        .sort({ createdAt: -1 })
        .limit(FEED_LIMIT)
        .lean(),
      // 이번 달치를 reason별로 묶고, 그 안에서 오늘치만 조건 합산
      XpLog.aggregate([
        { $match: { userId, createdAt: { $gte: monthStart } } },
        {
          $group: {
            _id: "$reason",
            month: { $sum: "$amount" },
            today: { $sum: { $cond: [{ $gte: ["$createdAt", dayStart] }, "$amount", 0] } },
          },
        },
      ]),
      // 보상 XP 최근 줄 — 시각은 반영된 때(paidAt, 없으면 만든 때)
      Payout.aggregate([
        { $match: GAIN_PAYOUT(userId) },
        { $addFields: { at: { $ifNull: ["$paidAt", "$createdAt"] } } },
        { $sort: { at: -1 } },
        { $limit: FEED_LIMIT },
        { $project: { at: 1, amount: 1, reason: 1, source: 1, createdAt: 1 } },
      ]),
      // 보상 XP 이번 달 · 오늘 합
      Payout.aggregate([
        { $match: { ...GAIN_PAYOUT(userId), $or: [{ paidAt: { $gte: monthStart } }, { createdAt: { $gte: monthStart } }] } },
        { $addFields: { at: { $ifNull: ["$paidAt", "$createdAt"] } } },
        { $match: { at: { $gte: monthStart } } },
        {
          $group: {
            _id: null,
            month: { $sum: "$amount" },
            today: { $sum: { $cond: [{ $gte: ["$at", dayStart] }, "$amount", 0] } },
          },
        },
      ]),
      // 최근 7일 활동 XP — 5분 칸마다 묶어 합 · 칸 수. 채팅 · 음성이 있던 칸만 시간 · XP 를 센다(그 칸의 아이템 효과 XP 는 같이 더한다).
      //    출석(하루 한 번 몫)과 레벨업 효과(보상 XP · 출석으로 오른 레벨에서도 써진다)는 활동 시간과 상관없어 뺀다
      XpLog.aggregate([
        { $match: { userId, createdAt: { $gte: paceStart }, amount: { $gt: 0 }, reason: { $nin: ["attend", "effect-levelup"] } } },
        {
          $group: {
            _id: { $floor: { $divide: [{ $toLong: "$createdAt" }, PACE_BUCKET_MS] } },
            xp: { $sum: "$amount" },
            act: { $max: { $cond: [{ $in: ["$reason", ["chat", "voice"]] }, 1, 0] } },
          },
        },
        { $group: { _id: null, buckets: { $sum: "$act" }, xp: { $sum: { $cond: [{ $eq: ["$act", 1] }, "$xp", 0] } } } },
      ]),
      // 📌 2026-11-14 운영자 "퀘스트 깼을 때 … 획득 피드에 올라오거나" — 퀘스트 빙옥 보상은 큐(Payout)를 타지 않고 원장(WalletLog quest-point)에만 남는다.
      //    피드 줄로만 섞는다 — 「오늘」 XP 합 · 막대에는 넣지 않는다(XP 가 아니다)
      WalletLog.find({ userId, kind: "quest-point", currency: "point", amount: { $gt: 0 } }, { amount: 1, label: 1, createdAt: 1, refId: 1 })
        .sort({ createdAt: -1 })
        .limit(FEED_LIMIT)
        .lean(),
      // 퀘스트 줄의 주기 · 가속 % — 수령 기록에서(보상 줄보다 넉넉히)
      passOn
        ? QuestClaim.find({ userId }, { date: 1, questName: 1, amount: 1, passPct: 1, createdAt: 1 }).sort({ createdAt: -1 }).limit(FEED_LIMIT * 3).lean()
        : [],
    ]);
    const passQuest = (c) => (c ? { pass: { k: questPeriodOf(c.date), pct: Number(c.passPct) || 0 } } : {});
    // XP 보상 줄의 수령 기록 — 지급 예약은 기록 바로 뒤에 만든다(같은 이름 · 1분 안)
    const claimOfPay = (p) =>
      p.source === "quest" ? claims.find((c) => String(p.reason || "").endsWith(`: ${c.questName}`) && Math.abs(new Date(p.createdAt) - new Date(c.createdAt)) < 60000) : null;
    const claimById = new Map(claims.map((c) => [String(c._id), c]));
    // XP 와 빙옥을 같이 준 퀘스트는 XP 줄에만 적는다(두 번 받은 것처럼 보이지 않게)
    const claimOfPoint = (w) => { const c = claimById.get(w.refId); return c && !(c.amount > 0) ? c : null; };
    // 활동 속도 — { xp: 활동 XP 합, minutes: 채팅 · 음성 XP 를 받은 5분 칸 × 5 } (칸이 없으면 0 — 화면이 「—」)
    const pace = { xp: Math.max(0, paceAgg[0]?.xp || 0), minutes: (paceAgg[0]?.buckets || 0) * 5 };

    // 📌 2026-10-24 획득 피드 「오늘」 막대(채팅 · 음성 · 출석 · 보상 · 아이템) — effect = 채팅 · 음성 · 출석 밖의 활동 XP(아이템 효과 · 레벨업 효과 등), payout = 보상 XP
    const today = { total: 0, chat: 0, voice: 0, attend: 0, effect: 0, payout: 0 };
    const month = { total: 0, chat: 0, voice: 0, attend: 0, effect: 0, payout: 0 };
    for (const s of sums) {
      const key = ["chat", "voice", "attend"].includes(s._id) ? s._id : "effect";
      today[key] += s.today;
      month[key] += s.month;
      today.total += s.today;
      month.total += s.month;
    }
    today.payout = paySums[0]?.today || 0;
    month.payout = paySums[0]?.month || 0;
    today.total += today.payout;
    month.total += month.payout;

    // 피드 — 활동 XP 와 보상 XP 를 시각 순으로 섞어 최근 FEED_LIMIT 건
    const feed = [
      ...logs.map((l) => ({
        amount: l.amount,
        reason: l.reason,
        channelName: l.channelName || "",
        createdAt: l.createdAt,
        ...(passOn && (l.reason === "voice" || l.reason === "attend") ? { pass: { k: l.reason, sec: l.sec || 0, boost: l.passXp || 0 } } : {}),
      })),
      ...pays.map((p) => ({
        amount: p.amount,
        reason: "payout",
        channelName: "",
        label: stripAdminTag(String(p.reason || "").trim()) || PAYOUT_SOURCE[p.source] || "지급",
        createdAt: p.at,
        ...passQuest(claimOfPay(p)),
      })),
      // 빙옥 보상 줄 — currency 로 화면이 단위를 「빙옥」으로 적는다
      ...pointPays.map((w) => ({
        amount: w.amount,
        reason: "payout",
        currency: "point",
        channelName: "",
        label: String(w.label || "").trim() || "퀘스트 보상",
        createdAt: w.createdAt,
        ...passQuest(claimOfPoint(w)),
      })),
    ]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, FEED_LIMIT);

    return NextResponse.json({
      success: true,
      data: {
        logs: feed,
        today,
        month,
        pace, // 최근 7일 활동 속도 — XP 테이블 목표 계산기(활동하면 약 N분)
      },
    });
  } catch (e) {
    console.error("내 XP 로그 조회 오류:", e);
    return NextResponse.json({ success: false, error: "조회 중 오류가 발생했습니다." }, { status: 500 });
  }
}
