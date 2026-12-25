// 📌 제재 기록 읽기 · 상태 판정 한 곳(서버 전용 — 모델을 import 한다). 쓰는 곳: app/api/admin/sanctions · admin/users · supporters/sanctions, users/xp-stop · voice-stop
//    2026-12-24 관리 › 「제재」로 모으면서 만들었다. 종류 · 이름은 lib/sanctionKinds.js
//    XP 획득 중단 · 음성 XP 정지는 UserXp 가 원본이다(봇이 그 칸을 읽는다) — 기록(Sanction)은 내역이고, 걸려 있는지는 늘 UserXp 로 본다.
//    2026-12-24 앞에 건 것은 기록이 없다 → UserXp 에서 줄을 만들어 보인다(virtualRow, id 「xpstop:<유저>」 · 「voice:<유저>」). 해제하거나 서포터즈에게 보이면 그때 기록으로 남는다
import mongoose from "mongoose";
import Sanction from "@/models/Sanction";
import UserXp from "@/models/UserXp";
import { SANCTIONED_QUERY } from "@/lib/afkCheck";
import { xpStopRecord } from "@/lib/xpStop";
import { VC_KINDS, XP_KINDS, isLiveState } from "@/lib/sanctionKinds";

export const SANCTION_USER_FIELDS = {
  userId: 1, displayName: 1, username: 1,
  voiceXpOff: 1, voiceXpOffAt: 1, voiceXpOffBy: 1,
  xpStopFrom: 1, xpStopUntil: 1, xpStopBy: 1, xpStopReason: 1,
};
export const PAGE_SIZE = 300;

const ms = (d) => {
  const t = d == null || d === "" ? NaN : new Date(d).getTime();
  return Number.isFinite(t) ? t : null;
};
const iso = (d) => (ms(d) == null ? null : new Date(ms(d)).toISOString());

// 이 기록이 UserXp 에 지금 걸려 있는 그 제재인가 — 중단은 끝 시각이 같은 줄만(다시 걸면 새 줄)
const inForce = (s, u) => (s.kind === "voice" ? u?.voiceXpOff === true : u?.xpStopUntil != null && ms(u.xpStopUntil) === ms(s.until));

// 상태 — on 진행 · reserved 예약 · ended 기간 끝남(해제 안 함) · lifted 도중에 해제 · over 끝남 · "" 경고 · 추방(그때 한 번)
export function stateOf(s, now, u) {
  if (s.kind === "warn" || s.kind === "kick") return "";
  const until = ms(s.until);
  const lifted = ms(s.liftedAt);
  if (lifted != null) return until != null && lifted >= until ? "over" : "lifted";
  if (XP_KINDS.includes(s.kind)) {
    if (!inForce(s, u)) return "over";
    if (s.kind === "voice") return "on";
    return { active: "on", reserved: "reserved" }[xpStopRecord(u, now)?.status] || "ended";
  }
  if (s.kind === "ban") return "on";
  return until == null || until > now ? "on" : "over";
}

export function sanctionRowOf(s, now, u) {
  const state = stateOf(s, now, u);
  const until = ms(s.until);
  const lifted = ms(s.liftedAt);
  return {
    id: String(s._id),
    userId: String(s.userId || ""),
    name: String(u?.displayName || u?.username || s.name || s.userId || ""),
    username: String(u?.username || ""),
    kind: String(s.kind || ""),
    from: iso(s.from),
    until: iso(s.until),
    endAt: lifted != null && (until == null || lifted < until) ? iso(lifted) : iso(until), // 화면의 「~」 뒤 — 먼저 풀었으면 푼 시각
    reason: String(s.reason || ""),
    by: String(s.by || ""),
    createdAt: iso(s.createdAt),
    liftedAt: iso(s.liftedAt),
    liftedBy: String(s.liftedBy || ""),
    state,
    active: isLiveState(state),
    record: s.record === true,
    visible: s.visible === true,
    notice: { sent: !!s.notice?.sent, dmSent: !!s.notice?.dmSent },
  };
}

// UserXp 에 걸려 있는 레벨 제재 → 기록 모양
const recordOf = (kind, u) => ({
  userId: u.userId,
  name: String(u.displayName || u.username || ""),
  kind,
  from: kind === "voice" ? u.voiceXpOffAt || null : u.xpStopFrom || u.xpStopUntil,
  until: kind === "voice" ? null : u.xpStopUntil,
  reason: kind === "voice" ? "" : String(u.xpStopReason || ""),
  by: String((kind === "voice" ? u.voiceXpOffBy : u.xpStopBy) || ""),
});
const virtualRow = (kind, u) => { const r = recordOf(kind, u); return { ...r, _id: `${kind}:${u.userId}`, createdAt: r.from }; };
const xpKindsOf = (u) => [...(u?.xpStopUntil != null ? ["xpstop"] : []), ...(u?.voiceXpOff === true ? ["voice"] : [])];
const virtualRowsOf = (u, docs) =>
  xpKindsOf(u).filter((kind) => !docs.some((s) => s.userId === u.userId && s.kind === kind && !s.liftedAt && inForce(s, u))).map((kind) => virtualRow(kind, u));

