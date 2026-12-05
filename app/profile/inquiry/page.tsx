"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { LuxStyles } from "../../components/Lux";
import BackLink from "../../components/BackLink";
import ArcticDock from "../../arctic/ArcticDock";
import { useSearchParams } from "next/navigation";
import { ICON_PATHS } from "../../components/Icons";
import { Sk, SkWrap } from "../../arctic/skeletons/Sk";

// 📌 2026-11-14 로딩 뼈대 — 문의 줄과 같은 틀(상태 알약 · 제목 · 날짜)
const TITLE_W = ["58%", "44%", "66%", "50%"];
const RowsSkeleton = () => (
  <SkWrap className="divide-y divide-black/[0.06]">
    {TITLE_W.map((w, i) => (
      <div key={i} className="py-3.5 px-1 flex items-center gap-3.5">
        <Sk i={i} className="shrink-0 h-[22px] w-14 rounded" />
        <div className="min-w-0 flex-1">
          <Sk i={i} className="h-[17px] rounded" style={{ width: w }} />
          <Sk i={i} className="mt-1 h-[13px] w-20 rounded" />
        </div>
      </div>
    ))}
  </SkWrap>
);

// 불러오지 못했을 때 — 서포터즈 화면(app/supporters/page.tsx)과 같은 모양
const LoadFail = ({ onRetry }: { onRetry: () => void }) => (
  <div className="py-14 text-center">
    <p className="text-sm font-bold text-[#131313]">불러오지 못했습니다</p>
    <button type="button" onClick={onRetry}
      className="mt-5 inline-flex items-center h-9 px-4 rounded-full bg-black/[0.04] hover:bg-black/[0.08] text-[12px] font-bold text-[#5a5a5a] hover:text-[#131313] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/25">
      다시 시도
    </button>
  </div>
);

const FILTERS = [{ label: "전체", key: "all" }, { label: "접수 중", key: "pending" }, { label: "답변 완료", key: "completed" }];

// 📌 1:1 문의 내역 — 내 정보에서 분리한 페이지. 새 문의는 /support 에서.
export default function MyInquiriesPage() {
  const { data: session, status } = useSession();
  const fromArctic = useSearchParams().get("from") === "arctic";
  const q = fromArctic ? "?from=arctic" : "";
  const [rows, setRows] = useState<any[] | null>(null);
  const [filter, setFilter] = useState("all");
  // 못 받으면 빈 목록으로 보이던 것 — 「불러오지 못했습니다」 + 다시 시도
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (status !== "authenticated" || !session?.user?.name) return;
    fetch("/api/inquiry?mine=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!(d?.success && Array.isArray(d.data))) { setFailed(true); return; }
        setRows(d.data.map((item: any) => ({
          id: item._id, type: item.mainType || "일반 문의", title: item.title || "제목 없음",
          date: item.createdAt ? new Date(item.createdAt).toISOString().split("T")[0] : "날짜 없음",
          createdAt: item.createdAt, updatedAt: item.updatedAt, answeredAt: item.answeredAt,
          status: item.status, content: item.content, answer: item.answer,
        })));
      })
      .catch(() => setFailed(true));
  }, [status, session, tick]);

  const list = (rows || []).filter((inq) => (filter === "pending" ? inq.status === "접수 중" : filter === "completed" ? inq.status === "답변 완료" : true));

  return (
    <main className="w-full flex-1 flex flex-col text-[#131313]">
      <LuxStyles />
      <section className="w-full max-w-4xl mx-auto px-6 pt-8 pb-20">
        <BackLink href={`/profile${q}`} label="내 정보" />
        <div className="flex items-center justify-between gap-3 flex-wrap mb-6">
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">1:1 문의 내역 {(rows?.length || 0) > 0 && <span className="text-[#e91e3f]">{rows!.length}</span>}</h1>
          <div className="flex items-center gap-2">
            <div className="flex gap-1.5">
              {FILTERS.map((f) => (
                <button key={f.key} onClick={() => setFilter(f.key)} className={`px-3 py-1 rounded-full text-[11px] font-bold border transition-colors ${filter === f.key ? "bg-[#131313] text-white border-[#131313]" : "bg-transparent border-[#ededed] text-[#8a8a8a] hover:border-[#a3a3a3] hover:text-[#5a5a5a]"}`}>{f.label}</button>
              ))}
            </div>
            <Link href="/support" className="px-3.5 py-1.5 rounded-full bg-[#e91e3f] hover:bg-[#d01634] text-white text-[11px] font-bold transition-colors">새 문의</Link>
          </div>
        </div>

        <div className="border-t border-black/[0.08]">
          {rows === null ? (
            failed ? <LoadFail onRetry={() => { setFailed(false); setTick((n) => n + 1); }} /> : <RowsSkeleton />
          ) : list.length === 0 ? (
            <p className="py-14 text-center text-sm text-[#8a8a8a] break-keep">등록된 문의 내역이 없습니다.</p>
          ) : (
            <div className="ux-fade divide-y divide-black/[0.06]">
              {list.map((inq) => (
                <Link key={inq.id} href={`/profile/inquiry/${inq.id}${q}`} className="w-full text-left py-3.5 px-1 flex items-center gap-3.5 hover:bg-black/[0.02] transition-colors group outline-none">
                  <span className={`shrink-0 text-[10px] font-black tracking-wider border px-2 py-1 rounded ${inq.status === "접수 중" ? "bg-[#e91e3f]/10 text-[#e91e3f] border-[#e91e3f]/25" : "bg-[#e6f0fa] text-[#2f6fb0] border-[#c9dff2]"}`}>{inq.status}</span>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-bold text-[#131313] truncate"><span className="text-[#8a8a8a] font-medium mr-1.5">[{inq.type}]</span>{inq.title}</h4>
                    <p className="text-xs text-[#a3a3a3] mt-0.5 tabular-nums">{inq.date}</p>
                  </div>
                  <svg className="w-4 h-4 text-[#b9b7b3] group-hover:text-[#5a5a5a] shrink-0 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.chevronRight} /></svg>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {fromArctic && <ArcticDock activeKey="me" />}
    </main>
  );
}
