// 📌 세션(방) 서버 쪽 — 규칙은 lib/levelSessions.js. 읽기는 쓰지 않는다(문서 없는 기본 방은 코드 값 그대로), 쓰기는 관리자가 누를 때만.
//    복사는 새 키로 $setOnInsert 만 — 원본 문서와 지금 돌고 있는 문서는 건드리지 않고, 복사본은 꺼진 채로 시작한다.
import { randomBytes } from "node:crypto";
import LevelSession from "../models/LevelSession.js";
import EventPass from "../models/EventPass.js";
import Goedam from "../models/Goedam.js";
import SeasonPass from "../models/SeasonPass.js";
import InviteEvent from "../models/InviteEvent.js";
import EventCoin from "../models/EventCoin.js";
import { PARTS, SESSION_KEY_RE, cleanBasics, docKeyOf, eventPassKeyOf, isDefaultSession, mergeSessions, nextSeasonNumber, normalizeParts, partLabel as partLabelOf } from "./levelSessions.js";
import { SEASON_BANNER_SLOTS, seasonBanner } from "./seasonBanners.js";

export class SessionError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const DAY = 24 * 60 * 60 * 1000;

export async function loadSessions() {
  return mergeSessions(await LevelSession.find({}).lean());
}
export async function loadSession(key) {
  return (await loadSessions()).find((s) => s.key === key) || null;
}

// 복사 원본 — 이벤트 패스 · 추첨 문서 이름
export async function copySources() {
  const [events, draws] = await Promise.all([
    EventPass.find({}, { _id: 0, key: 1, title: 1 }).lean(),
    Goedam.find({}, { _id: 0, key: 1, title: 1 }).lean(),
  ]);
  const rows = (list) => list.map((d) => ({ key: String(d.key), title: String(d.title || d.key) }));
  return { eventPass: rows(events), goedam: rows(draws) };
}

// 새 문서의 처음 값 — 세션 이름 · 기간(끝은 들어가지 않으므로 다음 날 0시). 기간이 없으면 오늘부터 14일
export function seedOf(session, now = Date.now()) {
  const start = session?.start ? new Date(`${session.start}T00:00:00.000+09:00`) : new Date(now);
  const end = session?.end ? new Date(new Date(`${session.end}T00:00:00.000+09:00`).getTime() + DAY) : new Date(start.getTime() + 14 * DAY);
  return { title: String(session?.title || ""), startsAt: start, endsAt: end };
}

// 부품 넣을 때 복사 — 원본이 없거나 이미 새 문서가 있으면 아무것도 안 한다
async function copyPart(type, from, toKey, session) {
  if (!from || !PARTS[type]?.copy || !toKey) return;
  if (!SESSION_KEY_RE.test(from)) throw new SessionError(400, "복사할 원본이 올바르지 않습니다.");
  const seed = seedOf(session);
  if (type === "eventPass") {
    const src = await EventPass.findOne({ key: from }).lean();
    if (!src) throw new SessionError(404, "복사할 이벤트 패스를 찾을 수 없습니다.");
    await EventPass.updateOne(
      { key: toKey },
      { $setOnInsert: { key: toKey, enabled: false, title: seed.title, startsAt: seed.startsAt, endsAt: seed.endsAt, tiers: src.tiers || [], nextTid: src.nextTid || 1, updatedAt: new Date() } },
      { upsert: true }
    );
    return;
  }
  if (type === "goedam") {
    const src = await Goedam.findOne({ key: from }).lean();
    if (!src) throw new SessionError(404, "복사할 추첨을 찾을 수 없습니다.");
    const { _id, __v, key, enabled, updatedAt, voice, ...rest } = src;
    void _id; void __v; void key; void enabled; void updatedAt;
    await Goedam.updateOne(
      { key: toKey },
      { $setOnInsert: { ...rest, ...(voice ? { voice: { ...voice, enabled: false } } : {}), key: toKey, enabled: false, title: seed.title, drawOpensAt: seed.startsAt, drawClosesAt: seed.endsAt, updatedAt: new Date() } },
      { upsert: true }
    );
  }
}

// 시즌 세션은 기간을 받지 않는다(시즌 표가 정한다 — lib/levelSessions.js mergeSessions). 이름만
const basicsFor = (kind, b, cur = {}) => {
  const basics = cleanBasics(kind === "season" ? { title: b?.title } : b, cur);
  if (basics.error) throw new SessionError(400, basics.error);
  return kind === "season" ? { ...basics, start: "", end: "" } : basics;
};

