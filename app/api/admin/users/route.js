export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import { currentSeason } from "@/lib/season";
import { checkServerBooster, passXpFor } from "@/lib/seasonPass";
import { usesPassXp } from "@/lib/passXp";
import UserXp from "@/models/UserXp";
import Purchase from "@/models/Purchase";
import { FREE_ITEM_IDS } from "@/lib/purchaseSource";
import { spendRows } from "@/lib/adminOrders";
import Payout from "@/models/Payout";
import UserCoupon from "@/models/UserCoupon";
import Coupon from "@/models/Coupon";
import Notification from "@/models/Notification";
import SeasonResult from "@/models/SeasonResult";
import Inquiry from "@/app/models/Inquiry";
import Apply from "@/app/models/Apply";
import { unitStacksOf } from "@/lib/itemConsume";
import { xpStopRecord } from "@/lib/xpStop";
import Item from "@/models/Item";
import ShopItem from "@/models/ShopItem";
import Sanction from "@/models/Sanction";
import { sanctionsOfUser } from "@/lib/sanctions";
import { VC_KINDS } from "@/lib/sanctionKinds";
import { SANCTIONED_QUERY } from "@/lib/afkCheck";
import { fetchGuildMember, roleInfoOf } from "@/lib/discordMember";
import { memberModState } from "@/lib/discordModeration";
import { serverMemberCount } from "@/lib/serverMembers";
import { rankTotalOf, rankToday } from "@/lib/rankBoards";
import { ownedItems } from "@/lib/ownedItems";
import { VOICE_TIERS } from "@/lib/voiceTiers";
import { OWN_PURCHASE_QUERY, OWN_PURCHASE_FIELDS, PERK_ITEM_FIELDS, withDraftBadgeLook, streakShieldHolders } from "@/lib/itemPerks";
import { perksOfItems, pickCardSkin, pickCardScene, pickCardBar, pickAvatarFrame, pickBadges, withSeasonFrame, withSeasonSkin } from "@/lib/itemEffects";
import { pickCardIcons } from "@/lib/cardIcons";

// 📌 관리자 '유저 조회' — 한 유저의 지갑 · 구매 · 지급 · 쿠폰 · 알림 · 문의 · 지원서를 한 번에 묶어 준다.
//    GET ?q=      검색 — 디스코드 ID 는 정확히, 이름(username · displayName)은 부분 일치. 최대 20명 (기능 검색 app/admin/AdminSearch 가 쓴다)
//    GET ?list=1&sort=xp|level|point|recent&filter=all|sanctioned&page=0(&q=)(&tier=&act=&pass=) — 📌 2026-11-14 기본 목록(q 도 list 도 없으면 이것).
//        📌 2026-11-14 거르기(시안 .claude/mockups/admin-users-v2) — tier=등급 키 여럿(쉼표) · act=today|7d|30d · pass=bought|none. 아래 lookMatch
//        50명씩 { data, total, page, hasMore }. q 를 주면 이름 · ID 로 거른다(정렬 · 보기는 그대로). 아래 list() 설명
//        📌 2026-11-14 목록 · 검색 줄마다 flags(제재 칩) — 아래 docFlags · withModFlags
//    GET ?userId= 상세 묶음 — 목록마다 최근 50건 + 프로필 카드(profile) · 디스코드 상태(discord) · 디스코드 제재 기록(mod, 최근 20)
//    조회만 한다(쓰기 없음 — 소모권 1개 사용은 ./consume · 음성 XP 정지는 ./voice-stop · XP 획득 중단은 ./xp-stop ·
//    경고 · 타임아웃 · 추방 · 차단은 ../sanctions). 관리자 전용.

const LIMIT = 50;
const SEARCH_LIMIT = 20;
const PAGE_SIZE = 50;
const MOD_LIMIT = 20;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// 디스코드 ID 모양 — 이 모양인데 XP 문서가 없으면(채팅 한 번 안 한 유저) 빈 줄로라도 열 수 있게 돌려준다
const looksLikeId = (s) => /^\d{15,21}$/.test(s);
const iso = (d) => (d ? new Date(d).toISOString() : null);

const USER_FIELDS = { userId: 1, username: 1, displayName: 1, xp: 1, level: 1, point: 1, updatedAt: 1 };

