"use client";

import Link from "next/link";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { ICON_PATHS } from "../components/Icons";
import { openLogin, LOGIN_CTX } from "../components/LoginPrompt";
import { CART_KEY, WISH_KEY, shopKeyOf, useShopUid } from "./shopStore";

// 📌 2026-11-14 개수를 넘기지 않는 화면(장바구니 뼈대 · 구매 내역 · 상품 상세 · 내 정보 하위 화면)은 독이 저장소(./shopStore — 계정마다)를 직접 읽는다.
//    예전엔 기본값 0 이라 그 화면들에서 배지가 늘 비었다. 넘기는 화면(상점 메인 · 찜 · 내 정보)은 그 값을 그대로 쓴다.
//    다시 읽는 때 — 다른 탭 · 카드 장바구니 단추(./cardCart announceCart)의 storage 이벤트, 창으로 돌아올 때, 그리고 이 탭에서 누른 직후
//    (상품 상세의 담기 · 찜처럼 알림 없이 저장소에 바로 쓰는 화면이 있다 — 누른 처리가 끝난 다음 틀에 한 번 읽는다). 값이 같으면 다시 그리지 않는다
const rawOf = (key: string) => {
  try { return localStorage.getItem(key) || ""; } catch { return ""; }
};
const countOf = (raw: string, byQty: boolean) => {
  if (!raw) return 0;
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return 0;
    return byQty ? v.reduce((n: number, r: { qty?: unknown } | null) => n + (Number(r?.qty) || 1), 0) : v.length;
  } catch {
    return 0;
  }
};
// 📌 2026-11-15 ./ArcticDockFold(상세 · 장바구니 폰 동그라미 독)도 같은 칸 · 같은 개수를 쓴다 — 아래 셋을 내보낸다
export function useStoredCounts(on: boolean) {
  const { uid } = useShopUid();
  const live = on && !!uid;
  const sub = useCallback((fn: () => void) => {
    if (!live) return () => {};
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = () => { const t = setTimeout(() => { timers.delete(t); fn(); }, 0); timers.add(t); };
    const onVis = () => { if (document.visibilityState === "visible") fn(); };
    window.addEventListener("storage", fn);
    window.addEventListener("focus", fn);
    document.addEventListener("visibilitychange", onVis);
    document.addEventListener("click", later);
    return () => {
      window.removeEventListener("storage", fn);
      window.removeEventListener("focus", fn);
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("click", later);
      timers.forEach((t) => clearTimeout(t));
    };
  }, [live]);
  const cartRaw = useSyncExternalStore(sub, () => (live ? rawOf(shopKeyOf(CART_KEY, uid)) : ""), () => "");
  const wishRaw = useSyncExternalStore(sub, () => (live ? rawOf(shopKeyOf(WISH_KEY, uid)) : ""), () => "");
  return useMemo(() => ({ cart: countOf(cartRaw, true), wish: countOf(wishRaw, false) }), [cartRaw, wishRaw]);
}

// 개수 배지가 바뀌면 한 번 튄다 — PC 상점 줄(ArcticShopBody · ArcticStoreBar)의 count-pop 과 같은 값. 독만 쓰는 화면(내 정보 하위)에도 있게 여기 한 벌
export const DOCK_CSS = `
@keyframes countPop { 0% { transform: scale(0.4); } 55% { transform: scale(1.3); } 100% { transform: scale(1); } }
.count-pop { animation: countPop 0.38s cubic-bezier(0.16,1,0.3,1); }
@media (prefers-reduced-motion: reduce) { .count-pop { animation: none; } }
`;

// 📌 ARCTIC 모바일 하단바 — 상점 메인과 하위 페이지(내 정보·장바구니·주문 내역·상품 상세)가 같은 모양을 쓴다
//    상점 메인에서만 열 수 있는 찜·검색은 쿼리로 넘겨 메인에서 열도록 한다
export type Item = { key: string; href: string; label: string; icon: string; match?: (p: string) => boolean };

export const ITEMS: Item[] = [
  {
    key: "home",
    href: "/arctic",
    label: "홈",
    icon: ICON_PATHS.home,
  },
  {
    key: "wish",
    href: "/arctic/wish",
    label: "찜한 상품",
    icon: ICON_PATHS.heart,
  },
  {
    key: "search",
    href: "/arctic?panel=search",
    label: "상품 검색",
    icon: ICON_PATHS.search,
  },
  {
    key: "cart",
    href: "/arctic/cart",
    label: "장바구니",
    icon: ICON_PATHS.cart,
  },
  {
    key: "me",
    href: "/profile?from=arctic",
    label: "내 정보",
    icon: ICON_PATHS.user,
  },
];

