export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { denyIfNotAdmin } from "@/lib/apiAuth";
import { SESSION_KEY_RE } from "@/lib/levelSessions";
import { SessionError, copySources, createSession, deleteSession, loadSession, loadSessions, partSpans, partSummaries, publishSession, sessionSummaries, updateSession } from "@/lib/levelSessionStore";
import { forgetLiveCoinKey, loadCoinConfig } from "@/lib/eventCoin";
import { eventItemStates, draftItemsMessage, missingItemsMessage } from "@/lib/eventPass";
import { rewardsOf } from "@/lib/seasonPass";

// 📌 SYSTEM : LEVEL 세션(방) — 규칙은 lib/levelSessions.js. 관리자 판정은 서버(denyIfNotAdmin).
//    GET            → { success, data: 세션[], sources: { eventPass, goedam }, summaries: { 세션 키: { 부품: 한 줄 } } } — 쓰기 없음
//    GET ?key=<키>  → { success, session, summary: { 부품: 한 줄 }, spans: { 부품: { startsAt, endsAt } } } — 쓰기 없음
//    (2026-11-14) PUT 응답에 synced: 세션 기간을 따라 함께 바뀐 부품 이름(lib/levelSessionStore syncPartPeriods)
//    POST body { kind, title, start, end, parts: [{ type, copyFrom? }] } → { success, session }
//    PUT  body { key, title?, start?, end?, addPart?: { type, copyFrom? }, removePart? } → { success, session }
//    PUT  body { key, publish: true | false } → { success, session } — 이벤트 세션 공개 · 공개 취소(lib/levelSessionStore publishSession)
//    DELETE ?key=<키> → { success } — 빈 세션만
// 공개 전 확인 — 이벤트 패스 보상 아이템이 전부 실사이트에 있어야 한다(관리 › 이벤트 패스 「사용」 켜기 막기와 같은 문구)
async function eventItemCheck(tiers) {
  const rewards = (Array.isArray(tiers) ? tiers : []).flatMap((t) => rewardsOf(t?.free)).filter((r) => r.kind === "item");
  if (!rewards.length) return "";
  const states = await eventItemStates(rewards.map((r) => r.itemId));
  const ids = [...new Set(rewards.map((r) => r.itemId))];
  const drafts = ids.filter((id) => states.get(id)?.state === "draft");
  if (drafts.length) return draftItemsMessage(drafts.map((id) => states.get(id)?.name || rewards.find((r) => r.itemId === id)?.itemName || "이름 없음"));
  const missing = ids.filter((id) => (states.get(id)?.state || "missing") === "missing");
  return missing.length ? missingItemsMessage(missing.length) : "";
}
// 공개 전 확인 — 추첨권 아이템(app/api/admin/goedam 「켜기 막기」와 같은 문구)
async function ticketItemCheck(itemId) {
  if (!itemId) return "추첨권 아이템을 지정한 뒤 공개할 수 있습니다.";
  const state = (await eventItemStates([itemId])).get(itemId)?.state || "missing";
  if (state === "draft") return "추첨권 아이템이 반영 전입니다. 상점 관리에서 실사이트에 반영해 주십시오.";
  return state === "missing" ? "추첨권 아이템을 찾을 수 없습니다. 다시 지정해 주십시오." : "";
}
const fail = (status, message) => NextResponse.json({ success: false, message }, { status });
const failOf = (e, what) => {
  if (e instanceof SessionError) return fail(e.status, e.message);
  console.error(`세션 ${what} 오류:`, e);
  return fail(500, `${what} 중 오류가 발생했습니다.`);
};
const keyOk = (k) => SESSION_KEY_RE.test(String(k || ""));

export async function GET(request) {
  try {
    const deny = await denyIfNotAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const key = new URL(request.url).searchParams.get("key");
    if (key !== null) {
      if (!keyOk(key)) return fail(400, "주소가 올바르지 않습니다.");
      const session = await loadSession(key);
      if (!session) return fail(404, "찾을 수 없습니다.");
      const [summary, spans] = await Promise.all([partSummaries(session), partSpans(session)]);
      return NextResponse.json({ success: true, session, summary, spans });
    }
    const [data, sources] = await Promise.all([loadSessions(), copySources()]);
    return NextResponse.json({ success: true, data, sources, summaries: await sessionSummaries(data) });
  } catch (e) {
    return failOf(e, "조회");
  }
}

export async function POST(request) {
  try {
    const deny = await denyIfNotAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const b = await request.json().catch(() => ({}));
    return NextResponse.json({ success: true, session: await createSession(b) });
  } catch (e) {
    return failOf(e, "만들기");
  }
}

export async function PUT(request) {
  try {
    const deny = await denyIfNotAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const b = await request.json().catch(() => ({}));
    if (!keyOk(b?.key)) return fail(400, "주소가 올바르지 않습니다.");
    const out = {};
    const session = typeof b?.publish === "boolean"
      ? await publishSession(String(b.key), b.publish, { itemCheck: eventItemCheck, ticketCheck: ticketItemCheck })
      : await updateSession(String(b.key), b, out);
    // 코인 설정은 서버가 15초 들고 있는다 — 공개 · 기간이 바뀌었으면 바로 다시 읽게 한다
    if (session?.parts.some((p) => p.type === "coin")) {
      forgetLiveCoinKey();
      await loadCoinConfig(session.key, { fresh: true });
    }
    const [summary, spans] = await Promise.all([partSummaries(session), partSpans(session)]);
    return NextResponse.json({ success: true, session, summary, spans, synced: out.synced || [] });
  } catch (e) {
    return failOf(e, "저장");
  }
}

export async function DELETE(request) {
  try {
    const deny = await denyIfNotAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const key = new URL(request.url).searchParams.get("key");
    if (!keyOk(key)) return fail(400, "주소가 올바르지 않습니다.");
    await deleteSession(String(key));
    return NextResponse.json({ success: true });
  } catch (e) {
    return failOf(e, "삭제");
  }
}
