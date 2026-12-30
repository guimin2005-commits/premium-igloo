"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { openLogin, LOGIN_CTX } from "../../components/LoginPrompt";
import { isTimed, durationOptions, durationLabel, cardPick, isPointOnly, affordFor } from "@/lib/shopPricing";
import { useAdminView } from "../../components/AdminView";
import ArcticStoreBar from "../ArcticStoreBar";
import ProductCard, { itemShortName } from "../ProductCard";
import { ownedIdsOf, renewableIdsOf, bundlePickOf } from "../owned";
import ArcticDock from "../ArcticDock";
import ArcticFooter from "../ArcticFooter";
import { CART_KEY, WISH_KEY, CHECKOUT_KEY, readShopList, writeShopList, useShopUid, useShopGuess } from "../shopStore";
import { isBundle } from "@/lib/bundle";
import { useRouter } from "next/navigation";
import { useGuestShopLogin } from "../useGuestShopLogin";
import { useShowHidden, itemShownToUser } from "../hiddenView";
import EmptyShelf from "../EmptyShelf";
import { CardSk, Sk } from "../skeletons/Sk";
import { toast as showToast, toastKindOf, type ToastKind } from "../../components/Toast";
import { playTone } from "@/lib/sfx";

// 담기 · 빼기 소리 — 상점 카드(ProductCard)와 같은 소리
const sfxCartIn = () => { playTone(392, 0.06, "sine", 0.03); setTimeout(() => playTone(587, 0.08, "sine", 0.03), 90); };
const sfxCartOut = () => { playTone(523, 0.06, "sine", 0.025); setTimeout(() => playTone(349, 0.08, "sine", 0.025), 90); };
// 📌 2026-11-14 찜 해제 — 카드가 줄어들며 사라진 뒤 목록에서 빠진다(바로 빠지면 옆 카드가 툭 당겨졌다)
const WISH_OUT_MS = 220;
const WISH_OUT_CSS = `
@keyframes wishOut { to { opacity: 0; transform: scale(0.92); } }
.wish-out { animation: wishOut ${WISH_OUT_MS}ms cubic-bezier(0.4,0,1,1) forwards; pointer-events: none; }
@media (prefers-reduced-motion: reduce) { .wish-out { animation: none; opacity: 0; } }
`;

// 📌 찜한 상품 — 상점 메인의 팝업 패널을 따로 뗀 페이지.
//    상품 카드는 상점 목록과 같은 모양(그림 · 유형 · 이름 · 가격 · 찜)에, 찜 목록답게 아래에 '담기' 한 줄을 더한다.
//    찜 · 장바구니는 상점 메인과 같은 저장소(iglooShopWish · iglooShopCart — 계정마다, ../shopStore)를 쓴다 — 여기서 바꾸면 메인에도 그대로다.
type CartRow = { itemId: string; qty: number; days?: number };

