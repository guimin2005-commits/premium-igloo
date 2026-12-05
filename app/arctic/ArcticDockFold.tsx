"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { openLogin, LOGIN_CTX } from "../components/LoginPrompt";
import { ITEMS, DOCK_CSS, useStoredCounts, type Item } from "./ArcticDock";

// 📌 2026-11-15 운영자 "전체탭을 쑤셔 넣기보단 동그라미 아이콘 하나 · 누르면 가로로 펼쳐지게" · "위치는 장바구니 있음 / 결제 위에" → GIF 시안 「넣어」
//    (시안 .claude/mockups/arctic-buy/mock-fold.mjs · mockm/fold-item.gif)
//    폰(md 아래) 상품 상세 · 장바구니 — 아래 구매 띠 위 오른쪽에 동그라미 하나(⋯ · 빨간 수 = 찜 + 장바구니).
//    누르면 그 자리에서 왼쪽으로 가로로 펼쳐져 다섯 칸(홈 · 찜 · 검색 · 장바구니 · 내 정보) + 닫기 ✕.
//    예전엔 독(./ArcticDock)이 구매 띠 아래에 한 겹 더 깔려 화면 아래 150px 를 가렸다.
//    ⚠ 구매 띠(position:fixed) 안쪽에 넣는다 — bottom: 100% + 10px 라 띠 높이가 바뀌어도(실패 배너 등) 늘 띠 바로 위.
//    아이콘은 동그라미(오른쪽) 기준 제자리 — 판이 말려 들어갈 때 왼쪽 끝이 덮으며 지나간다.
//    펼칠 땐 동그라미 쪽부터 차례로(--in), 접을 땐 왼쪽부터 흐려지고(--out) 다 접히면 한 번 톡(adfSettle). 운영자 "아웃 애니메이션이 좀.." 뒤 고친 움직임
//    밖을 누르거나 · 내리거나 · Esc 면 접힌다. 접힌 동안 다섯 칸은 inert(눌리지도 · 탭으로 가지도 않는다)
const FOLD_CSS = `
.adf{position:absolute;right:12px;bottom:calc(100% + 10px);z-index:2;height:52px;width:52px;border-radius:999px;border:1px solid #ededed;background:rgba(255,255,255,.92);
  -webkit-backdrop-filter:blur(40px);backdrop-filter:blur(40px);box-shadow:0 18px 44px -14px rgba(0,0,0,.26);overflow:hidden;transition:width .34s cubic-bezier(.4,0,.2,1) .06s}
.adf.open{width:calc(100vw - 24px);transition:width .46s cubic-bezier(.34,1.32,.64,1) 0s}
.adf-ic{position:absolute;top:0;height:50px;width:calc((100vw - 76px) / 5);display:flex;align-items:center;justify-content:center;opacity:0;transform:translateX(14px) scale(.82);
  transition:opacity .14s ease-in var(--out),transform .22s cubic-bezier(.4,0,1,1) var(--out)}
.adf.open .adf-ic{opacity:1;transform:none;transition:opacity .22s ease-out var(--in),transform .38s cubic-bezier(.34,1.56,.64,1) var(--in)}
.adf-tg{position:absolute;right:0;top:0;width:50px;height:50px;display:flex;align-items:center;justify-content:center;color:#131313;border-radius:999px;transition:transform .1s}
.adf-tg:active{transform:scale(.9)}
.adf-tg .a,.adf-tg .b{position:absolute;display:flex;transition:opacity .2s,transform .34s cubic-bezier(.34,1.56,.64,1)}
.adf-tg .b{opacity:0;transform:rotate(-90deg) scale(.6)}
.adf.open .adf-tg .a{opacity:0;transform:rotate(90deg) scale(.6)}
.adf.open .adf-tg .b{opacity:1;transform:none}
.adf-dot{position:absolute;top:6px;right:6px;min-width:16px;height:16px;padding:0 4px;border-radius:99px;background:#e91e3f;color:#fff;font-size:10px;font-weight:900;
  display:flex;align-items:center;justify-content:center;pointer-events:none;transition:opacity .2s .3s,transform .3s cubic-bezier(.34,1.56,.64,1) .3s}
.adf.open .adf-dot{opacity:0;transform:scale(.5);transition:opacity .12s,transform .12s}
@keyframes adfSettle{0%,62%{transform:none}80%{transform:scale(.93)}100%{transform:none}}
.adf.closing{animation:adfSettle .5s cubic-bezier(.3,1.4,.6,1)}
@media (prefers-reduced-motion:reduce){.adf,.adf.open,.adf-ic,.adf.open .adf-ic,.adf-tg .a,.adf-tg .b,.adf-dot{transition:none}.adf.closing{animation:none}}
`;

