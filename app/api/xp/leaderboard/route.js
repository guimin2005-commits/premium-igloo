export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import UserXp from "@/models/UserXp";
import XpLog from "@/models/XpLog";
import Payout from "@/models/Payout";
import Purchase from "@/models/Purchase";
import WalletLog from "@/models/WalletLog";
import { kstMonthStart } from "@/lib/kst";
import { currentSeason, seasonStartMs } from "@/lib/season";
import { getSession } from "@/lib/apiAuth";
import { isAdminViewer } from "@/lib/adminViewServer";
import BotSetting from "@/models/BotSetting";
import { fetchGuildMember } from "@/lib/discordMember";
import { badgesOfUsers, framesOfUsers, streakShieldHolders } from "@/lib/itemPerks";
import { monthBoard as monthBoardOf, totalBoard as totalBoardOf, attendBoard as attendBoardOf, isAttendPeriod, rankToday, rankTotalSince, rankTotalOf } from "@/lib/rankBoards";
import { serverMemberCount } from "@/lib/serverMembers";
import { pastBoard, pastSeasonOf, PAST_PERIODS } from "@/lib/seasonRank";

// 📌 디스코드 멤버 정보 — 프로필 사진과 표시 이름을 함께 가져온다.
//    사진은 시상대(1~3위)에만, 이름은 UserXp 에 비어 있는 사람에게만 쓴다.
//    (봇의 grantXp 를 거치지 않고 XP 만 들어간 계정은 이름이 비어 있다)
const AVATAR_TTL = 10 * 60 * 1000;
let avatarCache = { at: 0, byUser: new Map() };

const defaultAvatar = (userId) => {
  // 디스코드 기본 아바타 — 새 유저명 체계는 (id >> 22) % 6
  let n = 0;
  try { n = Number((BigInt(userId) >> 22n) % 6n); } catch { n = 0; }
  return `https://cdn.discordapp.com/embed/avatars/${n}.png`;
};

async function fetchMembers(userIds) {
  const now = Date.now();
  if (now - avatarCache.at > AVATAR_TTL) avatarCache = { at: now, byUser: new Map() };

  const GUILD_ID = process.env.DISCORD_GUILD_ID;
  const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
  const out = new Map();

  await Promise.all(
    userIds.map(async (id) => {
      if (avatarCache.byUser.has(id)) { out.set(id, avatarCache.byUser.get(id)); return; }
      const fallback = { avatar: defaultAvatar(id), name: "" };
      if (!GUILD_ID || !BOT_TOKEN) { out.set(id, fallback); return; }
      try {
        // 멤버 조회는 공용 캐시(lib/discordMember.js) — 세션 · 인벤토리와 같은 조회가 한꺼번에 몰려 429 가 나지 않게
        const r = await fetchGuildMember(id);
        if (r.status !== "ok") { out.set(id, fallback); return; }
        const m = r.member;
        // 서버 전용 프로필 사진이 있으면 그것을 우선한다
        const avatar = m?.avatar
          ? `https://cdn.discordapp.com/guilds/${GUILD_ID}/users/${id}/avatars/${m.avatar}.png?size=128`
          : m?.user?.avatar
          ? `https://cdn.discordapp.com/avatars/${id}/${m.user.avatar}.png?size=128`
          : defaultAvatar(id);
        // 서버 별명 → 표시 이름 → 계정 이름 순
        const name = m?.nick || m?.user?.global_name || m?.user?.username || "";
        const info = { avatar, name };
        avatarCache.byUser.set(id, info);
        out.set(id, info);
      } catch {
        out.set(id, fallback);
      }
    })
  );
  return out;
}

