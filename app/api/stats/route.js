import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Stat from "@/models/Stat";
import { serverMemberCount } from "@/lib/serverMembers";

// 📌 서버 통계 (멤버 수 / 온라인 수 / 활동 그래프) — 5분 캐시
// ?days=N 으로 히스토리 기간 지정 가능 (기본 1일, 최대 60일)
export async function GET(request) {
  try {
    const res = await fetch(
      `https://discord.com/api/v10/guilds/${process.env.DISCORD_GUILD_ID}?with_counts=true`,
      {
        headers: { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}` },
        next: { revalidate: 300 },
      }
    );

    if (!res.ok) {
      return NextResponse.json({ success: false }, { status: 502 });
    }

    const data = await res.json();
    const memberCount = data.approximate_member_count || 0;
    const onlineCount = data.approximate_presence_count || 0;

    let history = [];
    try {
      await connectToDatabase();

      // 10분에 1개만 샘플 저장 (과도한 적재 방지)
      const last = await Stat.findOne().sort({ ts: -1 }).lean();
      if (!last || Date.now() - new Date(last.ts).getTime() > 10 * 60 * 1000) {
        await Stat.create({ online: onlineCount, members: memberCount });
      }

      // 요청 기간만큼 샘플 반환 (기본 1일, 최대 60일) + 60일 지난 데이터 정리
      const days = Math.min(60, Math.max(1, parseInt(new URL(request.url).searchParams.get("days") || "1", 10) || 1));
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      history = await Stat.find({ ts: { $gte: since } }).sort({ ts: 1 }).select("ts online members -_id").lean();
      Stat.deleteMany({ ts: { $lt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000) } }).catch(() => {});
    } catch (dbErr) {
      // DB 실패해도 기본 통계는 반환
    }

    // 📌 2026-12-14 홈 「지금 이글루」 숫자 기준 맞추기(운영자 「다 넣어」 — 홈 다듬기 시안 6번)
    //    humans = 봇을 뺀 서버 사람 수(LEVEL 순위의 전체 인원과 같은 값 — lib/serverMembers), 못 세면 디스코드 대략 인원(봇 포함).
    //    peak = 최근 24시간 표본과 지금 값 중 가장 큰 온라인 — 표본은 10분에 하나라 지금 값이 표본 최대보다 클 수 있다.
    //    표본(history)과 memberCount 는 그대로(관리 › 경제 서버 활동 그래프가 같은 값을 쓴다)
    const humans = await serverMemberCount().catch(() => 0);
    const since24 = Date.now() - 24 * 60 * 60 * 1000;
    const peak = Math.max(onlineCount, ...history.filter((p) => new Date(p.ts).getTime() >= since24).map((p) => p.online || 0));
    return NextResponse.json({ success: true, memberCount, humans: humans > 0 ? humans : memberCount, onlineCount, peak, history });
  } catch (e) {
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