async function search(q) {
  const rx = new RegExp(escapeRegex(q), "i");
  // 📌 ID 정확 일치는 따로 찾는다 — 이름 부분 일치와 한 번에 XP 순으로 20명을 자르면 ID 가 맞은 유저가 잘려 나갈 수 있다
  const [exact, rows] = await Promise.all([
    UserXp.findOne({ userId: q }, { ...USER_FIELDS, ...FLAG_FIELDS }).lean(),
    UserXp.find({ userId: { $ne: q }, $or: [{ username: rx }, { displayName: rx }] }, { ...USER_FIELDS, ...FLAG_FIELDS })
      .sort({ xp: -1 })
      .limit(SEARCH_LIMIT)
      .lean(),
  ]);
  // ID 가 정확히 맞은 줄은 맨 위로
  const head = exact || (looksLikeId(q) ? { userId: q, username: "", displayName: "", xp: 0, level: 0, point: 0, noXp: true } : null);
  // 📌 2026-11-14 목록과 같은 flags 를 붙인다 — 판정에 읽은 칸(FLAG_FIELDS)은 빼고 예전 모양 그대로
  const now = Date.now();
  const out = (head ? [head, ...rows] : rows).slice(0, SEARCH_LIMIT).map((r) => {
    const row = { ...r, flags: docFlags(r, now) };
    for (const k of Object.keys(FLAG_FIELDS)) delete row[k];
    return row;
  });
  return withModFlags(out, now);
}

// ── 📌 2026-11-14 기본 목록 — 들어가면 검색 없이 전체 유저(XP 높은 순 · 50명씩 「더 보기」) ──
//    sort: xp · level(같으면 XP) · point · recent(마지막 활동 lastActiveAt, 없으면 updatedAt) — 같으면 userId 오름차순(순위와 같은 규칙)
//    filter sanctioned: 봇 잠수 확인과 같은 제재 중(lib/afkCheck SANCTIONED_QUERY) 이거나 디스코드 제재(Sanction)가 살아 있는 사람.
//      추방 · 차단 때 봇이 UserXp 를 지우므로 Sanction 에만 남은 사람은 XP 기록 없음 줄(noXp)로 넣는다 — 제재 중 목록은 작아 한 번에 읽어 정렬 · 자른다
//    줄 activeAt — 최근 활동 정렬 값(표의 「최근 활동」 칸)
//    📌 2026-11-14 줄 flags — 표의 제재 칩 { voiceOff, xpStop: active|reserved|ended|null, timeoutUntil: ISO|null, banned } (아래 docFlags · withModFlags)
const LIST_SORTS = {
  xp: { xp: -1, userId: 1 },
  level: { level: -1, xp: -1, userId: 1 },
  point: { point: -1, userId: 1 },
  recent: { activeAt: -1, userId: 1 },
};
const LIST_CMP = {
  xp: (a, b) => b.xp - a.xp,
  level: (a, b) => b.level - a.level || b.xp - a.xp,
  point: (a, b) => b.point - a.point,
  recent: (a, b) => (Date.parse(b.activeAt || "") || 0) - (Date.parse(a.activeAt || "") || 0),
};
const SANCTIONED_MAX = 2000;
// 살아 있는 디스코드 제재 — 타임아웃(끝나기 전 · 해제 안 함) · 차단(해제 안 함). 경고 · 추방은 기록만
// 📌 2026-11-15 음성채널 생성 금지(vcban — 끝 없음이거나 끝 전)도 살아 있는 제재
const liveModQuery = (now) => ({ liftedAt: null, $or: [{ kind: "ban" }, { kind: "timeout", until: { $gt: new Date(now) } }, { kind: { $in: VC_KINDS }, until: null }, { kind: { $in: VC_KINDS }, until: { $gt: new Date(now) } }] });
// 📌 2026-11-14 제재 칩 — 음성 XP 정지 · XP 획득 중단은 XP 문서에서(상세와 같은 판정 lib/xpStop xpStopRecord, ended 포함),
//    타임아웃 · 차단은 그 쪽 사람들의 살아 있는 Sanction 을 한 번에 읽어 채운다(타임아웃 여러 건이면 가장 늦은 끝 시각). XP 기록 없음 줄도 같은 모양
const FLAG_FIELDS = { voiceXpOff: 1, xpStopFrom: 1, xpStopUntil: 1 };
const docFlags = (u, now) => ({ voiceOff: u?.voiceXpOff === true, xpStop: xpStopRecord(u, now)?.status ?? null, timeoutUntil: null, banned: false });
async function withModFlags(rows, now) {
  const ids = [...new Set(rows.map((r) => r.userId).filter(Boolean))];
  if (!ids.length) return rows;
  // 못 읽으면 타임아웃 · 차단 칩만 비운다(목록은 그대로)
  const live = await Sanction.find({ userId: { $in: ids }, ...liveModQuery(now) }, { _id: 0, userId: 1, kind: 1, until: 1 }).lean()
    .catch((e) => { console.error("유저 조회 목록 제재 표시 실패:", e); return []; });
  const mod = new Map();
  for (const s of live) {
    const m = mod.get(s.userId) || { until: 0, banned: false, vcban: false };
    if (s.kind === "ban") m.banned = true;
    else if (VC_KINDS.includes(s.kind)) m.vcban = true; // 표 칩은 「음성채널 제재」 하나
    else if (s.kind === "timeout") m.until = Math.max(m.until, new Date(s.until).getTime() || 0);
    mod.set(s.userId, m);
  }
  return rows.map((r) => {
    const m = mod.get(r.userId);
    return m ? { ...r, flags: { ...r.flags, timeoutUntil: m.until ? iso(m.until) : null, banned: m.banned, vcban: !!m.vcban } } : r;
  });
}
const listRow = (u, now) => ({
  userId: u.userId,
  username: u.username || "",
  displayName: u.displayName || "",
  xp: u.xp || 0,
  level: u.level || 0,
  point: u.point || 0,
  activeAt: iso(u.lastActiveAt || u.updatedAt),
  flags: docFlags(u, now),
});
const byUserId = (a, b) => (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0);