// 사진은 첫 페이지 상위 3명(시상대)에만, 이름은 비어 있는 사람 전부에게 채운다.
const NO_NAME = "이름 없음";
async function decorate(rows, skip) {
  const needAvatar = skip === 0 ? rows.slice(0, 3).map((r) => r.userId) : [];
  const needName = rows.filter((r) => !r.name || r.name === NO_NAME).map((r) => r.userId);
  const ids = [...new Set([...needAvatar, ...needName])];
  if (ids.length === 0) return rows;
  const map = await fetchMembers(ids);
  const avatarSet = new Set(needAvatar);
  return rows.map((r) => {
    const info = map.get(r.userId);
    if (!info) return r;
    const out = { ...r };
    if (avatarSet.has(r.userId)) out.avatar = info.avatar;
    if ((!r.name || r.name === NO_NAME) && info.name) out.name = info.name;
    return out;
  });
}

// 📌 이름 옆 프로필 배지(최대 3) — 쪽 전체를 한 번에 모아 계산한다(lib/itemPerks badgesOfUsers · 구매 기록 기준 보유).
//    사진 · 이름 채우기(decorate)와 함께 돌리고, 배지 계산이 실패해도 랭킹은 그대로 보낸다
//    📌 시상대(첫 쪽 1~3위)는 낀 아바타 테두리(avatarFrame)도 — lib/itemPerks framesOfUsers. 실패해도 테두리만 빠진다
//    📌 2026-12-25 내 줄(mine)의 배지도 같이 센다 — 예전엔 목록이 끝난 뒤 따로 세어 로그인한 사람만 한 번 더 기다렸다. 반환: { data, me }
async function finish(rows, skip, mine = null) {
  const [out, badgeMap, frameMap] = await Promise.all([
    decorate(rows, skip),
    badgesOfUsers([...rows.map((r) => r.userId), ...(mine ? [mine.userId] : [])]).catch((e) => {
      console.error("랭킹 배지 계산 오류:", e?.message || e);
      return null;
    }),
    skip === 0
      ? framesOfUsers(rows.slice(0, 3).map((r) => r.userId)).catch((e) => {
          console.error("랭킹 테두리 계산 오류:", e?.message || e);
          return null;
        })
      : null,
  ]);
  const myBadges = mine ? badgeMap?.get(mine.userId) : null;
  const me = myBadges ? { ...mine, badges: myBadges } : mine;
  if (!badgeMap?.size && !frameMap?.size) return { data: out, me };
  const data = out.map((r) => {
    const badges = badgeMap?.get(r.userId), avatarFrame = frameMap?.get(r.userId);
    return badges || avatarFrame ? { ...r, ...(badges ? { badges } : {}), ...(avatarFrame ? { avatarFrame } : {}) } : r;
  });
  return { data, me };
}

// 📌 이번 달 · 누적 순위표 계산은 lib/rankBoards.js — 봇 /랭크 「기준」(bot/src/rankBoards.js)과 글자 그대로 같은 공용 블록(2026-10-18 운영자
//    "/랭크 명령어 뒤에 [현재] [누적] [이번 달] [음성 시간]"). 규칙 설명은 그 파일. 여기서는 모델을 넘기고, 누적만 30초 메모리 캐시로 감싼다
const RANK_MODELS = { UserXp, XpLog, Payout, Purchase, WalletLog, ObjectId: mongoose.Types.ObjectId };
const monthBoard = (monthStart) => monthBoardOf(RANK_MODELS, monthStart);
const TOTAL_TTL = 30 * 1000;
let totalCache = { at: 0, key: "", board: null };
// 구간 시작 — 시즌 시작과 내역 기준 시각 중 늦은 쪽
const totalSince = (ledgerSince) => rankTotalSince(seasonStartMs(currentSeason()), ledgerSince);
async function totalBoard(since) {
  const key = since.toISOString();
  if (totalCache.board && totalCache.key === key && Date.now() - totalCache.at < TOTAL_TTL) return totalCache.board;
  // 이름이 비면 "이름 없음"(공용 블록은 "" 로 준다 — 봇은 서버 멤버 이름으로 채운다)
  const board = (await totalBoardOf(RANK_MODELS, since)).map((r) => (r.name ? r : { ...r, name: NO_NAME }));
  totalCache = { at: Date.now(), key, board };
  return board;
}

