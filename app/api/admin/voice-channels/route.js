export const dynamic = "force-dynamic";

// 📌 2026-11-15 관리 › 음성채널(app/admin/voice-channels) — 봇 음성채널 만들기(bot/src/features/voiceRooms.js)의 관리 API
//    GET  ?view=open(기본)   지금 열린 채널 · 숫자 세 칸 · 처리 중인 조치
//         ?view=room&channelId=  채널 하나 + 그 채널 기록(이름 바꾼 기록 등) + 처리 중 조치
//         ?view=logs[&q=]   기록(최근 300줄 — 30일 보관) · q 는 채널 이름 · 사람 이름
//         ?view=access      권한 상품 — 효과 4종마다 그 효과를 가진 아이템 · 그 아이템 상품(상점 초안 모드면 초안 보기)
//         ?view=bans        음성채널 제재(생성 금지 · 조작판 금지 · 입장 금지) — 살아 있는 것 + 30일 안에 끝나거나 해제된 것
//         ?view=stats&days=7|30  이용 통계 — 날마다 · 시간대마다 만든 수, 평균 이용 시간, 많이 만든 사람, 막힌 수(기록 30일 안)
//         ?view=status       봇 상태(10초마다 신호 — beatAt · 반영한 설정 settingsAt · 만들기 채널 찾음) + 저장된 설정의 updatedAt
//         ?view=action&id=  조치 하나의 결과(봇이 5초마다 처리)
//    POST { op: "action", channelId, action: open | resetName | close | owner | limit, value? }  운영진 조치(봇이 처리 — VoiceRoomAction)
//         { op: "ban", kind(vcban · vcpanel · vcjoin), userId, name, days(0 = 기간 없음 · 1~3650), reason(1~200자) }  음성채널 제재(Sanction — 유저 조회 제재와 같은 기록)
//         { op: "unban", id }  제재 해제
//    설정은 /api/bot-settings PATCH(voiceRoom* 칸)
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import VoiceRoom from "@/models/VoiceRoom";
import VoiceRoomLog from "@/models/VoiceRoomLog";
import VoiceRoomAction from "@/models/VoiceRoomAction";
import VoiceRoomStatus from "@/models/VoiceRoomStatus";
import BotSetting from "@/models/BotSetting";
import Sanction from "@/models/Sanction";
import Item from "@/models/Item";
import ShopItem from "@/models/ShopItem";
import { catalogFind } from "@/lib/catalogDraft";
import { ACCESS_KEYS, TRIGGER_OF } from "@/lib/itemEffects";

