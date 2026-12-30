export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions, isVerifiedNow } from "@/lib/authOptions";
import { getShopAccess } from "@/lib/shopAccess";
import ShopItem from "@/models/ShopItem";
import Purchase from "@/models/Purchase";
import UserXp from "@/models/UserXp";
import Coupon from "@/models/Coupon";
import UserCoupon from "@/models/UserCoupon";
import ShopLock from "@/models/ShopLock";
import BotSetting from "@/models/BotSetting";
import { salePrice, couponError, couponClaimFilter, couponReleaseUpdate, isTimed, durationPrice, isDual, payView, perkPrice } from "@/lib/shopPricing";
import { getLevelByXp } from "@/lib/leveling";
import { planPayment, splitByPrice } from "@/lib/shopPay";
import { denyIfMaintenance } from "@/lib/apiAuth";
import { isAdminViewer } from "@/lib/adminViewServer";
import { getPerks } from "@/lib/itemPerks";
import { cashbackOf, cashbackRuleOf, cashbackBaseOf } from "@/lib/itemEffects";
import { activeXpStopUntil } from "@/lib/xpStop";
import { logWallet } from "@/lib/wallet";
import { liveHoldings, planPurchase, timingOf } from "../_lib/renewal";
import { isUnitSale, maxPerOrderOf } from "@/lib/unitSale";
import mongoose from "mongoose";
import { isDraftMode, draftBlockedProducts } from "@/lib/catalogDraft";
import { saleEnded, saleNotStarted, SALE_ENDED_MSG } from "@/lib/saleWindow";
import { buyCoinsArctic, isCoinProductId } from "@/lib/eventCoin";

// 결제 화면이 만든 주문 id — crypto.randomUUID() 또는 그 대체값(영문 · 숫자 · - _ 8~64자)
const ORDER_ID_RE = /^[\w-]{8,64}$/;

// 📌 금액 나누기(쿠폰 몫 · 빙옥 전용 줄 · 일반 줄의 XP/빙옥 · 줄별 기록)는 lib/shopPay.js planPayment 한 곳에서 정한다 —
//    결제 화면(app/arctic/checkout)이 같은 함수로 미리 보여 준다.
//    환불은 줄 단위라 줄마다 제 가격에 가까운 몫을 들고 있어야 하고, 합은 반드시 실제로 뺀 값이어야 한다(splitByPrice — 최대 나머지).

