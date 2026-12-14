"use client";

import { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo, useSyncExternalStore, Suspense, FormEvent, RefObject, ReactNode, CSSProperties } from "react";
import { isRailNow, subscribeRail, railPopStyle } from "@/lib/foldMedia";
import { startWindowFit } from "@/lib/windowFit";
import { createPortal } from "react-dom";
import { signIn, signOut, useSession } from "next-auth/react";
import { useSearchParams, usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { ICON_PATHS } from "./components/Icons";
import AdminNav from "./admin/AdminNav";
import ScrollLock from "./components/ScrollLock";
import { LoginSheet, GuestInquirySheet, onLoginRequest, LOGIN_CTX, type LoginContext } from "./components/LoginPrompt";
import { useStoredCounts } from "./arctic/ArcticDock";
import { useArcticFromLevel, ARCTIC_FROM_KEY, ARCTIC_ORIGIN_KEY } from "./arctic/fromLevel";
import { agoLabel } from "@/lib/ago";
import { inboxRowOf, answerRowOf } from "@/lib/inboxKinds";
import { replaceItemTags } from "@/lib/itemTag";
import { isConsolePath } from "@/lib/adminView";
import { nickOf } from "@/lib/nick";
import { AdminViewProvider, useAdminView, useAdminToolList, AdminToolRow, UserViewSwitchRow } from "./components/AdminView";

// 서버에서는 layout effect 가 돌지 않으므로 경고 없이 effect 로 대신한다
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;
import { VerifyIcon, VerifyBadge } from "./components/VerifyMark";
import SfxVolume from "./components/SfxVolume";
import SiteTracker from "./components/SiteTracker"; // 방문 · 글 조회 기록(2026-12-13, 관리 › 통계 › 방문)
import { toast as siteToast, toastKindOf, Toaster, type ToastKind } from "./components/Toast";
import { usePresence, useFocusTrap } from "./components/usePresence";

// 📌 2026-11-14 헤더 창(알림 · 프로필) 안쪽 내용이 0.16s 내려오며 들어온다 — 블러 판 자체는 움직이지 않는다(transform 이 backdrop-filter 를 늦게 건다, globals .overlay-in).
//    모바일 서랍 · 뒤 딤 움직임도 클래스로 — 움직임 줄이기를 켠 사람은 다 꺼진다
const CHROME_CSS = `
@keyframes hdrDrop{from{opacity:0;transform:translateY(-6px)}}
.hdr-drop{animation:hdrDrop .16s cubic-bezier(.2,.8,.2,1) both}
@keyframes mmFadeIn{from{opacity:0}to{opacity:1}}
@keyframes mmFadeOut{from{opacity:1}to{opacity:0}}
@keyframes mmSlideIn{from{transform:translateX(100%)}to{transform:translateX(0)}}
@keyframes mmSlideOut{from{transform:translateX(0)}to{transform:translateX(100%)}}
.mm-bg-in{animation:mmFadeIn .26s ease-out}
.mm-bg-out{animation:mmFadeOut .24s ease-in forwards}
.mm-in{animation:mmSlideIn .32s cubic-bezier(0.22,1,0.36,1)}
.mm-out{animation:mmSlideOut .26s cubic-bezier(0.4,0,1,1) forwards}
@keyframes railPop{from{opacity:0;transform:translateX(var(--rp-x,-8px))}}
.rail-pop{animation:railPop .18s cubic-bezier(.2,.8,.2,1) both}
.gnb-sheet{visibility:hidden;transition:visibility 0s linear .34s}
.gnb-sheet.on{visibility:visible;transition:visibility 0s}
.gnb-pane{clip-path:inset(0 0 100% 0);transition:clip-path .34s cubic-bezier(.4,0,.6,1)}
.gnb-sheet.on .gnb-pane{clip-path:inset(0 0 -1px 0);transition:clip-path .38s cubic-bezier(.4,0,.6,1)}
@keyframes gnbIt{from{opacity:0;transform:translateY(-8px)}}
.gnb-sheet.on .gnb-it{animation:gnbIt .32s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i,0) * 22ms + 70ms)}
.gnb-dim{opacity:0;visibility:hidden;transition:opacity .3s ease,visibility 0s linear .3s}
.gnb-dim.on{opacity:1;visibility:visible;transition:opacity .3s ease,visibility 0s}
@media (prefers-reduced-motion:reduce){.hdr-drop,.mm-bg-in,.mm-bg-out,.mm-in,.mm-out,.rail-pop,.gnb-sheet.on .gnb-it{animation:none}.gnb-sheet,.gnb-sheet.on,.gnb-pane,.gnb-sheet.on .gnb-pane,.gnb-dim,.gnb-dim.on{transition:none}}
`;
// 메뉴 줄 아이콘 — 모바일 서랍 · 펼친 폴더블 「전체 메뉴」 판이 같이 쓴다
const NAV_ICON: Record<string, string> = {
  "/notice": ICON_PATHS.megaphone, "/event": ICON_PATHS.gift, "/recruit": ICON_PATHS.briefcase,
  "/level": ICON_PATHS.chart, "/arctic": ICON_PATHS.bag, "/tournament": ICON_PATHS.trophy, "/auction": ICON_PATHS.flag,
  "/hall-of-fame": ICON_PATHS.star, "/booster": ICON_PATHS.sparkles, "/support": ICON_PATHS.chat, "/faq": ICON_PATHS.search,
};
const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
// 📌 지금 펼친 폴더블 가로(FOLD)인가 — 상단 바 오른쪽 묶음을 세로 바로 옮길 때 쓴다(펼치고 접으면 바로 바뀐다). 서버 · 첫 그림은 false
// 세로 바가 있는 화면 — 펼친 폴더블 · 접은 아이폰 듀오(lib/foldMedia isRailNow)
const useRailNow = () => useSyncExternalStore(subscribeRail, isRailNow, () => false);

// 📌 헤더에서 내려오는 카드(알림·내 프로필)
//    헤더 자체가 backdrop-blur를 갖고 있어, 그 안에 두면 카드가 뒤 배경을 읽지 못해 블러가 걸리지 않는다.
//    (backdrop-filter를 가진 조상은 backdrop root가 되어 자손은 그 안쪽만 샘플링한다)
//    그래서 body로 띄우고, 버튼 위치를 따라가게 한다.
function HeaderPopover({
  anchorRef, panelRef, className, children, offset = 10,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  panelRef: RefObject<HTMLDivElement | null>;
  className: string;
  children: ReactNode;
  offset?: number;
}) {
  const [pos, setPos] = useState<{ top: number; right: number; narrow: boolean; side: CSSProperties | null } | null>(null);

  useEffect(() => {
    const update = () => {
      const el = anchorRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      // 좁은 화면에서는 버튼에 매달지 않고 화면 폭에 맞춘다 (구석에 몰려 답답해 보이지 않게)
      // 📌 펼친 폴더블 세로 바 안 단추면 바 옆으로(lib/foldMedia railPopStyle)
      setPos({ top: r.bottom + offset, right: Math.max(12, window.innerWidth - r.right), narrow: window.innerWidth < 640, side: railPopStyle(el) as CSSProperties | null });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update);
    };
  }, [anchorRef, offset]);

  if (!pos) return null;
  return createPortal(
    <div
      ref={panelRef}
      style={
        pos.side
          ? // 좁은 화면(접은 듀오 466)은 폰처럼 바 반대쪽 화면 끝 12px 까지 채운다 — 폭 자동 창이 글자 폭만큼 좁게 떴다
            pos.narrow
            ? { ...pos.side, ...(pos.side.right != null ? { left: 12 } : { right: 12 }) }
            : pos.side
          : pos.narrow
          ? { position: "fixed", top: pos.top, left: 12, right: 12, zIndex: 45 }
          : { position: "fixed", top: pos.top, right: pos.right, zIndex: 45 }
      }
      // 📌 hdr-pop — body 로 빼서 그리는 창이라 header 안 색 규칙이 닿지 않는다. LEVEL 우주 바탕(lv-space) 색은 globals.css 가 이 이름으로 입힌다
      className={`hdr-pop ${className}`}
    >
      {children}
    </div>,
    document.body
  );
}

// 📌 종 알림 창(2026-12-05 B안) — 창 안 스크롤 없이 화면 키에 들어가는 줄 수만. 많아도 BELL_MAX 줄, 나머지는 알림함 화면
const BELL_MAX = 5;
// 요약 글의 서식 기호 · 아이템 태그를 글자로(알림함 화면 stripMd 와 같다)
const bellPlain = (t: string) =>
  replaceItemTags(t || "").replace(/\*\*(.*?)\*\*/g, "$1").replace(/__(.*?)__/g, "$1").replace(/~~(.*?)~~/g, "$1").replace(/==(.*?)==/g, "$1").replace(/\{([^}]+)\}/g, "$1");