// 📌 출석(attend 누적 · streak 연속, 2026-12-25) — 규칙은 lib/rankBoards attendBoard. 누적 XP 처럼 전원을 세어 30초 기억(날짜가 바뀌면 새로)
const attendCache = new Map(); // period → { at, day, board }
async function attendBoard(period) {
  const day = rankToday();
  const hit = attendCache.get(period);
  if (hit && hit.day === day && Date.now() - hit.at < TOTAL_TTL) return hit.board;
  const board = (await attendBoardOf(RANK_MODELS, period, { today: day, shieldHolders: streakShieldHolders })).map((r) => (r.name ? r : { ...r, name: NO_NAME }));
  attendCache.set(period, { at: Date.now(), day, board });
  return board;
}

// 📌 내 순위 한 줄(me=1) — 로그인한 본인 것만(세션 기준, 남의 순위는 물을 수 없다). 그 기준에서 순위가 없으면 null.
//    page = 이 limit 로 넘길 때 내가 있는 쪽(0 부터). 배지는 목록과 함께 finish 가 붙인다(같은 판정)

// 📌 이름 검색(q — 2026-10-31 운영자 "랭킹탭에 검색 기능 · 편의기능") — 서버 별명(displayName) · 아이디(username)에 q 가 든 사람 중
//    이 기준(period)에 순위가 있는 사람을 순위 순으로 최대 SEARCH_MAX 명. 순위는 목록과 같은 규칙(값 내림차순 · 동점은 userId 오름차순 · 누적 · 이번 달은 같은 순위표).
//    q 는 20자까지 · 정규식 글자는 이스케이프(그대로 찾는다). page = 이 limit 로 넘길 때 그 사람이 있는 쪽(0 부터)
const SEARCH_MAX = 5;
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
async function searchRanks(period, q, pageOf, ledgerSince) {
  const re = new RegExp(escRe(q), "i");
  const found = await UserXp.find(
    { $or: [{ displayName: re }, { username: re }] },
    { userId: 1, displayName: 1, username: 1, xp: 1, level: 1, voiceSeconds: 1 }
  ).limit(200).lean();
  if (!found.length) return [];
  const nameOf = (u) => u.displayName || u.username || NO_NAME;
  if (period === "total" || period === "month" || isAttendPeriod(period)) {
    const board = isAttendPeriod(period) ? await attendBoard(period) : period === "total" ? await totalBoard(totalSince(ledgerSince)) : await monthBoard(kstMonthStart());
    const want = new Map(found.map((u) => [u.userId, u]));
    const out = [];
    for (let i = 0; i < board.length && out.length < SEARCH_MAX; i++) {
      const u = want.get(board[i].userId);
      if (u) out.push({ rank: i + 1, page: pageOf(i + 1), userId: u.userId, name: nameOf(u), level: u.level ?? 0, ...(isAttendPeriod(period) ? { days: board[i].days } : { xp: board[i].xp || 0 }) });
    }
    return out;
  }
  // 현재 · 음성 — 찾은 사람을 목록과 같은 순서로 세운 뒤 앞 SEARCH_MAX 명만 순위를 센다(음성은 1초라도 있는 사람만 — 목록과 같게)
  const key = period === "voice" ? "voiceSeconds" : "xp";
  const list = found
    .filter((u) => period !== "voice" || (u.voiceSeconds || 0) > 0)
    .sort((a, b) => (b[key] || 0) - (a[key] || 0) || (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0))
    .slice(0, SEARCH_MAX);
  return Promise.all(
    list.map(async (u) => {
      const v = u[key] || 0;
      const rank = (await UserXp.countDocuments({ $or: [{ [key]: { $gt: v } }, { [key]: v, userId: { $lt: u.userId } }] })) + 1;
      return { rank, page: pageOf(rank), userId: u.userId, name: nameOf(u), level: u.level ?? 0, ...(period === "voice" ? { voiceSeconds: v } : { xp: v }) };
    })
  );
}