// ── 📌 2026-11-14 거르기 — 검색 · 보기(전체 / 제재 중)와 함께 건다 ──
//    tier: 등급 여럿(lib/voiceTiers 하한 레벨로 자른다 — 아이언은 0 레벨도 포함, getTierIndex 와 같다)
//    act: 최근 활동(마지막 활동 lastActiveAt, 없으면 문서 갱신 updatedAt — 표의 「최근 활동」과 같은 값)
//         today 오늘(KST 0시부터) · 7d 7일 안 · 30d 30일 넘게 없음(시각이 아예 없는 문서 포함)
//    pass: 이번 시즌 패스 bought 구매함(passUnlocked) · none 안 함. 서버 부스터로 열린 사람은 디스코드에 물어야 알아 목록에선 「안 함」에 든다
const TIER_KEYS = VOICE_TIERS.map((t) => t.key);
const ACT_KEYS = ["today", "7d", "30d"];
const PASS_KEYS = ["bought", "none"];
const DAY = 86400e3;
const kstDayStart = (now) => Math.floor((now + 9 * 3600e3) / DAY) * DAY - 9 * 3600e3;
// act 의 경계 — 이 시각 「뒤」(today · 7d) 또는 「앞」(30d)
const actEdge = (act, now) => (act === "today" ? kstDayStart(now) : act === "7d" ? now - 7 * DAY : now - 30 * DAY);
const tierRange = (key) => {
  const i = TIER_KEYS.indexOf(key);
  const lo = i <= 0 ? null : VOICE_TIERS[i].min;
  const hi = i + 1 < VOICE_TIERS.length ? VOICE_TIERS[i + 1].min : null;
  return { level: { ...(lo != null ? { $gte: lo } : {}), ...(hi != null ? { $lt: hi } : {}) } };
};
function lookMatch({ tiers, act, pass }, now) {
  const and = [];
  if (tiers.length) and.push({ $or: tiers.map(tierRange) });
  if (act) {
    const at = new Date(actEdge(act, now));
    and.push(
      act === "30d"
        ? { $or: [{ lastActiveAt: { $lt: at } }, { lastActiveAt: null, $or: [{ updatedAt: { $lt: at } }, { updatedAt: null }] }] }
        : { $or: [{ lastActiveAt: { $gte: at } }, { lastActiveAt: null, updatedAt: { $gte: at } }] },
    );
  }
  if (pass) {
    const bought = { passSeason: currentSeason().number, passUnlocked: true };
    and.push(pass === "bought" ? bought : { $nor: [bought] });
  }
  return and;
}
// XP 기록 없음 줄(제재 기록에만 남은 사람)이 거르기에 맞나 — 등급 · 패스를 걸면 빠지고, 최근 활동은 제재 기록 시각으로 본다
const lostMatch = ({ tiers, act, pass }, at, now) => {
  if (tiers.length || pass) return false;
  if (!act) return true;
  const t = Date.parse(at || "") || 0;
  return act === "30d" ? t < actEdge(act, now) : t >= actEdge(act, now);
};
const hasLook = (look) => look.tiers.length > 0 || !!look.act || !!look.pass;

