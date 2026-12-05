"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ICON_PATHS } from "../components/Icons";
import { usePresence, useFocusTrap } from "../components/usePresence";
import { Sk } from "./skeletons/Sk";
import { railPopStyle } from "@/lib/foldMedia";

// 📌 2026-11-15 ARCTIC 지갑 — 운영자 "차라리 지갑을 만들까" → 시안(.claude/mockups/arctic-buy/mock-wallet.mjs) 「넣어」 · "기록까지는 좀 그런 듯"(내역 뺌)
//    안: 보유 XP · 빙옥 큰 숫자 두 칸(같은 크기) → 보유 쿠폰. 쿠폰이 많으면 기한 가까운 순 3장 + 「외 N장」(그 자리에서 펼침 — 결제 완료 창 「외 N개」와 같은 결)
//    폰(md 아래) = 아래에서 올라오는 시트(내용만큼 · 최대 80dvh, 안에서 스크롤) · PC = 누른 단추 아래로 내려오는 창(밖 누름 · 스크롤 · Esc 로 닫힘)
//    열 때마다 쿠폰을 새로 읽는다(/api/shop/my-coupons — 결제 화면이 쓰는 것과 같은 목록)
export const WALLET_ICON = "M21 12a2.25 2.25 0 00-2.25-2.25H15a3 3 0 11-6 0H5.25A2.25 2.25 0 003 12m18 0v6a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 18v-6m18 0V9M3 12V9m18 0a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 9m18 0V6a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 6v3";

const CSS = `
@keyframes awUp{from{transform:translateY(100%)}to{transform:none}}
@keyframes awBg{from{opacity:0}to{opacity:1}}
@keyframes awPop{from{opacity:0;transform:translateY(-8px) scale(.985)}to{opacity:1;transform:none}}
@keyframes awPopOut{to{opacity:0;transform:translateY(-6px) scale(.985)}}
@keyframes awOpen{from{grid-template-rows:0fr}to{grid-template-rows:1fr}}
.aw-up{animation:awUp .32s cubic-bezier(.22,1,.36,1)}
.aw-dim::before{content:"";position:absolute;inset:0;background:rgba(0,0,0,.4);animation:awBg .24s ease-out}
.aw-pop{animation:awPop .22s cubic-bezier(.16,1,.3,1)}
.aw-pop-out{animation:awPopOut .16s cubic-bezier(.4,0,1,1) forwards;pointer-events:none}
.aw-more{display:grid;grid-template-rows:0fr;animation:awOpen .34s cubic-bezier(.2,.8,.2,1) forwards}
.aw-more>div{min-height:0;overflow:hidden}
@media (prefers-reduced-motion:reduce){.aw-up,.aw-dim::before,.aw-pop,.aw-pop-out,.aw-more{animation:none}.aw-more{grid-template-rows:1fr}}
`;

