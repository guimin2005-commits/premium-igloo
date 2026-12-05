"use client";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Reveal, CountUp } from "./components/Lux";
import { statusOf } from "@/lib/tournamentPhase";

// 📌 홈 — 화이트 & 블랙 편집형 골격 (승인된 2안 목업).
//    마스트헤드(상자 없음) → 헤어라인 티커 → 소식(공지사항 · 지금 진행 중, 번호 없음)
//    → 지금 이글루로 끝난다(맨 아래 "참여" 띠는 뺐다 — 마스트헤드의 서버 바로가기와 중복). 번호는 붙이지 않는다. 섹션 제목 아래 설명 줄은 두지 않는다.
//    📌 2026-12-05 잉크 배너 넉 장 「더 즐기기」는 뺐다(운영자 "메인 화면의 더 즐기기 없애 걍") — 다시 넣지 말 것
//    소식이 맨 위라 조금만 내려도 공지가 바로 보인다. 커튼(sticky) 구조는 없앴다.

const DISCORD = "https://discord.gg/V2uW2nUczU";

// 이벤트가 지금 진행 중인지 — /event 목록(app/event/page.tsx getEventStatus)과 같은 기준.
//    수동 마감('종료' 태그) · 기간이 끝난 것 · 시작 전인 것은 '지금 진행 중'에서 뺀다
const isEventOngoing = (p: any) => {
  if (p.eventTag === "종료") return false;
  if (!p.eventPeriod) return true;
  const [start = "", end = ""] = String(p.eventPeriod).split("~").map((s: string) => s.trim());
  const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().split("T")[0].replace(/-/g, ".");
  if (end && end !== "상시" && end < today) return false;
  return !(start > today);
};

// 24시간 온라인 곡선 — 면 + 선 + 끝점
const ActivityChart = ({ history }: { history: { ts: string; online: number }[] }) => {
  if (!history || history.length < 2) return null;
  const w = 340, h = 96;
  const values = history.map((p) => p.online);
  const min = Math.min(...values), max = Math.max(...values);
  const range = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 6 - ((v - min) / range) * (h - 18)] as const);
  const line = pts.map((p) => `${p[0]},${p[1]}`).join(" ");
  const last = pts[pts.length - 1];
  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-2 text-[11px] font-medium tracking-wide text-[#8a8a8a] tabular-nums">
        <span className="font-bold text-[#5a5a5a]">최근 24시간 온라인</span>
        <span>피크 {max.toLocaleString()}명</span>
      </div>
      {/* 폭을 늘려 쓰므로(preserveAspectRatio none) 선 굵기는 non-scaling-stroke, 끝점은 SVG 밖 HTML 점으로 — 늘어나 타원이 되지 않게 */}
      <div className="relative">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-28 md:h-32 overflow-visible" preserveAspectRatio="none">
        <defs>
          <linearGradient id="homeAct" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e91e3f" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#e91e3f" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={`0,${h} ${line} ${w},${h}`} fill="url(#homeAct)" />
        <polyline points={line} fill="none" stroke="#e91e3f" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span aria-hidden className="absolute w-2 h-2 -ml-1 -mt-1 rounded-full bg-[#e91e3f]" style={{ left: `${(last[0] / w) * 100}%`, top: `${(last[1] / h) * 100}%` }} />
      </div>
    </div>
  );
};

// 미리보기용 — 마크다운 기호를 걷어낸 한 줄
const strip = (t: string) =>
  (t || "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\{([^}]+)\}/g, "$1")
    .replace(/\*\*|__|~~|==/g, "")
    .replace(/^\|.*$/gm, "")
    .replace(/\s+/g, " ")
    .trim();
const isImportant = (n: any) => n?.noticeTag === "중요" || n?.noticeTag === "필독" || n?.isImportant;
// 공지 태그 — 목록(/notice)과 같은 규칙
const tagOf = (n: any) =>
  isImportant(n) ? { label: "중요", cls: "text-[#e91e3f]" }
  : n?.noticeTag === "업데이트" ? { label: "업데이트", cls: "text-[#131313]" }
  : { label: "일반", cls: "text-[#8a8a8a]" };
// 7일 안에 올라온 글
const isNew = (s: string) => {
  const t = new Date(s).getTime();
  return !isNaN(t) && Date.now() - t < 7 * 86400000;
};
// 고정글 압정
const PinIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden className="w-[13px] h-[13px] shrink-0 text-[#131313]" fill="currentColor">
    <path d="M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z" />
  </svg>
);