async function list({ q, sort, filter, page, look }) {
  const now = Date.now();
  const rx = q ? new RegExp(escapeRegex(q), "i") : null;
  const named = rx ? { $or: [{ userId: q }, { username: rx }, { displayName: rx }] } : null;
  const fields = { _id: 0, userId: 1, username: 1, displayName: 1, xp: 1, level: 1, point: 1, updatedAt: 1, lastActiveAt: 1, ...FLAG_FIELDS };

  if (filter === "sanctioned") {
    const liveIds = (await Sanction.distinct("userId", liveModQuery(now))).map(String).filter(Boolean);
    const who = { $or: [...SANCTIONED_QUERY.$or, ...(liveIds.length ? [{ userId: { $in: liveIds } }] : [])] };
    const docs = await UserXp.find({ $and: [who, ...(named ? [named] : []), ...lookMatch(look, now)] }, fields).limit(SANCTIONED_MAX).lean();
    const have = new Set(docs.map((d) => d.userId));
    const lostIds = liveIds.filter((id) => !have.has(id));
    // XP 기록이 지워진 사람 — 이름 · 활동 시각은 가장 최근 제재 기록에서
    const lost = lostIds.length
      ? await Sanction.aggregate([
          { $match: { userId: { $in: lostIds } } },
          { $sort: { createdAt: -1 } },
          { $group: { _id: "$userId", name: { $first: "$name" }, at: { $first: "$createdAt" } } },
        ])
      : [];
    const rows = [
      ...docs.map((d) => listRow(d, now)),
      ...lost
        .filter((l) => (!rx || l._id === q || rx.test(String(l.name || ""))) && lostMatch(look, iso(l.at), now))
        .map((l) => ({ userId: String(l._id), username: "", displayName: String(l.name || ""), xp: 0, level: 0, point: 0, activeAt: iso(l.at), noXp: true, flags: docFlags(null, now) })),
    ].sort((a, b) => LIST_CMP[sort](a, b) || byUserId(a, b));
    const start = page * PAGE_SIZE;
    return { rows: await withModFlags(rows.slice(start, start + PAGE_SIZE), now), total: rows.length, hasMore: start + PAGE_SIZE < rows.length };
  }

  const and = [...(named ? [named] : []), ...lookMatch(look, now)];
  const match = and.length ? { $and: and } : {};
  const [docs, total, exact] = await Promise.all([
    UserXp.aggregate([
      { $match: match },
      { $project: fields },
      { $addFields: { activeAt: { $ifNull: ["$lastActiveAt", "$updatedAt"] } } },
      { $sort: LIST_SORTS[sort] },
      { $skip: page * PAGE_SIZE },
      { $limit: PAGE_SIZE },
    ]),
    UserXp.countDocuments(match),
    // ID 모양 검색인데 XP 문서가 없으면(채팅 한 번 안 한 유저) 첫 쪽 맨 위에 빈 줄 — 지금 검색(search)과 같다(거르기를 켰으면 안 넣는다)
    q && page === 0 && looksLikeId(q) && !hasLook(look) ? UserXp.exists({ userId: q }) : true,
  ]);
  const rows = docs.map((d) => listRow(d, now));
  if (!exact) rows.unshift({ userId: q, username: "", displayName: "", xp: 0, level: 0, point: 0, activeAt: null, noXp: true, flags: docFlags(null, now) });
  return { rows: await withModFlags(rows, now), total: total + (exact ? 0 : 1), hasMore: (page + 1) * PAGE_SIZE < total };
}

