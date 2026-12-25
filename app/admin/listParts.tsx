"use client";

// 📌 관리 화면 목록 틀(2026-12-24 운영자 "알림 발송 시안처럼 다른 관리자 페이지 수정해") — 제재 · 알림 발송과 같은 꼴을 글 목록 · 명예의 전당 · 경매 · 업적 · 서포터즈 · 음성채널이 같이 쓴다
//    머리 검은 단추(폰은 떠 있는 단추) → 검색 + 거르기 알약 → 달마다 묶은 줄 → 줄을 누르면 옆 칸(DetailPane docked · ‹ › 넘기기)
//    쓰는 일은 창 하나(FormSheet 1080) — 왼쪽 칸 · 오른쪽 「보이는 모습」
//    줄 배치는 화면이 아니라 목록 폭(@container)으로 고른다 — 옆 칸이 열려 좁아지면 폰과 같은 두 줄 꼴
import React from "react";
import { MenuBtn, SearchInput, sfxTick, type MenuItem, type PaneNav } from "./ui";
import { FILTER_PILL, pillLabel } from "./grant/ledgerParts";

export { DayBar, LedgerEmpty as ListEmpty, LedgerSkeleton as ListSkeleton, MoreRow, WRAP, daysOf } from "./ledger/bits";
export { PeriodMenu, periodSpan, useTail, type PeriodV } from "./grant/ledgerParts";

const KST = 9 * 3600e3;
export const msOf = (at?: string | number | null) => (at ? new Date(at).getTime() || 0 : 0);
const kst = (at: string | number) => new Date(msOf(at) + KST).toISOString();
const thisYear = () => kst(Date.now()).slice(0, 4);
// 「12.14 17:19」 · 「12.14」(KST) — 올해가 아니면 앞에 연도
export const dt = (at?: string | number | null, time = true) => {
  if (!msOf(at)) return "";
  const k = kst(at as string);
  return `${k.slice(0, 4) === thisYear() ? "" : `${k.slice(2, 4)}.`}${Number(k.slice(5, 7))}.${Number(k.slice(8, 10))}${time ? ` ${k.slice(11, 16)}` : ""}`;
};
export const hm = (at: string) => kst(at).slice(11, 16);

// ── 달마다 묶기(KST) — 받은 차례 그대로 붙은 것끼리 ──
export function monthsOf<T>(rows: T[], atOf: (r: T) => string | number | null | undefined) {
  const out: { m: string; head: string; items: T[] }[] = [];
  for (const r of rows) {
    const ms = msOf(atOf(r));
    const m = ms ? kst(ms).slice(0, 7) : "";
    const last = out[out.length - 1];
    if (last && last.m === m) last.items.push(r);
    else out.push({ m, head: m ? `${m.slice(0, 4) === thisYear() ? "" : `${m.slice(0, 4)}년 `}${Number(m.slice(5))}월` : "날짜 없음", items: [r] });
  }
  return out;
}

// ── 도구 줄 ──
export function ListBar({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {children}
      {right && <span className="ml-auto flex items-center gap-2">{right}</span>}
    </div>
  );
}
export function ListSearch(p: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return <SearchInput {...p} className="!w-full md:!w-[240px] [&>input]:!border-[#c4c4c4] [&>input]:focus:!border-[#131313]" />;
}
// 거르기 알약 하나 — 옅은 이름 + 지금 값. "" 이 전체
export type PillOption = { v: string; l: string; n?: number };
export function PillMenu({ name, value, options, onChange, width = 200 }: { name: string; value: string; options: PillOption[]; onChange: (v: string) => void; width?: number }) {
  const items: MenuItem[] = options.map((o) => ({ key: o.v || "all", label: <span className="whitespace-normal break-keep">{o.l}</span>, on: o.v === value, hint: o.n === undefined ? undefined : o.n.toLocaleString(), onSelect: () => { sfxTick(); onChange(o.v); } }));
  const cur = options.find((o) => o.v === value) || options[0];
  return <MenuBtn size="md" width={width} maxH={640} label={pillLabel(name, cur?.l || "")} active={!!value} items={items} className={FILTER_PILL} />;
}