// 섹션 — 번호는 '읽는 순서'가 있는 곳에만 붙인다. 소식처럼 매일 바뀌는 묶음에는 번호를 안 붙인다.
function Sec({ no, title, desc, more, right, children }: { no?: string; title: React.ReactNode; desc?: string; more?: { href: string; label: string }; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="w-full border-b border-[#ededed] last:border-b-0">
      <div className="relative max-w-7xl mx-auto px-6 md:px-10 py-14 md:py-[72px]">
        {no && <div aria-hidden className="absolute top-4 md:top-5 left-4 md:left-8 text-[80px] md:text-[120px] font-black tracking-[-0.04em] leading-none text-[#131313]/[0.05] pointer-events-none select-none">{no}</div>}
        <Reveal>
          {/* 번호 · 더보기가 있을 때만 선 줄 — 없으면 선만 덩그러니 남는다 */}
          {(no || more) && (
            <div className="relative flex items-center gap-3.5 mb-3.5">
              {no && <b className="text-[11px] font-black tracking-[0.3em] text-[#e91e3f]">{no}</b>}
              <i className="h-px flex-1 bg-gradient-to-r from-[#131313]/20 to-transparent" />
              {more && <Link href={more.href} className="text-[12px] font-bold text-[#8a8a8a] hover:text-[#131313] transition-colors shrink-0">{more.label}</Link>}
            </div>
          )}
          <div className="relative flex items-end justify-between gap-4">
            <h3 className="text-[26px] md:text-[34px] font-black tracking-tight leading-tight break-keep">{title}</h3>
            {right}
          </div>
          {desc && <p className="relative mt-2 text-[14px] text-[#5a5a5a] break-keep">{desc}</p>}
        </Reveal>
        {children}
      </div>
    </section>
  );
}

const rowCls = "flex items-center gap-4 md:gap-[18px] py-[18px] border-b border-[#ededed] last:border-b-0 group";

