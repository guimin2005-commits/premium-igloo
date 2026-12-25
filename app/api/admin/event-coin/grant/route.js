export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import { SESSION_KEY_RE } from "@/lib/levelSessions";
import { addCoinsMany, coinPhase, loadCoinConfig, normalizeCoinConfig } from "@/lib/eventCoin";
import { parseTargetKeys, resolveTargets, unresolvedMessage, MAX_TARGETS } from "@/lib/adminTargets";
import EventCoin from "@/models/EventCoin";
import EventCoinLog from "@/models/EventCoinLog";
import UserXp from "@/models/UserXp";

// 📌 2026-12-23 이벤트 코인 지급 — 관리 › 지급 「코인」(예전엔 시즌/이벤트 › 코인 › 지급 탭에서 한 명씩). 관리자 판정은 서버(requireAdmin)
//    GET ?events=1 → { events: [{ key, title, coinName, live }] } 지금 줄 수 있는 이벤트(쓰는 기간이 안 끝난 것, 공개된 것 먼저)
//    GET ?limit · before · userId · since · until → { data: [{ _id, userId, userName, amount, reason, eventKey, coinName, createdAt }], hasMore } 관리자 지급 내역
//    POST { key, amount, reason, dm, targets: [...] | target: "all" } — 전부 아니면 없음(못 찾은 사람 · 겹치는 이름이 하나라도 있으면 아무에게도 주지 않는다)
const fail = (status, message, more = {}) => NextResponse.json({ success: false, message, ...more }, { status });
const MAX_AMOUNT = 100_000; // 한 사람 한 번 — 예전 지급 탭과 같은 한도
const nameOf = (r) => r?.displayName || r?.username || "";

async function namesOfEvents(keys) {
  const docs = keys.length ? await EventCoin.find({ key: { $in: keys } }, { key: 1, coinName: 1 }).lean() : [];
  return new Map(docs.map((d) => [d.key, normalizeCoinConfig(d, d.key).coinName]));
}

export async function GET(request) {
  try {
    const { deny } = await requireAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const sp = new URL(request.url).searchParams;

    if (sp.get("events")) {
      const docs = await EventCoin.find({ spendUntil: { $gt: new Date() } }).sort({ startsAt: 1 }).lean();
      const events = docs
        .map((d) => normalizeCoinConfig(d, d.key))
        .filter((c) => coinPhase(c) !== "over")
        .map((c) => ({ key: c.key, title: c.title, coinName: c.coinName, live: !!c.enabled }));
      return NextResponse.json({ success: true, events: [...events.filter((e) => e.live), ...events.filter((e) => !e.live)] });
    }

    const limit = Math.min(300, Math.max(1, parseInt(sp.get("limit") || "50", 10) || 50));
    // 이벤트 키를 함께 걸어야 인덱스(eventKey · kind · at)를 탄다 — kind 만 걸면 적립 내역까지 다 훑는다
    const filter = { eventKey: { $in: await EventCoin.distinct("key") }, kind: "admin" };
    const userId = sp.get("userId");
    if (userId && /^\d{5,25}$/.test(userId)) filter.userId = userId;
    const day = (k) => { const v = sp.get(k); const d = v ? new Date(v) : null; return d && !isNaN(d) ? d : null; };
    const before = day("before"), since = day("since"), until = day("until");
    if (before || since || until) {
      filter.at = {};
      if (since) filter.at.$gte = since;
      const lt = [before, until].filter(Boolean).sort((a, b) => a - b)[0];
      if (lt) filter.at.$lt = lt;
    }
    const got = await EventCoinLog.find(filter).sort({ at: -1 }).limit(limit + 1).lean();
    const rows = got.slice(0, limit);
    // 한 번에 준 건은 시각이 같다 — 쪽 끝이 그 묶음을 자르면 나머지까지 붙인다(다음 쪽은 before 로 그 시각을 건너뛴다)
    if (got.length > limit) {
      const tail = rows[rows.length - 1];
      const have = new Set(rows.map((r) => String(r._id)));
      const same = await EventCoinLog.find({ ...filter, at: tail.at }).lean();
      rows.push(...same.filter((r) => !have.has(String(r._id))));
    }
    const noName = [...new Set(rows.filter((r) => !r.userName).map((r) => r.userId))];
    const users = noName.length ? new Map((await UserXp.find({ userId: { $in: noName } }, { userId: 1, username: 1, displayName: 1 }).lean()).map((u) => [u.userId, nameOf(u)])) : new Map();
    const coinNames = await namesOfEvents([...new Set(rows.map((r) => r.eventKey))]);
    return NextResponse.json({
      success: true,
      data: rows.map((r) => ({
        _id: String(r._id),
        userId: r.userId,
        userName: r.userName || users.get(r.userId) || r.userId,
        amount: r.delta || 0,
        reason: r.label || "",
        eventKey: r.eventKey,
        coinName: coinNames.get(r.eventKey) || "코인",
        createdAt: r.at,
      })),
      hasMore: got.length > limit,
    });
  } catch (e) {
    console.error("이벤트 코인 지급 내역 조회 오류:", e);
    return fail(500, "조회 중 오류가 발생했습니다.", { data: [] });
  }
}

