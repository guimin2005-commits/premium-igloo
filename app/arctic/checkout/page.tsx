"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BackLink from "../../components/BackLink";
import { salePrice, basePrice, durationLabel, isPointOnly, isDual, payView, shownPrice, priceUnit, couponScopeTail, perkPrice } from "@/lib/shopPricing";
import { POINT_RATE } from "@/lib/pointRate";
import { planPayment } from "@/lib/shopPay";
import { getLevelByXp } from "@/lib/leveling";
import ArcticFooter from "../ArcticFooter";
import CardArt from "../CardArt";
import { renewBaseOf, expiryLabel, bundleViewOf } from "../owned";
import { isBundle } from "@/lib/bundle";
import { categoryLabelOf, itemShortName } from "../ProductCard";
import { isUnitSale, qtyCapOf } from "@/lib/unitSale";
import { CART_KEY, CHECKOUT_KEY, readShopList, readShopRaw, writeShopList, removeShopKey, useShopUid, readCheckoutFrom, type CheckoutFrom } from "../shopStore";
import { useGuestShopLogin } from "../useGuestShopLogin";
import CheckoutSkeleton from "../skeletons/Checkout";
import EmptyShelf from "../EmptyShelf";
import { toast } from "../../components/Toast";
import { InventoryPopup } from "../../components/InventoryGate";
import { BuyFxStyle, Roll, Dots, PayTip, FailBanner, DoneModal, sfxPaid, sfxFail, sfxLocked, replay, type DoneSnap } from "./BuyFx";

const ORDER_KEY = "iglooShopOrderId";
const ORDER_TTL = 60 * 60 * 1000;

