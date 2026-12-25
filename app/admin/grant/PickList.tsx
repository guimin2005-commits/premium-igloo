"use client";

// 📌 지급 칸의 쿠폰 · 코인 이벤트 고르기(2026-12-23) — 아이템 고르기(../ItemPicker)와 같은 모양의 칸 + 바로 아래 뜨는 목록.
//    목록은 body 에 띄운다(칸 · 창의 스크롤에 잘리지 않게). off: 지금 못 쓰는 것 — 옅게 보이고 까닭을 적되 고를 수는 있다
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { sfxTick } from "../ui";

export type PickOption = { id: string; label: string; sub?: string; off?: string };
export const PICK_BOX = "w-full min-w-0 flex items-center gap-2.5 min-h-11 px-3.5 py-2 rounded-[10px] border bg-white text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/10";
const CHEVRON = (open: boolean) => (
  <svg aria-hidden viewBox="0 0 24 24" className={`ml-auto w-3.5 h-3.5 shrink-0 text-[#8a8a8a] transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9l6 6 6-6" />
  </svg>
);

export default function PickList({ options, value, onChange, label, placeholder }: {
  options: PickOption[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  placeholder: string;
}) {
  const [pos, setPos] = useState<React.CSSProperties | null>(null); // 열려 있으면 자리
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const picked = options.find((o) => o.id === value);
  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom - 16;
    const above = r.top - 16;
    const up = below < 220 && above > below;
    setPos({ left: r.left, width: r.width, maxHeight: Math.min(360, (up ? above : below) - 6), ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) });
  }, []);
  const open = !!pos;
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { const t = e.target as Node; if (!panel.current?.contains(t) && !btn.current?.contains(t)) setPos(null); };
    // 먼저 받는다 — 같은 Esc 에 뒤의 칸 · 창이 같이 닫히지 않게
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); setPos(null); btn.current?.focus({ preventScroll: true }); } };
    const onScroll = (e: Event) => { if (!(e.target instanceof Node && panel.current?.contains(e.target))) place(); };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, place]);

  const text = (o: PickOption) => (
    <span className="min-w-0 flex flex-wrap items-baseline gap-x-2 break-keep [overflow-wrap:anywhere]">
      <b className="text-[14px] font-extrabold">{o.label}</b>
      {(o.sub || o.off) && <span className="text-[13px] font-bold text-[#8a8a8a]">{[o.sub, o.off].filter(Boolean).join(", ")}</span>}
    </span>
  );
  return (
    <>
      <button ref={btn} type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={picked ? `${label}: ${picked.label}` : label} disabled={!options.length}
        onClick={() => (open ? setPos(null) : place())} className={`${PICK_BOX} ${open ? "border-[#131313]" : "border-[#c4c4c4] hover:border-[#131313]"} disabled:hover:border-[#c4c4c4]`}>
        {picked ? text(picked) : <span className="text-[14px] font-medium text-[#a3a3a3]">{placeholder}</span>}
        {CHEVRON(open)}
      </button>
      {pos && createPortal(
        <div ref={panel} data-admin-layer data-admin-menu role="listbox" aria-label={label} onClick={(e) => e.stopPropagation()}
          className="fixed z-[128] py-1.5 rounded-2xl border border-[#ededed] bg-white text-[#131313] shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)] overflow-y-auto overscroll-contain overlay-in" style={pos}>
          {options.map((o) => (
            <button key={o.id} type="button" role="option" aria-selected={o.id === value}
              onClick={() => { sfxTick(); onChange(o.id); setPos(null); btn.current?.focus({ preventScroll: true }); }}
              className={`w-full flex items-center gap-3 min-h-11 px-3.5 py-2 text-left outline-none hover:bg-[#f5f5f5] focus-visible:bg-[#f2f2f2] ${o.off ? "opacity-50" : ""}`}>
              {text(o)}
              <span aria-hidden className={`ml-auto shrink-0 text-[14px] font-black ${o.id === value ? "" : "invisible"}`}>✓</span>
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
