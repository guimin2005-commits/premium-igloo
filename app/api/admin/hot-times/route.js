export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import BotSetting from "@/models/BotSetting";
import { hotTimeEntries, hotTimeOverlap, hotDayStart, hotDayEnd, hotDayOf, HOT_TIME_MAX_MULT } from "@/lib/hotTime";

// 📌 2026-11-14 핫타임 일정(관리 › 일정 — 운영자 「ㄱ」 .claude/mockups/admin-level/step2) — BotSetting(key main).hotTimes 목록을 다룬다. 관리자 전용.
//    GET              목록 { data: [줄], migrated } — 줄 = { id, name, on, from, until(끝나는 날, KST 날짜 글자 · 없으면 ""), weekdayMult, weekendMult, time }
//                     목록이 아직 없는 옛 문서는 hotTime* 칸 하나를 id "legacy" 줄로 보여 준다(쓰지 않는다 — 처음 저장할 때 목록으로 옮긴다)
//    POST { entry }   한 줄 더하기 · 고치기(id 가 있으면 고침). 다른 줄과 기간 · 시간대가 둘 다 겹치면 409(그 줄 이름). 응답은 새 목록
//    DELETE ?id=      한 줄 지우기(되돌리기는 화면이 지운 줄을 다시 POST)
//    봇은 1분마다 설정 문서를 새로 읽어(bot/src/botSettings.js) 같은 공용 블록(lib/hotTime.js ↔ bot/src/hotTime.js)으로 지금 핫타임을 고른다
const MAX_ENTRIES = 60;
const fail = (status, message) => NextResponse.json({ success: false, message, error: message }, { status });

const toView = (e) => ({
  id: e.id,
  name: e.name,
  on: e.on,
  from: hotDayOf(e.from),
  until: hotDayOf(e.until, true),
  weekdayMult: e.weekdayMult,
  weekendMult: e.weekendMult,
  time: e.time,
});
// 저장 모양 — 기간은 ISO(시작일 0시 · 끝나는 날 다음 날 0시, KST), 배수는 1~5 · 0.1 단위
const toStore = (e) => ({
  id: e.id,
  name: e.name,
  on: e.on,
  from: Number.isFinite(e.from) ? new Date(e.from).toISOString() : null,
  until: Number.isFinite(e.until) ? new Date(e.until).toISOString() : null,
  weekdayMult: e.weekdayMult,
  weekendMult: e.weekendMult,
  time: e.time,
});
const TIME_RE = /^([01]\d|2[0-4]):([0-5]\d)$/;
const mult = (v, d) => {
  const n = Math.round((Number(v) || d) * 10) / 10;
  return Math.max(1, Math.min(HOT_TIME_MAX_MULT, n));
};

async function loadList() {
  const doc = await BotSetting.findOne({ key: "main" }).lean();
  return { list: hotTimeEntries(doc), migrated: Array.isArray(doc?.hotTimes) };
}
const saveList = (list) => BotSetting.updateOne({ key: "main" }, { $set: { hotTimes: list.map(toStore) } }, { upsert: true });

export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return auth.deny;
    await connectToDatabase();
    const { list, migrated } = await loadList();
    return NextResponse.json({ success: true, data: list.map(toView), migrated });
  } catch (e) {
    console.error("[admin/hot-times GET]", e);
    return fail(500, "핫타임 일정을 불러오지 못했습니다.");
  }
}

export async function POST(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return auth.deny;
    const body = await request.json().catch(() => null);
    const b = body?.entry;
    if (!b || typeof b !== "object") return fail(400, "저장할 핫타임이 없습니다.");

    const name = String(b.name || "").trim().slice(0, 40) || "핫타임";
    const fromIso = b.from ? hotDayStart(b.from) : null;
    const untilIso = b.until ? hotDayEnd(b.until) : null;
    if ((b.from && !fromIso) || (b.until && !untilIso)) return fail(400, "기간 날짜가 올바르지 않습니다.");
    if (!!fromIso !== !!untilIso) return fail(400, "시작일과 끝나는 날을 모두 고르세요.");
    if (fromIso && untilIso && new Date(fromIso) >= new Date(untilIso)) return fail(400, "끝나는 날이 시작일보다 앞섭니다.");
    let time = null;
    if (b.time) {
      const f = String(b.time.from || ""), t = String(b.time.to || "");
      if (!TIME_RE.test(f) || !TIME_RE.test(t) || f === t || f === "24:00") return fail(400, "시간대가 올바르지 않습니다.");
      time = { from: f, to: t };
    }
    const entry = {
      id: typeof b.id === "string" && b.id ? b.id.slice(0, 40) : randomUUID().slice(0, 8),
      name,
      on: b.on === true,
      from: fromIso ? new Date(fromIso).getTime() : NaN,
      until: untilIso ? new Date(untilIso).getTime() : NaN,
      weekdayMult: mult(b.weekdayMult, 1.5),
      weekendMult: mult(b.weekendMult, 2),
      time,
    };

    await connectToDatabase();
    const { list } = await loadList();
    const others = list.filter((e) => e.id !== entry.id);
    const hit = others.find((e) => hotTimeOverlap(e, entry));
    if (hit) return fail(409, `‘${hit.name || "핫타임"}’과 기간과 시간대가 겹칩니다.`);
    const at = list.findIndex((e) => e.id === entry.id);
    const next = at >= 0 ? list.map((e) => (e.id === entry.id ? entry : e)) : [...list, entry];
    if (next.length > MAX_ENTRIES) return fail(400, `핫타임은 ${MAX_ENTRIES}개까지 둘 수 있습니다.`);
    await saveList(next);
    return NextResponse.json({ success: true, data: next.map(toView), entry: toView(entry) });
  } catch (e) {
    console.error("[admin/hot-times POST]", e);
    return fail(500, "핫타임을 저장하지 못했습니다.");
  }
}

export async function DELETE(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return auth.deny;
    const id = String(new URL(request.url).searchParams.get("id") || "");
    if (!id) return fail(400, "지울 핫타임이 없습니다.");
    await connectToDatabase();
    const { list } = await loadList();
    if (!list.some((e) => e.id === id)) return fail(404, "핫타임을 찾을 수 없습니다.");
    const next = list.filter((e) => e.id !== id);
    await saveList(next);
    return NextResponse.json({ success: true, data: next.map(toView) });
  } catch (e) {
    console.error("[admin/hot-times DELETE]", e);
    return fail(500, "핫타임을 지우지 못했습니다.");
  }
}
