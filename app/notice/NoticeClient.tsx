"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { ICON_PATHS } from "../components/Icons";
import { useAdminView } from "../components/AdminView";
import { Sk, SkWrap } from "../arctic/skeletons/Sk";
import { toast } from "../components/Toast";

// 📌 2026-11-14 로딩 뼈대 — 공지 줄과 같은 틀(날짜 · 태그 · 제목 · ›)
const TITLE_W = ["64%", "52%", "72%", "46%", "60%", "56%"];
const RowsSkeleton = () => (
  <SkWrap>
    {TITLE_W.map((w, i) => (
      <div key={i} className="flex items-center gap-3 md:gap-4 py-4 border-b border-[#ededed]">
        <span className="w-[46px] md:w-[64px] shrink-0"><Sk i={i} className="h-[13px] w-10 rounded" /></span>
        <span className="hidden md:block w-14 shrink-0"><Sk i={i} className="h-[12px] w-8 rounded" /></span>
        <span className="flex-1 min-w-0"><Sk i={i} className="h-[19px] rounded" style={{ width: w }} /></span>
      </div>
    ))}
  </SkWrap>
);

// 📌 공지사항 목록 — 화이트 & 블랙. 제목 · 밑줄 탭 · 검색 · 줄 목록(날짜 · 태그 · 제목 · ›).
//    읽는 것은 페이지(이동 규칙 1): 줄을 누르면 /notice/[id] 로 간다. 목록 위 모달·본문 미리보기는 없다.

// 압정(고정) — ICON_PATHS.pin 은 지도 위치 핀이라 고정 표시로는 못 쓴다
const PUSHPIN = "M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z";

// 공지 중요 여부 (구버전 '필독'/isImportant 호환)
const isImportantNotice = (n: any) => n?.noticeTag === "중요" || n?.noticeTag === "필독" || n?.isImportant;
const tagOf = (n: any) =>
  isImportantNotice(n) ? { label: "중요", cls: "text-[#e91e3f]" }
  : n?.noticeTag === "업데이트" ? { label: "업데이트", cls: "text-[#131313]" }
  : { label: "일반", cls: "text-[#8a8a8a]" };

const TABS = [
  { id: "all", label: "전체" },
  { id: "important", label: "중요" },
  { id: "update", label: "업데이트" },
];