type Coupon = { id: string; name: string; type: string; value: number; maxDiscount?: number; minTotal?: number; payScope?: string; expiresAt?: string | null };
const SHOW = 3;
const fmt = (n: number) => Math.round(n).toLocaleString("ko-KR");
// 기한 — 한국 시간 「11.30까지」
const untilOf = (iso?: string | null) => {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const d = new Date(t + 9 * 3600 * 1000);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()}까지`;
};
// 조건 조각 — 「 · 」로 잇지 않고 칸마다 따로 그린다(메모: no-middle-dot-copy)
const condsOf = (c: Coupon) => {
  const out: string[] = [];
  if (c.type === "percent" && (c.maxDiscount ?? 0) > 0) out.push(`최대 ${fmt(c.maxDiscount!)} XP`);
  if ((c.minTotal ?? 0) > 0) out.push(`${fmt(c.minTotal!)} XP 이상`);
  if (c.payScope === "xp") out.push("XP 결제");
  if (c.payScope === "point") out.push("빙옥 결제");
  const u = untilOf(c.expiresAt);
  if (u) out.push(u);
  return out;
};

// 📌 2026-11-15 운영자 "보유중인 쿠폰이 없을 때 진짜 잠깐 뼈대가 나오는데 좀 그렇다" — 받은 쿠폰 · 잔액은 기억해 두고(다시 열면 바로 그 값, 새 값은 뒤에서 받아 바꿔 끼움),
//    처음 받을 때도 뼈대는 0.3초 넘게 걸릴 때만 그린다. 지갑 단추를 누르는 순간(pointerdown) warmWallet 으로 미리 받기 시작한다
const byExpiry = (list: Coupon[]) => {
  const t = (c: Coupon) => (c.expiresAt ? Date.parse(c.expiresAt) || Infinity : Infinity);
  return [...list].sort((a, b) => t(a) - t(b)); // 기한 가까운 순 · 기한 없는 쿠폰은 뒤로
};
let couponMemo: Coupon[] | null = null;
let couponReq: Promise<Coupon[]> | null = null;
let meMemo: { xp: number; point: number } | null = null;
let meReq: Promise<{ xp: number; point: number }> | null = null;
const getCoupons = () => {
  if (!couponReq) {
    couponReq = fetch("/api/shop/my-coupons", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => { if (!j?.success) throw new Error(); return (couponMemo = byExpiry(Array.isArray(j.data) ? j.data : [])); })
      .finally(() => { couponReq = null; });
  }
  return couponReq;
};
const getMe = () => {
  if (!meReq) {
    meReq = fetch("/api/xp/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (!d?.success) throw new Error(); return (meMemo = { xp: Number(d.data?.xp) || 0, point: Number(d.data?.point) || 0 }); })
      .finally(() => { meReq = null; });
  }
  return meReq;
};
// 지갑 단추의 onPointerDown — 누르는 순간 받기 시작(잔액을 모르는 상단 줄은 잔액도)
export const warmWallet = (withMe = false) => { getCoupons().catch(() => {}); if (withMe) getMe().catch(() => {}); };

export default function ArcticWallet({ open, onClose, anchor, xp, point }: {
  open: boolean;
  onClose: () => void;
  anchor?: HTMLElement | null; // PC 창이 붙을 단추
  // 잔액 — 상점 메인은 이미 아는 값을 넘긴다. 안 넘기면(하위 화면 상단 줄 ./ArcticStoreBar) 열 때 /api/xp/me 로 직접 읽는다
  xp?: number | null;
  point?: number | null;
}) {
  const [self, setSelf] = useState<{ xp: number; point: number } | null>(meMemo);
  const [slow, setSlow] = useState(false); // 0.3초 넘게 기다리는 중일 때만 뼈대
  const own = xp === undefined;
  const { shown, leaving } = usePresence(open, 220);
  const [sheet, setSheet] = useState(true);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left?: number; right?: number; maxHeight?: number }>({ top: 0 });
  const [coupons, setCoupons] = useState<Coupon[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState(false);
  const [round, setRound] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  // 열 때 — 폰/PC 모양 고르기 · PC 는 단추 아래 자리(단추가 화면 왼쪽 반이면 왼쪽 맞춤, 아니면 오른쪽 맞춤) · 쿠폰 새로 읽기
  useEffect(() => {
    if (!open) return;
    // 📌 2026-12-05 세로 바(#site-rail — 펼친 폴더블 · 접은 듀오) 안 단추면 폰 폭이어도 바 옆 창(알림 · 프로필 창과 같은 자리 규칙)
    const side = railPopStyle(anchor);
    const isSheet = !side && window.matchMedia("(max-width: 767px)").matches;
    setSheet(isSheet);
    if (side) {
      const { left, right, top, bottom } = side as { left?: number; right?: number; top?: number; bottom?: number };
      setPos({ left, right, top, bottom, maxHeight: window.innerHeight - (top ?? bottom ?? 12) - 12 });
    } else if (!isSheet && anchor) {
      const r = anchor.getBoundingClientRect();
      const leftSide = r.left + r.width / 2 < window.innerWidth / 2;
      setPos(leftSide ? { top: r.bottom + 12, left: Math.max(12, r.left - 12) } : { top: r.bottom + 12, right: Math.max(12, window.innerWidth - r.right - 12) });
    }
    setMore(false);
    setFailed(false);
    setSlow(false);
    setCoupons(couponMemo); // 기억해 둔 목록이 있으면 바로
    let alive = true;
    const slowT = setTimeout(() => { if (alive) setSlow(true); }, 300);
    if (own) {
      if (meMemo) setSelf(meMemo);
      getMe().then((m) => { if (alive) setSelf(m); }).catch(() => {});
    }
    getCoupons()
      .then((list) => { if (alive) setCoupons(list); })
      .catch(() => { if (alive && !couponMemo) setFailed(true); })
      .finally(() => clearTimeout(slowT));
    return () => { alive = false; clearTimeout(slowT); };
  }, [open, anchor, round, own]);

  // Esc · (PC) 밖 누름 · 스크롤이면 닫는다
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCloseRef.current(); };
    document.addEventListener("keydown", onKey);
    if (sheet) return () => document.removeEventListener("keydown", onKey);
    const y0 = window.scrollY;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (dialogRef.current?.contains(t) || anchor?.contains(t)) return;
      onCloseRef.current();
    };
    const onScroll = () => { if (Math.abs(window.scrollY - y0) > 12) onCloseRef.current(); };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", onScroll);
    };
  }, [open, sheet, anchor]);
  useFocusTrap(dialogRef, open && sheet);

  if (!shown || typeof document === "undefined") return null;

  const row = (c: Coupon) => (
    <div key={c.id} className="flex items-center gap-3 px-3.5 py-3 rounded-[14px] bg-[#f7f7f7]">
      <span aria-hidden className="w-9 h-9 shrink-0 rounded-[10px] bg-[#fff0f2] text-[#e91e3f] flex items-center justify-center text-[13px] font-black">
        {c.type === "percent" ? "%" : "XP"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-extrabold text-[#131313]">{c.name}</span>
        <span className="mt-0.5 flex flex-wrap gap-x-2 text-[12px] font-bold text-[#8a8a8a] tabular-nums">
          {condsOf(c).map((t) => <span key={t}>{t}</span>)}
        </span>
      </span>
    </div>
  );
  const list = coupons ?? [];
  const rest = list.length - SHOW;
  const content = (
    <>
      <div className="flex items-center justify-between pl-5 pr-3 pt-4 pb-3">
        <h2 className="text-[17px] font-black tracking-tight text-[#131313]">지갑</h2>
        <button type="button" onClick={onClose} aria-label="닫기"
          className="w-9 h-9 rounded-full flex items-center justify-center text-[#5a5a5a] hover:text-[#131313] hover:bg-[#f2f2f2] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/30">
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><path d={ICON_PATHS.close} strokeLinecap="round" /></svg>
        </button>
      </div>
      {/* 잔액 — 두 칸 같은 크기 */}
      <div className="flex items-stretch px-5 pt-1 pb-5">
        {([["보유 XP", own ? self?.xp ?? null : xp], ["빙옥", own ? self?.point ?? null : point]] as const).map(([label, v], k) => (
          <div key={label} className={`min-w-0 flex-1 ${k ? "pl-[18px] border-l border-[#ededed]" : "pr-[18px]"}`}>
            <p className="text-[12px] font-bold text-[#8a8a8a] mb-1">{label}</p>
            <p className="h-[30px] flex items-center text-[26px] leading-none font-black tracking-[-0.02em] text-[#131313] tabular-nums">
              {v == null ? (slow ? <Sk className="h-6 w-24 rounded" /> : null) : fmt(v)}
            </p>
          </div>
        ))}
      </div>
      <div className="h-2 bg-[#f2f2f2]" />
      {/* 쿠폰 */}
      <div className="px-5 pt-[18px] pb-5">
        <h3 className="mb-2.5 text-[15px] font-black text-[#131313]">쿠폰 {list.length > 0 && <span className="text-[#e91e3f] tabular-nums">{list.length}</span>}</h3>
        {failed ? (
          <div className="py-6 text-center">
            <p className="text-[13px] font-bold text-[#5a5a5a]">불러오지 못했습니다</p>
            <button type="button" onClick={() => setRound((n) => n + 1)}
              className="mt-3 h-9 px-4 rounded-full border border-[#a3a3a3] text-[12px] font-bold text-[#131313] hover:border-[#131313] transition-colors">다시 시도</button>
          </div>
        ) : coupons == null ? (
          // 0.3초 안에 오면 아무것도 그리지 않는다(번쩍임 없이 바로 결과)
          slow ? (
            <div className="space-y-2">
              {[0, 1].map((k) => <Sk key={k} i={k} className="h-[62px] rounded-[14px] !bg-black/[0.04]" />)}
            </div>
          ) : <div aria-hidden className="h-[66px]" />
        ) : list.length === 0 ? (
          <p className="py-6 text-center text-[13px] font-bold text-[#a3a3a3]">보유한 쿠폰이 없습니다</p>
        ) : (
          <div className="space-y-2">
            {list.slice(0, SHOW).map(row)}
            {rest > 0 && (more ? (
              <div className="aw-more"><div className="space-y-2">{list.slice(SHOW).map(row)}</div></div>
            ) : (
              <button type="button" onClick={() => setMore(true)}
                className="w-full h-10 inline-flex items-center justify-center gap-1.5 text-[13px] font-black text-[#5a5a5a] hover:text-[#131313] transition-colors">
                외 {rest}장
                <svg aria-hidden viewBox="0 0 24 24" className="w-[13px] h-[13px]" fill="none" stroke="currentColor" strokeWidth="2.6"><path d="M4.5 8.25l7.5 7.5 7.5-7.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );

  return createPortal(
    <>
      <style href="arctic-wallet" precedence="default">{CSS}</style>
      {sheet ? (
        <>
          {/* 「fixed inset-0」 글자 — 전역 ScrollLock 이 이 덮개를 보고 뒤 화면을 잠근다. 덮개 자체는 처음부터 opacity 1(페이드는 ::before) — 0 에서 시작하면 잠금 검사에 빠진다 */}
          <div className={`fixed inset-0 z-[150] aw-dim${leaving ? " ux-out-bg" : ""}`} onClick={onClose} />
          <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="지갑"
            className={`fixed inset-x-0 bottom-0 z-[151] max-h-[80dvh] overflow-y-auto overscroll-contain bg-white rounded-t-2xl text-[#131313] pb-[env(safe-area-inset-bottom)] ${leaving ? "ux-out-down" : "aw-up"}`}>
            <div aria-hidden className="flex justify-center pt-2"><span className="w-9 h-1 rounded-full bg-[#e0e0e0]" /></div>
            {content}
          </div>
        </>
      ) : (
        <div ref={dialogRef} role="dialog" aria-label="지갑" style={pos}
          className={`fixed z-[150] w-[380px] max-h-[min(560px,calc(100vh-140px))] overflow-y-auto overscroll-contain bg-white border border-[#ededed] rounded-2xl shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)] text-[#131313] ${leaving ? "aw-pop-out" : "aw-pop"}`}>
          {content}
        </div>
      )}
    </>,
    document.body
  );
}