// ── [결제] 장바구니 일괄 구매 ──
//    items: [{ itemId, qty }] · pointUse: 쓸 빙옥 개수(나머지는 XP) · 재고 선점 → 총액 차감 → 실패 시 전부 원복
export async function POST(request) {
  let lock = null;
  try {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ success: false, message: "로그인이 필요합니다." }, { status: 401 });
    }
    // 📌 서버 인증(디스코드 인증 역할 — lib/authOptions isVerified) 회원만 결제한다(약관 'ARCTIC 서버 인증 회원만'). 관리자는 통과(「유저 화면으로 보기」 중이면 유저처럼 — lib/adminViewServer).
    //    화면은 인증 전 유저를 /verify 로 보내지만(app/ClientLayout) API 를 직접 부르면 그대로 사졌다 — 바로 구매와 같은 검사
    //    쿠키 값은 묵을 수 있어 디스코드에 직접 묻는다(lib/authOptions isVerifiedNow — 확인 못 하면 쿠키 값)
    if (!(await isVerifiedNow(session)) && !(await isAdminViewer(session))) {
      return NextResponse.json({ success: false, message: "서버 인증 후 이용할 수 있습니다." }, { status: 403 });
    }
    // 📌 점검 중에는 결제를 서버에서 막는다 (관리자는 통과)
    const maintenance = await denyIfMaintenance(session);
    if (maintenance) return maintenance;

    await connectToDatabase();
    const { canView } = await getShopAccess();
    if (!canView) {
      return NextResponse.json({ success: false, message: "아직 공개되지 않은 상점입니다." }, { status: 403 });
    }

    const body = await request.json();
    const { items, contact, couponCode } = body;

    // 📌 같은 결제가 두 번 들어오지 않게 — 결제 화면이 연 순간 정한 orderId 를 보낸다(다시 시도해도 같은 값).
    //    1개 단위 상품은 1인 1개 차단이 없어서, 응답을 못 받고 다시 누르면 실제로 두 번 빠진다. 이미 있으면
    //    돈을 빼지 않고 성공으로 답한다(화면은 장바구니를 비운다). 상품 확인보다 먼저 본다 — 그 사이 상품이 내려가도 첫 결제는 성공으로.
    //    동시에 온 두 요청은 아래 자물쇠 안에서 한 번 더 본다. 옛 화면처럼 안 보내면 서버가 새로 정한다(중복 확인 없음)
    const orderId = typeof body?.orderId === "string" && ORDER_ID_RE.test(body.orderId) ? body.orderId : new mongoose.Types.ObjectId().toString();
    const duplicate = async () => {
      if (!(await Purchase.exists({ userId, orderId }))) return null;
      const w = await UserXp.findOne({ userId }, { xp: 1, point: 1 }).lean();
      const remain = { xp: w?.xp ?? 0, point: w?.point ?? 0 };
      return NextResponse.json({
        success: true,
        duplicate: true,
        message: "이미 처리된 결제입니다.",
        data: { orderId, remain, remainXp: remain.xp, remainPoint: remain.point },
      });
    };
    const dupEarly = await duplicate();
    if (dupEarly) return dupEarly;
    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ success: false, message: "장바구니가 비어 있습니다." }, { status: 400 });
    }

    const coinRow = items.find((r) => isCoinProductId(r?.itemId));
    if (coinRow && items.some((r) => String(r?.itemId) !== String(coinRow.itemId))) {
      return NextResponse.json({ success: false, message: "코인은 다른 상품과 따로 결제해 주세요." }, { status: 400 });
    }
    if (coinRow && String(couponCode || "").trim()) {
      return NextResponse.json({ success: false, message: "코인 결제에는 쿠폰을 쓸 수 없습니다." }, { status: 400 });
    }
    // 📌 2026-12-20 이벤트 코인(lib/eventCoin buyCoinsArctic) — ShopItem 없는 가상 상품. 다른 상품 · 쿠폰과 섞지 않고 따로 결제, 구매 기록(Purchase) 없이 코인 지갑에 넣는다
    if (coinRow) {
      const r = await buyCoinsArctic({ userId, userName: session.user.name || "", productId: coinRow.itemId, qty: items.reduce((t, r) => t + Math.max(1, Math.floor(Number(r.qty) || 1)), 0), pointUse: body?.payMethod === "point" ? "max" : body?.pointUse, expectedPrice: body?.expectedSubtotal ?? null, orderId: orderId, isAdmin: (await getShopAccess()).isAdmin });
      if (!r.ok) return NextResponse.json({ success: false, ...(r.code ? { code: r.code } : {}), message: r.error }, { status: r.status || 400 });
      return NextResponse.json({ success: true, ...(r.duplicate ? { duplicate: true } : {}), message: r.duplicate ? "이미 처리된 결제입니다." : `${r.coinName} ${r.qty}개를 샀습니다.`, data: { orderId: orderId || "", coin: { qty: r.qty, balance: r.balance ?? null }, remain: r.remain, remainXp: r.remain.xp, remainPoint: r.remain.point } });
    }

    // 요청한 상품을 한 번에 조회하고 수량을 정규화 (기간제는 고른 기간까지 함께 본다)
    const wanted = new Map();
    const pickedDays = new Map();
    for (const row of items) {
      const qty = Math.max(1, Math.min(99, Math.floor(Number(row.qty) || 1)));
      const id = String(row.itemId);
      wanted.set(id, (wanted.get(id) || 0) + qty);
      if (row.days != null) pickedDays.set(id, Math.floor(Number(row.days) || 0));
    }
    // 📌 상품 초안(lib/catalogDraft.js) — 초안 모드(localhost)에서 담긴 상품 · 연결 아이템에 초안이 하나라도 있으면 결제하지 않는다.
    //    결제는 실사이트 값으로 하므로 초안 값이 구매 · 지갑 · 봇 지급으로 새지 않게. 실사이트 모드는 읽기 없이 지나간다
    if (isDraftMode() && (await draftBlockedProducts([...wanted.keys()]))) {
      return NextResponse.json({ success: false, code: "DRAFT", message: "실사이트 반영 전인 상품입니다." }, { status: 409 });
    }
    const found = await ShopItem.find({ _id: { $in: [...wanted.keys()] }, active: true });
    // 📌 값이 둘인 상품(lib/shopPricing isDual) — 결제 화면이 고른 쪽(payBy "xp" · "point") 하나로만 전부 낸다(그런 상품 모두 같은 쪽).
    //    고른 값 없이 빙옥을 섞어 보낸 요청(값이 하나일 때 연 화면)은 다시 보게 한다
    if (body?.payBy == null && Number(body?.pointUse) > 0 && found.some((d) => isDual(d))) {
      return NextResponse.json({ success: false, code: "PRICE_CHANGED", message: "결제 수단이 바뀐 상품이 있습니다. 다시 확인하고 결제해 주세요." }, { status: 409 });
    }
    const docs = found.map((d) => payView(d, body?.payBy ?? body?.payMethod));
    // 📌 세트 상품(lib/bundle.js)은 바로 구매만 — 구성마다 가진 것 · 깎은 값을 따로 정해야 해서 장바구니 결제에는 넣지 않는다
    if (docs.some((d) => d.type === "bundle")) {
      return NextResponse.json({ success: false, message: "세트 상품은 상품 화면에서 바로 구매해 주세요." }, { status: 400 });
    }
    if (docs.length !== wanted.size) {
      return NextResponse.json({ success: false, message: "판매 중이 아닌 상품이 포함되어 있습니다." }, { status: 409 });
    }
    // 📌 판매 종료(lib/saleWindow) — 장바구니에 담아 둔 사이 끝난 상품이 있으면 결제하지 않는다
    if (docs.some((d) => saleEnded(d))) {
      return NextResponse.json({ success: false, code: "SALE_ENDED", message: `판매가 끝난 상품이 포함되어 있습니다: ${docs.filter((d) => saleEnded(d)).map((d) => d.name).join(", ")}` }, { status: 409 });
    }
    if (docs.some((d) => saleNotStarted(d))) {
      return NextResponse.json({ success: false, code: "SALE_SOON", message: `아직 판매 전인 상품이 포함되어 있습니다: ${docs.filter((d) => saleNotStarted(d)).map((d) => d.name).join(", ")}` }, { status: 409 });
    }

    // 📌 기간제 상품은 파는 기간 중 하나를 반드시 골라야 한다
    const daysOf = new Map();
    for (const d of docs) {
      const id = String(d._id);
      if (!isTimed(d)) { daysOf.set(id, 0); continue; }
      // 무제한은 days 0 — !days 로 걸면 그 한 줄이 주문 전체를 막는다. 가격표 존재 여부로만 판정한다
      const days = Math.floor(Number(pickedDays.get(id)) || 0);
      if (durationPrice(d, days) == null) {
        return NextResponse.json({ success: false, message: `"${d.name}"의 이용 기간을 골라주세요.` }, { status: 400 });
      }
      daysOf.set(id, days);
    }

    const needsContact = docs.some((d) => d.type === "physical");
    if (needsContact && !contact?.trim()) {
      return NextResponse.json({ success: false, message: "수령 정보를 입력해주세요." }, { status: 400 });
    }

    // 📌 수량 — 1개 단위 상품(lib/unitSale.js)은 1회 최대(maxPerOrder)까지, 나머지는 1인 1개(무제한 기보유 차단은 아래 planPurchase —
    //    기간제 보유는 연장 · 업그레이드로 받는다). 관리자가 1회 최대를 줄였으면 여기서 막고 화면이 이 문구를 그대로 보여 준다
    for (const d of docs) {
      const max = maxPerOrderOf(d);
      if (wanted.get(String(d._id)) > max) {
        return NextResponse.json({
          success: false,
          message: isUnitSale(d) ? `"${d.name}"은(는) 한 번에 ${max}개까지 살 수 있습니다.` : `"${d.name}"은(는) 1인 1개만 구매할 수 있습니다.`,
        }, { status: 400 });
      }
    }
    // 같은 아이템을 가리키는 상품 둘(예: 7일 · 30일 상품)을 함께 사면 값만 두 번 빠진다 — 효과 · 인벤토리는 하나로 합쳐진다
    const seenRef = new Set();
    for (const d of docs) {
      if (!d.itemId) continue;
      if (seenRef.has(d.itemId)) {
        return NextResponse.json({ success: false, message: `"${d.name}"과(와) 같은 아이템이 이미 담겨 있습니다.` }, { status: 400 });
      }
      seenRef.add(d.itemId);
    }

    // 📌 유저 자물쇠 — 기보유 확인부터 구매 기록까지 이 유저의 다른 결제(바로 구매 포함)가 끼어들지 못하게 한다.
    //    없으면 동시에 보낸 두 요청이 둘 다 기보유 확인을 통과해 같은 상품이 두 번 결제된다. 아래 finally 에서 푼다
    lock = await ShopLock.acquire(userId);
    if (!lock) {
      return NextResponse.json({ success: false, message: "처리 중인 결제가 있습니다. 잠시 후 다시 시도해 주세요." }, { status: 409 });
    }

    // 📌 자물쇠 안에서 한 번 더 — 동시에 보낸 같은 결제의 둘째 요청은 여기서 성공으로 돌려보낸다
    const dupLocked = await duplicate();
    if (dupLocked) return dupLocked;

    // 📌 기보유 판정 — 살아 있는 보유(같은 상품 · 같은 아이템)만 본다. 무제한 보유는 막고,
    //    기간제만 가졌으면 기간제는 연장(가장 늦은 만료 뒤에 이어 붙임) · 무제한은 업그레이드로 받는다 (_lib/renewal.js — 바로 구매와 같은 규칙)
    const holdings = await liveHoldings(userId, docs);
    const plans = new Map();
    for (const d of docs) {
      const plan = planPurchase(d, daysOf.get(String(d._id)) || 0, holdings);
      if (plan.block) {
        return NextResponse.json({ success: false, message: `이미 구매한 상품이 있습니다: ${plan.block.itemName || d.name}` }, { status: 409 });
      }
      plans.set(String(d._id), plan);
    }

    // 📌 캐시백 % (아이템 효과 shopCashback — 상한 적용) — 이번 결제 전에 가진 것으로 정한다(방금 사는 캐시백 아이템이 제 결제에 붙지 않게).
    //    재고 · 쿠폰을 잡기 전에 읽는다. 읽지 못하면 캐시백 없이 결제한다(결제를 막지 않는다)
    //    📌 상한 · 빙옥 몫 포함 여부는 관리자 설정(상점 관리 › 설정 — lib/itemEffects cashbackRuleOf). 설정을 못 읽으면 기본값(30% · XP 몫만)
    //    📌 XP 획득 중단(관리자 — lib/xpStop.js) 중이면 캐시백 없음 — 캐시백도 아이템 효과로 받는 XP 다. 결제 자체는 막지 않는다. 확인하지 못하면 캐시백 없이
    //    📌 2026-12-30 ARCTIC 할인 %(shopDiscount — lib/shopPricing perkPrice)도 여기서 같이 — 읽지 못하면 할인 없이
    const [perks, cashRule, xpStopped] = await Promise.all([
      getPerks(userId).catch((e) => { console.error("상시 효과 조회 실패:", e); return {}; }),
      BotSetting.findOne({ key: "main" }, { shopCashbackCap: 1, cashbackOnPoint: 1 }).lean()
        .then(cashbackRuleOf)
        .catch((e) => { console.error("캐시백 설정 조회 실패:", e); return cashbackRuleOf(null); }),
      activeXpStopUntil(userId)
        .then((until) => !!until)
        .catch((e) => { console.error("XP 획득 중단 조회 실패:", e); return true; }),
    ]);
    const cashPct = xpStopped ? 0 : Math.min(perks.shopCashback || 0, cashRule.cap);
    const shopPct = perks.shopDiscount || 0;

    // 📌 단가는 여기서 한 번만 — 할인 종료 시각이 요청 도중에 지나도 청구액과 기록(Purchase.price)이 같은 값이 되게
    //    판매가에서 내 ARCTIC 할인까지 뺀 값 — 쿠폰은 그다음(subtotal 로 잰다)
    const saleUnit = new Map(docs.map((d) => [String(d._id), salePrice(d, daysOf.get(String(d._id)))]));
    const unitPrice = new Map(docs.map((d) => [String(d._id), perkPrice(d, saleUnit.get(String(d._id)), shopPct)]));
    const sumOf = (unit) => docs.reduce((sum, d) => sum + unit.get(String(d._id)) * wanted.get(String(d._id)), 0);
    const subtotal = sumOf(unitPrice);

    // 📌 화면에서 본 상품 합계(쿠폰 전)와 다르면(보는 사이 할인이 끝났거나 가격이 바뀜) 결제하지 않는다 — 모르는 사이 더 빠져나가지 않게
    //    쿠폰 할인액은 화면이 적용 시점에 받아 둔 값이라 여기서 비교하지 않는다(서버가 다시 계산한다)
    //    ARCTIC 할인을 모르는 옛 화면(할인 전 합계)도 받는다 — 본 값보다 덜 빠질 뿐이다
    if (body?.expectedSubtotal != null && Number(body.expectedSubtotal) !== subtotal && Number(body.expectedSubtotal) !== sumOf(saleUnit)) {
      return NextResponse.json({ success: false, code: "PRICE_CHANGED", message: "가격이 바뀌었습니다. 바뀐 금액을 확인하고 다시 결제해 주세요." }, { status: 409 });
    }
    // 📌 빙옥 전용 여부도 화면과 맞춘다 — 값이 같아도 보는 사이 빙옥 전용으로 바뀌면(또는 풀리면) 빠지는 화폐가 달라진다
    if (Array.isArray(body?.pointOnlyIds)) {
      const seen = new Set(body.pointOnlyIds.map(String));
      if (docs.some((d) => !!d.pointOnly !== seen.has(String(d._id)))) {
        return NextResponse.json({ success: false, code: "PRICE_CHANGED", message: "결제 수단이 바뀐 상품이 있습니다. 다시 확인하고 결제해 주세요." }, { status: 409 });
      }
    }

    // 쿠폰 검증 (사용권은 재고를 잡은 뒤 선점한다)
    let coupon = null;
    if (couponCode?.trim()) {
      coupon = await Coupon.findOne({ code: couponCode.trim().toUpperCase() });
      const err = couponError(coupon, subtotal, userId);
      if (err) return NextResponse.json({ success: false, message: err }, { status: 400 });
    }

    // 2) 결제 계획 — 빙옥 전용 줄은 빙옥으로만, 나머지 줄은 빙옥을 원하는 만큼(pointUse 개) 쓰고 나머지를 XP 로 낸다 (lib/shopPay.js planPayment)
    //    📌 관리자도 일반 유저와 똑같이 차감한다 — 테스트로 쓴 건 관리자 초기화로 되돌린다
    //    XP 는 화폐이므로 쓰면 레벨도 함께 내려간다. 빙옥은 레벨과 무관하다.
    //    가격은 XP 하나만 둔다. 쿠폰은 planPayment 가 범위(couponScope)대로 잰다 — XP · 빙옥이면 주문 전체 판매가 비율로 줄마다,
    //    XP 전용이면 XP 로 내는 금액에서만, 빙옥 전용이면 빙옥으로 내는 금액에서만.
    //    빙옥 전용 줄: XP 로는 절대 내지 않는다. 일반 줄: 합계에서 빙옥 몫(1 빙옥 = 10,000 XP)을 한 번만 뺀다. 상한은 xpToPoint(일반 줄 합계)(올림).
    //    옛 요청의 payMethod "point" 는 일반 줄을 전부 빙옥으로 친다.
    //    수량만큼 한 건씩 풀어 둔다 — 아래 구매 기록(rows)과 같은 순서. 재고 · 쿠폰을 잡기 전에 세워 둔다(범위 쿠폰이 이 주문에 안 맞으면 잡지 않고 거절)
    const units = [];
    for (const d of docs) {
      for (let i = 0; i < wanted.get(String(d._id)); i++) units.push({ d, price: unitPrice.get(String(d._id)), pointOnly: !!d.pointOnly, xpOnly: !!d.xpOnly });
    }
    const pay = planPayment({ lines: units, coupon, pointUse: body?.payMethod === "point" ? "max" : body?.pointUse });
    // 📌 빙옥 전용 쿠폰의 할인이 1 빙옥이 안 되는데 올려 줄 수도 없는 경우(lib/shopPay couponReachesPoint) — 그 이유로 거절
    if (coupon && pay.couponReject) {
      return NextResponse.json({ success: false, message: pay.couponReject }, { status: 400 });
    }
    if (coupon && pay.couponScope !== "both" && pay.discount <= 0) {
      return NextResponse.json({ success: false, message: pay.couponScope === "xp" ? "XP로 결제할 때 쓸 수 있는 쿠폰입니다." : "빙옥으로 결제할 때 쓸 수 있는 쿠폰입니다." }, { status: 400 });
    }
    const discount = pay.discount;
    const total = pay.total;

    // 1) 재고 선점 — 실패하면 이미 잡은 것까지 되돌린다
    const claimed = [];
    for (const d of docs) {
      const qty = wanted.get(String(d._id));
      const ok = d.stock < 0
        ? await ShopItem.updateOne({ _id: d._id }, { $inc: { soldCount: qty } })
        : await ShopItem.updateOne({ _id: d._id, stock: { $gte: qty } }, { $inc: { stock: -qty, soldCount: qty } });

      if (!ok.modifiedCount) {
        for (const c of claimed) {
          await ShopItem.updateOne({ _id: c.id }, c.limited ? { $inc: { stock: c.qty, soldCount: -c.qty } } : { $inc: { soldCount: -c.qty } });
        }
        return NextResponse.json({ success: false, message: `"${d.name}" 재고가 부족합니다.` }, { status: 409 });
      }
      claimed.push({ id: d._id, qty, limited: d.stock >= 0 });
    }

    // 선점한 재고를 되돌린다 — 결제 실패 · 기록 실패 때 쓴다
    const releaseStock = async () => {
      for (const c of claimed) {
        await ShopItem.updateOne({ _id: c.id }, c.limited ? { $inc: { stock: c.qty, soldCount: -c.qty } } : { $inc: { soldCount: -c.qty } });
      }
    };

    // 1-2) 쿠폰 사용권 선점 — 한도 검사와 사용 기록을 조건부 갱신 한 번으로 한다(동시 결제가 한도를 넘지 못하게).
    //      결제 · 기록이 실패하면 releaseCoupon 으로 되돌린다
    //      📌 2026-12-30 받은 사람만 쓰는 쿠폰(ownedOnly — 시즌 패스 할인권)은 쿠폰함의 한 장을 먼저 잡는다(한 장으로 두 번 결제하지 못하게)
    let heldTicket = null;
    if (coupon?.ownedOnly) {
      heldTicket = await UserCoupon.findOneAndUpdate({ userId, couponId: String(coupon._id), status: "unused" }, { $set: { status: "used", usedAt: new Date() } }, { sort: { issuedAt: 1 } }).lean();
      if (!heldTicket) {
        await releaseStock();
        return NextResponse.json({ success: false, message: "보유하지 않은 쿠폰입니다." }, { status: 409 });
      }
    }
    const releaseTicket = async () => {
      if (heldTicket) await UserCoupon.updateOne({ _id: heldTicket._id, status: "used" }, { $set: { status: "unused" }, $unset: { usedAt: 1 } });
    };
    if (coupon) {
      const took = await Coupon.updateOne(couponClaimFilter(coupon, userId), { $inc: { usedCount: 1 }, $push: { usedBy: userId } });
      if (!took.modifiedCount) {
        await releaseTicket();
        await releaseStock();
        return NextResponse.json({ success: false, message: "이미 사용했거나 한도가 찬 쿠폰입니다." }, { status: 409 });
      }
    }
    const releaseCoupon = async () => {
      if (coupon) await Coupon.updateOne({ _id: coupon._id }, couponReleaseUpdate(userId), { updatePipeline: true });
      await releaseTicket();
    };

    // 2-2) 결제 — 위에서 세운 계획(pay) 그대로
    const chargedXp = pay.chargedXp;
    const pointUse = pay.point; // 뺄 빙옥 전부 — 빙옥 전용 줄 몫 + 일반 줄에 고른 빙옥
    const payMethod = pay.payMethod;

    // 어느 쪽이 모자란지 — 빙옥을 먼저 본다(빙옥 전용 몫만으로도 모자라면 그것부터). 둘 다 충분하면 ""
    const shortOf = (w) =>
      (w?.point ?? 0) < pointUse ? "보유 빙옥이 부족합니다." : (w?.xp ?? 0) < chargedXp ? "보유 XP가 부족합니다." : "";
    const wallet = await UserXp.findOne({ userId }, { xp: 1, point: 1 }).lean();
    const short = shortOf(wallet);
    if (short) {
      await releaseCoupon();
      await releaseStock();
      return NextResponse.json({ success: false, message: short }, { status: 400 });
    }

    // 📌 XP 는 상점 화폐이면서 시즌 패스 진행도(xp - passBaseXp)의 원천이기도 하다.
    //    그냥 깎으면 물건을 살 때마다 이미 도달한 패스 티어가 미도달로 되돌아가고,
    //    "미도달인데 수령완료" 인 모순 상태가 된다. 기준선을 같은 폭으로 함께 내려
    //    "이번 시즌에 번 XP" 가 보존되게 한다. 빙옥은 진행도와 무관하므로 건드리지 않는다.
    // 📌 XP · 빙옥은 문서 하나에 대한 조건부 갱신 한 번으로 함께 뺀다 — 둘 중 하나라도 모자라면 아무것도 빠지지 않는다.
    //    0 인 쪽은 조건에서 뺀다: point 필드가 없는 옛 문서는 { point: { $gte: 0 } } 에도 매치되지 않는다.
    const filter = { userId };
    const inc = {};
    if (chargedXp > 0) { filter.xp = { $gte: chargedXp }; inc.xp = -chargedXp; inc.passBaseXp = -chargedXp; }
    if (pointUse > 0) { filter.point = { $gte: pointUse }; inc.point = -pointUse; }
    //    청구액이 0 이면(100% 할인 · 쿠폰) 지갑을 건드리지 않는다 — XP 기록이 없는 신규 유저는 문서가 없어 matchedCount 가 0 이 된다
    if (Object.keys(inc).length) {
      const paid = await UserXp.updateOne(filter, { $inc: inc, $set: { updatedAt: new Date() } });
      if (!paid.matchedCount) {
        // 사전 확인과 갱신 사이에 잔액이 바뀐 경우 — 다시 읽어 모자란 쪽을 알린다
        const now = await UserXp.findOne({ userId }, { xp: 1, point: 1 }).lean();
        await releaseCoupon();
        await releaseStock();
        return NextResponse.json({ success: false, message: shortOf(now) || "보유 XP가 부족합니다." }, { status: 400 });
      }
    }
    // 뺀 만큼 그대로 되돌린다 — 기록을 못 남겼을 때만 쓴다
    const refundWallet = async () => {
      const back = Object.fromEntries(Object.entries(inc).map(([k, v]) => [k, -v]));
      if (Object.keys(back).length) await UserXp.updateOne({ userId }, { $inc: back });
    };

    // 3) 구매 기록 — 수량만큼 개별 건으로 남겨 봇·관리자가 건별로 처리
    //    📌 건마다 실제로 낸 값(paidXp/paidPoint — 낸 화폐 단위 그대로)을 적는다(planPayment 의 줄별 값).
    //       빙옥 전용 건은 paidXp 0 · paidPoint 제 빙옥, 일반 건은 뺀 XP · 빙옥을 판매가 비율로 나눈 몫 —
    //       건별 합계가 차감액과 정확히 같다. 환불(app/api/shop/orders)이 이 값을 그대로 돌려준다.
    //    _id 를 미리 정해 두어, 넣다 만 경우 그 건들만 골라 지울 수 있게 한다.
    //    📌 한 결제의 건은 orderId · createdAt 이 모두 같다 — 주문 내역 · 원장이 orderId + 상품으로 한 줄에 묶고,
    //       원장의 쪽 넘김(같은 시각은 한 쪽에)에서 한 주문이 두 쪽으로 갈라지지 않게
    //    📌 캐시백은 결제 전체 바탕으로 한 번 계산(버림)해 건마다 바탕 비율로 나눈다 — 여러 개를 살 때 건마다 버려 덜 돌려주지 않게.
    //       바탕 = 낸 XP(설정에서 켜면 + 낸 빙옥 × 10,000 — cashbackBaseOf). 건별 몫의 합이 전체와 같고, 환불은 그 건 몫만 회수한다(lib/orderRefund)
    //    📌 couponId — 이 주문에 쓴 쿠폰. 주문 전체를 취소 · 환불하면 그 쿠폰을 돌려준다(lib/orderRefund returnOrderCoupon). 건마다 같은 값
    const createdAt = new Date();
    const cashBases = pay.lines.map((l) => cashbackBaseOf(l.paidXp, l.paidPoint, cashRule.onPoint));
    const cashShares = splitByPrice(cashbackOf(cashBases.reduce((s, v) => s + v, 0), cashPct), cashBases);
    const rows = units.map(({ d }, i) => {
      const days = daysOf.get(String(d._id)) || 0;
      const timing = timingOf(plans.get(String(d._id)), days);
      const line = pay.lines[i];
      return {
        _id: new mongoose.Types.ObjectId(),
        orderId,
        createdAt,
        userId,
        userName: session.user.name || "",
        itemId: String(d._id),
        itemRef: d.itemId || "",
        itemName: d.name,
        itemType: d.type,
        roleId: d.roleId || "",
        price: unitPrice.get(String(d._id)),
        perkPct: shopPct,
        payMethod: line.payMethod,
        pointOnly: !!d.pointOnly,
        paidXp: line.paidXp,
        paidPoint: line.paidPoint,
        billed: true,
        // 이 건에 돌려줄 캐시백 — 결제 전체 캐시백의 이 건 몫(위 cashShares). 지급에 실패하면 아래에서 0 으로 되돌린다
        cashbackXp: cashShares[i] || 0,
        couponId: coupon ? String(coupon._id) : "",
        days,
        // 만료 시각은 결제 시점부터(임시) — 📌 2026-10-04 #127 디스코드 역할이 있는 기간제 새 구매는 봇이 역할을 준 시각부터 다시 센다
        //    (bot/src/features/grantQueue.js grantedEnd — 줄이지는 않는다). 연장이면 이어 붙인 건의 만료부터(renewOf · startsAt)
        expiresAt: timing.expiresAt,
        renewOf: timing.renewOf,
        startsAt: timing.startsAt,
        contact: d.type === "physical" ? contact.trim() : "",
        status: "pending",
      };
    });
    try {
      await Purchase.insertMany(rows);
    } catch (e) {
      // 📌 기록이 안 남으면 값만 빠지고 물건은 없는 상태가 된다 — 넣다 만 건을 지우고 지갑 · 재고를 되돌린다.
      //    지우기부터 실패하면 되돌리지 않는다(기록이 남았을 수 있어 공짜가 된다) — 바깥 catch 로 넘긴다
      await Purchase.deleteMany({ _id: { $in: rows.map((r) => r._id) } });
      await refundWallet();
      await releaseCoupon();
      await releaseStock();
      throw e;
    }

    // 쿠폰 사용권은 위에서 이미 잡았다 — 지갑에 있으면 그 건도 사용 처리
    if (coupon && !heldTicket) {
      await UserCoupon.updateOne(
        { userId, couponId: String(coupon._id), status: "unused" },
        { $set: { status: "used", usedAt: new Date() } }
      );
    }

    // 4) 캐시백 — 결제 · 기록이 확정된 뒤 실제로 낸 XP 의 % 를 XP 로 돌려준다(건별 cashbackXp 의 합).
    //    결제 때 기준선(passBaseXp)을 같은 폭으로 내렸으므로 돌려줄 때도 함께 올린다 — 쇼핑으로 시즌 패스 진행도가 늘지 않게.
    //    지급에 실패하면 건별 기록을 0 으로 되돌린다(환불 때 받지 않은 캐시백을 회수하지 않게). 결제 자체는 성공으로 둔다
    const cashbackXp = rows.reduce((s, r) => s + (r.cashbackXp || 0), 0);
    let cashbackGiven = 0;
    if (cashbackXp > 0) {
      try {
        const cb = await UserXp.updateOne({ userId }, { $inc: { xp: cashbackXp, passBaseXp: cashbackXp }, $set: { updatedAt: new Date() } });
        if (!cb.matchedCount) throw new Error("지갑 문서 없음");
        cashbackGiven = cashbackXp;
        await logWallet({
          userId,
          currency: "xp",
          amount: cashbackXp,
          kind: "cashback",
          // 같은 상품 여러 개는 "이름 ×N" — 상품이 여럿이면 "첫 상품 외 N건"(상품 수 기준)
          label: `캐시백 · ${docs.length > 1 ? `${rows[0].itemName} 외 ${docs.length - 1}건` : rows.length > 1 ? `${rows[0].itemName} ×${rows.length}` : rows[0].itemName}`,
          refId: String(rows[0]._id),
          meta: { pct: cashPct, purchaseIds: rows.filter((r) => r.cashbackXp > 0).map((r) => String(r._id)) },
        });
      } catch (e) {
        console.error("캐시백 지급 실패:", e);
        await Purchase.updateMany({ _id: { $in: rows.map((r) => r._id) } }, { $set: { cashbackXp: 0 } }).catch(() => {});
      }
    }

    // 차감된 XP에 맞춰 레벨을 다시 계산 (레벨이 내려갈 수 있다).
    //    빙옥만 냈으면 레벨에 영향이 없으므로 재계산도 역할 동기화도 하지 않는다 — 빙옥 몫 캐시백(XP)을 받았으면 XP 가 늘었으니 다시 계산한다
    const balDoc = await UserXp.findOne({ userId }, { xp: 1, point: 1 }).lean();
    if (chargedXp > 0 || cashbackGiven > 0) {
      // 레벨이 내려갔을 수 있으니 봇이 보상 역할을 다시 맞추도록 표시한다
      await UserXp.updateOne({ userId }, { $set: { level: getLevelByXp(balDoc?.xp ?? 0), needsRoleSync: true } });
    }
    const remain = { xp: balDoc?.xp ?? 0, point: balDoc?.point ?? 0 };
    // 기프트카드만 운영진이 발송한다 — 나머지 유형(역할 · 권한 · 아이템)은 봇이 자동 지급한다
    const hasGift = docs.some((d) => d.type === "physical");
    const hasAuto = docs.some((d) => d.type !== "physical");
    // 전부 연장이면 지급 안내 대신 연장 안내
    const renewed = rows.filter((r) => r.renewOf);
    const allRenew = !hasGift && renewed.length === rows.length;

    const doneMsg = hasGift && hasAuto
      ? "결제가 완료되었습니다. 기프트카드는 운영진 확인 후 발송해 드리고, 나머지 상품은 잠시 후 자동으로 지급됩니다."
      : hasGift
        ? "결제가 완료되었습니다. 운영진 확인 후 발송해 드립니다."
        : allRenew
          ? "결제가 완료되었습니다. 이용 기간이 연장되었습니다."
          : "결제가 완료되었습니다. 잠시 후 자동으로 지급됩니다.";

    return NextResponse.json({
      success: true,
      message: cashbackGiven > 0 ? `${doneMsg} (캐시백 +${cashbackGiven.toLocaleString("ko-KR")} XP)` : doneMsg,
      // subtotal · discount · total 은 XP 기준. usedPoint 는 뺀 빙옥 전부(빙옥 전용 몫 pointOnlyPoint 포함), chargedXp 는 뺀 XP.
      // charged 는 옛 필드 — 한쪽으로만 냈을 때의 그 화폐 값. 섞어 냈으면 XP 몫이다(usedPoint · chargedXp 를 본다)
      data: {
        orderId, count: rows.length, subtotal, discount, total, payMethod,
        charged: payMethod === "point" ? pointUse : chargedXp,
        usedPoint: pointUse, chargedXp, pointOnlyPoint: pay.pointOnlyPoint,
        // 돌려받은 캐시백 XP(remain 에 이미 들어 있다) · 그때의 캐시백 %
        cashbackXp: cashbackGiven, cashbackPct: cashPct,
        remain, remainXp: remain.xp, remainPoint: remain.point,
        // 연장된 건 — 상품 id · 새 만료 시각
        renewed: renewed.map((r) => ({ itemId: r.itemId, expiresAt: r.expiresAt })),
      },
    });
  } catch (e) {
    console.error("결제 처리 오류:", e);
    return NextResponse.json({ success: false, message: "결제 처리 중 오류가 발생했습니다." }, { status: 500 });
  } finally {
    if (lock) await ShopLock.release(lock);
  }
}
