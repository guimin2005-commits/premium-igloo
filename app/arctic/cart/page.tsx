"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import ArcticStoreBar from "../ArcticStoreBar";
import CardArt from "../CardArt";
import { basePrice, salePrice, durationLabel, isPointOnly, isDual, payView, altPointOf, isTimed, priceText, shownPrice, priceUnit, perkPrice } from "@/lib/shopPricing";
import { isUnitSale, maxPerOrderOf, qtyCapOf } from "@/lib/unitSale";
import { planPayment } from "@/lib/shopPay";
import { itemTypeColor } from "@/lib/items";
import ArcticDock from "../ArcticDock";
import ArcticDockFold from "../ArcticDockFold";
import ArcticFooter from "../ArcticFooter";
import { isRenewal } from "../owned";
import { isBundle } from "@/lib/bundle";
import { categoryLabelOf, itemShortName } from "../ProductCard";
import { CART_KEY, CHECKOUT_KEY, readShopList, writeShopList, useShopUid, useShopGuess, setCheckoutFrom } from "../shopStore";
import { useGuestShopLogin } from "../useGuestShopLogin";
import { saleNotStarted, inSaleWindow } from "@/lib/saleWindow";
import { useAdminView } from "../../components/AdminView";
import { CartSkeleton } from "../skeletons/Cart";
import EmptyShelf from "../EmptyShelf";
import { toast as showToast, toastKindOf, type ToastKind } from "../../components/Toast";
import { Roll } from "../checkout/BuyFx";
import { playTone } from "@/lib/sfx";

// 장바구니에서 빼는 소리 — 상품 카드의 빼기(../ProductCard sfxCartOut)와 같은 내리는 두 음
const sfxCartOut = () => { playTone(523, 0.06, "sine", 0.025); setTimeout(() => playTone(349, 0.08, "sine", 0.025), 90); };
// 되돌리기 — 상품 카드의 담기(../ProductCard sfxCartIn)와 같은 올리는 두 음
const sfxCartIn = () => { playTone(392, 0.06, "sine", 0.03); setTimeout(() => playTone(587, 0.08, "sine", 0.03), 90); };
const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
// 📌 2026-11-14 빼는 줄은 접히며(높이 · 투명도 0.2s) 빠진다 — 바로 빠지면 아래 줄이 툭 튀어 올라왔다. 다 접힌 뒤 장바구니에서 지운다
const CART_CSS = `
.cart-row{display:grid;grid-template-rows:1fr;transition:grid-template-rows .2s cubic-bezier(.4,0,.2,1),opacity .2s ease}
.cart-row>div{min-height:0}
.cart-row.is-leaving{grid-template-rows:0fr;opacity:0;pointer-events:none}
.cart-row.is-leaving>div{overflow:hidden}
@media (prefers-reduced-motion:reduce){.cart-row{transition:none}}
`;
const LEAVE_MS = 200;
// PC 요약 줄 — 결제 화면(../checkout li · after)과 같은 모양
const sumLine = (label: string, value: React.ReactNode, red = false) => (
  <div className="flex justify-between gap-3 py-1.5"><span className="text-[#5a5a5a] shrink-0">{label}</span><b className={`font-extrabold tabular-nums text-right ${red ? "text-[#e91e3f]" : ""}`}>{value}</b></div>
);
const sumAfter = (label: string, from: number, to: number) => (
  <div className="flex justify-between items-center gap-3 py-1">
    <span className="text-[#8a8a8a] shrink-0">{label}</span>
    <b className="font-extrabold tabular-nums text-right">{from.toLocaleString()}<i className="not-italic font-bold text-[#bdbdbd] mx-1.5">→</i>{to.toLocaleString()}</b>
  </div>
);
// 📌 2026-11-15 체크 — 결제 화면(../checkout tick)과 같은 둥근 22px: 고르면 빨강, 안 고르면 회색(흰 ✓ 는 늘 보인다)
const cartTick = (on: boolean) => (
  <span aria-hidden className={`w-[22px] h-[22px] rounded-full flex items-center justify-center shrink-0 transition-colors ${on ? "bg-[#e91e3f]" : "bg-[#d6d6d6]"}`}>
    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" strokeWidth={3.6} stroke="#fff"><path strokeLinecap="round" strokeLinejoin="round" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
  </span>
);
// 처음 한 번 떠오른 뒤에는 class 를 뗀다(transform 이 남지 않게)
const endIn = (e: React.AnimationEvent<HTMLElement>) => { if (e.target === e.currentTarget) e.currentTarget.classList.remove("ux-in"); };