// ── 줄 묶음 — ↑ ↓ 로 옮겨 다닌다(옆 칸이 열려 있으면 그 칸도 같이 넘어간다) ──
const ROW = "[data-list-row]";
export function ListBody({ children, paneOpen = false }: { children: React.ReactNode; paneOpen?: boolean }) {
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const cur = e.target as HTMLElement;
    if (!cur.matches?.(ROW)) return;
    const els = [...e.currentTarget.querySelectorAll<HTMLElement>(ROW)];
    const next = els[els.indexOf(cur) + (e.key === "ArrowDown" ? 1 : -1)];
    if (!next) return;
    e.preventDefault();
    next.focus();
    if (paneOpen) next.click();
  };
  return <div className="@container" onKeyDown={onKey}>{children}</div>;
}
export function ListRow({ on = false, onOpen, children, className = "", ...drag }: { on?: boolean; onOpen?: () => void; children: React.ReactNode; className?: string } & Pick<React.HTMLAttributes<HTMLDivElement>, "draggable" | "onDragStart" | "onDragOver" | "onDrop" | "onDragEnd">) {
  const look = on ? "bg-[#f7f7f7] rounded-xl border-transparent shadow-[inset_0_0_0_1px_#131313]" : `border-[#f2f2f2] ${onOpen ? "hover:bg-[#f7f7f7]" : ""}`;
  const base = `flex items-center gap-3 min-h-[52px] px-2 @2xl:px-2.5 py-2.5 @2xl:py-2 border-b transition-colors ${look} ${className}`;
  if (!onOpen) return <div className={base} {...drag}>{children}</div>;
  return (
    <div data-list-row role="button" tabIndex={0} aria-pressed={on} onClick={onOpen} {...drag}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onOpen(); } }}
      className={`${base} cursor-pointer outline-none focus-visible:bg-[#f7f7f7]`}>
      {children}
    </div>
  );
}

// 옆 칸 ‹ › — 보이는 줄 차례대로
export function navOf<T>(list: T[], at: number, go: (r: T) => void): PaneNav | undefined {
  if (at < 0) return undefined;
  return { index: at, total: list.length, onPrev: () => { if (at > 0) go(list[at - 1]); }, onNext: () => { if (at < list.length - 1) go(list[at + 1]); } };
}

// 옆 칸 안 작은 제목
export const PaneLabel = ({ children, n }: { children: React.ReactNode; n?: number }) => (
  <p className="mt-[18px] mb-2 text-[13px] font-bold text-[#5a5a5a]">{children}{n !== undefined && <span className="ml-1.5 tabular-nums">{n.toLocaleString()}</span>}</p>
);

// 폰 — 머리 단추 대신 떠 있는 단추
export function AddFab({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="md:hidden fixed right-4 bottom-[96px] z-30 h-12 px-5 rounded-full bg-[#131313] text-white text-[14px] font-black shadow-[0_18px_44px_-14px_rgba(0,0,0,0.26)] active:scale-95 transition-transform disabled:opacity-40">
      ＋ {children}
    </button>
  );
}

// ── 쓰는 창 안 — 왼쪽 칸 420 | 오른쪽 보이는 모습(FormSheet width 1080 flush 안에 넣는다) ──
//    side — 왼쪽 칸이 길 때 옆에 하나 더 세운다(업적 아이콘 고르기). 좁은 화면은 그 아래로
export function SheetSplit({ left, side, right, label = "보이는 모습", minH = 480 }: { left: React.ReactNode; side?: React.ReactNode; right: React.ReactNode; label?: string; minH?: number }) {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
      <div className="flex flex-col md:flex-row" style={{ minHeight: `min(${minH}px, calc(84dvh - 154px))` }}>
        <div className={`shrink-0 min-w-0 px-5 md:px-6 pt-5 pb-6 ${side ? "md:w-[400px] lg:w-[688px] lg:flex" : "md:w-[440px]"}`}>
          {side ? <><div className="min-w-0 lg:flex-1 lg:pr-3">{left}</div><div className="min-w-0 lg:flex-1 lg:pl-3">{side}</div></> : left}
        </div>
        <div className="min-w-0 flex-1 px-5 md:px-6 pt-5 pb-6 bg-[#f7f7f7] border-t md:border-t-0 md:border-l border-[#ededed]">
          <p className="mb-3 text-[12px] font-bold text-[#8a8a8a]">{label}</p>
          {right}
        </div>
      </div>
    </div>
  );
}
export const SHEET_LAB = "block mb-2 text-[13px] font-bold text-[#5a5a5a]";
// 고르기 알약 줄(창 안) — 고른 것 먹
export function PickPills({ options, value, onChange }: { options: { v: string; l: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = o.v === value;
        return (
          <button key={o.v} type="button" aria-pressed={on} onClick={() => { if (!on) sfxTick(); onChange(o.v); }}
            className={`shrink-0 h-8 px-3.5 rounded-full border text-[13px] font-bold leading-[30px] whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/30 ${on ? "bg-[#131313] border-[#131313] text-white" : "bg-white border-[#e0e0e0] text-[#5a5a5a] hover:border-[#131313] hover:text-[#131313]"}`}>
            {o.l}
          </button>
        );
      })}
    </div>
  );
}