// 새 세션 — 부품은 고른 차례가 아니라 PARTS 차례로 저장한다.
//    📌 시즌 세션은 다음 시즌 번호를 받고 키가 "season-<번호>"(시즌 패스 문서 이름표와 같은 글자 — lib/season.js seasonPassKey). 이벤트 세션은 공개 전으로 시작한다
export async function createSession(b) {
  const kind = b?.kind === "season" ? "season" : "event";
  const basics = basicsFor(kind, b);
  let key;
  let season = 0;
  if (kind === "season") {
    season = nextSeasonNumber(await loadSessions());
    while (await LevelSession.exists({ key: `season-${season}` })) season++;
    key = `season-${season}`;
  } else {
    const stamp = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(2, 10).replace(/-/g, "");
    key = `s${stamp}-${randomBytes(3).toString("hex")}`;
  }
  const session = { key, kind, ...basics, ...(season ? { season } : {}) };
  const picks = (Array.isArray(b?.parts) ? b.parts : []).filter((p) => PARTS[p?.type]);
  for (const p of picks) await copyPart(p.type, String(p.copyFrom || ""), docKeyOf(p.type, key), session);
  const now = new Date();
  await LevelSession.create({ ...session, published: false, parts: normalizeParts(Object.keys(PARTS).filter((t) => picks.some((p) => p.type === t)).map((type) => ({ type }))), createdAt: now, updatedAt: now });
  return loadSession(key);
}

// ── 부품 기간 = 세션 기간(2026-11-14 기획안 정하실 것 4 「묶음」) ─────────────
//    세션 날짜 [시작, 끝](끝 날 포함) ↔ 부품 문서 [시작 0시, 끝 다음 날 0시) KST. 세션 기간을 고치면 옛 세션 기간과 똑같던 부품 기간만 새 기간으로 옮긴다 —
//    다르던 것(부품 화면에서 따로 정한 것)은 그대로. 이벤트 세션만(시즌은 시즌 표가 정한다). 따로 표시 칸을 두지 않고 "같은가"로 가른다(옛 문서도 그대로 읽힌다)
export const sessionSpanOf = (s) =>
  s?.kind === "event" && s?.start && s?.end
    ? { startsAt: new Date(`${s.start}T00:00:00.000+09:00`), endsAt: new Date(new Date(`${s.end}T00:00:00.000+09:00`).getTime() + DAY) }
    : null;
