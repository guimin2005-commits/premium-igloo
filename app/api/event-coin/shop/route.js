export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { buyCoinShop, getCoinState } from "@/lib/eventCoin";
import { coinGate, fail } from "../_shared";

// ── [교환] 코인 상점 — body { sid } → { ok, label, state } ──
//    한도 · 재고 · 잔액은 서버가 확인한다(lib/eventCoin.js buyCoinShop). 지급이 실패하면 코인 · 재고 · 한도 자리를 되돌린다
export async function POST(request) {
  try {
    const g = await coinGate();
    if (g.deny) return g.deny;
    const body = await request.json().catch(() => ({}));
    const sid = String(body?.sid || "").trim();
    if (!sid) return fail(400, "교환할 상품을 지정해 주세요.");
    const r = await buyCoinShop(g.cfg, { userId: g.userId, userName: g.userName, sid });
    if (!r.ok) return fail(r.status || 400, r.error);
    const state = await getCoinState(g.userId, { userName: g.userName, isAdmin: g.isAdmin });
    return NextResponse.json({ ok: true, label: r.label, state: { ok: true, ...state } });
  } catch (e) {
    console.error("코인 상점 교환 오류:", e);
    return fail(500, "처리 중 오류가 발생했습니다.");
  }
}
