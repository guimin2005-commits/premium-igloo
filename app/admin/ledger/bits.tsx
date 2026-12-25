"use client";

// 📌 관리 › 내역 세 탭이 같이 쓰는 부품 — 도구 줄 · 날짜 묶음 · 끝에서 이어 읽기. 줄 모양은 「지급」 내역(app/admin/grant/ledgerParts.tsx)과 같다
import React from "react";
import { Btn, SearchInput, sfxTick } from "../ui";
import { dayHead, kstDayOf } from "../grant/ledgerParts";

export type Say = (message: string, isError?: boolean) => void;
export const WRAP = "break-keep [overflow-wrap:anywhere]";
export const hm = (at: string) => new Date(new Date(at).getTime() + 9 * 3600e3).toISOString().slice(11, 16);
export const fmtFull = (at: string) => `${kstDayOf(at).replace(/-/g, ".")} ${hm(at)}`;

// 검색 · 거르기 알약들 · CSV — 폰은 검색과 CSV 가 한 줄, 그 아래 알약
export function LedgerBar({ query, onQuery, placeholder, onCsv, csvOff, children }: {
  query: string; onQuery: (v: string) => void; placeholder: string; onCsv: () => void; csvOff: boolean; children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchInput value={query} onChange={onQuery} placeholder={placeholder} className="!w-auto min-w-0 grow basis-[calc(100%-88px)] md:grow-0 md:basis-[240px] [&>input]:!border-[#c4c4c4] [&>input]:focus:!border-[#131313]" />
      <span className="md:order-last md:ml-auto"><Btn variant="secondary" onClick={() => { sfxTick(); onCsv(); }} disabled={csvOff}>CSV</Btn></span>
      {children}
    </div>
  );
}

export function LedgerSkeleton() {
  return (
    <div aria-busy="true" className="mt-5">
      {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-[52px] mb-1.5 rounded-xl bg-[#f7f7f7] animate-pulse" />)}
    </div>
  );
}
// 펼침 표시
export const Caret = ({ open }: { open: boolean }) => <svg aria-hidden viewBox="0 0 10 6" className={`w-2.5 h-1.5 transition-transform ${open ? "rotate-180" : ""}`}><path d="M1 .5h8L5 5.5z" fill="currentColor" /></svg>;
export const LedgerEmpty = ({ children }: { children: React.ReactNode }) => <p className="py-14 text-center text-[13px] font-bold text-[#8a8a8a]">{children}</p>;

// 「1,000 XP, 5 빙옥」 — 줄이 바뀌어도 숫자와 단위가 갈라지지 않게 쉼표 단위로만 꺾는다
export const Parts = ({ text }: { text: string }) => <>{text.split(", ").map((p, i, a) => <React.Fragment key={i}>{i > 0 && " "}<span className="inline-block max-w-full">{p}{i < a.length - 1 && ","}</span></React.Fragment>)}</>;

// 날짜 머리 — 왼쪽 날짜(또는 처리 대기) · 오른쪽 그날 합계
export function DayBar({ title, sum, bad = false }: { title: React.ReactNode; sum?: string; bad?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-2 pt-6 pb-2 border-b border-[#ededed]">
      <b className={`shrink-0 text-[13px] font-black tabular-nums ${bad ? "text-[#d01634]" : ""}`}>{title}</b>
      {sum && <span className="text-right text-[12px] font-extrabold text-[#8a8a8a] tabular-nums break-keep"><Parts text={sum} /></span>}
    </div>
  );
}

// 날짜로 묶기(KST, 새 것 위). 📌 cut — 더 읽을 게 남아 있을 때 읽은 끝 줄의 시각. 그날은 아직 덜 읽었을 수 있어 뺀다(그날 합계가 읽는 동안 늘어나 보이지 않게)
export function daysOf<T>(rows: T[], atOf: (r: T) => string, cut?: string) {
  const out: { day: string; head: string; items: T[] }[] = [];
  for (const r of rows) {
    const day = kstDayOf(atOf(r));
    const last = out[out.length - 1];
    if (last?.day === day) last.items.push(r);
    else out.push({ day, head: dayHead(day), items: [r] });
  }
  const cutDay = cut ? kstDayOf(cut) : "";
  return out.filter((d) => d.day !== cutDay);
}

export function MoreRow({ tail, busy, onMore }: { tail: React.Ref<HTMLDivElement>; busy: boolean; onMore: () => void }) {
  return <div ref={tail} className="py-4 flex justify-center"><Btn variant="ghost" size="sm" busy={busy} onClick={onMore}>더 보기</Btn></div>;
}