// 📌 결제 — 장바구니에서 고른 상품을 확인하고 약관 동의 후 결제
export default function CheckoutPage() {
  const { status } = useSession();
  const router = useRouter();

  const [cart, setCart] = useState<{ itemId: string; qty: number; days?: number }[]>([]);
  // 📌 2026-11-15 왼쪽 위 돌아가는 길 — 들어온 곳(장바구니 · 상품 상세). 적힌 게 없으면 ARCTIC (../shopStore readCheckoutFrom)
  const [from, setFrom] = useState<CheckoutFrom>({ href: "/arctic", label: "ARCTIC" });
  useEffect(() => { const f = readCheckoutFrom(); if (f) setFrom(f); }, []);
  const [items, setItems] = useState<any[]>([]);
  const [myXp, setMyXp] = useState<number | null>(null);
  const [myPoint, setMyPoint] = useState<number | null>(null);
  // 📌 2026-12-30 내 ARCTIC 할인 %(아이템 효과 shopDiscount — /api/xp/me perks). 줄마다 판매가에서 깎고 쿠폰은 그다음 — 결제 API 와 같은 perkPrice
  const [shopPct, setShopPct] = useState(0);
  // 내 구매 — 기간제를 가진 상품을 기간제로 사면 '연장'(지금 만료 뒤에 이어 붙음)으로 표시한다 (owned.ts)
  const [orders, setOrders] = useState<any[]>([]);
  // 📌 쓸 빙옥 개수 — 나머지는 XP 로 낸다. 화면 · 요청은 0 ~ 최대로 자른 값(usePoint)만 쓴다
  const [pointUse, setPointUse] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const [contact, setContact] = useState("");
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [agreeFinal, setAgreeFinal] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  // 📌 2026-11-14 결제 결과 — 성공은 완료 창(done: 결제 직전 화면은 뒤에 그대로 멈춰 둔다), 실패 · 가격 바뀜은 결제 단추 바로 위 배너(fail).
  //    예전엔 화면 전체를 「결제 실패」로 갈아끼워 고른 쿠폰 · 빙옥 · 동의가 사라졌다 — 이제 그대로 남는다(./BuyFx)
  const [done, setDone] = useState<DoneSnap | null>(null);
  const [fail, setFail] = useState<{ msg: string; key: number } | null>(null);
  // 잠긴 결제 단추를 누르면 그 위에 이유 한 줄(툴팁)
  const [tip, setTip] = useState<{ text: string; key: number } | null>(null);
  const [agreeOpen, setAgreeOpen] = useState(false);
  const [invOpen, setInvOpen] = useState(false);
  // 📌 주문 id — 같은 결제(상품 · 수량 · 기간이 같은 요청)면 같은 값을 보낸다. 응답을 못 받고 다시 눌러도,
  //    새로고침 · 다른 탭에서 다시 결제해도 서버가 같은 결제를 두 번 빼지 않는다(app/api/shop/checkout — 1개 단위 상품은 1인 1개 차단이 없다).
  //    저장소(ORDER_KEY)에 { id, sig: 요청 서명, at } 로 두고, 서명이 같고 1시간 안이면 다시 쓴다. 성공 · 중복 응답이면 지운다
  const orderIdFor = (sig: string) => {
    try {
      const saved = JSON.parse(localStorage.getItem(ORDER_KEY) || "null");
      if (saved?.sig === sig && typeof saved.id === "string" && Date.now() - Number(saved.at) < ORDER_TTL) return saved.id as string;
    } catch {}
    let id = "";
    try { if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") id = crypto.randomUUID(); } catch {}
    if (!id) id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    try { localStorage.setItem(ORDER_KEY, JSON.stringify({ id, sig, at: Date.now() })); } catch {}
    return id;
  };

  // 쿠폰 — 보유 쿠폰에서 고르거나 코드를 입력 (둘 다 선택 사항)
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<any>(null);
  const [couponMsg, setCouponMsg] = useState("");
  const [couponMsgOk, setCouponMsgOk] = useState(false);
  const [isCheckingCoupon, setIsCheckingCoupon] = useState(false);
  const [wallet, setWallet] = useState<any[]>([]);
  const [showCouponPicker, setShowCouponPicker] = useState(false);

  // 📌 2026-10-04 로그인 전 — 빈 결제 화면 위에 로그인 창(ARCTIC · 구매), 닫으면 상점 메인으로 (../useGuestShopLogin)
  useGuestShopLogin();

  // 장바구니에서 고른 항목이 있으면 그것만, 없으면 장바구니 전체를 결제 대상으로
  //    📌 2026-10-04 둘 다 계정마다(../shopStore) — 로그인 전은 빈 목록
  const { uid: shopUid, ready: shopReady } = useShopUid();
  useEffect(() => {
    if (!shopReady) return;
    setCart(readShopRaw(CHECKOUT_KEY, shopUid) ? readShopList(CHECKOUT_KEY, shopUid) : readShopList(CART_KEY, shopUid));
  }, [shopUid, shopReady]);

  // 가격이 바뀌었다는 답을 받으면 올려서 상품 · 지갑을 다시 읽는다
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    if (status === "loading") return;
    Promise.all([
      fetch("/api/shop/items", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: [] })),
      fetch("/api/xp/me", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
      fetch("/api/shop/purchase", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
    ]).then(([it, me, ord]) => {
      setItems(Array.isArray(it?.data) ? it.data : []);
      if (me?.success) { setMyXp(me.data.xp); setMyPoint(me.data.point ?? 0); setShopPct(Number(me.data.perks?.shopDiscount) || 0); }
      setOrders(Array.isArray(ord?.data) ? ord.data : []);
    }).finally(() => setIsLoading(false));
  }, [status, reloadKey]);

  // 📌 수량은 결제 직전에도 한 번 더 맞춘다 — 1개 단위 상품은 1 ~ min(1회 최대, 재고), 나머지는 1(lib/unitSale.js).
  //    담아 둔 사이 관리자가 1회 최대를 줄였어도 화면 금액과 청구 금액이 같게(서버도 넘으면 400 으로 막는다)
  //    📌 세트(lib/bundle.js)는 혼자일 때만 — 상품 상세 · 찜의 바로 구매로 들어온 한 줄. 장바구니 결제(api/shop/checkout)는 세트를 받지 않아
  //       다른 상품과 섞여 있으면 뺀다(담기 길은 모두 막혀 있다 — 옛 저장값 대비)
  const rawRows = useMemo(
    () => {
      const list = cart
        .map((c) => {
          const item = items.find((i) => i._id === c.itemId);
          const q = Math.max(1, Math.floor(Number(c.qty) || 1));
          return { ...c, item, qty: item && isUnitSale(item) ? Math.min(Math.max(1, qtyCapOf(item)), q) : 1 };
        })
        .filter((r) => r.item);
      return list.length > 1 ? list.filter((r) => !isBundle(r.item)) : list;
    },
    [cart, items]
  );
  // 📌 세트 바로 구매 — 값은 가진 구성만큼 깎은 값(owned.ts bundleViewOf — 결제 API 와 같은 bundleQuote), 결제는 바로 구매 API(api/shop/purchase).
  //    쿠폰은 받지 않는다(바로 구매 API 에 쿠폰이 없다). 구성을 다 가졌으면 결제할 수 없다
  const rawSet = rawRows.length === 1 && isBundle(rawRows[0].item) ? rawRows[0] : null;
  // 📌 세트 값은 서버 견적(api/shop/bundle-quote — 결제 API 와 같은 판정)을 쓴다. 화면 계산(내 구매 목록)은 옛 건 · 숨김 상품 · 목록 창 밖 건을
  //    다 못 봐 서버 값과 어긋나면 결제가 늘 '가격이 바뀌었습니다'로 막혔다. 받기 전 · 실패하면 화면 계산 그대로
  const setId = rawSet?.itemId || "";
  type SetNum = { price: number; full: number; list: number };
  const [setQuote, setSetQuote] = useState<(SetNum & { id: string; owned: number; all: boolean; point?: SetNum | null; states: string[] }) | null>(null);
  useEffect(() => {
    if (!setId) return;
    let alive = true;
    fetch(`/api/shop/bundle-quote?id=${encodeURIComponent(setId)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => { if (alive && j?.success && j.data) setSetQuote({ id: setId, ...j.data }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [setId, orders]);
  const sq = setQuote && setQuote.id === setId ? setQuote : null;
  // 📌 값이 둘인 상품(lib/shopPricing isDual — 2026-12-25 「신화의 새해」) — XP · 빙옥 중 하나로만 전부 낸다(섞어 내지 않는다). 그런 상품은 모두 같은 쪽.
  //    고르기 전에는 낼 수 있는 쪽(둘 다 되면 XP). 고른 쪽으로 바꾼 보기(payView)가 아래 줄 · 값 · 요청에 그대로 흐른다
  type PayBy = "xp" | "point";
  const [payPick, setPayPick] = useState<PayBy | null>(null);
  const hasDual = rawRows.some((r) => isDual(r.item));
  const setViewBy = (by: PayBy) => {
    if (!rawSet) return null;
    const v = bundleViewOf(orders, payView(rawSet.item, by), items);
    const n = by === "point" && isDual(rawSet.item) ? sq?.point : sq;
    return sq && n ? { ...v, states: v.comps.map((_, i) => ({ state: sq.states[i] || "new" })), quote: { ...v.quote, price: n.price, full: n.full, list: n.list, owned: sq.owned, all: sq.all } } : v;
  };
  const linesBy = (by: PayBy, only?: typeof isDual) => {
    const sv = setViewBy(by);
    return rawRows.filter((r) => !only || only(r.item)).flatMap((r) => {
      const v = payView(r.item, by);
      return Array.from({ length: r.qty }, () => ({ price: perkPrice(v, sv ? Number(sv.quote.price) || 0 : salePrice(v, r.days), shopPct), pointOnly: isPointOnly(v), xpOnly: !!v.xpOnly }));
    });
  };
  const okBy = (by: PayBy) => { const m = planPayment({ lines: linesBy(by), pointUse: "max", pointBalance: myPoint ?? 0 }); return myXp != null && m.point <= (myPoint ?? 0) && m.chargedXp <= myXp; };
  const payBy: PayBy = !hasDual ? "xp" : payPick ?? (!okBy("xp") && okBy("point") ? "point" : "xp");
  const dualXp = hasDual ? planPayment({ lines: linesBy("xp", isDual) }).chargedXp : 0;
  const dualPoint = hasDual ? planPayment({ lines: linesBy("point", isDual) }).point : 0;
  const rows = hasDual ? rawRows.map((r) => ({ ...r, item: payView(r.item, payBy) })) : rawRows;
  const setRow = rawSet ? rows[0] : null;
  const setView = setViewBy(payBy);
  const setPrice = setView ? Number(setView.quote.price) || 0 : 0;
  const setAll = !!setView?.quote.all;
  // 줄 판매가 — 세트는 이 사람이 낼 값, 나머지는 고른 기간의 판매가
  const linePrice = (r: (typeof rows)[number]) => (setRow && r === setRow ? setPrice : salePrice(r.item, r.days));
  // 실제로 낼 줄 값 — 판매가에서 내 ARCTIC 할인까지. 줄에 적는 값은 판매가 그대로 두고 깎은 몫은 「결제 금액」 한 줄(ARCTIC 할인)
  const payPrice = (r: (typeof rows)[number]) => perkPrice(r.item, linePrice(r), shopPct);
  // 상품 합계(쿠폰 전, 일반 + 빙옥 전용 — XP 로 친 값). 쿠폰 조건 · 서버의 가격 확인(expectedSubtotal)이 이 값을 본다
  const subtotal = rows.reduce((n, r) => n + payPrice(r) * r.qty, 0);
  const count = rows.reduce((n, r) => n + r.qty, 0);
  const needsContact = rows.some((r) => r.item.type === "physical");
  // 📌 소모품(1회 소모권 · 보호막 — 상품 목록 API consumable)이 있으면 [필수] 확인 줄에 '사용 후 환불 불가'를 붙인다(바로 구매 창 · 상품 상세와 같은 안내)
  const hasConsumable = rows.some((r) => !!r.item.consumable || (isBundle(r.item) && Array.isArray(r.item.bundleItems) && r.item.bundleItems.some((c: { consumable?: boolean }) => !!c?.consumable)));
  // 📌 빙옥 전용 줄은 빙옥으로만, 나머지 줄은 XP + 고른 빙옥 — 서버(api/shop/checkout)와 같은 함수(lib/shopPay planPayment)
  //    쿠폰은 planPayment 가 범위대로 잰다 — XP · 빙옥은 주문 전체 판매가 비율로 줄마다(빙옥 전용 줄 몫은 빙옥이 그만큼 줄어든다 — 올림),
  //    XP 전용은 XP 로 내는 금액에서만, 빙옥 전용은 빙옥으로 내는 금액에서만(서버와 같은 계산)
  const normalRows = rows.filter((r) => !isPointOnly(r.item));
  const poRows = rows.filter((r) => isPointOnly(r.item));
  const hasNormal = normalRows.length > 0;
  const hasPO = poRows.length > 0;
  const hasMix = normalRows.some((r) => !r.item.xpOnly); // 빙옥을 섞어 낼 수 있는 줄이 있나 — 없으면 빙옥 입력 칸을 감춘다
  const planLines = rows.flatMap((r) => Array.from({ length: r.qty }, () => ({ price: payPrice(r), pointOnly: isPointOnly(r.item), xpOnly: !!r.item.xpOnly })));
  type CouponSpecIn = { type: string; value: number; maxDiscount?: number; payScope?: string } | null | undefined;
  const couponSpec = (c: CouponSpecIn) => (c ? { type: c.type, value: c.value, maxDiscount: c.maxDiscount || 0, payScope: c.payScope || "both" } : null);
  const plan = planPayment({ lines: planLines, coupon: setRow ? null : couponSpec(coupon), pointUse, pointBalance: myPoint ?? 0 });
  const couponDiscount = coupon ? plan.discount : 0;
  // 📌 범위 쿠폰(XP 전용 · 빙옥 전용)은 그 수단으로 낼 금액이 없으면 0 — 결제 API 도 거절한다. 카드에 짧게 알린다
  //    빙옥 전용 쿠폰의 할인이 1 빙옥이 안 되고 올릴 수도 없으면 그 이유(plan.couponReject — 결제 API 와 같은 문구)
  const couponIdle = !!coupon && plan.couponScope !== "both" && plan.discount <= 0;
  // 보유 쿠폰 목록의 예상 할인 — 지금 장바구니 · 고른 빙옥으로 같은 계산(범위 쿠폰은 서버의 주문 전체 값과 다르다)
  const walletDisc = (w: CouponSpecIn) => planPayment({ lines: planLines, coupon: couponSpec(w), pointUse, pointBalance: myPoint ?? 0 });
  const listTotal = normalRows.reduce((n, r) => n + basePrice(r.item, r.days) * r.qty, 0);
  // 세트 — 가진 구성만큼 깎은 몫은 상품 할인과 따로 한 줄(보유 제외)
  const setOwnedCut = setView && setRow && !isPointOnly(setRow.item) ? Math.max(0, (Number(setView.quote.full) || 0) - setPrice) : 0;
  // ARCTIC 할인 — 일반 줄 몫(XP) · 빙옥 줄 몫(빙옥)
  const perkXp = normalRows.reduce((n, r) => n + (linePrice(r) - payPrice(r)) * r.qty, 0);
  const perkPoint = poRows.reduce((n, r) => n + (shownPrice(r.item, linePrice(r)) - shownPrice(r.item, payPrice(r))) * r.qty, 0);
  const perkText = [perkXp > 0 ? `−${perkXp.toLocaleString()} XP` : "", perkPoint > 0 ? `−${perkPoint.toLocaleString()} 빙옥` : ""].filter(Boolean).join(", ");
  const itemDiscount = listTotal - plan.normalSubtotal - setOwnedCut - perkXp;
  const couponXp = plan.normalDiscount; // 쿠폰 할인 중 일반 줄 몫(XP)
  const couponPoint = plan.pointOnlyListPoint - plan.pointOnlyPoint; // 쿠폰 할인 중 빙옥 전용 줄 몫(빙옥)
  const poPoint = plan.pointOnlyPoint;
  // 📌 빙옥 — 일반 줄에 쓸 최대 = min(보유 − 빙옥 전용 몫, 일반 줄 합계를 빙옥으로 친 값)
  const maxPoint = plan.maxPoint;
  // 📌 쓰겠다고 고른 빙옥(쿠폰 전) — 입력 칸 · 요청은 이 값. 빙옥 전용 쿠폰이 줄인 몫은 '쿠폰 할인' 줄에 따로 보인다
  const usePoint = plan.pointAsked ?? plan.pointUse;
  const chargedXp = plan.chargedXp;
  const pointAll = plan.point; // 뺄 빙옥 전부
  const pointShort = myXp != null && poPoint > (myPoint ?? 0);
  const enoughXp = myXp != null && !pointShort && myXp >= chargedXp && pointAll <= (myPoint ?? 0);
  const inputPoint = (v: string) => setPointUse(Math.min(maxPoint, parseInt(v.replace(/\D/g, "") || "0", 10) || 0));
  // 📌 2026-11-15 운영자 "빙옥 사용 가격 수정 시 백스페이스로 뒤로가기가 돼서 불편" — 「전액 사용」을 누르면 포커스가 단추로, 칸 옆 「빙옥」 글자를 누르면 칸 밖(body)으로 빠져
  //    그다음 백스페이스가 숫자 대신 브라우저 뒤로 가기(웨일 등 설정)로 먹혔다(실측: 단추 누른 뒤 포커스 BUTTON · 글자 누른 뒤 BODY).
  //    ① 칸 둘레 어디를 눌러도 칸에 포커스 ② 「전액 사용」 뒤엔 칸으로 돌려놓는다(마우스일 때만 — 폰은 키보드가 튀어나온다)
  //    ③ 결제창에선 입력칸 밖 백스페이스가 아무 일도 안 한다 — 결제 도중 화면이 날아가지 않게
  const pointRef = React.useRef<HTMLInputElement>(null);
  const focusPoint = () => {
    const i = pointRef.current;
    if (!i || i.disabled) return;
    i.focus({ preventScroll: true });
    const n = i.value.length;
    try { i.setSelectionRange(n, n); } catch {}
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Backspace" || e.defaultPrevented) return;
      const t = e.target as HTMLInputElement | null;
      const typing = !!t && !t.readOnly && !t.disabled && (t.isContentEditable || t.tagName === "TEXTAREA"
        || (t.tagName === "INPUT" && !/^(checkbox|radio|button|submit|reset|range|color|file|image)$/i.test(t.type)));
      if (!typing) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // 보유 쿠폰 목록 — 주문 금액이 바뀌면 할인액도 다시 계산해 받는다
  const loadWallet = React.useCallback(() => {
    if (status !== "authenticated") return;
    fetch(`/api/shop/my-coupons?total=${subtotal}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setWallet(Array.isArray(d?.data) ? d.data : []))
      .catch(() => {});
  }, [status, subtotal]);

  useEffect(() => { loadWallet(); }, [loadWallet]);

  // 📌 적용한 쿠폰의 할인액은 적용 순간 금액 기준이다. 가격이 바뀌어 다시 읽으면(PRICE_CHANGED) 금액이 달라지므로
  //    새 금액으로 다시 받아 화면의 결제 XP 를 서버 청구액(새 금액으로 다시 계산)과 맞춘다. 못 쓰게 됐으면 해제한다
  const couponCode = coupon?.code || "";
  useEffect(() => {
    if (!couponCode || subtotal <= 0 || status !== "authenticated") return;
    let stale = false;
    fetch("/api/shop/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ validate: true, code: couponCode, total: subtotal }),
    })
      .then(async (res) => ({ ok: res.ok, d: await res.json() }))
      .then(({ ok, d }) => {
        if (stale) return;
        if (ok && d?.success) {
          setCoupon((c: any) => (c?.code === couponCode ? { ...c, discount: d.data.discount } : c));
        } else if (d?.message) {
          setCoupon((c: any) => (c?.code === couponCode ? null : c));
          setCouponMsg(d.message);
          setCouponMsgOk(false);
        }
      })
      .catch(() => {});
    return () => { stale = true; };
  }, [couponCode, subtotal, status]);

  // 코드로 적용 — 지갑에 없으면 담고, 곧바로 적용까지
  const applyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code || isCheckingCoupon) return;
    setIsCheckingCoupon(true);
    setCouponMsg("");
    setCouponMsgOk(false);
    try {
      const res = await fetch("/api/shop/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ validate: true, code, total: subtotal }),
      });
      const d = await res.json();
      if (res.ok && d.success) {
        setCoupon(d.data);
        setCouponInput("");
        setShowCouponPicker(false);
        toast(`${d.data?.name || "쿠폰"} 쿠폰을 적용했습니다`, "ok", { strong: d.data?.name || "쿠폰" });
        // 지갑에도 담아둔다 (이미 있으면 서버가 조용히 넘어감)
        fetch("/api/shop/my-coupons", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }),
        }).then(() => loadWallet()).catch(() => {});
      } else {
        setCoupon(null);
        setCouponMsg(d.message || "사용할 수 없는 쿠폰입니다.");
      }
    } catch {
      setCoupon(null);
      setCouponMsg("쿠폰 확인 중 오류가 발생했습니다.");
    } finally {
      setIsCheckingCoupon(false);
    }
  };

  // 보유 쿠폰에서 선택 — 고른 뒤 '적용'을 눌러야 반영된다 (한 장만 사용 가능)
  const [pendingCouponId, setPendingCouponId] = useState<string | null>(null);

  const pickCoupon = (w: any) => {
    if (!w.usable) return;
    setCoupon({ code: w.code, name: w.name, type: w.type, value: w.value, maxDiscount: w.maxDiscount || 0, payScope: w.payScope || "both", discount: w.discount });
    setCouponMsg("");
    setShowCouponPicker(false);
    toast(`${w.name || "쿠폰"} 쿠폰을 적용했습니다`, "ok", { strong: w.name || "쿠폰" });
  };

  const applyPendingCoupon = () => {
    const w = wallet.find((x: any) => x.id === pendingCouponId);
    if (w) pickCoupon(w);
  };
  const canPay = rows.length > 0 && !setAll && enoughXp && agreeTerms && agreeFinal && (!needsContact || contact.trim().length > 0) && !isPaying;

  // 📌 잠긴 결제 단추를 누르면 — 단추 위 툴팁에 막힌 이유 한 줄 + 낮은 효과음. 동의가 빠졌으면 동의 줄이 빨간 테로 깜빡이고, 수령 정보가 비었으면 그 칸으로
  const lockReason = setAll ? "이미 모두 보유 중입니다"
    : pointShort ? "빙옥이 부족합니다"
    : !enoughXp ? "XP가 부족합니다"
    : needsContact && !contact.trim() ? "수령 정보를 입력해주세요"
    : !(agreeTerms && agreeFinal) ? "필수 약관에 동의해주세요"
    : "";
  const onPayClick = () => {
    if (isPaying) return;
    if (canPay) { pay(); return; }
    if (!lockReason) return;
    sfxLocked();
    setTip({ text: lockReason, key: Date.now() });
    replay("[data-co-pay]", "co-shake");
    if (lockReason === "필수 약관에 동의해주세요") replay("[data-co-agree]", "co-flash");
    if (lockReason === "수령 정보를 입력해주세요") {
      const el = document.getElementById("checkout-contact");
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      (el as HTMLTextAreaElement | null)?.focus({ preventScroll: true });
    }
  };

  const pay = async () => {
    if (!canPay) return;
    setIsPaying(true);
    setFail(null);
    setTip(null);
    const lines = rows.map((r) => ({ itemId: r.itemId, qty: r.qty, days: r.days || 0 }));
    // 주문 id 는 장바구니 결제만(세트 바로 구매는 서버가 정한다)
    const orderId = setRow ? "" : orderIdFor(JSON.stringify([...lines].sort((a, b) => a.itemId.localeCompare(b.itemId) || a.days - b.days)));
    try {
      // 📌 세트는 바로 구매 API — 화면에서 본 값(가진 구성만큼 깎은 값)을 expectedPrice 로. 다르면 서버가 409(PRICE_CHANGED)로 돌려보낸다
      const res = setRow
        ? await fetch("/api/shop/purchase", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ itemId: setRow.itemId, pointUse: usePoint, expectedPrice: payPrice(setRow), expectedPointOnly: isPointOnly(setRow.item), ...(hasDual ? { payBy } : {}) }),
          })
        : await fetch("/api/shop/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // 화면에 보이는 줄만 보낸다 — 저장소에 남은 옛 항목(지금은 없는 상품)이 결제 요청에 섞이지 않게
        // pointOnlyIds — 화면이 빙옥 전용으로 본 상품. 보는 사이 바뀌었으면 서버가 409(PRICE_CHANGED)로 돌려보낸다
        body: JSON.stringify({ orderId, items: lines, contact, couponCode: coupon?.code || "", pointUse: usePoint, expectedSubtotal: subtotal, pointOnlyIds: poRows.map((r) => r.itemId), ...(hasDual ? { payBy } : {}) }),
      });
      const d = await res.json();
      if (d.code === "PRICE_CHANGED") { setPointUse(0); setReloadKey((k) => k + 1); }
      if (d.success) {
        try { if (!setRow) localStorage.removeItem(ORDER_KEY); } catch {}
        const paidIds = new Set(cart.map((c) => c.itemId));
        const all = readShopList<{ itemId: string; qty: number }>(CART_KEY, shopUid);
        writeShopList(CART_KEY, shopUid, all.filter((c) => !paidIds.has(c.itemId)));
        removeShopKey(CHECKOUT_KEY, shopUid);
        // 결제 뒤 잔액 — remain { xp, point } (옛 응답의 remainXp · remainPoint 도 받는다)
        const remain = d.data?.remain ?? d.remain;
        const rx = typeof remain?.xp === "number" ? remain.xp : d.data?.remainXp;
        const rp = typeof remain?.point === "number" ? remain.point : d.data?.remainPoint;
        // 📌 완료 창 — 산 상품 · 잔액(결제 전 → 후로 굴러간다)을 찍어 두고, 뒤 화면(장바구니 줄 · 잔액)은 결제 직전 그대로 멈춘다.
        //    저장소의 장바구니는 위에서 이미 비웠다 — 창의 단추(상점으로 · 인벤토리 보기)로만 닫힌다
        const xpTo = typeof rx === "number" ? rx : myXp != null ? myXp - chargedXp : null;
        const ptTo = typeof rp === "number" ? rp : myPoint != null ? Math.max(0, myPoint - pointAll) : null;
        const lvFrom = myXp != null ? getLevelByXp(myXp) : 0, lvTo = xpTo != null ? getLevelByXp(xpTo) : 0;
        setDone({
          rows: rows.map((r) => ({ id: r.itemId, item: r.item, name: `${itemShortName(r.item)}${r.qty > 1 ? ` ×${r.qty}` : ""}`, price: `${(shownPrice(r.item, linePrice(r)) * r.qty).toLocaleString()} ${priceUnit(r.item)}` })),
          xp: myXp != null && xpTo != null ? { from: myXp, to: xpTo } : null,
          point: myPoint != null && ptTo != null ? { from: myPoint, to: ptTo } : null,
          lv: lvTo && lvTo < lvFrom ? { from: lvFrom, to: lvTo } : null,
        });
        sfxPaid();
      } else {
        setFail({ msg: d.message || "결제에 실패했습니다.", key: Date.now() });
        sfxFail();
        setTimeout(() => replay("[data-co-pay]", "co-shake"), 120);
      }
    } catch {
      setFail({ msg: "서버와 통신 중 오류가 발생했습니다.", key: Date.now() });
      sfxFail();
      setTimeout(() => replay("[data-co-pay]", "co-shake"), 120);
    } finally {
      setIsPaying(false);
    }
  };

  // 📌 2026-11-01 로딩 뼈대 — 다 불러온 결제 화면과 같은 틀(../skeletons/Checkout). 줄 수는 이미 읽은 장바구니 그대로
  if (status === "loading" || isLoading) {
    return (
      <div className="rail-bleed w-full flex-1 bg-[#f2f2f2] lg:bg-white fold:bg-white text-[#131313] min-h-screen">
        <CheckoutSkeleton rows={cart.length || (shopReady ? (readShopRaw(CHECKOUT_KEY, shopUid) ? readShopList(CHECKOUT_KEY, shopUid) : readShopList(CART_KEY, shopUid)).length : 1)} />
        {/* 📌 2026-11-15 운영자 "모바일에서는 결제시 해당 부분(푸터) 안 보이게" — 결제 띠가 붙는 폭(lg 아래)에선 푸터를 빼고, 결제 띠 높이(≈140px)만큼만 아래 자리를 남긴다(본문 pb-12 + 104px = 마지막 카드가 띠 위 12px) */}
        <div className="hidden lg:block"><ArcticFooter /></div>
        <div aria-hidden className="lg:hidden fold:hidden h-[calc(104px+env(safe-area-inset-bottom))]" />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      // 📌 2026-11-14 빈 화면 한 벌(EmptyShelf — 찜 · 장바구니와 같은 모양, 설명 문장 없음)
      <div className="w-full flex-1 bg-white min-h-screen px-6 pt-8">
        <EmptyShelf icon="cart" title="결제할 상품이 없습니다" />
      </div>
    );
  }

  // 📌 2026-11-14 결제창 새 판 — 운영자가 준 참고 그림 결(연회색 바탕 위 둥근 흰 카드 · 큰 숫자 · 채워진 입력 칸), 색은 ARCTIC 빨강.
  //    시안 .claude/mockups/arctic-buy/out/v3-*.png → "그 둥근 흰 카드 디자인 적용합시다"(선 구분 판은 철회).
  //    카드는 큰 덩어리(주문 상품 · 수령 정보 · 할인 · 결제 금액)마다 하나, 카드 안은 선 · 글자 크기로만 나눈다.
  //    PC: 왼쪽 = 고르는 곳 / 오른쪽 = 결제 금액(따라 내려옴: 금액 · 결제 후 · 전체 동의 · 결제 단추)
  //    폰: 카드가 쌓이고 아래에 결제 띠 고정(전체 동의 + 결제 단추) — 이 화면은 독 대신 결제 띠
  const allAgree = agreeTerms && agreeFinal;
  const discountXp = couponXp + usePoint * POINT_RATE; // 할인 카드 머리의 합계(XP 로 깎인 몫)
  const usableCoupons = wallet.filter((w: any) => w.usable).length;
  const card = "bg-white rounded-[20px] px-5 pt-[22px] pb-5 md:px-6 md:pt-6 md:pb-[22px]";
  // 📌 2026-11-14 운영자 「PC는 선 구분」 — PC(lg 이상)는 흰 바탕에 얇은 선으로만 나누고 상자는 오른쪽 결제 금액 하나. 폰 · 태블릿은 연회색 바탕 위 둥근 흰 카드 그대로
  //    (ARCTIC 의 다른 PC 화면 — 홈 · 목록 · 상세 · 장바구니 · 찜 — 이 모두 흰 바탕이라 결제만 회색이면 다른 사이트처럼 보인다)
  const sec = `${card} lg:rounded-none lg:px-0 lg:pt-[26px] lg:pb-[26px] lg:border-b lg:border-[#ededed]`;
  const box = `${card} lg:border lg:border-[#ededed]`;
  // 들어올 때 차례로 떠오르는 카드 — 끝나면 class 를 떼어 둔다(transform 이 남으면 안쪽 fixed 시트의 기준이 카드로 바뀐다)
  const endRise = (e: React.AnimationEvent<HTMLDivElement>) => { if (e.target === e.currentTarget) e.currentTarget.classList.remove("co-rise"); };
  const tick = (on: boolean, small = false) => (
    <span className={`${small ? "w-4 h-4 mt-px" : "w-[22px] h-[22px]"} rounded-full flex items-center justify-center shrink-0 transition-colors ${on ? "bg-[#e91e3f]" : "bg-[#d6d6d6]"}`}>
      <svg className={small ? "w-2.5 h-2.5" : "w-3 h-3"} fill="none" viewBox="0 0 24 24" strokeWidth={3.6} stroke="#fff"><path strokeLinecap="round" strokeLinejoin="round" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
    </span>
  );
  const xIcon = (
    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.8} stroke="currentColor"><path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
  );
  // 쿠폰 할인 — 범위대로 XP 몫 · 빙옥 몫(결제 API 와 같은 계산)
  const couponText = plan.couponScope === "xp"
    ? `−${plan.discount.toLocaleString()} XP`
    : plan.couponScope === "point"
      ? `−${(plan.discount / POINT_RATE).toLocaleString()} 빙옥`
      : [hasNormal && (couponXp > 0 || couponPoint <= 0) ? `−${couponXp.toLocaleString()} XP` : "", couponPoint > 0 || !hasNormal ? `−${couponPoint.toLocaleString()} 빙옥` : ""].filter(Boolean).join(", ");
  // 📌 2026-11-14 운영자 "빙옥 쓰면 아래가 늘어나는 건 이해하겠는데 너무 움직여댄다 · UI가 고정이 안 되고" — 줄은 늘 같은 자리에 두고(쓰지 않으면 「0 XP」 흐리게) 값만 바꾼다.
  //    숫자가 굴러가는 건 큰 결제 XP 하나만(나머지는 바로 바뀐다)
  const li = (label: string, value: React.ReactNode, tone: "" | "red" | "faint" = "") => (
    <div className="flex justify-between gap-3 py-1.5"><span className="text-[#5a5a5a] shrink-0">{label}</span><b className={`font-extrabold tabular-nums text-right ${tone === "red" ? "text-[#e91e3f]" : tone === "faint" ? "text-[#bdbdbd]" : ""}`}>{value}</b></div>
  );
  const after = (label: string, from: number, to: number, unit = "") => (
    <div className="flex justify-between items-center gap-3 py-1">
      <span className="text-[#8a8a8a] shrink-0">{label}</span>
      <b className="font-extrabold tabular-nums text-right">{from.toLocaleString()}<i className="not-italic font-bold text-[#bdbdbd] mx-1.5">→</i>{to.toLocaleString()}{unit}</b>
    </div>
  );
  const levelDrop = enoughXp && myXp != null && getLevelByXp(myXp - chargedXp) < getLevelByXp(myXp);
  const payLabel = setAll ? "보유 중"
    : pointShort ? "빙옥이 부족합니다"
    : !enoughXp ? "XP가 부족합니다"
    : pointAll === 0 && hasNormal ? `${chargedXp.toLocaleString()} XP 결제하기`
    : chargedXp === 0 ? `${pointAll.toLocaleString()} 빙옥 결제하기`
    : "결제하기";
  // 지급 안내 — 해당 상품이 있을 때만(역할 · 기프트카드)
  const note = [rows.some((r) => !!r.item.roleId) && "역할은 결제 후 30초 안에 봇이 지급합니다.", needsContact && "기프트카드는 운영진 확인 후 발송됩니다."].filter(Boolean).join(" ");
  const noteEl = note ? <p className="mt-3 text-[11px] text-[#a3a3a3] leading-relaxed break-keep">{note}</p> : null;

  // 필수 약관 — 한 줄로 전체 동의, 「보기」로 두 항목을 펼쳐 따로 고를 수도 있다
  const agreeBlock = (bar: boolean) => (
    <div data-co-agree className={`rounded-[14px] bg-[#f5f5f5] ${bar ? "" : "mt-5"}`}>
      <div className="flex items-center gap-2 pl-3.5 pr-1.5 h-[50px]">
        <button type="button" onClick={() => { const v = !allAgree; setAgreeTerms(v); setAgreeFinal(v); }} className="flex-1 min-w-0 h-full flex items-center gap-2.5 text-left">
          {tick(allAgree)}
          <span className="text-[14px] font-extrabold truncate">필수 약관 전체 동의</span>
        </button>
        <button type="button" onClick={() => setAgreeOpen((o) => !o)} aria-expanded={agreeOpen}
          className="shrink-0 px-2 py-1 text-[12px] font-bold text-[#8a8a8a] underline underline-offset-2 hover:text-[#131313] transition-colors">
          {agreeOpen ? "접기" : "보기"}
        </button>
      </div>
      {/* 📌 2026-11-14 「보기」 — 높이가 늘며 펼쳐진다(툭 열리던 것). 접혀 있을 땐 inert 라 Tab 이 안쪽으로 들어가지 않는다 */}
      <div style={{ display: "grid", gridTemplateRows: agreeOpen ? "1fr" : "0fr", transition: "grid-template-rows .22s cubic-bezier(0.16,1,0.3,1)" }} inert={!agreeOpen}>
      <div className="min-h-0 overflow-hidden">
        <div className={`px-3.5 pb-3.5 -mt-0.5 transition-opacity duration-200 ${agreeOpen ? "opacity-100" : "opacity-0"}`}>
          <div className="flex items-start gap-2 mb-2">
            <button type="button" onClick={() => setAgreeTerms(!agreeTerms)} className="flex-1 min-w-0 flex items-start gap-2 text-left">
              {tick(agreeTerms, true)}
              <span className="text-[12px] font-bold text-[#5a5a5a] leading-snug break-keep">이용약관 및 개인정보 처리방침에 동의합니다.</span>
            </button>
            <Link href="/policy" target="_blank" className="shrink-0 text-[11px] font-bold text-[#8a8a8a] underline underline-offset-2 hover:text-[#131313]">내용 보기</Link>
          </div>
          <button type="button" onClick={() => setAgreeFinal(!agreeFinal)} className="w-full flex items-start gap-2 text-left">
            {tick(agreeFinal, true)}
            <span className="text-[12px] font-bold text-[#5a5a5a] leading-snug break-keep">결제 후에는 직접 취소할 수 없으며, XP와 빙옥은 즉시 차감됨을 확인했습니다.{hasConsumable && " 사용한 소모품은 환불되지 않습니다."}</span>
          </button>
        </div>
      </div>
      </div>
    </div>
  );
  // 결제 단추 — 잠겨도 눌린다(눌리면 툴팁으로 이유). 결제 중엔 점 물결
  const payArea = (
    <div className="relative mt-2.5">
      {tip && <PayTip key={tip.key} text={tip.text} onDone={() => setTip(null)} />}
      <button type="button" data-co-pay onClick={onPayClick} aria-disabled={!canPay}
        className={`co-press w-full h-14 lg:h-[58px] rounded-2xl text-[16px] lg:text-[17px] font-black tabular-nums flex items-center justify-center transition-colors ${
          canPay || isPaying ? "bg-[#e91e3f] text-white hover:bg-[#d01634]" : "bg-[#e6e6e6] text-[#a3a3a3] cursor-default"
        }`}>
        {isPaying ? <Dots /> : payLabel}
      </button>
    </div>
  );

  // 📌 2026-11-14 쿠폰은 팝업 없이 제자리에서 — 운영자 "쿠폰 코드 입력 눌렀을 때 화살표 방향도 그렇고 굳이 팝업으로 나와야 하는 이유가 있나"
  //    보유 쿠폰이 없으면 칸이 곧 코드 입력. 있으면 칸을 누르면 바로 아래로 펼쳐지고(⌄ → ⌃), 쿠폰을 누르면 바로 적용(따로 「적용」 없음), 맨 아래 줄에서 코드도 넣는다
  const codeErr = !!couponMsg && !couponMsgOk;
  const errIcon = (
    <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="#e91e3f"><circle cx="12" cy="12" r="10" /><path d="M12 7v6.5M12 16.8v.1" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" /></svg>
  );
  const codeRow = (inList: boolean) => (
    <>
      <div className={`flex items-center gap-2 rounded-[14px] transition-shadow ${inList ? "h-12 bg-white pl-4 pr-[5px]" : "h-[58px] bg-[#f5f5f5] pl-[18px] pr-2.5"} ${codeErr ? "shadow-[inset_0_0_0_1.5px_#e91e3f]" : "focus-within:shadow-[inset_0_0_0_1.5px_#131313]"}`}>
        <input type="text" value={couponInput} onChange={(e) => { setCouponInput(e.target.value); if (couponMsg) setCouponMsg(""); }}
          onKeyDown={(e) => { if (e.key === "Enter") applyCoupon(); }} placeholder="쿠폰 코드 입력" aria-label="쿠폰 코드" aria-invalid={codeErr}
          className="flex-1 min-w-0 bg-transparent text-[15px] font-bold uppercase tracking-wide outline-none placeholder:normal-case placeholder:tracking-normal placeholder:text-[#8a8a8a]" />
        <button type="button" onClick={applyCoupon} disabled={isCheckingCoupon || !couponInput.trim()}
          className="co-press shrink-0 h-[38px] min-w-[60px] px-3.5 rounded-[10px] bg-[#131313] text-white text-[13px] font-extrabold flex items-center justify-center disabled:bg-[#e6e6e6] disabled:text-[#a3a3a3] transition-colors">
          {isCheckingCoupon ? <Dots /> : "적용"}
        </button>
      </div>
      {codeErr && <p className="flex items-center gap-1.5 mt-2 mx-1 text-[12px] font-bold text-[#d01634]">{errIcon}{couponMsg}</p>}
    </>
  );
  const chevronDown = (
    <svg className={`w-5 h-5 text-[#a3a3a3] shrink-0 transition-transform duration-300 ${showCouponPicker ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" strokeWidth={2.4} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" /></svg>
  );
  const toggleCoupons = () => { setCouponMsg(""); setShowCouponPicker((o) => !o); };

  // 결제 금액 — 금액 줄 → 결제 XP(크게, 바뀌면 굴러간다) → 점선 아래 결제 후 잔액
  const receipt = (
    <>
      <h2 className="text-[17px] font-black mb-2.5">결제 금액</h2>
      <div className="text-[14px]">
        {hasNormal && li("상품 금액", `${listTotal.toLocaleString()} XP`)}
        {itemDiscount > 0 && li("상품 할인", `−${itemDiscount.toLocaleString()} XP`, "red")}
        {setOwnedCut > 0 && li("보유 제외", `−${setOwnedCut.toLocaleString()} XP`, "red")}
        {hasPO && li(hasDual && payBy === "point" ? (hasNormal ? `빙옥 결제 ${poRows.reduce((n, r) => n + r.qty, 0)}개` : "상품 금액") : `빙옥 전용 ${poRows.reduce((n, r) => n + r.qty, 0)}개`, `${(plan.pointOnlyListPoint + perkPoint).toLocaleString()} 빙옥`)}
        {perkText && li(`ARCTIC 할인 ${shopPct}%`, perkText, "red")}
        {!setRow && li("쿠폰", couponDiscount > 0 ? couponText : "0 XP", couponDiscount > 0 ? "red" : "faint")}
        {hasMix && li(usePoint > 0 ? `빙옥 ${usePoint.toLocaleString()}` : "빙옥", usePoint > 0 ? `−${(usePoint * POINT_RATE).toLocaleString()} XP` : "0 XP", usePoint > 0 ? "red" : "faint")}
      </div>
      <div className="mt-2 pt-4 border-t border-[#f0f0f0]">
        {hasNormal && (
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[15px] font-black shrink-0">결제 XP</span>
            <b className="text-[30px] lg:text-[32px] font-black tracking-[-0.045em] tabular-nums leading-none"><Roll value={chargedXp} /><small className="ml-1 text-[14px] font-extrabold text-[#8a8a8a] tracking-normal">XP</small></b>
          </div>
        )}
        {hasPO && (
          <div className={`flex items-baseline justify-between gap-3 ${hasNormal ? "mt-3" : ""}`}>
            <span className="text-[15px] font-black shrink-0">결제 빙옥</span>
            <b className="text-[26px] lg:text-[28px] font-black tracking-[-0.04em] tabular-nums leading-none"><Roll value={pointAll} /><small className="ml-1 text-[14px] font-extrabold text-[#8a8a8a] tracking-normal">빙옥</small></b>
          </div>
        )}
      </div>
      <div className="mt-4 pt-3 border-t border-dashed border-[#e0e0e0] text-[13px]">
        {hasNormal && (myXp != null && myXp >= chargedXp
          ? after("결제 후 XP", myXp, myXp - chargedXp)
          : <div className="flex justify-between gap-3 py-1"><span className="text-[#8a8a8a]">부족한 XP</span><b className="font-extrabold text-[#e91e3f] tabular-nums">{(chargedXp - (myXp ?? 0)).toLocaleString()} XP</b></div>)}
        {pointShort
          ? <div className="flex justify-between gap-3 py-1"><span className="text-[#8a8a8a]">부족한 빙옥</span><b className="font-extrabold text-[#e91e3f] tabular-nums">{(poPoint - (myPoint ?? 0)).toLocaleString()} 빙옥</b></div>
          : after("결제 후 빙옥", myPoint ?? 0, Math.max(0, (myPoint ?? 0) - pointAll))}
        {hasNormal && myXp != null && (
          <div className="flex justify-between items-center gap-3 py-1">
            <span className="inline-flex items-center gap-1 text-[#8a8a8a] shrink-0">
              결제 후 레벨
              <span tabIndex={0} className="co-hint text-[#a3a3a3]" aria-label="XP를 쓰면 레벨도 함께 내려갑니다">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.6v.1" strokeLinecap="round" strokeWidth={2.4} /></svg>
                <span>XP를 쓰면 레벨도 함께 내려갑니다</span>
              </span>
            </span>
            <b className="font-extrabold tabular-nums">Lv.{getLevelByXp(myXp)}<i className="not-italic font-bold text-[#bdbdbd] mx-1.5">→</i><span className={levelDrop ? "text-[#e91e3f]" : ""}>Lv.{getLevelByXp(Math.max(0, myXp - (enoughXp ? chargedXp : 0)))}</span></b>
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="rail-bleed w-full flex-1 bg-[#f2f2f2] lg:bg-white fold:bg-white text-[#131313] min-h-screen">
      <BuyFxStyle />
      <section className="fold-pc arc-cart-fold max-w-5xl mx-auto px-3 md:px-6 pt-6 md:pt-9 pb-12 lg:pb-24">
        <div className="px-2 md:px-0">
          <BackLink href={from.href} label={from.label} className="mb-3" inline />
          <h1 className="text-[28px] md:text-[32px] leading-9 md:leading-10 font-black tracking-tighter mb-4 md:mb-6">결제</h1>
        </div>

        <div className="lg:flex lg:items-start">
          {/* 왼쪽 — 고르는 곳 */}
          <div className="lg:flex-1 lg:min-w-0">
            {/* 주문 상품 */}
            <div className={`${sec} lg:!pt-1 co-rise`} onAnimationEnd={endRise}>
              <h2 className="text-[17px] font-black mb-1.5">주문 상품<span className="ml-1.5 text-[#e91e3f]">{count}</span></h2>
              <div className="divide-y divide-[#f2f2f2]">
                {rows.map((r) => {
                  // 📌 세트 한 줄 — 세트 이름 · 값(가진 구성만큼 깎은 값, 정가 취소선) + 아래에 구성 아이템(가진 것은 "보유 중 · 빠짐")
                  if (setRow && setView && r === setRow) {
                    const info = new Map<string, { name?: string; categoryLabel?: string; shortName?: string; consumable?: boolean }>((Array.isArray(r.item.bundleItems) ? r.item.bundleItems : []).map((c: { itemId: string; name?: string; categoryLabel?: string; shortName?: string; consumable?: boolean }) => [String(c.itemId), c]));
                    const list = Number(setView.quote.list) || 0;
                    return (
                      <div key={r.itemId} className="py-3">
                        <div className="flex gap-3.5 items-center">
                          <div className="relative w-14 h-14 rounded-xl bg-[#f2f2f2] overflow-hidden shrink-0">
                            <CardArt it={r.item} iconSize={28} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3 className="text-[15px] font-extrabold truncate">{itemShortName(r.item)}</h3>
                            <p className="flex gap-2 text-[12px] font-bold text-[#8a8a8a] mt-0.5 truncate"><span>{categoryLabelOf(r.item)}</span><span>아이템 {setView.comps.length}개</span></p>
                          </div>
                          <div className="relative text-right shrink-0">
                            <div className="text-[16px] font-black tabular-nums">{shownPrice(r.item, setPrice).toLocaleString()}<small className="ml-0.5 text-[12px] font-extrabold text-[#8a8a8a]">{priceUnit(r.item)}</small></div>
                            {setPrice < list && (
                              <div className="absolute right-0 top-full whitespace-nowrap text-[10px] text-[#a3a3a3] line-through tabular-nums">{shownPrice(r.item, list).toLocaleString()} {priceUnit(r.item)}</div>
                            )}
                          </div>
                        </div>
                        <ul className="mt-3 pl-[70px] space-y-1.5">
                          {setView.comps.map((c, i) => {
                            const st = String(setView.states[i]?.state || "new");
                            const part = info.get(c.itemId);
                            const kind = part?.name ? categoryLabelOf(part) : "";
                            return (
                              <li key={c.itemId} className="flex items-baseline justify-between gap-3 text-[12px]">
                                <span className={`min-w-0 truncate font-bold ${st === "owned" ? "text-[#a3a3a3]" : "text-[#5a5a5a]"}`}>
                                  {kind && <span className="text-[#a3a3a3]">{kind} · </span>}
                                  {(part ? itemShortName(part) : "") || "아이템"}{c.qty > 1 && !part?.consumable ? ` ×${c.qty}` : ""}
                                </span>
                                <span className={`shrink-0 text-[11px] font-bold tabular-nums ${st === "renew" || st === "upgrade" ? "text-[#e91e3f]" : "text-[#8a8a8a]"}`}>
                                  {st === "owned" ? "보유 중 · 빠짐" : st === "renew" ? `기간제 보유 · ${durationLabel(c.days)} 연장` : st === "upgrade" ? "기간제 보유 · 무제한으로" : part?.consumable && !c.days ? `${c.qty}개` : durationLabel(c.days)}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    );
                  }
                  // 연장 — 기간제를 가진 상품을 기간제로 산다. 새 만료 = 지금 가장 늦은 만료 + 고른 일수 (서버와 같은 계산)
                  const base = (r.days ?? 0) > 0 ? renewBaseOf(orders, r.item) : null;
                  return (
                    <div key={r.itemId} className="py-3 flex gap-3.5 items-center">
                      <div className="relative w-14 h-14 rounded-xl bg-[#f2f2f2] overflow-hidden shrink-0">
                        <CardArt it={r.item} iconSize={28} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-[15px] font-extrabold truncate flex items-center gap-1.5">
                          <span className="truncate">{itemShortName(r.item)}</span>
                          {(r.days ?? 0) > 0 && <span className={`shrink-0 px-1.5 py-0.5 rounded ${base != null ? "bg-[#e91e3f]" : "bg-[#131313]"} text-white text-[10px] font-black`}>{durationLabel(r.days)}{base != null ? " 연장" : ""}</span>}
                        </h3>
                        <p className="flex gap-2 text-[12px] font-bold text-[#8a8a8a] mt-0.5 truncate">
                          <span>{categoryLabelOf(r.item)}</span><span>{r.qty}개</span>
                          {base != null && <span className="tabular-nums">{expiryLabel(base + (r.days ?? 0) * 86400000)}까지</span>}
                        </p>
                      </div>
                      <div className="relative text-right shrink-0">
                        <div className="text-[16px] font-black tabular-nums">{(shownPrice(r.item, salePrice(r.item, r.days)) * r.qty).toLocaleString()}<small className="ml-0.5 text-[12px] font-extrabold text-[#8a8a8a]">{priceUnit(r.item)}</small></div>
                        {salePrice(r.item, r.days) < basePrice(r.item, r.days) && (
                          <div className="absolute right-0 top-full whitespace-nowrap text-[10px] text-[#a3a3a3] line-through tabular-nums">{(shownPrice(r.item, basePrice(r.item, r.days)) * r.qty).toLocaleString()} {priceUnit(r.item)}</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 수령 정보 — 기프트카드가 있을 때만 */}
            {needsContact && (
              <div className={`${sec} co-rise mt-3 md:mt-4 lg:mt-0`} style={{ animationDelay: "60ms" }} onAnimationEnd={endRise}>
                <div className="flex items-baseline justify-between mb-3">
                  <h2 className="text-[17px] font-black">수령 정보 <span className="text-[#e91e3f]">*</span></h2>
                  <span className="text-[12px] font-bold text-[#8a8a8a]">운영진만 확인합니다</span>
                </div>
                <textarea id="checkout-contact" rows={3} value={contact} onChange={(e) => setContact(e.target.value)}
                  placeholder="휴대폰 번호 또는 기프티콘 받을 정보를 입력해주세요."
                  className="w-full rounded-[14px] bg-[#f5f5f5] px-4 py-3 text-[14px] font-medium text-[#131313] outline-none resize-none placeholder:text-[#a3a3a3] focus:shadow-[inset_0_0_0_1.5px_#131313] transition-shadow" />
              </div>
            )}

            {/* 📌 결제 방법 — 값이 둘인 상품만. XP · 빙옥 두 칸 중 하나(그 상품 몫의 값), 모자라면 보유가 빨갛게 */}
            {hasDual && !setAll && (
              <div className={`${sec} co-rise mt-3 md:mt-4 lg:mt-0`} style={{ animationDelay: "60ms" }} onAnimationEnd={endRise}>
                <h2 className="text-[17px] font-black mb-3">결제 방법</h2>
                <div role="radiogroup" aria-label="결제 방법" className="grid grid-cols-2 gap-2">
                  {([["xp", dualXp, "XP", myXp ?? 0], ["point", dualPoint, "빙옥", myPoint ?? 0]] as const).map(([k, v, u, have]) => (
                    <button key={k} type="button" role="radio" aria-checked={payBy === k} onClick={() => { setPayPick(k); setPointUse(0); }}
                      className={`co-press rounded-[14px] px-4 py-3 text-left tabular-nums whitespace-nowrap transition-shadow ${payBy === k ? "bg-white shadow-[inset_0_0_0_2px_#131313]" : "bg-[#f5f5f5] hover:shadow-[inset_0_0_0_1px_#a3a3a3]"}`}>
                      <b className="block text-[18px] leading-6 font-black tracking-[-0.03em]">{v.toLocaleString()}<small className="ml-1 text-[13px] font-extrabold text-[#8a8a8a] tracking-normal">{u}</small></b>
                      <span className={`block mt-0.5 text-[12px] leading-4 font-bold ${have < v ? "text-[#d01634]" : "text-[#8a8a8a]"}`}>보유 {have.toLocaleString()}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 할인 — 쿠폰 한 칸 · 빙옥 한 칸(포인트처럼 입력 + 전액 사용). 머리 오른쪽에 깎인 합계 */}
            {(!setRow || hasMix) && (
              <div className={`${sec} co-rise mt-3 md:mt-4 lg:mt-0`} style={{ animationDelay: "90ms" }} onAnimationEnd={endRise}>
                <div className="flex items-baseline justify-between mb-3.5">
                  <h2 className="text-[17px] font-black">할인</h2>
                  {discountXp > 0 && <span className="text-[15px] font-black text-[#e91e3f] tabular-nums">−{discountXp.toLocaleString()} XP</span>}
                </div>

                {/* 쿠폰 — 세트 바로 구매는 쿠폰을 받지 않아 칸이 없다. 팝업 없이 제자리: 쿠폰이 없으면 코드 입력 칸, 있으면 눌러서 아래로 펼침 */}
                {!setRow && (
                  <div>
                    <div className="flex items-baseline justify-between mx-1 mb-2">
                      <b className="text-[14px] font-extrabold">쿠폰</b>
                      <span className="text-[12px] font-bold text-[#8a8a8a]">보유 {wallet.length}장</span>
                    </div>
                    {wallet.length === 0 && !coupon ? (
                      codeRow(false)
                    ) : (
                      <div className="rounded-[14px] bg-[#f5f5f5]">
                        {coupon ? (
                          <div className="h-[58px] flex items-center gap-2 pl-[18px] pr-2">
                            <button type="button" onClick={toggleCoupons} aria-expanded={showCouponPicker} className="flex-1 min-w-0 h-full flex items-center gap-1.5 text-left">
                              <span className="min-w-0">
                                <b className="block text-[15px] font-extrabold truncate">{coupon.name || "할인 쿠폰"}</b>
                                <small className="block text-[12px] font-bold text-[#8a8a8a] truncate">
                                  {coupon.type === "percent" ? `${coupon.value}% 할인` : `${Number(coupon.value).toLocaleString()} XP 할인`}{couponScopeTail(coupon)}
                                </small>
                              </span>
                            </button>
                            {couponDiscount > 0 && <span className="shrink-0 text-[15px] font-black text-[#e91e3f] tabular-nums">{couponText}</span>}
                            <button type="button" aria-label="쿠폰 빼기" onClick={() => { setCoupon(null); setCouponInput(""); toast("쿠폰 적용을 해제했습니다", "info"); }}
                              className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-[#8a8a8a] hover:bg-[#e8e8e8] hover:text-[#131313] transition-colors">
                              {xIcon}
                            </button>
                          </div>
                        ) : (
                          <button type="button" onClick={toggleCoupons} aria-expanded={showCouponPicker}
                            className="w-full h-[58px] rounded-[14px] hover:bg-[#efefef] flex items-center gap-2 pl-[18px] pr-3 text-left transition-colors">
                            <span className="flex-1 min-w-0 text-[15px] font-bold text-[#8a8a8a] truncate">
                              {usableCoupons > 0 ? <>사용 가능한 쿠폰 <b className="font-extrabold text-[#131313]">{usableCoupons}장</b></> : "쿠폰 코드 입력"}
                            </span>
                            {chevronDown}
                          </button>
                        )}
                        {showCouponPicker && (
                          <div className="co-exp">
                            <div>
                              {wallet.length > 0 && (
                                <div className="border-t border-[#ebebeb] py-1">
                                  {wallet.map((w: any) => {
                                    const on = coupon?.code === w.code;
                                    const wp = w.usable ? walletDisc(w) : null;
                                    return (
                                      <button key={w.id} type="button" disabled={!w.usable} onClick={() => (on ? setShowCouponPicker(false) : pickCoupon(w))}
                                        className={`w-full flex items-center gap-3 px-[18px] py-2.5 text-left transition-colors ${w.usable ? "hover:bg-[#ededed]" : "opacity-45 cursor-not-allowed"}`}>
                                        <span className="flex-1 min-w-0">
                                          <b className={`block text-[13px] font-extrabold truncate ${on ? "text-[#e91e3f]" : ""}`}>{w.name}</b>
                                          <small className="block text-[11px] font-bold text-[#8a8a8a] mt-0.5 break-keep">
                                            {w.usable ? `${w.type === "percent" ? `${w.value}% 할인` : `${Number(w.value).toLocaleString()} XP 할인`}${couponScopeTail(w)}` : w.reason}
                                          </small>
                                        </span>
                                        {wp && <span className="shrink-0 text-[13px] font-black text-[#e91e3f] tabular-nums">−{wp.couponScope === "point" ? `${(wp.discount / POINT_RATE).toLocaleString()} 빙옥` : `${wp.discount.toLocaleString()} XP`}</span>}
                                        {on && (
                                          <svg className="w-4 h-4 shrink-0 text-[#e91e3f]" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                              <div className={`px-2.5 pb-2.5 ${wallet.length > 0 ? "pt-1" : "pt-0 border-t border-[#ebebeb]"}`}>
                                {wallet.length === 0 && <div className="h-2.5" />}
                                {codeRow(true)}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    {couponIdle && (
                      <p className="mt-2 mx-1 text-[12px] font-bold text-[#d01634]">{plan.couponReject ? plan.couponReject.replace(/\.$/, "") : plan.couponScope === "xp" ? "XP로 결제할 때 적용됩니다" : "빙옥으로 결제할 때 적용됩니다"}</p>
                    )}
                    {couponMsg && !showCouponPicker && !(wallet.length === 0 && !coupon) && <p className={`mt-2 mx-1 text-[12px] font-bold ${couponMsgOk ? "text-[#3f7a35]" : "text-[#d01634]"}`}>{couponMsg}</p>}
                  </div>
                )}

                {/* 📌 빙옥 — 포인트처럼(운영자 11/14 "빙옥은 포인트 개념"): 쓸 만큼 입력 + 전액 사용. 나머지는 XP 로. 빙옥 전용 상품만 있으면 고를 게 없어 감춘다 */}
                {hasMix && (
                  <div className={setRow ? "" : "mt-[18px]"}>
                    <div className="flex items-baseline justify-between mx-1 mb-2">
                      <label htmlFor="checkout-point" className="text-[14px] font-extrabold">빙옥</label>
                      <span className="text-[12px] font-bold text-[#8a8a8a] tabular-nums">보유 {(myPoint ?? 0).toLocaleString()}</span>
                    </div>
                    <div onMouseDown={(e) => { const t = e.target as HTMLElement; if (t === pointRef.current || t.closest("button")) return; e.preventDefault(); focusPoint(); }}
                      className={`h-[58px] rounded-[14px] bg-[#f5f5f5] flex items-center gap-2 pl-[18px] pr-2.5 cursor-text transition-shadow focus-within:shadow-[inset_0_0_0_1.5px_#131313] ${maxPoint === 0 ? "opacity-60" : ""}`}>
                      <input id="checkout-point" ref={pointRef} type="text" inputMode="numeric" autoComplete="off"
                        value={usePoint ? String(usePoint) : ""} placeholder="0"
                        onChange={(e) => inputPoint(e.target.value)} disabled={maxPoint === 0}
                        className="flex-1 min-w-0 bg-transparent text-right text-[19px] font-black tabular-nums outline-none placeholder:text-[#bdbdbd] disabled:cursor-not-allowed" />
                      <span className="text-[14px] font-bold text-[#8a8a8a] mr-1">빙옥</span>
                      <button type="button" disabled={maxPoint === 0}
                        onClick={() => {
                          setPointUse(maxPoint > 0 && usePoint === maxPoint ? 0 : maxPoint);
                          if (window.matchMedia?.("(pointer: fine)").matches) requestAnimationFrame(focusPoint);
                        }}
                        className={`co-press shrink-0 h-[38px] px-3.5 rounded-[10px] text-[13px] font-extrabold transition-colors disabled:cursor-not-allowed ${
                          maxPoint > 0 && usePoint === maxPoint ? "bg-[#131313] text-white" : "bg-white text-[#131313] shadow-[inset_0_0_0_1px_#e0e0e0] hover:shadow-[inset_0_0_0_1px_#131313]"
                        }`}>
                        전액 사용
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 오른쪽 — 결제 금액(PC 는 따라 내려온다) */}
          <div className="mt-3 md:mt-4 lg:mt-0 lg:ml-5 lg:w-[384px] lg:shrink-0 lg:sticky lg:top-24">
            <div className={`${box} co-rise`} style={{ animationDelay: "160ms" }} onAnimationEnd={endRise}>
              {receipt}
              <div className="hidden lg:block">
                {fail && <div className="mt-5 -mb-2.5"><FailBanner key={fail.key} msg={fail.msg} onClose={() => setFail(null)} /></div>}
                {agreeBlock(false)}
                {payArea}
              </div>
              {noteEl}
            </div>
          </div>
        </div>
      </section>

      {/* 폰 결제 띠 — 전체 동의 + 결제 단추가 늘 손 닿는 곳에. 실패 배너도 여기(단추 바로 위) */}
      <div className="lg:hidden fold:hidden fixed inset-x-0 bottom-0 railr:right-[62px] z-[90] bg-white text-[#131313] rounded-t-[20px] shadow-[0_-1px_0_#ededed] px-3 pt-2.5 pb-[calc(14px+env(safe-area-inset-bottom))]">
        {fail && <FailBanner key={fail.key} msg={fail.msg} onClose={() => setFail(null)} />}
        {agreeBlock(true)}
        {payArea}
      </div>

      {/* 📌 2026-11-15 운영자 "모바일에서는 결제시 해당 부분(푸터) 안 보이게" — 결제 띠가 붙는 폭(lg 아래)에선 푸터를 빼고, 결제 띠 높이(≈140px)만큼만 아래 자리를 남긴다(본문 pb-12 + 104px = 마지막 카드가 띠 위 12px) */}
      <div className="hidden lg:block"><ArcticFooter /></div>
      <div aria-hidden className="lg:hidden fold:hidden h-[calc(104px+env(safe-area-inset-bottom))]" />

      {/* 결제 완료 — 상점으로 · 인벤토리 보기(그 자리 팝업) */}
      {/* 📌 2026-12-20 이벤트 코인(가상 상품 eventCoin)만 산 결제는 둘째 단추가 이벤트 창 상점 탭으로 — 코인은 인벤토리에 안 들어간다 */}
      {done && (done.rows.length > 0 && done.rows.every((r) => (r.item as { eventCoin?: unknown } | undefined)?.eventCoin)
        ? <DoneModal snap={done} onShop={() => router.push("/arctic")} onInventory={() => router.push("/level?event=xs")} nextLabel="이벤트 창 열기" />
        : <DoneModal snap={done} onShop={() => router.push("/arctic")} onInventory={() => setInvOpen(true)} />)}
      <InventoryPopup open={invOpen} onClose={() => setInvOpen(false)} />
    </div>
  );
}