export async function POST(request) {
  try {
    const { deny, session } = await requireAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const b = await request.json().catch(() => ({}));
    const key = String(b?.key || "");
    const cfg = SESSION_KEY_RE.test(key) ? await loadCoinConfig(key, { fresh: true }) : null;
    if (!cfg) return fail(400, "코인 이벤트를 찾을 수 없습니다.");
    if (coinPhase(cfg) === "over") return fail(409, "끝난 이벤트의 코인은 지급할 수 없습니다.");
    const amount = Math.floor(Number(b?.amount));
    if (!(amount > 0 && amount <= MAX_AMOUNT)) return fail(400, `코인은 1 ~ ${MAX_AMOUNT.toLocaleString("ko-KR")} 사이로 입력해 주십시오.`);

    const proj = { userId: 1, username: 1, displayName: 1 };
    const isAll = !Array.isArray(b?.targets) && b?.target === "all";
    let found;
    if (isAll) {
      found = await UserXp.find({}, proj).lean();
    } else {
      const keys = parseTargetKeys(b?.targets);
      if (!keys.length) return fail(400, "받는 사람을 입력해 주십시오.");
      if (keys.length > MAX_TARGETS) return fail(400, `한 번에 ${MAX_TARGETS}명까지 지정할 수 있습니다.`);
      const r = await resolveTargets(keys, proj);
      if (r.missing.length || r.ambiguous.length) return fail(409, unresolvedMessage(r.missing, r.ambiguous), { missing: r.missing, ambiguous: r.ambiguous });
      found = r.found;
    }
    const rows = found.filter((t) => t.userId).map((t) => ({ userId: t.userId, userName: nameOf(t) }));
    if (!rows.length) return fail(404, "지급 대상이 없습니다.");
    const { done, failed } = await addCoinsMany(key, rows, amount, {
      label: String(b?.reason || "").trim().slice(0, 80) || "관리자 지급",
      by: session?.user?.name || "admin",
      dm: b?.dm === true,
      coinName: cfg.coinName || "코인",
    });
    if (!done) return fail(500, "지급하지 못했습니다.");
    return NextResponse.json({
      success: !failed,
      partial: failed > 0,
      message: failed ? `${done.toLocaleString("ko-KR")}명에게 지급하고 ${failed.toLocaleString("ko-KR")}명은 지급하지 못했습니다. 지급 내역을 확인해 주십시오.` : `${done.toLocaleString("ko-KR")}명에게 ${cfg.coinName || "코인"}을 지급했습니다.`,
      data: { count: done, failed },
    }, { status: failed ? 500 : 200 });
  } catch (e) {
    console.error("이벤트 코인 지급 오류:", e);
    return fail(500, "처리 중 오류가 발생했습니다. 지급 내역을 확인해 주십시오.");
  }
}
