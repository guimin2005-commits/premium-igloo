"use client";

import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Reveal } from "../components/Lux";
import { useAdminView } from "../components/AdminView";
import { Sk, SkWrap } from "../arctic/skeletons/Sk";
import { toast } from "../components/Toast";

// 📌 2026-11-14 로딩 뼈대 — 배너 격자와 같은 틀(16:7 배너 · 태그 · 기간 · 제목)
const GridSkeleton = () => (
  <SkWrap className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-10 pt-8">
    {[0, 1].map((i) => (
      <div key={i}>
        <Sk i={i} className="w-full aspect-[16/7]" />
        <div className="flex items-center gap-2.5 mt-3.5">
          <Sk i={i + 1} className="h-[13px] w-10 rounded" />
          <Sk i={i + 1} className="h-[13px] w-28 rounded" />
        </div>
        <Sk i={i + 2} className="mt-2 h-[22px] md:h-[25px] w-3/4 rounded" />
      </div>
    ))}
  </SkWrap>
);

// 📌 이벤트 목록 — 화이트 & 블랙. 제목 · 밑줄 탭(개수) · 배너 격자.
//    보이는 건 배너와 제목뿐 — 본문 미리보기는 두지 않는다(공지 목록과 같다).
//    읽는 것은 페이지(이동 규칙 1): 항목을 누르면 /event/[id] 로 간다. 목록 위 모달은 없다.

// 진행 중 빨강 · 예정 검정 · 종료 회색 (글자만)
const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  ongoing: { label: "진행 중", cls: "text-[#e91e3f]" },
  upcoming: { label: "예정", cls: "text-[#131313]" },
  ended: { label: "종료", cls: "text-[#a3a3a3]" },
};

