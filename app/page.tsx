"use client";
import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Reveal, CountUp } from "./components/Lux";
import { openLogin } from "./components/LoginPrompt";
import { statusOf } from "@/lib/tournamentPhase";
import { promosNow } from "@/lib/promos";
import { currentSeason, seasonEndMs } from "@/lib/season";
import { playTone } from "@/lib/sfx";
import TierEmblem from "./components/TierEmblem";
import { VOICE_TIERS, getTierIndex } from "@/lib/voiceTiers";
import { HOME_NEW } from "@/lib/wip";
import HomeFirst, { type HomeSlide } from "./components/HomeFirst";

// 📌 홈 — 화이트 & 블랙 편집형 골격 (승인된 2안 목업).
//    마스트헤드(상자 없음) → 헤어라인 티커 → 소식(공지사항 · 지금 진행 중, 번호 없음)
//    → 지금 이글루로 끝난다(맨 아래 "참여" 띠는 뺐다 — 마스트헤드의 서버 바로가기와 중복). 번호는 붙이지 않는다. 섹션 제목 아래 설명 줄은 두지 않는다.
//    📌 2026-12-05 잉크 배너 넉 장 「더 즐기기」는 뺐다(운영자 "메인 화면의 더 즐기기 없애 걍") — 다시 넣지 말 것
//    📌 2026-12-14 다듬기(운영자 「다 넣어」 — 전후 시안 .claude/mockups/home-renewal/polish-sheet.png, 구조는 그대로)
//       1 첫 화면 단추는 상태별 같은 자리: 비로그인 「디스코드로 로그인」(공용 로그인 창) / 로그인 뒤 「SYSTEM : LEVEL 들어가기」
//         (예전 「서버 바로가기」 디스코드 초대 — 운영자 "디스코드 입장 눌러서 들어갈 사람이 얼마나 되겠어". 서버 입장 안내는 /verify 가 한다)
//       2 빨간 그림자 · 로고 뒤 흐린 빛 · 로고 그림자 없음(평평하게) 3 바로가기 옆 정보 한 줄 4 공지 날짜 5 폰 로고 112 6 전체 멤버 = 봇 뺀 수 · 피크 ≥ 지금
//    📌 2026-12-14 아래쪽 정돈 + 랭킹(운영자 「A안으로」 — 시안 .claude/mockups/home-renewal/tidy-sheet.png)
//       바로가기 → 랭킹(현재 XP TOP 10, 폰 5 — 순위 · 엠블럼 · 이름 · Lv 한 줄, 내 순위는 바로가기 줄에 있어 안 넣음) → 소식 → 지금 이글루.
//       세 구역 제목 크기 · 위아래 여백 같게. 소식 = 두 칸 머리 같은 줄 · 줄 높이 같게 · 태그 회색 · 진행 중 한 줄(짧은 기간 + 접수 중) · 압정은 제목 뒤.
//       지금 이글루 = 숫자 | 곡선 한 줄 띠(1024 부터, 아래는 위아래), 숫자마다 긋던 검은 선 → 회색 한 줄, 곡선 아래 번지는 면 → 평평한 연한 면
//    📌 2026-12-26 첫 화면(마스트헤드 · 바로가기 · 배너 띠)을 components/HomeFirst 로 바꿈 — lib/wip HOME_NEW 가 꺼진 본 사이트는 아래 예전 것 그대로
//    소식이 맨 위라 조금만 내려도 공지가 바로 보인다. 커튼(sticky) 구조는 없앴다.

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
const ActivityChart = ({ history, peak }: { history: { ts: string; online: number }[]; peak?: number }) => {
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
      <div className="flex items-center justify-between mb-2.5 text-[12px] text-[#8a8a8a] tabular-nums">
        <span className="font-extrabold text-[#5a5a5a]">최근 24시간 온라인</span>
        <span>피크 {Math.max(max, peak || 0).toLocaleString()}명</span>
      </div>
      {/* 폭을 늘려 쓰므로(preserveAspectRatio none) 선 굵기는 non-scaling-stroke, 끝점은 SVG 밖 HTML 점으로 — 늘어나 타원이 되지 않게 */}
      <div className="relative">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[96px] lg:h-[92px] overflow-visible" preserveAspectRatio="none">
        <polygon points={`0,${h} ${line} ${w},${h}`} fill="rgba(233,30,63,0.07)" />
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
  : n?.noticeTag === "업데이트" ? { label: "업데이트", cls: "text-[#5a5a5a]" }
  : { label: "일반", cls: "text-[#8a8a8a]" };
// 한국 시각 「12.05」
const mdOf = (v: string) => {
  const t = new Date(v).getTime();
  if (isNaN(t)) return "";
  const k = new Date(t + 9 * 3600e3);
  return `${String(k.getUTCMonth() + 1).padStart(2, "0")}.${String(k.getUTCDate()).padStart(2, "0")}`;
};
// 진행 중 기간 — 「2026.12.07 ~ 2026.12.17」 → 「12.07 ~ 12.17」, 하루짜리는 날짜 하나, 끝이 상시면 「상시」
const shortWhen = (w: string) => {
  const [a = "", b = ""] = String(w || "").split("~").map((x) => x.trim());
  const md = (x: string) => (/^\d{4}\.\d{2}\.\d{2}$/.test(x) ? x.slice(5) : x);
  if (a === "상시" || b === "상시") return "상시";
  if (!b || a === b) return md(a);
  return `${md(a)} ~ ${md(b)}`;
};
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

// 구역 머리 — 랭킹 · 소식 · 지금 이글루 같은 크기(24 / 28) · 같은 아래 여백
const SecHead = ({ title, right }: { title: string; right?: React.ReactNode }) => (
  <div className="flex items-end justify-between gap-4 mb-4 md:mb-[22px]">
    <h3 className="text-[24px] md:text-[28px] font-black tracking-tight leading-tight">{title}</h3>
    {right}
  </div>
);
const secIn = "max-w-7xl mx-auto px-6 md:px-10 py-9 md:py-12";
const moreCls = "shrink-0 text-[12px] font-bold text-[#8a8a8a] hover:text-[#131313] transition-colors";
// 목록 한 줄 — 위 회색 선 · 같은 높이
const lineCls = "group flex items-center gap-3.5 min-h-[52px] py-3 border-t border-[#ededed]";

// 📌 2026-12-20 이벤트 배너 띠(운영자 「B 낮은 띠로」 — 시안 .claude/mockups/home-banner/home-banner-sheet.png)
//    바로가기 아래 · 랭킹 위. 진행 중 이벤트 글(isEventOngoing) 중 배너가 있는 것, 최신 글부터. 누르면 그 글
//    PC 는 낮게(3.4:1, 배너 가운데 조금 위를 남겨 자름) · 폰은 16:7 그대로. 여럿이면 6초마다 넘김(올려 두면 멈춤) · 아래 점 · 폰은 밀어 넘김
//    📌 2026-12-25 상품 홍보(lib/promos)도 맨 앞에 — 누르면 그 상점 탭
type HomeBanner = { id: string; title: string; src: string; href: string };
const HomeBanners = ({ list }: { list: HomeBanner[] }) => {
  const [at, setAt] = useState(0);
  const [hold, setHold] = useState(false);
  const touchX = useRef<number | null>(null);
  const n = list.length;
  const go = (k: number) => setAt(((k % n) + n) % n);
  useEffect(() => {
    if (n < 2 || hold) return;
    const t = setTimeout(() => setAt((v) => (v + 1) % n), 6000);
    return () => clearTimeout(t);
  }, [at, n, hold]);
  if (!n) return null;
  return (
    <section className="w-full border-b border-[#ededed]">
      <div className={secIn}>
        <style>{`.homeBanner{aspect-ratio:16/7}@media (min-width:768px){.homeBanner{aspect-ratio:3.4/1}}`}</style>
        <div
          className="homeBanner relative overflow-hidden rounded-[14px] border border-[#ededed] bg-[#f4f4f4]"
          onMouseEnter={() => setHold(true)}
          onMouseLeave={() => setHold(false)}
          onTouchStart={(e) => { touchX.current = e.touches[0].clientX; setHold(true); }}
          onTouchEnd={(e) => {
            const x0 = touchX.current;
            touchX.current = null;
            setHold(false);
            if (x0 == null || n < 2) return;
            const dx = e.changedTouches[0].clientX - x0;
            if (Math.abs(dx) > 40) go(at + (dx < 0 ? 1 : -1));
          }}
        >
          <div className="flex h-full transition-transform duration-500 ease-[cubic-bezier(.22,.61,.36,1)] motion-reduce:transition-none" style={{ transform: `translateX(-${at * 100}%)` }}>
            {list.map((b, k) => (
              <Link key={b.id} href={b.href} aria-label={b.title} tabIndex={k === at ? 0 : -1} aria-hidden={k !== at} className="block w-full h-full shrink-0">
                <img src={b.src} alt={b.title} draggable={false} className="w-full h-full object-cover" style={{ objectPosition: "center 42%" }} />
              </Link>
            ))}
          </div>
        </div>
        {n > 1 && (
          <div className="flex justify-center gap-1.5 mt-3.5">
            {list.map((b, k) => (
              <button key={b.id} type="button" aria-label={`${k + 1}번째 배너`} aria-current={k === at} onClick={() => go(k)} className="py-2 -my-2">
                <i className={`block h-1 rounded-sm transition-all duration-300 ${k === at ? "w-[18px] bg-[#131313]" : "w-1.5 bg-[#d4d4d4] hover:bg-[#a3a3a3]"}`} />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default function Home() {
  const { status } = useSession();
  const signedIn = status === "authenticated";
  const [info, setInfo] = useState<{ arcticNew: number | null; me: { level: number; rank: number } | null; top: { rank: number; name: string; level: number }[] } | null>(null);
  const [stats, setStats] = useState<{ memberCount: number; onlineCount: number; peak: number; history: any[] } | null>(null);
  const season = currentSeason();
  const dLeft = Math.max(0, Math.ceil((seasonEndMs(season) - Date.now()) / 86400000) - 1);
  const [schedule, setSchedule] = useState<any[]>([]);
  const [scheduleLoaded, setScheduleLoaded] = useState(false);
  const [notices, setNotices] = useState<any[]>([]);
  const [banners, setBanners] = useState<HomeBanner[]>([]);
  // 새 첫 화면(HomeFirst) — 이벤트 배너 · 진행 중 이벤트 수 · 대회 상태
  const [evSlides, setEvSlides] = useState<HomeSlide[]>([]);
  const [evCount, setEvCount] = useState(0);
  const [cup, setCup] = useState("");

  useEffect(() => {
    fetch("/api/stats")
      .then((res) => res.json())
      .then((data) => { if (data.success) setStats({ memberCount: data.humans ?? data.memberCount, onlineCount: data.onlineCount, peak: data.peak ?? data.onlineCount, history: data.history || [] }); })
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
        .map((a: any) => ({ chip: "경매", live: true, title: a.title, status: "진행 중", path: `/auction/${a._id}`, when: "" }));
      const tournaments = tnOpen.slice(0, 2).map((p: any) => {
        const live = statusOf(p) === "진행중";
        return { chip: "대회", live, title: p.title, status: live ? "진행 중" : "접수 중", path: `/tournament/${p._id}`, when: p.tournamentDate || p.tournamentPeriod || "" };
      });
      const evOn = (Array.isArray(ev?.data) ? ev.data : []).filter(isEventOngoing);
      setEvCount(evOn.length);
      setEvSlides(evOn.filter((p: any) => p.bannerUrl).map((p: any) => ({ key: String(p._id), title: p.title || "", src: p.bannerUrl, href: `/event/${p._id}` })));
      setCup(tnOpen.some((p: any) => statusOf(p) === "진행중") ? "진행 중" : tnOpen.length ? "접수 중" : "");
      setBanners([
        ...promosNow().map((p) => ({ id: p.key, title: p.title, src: p.src, href: p.href })),
        ...(Array.isArray(ev?.data) ? ev.data : []).filter((p: any) => isEventOngoing(p) && p.bannerUrl)
          .map((p: any) => ({ id: String(p._id), title: p.title || "", src: p.bannerUrl, href: `/event/${p._id}` })),
      ].slice(0, 5));
      const events = (Array.isArray(ev?.data) ? ev.data : []).filter(isEventOngoing).slice(0, 2)
        .map((p: any) => ({ chip: "이벤트", live: false, title: p.title, status: "", path: `/event/${p._id}`, when: p.eventPeriod || "상시" }));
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

  // 바로가기 옆 정보 — ARCTIC 새 상품 수(모두 같음) · 내 Lv · 순위(로그인 뒤). 로그인 확인이 끝난 뒤, 상태가 바뀌면 다시
  useEffect(() => {
    if (status === "loading") return;
    let alive = true;
    fetch("/api/home", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (alive && d?.success) setInfo({ arcticNew: d.arcticNew ?? null, me: d.me || null, top: Array.isArray(d.top) ? d.top : [] }); else throw 0; })
      .catch(() => { if (alive) setInfo((p) => p ?? { arcticNew: null, me: null, top: [] }); }); // 못 읽으면 랭킹 구역을 접는다(뼈대가 남지 않게)
    return () => { alive = false; };
  }, [status]);

  return (
    <main className="flex-1 w-full flex flex-col text-[#131313]">
      {HOME_NEW ? (
        <HomeFirst status={status} info={info} events={evSlides} eventCount={evCount} cup={cup} />
      ) : (<>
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
              {/* 로그인 확인 전에는 같은 높이 빈 자리 — 단추 글자가 바뀌며 튀지 않게 */}
              {status === "loading" ? (
                <span aria-hidden className="inline-flex h-11 md:h-[46px] w-[148px] rounded-full bg-[#f2f2f2]" />
              ) : signedIn ? (
                <Link href="/level" onClick={() => playTone(880, 0.08, "triangle", 0.03)}
                  className="inline-flex items-center h-11 md:h-[46px] px-6 rounded-full bg-[#e91e3f] hover:bg-[#d01634] text-white text-[13.5px] font-extrabold whitespace-nowrap transition-colors">
                  SYSTEM : LEVEL 들어가기
                </Link>
              ) : (
                <button type="button" onClick={() => { playTone(880, 0.08, "triangle", 0.03); openLogin(); }}
                  className="inline-flex items-center h-11 md:h-[46px] px-6 rounded-full bg-[#e91e3f] hover:bg-[#d01634] text-white text-[13.5px] font-extrabold whitespace-nowrap transition-colors">
                  디스코드로 로그인
                </button>
              )}
              <Link href="/faq"
                className="inline-flex items-center h-11 md:h-[46px] px-6 rounded-full border border-[#131313] text-[#131313] hover:bg-[#131313] hover:text-white text-[13.5px] font-extrabold whitespace-nowrap transition-colors">
                이용 가이드
              </Link>
            </div>
          </div>
          <div className="order-first md:order-last shrink-0 self-center md:self-auto">
            <div className="relative w-[112px] h-[112px] md:w-[300px] md:h-[300px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="고급 이글루" className="relative w-full h-full object-contain" />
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
            <span className="ml-auto shrink-0 text-[13px] font-extrabold text-[#5a5a5a] tabular-nums whitespace-nowrap">
              {signedIn
                ? info?.me && <>Lv {info.me.level}<span className="ml-2.5 text-[#131313]">#{info.me.rank}</span></>
                : status !== "loading" && <>시즌 {season.number}<span className="ml-2.5 text-[#e91e3f]">{dLeft > 0 ? `D-${dLeft}` : "D-DAY"}</span></>}
            </span>
            <span className="shrink-0 text-[#a3a3a3] font-black group-hover:text-[#131313] transition-colors">›</span>
          </Link>
          <Link href="/arctic" className="group flex items-center justify-between gap-4 py-5 md:py-6 md:pl-10 border-t md:border-t-0 border-[#ededed]">
            <span className="text-[18px] md:text-[20px] font-black tracking-[0.04em] group-hover:text-[#e91e3f] transition-colors">ARCT<span className="text-[#e91e3f]">I</span>C</span>
            <span className="ml-auto shrink-0 text-[13px] font-extrabold tabular-nums whitespace-nowrap">
              {!!info?.arcticNew && <><span className="text-[#e91e3f]">NEW</span><span className="ml-1.5 text-[#131313]">{info.arcticNew}</span></>}
            </span>
            <span className="shrink-0 text-[#a3a3a3] font-black group-hover:text-[#131313] transition-colors">›</span>
          </Link>
        </div>
      </section>

      {/* ── 이벤트 배너 띠 — 진행 중 이벤트 배너가 없으면 구역째 없음 ── */}
      <HomeBanners list={banners} />
      </>)}

      {/* ── 랭킹 — 현재 XP TOP 10(PC 두 칸 1~5 | 6~10, 폰은 5). 줄을 누르면 LEVEL. 읽는 동안은 같은 높이 뼈대, LEVEL 비공개 · 못 읽음이면 구역째 접는다 ── */}
      {(!info || info.top.length > 0) && (
        <section className={`w-full border-b border-[#ededed] ${HOME_NEW ? "hf-wideoff" : ""}`}>
          <div className={secIn}>
            <SecHead title="랭킹" right={<Link href="/level" className={`${moreCls} pb-1`}>전체 보기 ›</Link>} />
            <style>{`.homeRankGrid{display:grid;grid-template-columns:1fr;column-gap:56px}@media (min-width:768px){.homeRankGrid{grid-template-columns:1fr 1fr}}`}</style>
            <Reveal>
              <div className="homeRankGrid">
                {[0, 5].map((from) => (
                  <div key={from} className={from ? "hidden md:block" : ""}>
                    {!info
                      ? Array.from({ length: 5 }, (_, i) => (
                          <div key={i} aria-hidden className="flex items-center gap-3 min-h-[52px] py-3 border-t border-[#ededed]">
                            <span className="w-[22px] h-3.5 bg-[#f2f2f2]" />
                            <span className="w-6 h-6 bg-[#f2f2f2]" />
                            <span className="w-24 h-3.5 bg-[#f2f2f2]" />
                          </div>
                        ))
                      : info.top.slice(from, from + 5).map((r) => (
                          <Link key={r.rank} href="/level" className="group flex items-center gap-3 min-h-[52px] py-3 border-t border-[#ededed]">
                            <b className={`w-[22px] shrink-0 text-[15px] font-black tabular-nums ${r.rank <= 3 ? "text-[#131313]" : "text-[#8a8a8a]"}`}>{r.rank}</b>
                            <TierEmblem tier={VOICE_TIERS[getTierIndex(r.level)]} size={24} onDark={false} />
                            <span className="flex-1 min-w-0 text-[15px] font-extrabold break-keep [overflow-wrap:anywhere] group-hover:text-[#e91e3f] transition-colors">{r.name}</span>
                            <span className="shrink-0 text-[13px] font-extrabold text-[#5a5a5a] tabular-nums whitespace-nowrap">Lv {r.level}</span>
                          </Link>
                        ))}
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </section>
      )}

      {/* ── 소식 — 왼쪽 공지사항(전체 보기는 이 칸에만), 오른쪽 지금 진행 중. 두 칸 머리 같은 줄 · 줄 높이 같게 ── */}
      <section className="w-full border-b border-[#ededed]">
        <div className={secIn}>
        {/* 📌 2026-12-05 두 칸은 1024 부터 — 태블릿 · 펼친 폴더블(폭 760 안팎)은 두 칸이면 제목이 반도 안 보여 위아래로 쌓는다 */}
        <style>{`.homeNewsGrid{display:grid;grid-template-columns:1fr;gap:36px}@media (min-width:1024px){.homeNewsGrid{grid-template-columns:1.55fr 1fr;gap:56px}}`}</style>
        <SecHead title="소식" />
        <div className="relative homeNewsGrid">
          {/* 공지사항 — "전체 보기"는 공지 목록에만 해당하므로 섹션 머리가 아니라 이 칸 머리에 둔다 */}
          <div className="min-w-0">
            <div className="flex items-baseline justify-between gap-4 pb-2.5">
              <b className="text-[14px] font-black">공지사항</b>
              <Link href="/notice" className={moreCls}>전체 보기 ›</Link>
            </div>
            <Reveal>
              <div>
                {!scheduleLoaded ? (
                  <div className="py-10 text-center text-sm text-[#a3a3a3] border-t border-[#ededed]">불러오는 중...</div>
                ) : notices.length === 0 ? (
                  <div className="py-[18px] text-[13px] text-[#a3a3a3] border-t border-[#ededed]">등록된 공지가 없습니다.</div>
                ) : notices.map((n) => {
                  const t = tagOf(n);
                  return (
                    <Link key={n._id} href={`/notice/${n._id}`} className={lineCls}>
                      <b className={`w-[50px] shrink-0 text-[12px] font-bold whitespace-nowrap ${t.cls}`}>{t.label}</b>
                      {/* 압정은 제목 뒤 — 제목 시작 자리가 줄마다 같게 */}
                      <span className="flex-1 min-w-0 text-[15px] font-extrabold leading-snug break-keep [overflow-wrap:anywhere] group-hover:text-[#e91e3f] transition-colors">
                        {n.title}
                        {!!n.isPinned && <span className="inline-block ml-1.5 align-[-1px]"><PinIcon /></span>}
                      </span>
                      {isNew(n.publishAt || n.createdAt) && (
                        <i className="shrink-0 w-[15px] h-[15px] rounded-full bg-[#e91e3f] text-white text-[9px] font-black not-italic leading-none flex items-center justify-center">N</i>
                      )}
                      <span className="shrink-0 text-[12px] text-[#8a8a8a] tabular-nums">{mdOf(n.publishAt || n.createdAt)}</span>
                    </Link>
                  );
                })}
              </div>
            </Reveal>
          </div>
          {/* 진행 중(2026-12-15 운영자 「지금 진행 중 > 진행 중」) — PC 는 한 줄(제목 · 상태 · 기간), 폰은 제목 아래 기간 · 상태 */}
          <div className="min-w-0">
            <b className="block text-[14px] font-black pb-2.5">진행 중</b>
            <Reveal delay={80}>
              <div>
                {!scheduleLoaded ? (
                  <div className="py-10 text-center text-sm text-[#a3a3a3] border-t border-[#ededed]">불러오는 중...</div>
                ) : schedule.length === 0 ? (
                  <div className="py-[18px] text-[13px] text-[#a3a3a3] border-t border-[#ededed]">진행 중인 일정이 없습니다.</div>
                ) : schedule.slice(0, 4).map((it, i) => {
                  const when = shortWhen(it.when);
                  return (
                    <Link key={`${it.path}-${i}`} href={it.path} className={lineCls}>
                      <span className={`w-[50px] shrink-0 text-[12px] font-bold whitespace-nowrap ${it.live ? "text-[#e91e3f]" : "text-[#8a8a8a]"}`}>
                        {it.live && <i className="inline-block w-1.5 h-1.5 rounded-full bg-[#e91e3f] mr-1.5 align-[1px]" />}{it.chip}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[15px] font-extrabold leading-snug break-keep [overflow-wrap:anywhere] group-hover:text-[#e91e3f] transition-colors">{it.title}</span>
                        {(when || it.status) && (
                          <span className="sm:hidden block mt-[3px] text-[12px] text-[#8a8a8a] tabular-nums">
                            {when}{it.status && <b className={`font-extrabold text-[#e91e3f] ${when ? "ml-2" : ""}`}>{it.status}</b>}
                          </span>
                        )}
                      </span>
                      {it.status && <span className="hidden sm:block shrink-0 text-[12px] font-extrabold text-[#e91e3f] whitespace-nowrap">{it.status}</span>}
                      {when && <span className="hidden sm:block shrink-0 whitespace-nowrap text-[12px] text-[#8a8a8a] tabular-nums">{when}</span>}
                      <span className="shrink-0 text-[#a3a3a3] font-black">›</span>
                    </Link>
                  );
                })}
              </div>
            </Reveal>
          </div>
        </div>
        </div>
      </section>

      {/* ── 지금 이글루 — 숫자 셋 | 24시간 곡선 한 줄 띠(1024 부터, 아래는 위아래). 선은 회색 한 줄 ── */}
      <section className="w-full">
        <div className={secIn}>
          <Reveal>
            <SecHead
              title="지금 이글루"
              right={<span className="shrink-0 inline-flex items-center gap-1.5 pb-1 text-[12px] font-bold text-[#5a5a5a]"><i className="w-[7px] h-[7px] rounded-full bg-emerald-500 animate-pulse" />실시간</span>}
            />
          </Reveal>
          <style>{`.homeNowGrid{display:grid;grid-template-columns:1fr;column-gap:56px;row-gap:36px}@media (min-width:1024px){.homeNowGrid{grid-template-columns:1fr 1fr}}`}</style>
          <Reveal delay={100}>
            <div className="homeNowGrid">
              <div className="grid grid-cols-3 gap-4 md:gap-6 border-t border-[#ededed] pt-[18px]">
                <div>
                  <b className="block text-[32px] sm:text-[44px] lg:text-[52px] font-black tracking-[-0.04em] leading-none tabular-nums">{stats ? <CountUp end={stats.memberCount} /> : "—"}</b>
                  <small className="block mt-[9px] text-[12px] font-bold text-[#5a5a5a]">전체 멤버</small>
                </div>
                <div>
                  <b className="block text-[32px] sm:text-[44px] lg:text-[52px] font-black tracking-[-0.04em] leading-none tabular-nums">{stats ? <CountUp end={stats.onlineCount} /> : "—"}</b>
                  <small className="block mt-[9px] text-[12px] font-bold text-[#5a5a5a]"><i className="inline-block w-[7px] h-[7px] rounded-full bg-emerald-500 mr-1.5" />현재 온라인</small>
                </div>
                <div>
                  <b className="block text-[32px] sm:text-[44px] lg:text-[52px] font-black tracking-[-0.04em] leading-none tabular-nums">2023</b>
                  <small className="block mt-[9px] text-[12px] font-bold text-[#5a5a5a]">개설</small>
                </div>
              </div>
              <div className="border-t border-[#ededed] pt-3.5">
                {/* 자리 표시도 곡선과 같은 높이(머리 줄 + 곡선) — 수치가 도착할 때 아래가 밀리지 않게 */}
                {stats && stats.history && stats.history.length >= 2 ? <ActivityChart history={stats.history} peak={stats.peak} /> : (
                  <div aria-hidden>
                    <div className="mb-2.5 text-[12px]">{" "}</div>
                    <div className="h-[96px] lg:h-[92px]" />
                  </div>
                )}
              </div>
            </div>
          </Reveal>
        </div>
      </section>

    </main>
  );
}