// ── 📌 2026-11-14 프로필 카드 · 디스코드 상태 · 디스코드 제재 기록(상세 맨 위) ──
//    profile — 대시보드 카드(/api/xp/me)와 같은 결정: 보유 아이템(lib/ownedItems — 구매 · 역할 · 부스터) → 고른 카드 테두리 · 배경 · 막대 · 프로필 테두리 · 배지,
//      순위(나보다 위 + 1, 동점 userId) · 전체 인원(rankTotalOf). /api/xp/me 는 세션 본인만 읽어 같은 함수를 여기서 그대로 부른다(그쪽 규칙을 고치면 여기도)
//    avatarUrl — 로그인 세션(lib/authOptions)과 같은 차례: 서버 프로필 사진 → 계정 사진 → 디스코드 기본 사진. 서버에 없거나 확인 못 하면 null
const avatarOf = (userId, r) => {
  if (r?.status !== "ok" || !r.member) return null;
  try {
    const ga = r.member.avatar;
    const ua = r.member.user?.avatar;
    return ga
      ? `https://cdn.discordapp.com/guilds/${process.env.DISCORD_GUILD_ID}/users/${userId}/avatars/${ga}.png?size=128`
      : ua
      ? `https://cdn.discordapp.com/avatars/${userId}/${ua}.png?size=128`
      : `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(userId) >> 22n) % 6n)}.png`;
  } catch {
    return null;
  }
};
// 📌 지금 이어지는 연속 출석(2026-12-25) — attendStreak 은 다음 출석 때까지 옛 값 그대로라, 끊긴 사람은 0. 판정은 내 정보(/api/xp/me) · 랭킹(attendBoard)과 같다:
//    마지막 출석이 오늘 · 어제, 그제면 보호막이 있을 때만
async function liveStreakOf(u) {
  const back = (n) => new Date(Date.parse(`${rankToday()}T00:00:00Z`) - n * DAY).toISOString().slice(0, 10);
  const last = u?.lastAttendDate || "";
  const alive = last === back(0) || last === back(1) || (last === back(2) && (await streakShieldHolders([u.userId])).has(u.userId));
  return alive ? Math.max(1, Math.floor(Number(u.attendStreak) || 0)) : 0;
}

async function profileOf(userId, doc, memberP) {
  const xp = doc?.xp || 0;
  const [r, above, docCount, members, purchases, items, shopItems] = await Promise.all([
    memberP,
    UserXp.countDocuments({ $or: [{ xp: { $gt: xp } }, { xp, userId: { $lt: userId } }] }),
    UserXp.countDocuments(),
    serverMemberCount().catch(() => 0),
    Purchase.find(OWN_PURCHASE_QUERY(userId), OWN_PURCHASE_FIELDS).lean(),
    Item.find({}, PERK_ITEM_FIELDS).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    ShopItem.find({}, { itemId: 1 }).lean(),
  ]);
  // 역할 · 부스터를 확인 못 하면(null) 구매 건만 — /api/xp/me 와 같다
  const info = roleInfoOf(r);
  const perks = perksOfItems(ownedItems({ purchases, items, shopItems, heldRoles: info.roles, booster: info.booster === true, roleOff: doc?.roleWear?.off }));
  return {
    avatarUrl: avatarOf(userId, r),
    cardSkin: pickCardSkin(withSeasonSkin(perks.cardSkins, doc), doc?.cardSkinPick || ""),
    cardScene: pickCardScene(perks.cardScenes, doc?.cardScenePick || ""),
    cardBar: pickCardBar(perks.cardBars, doc?.cardBarPick || ""),
    avatarFrame: pickAvatarFrame(withSeasonFrame(perks.avatarFrames, doc), doc?.avatarFramePick || ""),
    cardIcons: pickCardIcons(perks.cardIcons, doc?.cardIconPick), // 카드 단추 아이콘(2026-12-25) — /api/xp/me 와 같다
    badges: await withDraftBadgeLook(pickBadges(perks.allBadges, doc?.badgePick)),
    maxLevel: Math.max(0, Math.floor(Number(doc?.maxLevel) || 0)), // 카드 「최고 레벨」(2026-12-25) — 카드가 지금 레벨과 큰 쪽을 쓴다
    rank: above + 1,
    total: rankTotalOf(docCount, members),
  };
}
const MOD_UNKNOWN = { present: false, timeoutUntil: null, banned: false, unknown: true };

