export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { claimCoinQuest, getCoinState } from "@/lib/eventCoin";
import { coinGate, fail } from "../_shared";

// ── [받기] 이벤트 퀘스트 — body { qid } → { ok, coin, xp, name, state } ──
//    달성 여부는 서버가 다시 센다. 두 번 받기는 EventCoinClaim 유니크가 막는다
export async function POST(request) {
  try {
    const g = await coinGate();
    if (g.deny) return g.deny;
    const body = await request.json().catch(() => ({}));
    const qid = String(body?.qid || "").trim();
    if (!qid) return fail(400, "받을 퀘스트를 지정해 주세요.");
    const r = await claimCoinQuest(g.cfg, { userId: g.userId, userName: g.userName, qid });
    if (!r.ok) return fail(r.status || 400, r.error);
    const state = await getCoinState(g.userId, { userName: g.userName, isAdmin: g.isAdmin });
    return NextResponse.json({ ok: true, coin: r.coin, xp: r.xp, name: r.name, state: { ok: true, ...state } });
  } catch (e) {
    console.error("이벤트 퀘스트 받기 오류:", e);
    return fail(500, "처리 중 오류가 발생했습니다.");
  }
}