export default function ArcticDock({
  activeKey,
  onSelect,
  cartCount,
  wishCount,
  hidden = false,
}: {
  activeKey?: string;
  onSelect?: (key: string) => boolean | void; // true를 돌려주면 이동 대신 그 자리에서 처리한다
  cartCount?: number; // 안 주면 저장소에서 읽는다(위 useStoredCounts)
  wishCount?: number;
  // 📌 2026-11-14 상품 상세 — 아래로 내리면 독이 아래로 미끄러져 숨고, 위로 올리면 다시 올라온다(숨김은 부르는 쪽이 정한다)
  hidden?: boolean;
}) {
  const pathname = usePathname();
  // 📌 2026-10-04 로그인 전 — 찜 · 장바구니는 그 자리에서 로그인 창(ARCTIC · 구매), 내 정보는 그냥 로그인 창. 화면을 옮기지 않는다
  const { status } = useSession();
  const guestLogin = (key: string) => {
    if (status !== "unauthenticated") return false;
    if (key === "wish" || key === "cart") { openLogin({ context: LOGIN_CTX.arcticBuy }); return true; }
    if (key === "me") { openLogin(); return true; }
    return false;
  };
  // 둘 중 하나라도 안 넘겼으면 저장소를 읽는다 — 넘긴 쪽은 넘긴 값
  const stored = useStoredCounts(cartCount === undefined || wishCount === undefined);
  const cartN = cartCount ?? stored.cart;
  const wishN = wishCount ?? stored.wish;

  const isActive = (it: Item) => {
    if (activeKey) return activeKey === it.key;
    if (it.key === "cart") return pathname === "/arctic/cart";
    if (it.key === "me") return pathname === "/profile";
    if (it.key === "home") return pathname === "/arctic";
    if (it.key === "wish") return pathname === "/arctic/wish";
    return false;
  };

  return (
    <nav aria-hidden={hidden || undefined}
      className={`md:hidden duofold:hidden fixed inset-x-3 mx-auto max-w-md bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[92] p-1.5 rounded-full border border-[#ededed] bg-white/90 backdrop-blur-2xl shadow-[0_18px_44px_-14px_rgba(0,0,0,0.26)] grid grid-cols-5 transition-[transform,opacity] duration-[400ms] ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none ${
        hidden ? "translate-y-[calc(100%+28px)] opacity-0 pointer-events-none" : ""
      }`}>
      <style href="arctic-dock" precedence="default">{DOCK_CSS}</style>
      {ITEMS.map((it) => {
        const active = isActive(it);
        const badge = it.key === "cart" ? cartN : it.key === "wish" ? wishN : 0;
        const cls = `relative flex items-center justify-center py-2 rounded-full transition-all active:scale-95 ${
          active ? "text-[#e91e3f] bg-[#e91e3f]/[0.08]" : "text-[#8a8a8a] active:text-[#131313]"
        }`;
        const icon = (
          <>
            {/* 채워도 모양이 남는 건 하트뿐 — 집 아이콘은 윤곽선이라 채우면 덩어리로 뭉갠다 */}
            <svg className="w-[19px] h-[19px]" fill={active && it.key === "wish" ? "currentColor" : "none"}
              viewBox="0 0 24 24" strokeWidth={active ? 2 : 1.6} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d={it.icon} />
            </svg>
            {badge > 0 && (
              <span key={badge} className="count-pop absolute top-0.5 right-1/2 translate-x-3.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#e91e3f] text-white text-[9px] font-black flex items-center justify-center tabular-nums">
                {badge}
              </span>
            )}
          </>
        );

        // 상점 메인에서는 이동 없이 그 자리에서 처리한다 (찜·검색 패널 등)
        if (onSelect) {
          return (
            <button key={it.key} type="button" aria-label={it.label} title={it.label} className={cls}
              onClick={() => { if (!onSelect(it.key) && !guestLogin(it.key)) window.location.href = it.href; }}>
              {icon}
            </button>
          );
        }
        return (
          <Link key={it.key} href={it.href} aria-label={it.label} title={it.label} className={cls}
            onClick={(e) => { if (guestLogin(it.key)) e.preventDefault(); }}>
            {icon}
          </Link>
        );
      })}
    </nav>
  );
}
