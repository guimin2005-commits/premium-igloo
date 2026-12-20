export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { drawCoinPouch, getCoinState } from "@/lib/eventCoin";
import { coinGate, fail } from "../_shared";

// ── [뽑기] 산타 주머니 — body { count: 1 | 10 } → { ok, results[], refund, state } ──
//    고르기 · 재고 · 지급은 서버(lib/eventCoin.js drawCoinPouch). 상품이 바닥나거나 지급이 실패한 몫은 코인으로 되돌린다(refund)
export async function POST(request) {
  try {
    const g = await coinGate();
    if (g.deny) return g.deny;
    const body = await request.json().catch(() => ({}));
    const r = await drawCoinPouch(g.cfg, { userId: g.userId, userName: g.userName, count: Number(body?.count) || 1 });
    if (!r.ok) return fail(r.status || 400, r.error);
    const state = await getCoinState(g.userId, { userName: g.userName, isAdmin: g.isAdmin });
    return NextResponse.json({ ok: true, results: r.results, refund: r.refund, state: { ok: true, ...state } });
  } catch (e) {
    console.error("산타 주머니 오류:", e);
    return fail(500, "처리 중 오류가 발생했습니다.");
  }
}