const ACTIONS = new Set(["open", "resetName", "close", "owner", "limit"]);
const VC_KINDS = ["vcban", "vcpanel", "vcjoin"];
const KST_MS = 9 * 3600 * 1000;
const fail = (message, status = 400) => NextResponse.json({ success: false, message }, { status });
const ok = (data) => NextResponse.json({ success: true, data });
const iso = (d) => (d ? new Date(d).toISOString() : null);
const kstDayStart = (now = Date.now()) => new Date(Math.floor((now + KST_MS) / 86400000) * 86400000 - KST_MS);
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const roomRow = (r) => {
  const joined = r.joined && typeof r.joined === "object" ? r.joined : {};
  const names = r.names && typeof r.names === "object" ? r.names : {};
  const people = Object.keys(joined)
    .map((id) => ({ id, name: names[id] || "", since: Number(joined[id]) ? new Date(Number(joined[id])).toISOString() : null }))
    .sort((a, b) => String(a.since || "").localeCompare(String(b.since || "")));
  return {
    channelId: r.channelId, num: r.num, name: r.name || "", ownerId: r.ownerId || "", ownerName: r.ownerName || names[r.ownerId] || "",
    people, limit: Number(r.limit) || 0, locked: !!r.locked, hidden: !!r.hidden, createdAt: iso(r.createdAt), guildId: r.guildId || "", hubId: r.hubId || "",
  };
};
const logRow = (l) => ({
  id: String(l._id), channelId: l.channelId || "", num: l.num || 0, name: l.name || "", kind: l.kind || "", by: l.by || "auto",
  userId: l.userId || "", userName: l.userName || "", detail: l.detail || "", at: iso(l.at),
});
const actionRow = (a) => ({
  id: String(a._id), channelId: a.channelId, action: a.action, value: a.value || "", by: a.by || "", createdAt: iso(a.createdAt),
  done: !!a.doneAt, ok: !!a.ok, message: a.message || "",
});
const activeBanQuery = (now, kind) => ({ kind: kind || { $in: VC_KINDS }, liftedAt: null, $or: [{ until: null }, { until: { $gt: now } }] });
const banRow = (s, now) => ({
  id: String(s._id), kind: s.kind, userId: s.userId, name: s.name || "", from: iso(s.from), until: iso(s.until), reason: s.reason || "", by: s.by || "",
  liftedAt: iso(s.liftedAt), liftedBy: s.liftedBy || "", active: !s.liftedAt && (!s.until || new Date(s.until).getTime() > now.getTime()),
});
// 봇 상태 — 30초 넘게 신호가 없으면 응답 없음. synced: 봇이 지금 저장된 설정을 읽었다
async function statusOf() {
  const [st, set] = await Promise.all([VoiceRoomStatus.findById("main").lean(), BotSetting.findOne({ key: "main" }, { updatedAt: 1 }).lean()]);
  const beat = st?.beatAt ? new Date(st.beatAt).getTime() : 0;
  const savedAt = set?.updatedAt ? new Date(set.updatedAt).getTime() : 0;
  const seenAt = st?.settingsAt ? new Date(st.settingsAt).getTime() : 0;
  return {
    alive: !!beat && Date.now() - beat < 30000, beatAt: iso(st?.beatAt), on: !!st?.on, rooms: Number(st?.rooms) || 0,
    hubs: Array.isArray(st?.hubs) ? st.hubs.map((h) => ({ hubId: String(h?.hubId || ""), name: String(h?.name || ""), found: !!h?.found })) : [],
    synced: !!beat && seenAt >= savedAt, savedAt: iso(set?.updatedAt),
  };
}
const effListOf = (it) => (Array.isArray(it?.effects) ? it.effects : Array.isArray(it?.effects?.list) ? it.effects.list : []);