export default function WishPage() {
  const { status } = useSession();
  const isLoggedIn = status === "authenticated";
  // 📌 관리자로 보는 중일 때만 숨김 · 판매 종료 상품까지(?all=1) — 「유저 화면으로 보기」면 유저처럼 빠진다
  const { admin: isAdmin } = useAdminView();
  const router = useRouter();

  const [items, setItems] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [wish, setWish] = useState<string[]>([]);
  const [cart, setCart] = useState<CartRow[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  // 내 빙옥 — 빙옥 전용 상품은 모자라면 담기를 잠근다 (지갑을 못 읽었으면 null — 잠그지 않는다)
  const [myPoint, setMyPoint] = useState<number | null>(null);
  const [shopPct, setShopPct] = useState(0); // 내 ARCTIC 할인 %(아이템 효과 shopDiscount)

  // 📌 2026-10-04 로그인 전 — 빈 찜 목록 위에 로그인 창(ARCTIC · 구매), 닫으면 상점 메인으로 (../useGuestShopLogin)
  useGuestShopLogin();

  // 저장소를 읽기 전에는 쓰지 않는다 (빈 값으로 덮지 않게) — 📌 2026-10-04 계정마다(../shopStore), 읽은 계정과 지금 계정이 같을 때만 저장
  const { uid: shopUid, ready: shopReady } = useShopUid();
  const [shopOwner, setShopOwner] = useState<string | null>(null);
  const ready = shopOwner !== null;
  useEffect(() => {
    if (!shopReady) return;
    setWish(readShopList<string>(WISH_KEY, shopUid));
    setCart(readShopList<CartRow>(CART_KEY, shopUid));
    setShopOwner(shopUid);
  }, [shopUid, shopReady]);
  // 📌 세션을 받기 전 뼈대 장수 · 제목 수 — 마지막 계정의 찜 수(../shopStore useShopGuess). 읽은 뒤엔 실제 찜 수
  const wishGuess = useShopGuess(WISH_KEY);
  const wishN = ready ? wish.length : wishGuess?.rows ?? null;
  const owns = shopOwner !== null && shopOwner === shopUid;
  useEffect(() => { if (owns) writeShopList(WISH_KEY, shopUid, wish); }, [wish, owns, shopUid]);
  useEffect(() => { if (owns) writeShopList(CART_KEY, shopUid, cart); }, [cart, owns, shopUid]);

  // 📌 장바구니 정리 기준 — 상품 목록을 제대로 받아 왔을 때의 id 들. 받기 전·실패면 null
  const [validIds, setValidIds] = useState<Set<string> | null>(null);

  useEffect(() => {
    if (status === "loading") return;
    fetch(`/api/shop/items${isAdmin ? "?all=1" : ""}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const list = Array.isArray(d?.data) ? d.data : [];
        setItems(list);
        // 📌 세트(lib/bundle.js)는 장바구니에 둘 수 없다(바로 구매만) — 기준에서 빼 두면 아래 정리가 담겨 있던 세트를 뺀다
        if (d?.success && Array.isArray(d?.data)) setValidIds(new Set(list.filter((i: { type?: string }) => !isBundle(i)).map((i: { _id: string }) => String(i._id))));
      })
      .catch(() => setItems([]))
      .finally(() => setLoaded(true));
    if (isLoggedIn) {
      fetch("/api/shop/purchase", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => { if (d?.success) setOrders(d.data); })
        .catch(() => {});
      fetch("/api/xp/me", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => { if (d?.success) { setMyPoint(d.data.point ?? 0); setShopPct(Number(d.data.perks?.shopDiscount) || 0); } })
        .catch(() => {});
    }
  }, [status, isAdmin, isLoggedIn]);

  // 📌 목록에 없는(삭제·숨김) 상품 · 같은 상품 중복은 장바구니에서 뺀다 — 안 그러면 개수 배지에 유령 "1" 이 남는다.
  //    목록을 제대로 받았을 때만 정리한다 (실패로 장바구니를 날리지 않게). 저장은 위 저장 effect 가 한다.
  // 📌 판매가 끝났거나 목록에서 빠진 상품이 장바구니에서 빠지면 한 번 알린다(장바구니 · 상점 화면과 같은 문구 — 말없이 사라지지 않게)
  const goneNoted = useRef(false);
  useEffect(() => {
    if (!ready || !validIds) return;
    if (!goneNoted.current) {
      goneNoted.current = true;
      const listed = new Set(items.map((i) => String(i._id)));
      const gone = new Set(cart.filter((c) => c && !listed.has(String(c.itemId))).map((c) => String(c.itemId))).size;
      if (gone > 0) showToast(`판매가 끝난 상품 ${gone}개를 뺐습니다`, "info");
    }
    setCart((prev) => {
      const seen = new Set<string>();
      const next = prev.filter((c) => {
        if (!c || !validIds.has(String(c.itemId)) || seen.has(String(c.itemId))) return false;
        seen.add(String(c.itemId));
        return true;
      });
      return next.length === prev.length ? prev : next;
    });
  }, [ready, validIds]); // eslint-disable-line react-hooks/exhaustive-deps

  // 서버와 같은 기준 — 만료 · 환불 건은 보유가 아니다 (owned.ts).
  //    기간제만 가진 상품은 다시 담을 수 있다(기간제는 연장 · 무제한은 업그레이드) — 막는 건 무제한 보유뿐
  const owned = useMemo(() => ownedIdsOf(orders, items), [orders, items]);
  const renewable = useMemo(() => renewableIdsOf(orders, items), [orders, items]);
  const locked = (id: string) => owned.has(id) && !renewable.has(id);
  // 찜한 순서대로 — 최근에 찜한 것이 앞에 오게
  // 📌 2026-11-14 관리자도 숨김 · 판매 종료 상품은 「숨김 상품 보기」(상점 화면 계정 메뉴 「관리 도구」)를 켰을 때만(../hiddenView)
  const showHidden = useShowHidden();
  const seeHidden = isAdmin && showHidden;
  const rows = useMemo(() => [...wish].reverse().map((id) => items.find((i) => i._id === id)).filter((it) => it && (seeHidden || itemShownToUser(it))), [wish, items, seeHidden]);

  // 알림 — 공용 토스트(위 가운데 한 줄 · ARCTIC layout)
  const say = (msg: string, kind: ToastKind = toastKindOf(msg), strong?: string) => showToast(msg, kind, { strong });
  const [leaving, setLeaving] = useState<string[]>([]);
  const unwish = (it: any) => {
    if (leaving.includes(it._id)) return;
    setLeaving((p) => [...p, it._id]);
    say(`${itemShortName(it)} 상품의 찜을 해제했습니다`, "heart", itemShortName(it));
    setTimeout(() => {
      setWish((prev) => prev.filter((x) => x !== it._id));
      setLeaving((p) => p.filter((x) => x !== it._id));
    }, WISH_OUT_MS);
  };
  // 📌 빙옥 전용 상품 — 카드에 걸린 값(담길 값)을 빙옥으로 낼 수 없으면 담기 잠금
  //    세트는 이 사람이 낼 값(가진 구성만큼 깎은 값 — owned.ts bundlePickOf)으로
  const pointShort = (it: any) => isLoggedIn && isPointOnly(it) && myPoint != null && !affordFor(it, 0, myPoint, shopPct)(isBundle(it) ? (bundlePickOf(orders, it, items)?.price ?? 0) : (cardPick(it)?.price ?? 0));
  // 📌 세트는 장바구니에 넣지 않는다(장바구니 결제가 받지 않는다) — 담기 대신 바로 구매: 이 세트 하나만 결제 화면으로 넘긴다(상품 상세의 구매와 같다)
  const buyNow = (it: { _id: string }) => {
    if (!isLoggedIn) return openLogin({ context: LOGIN_CTX.arcticBuy });
    if (locked(it._id)) return say("이미 구매하신 상품입니다");
    if (pointShort(it)) return say("빙옥이 부족합니다");
    writeShopList(CHECKOUT_KEY, shopUid, [{ itemId: it._id, qty: 1, days: 0 }]);
    router.push("/arctic/checkout");
  };
  const toggleCart = (it: any) => {
    if (!isLoggedIn) return openLogin({ context: LOGIN_CTX.arcticBuy });
    if (isBundle(it)) return buyNow(it);
    if (locked(it._id)) return say("이미 구매하신 상품입니다");
    if (cart.some((c) => c.itemId === it._id)) {
      // 📌 2026-11-14 뺀 줄은 스낵바 「되돌리기」로 원래 자리에 다시 넣는다(장바구니 화면과 같은 동작)
      const at = cart.findIndex((c) => c.itemId === it._id);
      const row = cart[at];
      setCart((prev) => prev.filter((c) => c.itemId !== it._id));
      sfxCartOut();
      const name = itemShortName(it);
      showToast(`${name} 상품을 장바구니에서 삭제했습니다`, "cart", {
        strong: name,
        action: {
          label: "되돌리기",
          onClick: () => {
            setCart((prev) => (prev.some((c) => c.itemId === row.itemId) ? prev : [...prev.slice(0, at), row, ...prev.slice(at)]));
            sfxCartIn();
          },
        },
      });
      return;
    }
    if (pointShort(it)) return say("빙옥이 부족합니다");
    // 카드에 보이는 기간(기본 무제한)으로 담는다 — 보이는 값과 담기는 값이 같게
    const days = isTimed(it) ? (cardPick(it)?.days ?? durationOptions(it)[0]?.days ?? 0) : 0;
    setCart((prev) => [...prev, { itemId: it._id, qty: 1, days }]);
    sfxCartIn();
    say(`${itemShortName(it)}${days > 0 ? ` (${durationLabel(days)})` : ""} ${days > 0 && renewable.has(it._id) ? "연장을" : "상품을"} 장바구니에 담았습니다`, "cart", itemShortName(it));
  };

  // 개수는 상품 목록에 있는 것만 — 저장소 원본을 세면 장바구니 화면엔 없는 상품까지 센다
  //    📌 2026-11-14 상품 목록을 받기 전(로딩 뼈대)엔 저장소 값 그대로 — 0 이었다가 다 불러오면 숫자가 붙어 위 · 독 장바구니 배지가 튀었다
  const cartCount = useMemo(
    () => (loaded ? cart.filter((c) => items.some((i) => i._id === c.itemId)) : cart).reduce((n, c) => n + (c.qty || 1), 0),
    [cart, items, loaded]
  );

  return (
    <div className="w-full flex-1 bg-white text-[#131313] min-h-screen">
      <style>{WISH_OUT_CSS}</style>
      <ArcticStoreBar crumbs={[{ label: "찜한 상품" }]} active="wish" cartCount={cartCount} wishCount={wish.length} />

      <section className="max-w-5xl mx-auto px-6 pt-8 pb-32 md:pb-24">
        <div className="flex items-baseline gap-3 mb-8">
          {/* 📌 2026-11-15 운영자 점검 8번 — 수는 장바구니 제목과 같은 꼴(제목 크기 · 빨강) */}
          <h1 className="text-3xl md:text-4xl font-black tracking-tighter">찜한 상품 {!!wishN && <span className="text-[#e91e3f]">{wishN}</span>}</h1>
        </div>

        {/* 찜이 비었다고 읽었으면 상품 목록을 기다리지 않고 바로 빈 화면 — 뼈대 4장이 떴다가 빈 화면으로 바뀌지 않게 */}
        {!loaded && !(ready && wish.length === 0) ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3 sm:gap-x-4 gap-y-8 md:gap-y-10">
            {/* 📌 2026-11-14 회색 네모만 있던 뼈대 → 다 불러온 카드와 같은 틀(그림 · 분류 칩 · 이름 · 가격 · 담기 단추). 장수는 저장된 찜 수(최대 8) */}
            {Array.from({ length: Math.min(8, wishN || 4) }, (_, i) => (
              <div key={i} className="flex flex-col min-w-0">
                <CardSk i={i} />
                <Sk i={i + 3} className="mt-3 h-9 rounded-full" />
              </div>
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyShelf icon="heart" title="찜한 상품이 없습니다" />
        ) : (
          // 📌 칸 수는 상점 목록과 같은 기준(카드 폭 약 220~230px) — 폰 2 · 태블릿 3 · lg 4 (본문 폭이 max-w-5xl 이라 4열이면 232px)
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3 sm:gap-x-4 gap-y-8 md:gap-y-10">
            {rows.map((it: any) => {
              const soldOut = it.stock === 0;
              const has = locked(it._id);
              // 세트는 장바구니에 없다 — 담기 자리가 바로 구매
              const bundle = isBundle(it);
              const inCart = !bundle && cart.some((c) => c.itemId === it._id);
              const short = !inCart && pointShort(it);
              // 상점 카드와 같은 카드(ProductCard) — 찜 목록이라 하트는 늘 채워져 있고, 누르면 찜 해제
              return (
                <ProductCard key={it._id} className={leaving.includes(it._id) ? "wish-out" : ""} it={it} href={`/arctic/item/${it._id}`} pick={bundle ? bundlePickOf(orders, it, items) : undefined} wished onWish={() => unwish(it)} wishLabel="찜 해제">
                  {/* 찜 목록에서는 바로 담을 수 있게 — 다시 누르면 뺀다.
                      📌 2026-11-14 담긴 상품은 한 칸 「✓ 장바구니에 있음」(연회색, PC 는 마우스를 올리면 「− 장바구니에서 제외」) — 상세 화면과 같다. 「담김 · 빼기」 말은 반려.
                         검은 「담김 · 빼기」("너무 짜친다") · 두 칸 「장바구니 보기 › + ✕」("분리 별로 · 이렇게 안 해도 될 느낌") 모두 반려 */}
                  {inCart && !has && !soldOut ? (
                    <button type="button" onClick={() => toggleCart(it)} aria-pressed="true" aria-label="장바구니에 있음, 누르면 장바구니에서 제외"
                      className="group/in mt-3 h-9 rounded-full bg-[#f2f2f2] text-[#131313] text-[12px] font-bold inline-flex items-center justify-center transition-colors hover:bg-[#fdeaea] hover:text-[#d01634]">
                      <span className="inline-flex items-center gap-1 group-hover/in:hidden">
                        <svg className="w-3.5 h-3.5 shrink-0 text-[#e91e3f]" fill="none" viewBox="0 0 24 24" strokeWidth={3.2} stroke="currentColor" aria-hidden><path strokeLinecap="round" strokeLinejoin="round" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                        장바구니에 있음
                      </span>
                      <span className="hidden group-hover/in:inline-flex items-center gap-1">
                        <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" aria-hidden><path strokeLinecap="round" d="M6 12h12" /></svg>
                        장바구니에서 제외
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleCart(it)}
                      disabled={has || soldOut || short}
                      className={`mt-3 h-9 rounded-full text-[12px] font-bold transition-colors disabled:cursor-default ${
                        has || soldOut || short ? "bg-[#f2f2f2] text-[#a3a3a3]" : "border border-[#a3a3a3] text-[#131313] hover:border-[#131313]"
                      }`}
                    >
                      {has ? "보유 중" : soldOut ? "품절" : short ? "빙옥 부족" : bundle ? "바로 구매" : "장바구니에 담기"}
                    </button>
                  )}
                </ProductCard>
              );
            })}
          </div>
        )}
      </section>

      {/* 📌 2026-11-15 운영자 "찜, 장바구니에서 푸터가 보이는 점이 별로" — 독이 뜨는 폭(md 아래)에선 푸터를 뺀다(본문 pb-32 가 독 자리) */}
      <div className="hidden md:block"><ArcticFooter /></div>
      <ArcticDock activeKey="wish" cartCount={cartCount} wishCount={wish.length} />
    </div>
  );
}