const newestFirst = (a, b) => (ms(b.from) || 0) - (ms(a.from) || 0) || (a.id < b.id ? 1 : -1);
const usersOf = async (ids) => new Map((ids.length ? await UserXp.find({ userId: { $in: [...new Set(ids)] } }, SANCTION_USER_FIELDS).lean() : []).map((u) => [u.userId, u]));

// 지금 걸려 있는 것 전부(최근 시작 순)
export async function liveSanctions(now = Date.now()) {
  const [docs, held] = await Promise.all([
    Sanction.find({
      liftedAt: null,
      $or: [
        { kind: "ban" }, { kind: { $in: XP_KINDS } },
        { kind: "timeout", until: { $gt: new Date(now) } },
        { kind: { $in: VC_KINDS }, until: null }, { kind: { $in: VC_KINDS }, until: { $gt: new Date(now) } },
      ],
    }).lean(),
    UserXp.find(SANCTIONED_QUERY, SANCTION_USER_FIELDS).lean(),
  ]);
  const users = await usersOf(docs.map((s) => s.userId));
  for (const u of held) users.set(u.userId, u);
  return [...docs, ...held.flatMap((u) => virtualRowsOf(u, docs))].map((s) => sanctionRowOf(s, now, users.get(s.userId))).filter((r) => r.active).sort(newestFirst);
}

// 지난 제재 한 쪽(최근 시작 순) — before: 앞쪽이 준 next. 걸려 있는 것은 빼고 준다(위 liveSanctions 에 있다)
export async function pastSanctions({ before = "", limit = PAGE_SIZE, now = Date.now() } = {}) {
  const [at, id] = String(before).split("_");
  const d = new Date(Number(at));
  const q = before && Number.isFinite(d.getTime()) && mongoose.isValidObjectId(id) ? { $or: [{ from: { $lt: d } }, { from: d, _id: { $lt: new mongoose.Types.ObjectId(id) } }] } : {};
  const docs = await Sanction.find(q).sort({ from: -1, _id: -1 }).limit(limit + 1).lean();
  const page = docs.slice(0, limit);
  const users = await usersOf(page.map((s) => s.userId));
  const last = page[page.length - 1];
  return {
    rows: page.map((s) => sanctionRowOf(s, now, users.get(s.userId))).filter((r) => !r.active),
    next: docs.length > limit ? `${new Date(last.from).getTime()}_${last._id}` : "",
  };
}

// 한 사람의 제재 — u 는 SANCTION_USER_FIELDS 가 든 문서(없으면 null)
export async function sanctionsOfUser(userId, u, { limit = 50, now = Date.now() } = {}) {
  const docs = await Sanction.find({ userId }).sort({ from: -1, _id: -1 }).limit(limit).lean();
  return [...docs, ...(u ? virtualRowsOf(u, docs) : [])].map((s) => sanctionRowOf(s, now, u)).sort(newestFirst);
}

// ── 레벨 제재(UserXp)와 기록 맞추기 — 실패해도 조치는 그대로 두고 기록만 놓친다(부르는 쪽이 이미 UserXp 를 바꿨다) ──
export async function openXpSanction(kind, { userId, name, from, until = null, reason = "", by, visible = false, avatar = "" }) {
  try {
    const doc = await Sanction.create({ userId, name, kind, from, until, reason, by, visible, avatar, discord: { ok: true, code: "", message: "", at: null } });
    return String(doc._id);
  } catch (e) {
    console.error(`제재 기록 남기기 실패(${kind} ${userId}):`, e?.message || e);
    return "";
  }
}
// u: 해제하기 전의 UserXp(SANCTION_USER_FIELDS). 기록이 없던 옛 것은 해제한 줄로 새로 남긴다
export async function closeXpSanction(kind, u, by, now = new Date()) {
  if (!xpKindsOf(u).includes(kind)) return;
  try {
    const live = { userId: u.userId, kind, liftedAt: null, ...(kind === "xpstop" ? { until: u.xpStopUntil } : {}) };
    const r = await Sanction.updateMany(live, { $set: { liftedAt: now, liftedBy: by } });
    if (!r.matchedCount) {
      const row = recordOf(kind, u);
      await Sanction.create({ ...row, from: row.from || now, liftedAt: now, liftedBy: by, discord: { ok: true } });
    }
  } catch (e) {
    console.error(`제재 기록 닫기 실패(${kind} ${u.userId}):`, e?.message || e);
  }
}

// 기록 한 줄 — id 가 「xpstop:<유저>」 꼴이면 그 자리에서 기록으로 만든다. 없으면 null
export async function sanctionDocOf(id) {
  if (mongoose.isValidObjectId(id)) return Sanction.findById(id);
  const [kind, userId] = String(id || "").split(":");
  if (!XP_KINDS.includes(kind) || !/^\d{5,25}$/.test(userId || "")) return null;
  const u = await UserXp.findOne({ userId }, SANCTION_USER_FIELDS).lean();
  if (!xpKindsOf(u).includes(kind)) return null;
  const had = (await Sanction.find({ userId, kind, liftedAt: null })).find((s) => inForce(s, u));
  if (had) return had;
  const row = recordOf(kind, u);
  return new Sanction({ ...row, from: row.from || new Date(), discord: { ok: true } });
}