export default function EventPage() {
  const router = useRouter();
  const { status } = useSession();
  // 📌 관리자로 보는 중일 때만(「유저 화면으로 보기」 켜면 유저와 같게 — 「N건」 · 공개 이벤트만 · 탭 숫자도 그 기준)
  const { admin: isAdmin } = useAdminView();

  const [activeTab, setActiveTab] = useState("ongoing");
  const [posts, setPosts] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // 늦게 온 앞 요청(관리자 여부가 바뀌기 전 목록 등)은 버린다 — 목록이 뒤늦게 바뀌어 누르려던 칸에 다른 글이 오지 않게
  const fetchSeq = useRef(0);
  const fetchEvents = async (admin = false) => {
    const seq = ++fetchSeq.current;
    try {
      const res = await fetch(`/api/posts?category=이벤트${admin ? "&all=1" : ""}`, { cache: "no-store" });
      const data = res.ok ? (await res.json()).data : null;
      if (seq === fetchSeq.current && data) setPosts(data);
    } catch { console.error("로드 에러"); } finally { if (seq === fetchSeq.current) setIsLoading(false); }
  };

  useEffect(() => { if (status !== "loading") fetchEvents(!!isAdmin); }, [status, isAdmin]);

  // 📌 친구 초대는 일반 이벤트 글로 올린다(2026-10-25 운영자가 「친구 초대 이벤트」 글을 새로 만들고 "갖다 버려") — 코드로 박아 둔 카드는 없앴다

  const executeDelete = async () => {
    if (!deleteConfirmId) return;
    try {
      const res = await fetch(`/api/posts/${deleteConfirmId}`, { method: "DELETE" });
      // 📌 2026-11-14 사이트 공통 토스트(app/components/Toast)
      if (res.ok) { toast("이벤트가 삭제되었습니다", "ok"); fetchEvents(!!isAdmin); }
      else toast("삭제하지 못했습니다", "err");
    } catch { toast("삭제하지 못했습니다", "err"); }
    finally { setDeleteConfirmId(null); }
  };

  const handleEdit = (id: string, e: React.MouseEvent) => { e.stopPropagation(); keepTab(); router.push(`/write?id=${id}`); };

  const getEventStatus = (event: any) => {
    if (event.eventTag === "종료") return "ended";
    if (event.eventPeriod) {
      const parts = event.eventPeriod.split("~").map((s: string) => s.trim());
      const startDateStr = parts[0];
      const endDateStr = parts[1] || "";
      const now = new Date();
      const kstDate = new Date(now.getTime() + 9 * 60 * 60 * 1000);
      const todayStr = kstDate.toISOString().split('T')[0].replace(/-/g, ".");
      // 📌 종료일이 지나면 자동 마감 ("상시"는 제외)
      if (endDateStr && endDateStr !== "상시" && endDateStr < todayStr) return "ended";
      if (startDateStr > todayStr) return "upcoming";
    }
    return "ongoing";
  };

  // 📌 목록에서 상세 · 수정으로 나갔다 돌아오면 보던 탭 그대로 — 나갈 때 한 번 쓰는 표시(sessionStorage · 10분)를 남기고 돌아온 목록이 지운다.
  //    메뉴 · LEVEL 「전체 →」처럼 새로 들어오면 늘 「진행 중」. 늘 「진행 중」으로 되돌아가 첫 칸에 다른 글이 와 있어, 같은 자리의 「수정」이 다른 글을 열었다(2026-10-25)
  const TAB_KEY = "eventTabBack";
  const keepTab = () => { try { sessionStorage.setItem(TAB_KEY, JSON.stringify({ t: activeTab, at: Date.now() })); } catch {} };
  useLayoutEffect(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(TAB_KEY) || "null");
      sessionStorage.removeItem(TAB_KEY);
      if (v && STATUS_LABEL[v.t] && Date.now() - Number(v.at) < 10 * 60 * 1000) setActiveTab(v.t);
    } catch {}
  }, []);

  // 📌 글쓰기에서 올린 뒤(?focus=글 id) — 그 글이 있는 탭을 연다. 기간을 바꿔 「예정」 · 「종료」로 옮겨 간 글을 놓치지 않게(2026-10-25)
  const focusDone = useRef(false);
  useEffect(() => {
    if (focusDone.current || isLoading) return;
    const id = new URLSearchParams(window.location.search).get("focus");
    if (!id) { focusDone.current = true; return; }
    const hit = posts.find((p) => p._id === id);
    if (!hit) return; // 가린 글이 든 관리자 목록이 아직 안 왔을 수 있다
    focusDone.current = true;
    setActiveTab(getEventStatus(hit));
    window.history.replaceState(null, "", "/event");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, posts]);

  const ongoingEvents = posts.filter(p => getEventStatus(p) === "ongoing");
  const upcomingEvents = posts.filter(p => getEventStatus(p) === "upcoming");
  const endedEvents = posts.filter(p => getEventStatus(p) === "ended");

  const TABS = [
    { id: "ongoing", label: "진행 중", count: ongoingEvents.length },
    { id: "upcoming", label: "예정", count: upcomingEvents.length },
    { id: "ended", label: "종료", count: endedEvents.length },
  ];

  const currentDisplayEvents = activeTab === "ongoing" ? ongoingEvents : activeTab === "upcoming" ? upcomingEvents : endedEvents;

  return (
    <main className="w-full flex-1 flex flex-col text-[#131313]">
      <section className="w-full max-w-5xl mx-auto px-5 md:px-8 pt-10 md:pt-12 pb-24 md:pb-16 flex-1">
        {/* 제목 줄 — 📌 관리자 글쓰기 단추(h-9)는 위쪽 음수 여백으로 제목 높이 안에 들인다 — 세션을 읽은 뒤 단추가 붙어도 줄 높이가 제목 그대로라 아래 탭 줄이 밀리지 않는다 */}
        <div className="flex items-end justify-between gap-4 mb-5">
          <h1 className="text-[30px] md:text-[34px] font-black tracking-tight leading-none">이벤트</h1>
          {isAdmin ? (
            <button onClick={() => router.push("/write?category=이벤트")}
              className="shrink-0 h-9 -mt-1.5 md:-mt-0.5 px-4 rounded-full bg-[#131313] hover:bg-black text-white text-[12px] font-extrabold transition-colors">글쓰기</button>
          ) : (
            <span className="shrink-0 text-[12px] font-bold text-[#8a8a8a] tabular-nums">{posts.length}건</span>
          )}
        </div>

        {/* 밑줄 탭 */}
        <div className="flex items-center border-b border-[#ededed]">
          {TABS.map((t) => {
            const on = activeTab === t.id;
            return (
              <button key={t.id} onClick={() => { focusDone.current = true; setActiveTab(t.id); }} /* 직접 고른 탭이 ?focus= 보다 먼저 */
                className={`relative py-3 mr-6 md:mr-7 text-[14px] font-extrabold transition-colors outline-none ${on ? "text-[#131313]" : "text-[#5a5a5a] hover:text-[#131313]"}`}>
                {t.label}
                <span className="ml-1.5 text-[11px] font-bold text-[#a3a3a3] tabular-nums">{t.count}</span>
                {on && <span className="absolute left-0 right-0 -bottom-px h-[2px] bg-[#e91e3f]" />}
              </button>
            );
          })}
        </div>

        {/* 배너 격자 */}
        {isLoading ? (
          <GridSkeleton />
        ) : currentDisplayEvents.length === 0 ? (
          <p className="py-20 text-center text-sm text-[#8a8a8a]">등록된 이벤트가 없습니다.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-10 pt-8">
            {currentDisplayEvents.map((event, listIdx) => {
              const st = getEventStatus(event);
              const badge = STATUS_LABEL[st];
              const extraTag = event.eventTag && event.eventTag !== "NONE" && event.eventTag !== "종료" && event.eventTag !== badge.label
                ? event.eventTag : "";

              return (
                <Reveal key={event._id} delay={Math.min(listIdx, 5) * 90}>
                  {/* 📌 2026-11-14 카드가 링크(Tab 으로 간다) — 관리자 수정 · 삭제 줄은 링크 밖 */}
                  <div className="group">
                    <Link href={`/event/${event._id}`} onClick={keepTab} className="block outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/25 focus-visible:ring-offset-4">
                    {/* 배너 */}
                    <div className="w-full aspect-[16/7] rounded-none bg-[#f2f2f2] overflow-hidden flex items-center justify-center">
                      {event.bannerUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={event.bannerUrl} alt="" className="w-full h-full object-cover object-top" /* 긴 그림(세로 안내 포스터)은 위쪽 머리가 보이게 */ />
                      ) : (
                        <span className="text-[12px] font-bold text-[#a3a3a3]">이벤트</span>
                      )}
                    </div>

                    {/* 태그 · 기간 */}
                    <div className="flex items-center gap-2.5 mt-3.5">
                      <span className={`text-[11px] font-black ${badge.cls}`}>{badge.label}</span>
                      {extraTag && <span className="text-[11px] font-black text-[#131313]">{extraTag}</span>}
                      <span className="min-w-0 text-[11.5px] font-bold text-[#8a8a8a] tabular-nums truncate">{event.eventPeriod || "날짜 미정"}</span>
                    </div>

                    {/* 제목 */}
                    <h3 className="mt-1.5 flex items-center gap-2 text-[18px] md:text-[20px] font-black tracking-tight leading-snug break-keep">
                      {isAdmin && event.hidden && <span className="shrink-0 text-[11px] font-black text-[#a3a3a3]">숨김</span>}
                      <span className="min-w-0 group-hover:text-[#e91e3f] transition-colors">{event.title}</span>
                    </h3>
                    </Link>

                    {/* 관리자 — 제목 아래 작은 글자 */}
                    {isAdmin && (
                      <div className="mt-2 flex items-center gap-2 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity">
                        <button type="button" onClick={(e) => handleEdit(event._id, e)}
                          className="text-[11px] font-bold text-[#8a8a8a] hover:text-[#131313] transition-colors">수정</button>
                        <span className="text-[11px] text-[#a3a3a3]">·</span>
                        <button type="button" onClick={(e) => { e.stopPropagation(); setDeleteConfirmId(event._id); }}
                          className="text-[11px] font-bold text-[#e91e3f] hover:text-[#d01634] transition-colors">삭제</button>
                      </div>
                    )}
                  </div>
                </Reveal>
              );
            })}
          </div>
        )}
      </section>

      {/* 삭제 확인 */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={() => setDeleteConfirmId(null)}>
          <div className="bg-white rounded-3xl w-full max-w-sm p-7 text-center border border-[#ededed] shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-black text-[#131313] mb-2">이벤트를 삭제할까요?</h2>
            <p className="text-[12px] text-[#8a8a8a] mb-6">되돌릴 수 없습니다.</p>
            <div className="flex gap-2">
              <button onClick={() => setDeleteConfirmId(null)} className="flex-1 py-3 rounded-xl bg-[#f2f2f2] hover:bg-[#e0e0e0] text-[#5a5a5a] text-[13px] font-bold transition-colors">취소</button>
              <button onClick={executeDelete} className="flex-1 py-3 rounded-xl bg-[#e91e3f] hover:bg-[#d01634] text-white text-[13px] font-bold transition-colors">삭제</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
