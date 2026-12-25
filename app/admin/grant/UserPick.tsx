"use client";

// 📌 내역의 유저 거르기 — 이름 검색 칸, 줄에서 이름을 누르면 그 유저로 고정(알약) + 아래 한 줄(레벨 · 보유 · 유저 조회). 지급 · 내역 › 봇 자동이 같이 쓴다
import { useEffect, useState } from "react";
import Link from "next/link";
import { getLevelByXp } from "@/lib/leveling";
import { SearchInput, sfxTick } from "../ui";
import type { LedgerUser } from "./useLedger";

export function UserPick({ user, onClear, query, onQuery, w = "sm:!w-[280px]" }: { user: LedgerUser | null; onClear: () => void; query: string; onQuery: (v: string) => void; w?: string }) {
  if (!user) return <SearchInput value={query} onChange={onQuery} placeholder="유저 이름" className={`${w} [&>input]:!border-[#c4c4c4] [&>input]:focus:!border-[#131313]`} />;
  return (
    <div className={`w-full ${w} flex items-center min-h-10 pl-4 pr-1.5 rounded-full border border-[#131313] bg-white`}>
      <b className="min-w-0 mr-auto text-[14px] font-extrabold break-keep [overflow-wrap:anywhere]">{user.name}</b>
      <button type="button" aria-label="유저 거르기 풀기" onClick={() => { sfxTick(); onClear(); }} className="shrink-0 inline-flex items-center justify-center w-8 h-8 text-[#8a8a8a] hover:text-[#131313] outline-none focus-visible:text-[#131313]">
        <svg aria-hidden viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  );
}

// 고른 유저의 한 줄 — 레벨 · 보유(읽기만)
export function UserLine({ user }: { user: LedgerUser | null }) {
  const [info, setInfo] = useState<{ id: string; xp: number; point: number } | null>(null);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    fetch("/api/admin/targets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keys: [user.userId] }) })
      .then((r) => r.json())
      .then((d) => { const x = d?.data?.found?.[0]; if (alive && x) setInfo({ id: user.userId, xp: x.xp || 0, point: x.point || 0 }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [user]);
  if (!user) return null;
  const mine = info?.id === user.userId ? info : null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 min-h-11 px-2 text-[13px] font-bold text-[#5a5a5a] tabular-nums">
      {mine ? (
        <>
          <b className="font-black text-[#131313]">Lv.{getLevelByXp(mine.xp)}</b>
          <span>{mine.xp.toLocaleString()} XP</span>
          <span>{mine.point.toLocaleString()} 빙옥</span>
        </>
      ) : <span aria-hidden className="w-40 h-3.5 rounded bg-[#f2f2f2] animate-pulse" />}
      <Link href={`/admin/users?userId=${encodeURIComponent(user.userId)}`} className="ml-auto font-extrabold text-[#131313] hover:underline underline-offset-[3px]">유저 조회 ›</Link>
    </div>
  );
}