export default function Home() {
  const [stats, setStats] = useState<{ memberCount: number; onlineCount: number; history: any[] } | null>(null);
  const [schedule, setSchedule] = useState<any[]>([]);
  const [scheduleLoaded, setScheduleLoaded] = useState(false);
  const [notices, setNotices] = useState<any[]>([]);

  useEffect(() => {
    fetch("/api/stats")
      .then((res) => res.json())
      .then((data) => { if (data.success) setStats({ memberCount: data.memberCount, onlineCount: data.onlineCount, history: data.history || [] }); })
      .catch(() => {});

    Promise.all([
      fetch("/api/posts?category=이벤트", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: [] })),
      fetch("/api/posts?category=대회", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: [] })),
      fetch("/api/auction", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: [] })),
      fetch("/api/posts?category=공지사항", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: [] })),
    ]).then(([ev, tn, au, no]) => {
      const tnAll = Array.isArray(tn?.data) ? tn.data : [];
      const tnOpen = tnAll.filter((p: any) => statusOf(p) !== "종료됨");

      const liveAuctions = (Array.isArray(au?.data) ? au.data : [])
        .filter((a: any) => a.status === "진행중" && !a.isTest && !a.isPrivate)
        .slice(0, 2)
        .map((a: any) => ({ chip: "경매", live: true, title: a.title, sub: "포인트 경매 · 진행 중", path: `/auction/${a._id}`, when: "" }));
      const tournaments = tnOpen.slice(0, 2).map((p: any) => {
        const live = statusOf(p) === "진행중";
        return { chip: "대회", live, title: p.title, sub: `${p.tournamentGame || "e스포츠"} · ${live ? "진행 중" : "접수 중"}`, path: `/tournament/${p._id}`, when: p.tournamentDate || p.tournamentPeriod || "" };
      });
      const events = (Array.isArray(ev?.data) ? ev.data : []).filter(isEventOngoing).slice(0, 2)
        .map((p: any) => ({ chip: "이벤트", live: false, title: p.title, sub: p.eventPeriod ? "" : "상시", path: `/event/${p._id}`, when: p.eventPeriod || "상시" }));
      const rows = [...liveAuctions, ...tournaments, ...events];
      setSchedule(rows.slice(0, 4));
      setScheduleLoaded(true);

      const noticeList = (Array.isArray(no?.data) ? no.data : [])
        .slice()
        .sort((a: any, b: any) => {
          if (a.isPinned && !b.isPinned) return -1;
          if (!a.isPinned && b.isPinned) return 1;
          // 예약 공지는 공개 시각 기준 (공지 목록과 같은 기준)
          return new Date(b.publishAt || b.createdAt).getTime() - new Date(a.publishAt || a.createdAt).getTime();
        })
        .slice(0, 5);
      setNotices(noticeList);
    });
  }, []);

  return (
    <main className="flex-1 w-full flex flex-col text-[#131313]">
      {/* ── 마스트헤드 — 상자 없이 흰 종이 위 큰 활자와 로고 ── */}
      <section className="relative w-full overflow-hidden">
        <div aria-hidden className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: "linear-gradient(rgba(19,19,19,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(19,19,19,.035) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
            WebkitMaskImage: "radial-gradient(ellipse 60% 70% at 25% 40%, #000 10%, transparent 100%)",
            maskImage: "radial-gradient(ellipse 60% 70% at 25% 40%, #000 10%, transparent 100%)",
          }} />
        <div className="relative max-w-7xl mx-auto px-6 md:px-10 pt-12 md:pt-20 pb-10 md:pb-14 flex flex-col md:flex-row md:items-center gap-8 md:gap-10">
          {/* 첫 화면은 등장 애니메이션 없이 바로 보인다 — 관찰자가 안 붙는 환경에서 빈 화면이 되지 않게 */}
          <div className="flex-1 min-w-0">
            <h1 className="text-[52px] sm:text-[64px] md:text-[76px] font-black tracking-[-0.035em] leading-[0.98] whitespace-nowrap">고급 이글루</h1>
            <p className="mt-4 md:mt-5 text-[18px] md:text-[22px] font-black tracking-[-0.01em] break-keep">활동이 곧 <span className="text-[#e91e3f]">자산</span>이 되는 곳.</p>
            <div className="mt-7 md:mt-8 flex flex-wrap gap-2.5">
              <a href={DISCORD} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center h-11 md:h-[46px] px-6 rounded-full bg-[#e91e3f] hover:bg-[#d01634] text-white text-[13.5px] font-extrabold shadow-[0_10px_30px_rgba(233,30,63,0.28)] transition-colors">
                서버 바로가기
              </a>
              <Link href="/faq"
                className="inline-flex items-center h-11 md:h-[46px] px-6 rounded-full border border-[#131313] text-[#131313] hover:bg-[#131313] hover:text-white text-[13.5px] font-extrabold transition-colors">
                이용 가이드
              </Link>
            </div>
          </div>
          <div className="order-first md:order-last shrink-0 self-center md:self-auto">
            <div className="relative w-[200px] h-[200px] md:w-[300px] md:h-[300px]">
              <div aria-hidden className="absolute inset-[10%] rounded-full blur-[20px]" style={{ background: "radial-gradient(circle, rgba(233,30,63,.22), rgba(233,30,63,0) 70%)" }} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="고급 이글루" className="relative w-full h-full object-contain drop-shadow-[0_24px_40px_rgba(0,0,0,0.28)]" />
            </div>
          </div>
        </div>

      </section>

      {/* ── 바로가기 — 레벨과 스토어. 이름과 화살표만. ── */}
      <section className="w-full border-b border-[#ededed]">
        {/* 마스트헤드와 본문을 끊는 먹선 — 예전 숫자 줄(티커)은 "지금 이글루"와 겹쳐서 뺐다 */}
        <div className="max-w-7xl mx-auto px-6 md:px-10 grid md:grid-cols-2 md:divide-x divide-[#ededed] border-t border-[#131313]">
          <Link href="/level" className="group flex items-center justify-between gap-4 py-5 md:py-6 md:pr-10">
            <span className="text-[18px] md:text-[20px] font-black tracking-tight group-hover:text-[#e91e3f] transition-colors">SYSTEM <span className="text-[#e91e3f]">:</span> LEVEL</span>
            <span className="shrink-0 text-[#a3a3a3] font-black group-hover:text-[#131313] transition-colors">›</span>
          </Link>
          <Link href="/arctic" className="group flex items-center justify-between gap-4 py-5 md:py-6 md:pl-10 border-t md:border-t-0 border-[#ededed]">
            <span className="text-[18px] md:text-[20px] font-black tracking-[0.04em] group-hover:text-[#e91e3f] transition-colors">ARCT<span className="text-[#e91e3f]">I</span>C</span>
            <span className="shrink-0 text-[#a3a3a3] font-black group-hover:text-[#131313] transition-colors">›</span>
          </Link>
        </div>
      </section>

      {/* ── 소식 — 왼쪽 공지사항(전체 보기는 이 칸에만), 오른쪽 지금 진행 중 ── */}
      <section className="w-full border-b border-[#ededed]">
        <div className="max-w-7xl mx-auto px-6 md:px-10 py-9 md:py-11">
        {/* 📌 2026-12-05 두 칸은 1024 부터 — 태블릿 · 펼친 폴더블(폭 760 안팎)은 두 칸이면 제목이 반도 안 보여 위아래로 쌓는다 */}
        <style>{`.homeNewsGrid{display:grid;grid-template-columns:1fr;gap:36px}@media (min-width:1024px){.homeNewsGrid{grid-template-columns:1.55fr 1fr;gap:56px}}`}</style>
        <h3 className="text-[24px] md:text-[28px] font-black tracking-tight mb-4">소식</h3>
        <div className="relative homeNewsGrid">
          {/* 공지사항 — "전체 보기"는 공지 목록에만 해당하므로 섹션 머리가 아니라 이 칸 머리에 둔다 */}
          <div className="min-w-0">
            <div className="flex items-baseline justify-between gap-4 mb-1.5">
              <b className="text-[12px] font-black text-[#8a8a8a] tracking-[0.1em]">공지사항</b>
              <Link href="/notice" className="shrink-0 text-[12px] font-bold text-[#8a8a8a] hover:text-[#131313] transition-colors">전체 보기 ›</Link>
            </div>
            <Reveal>
              <div>
                {!scheduleLoaded ? (
                  <div className="py-10 text-center text-sm text-[#a3a3a3]">불러오는 중...</div>
                ) : notices.length === 0 ? (
                  <div className="py-[18px] text-[13px] text-[#a3a3a3]">등록된 공지가 없습니다.</div>
                ) : notices.map((n) => {
                  const t = tagOf(n);
                  return (
                    <Link key={n._id} href={`/notice/${n._id}`} className="group block py-[13px] border-b border-[#ededed] last:border-b-0">
                      <span className="flex items-center gap-2.5">
                        <b className={`w-[46px] shrink-0 text-[11px] font-black whitespace-nowrap ${t.cls}`}>{t.label}</b>
                        {!!n.isPinned && <PinIcon />}
                        <span className="flex-1 min-w-0 text-[15px] font-extrabold leading-snug break-keep [overflow-wrap:anywhere] group-hover:text-[#e91e3f] transition-colors">{n.title}</span>
                        {isNew(n.publishAt || n.createdAt) && (
                          <i className="shrink-0 w-[15px] h-[15px] rounded-full bg-[#e91e3f] text-white text-[9px] font-black not-italic leading-none flex items-center justify-center">N</i>
                        )}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </Reveal>
          </div>
          {/* 지금 진행 중 */}
          <div className="min-w-0">
            <b className="block text-[12px] font-black text-[#8a8a8a] tracking-[0.1em] mb-1.5">지금 진행 중</b>
            <Reveal delay={80}>
              <div>
                {!scheduleLoaded ? (
                  <div className="py-10 text-center text-sm text-[#a3a3a3]">불러오는 중...</div>
                ) : schedule.length === 0 ? (
                  <div className="py-[18px] text-[13px] text-[#a3a3a3]">진행 중인 일정이 없습니다.</div>
                ) : schedule.slice(0, 4).map((it, i) => (
                  <Link key={`${it.path}-${i}`} href={it.path} className={rowCls}>
                    <span className={`w-[52px] shrink-0 text-[11px] font-black ${it.live ? "text-[#e91e3f]" : "text-[#131313]"}`}>
                      {it.live && <i className="inline-block w-1.5 h-1.5 rounded-full bg-[#e91e3f] mr-1.5 align-[1px]" />}{it.chip}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-extrabold leading-snug break-keep [overflow-wrap:anywhere] group-hover:text-[#e91e3f] transition-colors">{it.title}</span>
                      {it.sub && <span className="block mt-1 text-[12px] text-[#8a8a8a] break-keep [overflow-wrap:anywhere]">{it.sub}</span>}
                    </span>
                    {it.when && <span className="hidden sm:block shrink-0 whitespace-nowrap text-[12px] text-[#8a8a8a] tabular-nums">{it.when}</span>}
                    <span className="shrink-0 text-[#a3a3a3] font-black">›</span>
                  </Link>
                ))}
              </div>
            </Reveal>
          </div>
        </div>
        </div>
      </section>

      {/* ── 지금 이글루 — 박스 없이 큰 숫자 한 줄, 그 아래로 넓게 24시간 곡선 ── */}
      <Sec
        title="지금 이글루"
        right={<span className="shrink-0 inline-flex items-center gap-1.5 pb-1.5 text-[12px] font-bold text-[#5a5a5a]"><i className="w-[7px] h-[7px] rounded-full bg-emerald-500 animate-pulse" />실시간</span>}
      >
        <Reveal delay={100}>
          <div className="relative mt-9 md:mt-10">
            <div className="grid grid-cols-3 gap-4 md:gap-8">
              <div className="border-t border-[#131313] pt-3.5">
                <b className="block text-[32px] sm:text-[44px] md:text-[60px] font-black tracking-[-0.04em] leading-none tabular-nums">{stats ? <CountUp end={stats.memberCount} /> : "—"}</b>
                <small className="block mt-2 text-[12px] font-bold text-[#5a5a5a]">전체 멤버</small>
              </div>
              <div className="border-t border-[#131313] pt-3.5">
                <b className="block text-[32px] sm:text-[44px] md:text-[60px] font-black tracking-[-0.04em] leading-none tabular-nums">{stats ? <CountUp end={stats.onlineCount} /> : "—"}</b>
                <small className="block mt-2 text-[12px] font-bold text-[#5a5a5a]"><i className="inline-block w-[7px] h-[7px] rounded-full bg-emerald-500 mr-1.5" />현재 온라인</small>
              </div>
              <div className="border-t border-[#131313] pt-3.5">
                <b className="block text-[32px] sm:text-[44px] md:text-[60px] font-black tracking-[-0.04em] leading-none tabular-nums">2023</b>
                <small className="block mt-2 text-[12px] font-bold text-[#5a5a5a]">개설</small>
              </div>
            </div>
            <div className="mt-10 md:mt-12 border-t border-[#131313] pt-3.5">
              {/* 📌 자리 표시도 곡선 위 머리 줄(글자 한 줄 + mb-2)까지 같은 높이로 — 수치가 도착할 때 아래 '더 즐기기'가 밀려 내려가지 않게 */}
              {stats && stats.history && stats.history.length >= 2 ? <ActivityChart history={stats.history} /> : (
                <div aria-hidden>
                  <div className="mb-2 text-[11px]">{" "}</div>
                  <div className="h-28 md:h-32" />
                </div>
              )}
            </div>
          </div>
        </Reveal>
      </Sec>

    </main>
  );
}
