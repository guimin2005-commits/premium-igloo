"use client";

import React, { useState, useEffect, useRef, use, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { LuxStyles } from "../../components/Lux";
import { AuctionStyles } from "../../components/AuctionStyles";
import { toast as siteToast, toastKindOf, type ToastKind } from "../../components/Toast";
import { openLogin, LOGIN_CTX } from "../../components/LoginPrompt";
import { roleNames, totalSlots as totalSlotsFn, slotLimitOf as slotLimitOfFn, phase1RoleOf } from "@/lib/auctionGames";

import { useAdminView } from "../../components/AdminView";
import { preloadSfx, playSfx } from "@/lib/sfxFiles";
const POLL_MS = 1500;      // 평상시
const POLL_FAST_MS = 600;  // 매물이 호명돼 입찰이 오가는 동안

// 확성기 SVG
const MegaphoneIcon = ({ className = "w-3 h-3" }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={className}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M10.34 15.84c-.688-.06-1.386-.09-2.09-.09H7.5a4.5 4.5 0 110-9h.75c.704 0 1.402-.03 2.09-.09m0 9.18c.253.962.584 1.892.985 2.783.247.55.06 1.21-.463 1.511l-.657.38c-.551.318-1.26.117-1.527-.461a20.845 20.845 0 01-1.44-4.282m3.102.069a18.03 18.03 0 01-.59-4.59c0-1.586.205-3.124.59-4.59m0 9.18a23.848 23.848 0 018.835 2.535M10.34 6.66a23.847 23.847 0 008.835-2.535m0 0A23.74 23.74 0 0018.795 3m.38 1.125a23.91 23.91 0 011.014 5.395m-1.014 8.855c-.118.38-.245.754-.38 1.125m.38-1.125a23.91 23.91 0 001.014-5.395m0-3.46c.495.413.811 1.035.811 1.73 0 .695-.316 1.317-.811 1.73" />
  </svg>
);

// 📌 중요도 높은 시스템 공지 — 채팅에서 레드로 구분한다 (서버 스키마 변경 없이 문구로 판별)
// 📱 모바일 전용 접이식 섹션 — 정보가 한 화면에 전부 펼쳐져 있으면 밀도가 너무 높다.
//    ⚠️ 렌더 함수 밖에 둔다 (안에서 정의하면 폴링마다 언마운트/재마운트된다)
const MobFold = ({ title, sub, open, onToggle, children }: {
  title: string; sub?: React.ReactNode; open: boolean; onToggle: () => void; children?: React.ReactNode;
}) => (
  <section className="lg:hidden">
    <button onClick={onToggle} className="w-full flex items-center gap-2.5 pb-2 border-b border-[#dcdcdc] text-left">
      <span className="auc-label text-[#131313]">{title}</span>
      {sub && <span className="text-[10px] font-bold text-[#5a5a5a] tabular-nums">{sub}</span>}
      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor"
        className={`ml-auto w-3 h-3 shrink-0 text-[#5a5a5a] transition-transform duration-200 ${open ? "rotate-180" : ""}`}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
      </svg>
    </button>
    {open && children}
  </section>
);

// ⚠️ 렌더 함수 안에서 컴포넌트를 정의하면 폴링(1.5초)마다 새 타입이 되어 매번 언마운트/재마운트된다.
//    호버·트랜지션이 끊겨 깜빡이므로 모듈 스코프에 둔다. (props 만 쓰므로 클로저 의존 없음)
// 📌 경매장 공용 팝업 — 방 안의 모든 모달이 같은 골격(상단 라인 · 라벨 · 제목 · 본문 · 분할 액션)을 쓴다
const MODAL_TONE: Record<string, { line: string; label: string }> = {
  default: { line: "bg-[#dcdcdc]", label: "text-[#5a5a5a]" },
  danger: { line: "bg-[#e91e3f]", label: "text-[#e91e3f]" },
  info: { line: "bg-blue-500", label: "text-blue-400" },
  gold: { line: "auc-stage-goldline", label: "text-[#b45309]" },
};
const AucModal = ({
  label, title, desc, tone = "default", onClose, wide, children, actions,
}: {
  label: string; title: string; desc?: React.ReactNode; tone?: keyof typeof MODAL_TONE;
  onClose?: () => void; wide?: boolean; children?: React.ReactNode;
  actions?: { text: string; onClick: () => void; kind?: "primary" | "ghost" | "danger"; disabled?: boolean }[];
}) => {
  // 📌 2026-11-22 확인창 다시 — 영문 머리(CONFIRM · WARNING …) · 각진 먹 테 · 위 색 줄 · 꽉 찬 반반 단추를 걷고
  //    둥근 흰 판 + 한글 제목 + 둥근 단추 둘. label 은 화면에 안 쓰고 읽기 도구 이름으로만 남긴다
  return (
    // 📌 "fixed inset-0" = 전역 ScrollLock 표시(그 글자가 든 z-50 이상 오버레이가 보이면 뒤 화면을 잠근다). 자리 · 층은 .auc-modal-back 이 정한다
    <div className="auc-modal-back fixed inset-0 animate-in fade-in" onClick={onClose}>
      <div
        role="dialog"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full ${wide ? "sm:max-w-lg" : "sm:max-w-[400px]"} max-h-[88dvh] overflow-y-auto rounded-[20px] bg-white shadow-[0_24px_60px_-16px_rgba(19,19,19,0.35)] animate-in zoom-in-95 duration-200`}
      >
        {onClose && (
          <button onClick={onClose} aria-label="닫기" className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full flex items-center justify-center text-[#8e8e8e] hover:bg-[#f4f4f5] hover:text-[#131313] transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        )}
        <div className="px-6 pt-6 pb-5">
          <h2 className={`pr-9 text-[19px] font-extrabold leading-snug ${tone === "gold" ? "text-[#b45309]" : "text-[#131313]"}`}>{title}</h2>
          {desc && <div className="text-[14px] font-medium text-[#6b6b6b] leading-relaxed whitespace-pre-line mt-2.5">{desc}</div>}
          {children}
        </div>
        {actions && actions.length > 0 && (
          <div className="flex gap-2 px-6 pb-6">
            {actions.map((a, ai) => (
              <button
                key={ai}
                disabled={a.disabled}
                onClick={a.onClick}
                className={`auc-press flex-1 h-12 rounded-[14px] text-[14px] font-bold transition-colors disabled:cursor-not-allowed ${
                  a.kind === "primary" ? "bg-[#e03131] hover:bg-[#c92a2a] text-white disabled:bg-[#f4f4f5] disabled:text-[#b0b0b0]"
                  : a.kind === "danger" ? "bg-[#fff0f0] hover:bg-[#ffe3e3] text-[#e03131] disabled:opacity-40"
                  : "bg-[#f4f4f5] hover:bg-[#ebebec] text-[#131313] disabled:opacity-40"
                }`}
              >
                {a.text}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// 📌 2026-11-22 숫자 바뀜 — 커졌다 작아지는 튀기(auc-bidpop) 대신 이전 값에서 새 값으로 세어 올라가거나 내려간다(운영자 "커지기만 하는 게 문제")
//    모듈 스코프 — 폴링(1.5초)마다 다시 만들어지면 세는 도중에 끊긴다. 값이 같으면 아무 일 없음
const CountNum = ({ value, ms = 480 }: { value: number; ms?: number }) => {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);
  useEffect(() => {
    const from = fromRef.current;
    if (from === value) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { fromRef.current = value; setShown(value); return; }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const v = Math.round(from + (value - from) * (1 - Math.pow(1 - k, 3)));
      fromRef.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <>{shown.toLocaleString()}</>;
};

const SYS_HIGH = /(낙찰|유찰|경매를? ?시작|경매가? ?종료|페이즈|올 포지션|전략 타임)/;

// 📌 포지션 표기 — 방 전체에서 영문 약자로 통일 (좌측 레일 / 중앙 슬롯 보드 / 모달 / 스카우터 결과)
const ROLE_ABBR: Record<string, string> = {
  탱커: "TNK", 딜러: "DPS", 힐러: "SUP",
  탑: "TOP", 정글: "JGL", 미드: "MID", 원딜: "ADC", 서폿: "SUP", 서포터: "SUP",
  타격대: "DUE", 척후대: "INI", 감시자: "SEN", 전략가: "CTR",
  스쿼드: "SQD",
};
const roleAbbr = (name: string) => ROLE_ABBR[name] || (/^[A-Za-z]/.test(name) ? name.slice(0, 3).toUpperCase() : name.slice(0, 3));

// 📌 2026-11-28 인벤토리 픽 화면 아이콘(선 아이콘 한 벌) — 운영자 「아이콘도 좀 넣어주고」
const PKI: Record<string, string> = {
  bell: "M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0",
  trash: "M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0",
  search: "M21 21l-5.2-5.2M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z",
  hourglass: "M6.75 3h10.5M6.75 21h10.5M8 3v3.2a4 4 0 001.6 3.2L12 11.2l2.4-1.8A4 4 0 0016 6.2V3M8 21v-3.2a4 4 0 011.6-3.2L12 12.8l2.4 1.8a4 4 0 011.6 3.2V21",
  flag: "M3 3v1.5M3 21v-6m0 0l2.77-.693a9 9 0 016.208.682l.108.054a9 9 0 006.086.71l3.114-.732a48.524 48.524 0 01-.005-10.499l-3.11.732a9 9 0 01-6.085-.711l-.108-.054a9 9 0 00-6.208-.682L3 4.5M3 15V4.5",
  bag: "M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12A1.125 1.125 0 0119.75 22H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007z",
  team: "M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z",
  trophy: "M16.5 18.75h-9m9 0a3 3 0 013 3h-15a3 3 0 013-3m9 0v-3.375c0-.621-.503-1.125-1.125-1.125h-.871M7.5 18.75v-3.375c0-.621.504-1.125 1.125-1.125h.872m5.007 0H9.497m5.007 0a7.454 7.454 0 01-.982-3.172M9.497 14.25a7.454 7.454 0 00.981-3.172M5.25 4.236c-.982.143-1.954.317-2.916.52A6.003 6.003 0 007.73 9.728M5.25 4.236V4.5c0 2.108.966 3.99 2.48 5.228M5.25 4.236V2.721C7.456 2.41 9.71 2.25 12 2.25c2.291 0 4.545.16 6.75.47v1.516M7.73 9.728a6.726 6.726 0 002.748 1.35m8.272-6.842V4.5c0 2.108-.966 3.99-2.48 5.228m2.48-5.492a46.32 46.32 0 012.916.52 6.003 6.003 0 01-5.395 4.972m0 0a6.726 6.726 0 01-2.749 1.35m0 0a6.772 6.772 0 01-3.044 0",
  bars: "M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z",
  aim: "M12 3v3m0 12v3m9-9h-3M6 12H3m15 0a6 6 0 11-12 0 6 6 0 0112 0z",
  star: "M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z",
  grid: "M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z",
  swap: "M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5",
  cycle: "M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99",
  lock: "M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z",
  crown: "M3.5 8.5l4.25 3.75L12 5.5l4.25 6.75L20.5 8.5l-1.75 10h-13.5l-1.75-10z",
  spark: "M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z",
  check: "M5 12.5l4.5 4.5L19 7.5",
  arrow: "M5 12h14m-5-5l5 5-5 5",
  plus: "M12 5v14M5 12h14",
  coin: "M10.5 6h9.75M10.5 6a1.5 1.5 0 11-3 0m3 0a1.5 1.5 0 10-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-9.75 0h9.75",
};
const pkIc = (k: string, cls = "") => <svg className={`pk-ic ${cls}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={PKI[k]} /></svg>;
// 능력치 이름 → 아이콘
// 티어 이름 → 색(선수 목록 공개 카드)
const pkTierTone = (t?: string) => { const s = t || ""; return /챌린저|challenger/i.test(s) ? "#3f86d8" : /그랜드|grand/i.test(s) ? "#d64545" : /마스터|master/i.test(s) ? "#9b5cd0" : /다이아|diamond/i.test(s) ? "#4f6bed" : /에메랄드|emerald/i.test(s) ? "#1f9d5c" : /플래|플레|platinum/i.test(s) ? "#1f9b8f" : /골드|gold/i.test(s) ? "#b8892e" : /실버|silver/i.test(s) ? "#7a8794" : /브론즈|bronze/i.test(s) ? "#a0643a" : "#131313"; };
const pkStatIcon = (label: string) => /최고/.test(label) ? "trophy" : /티어/.test(label) ? "bars" : /포지션/.test(label) ? "aim" : /모스트/.test(label) ? "star" : /슬롯/.test(label) ? "grid" : "aim";

// 📌 포지션 색상 팔레트 — 역할 순서(index)대로 배정. 오버워치는 기존 색(파랑/레드/그린) 유지
const SLOT_PALETTE = [
  { badge: "bg-blue-500/15 text-blue-400 border-blue-500/25", text: "text-blue-400" },
  { badge: "bg-[#f2f2f2] text-[#131313] border-[#cfcfcf]", text: "text-[#131313]" },
  { badge: "bg-emerald-500/15 text-emerald-400 border-emerald-500/25", text: "text-emerald-400" },
  { badge: "bg-amber-500/15 text-[#b45309] border-amber-500/25", text: "text-[#b45309]" },
  { badge: "bg-purple-500/15 text-purple-400 border-purple-500/25", text: "text-purple-400" },
  { badge: "bg-cyan-500/15 text-cyan-400 border-cyan-500/25", text: "text-cyan-400" },
];

export default function AuctionRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: session, status } = useSession();
  const router = useRouter();
  // 📌 관리자로 볼 때만 진행자 기본 시점 · 시점 고르기 · 제목 수정 — 「유저 화면으로 보기」를 켜면 리더/관전자로 들어온다(서버 시야도 같은 기준)
  const { admin: isAdmin } = useAdminView();
  const myDiscordId = (session?.user as any)?.id;

  const [auction, setAuction] = useState<any>(null);
  const [chat, setChat] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [role, setRole] = useState<string>("host");
  const [bidInput, setBidInput] = useState("");
  const [now, setNow] = useState(Date.now());
  // 📌 서버-클라이언트 시계 차이 보정 (기기 시계가 틀어져도 타이머가 정확하도록)
  const clockSkew = useRef(0);
  const serverNow = () => Date.now() + clockSkew.current;
  const [soundOn, setSoundOn] = useState(true);
  const [volume, setVolume] = useState(60); // 0~100
  const [notices, setNotices] = useState<any[]>([]); // 📌 내 알림 로그 (스카우터 결과 등, 역할별로 분리)
  const [noticePage, setNoticePage] = useState(0); // 알림함 쪽(창 안 스크롤 없이 쪽 넘기기)
  const noticeSeq = useRef(0);
  const roleKeyRef = useRef("host"); // 알림 로그 저장 키로 쓰는 현재 역할
  const [goldenFx, setGoldenFx] = useState(false);           // 황금카드 등장 애니메이션
  const [nextFx, setNextFx] = useState<string | null>(null); // 다음 매물 전환 배너
  const [invModal, setInvModal] = useState<number | null>(null); // 인벤토리 팝업 대상 리더 idx
  const [dragCard, setDragCard] = useState<number | null>(null); // 드래그 중인 인벤토리 카드 idx
  const [assignWarn, setAssignWarn] = useState<{ invIdx: number; slot: string; name: string; laneIdx?: number; noFly?: boolean } | null>(null); // 최초 1회 배정 경고
  const warnedRef = useRef(false); // 배정 불가역 경고를 이미 봤는지
  const draggingRef = useRef(false); // 드래그 직후 클릭으로 선택이 풀리는 것 방지
  const [swapMode, setSwapMode] = useState(false);        // 인벤토리 내 포지션 체인지 모드
  const [swapPick, setSwapPick] = useState<number[]>([]); // 교환할 roster 인덱스 2개
  const [profiles, setProfiles] = useState<Record<string, any>>({});
  // 📌 2026-11-22 준비 버튼 — 겹쳐 누르기 막기 · 방금 누른 값 지키기(toggleReady · 폴링)
  const readyBusy = useRef(false);
  const readyHold = useRef<{ idx: number; v: boolean; until: number } | null>(null);
  const [confirmCfg, setConfirmCfg] = useState<any>(null); // {title, message, confirmLabel, onConfirm}
  const [strategyModalOpen, setStrategyModalOpen] = useState(false);
  const [posSwapTarget, setPosSwapTarget] = useState<any>(null); // {leaderIdx} 포지션 체인지 모달
  const [titleEdit, setTitleEdit] = useState<string | null>(null); // 진행자: 제목 수정 중인 값
  const [swapA, setSwapA] = useState(""); const [swapB, setSwapB] = useState("");
  const [moveFrom, setMoveFrom] = useState<number | null>(null); // 오버플로우: 이동할 선수 rosterIdx
  const [expandedTeams, setExpandedTeams] = useState<Set<number>>(new Set()); // 팀 레일 펼침 상태
  const [adjustTarget, setAdjustTarget] = useState<number | null>(null); // 포인트 조정 모달 (leaderIdx)
  const [adjustAmount, setAdjustAmount] = useState("");
  const [posSetTarget, setPosSetTarget] = useState<number | null>(null); // 리더 포지션 지정 모달
  const [selfPosOpen, setSelfPosOpen] = useState(false); // 리더 본인 포지션 변경 모달 (팀당 1회)
  // 📌 2026-11-28 인벤토리 픽 화면 — 고른 줄 · 움직이는 동안의 상태 · 줄 도장 · 칸 머리 알림
  const [pkTo, setPkTo] = useState<number | null>(null);          // 고른 라인업 줄(줄 번호)
  const [pkBusy, setPkBusy] = useState(false);                    // 배정 · 이동 움직임 중
  const [pkFly, setPkFly] = useState(false);                      // 첫 비행 중(고른 줄 빨강 유지)
  const [pkShow, setPkShow] = useState<any>(null);                // 움직이는 동안 가운데에 남겨 둘 카드
  const [pkHide, setPkHide] = useState<number | null>(null);      // 보유로 돌아오는 중이라 아직 안 보이는 선수(playerIdx)
  const [pkGrow, setPkGrow] = useState<number | null>(null);      // 막 돌아온 선수(playerIdx) · 막 생긴 빈 칸(-2)
  const [pkNew, setPkNew] = useState<number[]>([]);               // 보유로 막 돌아온 선수(빨간 점)
  const [pkRv, setPkRv] = useState<number | null>(null);          // 방금 스카우터로 드러난 선수
  const [pkStamp, setPkStamp] = useState<{ list: { k: string; text: string; gold?: boolean }[]; n: number } | null>(null);
  const [pkShake, setPkShake] = useState<{ k: string; n: number } | null>(null);
  const [pkNote, setPkNote] = useState<{ text: string; gold?: boolean; at: "l" | "r"; n: number } | null>(null);
  const pkKey = useRef<((e: KeyboardEvent) => void) | null>(null);
  const [selfPosPick, setSelfPosPick] = useState<string | null>(null); // 내 포지션 변경 창에서 고른 자리
  const [pkAsk, setPkAsk] = useState<any>(null); // 인벤토리 안 확인 창(스카우터 · 칸 늘리기 · 회수)
  useEffect(() => { if (!pkStamp) return; const t = setTimeout(() => setPkStamp(null), 1500); return () => clearTimeout(t); }, [pkStamp]);
  useEffect(() => { if (!pkShake) return; const t = setTimeout(() => setPkShake(null), 560); return () => clearTimeout(t); }, [pkShake]);
  useEffect(() => { if (!pkNote) return; const t = setTimeout(() => setPkNote(null), 2250); return () => clearTimeout(t); }, [pkNote]);
  useEffect(() => { const h = (e: KeyboardEvent) => pkKey.current?.(e); window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, []);

  const [miniChat, setMiniChat] = useState(false); // 모바일 우하단 팝업 채팅
  const [sheet, setSheet] = useState<null | "teams">(null); // 모바일 하단 시트 (타 팀)
  const [teamView, setTeamView] = useState<number | null>(null); // 모바일 단일 팀 프로필 (리더 idx)
  const [mobPick, setMobPick] = useState<number | null>(null); // 모바일 인벤토리: 배정할 카드
  const [mobBid, setMobBid] = useState(false); // 모바일 직접 입찰 팝업
  const [slotsOpen, setSlotsOpen] = useState(false); // 모바일 프로필 알약에서 위로 열리는 내 슬롯 서랍
  // 📱 모바일 섹션 접힘 — 기본값은 '선수 목록만 접힘' (한 화면 정보량을 줄인다)
  const [mobFold, setMobFold] = useState<{ slots: boolean; race: boolean; players: boolean }>({ slots: true, race: true, players: false });
  const [chatUnread, setChatUnread] = useState(0); // 모바일에서 채팅 탭에 없을 때 쌓인 새 메시지
  const [bidFlash, setBidFlash] = useState<{ idx: number; n: number } | null>(null); // 입찰한 팀 강조 (좌측 레일)
  const [showSystemChat, setShowSystemChat] = useState(true); // 채팅의 공지 표시 on/off
  const [noticeOpen, setNoticeOpen] = useState(false);        // 알림함 모달
  useEffect(() => { if (noticeOpen) setNoticePage(0); }, [noticeOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  // 📌 2026-11-29 대회 ⊃ 경매 A안 — 이 경매가 묶인 대회(없으면 null). 방 머리 제목 위 「‹ 대회 이름」 · 뒤로 단추가 대회로 간다
  const [tour, setTour] = useState<{ postId: string; title: string } | null>(null);
  useEffect(() => {
    let off = false;
    fetch(`/api/tournament/by-auction?id=${encodeURIComponent(id)}`, { cache: "no-store" })
      .then((r) => r.json()).then((d) => { if (!off && d?.postId) setTour({ postId: d.postId, title: d.title || "대회" }); })
      .catch(() => {});
    return () => { off = true; };
  }, [id]);
  // 📌 2026-11-29 「잘리는 게 말이냐」 — 높이가 정해진 자리(인벤토리 타일 · 아래 바 · 입찰 기록)의 글자는 말줄임 대신 그 칸에 맞게 줄인다.
  //    글자나 칸 폭이 바뀐 것만 다시 잰다. 너무 길어 반 넘게 줄여야 하면 줄을 바꾼다
  const fitSeen = useRef<WeakMap<HTMLElement, string>>(new WeakMap());
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const els = Array.from(document.querySelectorAll<HTMLElement>(".auc-fit, .pk-nm b, .pk-who b, .pk-who > span, .pk-ht b, .pk-ht span, .pk-ghost b, .pk-swbox b, .pk-rows .r > span, .pk-grp dd, .pk-name"));
      const todo = els.filter((el) => { const k = `${el.textContent}|${el.clientWidth}`; if (fitSeen.current.get(el) === k) return false; fitSeen.current.set(el, k); return true; });
      if (!todo.length) return;
      todo.forEach((el) => { el.style.fontSize = ""; el.style.whiteSpace = ""; });
      const m = todo.map((el) => [el.clientWidth, el.scrollWidth, parseFloat(getComputedStyle(el).fontSize)]);
      todo.forEach((el, i) => {
        const [cw, sw, fs] = m[i];
        if (cw > 0 && sw > cw + 1) { const r = cw / sw; if (r >= 0.55) el.style.fontSize = `${(fs * r * 0.97).toFixed(2)}px`; else el.style.whiteSpace = "normal"; }
      });
    });
    return () => cancelAnimationFrame(raf);
  });
  const [noticeUnread, setNoticeUnread] = useState(0);        // 안 읽은 알림 수
  const [noticeNewN, setNoticeNewN] = useState(0);            // 알림함을 연 순간의 새 알림 수(맨 위 n 줄에 빨간 점)
  const [scoutFx, setScoutFx] = useState<any>(null);          // 스카우터 결과 즉시 팝업 (자동 소멸)
  const [revealFx, setRevealFx] = useState(false); // 프로필 공개 연출 표시 중인지 (시간 제한)
  const revealSeen = useRef<number | null>(null);  // 이미 띄운 공개 대상
  const chatScrolledOnce = useRef(false);          // 첫 채팅 렌더에서 맨 아래로 내렸는지
  const chatBoxRef = useRef<HTMLDivElement>(null);
  const miniChatBoxRef = useRef<HTMLDivElement>(null);
  const lastChatAt = useRef<string | null>(null);
  const chatIds = useRef<Set<string>>(new Set());
  const chatCooldown = useRef(0);
  const pollBusy = useRef(false);
  const pollTimer = useRef<any>(null);
  const pollDelay = useRef(POLL_MS);
  // 폴링에서 현재 역할(리더 인덱스)을 참조 — 스카우터 정보 수신용
  const roleRef = useRef<number | null>(null);
  const autoRoleDone = useRef(false);
  const prevState = useRef<{ price: number; playerIdx: any; soldCount: number; lastTick: number }>({ price: 0, playerIdx: null, soldCount: 0, lastTick: 0 });
  const audioCtx = useRef<AudioContext | null>(null);
  const soundOnRef = useRef(true);
  const volumeRef = useRef(60);
  useEffect(() => { soundOnRef.current = soundOn; }, [soundOn]);
  useEffect(() => { volumeRef.current = volume; try { localStorage.setItem("auctionVolume", String(volume)); } catch {} }, [volume]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("auctionVolume");
      if (saved !== null) setVolume(Math.min(100, Math.max(0, Number(saved))));
      const sys = localStorage.getItem("auctionShowSystemChat");
      if (sys !== null) setShowSystemChat(sys === "1");
      if (localStorage.getItem("auctionSlotsOpen") === "1") setSlotsOpen(true);
      const fold = localStorage.getItem("auctionMobFold");
      if (fold) setMobFold((prev) => ({ ...prev, ...JSON.parse(fold) }));
    } catch {}
  }, []);

  // 접힘 상태는 기기별로 유지한다
  const toggleFold = (k: "slots" | "race" | "players") => {
    setMobFold((prev) => {
      const next = { ...prev, [k]: !prev[k] };
      try { localStorage.setItem("auctionMobFold", JSON.stringify(next)); } catch {}
      return next;
    });
    sfxSelect();
  };

  // 📌 2026-11-22 안내 토스트 — 사이트 공용 한 벌(app/components/Toast: 위 가운데 흰 판 + 종류 동그라미 + 남은 시간 줄, LEVEL · ARCTIC 과 같다).
  //    예전 방 전용 아래 알약(빨간 점 + 글)은 뺐다. 종류는 문구로 가른다 — 실패 · 막힘은 err(먹 느낌표), 해낸 일은 ok(빨강 체크), 그 밖은 info(회색)
  const showToast = (msg: string, kind?: ToastKind) => {
    const k: ToastKind = kind
      || (toastKindOf(msg) === "err" || /가득 찼|이어야|입력해주세요|선택해주세요|도배|할 수 없|불가|아닙니다|권한|오류/.test(msg) ? "err"
        : /보정/.test(msg) ? "info"
        : /완료|했습니다|되었습니다|돌아왔습니다|[+−]\d/.test(msg) ? "ok"
        : "info");
    siteToast(msg, k);
  };
  // 📌 알림 로그 — 역할(리더)별로 분리 저장, 새로고침해도 유지
  const noticeKey = (r: string) => `auctionNotices:${id}:${r}`;
  // rows[].pos 에는 색상 판별용 '한글 포지션명'이 들어간다 (표시값 v 는 영문 약자)
  const pushNotice = (n: { kind: string; title: string; body?: string; rows?: { l: string; v: string; pos?: string }[] }) => {
    const nid = ++noticeSeq.current;
    setNotices((prev) => {
      const next = [{ ...n, id: nid, at: new Date().toISOString() }, ...prev].slice(0, 50);
      setNoticeUnread((u) => u + 1);
      try { localStorage.setItem(noticeKey(roleKeyRef.current), JSON.stringify(next)); } catch {}
      return next;
    });
  };

  // ── 사운드 ── 📌 2026-11-29 운영자가 듣기 판(.claude/mockups/auction-v2/sfx-lab)에서 상황마다 직접 고른 결과 그대로:
  //    「입찰 B, 올인 B, 호명 B, 스카우터 B, 고르기 A, 배정 B, 경매봉 B, 낙찰 A, 유찰 B, 마지막 초 C, 5초 경고 C, 시간 끝 B,
  //     황금카드 B, 프로필 공개 B, 전략 타임 B, 페이즈 B, 경매 시작 A, 경매 종료 A」 (채팅 두 개는 고르지 않아 C 그대로)
  //    A = 예전 오실레이터 단음(toneA) · B = 11/28 합성(종 배음 · 노이즈 · 잔향 · 압축 — voice/bell/hiss) · C = 승급 화면 소리 파일(snd)
  //    셋 다 방 볼륨(volumeRef · 60 = 기준)과 소리 끄기를 따른다. ⚠ 소리를 바꿀 땐 듣기 판에서 먼저 고르게 한다(나는 못 듣는다)
  // A — 예전 단음
  const toneA = useCallback((freq: number, dur = 0.08, baseGain = 0.04, type: OscillatorType = "sine") => {
    if (!soundOnRef.current || volumeRef.current <= 0) return;
    const gain = baseGain * (volumeRef.current / 60);
    try {
      if (!audioCtx.current) audioCtx.current = new AudioContext();
      const ctx = audioCtx.current;
      if (ctx.state === "suspended") ctx.resume();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(gain, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      osc.connect(g).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {}
  }, []);
  // B — 합성 한 벌(짧은 잔향 + 압축기)
  const sfxBus = useRef<{ out: GainNode; rev: ConvolverNode; noise: AudioBuffer } | null>(null);
  const audio = useCallback(() => {
    if (!soundOnRef.current || volumeRef.current <= 0) return null;
    try {
      if (!audioCtx.current) audioCtx.current = new AudioContext();
      const ctx = audioCtx.current;
      if (ctx.state === "suspended") ctx.resume();
      if (!sfxBus.current) {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.22;
        const out = ctx.createGain();
        out.connect(comp).connect(ctx.destination);
        const len = Math.floor(ctx.sampleRate * 1.3);
        const ir = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.4); }
        const rev = ctx.createConvolver();
        rev.buffer = ir;
        const wet = ctx.createGain();
        wet.gain.value = 0.2;
        rev.connect(wet).connect(out);
        const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const nd = noise.getChannelData(0);
        for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
        sfxBus.current = { out, rev, noise };
      }
      sfxBus.current.out.gain.value = Math.min(1.7, volumeRef.current / 60);
      return { ctx, ...sfxBus.current };
    } catch { return null; }
  }, []);
  const voice = useCallback((o: { f: number; f2?: number; dur: number; g: number; at?: number; type?: OscillatorType; a?: number; lp?: number; wet?: boolean }) => {
    const A = audio();
    if (!A) return;
    try {
      const { ctx } = A;
      const t = ctx.currentTime + (o.at || 0);
      const a = o.a ?? 0.005;
      const osc = ctx.createOscillator();
      osc.type = o.type || "sine";
      osc.frequency.setValueAtTime(o.f, t);
      if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + a + o.dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(o.g, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.dur);
      let node: AudioNode = osc;
      if (o.lp) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = o.lp; osc.connect(f); node = f; }
      node.connect(g);
      g.connect(A.out);
      if (o.wet) g.connect(A.rev);
      osc.start(t);
      osc.stop(t + a + o.dur + 0.05);
    } catch {}
  }, [audio]);
  const bell = useCallback((f: number, dur: number, g: number, at = 0) => {
    ([[1, 1, 1], [2, 0.42, 0.6], [2.76, 0.24, 0.45], [5.4, 0.09, 0.24]] as const).forEach(([m, gm, dm]) => voice({ f: f * m, dur: dur * dm, g: g * gm, at, a: 0.004, wet: true }));
  }, [voice]);
  const hiss = useCallback((o: { dur: number; g: number; at?: number; f: number; f2?: number; q?: number; kind?: BiquadFilterType; a?: number; wet?: boolean }) => {
    const A = audio();
    if (!A) return;
    try {
      const { ctx } = A;
      const t = ctx.currentTime + (o.at || 0);
      const a = o.a ?? 0.002;
      const src = ctx.createBufferSource();
      src.buffer = A.noise;
      const flt = ctx.createBiquadFilter();
      flt.type = o.kind || "bandpass";
      flt.frequency.setValueAtTime(o.f, t);
      if (o.f2) flt.frequency.exponentialRampToValueAtTime(o.f2, t + a + o.dur);
      flt.Q.value = o.q ?? 1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(o.g, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.dur);
      src.connect(flt).connect(g);
      g.connect(A.out);
      if (o.wet) g.connect(A.rev);
      src.start(t, Math.random() * 0.4);
      src.stop(t + a + o.dur + 0.05);
    } catch {}
  }, [audio]);
  const thump = useCallback((f: number, f2: number, dur: number, g: number, at = 0) => voice({ f, f2, dur, g, at, a: 0.002 }), [voice]);
  const knock = useCallback((at: number, k = 1) => { hiss({ dur: 0.06, g: 0.22 * k, f: 760, q: 5, at }); thump(170, 88, 0.13, 0.12 * k, at); }, [hiss, thump]);
  // C — 승급 화면 소리 파일(public/sfx/promo-*.wav · lib/sfxFiles playSfx)
  const PROMO_SFX = ["promo-click", "promo-lock", "promo-boom", "promo-rise", "promo-fanfare", "promo-fanfare-hi"];
  useEffect(() => { try { preloadSfx(PROMO_SFX); } catch {} }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const snd = useCallback((name: "click" | "lock" | "boom" | "rise" | "fanfare" | "fanfare-hi", o: { rate?: number; vol?: number; delay?: number } = {}) => {
    if (!soundOnRef.current || volumeRef.current <= 0) return;
    try { playSfx(`promo-${name}`, { rate: o.rate ?? 1, vol: Math.min(1.6, (o.vol ?? 0.7) * (volumeRef.current / 60)), delay: o.delay ?? 0 }); } catch {}
  }, []);
  // ── 상황별(고른 판) ──
  const sfxBid = useCallback(() => { hiss({ dur: 0.018, g: 0.045, f: 5200, kind: "highpass" }); bell(1568, 0.4, 0.03); bell(2349, 0.3, 0.013, 0.025); }, [hiss, bell]); // B
  const sfxCall = useCallback(() => { bell(659, 0.7, 0.038); bell(880, 0.7, 0.038, 0.11); bell(1319, 1.0, 0.044, 0.22); voice({ f: 330, dur: 0.8, g: 0.016, a: 0.05, lp: 1200, wet: true }); }, [bell, voice]); // B
  const sfxSold = useCallback(() => { // A
    [523, 659, 784].forEach((f, i) => setTimeout(() => toneA(f, 0.1, 0.04), i * 80));
    setTimeout(() => toneA(1047, 0.22, 0.045), 260);
    setTimeout(() => toneA(1568, 0.12, 0.02, "triangle"), 340);
  }, [toneA]);
  const sfxHammer = useCallback(() => { knock(0); knock(0.18, 1.1); bell(659, 0.6, 0.028, 0.42); }, [knock, bell]); // B
  const sfxScout = useCallback(() => { // B
    voice({ f: 520, f2: 2300, dur: 0.34, g: 0.018, a: 0.02, lp: 3000 });
    hiss({ dur: 0.34, g: 0.02, f: 800, f2: 5000, q: 3 });
    bell(1760, 0.6, 0.03, 0.3); bell(2637, 0.7, 0.015, 0.38);
  }, [voice, hiss, bell]);
  const sfxAssign = useCallback(() => { thump(230, 110, 0.1, 0.14); hiss({ dur: 0.022, g: 0.07, f: 3200, q: 1.2 }); bell(1319, 0.4, 0.026, 0.05); bell(1976, 0.45, 0.017, 0.1); }, [thump, hiss, bell]); // B
  const sfxSelect = useCallback(() => toneA(880, 0.04, 0.025, "triangle"), [toneA]); // A
  const sfxGolden = useCallback(() => { // B — 훑기 → 바람 → 착지(2.05초, 애니메이션 착지와 같음) → 종 → 잔향
    for (let i = 0; i < 22; i++) hiss({ dur: 0.012, g: 0.05, f: 3000 + Math.random() * 1500, q: 2, at: 0.06 + i * 0.026 });
    for (let i = 0; i < 16; i++) hiss({ dur: 0.011, g: 0.04, f: 2000 + Math.random() * 900, q: 2, at: 0.7 + i * 0.019 });
    hiss({ dur: 0.75, g: 0.05, f: 400, f2: 3000, q: 2, a: 0.2, at: 1.25 });
    thump(150, 70, 0.2, 0.16, 2.05); hiss({ dur: 0.03, g: 0.09, f: 3200, q: 1, at: 2.05 });
    [523, 659, 784].forEach((f) => bell(f, 1.4, 0.03, 2.13));
    bell(1047, 1.6, 0.036, 2.32);
    [1568, 2093, 2637].forEach((f, i) => bell(f, 0.9, 0.013, 2.6 + i * 0.19));
  }, [hiss, thump, bell]);
  const sfxTick = useCallback(() => snd("click", { rate: 1.4, vol: 0.4 }), [snd]); // C
  const sfxPass = useCallback(() => { voice({ f: 520, f2: 400, dur: 0.22, g: 0.03, type: "triangle", lp: 1800 }); voice({ f: 400, f2: 300, dur: 0.3, g: 0.03, type: "triangle", lp: 1500, at: 0.14 }); }, [voice]); // B
  const sfxAllin = useCallback(() => { hiss({ dur: 0.35, g: 0.05, f: 300, f2: 3200, q: 1.5, a: 0.08 }); [784, 1047, 1568].forEach((f, i) => bell(f, 0.6, 0.034, 0.3 + i * 0.07)); }, [hiss, bell]); // B
  const sfxReveal = useCallback(() => { hiss({ dur: 0.45, g: 0.03, f: 500, f2: 4000, q: 1, a: 0.12, wet: true }); bell(659, 0.9, 0.028, 0.35); bell(988, 0.9, 0.028, 0.35); bell(1319, 1.1, 0.032, 0.42); }, [hiss, bell]); // B
  const sfxStrategy = useCallback(() => { bell(880, 1.0, 0.028); bell(660, 1.2, 0.026, 0.28); }, [bell]); // B
  const sfxStart = useCallback(() => { [262, 330, 392, 523].forEach((f, i) => setTimeout(() => toneA(f, 0.14, 0.045), i * 120)); setTimeout(() => toneA(784, 0.35, 0.05), 500); }, [toneA]); // A
  const sfxEnd = useCallback(() => { [784, 659, 523].forEach((f, i) => setTimeout(() => toneA(f, 0.18, 0.045), i * 160)); setTimeout(() => toneA(392, 0.5, 0.05), 500); }, [toneA]); // A
  const sfxPhase = useCallback(() => { bell(440, 1.1, 0.032); bell(554, 1.3, 0.034, 0.3); }, [bell]); // B
  const sfxWarn = useCallback(() => { snd("click", { rate: 1.6, vol: 0.5 }); snd("click", { rate: 1.6, vol: 0.5, delay: 0.11 }); }, [snd]); // C
  const sfxTimeUp = useCallback(() => { knock(0, 1.2); voice({ f: 196, dur: 0.5, g: 0.038, type: "sawtooth", lp: 700, a: 0.01 }); }, [knock, voice]); // B
  const sfxChat = useCallback(() => snd("click", { rate: 1.7, vol: 0.3 }), [snd]); // C(고르지 않음 — 그대로)
  const sfxChatSend = useCallback(() => snd("click", { rate: 1.9, vol: 0.25 }), [snd]); // C(고르지 않음 — 그대로)

  // ── 폴링 (중복 방지: in-flight 가드 + 메시지 _id 중복 제거) ──
  useEffect(() => {
    if (status !== "authenticated") return;
    let alive = true;
    const poll = async () => {
      if (pollBusy.current) return;
      pollBusy.current = true;
      try {
        // as=리더인덱스 — 디스코드 ID 미등록 리더가 본인 스카우터 정보를 받기 위한 힌트
        //   as=spec — 관리자가 고른 관전자 시점도 서버에서 관전자 시야로 받는다(진행자 정보가 응답에 실리지 않게)
        const qs = new URLSearchParams();
        if (lastChatAt.current) qs.set("chatSince", lastChatAt.current);
        if (roleRef.current !== null) qs.set("as", String(roleRef.current));
        else if (roleKeyRef.current === "spec") qs.set("as", "spec");
        const url = `/api/auction/${id}${qs.toString() ? `?${qs.toString()}` : ""}`;
        const t0 = Date.now();
        const res = await fetch(url, { cache: "no-store" });
        const d = await res.json();
        if (!alive || !d.success) return;

        // 📌 서버 시각 기준으로 시계 차이 보정 (왕복 지연의 절반 보정)
        if (d.now) {
          const rtt = Date.now() - t0;
          clockSkew.current = new Date(d.now).getTime() + rtt / 2 - Date.now();
        }

        // 사운드 트리거 (상태 변화 감지)
        const a = d.auction;
        const soldCount = a.players.filter((p: any) => p.status === "낙찰").length;
        const passCount = a.players.filter((p: any) => p.status === "유찰").length;
        const revealIdx = a.reveal?.playerIdx ?? null;
        const strategyOn = !!(a.strategyUntil && new Date(a.strategyUntil).getTime() > Date.now() + clockSkew.current);
        const ps: any = prevState.current;

        if (ps.playerIdx !== a.current.playerIdx && a.current.playerIdx !== null) {
          // 황금카드 호명 → 전원 화면에 등장 애니메이션 + 전용 사운드
          if (a.players[a.current.playerIdx]?.isAllPos) {
            sfxGolden();
            setGoldenFx(true);
            setTimeout(() => setGoldenFx(false), 4300);
          } else {
            sfxCall();
            // 다음 매물 전환 배너 (리더 즉시 인지용)
            setNextFx(a.players[a.current.playerIdx]?.alias || "");
            setTimeout(() => setNextFx(null), 2200);
          }
        }
        else if (a.current.price > ps.price && a.current.playerIdx === ps.playerIdx) {
          // 내 입찰은 누른 즉시 소리를 냈으므로 여기서 또 울리지 않는다 (두 번 나는 것 방지)
          if (a.current.leaderIdx === null || a.current.leaderIdx !== roleRef.current) {
            if (a.current.isAllin) sfxAllin(); else sfxBid();
          }
          // 📌 누가 질렀는지 좌측 팀 레일에서 즉시 알아보도록 해당 팀을 번쩍인다
          if (a.current.leaderIdx !== null && a.current.leaderIdx !== undefined) {
            setBidFlash({ idx: a.current.leaderIdx, n: Date.now() });
          }
        }
        // 낙찰 선언(배정 대기 진입) → 망치 소리
        const paIdx = a.pendingAssign?.playerIdx ?? null;
        if (paIdx !== null && paIdx !== (ps.paIdx ?? null)) sfxHammer();
        if (soldCount > (ps.soldCount || 0)) sfxSold();
        if (passCount > (ps.passCount || 0)) sfxPass();
        if (revealIdx !== null && revealIdx !== ps.revealIdx) sfxReveal();
        if (strategyOn && !ps.strategyOn) sfxStrategy();
        if (ps.status === "준비중" && a.status === "진행중") sfxStart();
        if (ps.status === "진행중" && a.status === "종료") sfxEnd();
        if ((ps.phase ?? 0) < a.phase) sfxPhase();
        prevState.current = { ...ps, price: a.current.price, playerIdx: a.current.playerIdx, soldCount, passCount, revealIdx, strategyOn, status: a.status, phase: a.phase, paIdx };

        // 📌 매물이 올라와 입찰이 오가는 동안엔 빠르게, 그 외에는 평상시 주기로.
        //    (관전자·타 리더 화면에서 호가와 효과음이 뒤늦게 따라오던 문제 완화)
        pollDelay.current = a.status === "진행중" && a.current.playerIdx !== null ? POLL_FAST_MS : POLL_MS;

        // 📌 2026-11-22 방금 누른 준비 버튼 값을 지킨다 — 누르기 전에 출발한 폴링 응답이 옛 값으로 덮으면 버튼이 튀었다 되돌아간다
        {
          const rh = readyHold.current;
          if (rh) {
            if (Date.now() > rh.until || a.leaders?.[rh.idx]?.ready === rh.v) readyHold.current = null;
            else if (a.leaders?.[rh.idx]) a.leaders[rh.idx].ready = rh.v;
          }
        }

        // 🐛 입찰 직후, 입찰 전에 이미 날아가 있던 폴링 응답이 도착하면 방금 반영한 최고가가
        //    되돌아가 '입찰이 안 먹은' 것처럼 보였다 (그래서 한 번 더 눌러야 했다).
        //    같은 매물 안에서 호가는 절대 내려가지 않으므로, 더 낮은 값이 오면 현재 값을 지킨다.
        setAuction((prev: any) => {
          if (
            prev && a.current &&
            prev.current?.playerIdx !== null && prev.current?.playerIdx !== undefined &&
            prev.current.playerIdx === a.current.playerIdx &&
            (prev.current.price ?? 0) > (a.current.price ?? 0)
          ) {
            return { ...a, current: { ...prev.current } };
          }
          return a;
        });
        if (d.chat?.length) {
          const fresh = d.chat.filter((m: any) => !chatIds.current.has(m._id));
          if (fresh.length) {
            fresh.forEach((m: any) => chatIds.current.add(m._id));
            // 입장 직후 첫 응답(지난 채팅)은 새 메시지가 아니니 효과음·안 읽은 수를 올리지 않는다
            if (qs.has("chatSince") && fresh.some((m: any) => !m.isSystem)) { sfxChat(); setChatUnread((u) => u + fresh.filter((m: any) => !m.isSystem).length); }
            setChat((prev) => [...prev, ...fresh].slice(-150));
            lastChatAt.current = d.chat[d.chat.length - 1].createdAt;
          }
        }
      } catch {} finally {
        pollBusy.current = false;
        // 다음 폴링을 스스로 예약 — 응답이 늦어도 겹치지 않고, 진행 중일 때만 빠르게 돈다
        if (alive) pollTimer.current = setTimeout(poll, pollDelay.current);
      }
    };
    poll();
    return () => { alive = false; if (pollTimer.current) clearTimeout(pollTimer.current); };
  }, [id, status, sfxBid, sfxCall, sfxSold, sfxPass, sfxAllin, sfxReveal, sfxStrategy, sfxStart, sfxEnd, sfxPhase, sfxChat, sfxGolden, sfxHammer]);

  // 📌 역할이 바뀌면 해당 역할의 알림 로그로 교체 (다른 리더의 알림이 남지 않도록)
  useEffect(() => {
    roleKeyRef.current = role;
    try {
      const saved = JSON.parse(localStorage.getItem(`auctionNotices:${id}:${role}`) || "[]");
      setNotices(Array.isArray(saved) ? saved : []);
    } catch { setNotices([]); }
  }, [role, id]);

  // 타이머 시계 + 마감 임박 사운드 (5초 경고 → 3·2·1 틱 → 타임업 버저)
  useEffect(() => {
    const t = setInterval(() => {
      setNow(Date.now());
      const endsAt = auction?.current?.endsAt ? new Date(auction.current.endsAt).getTime() : null;
      if (endsAt) {
        const left = Math.ceil((endsAt - (Date.now() + clockSkew.current)) / 1000);
        if (left !== prevState.current.lastTick) {
          const prev = prevState.current.lastTick;
          prevState.current.lastTick = left;
          if (left === 5) sfxWarn();
          else if (left >= 1 && left <= 3) sfxTick();
          else if (left <= 0 && prev === 1) sfxTimeUp();
        }
      }
    }, 250);
    return () => clearInterval(t);
  }, [auction, sfxTick, sfxWarn, sfxTimeUp]);

  // 🐛 새로고침·입장 시 채팅이 맨 위(과거 메시지)에서 시작하던 문제.
  //    데스크톱 채팅에는 자동 스크롤이 아예 없었고, 미니 채팅만 처리돼 있었다.
  //    · 처음 메시지가 채워질 때는 무조건 맨 아래로 (레이아웃이 잡힌 뒤 실행하려고 rAF 두 번)
  //    · 그 뒤로는 바닥 근처에 있을 때만 따라간다 — 위로 올려 읽는 중이면 끌어내리지 않는다
  useEffect(() => {
    if (chat.length === 0) return;
    const boxes = [chatBoxRef.current, miniChatBoxRef.current].filter(Boolean) as HTMLDivElement[];
    boxes.forEach((box) => {
      if (box.clientHeight === 0) return; // 반응형으로 감춰진 쪽은 건너뛴다
      // 최초 여부는 요소마다 따로 본다 — 미니 채팅은 열 때마다 새로 마운트되므로
      // 이 표시가 없으면 '열면 맨 아래' 동작이 되살아나지 않는다
      const first = box.dataset.chatInit !== "1";
      const nearEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
      if (!first && !nearEnd) return;
      box.dataset.chatInit = "1";
      const jump = () => { box.scrollTop = box.scrollHeight; };
      requestAnimationFrame(() => { jump(); requestAnimationFrame(jump); });
    });
  }, [chat.length, miniChat]);

  // 📌 인벤토리가 용량을 넘기면 배너로 알리는 정도가 아니라 인벤토리를 강제로 연다.
  //    (배정 전까지 입찰이 막히므로, 지금 해야 할 일을 화면에 바로 띄운다)
  //    한 번 열고 나면 닫을 수 있게 하되, 다시 초과 상태가 되면 또 열린다.
  const invForcedRef = useRef(false);
  useEffect(() => {
    if (!auction) return;
    const S0 = auction.settings;
    if (S0?.assignMode !== "inventory") return;
    const mi = role === "host" || role === "spec" ? null : Number(role);
    if (mi === null) return;
    const me = auction.leaders?.[mi];
    if (!me) return;
    const cap = Math.max(1, (S0.invCapacity ?? 1) + (me.invExtra || 0));
    const over = (me.inventory?.length || 0) > cap;
    if (!over) { invForcedRef.current = false; return; }
    if (invForcedRef.current) return;
    invForcedRef.current = true;
    setInvModal(mi);
    setDragCard(null);
    setSwapMode(false);
    setSwapPick([]);
    setMoveFrom(null);
    setMobPick(null);
  }, [auction, role]);

  // 📌 2026-11-24 금액 칸이 아래 바에 늘 떠 있으므로, 매물이 바뀌면 앞 매물에 적어 둔 금액을 지운다
  const lotKey = auction?.current?.playerIdx ?? null;
  useEffect(() => { setBidInput(""); }, [lotKey]);

  // 입찰 강조는 1초 뒤 스스로 꺼진다 (애니메이션 길이와 맞춤)
  useEffect(() => {
    if (!bidFlash) return;
    const t = setTimeout(() => setBidFlash(null), 1000);
    return () => clearTimeout(t);
  }, [bidFlash]);

  // 📌 프로필 공개 화면은 '연출'이므로 잠시만 — 서버의 auction.reveal 은 계속 남아 있어
  //    그대로 두면 경매가 끝나도 무대에 공개 화면이 박혀 '경매 종료'가 나오지 않는다. (버그)
  useEffect(() => {
    const idx = auction?.reveal?.playerIdx;
    if (idx === null || idx === undefined) { setRevealFx(false); return; }
    if (revealSeen.current === idx) return; // 이미 보여준 공개는 다시 띄우지 않는다
    revealSeen.current = idx;
    setRevealFx(true);
    const t = setTimeout(() => setRevealFx(false), 9000);
    return () => clearTimeout(t);
  }, [auction?.reveal?.playerIdx]);

  // 디스코드 프로필 로드 (리더 + 공개된 선수)
  useEffect(() => {
    if (!auction) return;
    const ids = new Set<string>();
    auction.leaders.forEach((l: any) => { if (l.discordId) ids.add(l.discordId); });
    auction.players.forEach((p: any) => { if (p.revealed && p.discordId) ids.add(p.discordId); });
    ids.forEach((did) => {
      if (profiles[did]) return;
      fetch(`/api/discord-user?id=${did}`)
        .then((r) => r.json())
        .then((u) => { if (u.success) setProfiles((prev) => ({ ...prev, [did]: u })); })
        .catch(() => {});
    });
  }, [auction]); // eslint-disable-line

  // 접속 유저 디스코드 ID가 리더과 일치하면 자동으로 해당 리더 화면 지정
  useEffect(() => {
    if (!auction || autoRoleDone.current) return;
    const idx = myDiscordId ? auction.leaders.findIndex((l: any) => l.discordId && l.discordId === myDiscordId) : -1;
    if (idx >= 0) { setRole(String(idx)); autoRoleDone.current = true; }
    else if (!isAdmin && session) { setRole("spec"); autoRoleDone.current = true; } // 미등록 유저(유저 화면의 관리자 포함) → 관전자
  }, [auction, myDiscordId, session, isAdmin]);

  // 📌 진행자 조작(시간 관련)이 폴링(최대 1.5초)을 기다려 늦게 반영되던 문제 —
  //    서버가 성공을 돌려주면 같은 값을 로컬에도 즉시 반영한다. (서버 시각 기준 serverNow 사용)
  const patchAuction = (mutate: (a: any) => void) => {
    setAuction((prev: any) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      mutate(next);
      return next;
    });
  };

  const act = async (payload: any) => {
    try {
      const res = await fetch(`/api/auction/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!d.success && d.message) showToast(d.message);
      return d;
    } catch {
      showToast("서버 통신 오류");
      return { success: false };
    }
  };

  // 📌 입장 알림 — 세션당 1회만 전송
  useEffect(() => {
    if (!auction || status !== "authenticated" || !session?.user?.name) return;
    const key = `auctionJoined:${id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {}
    act({ action: "enter", userName: session.user.name });
  }, [auction ? id : null, status]); // eslint-disable-line

  const sendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = chatInput.trim();
    if (!msg) return;
    if (Date.now() - chatCooldown.current < 2000) { showToast("도배 방지: 2초에 한 번만 보낼 수 있어요"); return; }
    chatCooldown.current = Date.now();
    setChatInput("");
    const d = await act({ action: "chat", message: msg, userName: session?.user?.name, avatar: session?.user?.image || "" });
    // 📌 폴링(1.5초) 대기 없이 즉시 표시 — _id를 등록해 폴링 중복 방지
    if (d?.success && d.message?._id) {
      if (!chatIds.current.has(d.message._id)) {
        chatIds.current.add(d.message._id);
        sfxChatSend();
        setChat((prev) => [...prev, d.message].slice(-150));
        if (!lastChatAt.current || new Date(d.message.createdAt) > new Date(lastChatAt.current)) {
          lastChatAt.current = d.message.createdAt;
        }
      }
    } else if (d?.message && typeof d.message === "string") showToast(d.message);
  };

  // 📌 2026-10-04 로그인 전에 방 주소로 바로 들어오면 — 방 겉모습(Admit One)만 두고 로그인 창(경매 · 입장). 닫으면 경매장 목록으로
  //    (목록에서 누른 입장은 목록이 그 자리에서 창을 연다 — app/auction/page.tsx enter)
  useEffect(() => {
    if (status !== "unauthenticated") return;
    openLogin({ context: LOGIN_CTX.auction, onClose: () => router.replace("/auction") });
  }, [status, router]);

  if (status === "loading") return <div className="min-h-[60vh] flex items-center justify-center text-[#5a5a5a]">로딩 중...</div>;
  if (status === "unauthenticated" || !auction) return <div className="min-h-[60vh] flex items-center justify-center text-gray-700 text-xs font-black tracking-[0.3em] uppercase">Admit One</div>;

  // 📌 입장 권한: 관리자(진행자) / 등록된 리더 / 그 외 로그인 유저는 관전자로 입장
  //  · 실제 시점 판별은 아래 role 기반(isSpec/isThird) — 관리자는 시점을 자유 전환할 수 있다

  const S = auction.settings;
  const roleList: string[] = roleNames(S);
  const p1Role: string = phase1RoleOf(S);
  const totalSlots = totalSlotsFn(S);
  const roleColor = (name: string) => SLOT_PALETTE[Math.max(0, roleList.indexOf(name)) % SLOT_PALETTE.length];
  const invMode = S.assignMode === "inventory"; // 인벤토리 방식
  const revealFields: string[] = Array.isArray(S.reveal) ? S.reveal : ["mainPos", "subPos"];
  const cur = auction.current;
  const curPlayer = cur.playerIdx !== null ? auction.players[cur.playerIdx] : null;
  const curLeader = cur.leaderIdx !== null ? auction.leaders[cur.leaderIdx] : null;
  const myLeaderIdx = role === "host" || role === "spec" ? null : Number(role);
  roleRef.current = myLeaderIdx; // 폴링에서 참조 (스카우터 정보 수신용)
  const myLeader = myLeaderIdx !== null ? auction.leaders[myLeaderIdx] : null;
  // 📌 시점 — 제3자(진행자·관전자)는 모든 팀 프로필을 좌측 레일에, 리더는 본인 프로필을 중앙에 둔다
  const isSpec = role === "spec";
  const isThird = role === "host" || isSpec;
  const railLeaders: { l: any; li: number }[] = auction.leaders
    .map((l: any, li: number) => ({ l, li }))
    .filter(({ li }: any) => isThird || li !== myLeaderIdx);
  const timeLeft = cur.endsAt ? Math.max(0, Math.ceil((new Date(cur.endsAt).getTime() - (now + clockSkew.current)) / 1000)) : null;
  // 스카우터 타임 — 황금카드 연출 중에는 아직 시작 전이므로 설정값 그대로 표시
  const scoutLeftRaw = cur.scoutUntil ? Math.max(0, Math.ceil((new Date(cur.scoutUntil).getTime() - (now + clockSkew.current)) / 1000)) : 0;
  const scoutLeft = goldenFx ? Math.min(scoutLeftRaw, S.scoutSeconds || 7) : scoutLeftRaw;
  const strategyLeft = auction.strategyUntil ? Math.max(0, Math.ceil((new Date(auction.strategyUntil).getTime() - (now + clockSkew.current)) / 1000)) : 0;
  const assignLeft = auction.assignUntil ? Math.max(0, Math.ceil((new Date(auction.assignUntil).getTime() - (now + clockSkew.current)) / 1000)) : 0;

  // 📌 2026-11-22 준비 버튼 — 누르는 즉시 화면부터 바꾼다.
  //    예전에는 서버 응답만 기다리고 화면은 다음 폴링 때 바뀌었다(경매 시작 전엔 폴링이 느려 몇 초씩) → '안 눌린다'.
  //    실패하면 되돌린다. 그 사이 먼저 출발한 폴링 응답이 옛 값으로 덮지 않게 readyHold 로 잠깐 지킨다(폴링 쪽에서 읽는다).
  const toggleReady = async () => {
    if (!myLeader || myLeaderIdx === null || readyBusy.current) return;
    readyBusy.current = true;
    const idx = myLeaderIdx;
    const next = !myLeader.ready;
    readyHold.current = { idx, v: next, until: Date.now() + 4000 };
    patchAuction((a) => { if (a.leaders[idx]) a.leaders[idx].ready = next; });
    if (next) sfxAssign(); else sfxSelect();
    const d = await act({ action: "leader:ready", leaderIdx: idx, ready: next });
    if (!d?.success) {
      readyHold.current = null;
      patchAuction((a) => { if (a.leaders[idx]) a.leaders[idx].ready = !next; });
    }
    readyBusy.current = false;
  };

  // 📌 인벤토리 용량 — 기본 용량 + 인벤토리 플러스로 산 칸. 초과 소지 시 배정 전까지 입찰 불가
  const ALL_POS = "올 포지션"; // 리더 포지션 특수값 — 슬롯 미차지, 리더 카드로 남는다
  const invPlusCost = S.invPlusCost ?? 5000;
  // 낙찰 후 뒤늦게 쓰는 스카우터 — 황금카드(올 포지션)는 전용 가격
  const ownedScoutCostOf = (pl: any) => (pl?.isAllPos ? (S.ownedGoldenScoutCost ?? 4900) : (S.ownedScoutCost ?? 2900));
  const invCapOf = (l: any) => Math.max(1, (S.invCapacity ?? 1) + (l?.invExtra || 0));
  const invPlusUsed = (l: any) => (l?.invExtra || 0) >= 1; // 팀당 1회
  const myInvCap = myLeader ? invCapOf(myLeader) : 1;
  const myInvCount = myLeader?.inventory?.length || 0;
  const invOverCap = !!(myLeader && invMode && myInvCount > myInvCap);

  // 📱 모바일 하단 독의 높이 — 미니 채팅 버튼을 그 위에 띄우기 위해 계산
  //   ⚠️ 인벤토리 초과 시에는 입찰 UI 를 아예 띄우지 않는다 (서버도 403 으로 거부한다)
  // 내 줄 66 + 입찰 칸 122(매물이 올라온 동안) + 슬롯 서랍 54 (+ 대기 중 인벤토리 경고 58)
  const bidZoneOn = !!(curPlayer && myLeader && auction.status === "진행중"); // 아래 바에 입찰 칸이 있는 동안
  const bottomBarH = (myLeader ? 66 : 0) + (bidZoneOn ? 122 : 0) + (myLeader && slotsOpen ? 54 : 0) + (invOverCap && !curPlayer ? 58 : 0);

  const pa = auction.pendingAssign;
  const hasPending = pa && pa.playerIdx !== null && pa.playerIdx !== undefined;
  const pendingPlayer = hasPending ? auction.players[pa.playerIdx] : null;
  const pendingLeader = hasPending ? auction.leaders[pa.leaderIdx] : null;
  const iAmAssigner = hasPending && (role === "host" || myLeaderIdx === pa.leaderIdx);
  const isMyPending = hasPending && myLeaderIdx === pa.leaderIdx;

  const po = auction.pendingOverflow;
  const hasOverflow = po && po.leaderIdx !== null && po.leaderIdx !== undefined;
  const overflowLeader = hasOverflow ? auction.leaders[po.leaderIdx] : null;
  const isMyOverflow = hasOverflow && myLeaderIdx === po.leaderIdx;

  const revealPlayer = auction.reveal?.playerIdx !== null && auction.reveal?.playerIdx !== undefined ? auction.players[auction.reveal.playerIdx] : null;
  const revealProfile = revealPlayer?.discordId ? profiles[revealPlayer.discordId] : null;

  // 📌 올 포지션 매물이 무대에 올라와 있는지 — 무대 배경을 골드 그라데이션으로 전환
  const isGoldenLot = !!curPlayer?.isAllPos;
  const basePrice = curPlayer?.isAllPos ? S.goldenBasePrice : S.basePrice;
  const nextMinBid = cur.leaderIdx === null ? basePrice : cur.price + S.minIncrement;

  const slotFilled = (leader: any, slot: string) => leader.roster.filter((r: any) => r.slot === slot).length;
  const slotLimitOf = (slot: string) => slotLimitOfFn(S, slot);
  // 포지션은 낙찰/프로필 공개 후에도 비공개 — 스카우터 사용자 · 진행자 · 경매 종료 시에만 공개
  // 스카우터로 공개되는 정보 문자열 (게임 reveal 설정 기반)
  //  · 황금카드(올 포지션)는 포지션 개념이 없으므로 모스트만 공개
  const revealInfo = (p: any) => {
    const ch = (p.mostChampions || []).filter(Boolean).map((x: string) => String(x).replace(/ /g, "\u00a0"));
    if (p.isAllPos) return ch.length ? `모스트 ${ch.join("  ·  ")}` : "공개 정보 없음";
    const parts: string[] = [];
    if (revealFields.includes("mainPos")) parts.push(`주 ${p.mainPos ? roleAbbr(p.mainPos) : "?"}`);
    if (revealFields.includes("subPos")) parts.push(`부 ${p.subPos ? roleAbbr(p.subPos) : "-"}`);
    if (revealFields.includes("champions") && ch.length) parts.push(`모스트 ${ch.join("  ·  ")}`);
    return parts.join(" / ");
  };
  // 📌 스카우터 공개 정보를 항목별로 — 무대에서 큰 글씨로 나눠 보여주기 위한 구조화 버전
  const revealParts = (p: any): { l: string; v: string; pos?: string }[] => {
    const ch = (p.mostChampions || []).filter(Boolean).map((x: string) => String(x).replace(/ /g, "\u00a0"));
    if (p.isAllPos) return [{ l: "모스트", v: ch.length ? ch.join(" · ") : "없음" }];
    const out: { l: string; v: string; pos?: string }[] = [];
    if (revealFields.includes("mainPos")) out.push({ l: "주 포지션", v: p.mainPos ? roleAbbr(p.mainPos) : "?", pos: p.mainPos || "" });
    if (revealFields.includes("subPos")) out.push({ l: "부 포지션", v: p.subPos ? roleAbbr(p.subPos) : "-", pos: p.subPos || "" });
    if (revealFields.includes("champions")) out.push({ l: "모스트", v: ch.length ? ch.join(" · ") : "없음" });
    return out;
  };
  // 선수별 스카우터 비용 (황금카드 전용가)
  const scoutCostOf = (p: any) => (p?.isAllPos ? (S.goldenScoutCost ?? 4000) : S.scoutCost);
  const canSeePos = (p: any) =>
    role === "host" || auction.status === "종료" || (myLeaderIdx !== null && p.scoutedBy.includes(myLeaderIdx));
  // 리더에게 익명 처리: 대기/경매중이 아닌 선수만 정보 공개 (호명 중엔 메인 카드에 표시)
  const isHiddenFor = (p: any) => role !== "host" && (p.status === "대기" || p.status === "배정중");

  const emptySlotsOf = (leader: any) => totalSlots - leader.roster.length;
  const allinMax = myLeader ? myLeader.points - Math.max(0, emptySlotsOf(myLeader) - 1) * S.basePrice : 0;

  const doBid = async (amount: number) => {
    if (myLeaderIdx === null) { showToast("입찰하려면 상단에서 리더 역할을 선택하세요"); return; }
    // ⚠️ 인벤토리 초과 중에는 어떤 경로로도 입찰이 나가지 않게 한다 (서버 403 과 이중 방어)
    if (invOverCap) { showToast(`인벤토리가 가득 찼습니다 (${myInvCount}/${myInvCap}) — 선수를 배정한 뒤 입찰할 수 있습니다`); return; }
    if (myLeader && amount > myLeader.points) { showToast(`보유 Point가 부족합니다. (보유 ${myLeader.points.toLocaleString()} Point)`); return; }
    const d = await act({ action: "bid", leaderIdx: myLeaderIdx, playerIdx: cur.playerIdx, amount });
    // 📌 폴링 지연 동안 타이머가 짧게 보이는 문제 방지 — 성공 즉시 로컬 반영
    if (d?.success) {
      sfxBid(); // 누른 즉시 소리 (폴링을 기다리면 연속 입찰 때 소리가 밀리거나 한 번만 난다)
      setAuction((prev: any) => {
        if (!prev || prev.current?.playerIdx === null) return prev;
        const next = structuredClone(prev);
        next.current.price = amount;
        next.current.leaderIdx = myLeaderIdx;
        next.current.isAllin = false; // 직전 올인 뒤 일반 입찰이면 '올인' 표기를 지운다
        next.current.endsAt = new Date(serverNow() + (next.settings.timerSeconds || 15) * 1000).toISOString();
        return next;
      });
    } else if (d?.message) showToast(d.message);
  };

  // 직접 입력 입찰: 입찰 단위로 자동 보정 + Enter 지원
  const submitDirectBid = () => {
    if (invOverCap) { showToast(`인벤토리가 가득 찼습니다 (${myInvCount}/${myInvCap}) — 선수를 배정한 뒤 입찰할 수 있습니다`); return; }
    const raw = Number(bidInput);
    if (!raw) return;
    const snapped = Math.floor(raw / S.minIncrement) * S.minIncrement; // 입찰 단위로 내림 보정
    if (snapped !== raw) showToast(`입찰 단위(${S.minIncrement.toLocaleString()} Point)에 맞춰 ${snapped.toLocaleString()} Point로 보정되었습니다`);
    if (snapped <= (cur.leaderIdx === null ? basePrice - 1 : cur.price)) { showToast(`${nextMinBid.toLocaleString()} Point 이상 입력해주세요`); return; }
    doBid(snapped);
    setBidInput("");
  };

  // 스카우터 사용 → 성공 시 게임식 결과 연출
  // 스카우터 실행 — 경매 중(scout)과 낙찰 후(scout:owned)가 결과 처리는 같다.
  //  차감 금액은 서버가 응답한 cost 를 그대로 쓴다 (규칙이 한 곳에만 있게).
  const runScouter = async (targetIdx: number, owned = false) => {
    if (myLeaderIdx === null || targetIdx === null || targetIdx === undefined) return;
    const target = auction.players[targetIdx];
    if (!target) return;
    const d = await act({ action: owned ? "scout:owned" : "scout", leaderIdx: myLeaderIdx, playerIdx: targetIdx });
    if (d.success) {
      sfxScout();
      // 📌 공개 정보는 서버 응답에서만 수신 (다른 리더에게는 전송되지 않음)
      const rv = d.reveal || {};
      const rows: { l: string; v: string; pos?: string }[] = [];
      const champs = (rv.mostChampions || []).filter(Boolean);
      if (target.isAllPos) {
        // 황금카드 — 모스트만 공개
        rows.push({ l: "모스트 챔피언", v: champs.length ? champs.join("  ·  ") : "없음" });
      } else {
        if (revealFields.includes("mainPos")) rows.push({ l: "주 포지션", v: rv.mainPos ? roleAbbr(rv.mainPos) : "?", pos: rv.mainPos || "" });
        if (revealFields.includes("subPos")) rows.push({ l: "부 포지션", v: rv.subPos ? roleAbbr(rv.subPos) : "없음", pos: rv.subPos || "" });
        if (revealFields.includes("champions")) rows.push({ l: "모스트 챔피언", v: champs.length ? champs.join("  ·  ") : "없음" });
      }
      const tName = target.isAllPos ? "올 포지션 선수" : target.alias;
      pushNotice({ kind: "scout", title: `스카우터 — ${tName}`, rows });
      // 결과는 즉시 팝업으로 보여주고(자동 소멸), 기록은 알림함에 남는다
      setScoutFx({ name: tName, rows });
      setTimeout(() => setScoutFx(null), 5500);
      // 📌 즉시 반영 (폴링 지연 동안 버튼 잔존/포인트 미차감/포지션 미표시 방지)
      setAuction((prev: any) => {
        if (!prev) return prev;
        const next = structuredClone(prev);
        const p = next.players[targetIdx];
        if (p && !p.scoutedBy.includes(myLeaderIdx)) p.scoutedBy.push(myLeaderIdx);
        // 서버에서 받은 공개 정보를 내 화면 상태에 반영
        if (p) { p.mainPos = rv.mainPos || ""; p.subPos = rv.subPos || ""; p.mostChampions = rv.mostChampions || []; }
        const l = next.leaders[myLeaderIdx];
        if (l) l.points = Math.max(0, l.points - (d.cost ?? 0));
        return next;
      });
    } else if (d?.message) showToast(d.message);
  };

  const useScouter = () => runScouter(cur.playerIdx as number, false);

  // 로스터 이름 — 프로필이 공개된 선수는 실제 디스코드 이름으로 동기화
  //  · 황금카드(올포지션)는 공개 전까지 정체를 숨김 (인벤토리 표기와 일치)
  const rosterName = (l: any, r: any) => {
    if (r.playerIdx === -1) return l.name;
    const p = auction.players[r.playerIdx];
    if (p?.revealed && p.discordId && profiles[p.discordId]) return profiles[p.discordId].globalName;
    if (p?.revealed) return p.alias;
    if (p?.isAllPos) return "올 포지션 선수";
    return p?.alias;
  };

  // ── 리더 슬롯 보드 (배정/오버플로우 인라인 처리) ──
  const SlotBoard = ({ leader, leaderIdx, big }: { leader: any; leaderIdx: number; big?: boolean }) => {
    const assigning = hasPending && pa.leaderIdx === leaderIdx && (role === "host" || myLeaderIdx === leaderIdx);
    const overflowing = hasOverflow && po.leaderIdx === leaderIdx && (role === "host" || myLeaderIdx === leaderIdx);
    const isGoldenAssign = assigning && pendingPlayer?.isAllPos;

    // ── 큰 보드 (내 팀) ──
    // 📌 2026-11-22 상대 로스터 표와 같은 결로 — 칸 머리는 회색 약자 + 아래 선, 칸 사이 세로선 없음, 사진 + 이름 + 가격.
    //    배정 · 이동 동작은 그대로 둔다(여기에 배정 · 초과 배정 · 이곳으로 이동).
    if (big) {
      return (
        <div className="auc-slots" style={{ "--mx-n": roleList.length } as React.CSSProperties}>
          {roleList.map((slot) => {
            const limit = slotLimitOf(slot);
            const entries = leader.roster.map((r: any, ri: number) => ({ r, ri })).filter(({ r }: any) => r.slot === slot);
            const emptyCount = Math.max(0, limit - entries.length);
            const canAssignHere = assigning && (entries.length < limit || isGoldenAssign);
            const isOverflowSlot = overflowing && po.slot === slot;
            return (
              <div key={slot} className="min-w-0">
                <div className={`flex items-baseline justify-between px-1 py-2.5 border-b ${isOverflowSlot ? "border-[#b45309]" : "border-[#e6e6e7]"}`}>
                  <span className={`text-[11px] font-bold ${isOverflowSlot ? "text-[#b45309]" : "text-[#b0b0b0]"}`}>{roleAbbr(slot)}</span>
                  <span className="text-[11px] font-bold text-[#b0b0b0] tabular-nums">{entries.length}/{limit}</span>
                </div>

                {entries.map(({ r, ri }: any) => {
                  const movable = isOverflowSlot && !r.golden && r.playerIdx !== -1;
                  const selected = moveFrom === ri;
                  const p = r.playerIdx >= 0 ? auction.players[r.playerIdx] : null;
                  const pp = r.playerIdx === -1 ? (leader.discordId ? profiles[leader.discordId] : null) : p?.revealed && p?.discordId ? profiles[p.discordId] : null;
                  const nm = rosterName(leader, r) || "";
                  return (
                    <button
                      key={ri}
                      type="button"
                      disabled={!movable}
                      onClick={() => movable && setMoveFrom(selected ? null : ri)}
                      className={`w-full text-left flex items-center gap-2.5 px-1 py-2.5 border-b border-[#f0f0f1] transition-colors ${selected ? "bg-[#fff5f5]" : movable ? "bg-[#fff8ee] animate-pulse cursor-pointer" : "cursor-default"}`}
                    >
                      {pp ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={pp.avatarUrl} alt="" className="w-8 h-8 rounded-[9px] object-cover bg-[#ebebec] shrink-0" />
                      ) : (
                        <span className="w-8 h-8 rounded-[9px] bg-[#ebebec] shrink-0 flex items-center justify-center text-[12px] font-extrabold text-[#8e8e8e]">{nm[0]}</span>
                      )}
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span className={`text-[13px] font-bold auc-wrap ${r.golden ? "text-[#b45309]" : "text-[#131313]"}`}>{nm}</span>
                          {r.playerIdx === -1 && <span className="shrink-0 text-[10px] font-bold text-[#b0b0b0]">리더</span>}
                          {r.golden && <span className="shrink-0 text-[10px] font-bold text-[#b45309]">ALL</span>}
                        </span>
                        <span className="block text-[11px] font-bold text-[#8e8e8e] tabular-nums leading-tight">
                          {r.playerIdx === -1 ? " " : `${r.price.toLocaleString()} Pt`}
                        </span>
                      </span>
                    </button>
                  );
                })}

                {Array.from({ length: emptyCount }).map((_, ei) => (
                  <button
                    key={`e${ei}`}
                    type="button"
                    disabled={!canAssignHere}
                    onClick={() => canAssignHere && act({ action: "assignSlot", slot, byLeaderIdx: myLeaderIdx })}
                    /* 빈 칸 높이 = 채워진 칸 높이 — 한 명 배정될 때마다 아래가 밀리지 않게 */
                    className={`w-full text-left px-1 h-[53px] flex items-center border-b border-[#f0f0f1] transition-colors ${canAssignHere ? "bg-[#fff5f5] animate-pulse cursor-pointer hover:bg-[#ffe9e9]" : ""}`}
                  >
                    <span className={`text-[12px] font-bold ${canAssignHere ? "text-[#e03131]" : "text-[#cfcfcf]"}`}>{canAssignHere ? "여기에 배정" : "—"}</span>
                  </button>
                ))}

                {/* 황금카드: 꽉 찬 슬롯에도 배정 */}
                {isGoldenAssign && emptyCount === 0 && (
                  <button type="button" onClick={() => act({ action: "assignSlot", slot, byLeaderIdx: myLeaderIdx })} className="w-full text-left px-1 h-[53px] flex items-center border-b border-[#f0f0f1] bg-[#fff8ee] hover:bg-[#fdefd9] transition-colors">
                    <span className="text-[12px] font-bold text-[#b45309]">초과 배정</span>
                  </button>
                )}
                {/* 오버플로우 이동 대상 */}
                {overflowing && moveFrom !== null && slot !== po.slot && (!p1Role || slot !== p1Role) && entries.length < limit && (
                  <button
                    type="button"
                    onClick={async () => { const d = await act({ action: "moveSlot", rosterIdx: moveFrom, toSlot: slot, byLeaderIdx: myLeaderIdx }); if (d.success) { sfxAssign(); setMoveFrom(null); showToast(`[${slot}] 슬롯으로 이동했습니다`); } }}
                    className="w-full text-left px-1 h-[53px] flex items-center border-b border-[#f0f0f1] bg-[#eef8f1] animate-pulse hover:bg-[#e0f2e6] transition-colors"
                  >
                    <span className="text-[12px] font-bold text-[#128a4a]">이곳으로 이동</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      );
    }

    // ── 컴팩트 보드 (좌측 레일) — 한 포지션 = 한 줄 ──
    // 📌 2026-11-22 팀 팝업 안 목록 — 얇은 선 줄 (ARCTIC 상세의 재고 · 구매 제한 줄처럼)
    return (
      <div>
        {roleList.map((slot) => {
          const limit = slotLimitOf(slot);
          const entries = leader.roster.map((r: any, ri: number) => ({ r, ri })).filter(({ r }: any) => r.slot === slot);
          const emptyCount = Math.max(0, limit - entries.length);
          const canAssignHere = assigning && (entries.length < limit || isGoldenAssign);
          const isOverflowSlot = overflowing && po.slot === slot;
          return (
            <div key={slot} className={`flex items-center gap-3 py-2.5 border-b border-[#f0f0f1] last:border-b-0 ${isOverflowSlot ? "bg-[#fff4e6] -mx-2 px-2 rounded-[10px]" : ""}`}>
              <span className={`shrink-0 w-10 text-[11px] font-bold ${isOverflowSlot ? "text-[#b45309]" : "text-[#8e8e8e]"}`}>{roleAbbr(slot)}</span>
              <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1">
                {entries.map(({ r, ri }: any) => {
                  const movable = isOverflowSlot && !r.golden;
                  const selected = moveFrom === ri;
                  return (
                    <button
                      key={ri}
                      type="button"
                      disabled={!movable}
                      onClick={() => movable && setMoveFrom(selected ? null : ri)}
                      className={`min-w-0 text-left text-[12px] font-bold transition-colors ${selected ? "text-[#131313] underline decoration-[#e91e3f] decoration-2 underline-offset-2" : movable ? "text-[#b45309] underline decoration-dotted underline-offset-2 animate-pulse cursor-pointer" : r.golden ? "text-[#b45309] cursor-default" : "text-[#131313] cursor-default"}`}
                    >
                      <span className="auc-wrap">{rosterName(leader, r)}</span>
                      {r.playerIdx === -1 && <span className="ml-1 text-[8px] font-black text-[#5a5a5a]">리더</span>}
                      {r.golden && <span className="ml-1 text-[8px] font-black text-[#b45309]">ALL</span>}
                    </button>
                  );
                })}
                {Array.from({ length: emptyCount }).map((_, ei) => (
                  <button
                    key={`e${ei}`}
                    type="button"
                    disabled={!canAssignHere}
                    onClick={() => canAssignHere && act({ action: "assignSlot", slot, byLeaderIdx: myLeaderIdx })}
                    className={`text-[11px] font-bold transition-colors ${canAssignHere ? "text-[#e03131] animate-pulse cursor-pointer hover:text-[#131313]" : "text-[#c8c8c8]"}`}
                  >
                    {canAssignHere ? "여기에 배정" : "—"}
                  </button>
                ))}
                {isGoldenAssign && emptyCount === 0 && (
                  <button type="button" onClick={() => act({ action: "assignSlot", slot, byLeaderIdx: myLeaderIdx })} className="text-[10px] font-black tracking-wider text-[#b45309] hover:text-[#b45309] transition-colors">초과 배정</button>
                )}
                {/* 오버플로우: 이동 대상 슬롯 선택 (선경매 포지션으로는 이동 불가 → 표시 안 함) */}
                {overflowing && moveFrom !== null && slot !== po.slot && (!p1Role || slot !== p1Role) && entries.length < limit && (
                  <button
                    type="button"
                    onClick={async () => { const d = await act({ action: "moveSlot", rosterIdx: moveFrom, toSlot: slot, byLeaderIdx: myLeaderIdx }); if (d.success) { sfxAssign(); setMoveFrom(null); showToast(`[${slot}] 슬롯으로 이동했습니다`); } }}
                    className="text-[10px] font-black tracking-wider text-emerald-600 hover:text-emerald-300 animate-pulse transition-colors"
                  >
                    이곳으로 이동
                  </button>
                )}
              </div>
              <span className="shrink-0 text-[10px] font-bold text-[#b0b0b0] tabular-nums">{entries.length}/{limit}</span>
            </div>
          );
        })}
      </div>
    );
  };


  // 📌 초과 배정으로 밀려난 대상이 '리더 본인'이면 인벤토리로 보낼 수 없다 →  그 자리에서 바로 포지션 재지정
  const LeaderPosPicker = ({ leaderIdx }: { leaderIdx: number }) => {
    if (!hasOverflow || po.leaderIdx !== leaderIdx) return null;
    const leader = auction.leaders[leaderIdx];
    const selfEntry = leader.roster.find((r: any) => r.playerIdx === -1);
    if (!selfEntry || selfEntry.slot !== po.slot) return null;
    const options = roleList.filter(
      (s) => s !== po.slot && (!p1Role || s !== p1Role) && leader.roster.filter((r: any) => r.slot === s).length < slotLimitOf(s)
    );
    return (
      <div className="mt-2.5 pt-2.5 border-t border-[#b45309]/30">
        <p className="text-[10px] font-black text-[#b45309] mb-2">
          <b className="text-[#131313]">{leader.name}</b> 리더 본인이 [{po.slot}] 에 있습니다 — 옮길 포지션을 바로 선택하세요
        </p>
        {options.length === 0 ? (
          <p className="text-[10px] font-bold text-[#5a5a5a]">빈 포지션이 없습니다. 진행자에게 문의해주세요.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {options.map((s) => (
              <button
                key={s}
                onClick={async () => {
                  const d = await act({ action: "overflow:leaderPos", leaderIdx, position: s, byLeaderIdx: myLeaderIdx });
                  if (d?.success) { sfxAssign(); setMoveFrom(null); showToast(`본인 포지션을 [${s}] 로 지정했습니다`); }
                  else showToast(d?.message || "포지션 지정에 실패했습니다");
                }}
                className={`px-3 py-1.5 text-[11px] font-black border transition-colors ${roleColor(s).text} border-[#dcdcdc] hover:border-[#131313] hover:bg-[#f2f2f2]`}
              >
                {roleAbbr(s)}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  // 📌 보유 선수(인벤토리) 행 — 팀 레일 펼침과 모바일 팀 프로필에서 함께 쓴다
  const invRows = (l: any) => {
    const inv = l.inventory || [];
    if (inv.length === 0) return <p className="py-2 text-[10px] font-bold text-gray-700">비어 있음</p>;
    return inv.map((c: any, ci: number) => {
      const cp = auction.players[c.playerIdx];
      const cHidden = cp ? isHiddenFor(cp) : true;
      const cProf = cp?.revealed && cp.discordId ? profiles[cp.discordId] : null;
      return (
        <div key={ci} className="flex items-center gap-3 py-2.5 border-b border-[#f0f0f1] last:border-b-0">
          <span className={`shrink-0 w-8 h-8 rounded-[9px] flex items-center justify-center overflow-hidden ${c.golden ? "bg-[#b45309]/[0.12]" : "bg-[#f4f4f5]"}`}>
            {cProf ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cProf.avatarUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <svg viewBox="0 0 64 58" className={`w-3.5 h-3.5 ${c.golden ? "fill-[#b45309]/60" : "fill-[#131313]/20"}`} aria-hidden="true"><circle cx="32" cy="16" r="13" /><path d="M32 32c14.4 0 26 9.6 26 21.4V58H6v-4.6C6 41.6 17.6 32 32 32z" /></svg>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className={`block text-[13px] font-bold auc-wrap leading-tight ${c.golden ? "text-[#b45309]" : cHidden ? "text-[#8e8e8e]" : "text-[#131313]"}`}>
              {cHidden ? "비공개" : cProf ? cProf.globalName : cp?.alias}
            </span>
            {!cHidden && cp && (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold text-[#8e8e8e] leading-tight mt-0.5">
                {c.golden ? <span>올 포지션</span> : <><span>최고 {cp.peakTier || "?"}</span><span>현재 {cp.currentTier || "?"}</span></>}
                {canSeePos(cp) && revealParts(cp).map((x: any, xi: number) => <span key={xi}>{x.v}</span>)}
              </span>
            )}
          </span>
          <span className="shrink-0 text-[12px] font-bold text-[#131313] tabular-nums">{c.price?.toLocaleString()}</span>
        </div>
      );
    });
  };

  // 📌 2026-11-22 상대 로스터 표 — 왼쪽 세로 레일을 없애고 무대 바로 아래(모바일은 무대 아래)에 둔다.
  //    리더가 입찰 중에 제일 궁금한 건 '상대가 뭘 가졌나'다. 팀을 세로로 쌓고 눌러 펼치게 하면 팀끼리 같은 포지션을
  //    나란히 비교할 수 없었다 → 줄 = 팀, 칸 = 포지션인 표 한 장. 지금 매물의 포지션 열이 켜진다.
  //    ⚠️ 매물 포지션은 스카우터 전에는 비공개다 — canSeePos 일 때만 열을 켠다(안 그러면 표가 정보를 흘린다).
  //    줄을 누르면 그 팀 팝업(배치도 · 배정 · 보유 카드 · 진행자 도구 — 레일에 있던 기능 전부), 「보유」 는 인벤토리 팝업.
  //    칸 폭은 --mx-n(포지션 수)로 — Tailwind v4 는 임의 grid-template 클래스가 안 먹어 AuctionStyles 의 .auc-mx-row 가 맡는다.
  // ── 📌 2026-11-22 무대 부품 (운영자 C안 「왼쪽 매물 기둥 고정」) ──
  //    PC: 왼쪽 기둥 = 매물(이름 · 티어 · 스카우터 결과 · 스카우터 단추), 가운데 = 시간 막대 · 가격 · 최근 입찰 · 입찰 판
  //    모바일은 같은 부품을 위에서 아래로 쌓는다. 영문 머리(ON THE BLOCK · TOP BID · SEC) · 점선 · 흐린 빛은 걷었다
  const lotTotal = scoutLeft > 0 ? (S.scoutSeconds || 7) : (S.timerSeconds || 15);
  const lotLeft = scoutLeft > 0 ? scoutLeft : timeLeft;
  const lotState: "scout" | "strategy" | "closed" | "live" | null = !curPlayer ? null : scoutLeft > 0 ? "scout" : strategyLeft > 0 ? "strategy" : timeLeft === 0 ? "closed" : "live";
  const lotUrgent = lotState === "live" && lotLeft !== null && lotLeft <= 5;
  const lotPct = lotLeft === null ? 100 : Math.max(0, Math.min(100, (lotLeft / Math.max(1, lotTotal)) * 100));
  // 📌 2026-11-22 운영자 "페이즈 없애고 스카우터 타임 · 입찰 중 이런 거 알약 말고" — 페이즈 알약은 뺐고, 상태는 색 점 + 글자(입찰 중만 점이 뛴다)
  const lotStateOf = lotState === "scout" ? { t: "스카우터 타임", c: "text-[#131313]", d: "bg-[#131313]" }
    : lotState === "strategy" ? { t: "전략 타임", c: "text-[#2563eb]", d: "bg-[#2563eb]" }
    : lotState === "closed" ? { t: "입찰 마감", c: "text-[#8e8e8e]", d: "bg-[#c8c8c8]" }
    : { t: "입찰 중", c: "text-[#e03131]", d: "bg-[#e03131]" };
  const stageChips = curPlayer ? (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {isGoldenLot && <span className="text-[13px] font-extrabold text-[#b45309]">올 포지션</span>}
      <span className={`flex items-center gap-2 text-[13px] font-extrabold ${lotStateOf.c}`}>
        <span className="relative flex w-2 h-2">
          {lotState === "live" && <span className={`absolute inset-0 rounded-full ${lotStateOf.d} animate-ping opacity-60`} />}
          <span className={`relative w-2 h-2 rounded-full ${lotStateOf.d}`} />
        </span>
        {lotStateOf.t}
      </span>
    </span>
  ) : null;
  // 시간 막대 — 남은 시간만큼 줄어든다(스카우터 타임은 먹색, 올 포지션은 금색)
  const stageBar = (
    <div className="h-1 rounded-full bg-[#f0f0f1] overflow-hidden">
      <div
        className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${lotState === "scout" ? "bg-[#131313]" : isGoldenLot ? "bg-[#d97706]" : lotState === "live" ? "bg-[#e03131]" : "bg-[#d4d4d4]"}`}
        style={{ width: `${curPlayer ? lotPct : 0}%` }}
      />
    </div>
  );
  const stageTimer = (cls = "text-[40px]") => (lotLeft === null || !curPlayer ? null : (
    <span className={`flex items-baseline gap-0.5 shrink-0 ${lotUrgent ? "animate-pulse" : ""}`}>
      <span className={`${cls} font-extrabold tabular-nums leading-none tracking-[-0.02em] ${lotUrgent ? "text-[#e03131]" : "text-[#131313]"}`}>{lotLeft}</span>
      <span className="text-[14px] font-bold text-[#8e8e8e]">초</span>
    </span>
  ));
  // 매물 정보 줄 — 티어(황금은 비공개) · 스카우터 결과(안 썼으면 같은 이름표에 「미확인」)
  const lotRows: { l: string; v: string; dim?: boolean; gold?: boolean }[] = !curPlayer ? [] : (() => {
    const out: { l: string; v: string; dim?: boolean; gold?: boolean }[] = [];
    if (curPlayer.isAllPos) { out.push({ l: "티어", v: "비공개", dim: true }); out.push({ l: "슬롯", v: "자유 배정", gold: true }); }
    else { out.push({ l: "최고 티어", v: curPlayer.peakTier || "?" }); out.push({ l: "현재 티어", v: curPlayer.currentTier || "?" }); }
    const parts = revealParts(curPlayer);
    if (canSeePos(curPlayer)) parts.forEach((r) => out.push({ l: r.l, v: r.v, gold: !!curPlayer.isAllPos }));
    else if (!curPlayer.isAllPos || curPlayer.hasMost) parts.forEach((r) => out.push({ l: r.l, v: "미확인", dim: true }));
    return out;
  })();
  // 📌 2026-11-28 0초가 되면(카운트다운 끝) 스카우터 단추를 거둔다 — 서버도 같은 기준으로 막는다
  const canScoutNow = !!(curPlayer && myLeader && auction.status === "진행중" && myLeaderIdx !== null && timeLeft !== 0 && !curPlayer.scoutedBy.includes(myLeaderIdx) && (!curPlayer.isAllPos || curPlayer.hasMost));
  const scouterBtn = (onWhite = false) => (canScoutNow && curPlayer ? (
    <button
      onClick={() => setConfirmCfg({ title: "스카우터 사용", message: `${scoutCostOf(curPlayer).toLocaleString()} Point를 사용하여 이 선수의 ${curPlayer.isAllPos ? "모스트 챔피언" : revealFields.includes("champions") ? "주 포지션·모스트 챔피언" : "주/부 포지션"}을(를) 확인합니다.`, confirmLabel: "사용", onConfirm: useScouter })}
      className={`auc-press w-full h-11 flex items-center justify-center gap-2 rounded-[12px] text-[13px] font-bold text-[#131313] transition-colors ${onWhite ? "bg-[#f4f4f5] active:bg-[#ebebec]" : "bg-white hover:bg-[#fafafa]"}`}
    >
      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.2} stroke="currentColor" className="w-4 h-4 shrink-0 text-[#8e8e8e]"><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" /></svg>
      스카우터
      <span className="tabular-nums text-[#6b6b6b]">{scoutCostOf(curPlayer).toLocaleString()} Pt</span>
    </button>
  ) : null);
  // 📌 최근 입찰 — 서버가 남기는 경매 로그(「이름 입찰 27,100 Point」)를 이번 호명 뒤로만 거꾸로 읽는다. 서버는 그대로
  const bidHist: { name: string; price: number; t: number }[] = (() => {
    if (!curPlayer) return [];
    const out: { name: string; price: number; t: number }[] = [];
    const lg = auction.log || [];
    for (let i = lg.length - 1; i >= 0 && out.length < 4; i--) {
      const m = String(lg[i]?.msg || "");
      if (/ 호명 \(시작가 /.test(m)) break;
      const mm = m.match(/^(.*) (입찰|올인) ([\d,]+) Point$/);
      if (mm) out.push({ name: mm[1], price: Number(mm[3].replace(/,/g, "")), t: new Date(lg[i].t).getTime() });
    }
    return out;
  })();
  const agoOf = (t: number) => { const s = Math.max(0, Math.round((now + clockSkew.current - t) / 1000)); return s < 3 ? "방금" : s < 60 ? `${s}초 전` : `${Math.floor(s / 60)}분 전`; };
  const leaderAv = (l: any, cls: string) => {
    const p = l?.discordId ? profiles[l.discordId] : null;
    // eslint-disable-next-line @next/next/no-img-element
    return p ? <img src={p.avatarUrl} alt="" className={`${cls} object-cover bg-[#ebebec] shrink-0`} />
      : <span className={`${cls} shrink-0 flex items-center justify-center bg-[#f4f4f5] text-[#6b6b6b] font-extrabold`}>{l?.name?.[0] || "?"}</span>;
  };
  const priceBlock = (mobile = false, rows = true) => (!curPlayer ? null : (
    <div className="min-w-0 flex-1">
      <p className="flex items-center gap-1.5 text-[13px] font-bold text-[#8e8e8e]">
        {cur.leaderIdx === null ? "시작가" : "현재 최고가"}
        {cur.isAllin && cur.leaderIdx !== null && <span className="text-[11px] font-bold px-2 py-[1px] rounded-full bg-[#fff0f0] text-[#e03131]">올인</span>}
      </p>
      <p className={`${mobile ? "text-[44px]" : "text-[56px]"} font-extrabold tabular-nums tracking-[-0.04em] leading-[1.05] mt-1 ${isGoldenLot ? "text-[#b45309]" : "text-[#e03131]"}`}>
        {/* 매물이 바뀌면 새로 센다(앞 매물 값에서 내려오지 않게) */}
        <CountNum key={cur.playerIdx ?? "none"} value={cur.leaderIdx === null ? basePrice : cur.price} />
        <span className="text-[15px] font-bold text-[#8e8e8e] tracking-normal ml-1.5">Point</span>
      </p>
      {/* 첫 입찰 전에도 줄 자리를 잡아 둔다 — 이 줄이 생길 때 아래가 튀지 않게 */}
      <div className="h-8 mt-2 flex items-center gap-2 min-w-0">
        {curLeader && (
          <>
            {leaderAv(curLeader, "w-7 h-7 rounded-[9px] text-[12px]")}
            <span className="text-[15px] font-extrabold text-[#131313] auc-wrap">{curLeader.name}</span>
            {cur.leaderIdx === myLeaderIdx
              ? <span className="shrink-0 text-[11px] font-bold px-2 py-[2px] rounded-full bg-[#eef8f1] text-[#128a4a]">내 입찰</span>
              : <span className="shrink-0 text-[11px] font-bold text-[#e03131]">최고가</span>}
          </>
        )}
      </div>
      {rows && bidHist.length > 1 && (
        <div className="mt-1.5">
          {bidHist.slice(1, mobile ? 3 : 4).map((b, i) => {
            const bl = auction.leaders.find((x: any) => x.name === b.name);
            return (
              <div key={`${b.t}-${i}`} className="flex items-center gap-2 py-[5px] text-[13px] font-bold text-[#6b6b6b]">
                {leaderAv(bl || { name: b.name }, "w-5 h-5 rounded-[6px] text-[10px]")}
                <span className="truncate auc-fit">{b.name}</span>
                <span className="ml-auto tabular-nums text-[#131313]">{b.price.toLocaleString()}</span>
                <span className="w-[52px] shrink-0 text-right text-[12px] text-[#b0b0b0] tabular-nums">{agoOf(b.t)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  ));
  const allinAsk = () => setConfirmCfg({ title: "올인", message: `남은 슬롯 최소 예산을 제외한 전액 ${allinMax.toLocaleString()} Point를 베팅합니다.`, confirmLabel: "올인", onConfirm: async () => { const d = await act({ action: "allin", leaderIdx: myLeaderIdx, playerIdx: cur.playerIdx }); if (d?.success) sfxAllin(); else if (d?.message) showToast(d.message); } });
  // 📌 2026-11-24 입찰 판이 아래 바로 내려가며 빈 무대 오른쪽 — 가격 밑에 있던 최근 입찰을 여기로.
  //    첫 입찰 전에도 세 줄 자리를 잡아 둔다(입찰이 쌓일 때 아래 표가 밀리지 않게)
  const bidLog = !curPlayer ? null : (
    <div className="flex-1 min-w-0 min-h-[124px]">
      {bidHist.length > 0 && <p className="text-[13px] font-bold text-[#8e8e8e]">입찰 기록</p>}
      {bidHist.slice(0, 3).map((b, i) => {
        const bl = auction.leaders.find((x: any) => x.name === b.name);
        return (
          <div key={`${b.t}-${i}`} className="h-[34px] flex items-center gap-2 text-[14px] font-bold text-[#5a5a5a]">
            {leaderAv(bl || { name: b.name }, "w-[22px] h-[22px] rounded-[7px] text-[10px]")}
            <span className="truncate auc-fit">{b.name}</span>
            <span className={`ml-auto tabular-nums font-extrabold ${i === 0 ? (isGoldenLot ? "text-[#b45309]" : "text-[#e03131]") : "text-[#131313]"}`}>{b.price.toLocaleString()}</span>
            <span className="w-[58px] shrink-0 text-right text-[12.5px] text-[#a3a3a3] tabular-nums">{agoOf(b.t)}</span>
          </div>
        );
      })}
    </div>
  );
  // ── 📌 2026-11-24 입찰은 화면 아래 바(운영자 시안 「이건 적용해 아래 바」) ──
  //    무대의 회색 입찰 판을 없애고 내 포인트 옆에서 바로 누른다. 📌 11/28 바는 검은 판(운영자 「아래 입찰 바를 검은색으로」) —
  //    빨강 채움(입찰) · 흰 테(올인) · 짙은 칸(빠른 입찰 · 금액 칸), 모서리 16. 세로 선 없음.
  //    바 높이는 상태가 바뀌어도 그대로 — 입찰할 수 없을 때만 그 자리에 까닭을 적는다.
  const bidOpen = bidZoneOn && !invOverCap && lotState === "live";
  const bidWhy = lotState === "scout" ? "스카우터 타임 종료 후 입찰이 시작됩니다" : lotState === "strategy" ? "전략 타임 중, 입찰 일시 중지" : "입찰 마감";
  const openMyInv = () => { setInvModal(myLeaderIdx); setDragCard(null); setSwapMode(false); setSwapPick([]); setMoveFrom(null); sfxSelect(); };
  // 빠른 입찰 — 첫 입찰 전에는 +100 … +5,000 이 전부 시작가라 같은 단추 넷이었다 → 시작가 단추 하나
  const quickBids = (ks: number[]) => (cur.leaderIdx === null
    ? [{ k: 0, top: "시작가", amount: basePrice }]
    : ks.map((k) => ({ k, top: `+${(S.minIncrement * k).toLocaleString()}`, amount: cur.price + S.minIncrement * k })));
  const ringBtn = "bg-[#26262a] flex flex-col items-center justify-center transition-colors";
  // 금액 칸에 보이는 값 그대로 입찰한다 — 적은 값이 없으면 지금 낼 수 있는 가장 낮은 값
  //    (이미 내가 최고가면 적은 값이 있을 때만 — 두 번 눌러 내 값을 스스로 올리지 않게)
  const submitBarBid = () => { if (bidInput) submitDirectBid(); else if (cur.leaderIdx === myLeaderIdx) showToast("이미 최고가입니다", "info"); else doBid(nextMinBid); };
  const bidZonePc = !bidZoneOn || !myLeader ? null : invOverCap ? (
    /* ⚠️ 인벤토리가 가득 찬 동안에는 입찰 칸을 아예 두지 않는다 — 시도 자체가 불가능해야 한다 */
    <>
      <p className="min-w-0 text-right">
        <span className="block text-[14px] leading-5 font-extrabold text-[#ff5c75]">입찰할 수 없습니다</span>
        <span className="block text-[13px] leading-5 font-bold text-[#b9bac0] break-keep">인벤토리가 가득 찼습니다 <b className="text-white tabular-nums">{myInvCount}/{myInvCap}</b></span>
      </p>
      <button onClick={openMyInv} className="auc-press shrink-0 h-14 px-6 rounded-2xl bg-[#e91e3f] hover:bg-[#d01634] text-white text-[16px] font-black transition-colors">인벤토리 열기</button>
    </>
  ) : !bidOpen ? (
    <p className={`min-w-0 text-[14px] font-bold text-right break-keep ${lotState === "strategy" ? "text-[#7aa2ff]" : "text-[#b9bac0]"}`}>{bidWhy}</p>
  ) : (
    <>
      <div className="shrink-0 flex gap-2">
        {quickBids([1, 5, 10, 50]).map((q) => (
          <button
            key={q.k}
            onClick={() => doBid(q.amount)}
            disabled={myLeader.points < q.amount}
            className={`auc-press h-14 rounded-2xl ${ringBtn} ${q.k ? "w-[68px] xl:w-[80px] min-[87.5rem]:w-[92px]" : "w-[296px] xl:w-[344px] min-[87.5rem]:w-[392px]"} enabled:hover:bg-[#33333a] disabled:opacity-35`}
          >
            <span className="text-[16px] leading-5 font-black text-white tabular-nums">{q.top}</span>
            <span className="text-[12px] leading-4 font-bold text-[#8c8c93] tabular-nums">{q.amount.toLocaleString()}</span>
          </button>
        ))}
      </div>
      <div className="shrink-0 h-14 w-[140px] xl:w-[168px] min-[87.5rem]:w-[196px] rounded-2xl bg-[#26262a] focus-within:shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.75)] flex items-center px-1 transition-shadow">
        <button type="button" aria-label="입찰 단위만큼 감소" onClick={() => setBidInput(String(Math.max(nextMinBid, (Number(bidInput) || nextMinBid) - S.minIncrement)))} className="w-9 xl:w-10 h-11 shrink-0 rounded-xl text-[20px] font-bold text-white hover:bg-white/10 transition-colors">−</button>
        <input
          type="text"
          inputMode="numeric"
          aria-label="입찰 금액"
          placeholder={nextMinBid.toLocaleString()}
          value={bidInput ? Number(bidInput).toLocaleString() : ""}
          onChange={(e) => setBidInput(e.target.value.replace(/[^0-9]/g, "").replace(/^0+/, "").slice(0, 9))}
          onKeyDown={(e) => { if (e.key === "Enter") submitDirectBid(); }}
          className="flex-1 min-w-0 w-full bg-transparent text-white text-[16px] xl:text-[18px] text-center outline-none font-black tabular-nums placeholder:text-white placeholder:opacity-100"
        />
        <button type="button" aria-label="입찰 단위만큼 증가" onClick={() => setBidInput(String(Math.max(nextMinBid, (Number(bidInput) || nextMinBid) + S.minIncrement)))} className="w-9 xl:w-10 h-11 shrink-0 rounded-xl text-[20px] font-bold text-white hover:bg-white/10 transition-colors">+</button>
      </div>
      <button onClick={submitBarBid} className="auc-press shrink-0 h-14 w-[84px] xl:w-[100px] min-[87.5rem]:w-[116px] rounded-2xl bg-[#e91e3f] hover:bg-[#d01634] text-white text-[17px] font-black transition-colors">입찰</button>
      <button onClick={allinAsk} title={`올인 ${Math.max(0, allinMax).toLocaleString()} Point`} className="auc-press shrink-0 h-14 w-[72px] xl:w-[84px] min-[87.5rem]:w-[96px] rounded-2xl bg-transparent shadow-[inset_0_0_0_1.5px_#ffffff] hover:bg-white/10 text-[16px] font-black text-white transition-colors">올인</button>
    </>
  );
  const bidZoneMob = !bidZoneOn || !myLeader ? null : (
    <div className="mt-2.5">
      {invOverCap ? (
        <div className="h-[52px] flex flex-col justify-center px-1">
          <p className="text-[14px] leading-5 font-extrabold text-[#ff5c75]">입찰할 수 없습니다</p>
          <p className="text-[12px] leading-[18px] font-bold text-[#b9bac0]">인벤토리가 가득 찼습니다 <b className="text-white tabular-nums">{myInvCount}/{myInvCap}</b></p>
        </div>
      ) : (
        <div className="h-[52px] flex gap-1.5">
          {quickBids([1, 5, 10]).map((q) => (
            <button
              key={q.k}
              onClick={() => doBid(q.amount)}
              disabled={!bidOpen || myLeader.points < q.amount}
              className={`auc-press ${q.k ? "flex-1" : "flex-[3]"} basis-0 min-w-0 rounded-2xl ${ringBtn} disabled:opacity-35`}
            >
              <span className="text-[15px] leading-5 font-black text-white tabular-nums">{q.top}</span>
              <span className="text-[12px] leading-4 font-bold text-[#8c8c93] tabular-nums">{q.amount.toLocaleString()}</span>
            </button>
          ))}
          <button
            onClick={allinAsk}
            disabled={!bidOpen}
            className="auc-press flex-1 basis-0 min-w-0 rounded-2xl bg-transparent shadow-[inset_0_0_0_1.5px_#ffffff] flex flex-col items-center justify-center disabled:opacity-35"
          >
            <span className="text-[15px] leading-5 font-black text-white">올인</span>
            <span className="text-[12px] leading-4 font-bold text-[#8c8c93] tabular-nums">{Math.max(0, allinMax).toLocaleString()}</span>
          </button>
        </div>
      )}
      {invOverCap ? (
        <button onClick={openMyInv} className="auc-press mt-1.5 w-full h-[54px] rounded-2xl bg-[#e91e3f] active:bg-[#d01634] text-white text-[16px] font-black">인벤토리 열기</button>
      ) : bidOpen ? (
        <button onClick={() => { setBidInput(""); setMobBid(true); sfxSelect(); }} className="auc-press mt-1.5 w-full h-[54px] rounded-2xl bg-[#e91e3f] active:bg-[#d01634] text-white text-[16px] font-black">직접 입찰</button>
      ) : (
        <p className={`mt-1.5 h-[54px] rounded-2xl bg-transparent shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)] flex items-center justify-center px-4 text-center text-[13px] font-bold break-keep ${lotState === "strategy" ? "text-[#7aa2ff]" : "text-[#b9bac0]"}`}>{bidWhy}</p>
      )}
    </div>
  );
  // 진행자 판 — 무대 오른쪽. 시간 조절 · 낙찰(먹) · 유찰(흰)
  const hostPanel = role === "host" && curPlayer ? (
    <div className="rounded-[20px] bg-[#f6f6f7] p-3.5">
      {/* 📌 시간이 다 돼도 빼지 않고 숨기기만 한다 — 이 줄이 빠지면 바로 아래 낙찰 · 유찰이 누르려는 순간 튄다 */}
      {/* 📌 2026-11-22 시간이 다 되면 숨기던 줄(빈칸이 생겼다)을 그대로 두고 못 누르게만 */}
      <div className="grid grid-cols-3 gap-1.5">
        {[-5, -3, +5].map((d) => (
          <button
            key={d}
            onClick={async () => {
              const r = await act({ action: "host:timer", delta: d });
              if (r?.success) {
                sfxSelect();
                // 서버가 알려준 남은 초를 그대로 로컬 타이머에 즉시 반영
                patchAuction((a) => { a.current.endsAt = new Date(serverNow() + r.left * 1000).toISOString(); });
                showToast(`입찰 시간 ${d > 0 ? "+" : ""}${d}초 · 남은 ${r.left}초`);
              }
              else showToast(r?.message || "타이머 조절에 실패했습니다");
            }}
            disabled={!(timeLeft !== null && timeLeft > 0)}
            className="auc-press h-10 rounded-[10px] bg-white hover:bg-[#ededee] text-[13px] font-bold text-[#131313] tabular-nums transition-colors disabled:bg-transparent disabled:text-[#c8c8c8] disabled:hover:bg-transparent disabled:cursor-not-allowed"
          >
            {d > 0 ? `+${d}` : d}초
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1.5 mt-1.5">
        <button
          onClick={() => { if (cur.leaderIdx !== null) setConfirmCfg({ title: "낙찰 확정", message: `${curLeader?.name} — ${cur.price.toLocaleString()} Point 낙찰을 확정합니다.${auction.phase === 1 && p1Role ? ` (1페이즈: ${p1Role} 슬롯 자동 배정)` : " 슬롯은 리더가 배정합니다."}`, confirmLabel: "낙찰", onConfirm: () => act({ action: "host:sold" }) }); }}
          disabled={cur.leaderIdx === null}
          className="auc-press h-12 rounded-[12px] bg-[#e03131] hover:bg-[#c92a2a] text-white text-[14px] font-extrabold transition-colors disabled:bg-[#ebebec] disabled:text-[#b0b0b0] disabled:cursor-not-allowed"
        >
          낙찰
        </button>
        <button onClick={() => act({ action: "host:pass", playerIdx: cur.playerIdx })} className="auc-press h-12 rounded-[12px] bg-white hover:bg-[#ededee] text-[14px] font-extrabold text-[#131313] transition-colors">유찰</button>
      </div>
    </div>
  ) : null;
  const standbyTitle = auction.status === "종료" ? "경매 종료"
    : auction.status === "준비중" && myLeader ? (myLeader.ready ? "준비 완료 — 다른 리더를 기다리는 중" : "경매 시작 전, 준비 버튼을 눌러주세요")
    : "대기 중";
  const standbyDesc = auction.status === "종료" ? ""
    : auction.status === "준비중" ? `전체 리더 준비 완료 시 진행자가 경매를 시작합니다. (${auction.leaders.filter((l: any) => l.ready).length}/${auction.leaders.length} 준비)`
    : hasPending || hasOverflow ? "슬롯 배정을 기다리고 있습니다."
    : auction.phase === 0 && auction.status === "진행중" ? "진행자가 페이즈를 시작하면 경매가 진행됩니다."
    : "";

  const mxHit: string | null = curPlayer && auction.status === "진행중" && curPlayer.mainPos && canSeePos(curPlayer) ? curPlayer.mainPos : null;
  const rosterMatrix = (
    <section className="auc-mx" style={{ "--mx-n": roleList.length } as React.CSSProperties}>
      <div className="flex items-baseline gap-2.5 mb-3">
        <span className="text-[16px] font-extrabold text-[#131313]">{isThird ? "전체 팀" : "타 리더"}</span>
        <span className="text-[13px] font-bold text-[#8e8e8e] tabular-nums">{railLeaders.length}</span>
      </div>

      {railLeaders.length === 0 ? (
        <p className="py-6 text-center text-[12px] text-[#8e8e8e]">다른 리더가 없습니다.</p>
      ) : (
        <div>
          <div className="auc-mx-row auc-mx-head">
            <span />
            {roleList.map((slot) => (
              <span key={slot} className={`auc-mx-col ${slot === mxHit ? "on" : ""}`}>{roleAbbr(slot)}</span>
            ))}
            <span className="auc-mx-ptcol" />
          </div>
          {railLeaders.map(({ l, li }) => {
            const prof = l.discordId ? profiles[l.discordId] : null;
            const bidding = cur.leaderIdx === li;
            const flashed = bidFlash?.idx === li;
            // 배정 · 이동이 걸린 팀 — 예전 레일이 저절로 펼치던 팀. 줄을 붉게 세워 눌러 들어가게 한다
            const needAct = (hasPending && pa.leaderIdx === li && (role === "host" || myLeaderIdx === li)) || (hasOverflow && po.leaderIdx === li && (role === "host" || myLeaderIdx === li));
            // 📌 2026-11-22 팀 창 하나 — 인벤토리 방식이면 인벤토리 창(사람 · 포인트 · 포지션 · 보유)이 곧 팀 창이다. 바로 배정 방식만 예전 팀 팝업
            const openTeam = () => { if (invMode) { setInvModal(li); setDragCard(null); setSwapMode(false); setSwapPick([]); setMoveFrom(null); } else setTeamView(li); sfxSelect(); };
            return (
              <div
                key={li}
                role="button"
                tabIndex={0}
                onClick={openTeam}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTeam(); } }}
                className={`auc-in auc-mx-row auc-mx-body ${needAct ? "act" : ""}`}
              >
                <div className="auc-mx-team">
                  {flashed && <span key={bidFlash!.n} className="auc-bidfx" />}
                  {prof ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={prof.avatarUrl} alt="" style={flashed ? { animation: `${bidFlash!.n % 2 ? "aucRailHitA" : "aucRailHitB"} .5s cubic-bezier(.2,1.5,.4,1)` } : undefined} className={`auc-mx-tav ${bidding ? "ring-2 ring-[#e03131]" : ""}`} />
                  ) : (
                    <span className={`auc-mx-tav flex items-center justify-center text-[12px] font-extrabold text-[#6b6b6b] ${bidding ? "ring-2 ring-[#e03131]" : ""}`}>{l.name[0]}</span>
                  )}
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-baseline gap-x-1.5 min-w-0">
                      <span className="text-[13px] font-extrabold text-[#131313] auc-wrap">{l.name}</span>
                      {bidding && <span className="shrink-0 text-[11px] font-bold text-[#e03131]">최고가</span>}
                      {needAct && <span className="shrink-0 text-[10px] font-bold px-1.5 py-[1px] rounded-full bg-[#e03131] text-white">배정</span>}
                      {auction.status === "준비중" && (
                        <span className={`shrink-0 text-[10px] font-bold ${l.ready ? "text-[#128a4a]" : "text-[#a3a3a3]"}`}>{l.ready ? "준비" : "대기"}</span>
                      )}
                    </p>
                    <p className={`auc-mx-tpt ${bidding ? "text-[#e03131]" : "text-[#131313]"}`}><CountNum value={l.points} /></p>
                    {invMode && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setInvModal(li); setDragCard(null); setSwapMode(false); setSwapPick([]); setMoveFrom(null); sfxSelect(); }}
                        className={`mt-0.5 flex items-center gap-1 text-[11px] font-bold transition-colors ${(l.inventory?.length || 0) > 0 ? "text-[#e03131]" : "text-[#6b6b6b] hover:text-[#131313]"}`}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-[11px] h-[11px]"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12A1.125 1.125 0 0119.75 22H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007z" /></svg>
                        보유 {l.inventory?.length || 0}
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.6} stroke="currentColor" className="w-2.5 h-2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" /></svg>
                      </button>
                    )}
                  </div>
                </div>

                {roleList.map((slot) => {
                  const entries = l.roster.filter((r: any) => r.slot === slot);
                  const hit = slot === mxHit;
                  const short = entries.length < slotLimitOf(slot);
                  return (
                    <div key={slot} className={`auc-mx-cell ${hit ? "hit" : ""}`}>
                      {entries.length === 0 ? (
                        <span className={`text-[12px] font-bold ${hit ? "text-[#e03131]" : "text-[#cfcfcf]"}`}>—</span>
                      ) : (
                        <span className="flex flex-col gap-1 min-w-0">
                          {entries.map((r: any, k: number) => {
                            const p = r.playerIdx >= 0 ? auction.players[r.playerIdx] : null;
                            const pp = r.playerIdx === -1 ? prof : p?.revealed && p?.discordId ? profiles[p.discordId] : null;
                            const nm = rosterName(l, r) || "";
                            return (
                              <span key={k} className="auc-mx-ent">
                                {pp ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={pp.avatarUrl} alt="" className="auc-mx-av" />
                                ) : (
                                  <span className="auc-mx-av flex items-center justify-center text-[11px] font-extrabold text-[#8e8e8e]">{nm[0]}</span>
                                )}
                                <span className="auc-mx-tx"><span className={`auc-mx-nm ${r.playerIdx === -1 ? "lead" : r.golden ? "gold" : ""}`}>{nm}</span>{r.playerIdx === -1 && <span className="auc-mx-tag">리더</span>}</span>
                              </span>
                            );
                          })}
                          {hit && short && <span className="text-[12px] font-bold text-[#e03131]">—</span>}
                        </span>
                      )}
                    </div>
                  );
                })}

                <div className="auc-mx-pt">
                  <span className={bidding ? "text-[#e03131]" : "text-[#131313]"}><CountNum value={l.points} /></span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  // 📌 모바일 팀 프로필 — 아코디언 목록이 아니라 '그 팀 한 곳'만 보는 화면.
  //    위에서부터 리더 프로필 · 포인트 → 배치도 → 보유 카드 순으로 쌓는다.
  const teamProfile = (li: number) => {
    const l = auction.leaders[li];
    if (!l) return null;
    const prof = l.discordId ? profiles[l.discordId] : null;
    const bidding = cur.leaderIdx === li;
    const isMe = myLeaderIdx === li;
    const canManage = isMe || role === "host";
    const spent = l.roster.reduce((s: number, r: any) => s + (r.price || 0), 0) + (l.inventory || []).reduce((s: number, c: any) => s + (c.price || 0), 0);
    // 📌 2026-11-22 ARCTIC 결로 다시 — 영문 대문자 머리(TEAM · ROSTER · INVENTORY), 선으로 가른 상자, 각진 판을 걷었다.
    //    사람 → 포인트(숫자만 크게) → 로스터 → 보유 → 진행자 도구. 목록은 얇은 선 줄, 버튼은 연한 면
    return (
      <div>
        {/* 사람 + 포인트 */}
        <div className="flex items-center gap-3.5 pr-10">
          {prof ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={prof.avatarUrl} alt="" className={`w-14 h-14 rounded-[16px] object-cover bg-[#ebebec] shrink-0 ${bidding ? "ring-2 ring-[#e03131]" : ""}`} />
          ) : (
            <span className={`w-14 h-14 rounded-[16px] shrink-0 flex items-center justify-center text-lg font-extrabold text-[#6b6b6b] bg-[#f4f4f5] ${bidding ? "ring-2 ring-[#e03131]" : ""}`}>{l.name[0]}</span>
          )}
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-baseline gap-x-1.5 min-w-0">
              <span className="text-[18px] font-extrabold text-[#131313] auc-wrap">{l.name}</span>
              {isMe && <span className="shrink-0 text-[11px] font-bold text-[#8e8e8e]">나</span>}
              {bidding && <span className="shrink-0 text-[11px] font-bold text-[#e03131]">최고가</span>}
            </p>
            <p className="flex items-center gap-1 mt-1.5">
              {l.position && <span className="text-[11px] font-bold px-2 py-[2px] rounded-full bg-[#fdeee6] text-[#c2410c]">{roleAbbr(l.position)}</span>}
              <span className="text-[11px] font-bold px-2 py-[2px] rounded-full bg-[#f4f4f5] text-[#6b6b6b] tabular-nums">{l.roster.length}/{totalSlots} 슬롯</span>
            </p>
          </div>
        </div>
        <div className="mt-4 flex items-end justify-between">
          <span className="text-[12px] font-bold text-[#8e8e8e] tabular-nums">사용 {spent.toLocaleString()}</span>
          <span className="flex items-baseline gap-1">
            <span className={`text-[28px] font-extrabold tabular-nums tracking-[-0.02em] leading-none ${bidding ? "text-[#e03131]" : "text-[#131313]"}`}>{l.points.toLocaleString()}</span>
            <span className="text-[12px] font-bold text-[#8e8e8e]">Point</span>
          </span>
        </div>

        {/* 로스터 */}
        <div className="mt-6">
          <div className="flex items-baseline gap-2 pb-1 border-b border-[#e6e6e7]">
            <span className="text-[15px] font-extrabold text-[#131313]">로스터</span>
            <span className="text-[13px] font-bold text-[#8e8e8e] tabular-nums">{l.roster.length}/{totalSlots}</span>
          </div>
          {SlotBoard({ leader: l, leaderIdx: li })}
        </div>

        {/* 보유 — 비어 있으면 목록 없이 숫자만 */}
        {invMode && (
          <div className="mt-6">
            <div className="flex items-baseline gap-2 pb-1 border-b border-[#e6e6e7]">
              <span className="text-[15px] font-extrabold text-[#131313]">보유</span>
              <span className={`text-[13px] font-bold tabular-nums ${(l.inventory?.length || 0) > invCapOf(l) ? "text-[#e03131]" : "text-[#8e8e8e]"}`}>{l.inventory?.length || 0}/{invCapOf(l)}</span>
              {canManage && (
                <button onClick={() => { setTeamView(null); setInvModal(li); setDragCard(null); setSwapMode(false); setSwapPick([]); setMoveFrom(null); sfxSelect(); }} className="ml-auto text-[12px] font-bold text-[#6b6b6b] hover:text-[#131313] transition-colors">
                  관리 ›
                </button>
              )}
            </div>
            {(l.inventory?.length || 0) > 0 && <div>{invRows(l)}</div>}
          </div>
        )}

        {/* 진행자 도구 */}
        {role === "host" && (
          <div className="mt-6 grid grid-cols-2 gap-2">
            <button onClick={() => { setTeamView(null); setAdjustTarget(li); setAdjustAmount(""); }} className="auc-press h-11 rounded-[12px] bg-[#f4f4f5] hover:bg-[#ebebec] text-[13px] font-bold text-[#131313] transition-colors">포인트 조정</button>
            <button onClick={() => { setTeamView(null); setPosSetTarget(li); }} className="auc-press h-11 rounded-[12px] bg-[#f4f4f5] hover:bg-[#ebebec] text-[13px] font-bold text-[#131313] transition-colors">{l.position ? "포지션 변경" : "포지션 지정"}</button>
          </div>
        )}
      </div>
    );
  };

  // 📌 모바일 선수 목록 — 줄글 목록 대신 2열 미니 카드. 인물 실루엣과 상태 띠로 훑어보게 한다.
  const playersMobile = (
    <div className="grid grid-cols-2 gap-1.5 pt-2.5 auto-rows-fr">
      {auction.players.map((p: any, i: number) => {
        const hidden = isHiddenFor(p);
        const prof = p.revealed && p.discordId ? profiles[p.discordId] : null;
        const callable = role === "host" && auction.status === "진행중" && (p.status === "대기" || p.status === "유찰") && !(auction.phase === 1 && p1Role && p.phase !== 1) && auction.phase > 0;
        const name = hidden ? "비공개" : p.isAllPos ? "올 포지션" : prof ? prof.globalName : p.alias;
        const live = p.status === "경매중";
        const sold = p.status === "낙찰";
        const gold = p.isAllPos && !hidden;
        return (
          <div
            key={i}
            style={{ animationDelay: `${Math.min(i, 14) * 22}ms` }}
            className={`auc-in relative border p-2 ${
              live ? "border-[#e91e3f] bg-[#e91e3f]/[0.10]" : gold ? "border-[#b45309]/40 bg-[#b45309]/[0.06]" : sold ? "border-[#ededed] opacity-70" : "border-[#ededed]"
            }`}
          >
            <div className="flex gap-2">
              {/* 실루엣 썸네일 */}
              <span className={`shrink-0 w-8 h-11 rounded border flex items-center justify-center ${gold ? "border-[#b45309]/45 bg-[#b45309]/[0.09]" : "border-[#ededed] bg-[#f7f7f7]"}`}>
                {prof ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={prof.avatarUrl} alt="" className="w-full h-full object-cover rounded" />
                ) : (
                  <svg viewBox="0 0 64 58" className={`w-4 h-4 ${gold ? "fill-[#b45309]/60" : "fill-[#131313]/20"}`} aria-hidden="true">
                    <circle cx="32" cy="16" r="13" />
                    <path d="M32 32c14.4 0 26 9.6 26 21.4V58H6v-4.6C6 41.6 17.6 32 32 32z" />
                  </svg>
                )}
              </span>

              <div className="min-w-0 flex-1">
                <p className={`text-[12px] font-black auc-wrap leading-tight ${hidden ? "text-[#5a5a5a]" : gold ? "text-[#b45309]" : "text-[#131313]"}`}>{name}</p>
                {!hidden && (
                  <p className="text-[9px] font-bold text-[#5a5a5a] auc-wrap leading-tight mt-1">
                    {p.isAllPos ? <span className="text-[#b45309]/60">티어 비공개</span> : <><span className="text-[#5a5a5a]">{p.peakTier || "?"}</span><span className="text-gray-700 mx-0.5">·</span><span>{p.currentTier || "?"}</span></>}
                  </p>
                )}
                {canSeePos(p) && (
                  <p className="flex flex-wrap gap-0.5 mt-1">
                    {revealParts(p).map((r: any, ri: number) => (
                      <span key={ri} className={`px-1 text-[8px] font-black border ${r.pos ? roleColor(r.pos).badge : "border-[#ededed] text-[#5a5a5a]"}`}>{r.v}</span>
                    ))}
                  </p>
                )}
              </div>
            </div>

            {/* 상태 띠 */}
            <div className="flex items-center gap-1.5 mt-1.5 pt-1.5 border-t border-[#ededed]">
              <span className="text-[8px] font-black text-gray-700 tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              {sold ? (
                <>
                  <span className="text-[9px] font-black text-[#5a5a5a] auc-wrap">{auction.leaders[p.soldTo]?.name}</span>
                  <span className="ml-auto text-[9px] font-black text-[#5a5a5a] tabular-nums shrink-0">{p.soldPrice?.toLocaleString()}</span>
                </>
              ) : callable ? (
                <button onClick={() => act({ action: "host:call", playerIdx: i })} className="ml-auto px-2.5 py-0.5 text-[9px] font-black text-white bg-[#e91e3f]/85 active:bg-[#e91e3f]">호명</button>
              ) : live ? (
                <span className="ml-auto flex items-center gap-1 text-[9px] font-black text-[#e91e3f]"><span className="w-1 h-1 rounded-full bg-[#e91e3f] animate-pulse" />LIVE</span>
              ) : p.status === "유찰" ? (
                <span className="ml-auto text-[9px] font-black text-orange-600">유찰</span>
              ) : p.status === "배정중" ? (
                <span className="ml-auto text-[9px] font-black text-[#5a5a5a]">배정</span>
              ) : (
                <span className="ml-auto text-[9px] font-black text-gray-700">대기</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );


  // 📌 선수 목록 — 데스크톱 본문과 모바일 시트에서 함께 쓰므로 한 번만 만든다
  const playersSection = (
      <section>
        {/* 📌 2026-11-21 구획 머리글 — SYSTEM : LEVEL 과 같은 꼴로. 가운데 제목 + 양쪽 선이 아니라
               왼쪽에 굵은 제목, 그 옆에 작은 수치, 아래로 선 하나. */}
        <div className="relative mb-5">
          <div className="flex items-baseline gap-3 pb-2.5 border-b border-[#ededed]">
            <span className="text-[18px] font-black tracking-[0.04em] text-[#131313] leading-none">PLAYERS</span>
            <span className="text-[11px] font-bold text-[#8a8a8a] tabular-nums">
              낙찰 {auction.players.filter((p: any) => p.status === "낙찰").length}
              <span className="inline-block w-3" />
              유찰 {auction.players.filter((p: any) => p.status === "유찰").length}
              <span className="inline-block w-3" />
              전체 {auction.players.length}
            </span>
          </div>
          {role === "host" && auction.status === "진행중" && auction.players.some((p: any) => p.status === "유찰") && !auction.players.some((p: any) => ["대기", "경매중", "배정중"].includes(p.status)) && (
            <button onClick={() => setConfirmCfg({ title: "유찰 랜덤 배정", message: "유찰 선수를 빈 슬롯 팀에 기본가로 랜덤 배정합니다. (잔여 Point 최저 팀 우선)", confirmLabel: "배정", onConfirm: () => act({ action: "host:assignPassed" }) })} className="absolute right-0 top-0 text-[10px] font-black text-[#5a5a5a] hover:text-[#131313] border-b border-[#cfcfcf] hover:border-[#131313] pb-0.5 transition-colors">유찰 랜덤 배정</button>
          )}
        </div>

        {[1, 2].map((phase) => {
          const list = auction.players.map((p: any, i: number) => ({ p, i })).filter(({ p }: any) => p.phase === phase);
          if (list.length === 0) return null;
          return (
            <div key={phase} className="mb-5 last:mb-0">
              <p className="auc-label-xs text-[#5a5a5a] mb-2.5">{p1Role ? `Phase ${phase}` : "All"}</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 auto-rows-fr">
                {list.map(({ p, i }: any, ii: number) => {
                  const hidden = isHiddenFor(p);
                  const prof = p.revealed && p.discordId ? profiles[p.discordId] : null;
                  const callable = role === "host" && auction.status === "진행중" && (p.status === "대기" || p.status === "유찰") && !(auction.phase === 1 && p1Role && p.phase !== 1) && auction.phase > 0;
                  // 📌 2026-11-29 비공개 카드 = 카드 뒷면(운영자 시안 A 「비공개 카드 A ㄱ」) — 글자 없이 흰 카드 + 안쪽 테 + 자물쇠.
                  //    높이는 공개 카드와 같은 골격(사진 칸 5:3 + 아래 정보 칸)을 빈 자리로 잡는다. 배정 중일 때만 위에 작은 알약
                  if (hidden) {
                    return (
                      <div key={i} style={{ animationDelay: `${Math.min(ii, 14) * 24}ms` }} className="auc-in auc-cardback" aria-label="비공개 선수">
                        <span className="fr" />
                        <span className="em"><svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" /></svg></span>
                        {p.status === "배정중" && <span className="st">배정 중</span>}
                      </div>
                    );
                  }
                  return (
                    /* 📌 2026-11-29 공개 카드 = 시안 2-가(운영자 「2-가」) — 흰 카드 · 사진 꽉 · 사진 위 「팀 가격」 알약,
                           아래는 최고 · 현재 티어 + 주 포지션 · 부 포지션 · 모스트 세 칸(안 본 건 흐린 「미확인」)으로 카드마다 줄 수를 맞춰 빈 곳이 안 생기게.
                           회색 바탕 · 바닥 먹 띠 · 「스카우터 미사용」 줄은 뺐다. 진행자 단추(공개 · 낙찰 취소 · 호명)는 맨 아래 줄 */
                    <div key={i} style={{ animationDelay: `${Math.min(ii, 14) * 24}ms` }} className={`auc-in auc-lift group auc-pcard ${p.isAllPos ? "gold" : ""} ${p.status === "경매중" ? "live" : ""}`}>
                      <div className="ph">
                        {prof ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={prof.avatarUrl} alt="" />
                        ) : (
                          <svg viewBox="0 0 64 58" aria-hidden="true"><circle cx="32" cy="16" r="13" /><path d="M32 32c14.4 0 26 9.6 26 21.4V58H6v-4.6C6 41.6 17.6 32 32 32z" /></svg>
                        )}
                        {p.isAllPos && <span className="gl">황금 카드</span>}
                        {(p.status === "유찰" || p.status === "배정중") && <span className={`st ${p.status === "유찰" ? "pass" : ""}`}>{p.status === "유찰" ? "유찰" : "배정 중"}</span>}
                        {p.status === "낙찰" && <span className="sold">{auction.leaders[p.soldTo]?.name}<b className="tabular-nums">{p.soldPrice?.toLocaleString()}</b></span>}
                      </div>
                      <div className="bd">
                        <p className="nm">{prof ? prof.globalName : p.isAllPos ? "올 포지션" : p.alias}</p>
                        <p className="al">{prof ? p.alias : " "}</p>
                        <dl className="tr">
                          {p.isAllPos ? (
                            <>
                              <div><dt>시작가</dt><dd className="tabular-nums">{(S.goldenBasePrice ?? 4000).toLocaleString()}</dd></div>
                              <div><dt>티어</dt><dd className="q">비공개</dd></div>
                            </>
                          ) : (
                            <>
                              <div><dt>최고</dt><dd style={{ color: pkTierTone(p.peakTier) }}>{p.peakTier || "?"}</dd></div>
                              <div><dt>현재</dt><dd style={{ color: pkTierTone(p.currentTier) }}>{p.currentTier || "?"}</dd></div>
                            </>
                          )}
                        </dl>
                        {(() => {
                          const seen = canSeePos(p);
                          const parts = seen ? revealParts(p) : [];
                          const val = (l: string) => parts.find((x) => x.l === l)?.v;
                          const cells: { l: string; v: string; q: boolean; sub?: boolean }[] = p.isAllPos
                            ? [{ l: "모스트", v: !p.hasMost ? "없음" : seen ? (val("모스트") || "없음") : "미확인", q: !seen || !p.hasMost }]
                            : [
                                ...(revealFields.includes("mainPos") ? [{ l: "주 포지션", v: seen ? (val("주 포지션") || "?") : "미확인", q: !seen }] : []),
                                ...(revealFields.includes("subPos") ? [{ l: "부 포지션", v: seen ? (val("부 포지션") || "-") : "미확인", q: !seen, sub: true }] : []),
                                ...(revealFields.includes("champions") ? [{ l: "모스트", v: seen ? (val("모스트") || "없음") : "미확인", q: !seen }] : []),
                              ];
                          return cells.length > 0 ? (
                            <dl className="sc">
                              {cells.map((c) => <div key={c.l} className={c.l === "모스트" ? "wide" : undefined}><dt>{c.l}</dt><dd className={c.q ? "q" : c.sub ? "sub" : ""}>{c.v}</dd></div>)}
                            </dl>
                          ) : null;
                        })()}
                        {role === "host" && (p.status === "낙찰" || p.status === "배정중" || callable) && (
                          <div className="act">
                            {p.status === "낙찰" ? (
                              <>
                                {p.discordId && !p.revealed && <button type="button" onClick={() => act({ action: "host:reveal", playerIdx: i })}>공개</button>}
                                <button type="button" className="ghost" onClick={() => setConfirmCfg({ title: "낙찰 취소", message: `${p.alias} 선수의 낙찰을 취소합니다.\n${auction.leaders[p.soldTo]?.name} 팀에서 제외되고 ${p.soldPrice?.toLocaleString()} Point가 환불됩니다.`, confirmLabel: "취소 확정", onConfirm: () => act({ action: "host:unsold", playerIdx: i }) })}>낙찰 취소</button>
                              </>
                            ) : p.status === "배정중" ? (
                              <button type="button" className="ghost" onClick={() => setConfirmCfg({ title: "낙찰 취소", message: `${p.alias} 선수의 낙찰(배정 대기)을 취소하고 대기 상태로 되돌립니다.`, confirmLabel: "취소 확정", onConfirm: () => act({ action: "host:unsold", playerIdx: i }) })}>낙찰 취소</button>
                            ) : (
                              <button type="button" className="call" onClick={() => act({ action: "host:call", playerIdx: i })}>호명</button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>
  );
  return (
    <main className="w-full flex-1 flex flex-col relative auc bg-white text-[#131313]">
      <LuxStyles />
      <AuctionStyles />

      {/* 상단 바 — 1단: 정체(제목·상태) / 2단 오른쪽: 조작(볼륨·역할·진행) */}
      <div className="sticky top-0 z-30 w-full px-3 md:px-6 py-2 md:py-2.5 bg-white/92 backdrop-blur-xl border-b border-[#ededed]">
        {/* 상태 라인 — LIVE만 레드 포인트 */}
        <span className={`absolute inset-x-0 top-0 h-px ${auction.status === "진행중" ? "bg-[#e91e3f]" : auction.status === "종료" ? "bg-[#f2f2f2]" : "bg-amber-400/60"}`} />
        {/* 모바일에서는 줄바꿈 대신 한 줄로 흐르게 — 여러 줄로 쌓이면 헤더만 두꺼워진다 */}
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center gap-x-3 md:gap-x-4 gap-y-2">
          {/* 정체 */}
          <button onClick={() => router.push(tour ? `/tournament/${tour.postId}` : "/auction")} title={tour ? "대회로" : "목록으로"} className="shrink-0 text-[#5a5a5a] hover:text-[#131313] transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" /></svg>
          </button>
          <div className="auc-hd-id min-w-0 flex-1 flex items-center gap-3">
            <div className="min-w-0">
              {tour && (
                <a href={`/tournament/${tour.postId}`} onClick={(e) => { e.preventDefault(); router.push(`/tournament/${tour.postId}`); }} className="auc-hd-tour">
                  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6" /></svg>
                  <span>{tour.title}</span>
                </a>
              )}
              <div className="flex items-center gap-1.5 min-w-0">
                <h1 className="text-sm md:text-base font-black text-[#131313] auc-wrap leading-tight">{auction.title}</h1>
                {isAdmin && (
                  <button onClick={() => setTitleEdit(auction.title)} title="제목 수정" className="shrink-0 text-[#5a5a5a] hover:text-[#131313] transition-colors">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5"><path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Z" /></svg>
                  </button>
                )}
              </div>
              {/* 📌 2026-11-28 영문 라벨(Live · Phase · Test) → 한글 알약 */}
              <div className="flex items-center gap-1.5 mt-1">
                <span className={`auc-hd-chip ${auction.status === "진행중" ? "live" : auction.status === "종료" ? "done" : "ready"}`}>
                  {auction.status === "진행중" && <span className="dot" />}
                  {auction.status === "진행중" ? "진행 중" : auction.status === "종료" ? "종료" : "준비 중"}
                </span>
                {auction.phase > 0 && auction.status === "진행중" && <span className="auc-hd-chip ph">{auction.phase}페이즈</span>}
                {auction.isTest && <span className="auc-hd-chip test">테스트</span>}
              </div>
            </div>
          </div>

          {/* 사운드 볼륨 컨트롤 */}
          <div className="auc-vol shrink-0">
            <button onClick={() => setSoundOn(!soundOn)} title={soundOn ? "음소거" : "소리 켜기"} className="outline-none focus:outline-none">
              {soundOn && volume > 0 ? (
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-[#131313]"><path strokeLinecap="round" strokeLinejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z" /></svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-[#a3a3a3]"><path strokeLinecap="round" strokeLinejoin="round" d="M17.25 9.75L19.5 12m0 0l2.25 2.25M19.5 12l2.25-2.25M19.5 12l-2.25 2.25m-10.5-6l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z" /></svg>
              )}
            </button>
            <input
              type="range" min={0} max={100} value={soundOn ? volume : 0}
              onChange={(e) => { const v = Number(e.target.value); setVolume(v); if (v > 0 && !soundOn) setSoundOn(true); }}
              onMouseUp={() => sfxSelect()}
              className="hidden sm:block"
              style={{ "--v": `${soundOn ? volume : 0}%` } as React.CSSProperties}
              title={`볼륨 ${volume}%`}
            />
          </div>

          {/* 역할: 관리자는 자유 전환, 리더 유저는 본인 역할 고정 */}
          {isAdmin ? (
            <label className="auc-role">
            <select
              value={role}
              onChange={(e) => { setRole(e.target.value); sfxSelect(); showToast(e.target.value === "host" ? "진행자 시점으로 전환했습니다" : e.target.value === "spec" ? "관전자 시점으로 전환했습니다 — 비공개 정보는 가려집니다" : `${auction.leaders[Number(e.target.value)]?.name} 리더 시점으로 전환했습니다`); }}
              aria-label="시점"
            >
              <option value="host">진행자 시점</option>
              <option value="spec">관전자 시점</option>
              <optgroup label="리더">
                {auction.leaders.map((l: any, i: number) => (
                  <option key={i} value={i}>{l.name}{l.position ? ` (${l.position})` : ""}</option>
                ))}
              </optgroup>
            </select>
            <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}><path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" /></svg>
            </label>
          ) : myLeader ? (
            <span className="auc-role-me"><span className="auc-hd-chip live">리더</span>{myLeader.name}</span>
          ) : (
            <span className="auc-role-me"><span className="auc-hd-chip done">관전</span>관전 중</span>
          )}

          {role === "host" && auction.status === "준비중" && (() => {
            const readyCount = auction.leaders.filter((l: any) => l.ready).length;
            const allReady = readyCount === auction.leaders.length;
            return (
              <button onClick={async () => {
                const d = await act({ action: "host:start" });
                // 포지션을 비워 둔 리더가 있으면, 각자 화면의 선택 창으로 넘어갔음을 알린다
                if (d?.success && d.noPos?.length) showToast(`${d.noPos.join(", ")} 리더가 포지션 선택 창에서 직접 고릅니다`);
                if (!d.success && d.notReady) {
                  setConfirmCfg({ title: "강제 시작", message: `${d.message}\n\n그래도 경매를 시작하시겠습니까?`, confirmLabel: "강제 시작", onConfirm: () => act({ action: "host:start", force: true }) });
                }
              }} className={`whitespace-nowrap text-xs font-black tabular-nums px-4 py-1.5 transition-colors ${allReady ? "bg-emerald-500/90 hover:bg-emerald-500 text-white" : "bg-[#f2f2f2] hover:bg-[#e4e4e4] text-[#5a5a5a]"}`}>
                경매 시작 ({readyCount}/{auction.leaders.length} 준비)
              </button>
            );
          })()}
          {role === "host" && auction.status === "진행중" && (
            <>
              {auction.phase < 1 && <button onClick={() => act({ action: "host:phase", phase: 1 })} className="whitespace-nowrap text-xs font-black bg-[#e91e3f] hover:bg-[#d01634] text-white px-4 py-1.5 transition-colors">1페이즈 시작</button>}
              {auction.phase === 1 && p1Role && <button onClick={() => setConfirmCfg({ title: "2페이즈 시작", message: `1페이즈를 마치고 2페이즈를 시작합니다. 미낙찰 ${p1Role} 가능 선수들은 2페이즈로 편입됩니다.`, confirmLabel: "시작", onConfirm: () => act({ action: "host:phase", phase: 2 }) })} className="whitespace-nowrap text-xs font-black bg-[#e91e3f] hover:bg-[#d01634] text-white px-4 py-1.5 transition-colors">2페이즈 시작</button>}
              {strategyLeft > 0 ? (
                <button onClick={async () => { const d = await act({ action: "host:strategy", seconds: 0 }); if (d?.success) patchAuction((a) => { a.strategyUntil = null; }); }} className="whitespace-nowrap text-xs font-black bg-blue-500/80 hover:bg-blue-500 text-white px-4 py-1.5 transition-colors">전략 타임 종료</button>
              ) : (
                <button onClick={() => setStrategyModalOpen(true)} className="whitespace-nowrap text-xs font-black bg-[#f2f2f2] hover:bg-[#e4e4e4] text-[#131313] px-4 py-1.5 transition-colors">전략 타임</button>
              )}
              {invMode && <button onClick={async () => { const d = await act({ action: "host:assignTime", seconds: 180 }); if (d?.success) { sfxStrategy(); patchAuction((a) => { a.assignUntil = new Date(serverNow() + 180 * 1000).toISOString(); }); showToast("팀원 배정 시간 3분이 시작되었습니다"); } else showToast(d?.message || "배정 시간 부여에 실패했습니다"); }} className="whitespace-nowrap text-xs font-black bg-blue-500/80 hover:bg-blue-500 text-white px-4 py-1.5 transition-colors">팀원 배정 시간(3분)</button>}
              <button onClick={() => setConfirmCfg({ title: "경매 종료", message: invMode ? "경매를 종료합니다. 종료 후에는 인벤토리·포지션 조정이 불가합니다. 계속할까요?" : "모든 경매를 종료하시겠습니까?", confirmLabel: "종료", onConfirm: () => act({ action: "host:end" }) })} className="whitespace-nowrap text-xs font-black bg-[#f2f2f2] text-[#131313] hover:bg-[#e91e3f] hover:text-white px-4 py-1.5 transition-colors">종료</button>
            </>
          )}
        </div>
      </div>


      {/* 📌 리더 시점에는 화면 아래 고정 바가 있으므로 본문 아래 여백을 그만큼 더 준다 */}
      <div className={`w-full max-w-[1440px] mx-auto px-3 md:px-8 pt-3 ${bidZoneOn ? "pb-[260px]" : "pb-36"} lg:py-6 flex-1 flex flex-wrap gap-3.5 lg:gap-10 items-start ${myLeader ? "lg:pb-32" : ""}`}>

        {/* 📌 2026-11-22 좌측 세로 레일은 없앴다 — 상대 로스터는 무대 아래 표(rosterMatrix)로 옮겼다 */}

        {/* ═══ 중앙: 경매 메인 ═══ */}
        <div className={"flex-1 min-w-0 w-full lg:w-auto space-y-3.5 lg:space-y-8 order-1 lg:order-2"} style={{ minWidth: "min(100%, 400px)" }}>

          {/* 📌 2026-11-22 리더 준비 배너는 따로 두지 않는다 — 경매 시작 전 무대(아래 Standby) 안으로 합쳤다 */}

          {/* 전략 타임 배너 */}
          {strategyLeft > 0 && (
            <div className="border border-blue-500/30 bg-blue-500/[0.06] px-5 py-4 flex items-center gap-3">
              <span className="w-2 h-2 rounded-full bg-blue-400 animate-[pulseGlow_1.5s_ease-in-out_infinite] shrink-0"></span>
              <p className="text-xs font-bold text-[#5a5a5a] flex-1">전략 타임 진행 중 — 리더과 팀원들이 전략을 논의하는 시간입니다. 입찰이 일시 중지됩니다.</p>
              <span className="text-lg font-black text-blue-600 tabular-nums shrink-0">{Math.floor(strategyLeft / 60)}:{String(strategyLeft % 60).padStart(2, "0")}</span>
            </div>
          )}

          {/* 팀원 배정 시간 배너 (인벤토리 모드) */}
          {assignLeft > 0 && (
            <div className="border border-amber-500/30 bg-amber-500/[0.06] px-5 py-4 flex items-center gap-3">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-[pulseGlow_1.5s_ease-in-out_infinite] shrink-0"></span>
              <p className="text-xs font-bold text-[#5a5a5a] flex-1">팀원 배정 시간 — 리더은 <b className="text-[#b45309]">인벤토리</b>의 선수를 포지션에 배정해주세요. 종료 시 확정됩니다.</p>
              <span className="text-lg font-black text-[#b45309] tabular-nums shrink-0">{Math.floor(assignLeft / 60)}:{String(assignLeft % 60).padStart(2, "0")}</span>
            </div>
          )}

          {/* 슬롯 배정/이동 안내 배너 */}
          {hasPending && !iAmAssigner && (
            <div className="border border-[#cfcfcf] bg-[#f7f7f7] px-5 py-4 flex items-center gap-3">
              <span className="w-2 h-2 rounded-full bg-[#e91e3f] animate-[pulseGlow_1.5s_ease-in-out_infinite] shrink-0"></span>
              <p className="text-xs font-bold text-[#5a5a5a]"><span className="text-[#131313]">{pendingLeader?.name}</span> 리더이 슬롯을 배정하고 있습니다...</p>
            </div>
          )}
          {isMyPending && (
            <div className="border border-[#cfcfcf] bg-[#f7f7f7] px-5 py-4">
              <p className="text-xs font-black text-[#131313] mb-1">낙찰 완료 — 아래 내 팀 슬롯에서 배정할 위치를 선택하세요</p>
              <p className="text-[11px] text-[#5a5a5a]">{pendingPlayer?.isAllPos ? "올 포지션 선수 · 꽉 찬 슬롯에도 배정할 수 있습니다 (배정 후 기존 선수 이동 필요)" : `${pendingPlayer?.alias} · ${pa.price?.toLocaleString()} Point`}</p>
            </div>
          )}
          {hasOverflow && (isMyOverflow || role === "host") && (() => {
            // 내보낼 '선수'가 여럿일 때만 선택 안내가 의미 있다 (한 명이면 서버가 자동 복귀시킨다)
            const ol = auction.leaders[po.leaderIdx];
            const ejectable = ol ? ol.roster.filter((r: any) => r.slot === po.slot && !r.golden && r.playerIdx !== -1).length : 0;
            return (
              <div className="border border-orange-500/40 bg-orange-500/[0.06] px-5 py-4">
                {ejectable >= 2 ? (
                  /* 선택은 팝업에서 하므로 여기선 상태만 알린다 */
                  <p className="text-xs font-black text-[#131313]">슬롯 초과 — [{roleAbbr(po.slot)}] 정원을 넘겼습니다. 내보낼 선수를 선택해주세요</p>
                ) : (
                  <p className="text-xs font-black text-[#131313]">슬롯 초과 — [{po.slot}] 정리가 필요합니다</p>
                )}
                {LeaderPosPicker({ leaderIdx: po.leaderIdx })}
              </div>
            );
          })()}
          {hasOverflow && !isMyOverflow && role !== "host" && (
            <div className="border border-orange-500/25 bg-orange-500/[0.04] px-5 py-4 flex items-center gap-3">
              <span className="w-2 h-2 rounded-full bg-orange-400 animate-[pulseGlow_1.5s_ease-in-out_infinite] shrink-0"></span>
              <p className="text-xs font-bold text-[#5a5a5a]"><span className="text-[#131313]">{overflowLeader?.name}</span> 리더이 슬롯을 정리하고 있습니다...</p>
            </div>
          )}

          {/* ═══════ 📱 모바일 게임 HUD ═══════
              글자 행을 나열하는 대신, 매물을 '카드'로 세우고 타이머는 링, 호가는 초대형 숫자,
              팀 현황은 아바타 줄로 보여준다. (데스크톱 무대는 hidden lg:block 으로 분리) */}
          <div className="lg:hidden">
            {/* 📌 2026-11-22 모바일 무대 — PC 와 같은 부품을 위에서 아래로(상자 안 상자 · 실루엣 칸 · 흰 글자 타이머 걷음) */}
            <div className={`auc-lot-panel rounded-[20px] px-4 pt-4 pb-4 transition-colors duration-500 ${isGoldenLot ? "bg-[#fdf6e9]" : "bg-white"}`}>
              {curPlayer ? (
                <>
                  {stageBar}
                  <div className="mt-3 flex items-center gap-2">
                    {stageChips}
                    <span className="ml-auto">{stageTimer("text-[30px]")}</span>
                  </div>
                  <p className={`auc-lot-name mt-2 text-[26px] font-extrabold tracking-[-0.03em] leading-tight break-keep ${isGoldenLot ? "text-[#b45309]" : "text-[#131313]"}`}>{isGoldenLot ? "올 포지션 선수" : curPlayer.alias}</p>
                  <div className="mt-3 grid grid-cols-3 gap-x-3 border-y border-[#f0f0f1] py-1">
                    {lotRows.map((r, i) => (
                      <div key={i} className={`py-2 min-w-0 ${r.l === "모스트" ? "col-span-2" : ""}`}>
                        <p className="text-[11px] font-bold text-[#8e8e8e]">{r.l}</p>
                        <p className={`text-[15px] font-extrabold auc-wrap mt-0.5 ${r.dim ? "text-[#b0b0b0]" : r.gold ? "text-[#b45309]" : "text-[#131313]"}`}>{r.v}</p>
                      </div>
                    ))}
                  </div>
                  {canScoutNow && <div className="mt-2.5">{scouterBtn(true)}</div>}
                  <div className="mt-4">{priceBlock(true)}</div>
                </>
              ) : (
                <div className="py-8 text-center">
                  <span className="pk-standby-ic">{pkIc(auction.status === "종료" ? "flag" : "hourglass")}</span>
                  <p className="text-[17px] font-extrabold text-[#131313] mt-2.5 break-keep">{standbyTitle}</p>
                  {standbyDesc && <p className="text-[12px] font-bold text-[#8e8e8e] mt-1.5 leading-relaxed break-keep">{standbyDesc}</p>}
                </div>
              )}
            </div>

            {/* 📌 2026-11-22 팀 현황 아바타 줄 → 상대 로스터 표 (PC 와 같은 부품) */}
            <div className="mt-5">{rosterMatrix}</div>
          </div>

          {/* ═══ 무대 (PC) — 시간 막대 · 매물 정보 · 가격과 입찰 기록 / 진행자 판 (입찰은 화면 아래 바) ═══
              📌 2026-11-22 C안(왼쪽 매물 기둥)은 "전이 나을 정도"로 반려 → 예전처럼 한 판, 부품만 새것 */}
          <div className="hidden lg:block">
            {curPlayer ? (
              <div className="auc-lot-panel">
                {stageBar}
                <div className="mt-3 flex items-center gap-2">
                  {stageChips}
                  <span className="ml-auto">{stageTimer()}</span>
                </div>
                <p className={`auc-lot-name mt-1 text-[40px] font-extrabold tracking-[-0.03em] leading-tight break-keep ${isGoldenLot ? "text-[#b45309]" : "text-[#131313]"}`}>{isGoldenLot ? "올 포지션 선수" : curPlayer.alias}</p>
                <div className="mt-3 flex items-stretch border-y border-[#f0f0f1]">
                  {lotRows.map((r, i) => (
                    <div key={i} className={`min-w-0 py-3 ${r.l === "모스트" ? "flex-[2.2]" : "flex-1"} ${i ? "pl-5" : ""}`}>
                      <p className="text-[12px] font-bold text-[#8e8e8e]">{r.l}</p>
                      <p className={`text-[20px] font-extrabold mt-1 auc-wrap ${r.dim ? "text-[#b0b0b0]" : r.gold ? "text-[#b45309]" : "text-[#131313]"}`}>{r.v}</p>
                    </div>
                  ))}
                  {canScoutNow && <div className="self-center shrink-0 w-[190px] pl-4">{scouterBtn(true)}</div>}
                </div>
                <div className="mt-4 flex items-start gap-7">
                  {priceBlock(false, !!hostPanel)}
                  {hostPanel ? <div className="w-[440px] shrink-0">{hostPanel}</div> : bidLog}
                </div>
              </div>
            ) : revealFx && auction.status !== "종료" && revealPlayer && revealProfile ? (
              /* 프로필 공개 */
              <div className="py-10 flex flex-col items-center text-center">
                <p className="text-[12px] font-bold text-[#8e8e8e]">프로필 공개</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={revealProfile.avatarUrl} alt="" className="ux-pop w-24 h-24 mt-4 rounded-[26px] object-cover bg-[#ebebec]" />
                <p className="mt-4 text-[24px] font-extrabold text-[#131313]">{revealProfile.globalName}</p>
                <p className="text-[12px] font-bold text-[#8e8e8e]">@{revealProfile.username}</p>
                <p className="mt-2 text-[14px] font-bold text-[#131313]">{revealPlayer.alias} → {auction.leaders[revealPlayer.soldTo]?.name} 팀</p>
              </div>
            ) : (
              <div className="py-7 flex flex-col items-center text-center border-b border-[#f0f0f1]">
                <span className="pk-standby-ic">{pkIc(auction.status === "종료" ? "flag" : "hourglass")}</span>
                <p className="mt-3 text-[20px] font-extrabold text-[#131313] break-keep">{standbyTitle}</p>
                {standbyDesc && <p className="mt-1.5 text-[13px] font-bold text-[#8e8e8e] break-keep">{standbyDesc}</p>}
                {auction.status === "준비중" && (
                  <>
                  {/* 📌 2026-11-22 경매 시작 전 무대 — 누가 준비됐는지가 이 화면에서 제일 궁금한 것이다.
                         리더를 한 명씩 타일로 세운다. 테두리 없이 연한 면 — 준비되면 면이 연녹으로 바뀌고 체크가 튀어 붙는다 */}
                  {auction.status === "준비중" && auction.leaders.length > 0 && (
                    <div className="mt-7 flex flex-wrap items-stretch justify-center gap-2.5">
                      {auction.leaders.map((l: any, li: number) => {
                        const lp = l.discordId ? profiles[l.discordId] : null;
                        return (
                          <div key={li} className={`auc-in w-[128px] px-4 pt-4 pb-3.5 flex flex-col items-center gap-2 rounded-[18px] transition-colors duration-300 ${l.ready ? "bg-[#eef8f1]" : "bg-[#f6f6f7]"}`}>
                            <span className="relative">
                              {lp ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={lp.avatarUrl} alt="" className={`w-14 h-14 rounded-[16px] object-cover bg-[#ebebec] transition-[filter,opacity] duration-300 ${l.ready ? "" : "grayscale opacity-50"}`} />
                              ) : (
                                <span className={`w-14 h-14 rounded-[16px] flex items-center justify-center text-base font-extrabold bg-white transition-colors duration-300 ${l.ready ? "text-[#131313]" : "text-[#b0b0b0]"}`}>{l.name[0]}</span>
                              )}
                              {l.ready && (
                                <span className="ux-pop absolute -right-1.5 -bottom-1.5 w-6 h-6 rounded-full bg-[#128a4a] text-white flex items-center justify-center ring-2 ring-[#eef8f1]">
                                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.2} className="w-3.5 h-3.5"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>
                                </span>
                              )}
                            </span>
                            <p className={`text-[13px] font-extrabold auc-wrap max-w-full transition-colors ${l.ready ? "text-[#131313]" : "text-[#8e8e8e]"}`}>{l.name}</p>
                            <span key={l.ready ? "r" : "w"} className={`ux-fade text-[11px] font-bold ${l.ready ? "text-[#128a4a]" : "text-[#a3a3a3]"}`}>{l.ready ? "준비" : "대기"}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 준비 버튼 — 📌 2026-11-22 누르는 즉시 화면부터 바꾼다(toggleReady).
                         예전에는 서버 응답 뒤 다음 폴링(경매 전엔 느리다)을 기다려야 바뀌어 '안 눌리는' 것처럼 보였다.
                         모양은 ARCTIC 구매 버튼 — 할 일은 빨간 채움, 끝난 상태는 회색 면에 체크 */}
                  {auction.status === "준비중" && myLeader && (
                    <button
                      onClick={toggleReady}
                      className={`auc-press mt-7 h-12 min-w-[200px] px-8 flex items-center justify-center gap-2 rounded-[14px] text-[15px] font-bold transition-colors duration-200 ${
                        myLeader.ready ? "bg-[#f4f4f5] text-[#131313] hover:bg-[#ebebec]" : "bg-[#e03131] text-white hover:bg-[#c92a2a]"
                      }`}
                    >
                      {myLeader.ready && (
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} className="ux-pop w-4 h-4 shrink-0 text-[#128a4a]"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>
                      )}
                      <span key={myLeader.ready ? "r" : "w"} className="ux-fade">{myLeader.ready ? "준비 해제" : "준비 완료"}</span>
                    </button>
                  )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* ═══ 상대 로스터 표 (PC) ═══ */}
          <div className="hidden lg:block">{rosterMatrix}</div>

          {/* ═══ 내 팀 콘솔 — 내 프로필 · 자원 · 슬롯을 선으로만 구획 (리더 시점) ═══ */}
          {myLeader && (() => {
            const needAct = isMyPending || isMyOverflow;
            return (
              <section className="hidden lg:block relative isolate">
                {/* 📌 조치가 필요할 때 안쪽 여백(px-4 pb-4)을 주던 방식은 콘솔 전체를 — 눌러야 할 배정 칸까지 —
                       옆으로 밀고 좁혔다. 내용은 제자리에 두고 강조 배경·선만 바깥으로 넓힌다 */}
                <span aria-hidden className={`absolute -inset-x-4 top-0 -bottom-4 -z-10 pointer-events-none transition-colors ${needAct ? "bg-[#e91e3f]/[0.04]" : ""}`} />

                <div>
                {/* 📌 2026-11-22 내 프로필 · 포인트 · 인벤토리 · 알림함은 화면 하단 바로 내렸다(myDock). 여기는 슬롯 보드만 남긴다 */}

                {/* 슬롯 보드 */}
                {/* 📌 2026-11-22 머리글 — 상대 로스터 표와 같은 결(한글 제목 + 회색 숫자). 조치가 필요하면 빨간 「배정」 */}
                <div className="flex items-baseline gap-2.5 mb-1">
                  <span className="text-[16px] font-extrabold text-[#131313]">팀 슬롯</span>
                  <span className="text-[13px] font-bold text-[#8e8e8e] tabular-nums">{myLeader.roster.length}/{totalSlots}</span>
                  {needAct && <span className="ml-auto text-[11px] font-bold px-2 py-[2px] rounded-full bg-[#e03131] text-white animate-pulse">배정</span>}
                </div>
                {SlotBoard({ leader: myLeader, leaderIdx: myLeaderIdx!, big: true })}
                </div>
              </section>
            );
          })()}

          {/* 📌 2026-11-21 Point Race 칸을 없앴다 — 왼쪽 팀 레일과 같은 숫자(남은 포인트 · 슬롯)를
                 두 번 보여 주고 있었다. 순위 번호와 예산 막대는 레일 줄 안으로 옮겼다(teamsSection). */}

          {/* 진행자: 낙찰 직후 프로필 공개 대기 바 — 공개 여부는 주최자 재량 */}
          {role === "host" && (() => {
            const unrevealed = auction.players.map((p: any, i: number) => ({ p, i })).filter(({ p }: any) => p.status === "낙찰" && p.discordId && !p.revealed);
            if (unrevealed.length === 0) return null;
            return (
              <div className="border border-[#cfcfcf] bg-[#f7f7f7] p-4">
                <p className="text-[10px] font-black auc-mono text-[#e91e3f] uppercase mb-2.5">프로필 공개 대기 — 공개 여부는 진행자 재량</p>
                <div className="flex flex-wrap gap-2">
                  {unrevealed.map(({ p, i }: any) => (
                    <button key={i} onClick={() => act({ action: "host:reveal", playerIdx: i })} className="flex items-center gap-2 text-[11px] font-bold text-[#131313] bg-[#f7f7f7] border border-[#ededed] hover:border-[#a3a3a3] hover:bg-[#f2f2f2] px-3 py-1.5 rounded-full transition-all">
                      {p.alias} <span className="text-[9px] text-[#5a5a5a]">({auction.leaders[p.soldTo]?.name})</span>
                      <span className="text-[9px] font-black text-[#131313]">공개</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* 내 팀 슬롯은 하단 독(내 프로필 위)으로 옮겼다 — 항상 보이는 자리가 낫다 */}



          {/* 선수 목록 — 데스크톱은 카드 격자, 모바일은 접이식 압축 행 (기본 접힘) */}
          <div className="hidden lg:block">{playersSection}</div>
          <MobFold
            title="Players"
            sub={`낙찰 ${auction.players.filter((p: any) => p.status === "낙찰").length} · 유찰 ${auction.players.filter((p: any) => p.status === "유찰").length} / 전체 ${auction.players.length}`}
            open={mobFold.players}
            onToggle={() => toggleFold("players")}
          >
            {playersMobile}
          </MobFold>
        </div>

        {/* ═══ 우측: 실시간 채팅 + 로그 ═══ */}
        {/* 모바일: 경매 탭에 채팅이 함께 표시 (스트리밍 스타일 · 컴팩트 높이) */}
        {/* 알림 로그 패널은 제거 — 스카우터 결과는 즉시 팝업 + 콘솔의 '알림함'에서 모아 본다 */}
        {/* 📌 2026-11-21 구역을 상자로 가두지 않는다 — SYSTEM : LEVEL 과 같이 굵은 제목 + 아래 선. 기둥 사이는 넓게 */}
        <div className="hidden lg:flex w-full xl:w-[350px] shrink-0 order-3 flex-col gap-11 xl:sticky xl:top-36 xl:self-start">

          {/* 넓은 화면에서만 세로로 끝없이 늘어나 길었다 → xl 에서만 상한을 둔다 (좁은 화면 높이는 종전 그대로) */}
          <div className="flex flex-col h-[calc(100dvh-15rem)] max-h-none lg:h-[46vh] lg:max-h-[360px] xl:h-[46vh] xl:max-h-[440px]">
            <div className="pb-2.5 border-b border-[#ededed] flex items-center gap-2 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-[pulseGlow_2s_ease-in-out_infinite]"></span>
              <span className="text-[16px] font-black text-[#131313] leading-none">실시간 채팅</span>
              {/* 공지만 껐다 켤 수 있게 — 사람 대화만 보고 싶을 때 */}
              {/* 📌 2026-11-22 「공지 ON/OFF」 각진 테 단추 → 회색 알약 + 작은 스위치(켜짐 = 먹 · 꺼짐 = 회색) */}
              <button
                onClick={() => { const v = !showSystemChat; setShowSystemChat(v); try { localStorage.setItem("auctionShowSystemChat", v ? "1" : "0"); } catch {} sfxSelect(); showToast(v ? "공지를 표시합니다" : "공지를 숨깁니다"); }}
                role="switch"
                aria-checked={showSystemChat}
                title={showSystemChat ? "공지 숨기기" : "공지 표시"}
                className="ml-auto flex items-center gap-1.5 h-7 pl-2.5 pr-1.5 rounded-full bg-[#f4f4f5] hover:bg-[#ebebec] text-[11px] font-bold text-[#6b6b6b] transition-colors"
              >
                <MegaphoneIcon className="w-3 h-3 shrink-0" />
                공지
                <span className={`relative ml-0.5 w-[26px] h-4 rounded-full transition-colors ${showSystemChat ? "bg-[#131313]" : "bg-[#d4d4d4]"}`}>
                  <span className={`absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-white transition-transform duration-200 ${showSystemChat ? "translate-x-[10px]" : ""}`} />
                </span>
              </button>
            </div>
            {/* 📌 2026-11-22 채팅 다듬기 — 공지를 상자에 가두지 않는다. 사람 말과 같은 줄 틀(왼쪽 동그라미 칸 + 글)로 맞추고
                   중요 공지(SYS_HIGH)만 빨간 확성기 + 먹 굵은 글. 스크롤바는 감춘다(no-bar — 굴려서 스크롤은 그대로) */}
            <div ref={chatBoxRef} className="no-bar flex-1 overflow-y-auto overscroll-contain py-3 space-y-3">
              {chat.length === 0 && <p className="text-center text-[12px] font-medium text-[#a3a3a3] py-6">아직 메시지가 없습니다.</p>}
              {chat.filter((m: any) => showSystemChat || !(m.isSystem && m.kind !== "join")).map((m: any, i: number) => m.kind === "join" ? (
                /* 입장 알림 — 가장 옅게 */
                <p key={m._id || i} className="text-center text-[11px] font-medium text-[#a3a3a3] py-0.5">{m.message}</p>
              ) : m.isSystem ? (
                (() => {
                  const high = SYS_HIGH.test(m.message || "");
                  return (
                    <div key={m._id || i} className="flex items-start gap-2.5">
                      <span className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center ${high ? "bg-[#fdecec] text-[#e03131]" : "bg-[#f4f4f5] text-[#8e8e8e]"}`}>
                        <MegaphoneIcon className="w-3 h-3 shrink-0" />
                      </span>
                      <p className={`min-w-0 pt-[3px] text-[12px] leading-[18px] break-keep ${high ? "font-bold text-[#131313]" : "font-medium text-[#6b6b6b]"}`}>{m.message}</p>
                    </div>
                  );
                })()
              ) : (
                <div key={m._id || i} className="flex items-start gap-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {m.avatar ? <img src={m.avatar} alt="" className="w-6 h-6 rounded-full object-cover shrink-0 bg-[#f4f4f5]" /> : <span className="w-6 h-6 rounded-full bg-[#f4f4f5] shrink-0" />}
                  <p className="min-w-0 pt-[3px] text-[13px] leading-[18px]"><span className="font-bold text-[#8e8e8e] mr-1.5">{m.userName}</span><span className="text-[#131313] break-all">{m.message}</span></p>
                </div>
              ))}
            </div>
            {/* 입력칸 — 테 대신 연한 면, 누르면 흰 바탕 + 먹 테. 보내기는 글이 있을 때만 빨강 */}
            <form onSubmit={sendChat} className="pt-3 flex gap-2">
              <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} maxLength={200} placeholder="메시지 입력..." className="flex-1 min-w-0 h-11 px-4 rounded-full bg-[#f4f4f5] text-[#131313] text-[13px] outline-none focus:bg-white focus:ring-1 focus:ring-[#131313] transition-colors placeholder:text-[#a3a3a3]" />
              <button type="submit" disabled={!chatInput.trim()} aria-label="전송" className={`auc-press shrink-0 w-11 h-11 rounded-full flex items-center justify-center transition-colors ${chatInput.trim() ? "bg-[#e03131] text-white hover:bg-[#c92a2a]" : "bg-[#f4f4f5] text-[#c4c4c4] cursor-not-allowed"}`}><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4" aria-hidden="true"><path d="M3.4 20.4l17.45-7.48a1 1 0 000-1.84L3.4 3.6a.998.998 0 00-1.39.91L2 9.12c0 .5.37.93.87.99L17 12 2.87 13.88c-.5.07-.87.5-.87 1l.01 4.61c0 .71.73 1.2 1.39.91z"/></svg></button>
            </form>
          </div>

          <div className="hidden lg:block shrink-0">
            <p className="text-[16px] font-black text-[#131313] leading-none pb-2.5 border-b border-[#ededed]">경매 로그</p>
            <div className="space-y-1 mt-2.5 max-h-56 overflow-y-auto [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-[#d4d4d4]">
              {[...auction.log].reverse().map((l: any, i: number) => (
                <p key={i} className="text-[10px] text-[#5a5a5a] leading-relaxed"><span className="text-gray-700">{new Date(l.t).toLocaleTimeString("ko-KR", { hour12: false })}</span> {l.msg}</p>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 📌 2026-11-28 인벤토리 — 픽 화면(운영자 「이대로 만들어」 · 시안 .claude/mockups/auction-v2/pick4.html)
             왼쪽 보유 · 가운데 지금 놓을 것 · 오른쪽 라인업. 줄 모양: 테 = 고를 수 있음 · 빨강 채움 = 고른 줄 · 바탕 = 들어 있는 것.
             움직임은 한 번에 하나씩 — 꽂힘 → (밀려난 선수가 튕겨 보유로) → 가운데 바뀜 → 다음 자리 테.
             리더가 초과 자리에서 밀려나면 가운데가 리더가 되고 「ADC → JGL」 상자로 옮긴다. 정원 2 이상 초과는 아래 전체 팝업에서 고른다.
             결과는 화면 맨 위 토스트 말고 라인업 머리 오른쪽 알림 + 줄 도장. 타 팀은 열람만 */}
      {(() => { pkKey.current = null; return null; })()}
      {invModal !== null && auction.leaders[invModal] && (() => {
        const li = invModal;
        const l = auction.leaders[li];
        const mine = role === "host" || myLeaderIdx === li;
        const canManage = mine && auction.status === "진행중";
        const closeInv = () => { setInvModal(null); setDragCard(null); setSwapMode(false); setSwapPick([]); setMoveFrom(null); setMobPick(null); setPkTo(null); setPkNew([]); setPkRv(null); };
        const lp = l.discordId ? profiles[l.discordId] : null;
        const lBidding = cur.leaderIdx === li;
        const LEADER_CARD = -1;
        // 리더 카드 — 포지션이 아직 없는(또는 올 포지션) 리더. 보유 칸을 차지하지 않고, 되돌릴 수 있어 경고 없이 바로 배정
        const leaderCard = (!l.position || l.position === ALL_POS) ? { playerIdx: -1, price: 0, golden: l.position === ALL_POS } : null;
        const inv: any[] = l.inventory || [];
        const benchCap = invCapOf(l);
        const overCap = inv.length > benchCap;
        const cardName = (card: any) => {
          if (card?.playerIdx === -1) return l.name;
          const cp = auction.players[card.playerIdx];
          if (cp?.revealed) return cp.discordId && profiles[cp.discordId] ? profiles[cp.discordId].globalName : cp.alias;
          if (card.golden) return "올 포지션 선수";
          return cp?.alias;
        };
        const tierTone = (t?: string) => {
          const s = t || "";
          return /챌린저|challenger/i.test(s) ? "#3f86d8" : /그랜드|grand/i.test(s) ? "#d64545" : /마스터|master/i.test(s) ? "#9b5cd0"
            : /다이아|diamond/i.test(s) ? "#4f6bed" : /에메랄드|emerald/i.test(s) ? "#1f9d5c" : /플래|플레|platinum/i.test(s) ? "#1f9b8f"
            : /골드|gold/i.test(s) ? "#b8892e" : /실버|silver/i.test(s) ? "#7a8794" : /브론즈|bronze/i.test(s) ? "#a0643a" : "#5a5a5a";
        };
        const tierOf = (card: any) => card.playerIdx === -1 ? (card.golden ? "올 포지션" : "리더") : card.golden ? "티어 비공개" : (auction.players[card.playerIdx]?.peakTier || "?");
        const toneOf = (card: any) => card.playerIdx === -1 ? "#8a8a8a" : card.golden ? "#b07a1f" : tierTone(auction.players[card.playerIdx]?.peakTier);
        const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const pkSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, reduced ? 0 : ms));
        type Box = { left: number; top: number; width: number; height: number };
        const rectOf = (sel: string): Box | null => {
          const e = document.querySelector(sel) as HTMLElement | null;
          if (!e) return null;
          const r = e.getBoundingClientRect();
          return { left: r.left, top: r.top, width: r.width, height: r.height };
        };
        // 날아가는 카드 — kick 이면 먼저 튕겨 나갔다가 간다(밀려난 선수). 이름은 textContent 로만 넣는다
        const flyCard = (a: Box | null, b: Box | null, nm: string, sub: string, gold: boolean, o: { kick?: boolean; dur?: number } = {}) => new Promise<void>((res) => {
          if (!a || !b || reduced) { res(); return; }
          const f = document.createElement("div");
          f.className = "pk-ghost" + (gold ? " gold" : "");
          const bb = document.createElement("b"); bb.textContent = nm; f.appendChild(bb);
          if (sub) { const ss = document.createElement("span"); ss.textContent = sub; f.appendChild(ss); }
          Object.assign(f.style, { left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px" });
          document.body.appendChild(f);
          const A = { left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px" };
          const B = { left: b.left + "px", top: b.top + "px", width: b.width + "px", height: b.height + "px" };
          const kf: Keyframe[] = o.kick
            ? [{ ...A, transform: "rotate(0deg) scale(1)" }, { offset: 0.3, left: (a.left - 14) + "px", top: (a.top - 16) + "px", transform: "rotate(-5deg) scale(1.04)" }, { ...B, transform: "rotate(0deg) scale(1)" }]
            : [{ ...A, transform: "rotate(-2deg) scale(1.03)" }, { ...B, transform: "rotate(0deg) scale(1)" }];
          const an = f.animate(kf, { duration: o.dur || 520, easing: "cubic-bezier(.3,.7,.2,1)", fill: "forwards" });
          an.onfinish = () => { f.remove(); res(); };
          an.oncancel = () => { f.remove(); res(); };
        });
        const burstAt = (sel: string, color: string) => {
          if (reduced) return;
          const e = document.querySelector(sel);
          if (!e) return;
          const r = e.getBoundingClientRect();
          for (let i = 0; i < 10; i++) {
            const d = document.createElement("span");
            d.className = "pk-burst"; d.style.background = color;
            d.style.left = (r.left + r.width / 2 - 5) + "px"; d.style.top = (r.top + r.height / 2 - 5) + "px";
            document.body.appendChild(d);
            const ang = Math.PI * 2 * i / 10 + Math.random() * 0.4, dist = 40 + Math.random() * 30;
            d.animate([{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: `translate(${Math.cos(ang) * dist}px,${Math.sin(ang) * dist}px) scale(.2)`, opacity: 0 }], { duration: 520, easing: "cubic-bezier(.2,.8,.3,1)" }).onfinish = () => d.remove();
          }
        };
        const sfxNope = () => snd("lock", { rate: 0.6, vol: 0.35 });
        const sfxKick = () => snd("rise", { rate: 1.8, vol: 0.35 });
        const note = (text: string, at: "l" | "r" = "r", gold = false) => setPkNote({ text, at, gold, n: Date.now() });

        // 라인업 줄 — 포지션마다 정원만큼. 정원을 넘긴 선수는 그 포지션 마지막 줄에 겹쳐 그린다(두 줄)
        type Ent = { r: any; ri: number };
        type Lane = { key: string; slot: string; k: number; last: boolean; ents: Ent[] };
        const slotEnts = (slot: string): Ent[] => l.roster.map((r: any, ri: number) => ({ r, ri })).filter(({ r }: Ent) => r.slot === slot);
        const slotFull = (slot: string) => slotEnts(slot).length >= slotLimitOf(slot);
        const lanes: Lane[] = [];
        roleList.forEach((slot) => {
          const ents = slotEnts(slot);
          const lim = Math.max(1, slotLimitOf(slot));
          for (let k = 0; k < lim; k++) lanes.push({ key: `${slot}#${k}`, slot, k, last: k === lim - 1, ents: k < lim - 1 ? (ents[k] ? [ents[k]] : []) : ents.slice(k) });
        });
        // 초과 정리 — 리더 본인이 초과 자리에 있으면 리더를 옮긴다(가운데 = 리더)
        const poMine = !!hasOverflow && po.leaderIdx === li;
        const selfEntry = l.roster.find((r: any) => r.playerIdx === -1);
        const leaderMove = poMine && !!selfEntry && selfEntry.slot === po.slot;
        // 고른 보유 카드 — 처음 열면 맨 앞
        const selIdx: number | null = dragCard === LEADER_CARD && leaderCard ? LEADER_CARD
          : dragCard !== null && dragCard >= 0 && dragCard < inv.length ? dragCard
          : leaderCard ? LEADER_CARD : inv.length ? 0 : null;
        const selCard: any = selIdx === null ? null : selIdx === LEADER_CARD ? leaderCard : inv[selIdx];
        const selPl = selCard && selCard.playerIdx >= 0 ? auction.players[selCard.playerIdx] : null;
        const pickMain: string | null = selPl && !selPl.isAllPos && selPl.mainPos && canSeePos(selPl) ? selPl.mainPos : null;
        // 줄이 지금 받을 수 있는지 — can(빈 자리) · over(황금 초과) · mv(리더 옮길 자리)
        const kindOf = (ln: Lane): "can" | "over" | "mv" | null => {
          if (!canManage || swapMode) return null;
          if (leaderMove) return !ln.ents.length && ln.slot !== po.slot && !(p1Role && ln.slot === p1Role) && !slotFull(ln.slot) ? "mv" : null;
          if (poMine || !selCard) return null;
          if (!ln.ents.length) return slotFull(ln.slot) ? null : "can";
          if (selCard.golden && ln.last && slotFull(ln.slot) && slotEnts(ln.slot).length <= slotLimitOf(ln.slot) && slotEnts(ln.slot).some(({ r }) => !r.golden)) return "over";
          return null;
        };
        const toIdx: number | null = pkTo !== null && lanes[pkTo] && (pkFly || (!pkBusy && kindOf(lanes[pkTo]))) ? pkTo : null;
        // 초과 배정하면 그 자리에 있던 사람에게 생길 일
        const overPreview = (ln: Lane) => {
          const ents = slotEnts(ln.slot);
          const cands = ents.filter(({ r }) => !r.golden && r.playerIdx !== -1);
          if (cands.length === 1) return `${rosterName(l, cands[0].r)} 보유로`;
          if (ents.some(({ r }) => r.playerIdx === -1)) return `${l.name} 이동`;
          return "초과";
        };

        // ── 배정 — 꽂힘 → (밀려난 선수가 튕겨 보유로) → 가운데 바뀜 → 다음 자리 테, 한 번에 하나씩 ──
        const runPlace = async (cardIdx: number, laneIdx: number, noFly = false) => {
          const ln = lanes[laneIdx];
          const isLeader = cardIdx === LEADER_CARD;
          const card: any = isLeader ? leaderCard : inv[cardIdx];
          if (!ln || !card || pkBusy) return;
          const slot = ln.slot, abbr = roleAbbr(slot), nm = cardName(card), gold = !!card.golden;
          const ents = slotEnts(slot);
          const full = ents.length >= slotLimitOf(slot);
          const cands = ents.filter(({ r }) => !r.golden && r.playerIdx !== -1);
          const src = document.querySelector(`[data-pk-held="${cardIdx}"]`) as HTMLElement | null;
          const a = rectOf(`[data-pk-held="${cardIdx}"]`), b = rectOf(`[data-pk-lane="${laneIdx}"]`);
          setPkBusy(true); setPkShow(card); setPkTo(laneIdx); setPkFly(!noFly);
          if (src && !noFly) src.style.opacity = ".15";
          const req = isLeader
            ? act({ action: "leader:setPos", leaderIdx: li, position: slot })
            : act({ action: "assign:place", leaderIdx: li, invIdx: cardIdx, slot, byLeaderIdx: myLeaderIdx });
          const [d] = await Promise.all([req, noFly ? Promise.resolve() : flyCard(a, b, nm, tierOf(card), gold)]);
          if (src) src.style.opacity = "";
          setPkFly(false); setPkTo(null);
          if (!d?.success) { setPkShow(null); setPkBusy(false); if (!d?.message) showToast("배정에 실패했습니다"); return; }
          const out: Ent | null = d.autoEjected && cands.length === 1 ? cands[0] : null;
          // 폴링(1.5초)을 기다리지 않고 바로 반영 — 서버와 같은 결과
          patchAuction((A) => {
            const L = A.leaders?.[li];
            if (!L) return;
            if (isLeader) {
              const si = L.roster.findIndex((r: any) => r.playerIdx === -1);
              if (si >= 0) { L.roster[si].slot = slot; L.roster[si].golden = gold; }
              else L.roster.push({ playerIdx: -1, slot, price: 0, golden: gold });
              L.position = slot;
            } else {
              const ci = (L.inventory || []).findIndex((c: any) => c.playerIdx === card.playerIdx);
              if (ci < 0) return; // 폴링이 먼저 반영했다
              const c = L.inventory[ci];
              L.inventory.splice(ci, 1);
              L.roster.push({ playerIdx: c.playerIdx, slot, price: c.price, golden: c.golden });
            }
            if (out) {
              const oi = L.roster.findIndex((r: any) => r.playerIdx === out.r.playerIdx);
              if (oi >= 0) { const o = L.roster[oi]; L.roster.splice(oi, 1); L.inventory.push({ playerIdx: o.playerIdx, price: o.price, golden: false }); }
            }
            if (d.overflow) A.pendingOverflow = { leaderIdx: li, slot };
          });
          if (out) setPkHide(out.r.playerIdx);
          sfxAssign();
          setPkStamp({ list: [{ k: ln.key, text: full ? "초과 배정" : "배정", gold }], n: Date.now() });
          setTimeout(() => burstAt(`[data-pk-lane="${laneIdx}"]`, gold ? "#d9a440" : "#e91e3f"), 30);
          note(full ? `${abbr} 초과 배정` : `${nm} → ${abbr}`, "r", gold);
          if (!isLeader) pushNotice({ kind: "assign", title: `배정 — ${nm}`, rows: [{ l: "포지션", v: abbr, pos: slot }] });
          if (out) {
            await pkSleep(440);
            const oName = rosterName(l, out.r);
            const t = document.querySelector(`[data-pk-pid="${out.r.playerIdx}"]`) as HTMLElement | null;
            if (t && window.matchMedia("(max-width: 1023px)").matches) t.scrollIntoView({ inline: "center", block: "nearest" });
            const lr = rectOf(`[data-pk-lane="${laneIdx}"]`), tr = rectOf(`[data-pk-pid="${out.r.playerIdx}"]`);
            sfxKick();
            await flyCard(lr && tr ? { left: lr.left + 8, top: lr.top + 4, width: tr.width, height: tr.height } : null, tr, oName, auction.players[out.r.playerIdx]?.peakTier || "", false, { kick: true, dur: 780 });
            setPkHide(null); setPkGrow(out.r.playerIdx); setPkNew((p) => [...p, out.r.playerIdx]); sfxSelect();
            note(`${oName} 보유로`, "r");
            await pkSleep(420);
            setPkShow(null);
            setDragCard(isLeader ? inv.length : inv.length - 1);
            await pkSleep(500);
          } else if (d.overflow) {
            setPkShake({ k: ln.key, n: Date.now() });
            await pkSleep(700);
            setPkShow(null);
          } else {
            await pkSleep(420);
            setPkShow(null);
            setDragCard(isLeader ? (inv.length ? 0 : null) : inv.length > 1 ? Math.min(cardIdx, inv.length - 2) : null);
            await pkSleep(680);
          }
          setPkBusy(false);
        };
        // ── 리더 옮기기 — 가운데가 리더일 때 빈 줄을 고르고 「이동」 ──
        const runMoveLeader = async (laneIdx: number) => {
          const ln = lanes[laneIdx];
          if (!ln || pkBusy || !leaderMove) return;
          const pos = ln.slot, abbr = roleAbbr(pos);
          const srcRow = document.querySelector("[data-pk-leadrow]") as HTMLElement | null;
          const a = rectOf("[data-pk-leadrow]"), b = rectOf(`[data-pk-lane="${laneIdx}"]`);
          setPkBusy(true); setPkShow({ playerIdx: -1, leader: true }); setPkTo(laneIdx); setPkFly(true);
          if (srcRow) srcRow.style.opacity = "0";
          const [d] = await Promise.all([
            act({ action: "overflow:leaderPos", leaderIdx: li, position: pos, byLeaderIdx: myLeaderIdx }),
            flyCard(a && b ? { left: a.left - 8, top: a.top - 14, width: b.width, height: b.height } : null, b, l.name, "리더", false),
          ]);
          if (srcRow) srcRow.style.opacity = "";
          setPkFly(false); setPkTo(null); setPkShow(null);
          if (!d?.success) { setPkBusy(false); if (!d?.message) showToast("포지션 지정에 실패했습니다"); return; }
          patchAuction((A) => {
            const L = A.leaders?.[li];
            if (!L) return;
            const si = L.roster.findIndex((r: any) => r.playerIdx === -1);
            if (si >= 0) L.roster[si].slot = pos;
            L.position = pos;
            A.pendingOverflow = { leaderIdx: null, slot: null };
          });
          sfxAssign();
          setPkStamp({ list: [{ k: `${pos}#0`, text: "이동" }], n: Date.now() });
          setTimeout(() => burstAt(`[data-pk-lane="${laneIdx}"]`, "#131313"), 30);
          note(`${l.name} → ${abbr}`, "r");
          await pkSleep(1100);
          setPkBusy(false);
        };
        // 최초 1회만 되돌릴 수 없다는 확인 → 이후 바로 배정. 리더 카드는 되돌릴 수 있어 확인 없이
        const requestPlace = (cardIdx: number, laneIdx: number, noFly = false) => {
          if (pkBusy) return;
          const ln = lanes[laneIdx];
          if (!ln) return;
          if (cardIdx === LEADER_CARD) { runPlace(cardIdx, laneIdx, noFly); return; }
          const card = inv[cardIdx];
          if (!card) return;
          if (!warnedRef.current) { setAssignWarn({ invIdx: cardIdx, slot: ln.slot, name: cardName(card), laneIdx, noFly }); return; }
          runPlace(cardIdx, laneIdx, noFly);
        };
        const onCta = () => {
          if (pkBusy || toIdx === null) return;
          if (leaderMove) { runMoveLeader(toIdx); return; }
          if (selIdx === null) return;
          requestPlace(selIdx, toIdx);
        };
        const onLane = (ln: Lane, idx: number) => {
          if (pkBusy) return;
          if (swapMode) {
            const e = ln.ents.length === 1 ? ln.ents[0] : null;
            if (!e || (p1Role && e.r.slot === p1Role)) return;
            if (swapPick.includes(e.ri)) { setSwapPick((prev) => prev.filter((x) => x !== e.ri)); sfxSelect(); return; }
            const firstSlot = swapPick.length === 1 ? l.roster[swapPick[0]]?.slot : null;
            if (swapPick.length >= 2 || (firstSlot && firstSlot === e.r.slot)) { sfxNope(); setPkShake({ k: ln.key, n: Date.now() }); return; }
            setSwapPick((prev) => [...prev, e.ri]);
            sfxSelect();
            return;
          }
          if (!canManage) return;
          if (!kindOf(ln)) { if (selCard || leaderMove) { sfxNope(); setPkShake({ k: ln.key, n: Date.now() }); } return; }
          setPkTo(pkTo === idx ? null : idx);
          sfxSelect();
        };
        const pickHeld = (idx: number) => {
          if (pkBusy || leaderMove || swapMode || draggingRef.current || idx === selIdx) return;
          setDragCard(idx); setPkTo(null); setPkRv(null); sfxSelect();
          const pid = idx === LEADER_CARD ? null : inv[idx]?.playerIdx;
          if (pid !== null && pid !== undefined) setPkNew((p) => p.filter((x) => x !== pid));
        };
        // 포지션 체인지(팀당 1회) — 줄 두 개를 골라 교환
        const runSwap = async () => {
          if (swapPick.length !== 2 || pkBusy) return;
          const [ra, rb] = swapPick;
          const ea = l.roster[ra], eb = l.roster[rb];
          if (!ea || !eb) return;
          const na = rosterName(l, ea), nb = rosterName(l, eb);
          const ka = lanes.find((x) => x.ents.some((e) => e.ri === ra))?.key, kb = lanes.find((x) => x.ents.some((e) => e.ri === rb))?.key;
          const d = await act({ action: "host:posSwap", leaderIdx: li, a: ra, b: rb, byLeaderIdx: myLeaderIdx });
          if (!d?.success) { if (!d?.message) showToast("포지션 교환에 실패했습니다"); return; }
          patchAuction((A) => {
            const L = A.leaders?.[li];
            const x = L?.roster?.[ra], y = L?.roster?.[rb];
            if (!L || !x || !y) return;
            [x.slot, y.slot] = [y.slot, x.slot];
            L.points = Math.max(0, L.points - S.posChangeCost);
            L.positionChanged = true;
          });
          sfxAssign(); setSwapMode(false); setSwapPick([]);
          setPkStamp({ list: [ka, kb].filter(Boolean).map((k) => ({ k: k as string, text: "교환" })), n: Date.now() });
          note(`${roleAbbr(ea.slot)} ↔ ${roleAbbr(eb.slot)}`, "r");
          pushNotice({ kind: "swap", title: "포지션 체인지", rows: [{ l: "교환", v: `${na} ↔ ${nb}` }, { l: "비용", v: `${S.posChangeCost.toLocaleString()} Pt` }] });
        };
        // 진행자 — 배정 해제(보유로) · 카드 회수(환불)
        const runUnassign = async (e: Ent) => {
          const nm = rosterName(l, e.r);
          const d = await act({ action: "host:unassign", leaderIdx: li, rosterIdx: e.ri });
          if (!d?.success) return;
          patchAuction((A) => {
            const L = A.leaders?.[li];
            const r = L?.roster?.[e.ri];
            if (!L || !r || r.playerIdx !== e.r.playerIdx) return;
            L.roster.splice(e.ri, 1);
            L.inventory.push({ playerIdx: r.playerIdx, price: r.price, golden: r.golden });
          });
          sfxSelect(); setPkNew((p) => [...p, e.r.playerIdx]); setPkGrow(e.r.playerIdx);
          note(`${nm} 보유로`, "r");
        };
        // 📌 확인 창 — 긴 안내 문장 대신 이름 · 무엇 · 얼마를 한눈에(인벤토리와 같은 결)
        const askRecall = (ci: number) => {
          const card = inv[ci];
          if (!card) return;
          setPkAsk({
            ic: "trash", title: "카드 회수", name: cardName(card), cost: `+${(card.price || 0).toLocaleString()}`, plus: true, ok: "회수",
            run: async () => {
              const d = await act({ action: "host:invRemove", leaderIdx: li, invIdx: ci });
              if (d?.success) {
                sfxSelect(); setDragCard(null); note(`${cardName(card)} 회수`, "l");
                patchAuction((a) => { const L = a.leaders?.[li]; if (!L) return; L.points += card.price || 0; const k = L.inventory.findIndex((c: any) => c.playerIdx === card.playerIdx); if (k >= 0) L.inventory.splice(k, 1); });
              } else if (!d?.message) showToast("회수에 실패했습니다");
            },
          });
        };
        const askScout = (card: any) => {
          const cp = auction.players[card.playerIdx];
          if (!cp) return;
          const chips = cp.isAllPos ? ["모스트"] : [...(revealFields.includes("mainPos") ? ["주 포지션"] : []), ...(revealFields.includes("subPos") ? ["부 포지션"] : []), ...(revealFields.includes("champions") ? ["모스트"] : [])];
          setPkAsk({
            ic: "search", title: "스카우터", name: cardName(card), chips, cost: `−${ownedScoutCostOf(cp).toLocaleString()}`, ref: `경매 중 ${scoutCostOf(cp).toLocaleString()}`, ok: "사용",
            run: async () => { await runScouter(card.playerIdx, true); setPkRv(card.playerIdx); },
          });
        };
        const askPlus = () => setPkAsk({
          ic: "plus", title: "칸 늘리기", once: true, big: `${benchCap}칸 → ${benchCap + 1}칸`, cost: `−${invPlusCost.toLocaleString()}`, ok: "늘리기",
          run: async () => {
            const d = await act({ action: "leader:invPlus", leaderIdx: li, byLeaderIdx: myLeaderIdx });
            if (d?.success) {
              sfxAssign();
              patchAuction((A) => { const L = A.leaders?.[li]; if (!L) return; if (!invPlusUsed(L)) { L.invExtra = (L.invExtra || 0) + 1; L.points = Math.max(0, L.points - invPlusCost); } });
              setPkGrow(-2); note("보유 칸 +1", "l");
            } else if (!d?.message) showToast("구매에 실패했습니다");
          },
        });
        // 키보드 — 1~9 줄, Enter 배정(이동), 방향키 보유 넘기기, Esc 닫기
        const heldOrder: number[] = [...(leaderCard ? [LEADER_CARD] : []), ...inv.map((_: any, i: number) => i)];
        pkKey.current = (e: KeyboardEvent) => {
          if (assignWarn || confirmCfg || pkAsk) return;
          const tg = e.target as HTMLElement | null;
          if (tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA" || tg.isContentEditable)) return;
          if (e.key === "Escape") { e.preventDefault(); if (swapMode) { setSwapMode(false); setSwapPick([]); } else if (!pkBusy) closeInv(); return; }
          if (pkBusy) return;
          if (/^[1-9]$/.test(e.key)) { const i = Number(e.key) - 1; if (lanes[i]) onLane(lanes[i], i); return; }
          if (e.key === "Enter") { if (tg && tg.tagName === "BUTTON") return; if (toIdx !== null) { e.preventDefault(); onCta(); } return; }
          if ((e.key === "ArrowDown" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowLeft") && selIdx !== null && heldOrder.length > 1) {
            e.preventDefault();
            const at = heldOrder.indexOf(selIdx);
            const nx = heldOrder[at + (e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1)];
            if (nx !== undefined) pickHeld(nx);
          }
        };

        const dragOk = canManage && !swapMode && !pkBusy && !poMine;
        const ICON_CHECK = <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
        const ICON_ARROW = <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}><path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m-5-5l5 5-5 5" /></svg>;
        const ICON_SEARCH = <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}><path strokeLinecap="round" d="M21 21l-5.2-5.2M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z" /></svg>;
        const ICON_PLUS = <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}><path strokeLinecap="round" d="M12 5v14M5 12h14" /></svg>;
        const ic = (k: string, cls = "") => <svg className={`pk-ic ${cls}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={PKI[k]} /></svg>;
        const stampIc = (text: string) => ic(text === "교환" ? "swap" : text === "이동" ? "arrow" : "check");

        // 배정 단추 — 움직이는 동안 ✓, 리더 옮길 땐 「JGL 이동」
        const ctaEl = (() => {
          if (!canManage) return null;
          if (pkShow) return <button type="button" className={`pk-cta done ${pkShow.golden ? "gold" : ""}`} disabled>{ICON_CHECK}</button>;
          if (swapMode) {
            const ps = swapPick.map((ri) => l.roster[ri]).filter(Boolean);
            const ok = ps.length === 2;
            return <button type="button" className="pk-cta" disabled={!ok} onClick={runSwap}>{ok ? <span key={swapPick.join("-")} className="lb">{roleAbbr(ps[0].slot)} ⇄ {roleAbbr(ps[1].slot)} 교환</span> : "교환"}</button>;
          }
          if (leaderMove) return <button type="button" className="pk-cta" disabled={toIdx === null} onClick={onCta}>{toIdx !== null ? <span key={`m-${toIdx}`} className="lb">{roleAbbr(lanes[toIdx].slot)} 이동</span> : "이동"}</button>;
          if (!selCard) return null;
          const k = toIdx !== null ? kindOf(lanes[toIdx]) : null;
          return (
            <button type="button" className={`pk-cta ${k === "over" ? "gold" : ""}`} disabled={toIdx === null || poMine} onClick={onCta}>
              {toIdx !== null ? <span key={`${selIdx}-${toIdx}`} className="lb">{roleAbbr(lanes[toIdx].slot)} {k === "over" ? "초과 배정" : "배정"}</span> : "배정"}
            </button>
          );
        })();

        // ── 머리 ──
        const head = (
          <header className="pk-hd">
            {lp ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={lp.avatarUrl} alt="" className={`pk-av ${lBidding ? "hot" : ""}`} />
            ) : (
              <span className={`pk-av ${lBidding ? "hot" : ""}`}>{l.name[0]}</span>
            )}
            <div className="pk-who-h">
              <p className="pk-nm"><b>{l.name}</b>{myLeaderIdx === li && <i>나</i>}{lBidding && <i className="hot">최고가</i>}{!mine && <i>열람 전용</i>}</p>
              <p className="pk-sub">
                {l.position && <span className="pk-pos">{l.position === ALL_POS ? "올 포지션" : roleAbbr(l.position)}</span>}
                {canManage && myLeaderIdx === li && (
                  <button type="button" className="pk-lnk ic" aria-label="내 포지션 변경" title="내 포지션 변경" disabled={!!l.selfPosChanged || poMine || pkBusy} onClick={() => { setSelfPosPick(null); setSelfPosOpen(true); sfxSelect(); }}>
                    {ic("cycle")}<span className="t">{l.selfPosChanged ? "내 포지션 변경 사용함" : "내 포지션 변경"}</span>
                  </button>
                )}
                {role === "host" && (
                  <>
                    <button type="button" className="pk-lnk" onClick={() => { closeInv(); setPosSetTarget(li); }}>{ic("aim")}{l.position ? "포지션 변경" : "포지션 지정"}</button>
                    <button type="button" className="pk-lnk" onClick={() => { closeInv(); setAdjustTarget(li); setAdjustAmount(""); }}>{ic("coin")}포인트 조정</button>
                  </>
                )}
              </p>
            </div>
            <div className="pk-pts"><b className={`pk-num ${lBidding ? "hot" : ""}`}>{l.points.toLocaleString()}</b><span>Point</span></div>
            <button type="button" className="pk-x" onClick={() => { if (!pkBusy) closeInv(); }} aria-label="닫기">
              <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </header>
        );

        // ── 왼쪽 보유 ──
        const tile = (idx: number) => {
          const isLead = idx === LEADER_CARD;
          const c: any = isLead ? leaderCard : inv[idx];
          if (!c) return null;
          const pid: number = isLead ? -1 : c.playerIdx;
          return (
            <button
              type="button"
              key={isLead ? "lead" : `inv-${pid}`}
              data-pk-held={idx}
              data-pk-pid={isLead ? undefined : pid}
              draggable={dragOk}
              onDragStart={(e) => { draggingRef.current = true; e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", "pk"); } catch {} if (selIdx !== idx) { setDragCard(idx); sfxSelect(); } setPkTo(null); }}
              onDragEnd={() => { setTimeout(() => { draggingRef.current = false; }, 0); setPkTo(null); }}
              onClick={() => pickHeld(idx)}
              className={`pk-ht ${c.golden ? "gold" : ""} ${selIdx === idx && !swapMode && !leaderMove ? "sel" : ""} ${!isLead && pkHide === pid ? "hid" : ""} ${!isLead && pkGrow === pid ? "grow" : ""}`}
            >
              {!isLead && pkNew.includes(pid) && <span className="new" />}
              <b>{cardName(c)}</b>
              <span className="mt">
                <span style={{ color: toneOf(c) }}>{tierOf(c)}</span>
                {!isLead && <i className="pk-num">{(c.price || 0).toLocaleString()}<small>Pt</small></i>}
              </span>
            </button>
          );
        };
        const emptyN = Math.max(0, benchCap - inv.length);
        const plusEl = (cls: string) => canManage ? (
          <button type="button" className={`pk-plus ${cls}`} disabled={invPlusUsed(l) || l.points < invPlusCost || pkBusy} onClick={askPlus}>
            {ICON_PLUS}{invPlusUsed(l) ? "칸 늘리기 사용함" : <>칸 늘리기 <em className="pk-num">{invPlusCost.toLocaleString()} Pt</em></>}
          </button>
        ) : null;
        const heldEl = (
          <section className={`pk-col l ${canManage && (poMine || swapMode) ? "lock" : ""}`}>
            <div className="pk-ch">
              {ic("bag")}<b>보유</b>
              <span className={`n pk-num ${overCap ? "over" : ""}`}>{inv.length}/{benchCap}</span>
              {overCap && <span className="w">{ic("lock")}입찰 불가</span>}
              {canManage && (
                <button type="button" className="pk-lnk pk-plush" disabled={invPlusUsed(l) || l.points < invPlusCost || pkBusy} onClick={askPlus}>
                  {ic("plus")}{invPlusUsed(l) ? "칸 늘리기 사용함" : <>칸 늘리기 <em className="pk-num">{invPlusCost.toLocaleString()}</em></>}
                </button>
              )}
              {pkNote?.at === "l" && <span key={pkNote.n} className={`pk-note ${pkNote.gold ? "gold" : ""}`}><i>✓</i>{pkNote.text}</span>}
            </div>
            <div className="pk-colin">
              <div className="pk-held">
                {leaderCard && tile(LEADER_CARD)}
                {inv.map((_: any, ci: number) => tile(ci))}
                {Array.from({ length: emptyN }).map((_, ei) => (
                  <div key={`slot-${ei}`} className={`pk-ht slot ${pkGrow === -2 && ei === emptyN - 1 ? "grow" : ""}`}>빈 칸</div>
                ))}
              </div>
              {plusEl("d")}
            </div>
          </section>
        );

        // ── 가운데 — 지금 놓을 것 ──
        const show: any = pkShow && !pkShow.leader ? pkShow : selCard;
        const spotEl = (() => {
          if (swapMode && canManage) {
            const picks = swapPick.map((ri) => l.roster[ri]).filter(Boolean);
            const box = (r: any, i: number) => (
              <span className="pk-swbox" key={i}>
                <span key={r ? `${r.slot}-${r.playerIdx}` : `x${i}`} className={`pk-mvbox ${r ? "on" : ""}`}>{r ? roleAbbr(r.slot) : ""}</span>
                <b>{r ? rosterName(l, r) : ""}</b>
              </span>
            );
            return (
              <section className="pk-spot">
                <div className="pk-sp fade" key="swap">
                  <div className="pk-sptop keep"><p className="pk-eb"><span className="pk-lchip">{ic("swap")}포지션 체인지</span><span className="pk-once">1회</span></p></div>
                  <p className="pk-name">자리 교환</p>
                  <p className="pk-paid">비용<b className="pk-num">{S.posChangeCost.toLocaleString()}</b>Pt</p>
                  <div className="pk-mv sw">{box(picks[0], 0)}{ic("swap")}{box(picks[1], 1)}</div>
                  {ctaEl && <div className="pk-asg">{ctaEl}</div>}
                </div>
              </section>
            );
          }
          if (leaderMove && canManage) {
            return (
              <section className="pk-spot">
                <div className="pk-sp fade" key="lead-move">
                  <div className="pk-sptop keep"><p className="pk-eb"><span className="pk-lchip">{ic("crown")}리더</span></p></div>
                  <p className="pk-name">{l.name}</p>
                  <div className="pk-mv">
                    <span className="pk-mvbox gold">{roleAbbr(po.slot)}</span>
                    {ICON_ARROW}
                    <span key={`to-${toIdx ?? "x"}`} className={`pk-mvbox ${toIdx !== null ? "on" : ""}`}>{toIdx !== null ? roleAbbr(lanes[toIdx].slot) : ""}</span>
                  </div>
                  {ctaEl && <div className="pk-asg">{ctaEl}</div>}
                </div>
              </section>
            );
          }
          if (!show) return <section className="pk-spot"><div className="pk-empty">보유 선수 없음</div></section>;
          const isLead = show.playerIdx === -1;
          const cp = isLead ? null : auction.players[show.playerIdx];
          const seen = !!cp && canSeePos(cp);
          const gold = !!show.golden;
          const tiers: any[] = isLead ? [["포지션", gold ? "올 포지션" : "미정", "", ""]]
            : gold ? [["티어", "비공개", "q", ""], ["슬롯", "자유 배정", "", ""]]
            : [["최고 티어", cp?.peakTier || "?", "", tierTone(cp?.peakTier)], ["현재 티어", cp?.currentTier || "?", "", tierTone(cp?.currentTier)]];
          const scoutRows: any[] = isLead || !cp ? []
            : seen ? revealParts(cp).map((x) => [x.l, x.v, "", ""])
            : (cp.isAllPos ? ["모스트"] : [...(revealFields.includes("mainPos") ? ["주 포지션"] : []), ...(revealFields.includes("subPos") ? ["부 포지션"] : []), ...(revealFields.includes("champions") ? ["모스트"] : [])]).map((t) => [t, "미확인", "q", ""]);
          const rvOn = pkRv === show.playerIdx && seen;
          const canScoutNow = !!cp && !isLead && !seen && mine && myLeaderIdx !== null && !pkShow && (!cp.isAllPos || cp.hasMost);
          const dl = (rows: any[], rv: boolean) => (
            <dl>
              {rows.map(([t, v, q, c]: any, i: number) => (
                <div key={`${t}-${q ? "q" : "v"}`}>
                  <dt>{ic(pkStatIcon(t))}{t}</dt>
                  <dd className={`${q ? "q" : ""} ${rv && !q ? "rv" : ""}`} style={{ ...(c ? { color: c } : {}), ...(rv ? { animationDelay: `${140 + i * 90}ms` } : {}) }}>{v}</dd>
                </div>
              ))}
            </dl>
          );
          return (
            <section className="pk-spot">
              <div className="pk-sp fade" key={`s-${isLead ? "L" : show.playerIdx}`}>
                <div className="pk-sptop"><p className="pk-eb">{isLead ? <span className="pk-lchip">{ic("crown")}리더</span> : gold ? <span className="pk-gchip">{ic("spark")}황금 카드</span> : null}</p></div>
                <p className={`pk-name ${gold && !isLead ? "gold" : ""}`}>{cardName(show)}</p>
                {!isLead && (
                  <p className="pk-paid">
                    낙찰가<b className="pk-num">{(show.price || 0).toLocaleString()}</b>Pt
                    {gold && <span className="pk-gchip pk-mchip">{ic("spark")}황금 카드</span>}
                    {canScoutNow && <button type="button" className="pk-scout m" onClick={() => askScout(show)}>{ICON_SEARCH}스카우터 <em className="pk-num">{ownedScoutCostOf(cp).toLocaleString()}</em></button>}
                    {role === "host" && auction.status === "진행중" && !pkShow && selIdx !== null && selIdx >= 0 && <button type="button" className="rc" onClick={() => askRecall(selIdx)}>회수</button>}
                  </p>
                )}
                <div className="pk-mid">
                  <div className="pk-grp">{dl(tiers, false)}{scoutRows.length > 0 && dl(scoutRows, rvOn)}</div>
                  {canScoutNow ? (
                    <button type="button" className="pk-scout d" onClick={() => askScout(show)}>{ICON_SEARCH}스카우터 <em className="pk-num">{ownedScoutCostOf(cp).toLocaleString()} Pt</em></button>
                  ) : canManage ? <span className="pk-scoutph" /> : null}
                </div>
                {ctaEl && <div className="pk-asg">{ctaEl}</div>}
              </div>
            </section>
          );
        })();

        // ── 오른쪽 라인업 ──
        const laneEl = (ln: Lane, idx: number) => {
          const kd = pkBusy ? null : kindOf(ln);
          const isTo = toIdx === idx;
          const stamp = pkStamp?.list.find((s) => s.k === ln.key);
          const shake = pkShake?.k === ln.key;
          const isPo = poMine && ln.slot === po.slot && ln.ents.length > 1;
          const swapE = swapMode && ln.ents.length === 1 && !(p1Role && ln.slot === p1Role) ? ln.ents[0] : null;
          let cls = "pk-lane";
          let body: React.ReactNode = null;
          let tag: React.ReactNode = null;
          if (isTo) {
            const k2 = leaderMove ? "mv" : kindOf(ln);
            if (k2 === "mv") { cls += " to"; body = <span className="pk-who"><b>{l.name}</b><span>리더</span></span>; }
            else if (k2 === "over") { cls += " to og"; body = <span className="pk-who"><b>{selCard ? cardName(selCard) : ""}</b><span>{overPreview(ln)}</span></span>; }
            else { cls += " to"; body = <span className="pk-who"><b>{selCard ? cardName(selCard) : ""}</b><span>{selCard ? tierOf(selCard) : ""}</span></span>; }
          } else if (!ln.ents.length) {
            cls += " empty";
            body = <span className="pk-who"><b>비어 있음</b></span>;
            if (kd === "can" || kd === "mv") cls += " can";
            if (kd === "can" && pickMain === ln.slot) tag = <span className="pk-tag">주 포지션</span>;
          } else if (ln.ents.length > 1) {
            cls += isPo ? " gold po" : " gold";
            const rows = [...ln.ents].sort((x, y) => Number(x.r.playerIdx === -1) - Number(y.r.playerIdx === -1));
            body = (
              <span className="pk-rows">
                {rows.map((e) => e.r.playerIdx === -1 ? (
                  <span key="L" className={`r ${leaderMove && isPo ? "lf" : ""}`} data-pk-leadrow={isPo ? "1" : undefined}><span>{l.name}</span><em>리더</em></span>
                ) : (
                  <span key={e.ri} className={`r ${e.r.golden ? "g" : ""}`}><span>{rosterName(l, e.r)}</span></span>
                ))}
              </span>
            );
            if (isPo) tag = <span className="pk-tag">초과</span>;
          } else {
            const r = ln.ents[0].r;
            if (r.golden) cls += " gold";
            if (r.playerIdx === -1) body = <span className="pk-who"><b>{l.name}</b><span style={{ color: "#8a8a8a" }}>리더</span></span>;
            else {
              const sp = auction.players[r.playerIdx];
              body = (
                <>
                  <span className="pk-who"><b>{rosterName(l, r)}</b><span style={{ color: r.golden ? "#b07a1f" : tierTone(sp?.peakTier) }}>{r.golden ? "올 포지션" : sp?.peakTier || "?"}</span></span>
                  <span className="pr pk-num">{(r.price || 0).toLocaleString()}<small>Pt</small></span>
                </>
              );
            }
          }
          if (!isTo && kd === "over") { cls += " over"; tag = <span className="pk-tag">초과 배정</span>; }
          if (swapMode && canManage) {
            const picked = !!swapE && swapPick.includes(swapE.ri);
            const firstSlot = swapPick.length === 1 ? l.roster[swapPick[0]]?.slot : null;
            const okPick = !!swapE && !picked && swapPick.length < 2 && !(firstSlot && firstSlot === ln.slot);
            cls += picked ? " to" : okPick ? " can" : " off";
          }
          if (stamp) cls += stamp.gold ? " flashg" : " flash";
          else if (shake) cls += " dbl";
          const canUn = role === "host" && auction.status === "진행중" && !swapMode && !poMine && !pkBusy && ln.ents.length === 1 && ln.ents[0].r.playerIdx !== -1;
          const live = !!(kd || swapE);
          return (
            <div
              key={ln.key}
              data-pk-lane={idx}
              className={cls}
              role={live ? "button" : undefined}
              tabIndex={live ? 0 : undefined}
              onClick={() => onLane(ln, idx)}
              onDragOver={(e) => { if (!draggingRef.current) return; const k3 = kindOf(ln); if (!k3 || k3 === "mv") return; e.preventDefault(); if (pkTo !== idx) setPkTo(idx); }}
              onDrop={(e) => { e.preventDefault(); const k3 = kindOf(ln); if (!draggingRef.current || !k3 || k3 === "mv" || selIdx === null) return; draggingRef.current = false; requestPlace(selIdx, idx, true); }}
            >
              <span className="pk-code">{roleAbbr(ln.slot)}</span>
              {body}
              {tag}
              {stamp && <span key={pkStamp?.n} className={`pk-stamp ${stamp.gold ? "gold" : ""}`}>{stampIc(stamp.text)}{stamp.text}</span>}
              {canUn && <button type="button" className="pk-unx" title="배정 해제" aria-label="배정 해제" onClick={(ev) => { ev.stopPropagation(); runUnassign(ln.ents[0]); }}>×</button>}
            </div>
          );
        };
        const lanesEl = (
          <section className="pk-col r">
            <div className="pk-ch">
              {ic("team")}<b>라인업</b>
              <span className="n pk-num">{l.roster.length}/{totalSlots}</span>
              {canManage && (swapMode ? (
                <button type="button" className="pk-lnk pk-chgh" onClick={() => { setSwapMode(false); setSwapPick([]); sfxSelect(); }}>취소</button>
              ) : (
                <button type="button" className="pk-lnk pk-chgh" disabled={!!l.positionChanged || l.points < S.posChangeCost || l.roster.length < 2 || poMine || pkBusy} onClick={() => { setSwapMode(true); setSwapPick([]); setPkTo(null); sfxSelect(); }}>
                  {ic("swap")}{l.positionChanged ? "체인지 사용함" : <>포지션 체인지 <em className="pk-num">{S.posChangeCost.toLocaleString()}</em></>}
                </button>
              ))}
              {pkNote?.at === "r" && <span key={pkNote.n} className={`pk-note ${pkNote.gold ? "gold" : ""}`}><i>✓</i>{pkNote.text}</span>}
            </div>
            <div className="pk-colin">
              <div className="pk-lanes">{lanes.map((ln, i) => laneEl(ln, i))}</div>
            </div>
            {canManage && (
              <div className="pk-lacts">
                {swapMode ? (
                  <>
                    <button type="button" className="pk-lnk" onClick={() => { setSwapMode(false); setSwapPick([]); sfxSelect(); }}>취소</button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="pk-lnk"
                    disabled={!!l.positionChanged || l.points < S.posChangeCost || l.roster.length < 2 || poMine || pkBusy}
                    onClick={() => { setSwapMode(true); setSwapPick([]); setPkTo(null); sfxSelect(); }}
                  >
                    {ic("swap")}{l.positionChanged ? "포지션 체인지 사용함" : <>포지션 체인지 <em className="pk-num">{S.posChangeCost.toLocaleString()} Pt</em></>}
                  </button>
                )}
              </div>
            )}
          </section>
        );

        return (
          <div className="pk-back" onClick={() => { if (!pkBusy) closeInv(); }}>
            <div className="pk-modal" role="dialog" aria-label={`${l.name} 인벤토리`} onClick={(e) => e.stopPropagation()}>
              {head}
              <div className="pk-body">{heldEl}{spotEl}{lanesEl}</div>
              {ctaEl && <div className="pk-foot">{ctaEl}</div>}
            </div>

            {pkAsk && (
              <div className="pk-cfm" onClick={(e) => { e.stopPropagation(); setPkAsk(null); }}>
                <div className="pk-cfm-bx pk-ask" onClick={(e) => e.stopPropagation()}>
                  <h3>{ic(pkAsk.ic)}{pkAsk.title}{pkAsk.once && <span className="pk-once">1회</span>}</h3>
                  {pkAsk.name && <p className="nm">{pkAsk.name}</p>}
                  {pkAsk.chips?.length > 0 && <div className="chips">{pkAsk.chips.map((c: string) => <span key={c}>{c}</span>)}</div>}
                  {pkAsk.big && <p className="big pk-num">{pkAsk.big}</p>}
                  <p className="cost"><b className={`pk-num ${pkAsk.plus ? "plus" : ""}`}>{pkAsk.cost}</b>Point{pkAsk.ref && <em className="pk-num">{pkAsk.ref}</em>}</p>
                  <div className="bt">
                    <button type="button" className="c" onClick={() => setPkAsk(null)}>취소</button>
                    <button type="button" className="o" autoFocus onClick={async () => { const a = pkAsk; setPkAsk(null); await a.run(); }}>{pkAsk.ok}</button>
                  </div>
                </div>
              </div>
            )}

            {/* 최초 1회 — 배정은 되돌릴 수 없다 */}
            {assignWarn && (
              <div className="pk-cfm" onClick={(e) => { e.stopPropagation(); setAssignWarn(null); }}>
                <div className="pk-cfm-bx" onClick={(e) => e.stopPropagation()}>
                  <h3>배정하면 되돌릴 수 없습니다</h3>
                  <p>{assignWarn.name} → {roleAbbr(assignWarn.slot)}</p>
                  <div className="bt">
                    <button type="button" className="c" onClick={() => setAssignWarn(null)}>취소</button>
                    <button
                      type="button"
                      className="o"
                      autoFocus
                      onClick={() => {
                        const w = assignWarn;
                        warnedRef.current = true;
                        setAssignWarn(null);
                        if (w) runPlace(w.invIdx, w.laneIdx ?? lanes.findIndex((x) => x.slot === w.slot), w.noFly);
                      }}
                    >
                      배정
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* 진행자 대행 슬롯 배정 (진행자 화면에서 배정 대기 시 — 좌측 레일 SlotBoard로도 가능) */}

      {/* 📌 정원 2 이상 슬롯이 초과된 경우 — 서버가 누구를 뺄지 정할 수 없으므로 선택 팝업을 띄운다.
             (후보가 한 명이면 서버가 자동 복귀시키므로 이 팝업은 뜨지 않는다) */}
      {hasOverflow && (isMyOverflow || role === "host") && (() => {
        const ol = auction.leaders[po.leaderIdx];
        if (!ol) return null;
        const list = ol.roster
          .map((r: any, ri: number) => ({ r, ri }))
          .filter(({ r }: any) => r.slot === po.slot && !r.golden && r.playerIdx !== -1);
        if (list.length < 2) return null;
        return (
          <AucModal
            label="Overflow"
            tone="danger"
            title={`[${roleAbbr(po.slot)}] 정원을 넘겼습니다`}
            desc={`${ol.name} 팀 · 내보낼 선수를 한 명 선택하세요. 선택한 선수는 보유 선수로 돌아가며, 원하는 포지션에 다시 배정할 수 있습니다.`}
          >
            <div className="mt-4 border-t border-[#ededed]">
              {list.map(({ r, ri }: any) => {
                const sp = auction.players[r.playerIdx];
                const scouted = sp && canSeePos(sp);
                return (
                  <button
                    key={ri}
                    onClick={async () => {
                      const nm = rosterName(ol, r);
                      const d = await act({ action: "overflow:toInventory", leaderIdx: po.leaderIdx, rosterIdx: ri, byLeaderIdx: myLeaderIdx });
                      if (d?.success) {
                        sfxSelect();
                        showToast(`${nm} 선수가 보유 선수로 돌아왔습니다 — 원하는 포지션에 배정하세요`);
                        // 폴링을 기다리지 않고 즉시 반영
                        patchAuction((a) => {
                          const L = a.leaders?.[po.leaderIdx];
                          const ent = L?.roster?.[ri];
                          if (!L || !ent) return;
                          L.roster.splice(ri, 1);
                          L.inventory.push({ playerIdx: ent.playerIdx, price: ent.price, golden: false });
                          a.pendingOverflow = { leaderIdx: null, slot: null };
                        });
                      } else showToast(d?.message || "정리에 실패했습니다");
                    }}
                    className="w-full flex items-center gap-3 px-1 py-3 border-b border-[#ededed] text-left transition-colors hover:bg-[#f7f7f7] active:bg-[#f2f2f2]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-black text-[#131313] auc-wrap">{rosterName(ol, r)}</span>
                      <span className="block text-[10px] font-bold text-[#5a5a5a] auc-wrap mt-0.5">
                        {sp?.peakTier || "?"}<span className="text-gray-700 mx-1">·</span>{sp?.currentTier || "?"}
                        {scouted && <span className="text-[#5a5a5a] ml-2">{revealParts(sp).map((x: any) => x.v).join(" · ")}</span>}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11px] font-black text-[#5a5a5a] tabular-nums">{r.price?.toLocaleString()}</span>
                    <span className="shrink-0 text-[10px] font-black text-[#e91e3f]">내보내기 ›</span>
                  </button>
                );
              })}
            </div>
          </AucModal>
        );
      })()}

      {/* 📮 알림함 — 스카우터 · 배정 · 포지션 체인지 기록(나에게만)
             📌 2026-11-22 사이트 위 종 알림과 같은 결 — 머리(알림함 + 새 알림 수 · 모두 지우기 · 닫기), 줄마다 아이콘 칸 · 종류 글자 · 시각 · 제목.
                방 공용 팝업 틀(영문 라벨 · 위 선 · 아래 분할 단추)과 안내 문장은 걷었다. 폰은 아래에 붙는다 */}
      {noticeOpen && (() => {
        const KIND: Record<string, string> = { scout: "스카우터", swap: "포지션 체인지", assign: "배정" };
        // ⚠ 창 안 스크롤 금지 — 한 쪽에 화면 높이만큼만, 나머지는 ‹ › 로 넘긴다
        const per = Math.max(3, Math.min(8, Math.floor(((typeof window !== "undefined" ? window.innerHeight : 800) - 230) / 92)));
        const pages = Math.max(1, Math.ceil(notices.length / per));
        const pg = Math.min(noticePage, pages - 1);
        return (
          <div className="pk-back pk-top" onClick={() => setNoticeOpen(false)}>
            <div onClick={(e) => e.stopPropagation()} className="pk-pop wide" role="dialog" aria-label="알림함">
              <div className="pk-pop-hd">
                <h3>{pkIc("bell")}알림함</h3>
                {noticeNewN > 0 && <span className="pk-newn pk-num">{noticeNewN}</span>}
                {notices.length > 0 && (
                  <button
                    type="button"
                    onClick={() => { setNotices([]); setNoticeUnread(0); setNoticeNewN(0); try { localStorage.removeItem(noticeKey(roleKeyRef.current)); } catch {} sfxSelect(); showToast("알림함을 비웠습니다"); }}
                    className="pk-lnk pk-clear"
                  >
                    {pkIc("trash")}모두 지우기
                  </button>
                )}
                <button type="button" className="pk-x" onClick={() => setNoticeOpen(false)} aria-label="닫기">
                  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
              <div className="pk-nlist">
                {notices.length === 0 ? (
                  <p className="pk-nempty">{pkIc("bell")}아직 기록이 없습니다</p>
                ) : (
                  notices.slice(pg * per, pg * per + per).map((n, nk) => {
                    const ni = pg * per + nk;
                    const k = KIND[n.kind] || "알림";
                    // 제목 앞 종류 말머리(「배정 — 」 등)는 종류 글자와 겹쳐 뗀다. 제목이 종류 이름뿐이면(포지션 체인지) 첫 줄 값을 제목으로 올린다
                    const head = String(n.title || "").replace(/^(스카우터|배정|포지션 체인지)\s*(—\s*)?/, "");
                    const rows = head ? (n.rows || []) : (n.rows || []).slice(1);
                    const title = head || n.rows?.[0]?.v || n.title;
                    return (
                      /* 📌 왼쪽 아이콘 칸은 뺐다(운영자 "아이콘이 절반") — 종류 글자가 이미 있어 겹친다 */
                      <div key={n.id} className={`pk-nrow ${ni < noticeNewN ? "ux-in" : ""}`}>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="pk-nkind">{pkIc(n.kind === "scout" ? "search" : n.kind === "swap" ? "swap" : n.kind === "assign" ? "check" : "bell")}{k}</span>
                            {ni < noticeNewN && <span className="w-1.5 h-1.5 rounded-full bg-[#e03131]" />}
                            <span className="ml-auto shrink-0 text-[11px] sm:text-[12px] font-bold text-[#a3a3a3] tabular-nums">
                              {new Date(n.at).toLocaleTimeString("ko-KR", { hour12: false, hour: "2-digit", minute: "2-digit" })}
                            </span>
                          </div>
                          <p className="mt-0.5 sm:mt-1 text-[14px] sm:text-[17px] font-black text-[#131313] auc-wrap">{title}</p>
                          {n.body && <p className="mt-1 text-[12px] sm:text-[14px] font-bold text-[#6b6b6b] leading-relaxed break-keep">{n.body}</p>}
                          {rows.length > 0 && (
                            <div className="mt-1.5 sm:mt-2 flex flex-wrap gap-x-4 sm:gap-x-6 gap-y-1">
                              {rows.map((r: any, ri: number) => (
                                <span key={ri} className="flex items-baseline gap-1.5 min-w-0">
                                  <span className="shrink-0 text-[11px] sm:text-[12px] font-bold text-[#8e8e8e]">{r.l}</span>
                                  <span className="text-[13px] sm:text-[15px] font-black text-[#131313] break-keep">{r.v}</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              {pages > 1 && (
                <div className="pk-pager">
                  <button type="button" aria-label="앞 쪽" disabled={pg === 0} onClick={() => { setNoticePage(pg - 1); sfxSelect(); }}>
                    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}><path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6" /></svg>
                  </button>
                  <span className="pk-num"><b>{pg + 1}</b> / {pages}</span>
                  <button type="button" aria-label="다음 쪽" disabled={pg >= pages - 1} onClick={() => { setNoticePage(pg + 1); sfxSelect(); }}>
                    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}><path strokeLinecap="round" strokeLinejoin="round" d="M9 6l6 6-6 6" /></svg>
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* 🔔 스카우터 결과 즉시 팝업 — 잠깐 떴다 스스로 사라진다
             📌 2026-11-22 흰 둥근 판 + 왼쪽 빨간 동그라미(공용 토스트와 같은 결). 영문 라벨 · 빨간 테 · 위 선은 걷었다. 자리 · 움직임은 그대로 */}
      {scoutFx && (
        <div className="fixed top-20 lg:top-28 inset-x-3 lg:inset-x-auto lg:right-8 lg:w-[284px] z-[126] pointer-events-none animate-[scoutIn_5.5s_ease-in-out_forwards]">
          <div className="rounded-[16px] bg-white px-4 pt-3.5 pb-3 shadow-[0_0_0_1px_rgba(0,0,0,0.07),0_18px_40px_-16px_rgba(19,19,19,0.32)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="shrink-0 w-[26px] h-[26px] rounded-full bg-[#e03131] flex items-center justify-center">
                <svg className="w-[14px] h-[14px]" fill="none" viewBox="0 0 24 24" stroke="#fff" strokeWidth={2.6}><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" /></svg>
              </span>
              <span className="shrink-0 text-[11px] font-bold text-[#8e8e8e]">스카우터</span>
              <span className="text-[14px] font-black text-[#131313] auc-wrap">{scoutFx.name}</span>
            </div>
            <div className="mt-2 pl-9 items-baseline" style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", columnGap: 10, rowGap: 2 }}>
              {scoutFx.rows?.map((r: any, ri: number) => (
                <React.Fragment key={ri}>
                  <span className="whitespace-nowrap text-[11px] font-bold text-[#8e8e8e]">{r.l}</span>
                  <span className="text-[14px] font-black text-[#131313] auc-wrap">{r.v}</span>
                </React.Fragment>
              ))}
            </div>
          </div>
          <style dangerouslySetInnerHTML={{__html: `
            @keyframes scoutIn {
              0%   { opacity: 0; transform: translateX(24px); }
              6%   { opacity: 1; transform: translateX(0); }
              88%  { opacity: 1; transform: translateX(0); }
              100% { opacity: 0; transform: translateX(16px); }
            }
          `}} />
        </div>
      )}

      {/* 공용 확인 모달 */}
      {confirmCfg && (
        <AucModal
          label="Confirm"
          tone="danger"
          title={confirmCfg.title}
          desc={confirmCfg.message}
          onClose={() => setConfirmCfg(null)}
          actions={[
            { text: "취소", onClick: () => setConfirmCfg(null) },
            { text: confirmCfg.confirmLabel || "확인", kind: "primary", onClick: () => { confirmCfg.onConfirm(); setConfirmCfg(null); } },
          ]}
        />
      )}

      {/* 경매 시작 시 강제로 뜨던 포지션 선택 팝업은 없앴다 —
         이제 리더은 인벤토리의 리더 카드로 존재하고, 원할 때 배정하면 된다 */}


      {/* 리더: 포지션 변경 — 확정한 뒤에도 팀당 한 번은 바꿀 수 있다 */}
      {/* 📌 2026-11-28 내 포지션 변경 — 인벤토리 픽 화면과 같은 결. 줄을 고르면 빨강으로 채워지고 단추가 「ADC → MID」(팀당 1회라 두 번 누른다) */}
      {selfPosOpen && myLeader && myLeaderIdx !== null && (() => {
        const close = () => { setSelfPosOpen(false); setSelfPosPick(null); };
        const cur0: string = myLeader.position || "";
        const opts = roleList.map((r) => {
          const taken = myLeader.roster.filter((x: any) => x.slot === r && x.playerIdx !== -1).length;
          return { r, full: taken >= slotLimitOf(r), now: cur0 === r };
        });
        const pick = selfPosPick && opts.some((o) => o.r === selfPosPick && !o.full && !o.now) ? selfPosPick : null;
        const fromAbbr = !cur0 ? "" : cur0 === ALL_POS ? "올 포지션" : roleAbbr(cur0);
        const run = async () => {
          if (!pick) return;
          const r = pick;
          const d = await act({ action: "leader:setPos", leaderIdx: myLeaderIdx, position: r });
          if (!d?.success) { if (!d?.message) showToast("변경에 실패했습니다"); return; }
          sfxAssign(); close();
          patchAuction((a) => {
            const l = a.leaders[myLeaderIdx];
            if (!l) return;
            if (l.position && l.position !== ALL_POS) l.selfPosChanged = true;
            l.position = r;
            const si = l.roster.findIndex((x: any) => x.playerIdx === -1);
            if (si >= 0) l.roster[si].slot = r;
            else l.roster.push({ playerIdx: -1, slot: r, price: 0, golden: false });
          });
          if (invModal !== null) {
            setPkNote({ text: `${myLeader.name} → ${roleAbbr(r)}`, at: "r", n: Date.now() });
            setPkStamp({ list: [{ k: `${r}#0`, text: "이동" }], n: Date.now() });
          } else showToast(`포지션을 ${roleAbbr(r)}(으)로 변경했습니다`, "ok");
        };
        return (
          <div className="pk-back pk-top" onClick={close}>
            <div className="pk-pop" role="dialog" aria-label="내 포지션 변경" onClick={(e) => e.stopPropagation()}>
              <div className="pk-pop-hd">
                <h3>{pkIc("cycle")}내 포지션 변경</h3>
                <span className="pk-once">1회</span>
                <button type="button" className="pk-x" onClick={close} aria-label="닫기">
                  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
              <div className="pk-pop-list">
                {opts.map(({ r, full, now }) => {
                  const on = pick === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      disabled={full || now}
                      onClick={() => { setSelfPosPick(on ? null : r); sfxSelect(); }}
                      className={`pk-lane ${now ? "now" : full ? "off" : on ? "to" : "can"}`}
                    >
                      <span className="pk-code">{roleAbbr(r)}</span>
                      <span className="pk-who"><b>{r}</b>{(now || full) && <span>{now ? "지금" : "가득 참"}</span>}</span>
                    </button>
                  );
                })}
              </div>
              <div className="pk-pop-ft">
                <button type="button" className="pk-cta" disabled={!pick} onClick={run}>
                  {pick ? <span key={pick} className="lb">{fromAbbr ? `${fromAbbr} → ${roleAbbr(pick)}` : roleAbbr(pick)}</span> : "변경"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 진행자: 경매 제목 수정 */}
      {titleEdit !== null && (
        <AucModal
          label="Edit Title"
          title="경매 제목 수정"
          desc="경매 목록과 경매장 상단에 표시되는 이름입니다."
          onClose={() => setTitleEdit(null)}
          actions={[
            { text: "취소", onClick: () => setTitleEdit(null) },
            {
              text: "저장",
              kind: "primary",
              disabled: !titleEdit.trim(),
              onClick: async () => {
                const t = titleEdit.trim();
                const d = await act({ action: "host:title", title: t });
                if (d?.success) {
                  patchAuction((a) => { a.title = t; });
                  showToast("경매 제목을 변경했습니다");
                  setTitleEdit(null);
                } else showToast(d?.message || "제목 변경에 실패했습니다");
              },
            },
          ]}
        >
          <input
            value={titleEdit}
            autoFocus
            maxLength={60}
            onChange={(e) => setTitleEdit(e.target.value.slice(0, 60))}
            placeholder="경매 제목"
            className="w-full mt-5 bg-transparent border-0 border-b border-[#dcdcdc] focus:border-[#5a5a5a] px-0 py-2.5 text-base font-black text-[#131313] outline-none transition-colors placeholder:text-gray-700 placeholder:font-bold"
          />
          <p className="auc-mono text-[10px] text-[#5a5a5a] mt-2 text-right">{titleEdit.length}/60</p>
        </AucModal>
      )}

      {/* 전략 타임 시작 모달 */}
      {strategyModalOpen && (
        <AucModal
          label="Strategy Time"
          tone="info"
          title="전략 타임 시작"
          desc="리더와 선정된 팀원들이 전략을 논의하는 시간입니다. 진행 시간을 선택하세요. (진행 중 입찰 중지)"
          onClose={() => setStrategyModalOpen(false)}
          actions={[{ text: "취소", onClick: () => setStrategyModalOpen(false) }]}
        >
          <div className="flex mt-5 border-t border-b border-[#ededed]">
            {[1, 3, 5].map((min) => (
              <button
                key={min}
                onClick={async () => {
                  setStrategyModalOpen(false);
                  sfxSelect();
                  const d = await act({ action: "host:strategy", seconds: min * 60 });
                  // 폴링을 기다리지 않고 즉시 카운트다운이 돌게 한다
                  if (d?.success) patchAuction((a) => { a.strategyUntil = new Date(serverNow() + min * 60 * 1000).toISOString(); });
                }}
                className="flex-1 py-4 text-base font-black text-[#131313] border-l border-[#ededed] first:border-l-0 hover:bg-blue-500/10 hover:text-blue-700 transition-colors"
              >
                {min}<span className="text-[11px] font-bold text-[#5a5a5a] ml-0.5">분</span>
              </button>
            ))}
          </div>
        </AucModal>
      )}

      {/* 포지션 체인지 모달 */}
      {posSwapTarget && (() => {
        const leader = auction.leaders[posSwapTarget.leaderIdx];
        return (
          <AucModal
            label="Position Change"
            title={`${leader.name} — 포지션 체인지`}
            desc={`교환할 두 선수를 선택하세요. (${S.posChangeCost.toLocaleString()} Point · 팀당 1회)`}
            onClose={() => { setPosSwapTarget(null); setSwapA(""); setSwapB(""); }}
            actions={[
              { text: "취소", onClick: () => { setPosSwapTarget(null); setSwapA(""); setSwapB(""); } },
              {
                text: swapA !== "" && swapB !== "" ? "교환하기" : `${2 - [swapA, swapB].filter((x) => x !== "").length}명 더 선택`,
                kind: "primary",
                disabled: swapA === "" || swapB === "",
                onClick: async () => {
                  if (swapA === "" || swapB === "" || swapA === swapB) { showToast("서로 다른 두 선수를 선택해주세요"); return; }
                  const na = rosterName(leader, leader.roster[Number(swapA)]), nb = rosterName(leader, leader.roster[Number(swapB)]);
                  const d = await act({ action: "host:posSwap", leaderIdx: posSwapTarget.leaderIdx, a: Number(swapA), b: Number(swapB), byLeaderIdx: myLeaderIdx });
                  if (d?.success) { sfxAssign(); showToast(`${na} ↔ ${nb} 포지션 교환 완료`); pushNotice({ kind: "swap", title: "포지션 체인지", rows: [{ l: "교환", v: `${na} ↔ ${nb}` }, { l: "비용", v: `${S.posChangeCost.toLocaleString()} Pt` }] }); setPosSwapTarget(null); setSwapA(""); setSwapB(""); }
                  else showToast(d?.message || "포지션 교환에 실패했습니다");
                },
              },
            ]}
          >
            {/* 선수 선택 — 선으로만 나뉜 목록 */}
            <div className="mt-4 border-t border-[#ededed] max-h-[42vh] overflow-y-auto [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-[#d4d4d4]">
              {leader.roster.map((r: any, ri: number) => {
                if (p1Role && r.slot === p1Role) return null; // 선경매 포지션은 교환 불가
                const sel = swapA === String(ri) ? 1 : swapB === String(ri) ? 2 : 0;
                return (
                  <button
                    key={ri}
                    type="button"
                    onClick={() => {
                      sfxSelect();
                      if (sel === 1) setSwapA("");
                      else if (sel === 2) setSwapB("");
                      else if (swapA === "") setSwapA(String(ri));
                      else if (swapB === "") setSwapB(String(ri));
                      else showToast("이미 2명을 선택했습니다. 선택을 해제한 뒤 다시 고르세요");
                    }}
                    className={`w-full flex items-center gap-2.5 px-1 py-2.5 border-b border-[#ededed] text-left transition-colors ${sel ? "bg-[#e91e3f]/10" : "hover:bg-[#f7f7f7]"}`}
                  >
                    <span className={`shrink-0 w-9 text-[10px] font-black tracking-wider ${roleColor(r.slot).text}`}>{roleAbbr(r.slot)}</span>
                    <span className="flex-1 min-w-0 auc-wrap text-[13px] font-black text-[#131313]">
                      {rosterName(leader, r)}
                      {r.playerIdx === -1 && <span className="ml-1.5 text-[9px] text-[#5a5a5a] font-black">리더</span>}
                    </span>
                    <span className={`shrink-0 w-5 h-5 flex items-center justify-center text-[10px] font-black border ${sel ? "border-[#e91e3f] bg-[#e91e3f] text-white" : "border-[#e4e4e4] text-transparent"}`}>{sel || ""}</span>
                  </button>
                );
              })}
            </div>
          </AucModal>
        );
      })()}

      {/* 다음 매물 전환 배너 — 호명 즉시 전원 인지
             📌 2026-11-22 흰 둥근 판 + 왼쪽 빨간 확성기 동그라미(공용 토스트 · 스카우터 팝업과 같은 결).
                영문 머리말(Next Player) · 빨간 그라데이션 테 · 검은 그림자는 걷었다. 자리 · 움직임은 그대로 */}
      {nextFx !== null && (
        <div className="fixed top-32 left-1/2 -translate-x-1/2 z-[125] pointer-events-none w-max max-w-[calc(100vw-32px)]">
          <div className="animate-[nextFxIn_2.2s_ease-in-out_forwards]">
            <div className="flex items-center gap-3 rounded-[16px] bg-white pl-3 pr-5 py-3 shadow-[0_0_0_1px_rgba(0,0,0,0.07),0_18px_40px_-16px_rgba(19,19,19,0.32)]">
              <span className="shrink-0 w-8 h-8 rounded-full bg-[#e03131] flex items-center justify-center">
                <MegaphoneIcon className="w-4 h-4 text-white" />
              </span>
              <p className="min-w-0 auc-wrap text-[17px] font-black text-[#131313] tracking-tight leading-tight">
                {nextFx} <span className="text-[13px] font-bold text-[#8e8e8e]">경매 시작</span>
              </p>
            </div>
          </div>
          <style dangerouslySetInnerHTML={{__html: `
            @keyframes nextFxIn {
              0% { opacity: 0; transform: translateY(-16px) scale(0.92); }
              12%, 82% { opacity: 1; transform: translateY(0) scale(1); }
              100% { opacity: 0; transform: translateY(-10px) scale(0.96); }
            }
          `}} />
        </div>
      )}

      {/* 황금카드 소환 연출 — 홀로그램 포일 카드가 옆면에서 회전하며 정면으로 착지한다 */}
      {goldenFx && (
        <div className="fixed inset-0 z-[135] pointer-events-none overflow-hidden">
          {/* 배경 딤 + 골드 비네트 */}
          <div className="absolute inset-0 animate-[gcBackdrop_4.3s_ease-in-out_forwards]" style={{ background: "radial-gradient(ellipse at 50% 50%, rgba(24,17,3,0.9) 0%, rgba(0,0,0,0.97) 100%)" }}></div>

          {/* 착지 후 퍼지는 광선 */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[620px] h-[620px] animate-[gcRays_4.3s_linear_forwards]">
            {[0, 30, 60, 90, 120, 150].map((deg) => (
              <span key={deg} className="absolute top-1/2 left-1/2 w-[620px] h-[2px] -translate-x-1/2 -translate-y-1/2 bg-gradient-to-r from-transparent via-yellow-300/25 to-transparent" style={{ transform: `translate(-50%,-50%) rotate(${deg}deg)` }}></span>
            ))}
          </div>

          {/* 중앙 글로우 */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] h-[420px] bg-yellow-400/20 blur-[100px] rounded-full animate-[gcGlow_4.3s_ease-in-out_forwards]"></div>

          {/* 리플 — 덱에서 튕겨 나온 '일반 카드'가 먼저 스쳐 간다 (사운드의 촤르르 구간).
              장수를 줄이고 간격을 벌려, 스치는 하나하나가 카드로 보이도록 한다. */}
          {[0, 0.2, 0.42, 0.62].map((d, i) => (
            <span key={i} className="auc-gdeal-fly" style={{ animationDelay: `${0.12 + d}s`, marginTop: `${(i - 1.5) * 40}px` }}></span>
          ))}

          {/* 착지 스냅 — 테이블에 꽂히는 납작한 파문 */}
          <span className="auc-gcard-snap"></span>
          <span className="auc-gcard-snap" style={{ animationDelay: "0.08s", borderColor: "rgba(251,191,36,.5)" }}></span>

          {/* ══ 홀로그램 포일 카드 ══ */}
          <div className="auc-gcard-stage">
            <div className="auc-gcard-outer">
              <div className="auc-gcard-spin">
                <div className="auc-gcard">
                  <div className="auc-gcard-face">
                    {/* ── 위: 초상 창 — 정체를 감춘 실루엣 ── */}
                    <div className="auc-gcard-window">
                      <span className="auc-gcard-guilloche"></span>
                      {/* 카드를 가로지르는 거대 워드마크 */}
                      <span className="auc-gcard-word">ALL</span>
                      {/* 실루엣 */}
                      <span className="auc-gcard-figure">
                        <svg viewBox="0 0 64 58" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                          <circle cx="32" cy="16" r="13" />
                          <path d="M32 32c14.4 0 26 9.6 26 21.4V58H6v-4.6C6 41.6 17.6 32 32 32z" />
                        </svg>
                      </span>
                      {/* 일련번호 · 등급 */}
                      <span className="absolute top-2.5 left-3 auc-label-xs text-yellow-500/70">No.007</span>
                      <span className="absolute top-2.5 right-3 auc-label-xs text-yellow-300/85">Golden</span>
                    </div>

                    {/* ── 아래: 명판 ── */}
                    <div className="auc-gcard-plate">
                      <p className="text-[21px] font-black tracking-tight leading-none auc-gold-text">올 포지션</p>
                      <p className="auc-label-xs text-yellow-500/60 mt-1.5">All Position</p>

                      {/* 능력치 — 이름과 겹치지 않는 정보만: 시작가와 비공개 티어 */}
                      <div className="flex mt-3 pt-2.5 border-t border-yellow-400/25">
                        <div className="flex-1 pr-3">
                          <p className="auc-label-xs text-yellow-600/70">시작가</p>
                          <p className="text-[13px] font-black text-yellow-100 leading-tight mt-1 tabular-nums">{(S.goldenBasePrice ?? 4000).toLocaleString()}</p>
                        </div>
                        <span className="w-px bg-yellow-400/20"></span>
                        <div className="flex-1 pl-3">
                          <p className="auc-label-xs text-yellow-600/70">티어</p>
                          <p className="text-[13px] font-black text-yellow-100/45 leading-tight mt-1">비공개</p>
                        </div>
                      </div>
                    </div>

                    {/* 표면 광원 + 금선 프레임 (카드 전체에) */}
                    <span className="auc-gcard-light"></span>
                    <span className="absolute inset-[7px] rounded-[7px] border border-yellow-400/30 pointer-events-none"></span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 착지 순간 파티클 */}
          {[...Array(12)].map((_, i) => {
            const angle = (i / 12) * 360;
            return (
              <span key={i} className="absolute top-1/2 left-1/2 text-yellow-300 text-sm" style={{ opacity: 0, animation: `gcSpark 1s ease-out ${2.05 + (i % 3) * 0.05}s forwards`, ["--sx" as any]: `${Math.cos((angle * Math.PI) / 180) * 190}px`, ["--sy" as any]: `${Math.sin((angle * Math.PI) / 180) * 190}px` }}>✦</span>
            );
          })}

          {/* 타이틀 */}
          <div className="absolute inset-x-0 top-1/2 flex justify-center animate-[gcTitle_4.3s_ease-in-out_forwards]" style={{ transform: "translateY(11.5rem)" }}>
            <p className="text-2xl md:text-4xl font-black auc-mono uppercase auc-gold-text">Golden Card</p>
          </div>

          <style dangerouslySetInnerHTML={{__html: `
            @keyframes gcBackdrop {
              0% { opacity: 0; }
              10%, 86% { opacity: 1; }
              100% { opacity: 0; }
            }
            @keyframes gcRays {
              0%, 42% { opacity: 0; transform: translate(-50%, -50%) rotate(0deg); }
              54%, 84% { opacity: 1; }
              100% { opacity: 0; transform: translate(-50%, -50%) rotate(48deg); }
            }
            @keyframes gcGlow {
              0%, 34% { opacity: 0; }
              54%, 84% { opacity: 1; }
              100% { opacity: 0; }
            }
            @keyframes gcSpark {
              0% { opacity: 1; transform: translate(-50%, -50%) scale(0.4); }
              100% { opacity: 0; transform: translate(calc(-50% + var(--sx)), calc(-50% + var(--sy))) scale(1.3); }
            }
            @keyframes gcTitle {
              0%, 58% { opacity: 0; letter-spacing: 0.5em; }
              70%, 86% { opacity: 1; letter-spacing: 0.25em; }
              100% { opacity: 0; }
            }
          `}} />
        </div>
      )}

      {/* 진행자: 포인트 조정 모달 */}
      {adjustTarget !== null && (() => {
        const leader = auction.leaders[adjustTarget];
        return (
          <AucModal
            label="Point Adjustment"
            title={`${leader.name} — 포인트 조정`}
            onClose={() => setAdjustTarget(null)}
            actions={[{ text: "닫기", onClick: () => setAdjustTarget(null) }]}
          >
            <p className="text-xs text-[#5a5a5a] mt-2.5">
              현재 보유 <span className="text-[#131313] font-black tabular-nums">{leader.points.toLocaleString()}</span> Point
            </p>
            <input
              type="number"
              placeholder="조정할 금액 (예: 5000)"
              value={adjustAmount}
              onChange={(e) => setAdjustAmount(e.target.value)}
              className="w-full mt-4 py-2.5 bg-transparent border-b border-[#dcdcdc] focus:border-[#131313] text-lg text-[#131313] text-center font-black tabular-nums outline-none transition-colors placeholder:text-gray-700 placeholder:text-sm placeholder:font-bold"
            />
            <div className="flex mt-4 border-t border-b border-[#ededed]">
              <button
                onClick={async () => { const v = Math.abs(Number(adjustAmount)); if (!v) { showToast("조정할 금액을 입력해주세요"); return; } const d = await act({ action: "host:adjustPoints", leaderIdx: adjustTarget, delta: v }); if (d.success) { sfxSelect(); showToast(`${leader.name} +${v.toLocaleString()} Point`); setAdjustTarget(null); } }}
                className="flex-1 py-3.5 text-sm font-black text-emerald-600 hover:bg-emerald-500/15 transition-colors"
              >
                + 추가
              </button>
              <button
                onClick={async () => { const v = Math.abs(Number(adjustAmount)); if (!v) { showToast("조정할 금액을 입력해주세요"); return; } const d = await act({ action: "host:adjustPoints", leaderIdx: adjustTarget, delta: -v }); if (d.success) { sfxSelect(); showToast(`${leader.name} −${v.toLocaleString()} Point`); setAdjustTarget(null); } }}
                className="flex-1 py-3.5 text-sm font-black text-[#e91e3f] border-l border-[#ededed] hover:bg-[#e91e3f]/20 transition-colors"
              >
                − 차감
              </button>
            </div>
          </AucModal>
        );
      })()}

      {/* 진행자: 리더 포지션 지정/변경 모달 */}
      {posSetTarget !== null && (() => {
        const leader = auction.leaders[posSetTarget];
        return (
          <AucModal
            label="Leader Position"
            title={`${leader.name} — 포지션 ${leader.position ? "변경" : "지정"}`}
            desc={leader.position ? `현재 [${leader.position}] — 선택한 포지션 슬롯으로 이동합니다.` : "리더 본인이 차지할 슬롯을 지정합니다."}
            onClose={() => setPosSetTarget(null)}
            actions={[{ text: "닫기", onClick: () => setPosSetTarget(null) }]}
          >
            <div className="flex flex-wrap mt-4 border-t border-b border-[#ededed]">
              {roleList.map((pos: string) => (
                <button
                  key={pos}
                  disabled={leader.position === pos}
                  onClick={async () => { const d = await act({ action: "host:setLeaderPos", leaderIdx: posSetTarget, position: pos }); if (d.success) { sfxSelect(); showToast(`${leader.name} 리더 포지션 → ${pos}`); setPosSetTarget(null); } }}
                  className={`flex-1 min-w-[72px] py-3.5 text-sm font-black border-l border-[#ededed] first:border-l-0 transition-colors ${leader.position === pos ? "bg-[#f2f2f2] text-[#5a5a5a] cursor-default" : `${roleColor(pos).text} hover:bg-[#f2f2f2]`}`}
                >
                  {pos}
                  {leader.position === pos && <span className="block auc-cap text-[#5a5a5a] mt-1">현재</span>}
                </button>
              ))}
            </div>
            {/* 올 포지션 — 슬롯을 비우고 리더 카드로 남긴다 (나중에 어느 자리든 들어갈 수 있다) */}
            <button
              disabled={leader.position === ALL_POS}
              onClick={async () => { const d = await act({ action: "host:setLeaderPos", leaderIdx: posSetTarget, position: ALL_POS }); if (d.success) { sfxSelect(); showToast(`${leader.name} 리더 → 올 포지션 (리더 카드)`); setPosSetTarget(null); } else showToast(d?.message || "지정에 실패했습니다"); }}
              className={`mt-3 w-full flex items-center gap-2 px-3 py-2.5 rounded-lg border text-[11px] font-black transition-colors ${
                leader.position === ALL_POS ? "border-[#b45309]/65 bg-[#b45309]/[0.09] text-[#b45309] cursor-default" : "border-[#b45309]/40 text-[#b45309] hover:border-[#b45309]/70 hover:bg-[#b45309]/[0.08]"
              }`}
            >
              올 포지션
              <span className="text-[9px] font-bold text-amber-600/80">슬롯 미차지 · 리더 카드</span>
              {leader.position === ALL_POS && <span className="ml-auto auc-cap text-amber-500/80">현재</span>}
            </button>
          </AucModal>
        );
      })()}

      {/* 📱 모바일 — 우하단 미니 채팅 (유튜브 라이브처럼 말풍선만 떠 있다가 열린다) */}
      {(
        <>
          <button
            onClick={() => { setMiniChat((v) => !v); setChatUnread(0); sfxSelect(); }}
            aria-label="채팅 열기"
            className="lg:hidden fixed right-4 z-[97] w-12 h-12 rounded-full border border-[#dcdcdc] bg-[#f2f2f2] backdrop-blur-2xl ring-1 ring-inset ring-[#ededed] shadow-[0_12px_34px_-10px_rgba(19,19,19,0.30)] flex items-center justify-center active:scale-95 transition-transform"
            style={{ bottom: `calc(${bottomBarH}px + 1rem + env(safe-area-inset-bottom))` }}
          >
            {miniChat ? (
              <svg className="w-5 h-5 text-[#5a5a5a]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
            ) : (
              <svg className="w-5 h-5 text-[#131313]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm3.75 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm3.75 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zM21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" /></svg>
            )}
            {!miniChat && chatUnread > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#e91e3f] text-[10px] font-black text-white flex items-center justify-center">
                {chatUnread > 99 ? "99+" : chatUnread}
              </span>
            )}
          </button>

          {/* 말풍선을 누르면 열리는 팝업 채팅 */}
          {miniChat && (
            <div
              /* 머리글 없이 대화만 — 유튜브 라이브 채팅처럼 가볍게 */
              className="lg:hidden fixed right-4 left-14 sm:left-auto sm:w-[300px] z-[96] flex flex-col overflow-hidden rounded-[20px] bg-white/90 backdrop-blur-2xl ring-1 ring-[#ededed] shadow-[0_24px_60px_-16px_rgba(19,19,19,0.30)] overlay-in"
              style={{ bottom: `calc(${bottomBarH}px + 4.5rem + env(safe-area-inset-bottom))`, maxHeight: "min(38dvh, 300px)" }}
            >
              {/* 📌 2026-11-22 PC 채팅과 같은 줄 틀 — 공지 상자 걷음, 중요 공지만 빨간 확성기 */}
              <div ref={miniChatBoxRef} className="no-bar flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-2.5">
                {chat.filter((m: any) => showSystemChat || !(m.isSystem && m.kind !== "join")).slice(-40).map((m: any, i: number) =>
                  m.kind === "join" ? (
                    <p key={m._id || i} className="text-center text-[10px] font-medium text-[#a3a3a3] py-0.5">{m.message}</p>
                  ) : m.isSystem ? (
                    <div key={m._id || i} className="flex items-start gap-2">
                      <span className={`w-5 h-5 shrink-0 rounded-full flex items-center justify-center ${SYS_HIGH.test(m.message || "") ? "bg-[#fdecec] text-[#e03131]" : "bg-[#f4f4f5] text-[#8e8e8e]"}`}>
                        <MegaphoneIcon className="w-2.5 h-2.5 shrink-0" />
                      </span>
                      <p className={`min-w-0 pt-px text-[11px] leading-[18px] break-keep ${SYS_HIGH.test(m.message || "") ? "font-bold text-[#131313]" : "font-medium text-[#6b6b6b]"}`}>{m.message}</p>
                    </div>
                  ) : (
                    <div key={m._id || i} className="flex items-start gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {m.avatar ? <img src={m.avatar} alt="" className="w-5 h-5 rounded-full object-cover shrink-0 bg-[#f4f4f5]" /> : <span className="w-5 h-5 rounded-full bg-[#f4f4f5] shrink-0" />}
                      <p className="min-w-0 pt-px text-[12px] leading-[18px]"><span className="font-bold text-[#8e8e8e] mr-1.5">{m.userName}</span><span className="text-[#131313] break-all">{m.message}</span></p>
                    </div>
                  )
                )}
              </div>
              <form onSubmit={sendChat} className="p-2.5 border-t border-[#f0f0f1] flex gap-2 shrink-0">
                <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} maxLength={200} placeholder="메시지 입력..." className="flex-1 min-w-0 h-9 px-3.5 rounded-full bg-[#f4f4f5] text-[#131313] text-[13px] outline-none focus:bg-white focus:ring-1 focus:ring-[#131313] transition-colors placeholder:text-[#a3a3a3]" />
                <button type="submit" disabled={!chatInput.trim()} aria-label="전송" className={`auc-press shrink-0 w-9 h-9 rounded-full flex items-center justify-center transition-colors ${chatInput.trim() ? "bg-[#e03131] text-white active:bg-[#c92a2a]" : "bg-[#f4f4f5] text-[#c4c4c4]"}`}><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4" aria-hidden="true"><path d="M3.4 20.4l17.45-7.48a1 1 0 000-1.84L3.4 3.6a.998.998 0 00-1.39.91L2 9.12c0 .5.37.93.87.99L17 12 2.87 13.88c-.5.07-.87.5-.87 1l.01 4.61c0 .71.73 1.2 1.39.91z"/></svg></button>
              </form>
            </div>
          )}
        </>
      )}

      {/* 📱 모바일 하단 독 — 전역 탭을 숨긴 자리를 경매 전용 조작부로 쓴다.
             위: 타 팀 시트 · 가운데: 입찰 · 아래: 내 프로필 + 인벤토리 · 알림함 */}
      <div
        /* 독 자체는 배경 없이 투명 — 알약 바만 유리처럼 떠 있게 한다.
           바깥 판이 사라졌으므로 클릭은 알약 쪽에서만 받는다 */
        className="lg:hidden fixed inset-x-0 bottom-0 z-[95] pointer-events-none"
      >
        {/* 타 팀 버튼은 뺐다 — 무대 아래 아바타 줄에서 팀을 바로 누르면 프로필이 열린다 */}

        {/* ── 인벤토리가 가득 차면 입찰 바 대신 설명을 둔다 (입찰 시도 자체를 없앤다) ── */}
        {myLeader && invMode && invOverCap && !curPlayer && (
          <button
            onClick={() => { setInvModal(myLeaderIdx); setDragCard(null); setSwapMode(false); setSwapPick([]); setMoveFrom(null); sfxSelect(); }}
            className="pointer-events-auto mx-3 mb-2 w-[calc(100%-1.5rem)] flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border border-[#e91e3f]/50 bg-[#e91e3f]/[0.18] backdrop-blur-2xl ring-1 ring-inset ring-[#ededed] shadow-[0_14px_34px_-12px_rgba(19,19,19,0.30)] text-left active:bg-[#e91e3f]/30 transition-colors"
          >
            <MegaphoneIcon className="w-3.5 h-3.5 shrink-0 text-[#131313]" />
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-black text-[#e91e3f] leading-tight">입찰할 수 없습니다 · 인벤토리 {myInvCount}/{myInvCap}</span>
              <span className="block text-[10px] font-bold text-[#5a5a5a] leading-tight mt-0.5">선수를 배정해 칸을 비우세요 — 눌러서 인벤토리 열기</span>
            </span>
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-3.5 h-3.5 shrink-0 text-[#e91e3f]">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
            </svg>
          </button>
        )}

        {/* ── 내 슬롯 서랍 — 별개의 부유 버튼이 아니라 프로필 알약에서 위로 열린다.
               (알약 안의 n/총 을 누르면 열림) ── */}
        {myLeader && slotsOpen && (
          /* 📌 2026-11-22 ARCTIC 구매 화면 규칙 — 테두리로 나누지 않고 연한 면으로, 모서리는 둥글게 */
          <div className="pointer-events-auto flex gap-1.5 overflow-x-auto [&::-webkit-scrollbar]:hidden px-3 pt-2.5 pb-2 rounded-t-[20px] bg-[#131313] shadow-[0_-8px_28px_-14px_rgba(19,19,19,0.45)] overlay-in">
            {roleList.flatMap((slot) => {
              const entries = myLeader.roster.filter((r: any) => r.slot === slot);
              const limit = slotLimitOf(slot);
              return Array.from({ length: limit }, (_, k) => {
                const ent = entries[k];
                const rc = roleColor(slot);
                return (
                  <span
                    key={`${slot}-${k}`}
                    className={`${ent ? "auc-pop" : ""} flex-1 basis-0 min-w-[52px] px-1.5 py-1.5 rounded-[12px] text-center ${
                      ent ? (ent.golden ? "bg-[#d9a441]/[0.18]" : "bg-[#26262a]") : "bg-[#1c1c20]"
                    }`}
                  >
                    <span className={`block text-[9px] font-bold ${ent ? "text-[#b9bac0]" : "text-[#5c5d63]"}`}>{roleAbbr(slot)}</span>
                    <span className={`block text-[10px] font-extrabold truncate auc-fit leading-tight mt-0.5 ${ent ? "text-white" : "text-[#5c5d63]"}`}>
                      {ent ? rosterName(myLeader, ent) : "—"}
                    </span>
                  </span>
                );
              });
            })}
          </div>
        )}

        {/* ── 내 프로필 고정 + 인벤토리 · 알림함 ── */}
        {myLeader && (() => {
          const myProf = myLeader.discordId ? profiles[myLeader.discordId] : null;
          const invCount = myLeader.inventory?.length || 0;
          return (
            /* 📌 2026-11-24 내 줄 아래에 입찰 칸(bidZoneMob)이 붙는다 · 11/28 검은 판 */
            <div className={`pointer-events-auto px-3 pt-2.5 pb-[calc(12px+env(safe-area-inset-bottom))] bg-[#131313] ${slotsOpen ? "" : "rounded-t-[20px] shadow-[0_-8px_28px_-14px_rgba(19,19,19,0.45)]"}`}>
            <div className="flex items-center gap-2.5">
              {myProf ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={myProf.avatarUrl} alt="" className="w-11 h-11 rounded-[14px] object-cover bg-[#f4f4f5] shrink-0" />
              ) : (
                <span className="w-11 h-11 rounded-[14px] shrink-0 flex items-center justify-center text-[15px] font-extrabold text-white bg-[#2c2c31]">{myLeader.name[0]}</span>
              )}
              {/* 이름 아래 슬롯 칩이 곧 서랍 손잡이 — 누르면 위로 슬롯이 열린다 */}
              <button
                onClick={() => { const v = !slotsOpen; setSlotsOpen(v); try { localStorage.setItem("auctionSlotsOpen", v ? "1" : "0"); } catch {} sfxSelect(); }}
                className="min-w-0 flex-1 text-left"
                aria-expanded={slotsOpen}
                aria-label="내 팀 포지션"
              >
                <p className="text-[13px] font-extrabold text-white truncate auc-fit leading-tight">{myLeader.name}</p>
                <span className="flex items-center gap-1 mt-1">
                  {myLeader.position && <span className="hidden min-[22.5rem]:inline shrink-0 text-[10px] font-bold px-2 py-[2px] rounded-full bg-[#ff8a50]/[0.16] text-[#ff9a66]">{roleAbbr(myLeader.position)}</span>}
                  <span className="flex items-center gap-1 text-[11px] font-bold text-[#8c8c93] tabular-nums">
                    {myLeader.roster.length}/{totalSlots}
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} className={`w-2.5 h-2.5 shrink-0 transition-transform duration-200 ${slotsOpen ? "rotate-180" : ""}`}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 15.75l7.5-7.5 7.5 7.5" />
                    </svg>
                  </span>
                </span>
              </button>

              {/* 라벨 없이 숫자만 */}
              <p className="shrink-0 flex items-baseline pr-0.5">
                <span className="text-[22px] font-black text-white tabular-nums leading-none tracking-[-0.04em]"><CountNum value={myLeader.points} /></span>
                <span className="hidden min-[24.375rem]:inline text-[11px] font-bold text-[#8c8c93] ml-0.5">Point</span>
              </p>

              {/* 유동 액션 — 인벤토리 / 알림함 */}
              {invMode && (
                <button
                  onClick={() => { setInvModal(myLeaderIdx); setDragCard(null); setSwapMode(false); setSwapPick([]); setMoveFrom(null); sfxSelect(); }}
                  aria-label="인벤토리"
                  className={`auc-press relative shrink-0 w-[38px] h-[38px] rounded-full flex items-center justify-center transition-colors active:bg-white/10 ${invOverCap ? "text-[#ff5c75] animate-pulse" : invCount > 0 ? "text-[#ff5c75]" : "text-white"}`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-[22px] h-[22px]">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12A1.125 1.125 0 0119.75 22H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007z" />
                  </svg>
                  {invCount > 0 && <span className="absolute top-0 right-0 min-w-[16px] h-4 px-1 rounded-full bg-[#e91e3f] text-[10px] leading-4 font-black text-white flex items-center justify-center tabular-nums">{invCount}</span>}
                </button>
              )}
              <button
                onClick={() => { setNoticeNewN(noticeUnread); setNoticeOpen(true); setNoticeUnread(0); sfxSelect(); }}
                aria-label="알림함"
                className="auc-press relative shrink-0 w-[38px] h-[38px] -ml-1 rounded-full flex items-center justify-center text-white transition-colors active:bg-white/10"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-[22px] h-[22px]">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
                </svg>
                {noticeUnread > 0 && <span className="absolute top-0 right-0 min-w-[16px] h-4 px-1 rounded-full bg-[#e91e3f] text-[10px] leading-4 font-black text-white flex items-center justify-center tabular-nums">{noticeUnread}</span>}
              </button>
            </div>
            {bidZoneMob}
            </div>
          );
        })()}
      </div>

      {/* 📱 팀 프로필 팝업 — 아바타 줄에서 팀 하나를 누르면 그 팀만 본다.
             리더 프로필·포인트 → 배치도 → 보유 카드 순 */}
      {teamView !== null && auction.leaders[teamView] && (
        <div className="fixed inset-0 z-[112] flex items-center justify-center p-3.5 bg-[#131313]/55 backdrop-blur-sm overlay-in" onClick={() => setTeamView(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full lg:max-w-[460px] rounded-[20px] bg-white shadow-[0_24px_60px_-16px_rgba(19,19,19,0.30)] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
            style={{ maxHeight: "86dvh" }}
          >
            {/* 📌 2026-11-22 머리 띠(TEAM 2/4 · 위 2px 선)를 걷고 닫기만 모서리에 — ARCTIC 팝업 결 */}
            <button onClick={() => setTeamView(null)} aria-label="닫기" className="absolute top-3.5 right-3.5 z-10 w-9 h-9 rounded-full flex items-center justify-center text-[#6b6b6b] hover:bg-[#f4f4f5] hover:text-[#131313] transition-colors">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-5 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-[#d4d4d4]">
              {teamProfile(teamView)}
            </div>
          </div>
        </div>
      )}

      {/* 📱 타 팀 팝업 — 하단에 꽂지 않고 화면 중앙에 띄운다 */}
      {sheet && (
        <div className="lg:hidden fixed inset-0 z-[110] flex items-center justify-center p-3.5 bg-[#131313]/55 backdrop-blur-sm overlay-in" onClick={() => setSheet(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full border border-[#dcdcdc] bg-white shadow-[0_24px_60px_-16px_rgba(19,19,19,0.30)] flex flex-col animate-in zoom-in-95 duration-200"
            style={{ maxHeight: "86dvh" }}
          >
            <span className="absolute inset-x-0 top-0 h-[2px] bg-[#e91e3f]" />
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[#ededed] shrink-0">
              <span className="auc-label text-[#131313]">{isThird ? "Teams" : "Rivals"}</span>
              <span className="text-[10px] font-bold text-[#5a5a5a] tabular-nums">
                {`${railLeaders.length}팀`}
              </span>
              <button onClick={() => setSheet(null)} className="ml-auto p-1.5 -mr-1 text-[#5a5a5a] active:text-[#131313]">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-2 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-[#d4d4d4]">
              {sheet === "teams" ? rosterMatrix : null}
            </div>
          </div>
        </div>
      )}

      {/* 📱 모바일 직접 입찰 — 데스크톱 무대의 입력창을 팝업으로 옮겼다 */}
      {mobBid && myLeader && auction.status === "진행중" && curPlayer && !invOverCap && (
        <AucModal
          label="Direct Bid"
          title="직접 입찰"
          desc={`최소 ${nextMinBid.toLocaleString()} Point · 보유 ${myLeader!.points.toLocaleString()} Point\n입찰 단위(${S.minIncrement.toLocaleString()} Point)에 맞춰 자동 보정됩니다.`}
          onClose={() => setMobBid(false)}
          actions={[
            { text: "취소", onClick: () => setMobBid(false) },
            { text: "입찰", kind: "primary", onClick: () => { submitBarBid(); setMobBid(false); } },
          ]}
        >
          <div className="flex items-center mt-5 border-b border-[#dcdcdc] focus-within:border-[#e91e3f] transition-colors">
            <button type="button" onClick={() => setBidInput(String(Math.max(nextMinBid, (Number(bidInput) || nextMinBid) - S.minIncrement)))} className="px-4 py-3 text-xl font-black text-[#5a5a5a] active:text-[#131313]">−</button>
            <input
              type="number"
              inputMode="numeric"
              autoFocus
              placeholder={nextMinBid.toLocaleString()}
              value={bidInput}
              onChange={(e) => setBidInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { submitBarBid(); setMobBid(false); } }}
              className="flex-1 min-w-0 w-full py-3 bg-transparent text-[#131313] text-xl text-center outline-none font-black tabular-nums placeholder:text-gray-700"
            />
            <button type="button" onClick={() => setBidInput(String((Number(bidInput) || (nextMinBid - S.minIncrement)) + S.minIncrement))} className="px-4 py-3 text-xl font-black text-[#5a5a5a] active:text-[#131313]">+</button>
          </div>
        </AucModal>
      )}

      {/* ═══ 리더 시점 하단 바 (데스크톱) ═══
             📌 2026-11-22 중앙에 있던 '내 팀 콘솔'의 윗줄을 화면 맨 아래 고정 바로 내렸다.
             📌 2026-11-24 입찰 칸(bidZonePc)까지 이 바로 모았다. 📌 11/28 검은 판 + 위 그림자,
             라벨은 걷고 값만, 인벤토리와 알림함은 아이콘만 둔다.
             ⚠️ 화면 끝까지 꽉 채우지 않는다 — 가운데 폭(본문과 같은 1440) · 위 모서리 둥근 판(운영자 11/21 · 11/24 두 번 지적) */}
      {myLeader && (() => {
        const myProf = myLeader.discordId ? profiles[myLeader.discordId] : null;
        const invCount = myLeader.inventory?.length || 0;
        return (
          <div className="hidden lg:block fixed inset-x-0 bottom-0 z-[90] pointer-events-none">
            <div className="max-w-[1440px] mx-auto px-8">
            <div className="pointer-events-auto h-[92px] px-5 flex items-center gap-3.5 rounded-t-[24px] bg-[#131313] shadow-[0_-6px_28px_-14px_rgba(19,19,19,0.45)]">
              {myProf ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={myProf.avatarUrl} alt="" className="w-[52px] h-[52px] rounded-[14px] object-cover bg-[#f4f4f5] shrink-0" />
              ) : (
                <span className="w-[52px] h-[52px] rounded-[14px] bg-[#2c2c31] shrink-0 flex items-center justify-center text-[18px] font-extrabold text-white">{myLeader.name[0]}</span>
              )}
              {/* 좁은 PC(1280 미만)에서 입찰 칸이 있는 동안은 이름 줄을 접는다 — 단추가 겹치지 않게 */}
              <div className={`min-w-0 max-w-[150px] ${bidZoneOn ? "hidden xl:block" : ""}`}>
                <p className="text-[16px] leading-6 font-extrabold text-white truncate auc-fit">{myLeader.name}</p>
                <span className="flex items-center gap-1.5 mt-0.5">
                  {myLeader.position && <span className="shrink-0 h-[22px] px-2 rounded-full bg-[#ff8a50]/[0.16] text-[#ff9a66] text-[11px] leading-[22px] font-extrabold">{roleAbbr(myLeader.position)}</span>}
                  <span className="text-[12px] leading-5 font-bold text-[#8c8c93] tabular-nums whitespace-nowrap">{myLeader.roster.length}/{totalSlots} 슬롯</span>
                </span>
              </div>
              {/* 라벨 없이 숫자만 — 이 화면에서 포인트는 설명이 필요 없다 */}
              <p className="shrink-0 flex items-baseline xl:ml-2">
                <span className="text-[26px] xl:text-[32px] font-black text-white tabular-nums leading-none tracking-[-0.04em]"><CountNum value={myLeader.points} /></span>
                <span className={`text-[13px] font-bold text-[#8c8c93] ml-1 ${bidZoneOn ? "hidden xl:inline" : ""}`}>Point</span>
              </p>

              <div className="ml-auto min-w-0 flex items-center justify-end gap-2 min-[87.5rem]:gap-3.5">
                {bidZonePc}
              </div>

              <div className="shrink-0 flex items-center gap-1 min-[87.5rem]:ml-1.5">
                {invMode && (
                  <button
                    onClick={openMyInv}
                    title="인벤토리"
                    aria-label="인벤토리"
                    className={`auc-press relative w-11 h-11 rounded-full flex items-center justify-center transition-colors hover:bg-white/10 ${invCount > 0 ? "text-[#ff5c75]" : "text-white"}`}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-6 h-6">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12A1.125 1.125 0 0119.75 22H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007z" />
                    </svg>
                    {invCount > 0 && <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-[5px] rounded-full bg-[#e91e3f] text-[11px] leading-[18px] font-black text-white flex items-center justify-center tabular-nums">{invCount}</span>}
                  </button>
                )}
                <button
                  onClick={() => { setNoticeNewN(noticeUnread); setNoticeOpen(true); setNoticeUnread(0); sfxSelect(); }}
                  title="알림함"
                  aria-label="알림함"
                  className="auc-press relative w-11 h-11 rounded-full flex items-center justify-center text-white transition-colors hover:bg-white/10"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-6 h-6">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
                  </svg>
                  {noticeUnread > 0 && <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-[5px] rounded-full bg-[#e91e3f] text-[11px] leading-[18px] font-black text-white flex items-center justify-center tabular-nums">{noticeUnread}</span>}
                </button>
              </div>
            </div>
            </div>
          </div>
        );
      })()}

    </main>
  );
}
