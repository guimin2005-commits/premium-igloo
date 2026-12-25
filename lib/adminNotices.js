// 📌 관리 › 알림 발송 — 보낸 알림 읽기(서버 전용). 쓰는 곳: app/api/admin/notices
//    줄 하나 = 한 번 보낸 것. 두 가지를 섞어 최근 순으로 보인다:
//      n:<알림 _id>   한 명에게 보낸 것(Notification). 같은 관리자가 10분 안에 같은 글을 보낸 것은 한 줄(지난 게임 그룹 지원 승인 등)
//      b:<발송 _id>   두 명 이상 · 서버 전체(DmBlast). 봇이 한 사람씩 넣은 알림(sendId)은 따로 보이지 않는다
//    봇이 스스로 보낸 DM 기록(source "bot" · 지급 알림 등)은 여기 없다 — 운영진이 보낸 것만
import DmBlast from "@/models/DmBlast";
import DmBlastSend from "@/models/DmBlastSend";
import Notification from "@/models/Notification";
import Sanction from "@/models/Sanction";
import UserXp from "@/models/UserXp";
import { NOTICE_KEY } from "@/lib/noticeKinds";

export const PAGE = 60;
const GROUP_MS = 10 * 60 * 1000;
const PROMO = "goedamPromo"; // 2026-11 괴담회 홍보 DM — 지난 기록
const GROUP_KINDS = ["goedamGroupApprove", "goedamGroupReject"];
// 게임 그룹 지원 승인 · 반려 — DM 은 봇이 따로 보내서 이 줄의 dmSent 는 뜻이 없다(처음 것들은 kind 칸이 아예 없다)
const dmApart = (d) => GROUP_KINDS.includes(d.kind) || (d.kind == null && /^게임 그룹 지원 (승인|반려)/.test(d.title || ""));
export const LIVE = ["queued", "sending"];
const MANUAL = { source: { $ne: "bot" }, kind: { $in: [null, "", ...GROUP_KINDS] }, sendId: { $in: [null, ""] } };
const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ""));
const iso = (d) => (d ? new Date(d).toISOString() : null);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// 이름 — 서버 별명 → 제재 기록의 이름(나간 사람은 별명이 여기만 남는다) → 알림에 적힌 이름 → 계정 이름 → ID. 반환 (id, 적힌 이름) => 이름
async function namer(ids) {
  const list = [...new Set(ids.map((x) => String(x || "")).filter(Boolean))];
  const docs = list.length ? await UserXp.find({ userId: { $in: list } }, { userId: 1, displayName: 1, username: 1 }).lean() : [];
  const by = new Map(docs.map((d) => [String(d.userId), d]));
  const gone = list.filter((id) => !by.get(id)?.displayName);
  const past = new Map((gone.length ? await Sanction.find({ userId: { $in: gone } }, { userId: 1, name: 1 }).lean() : []).map((s) => [String(s.userId), s.name]));
  return (id, saved = "") => by.get(String(id))?.displayName || past.get(String(id)) || saved || by.get(String(id))?.username || String(id || "");
}

// 단체 발송 한 줄의 글 — 옛 홍보 DM 은 틀 대신 변수만 남아 있어 그때 글을 만든다
function blastText(b) {
  const v = b.vars && typeof b.vars === "object" ? b.vars : {};
  if (b.key !== PROMO) return { type: v.type || "안내", title: String(v.title || ""), content: String(v.content || ""), link: v.link?.label ? v.link : null };
  const what = `${v.prize || "문화상품권"} ${v.count || ""}장`;
  return { type: "안내", title: `${what} 추가!`, content: `괴담회 추첨에 **${what}**이 더 들어왔습니다.\n추첨권이 있다면 지금 뽑아 보세요.`, link: { label: "뽑기 하러 가기", url: "/level?event=goedam" } };
}
const OLD_TARGET = { active: "최근 30일 활동", goedam: "괴담회 참여자" };
const nameList = (names, n) => names.join(", ") + (n > names.length ? ` 외 ${n - names.length}명` : "");
const blastTo = (b, nameOf) => {
  const n = Number(b.total) || 0;
  if (b.target === "all") return n ? `서버 전체 ${n}명` : "서버 전체";
  if (OLD_TARGET[b.target]) return `${OLD_TARGET[b.target]} ${n}명`;
  return nameList((b.recipients || []).slice(0, 3).map((id) => nameOf(id)), n);
};
function blastRow(b, nameOf) {
  const t = blastText(b);
  return {
    id: `b:${b._id}`, type: t.type, title: t.title, at: iso(b.createdAt), to: blastTo(b, nameOf), n: Number(b.total) || 0,
    status: b.status, ok: Number(b.sent) || 0, bad: Number(b.failed) || 0, startedAt: iso(b.startedAt),
  };
}
const blastFields = { "vars.dm": 0, "vars.content": 0, recipients: { $slice: 3 } };