const DOTS = "M6.75 12a.75.75 0 11-1.5 0 .75.75 0 011.5 0zM12.75 12a.75.75 0 11-1.5 0 .75.75 0 011.5 0zM18.75 12a.75.75 0 11-1.5 0 .75.75 0 011.5 0z";
const CROSS = "M6 18L18 6M6 6l12 12";

export default function ArcticDockFold({ cartCount, wishCount }: { cartCount?: number; wishCount?: number }) {
  const pathname = usePathname();
  const { status } = useSession();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const settleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 둘 중 하나라도 안 넘겼으면 저장소를 읽는다(./ArcticDock 과 같은 규칙)
  const stored = useStoredCounts(cartCount === undefined || wishCount === undefined);
  const cartN = cartCount ?? stored.cart;
  const wishN = wishCount ?? stored.wish;
  const total = cartN + wishN;

  const close = useCallback(() => {
    setOpen(false);
    setClosing(true);
    if (settleRef.current) clearTimeout(settleRef.current);
    settleRef.current = setTimeout(() => setClosing(false), 520);
  }, []);
  useEffect(() => () => { if (settleRef.current) clearTimeout(settleRef.current); }, []);

  // 밖을 누르면 · 12px 넘게 내리면 · Esc 면 접는다
  useEffect(() => {
    if (!open) return;
    const y0 = window.scrollY;
    const onDown = (e: PointerEvent) => { if (!rootRef.current?.contains(e.target as Node)) close(); };
    const onScroll = () => { if (Math.abs(window.scrollY - y0) > 12) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  // 로그인 전 — 찜 · 장바구니는 그 자리에서 로그인 창(ARCTIC · 구매), 내 정보는 그냥 로그인 창(./ArcticDock 과 같다)
  const guestLogin = (key: string) => {
    if (status !== "unauthenticated") return false;
    if (key === "wish" || key === "cart") { openLogin({ context: LOGIN_CTX.arcticBuy }); return true; }
    if (key === "me") { openLogin(); return true; }
    return false;
  };
  const isActive = (it: Item) => (it.key === "cart" ? pathname === "/arctic/cart" : it.key === "wish" ? pathname === "/arctic/wish" : false);

  return (
    <div ref={rootRef} className={`adf md:hidden duofold:hidden${open ? " open" : ""}${closing ? " closing" : ""}`}>
      <style href="arctic-dock-fold" precedence="default">{FOLD_CSS + DOCK_CSS}</style>
      <div inert={!open}>
        {ITEMS.map((it, i) => {
          const active = isActive(it);
          const badge = it.key === "cart" ? cartN : it.key === "wish" ? wishN : 0;
          const vars = { right: `calc(50px + ${4 - i} * (100vw - 76px) / 5)`, "--in": `${(4 - i) * 0.035 + 0.06}s`, "--out": `${i * 0.018}s` } as CSSProperties;
          return (
            <span key={it.key} className="adf-ic" style={vars}>
              <Link href={it.href} aria-label={it.label} title={it.label}
                onClick={(e) => { if (guestLogin(it.key)) { e.preventDefault(); return; } close(); }}
                className={`relative flex items-center justify-center w-11 h-10 rounded-full transition-colors active:scale-95 ${active ? "text-[#e91e3f] bg-[#e91e3f]/[0.08]" : "text-[#8a8a8a] active:text-[#131313]"}`}>
                <svg className="w-5 h-5" fill={active && it.key === "wish" ? "currentColor" : "none"} viewBox="0 0 24 24" strokeWidth={active ? 2 : 1.6} stroke="currentColor" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d={it.icon} />
                </svg>
                {badge > 0 && (
                  <span className="absolute top-0 right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#e91e3f] text-white text-[9px] font-black flex items-center justify-center tabular-nums">{badge}</span>
                )}
              </Link>
            </span>
          );
        })}
      </div>
      <button type="button" className="adf-tg" aria-expanded={open} aria-label={open ? "메뉴 닫기" : "메뉴 열기"}
        onClick={() => (open ? close() : setOpen(true))}>
        <span className="a" aria-hidden>
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d={DOTS} /></svg>
        </span>
        <span className="b" aria-hidden>
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={2.2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d={CROSS} /></svg>
        </span>
      </button>
      {total > 0 && <span key={total} className="adf-dot count-pop tabular-nums">{total}</span>}
    </div>
  );
}
