export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import { kstDaysStart, kstDateKey, kstToday } from "@/lib/kst";
import SiteVisit from "@/models/SiteVisit";
import PostView from "@/models/PostView";
import Post from "@/models/Post";

// 📌 2026-12-13 관리 › 통계 › 방문 — 사이트 방문자 · 글 조회(기록은 app/api/track). 관리자만
//    GET ?period=7d|30d|60d → { period, since, start, today, days: [{ d, users, anon }], total: { all, users, anon },
//                               people: [{ vid, name, account, days, hits, last }], posts: [{ id, title, category, at, readers, users, hits, last }] }
//    GET ?post=<글 ID>        → { readers: [{ name, account, logged, hits, first, last }] }
//    ?dev=1 이면 본 도메인 밖(localhost · 미리보기) 기록도 센다(점검용)
const PERIODS = { "7d": 7, "30d": 30, "60d": 60 };
const fail = (msg, status = 400) => NextResponse.json({ success: false, message: msg, error: msg }, { status });

function dayKeys(sinceKey, todayKey) {
  const out = [];
  for (let t = new Date(`${sinceKey}T00:00:00Z`).getTime(); ; t += 864e5) {
    const k = new Date(t).toISOString().slice(0, 10);
    if (k > todayKey) break;
    out.push(k);
  }
  return out;
}

export async function GET(req) {
  const auth = await requireAdmin();
  if (auth.deny) return auth.deny;
  const sp = new URL(req.url).searchParams;
  const devQ = sp.get("dev") === "1" ? {} : { dev: { $ne: true } };
  await connectToDatabase();

  // ── 글 하나를 읽은 사람 ──
  const post = sp.get("post");
  if (post) {
    if (!/^[0-9a-f]{24}$/i.test(post)) return fail("잘못된 글입니다.");
    const rows = await PostView.find({ postId: post, ...devQ }, { _id: 0, name: 1, account: 1, userId: 1, hits: 1, first: 1, last: 1 })
      .sort({ last: -1 })
      .limit(500)
      .lean();
    return NextResponse.json({
      success: true,
      readers: rows.map((r) => ({ name: r.name || "", account: r.account || "", logged: !!r.userId, hits: r.hits || 0, first: r.first, last: r.last })),
    });
  }

  const period = PERIODS[sp.get("period")] ? sp.get("period") : "7d";
  const since = kstDaysStart(PERIODS[period]);
  const sinceKey = kstDateKey(since);
  const todayKey = kstToday();
  const inPeriod = { day: { $gte: sinceKey }, ...devQ };

  const [byDay, total, people, views, first] = await Promise.all([
    SiteVisit.aggregate([
      { $match: inPeriod },
      { $group: { _id: "$day", users: { $sum: { $cond: [{ $gt: ["$userId", ""] }, 1, 0] } }, anon: { $sum: { $cond: [{ $gt: ["$userId", ""] }, 0, 1] } } } },
    ]),
    SiteVisit.aggregate([
      { $match: inPeriod },
      { $group: { _id: "$vid", logged: { $max: { $cond: [{ $gt: ["$userId", ""] }, 1, 0] } } } },
      { $group: { _id: null, all: { $sum: 1 }, users: { $sum: "$logged" } } },
    ]),
    SiteVisit.aggregate([
      { $match: { ...inPeriod, userId: { $gt: "" } } },
      { $sort: { last: 1 } },
      { $group: { _id: "$vid", name: { $last: "$name" }, account: { $last: "$account" }, days: { $sum: 1 }, hits: { $sum: "$hits" }, last: { $max: "$last" } } },
      { $sort: { last: -1 } },
      { $limit: 300 },
    ]),
    PostView.aggregate([
      { $match: devQ },
      {
        $group: {
          _id: "$postId",
          readers: { $sum: 1 },
          users: { $sum: { $cond: [{ $gt: ["$userId", ""] }, 1, 0] } },
          hits: { $sum: "$hits" },
          last: { $max: "$last" },
        },
      },
    ]),
    SiteVisit.findOne(devQ, { _id: 0, first: 1 }).sort({ first: 1 }).lean(),
  ]);

  // 글 — 큰 칸(본문 · 배너)은 읽지 않는다(메모 db-slow-transfer-base64)
  const postDocs = await Post.find({}, { title: 1, category: 1, createdAt: 1, publishAt: 1 }).sort({ createdAt: -1 }).limit(500).lean();
  const vmap = new Map(views.map((v) => [String(v._id), v]));
  const posts = postDocs.map((p) => {
    const v = vmap.get(String(p._id));
    return {
      id: String(p._id),
      title: p.title || "",
      category: p.category || "",
      at: p.publishAt || p.createdAt || null,
      readers: v?.readers || 0,
      users: v?.users || 0,
      hits: v?.hits || 0,
      last: v?.last || null,
    };
  });

  const dmap = new Map(byDay.map((d) => [d._id, d]));
  const days = dayKeys(sinceKey, todayKey).map((d) => ({ d, users: dmap.get(d)?.users || 0, anon: dmap.get(d)?.anon || 0 }));
  const t = total[0] || { all: 0, users: 0 };

  return NextResponse.json({
    success: true,
    data: {
      period,
      since: since.toISOString(),
      start: first?.first || null,
      today: days[days.length - 1] || { d: todayKey, users: 0, anon: 0 },
      days,
      total: { all: t.all, users: t.users, anon: t.all - t.users },
      people: people.map((p) => ({ vid: p._id, name: p.name || "", account: p.account || "", days: p.days, hits: p.hits, last: p.last })),
      posts,
    },
  });
}