// 📌 장바구니 페이지 — 담은 상품 확인·삭제 후 주문서로 이동
export default function CartPage() {
  const { status } = useSession();
  // 📌 관리자로 보는 중일 때만 숨김 · 판매 종료 상품까지(?all=1) — 「유저 화면으로 보기」면 유저처럼 빠지고 토스트 한 번
  const { admin: isAdmin } = useAdminView();

  const [cart, setCart] = useState<{ itemId: string; qty: number; days?: number }[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [myXp, setMyXp] = useState<number | null>(null);
  const [myPoint, setMyPoint] = useState(0);
  const [shopPct, setShopPct] = useState(0); // 내 ARCTIC 할인 %(아이템 효과 shopDiscount) — 결제 화면과 같은 perkPrice 로 합계에서 깎는다
  // 내 구매 — 기간제를 가진 상품을 기간제로 담았으면 '연장'으로 표시한다 (owned.ts)
  const [orders, setOrders] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // 📌 2026-11-14 상품 목록을 못 받았으면 「비어 있습니다」 대신 「불러오지 못했습니다」 + 다시 시도(담긴 것은 그대로 — 아래 정리는 validIds 가 있을 때만 돈다)
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const retry = () => { setLoadFailed(false); setIsLoading(true); setReloadKey((k) => k + 1); };

  // 📌 2026-10-04 로그인 전 — 빈 장바구니 위에 로그인 창(ARCTIC · 구매), 닫으면 상점 메인으로 (../useGuestShopLogin)
  useGuestShopLogin();

  // 저장된 장바구니를 먼저 읽고, 그 뒤부터만 저장한다
  //    📌 2026-10-04 계정마다(../shopStore) — 읽은 계정과 지금 계정이 같을 때만 저장한다
  const { uid: shopUid, ready: shopReady } = useShopUid();
  const [shopOwner, setShopOwner] = useState<string | null>(null);
  const cartLoaded = shopOwner !== null;
  // 📌 세션을 받기 전 뼈대 줄 수 · 제목 수 — 마지막 계정의 장바구니(../shopStore useShopGuess). 없으면 3줄 · 수 없음
  const cartGuess = useShopGuess(CART_KEY);
  useEffect(() => {
    if (!shopReady) return;
    setCart(readShopList(CART_KEY, shopUid));
    setShopOwner(shopUid);
  }, [shopUid, shopReady]);
  useEffect(() => {
    if (shopOwner === null || shopOwner !== shopUid) return;
    writeShopList(CART_KEY, shopUid, cart);
  }, [cart, shopOwner, shopUid]);

  // 📌 장바구니 정리 기준 — 상품 목록을 제대로 받아 왔을 때의 id 들. 받기 전·실패면 null
  const [validIds, setValidIds] = useState<Set<string> | null>(null);

  useEffect(() => {
    if (status === "loading") return;
    Promise.all([
      fetch(`/api/shop/items${isAdmin ? "?all=1" : ""}`, { cache: "no-store" }).then((r) => r.json()).catch(() => null),
      fetch("/api/xp/me", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
      fetch("/api/shop/purchase", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
    ]).then(([it, me, ord]) => {
      const ok = !!it?.success && Array.isArray(it?.data);
      const list = ok ? it.data : [];
      setItems(list);
      setLoadFailed(!ok);
      // 📌 세트(lib/bundle.js)는 장바구니에 둘 수 없다(바로 구매만) — 기준에서 빼 두면 아래 정리가 담겨 있던 세트를 뺀다
      if (ok) setValidIds(new Set(list.filter((i: { type?: string }) => !isBundle(i)).map((i: { _id: string }) => String(i._id))));
      if (me?.success) { setMyXp(me.data.xp); setMyPoint(me.data.point || 0); setShopPct(Number(me.data.perks?.shopDiscount) || 0); }
      setOrders(Array.isArray(ord?.data) ? ord.data : []);
    }).finally(() => setIsLoading(false));
  }, [status, isAdmin, reloadKey]);

  // 📌 목록에 없는(삭제·숨김) 상품 · 같은 상품 중복은 장바구니에서 뺀다 — 목록엔 없는데 배지만 "1" 로 남던 원인.
  //    목록을 제대로 받았을 때만 정리한다 (실패로 장바구니를 날리지 않게). 저장은 위 저장 effect 가 한다.
  //    수량은 1개 단위 상품만 1 ~ min(1회 최대, 재고) — 1개 단위가 꺼졌거나 1회 최대가 줄었으면 거기에 맞춰 줄인다(lib/unitSale.js)
  useEffect(() => {
    if (!cartLoaded || !validIds) return;
    setCart((prev) => {
      const seen = new Set<string>();
      let changed = false;
      const next = prev.filter((c) => {
        if (!c || !validIds.has(String(c.itemId)) || seen.has(String(c.itemId))) return false;
        seen.add(String(c.itemId));
        return true;
      }).map((c) => {
        const it = items.find((i) => String(i._id) === String(c.itemId));
        const q = Math.floor(Number(c.qty) || 1);
        const fit = isUnitSale(it) ? Math.min(Math.max(1, qtyCapOf(it)), Math.max(1, q)) : 1;
        if (fit === c.qty) return c;
        changed = true;
        return { ...c, qty: fit };
      });
      return next.length === prev.length && !changed ? prev : next;
    });
  }, [cartLoaded, validIds, items]);

  // 알림 — 공용 토스트(위 가운데 한 줄 · ARCTIC layout)
  const flash = (t: string, kind: ToastKind = toastKindOf(t)) => showToast(t, kind);
  // 📌 판매가 끝났거나 목록에서 빠진 상품은 위 정리가 장바구니에서 뺀다 — 말없이 사라지지 않게 한 번 알린다(불러올 때 한 번 · 뺀 것이 있을 때만).
  //    정리 전 장바구니(이 그림의 cart)에서 목록에 없는 상품 수를 센다 — 중복 줄 · 담을 수 없는 세트(목록엔 있다)는 세지 않는다
  const goneNoted = useRef(false);
  useEffect(() => {
    if (!cartLoaded || !validIds || goneNoted.current) return;
    goneNoted.current = true;
    const listed = new Set(items.map((i) => String(i._id)));
    const gone = new Set(cart.filter((c) => c && !listed.has(String(c.itemId))).map((c) => String(c.itemId))).size;
    if (gone > 0) flash(`판매가 끝난 상품 ${gone}개를 뺐습니다`);
  }, [cartLoaded, validIds]); // eslint-disable-line react-hooks/exhaustive-deps
  // 1개 단위 수량 조절 — 끝에 닿으면 알린다(1회 최대 · 재고)
  const stepQty = (item: any, cur: number, d: number) => {
    const next = cur + d;
    if (next < 1) return;
    const cap = Math.max(1, qtyCapOf(item));
    if (next > cap) return flash(item.stock >= 0 && item.stock < next ? (item.stock > 0 ? `재고 ${item.stock}개` : "품절") : `한 번에 ${maxPerOrderOf(item)}개까지`, "err");
    setCart((prev) => prev.map((c) => (c.itemId === item._id ? { ...c, qty: next } : c)));
  };

  const rows = useMemo(
    () => cart.map((c) => ({ ...c, item: items.find((i) => i._id === c.itemId) })).filter((r) => r.item && !isBundle(r.item)),
    [cart, items]
  );

  // 📌 판매 종료 줄 — 관리자만 보인다(관리자는 ?all=1 로 받아 끝난 상품도 목록에 있다). 결제 화면은 판매 중 목록으로 받아 이 줄을 뺀다 —
  //    여기서도 고르기 · 합계에서 빼고 「판매 종료」 딱지만 단다(삭제는 그대로)
  const buyable = rows.filter((r) => inSaleWindow(r.item));

  // 📌 결제할 상품만 골라서 진행 — 기본은 전체 선택(판매 종료 줄은 빼고)
  //    📌 2026-11-14 null = 전체 선택 — 예전엔 빈 목록으로 한 번 그린 뒤 effect 가 채워, 합계(이제 굴러가는 숫자)가 매번 0 에서 굴러 올라갔다.
  //       줄 수가 바뀌면 예전처럼 다시 전체 선택
  const [selectedRaw, setSelected] = useState<string[] | null>(null);
  useEffect(() => { setSelected(null); }, [rows.length]);
  const selected = selectedRaw ?? buyable.map((r) => r.itemId);

  const pickedRaw = buyable.filter((r) => selected.includes(r.itemId));
  // 📌 값이 둘인 상품(lib/shopPricing isDual) — XP · 빙옥 중 하나로만. 합계는 낼 수 있는 쪽(둘 다 되면 XP)으로 보이고, 고르는 건 결제 화면에서(같은 기본값)
  const hasDual = pickedRaw.some((r) => isDual(r.item));
  const planBy = (by: "xp" | "point", pointUse: number | "max" = 0) =>
    planPayment({
      lines: pickedRaw.map((r) => ({ ...r, item: payView(r.item, by) })).flatMap((r) => Array.from({ length: r.qty }, () => ({ price: perkPrice(r.item, salePrice(r.item, r.days), shopPct), pointOnly: isPointOnly(r.item), xpOnly: !!r.item.xpOnly }))),
      pointUse, pointBalance: myPoint,
    });
  const okBy = (by: "xp" | "point") => { const m = planBy(by, "max"); return myXp != null && m.point <= myPoint && m.chargedXp <= myXp; };
  const payBy: "xp" | "point" = hasDual && !okBy("xp") && okBy("point") ? "point" : "xp";
  const picked = hasDual ? pickedRaw.map((r) => ({ ...r, item: payView(r.item, payBy) })) : pickedRaw;
  const allChecked = buyable.length > 0 && picked.length === buyable.length;
  const toggleOne = (id: string) =>
    setSelected(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const toggleAll = () => setSelected(allChecked ? [] : null);

  // 정가 합 — 줄마다 고른 기간의 정가(무제한이면 무제한 옵션 값). 결제 화면과 같은 basePrice
  //    📌 빙옥 전용 줄은 따로 — 일반 줄은 XP 로, 빙옥 전용 줄은 빙옥으로 합친다(lib/shopPay planPayment — 결제 화면 · 서버와 같은 계산)
  const normal = picked.filter((r) => !isPointOnly(r.item));
  const listTotal = normal.reduce((n, r) => n + basePrice(r.item, r.days) * r.qty, 0);
  const plan = planBy(payBy);
  const planMax = planBy(payBy, "max"); // 빙옥을 섞을 수 있는 만큼 다 섞었을 때 — 모자라는지 여기서 본다
  const poLabel = hasDual && payBy === "point" ? "빙옥 결제" : "빙옥 전용";
  const total = plan.normalTotal;
  // ARCTIC 할인 몫 — 일반 줄(XP) · 빙옥 줄(빙옥). 상품 할인과 따로 한 줄
  const cutOf = (r: (typeof picked)[number]) => { const s = salePrice(r.item, r.days); return (shownPrice(r.item, s) - shownPrice(r.item, perkPrice(r.item, s, shopPct))) * r.qty; };
  const perkXp = normal.reduce((n, r) => n + cutOf(r), 0);
  const perkPoint = picked.filter((r) => isPointOnly(r.item)).reduce((n, r) => n + cutOf(r), 0);
  const perkText = [perkXp > 0 ? `−${perkXp.toLocaleString()} XP` : "", perkPoint > 0 ? `−${perkPoint.toLocaleString()} 빙옥` : ""].filter(Boolean).join(", ");
  const discount = listTotal - total - perkXp;
  const poPoint = plan.pointOnlyPoint;
  const hasPO = picked.some((r) => isPointOnly(r.item));
  // 빙옥 전용 몫이 보유 빙옥보다 크면 결제할 수 없다
  const pointShort = myXp != null && poPoint > myPoint;
  // 빙옥을 결제 화면에서 섞어 쓸 수 있다 — XP 만으로 모자라도 (빙옥 전용 몫을 뺀) 빙옥까지 합쳐 되면 결제로 보낸다
  const enoughXp = myXp != null && !pointShort && planMax.chargedXp <= myXp;
  const canCheckout = picked.length > 0 && enoughXp;
  const shortXp = picked.length > 0 && myXp != null && !pointShort && !enoughXp ? Math.max(0, planMax.chargedXp - myXp) : 0;

  // 선택한 항목만 결제로 넘긴다 (나머지는 장바구니에 남는다)
  const goCheckout = () => {
    writeShopList(CHECKOUT_KEY, shopUid, picked.map((r) => ({ itemId: r.itemId, qty: r.qty, days: r.days || 0 })));
    setCheckoutFrom({ href: "/arctic/cart", label: "장바구니" }); // 결제 화면 「‹ 장바구니」(../shopStore)
  };

  // 📌 2026-11-14 빼기 — 줄이 접히며 빠지고(위 CART_CSS) 내리는 소리 + 짧은 토스트(카드에서 뺄 때와 같은 결). 합계는 굴러서 바뀐다(Roll)
  const [leaving, setLeaving] = useState<string[]>([]);
  // 📌 2026-11-14 지운 줄 되돌리기(운영자 「장바구니에서 삭제 후 스낵바로 되돌리기」) — 지우기 직전 목록을 찍어 두고, 토스트의 「되돌리기」로
  //    빠진 줄만 원래 순서 자리로 다시 넣는다(그 사이 새로 담은 줄은 그대로 뒤에). 저장소는 cart 가 바뀌면 위 효과가 다시 쓴다
  const restoreRows = (snap: typeof cart, ids: string[] | null) => {
    setCart((cur) => {
      const back = snap.filter((c) => (ids ? ids.includes(c.itemId) : true) && !cur.some((x) => x.itemId === c.itemId));
      if (!back.length) return cur;
      const merged = snap.filter((c) => back.includes(c) || cur.some((x) => x.itemId === c.itemId)).map((c) => cur.find((x) => x.itemId === c.itemId) || c);
      return [...merged, ...cur.filter((x) => !snap.some((c) => c.itemId === x.itemId))];
    });
    sfxCartIn();
  };
  const dropRows = (ids: string[], msg: string, strong?: string, all = false) => {
    const gone = ids.filter((id) => !leaving.includes(id));
    if (!gone.length) return;
    sfxCartOut();
    const snap = cart;
    showToast(msg, "cart", { ...(strong ? { strong } : {}), action: { label: "되돌리기", onClick: () => restoreRows(snap, all ? null : gone) } });
    // 전체 비우기는 예전처럼 저장된 목록을 통째로 비운다(화면에 안 보이는 줄까지)
    const drop = () => setCart((prev) => (all ? [] : prev.filter((c) => !gone.includes(c.itemId))));
    if (reducedMotion()) return drop();
    setLeaving((prev) => [...prev, ...gone]);
    setTimeout(() => {
      drop();
      setLeaving((prev) => prev.filter((id) => !gone.includes(id)));
    }, LEAVE_MS);
  };
  const qtyOf = (ids: string[]) => rows.filter((r) => ids.includes(r.itemId)).reduce((n, r) => n + (r.qty || 1), 0);
  const removeItem = (itemId: string) => {
    const row = rows.find((r) => r.itemId === itemId);
    const name = row ? itemShortName(row.item) : "";
    dropRows([itemId], name ? `${name} 상품을 장바구니에서 삭제했습니다` : "장바구니에서 삭제했습니다", name || undefined);
  };
  const removeSelected = () => {
    const ids = rows.filter((r) => selected.includes(r.itemId)).map((r) => r.itemId);
    dropRows(ids, `선택한 상품 ${qtyOf(ids)}개를 뺐습니다`);
  };
  const clearCart = () => dropRows(rows.map((r) => r.itemId), "장바구니를 비웠습니다", undefined, true);

  // 📌 로딩 뼈대(2026-11-01) — 다 불러온 화면과 같은 틀(../skeletons/Cart.tsx). 경로 줄 · 푸터 · 독도 같은 자리에 세워 다 불러와도 안 튄다.
  //    줄 수는 저장된 장바구니 수(읽기 전이면 3줄 · 비었으면 빈 장바구니 판). 경로 줄 개수는 저장소 값(cartCount 없이)
  if (status === "loading" || isLoading) {
    return (
      <div className="rail-bleed w-full flex-1 bg-[#f2f2f2] lg:bg-white fold:bg-white text-[#131313] min-h-screen">
        <ArcticStoreBar crumbs={[{ label: "장바구니" }]} active="cart" />
        <CartSkeleton rows={cartLoaded ? cart.length : cartGuess?.rows} count={cartLoaded ? cart.reduce((n, c) => n + (c.qty || 1), 0) : cartGuess?.qty} />
        {/* 📌 2026-11-15 운영자 "찜, 장바구니에서 푸터가 보이는 점이 별로" — 결제 띠가 붙는 폭(lg 아래)에선 푸터를 빼고, 띠(독 몫 포함 ≈136px)가 본문 끝(pb-24)을 가리지 않게 모자란 만큼만 남긴다 */}
        <div className="hidden lg:block"><ArcticFooter /></div>
        {(cartLoaded ? cart.length : cartGuess?.rows ?? 3) > 0 && <div aria-hidden className="md:hidden h-[calc(52px+env(safe-area-inset-bottom))]" />}
        {(cartLoaded ? cart.length : cartGuess?.rows ?? 3) === 0 && <ArcticDock />}
      </div>
    );
  }

  // 개수는 화면에 보이는 줄 기준 — 저장소 원본을 세면 목록에 없는 상품까지 센다. 목록을 못 받았으면 저장소 값(넘기지 않음)
  const shownCount = loadFailed ? undefined : rows.reduce((n, r) => n + (r.qty || 1), 0);
  const pickedQty = picked.reduce((n, r) => n + (r.qty || 1), 0);
  const payLabel = picked.length === 0 ? "상품을 선택해주세요" : pointShort ? "빙옥이 부족합니다" : !enoughXp ? "XP가 부족합니다" : "결제하러 가기";
  const payCls = canCheckout ? "bg-[#e91e3f] text-white hover:bg-[#d01634]" : "bg-[#f2f2f2] text-[#a3a3a3] cursor-not-allowed";
  const onPay = (e: React.MouseEvent) => { if (!canCheckout) { e.preventDefault(); return; } goCheckout(); };
  const showBar = !loadFailed && rows.length > 0;

  return (
    // 📌 2026-11-15 운영자 "모바일의 결제창 적용 디자인처럼 장바구니도 둥근 모서리 디자인" — lg 아래는 연회색 바탕 위 둥근 흰 카드(../checkout 과 같은 결 · 테 없음)
    // 📌 2026-11-15 운영자 "장바구니 PC 버전은 UI가 별로 변화한 게 없는데 · 결제탭이랑 딴판" → 시안(.claude/mockups/arctic-buy/cartpc/sheet-cart-pc.png) 「ㄱ」:
    //    PC(lg~)는 결제 화면 PC 와 같은 결 — 흰 바탕 · 왼쪽은 선으로만 나눔(상자 없음) · 오른쪽 둥근 테 상자 하나(결제 금액 · 따라 내려옴, 폭 384).
    //    체크는 결제 화면의 둥근 체크(폰도), 줄 아무 데나 누르면 선택(이름만 상세로 가는 링크) · 안 고른 줄은 흐리게(회색 칸 대신)
    <div className="rail-bleed w-full flex-1 bg-[#f2f2f2] lg:bg-white fold:bg-white text-[#131313] min-h-screen">
      <style href="arctic-cart-row" precedence="default">{CART_CSS}</style>
      <ArcticStoreBar crumbs={[{ label: "장바구니" }]} active="cart" cartCount={shownCount} />
      {/* 📌 뼈대 → 내용은 처음 한 번 4px 떠오르며(ux-in) */}
      <section className="ux-in fold-pc arc-cart-fold max-w-5xl mx-auto px-3 md:px-6 pt-8 lg:pt-9 pb-24" onAnimationEnd={endIn}>

        <div className="flex items-baseline justify-between gap-4 mb-5 md:mb-8 lg:mb-6 px-2 md:px-0">
          <h1 className="text-3xl md:text-4xl lg:text-[32px] lg:leading-10 font-black tracking-tighter">
            {/* 개수는 수량 합 — 위 장바구니 배지와 같은 기준 */}
            장바구니 {!loadFailed && rows.length > 0 && <span className="text-[#e91e3f]">{shownCount}</span>}
          </h1>
        </div>

        {loadFailed ? (
          <div role="alert" className="py-24 flex flex-col items-center text-center break-keep">
            <p className="text-[15px] font-black text-[#131313]">불러오지 못했습니다</p>
            <button type="button" onClick={retry}
              className="mt-5 h-10 px-5 inline-flex items-center rounded-full border border-[#e0e0e0] bg-white hover:border-[#131313] text-[13px] font-bold text-[#131313] transition-colors">
              다시 시도
            </button>
          </div>
        ) : rows.length === 0 ? (
          <EmptyShelf icon="cart" title="장바구니가 비어 있습니다" />
        ) : (
          // PC 는 결제 화면처럼 왼쪽(flex-1) + 오른쪽 384 — 사이 20(ml-5). 폰 · 태블릿은 세로로 쌓고 사이 12(mt-3, flex-col gap 은 쓰지 않는다)
          <div className="lg:flex lg:items-start">
            {/* 좌 — 담은 상품 */}
            <div className="lg:flex-1 lg:min-w-0">
              {/* 전체 선택 — 폰은 흰 카드, PC 는 상자 없이 아래 선만 */}
              <div className="flex items-center justify-between px-4 md:px-5 py-[15px] mb-3 bg-white rounded-[20px] lg:bg-transparent lg:rounded-none lg:px-0 lg:pt-1 lg:pb-3.5 lg:mb-0 lg:border-b lg:border-[#ededed]">
                {/* 누르는 칸은 높이 40px(위아래 -9px 로 줄 높이는 그대로) */}
                <button type="button" role="checkbox" aria-checked={allChecked} onClick={toggleAll}
                  className="flex items-center gap-2.5 py-[9px] -my-[9px] text-[12px] lg:text-[14px] font-bold lg:font-extrabold text-[#131313]">
                  {cartTick(allChecked)}
                  전체 선택 <span className="text-[#8a8a8a] font-medium lg:font-bold tabular-nums"><span className="lg:hidden">(</span>{picked.length}/{buyable.length}<span className="lg:hidden">)</span></span>
                </button>
                <div className="flex items-center gap-3 lg:gap-4">
                  {/* 글자 단추는 누르는 칸만 위아래로 넓힌다(after — 모양 · 자리는 그대로) */}
                  {picked.length > 0 && picked.length < buyable.length && (
                    <button type="button" onClick={removeSelected}
                      className="relative text-[12px] font-bold text-[#8a8a8a] hover:text-[#d01634] transition-colors after:absolute after:-inset-x-1.5 after:-inset-y-3">선택 삭제</button>
                  )}
                  <button type="button" onClick={clearCart}
                    className="relative text-[12px] font-bold text-[#8a8a8a] hover:text-[#d01634] transition-colors after:absolute after:-inset-x-1.5 after:-inset-y-3">전체 비우기</button>
                </div>
              </div>

              {/* 줄 목록 — 폰은 흰 카드 하나, PC 는 상자 없이 줄 사이 선 + 아래 선(결제 화면 주문 상품과 같은 결). PC 마우스를 올린 줄은 연회색 둥근 판(양옆 12px 밖으로) */}
              <div className="bg-white rounded-[20px] overflow-hidden divide-y divide-[#f2f2f2] lg:bg-transparent lg:rounded-none lg:overflow-visible lg:py-1.5 lg:border-b lg:border-[#ededed]">
                {rows.map((r) => {
                  const sp = salePrice(r.item, r.days);
                  const ended = !inSaleWindow(r.item); // 관리자만 — 고를 수 없고 합계에서 빠진다
                  const on = !ended && selected.includes(r.itemId);
                  const list = basePrice(r.item, r.days);
                  const discounted = sp < list;
                  const alt = altPointOf(r.item, sp); // 값이 둘인 상품의 빙옥 값(아니면 0)
                  const renew = isRenewal(orders, r.item, r.days);
                  // 상품 상세 — 기간 상품은 담은 기간으로 연다(상세는 ?days= 가 그 상품의 기간일 때만 받는다)
                  const itemHref = `/arctic/item/${r.itemId}${isTimed(r.item) ? `?days=${r.days || 0}` : ""}`;
                  // 📌 1개 단위 — 줄 값은 판매가 × 수량(빙옥 전용은 1개 값(올림) × 수량 — 결제와 같은 계산).
                  //    값 칸은 1회 최대 수량일 때의 값 폭을 미리 잡아 둔다(보이지 않는 글자) — 수량을 바꿔 자릿수가 늘어도 칸 · 이름이 밀리지 않게
                  const unit = isUnitSale(r.item);
                  const q = r.qty || 1;
                  const lineText = (xp: number, n: number) => `${(shownPrice(r.item, xp) * n).toLocaleString()} ${priceUnit(r.item)}`;
                  const capQ = unit ? Math.max(1, qtyCapOf(r.item)) : 1;
                  // 값 — 숫자 크게 + 단위 작게(결제 화면 주문 상품과 같은 모양). 정가 취소선은 값 아래에 띄워 줄 높이를 바꾸지 않는다(PC)
                  const amount = (n: number) => (
                    <>{n.toLocaleString()}<small className="ml-0.5 text-[12px] font-extrabold text-[#8a8a8a]">{priceUnit(r.item)}</small></>
                  );
                  // 줄 합계(1회 최대 폭을 미리 잡은 칸) · 수량 조절 — PC 는 오른쪽 칸, 폰은 아래 한 줄(아래 참고)에 같은 것을 둔다
                  const lineTotal = unit && (
                    <>
                      <div className="grid justify-items-end text-base lg:text-[16px] font-black text-[#131313] tabular-nums">
                        <span aria-hidden className="col-start-1 row-start-1 invisible">{lineText(sp, capQ)}</span>
                        <span className="col-start-1 row-start-1">{lineText(sp, q)}</span>
                      </div>
                      {discounted && <div className="text-[11px] lg:text-[10px] text-[#8a8a8a] lg:text-[#a3a3a3] line-through tabular-nums">{lineText(list, q)}</div>}
                    </>
                  );
                  // 수량 조절 — 폭 고정(숫자 칸 w-7, 99까지 두 자리)
                  const stepper = unit && (
                    <span className="inline-flex items-center h-7 rounded-full border border-[#ededed] bg-white overflow-hidden">
                      <button type="button" onClick={() => stepQty(r.item, q, -1)} aria-label="수량 빼기"
                        className={`w-7 h-7 flex items-center justify-center transition-colors ${q <= 1 ? "text-[#d4d4d4] cursor-default" : "text-[#131313] hover:bg-[#f2f2f2]"}`}>
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" aria-hidden><path strokeLinecap="round" d="M5 12h14" /></svg>
                      </button>
                      <span className="w-7 text-center text-[12px] font-black tabular-nums">{q}</span>
                      <button type="button" onClick={() => stepQty(r.item, q, 1)} aria-label="수량 더하기"
                        className={`w-7 h-7 flex items-center justify-center transition-colors ${q >= capQ ? "text-[#d4d4d4]" : "text-[#131313] hover:bg-[#f2f2f2]"}`}>
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" aria-hidden><path strokeLinecap="round" d="M12 5v14M5 12h14" /></svg>
                      </button>
                    </span>
                  );
                  // 📌 2026-11-15 줄 아무 데나 누르면 선택 — 단추(체크 · ✕ · 수량) · 링크(이름)는 제 일만 한다. 판매 종료 줄은 고를 수 없다
                  const onRow = (e: React.MouseEvent) => {
                    if (ended || (e.target as HTMLElement).closest("button, a")) return;
                    toggleOne(r.itemId);
                  };
                  // 안 고른 줄은 흐리게 — 체크 · ✕ 는 그대로(다시 고르거나 뺄 수 있게 또렷하게)
                  const dim = `transition-opacity duration-200 ${on ? "" : "opacity-[.42]"}`;
                  return (
                    // 📌 flex-wrap(폰만) — 1개 단위 줄은 합계 · 수량 조절을 아래 한 줄(basis-full)로 내린다. 오른쪽 칸에 두면 1회 최대 폭을
                    //    잡은 합계 칸이 375px 에서 이름을 두세 글자로 줄인다. PC(sm~)는 한 줄 그대로
                    //    바깥 두 겹(cart-row)은 뺄 때 접히는 칸(위 CART_CSS)
                    <div key={r.itemId} className={`cart-row${leaving.includes(r.itemId) ? " is-leaving" : ""}`}>
                    <div>
                    <div onClick={onRow}
                      className={`group/row relative p-4 sm:p-5 lg:py-3.5 lg:px-3 lg:-mx-3 lg:rounded-2xl flex flex-wrap sm:flex-nowrap gap-3.5 sm:gap-4 lg:gap-3.5 items-center transition-colors ${ended ? "" : "cursor-pointer lg:hover:bg-[#f7f7f7]"}`}>
                      {/* 체크 — 보이는 동그라미는 22px, 누르는 칸은 40px(바깥 -9px 로 줄 자리는 그대로) */}
                      <button type="button" role="checkbox" aria-checked={on} onClick={() => toggleOne(r.itemId)} disabled={ended} aria-label={`${itemShortName(r.item)} 선택`}
                        className="shrink-0 w-10 h-10 -m-[9px] flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed">
                        {cartTick(on)}
                      </button>
                      {/* 썸네일 — 상점 카드와 같은 그림(이미지 없으면 등록 색 + 아이콘). 누르면 줄 선택(상세는 이름으로) */}
                      <div className={`relative w-16 h-16 sm:w-20 sm:h-20 lg:w-14 lg:h-14 rounded-xl bg-[#f2f2f2] overflow-hidden shrink-0 ${dim}`}>
                        <CardArt it={r.item} iconSize={36} />
                      </div>
                      <div className={`flex-1 min-w-0 pr-7 sm:pr-0 ${dim}`}>
                        {/* 📌 칩 = 분류(../ProductCard categoryLabelOf — API categoryLabel, 옛 행은 이름 머리말 → 유형 이름) · 색은 유형 색(lib/items.js). PC 는 이름 아래 회색 한 줄로 */}
                        <span className="lg:hidden inline-block max-w-full truncate whitespace-nowrap align-top h-[18px] px-2 rounded-full text-[11px] leading-[18px] font-black text-white mb-1.5" style={{ backgroundColor: itemTypeColor(r.item.type) }}>
                          {categoryLabelOf(r.item)}
                        </span>
                        <h3 className="text-[15px] sm:text-sm lg:text-[15px] font-bold lg:font-extrabold text-[#131313] truncate flex items-center gap-1.5">
                        <Link href={itemHref} className="truncate hover:underline underline-offset-4">{itemShortName(r.item)}</Link>
                        {/* 기간제를 가진 상품이면 "30일 연장" — 지금 만료 뒤에 이어 붙는다 */}
                        {(r.days ?? 0) > 0 && <span className={`shrink-0 px-1.5 py-0.5 rounded ${renew ? "bg-[#e91e3f]" : "bg-[#131313]"} text-white text-[10px] font-black`}>{durationLabel(r.days)}{renew ? " 연장" : ""}</span>}
                        {ended && <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#a3a3a3] text-white text-[10px] font-black">{saleNotStarted(r.item) ? "판매 예정" : "판매 종료"}</span>}
                      </h3>
                        {/* PC — 분류 · 수량(1개 단위는 개당 값) 회색 한 줄(결제 화면 주문 상품과 같은 줄) */}
                        <p className="hidden lg:flex gap-2 text-[12px] font-bold text-[#8a8a8a] mt-0.5 truncate tabular-nums">
                          <span>{categoryLabelOf(r.item)}</span><span>{unit ? `개당 ${priceText(r.item, sp)}` : `${q}개`}</span>
                        </p>
                        {r.item.description && (
                          <p className="hidden sm:block lg:hidden text-[11px] text-[#8a8a8a] truncate mt-0.5">{r.item.description}</p>
                        )}
                        {/* 폰 — 값은 이름 아래(17px). 1개 단위 상품은 아래 수량 줄이 합계를 맡는다 */}
                        {!unit && (
                          // 값은 한 덩어리(쪼개지지 않게) — 좁으면 정가 취소선만 다음 줄로
                          <div className="sm:hidden mt-1.5 flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
                            <span className="text-[17px] font-black text-[#131313] whitespace-nowrap">{priceText(r.item, sp)}</span>
                            {discounted && <s className="text-[11px] text-[#8a8a8a] whitespace-nowrap">{priceText(r.item, list)}</s>}
                            {alt > 0 && <span className="basis-full text-[12px] font-bold text-[#8a8a8a] whitespace-nowrap">{alt.toLocaleString()} 빙옥</span>}
                          </div>
                        )}
                        {unit && <p className="lg:hidden text-[11px] font-bold text-[#8a8a8a] tabular-nums truncate mt-0.5">개당 {priceText(r.item, sp)}</p>}
                      </div>
                      <div className={`hidden sm:block relative text-right shrink-0 ${dim}`}>
                        {unit ? (
                          <>
                            {lineTotal}
                            <div className="mt-2">{stepper}</div>
                          </>
                        ) : (
                          <>
                            <div className="text-base lg:text-[16px] font-black text-[#131313] tabular-nums">{amount(shownPrice(r.item, sp))}</div>
                            {discounted && <div className="text-[11px] text-[#8a8a8a] line-through tabular-nums lg:absolute lg:right-0 lg:top-full lg:whitespace-nowrap lg:text-[10px] lg:text-[#a3a3a3]">{priceText(r.item, list)}</div>}
                            {alt > 0 && !discounted && <div className="text-[11px] font-bold text-[#8a8a8a] tabular-nums">{alt.toLocaleString()} 빙옥</div>}
                          </>
                        )}
                      </div>
                      {/* 삭제 — sm~ 는 오른쪽 끝 동그란 ✕(32px, 줄에 마우스를 올리면 진해지고 ✕ 위에선 바탕), 폰은 오른쪽 위 ✕(누르는 칸 40px) */}
                      <button type="button" onClick={() => removeItem(r.itemId)} aria-label={`${itemShortName(r.item)} 삭제`}
                        className="hidden sm:flex shrink-0 w-8 h-8 -mr-1 lg:mr-0 lg:ml-1 rounded-full items-center justify-center text-[#bdbdbd] group-hover/row:text-[#5a5a5a] hover:bg-[#ececec] transition-colors">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.4} stroke="currentColor" aria-hidden><path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
                      </button>
                      <button type="button" onClick={() => removeItem(r.itemId)} aria-label={`${itemShortName(r.item)} 삭제`}
                        className="sm:hidden absolute top-1.5 right-1.5 w-10 h-10 flex items-center justify-center text-[#a3a3a3] active:text-[#d01634] transition-colors">
                        <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                      </button>
                      {/* 폰 — 썸네일 줄 아래에 수량 조절(왼쪽, 썸네일과 같은 시작선) · 합계(오른쪽) */}
                      {unit && (
                        <div className={`sm:hidden basis-full min-w-0 flex items-center justify-between gap-3 pl-9 ${dim}`}>
                          <span className="shrink-0">{stepper}</span>
                          <div className="min-w-0 text-right">{lineTotal}</div>
                        </div>
                      )}
                    </div>
                    </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 우 — 요약. 폰 · 태블릿은 흰 카드(주문 요약, 결제는 아래 고정 띠), PC 는 결제 화면 「결제 금액」 상자와 같은 결(따라 내려옴) */}
            <div className="mt-3 lg:mt-0 lg:ml-5 lg:w-[384px] lg:shrink-0 lg:sticky lg:top-24">
              <div className="bg-white rounded-[20px] p-5 md:p-6 lg:px-6 lg:pt-6 lg:pb-[22px] lg:border lg:border-[#ededed]">
                {/* ── 폰 · 태블릿 */}
                <div className="lg:hidden">
                  <h2 className="text-[17px] font-black text-[#131313] mb-4">주문 요약</h2>
                  <div className="space-y-2.5 text-[14px] mb-4">
                    {/* 📌 2026-11-14 합계 숫자는 바뀔 때 굴러간다(../checkout/BuyFx Roll — 결제 화면과 같은 움직임) */}
                    <div className="flex justify-between"><span className="text-[#5a5a5a]">선택한 상품</span><span className="font-bold tabular-nums">{pickedQty}개</span></div>
                    {(!hasPO || normal.length > 0) && (
                      <div className="flex justify-between"><span className="text-[#5a5a5a]">상품 금액</span><span className="font-bold tabular-nums"><Roll value={listTotal} /> XP</span></div>
                    )}
                    {discount > 0 && (
                      <div className="flex justify-between"><span className="text-[#5a5a5a]">상품 할인</span><span className="font-bold text-[#e91e3f] tabular-nums">−<Roll value={discount} /> XP</span></div>
                    )}
                    {/* 빙옥 전용 상품 — 빙옥으로만 결제 (줄마다 보인 값의 합) */}
                    {hasPO && (
                      <div className="flex justify-between"><span className="text-[#5a5a5a]">{poLabel}</span><span className="font-bold tabular-nums"><Roll value={poPoint + perkPoint} /> 빙옥</span></div>
                    )}
                    {perkText && <div className="flex justify-between gap-3"><span className="shrink-0 text-[#5a5a5a]">ARCTIC 할인 {shopPct}%</span><span className="text-right font-bold text-[#e91e3f] tabular-nums">{perkText}</span></div>}
                    <div className="flex justify-between"><span className="text-[#5a5a5a]">보유 XP</span><span className="font-bold tabular-nums">{(myXp ?? 0).toLocaleString()} XP</span></div>
                    {(myPoint > 0 || hasPO) && <div className="flex justify-between"><span className="text-[#5a5a5a]">보유 빙옥</span><span className={`font-bold tabular-nums ${pointShort ? "text-[#d01634]" : ""}`}>{myPoint.toLocaleString()} 빙옥</span></div>}
                  </div>
                  <div className="h-px bg-[#ededed] mb-4"></div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="shrink-0 text-sm font-bold text-[#131313]">{hasPO ? "예상 결제" : "예상 결제 XP"}</span>
                    <span className={`text-right tabular-nums ${enoughXp ? "text-[#131313]" : "text-[#d01634]"}`}>
                      {(!hasPO || normal.length > 0) && <span className="block text-xl font-black"><Roll value={total} /> XP</span>}
                      {hasPO && (
                        <span className={`block ${normal.length > 0 ? "mt-0.5 text-[13px] font-bold" : "text-xl font-black"}`}>
                          {normal.length > 0 ? "+ " : ""}<Roll value={poPoint} /> 빙옥
                        </span>
                      )}
                    </span>
                  </div>
                  {/* 📌 2026-11-15 운영자 점검 2번 — 모자라면 얼마가 모자란지(결제 화면 「부족한 XP」와 같은 빨간 줄). 빙옥을 다 XP 로 바꿔 써도 모자라는 몫 */}
                  {shortXp > 0 && (<div className="mt-3 flex justify-between text-[14px]"><span className="text-[#5a5a5a]">부족한 XP</span><span className="font-bold tabular-nums text-[#d01634]"><Roll value={shortXp} /> XP</span></div>)}
                </div>

                {/* ── PC — 결제 화면 「결제 금액」과 같은 줄 · 큰 숫자 · 점선 아래 결제 뒤 잔액 · 큰 결제 단추 */}
                <div className="hidden lg:block">
                  <h2 className="text-[17px] font-black text-[#131313] mb-2.5">결제 금액</h2>
                  <div className="text-[14px]">
                    {(!hasPO || normal.length > 0) && sumLine("상품 금액", <><Roll value={listTotal} /> XP</>)}
                    {discount > 0 && sumLine("상품 할인", <>−<Roll value={discount} /> XP</>, true)}
                    {hasPO && sumLine(poLabel, <><Roll value={poPoint + perkPoint} /> 빙옥</>)}
                    {perkText && sumLine(`ARCTIC 할인 ${shopPct}%`, perkText, true)}
                  </div>
                  <div className="mt-2 pt-4 border-t border-[#f0f0f0]">
                    {(!hasPO || normal.length > 0) && (
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-[15px] font-black shrink-0">예상 결제 XP</span>
                        <b className="text-[32px] font-black tracking-[-0.045em] tabular-nums leading-none"><Roll value={total} /><small className="ml-1 text-[14px] font-extrabold text-[#8a8a8a] tracking-normal">XP</small></b>
                      </div>
                    )}
                    {hasPO && (
                      <div className={`flex items-baseline justify-between gap-3 ${normal.length > 0 ? "mt-3" : ""}`}>
                        <span className="text-[15px] font-black shrink-0">예상 결제 빙옥</span>
                        <b className="text-[28px] font-black tracking-[-0.04em] tabular-nums leading-none"><Roll value={poPoint} /><small className="ml-1 text-[14px] font-extrabold text-[#8a8a8a] tracking-normal">빙옥</small></b>
                      </div>
                    )}
                  </div>
                  {myXp != null && picked.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-dashed border-[#e0e0e0] text-[13px]">
                      {/* XP — 모자라면 모자란 몫(빨강), XP 만으로 되면 결제 뒤 XP, 빙옥을 섞어야 되면 보유 XP · 보유 빙옥(얼마나 섞을지는 결제 화면에서) */}
                      {(!hasPO || normal.length > 0) && (shortXp > 0
                        ? <div className="flex justify-between gap-3 py-1"><span className="text-[#8a8a8a]">부족한 XP</span><b className="font-extrabold text-[#e91e3f] tabular-nums"><Roll value={shortXp} /> XP</b></div>
                        : myXp >= total
                          ? sumAfter("결제 후 XP", myXp, myXp - total)
                          : <>
                              <div className="flex justify-between gap-3 py-1"><span className="text-[#8a8a8a]">보유 XP</span><b className="font-extrabold tabular-nums">{myXp.toLocaleString()} XP</b></div>
                              <div className="flex justify-between gap-3 py-1"><span className="text-[#8a8a8a]">보유 빙옥</span><b className="font-extrabold tabular-nums">{myPoint.toLocaleString()} 빙옥</b></div>
                            </>)}
                      {hasPO && (pointShort
                        ? <div className="flex justify-between gap-3 py-1"><span className="text-[#8a8a8a]">부족한 빙옥</span><b className="font-extrabold text-[#e91e3f] tabular-nums">{(poPoint - myPoint).toLocaleString()} 빙옥</b></div>
                        : sumAfter("결제 후 빙옥", myPoint, myPoint - poPoint))}
                    </div>
                  )}
                  {/* 폰(lg 미만)은 아래 고정 결제 띠가 맡는다 — 긴 목록 맨 아래까지 내려가지 않게 */}
                  <Link href="/arctic/checkout" onClick={onPay} aria-disabled={!canCheckout}
                    className={`mt-5 w-full h-[58px] rounded-2xl text-[17px] font-black tabular-nums flex items-center justify-center transition-colors ${payCls}`}>
                    {canCheckout ? `${pickedQty}개 결제하러 가기` : payLabel}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 📌 2026-11-14 폰(lg 미만) 아래 고정 결제 띠 — 상품 상세 · 결제 화면의 아래 띠와 같은 결(흰 판 · 위 모서리 둥글게 · 얇은 위 선).
             독이 뜨는 폭(md 미만)은 독 자리만큼 아래를 비워 독(z-92)이 띠 위에 얹힌다 — 결제 단추와 겹치지 않는다 */}
      {showBar && (
        // 📌 2026-11-15 띠 아래 깔던 독은 띠 위 동그라미 하나(../ArcticDockFold — 누르면 가로로 펼침)로 — 띠는 맨 아래에 붙는다
        <div className="lg:hidden fold:hidden fixed inset-x-0 bottom-0 railr:right-[62px] z-[91] bg-white text-[#131313] rounded-t-[20px] shadow-[0_-1px_0_#ededed] px-3 pt-2.5 pb-[calc(14px+env(safe-area-inset-bottom))]">
          <ArcticDockFold cartCount={shownCount} />
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1 pl-2">
              <p className="text-[11px] font-bold text-[#8a8a8a]">{hasPO ? "예상 결제" : "예상 결제 XP"}</p>
              {/* 📌 2026-12-05 XP + 빙옥 둘 다면 한 줄에 다 안 들어가 「3,751,100 XP ...」로 잘렸다(글자 잘림 금지) — 둘이면 두 줄(PC 결제 금액 칸처럼 XP 줄 · 빙옥 줄), 글자를 줄여 결제 단추 키 안에 맞춘다 */}
              <p className={`mt-0.5 font-black tabular-nums ${hasPO && normal.length > 0 ? "text-[15px] leading-[1.2]" : "text-[17px]"} ${enoughXp ? "text-[#131313]" : "text-[#d01634]"}`}>
                {(!hasPO || normal.length > 0) && <span className="block"><Roll value={total} /> XP</span>}
                {hasPO && <span className="block">{normal.length > 0 ? "+ " : ""}<Roll value={poPoint} /> 빙옥</span>}
              </p>
            </div>
            <Link href="/arctic/checkout" onClick={onPay} aria-disabled={!canCheckout}
              className={`shrink-0 w-[56%] h-[54px] rounded-2xl text-[15px] font-black flex items-center justify-center whitespace-nowrap transition-[background-color,transform] duration-200 active:scale-[0.98] ${payCls}`}>
              {payLabel}
            </Link>
          </div>
        </div>
      )}

      {/* 📌 2026-11-15 운영자 "찜, 장바구니에서 푸터가 보이는 점이 별로" — 결제 띠가 붙는 폭(lg 아래)에선 푸터를 빼고, 띠(독 몫 포함 ≈136px)가 본문 끝(pb-24)을 가리지 않게 모자란 만큼만 남긴다 */}
      <div className="hidden lg:block"><ArcticFooter /></div>
      {showBar && <div aria-hidden className="md:hidden h-[calc(52px+env(safe-area-inset-bottom))]" />}
      {/* 띠가 없을 때(빈 장바구니 · 못 불러옴)만 예전 독 */}
      {!showBar && <ArcticDock cartCount={shownCount} />}
    </div>
  );
}