// 📌 이름 폴백 — 예전 문서(알림 · 문의 · 지원서 · 지급)는 ID 없이 닉네임만 담겼다.
//    ID 가 비어 있는 문서만 이름으로 잡는다(ID 가 적힌 문서는 그 ID 의 주인 것 — 같은 이름의 다른 사람 것을 끌어오지 않게).
const noId = (field) => ({ [field]: { $in: [null, ""] } });
const byIdOrName = (idField, nameField, userId, names) =>
  names.length ? { $or: [{ [idField]: userId }, { ...noId(idField), [nameField]: { $in: names } }] } : { [idField]: userId };

async function detail(userId) {
  // 📌 2026-11-14 디스코드 상태(memberModState — 캐시를 건너뛰어 새로 묻는다)를 먼저 세우고 사진 · 역할은 같은 멤버 조회를 함께 기다린다
  //    (lib/discordMember 가 같은 사람의 겹친 조회를 요청 하나로 묶는다 — 디스코드에 두 번 묻지 않게)
  //    ID 모양이 아니면 디스코드에 묻지 않는다(모름)
  const snowflake = /^\d{5,25}$/.test(userId);
  const discordP = snowflake ? memberModState(userId).catch(() => MOD_UNKNOWN) : Promise.resolve(MOD_UNKNOWN);
  const memberP = snowflake ? fetchGuildMember(userId).catch(() => ({ status: "unknown" })) : Promise.resolve({ status: "unknown" });
  const [user, purchases, userCoupons, seasons] = await Promise.all([
    UserXp.findOne({ userId }).lean(),
    // 수령 정보(contact)는 구매 내역 화면에서만 본다
    // 📌 2026-12-23 값을 낸 것만 + 상품 밖 사용(이벤트 코인 · 강화 · 패스 · 이벤트 상점) — 관리 구매 내역과 같은 기준. 보상 · 뽑기로 받은 건은 인벤토리 탭에 있다
    Promise.all([
      Purchase.find({ userId, itemId: { $nin: FREE_ITEM_IDS } }, { contact: 0 }).sort({ createdAt: -1 }).limit(LIMIT).lean(),
      spendRows({ userId, limit: LIMIT }),
    ]).then(([a, b]) => [...a, ...b].sort((x, y) => new Date(y.createdAt || 0) - new Date(x.createdAt || 0)).slice(0, LIMIT)),
    UserCoupon.find({ userId }).sort({ issuedAt: -1 }).limit(LIMIT).lean(),
    SeasonResult.find({ "top.userId": userId }, { season: 1, name: 1, settledAt: 1, top: 1 }).sort({ season: -1 }).lean(),
  ]);

  const candidates = [...new Set([user?.username, user?.displayName, purchases[0]?.userName, userCoupons[0]?.userName]
    .map((v) => String(v || "").trim())
    .filter(Boolean))];
  // 📌 다른 유저의 사용자명과 같은 이름은 뺀다 — 옛 문서의 이름은 로그인 사용자명이라,
  //    이 유저의 서버 별명(displayName)이 남의 사용자명과 같으면 그 사람의 기록이 섞인다
  const taken = candidates.length
    ? await UserXp.distinct("username", { username: { $in: candidates }, userId: { $ne: userId } })
    : [];
  const names = candidates.filter((n) => !taken.includes(n));

  // 📌 Apply 에 userId 칸이 아직 없을 수 있다 — 스키마에 없는 칸을 조건에 넣으면 strictQuery 설정에 따라
  //    빈 조건({})으로 바뀌어 전원 지원서가 잡힐 수 있으므로, 칸이 있을 때만 ID 로 찾는다
  const applyQuery = Apply.schema.path("userId")
    ? byIdOrName("userId", "discordTag", userId, names)
    : names.length ? { discordTag: { $in: names } } : null;

  const couponIds = [...new Set(userCoupons.map((c) => c.couponId).filter((id) => mongoose.isValidObjectId(id)))];
  const cur = currentSeason();
  const passCurrent = !!user && user.passSeason === cur.number;

  const now = Date.now();
  const [payouts, notifications, inquiries, applies, coupons, booster, profile, discord, mod] = await Promise.all([
    Payout.find(byIdOrName("userId", "userName", userId, names)).sort({ createdAt: -1 }).limit(LIMIT).lean(),
    // 봇 DM 기록(source bot — bot/src/inbox.js · 2026-10-31)은 빼고 운영팀 · 사이트 안내만(많아지면 경고 · 제재가 50줄 밖으로 밀린다)
    Notification.find({ ...byIdOrName("recipientId", "recipientName", userId, names), source: { $ne: "bot" } }, { content: 0 }).sort({ createdAt: -1 }).limit(LIMIT).lean(),
    Inquiry.find(byIdOrName("userId", "user", userId, names), { mainType: 1, subType: 1, title: 1, status: 1, createdAt: 1, answeredAt: 1 })
      .sort({ createdAt: -1 }).limit(LIMIT).lean(),
    applyQuery ? Apply.find(applyQuery, { position: 1, status: 1, createdAt: 1 }).sort({ createdAt: -1 }).limit(LIMIT).lean() : [],
    couponIds.length ? Coupon.find({ _id: { $in: couponIds } }, { name: 1, code: 1, kind: 1, type: 1, value: 1, expiresAt: 1 }).lean() : [],
    // 📌 서버 부스터는 사지 않아도 프리미엄이 열린다(lib/seasonPass getPassState 의 premiumBy) — 산 사람은 물을 필요가 없다.
    //    getPassState 는 새 시즌 전환 쓰기가 일어날 수 있어, 조회 전용인 여기선 부스터 판정만 따로 부른다
    passCurrent && !user.passUnlocked ? checkServerBooster(userId) : false,
    // 📌 2026-11-14 상세 맨 위 프로필 카드 · 디스코드 상태 · 디스코드 제재 기록(최근 20) — 못 읽으면 그 칸만 비운다(나머지 상세는 그대로)
    profileOf(userId, user, memberP).catch((e) => { console.error("유저 조회 프로필 카드 실패:", e); return null; }),
    discordP,
    sanctionsOfUser(userId, user, { limit: MOD_LIMIT, now }) // 📌 2026-12-24 관리 › 제재와 같은 모양(lib/sanctions.js)
      .catch((e) => { console.error("유저 조회 제재 기록 실패:", e); return []; }),
  ]);

  const attendStreak = user ? await liveStreakOf(user).catch((e) => { console.error("연속 출석 판정 실패:", e); return user.attendStreak || 0; }) : 0;
  const couponById = new Map(coupons.map((c) => [String(c._id), c]));
  const premiumBy = !passCurrent ? null : user.passUnlocked ? "purchase" : booster === true ? "booster" : null;
  // 📌 ×N 묶음(1회 소모권 · 소모품) — [{ thing, name, count, pending }]. 구매 탭에서 "1개 사용"(app/api/admin/users/consume)으로 쓴다
  const stacks = await unitStacksOf(userId).catch((e) => { console.error("소모권 조회 실패:", e); return []; });

  return {
    names,
    stacks,
    // 📌 2026-11-14 { avatarUrl, cardSkin, cardScene, cardBar, avatarFrame, badges, rank, total } · { present, timeoutUntil, banned, unknown? } · SanctionRow[]
    profile,
    discord,
    mod,
    user: user
      ? {
          userId: user.userId,
          username: user.username || "",
          displayName: user.displayName || "",
          xp: user.xp || 0,
          level: user.level || 0,
          point: user.point || 0,
          chatEnhance: user.chatEnhance || 0,
          voiceEnhance: user.voiceEnhance || 0,
          attendCount: user.attendCount || 0,
          attendStreak,
          attendBestStreak: user.attendBestStreak || 0,
          lastAttendDate: user.lastAttendDate || "",
          voiceSeconds: user.voiceSeconds || 0,
          needsRoleSync: !!user.needsRoleSync,
          // 음성 XP 정지(./voice-stop) — 정지 중인지 · 정지한 시각 · 세운 관리자
          voiceXpOff: !!user.voiceXpOff,
          voiceXpOffAt: user.voiceXpOffAt || null,
          voiceXpOffBy: String(user.voiceXpOffBy || ""),
          // XP 획득 중단(./xp-stop) — { from, until, by, reason, active, status: active · reserved · ended }, 기록이 없으면 null.
          //    📌 ended(기간이 끝났지만 해제하지 않은 것)도 준다 — 봇 잠수 확인은 이 유저를 계속 제재 중으로 본다(lib/afkCheck.js SANCTIONED_QUERY).
          //       예전엔 끝난 중단을 null 로 줘서 유저 조회에 [해제]가 안 떴고, 어디서도 풀 수 없었다
          xpStop: xpStopRecord(user),
          updatedAt: user.updatedAt || null,
          // 패스 — 지난 시즌에 멈춘 문서면 진행도 대신 그 시즌 번호만(다음 조회 때 사이트가 새 시즌으로 넘긴다)
          pass: {
            season: user.passSeason || 0,
            current: passCurrent,
            unlocked: !!premiumBy, // 프리미엄이 열려 있나 (구매 또는 부스터)
            premiumBy, // "purchase" | "booster" | null
            boosterUnknown: passCurrent && booster === null, // 디스코드 장애로 부스터인지 확인 못 함
            // 시즌 3 부터는 패스 경험치(lib/passXp.js), 그 전은 시즌 XP — 화면 이름표도 season 으로 가른다
            seasonXp: !passCurrent ? null : usesPassXp(user.passSeason) ? await passXpFor(userId, user, currentSeason(), !!premiumBy || !!user.passFast) : Math.max(0, (user.xp || 0) - (user.passBaseXp || 0)),
            claimed: passCurrent ? [...(user.passClaimedFree || []), ...(user.passClaimedPaid || [])].filter((t) => !String(t).includes("#")).length : 0,
          },
        }
      : null,
    purchases,
    payouts,
    coupons: userCoupons.map((c) => {
      const meta = couponById.get(String(c.couponId));
      return { ...c, name: meta?.name || "", kind: meta?.kind || "", type: meta?.type || "", value: meta?.value || 0, expiresAt: meta?.expiresAt || null, missing: !meta };
    }),
    notifications,
    inquiries,
    applies,
    seasons: seasons.map((s) => {
      const me = (s.top || []).find((t) => t.userId === userId);
      return { season: s.season, name: s.name || "", settledAt: s.settledAt || null, rank: me?.rank || 0, xp: me?.xp || 0, level: me?.level || 0 };
    }),
  };
}