const sameTime = (a, b) => !!a && !!b && new Date(a).getTime() === new Date(b).getTime();
async function syncPartPeriods(cur, next) {
  const from = sessionSpanOf(cur);
  const to = sessionSpanOf({ ...cur, ...next });
  if (!from || !to || (sameTime(from.startsAt, to.startsAt) && sameTime(from.endsAt, to.endsAt))) return [];
  const now = new Date();
  const done = [];
  for (const p of cur.parts) {
    const docKey = docKeyOf(p.type, cur.key) || PARTS[p.type]?.doc;
    if (p.type === "eventPass") {
      const r = await EventPass.updateOne({ key: docKey, startsAt: from.startsAt, endsAt: from.endsAt }, { $set: { startsAt: to.startsAt, endsAt: to.endsAt, updatedAt: now } });
      if (r.modifiedCount) done.push(partLabelOf(p));
    } else if (p.type === "goedam") {
      // 추첨 기간 · 음성 활동 기간 — 각각 같았던 것만
      const a = await Goedam.updateOne({ key: docKey, drawOpensAt: from.startsAt, drawClosesAt: from.endsAt }, { $set: { drawOpensAt: to.startsAt, drawClosesAt: to.endsAt, updatedAt: now } });
      const v = await Goedam.updateOne({ key: docKey, "voice.startsAt": from.startsAt, "voice.endsAt": from.endsAt }, { $set: { "voice.startsAt": to.startsAt, "voice.endsAt": to.endsAt, updatedAt: now } });
      if (a.modifiedCount || v.modifiedCount) done.push(partLabelOf(p));
    } else if (p.type === "coin") {
      // 📌 2026-12-23 코인 — 시작 · 끝을 따로 견준다(홀리 나이트는 적립이 세션보다 이틀 먼저 시작했다 — 끝만 옮겨도 시작은 그대로 둔다).
      //    사용 끝은 세션 끝과 같았거나 새 끝보다 앞이면 함께 민다(사용 끝 ≥ 적립 끝 — lib/eventCoin.js saveCoinConfig)
      const d = await EventCoin.findOne({ key: cur.key }, { _id: 0, startsAt: 1, endsAt: 1, spendUntil: 1 }).lean();
      if (!d) continue;
      const set = {};
      if (sameTime(d.startsAt, from.startsAt) && !sameTime(from.startsAt, to.startsAt)) set.startsAt = to.startsAt;
      if (sameTime(d.endsAt, from.endsAt) && !sameTime(from.endsAt, to.endsAt)) {
        set.endsAt = to.endsAt;
        if (sameTime(d.spendUntil, from.endsAt) || new Date(d.spendUntil || 0) < to.endsAt) set.spendUntil = to.endsAt;
      }
      if (!Object.keys(set).length || !(new Date(set.endsAt || d.endsAt) > new Date(set.startsAt || d.startsAt))) continue;
      await EventCoin.updateOne({ key: cur.key }, { $set: { ...set, updatedAt: now } });
      done.push(partLabelOf(p));
    }
  }
  return done;
}
// 📌 2026-12-23 이름도 한 번만 — 세션 이름과 같던 부품 제목(이벤트 패스 · 추첨 · 코인)은 새 이름으로 함께 바꾼다. 따로 지은 제목(「유령 펭귄의 초대」 등)은 그대로
async function syncPartTitles(cur, title) {
  if (!title || title === cur.title) return;
  const now = new Date();
  for (const p of cur.parts) {
    const Model = { eventPass: EventPass, goedam: Goedam, coin: EventCoin }[p.type];
    if (Model) await Model.updateOne({ key: docKeyOf(p.type, cur.key) || PARTS[p.type]?.doc || cur.key, title: cur.title }, { $set: { title, updatedAt: now } });
  }
}
// 친구 초대는 기간 끝이 없다 — 세션 시작일 0시와 같던 시작 시각만 함께 옮긴다
async function syncInviteStart(cur, start) {
  if (!start || !cur.start || start === cur.start || !cur.parts.some((p) => p.type === "invite")) return [];
  const at = (d) => new Date(`${d}T00:00:00.000+09:00`);
  const r = await InviteEvent.updateOne({ key: "invite", startsAt: at(cur.start) }, { $set: { startsAt: at(start), updatedAt: new Date() } });
  return r.modifiedCount ? [partLabelOf(cur.parts.find((p) => p.type === "invite"))] : [];
}
// 방 개요 부품 카드의 기간 — { 부품: { startsAt, endsAt } } (기간이 있는 부품만 · 읽기만)
export async function partSpans(session) {
  const out = {};
  if (session?.kind !== "event") return out;
  const iso = (v) => (v ? new Date(v).toISOString() : "");
  await Promise.all(session.parts.map(async (p) => {
    const docKey = docKeyOf(p.type, session.key) || PARTS[p.type]?.doc;
    if (p.type === "eventPass") {
      const d = await EventPass.findOne({ key: docKey }, { _id: 0, startsAt: 1, endsAt: 1 }).lean();
      if (d?.startsAt && d?.endsAt) out[p.type] = { startsAt: iso(d.startsAt), endsAt: iso(d.endsAt) };
    } else if (p.type === "goedam") {
      const d = await Goedam.findOne({ key: docKey }, { _id: 0, drawOpensAt: 1, drawClosesAt: 1 }).lean();
      if (d?.drawOpensAt && d?.drawClosesAt) out[p.type] = { startsAt: iso(d.drawOpensAt), endsAt: iso(d.drawClosesAt) };
    }
  }));
  return out;
}