const pad = (n: number) => String(n).padStart(2, "0");
// 올해 글은 MM.DD, 지난해 글은 YYYY.MM.DD
const fmtDate = (v: string) => {
  const d = new Date(v);
  if (isNaN(d.getTime())) return "";
  const md = `${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
  return d.getFullYear() === new Date().getFullYear() ? md : `${d.getFullYear()}.${md}`;
};
// 예약 발행 글은 공개 시각이 게시일이다 (상세 페이지와 같은 기준)
const shownAt = (n: any) => n?.publishAt || n?.createdAt;

// 📌 디스코드 공지 상태(관리자만) — 봇이 아직 안 보냈거나 못 보낸 글만 제목 옆에 작게. 보낸 글은 표시하지 않는다
type DcRow = { status: string; action: string; hasMessage: boolean; error: string };
const dcLabelOf = (d?: DcRow) =>
  !d ? null
  : d.status === "failed" ? { l: "디스코드 실패", cls: "text-[#d01634]" }
  : d.status === "expired" ? { l: "디스코드 기한 지남", cls: "text-[#8a8a8a]" }
  : d.status === "pending" || d.status === "sending" ? { l: d.action === "send" ? "디스코드 대기" : "디스코드 처리 중", cls: "text-[#8a8a8a]" }
  : null;

export default function NoticeClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status } = useSession();
  // 📌 관리자로 보는 중일 때만(「유저 화면으로 보기」 켜면 유저와 같게) — 글쓰기 · 수정 · 삭제 · 숨김 글(?all=1) · 디스코드 상태
  const { admin: isAdmin } = useAdminView();

  const [notices, setNotices] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [dcMap, setDcMap] = useState<Record<string, DcRow>>({});
  const [dcAlso, setDcAlso] = useState(false); // 삭제 창 — 봇이 보낸 디스코드 글도 지우기

  // 읽은 공지 (N 배지용)
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem("readNotices") || "[]");
      if (Array.isArray(stored)) setReadIds(new Set(stored));
    } catch {}
  }, []);
  const markAsRead = (id: string) => {
    setReadIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      try { localStorage.setItem("readNotices", JSON.stringify(Array.from(next).slice(-200))); } catch {}
      return next;
    });
  };
  const isNewNotice = (n: any) => !readIds.has(n._id) && Date.now() - new Date(shownAt(n)).getTime() < 7 * 24 * 60 * 60 * 1000;

  const fetchNotices = async (admin = false) => {
    try {
      const res = await fetch(`/api/posts?category=공지사항${admin ? "&all=1" : ""}`, { cache: "no-store" });
      if (res.ok) setNotices((await res.json()).data);
    } catch {} finally { setIsLoading(false); }
    // 관리자 — 디스코드 공지 상태(/api/admin/notice-discord)
    if (admin) {
      fetch("/api/admin/notice-discord?list=1", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => {
          const items: (DcRow & { postId: string })[] = Array.isArray(d?.data?.items) ? d.data.items : [];
          setDcMap(Object.fromEntries(items.map(({ postId, ...x }) => [postId, x])));
        })
        .catch(() => {});
    }
  };
  useEffect(() => { if (status !== "loading") fetchNotices(!!isAdmin); }, [status, isAdmin]);

  // 옛 주소(/notice?id=) 는 글 페이지로
  useEffect(() => {
    const noticeId = searchParams.get("id");
    if (noticeId && notices.length > 0 && notices.some((n) => n._id === noticeId)) router.replace(`/notice/${noticeId}`);
  }, [notices, searchParams, router]);

  const executeDelete = async () => {
    if (!deleteConfirmId) return;
    const withDc = dcAlso && !!dcMap[deleteConfirmId]?.hasMessage;
    try {
      const res = await fetch(`/api/posts/${deleteConfirmId}${withDc ? "?discord=delete" : ""}`, { method: "DELETE" });
      // 📌 2026-11-14 사이트 공통 토스트(app/components/Toast) · 「 · 」로 말 잇지 않는다
      if (res.ok) { toast(withDc ? "공지사항을 삭제하고 디스코드 글도 지웁니다" : "공지사항을 삭제했습니다", "ok"); fetchNotices(!!isAdmin); }
      else toast("삭제하지 못했습니다", "err");
    } catch { toast("삭제하지 못했습니다", "err"); } finally { setDeleteConfirmId(null); setDcAlso(false); }
  };

  const sorted = [...notices].sort((a, b) => {
    if (a.isPinned && !b.isPinned) return -1;
    if (!a.isPinned && b.isPinned) return 1;
    return new Date(shownAt(b)).getTime() - new Date(shownAt(a)).getTime();
  });
  const tabFiltered =
    activeTab === "important" ? sorted.filter((n) => isImportantNotice(n))
    : activeTab === "update" ? sorted.filter((n) => n.noticeTag === "업데이트")
    : sorted;
  const q = searchQuery.trim().toLowerCase();
  const filtered = q ? tabFiltered.filter((n) => `${n.title || ""} ${n.content || ""}`.toLowerCase().includes(q)) : tabFiltered;

  return (
    <main className="w-full flex-1 flex flex-col text-[#131313]">
      <section className="w-full max-w-5xl mx-auto px-5 md:px-8 pt-10 md:pt-12 pb-24 flex-1">
        {/* 제목 줄 — 📌 관리자 글쓰기 단추(h-9)는 위쪽 음수 여백으로 제목 높이 안에 들인다 — 세션을 읽은 뒤 단추가 붙어도 줄 높이가 제목 그대로라 아래 탭 줄이 밀리지 않는다 */}
        <div className="flex items-end justify-between gap-4 mb-5">
          <h1 className="text-[30px] md:text-[34px] font-black tracking-tight leading-none">공지사항</h1>
          {isAdmin && (
            <button onClick={() => router.push("/write?category=공지사항")}
              className="h-9 -mt-1.5 md:-mt-0.5 px-4 rounded-full bg-[#131313] hover:bg-black text-white text-[12px] font-extrabold transition-colors">글쓰기</button>
          )}
        </div>

        {/* 밑줄 탭 + 검색 */}
        <div className="flex items-center border-b border-[#ededed] mb-1">
          {TABS.map((t) => {
            const on = activeTab === t.id;
            return (
              <button key={t.id} onClick={() => setActiveTab(t.id)}
                className={`relative py-3 mr-6 md:mr-7 text-[14px] font-extrabold transition-colors outline-none ${on ? "text-[#131313]" : "text-[#5a5a5a] hover:text-[#131313]"}`}>
                {t.label}
                {on && <span className="absolute left-0 right-0 -bottom-px h-[2px] bg-[#e91e3f]" />}
              </button>
            );
          })}
          <div className="ml-auto relative w-32 md:w-60 h-9 rounded-full border-[1.5px] border-[#131313] bg-white overflow-hidden">
            <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="공지 검색"
              className="absolute inset-0 w-full h-full bg-transparent pl-4 pr-9 text-[12px] text-[#131313] outline-none placeholder:text-[#a3a3a3]" />
            <svg className="absolute right-3 top-1/2 -translate-y-1/2 w-[15px] h-[15px] text-[#131313] pointer-events-none" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.search} />
            </svg>
          </div>
        </div>

        {/* 줄 목록 */}
        {isLoading ? (
          <RowsSkeleton />
        ) : filtered.length === 0 ? (
          <p className="py-20 text-center text-sm text-[#8a8a8a]">등록된 공지가 없습니다.</p>
        ) : (
          <div className="ux-fade">
            {filtered.map((n) => {
              const tag = tagOf(n);
              return (
                // 📌 2026-11-14 줄 전체가 링크(Tab 으로 간다) — 관리자 수정 · 삭제 단추만 그 위에 따로(relative z-10)
                <div key={n._id} className="group relative flex items-center gap-3 md:gap-4 py-4 border-b border-[#ededed]">
                  <Link href={`/notice/${n._id}`} onClick={() => markAsRead(n._id)} aria-label={n.title}
                    className="absolute inset-0 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#131313]/25" />
                  <span className="w-[46px] md:w-[64px] shrink-0 text-[11.5px] text-[#8a8a8a] tabular-nums">{fmtDate(shownAt(n))}</span>
                  <span className={`hidden md:block w-14 shrink-0 text-[10.5px] font-black ${tag.cls}`}>{tag.label}</span>
                  <span className="flex-1 min-w-0 flex items-center gap-2 text-[15px] font-extrabold leading-snug">
                    {/* 고정은 글자 대신 압정 하나 — 지도 핀(위치)과 헷갈리지 않게 면으로 채운 압정을 쓴다 */}
                    {n.isPinned && (
                      <svg className="shrink-0 w-[14px] h-[14px] text-[#131313]" viewBox="0 0 24 24" fill="currentColor" aria-label="고정">
                        <path d={PUSHPIN} />
                      </svg>
                    )}
                    <span className={`md:hidden shrink-0 text-[10.5px] font-black ${tag.cls}`}>{tag.label}</span>
                    <span className="min-w-0 break-keep [overflow-wrap:anywhere] group-hover:text-[#e91e3f] transition-colors">{n.title}</span>
                    {isNewNotice(n) && <span className="shrink-0 px-1.5 py-0.5 rounded-full bg-[#e91e3f] text-white text-[9px] font-black leading-none">N</span>}
                    {isAdmin && n.hidden && <span className="shrink-0 text-[10px] font-black text-[#131313]">숨김</span>}
                    {isAdmin && (() => {
                      const dc = dcLabelOf(dcMap[n._id]);
                      // relative z-10 — 실패 사유(title)가 줄 링크에 가리지 않게
                      return dc ? <span title={dcMap[n._id]?.error || undefined} className={`relative z-10 shrink-0 text-[10px] font-black ${dc.cls}`}>{dc.l}</span> : null;
                    })()}
                  </span>
                  <span className="flex items-center gap-3 shrink-0">
                    {isAdmin && (
                      <span className="relative z-10 hidden md:flex items-center gap-2 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                        <button type="button" onClick={(e) => { e.stopPropagation(); router.push(`/write?id=${n._id}`); }} className="text-[11px] font-bold text-[#8a8a8a] hover:text-[#131313] transition-colors">수정</button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); setDeleteConfirmId(n._id); }} className="text-[11px] font-bold text-[#e91e3f] hover:text-[#d01634] transition-colors">삭제</button>
                      </span>
                    )}
                    <span className="text-[#a3a3a3] font-black">›</span>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 삭제 확인 */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={() => { setDeleteConfirmId(null); setDcAlso(false); }}>
          <div className="bg-white rounded-3xl w-full max-w-sm p-7 text-center border border-[#ededed] shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-black text-[#131313] mb-2">공지사항을 삭제할까요?</h2>
            <p className="text-[12px] text-[#8a8a8a] mb-6">되돌릴 수 없습니다.</p>
            {/* 봇이 디스코드에 보낸 공지 — 같이 지울지 고른다 */}
            {dcMap[deleteConfirmId]?.hasMessage && (
              <label className="flex items-center justify-center gap-2 -mt-2 mb-5 text-[12px] font-bold text-[#131313] cursor-pointer select-none">
                <input type="checkbox" checked={dcAlso} onChange={(e) => setDcAlso(e.target.checked)} className="w-4 h-4 accent-[#e91e3f]" />
                디스코드 공지도 지우기
              </label>
            )}
            <div className="flex gap-2">
              <button onClick={() => { setDeleteConfirmId(null); setDcAlso(false); }} className="flex-1 py-3 rounded-xl bg-[#f2f2f2] hover:bg-[#e0e0e0] text-[#5a5a5a] text-[13px] font-bold transition-colors">취소</button>
              <button onClick={executeDelete} className="flex-1 py-3 rounded-xl bg-[#e91e3f] hover:bg-[#d01634] text-white text-[13px] font-bold transition-colors">삭제</button>
            </div>
          </div>
        </div>
      )}

    </main>
  );
}