export async function GET(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return auth.deny;
    await connectToDatabase();

    const { searchParams } = new URL(request.url);
    const userId = String(searchParams.get("userId") || "").trim().slice(0, 40);
    if (userId) return NextResponse.json({ success: true, data: await detail(userId) });

    const q = String(searchParams.get("q") || "").trim().slice(0, 50);
    // 검색(기능 검색이 쓰는 예전 모양) — list 없이 q 만 왔을 때
    if (q && searchParams.get("list") !== "1") return NextResponse.json({ success: true, data: await search(q) });

    // 📌 2026-11-14 기본 목록 — 모르는 정렬 · 보기는 기본(XP · 전체), 쪽은 0 부터
    const sortQ = String(searchParams.get("sort") || "");
    const sort = Object.hasOwn(LIST_SORTS, sortQ) ? sortQ : "xp";
    const filter = searchParams.get("filter") === "sanctioned" ? "sanctioned" : "all";
    const page = Math.min(10000, Math.max(0, Math.trunc(Number(searchParams.get("page"))) || 0));
    // 📌 2026-11-14 거르기 — 모르는 값은 버린다
    const tiers = [...new Set(String(searchParams.get("tier") || "").split(",").filter((k) => TIER_KEYS.includes(k)))];
    const actQ = String(searchParams.get("act") || "");
    const passQ = String(searchParams.get("pass") || "");
    const look = { tiers, act: ACT_KEYS.includes(actQ) ? actQ : "", pass: PASS_KEYS.includes(passQ) ? passQ : "" };
    const { rows, total, hasMore } = await list({ q, sort, filter, page, look });
    return NextResponse.json({ success: true, data: rows, total, page, hasMore });
  } catch (error) {
    console.error("유저 조회 실패:", error);
    return NextResponse.json({ success: false, message: "조회에 실패했습니다.", error: "조회에 실패했습니다." }, { status: 500 });
  }
}
