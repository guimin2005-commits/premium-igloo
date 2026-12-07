export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import { requireAdmin } from "@/lib/apiAuth";
import { isAdminViewer } from "@/lib/adminViewServer";
import { fetchGuildMember } from "@/lib/discordMember";
import { getRoles } from "@/lib/auctionGames";
import Post from "@/models/Post";
import Auction from "@/models/Auction";
import { ScrimSeason, ScrimTeam } from "@/models/Scrim";

/* 📌 대회 ⊃ 경매(A안, 2026-11-29) — 대회 하나에 경매 하나(Post.tournamentAuctionId).
   GET  : 대회 상세가 쓰는 요약 — 경매 진행(지금 매물 · 낙찰 수) + 팀표(경매로 채워지는 팀 → 확정 뒤엔 대회 룸 팀)
   POST : { action: "confirm" } 관리자 「팀 확정」 — 끝난 경매로 대회 룸 팀을 만들고 단계를 연습 주간으로 */

const PALETTE = ["#7dd3fc", "#a5b4fc", "#fcd34d", "#f0abfc", "#6ee7b7", "#fca5a5", "#c4b5fd", "#fdba74"];

/* 📌 대회 룸 시즌 — 2026-11-29 운영자 「새 시즌 열어」
   켜진 시즌이 이 대회 것이면 그대로 쓰고(다시 확정 = 빠진 팀만 채움), 아니면 이 대회 시즌을 새로 연다.
   옛 시즌은 닫기만 한다(팀 · 기록은 그대로). 연습 주간 = 팀 배정일 다음 날 ~ 대회 당일 전날(한국 자정 기준),
   응답 마감 = 첫날 23:59(api/room 기본값과 같음). 하루 시간대 · 칸 · DM 문구는 운영자가 맞춰 둔 옛 시즌 값을 이어받는다. */
const KST = 9 * 3600e3;
const DAY = 864e5;
const midnight = (d) => {
  const x = new Date(new Date(d).getTime() + KST);
  x.setUTCHours(0, 0, 0, 0);
  return new Date(x.getTime() - KST);
};
const kstDay = (s) => {
  const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) - KST) : null;
};
const seasonFor = async (post) => {
  const pid = String(post._id);
  const cur = await ScrimSeason.findOne({ active: true }).sort({ createdAt: -1 });
  if (cur && cur.tournamentId === pid) return { season: cur, opened: false };

  const today = midnight(Date.now());
  const team = kstDay(post.tournamentTeamDay);
  const event = kstDay(post.tournamentEventDay);
  const start = new Date(Math.max(team ? team.getTime() + DAY : today.getTime() + DAY, today.getTime()));
  const span = event ? Math.round((event.getTime() - start.getTime()) / DAY) : 0;
  const days = Math.min(21, Math.max(1, span > 0 ? span : 7));
  const keep = cur ? cur.toObject() : {};

  await ScrimSeason.updateMany({ active: true }, { $set: { active: false } });
  const season = await ScrimSeason.create({
    title: String(post.title || "대회 룸").slice(0, 40),
    tournamentId: pid,
    startAt: start,
    days,
    fromHour: keep.fromHour ?? 19,
    toHour: keep.toHour ?? 24,
    stepMin: keep.stepMin ?? 60,
    dueAt: new Date(start.getTime() + DAY - 60e3),
    nudge: keep.nudge || {},
    fixtureMsg: keep.fixtureMsg || {},
    active: true,
  });
  return { season, opened: true };
};

// 팀원 이름은 경매 예명이 아니라 서버 별명(api/room 「경매에서 팀 가져오기」와 같은 기준)
const discordName = async (id, fallback) => {
  if (!id || !/^\d{15,21}$/.test(id) || !process.env.DISCORD_BOT_TOKEN) return fallback;
  try {
    const g = await fetchGuildMember(id);
    if (g.status === "ok") {
      const n = String(g.member?.nick || g.member?.user?.global_name || g.member?.user?.username || "").trim();
      if (n) return n;
    }
  } catch {}
  return fallback;
};

const loadPost = async (id) => {
  if (!/^[0-9a-f]{24}$/i.test(String(id || ""))) return null;
  // 배너 그림(data:)은 쓰지 않으므로 빼고 읽는다 — 무거운 배너 하나에 몇 초씩 걸렸다(2026-12-07 lib/postBanner.js)
  return Post.findOne({ _id: id, category: "대회" }).select("-bannerUrl");
};