export async function GET(request) {
  try {
    const { deny } = await requireAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const view = String(searchParams.get("view") || "open");
    const now = new Date();

    if (view === "open") {
      const [rooms, todayCreated, pending] = await Promise.all([
        VoiceRoom.find({}).sort({ num: 1 }).lean(),
        VoiceRoomLog.countDocuments({ kind: "create", at: { $gte: kstDayStart(now.getTime()) } }),
        VoiceRoomAction.find({ doneAt: null }).sort({ createdAt: 1 }).lean(),
      ]);
      const rows = rooms.map(roomRow);
      return ok({
        status: await statusOf(),
        rooms: rows,
        stats: { open: rows.length, people: rows.reduce((s, r) => s + r.people.length, 0), todayCreated },
        pending: pending.map(actionRow),
      });
    }

    if (view === "room") {
      const channelId = String(searchParams.get("channelId") || "").trim();
      if (!/^\d{1,32}$/.test(channelId)) return fail("채널을 찾지 못했습니다.", 404);
      const [room, logs, pending] = await Promise.all([
        VoiceRoom.findOne({ channelId }).lean(),
        VoiceRoomLog.find({ channelId }).sort({ at: -1 }).limit(100).lean(),
        VoiceRoomAction.find({ channelId, doneAt: null }).lean(),
      ]);
      return ok({ room: room ? roomRow(room) : null, logs: logs.map(logRow), pending: pending.map(actionRow) });
    }

    if (view === "logs") {
      const q = String(searchParams.get("q") || "").trim().slice(0, 40);
      const filter = q ? { $or: [{ name: new RegExp(escapeRegex(q), "i") }, { userName: new RegExp(escapeRegex(q), "i") }, { userId: q }] } : {};
      const logs = await VoiceRoomLog.find(filter).sort({ at: -1 }).limit(300).lean();
      return ok({ logs: logs.map(logRow) });
    }

    if (view === "access") {
      const [items, products] = await Promise.all([catalogFind(Item, {}), catalogFind(ShopItem, {})]);
      const groups = ACCESS_KEYS.map((key) => {
        const its = items.filter((it) => it.type !== "physical" && effListOf(it).some((e) => e?.on === key));
        return {
          key, label: TRIGGER_OF[key]?.l || key,
          items: its.map((it) => {
            const id = String(it._id);
            return {
              id, name: it.name || "", visible: it.visible !== false, boosterPerk: it.boosterPerk === true,
              products: products
                .filter((p) => String(p.itemId || "") === id || (Array.isArray(p.bundle) && p.bundle.some((b) => String(b?.itemId || "") === id)))
                .map((p) => ({ id: String(p._id), name: p.name || "", price: Number(p.price) || 0, active: p.active !== false, bundle: p.type === "bundle" })),
            };
          }),
        };
      });
      return ok({ groups });
    }

    if (view === "bans") {
      const since = new Date(now.getTime() - 30 * 86400000);
      const [active, past] = await Promise.all([
        Sanction.find(activeBanQuery(now)).sort({ createdAt: -1 }).lean(),
        Sanction.find({ kind: { $in: VC_KINDS }, $or: [{ liftedAt: { $gte: since } }, { liftedAt: null, until: { $gte: since, $lte: now } }] }).sort({ updatedAt: -1 }).limit(100).lean(),
      ]);
      return ok({ active: active.map((s) => banRow(s, now)), past: past.map((s) => banRow(s, now)) });
    }

    if (view === "stats") {
      // 📌 2026-11-15 이용 통계 — 기록(VoiceRoomLog, 30일 보관)으로 센다. 넘겨받은 채널(by auto)은 만든 수에서 뺀다
      const days = searchParams.get("days") === "30" ? 30 : 7;
      const since = new Date(kstDayStart(now.getTime()).getTime() - (days - 1) * 86400000);
      const logs = await VoiceRoomLog.find({ at: { $gte: since }, kind: { $in: ["create", "close", "blocked", "joinBlocked", "autoBan"] } },
        { channelId: 1, kind: 1, by: 1, at: 1, userId: 1, userName: 1 }).lean();
      const dayKey = (d) => new Date(new Date(d).getTime() + KST_MS).toISOString().slice(0, 10);
      const byDay = new Map();
      for (let i = 0; i < days; i++) byDay.set(dayKey(since.getTime() + i * 86400000), 0);
      const byHour = Array(24).fill(0);
      const createdAt = new Map();
      const top = new Map();
      let total = 0, blocked = 0, autoBans = 0;
      for (const l of logs) {
        if (l.kind === "create" && l.by !== "auto") {
          total++;
          const k = dayKey(l.at);
          byDay.set(k, (byDay.get(k) || 0) + 1);
          byHour[new Date(new Date(l.at).getTime() + KST_MS).getUTCHours()]++;
          if (l.userId) { const t = top.get(l.userId) || { userId: l.userId, name: l.userName || "", n: 0 }; t.n++; if (l.userName) t.name = l.userName; top.set(l.userId, t); }
        }
        if (l.kind === "create") createdAt.set(l.channelId, new Date(l.at).getTime());
        if (l.kind === "blocked" || l.kind === "joinBlocked") blocked++;
        if (l.kind === "autoBan") autoBans++;
      }
      const spans = logs.filter((l) => l.kind === "close" && createdAt.has(l.channelId)).map((l) => new Date(l.at).getTime() - createdAt.get(l.channelId)).filter((ms) => ms >= 0);
      const avgMin = spans.length ? Math.round(spans.reduce((a, b) => a + b, 0) / spans.length / 60000) : null;
      return ok({
        days, total, closed: spans.length, avgMin, blocked, autoBans,
        byDay: [...byDay.entries()].map(([day, n]) => ({ day, n })),
        byHour,
        top: [...top.values()].sort((a, b) => b.n - a.n).slice(0, 10),
      });
    }

    if (view === "status") return ok(await statusOf());

    if (view === "action") {
      const id = String(searchParams.get("id") || "");
      if (!mongoose.isValidObjectId(id)) return fail("조치를 찾지 못했습니다.", 404);
      const a = await VoiceRoomAction.findById(id).lean();
      return a ? ok(actionRow(a)) : fail("조치를 찾지 못했습니다.", 404);
    }

    return fail("알 수 없는 요청입니다.");
  } catch (e) {
    console.error("음성채널 관리 GET 오류:", e?.message || e);
    return fail("불러오지 못했습니다.", 500);
  }
}