// 고치기 — 이름 · 기간 · 부품 넣기(addPart) · 빼기(removePart). 빼도 부품 문서는 지우지 않는다(다시 넣으면 그대로)
//    out.synced — 세션 기간을 따라 함께 바뀐 부품 이름(위 syncPartPeriods)
export async function updateSession(key, b, out = {}) {
  const cur = await loadSession(key);
  if (!cur) throw new SessionError(404, "찾을 수 없습니다.");
  const basics = basicsFor(cur.kind, b, cur);
  let parts = cur.parts;
  if (b?.addPart) {
    const type = String(b.addPart.type || "");
    if (!PARTS[type]) throw new SessionError(400, "넣을 수 없는 항목입니다.");
    if (!parts.some((p) => p.type === type)) {
      // 공개된 세션에 이벤트 패스를 넣으면 곧바로 유저 화면 것이 된다 — 공개와 같은 겹침 검사
      if (type === "eventPass" && cur.kind === "event" && cur.published) await assertNoOpenEventPass(key);
      await copyPart(type, String(b.addPart.copyFrom || ""), docKeyOf(type, key), { ...cur, ...basics });
      parts = [...parts, { type }];
    }
  }
  if (b?.removePart) parts = parts.filter((p) => p.type !== String(b.removePart));
  out.synced = [...(await syncPartPeriods(cur, basics)), ...(await syncInviteStart(cur, basics.start))];
  await syncPartTitles(cur, basics.title);
  const now = new Date();
  await LevelSession.updateOne(
    { key },
    { $set: { kind: cur.kind, ...basics, parts: normalizeParts(parts), updatedAt: now }, $setOnInsert: { createdAt: now } },
    { upsert: true }
  );
  forgetLiveKeys();
  return loadSession(key);
}

// ── 유저 화면 연결(이벤트 패스) ─────────────────────────
//    📌 2026-11-07 운영자 "이대로 가자" — 공개한 이벤트 세션의 이벤트 패스가 유저 화면의 이벤트 패스다(lib/eventPass.js 가 이 이름표로 읽는다).
//    고르는 법: 공개된 이벤트 세션 중 이벤트 패스가 든 것 → 아직 안 끝난 것(끝 시각 > 지금) 중 가장 먼저 시작하는 것, 없으면 가장 늦게 끝난 것.
//    공개된 게 없으면 "" — 이벤트 패스 띠 · 창이 안 보인다. 세션 문서가 하나도 없으면 기본 방(2026 할로윈 공개)이라 지금과 같다(ghost-2026).
//    인스턴스마다 1분 저장(서버 호출을 늘리지 않게). 이 인스턴스에서 공개 · 부품을 바꾸면 바로 비운다. 다른 인스턴스는 1분 안에 따라온다
const LIVE_TTL_MS = 60 * 1000;
let live = { at: 0, eventPass: null, job: null };
export function forgetLiveKeys() {
  live = { at: 0, eventPass: null, job: null };
}
// 공개된 이벤트 세션들 → [{ session, key, startMs, endMs }] (문서가 없으면 0 — 맨 뒤로)
async function publishedEventPasses(sessions, exceptKey = "") {
  const rows = sessions
    .filter((s) => s.kind === "event" && s.published && s.key !== exceptKey)
    .map((s) => ({ session: s, key: eventPassKeyOf(s) }))
    .filter((r) => r.key);
  if (!rows.length) return [];
  const docs = await EventPass.find({ key: { $in: rows.map((r) => r.key) } }, { _id: 0, key: 1, startsAt: 1, endsAt: 1 }).lean();
  const byKey = new Map(docs.map((d) => [d.key, d]));
  const ms = (v) => (v ? new Date(v).getTime() || 0 : 0);
  return rows.map((r) => ({ ...r, startMs: ms(byKey.get(r.key)?.startsAt), endMs: ms(byKey.get(r.key)?.endsAt) }));
}
export async function resolveLiveEventPass(sessions, now = Date.now()) {
  const rows = await publishedEventPasses(sessions);
  if (!rows.length) return "";
  const open = rows.filter((r) => r.endMs > now).sort((a, b) => a.startMs - b.startMs);
  if (open.length) return open[0].key;
  return [...rows].sort((a, b) => b.endMs - a.endMs)[0].key;
}
export async function liveEventPassKey() {
  if (live.eventPass !== null && Date.now() - live.at < LIVE_TTL_MS) return live.eventPass;
  if (!live.job) {
    const prev = live.eventPass;
    live.job = loadSessions()
      .then((list) => resolveLiveEventPass(list))
      .then((key) => {
        live = { at: Date.now(), eventPass: key, job: null };
        return key;
      })
      .catch((e) => {
        // 못 읽으면 지난 값(없으면 기본 방의 이벤트 패스)으로 — 다음 요청이 다시 읽는다
        console.error("공개 세션 읽기 실패:", e?.message || e);
        live.job = null;
        return prev ?? eventPassKeyOf({ parts: [{ type: "eventPass" }], key: "halloween-2026" });
      });
  }
  return live.job;
}