export async function GET(_request, { params }) {
  try {
    await connectToDatabase();
    const { id } = await params;
    const post = await loadPost(id);
    if (!post) return NextResponse.json({ success: false, message: "대회를 찾을 수 없습니다." }, { status: 404 });
    const session = await getServerSession(authOptions);
    const admin = await isAdminViewer(session);
    const closed = post.hidden || (!!post.publishAt && new Date(post.publishAt) > new Date());
    if (closed && !admin) return NextResponse.json({ success: false, message: "대회를 찾을 수 없습니다." }, { status: 404 });

    const aid = post.tournamentAuctionId || "";
    const a = aid && /^[0-9a-f]{24}$/i.test(aid) ? await Auction.findById(aid).lean() : null;
    if (!a) return NextResponse.json({ success: true, auction: null, teams: [], confirmed: false });

    const me = session?.user?.id || "";
    const roles = getRoles(a.settings).filter((r) => r.name && r.count > 0);
    const players = a.players || [];
    const leaders = a.leaders || [];

    // 낙찰가 — 디스코드 ID 로 찾는다(확정 뒤 팀표는 대회 룸 팀이라 예명이 없다). ID 없는 선수는 팀원 이름 = 예명이라 예명으로
    const priceOf = new Map();
    const priceOfAlias = new Map();
    leaders.forEach((l) => (l.roster || []).forEach((r) => {
      const p = r.playerIdx >= 0 ? players[r.playerIdx] : null;
      if (p?.discordId) priceOf.set(p.discordId, r.price || 0);
      else if (p?.alias) priceOfAlias.set(p.alias, r.price || 0);
    }));
    const priceOfMember = (m) => (m.discordId ? priceOf.get(m.discordId) : priceOfAlias.get(m.name)) ?? null;

    // 역할 순서대로 칸을 채운다 — 정원보다 많으면 뒤에 붙인다
    const byRole = (items, slotOf) => {
      const rows = [];
      const used = new Set();
      for (const r of roles) {
        const hits = items.filter((it, i) => !used.has(i) && slotOf(it) === r.name);
        hits.forEach((it) => used.add(items.indexOf(it)));
        for (let k = 0; k < Math.max(r.count, hits.length); k++) rows.push(hits[k] ? { ...hits[k], slot: r.name } : { slot: r.name, empty: true });
      }
      items.forEach((it, i) => { if (!used.has(i)) rows.push({ ...it, slot: slotOf(it) || "" }); });
      return rows;
    };

    const scrim = await ScrimTeam.find({ auctionId: String(a._id) }).sort({ createdAt: 1 }).lean();
    const confirmed = scrim.length > 0;

    const teams = confirmed
      ? scrim.map((t) => ({
          _id: String(t._id),
          name: t.name,
          color: t.color || PALETTE[0],
          mine: !!me && (t.members || []).some((m) => m.discordId === me),
          rows: byRole((t.members || []).map((m) => ({ name: m.name, leader: !!m.leader, price: m.leader ? null : priceOfMember(m), pos: m.pos })), (m) => m.pos),
        }))
      : leaders.map((l, i) => {
          const items = (l.roster || []).map((r) => {
            if (r.playerIdx === -1) return { name: l.name, leader: true, price: null, slot0: r.slot };
            const p = players[r.playerIdx] || {};
            return { name: p.alias || "?", leader: false, price: r.price || 0, slot0: r.slot, did: p.discordId || "" };
          });
          const mine = !!me && (l.discordId === me || items.some((it) => it.did === me));
          return {
            name: l.name,
            color: PALETTE[i % PALETTE.length],
            mine,
            left: Number(l.points) || 0,
            held: (l.inventory || []).length,
            rows: byRole(items, (it) => it.slot0).map(({ did, slot0, ...rest }) => rest),
          };
        });

    const cur = a.status === "진행중" && a.current?.playerIdx != null ? players[a.current.playerIdx] : null;
    return NextResponse.json({
      success: true,
      confirmed,
      auction: {
        _id: String(a._id),
        title: a.title,
        status: a.status,
        sold: players.filter((p) => p.status === "낙찰").length,
        total: players.length,
        leaders: leaders.length,
        current: cur ? { alias: cur.alias, price: Number(a.current.price) || 0 } : null,
      },
      teams,
    });
  } catch (e) {
    console.error("대회 팀 배정 요약 오류:", e);
    return NextResponse.json({ success: false, message: "불러오지 못했습니다." }, { status: 500 });
  }
}

export async function POST(request, { params }) {
  try {
    const { deny } = await requireAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    if (body.action !== "confirm") return NextResponse.json({ success: false, message: "알 수 없는 요청입니다." }, { status: 400 });

    const post = await loadPost(id);
    if (!post) return NextResponse.json({ success: false, message: "대회를 찾을 수 없습니다." }, { status: 404 });
    const a = post.tournamentAuctionId ? await Auction.findById(post.tournamentAuctionId).lean() : null;
    if (!a) return NextResponse.json({ success: false, message: "이 대회에 묶인 경매가 없습니다." }, { status: 400 });
    if (a.status !== "종료") return NextResponse.json({ success: false, message: "경매가 끝난 뒤에 팀을 확정할 수 있습니다." }, { status: 400 });

    const { season, opened } = await seasonFor(post);
    const sid = String(season._id);

    let made = 0;
    for (const [i, l] of (a.leaders || []).entries()) {
      const exists = await ScrimTeam.findOne({ seasonId: sid, auctionId: String(a._id), name: l.name });
      if (exists) continue;
      const members = [{ discordId: l.discordId || "", name: await discordName(l.discordId, l.name), pos: l.position || "", leader: true }];
      for (const r of l.roster || []) {
        if (r.playerIdx === -1) continue;
        const p = a.players?.[r.playerIdx];
        if (!p) continue;
        members.push({ discordId: p.discordId || "", name: await discordName(p.discordId, p.alias || ""), pos: r.slot || "" });
      }
      await ScrimTeam.create({
        seasonId: sid, name: l.name, tag: l.name.slice(0, 3).toUpperCase(),
        color: PALETTE[i % PALETTE.length], auctionId: String(a._id), members,
      });
      made++;
    }

    // 단계만 바꾼다(옛 글 전체 검증에 걸리지 않게 한 칸 갱신)
    await Post.updateOne({ _id: post._id }, { $set: { tournamentPhase: "연습" } });
    return NextResponse.json({ success: true, made, opened, message: made ? `팀 ${made}개를 확정했습니다.` : "이미 확정된 팀입니다." });
  } catch (e) {
    console.error("팀 확정 오류:", e);
    return NextResponse.json({ success: false, message: "팀을 확정하지 못했습니다." }, { status: 500 });
  }
}