// 보내는 중 · 기다리는 중 — 먼저 보내는 것부터
export async function liveNotices() {
  const list = await DmBlast.find({ key: NOTICE_KEY, status: { $in: LIVE } }, blastFields).sort({ createdAt: 1 }).lean();
  const nameOf = await namer(list.flatMap((b) => b.recipients || []));
  return list.map((b) => blastRow(b, nameOf));
}

// q 제목 · 유저 이름 · 유저 ID, type 종류, since · until(ISO), before 이어 읽기 → { rows, next }
export async function listNotices({ q = "", type = "", since = "", until = "", before = "" } = {}) {
  const span = {};
  if (since) span.$gte = new Date(since);
  if (until) span.$lt = new Date(until);
  const cut = before ? new Date(before) : null;
  const text = String(q || "").trim().slice(0, 60);
  const rx = text ? new RegExp(esc(text), "i") : null;
  const uids = rx
    ? (await UserXp.find({ $or: [{ displayName: rx }, { username: rx }, { userId: text }] }, { userId: 1 }).limit(300).lean()).map((u) => String(u.userId))
    : [];

  const [groups, blasts] = await Promise.all([
    Notification.aggregate([
      { $match: { ...MANUAL, ...(type ? { type } : {}), ...(Object.keys(span).length ? { createdAt: span } : {}) } },
      { $sort: { createdAt: -1 } },
      { $group: {
        // 보낸 관리자가 적힌 것만 묶는다 — 제재 알림(sentBy 빈칸)은 늘 한 건씩
        _id: { t: "$type", title: "$title", by: "$sentBy", c: "$content", one: { $cond: [{ $in: [{ $ifNull: ["$sentBy", ""] }, ["", null]] }, "$_id", null] }, m: { $floor: { $divide: [{ $toLong: "$createdAt" }, GROUP_MS] } } },
        first: { $first: "$_id" }, at: { $first: "$createdAt" }, type: { $first: "$type" }, title: { $first: "$title" }, kind: { $first: "$kind" },
        uids: { $push: "$recipientId" }, rn: { $push: "$recipientName" }, n: { $sum: 1 },
        read: { $sum: { $cond: ["$read", 1, 0] } }, bad: { $sum: { $cond: [{ $or: ["$dmSent", { $eq: ["$dmSkip", true] }] }, 0, 1] } },
      } },
      ...(rx ? [{ $match: { $or: [{ title: rx }, { rn: rx }, { uids: { $in: [text, ...uids] } }] } }] : []),
      ...(cut ? [{ $match: { at: { $lt: cut } } }] : []),
      { $sort: { at: -1 } },
      { $limit: PAGE + 1 },
      { $project: { _id: 0, first: 1, at: 1, type: 1, title: 1, kind: 1, n: 1, read: 1, bad: 1, uids: { $slice: ["$uids", 3] }, rn: { $slice: ["$rn", 3] } } },
    ]).allowDiskUse(true),
    DmBlast.find({
      $or: [{ key: PROMO }, { key: NOTICE_KEY, status: { $nin: LIVE } }],
      ...(Object.keys(span).length || cut ? { createdAt: { ...span, ...(cut ? { $lt: span.$lt && span.$lt < cut ? span.$lt : cut } : {}) } } : {}),
    }, blastFields).sort({ createdAt: -1 }).limit(300).lean(),
  ]);

  // 고른 유저가 받은 단체 발송 — 보낸 줄(DmBlastSend)로 본다(서버 전체도 잡힌다)
  const got = rx && uids.length ? new Set((await DmBlastSend.distinct("blastId", { userId: { $in: uids } })).map(String)) : new Set();
  const picked = blasts.filter((b) => { const t = blastText(b); return (!type || t.type === type) && (!rx || rx.test(t.title) || got.has(String(b._id))); });

  const all = [...groups.map((g) => ({ at: g.at, g })), ...picked.map((b) => ({ at: b.createdAt, b }))].sort((a, b) => new Date(b.at) - new Date(a.at));
  const page = all.slice(0, PAGE);
  const nameOf = await namer(page.flatMap((x) => (x.g ? x.g.uids : x.b.recipients || [])));
  const rows = page.map(({ g, b }) => (b ? blastRow(b, nameOf) : {
    id: `n:${g.first}`, type: g.type || "안내", title: g.title, at: iso(g.at), n: g.n,
    to: nameList(g.uids.map((id, i) => nameOf(id, g.rn[i])), g.n),
    read: g.read, bad: dmApart(g) ? 0 : g.bad,
  }));
  return { rows, next: all.length > PAGE ? iso(page[page.length - 1].at) : null };
}