// 같은 종류는 한 번에 하나 — 공개된 다른 세션의 이벤트 패스가 아직 안 끝났으면 막는다(어느 세션인지 알린다)
async function assertNoOpenEventPass(key, now = Date.now()) {
  const busy = (await publishedEventPasses(await loadSessions(), key)).find((r) => r.endMs > now);
  if (busy) throw new SessionError(409, `「${busy.session.title}」의 이벤트 패스가 아직 열려 있습니다.`);
}

// 공개 · 공개 취소 — 이벤트 세션만. 공개하면 이벤트 패스 문서를 켜고(받기는 그 문서 기간 안에서만), 공개 취소하면 끈다.
//    📌 2026-12-23 운영자 승인 「공개는 스위치 하나로」 — 든 것 전부(이벤트 패스 · 코인 · 괴담회 추첨 · 친구 초대)의 「사용」이 이 스위치를 따른다.
//       막을 것은 먼저 전부 살펴본 뒤에 쓴다(반만 켜지지 않게). 추첨은 유저 화면에 이어진 문서(goedam-2026)만. 친구 초대는 문서가 하나라 다른 공개 세션이 들고 있으면 끄지 않는다
//    itemCheck(tiers) → 막을 문구 | "" — 보상 아이템이 전부 실사이트에 있는지(app/api/admin/sessions 가 lib/eventPass 로 넘긴다 · 켜기 막기와 같은 규칙)
//    ticketCheck(itemId) → 막을 문구 | "" — 추첨권 아이템(app/api/admin/goedam 「켜기 막기」와 같은 규칙)
export async function publishSession(key, on, { itemCheck, ticketCheck } = {}) {
  const cur = await loadSession(key);
  if (!cur) throw new SessionError(404, "찾을 수 없습니다.");
  if (cur.kind !== "event") throw new SessionError(400, "시즌은 시즌 날짜에 맞춰 열립니다.");
  const epKey = eventPassKeyOf(cur);
  const hasDraw = cur.parts.some((p) => p.type === "goedam") && !docKeyOf("goedam", key);
  const hasInvite = cur.parts.some((p) => p.type === "invite");
  if (on) {
    if (epKey) {
      const doc = await EventPass.findOne({ key: epKey }, { tiers: 1 }).lean();
      if (!doc?.tiers?.length) throw new SessionError(400, "이벤트 패스 단계를 먼저 저장해 주십시오.");
      await assertNoOpenEventPass(key);
      const msg = itemCheck ? await itemCheck(doc.tiers) : "";
      if (msg) throw new SessionError(400, msg);
    }
  }
  // 📌 2026-12-17 코인 — 공개하면 그 세션 키의 코인 설정을 켜고, 공개 취소하면 끈다(설정 문서가 있어야 공개)
  const hasCoin = cur.parts.some((p) => p.type === "coin");
  if (on && hasCoin && !(await EventCoin.exists({ key }))) throw new SessionError(400, "코인 설정을 먼저 저장해 주십시오.");
  if (on && hasDraw) {
    const doc = await Goedam.findOne({ key: PARTS.goedam.doc }, { _id: 0, ticketItemId: 1 }).lean();
    const msg = ticketCheck ? await ticketCheck(String(doc?.ticketItemId || "")) : "";
    if (msg) throw new SessionError(400, msg);
  }
  if (on && hasInvite) {
    const doc = await InviteEvent.findOne({ key: "invite" }, { _id: 0, tiers: 1, welcome: 1 }).lean();
    if (!doc) throw new SessionError(400, "친구 초대 설정을 먼저 저장해 주십시오.");
    const msg = itemCheck ? await itemCheck([...(doc.tiers || []), { free: doc.welcome || [] }]) : "";
    if (msg) throw new SessionError(400, msg);
  }
  const inviteElsewhere = !on && hasInvite && (await loadSessions()).some((s) => s.key !== key && s.kind === "event" && s.published && s.parts.some((p) => p.type === "invite"));
  const now = new Date();
  if (hasDraw) await Goedam.updateOne({ key: PARTS.goedam.doc }, { $set: { enabled: !!on, updatedAt: now } });
  if (hasInvite && !inviteElsewhere) await InviteEvent.updateOne({ key: "invite" }, { $set: { enabled: !!on, updatedAt: now } });
  if (epKey) await EventPass.updateOne({ key: epKey }, { $set: { enabled: !!on, updatedAt: now } });
  if (hasCoin || !on) await EventCoin.updateOne({ key }, { $set: { enabled: !!on && hasCoin, updatedAt: now } });
  await LevelSession.updateOne(
    { key },
    { $set: { kind: cur.kind, title: cur.title, start: cur.start, end: cur.end, parts: cur.parts, published: !!on, updatedAt: now }, $setOnInsert: { createdAt: now } },
    { upsert: true }
  );
  forgetLiveKeys();
  return loadSession(key);
}