// 창이 화면 밖으로 넘치면 한 줄씩 뺀다(위에 매단 창은 아래 끝, 세로 바 옆 창은 위 끝을 본다). 화면 크기가 바뀌면 처음부터 다시
//    창(.hdr-pop)은 body 로 빼서 그리므로 이 조각이 창 안에서 자기 자리로 창을 찾는다(부모 ref 는 아이 effect 뒤에 붙는다)
function BellFit({ n, setN }: { n: number; setN: (n: number) => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  useIsoLayoutEffect(() => {
    const p = ref.current?.closest<HTMLElement>(".hdr-pop");
    if (!p || n <= 1) return;
    const h = p.offsetHeight, vh = window.innerHeight;
    // 폰 판은 아래 독(#site-rail — 화면 아래쪽에 있을 때만)을 덮지 않게 그 위까지(듀오 접음 466×590 에서 독을 반쯤 덮었다)
    const dock = document.getElementById("site-rail")?.getBoundingClientRect();
    const floor = dock && dock.height && dock.top > vh / 2 ? dock.top - 8 : vh - 12;
    const over = p.style.top ? parseFloat(p.style.top) + h - floor : p.style.bottom ? 12 - (vh - parseFloat(p.style.bottom) - h) : 0;
    if (over > 0) setN(n - 1);
  });
  useEffect(() => {
    const on = () => setN(BELL_MAX);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, [setN]);
  return <span ref={ref} hidden />;
}

// 📌 관리자 패널(좌측)을 띄울 경로 — /admin 하위 + 관리자만 쓰는 외부 페이지들
const ADMIN_SURFACE_PATHS = ["/write"];
// 모바일 독이 쓰는 공개 여부(LEVEL · ARCTIC) 마지막 값 — 새로고침 첫 그림부터 맞는 칸을 그리려고
const DOCK_POLICY_KEY = "igloo:dock-policy";
// ?admin=1 일 때만 관리자 화면이 되는 페이지
const ADMIN_QUERY_PATHS = ["/support", "/recruit", "/auction"];

// 관리자 패널(좌측)을 붙일 화면인지 — 관리자 전용 화면에서만
//    📌 관리 콘솔(/admin · /write)은 「유저 화면으로 보기」와 상관없이 관리자 틀(realAdmin). ?admin=1 화면은 관리자로 보는 중(admin)일 때만 —
//       유저 화면에서는 쿼리를 무시한 일반 레이아웃
const isAdminSurfaceOf = (realAdmin: boolean, admin: boolean, pathname: string, adminParam: string | null) =>
  (realAdmin && (pathname.startsWith("/admin") || ADMIN_SURFACE_PATHS.includes(pathname)))
  || (admin && ADMIN_QUERY_PATHS.includes(pathname) && adminParam === "1");

// 📌 로그인 오류(next-auth ?error=코드) → 한국어 안내. 로그인 · 오류 화면을 "/" 로 돌려 두었다(lib/authOptions.js pages)
//    디스코드에서 취소하면 Callback, 상태 확인 · 토큰 교환이 실패하면 OAuthCallback 으로 온다
const AUTH_ERROR_TEXT: Record<string, string> = {
  Callback: "로그인이 취소되었습니다.",
  OAuthCallback: "로그인하지 못했습니다. 다시 시도해 주세요.",
  OAuthSignin: "로그인하지 못했습니다. 다시 시도해 주세요.",
  AccessDenied: "접근이 거부되었습니다.",
  CredentialsSignin: "로그인 정보가 올바르지 않습니다.",
  SessionRequired: "로그인이 필요합니다.",
};
const authErrorText = (code: string) =>
  Object.prototype.hasOwnProperty.call(AUTH_ERROR_TEXT, code) ? AUTH_ERROR_TEXT[code] : null;

// 같은 사이트의 주소(경로+쿼리)만 — ?callbackUrl=https://… 로 밖으로 내보내는 링크가 되지 않게. 오류 표시용 쿼리는 뺀다
function sameSitePath(raw: string | null | undefined) {
  if (!raw) return null;
  try {
    const u = new URL(raw, window.location.origin);
    // 📌 경로가 "//" 로 시작하면(https://우리주소//evil.com) 이동할 때 다른 사이트 주소로 읽힌다 — 받지 않는다
    if (u.origin !== window.location.origin || u.pathname.startsWith("//") || u.pathname.startsWith("/api/")) return null;
    u.searchParams.delete("error");
    u.searchParams.delete("callbackUrl");
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return null;
  }
}
// 📌 로그인 뒤 돌아올 곳 — 지금 보던 주소(경로+쿼리). 예전엔 늘 "/" 라 보던 페이지를 잃었다
const loginReturnPath = () => sameSitePath(window.location.href) || "/";

// 페이지 자리 표시 — 바탕은 레이아웃 색 그대로
const PagePlaceholder = () => <div aria-hidden className="flex-1" />;

type RouteQuery = { qs: string; fromLevel: boolean };

// 📌 페이지 영역 + 주소 쿼리(?tab · ?from · ?admin · ?error)를 읽는 자리.
//    useSearchParams 는 미리 그리는(정적) 페이지에서 가장 가까운 Suspense 까지를 브라우저 렌더로 돌린다.
//    예전엔 레이아웃 전체가 그 Suspense(fallback null) 안이라 첫 HTML 본문이 통째로 비었다(JS 가 돌기 전까지 흰 화면).
//    쿼리를 읽는 일을 여기 모아 이 자리만 Suspense 로 감싼다 — 헤더 · 푸터는 서버 HTML 에 나온다.
//    ⚠️ 페이지는 마운트 뒤에 그린다(예전과 같게 브라우저 렌더). 홈 · 레벨 · ARCTIC 등이 렌더 중에 오늘 날짜
//       (시즌 D-day · N 배지 · 진행 중 이벤트)를 계산해, 서버에서 그린 HTML 과 방문 시점 값이 달라 hydration 오류가 난다.
//    크롬(헤더 · 독 · 푸터)이 쓰는 쿼리 값은 onQuery 로 부모에 알린다. 페이지 틀(관리자 패널 여부)은 여기서 같은 렌더로 정해
//    쿼리가 한 박자 늦게 도착해도 페이지가 다시 마운트되지 않게 한다.
function RouteBody({
  children, mounted, realAdmin, admin, maintenance, onQuery, onAuthLanding,
}: {
  children: ReactNode;
  mounted: boolean;
  realAdmin: boolean;
  admin: boolean;
  maintenance: ReactNode;
  onQuery: (q: RouteQuery) => void;
  onAuthLanding: (code: string | null) => void;
}) {
  const pathname = usePathname() || "";
  const searchParams = useSearchParams();
  const router = useRouter();
  const qs = searchParams.toString();
  const fromLevel = useArcticFromLevel();

  const isShopPage = pathname === "/arctic" || pathname.startsWith("/arctic/");
  const isArcticProfile = (pathname === "/profile" || pathname.startsWith("/profile/")) && searchParams.get("from") === "arctic";
  // ARCTIC 을 벗어나면 "레벨에서 왔다" 표시를 지운다 (ARCTIC 에서 넘어간 내 정보는 ARCTIC 의 연장이라 둔다)
  useEffect(() => {
    if (isShopPage || isArcticProfile) return;
    try { sessionStorage.removeItem(ARCTIC_FROM_KEY); } catch {}
  }, [isShopPage, isArcticProfile]);
  // 📌 ARCTIC 에 들어온 곳을 적는다 (app/arctic/fromLevel.ts useArcticOrigin 이 읽는다).
  //    ARCTIC 밖 → 안으로 넘어오는 순간 직전 주소를 적고, ARCTIC 을 벗어나면 지운다. ARCTIC 에서 넘어간 내 정보는 ARCTIC 의 연장.
  //    상점 화면(자식)이 effect 에서 읽기 전에 적혀 있도록 layout effect 로. 경로와 쿼리를 같은 렌더에서 읽어야 해서 여기 둔다.
  const lastPathRef = useRef<{ path: string; arctic: boolean } | null>(null);
  const fullPath = `${pathname}${qs ? `?${qs}` : ""}`;
  useIsoLayoutEffect(() => {
    const inArctic = isShopPage || isArcticProfile;
    const prev = lastPathRef.current;
    try {
      if (inArctic && prev && !prev.arctic) sessionStorage.setItem(ARCTIC_ORIGIN_KEY, prev.path);
      if (!inArctic) sessionStorage.removeItem(ARCTIC_ORIGIN_KEY);
    } catch {}
    lastPathRef.current = { path: fullPath, arctic: inArctic };
  }, [fullPath, isShopPage, isArcticProfile]);

  useIsoLayoutEffect(() => { onQuery({ qs, fromLevel }); }, [qs, fromLevel, onQuery]);

  // 📌 로그인 취소 · 실패로 "/?error=코드&callbackUrl=보던 주소" 에 떨어졌을 때 — 토스트를 띄우고 보던 곳으로 돌려보낸다.
  //    돌아가는 동안 홈을 그리지 않는다(홈이 번쩍 보였다 넘어가지 않게). ?callbackUrl 만 있으면 로그인 화면 자리 → 로그인 창을 연다
  const authError = searchParams.get("error");
  const authBack = pathname === "/" ? searchParams.get("callbackUrl") : null;
  const authLanding = (!!authError && (pathname === "/" || !!authErrorText(authError))) || !!authBack;
  useEffect(() => {
    if (!authLanding) return;
    onAuthLanding(authError);
    const target = sameSitePath(authBack) || sameSitePath(window.location.href) || "/";
    // 📌 같은 경로에서 쿼리(?error)만 지울 때는 router.replace 가 주소를 바꾸지 않아 자리 표시만 남았다(홈이 빈 화면) —
    //    replaceState 는 Next 라우터와 이어져 useSearchParams 도 함께 바뀐다
    if (new URL(target, window.location.origin).pathname === window.location.pathname) window.history.replaceState(null, "", target);
    else router.replace(target);
  }, [authLanding, authError, authBack, onAuthLanding, router]);

  if (!mounted || authLanding) return <PagePlaceholder />;
  if (maintenance) return <>{maintenance}</>;
  // 📌 관리자 화면 — 좌측 메뉴(PC) / 페이지 단추 + 메뉴 판(모바일) + 전체 폭 본문. 사이트 푸터는 숨긴다
  if (isAdminSurfaceOf(realAdmin, admin, pathname, searchParams.get("admin"))) {
    return (
      <div className="w-full flex-1 flex flex-col lg:flex-row">
        <AdminNav />
        <div className="flex-1 min-w-0 flex flex-col">{children}</div>
      </div>
    );
  }
  return <>{children}</>;
}

// 📌 페이지 전환 시 상단 크림슨 프로그레스 바
function RouteProgress({ pathname }: { pathname: string }) {
  const [animKey, setAnimKey] = useState(0);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    setAnimKey((k) => k + 1);
  }, [pathname]);

  if (animKey === 0) return null;
  return (
    <div key={animKey} className="fixed top-0 left-0 right-0 z-[300] h-[2px] pointer-events-none">
      <div className="h-full bg-gradient-to-r from-[#e91e3f] to-[#ff5c77] shadow-[0_0_10px_rgba(233,30,63,0.7)] animate-[routeBar_0.7s_cubic-bezier(0.16,1,0.3,1)_forwards]"></div>
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes routeBar {
          0% { width: 0%; opacity: 1; }
          70% { width: 100%; opacity: 1; }
          100% { width: 100%; opacity: 0; }
        }
      `}} />
    </div>
  );
}

// 📌 사이트 전체를 「유저 화면으로 보기」 · 「관리 도구」 판(app/components/AdminView)으로 감싼다 — 상단 바 · 메뉴(아래)와 페이지가 같은 값을 읽는다
export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminViewProvider>
      <SiteTracker />
      <SiteChrome>{children}</SiteChrome>
    </AdminViewProvider>
  );
}

function SiteChrome({ children }: { children: React.ReactNode }) {
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  // 상단 카테고리 줄에서 마지막으로 올린 큰 분류 — 아래 패널은 이 분류의 세부만 보여 준다
  const [gnbGroup, setGnbGroup] = useState("");
  // 누르면 열린 채로 둔다(터치 · 사파리처럼 버튼에 포커스가 안 잡히는 곳에서도) — 바깥을 누르거나 페이지가 바뀌면 닫힌다
  const [gnbOpen, setGnbOpen] = useState(false);
  const [isGuestInquiryOpen, setIsGuestInquiryOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // 📌 2026-12-06 운영자 "상단 바 좀 줄이자" · "애플처럼 가자" — 바는 늘 얇은 한 줄(폰 56 · 768 이상 48), 내려도 크기가 안 바뀐다(예전 72 → 60 접힘은 없앰).
  //    카테고리에 마우스를 올리면 바 아래로 전체 폭 판이 내려오고(gnb-sheet) 뒤 화면은 흐려진다
  const gnbTimer = useRef<number | null>(null);
  const gnbHold = useCallback(() => { if (gnbTimer.current) { window.clearTimeout(gnbTimer.current); gnbTimer.current = null; } }, []);
  const gnbLeave = useCallback(() => { gnbHold(); gnbTimer.current = window.setTimeout(() => setGnbOpen(false), 140); }, [gnbHold]);

  // 📌 쿠폰함은 페이지(/profile/coupons)다 — 예전 모달 · 여는 이벤트(igloo:open-coupons)는 없앴다

  const [guestContent, setGuestContent] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [mounted, setMounted] = useState(false);
  
  const { data: session, status } = useSession();
  // 📌 주소 쿼리는 페이지 영역(RouteBody)이 읽어 알려 준다 — 여기서 useSearchParams 를 쓰면 첫 HTML 에서 헤더 · 푸터까지 빠진다.
  //    서버 · 첫 렌더는 빈 쿼리로 같게 그리고, 마운트 뒤 곧바로(그리기 전에) 실제 값으로 바뀐다
  const [routeQuery, setRouteQuery] = useState<RouteQuery>({ qs: "", fromLevel: false });
  const onQuery = useCallback((q: RouteQuery) => {
    setRouteQuery((p) => (p.qs === q.qs && p.fromLevel === q.fromLevel ? p : q));
  }, []);
  const searchParams = useMemo(() => new URLSearchParams(routeQuery.qs), [routeQuery.qs]);
  const pathname = usePathname();
  const router = useRouter();
  // 📌 카테고리 패널 — 세부 메뉴를 눌러 페이지가 바뀌면 닫는다(누른 열림 · 포커스 둘 다)
  useEffect(() => {
    setGnbOpen(false);
    const el = document.activeElement as HTMLElement | null;
    if (el && el.closest?.("[data-gnb]")) el.blur();
  }, [pathname]);
  // 열려 있을 때 바깥을 누르거나 Esc 면 닫는다
  useEffect(() => {
    if (!gnbOpen) return;
    const onDown = (e: PointerEvent) => { if (!(e.target as HTMLElement | null)?.closest?.("[data-gnb]")) setGnbOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setGnbOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [gnbOpen]);
  // 📌 2026-12-05 펼친 폴더블 — 상단 카테고리 줄 대신 세로 바 「전체 메뉴」 판. 페이지가 바뀌거나 바깥 · Esc 면 닫는다
  const [railMenu, setRailMenu] = useState(false);
  // 📌 2026-12-05 낮은 화면 창 맞춤 — 창이 화면 키에 끼어 안에서 구르면 넘친 만큼 창을 줄여 그린다(lib/windowFit)
  useEffect(() => startWindowFit(), []);
  useEffect(() => { setRailMenu(false); }, [pathname]);
  useEffect(() => {
    if (!railMenu) return;
    const onDown = (e: PointerEvent) => { if (!(e.target as HTMLElement | null)?.closest?.("[data-rail-menu]")) setRailMenu(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setRailMenu(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [railMenu]);

  // 📌 토스트 — 로그인 취소 · 실패 안내, 비회원 문의 결과, 알림 전체 삭제.
  //    2026-11-14 사이트 공통 토스트 한 벌(app/components/Toast — 위 가운데 흰 판)로 옮겼다. 예전 아래 가운데 먹 알약은 없앴다
  const showToast = useCallback((msg: string, kind?: ToastKind) => {
    siteToast(msg, kind || toastKindOf(msg));
  }, []);
  // 📌 2026-10-04 로그인 창 한 벌(app/components/LoginPrompt) — 어디서든 openLogin({ context, onClose }) 으로 연다.
  //    맥락 칩(ARCTIC · 구매 등) · 닫을 때 할 일(경매방 직접 주소 → /auction) · 연 화면을 같이 기억한다.
  //    연 화면을 벗어나면(링크 · 뒤로가기) 할 일 없이 조용히 닫는다 — 다른 화면에 남은 창이 엉뚱한 곳으로 보내지 않게
  const [loginCtx, setLoginCtx] = useState<LoginContext | null>(null);
  const loginOnCloseRef = useRef<(() => void) | null>(null);
  const loginAtRef = useRef<string | null>(null);
  const loginReturnRef = useRef<string | null>(null); // 로그인하고 돌아올 곳(비우면 지금 화면)
  const openLoginModal = useCallback((ctx: LoginContext | null = null, onClose: (() => void) | null = null, at: string | null = null, returnTo: string | null = null) => {
    setLoginCtx(ctx);
    loginOnCloseRef.current = onClose;
    loginAtRef.current = at;
    loginReturnRef.current = returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : null;
    setIsGuestInquiryOpen(false);
    setIsLoginModalOpen(true);
  }, []);
  useEffect(() => onLoginRequest((o) => openLoginModal(o.context || null, o.onClose || null, window.location.pathname, o.returnTo || null)), [openLoginModal]);
  // 창 안 링크(이용약관)로 나갈 때 — 맡긴 닫기 할 일 없이 조용히 닫는다
  const leaveLoginModal = useCallback(() => {
    loginOnCloseRef.current = null;
    loginAtRef.current = null;
    setIsLoginModalOpen(false);
    setIsGuestInquiryOpen(false);
  }, []);
  // 로그인 오류로 "/" 에 떨어졌을 때(RouteBody 가 보던 곳으로 돌려보낸다) — 오류면 안내, 로그인 화면 자리면 로그인 창
  //    (돌려보내며 주소가 바뀌므로 연 화면은 적지 않는다 — 바뀐 화면에서도 창이 남게)
  const onAuthLanding = useCallback((code: string | null) => {
    if (code) {
      setIsLoginModalOpen(false);
      showToast(authErrorText(code) || "로그인하지 못했습니다. 다시 시도해 주세요.");
    } else {
      openLoginModal();
    }
  }, [showToast, openLoginModal]);
  // 닫기(X · 바깥 · Esc) — 로그인 · 비회원 문의 둘 다 닫고, 연 쪽이 맡긴 할 일을 한 번 한다
  const closeLoginModal = useCallback(() => {
    setIsLoginModalOpen(false);
    setIsGuestInquiryOpen(false);
    const done = loginOnCloseRef.current;
    loginOnCloseRef.current = null;
    loginAtRef.current = null;
    done?.();
  }, []);
  useEffect(() => {
    const at = loginAtRef.current;
    if (!at || at === pathname) return;
    loginOnCloseRef.current = null;
    loginAtRef.current = null;
    setIsLoginModalOpen(false);
    setIsGuestInquiryOpen(false);
  }, [pathname]);

  const profileDropdownRef = useRef<HTMLDivElement>(null);
  const profilePanelRef = useRef<HTMLDivElement>(null);

  const isVerifyPage = pathname === "/verify";
  // 📌 ARCTIC(/shop) 은 라이트 테마에 자체 헤더 — 전역 크롬(헤더·모바일 독·푸터·하단 패딩)을 통째로 넘긴다.
  // 스토어에서 넘어온 프로필은 스토어 독을 그대로 쓴다 — 전역 독과 겹치므로 이쪽을 비운다.
  // 헤더·푸터는 그대로 두므로 isShopPage 에는 넣지 않는다.

  // 메뉴 활성 판정 — 항목 경로에 쿼리가 붙어 있으면(예: /level?tab=pass)
  // pathname 만으로는 절대 맞지 않고, 반대로 /level 항목이 ARCTIC 탭에서도 켜진다.
  const isMenuActive = (itemPath?: string) => {
    if (!itemPath) return false;
    const [base, qs] = itemPath.split("?");
    if (pathname !== base) return false;
    if (!qs) return !searchParams.get("tab"); // 쿼리 없는 항목은 기본 탭일 때만
    return new URLSearchParams(qs).get("tab") === searchParams.get("tab");
  };

  const isShopPage = pathname === "/arctic" || pathname?.startsWith("/arctic/");
  const isLevelPage = pathname === "/level" || !!pathname?.startsWith("/level/");
  const arcticFromLevel = routeQuery.fromLevel;
  // 📌 지금 있는 세계 — 브랜드 옆 한 칸. 줄을 따로 만들지 않는다.
  //    레벨 탭에서 ARCTIC 으로 들어왔을 때만 넓은 화면에서 앞에 "LEVEL ›" 을 붙여 돌아갈 길을 둔다
  //    (상단 메뉴에서는 둘이 나란한 곳이라 붙이지 않는다 — app/arctic/fromLevel.ts)
  const section: { name: ReactNode; href: string; parent?: { name: string; href: string } } | null = isShopPage
    ? { name: <>ARCT<span className="text-[#e91e3f]">I</span>C</>, href: "/arctic", parent: arcticFromLevel ? { name: "LEVEL", href: "/level" } : undefined }
    : (pathname === "/level" || pathname?.startsWith("/level/"))
      ? { name: <>SYSTEM <span className="text-[#e91e3f]">:</span> LEVEL</>, href: "/level" }
      // 관리자 화면(대회 룸 포함) · 글쓰기 — 브랜드 옆에 ADMIN
      : (pathname === "/admin" || pathname?.startsWith("/admin/") || pathname === "/write")
        ? { name: "ADMIN", href: "/admin" }
        // 📌 2026-11-10 서포터즈 — 페이지 머리줄(사진 · 이름 · 알약)을 걷고 브랜드 옆 한 칸으로
        : (pathname === "/supporters" || pathname?.startsWith("/supporters/"))
          ? { name: "SUPPORTERS", href: "/supporters" }
          : null;
  // 📌 흰 바탕 페이지 — 화이트 & 블랙으로 옮긴 곳. 종이색 라이트와 구분한다.
  //    경매·대회·명예의 전당은 일부러 개성 있게 만든 화면이라 여기 넣지 않는다.
  // 📌 2026-10-04 "서포터즈 아직 누런 느낌 — 동일한 화이트 톤으로" — 서포터즈도 흰 바탕(#f4f3f2 종이색 걷음)
  const WHITE_ROOTS = ["/notice", "/event", "/recruit", "/faq", "/support", "/booster", "/level", "/profile", "/verify", "/policy", "/supporters"];
  // 관리자 화면(대회 룸 빼고) · 글쓰기도 흰 바탕 — 관리자 개편(2026-09)에서 종이색을 걷었다
  const isAdminWhite = (pathname === "/admin" || (!!pathname?.startsWith("/admin/") && !pathname.startsWith("/admin/room"))) || pathname === "/write";
  // 📌 경매는 '방' 만 흰 바탕이다 — 목록(/auction)은 검은 초대장 티켓 그대로 둔다
  const isWhitePage = isShopPage || pathname === "/" || isAdminWhite || /^\/auction\/[^/]+$/.test(pathname || "") || WHITE_ROOTS.some((r) => pathname === r || !!pathname?.startsWith(r + "/"));
  // 📌 2026-12-06 바는 늘 얇은 한 줄 — 예전 「내린 뒤」 크기(작은 로고 · 도구)를 늘 쓴다
  const scrolled = true;
  // ARCTIC 에서 넘어온 내 정보(와 그 하위) — 스토어 독을 그대로 두므로 전역 독은 숨긴다
  //    (ARCTIC 들어온 곳 · "레벨에서 왔다" 표시를 적고 지우는 일은 경로와 쿼리를 같은 렌더에서 읽는 RouteBody 가 맡는다)
  const isArcticProfile = (pathname === "/profile" || !!pathname?.startsWith("/profile/")) && searchParams.get("from") === "arctic";
  const isLightPage = isWhitePage || pathname === "/profile" || pathname?.startsWith("/profile/") || pathname === "/level" || pathname?.startsWith("/level/") || (pathname?.startsWith("/admin") && !pathname.startsWith("/admin/room")) || pathname === "/write" || pathname === "/supporters" || pathname?.startsWith("/supporters/");   // 라이트 톤만 따라가는 페이지 (SYSTEM:LEVEL·관리자 화면은 ARCTIC 테마)
  // 📌 경매방 안에서는 모바일 하단 탭을 숨긴다.
  //    입찰·채팅 바가 화면 아래에 붙는데 그 위에 전역 탭까지 있으면 잘못 눌러 방을 나가게 된다.
  const isAuctionRoom = /^\/auction\/[^/]+$/.test(pathname || "");
  const userSession = session?.user as any;
  const isVerified = userSession?.isVerified;
  const hasScrimRole = userSession?.hasScrimRole;
  const isBooster = userSession?.isBooster || false;
  const isSupporter = userSession?.isSupporter || false;
  // 📌 관리자 판정은 한 곳(app/components/AdminView) — realAdmin: 관리자 계정 · isAdmin: 관리자로 보는 중(「유저 화면으로 보기」 꺼짐).
  //    아래 메뉴 · 독 · 점검 화면 · 서포터즈 줄은 isAdmin 을 따른다 — 켜면 같은 계정의 일반 유저와 똑같다
  const { realAdmin, admin: isAdmin, userView, setUserView } = useAdminView();
  const adminTools = useAdminToolList();

  // 📌 ARCTIC 공개 여부 — 비공개면 관리자에게만 메뉴에 노출한다
  //    📌 새로고침 때 독이 "닫힌 세계" 칸(대회 · 소식 · 이벤트)으로 잠깐 그려졌다가 바뀌던 것 — 모르는 동안은 null.
  //       지난번 값을 이 브라우저에 기억해 두고(마운트와 같은 커밋에 읽어 첫 독부터 맞게), 서버 값이 오면 바꾼다
  const [policy, setPolicy] = useState<{ shop: boolean; level: boolean } | null>(null);
  useEffect(() => {
    try {
      const c = JSON.parse(localStorage.getItem(DOCK_POLICY_KEY) || "null");
      if (c && typeof c.shop === "boolean" && typeof c.level === "boolean") setPolicy(c);
    } catch {}
    fetch("/api/xp/policy", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const p = { shop: !!d?.data?.shopPublic, level: !!d?.data?.levelPublic };
        setPolicy(p);
        try { localStorage.setItem(DOCK_POLICY_KEY, JSON.stringify(p)); } catch {}
      })
      .catch(() => setPolicy((prev) => prev ?? { shop: false, level: false }));
  }, []);
  const shopPublic = !!policy?.shop;
  const levelPublic = !!policy?.level;

  // 📌 관리자 패널 표시 여부 — 관리자 전용 화면에서만 좌측 패널을 붙인다 (여기선 상단 바 폭 · 푸터만, 본문 틀은 RouteBody)
  const isAdminSurface = isAdminSurfaceOf(realAdmin, isAdmin, pathname || "", searchParams.get("admin"));


  // 📌 카테고리 그룹화: 큰 카테고리 → 세부 카테고리 (메가 메뉴)
  const rawCategoryGroups = [
    { name: "소식", desc: "고급 이글루의 최신 소식", tagline: "고급 이글루의 소식", items: [{ name: "공지사항", path: "/notice", desc: "최신 소식과 주요 안내" }, { name: "이벤트", path: "/event", desc: "다양한 이벤트와 혜택" }, { name: "구인", path: "/recruit", desc: "스태프 및 서포터즈 모집" }] },
    { name: "콘텐츠", desc: "서버의 핵심 콘텐츠", tagline: "서버의 핵심 콘텐츠", items: [{ name: "SYSTEM : LEVEL", path: "/level", desc: "레벨 시스템 및 XP 대시보드" }, { name: "ARCTIC", path: "/arctic", desc: "XP로 역할과 혜택을 구매" }, { name: "대회", path: "/tournament", desc: "e스포츠 리그 허브" },{ name: "명예의 전당", path: "/hall-of-fame", desc: "역대 대회 우승 기록" }, { name: "부스터 혜택", path: "/booster", desc: "서버 부스터 전용 혜택 안내" }] },
    { name: "지원", desc: "도움이 필요하신가요?", tagline: "무엇을 도와드릴까요?", items: [{ name: "1:1 문의", path: "/support", desc: "불편 사항 및 문의 접수" }, { name: "FAQ", path: "/faq", desc: "자주 묻는 질문" }] },
  ];

  // SYSTEM : LEVEL 이 비공개면 레벨·ARCTIC 둘 다, ARCTIC 만 비공개면 ARCTIC 만 일반 유저 메뉴에서 제외 (관리자는 그대로)
  const levelOpen = levelPublic || isAdmin;

  // 📌 모바일 독 — 카테고리 줄(소식 · 이벤트 · 대회 · 경매 · 고객센터)과 겹치지 않는 것만.
  //    세계를 오가는 길과 내 것으로 채운다. 닫힌 세계는 자리에서 빠진다.
  //    알림은 상단 바 종이 맡는다 (새 알림 점 · 미리보기 · 알림함 열기) — 독에 또 두면 한 화면에 알림이 둘이 된다.
  //    📌 늘 다섯 칸 — 홈 · 내 정보는 양 끝 고정, 가운데 세 칸은 열린 세계부터 채운다.
  //       LEVEL · ARCTIC 이 닫혀 있으면(공개 전 일반 유저) 대회 · 소식 · 이벤트가 그 자리를 잇는다.
  //       네 칸이면 비어 보이고, 공개 전에는 두 칸뿐이었다.
  const dockMid = [
    ...(levelOpen ? [{ name: "SYSTEM : LEVEL", path: "/level", icon: ICON_PATHS.chart }] : []),
    ...(levelOpen && (shopPublic || isAdmin) ? [{ name: "ARCTIC", path: "/arctic", icon: ICON_PATHS.bag }] : []),
    { name: "대회", path: "/tournament", icon: ICON_PATHS.trophy },
    { name: "소식", path: "/notice", icon: ICON_PATHS.megaphone },
    { name: "이벤트", path: "/event", icon: ICON_PATHS.gift },
  ].slice(0, 3);
  const dockTabs = [
    { name: "홈", path: "/", icon: ICON_PATHS.home },
    ...dockMid,
    { name: "내 정보", path: "/profile", icon: ICON_PATHS.user },
  ];
  // 가운데 세 칸을 아직 모르면(공개 여부 · 비공개일 때 관리자 여부) 빈칸으로 자리만 잡는다 — 다른 아이콘이 번쩍이지 않게
  const dockReady = !!policy && ((policy.level && policy.shop) || status !== "loading");

  const categoryGroups = rawCategoryGroups.map((g) => ({
    ...g,
    items: g.items.filter((it) => {
      if (it.path === "/level") return true; // 비공개여도 메뉴엔 남긴다 — 들어가면 예고 화면
      if (it.name === "ARCTIC") return levelOpen && (shopPublic || isAdmin);
      // 📌 부스터 혜택은 로그인해도 메뉴에 둔다 — 예전엔 로그인하면 숨기고 내 정보 › 서버 부스터로만 가게 했는데
      //    2026-10-25 운영자 "혜택 보러 들어가기가 너무 빡세" (내 정보 › 서버 부스터 줄은 그대로)
      return true;
    }),
  }));

  // 로고 줄·도구 줄의 높이 — 📌 2026-12-06 늘 같은 높이(폰 56 · 768 이상 48). 바 밑에 붙는 줄들(ARCTIC 접힌 줄 · LEVEL 폰 섹션 줄 · 글쓰기 도구 줄 · 관리 왼쪽 메뉴)도 이 값에 맞춘다
  const barH = "h-14 md:h-12";

  // 📌 점검 모드 — 관리자 외에는 점검 화면 표시
  const [isMaintenance, setIsMaintenance] = useState(false);
  useEffect(() => {
    fetch("/api/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setIsMaintenance(!!d.maintenance))
      .catch(() => {});
  }, [pathname]);

  // 📌 알림 센터 — 내 문의에 답변이 달리면 종 아이콘에 빨간 점
  const [notifications, setNotifications] = useState<any[]>([]);
  const [adminNotifs, setAdminNotifs] = useState<any[]>([]);
  const [seenNotifIds, setSeenNotifIds] = useState<Set<string>>(new Set());
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  // 📌 2026-12-05 종 알림 창 B안(운영자 "디자인 개선" → 시안 .claude/mockups/inbox/bell2.png 「B안 빠른 보기만」) —
  //    종류 칩 · 전체 삭제는 알림함 화면(app/profile/notice)에만. 창은 「새 알림」 / 「지난 알림」 두 묶음 + 머리 오른쪽 「알림함」.
  //    새 알림 = 창을 연 순간 안 읽은 줄(열면 문의 답변을 본 것으로 적으니, 여는 순간 목록을 잡아 둔다)
  const [bellNewKeys, setBellNewKeys] = useState<Set<string>>(new Set());
  const [bellFit, setBellFit] = useState(BELL_MAX); // 창 안 스크롤 금지 — 화면 키에 들어가는 줄 수(BellFit 이 줄인다)
  const notifRef = useRef<HTMLDivElement>(null);
  const notifPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem("seenAnswerIds") || "[]");
      if (Array.isArray(stored)) setSeenNotifIds(new Set(stored));
    } catch {}
  }, []);
  // 📌 알림함 화면(app/profile/notice)이 읽음 · 본 것 · 전체 삭제를 하면 "igloo:inbox" — 종이 이 기기 기록을 다시 읽고 목록도 다시 받는다(새로 고침 없이)
  const [inboxTick, setInboxTick] = useState(0);
  useEffect(() => {
    const on = () => {
      try {
        const seen = JSON.parse(localStorage.getItem("seenAnswerIds") || "[]");
        if (Array.isArray(seen)) setSeenNotifIds(new Set(seen));
        const cleared = JSON.parse(localStorage.getItem("clearedAnswerIds") || "[]");
        if (Array.isArray(cleared)) setClearedAnswerIds(new Set(cleared));
      } catch {}
      setInboxTick((n) => n + 1);
    };
    window.addEventListener("igloo:inbox", on);
    return () => window.removeEventListener("igloo:inbox", on);
  }, []);

  useEffect(() => {
    if (status !== "authenticated" || !session?.user?.name) return;
    fetch("/api/inquiry?mine=1", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data?.data) ? data.data : [];
        const answered = list
          .filter((i: any) => i.status === "답변 완료")
          .sort((a: any, b: any) => new Date(b.answeredAt || b.updatedAt || b.createdAt).getTime() - new Date(a.answeredAt || a.updatedAt || a.createdAt).getTime());
        setNotifications(answered);
      })
      .catch(() => {});

    // 📌 관리자 발송 알림 (경고·안내 등)
    const uid = (session.user as any)?.id;
    const qs = `user=${encodeURIComponent(session.user.name)}${uid ? `&id=${encodeURIComponent(uid)}` : ""}`;
    fetch(`/api/notifications?${qs}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => { if (Array.isArray(data?.data)) setAdminNotifs(data.data); })
      .catch(() => {});
  }, [status, session?.user?.name, pathname, inboxTick]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const t = event.target as Node;
      if (notifRef.current?.contains(t) || notifPanelRef.current?.contains(t)) return;
      setIsNotifOpen(false);
    };
    if (isNotifOpen) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isNotifOpen]);
  // 📌 헤더 창 열림 · 닫힘 — 닫혀도 잠깐 그려 두고 판을 흐리게 뺀다(usePresence). 여는 단추에 포커스를 돌려줄 자리
  const notifPres = usePresence(isNotifOpen);
  const notifBtnRef = useRef<HTMLButtonElement>(null);
  const profileBtnRef = useRef<HTMLButtonElement>(null);

  // 📌 알림함 화면에서 지운 문의 답변(이 기기 기록) — 종 목록에서도 뺀다. 전체 삭제는 알림함 화면에만(2026-12-05 B안)
  const [clearedAnswerIds, setClearedAnswerIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem("clearedAnswerIds") || "[]");
      if (Array.isArray(stored)) setClearedAnswerIds(new Set(stored));
    } catch {}
  }, []);
  const visibleAnswers = notifications.filter((n) => !clearedAnswerIds.has(n._id));
  // 종 목록 — 운영팀 알림 · 봇 DM 기록 · 문의 답변을 받은 시각 순으로 한 줄에(알림함과 같은 줄 — lib/inboxKinds.js · 2026-10-31 개편)
  const bellAll = [
    ...adminNotifs.map((n) => inboxRowOf(n)),
    ...visibleAnswers.map((n) => answerRowOf(n, seenNotifIds)),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  // 새 알림(위) → 지난 알림(아래), 화면 키에 들어가는 만큼만
  const bellIsNew = (r: { key: string; unread: boolean }) => r.unread || bellNewKeys.has(r.key);
  const bellShown = [...bellAll.filter(bellIsNew), ...bellAll.filter((r) => !bellIsNew(r))].slice(0, bellFit);
  const bellNewShown = bellShown.filter(bellIsNew);
  const bellOldShown = bellShown.filter((r) => !bellIsNew(r));
  const bellNewCount = bellAll.filter(bellIsNew).length;
  // 알림 한 줄 — 종류 · 시각 / 제목(줄 바꿈, 자르지 않음) / 요약 + DM 과 같은 단추. 줄 전체가 상세로, 단추만 그 위에 따로
  const bellRow = (it: ReturnType<typeof inboxRowOf>, isNew: boolean) => {
    const L = isLightPage;
    const summary = bellPlain(it.summary);
    return (
      <div key={it.key} className={`relative flex gap-3 px-5 py-3.5 transition-colors ${L ? "hover:bg-[#f7f7f7]" : "hover:bg-white/[0.04]"}`}>
        <Link href={it.href} onClick={() => setIsNotifOpen(false)} aria-label={it.title} className="absolute inset-0 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#e91e3f]/40" />
        <span aria-hidden className={`relative pointer-events-none shrink-0 w-10 h-10 flex items-center justify-center ${L ? "bg-[#f2f2f2]" : "bg-white/[0.06]"}`}>
          <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke={it.warn ? "#d01634" : L ? "#131313" : "rgba(255,255,255,0.85)"} strokeWidth={1.6}><path strokeLinecap="round" strokeLinejoin="round" d={(ICON_PATHS as Record<string, string>)[it.icon] || ICON_PATHS.bell} /></svg>
        </span>
        <div className="relative pointer-events-none min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span className={`text-[11px] font-black ${it.warn ? "text-[#d01634]" : L ? "text-[#5a5a5a]" : "text-gray-400"}`}>{it.label}</span>
            <span className={`shrink-0 text-[11px] font-bold tabular-nums ${L ? "text-[#8a8a8a]" : "text-gray-500"}`}>{agoLabel(it.at)}</span>
          </div>
          {/* 안 읽음 점은 제목 앞 틈에 — 자리를 차지하지 않는다 */}
          <p className={`relative text-[14px] font-black leading-5 break-keep [overflow-wrap:anywhere] ${L ? "text-[#131313]" : "text-white"}`}>
            {isNew && <span aria-hidden className="absolute -left-[9px] top-[7px] w-[5px] h-[5px] rounded-full bg-[#e91e3f]" />}
            {it.title}
          </p>
          {(summary || it.link) && (
            <div className="flex items-end justify-between gap-2.5">
              {summary ? <p className={`min-w-0 mt-0.5 text-[12px] leading-[17px] break-keep [overflow-wrap:anywhere] ${L ? "text-[#5a5a5a]" : "text-gray-400"}`}>{summary}</p> : <span />}
              {it.link && (
                <Link href={it.link.url} onClick={() => setIsNotifOpen(false)}
                  className={`pointer-events-auto relative z-[1] shrink-0 inline-flex items-center gap-0.5 h-7 mt-1 pl-[11px] pr-2 border text-[11.5px] font-black whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40 ${L ? "border-[#131313] bg-white text-[#131313] hover:bg-[#f2f2f2]" : "border-white/55 text-white hover:bg-white/[0.08]"}`}>
                  {it.link.label}
                  <svg aria-hidden viewBox="0 0 24 24" width={12} height={12} fill="none" stroke="currentColor" strokeWidth={2.4}><path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.chevronRight} /></svg>
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const unreadAdminCount = adminNotifs.filter((n) => !n.read).length;
  const unseenCount = visibleAnswers.filter((n) => !seenNotifIds.has(n._id)).length + unreadAdminCount;

  const markNotifsSeen = () => {
    const next = new Set(seenNotifIds);
    notifications.forEach((n) => next.add(n._id));
    setSeenNotifIds(next);
    try { localStorage.setItem("seenAnswerIds", JSON.stringify(Array.from(next).slice(-200))); } catch {}
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const t = event.target as Node;
      if (profileDropdownRef.current?.contains(t) || profilePanelRef.current?.contains(t)) return;
      setIsProfileOpen(false);
    };
    if (isProfileOpen) { document.addEventListener("mousedown", handleClickOutside); }
    return () => { document.removeEventListener("mousedown", handleClickOutside); };
  }, [isProfileOpen]);
  const profilePres = usePresence(isProfileOpen);
  // 📌 Esc 로 헤더 창(알림 · 프로필)을 닫고 여는 단추로 포커스를 돌려준다
  useEffect(() => {
    if (!isNotifOpen && !isProfileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (isNotifOpen) { setIsNotifOpen(false); notifBtnRef.current?.focus({ preventScroll: true }); }
      if (isProfileOpen) { setIsProfileOpen(false); profileBtnRef.current?.focus({ preventScroll: true }); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isNotifOpen, isProfileOpen]);

  // 로그인 오류 안내(?error=)는 RouteBody → onAuthLanding 이 토스트로 띄운다
  useEffect(() => { setMounted(true); }, []);

  // 📌 모바일 메뉴 닫힘 애니메이션 — 바로 언마운트하면 옆으로 사라지는 모션이 안 보이므로
  //    isMenuClosing 동안 slide-out을 재생한 뒤 실제로 닫는다.
  const [isMenuClosing, setIsMenuClosing] = useState(false);
  const menuCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeMobileMenu = () => {
    if (menuCloseTimer.current) return; // 이미 닫히는 중이면 무시
    // 움직임 줄이기 — 밀려 들어가는 모션이 없으니 기다리지 않고 바로 닫는다
    if (reducedMotion()) { setIsMobileMenuOpen(false); setIsMenuClosing(false); return; }
    setIsMenuClosing(true);
    menuCloseTimer.current = setTimeout(() => {
      setIsMobileMenuOpen(false);
      setIsMenuClosing(false);
      menuCloseTimer.current = null;
    }, 260);
  };

  useEffect(() => {
    // 페이지가 바뀌면(링크 이동) 애니메이션을 기다리지 않고 즉시 정리
    if (menuCloseTimer.current) { clearTimeout(menuCloseTimer.current); menuCloseTimer.current = null; }
    setIsMobileMenuOpen(false);
    setIsMenuClosing(false);
  }, [pathname]);

  // 📌 모바일 메뉴 열림 시 배경 스크롤 잠금.
  //    ⚠️ body가 아니라 html(뷰포트)에 걸어야 한다 — body에 overflow를 주면 body가 스크롤
  //    컨테이너로 승격되어 전역 sticky(알약 헤더 등)가 기준을 잃고 화면에서 사라진다.
  useEffect(() => {
    document.documentElement.style.overflowY = isMobileMenuOpen ? "hidden" : "";
    return () => { document.documentElement.style.overflowY = ""; };
  }, [isMobileMenuOpen]);

  // 📌 모바일 메뉴 — Esc로 닫기 (좁은 창의 PC 브라우저에서도 열리므로)
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeMobileMenu(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isMobileMenuOpen]);
  // 📌 서랍 안에 Tab 을 가두고(닫히면 햄버거 단추로 돌려준다), 열리면 닫기 단추로 포커스를 옮긴다
  const drawerRef = useRef<HTMLDivElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  useFocusTrap(drawerRef, isMobileMenuOpen);
  useEffect(() => {
    if (isMobileMenuOpen) drawerCloseRef.current?.focus({ preventScroll: true });
  }, [isMobileMenuOpen]);

  useEffect(() => {
    if (status === "authenticated" && session?.user) {
      // 약관 페이지는 미인증이어도 열린다 — 인증 화면의 '전문 보기'가 여기로 오는데, 되돌려보내면 읽을 수가 없다
      // 📌 2026-12-14 운영자 "알림함 열어 줘" — 알림함(목록 · 상세)도 열린다. 차단 · 추방된 사람은 서버 멤버가 아니라 여기로 밀려
      //    DM 의 「사이트에서 확인하기」(/profile?tab=notice)를 눌러도 제재 사유를 읽을 수 없었다
      //    같은 날 "문의도 열어 줘" — 1:1 문의(/support)와 답변을 읽는 내 문의 내역(/profile/inquiry)도. 운영정책 제4조 3항 이의 제기 창구
      // replace — push 로 쌓으면 뒤로가기가 원래 페이지로 돌아갔다가 다시 여기로 밀려 사이트를 떠날 수 없다
      const under = (p: string) => pathname === p || !!pathname?.startsWith(p + "/");
      const openToAll = pathname === "/policy" || pathname === "/support" || under("/profile/notice") || under("/profile/inquiry")
        || (pathname === "/profile" && ["notice", "inquiry"].includes(searchParams.get("tab") || ""));
      if (isVerified === false && !isVerifyPage && !openToAll) router.replace("/verify");
      else if (isVerified === true && hasScrimRole === true && isVerifyPage) router.replace("/");
    }
  }, [status, session, pathname, searchParams, router, isVerified, hasScrimRole, isVerifyPage]);

  // 📌 2026-11-14 보내는 동안 다시 못 보낸다 — 단추를 연타하면 같은 문의가 두 번 접수됐다.
  //    guestSending 은 GuestInquirySheet 단추(「보내는 중」 · disabled)에 넘긴다
  const [guestSending, setGuestSending] = useState(false);
  const guestSendingRef = useRef(false);
  const handleGuestInquiry = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (guestSendingRef.current) return;
    guestSendingRef.current = true;
    setGuestSending(true);
    const inquiryData = { user: "비회원 (게스트)", mainType: "비회원 문의", content: guestContent, email: guestEmail };
    try {
      const res = await fetch("/api/inquiry", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(inquiryData) });
      if (res.ok) { showToast("문의가 접수되었습니다.", "ok"); setIsGuestInquiryOpen(false); setGuestContent(""); setGuestEmail(""); }
      // 📌 점검 중(503)엔 서버 문구 그대로 — 점검 화면에서도 상단의 비회원 문의는 열린다
      else if (res.status === 503) showToast((await res.json().catch(() => null))?.message || "점검 중입니다.", "err");
      else showToast("문의를 접수하지 못했습니다.");
    } catch {
      showToast("서버와 통신하지 못했습니다.");
    } finally {
      guestSendingRef.current = false;
      setGuestSending(false);
    }
  };

  // 📌 점검 모드 화면 (관리자는 정상 이용 가능) — 페이지 자리에 대신 그린다
  //    「유저 화면으로 보기」 중이면 관리자도 점검 화면을 본다. 관리 콘솔(/admin · /write)은 스위치와 상관없이 연다
  const maintenanceScreen = isMaintenance && mounted && !isAdmin && !(realAdmin && isConsolePath(pathname)) && status !== "loading" ? (
    <div className="flex-1 flex items-center justify-center px-6 py-32 relative overflow-hidden">
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] bg-[#e91e3f]/[0.06] blur-[120px] rounded-full pointer-events-none"></div>
      <div className="relative z-10 text-center max-w-md">
        <p className="text-5xl mb-8">🔧</p>
        <h1 className={`text-2xl md:text-3xl font-black tracking-tight mb-4 ${isLightPage ? "text-[#131313]" : "text-white"}`}>더 나은 이글루를 짓는 중입니다</h1>
        <p className={`text-sm leading-relaxed mb-8 ${isLightPage ? "text-[#5a5a5a]" : "text-gray-400"}`}>현재 사이트 점검이 진행 중입니다.<br />잠시 후 다시 방문해 주세요.</p>
        <a href="https://discord.gg/V2uW2nUczU" target="_blank" rel="noopener noreferrer" className="inline-block px-8 py-3.5 bg-[#5865F2] hover:bg-[#4752C4] text-white text-sm font-bold rounded-full transition-colors">디스코드에서 소식 받기</a>
      </div>
    </div>
  ) : null;

  // 📌 2026-12-05 상단 바 오른쪽 묶음(유저 화면 칩 · 효과음 · 알림 · 프로필 · 로그인 · 햄버거).
  //    펼친 폴더블 가로(railFold)에서는 상단 바를 통째로 빼고 이 묶음이 세로 바(#site-rail) 아래 칸으로 간다 — rail 이면 세로 · 아이콘만
  //    세로 바가 있는 화면(railOn — 경매 방 · 인증은 바가 없어 상단 바 그대로)에서만. ARCTIC 은 폰에선 자기 독을 쓰지만 펼친 폴더블은 이 세로 바(운영자 "상점은 대응이 안됐는데")
  //    📌 2026-12-05 접은 아이폰 듀오(폰 판)도 같은 세로 바 — 운영자 "듀오 접었을 때도 우측 바에 아이콘이 있어야 해"
  const isRail = useRailNow();
  const railOn = !isVerifyPage && !isAuctionRoom;
  const railFold = isRail && railOn && mounted;
  // 📌 2026-12-05 ARCTIC(과 ARCTIC 에서 온 내 정보)의 세로 바 — 폰처럼 사이트 탭 대신 ARCTIC 독(app/arctic/ArcticDock 과 같은 칸: 홈 · 찜 · 검색 · 장바구니 · 내 정보).
  //    운영자 "아이콘 너무 많아.." → 「ARCTIC 독으로」. 지갑 · 인벤토리는 폰처럼 스토어 줄 끝. 검색은 접은 듀오만(펼친 폴드는 스토어 줄에 검색창)
  const arcticRail = isShopPage || isArcticProfile;
  const shopCounts = useStoredCounts(railFold && arcticRail && status === "authenticated");
  const arcticTabs = [
    { key: "home", name: "ARCTIC 홈", path: "/arctic", icon: ICON_PATHS.home, on: pathname === "/arctic", n: 0 },
    { key: "wish", name: "찜한 상품", path: "/arctic/wish", icon: ICON_PATHS.heart, on: pathname === "/arctic/wish", n: shopCounts.wish },
    { key: "search", name: "상품 검색", path: "/arctic?panel=search", icon: ICON_PATHS.search, on: false, n: 0 },
    { key: "cart", name: "장바구니", path: "/arctic/cart", icon: ICON_PATHS.cart, on: pathname === "/arctic/cart", n: shopCounts.cart },
    { key: "me", name: "내 정보", path: "/profile?from=arctic", icon: ICON_PATHS.user, on: isArcticProfile, n: 0 },
  ];
  // 상점 메인이면 그 자리 검색 판(ArcticShopBody 가 듣는다), 다른 화면이면 상점 메인 검색 판으로
  const arcticSearch = () => {
    if (pathname === "/arctic") window.dispatchEvent(new Event("arctic:search"));
    else router.push("/arctic?panel=search");
  };
  // 세로 바 한 덩이의 판(폰 아래 독과 같은 판) — 바(#site-rail)는 투명한 기둥이고 덩이마다 이 판을 입는다
  //    아이폰 듀오(railr)는 위 끝에 카메라가 있어 바를 56px 아래부터(운영자 "위에 카메라 있고 그래서 저기까지는 못 넣을 텐데")
  const railCap = `rail:pointer-events-auto rail:p-1.5 rail:rounded-full rail:border rail:backdrop-blur-2xl ${isLightPage ? "rail:border-black/[0.07] rail:bg-white/85 rail:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.22)]" : "rail:border-white/[0.07] rail:bg-[#0b0b0b]/75 rail:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.85)]"}`;
  //    세로 바 칸은 바의 다른 칸(링크)과 같은 결 — 아이콘만 · 가운데 · 위아래 12
  const railBtn = (on: boolean) => `relative w-full flex items-center justify-center py-3 rounded-full transition-all active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40 ${on ? "text-[#e91e3f] bg-[#e91e3f]/[0.1]" : isLightPage ? "text-[#8a8a8a] hover:text-[#131313]" : "text-gray-500 hover:text-white"}`;
  const renderTools = (rail: boolean, scrolled: boolean) => (
  /* 「유저 화면」 칩이 있을 때만 폰 간격을 한 단 좁혀 한 줄에 들어가게 한다 */
  <div className={rail ? "flex flex-col gap-1" : `order-3 flex flex-1 md:basis-0 min-w-0 justify-end items-center ${userView ? "gap-2" : "gap-3"} md:gap-4 relative z-10 h-full`}>
              {!mounted || status === "loading" ? (
                 <div className={rail ? "h-[92px]" : "w-20 h-8"}></div>
              ) : status === "authenticated" && session ? (
                <>
                {/* 📌 「유저 화면」 칩 — 켜져 있는 동안만. 누르면(×) 끈다. 상단 바 한 줄 안에 들어가게 작게.
                       세로 바에서는 눈 아이콘 한 칸(빨간 점 — 켜져 있다는 표시) */}
                {userView && rail && (
                  <button type="button" onClick={() => setUserView(false)} aria-label="유저 화면 끄기" title="유저 화면 끄기" className={railBtn(false)}>
                    <svg aria-hidden viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.6}><path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.eye} /></svg>
                    <span aria-hidden className="absolute top-2.5 right-3 w-2 h-2 rounded-full bg-[#e91e3f]" />
                  </button>
                )}
                {userView && !rail && (
                  <button type="button" onClick={() => setUserView(false)} aria-label="유저 화면 끄기"
                    className={`shrink-0 inline-flex items-center gap-0.5 h-6 pl-2 pr-1.5 rounded-full text-[10px] font-black whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40 ${isLightPage ? "bg-[#131313] text-white hover:bg-[#2a2a2a]" : "bg-white text-[#131313] hover:bg-white/85"}`}>
                    유저 화면
                    <svg aria-hidden viewBox="0 0 24 24" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2.4}><path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.close} /></svg>
                  </button>
                )}
                {/* 📌 2026-11-15 운영자 "쿠폰함 지우는 건 모든 페이지 다" — 상단 바 쿠폰 아이콘(알림 옆)은 없앴다.
                       쿠폰함은 프로필 창(내 정보 아래) · 모바일 메뉴 · 내 정보 화면으로 간다. ARCTIC 은 지갑(app/arctic/ArcticWallet)도 쿠폰을 보여 준다 */}
                {/* 📌 효과음 크기(2026-11-13) — LEVEL 에서만, 알림 종 왼쪽 ♪ */}
                {pathname?.startsWith("/level") && <SfxVolume light={isLightPage} scrolled={scrolled} rail={rail} />}
                {/* 📌 알림 센터 종 아이콘 */}
                <div className={rail ? "flex flex-col" : "relative flex items-center"} ref={notifRef}>
                  <button ref={notifBtnRef} type="button" onClick={() => {
                    if (!isNotifOpen) {
                      setBellNewKeys(new Set(bellAll.filter((r) => r.unread).map((r) => r.key))); // 여는 순간의 안 읽은 줄 = 「새 알림」
                      setBellFit(BELL_MAX);
                      markNotifsSeen();
                    }
                    setIsNotifOpen(!isNotifOpen);
                  }} aria-label="알림" aria-haspopup="true" aria-expanded={isNotifOpen}
                    className={rail ? railBtn(isNotifOpen) : `relative rounded-full transition-[padding,color] duration-500 ease-out outline-none focus-visible:ring-2 ${isLightPage ? "focus-visible:ring-[#131313]/25" : "focus-visible:ring-white/50"} ${isNotifOpen ? "text-[#e91e3f]" : isLightPage ? "text-[#5a5a5a] hover:text-[#131313]" : "text-gray-400 hover:text-white"} ${scrolled ? "p-1.5" : "p-2"}`}>
                    <svg xmlns="http://www.w3.org/2000/svg" fill={isNotifOpen ? "currentColor" : "none"} viewBox="0 0 24 24" strokeWidth={rail ? 1.6 : 1.8} stroke="currentColor" className={`transition-all duration-500 ${rail ? "w-5 h-5" : scrolled ? "w-[18px] h-[18px]" : "w-5 h-5"}`}><path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.bell} /></svg>
                    {unseenCount > 0 && (
                      <span className={`absolute w-2 h-2 rounded-full bg-[#e91e3f] shadow-[0_0_6px_rgba(233,30,63,0.8)] ${rail ? "top-2.5 right-3" : "top-1.5 right-1.5"}`}></span>
                    )}
                  </button>
  
                  {notifPres.shown && (
                    <HeaderPopover anchorRef={notifRef} panelRef={notifPanelRef} className={`w-auto sm:w-[372px] rounded-2xl border overflow-hidden backdrop-blur-xl ${notifPres.leaving ? "ux-out-bg" : "overlay-in"} ${isLightPage ? "bg-white/95 border-[#ededed] shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)]" : "bg-[#141414]/90 border-white/[0.08] shadow-[0_28px_56px_-28px_rgba(0,0,0,0.8)]"}`}>
                      <BellFit n={bellFit} setN={setBellFit} />
                      <div className="hdr-drop">
                      {/* 머리 — 「알림」 + 새 알림 수 알약 · 오른쪽 「알림함」(종류 칩 · 전체 삭제는 알림함 화면에). 판은 프로필 창과 같은 블러 (색 번짐 없음) */}
                      <div className="px-5 h-[54px] flex items-center justify-between">
                        <span className={`flex items-center text-[16px] font-black ${isLightPage ? "text-[#131313]" : "text-white"}`}>
                          알림
                          {bellNewCount > 0 && <span className="ml-2 inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-[#e91e3f] text-white text-[11px] font-black leading-5 tabular-nums">{bellNewCount}</span>}
                        </span>
                        <Link href="/profile/notice" onClick={() => setIsNotifOpen(false)}
                          className={`inline-flex items-center gap-0.5 h-8 -mr-1.5 pl-2 pr-1.5 text-[12px] font-black transition-colors outline-none focus-visible:underline ${isLightPage ? "text-[#131313] hover:text-[#e91e3f]" : "text-white hover:text-[#e91e3f]"}`}>
                          알림함
                          <svg aria-hidden viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={2.2}><path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.chevronRight} /></svg>
                        </Link>
                      </div>
                      {bellShown.length === 0 ? (
                        <div className={`px-5 py-10 text-center text-[12px] border-t ${isLightPage ? "text-[#8a8a8a] border-[#ededed]" : "text-gray-500 border-white/[0.07]"}`}>알림이 없습니다.</div>
                      ) : (
                        ([["새 알림", bellNewShown], ["지난 알림", bellOldShown]] as const).map(([title, rows]) => rows.length > 0 && (
                          <section key={title} className={`border-t ${isLightPage ? "border-[#ededed]" : "border-white/[0.07]"}`}>
                            <p className={`px-5 pt-2.5 pb-0.5 text-[11px] font-black ${isLightPage ? "text-[#8a8a8a]" : "text-gray-500"}`}>{title}</p>
                            <div className={`divide-y ${isLightPage ? "divide-[#f0f0f0]" : "divide-white/[0.05]"}`}>
                              {rows.map((it) => bellRow(it, title === "새 알림"))}
                            </div>
                          </section>
                        ))
                      )}
                      </div>
                    </HeaderPopover>
                  )}
                </div>
  
                <div className={rail ? "flex flex-col" : "relative flex items-center h-full"} ref={profileDropdownRef}>
                  <button ref={profileBtnRef} type="button" onClick={() => setIsProfileOpen(!isProfileOpen)} aria-haspopup="true" aria-expanded={isProfileOpen} aria-label={rail ? "내 계정" : undefined}
                    className={rail ? `w-full flex items-center justify-center py-2 rounded-full transition-all active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40 ${isProfileOpen ? "bg-[#e91e3f]/[0.1]" : ""}` : `hidden md:flex items-center gap-2 rounded-full hover:bg-white/5 transition-all duration-500 outline-none focus-visible:ring-2 ${isLightPage ? "focus-visible:ring-[#131313]/25" : "focus-visible:ring-white/50"} ${scrolled ? "p-1" : "p-1.5"}`}>
                    <img src={session.user?.image || ""} alt="Profile" className={`rounded-full bg-gray-700 transition-all duration-500 ${rail ? `w-8 h-8 ${isProfileOpen ? "ring-2 ring-[#e91e3f]" : ""}` : scrolled ? "w-7 h-7" : "w-8 h-8"}`} />
                    <div className={`${rail ? "hidden" : "flex"} items-center gap-2 ml-1 fold:hidden`}>
                      <span className={`font-bold transition-[font-size,letter-spacing] duration-500 ease-out ${isLightPage ? "text-[#131313]" : "text-white"} ${scrolled ? "text-[13px]" : "text-sm"}`}>{nickOf(session.user)}</span>{/* 📌 2026-11-01 서버 별명(조회 · 관리자 판정은 session.user.name 그대로) */}
                      <VerifyIcon isVerified={isVerified} hasScrimRole={hasScrimRole} dark={!isLightPage} />
                    </div>
                  </button>
                  
                  {profilePres.shown && (
                    <HeaderPopover anchorRef={profileDropdownRef} panelRef={profilePanelRef} className={`w-auto sm:w-[280px] rounded-2xl border overflow-hidden backdrop-blur-xl ${profilePres.leaving ? "ux-out-bg" : "overlay-in"} ${isLightPage ? "bg-white/95 border-[#ededed] shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)]" : "bg-[#141414]/90 border-white/[0.08] shadow-[0_28px_56px_-28px_rgba(0,0,0,0.8)]"}`}>
                      <div className="hdr-drop">
                      {/* 머리 — 사진 · 이름 · 배지. 판은 색 번짐 없이 뒤가 살짝 비치는 블러 (헤더 바와 같은 결) */}
                      <div className="px-5 pt-5 pb-4 flex items-center gap-3.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={session.user?.image || ""} alt="" className="w-11 h-11 rounded-full bg-gray-700 shrink-0" />
                        <div className="min-w-0">
                          <p className={`text-[15px] font-black truncate ${isLightPage ? "text-[#131313]" : "text-white"}`}>{nickOf(session.user)}</p>
                          <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                            <VerifyBadge isVerified={isVerified} hasScrimRole={hasScrimRole} dark={!isLightPage} />
                            {isBooster && <span className={`inline-flex items-center h-5 px-2 rounded-full text-[10px] font-bold bg-[#ff41cf]/10 border border-[#ff41cf]/25 ${isLightPage ? "text-[#c2189b]" : "text-[#ff6fdc]"}`}>SERVER BOOSTER</span>}
                            {isSupporter && <span className={`inline-flex items-center h-5 px-2 rounded-full text-[10px] font-bold bg-[#3f83b8]/10 border border-[#3f83b8]/25 ${isLightPage ? "text-[#2f6fa3]" : "text-[#7db4df]"}`}>SUPPORTERS</span>}
                          </div>
                        </div>
                      </div>
                      {/* 메뉴 — 아이콘 + 이름 한 줄씩 (관리자도 같은 모양, 빨강은 로그아웃에만) */}
                      <div className={`border-t px-2 py-2 ${isLightPage ? "border-[#ededed]" : "border-white/[0.07]"}`}>
                        {!isVerifyPage && (
                          <Link href="/profile" onClick={() => setIsProfileOpen(false)} className={`flex items-center gap-3 h-10 px-3 rounded-xl text-[13px] font-bold transition-colors ${isLightPage ? "text-[#131313] hover:bg-[#f2f2f2]" : "text-gray-200 hover:bg-white/[0.06]"}`}>
                            <svg aria-hidden viewBox="0 0 24 24" className={`w-[18px] h-[18px] -translate-y-px ${isLightPage ? "text-[#5a5a5a]" : "text-gray-400"}`} fill="none" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.user} /></svg>
                            내 정보
                          </Link>
                        )}
                        {/* 📌 2026-11-15 상단 바 쿠폰 아이콘을 없애고 여기(내 정보 아래)로 — 예전 아이콘처럼 인증 유저만 */}
                        {!isVerifyPage && isVerified && (
                          <Link href="/profile/coupons" onClick={() => setIsProfileOpen(false)} className={`flex items-center gap-3 h-10 px-3 rounded-xl text-[13px] font-bold transition-colors ${isLightPage ? "text-[#131313] hover:bg-[#f2f2f2]" : "text-gray-200 hover:bg-white/[0.06]"}`}>
                            <svg aria-hidden viewBox="0 0 24 24" className={`w-[18px] h-[18px] -translate-y-px ${isLightPage ? "text-[#5a5a5a]" : "text-gray-400"}`} fill="none" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.ticket} /></svg>
                            쿠폰함
                          </Link>
                        )}
                        {!isVerifyPage && (isSupporter || isAdmin) && (
                          <Link href="/supporters" onClick={() => setIsProfileOpen(false)} className={`flex items-center gap-3 h-10 px-3 rounded-xl text-[13px] font-bold transition-colors ${isLightPage ? "text-[#131313] hover:bg-[#f2f2f2]" : "text-gray-200 hover:bg-white/[0.06]"}`}>
                            <svg aria-hidden viewBox="0 0 24 24" className={`w-[18px] h-[18px] -translate-y-px ${isLightPage ? "text-[#5a5a5a]" : "text-gray-400"}`} fill="none" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.shieldCheck} /></svg>
                            서포터즈
                          </Link>
                        )}
                        {isAdmin && (
                          <Link href="/admin" onClick={() => setIsProfileOpen(false)} className={`flex items-center gap-3 h-10 px-3 rounded-xl text-[13px] font-bold transition-colors ${isLightPage ? "text-[#131313] hover:bg-[#f2f2f2]" : "text-gray-200 hover:bg-white/[0.06]"}`}>
                            <svg aria-hidden viewBox="0 0 24 24" className={`w-[18px] h-[18px] -translate-y-px ${isLightPage ? "text-[#5a5a5a]" : "text-gray-400"}`} fill="none" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.key} /></svg>
                            관리자 페이지
                          </Link>
                        )}
                        {/* 📌 「유저 화면으로 보기」 — 관리자 계정만(켜져 있어도 보인다 — 여기서 끈다) */}
                        <UserViewSwitchRow light={!!isLightPage} />
                      </div>
                      {/* 📌 관리 도구 — 지금 화면이 올린 테스트 도구만(없으면 칸째 없음). 관리자로 보는 중일 때만 */}
                      {isAdmin && adminTools.length > 0 && (
                        <div className={`border-t px-2 py-2 ${isLightPage ? "border-[#ededed]" : "border-white/[0.07]"}`}>
                          <p className={`px-3 pt-1 pb-1.5 text-[11px] font-black tracking-[0.08em] ${isLightPage ? "text-[#8a8a8a]" : "text-gray-500"}`}>관리 도구</p>
                          {adminTools.map((t) => <AdminToolRow key={t.key} tool={t} light={!!isLightPage} />)}
                        </div>
                      )}
                      <div className={`border-t px-2 py-2 ${isLightPage ? "border-[#ededed]" : "border-white/[0.07]"}`}>
                        <button type="button" onClick={() => { setIsProfileOpen(false); signOut(); }} className={`w-full h-10 px-3 rounded-xl text-left text-[13px] font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40 ${isLightPage ? "text-[#d01634] hover:bg-[#e91e3f]/[0.06]" : "text-[#ff5c77] hover:bg-[#e91e3f]/10"}`}>로그아웃</button>
                      </div>
                      </div>
                    </HeaderPopover>
                  )}
                </div>
                </>
              ) : rail ? (
                /* 세로 바 — 글자 알약 대신 디스코드 색 동그라미(들어가기 아이콘) */
                <button type="button" onClick={() => openLoginModal(null, null, window.location.pathname)} aria-label="로그인" title="로그인"
                  className="mx-auto my-1 w-10 h-10 rounded-full flex items-center justify-center bg-[#5865F2] hover:bg-[#4752C4] text-white transition-colors active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-[#5865F2]/40">
                  <svg aria-hidden viewBox="0 0 24 24" className="w-5 h-5 -translate-x-px" fill="none" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l3 3m0 0l-3 3m3-3H2.25" /></svg>
                </button>
              ) : (
                <button onClick={() => openLoginModal(null, null, window.location.pathname)} className={`flex items-center px-4 py-1.5 bg-[#5865F2] hover:bg-[#4752C4] text-white text-[13px] font-bold rounded-full transition-colors outline-none focus-visible:ring-2 ${isLightPage ? "focus-visible:ring-[#131313]/25" : "focus-visible:ring-white/50"}`}>로그인</button>
              )}

              {!rail && !isVerifyPage && mounted && (
                <button onClick={() => { setIsMenuClosing(false); setIsMobileMenuOpen(true); }} aria-label="메뉴 열기" className={`pc-hidden md:hidden p-2 -mr-1 outline-none ${isLightPage ? "text-[#5a5a5a] hover:text-[#131313]" : "text-gray-300 hover:text-white"}`}>
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.menu} /></svg>
                </button>
              )}
            </div>
  );

  return (
    <div className={`site-wrap flex flex-col min-h-screen ${isWhitePage ? "bg-white" : isLightPage ? "bg-[#f4f3f2]" : "bg-[#090909]"}`}>
      <ScrollLock />
      <style dangerouslySetInnerHTML={{ __html: CHROME_CSS }} />
      <RouteProgress pathname={pathname} />
      {/* 📌 경매방 모바일에서는 전역 헤더를 감춘다 — 경매 바가 자체 뒤로가기를 갖고 있고,
             헤더가 두 겹으로 쌓이면 내용 영역이 그만큼 좁아진다 */}
      {/* 📌 상단 바 — 로고 줄과 카테고리 줄이 한 덩어리로 붙어 다닌다.
             처음엔 두 줄(로고 · 카테고리), 내리면 한 줄로 접혀 카테고리가 계속 따라온다.
             ⚠️ sticky 가 아니라 fixed + 같은 높이의 자리(아래 spacer)다. sticky 로 두면 바가 접힐 때
                문서 높이가 76px 줄고, 그만큼 스크롤 위치가 당겨져 다시 펴지는 일이 반복돼 카테고리가 위아래로 튄다. */}
      {/* 📌 2026-12-05 펼친 폴더블 가로(fold) — 세로 바가 있는 화면은 상단 바를 통째로 뺀다(키 540 안팎에서 72px 가 아깝다).
             로고 줄은 없고, 알림 · 프로필 · 효과음은 세로 바 아래 칸으로(renderTools), 카테고리는 바의 「전체 메뉴」로 */}
      {!isAuctionRoom && <div aria-hidden className={`h-14 md:h-12 flex-shrink-0 ${railOn ? "rail:hidden" : ""}`} />}
      {/* 📌 2026-12-06 카테고리 판이 열리면 뒤 화면을 흐리게 덮는다(애플 상단 메뉴처럼). 마우스가 여기로 오면 닫힌다 */}
      {!isAuctionRoom && (
        <div aria-hidden onMouseEnter={() => { gnbHold(); setGnbOpen(false); }}
          className={`gnb-dim hidden md:block fixed inset-0 z-[39] backdrop-blur-[18px] ${isLightPage ? "bg-[#e8e8ed]/40" : "bg-black/45"} ${gnbOpen ? "on" : ""} ${railOn ? "rail:hidden" : ""}`} />
      )}
      <div className={`fixed top-0 left-0 right-0 z-40 ${isAuctionRoom ? "hidden" : ""} ${railOn ? "rail:hidden" : ""}`}>
      <header className={`w-full border-b transition-colors duration-300 ${gnbOpen ? "gnb-hd-on" : ""} ${
        gnbOpen
          ? (isWhitePage ? "border-transparent bg-white" : isLightPage ? "border-transparent bg-[#f4f3f2]" : "border-transparent bg-[#090909]")
          : (isWhitePage ? "border-[#ededed] bg-white/95 backdrop-blur-md"
            : isLightPage ? "border-black/[0.08] bg-[#f4f3f2]/95 backdrop-blur-md"
            : "border-white/10 bg-[#090909]/90 backdrop-blur-md")
      }`}>
        {/* 관리자 화면은 본문이 화면 끝까지라 상단 바도 넓게 — 로고가 좌측 메뉴와 같은 줄에 선다 */}
        <div className={`${isAdminSurface ? "max-w-none" : "max-w-7xl"} mx-auto px-5 md:px-6 flex items-center gap-4 md:gap-6 relative ${barH}`}>
          {/* 📌 2026-12-05 펼친 폴더블 가로(fold) — 가운데 정렬로는 「고급 이글루 | SYSTEM : LEVEL」과 카테고리가 겹친다(816 폭).
                 왼쪽 묶음을 가장 긴 구역명 폭(320)으로 고정하고 카테고리를 바로 뒤에 — 페이지마다 카테고리 자리는 같다 */}
          <div className="flex items-center gap-3 md:gap-4 h-full z-10 min-w-0 flex-1 md:basis-0 fold:flex-none fold:w-[320px]">
            {isVerifyPage ? (
              <span className={`shrink-0 font-black tracking-[0.04em] leading-none cursor-default select-none text-[18px] md:text-[17px] ${isLightPage ? "text-[#131313]" : "text-white"}`}>고급 이글루</span>
            ) : (
              /* 📌 브랜드는 어느 화면에서나 "고급 이글루" 하나. 지금 있는 곳(SYSTEM : LEVEL · ARCTIC)은
                     아래 카테고리 줄이 알려 준다 — 화면마다 로고가 달라지면 같은 사이트로 안 읽힌다. */
              <>
                {/* 📌 로고는 모든 화면에서 같은 크기 · 같은 굵기 — 경매 · 대회 · 명예의 전당(다크)만 작고 자간 넓은 옛 모양이라 달라 보였다. 색만 바탕을 따른다 */}
                <Link href="/" className={`shrink-0 font-black tracking-[0.04em] leading-none transition-colors text-[18px] md:text-[17px] ${isLightPage ? "text-[#131313] hover:text-[#e91e3f]" : "text-white hover:text-[#ff5c77]"}`}>고급 이글루</Link>
                {section && (
                  <>
                    <span className={`hidden md:block shrink-0 w-px h-4 ${isLightPage ? "bg-[#d4d4d4]" : "bg-white/20"}`} />
                    {section.parent && (
                      <>
                        <Link href={section.parent.href} className={`hidden lg:inline fold:hidden shrink-0 font-black tracking-[0.14em] leading-none whitespace-nowrap transition-colors text-[13px] ${isLightPage ? "text-[#a3a3a3] hover:text-[#131313]" : "text-white/40 hover:text-white"}`}>
                          {section.parent.name}
                        </Link>
                        <span aria-hidden className={`hidden lg:inline fold:hidden shrink-0 font-black leading-none ${isLightPage ? "text-[#c4c4c4]" : "text-white/25"}`}>›</span>
                      </>
                    )}
                    <Link href={section.href} className={`hidden md:inline shrink-0 font-black tracking-[0.14em] leading-none whitespace-nowrap transition-colors text-[13px] ${isLightPage ? "text-[#131313] hover:text-[#e91e3f]" : "text-white hover:text-[#ff5c77]"}`}>
                      {section.name}
                    </Link>
                  </>
                )}
              </>
            )}
          </div>
          
          {/* 📌 오른쪽 묶음 — 펼친 폴더블(railFold)이면 세로 바 안으로 옮겨 간다(renderTools) */}
          {!railFold && renderTools(false, scrolled)}

          {/* ── 카테고리 줄 — 모든 화면이 같은 방식. 내리면 로고 옆으로 접혀 계속 보인다 ── */}
          {!isVerifyPage && (status !== "authenticated" || isVerified) && (
            /* 📌 2026-12-05 펼친 폴더블 가로(fold) — 세로 바가 있는 화면에서는 이 줄을 빼고 바의 「전체 메뉴」 판이 맡는다.
                   바가 없는 화면(경매 방 · ARCTIC · 인증)은 이 줄이 유일한 길이라 남긴다 */
            <div data-gnb onMouseEnter={gnbHold} onMouseLeave={gnbLeave} className={`order-2 relative fold:static hidden md:flex items-center shrink-0 h-full ${!isAuctionRoom && !isShopPage && !isArcticProfile ? "fold:hidden" : ""}`}>
              {/* 큰 분류만 이 줄에 세우고, 세부는 바 아래 전체 폭 판(gnb-sheet)이 맡는다.
                     모바일은 펼치지 않고 햄버거 메뉴가 같은 일을 한다. ── */}
              <nav className="flex items-center gap-6 md:gap-9 h-full min-w-0 overflow-x-auto md:overflow-visible no-bar md:justify-center">
                {categoryGroups.map((group) => {
                  const on = group.items.some((it) => pathname === it.path || !!pathname?.startsWith(it.path + "/"));
                  const open = gnbOpen && gnbGroup === group.name;
                  return (
                    <div key={group.name} className="shrink-0 h-full" onMouseEnter={() => { gnbHold(); setGnbGroup(group.name); setGnbOpen(true); }}>
                      {/* 📌 큰 분류는 페이지로 가지 않는다 — 마우스는 올리면 열리고, 터치는 누르면 열고 닫는다 */}
                      <button type="button" aria-haspopup="true" aria-expanded={open}
                        onClick={() => {
                          const hover = window.matchMedia?.("(hover: hover)").matches;
                          setGnbOpen((o) => (hover ? true : !(o && gnbGroup === group.name)));
                          setGnbGroup(group.name);
                        }}
                        className={`relative h-full flex items-center text-[13px] font-semibold tracking-[-0.01em] transition-colors outline-none focus-visible:underline ${
                          on || open ? (isLightPage ? "text-[#131313]" : "text-white")
                             : (isLightPage ? "text-[#5a5a5a] hover:text-[#131313]" : "text-gray-400 hover:text-white")
                        }`}>
                        {group.name}
                      </button>
                    </div>
                  );
                })}
              </nav>

              {/* 📌 SYSTEM : LEVEL · ARCTIC 은 카테고리 줄에 세우지 않는다 —
                     홈 가운데(브랜드와 소식 사이)에서 크게 안내하고, 줄에서는 '콘텐츠' 묶음 안으로 간다. */}
            </div>
          )}
        </div>

      </header>

      {/* ── 📌 2026-12-06 카테고리 판(애플 상단 메뉴 결) — 바와 같은 바탕으로 이어져 전체 폭으로 내려온다.
             왼쪽 첫 칸 = 올린 분류의 세부를 크게, 오른쪽 칸들 = 다른 두 분류를 작게(한 판에서 다 갈 수 있게).
             판 키는 분류와 상관없이 같다(가장 긴 「콘텐츠」 다섯 줄 기준) — 분류를 옮겨 다녀도 판이 들썩이지 않는다.
             글자는 왼쪽 로고 선에 맞춘다. 지금 있는 곳만 빨강.
             📌 2026-12-07 운영자 "마우스를 잠깐 올리고 바로 내리면 다시 올라가" — 펼쳐지는 0.38초 동안 아직 안 그려진 아래쪽(clip-path)은 마우스를 못 받아
             뒤 흐림(gnb-dim)에 먼저 닿아 닫혔다. 그려지는 모양(clip-path)은 안쪽 판(gnb-pane)만 맡고, 마우스를 받는 바깥 칸은 열리는 순간부터 판 전체 크기 ── */}
      {!isVerifyPage && (status !== "authenticated" || isVerified) && (() => {
        const g = categoryGroups.find((x) => x.name === gnbGroup) || categoryGroups[0];
        const rest = categoryGroups.filter((x) => x.name !== g.name);
        const curOf = (p: string) => pathname === p || !!pathname?.startsWith(p + "/");
        let i = 0;
        return (
          <div data-gnb onMouseEnter={gnbHold} onMouseLeave={gnbLeave} inert={!gnbOpen}
            className={`gnb-sheet ${gnbOpen ? "on" : ""} hidden md:block absolute left-0 right-0 top-full ${!isAuctionRoom && !isShopPage && !isArcticProfile ? "fold:hidden" : ""}`}>
            <div className={`gnb-pane ${isWhitePage ? "bg-white" : isLightPage ? "bg-[#f4f3f2]" : "bg-[#090909]"}`}>
            <div key={g.name} className={`${isAdminSurface ? "max-w-none" : "max-w-7xl"} mx-auto px-5 md:px-6 pt-9 pb-14 flex items-start gap-x-16 lg:gap-x-20`}>
              <div className="min-w-[240px] min-h-[236px]">
                <p className={`gnb-it text-[12px] font-semibold mb-3.5 ${isLightPage ? "text-[#8a8a8a]" : "text-white/45"}`} style={{ "--i": i++ } as CSSProperties}>{g.name}</p>
                <ul className="flex flex-col gap-1.5">
                  {g.items.map((it) => (
                    <li key={it.path} className="gnb-it" style={{ "--i": i++ } as CSSProperties}>
                      <Link href={it.path} onClick={() => setGnbOpen(false)}
                        className={`inline-block text-[24px] leading-[34px] font-bold tracking-[-0.015em] whitespace-nowrap transition-colors outline-none focus-visible:underline ${
                          curOf(it.path) ? "text-[#e91e3f]" : isLightPage ? "text-[#2a2a2a] hover:text-[#e91e3f]" : "text-[#e8e8ed] hover:text-white"}`}>{it.name}</Link>
                    </li>
                  ))}
                </ul>
              </div>
              {rest.map((x) => (
                <div key={x.name} className="min-w-[120px]">
                  <p className={`gnb-it text-[12px] font-semibold mb-3.5 ${isLightPage ? "text-[#8a8a8a]" : "text-white/45"}`} style={{ "--i": i++ } as CSSProperties}>{x.name}</p>
                  <ul className="flex flex-col gap-2">
                    {x.items.map((it) => (
                      <li key={it.path} className="gnb-it" style={{ "--i": i++ } as CSSProperties}>
                        <Link href={it.path} onClick={() => setGnbOpen(false)}
                          className={`inline-block text-[13px] leading-[20px] font-semibold whitespace-nowrap transition-colors outline-none focus-visible:underline ${
                            curOf(it.path) ? "text-[#e91e3f]" : isLightPage ? "text-[#3a3a3a] hover:text-[#131313]" : "text-white/70 hover:text-white"}`}>{it.name}</Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            </div>
          </div>
        );
      })()}
      </div>

      {/* pb-24 — 떠 있는 알약 독(12px 여백 + 약 58px 높이)에 콘텐츠 끝이 가리지 않게 */}
      <main className={`flex-1 flex flex-col w-full relative ${isShopPage ? "" : "pb-24 md:pb-0 rail:pb-6"}`}>
        {/* 📌 페이지 영역만 Suspense — 쿼리를 읽는 RouteBody 가 서버에서 멈춰도 헤더 · 푸터는 첫 HTML 에 남는다 */}
        <Suspense fallback={<PagePlaceholder />}>
          <RouteBody
            mounted={mounted}
            realAdmin={realAdmin}
            admin={isAdmin}
            onQuery={onQuery}
            onAuthLanding={onAuthLanding}
            maintenance={maintenanceScreen}
          >
            {children}
          </RouteBody>
        </Suspense>
      </main>

      {/* 📌 모바일 하단 독 바 — 화면에 붙은 사각 바 대신 떠 있는 알약 독.
             스크롤 시 상단 헤더가 변하는 알약과 같은 톤(bg #0b0b0b/75 + backdrop-blur-2xl + 얇은 흰 테두리).
             ※ bottom은 홈 인디케이터/제스처 바를 피하도록 safe-area와 12px 중 큰 값.
             (경매방에서는 오조작 방지를 위해 숨김)
             📌 2026-12-05 펼친 폴더블 가로(fold)에서는 같은 독을 세워 옆 바로 — 폴드는 왼쪽 가운데, 아이폰 듀오는 오른쪽 아래
                (애플 듀오 규칙: 옆 바는 오른쪽 끝 · 아이콘만 · 탭 바는 아래로 붙음). 바 자리만큼 사이트를 민다(globals.css #site-rail) */}
      {!isVerifyPage && !isAuctionRoom && mounted && (isRail || (!isShopPage && !isArcticProfile)) && (
        <nav id="site-rail" style={{ gridTemplateColumns: `repeat(${dockTabs.length}, minmax(0, 1fr))` }}
          className={`md:hidden fixed inset-x-3 mx-auto max-w-md bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 p-1.5 rounded-full border backdrop-blur-2xl grid rail:flex rail:flex-col rail:gap-2 rail:!p-0 rail:!border-0 rail:!bg-transparent rail:!shadow-none rail:backdrop-blur-none rail:rounded-none rail:pointer-events-none rail:left-[max(10px,env(safe-area-inset-left))] rail:right-auto rail:mx-0 rail:w-[52px] rail:max-w-none rail:top-[max(10px,env(safe-area-inset-top))] rail:bottom-[max(10px,env(safe-area-inset-bottom))] railr:left-auto railr:right-[max(10px,env(safe-area-inset-right))] railr:!top-[max(56px,calc(env(safe-area-inset-top)+12px))] ${isLightPage ? "border-black/[0.07] bg-white/85 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.22)]" : "border-white/[0.07] bg-[#0b0b0b]/75 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.85)]"}`}>
          {/* 📌 2026-12-05 세로 바는 두 덩이 — 탭 묶음(탭 · 전체 메뉴)과 도구 묶음(알림 · 프로필)이 멀리 떨어져 있어 한 판으로 잇지 않고 따로 띄운다(운영자 "중간 바 연결이 아니라 좀 따로따로").
                 폰 아래 독은 예전 그대로 한 판(이 칸은 contents — 탭이 nav 격자에 바로 선다) */}
          <div className={`contents rail:flex rail:flex-col rail:gap-1 ${railCap}`}>
          {railFold && arcticRail ? arcticTabs.map((t) => {
            const cls = `relative flex items-center justify-center py-3 rounded-full transition-all active:scale-95 ${t.key === "search" ? "!hidden duofold:!flex " : ""}${t.on ? "text-[#e91e3f] bg-[#e91e3f]/[0.1]" : isLightPage ? "text-[#8a8a8a] active:text-[#131313]" : "text-gray-500 active:text-white"}`;
            const icon = (
              <>
                <svg xmlns="http://www.w3.org/2000/svg" fill={t.on && t.key === "wish" ? "currentColor" : "none"} viewBox="0 0 24 24" strokeWidth={t.on ? 2 : 1.6} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d={t.icon} /></svg>
                {t.n > 0 && <span key={t.n} className="count-pop absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#e91e3f] text-white text-[9px] font-black flex items-center justify-center tabular-nums">{t.n}</span>}
              </>
            );
            if (t.key === "search") return <button key={t.key} type="button" onClick={arcticSearch} aria-label={t.name} title={t.name} className={cls}>{icon}</button>;
            return (
              <Link key={t.key} href={t.path} aria-label={t.n ? `${t.name} (${t.n})` : t.name} title={t.name} className={cls}
                onClick={(e) => { if (status === "unauthenticated" && t.key !== "home") { e.preventDefault(); openLoginModal(t.key === "me" ? null : LOGIN_CTX.arcticBuy); } }}>
                {icon}
              </Link>
            );
          }) : dockTabs.map((tab, i) => {
            if (!dockReady && i > 0 && i < dockTabs.length - 1) {
              return <span key={`slot-${i}`} aria-hidden className="flex items-center justify-center py-2 rail:py-3"><span className="block w-[19px] h-[19px] rail:w-5 rail:h-5" /></span>;
            }
            const isActive = pathname === tab.path;
            return (
              // 라벨 없이 아이콘만 (ARCTIC 하단바와 동일한 형태)
              <Link key={tab.path} href={tab.path} aria-label={tab.name} title={tab.name}
                className={`flex items-center justify-center py-2 rail:py-3 rounded-full transition-all active:scale-95 ${isActive ? "text-[#e91e3f] bg-[#e91e3f]/[0.1]" : isLightPage ? "text-[#8a8a8a] active:text-[#131313]" : "text-gray-500 active:text-white"}`}>
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={isActive ? 2 : 1.6} stroke="currentColor" className="w-[19px] h-[19px] rail:w-5 rail:h-5"><path strokeLinecap="round" strokeLinejoin="round" d={tab.icon} /></svg>
              </Link>
            );
          })}
          {/* 📌 펼친 폴더블만 — 상단 카테고리 줄(소식 · 콘텐츠 · 지원)을 뺀 대신 바 끝 「전체 메뉴」. 폰 독에는 없다 */}
          {(status !== "authenticated" || isVerified) && (
            <>
              <span aria-hidden className={`hidden rail:block mx-3 h-px ${isLightPage ? "bg-black/[0.08]" : "bg-white/[0.08]"}`} />
              <button type="button" data-rail-menu onClick={() => setRailMenu((o) => !o)} aria-label="전체 메뉴" title="전체 메뉴" aria-expanded={railMenu}
                className={`hidden rail:flex items-center justify-center py-3 rounded-full transition-all active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40 ${railMenu ? "text-[#e91e3f] bg-[#e91e3f]/[0.1]" : isLightPage ? "text-[#8a8a8a] hover:text-[#131313]" : "text-gray-500 hover:text-white"}`}>
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={railMenu ? 2 : 1.6} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.grid} /></svg>
              </button>
            </>
          )}
          </div>
          {/* 📌 상단 바 오른쪽 묶음(효과음 · 알림 · 프로필) — 폴드는 바 아래 끝, 듀오는 바 위 끝(탭은 아래로 붙는 애플 규칙 · 도구는 위 오른쪽) */}
          {railFold && (
            <>
              <span aria-hidden className="flex-1 railr:-order-1" />
              <div className={`railr:-order-2 ${railCap}`}>{renderTools(true, false)}</div>
            </>
          )}
        </nav>
      )}

      {/* 📌 「전체 메뉴」 판 — 바 옆에 붙어 나온다(폴드: 바 오른쪽 가운데 · 듀오: 바 왼쪽 아래). 분류 셋을 세 칸으로 나란히 — 판 안 스크롤 없음 */}
      {railMenu && railOn && (
        <div data-rail-menu role="dialog" aria-label="전체 메뉴"
          className={`rail-pop hidden rail:block fixed z-40 rail:left-[max(72px,calc(env(safe-area-inset-left)+62px))] rail:top-1/2 rail:-translate-y-1/2 railr:left-auto railr:right-[max(72px,calc(env(safe-area-inset-right)+62px))] railr:top-auto railr:translate-y-0 railr:bottom-[max(14px,env(safe-area-inset-bottom))] railr:[--rp-x:8px] rounded-2xl border backdrop-blur-2xl ${isLightPage ? "border-[#ededed] bg-white/97 shadow-[0_28px_56px_-20px_rgba(0,0,0,0.25)]" : "border-white/[0.08] bg-[#141414]/97 shadow-[0_28px_56px_-20px_rgba(0,0,0,0.8)]"}`}>
          {/* 📌 2026-12-05 ARCTIC 에선 바의 홈이 ARCTIC 홈이고 로고 줄(상단 바)도 없어 메인 홈으로 나갈 길이 없었다(운영자 "ARCTIC에서 메인홈으로 나가려면" → 「전체 메뉴에 홈」).
                 ARCTIC(· from=arctic 내 정보)에서만 판 맨 위 한 줄 — 다른 화면은 바 첫 칸이 이미 홈이라 두 번 두지 않는다 */}
          {arcticRail && (
            <div className={`mx-2.5 pt-2.5 pb-1.5 border-b ${isLightPage ? "border-[#ededed]" : "border-white/[0.08]"}`}>
              <Link href="/" onClick={() => setRailMenu(false)}
                className={`flex items-center gap-3 h-10 px-3 rounded-xl text-[14px] font-bold whitespace-nowrap transition-colors ${isLightPage ? "text-[#131313] hover:bg-[#f2f2f2]" : "text-gray-200 hover:bg-white/[0.06]"}`}>
                <svg aria-hidden viewBox="0 0 24 24" className={`w-[18px] h-[18px] shrink-0 -translate-y-px ${isLightPage ? "text-[#5a5a5a]" : "text-gray-400"}`} fill="none" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.home} />
                </svg>
                고급 이글루 홈
              </Link>
            </div>
          )}
          {/* 접은 듀오(폭 466)는 세 칸이 안 들어가 두 칸씩 */}
          <div className="flex gap-1 p-2.5 duofold:grid duofold:grid-cols-2">
            {categoryGroups.map((group) => (
              <div key={group.name} className="min-w-[150px]">
                <p className={`px-3 pt-1.5 pb-1.5 text-[11px] font-black tracking-[0.08em] ${isLightPage ? "text-[#8a8a8a]" : "text-gray-500"}`}>{group.name}</p>
                {group.items.map((it) => {
                  const cur = pathname === it.path || !!pathname?.startsWith(it.path + "/");
                  return (
                    <Link key={it.path} href={it.path} onClick={() => setRailMenu(false)}
                      className={`flex items-center gap-3 h-10 px-3 rounded-xl text-[14px] font-bold whitespace-nowrap transition-colors ${
                        cur ? (isLightPage ? "bg-[#f2f2f2] text-[#131313]" : "bg-white/[0.08] text-white")
                          : isLightPage ? "text-[#131313] hover:bg-[#f2f2f2]" : "text-gray-200 hover:bg-white/[0.06]"
                      }`}>
                      <svg aria-hidden viewBox="0 0 24 24" className={`w-[18px] h-[18px] shrink-0 -translate-y-px ${cur ? "text-[#e91e3f]" : isLightPage ? "text-[#5a5a5a]" : "text-gray-400"}`} fill="none" stroke="currentColor" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round" d={NAV_ICON[it.path] || ICON_PATHS.chevronRight} />
                      </svg>
                      {it.name}
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      <footer className={`w-full mt-auto flex-shrink-0 ${isShopPage || isAdminSurface ? "hidden" : "hidden md:block"} relative overflow-hidden ${isLightPage ? "border-t border-black/[0.06] bg-white" : "border-t border-white/5 bg-[#090909]"}`}>
        <div className="absolute bottom-[-80px] left-1/2 -translate-x-1/2 w-[500px] h-[160px] bg-[#e91e3f]/[0.04] blur-[90px] rounded-full pointer-events-none"></div>
        <div className="max-w-7xl mx-auto px-6 py-10 relative z-10">
          <div className="flex items-center justify-between mb-6">
            <div>
              <div className={`text-base font-black tracking-widest mb-1 ${isLightPage ? "text-[#131313]" : "text-white"}`}>고급 이글루</div>
              <div className="text-[9px] font-bold tracking-[0.35em] text-gray-600 uppercase mb-1.5">Premium Igloo Community</div>
              <div className="text-[11px] font-bold text-gray-500">활동이 곧 자산이 되는 곳.</div>
            </div>
            {/* 📌 2026-10-31 운영자 "하단 탭 우측이 좀 복잡" → A안: 오른쪽엔 FAQ · 1:1 문의 + 디스코드 · 카카오톡 동그란 아이콘만, 약관 둘은 아래 저작권 줄 오른쪽으로 */}
            <div className="flex items-center">
              <Link href="/faq" className={`text-xs font-bold transition-colors ${isLightPage ? "text-[#5a5a5a] hover:text-[#131313]" : "text-gray-500 hover:text-white"}`}>FAQ</Link>
              <Link href="/support" className={`ml-6 text-xs font-bold transition-colors ${isLightPage ? "text-[#5a5a5a] hover:text-[#131313]" : "text-gray-500 hover:text-white"}`}>1:1 문의</Link>
              <span aria-hidden className={`mx-5 w-px h-4 ${isLightPage ? "bg-black/15" : "bg-white/15"}`} />
              <a href="https://discord.gg/V2uW2nUczU" target="_blank" rel="noopener noreferrer" aria-label="Discord" title="Discord"
                className={`flex items-center justify-center w-[34px] h-[34px] rounded-full border transition-colors ${isLightPage ? "border-[#a3a3a3] text-[#131313] hover:border-[#131313]" : "border-white/25 text-white/80 hover:border-white hover:text-white"}`}>
                <svg aria-hidden viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor"><path d="M19.6 5.3A17 17 0 0 0 15.4 4l-.5 1a15.6 15.6 0 0 0-5.8 0L8.6 4a17 17 0 0 0-4.2 1.3C1.7 9.3 1 13.2 1.3 17a17 17 0 0 0 5.2 2.6l1.1-1.8a11 11 0 0 1-1.7-.8l.4-.3a12.2 12.2 0 0 0 11.4 0l.4.3-1.7.8 1.1 1.8a17 17 0 0 0 5.2-2.6c.4-4.4-.7-8.3-3.1-11.7zM8.7 14.7c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1zm6.6 0c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1z" /></svg>
              </a>
              <a href="https://open.kakao.com/o/gJDUnf0e" target="_blank" rel="noopener noreferrer" aria-label="Kakao Talk" title="Kakao Talk"
                className={`ml-2 flex items-center justify-center w-[34px] h-[34px] rounded-full border transition-colors ${isLightPage ? "border-[#a3a3a3] text-[#131313] hover:border-[#131313]" : "border-white/25 text-white/80 hover:border-white hover:text-white"}`}>
                <svg aria-hidden viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor"><path d="M12 4C6.9 4 2.8 7.2 2.8 11.2c0 2.6 1.7 4.8 4.3 6.1l-.9 3.3c-.1.3.2.5.5.4l3.9-2.6c.5.1.9.1 1.4.1 5.1 0 9.2-3.2 9.2-7.2S17.1 4 12 4z" /></svg>
              </a>
            </div>
          </div>
          <div className={`h-px w-full mb-6 ${isLightPage ? "bg-gradient-to-r from-black/10 via-black/5 to-transparent" : "bg-gradient-to-r from-white/10 via-white/5 to-transparent"}`}></div>
          <div className="flex items-center justify-between gap-6">
            <p className={`text-[11px] font-medium tracking-wide leading-relaxed ${isLightPage ? "text-[#a3a3a3]" : "text-gray-700"}`}>
              © 2026 Premium Igloo. All rights reserved. Unauthorized reproduction or redistribution is strictly prohibited.
            </p>
            <div className="flex items-center gap-4 shrink-0">
              <Link href="/policy" className={`text-[11px] font-bold transition-colors ${isLightPage ? "text-[#8a8a8a] hover:text-[#131313]" : "text-gray-600 hover:text-white"}`}>이용약관</Link>
              <Link href="/policy?tab=privacy" className={`text-[11px] font-bold transition-colors ${isLightPage ? "text-[#8a8a8a] hover:text-[#131313]" : "text-gray-600 hover:text-white"}`}>개인정보처리방침</Link>
            </div>
          </div>
        </div>
      </footer>

      {/* 📌 로그인 창 — 사이트 공통 흰 판 한 벌(app/components/LoginPrompt). 비회원 문의도 같은 판으로 이어진다 */}
      {isLoginModalOpen && !isGuestInquiryOpen && status !== "authenticated" && (
        <LoginSheet
          context={loginCtx}
          onClose={closeLoginModal}
          onLeave={leaveLoginModal}
          onDiscord={() => signIn("discord", { callbackUrl: loginReturnRef.current || loginReturnPath() })}
          onGuest={() => setIsGuestInquiryOpen(true)}
          onDev={process.env.NODE_ENV === "development" ? () => signIn("devlogin", { callbackUrl: loginReturnPath() }) : null}
        />
      )}

      {isGuestInquiryOpen && (
        <GuestInquirySheet
          email={guestEmail}
          content={guestContent}
          onEmail={setGuestEmail}
          onContent={setGuestContent}
          onSubmit={handleGuestInquiry}
          onClose={closeLoginModal}
          sending={guestSending}
        />
      )}

      {/* 📌 모바일 슬라이드 메뉴 — 장식 없이 담백하게. 우측에서 통째로 밀려 나오고, 닫을 때도
             같은 궤적으로 밀려 들어간다. 왼쪽 모서리에만 라운드를 줘 패널이 화면 밖에서
             들어온 판처럼 보이게 한다. 항상 최상위 + DOM 최하단 배치로 클릭/스택 보장 */}
      {isMobileMenuOpen && (() => {
        const L = isLightPage;
        // 계정 영역 — 프로필 창과 같은 항목 · 같은 아이콘
        const accountItems: { name: string; path: string; icon: string }[] = [];
        if (status === "authenticated" && session) {
          if (!isVerifyPage) accountItems.push({ name: "내 정보", path: "/profile", icon: ICON_PATHS.user });
          // 서포터즈 바로가기 — 헤더 메뉴 대신 계정 팝업과 프로필에서만 들어간다 (관리자는 확인용으로 항상)
          if (!isVerifyPage && (isSupporter || isAdmin)) accountItems.push({ name: "서포터즈", path: "/supporters", icon: ICON_PATHS.shieldCheck });
          if (isVerified) accountItems.push({ name: "쿠폰함", path: "/profile/coupons", icon: ICON_PATHS.ticket });
          if (isAdmin) accountItems.push({ name: "관리자 페이지", path: "/admin", icon: ICON_PATHS.key });
        }
        // 「유저 화면으로 보기」 스위치는 관리자 계정만 — 계정 묶음 끝 한 줄
        const showViewSwitch = status === "authenticated" && !!session && realAdmin;
        const showCategories = !isVerifyPage && (status !== "authenticated" || isVerified);
        const rowCls = (active: boolean) =>
          `w-full flex items-center gap-3 h-11 px-3 rounded-xl text-left text-[15px] font-bold outline-none transition-colors ${
            active ? (L ? "bg-[#f2f2f2] text-[#131313]" : "bg-white/[0.08] text-white")
              : L ? "text-[#131313] active:bg-[#f2f2f2]" : "text-gray-200 active:bg-white/[0.06]"
          }`;
        const row = (href: string, icon: string | undefined, name: string) => {
          const active = isMenuActive(href);
          return (
            <Link key={href} href={href} onClick={closeMobileMenu} className={rowCls(active)}>
              {/* 한글(Noto Sans KR)은 글자 몸이 줄 가운데보다 1px 위에 앉는다 — 아이콘을 1px 올려 눈높이를 맞춘다 */}
              <svg aria-hidden viewBox="0 0 24 24" className={`w-[18px] h-[18px] shrink-0 -translate-y-px ${active ? "text-[#e91e3f]" : L ? "text-[#5a5a5a]" : "text-gray-400"}`} fill="none" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d={icon || ICON_PATHS.chevronRight} />
              </svg>
              <span className="min-w-0 truncate">{name}</span>
              {active && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-[#e91e3f] shrink-0"></span>}
            </Link>
          );
        };
        const groupHead = `px-3 mb-1 text-[11px] font-black tracking-[0.08em] ${L ? "text-[#8a8a8a]" : "text-gray-500"}`;
        const groupGap = `mt-3 pt-3 border-t ${L ? "border-[#ededed]" : "border-white/[0.07]"}`;

        // 📌 모바일 서랍 — 헤더 팝업(프로필 · 알림)과 같은 결: 블러 판(농도는 헤더 바와 같은 95%), 색 번짐 없음, 아이콘 + 이름 줄.
        //    뒤 딤은 인벤토리 같은 팝업과 같게 흐리게(6px). 80%로 두면 잉크 카드 위에서만 회색이 돼 한 판이 갈라져 보였다.
        //    data-scroll-lock-skip: 전역 ScrollLock의 body position:fixed 잠금을 건너뛴다.
        //    이 메뉴는 폭 84%라 옆에 헤더가 보이는데, body를 고정하면 sticky 헤더가 사라진다.
        //    대신 위 useEffect에서 html에 스크롤 잠금을 걸어 sticky를 살린다.
        return (
        <div className="md:hidden fixed inset-0 z-[200]" data-scroll-lock-skip="">
          {/* 움직임(mm-*)은 맨 위 CHROME_CSS — 움직임 줄이기면 꺼진다 */}
          <div
            className={`absolute inset-0 bg-black/50 backdrop-blur-[6px] ${isMenuClosing ? "mm-bg-out" : "mm-bg-in"}`}
            onClick={closeMobileMenu}
          />

          <div
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="메뉴"
            className={`absolute right-0 top-0 bottom-0 w-[84%] max-w-[340px] rounded-l-2xl border-l flex flex-col overflow-hidden backdrop-blur-xl ${isMenuClosing ? "mm-out" : "mm-in"} ${L ? "bg-white/95 border-[#ededed] shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)]" : "bg-[#141414]/90 border-white/[0.08] shadow-[0_28px_56px_-28px_rgba(0,0,0,0.8)]"}`}
          >
            {/* ── 머리 — 브랜드 · 닫기 ── */}
            <div className={`shrink-0 flex items-center justify-between pl-5 pr-4 h-16 border-b ${L ? "border-[#ededed]" : "border-white/[0.08]"}`}>
              <span className={`text-[18px] font-black tracking-[0.02em] ${L ? "text-[#131313]" : "text-white"}`}>고급 이글루</span>
              <button ref={drawerCloseRef} type="button" onClick={closeMobileMenu} aria-label="메뉴 닫기" className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors outline-none focus-visible:ring-2 ${L ? "focus-visible:ring-[#131313]/25" : "focus-visible:ring-white/50"} ${L ? "bg-[#f2f2f2] text-[#5a5a5a] active:text-[#131313] active:bg-[#e0e0e0]" : "bg-white/[0.07] text-gray-300 active:text-white"}`}>
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-[18px] h-[18px]"><path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.close} /></svg>
              </button>
            </div>

            {/* ── 스크롤 영역 ── */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 [&::-webkit-scrollbar]:hidden">
              {status === "authenticated" && session && (
                /* 눌러서 내 정보로 — 배지는 프로필 창과 같은 한 벌. 칸은 흰색이 아니라 판과 같은 옅은 톤(혼자 떠 보이지 않게) */
                <Link href="/profile" onClick={closeMobileMenu}
                  className={`flex items-center gap-3 p-3 mb-2 rounded-2xl transition-colors ${L ? "bg-black/[0.04] active:bg-black/[0.07]" : "bg-white/[0.05] active:bg-white/[0.08]"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={session.user?.image || ""} alt="" className={`w-11 h-11 rounded-full shrink-0 ${L ? "bg-[#e0e0e0]" : "bg-gray-700"}`} />
                  <div className="min-w-0 flex-1">
                    <p className={`text-[15px] font-black truncate ${L ? "text-[#131313]" : "text-white"}`}>{nickOf(session.user)}</p>
                    <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                      <VerifyBadge isVerified={isVerified} hasScrimRole={hasScrimRole} dark={!isLightPage} />
                      {isBooster && <span className={`inline-flex items-center h-5 px-2 rounded-full text-[10px] font-bold bg-[#ff41cf]/10 border border-[#ff41cf]/25 ${L ? "text-[#c2189b]" : "text-[#ff6fdc]"}`}>SERVER BOOSTER</span>}
                      {isSupporter && <span className={`inline-flex items-center h-5 px-2 rounded-full text-[10px] font-bold bg-[#3f83b8]/10 border border-[#3f83b8]/25 ${L ? "text-[#2f6fa3]" : "text-[#7db4df]"}`}>SUPPORTERS</span>}
                    </div>
                  </div>
                  <svg aria-hidden className={`w-4 h-4 shrink-0 ${L ? "text-[#a3a3a3]" : "text-gray-600"}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.chevronRight} /></svg>
                </Link>
              )}

              {showCategories && categoryGroups.map((group, gIdx) => (
                <div key={group.name} className={gIdx > 0 || (status === "authenticated" && session) ? groupGap : ""}>
                  <p className={groupHead}>{group.name}</p>
                  {group.items.map((item) => row(item.path, NAV_ICON[item.path], item.name))}
                </div>
              ))}

              {(accountItems.length > 0 || showViewSwitch) && (
                <div className={groupGap}>
                  <p className={groupHead}>계정</p>
                  {accountItems.map((item) => row(item.path, item.icon, item.name))}
                  {showViewSwitch && <UserViewSwitchRow light={!!L} size="mobile" />}
                </div>
              )}

              {/* 📌 관리 도구 — 지금 화면이 올린 테스트 도구만(없으면 묶음째 없음). 관리자로 보는 중일 때만 */}
              {isAdmin && adminTools.length > 0 && (
                <div className={groupGap}>
                  <p className={groupHead}>관리 도구</p>
                  {adminTools.map((t) => <AdminToolRow key={t.key} tool={t} light={!!L} size="mobile" />)}
                </div>
              )}
            </div>

            {/* ── 바닥 — 로그아웃(빨강은 여기만) · 바깥 링크 ── */}
            <div className={`shrink-0 border-t px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] ${L ? "border-[#ededed]" : "border-white/[0.08]"}`}>
              {status === "authenticated" && session ? (
                <button onClick={() => { closeMobileMenu(); signOut(); }} className={`w-full h-11 px-3 rounded-xl text-left text-[15px] font-bold transition-colors outline-none ${L ? "text-[#d01634] active:bg-[#e91e3f]/[0.06]" : "text-[#ff5c77] active:bg-[#e91e3f]/10"}`}>로그아웃</button>
              ) : (
                <button onClick={() => { closeMobileMenu(); openLoginModal(); }} className="w-full h-11 rounded-full bg-[#5865F2] active:bg-[#4752C4] text-white text-sm font-bold transition-colors outline-none">로그인</button>
              )}
              <div className={`flex flex-wrap items-center gap-x-3.5 gap-y-1 px-3 pt-2.5 pb-1 text-[11px] font-bold ${L ? "text-[#8a8a8a]" : "text-gray-500"}`}>
                <a href="https://discord.gg/V2uW2nUczU" target="_blank" rel="noopener noreferrer" className={L ? "active:text-[#131313]" : "active:text-white"}>Discord</a>
                <a href="https://open.kakao.com/o/gJDUnf0e" target="_blank" rel="noopener noreferrer" className={L ? "active:text-[#131313]" : "active:text-white"}>Kakao Talk</a>
                <Link href="/policy" onClick={closeMobileMenu} className={L ? "active:text-[#131313]" : "active:text-white"}>이용약관</Link>
                <Link href="/policy?tab=privacy" onClick={closeMobileMenu} className={L ? "active:text-[#131313]" : "active:text-white"}>개인정보처리방침</Link>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* 📌 토스트 — 사이트 공통 한 벌(app/components/Toast, 위 가운데 흰 판). 창 · 메뉴보다 위(z 210).
             ARCTIC 은 app/arctic/layout.tsx 가, LEVEL 은 app/level/page.js 가 제 자리에 그리므로 여기서는 그 밖의 화면만 — 한 화면에 두 줄이 겹치지 않게 */}
      {!isShopPage && !isLevelPage && <Toaster className="top-20 z-[210]!" />}
    </div>
  );
}