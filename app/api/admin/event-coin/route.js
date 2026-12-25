export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { denyIfNotAdmin } from "@/lib/apiAuth";
import { SESSION_KEY_RE } from "@/lib/levelSessions";
import { loadSession, seedOf } from "@/lib/levelSessionStore";
import { eventItemStates } from "@/lib/eventPass";
import {
  COIN_EVENT_KEY,
  COIN_RATE_DEFAULTS,
  COIN_QUEST_REASONS,
  QUEST_SCOPES,
  SHOP_KINDS,
  POUCH_KINDS,
  loadCoinConfig,
  normalizeCoinConfig,
  saveCoinConfig,
  coinAdminStats,
} from "@/lib/eventCoin";
import { QUEST_METRICS } from "@/lib/questKinds";

// 📌 이벤트 코인 설정(관리자) — ?key=<세션 키>(기본 holy-night). 관리자 판정은 서버(denyIfNotAdmin)
//    GET → { ok, cfg, stats, itemStates, opts } · PUT body { enabled?, title?, coinName?, startsAt?, endsAt?, spendUntil?, rates?, quests?, shop?, pouch? } → { ok, cfg, itemStates }
//    📌 2026-12-23 코인 지급은 관리 › 지급 한 곳으로 — app/api/admin/event-coin/grant
//    설정 문서는 초안 밖 — 저장이 바로 실사이트에 뜬다(켜기는 세션 「공개」)
const fail = (status, error) => NextResponse.json({ ok: false, error }, { status });
async function relay(res) {
  let j = {};
  try {
    j = await res.clone().json();
  } catch {}
  return fail(res.status, j?.error || j?.message || "권한이 없습니다.");
}
const keyFrom = (request) => {
  const k = new URL(request.url).searchParams.get("key") || COIN_EVENT_KEY;
  return SESSION_KEY_RE.test(k) ? k : null;
};
// 📌 2026-12-23 아직 저장한 적 없는 이벤트의 코인 — 이름 · 기간은 그 이벤트 것으로 시작한다(코드 기본값은 홀리 나이트 날짜라 새 이벤트에 그대로 들어갔다)
const seedFor = async (key) => {
  const s = seedOf(await loadSession(key));
  return { key, ...(s.title ? { title: s.title } : {}), startsAt: s.startsAt, endsAt: s.endsAt, spendUntil: s.endsAt };
};
const itemIdsOf = (cfg) => [...cfg.shop, ...cfg.pouch.prizes].filter((x) => x.kind === "item" && x.itemId).map((x) => x.itemId);
const statesOut = (m) => Object.fromEntries([...m].map(([id, s]) => [id, s.state]));
const OPTS = {
  rateDefaults: COIN_RATE_DEFAULTS,
  reasons: COIN_QUEST_REASONS.map((r) => ({ v: r.v, l: r.l, metrics: r.metrics, ch: !!r.ch, voice: !!r.voice })),
  metrics: QUEST_METRICS,
  scopes: QUEST_SCOPES,
  shopKinds: SHOP_KINDS,
  pouchKinds: POUCH_KINDS,
};

export async function GET(request) {
  try {
    const deny = await denyIfNotAdmin();
    if (deny) return relay(deny);
    const key = keyFrom(request);
    if (!key) return fail(400, "이벤트 키가 올바르지 않습니다.");
    await connectToDatabase();
    const cfg = (await loadCoinConfig(key, { fresh: true })) || normalizeCoinConfig(await seedFor(key), key);
    const [stats, states] = await Promise.all([coinAdminStats(key), eventItemStates(itemIdsOf(cfg))]);
    return NextResponse.json({ ok: true, cfg, stats, itemStates: statesOut(states), opts: OPTS });
  } catch (e) {
    console.error("이벤트 코인 설정 조회 오류:", e);
    return fail(500, "조회 중 오류가 발생했습니다.");
  }
}

export async function PUT(request) {
  try {
    const deny = await denyIfNotAdmin();
    if (deny) return relay(deny);
    const key = keyFrom(request);
    if (!key) return fail(400, "이벤트 키가 올바르지 않습니다.");
    await connectToDatabase();
    const b = await request.json().catch(() => ({}));
    // 아이템 이름 스냅샷 — 실사이트 이름, 없으면 초안 이름. 어디에도 없는 아이템은 돌려보낸다
    const ids = [...(Array.isArray(b?.shop) ? b.shop : []), ...(Array.isArray(b?.pouch?.prizes) ? b.pouch.prizes : [])]
      .filter((x) => x?.kind === "item" && x?.itemId)
      .map((x) => String(x.itemId));
    const states = await eventItemStates(ids);
    if ([...states.values()].some((s) => s.state === "missing")) return fail(400, "존재하지 않는 아이템은 넣을 수 없습니다.");
    const named = (x) => (x?.kind === "item" && states.has(String(x.itemId)) ? { ...x, itemName: states.get(String(x.itemId)).name } : x);
    if (Array.isArray(b?.shop)) b.shop = b.shop.map(named);
    if (Array.isArray(b?.pouch?.prizes)) b.pouch.prizes = b.pouch.prizes.map(named);
    if (b?.title !== undefined && !String(b.title || "").trim()) return fail(400, "제목을 입력해 주십시오.");
    const isNew = !(await loadCoinConfig(key, { fresh: true }));
    const r = await saveCoinConfig(key, isNew ? { ...(await seedFor(key)), ...b } : b);
    if (!r.ok) return fail(r.status || 400, r.error);
    const all = await eventItemStates(itemIdsOf(r.cfg));
    return NextResponse.json({ ok: true, cfg: r.cfg, itemStates: statesOut(all) });
  } catch (e) {
    console.error("이벤트 코인 설정 저장 오류:", e);
    return fail(500, "저장 중 오류가 발생했습니다.");
  }
}
