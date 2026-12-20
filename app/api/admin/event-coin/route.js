export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { denyIfNotAdmin } from "@/lib/apiAuth";
import { SESSION_KEY_RE } from "@/lib/levelSessions";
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
  addCoins,
  ensureCoinIndexes,
} from "@/lib/eventCoin";
import { QUEST_METRICS } from "@/lib/questKinds";
import UserXp from "@/models/UserXp";

// 📌 이벤트 코인 설정(관리자) — ?key=<세션 키>(기본 holy-night). 관리자 판정은 서버(denyIfNotAdmin)
//    GET → { ok, cfg, stats, itemStates, opts } · PUT body { enabled?, title?, coinName?, startsAt?, endsAt?, spendUntil?, rates?, quests?, shop?, pouch? } → { ok, cfg, itemStates }
//    POST body { action: "grant", user, amount, note } → 관리자 코인 지급(받는 사람은 계정 이름 · 디스코드 ID)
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
    const cfg = (await loadCoinConfig(key, { fresh: true })) || normalizeCoinConfig({ key }, key);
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
    const r = await saveCoinConfig(key, b);
    if (!r.ok) return fail(r.status || 400, r.error);
    const all = await eventItemStates(itemIdsOf(r.cfg));
    return NextResponse.json({ ok: true, cfg: r.cfg, itemStates: statesOut(all) });
  } catch (e) {
    console.error("이벤트 코인 설정 저장 오류:", e);
    return fail(500, "저장 중 오류가 발생했습니다.");
  }
}

export async function POST(request) {
  try {
    const deny = await denyIfNotAdmin();
    if (deny) return relay(deny);
    const key = keyFrom(request);
    if (!key) return fail(400, "이벤트 키가 올바르지 않습니다.");
    await connectToDatabase();
    const b = await request.json().catch(() => ({}));
    if (b?.action !== "grant") return fail(400, "요청이 올바르지 않습니다.");
    const who = String(b?.user || "").trim();
    const amount = Math.floor(Number(b?.amount));
    if (!who) return fail(400, "받는 사람을 입력해 주십시오.");
    if (!(amount > 0 && amount <= 100_000)) return fail(400, "코인 수를 1 ~ 100,000 사이로 입력해 주십시오.");
    const u = await UserXp.findOne(/^\d{15,22}$/.test(who) ? { userId: who } : { $or: [{ username: who }, { displayName: who }] }, { userId: 1, username: 1, displayName: 1 }).lean();
    if (!u?.userId) return fail(404, "회원을 찾을 수 없습니다.");
    await ensureCoinIndexes();
    const note = String(b?.note || "").trim().slice(0, 60) || "운영진 지급";
    const w = await addCoins(key, u.userId, amount, { kind: "admin", label: note, userName: u.username || "" });
    return NextResponse.json({ ok: true, user: u.displayName || u.username || u.userId, balance: w?.balance ?? null, stats: await coinAdminStats(key) });
  } catch (e) {
    console.error("이벤트 코인 지급 오류:", e);
    return fail(500, "처리 중 오류가 발생했습니다.");
  }
}