// 지우기 — 빈 세션만. 기본 방은 다시 나오지 않게 표시만 남긴다
export async function deleteSession(key) {
  const cur = await loadSession(key);
  if (!cur) throw new SessionError(404, "찾을 수 없습니다.");
  if (cur.parts.length) throw new SessionError(400, "들어 있는 것을 뺀 뒤 지울 수 있습니다.");
  if (isDefaultSession(key)) {
    const now = new Date();
    await LevelSession.updateOne({ key }, { $set: { hidden: true, updatedAt: now }, $setOnInsert: { createdAt: now } }, { upsert: true });
  } else {
    await LevelSession.deleteOne({ key });
  }
}

// 부품 한 줄 요약(목록 · 방) — 읽기만.
//    📌 2026-12-23 목록이 모든 세션의 요약을 한 번에 그린다 — 단계 · 상품을 통째로 받지 않고 개수만 DB 에서 센다(메모: DB 전송이 초당 100KB 라 느리다)
const countOf = (field) => ({ $size: { $cond: [{ $isArray: `$${field}` }, `$${field}`, []] } });
async function partCounts() {
  const read = async (Model, fields) => new Map((await Model.aggregate([{ $project: { _id: 0, key: 1, ...Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, countOf(f)])) } }])).map((d) => [String(d.key), d]));
  const [seasonPass, eventPass, goedam, invite, coin] = await Promise.all([
    read(SeasonPass, { n: "tiers" }),
    read(EventPass, { n: "tiers" }),
    read(Goedam, { s: "screenings", p: "prizes" }),
    read(InviteEvent, { n: "tiers" }),
    read(EventCoin, { q: "quests", s: "shop", p: "pouch.prizes" }),
  ]);
  return { seasonPass, eventPass, goedam, invite, coin };
}
export async function sessionSummaries(sessions) {
  const counts = await partCounts();
  return Object.fromEntries(sessions.map((s) => [s.key, summaryOf(s, counts)]));
}
export async function partSummaries(session) {
  return summaryOf(session, await partCounts());
}
function summaryOf(session, counts) {
  const out = {};
  for (const p of session.parts) {
    const docKey = docKeyOf(p.type, session.key);
    if (p.note) { out[p.type] = p.note; continue; }
    if (p.type === "seasonPass") {
      const d = counts.seasonPass.get(docKey || "main");
      out[p.type] = d?.n ? `${d.n}단계` : "비어 있음";
    } else if (p.type === "eventPass") {
      const d = counts.eventPass.get(docKey || PARTS.eventPass.doc);
      out[p.type] = d?.n ? `${d.n}단계` : "비어 있음";
    } else if (p.type === "goedam") {
      const d = counts.goedam.get(docKey || PARTS.goedam.doc);
      out[p.type] = d ? `회차 ${d.s}, 상품 ${d.p}` : "비어 있음";
    } else if (p.type === "invite") {
      const d = counts.invite.get("invite");
      out[p.type] = d?.n ? `누적 보상 ${d.n}단계` : "비어 있음";
    } else if (p.type === "coin") {
      const d = counts.coin.get(session.key);
      out[p.type] = d ? `퀘스트 ${d.q}, 상품 ${d.s}, 주머니 ${d.p}` : "비어 있음";
    } else if (p.type === "voyage") out[p.type] = "행성 12곳";
    else if (p.type === "seasonSwitch") out[p.type] = "역할 이전, RANKER";
    else if (p.type === "shop") out[p.type] = "상점 관리";
    else if (p.type === "banner") {
      // 시즌 방이면 그 시즌 번호의 그림 칸(lib/seasonBanners.js) — PC, 폰, 공지, 디코
      const b = session.kind === "season" ? seasonBanner(session.season) : null;
      const have = b ? SEASON_BANNER_SLOTS.filter((s) => b[s.k]).map((s) => s.label) : [];
      out[p.type] = have.length ? have.join(", ") : "비어 있음";
    }
  }
  return out;
}