export async function POST(request) {
  try {
    const { deny, name: by } = await requireAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const b = await request.json().catch(() => ({}));
    const op = String(b?.op || "");
    const now = new Date();

    if (op === "action") {
      const channelId = String(b.channelId || "").trim();
      const action = String(b.action || "");
      if (!ACTIONS.has(action)) return fail("알 수 없는 조치입니다.");
      let value = "";
      if (action === "owner") {
        value = String(b.value || "").trim();
        if (!/^\d{5,32}$/.test(value)) return fail("새 방장을 골라 주세요.");
      } else if (action === "limit") {
        const n = Number(b.value);
        if (!Number.isInteger(n) || n < 0 || n > 99) return fail("인원은 0~99로 입력해 주세요.");
        value = String(n);
      }
      if (!(await VoiceRoom.exists({ channelId }))) return fail("이미 닫힌 채널입니다.", 404);
      // 같은 조치(같은 값)가 이미 기다리면 그것을 돌려준다(두 번 눌러도 한 번)
      const same = await VoiceRoomAction.findOne({ channelId, action, value, doneAt: null }).lean();
      const a = same || (await VoiceRoomAction.create({ channelId, action, value, by }));
      return ok(actionRow(a.toObject ? a.toObject() : a));
    }

    if (op === "ban") {
      const kind = VC_KINDS.includes(b.kind) ? b.kind : "vcban";
      const userId = String(b.userId || "").trim();
      if (!/^\d{5,32}$/.test(userId)) return fail("유저를 골라 주세요.");
      const days = Math.floor(Number(b.days));
      if (!Number.isFinite(days) || days < 0 || days > 3650) return fail("기간은 0~3,650일로 입력해 주세요.");
      const reason = String(b.reason || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim();
      if (!reason) return fail("사유를 입력해 주세요.");
      if ([...reason].length > 200) return fail("사유는 200자까지 쓸 수 있습니다.");
      const name = String(b.name || "").trim().slice(0, 80);
      // 살아 있는 같은 종류가 있으면 새 것으로 바꾼다(해제 처리 후 새 줄)
      await Sanction.updateMany({ userId, ...activeBanQuery(now, kind) }, { $set: { liftedAt: now, liftedBy: by } });
      const doc = await Sanction.create({
        userId, name, kind, from: now, until: days ? new Date(now.getTime() + days * 86400000) : null, reason, by,
      });
      return ok(banRow(doc.toObject(), now));
    }

    if (op === "unban") {
      const id = String(b.id || "");
      if (!mongoose.isValidObjectId(id)) return fail("기록을 찾지 못했습니다.", 404);
      const r = await Sanction.findOneAndUpdate({ _id: id, ...activeBanQuery(now) }, { $set: { liftedAt: now, liftedBy: by } }, { new: true }).lean();
      return r ? ok(banRow(r, now)) : fail("이미 끝났거나 해제된 제재입니다.", 409);
    }

    return fail("알 수 없는 요청입니다.");
  } catch (e) {
    console.error("음성채널 관리 POST 오류:", e?.message || e);
    return fail("처리하지 못했습니다.", 500);
  }
}