// n:<_id> 줄에 든 알림 전부 — 목록과 같은 기준(같은 글 · 같은 관리자 · 같은 10분)
async function groupOf(id, fields) {
  const one = await Notification.findOne({ _id: id, ...MANUAL }).lean();
  if (!one) return [];
  if (!one.sentBy) return [one];
  const from = Math.floor(new Date(one.createdAt).getTime() / GROUP_MS) * GROUP_MS;
  return Notification.find({ ...MANUAL, type: one.type, title: one.title, content: one.content, sentBy: one.sentBy, createdAt: { $gte: new Date(from), $lt: new Date(from + GROUP_MS) } }, fields).sort({ createdAt: -1 }).lean();
}

// 한 줄의 상세 — people(받은 사람 · 읽음) 또는 fails(단체 발송에서 못 받은 사람)
export async function noticeDetail(key) {
  const [kind, id] = String(key || "").split(":");
  if (!isId(id)) return null;
  if (kind === "n") {
    const docs = await groupOf(id);
    if (!docs.length) return null;
    const d = docs[0];
    const nameOf = await namer(docs.map((x) => x.recipientId));
    const noDm = dmApart(d);
    return {
      id: `n:${id}`, type: d.type || "안내", title: d.title, content: d.content, link: d.link?.label ? d.link : null, at: iso(d.createdAt), by: d.sentBy || "", n: docs.length,
      read: docs.filter((x) => x.read).length,
      dm: noDm ? null : { ok: docs.filter((x) => x.dmSent).length, bad: docs.filter((x) => !x.dmSent && !x.dmSkip).length },
      people: docs.map((x) => ({ userId: x.recipientId || "", name: nameOf(x.recipientId, x.recipientName), read: !!x.read, noDm: !noDm && !x.dmSent && !x.dmSkip })),
    };
  }
  if (kind !== "b") return null;
  const b = await DmBlast.findOne({ _id: id }, { "vars.dm": 0, recipients: { $slice: 3 } }).lean();
  if (!b) return null;
  const [read, failRows] = await Promise.all([
    b.key === PROMO ? Promise.resolve(null) : Notification.countDocuments({ sendId: id, read: true }),
    DmBlastSend.find({ blastId: id, ok: false, error: { $ne: "" } }, { userId: 1, error: 1 }).lean(),
  ]);
  const failIds = failRows.map((f) => f.userId);
  const [nameOf, saved] = await Promise.all([
    namer([...(b.recipients || []), ...failIds]),
    Notification.find({ recipientId: { $in: failIds }, ...(b.key === PROMO ? { source: "bot", kind: PROMO } : { sendId: id }) }, { recipientId: 1, recipientName: 1 }).lean(),
  ]);
  const savedOf = new Map(saved.map((x) => [x.recipientId, x.recipientName]));
  const t = blastText(b);
  return {
    ...blastRow(b, nameOf), content: t.content, link: t.link, by: b.createdBy || "", read, stoppedBy: b.status === "stopped" ? b.stoppedBy || "" : "",
    fails: failRows.map((f) => ({ userId: f.userId, name: nameOf(f.userId, savedOf.get(f.userId)), why: f.error === "no-member" ? "서버 나감" : "DM 막힘" })),
  };
}

// 지우기 — 받은 사람의 알림함에서도 지운다(디스코드 DM 은 남는다). 반환 지운 알림 수 | -1 없음 | -2 보내는 중
export async function deleteNotice(key) {
  const [kind, id] = String(key || "").split(":");
  if (!isId(id)) return -1;
  if (kind === "n") {
    const docs = await groupOf(id, { _id: 1 });
    if (!docs.length) return -1;
    return (await Notification.deleteMany({ _id: { $in: docs.map((d) => d._id) } })).deletedCount || 0;
  }
  if (kind !== "b") return -1;
  const b = await DmBlast.findOne({ _id: id }, { key: 1, status: 1, vars: 1, createdAt: 1, finishedAt: 1 }).lean();
  if (!b) return -1;
  if (LIVE.includes(b.status)) return -2;
  // 옛 홍보 DM 은 알림에 발송 번호가 없다 — 그 발송 사이에 봇이 넣은 홍보 알림
  const which = b.key === PROMO
    ? { source: "bot", kind: PROMO, createdAt: { $gte: b.createdAt, $lte: new Date(new Date(b.finishedAt || b.createdAt).getTime() + 60_000) } }
    : { sendId: id };
  const r = await Notification.deleteMany(which);
  await Promise.all([DmBlastSend.deleteMany({ blastId: id }), DmBlast.deleteOne({ _id: id })]);
  return r.deletedCount || 0;
}