// ── [조회] 랭킹 ──────────────────────────────────────────────
//   period=all   현재 XP        (UserXp.xp — 관리자 회수 · 초기화는 이미 빠져 있다)
//   period=total 누적 XP        (이번 시즌 얻은 XP 전부 = 현재 + 이번 시즌에 쓴 XP — totalBoard)
//   period=month 이번 달 획득   (이번 달 XpLog + 이번 달 지급된 XP − 관리자 회수 · 초기화 — monthBoard)
//   period=voice 누적 음성 시간 (UserXp.voiceSeconds — 시즌 2 개시일부터 적립, 10/3부터 실제 접속 초 · 봇 features/voiceTime.js)
//   period=attend 누적 출석 · streak 연속 출석 (일수 days — attendBoard)
//   skip/limit 으로 페이지를 넘긴다. 순위는 skip 을 더해 이어진다.
//   me=1 이면 로그인한 본인의 순위 · 값 · 쪽(me)을 함께 준다 — 목록에 없을 때 화면이 내 줄을 따로 그린다
//   📌 2026-10-25 members = 순위의 전체 인원(서버 사람 수 포함 — rankTotalOf). 화면의 「N명」 · 「/ 전체」 · 「상위 N%」가 쓴다. total 은 목록에 오른 수(쪽 넘기기)
//   📌 2027-01-01 season=N — 끝난 시즌의 순위(lib/seasonRank). 기준은 현재 · 누적 · 음성 시간 · 출석만(그 밖은 현재로)
//   📌 2026-10-31 q=이름 일부 — 목록 대신 matches(맞는 사람 최대 5명의 순위 · 쪽)만(searchRanks)
export async function GET(request) {
  try {
    await connectToDatabase();
    // SYSTEM : LEVEL 비공개 동안은 전원 순위를 밖으로 내보내지 않는다 (화면만 가리면 API 로 새어 나간다)
    //   관리자 우회는 「유저 화면으로 보기」를 따른다(isAdminViewer — 켜 두면 유저처럼 막힌다)
    const gate = await BotSetting.findOne({ key: "main" }, { levelPublic: 1, ledgerSince: 1 }).lean();
    if (!gate?.levelPublic && !(await isAdminViewer())) {
      return NextResponse.json({ success: false, data: [], total: 0, message: "공개 전입니다." }, { status: 403 });
    }
    const sp = new URL(request.url).searchParams;
    const limit = Math.min(100, Math.max(1, parseInt(sp.get("limit") || "50", 10) || 50));
    const skip = Math.max(0, parseInt(sp.get("skip") || "0", 10) || 0);
    const raw = sp.get("period");
    const period = raw === "month" || raw === "voice" || raw === "total" || isAttendPeriod(raw) ? raw : "all";
    // 내 순위 — 세션의 본인 ID 만 쓴다(쿼리로 남의 ID 를 받지 않는다)
    const wantMe = sp.get("me") === "1";
    const session = wantMe ? await getSession() : null;
    const myId = session?.user?.id || "";
    const myName = session?.user?.name || "";
    const pageOf = (rank) => Math.floor((rank - 1) / limit);
    // 이름 검색 — 목록 대신 맞는 사람(순위 · 쪽)만 준다(위 searchRanks)
    const q = (sp.get("q") || "").trim().slice(0, 20);
    // 끝난 시즌 — 종료 순간에 적어 둔 순위(검색 · 내 순위 · 쪽도 같은 표에서)
    const past = pastSeasonOf(sp.get("season"));
    if (past) {
      const p = PAST_PERIODS.includes(period) ? period : "all";
      const { rows: board, members } = await pastBoard(past, p);
      const line = (r, i) => ({ ...r, name: r.name || (r.userId === myId && myName) || NO_NAME, page: pageOf(i + 1) });
      if (q) {
        const low = q.toLowerCase();
        const matches = [];
        for (let i = 0; i < board.length && matches.length < SEARCH_MAX; i++) if (board[i].name.toLowerCase().includes(low)) matches.push(line(board[i], i));
        return NextResponse.json({ success: true, period: p, season: past, matches });
      }
      const myIdx = myId ? board.findIndex((r) => r.userId === myId) : -1;
      const { data, me } = await finish(board.slice(skip, skip + limit).map((r) => ({ ...r, name: r.name || NO_NAME })), skip, myIdx >= 0 ? line(board[myIdx], myIdx) : null);
      return NextResponse.json({ success: true, period: p, season: past, data, total: board.length, members: Math.max(members, board.length), ...(wantMe ? { me } : {}) });
    }
    if (q) return NextResponse.json({ success: true, period, matches: await searchRanks(period, q, pageOf, gate?.ledgerSince) });
    const memberCount = serverMemberCount().catch(() => 0); // 기다리지 않고 시작 — 응답 직전에 받는다
    const membersOf = async (n) => rankTotalOf(n, await memberCount);

    if (period === "total") {
      // 전원 값을 세어(캐시) 자른다 — 총원은 0 보다 큰 사람 전체
      const since = totalSince(gate?.ledgerSince);
      const board = await totalBoard(since);
      const rows = board.slice(skip, skip + limit);
      const myIdx = myId ? board.findIndex((r) => r.userId === myId) : -1;
      let mine = null;
      if (myIdx >= 0) {
        const r = board[myIdx];
        mine = {
          ...r,
          rank: myIdx + 1,
          page: pageOf(myIdx + 1),
          name: r.name === NO_NAME ? myName || NO_NAME : r.name,
        };
      }
      const { data: totalData, me } = await finish(rows.map((r, i) => ({ rank: skip + i + 1, ...r })), skip, mine);
      return NextResponse.json({ success: true, period, since, data: totalData, total: board.length, members: await membersOf(board.length), ...(wantMe ? { me } : {}) });
    }

    if (period === "month") {
      const monthStart = kstMonthStart();
      // 전원 값을 세고(이번 달 활동한 사람만이라 작다) 정렬한 뒤 잘라 낸다. 총원은 0 보다 큰 사람 전체여야 페이지 수가 맞는다
      const board = await monthBoard(monthStart);
      const rows = board.slice(skip, skip + limit);
      const myIdx = myId ? board.findIndex((r) => r.userId === myId) : -1;

      // 현재 레벨·이름은 UserXp 문서에서 채워 넣는다
      const docs = await UserXp.find(
        { userId: { $in: [...rows.map((r) => r.userId), ...(myIdx >= 0 ? [myId] : [])] } },
        { userId: 1, level: 1, displayName: 1 }
      ).lean();
      const byId = new Map(docs.map((u) => [u.userId, u]));

      let mine = null;
      if (myIdx >= 0) {
        const r = board[myIdx];
        mine = {
          rank: myIdx + 1,
          page: pageOf(myIdx + 1),
          userId: myId,
          name: byId.get(myId)?.displayName || r.displayName || myName || NO_NAME,
          xp: r.xp,
          level: byId.get(myId)?.level ?? 0,
        };
      }
      const { data: monthData, me } = await finish(
        rows.map((r, i) => ({
          rank: skip + i + 1,
          userId: r.userId,
          name: byId.get(r.userId)?.displayName || r.displayName || NO_NAME,
          xp: r.xp,
          level: byId.get(r.userId)?.level ?? 0,
        })),
        skip,
        mine
      );
      return NextResponse.json({ success: true, period, monthStart, data: monthData, total: board.length, members: await membersOf(board.length), ...(wantMe ? { me } : {}) });
    }

    if (isAttendPeriod(period)) {
      const board = await attendBoard(period);
      const myIdx = myId ? board.findIndex((r) => r.userId === myId) : -1;
      let mine = null;
      if (myIdx >= 0) {
        const r = board[myIdx];
        mine = { ...r, rank: myIdx + 1, page: pageOf(myIdx + 1), name: r.name === NO_NAME ? myName || NO_NAME : r.name };
      }
      const { data: attendData, me } = await finish(board.slice(skip, skip + limit).map((r, i) => ({ rank: skip + i + 1, ...r })), skip, mine);
      return NextResponse.json({ success: true, period, data: attendData, total: board.length, members: await membersOf(board.length), ...(wantMe ? { me } : {}) });
    }

    // 현재 · 음성 — 내 문서 하나로 내 순위를 센다(정렬과 같은 규칙: 값 내림차순, 동점은 userId 오름차순)
    const myDoc = myId
      ? await UserXp.findOne({ userId: myId }, { userId: 1, displayName: 1, username: 1, xp: 1, level: 1, attendCount: 1, voiceSeconds: 1 }).lean()
      : null;

    if (period === "voice") {
      // 음성 시간은 시즌 2 개시일부터 쌓이므로 그 전에는 전원 0이다.
      // 0인 사람까지 줄 세우면 순위가 의미 없으므로 1초라도 있는 사람만 센다.
      const filter = { voiceSeconds: { $gt: 0 } };
      const myV = myDoc?.voiceSeconds || 0;
      const [rows, total, myAbove] = await Promise.all([
        UserXp.find(filter, { userId: 1, displayName: 1, username: 1, level: 1, voiceSeconds: 1 })
          .sort({ voiceSeconds: -1, userId: 1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        UserXp.countDocuments(filter),
        myV > 0 ? UserXp.countDocuments({ $or: [{ voiceSeconds: { $gt: myV } }, { voiceSeconds: myV, userId: { $lt: myId } }] }) : null,
      ]);

      const mine = myAbove == null ? null : {
        rank: myAbove + 1,
        page: pageOf(myAbove + 1),
        userId: myId,
        name: myDoc.displayName || myDoc.username || myName || NO_NAME,
        level: myDoc.level ?? 0,
        voiceSeconds: myV,
      };
      const { data: voiceData, me } = await finish(
        rows.map((r, i) => ({
          rank: skip + i + 1,
          userId: r.userId,
          name: r.displayName || r.username || NO_NAME,
          level: r.level,
          voiceSeconds: r.voiceSeconds || 0,
        })),
        skip,
        mine
      );
      return NextResponse.json({ success: true, period, data: voiceData, total, members: await membersOf(total), ...(wantMe ? { me } : {}) });
    }

    const myXp = myDoc?.xp || 0;
    const [rows, total, myAbove] = await Promise.all([
      UserXp.find({}, { userId: 1, displayName: 1, username: 1, xp: 1, level: 1, attendCount: 1 })
        .sort({ xp: -1, userId: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      UserXp.countDocuments(),
      myDoc ? UserXp.countDocuments({ $or: [{ xp: { $gt: myXp } }, { xp: myXp, userId: { $lt: myId } }] }) : null,
    ]);

    const mine = myAbove == null ? null : {
      rank: myAbove + 1,
      page: pageOf(myAbove + 1),
      userId: myId,
      name: myDoc.displayName || myDoc.username || myName || NO_NAME,
      xp: myXp,
      level: myDoc.level ?? 0,
      attendCount: myDoc.attendCount || 0,
    };
    const { data: allData, me } = await finish(
      rows.map((r, i) => ({
        rank: skip + i + 1,
        userId: r.userId,
        name: r.displayName || r.username || NO_NAME,
        xp: r.xp,
        level: r.level,
        attendCount: r.attendCount || 0,
      })),
      skip,
      mine
    );
    return NextResponse.json({ success: true, period, data: allData, total, members: await membersOf(total), ...(wantMe ? { me } : {}) });
  } catch (e) {
    console.error("리더보드 조회 오류:", e);
    return NextResponse.json({ success: false, data: [], total: 0 }, { status: 500 });
  }
}
