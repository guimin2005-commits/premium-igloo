export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import { parseTargetKeys, resolveTargets, resolveTargetsOrMembers, MAX_TARGETS } from "@/lib/adminTargets";
import EventCoinWallet from "@/models/EventCoinWallet";
import Purchase from "@/models/Purchase";
import UserCoupon from "@/models/UserCoupon";
import ShopItem from "@/models/ShopItem";
import { bundleGrantPlan } from "@/lib/bundleServer";

// 📌 지급 대상 미리 확인 — 관리 › 지급의 받는 사람 칸이 입력할 때마다 묻는다. 쓰기 없음.
//    { keys: string | string[] } → { found: [{ userId, name, username, xp, level, point }], missing: [key], ambiguous: [{ key, candidates }] }
//    📌 2026-11-15 xp · level · point — 지급 칸의 레벨 변화 미리보기 · 내역의 유저 한 줄(보유)
//    📌 2026-12-23 지급 칸 하나로 — 종류마다 더 보는 값(없으면 예전 응답 그대로):
//       members: true  쿠폰 — XP 기록이 없는 서버 멤버도 찾는다(쿠폰 지급과 같은 규칙)
//       coinKey        이벤트 코인 — found 마다 coin(지금 잔액)
//       couponId · itemId — found 마다 held(같은 쿠폰을 미사용으로 · 같은 아이템을 살아 있는 채로 이미 가졌다 = 지급이 건너뛰는 사람)
//       setId     세트(2026-12-25) — found 마다 own(이미 가져 빼고 주는 구성 수) · held(모두 가졌다 = 건너뛰는 사람)
//    판정은 여러 명 지급(app/api/xp/grant · app/api/admin/items/grant 의 targets)과 같은 lib/adminTargets.js
export async function POST(request) {
  try {
    const { deny } = await requireAdmin();
    if (deny) return deny;

    const b = await request.json().catch(() => ({}));
    const keys = parseTargetKeys(b?.keys);
    if (keys.length > MAX_TARGETS) {
      return NextResponse.json({ success: false, message: `한 번에 ${MAX_TARGETS}명까지 지정할 수 있습니다.` }, { status: 400 });
    }
    if (!keys.length) return NextResponse.json({ success: true, data: { found: [], missing: [], ambiguous: [] } });

    await connectToDatabase();
    const proj = { userId: 1, username: 1, displayName: 1, xp: 1, level: 1, point: 1 };
    const { found, missing, ambiguous } = await (b?.members === true ? resolveTargetsOrMembers : resolveTargets)(keys, proj);
    const ids = found.map((r) => r.userId);
    const text = (v) => (typeof v === "string" ? v.trim().slice(0, 60) : "");
    const coinKey = text(b?.coinKey);
    const couponId = text(b?.couponId);
    const itemId = text(b?.itemId);
    const setId = text(b?.setId);
    const set = /^[0-9a-f]{24}$/i.test(setId) && ids.length ? await ShopItem.findOne({ _id: setId, type: "bundle" }, { bundle: 1 }).lean() : null;
    const plan = set ? await bundleGrantPlan(set, ids) : null;
    const ownOf = (userId) => plan.statesOf(userId).filter((s) => s.state === "owned").length;
    const coins = coinKey && ids.length
      ? new Map((await EventCoinWallet.find({ eventKey: coinKey, userId: { $in: ids } }, { userId: 1, balance: 1 }).lean()).map((w) => [w.userId, w.balance || 0]))
      : null;
    const heldRows = !ids.length ? []
      : couponId ? await UserCoupon.find({ couponId, status: "unused", userId: { $in: ids } }, { userId: 1 }).lean()
      // 아이템 지급의 1인 1개 판정(app/api/admin/items/grant)과 같은 조건
      : itemId ? await Purchase.find({
          userId: { $in: ids }, itemRef: itemId, status: { $in: ["pending", "completed"] }, consumedAt: null,
          $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
        }, { userId: 1 }).lean()
      : [];
    const held = couponId || itemId ? new Set(heldRows.map((h) => h.userId)) : null;
    return NextResponse.json({
      success: true,
      data: {
        found: found.map((r) => ({ userId: r.userId, name: r.displayName || r.username || r.userId, username: r.username || "", xp: r.xp || 0, level: r.level || 0, point: r.point || 0, ...(coins ? { coin: coins.get(r.userId) || 0 } : {}), ...(held ? { held: held.has(r.userId) } : {}), ...(plan?.ok ? { own: ownOf(r.userId), held: ownOf(r.userId) === plan.comps.length } : {}) })),
        missing,
        ambiguous,
      },
    });
  } catch (e) {
    console.error("지급 대상 확인 오류:", e);
    return NextResponse.json({ success: false, message: "처리 중 오류가 발생했습니다." }, { status: 500 });
  }
}
