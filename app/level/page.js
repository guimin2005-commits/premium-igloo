"use client";

import React, { Fragment, startTransition, useState, useMemo, useEffect, useLayoutEffect, useRef, useCallback, useSyncExternalStore } from "react";
import { fitScale } from "@/lib/windowFit";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useSearchParams, useRouter } from "next/navigation";
import { useAdminView, useAdminTools } from "../components/AdminView";
import {
  HudSection, HudStyles, LiveDot, RingGauge,
  StatusChip, SegLadder, TickRuler, RankRows, EmptySlot,
} from "../components/Hud";
import { SEASON, SEASONS, getSeasonProgress, getSeasonDday, isVoiceTimeTracked, VOICE_TIME_START } from "@/lib/season";
import { passGainOf } from "@/lib/passXp";
import { VOICE_TIERS, TIER_COLORS, getTierIndex, getVoiceBonus, tierRangeLabel, tierPaint, tierText } from "@/lib/voiceTiers";
import { getCumulativeXpByLevel } from "@/lib/leveling";
import { isLgNow, isFoldNow, isWideFoldNow, isSideNow, DESK_MQ } from "@/lib/foldMedia";
import { itemTypeLabel, itemTypeColor } from "@/lib/items";
import { buildEnhanceView, chatRange, enhanceCost } from "@/lib/enhance";
import { ENH_PIXEL } from "@/lib/enhanceIcons";
// 빙옥 가격 = XP 가격 ÷ 10,000 올림 — 서버와 같은 식 (lib/pointRate)
import { xpToPoint } from "@/lib/pointRate";
import { discountedCost, effectParts, describeEffect, PERK_KEYS, SKINS, SCENES, FRAMES, shownBarOf } from "@/lib/itemEffects";
import TierEmblem from "../components/TierEmblem";
import SystemGuide from "./SystemGuide";
import SeasonView from "./SeasonView";
import ItemIcon from "../components/ItemIcon";
import CardBadges from "../components/CardBadges";
import { ICON_PATHS } from "../components/Icons";
import { cardIconArtOf } from "@/lib/cardIcons";
import { ToastItems, toast as showToast, toastKindOf } from "../components/Toast";
// 팝업 틀 · 인벤토리 팝업 · 효과음은 내 정보 · ARCTIC 도 같이 쓴다 (app/components/PopShell · Inventory, lib/sfx)
import { PopShell, POP_THEME } from "../components/PopShell";
import { BagOverlay } from "../components/InventoryGate";
import { useSeason3Look } from "../components/useSeason3Look";
import { buildInvGroups, mergeMyItems, keepSavedSkin, keepSavedScene, keepSavedBar, keepSavedPet, keepSavedIcons, keepSavedBadges, keepSavedFrame, keepSavedGear, patchGear, applyTrial, invTierOf, invIconType, invAccentOf } from "../components/Inventory";
import { PetHome, PetRoam } from "../components/PetPerch";
import SkinFrame from "../components/SkinFrame";
import { isOutSkin, skinNameRoom } from "@/lib/cardSkins/outKeys";
import { relicOut, relicIconOf } from "@/lib/relic/meta";
import { startStepTicker } from "@/app/components/stepTicker";
import dynamic from "next/dynamic";
// 📌 유물 「사건의 지평선」 카드 겹(2026-11-02) — 그림 코드가 커서 따로 실어 온다
const RelicLayers = dynamic(() => import("../components/RelicLayers"), { ssr: false });
// 📌 시즌 3 항해 창(2026-11-07) — 그림 · 움직임 코드가 커서 열 때 실어 온다
const ExploreWindow = dynamic(() => import("../components/ExploreWindow"), { ssr: false });
// 「사건의 지평선」 카드 단추 아이콘(2026-11-03 커스텀 「아이콘」 1~3) — 불러오는 동안도 칸(24 × 24)을 지켜 단추 글자가 들썩이지 않게
const RelicIcon = dynamic(() => import("../components/RelicIcon"), { ssr: false, loading: () => <span aria-hidden className="block w-6 h-6"></span> });
import { SceneBack, barStyleOfKey, GhostTrailBar, CloverVineBar, EcBar } from "../components/SceneBack";
import AvatarFrame, { frameRoom, frameSizeOf, FRAME_GRID, FRAME_REACH } from "../components/AvatarFrame";
import { playTone, playRelicSfx } from "@/lib/sfx";
import PassPreview, { passCosmeticOf, passKindOf, passShortName, passDays, PassClock } from "./PassPreview";
import PassWindow from "./PassWindow";
import EnhanceWindow from "./EnhanceWindow";
import { CURRENCY_PIXEL } from "@/lib/currencyIcons";
import { SEASON_BANNERS } from "@/lib/seasonBanners";
import PromoOverlay from "./PromoOverlay";
import { prepLevelBgm, setLevelBgm } from "@/lib/levelBgm";
import AchievementsModal, { useAchievements, AchievementNotice } from "./AchievementsModal";
import AchievementsOld, { AchievementNotice as AchievementNoticeOld } from "./AchievementsOld";
import EventPassModal from "./EventPassModal";
import GoedamModal from "./GoedamModal";
import InviteModal from "./InviteModal";
import GoedamGroupModal from "./GoedamGroupModal";
import EventHub from "./EventTabs";
import XmasCoinWindow, { loadCoinState } from "./XmasCoinWindow";
import EventPopup from "./EventPopup";
import { popsNow } from "@/lib/promos";
// 📌 크리스마스 선물 연출(2026-12-25) — 받을 선물이 있을 때만 실어 온다
const GiftScene = dynamic(() => import("./GiftScene"), { ssr: false });
// 📌 시즌 3 시작 영상(2026-12-30) — 틀 차례인 사람만 실어 온다
const OpeningFilm = dynamic(() => import("./OpeningFilm"), { ssr: false });
import { HotTimeStrip, HotTimeModal, hotShown } from "./HotTime";
import VoyageStrip from "./VoyageStrip";
import NewBadge from "./NewBadge";
import useCardFold from "./useCardFold";
import { ACHIEVEMENTS_ON } from "@/lib/achievements";
import { EXPLORE_ON, PETS_ON } from "@/lib/wip";
import { nickOf } from "@/lib/nick";
import { openLogin } from "../components/LoginPrompt";
import { DashSkeleton, RankListSkeleton, TopListSkeleton, PanelSkeleton } from "./LevelSkeletons";
import { exploreSfx } from "@/lib/exploreSfx";
import { toLv } from "@/lib/itemGearView";
import QuietBoundary from "../components/QuietBoundary";
import RecordView, { GoalReach } from "./RecordView";
import { usePresence, useHeld, useCountTo, useFocusTrap, OUT_ANIM, OUT_DOWN } from "../components/usePresence";

// 시즌 3 시작 영상을 이 기기에서 본 계정인지(아래 opening)
const openingSeenKey = (uid) => `lv-opening-s3-${uid}`;
const openingSeenHere = (uid) => {
  try { return !!uid && window.localStorage.getItem(openingSeenKey(uid)) === "1"; } catch { return false; }
};
const markOpeningSeen = (uid) => {
  try { if (uid) window.localStorage.setItem(openingSeenKey(uid), "1"); } catch {}
};
// 새 시즌 패스 창을 쓰는 첫 시즌(그 전 시즌은 예전 PassModal)
const NEW_PASS_FROM = 3;
// 📌 2026-12-21 테스트 사이트(localhost)의 새 패스 창은 다음 시즌 패스를 미리 띄운다(운영자 "시즌3 패스 만들고 테스트로 볼 수 있게만 해").
//    보기만 — 서버(app/api/pass ?preview=)가 받기 · 해금을 잠그고, 이 화면도 받기 · 결제 요청을 보내지 않는다
const PASS_PREVIEW_SEASON = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
// 미리보기 시즌 남은 날 — 아직 시작 전이면 시즌 길이 그대로(첫날처럼)
const previewDdayOf = (s) => {
  const st = Date.parse(`${s?.start}T00:00:00+09:00`);
  const en = Date.parse(`${s?.end}T23:59:59+09:00`);
  if (!Number.isFinite(st) || !Number.isFinite(en)) return { days: 0, ended: false };
  return { days: Math.max(0, Math.ceil((en - Math.max(Date.now(), st)) / DAY_MS)), ended: Date.now() > en };
};

const DISCORD_URL = "https://discord.gg/V2uW2nUczU";

const ICE = "#3f83b8"; // ARCTIC 동선 전용 아이스 틴트

// 📌 메인 탭 — ARCTIC 은 제 주소 /arctic 에 산다(3차). 탭 줄에서는 링크로만 서고,
//    옛 ?tab= 주소로 들어오면 아래 effect 가 /arctic 으로 보낸다.
// 순서는 "내 것 → 시즌 → 정보" — 자주 보는 것이 앞, 한 번 읽고 마는 안내는 맨 뒤.
// 📌 XP 테이블 · 시뮬레이터는 탭이 아니라 대시보드 안의 카테고리다 (옛 ?tab=table · sim 은 그리로 보낸다)
const MAIN_TABS = [
  { id: "my", name: "내 대시보드", short: "대시보드" },
  { id: "season", name: "시즌" },
  { id: "rank", name: "랭킹" },
  // 레벨에서 왔다는 표시를 달아 ARCTIC 이 돌아갈 길("LEVEL ›")을 보이게 한다 (app/arctic/fromLevel.ts)
  { id: "arctic", name: "ARCTIC", shopOnly: true, href: "/arctic?from=level" },
  { id: "intro", name: "시스템 안내", short: "안내" },
];
// 📌 랭킹 기준 — 현재(보유 XP) / 누적(이번 시즌 얻은 XP 전부 = 보유 + 쓴 XP) / 이번 달 획득 / 누적 음성 시간
//    대시보드 서버 랭킹 TOP 10 도 넷(2026-11-02 — 음성 시간은 칸이 좁아 「음성」)
const RANK_MODES = [
  { id: "all", label: "현재" },
  { id: "total", label: "누적" },
  { id: "month", label: "이번 달" },
  { id: "voice", label: "음성 시간" },
  { id: "attend", label: "출석" },
];
// 📌 출석(2026-12-25) — 탭은 하나, 안에서 누적(attend) · 연속(streak)을 고른다(운영자 "둘 다 있음 좋겠는데" — 탭 여섯은 폰 한 줄에 안 들어간다). 대시보드 TOP 10 에는 없다(12/31 운영자)
const ATTEND_MODES = [
  { id: "attend", label: "누적" },
  { id: "streak", label: "연속" },
];
const isAttendMode = (k) => k === "attend" || k === "streak";
// 📌 2027-01-01 랭킹에서 지난 시즌 보기 — 고를 수 있는 끝난 시즌(최근 것부터). 시즌 1 은 레벨 공개 전이라 기록이 없다(lib/seasonRank)
const PAST_RANK_SEASONS = SEASONS.filter((s) => s.number >= 2 && s.number < SEASON.number).sort((a, b) => b.number - a.number);
const PAST_RANK_NONE = ["month", "streak"]; // 끝난 시즌에 없는 기준
const rankSeasonDays = (s) => `${s.start.slice(2).replaceAll("-", ".")} – ${(s.start.slice(0, 4) === s.end.slice(0, 4) ? s.end.slice(5) : s.end.slice(2)).replaceAll("-", ".")}`;
const RANK_MODES_S2 = RANK_MODES.filter((m) => !isAttendMode(m.id)); // 랭킹 「출석」은 시즌 3 부터(components/useSeason3Look)
const LB_MODES = RANK_MODES_S2.map((m) => (m.id === "voice" ? { ...m, label: "음성" } : m));
const RANK_PAGE_SIZE = 20;

// 📌 2026-11-05 주기 호출 줄임 — 11/4 Vercel 무료 CPU 한도(4시간)를 7시간 41분으로 넘겨 본 사이트가 멈췄다. 탭 하나가 1분에 17번, 숨겨 둬도 불렀다.
//    · 숨긴 탭은 부르지 않는다. 돌아왔을 때 backMs 이상 지났으면 바로 한 번(창으로 돌아오면 맞춰지는 것은 그대로)
//    · 처음 한 번은 부르는 쪽이 한다 — 이 훅은 그다음부터
//    · 📌 11/16 보스전(<html data-boss-fight="1">) 동안은 부르지 않는다 — 레벨 · XP 알림 · 전체 다시 그리기가 전투를 끊었다. 끝나면(boss-off) 바로 한 번
//    · 📌 12/31 시즌 3 시작 영상(<html data-opening-film="1"> — 아래 openingShow 가 단다) 동안은 film 을 켠 읽기(내 정보)도 쉰다 — 영상 소리 위로 XP 획득음이 겹치고 알림 글은 영상에 가려 안 보였다(운영자 「막기」).
//      걷히면(opening-off) 바로 한 번 — 그사이 얻은 것이 그때 알림 · 피드로 뜬다. 랭킹 · 정책 읽기는 영상 동안에도 그대로 돈다
//      항해 프롤로그 글이 떠 있는 동안(<html data-voyage-prologue="1"> — ExploreWindow 가 단다)도 같다(운영자 「미루기」 — 「예」로 들어가면 미뤄 둔 알림이 프롤로그 첫 화면 위에 떴다).
//      영상이 걷힐 때 프롤로그가 이미 떠 있으면 그대로 쉬고, 프롤로그가 끝날 때(같은 opening-off) 한 번 읽는다
const bossBusy = () => typeof document !== "undefined" && document.documentElement.dataset.bossFight === "1";
const filmBusy = () => typeof document !== "undefined" && (document.documentElement.dataset.openingFilm === "1" || document.documentElement.dataset.voyagePrologue === "1");
const useVisiblePoll = (fn, ms, { enabled = true, backMs = ms, film = false } = {}) => {
  const fnRef = useRef(fn);
  useEffect(() => { fnRef.current = fn; });
  useEffect(() => {
    if (!enabled) return;
    let last = Date.now();
    const held = () => bossBusy() || (film && filmBusy());
    const run = () => { last = Date.now(); fnRef.current(); };
    const t = setInterval(() => { if (!document.hidden && !held() && Date.now() - last >= ms - 1000) run(); }, Math.min(ms, 5000)); // 1초 여유 — 타이머가 조금 일찍 오면 한 박자(5초) 밀렸다
    const onBack = () => { if (!document.hidden && !held() && Date.now() - last >= backMs) run(); };
    const onOff = () => { if (!document.hidden && !held() && Date.now() - last >= Math.min(backMs, 5000)) run(); };
    document.addEventListener("visibilitychange", onBack);
    window.addEventListener("focus", onBack);
    window.addEventListener("boss-off", onOff);
    if (film) window.addEventListener("opening-off", onOff);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onBack); window.removeEventListener("focus", onBack); window.removeEventListener("boss-off", onOff); window.removeEventListener("opening-off", onOff); };
  }, [ms, backMs, enabled, film]);
};
// 내 정보에서 이 값이 그대로면 획득 내역 · 퀘스트 · 패스도 거의 그대로다 — 바뀌었을 때만 전부 읽는다(늦어도 ME_FULL_MS 마다 한 번은 전부)
const meSigOf = (d) => [d?.xp, d?.level, d?.point, d?.attendCount, d?.lastAttendDate, d?.voiceSeconds].join("|");
const ME_FULL_MS = 5 * 60 * 1000;
// 📌 시즌 패스 읽기 · 합치기 — 디스코드가 막혀(429 등) 부스터인지 확인하지 못한 응답(boosterUnknown)은 프리미엄이 잠긴 모양으로 온다.
//    부스터로 열려 있던 화면은 잠그지 않는다: 진행도 · 수령 기록은 새 응답을 쓰고 프리미엄만 직전 값으로 둔다(확인되면 그때 맞춘다 — mergeMyItems 와 같은 생각)
const fetchPass = () =>
  fetch("/api/pass", { cache: "no-store" })
    .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))
    .catch(() => null);
const mergePass = (prev, next) => {
  if (!next?.boosterUnknown || prev?.premiumBy !== "booster") return next;
  return {
    ...next,
    unlocked: true,
    premiumBy: "booster",
    tiers: (next.tiers || []).map((t) => ({
      ...t,
      // 서버 getPassState 의 프리미엄 칸 claimable 과 같은 계산(잠김만 뺀다)
      paid: { ...t.paid, claimable: !!next.enabled && !!t.reached && !t.paid?.claimed && (t.paid?.rewards?.length || 0) > 0 },
    })),
  };
};

// 레벨 공식은 lib/leveling.js 단일 소스 (봇 지급 로직과 1:1)

// 📌 스크롤 등장 모션 컴포넌트 (Intersection Observer)
const Reveal = ({ children, delay = 0, className = "" }) => {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.unobserve(el);
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0)" : "translateY(32px)",
        transition: `opacity 0.8s cubic-bezier(0.16,1,0.3,1) ${delay}ms, transform 0.8s cubic-bezier(0.16,1,0.3,1) ${delay}ms`,
      }}
    >
      {children}
    </div>
  );
};

// 📌 숫자 카운트업 모션
const CountUp = ({ end, duration = 1400, suffix = "" }) => {
  const ref = useRef(null);
  const [value, setValue] = useState(0);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setStarted(true);
          observer.unobserve(el);
        }
      },
      { threshold: 0.3 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!started) return;
    let raf;
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.floor(end * eased));
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [started, end, duration]);

  return <span ref={ref}>{value.toLocaleString()}{suffix}</span>;
};

// 📌 섹션 헤더 (에디토리얼 넘버링 스타일)
// 📌 문서형 탭 섹션 헤더 — 대시보드 섹션과 같은 문법을 쓴다 (탭을 옮겨도 같은 화면으로 읽히게)
const SectionHeader = ({ title, desc, right }) => (
  <div className="mb-8">
    <div className="flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h3 className="text-xl md:text-2xl font-black text-[#131313] tracking-tight break-keep">{title}</h3>
      </div>
      {right}
    </div>
    {desc && <p className="text-xs text-[#8a8a8a] mt-2.5 leading-relaxed break-keep">{desc}</p>}
  </div>
);

// 📌 카드 — 아이보리 배경 위에서 흐려지지 않도록 또렷한 헤어라인 + 얕은 그림자
const LuxCard = ({ children, className = "", glow = false }) => (
  <div
    className={`rounded-2xl bg-white border border-black/[0.09] ${
      glow ? "shadow-[0_24px_60px_-34px_rgba(0,0,0,0.45)]" : "shadow-[0_2px_10px_-6px_rgba(0,0,0,0.15)]"
    } ${className}`}
  >
    {children}
  </div>
);

// 📌 대시보드 공용 헬퍼 — 효과음(경매 페이지 playTone 패턴)·상대시간·KST 오늘 날짜
const sfxXp = () => { playTone(880, 0.1); setTimeout(() => playTone(1174.66, 0.14), 90); };
const sfxLevelUp = () => { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => playTone(f, 0.16, "triangle", 0.05), i * 110)); };
// 퀘스트 완료 — 짧게 세 음(레벨 업보다 가볍게)
const sfxQuestDone = () => { [783.99, 1046.5, 1318.51].forEach((f, i) => setTimeout(() => playTone(f, 0.12, "triangle", 0.04), i * 80)); };
// 거절음 — 받기 · 해금 · 바꾸기 실패(이벤트 창들 sfxNo 와 같은 소리)
const sfxNo = () => playTone(330, 0.12, "sine", 0.03);
const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// 📌 2026-11-14 레벨업 막대 — 레벨이 오르면 막대 폭 전환이 90% → 10% 로 뒤로 미끄러졌다.
//    지금 막대를 끝까지 채우고(0.6초) → 전환 없이 0 으로 놓고(snap) → 두 프레임 뒤 새 값까지 찬다. 카드 막대 · 스킨 막대 · 사진 고리가 같이 쓴다(유물은 RelicLayers 가 따로).
//    upN — 레벨이 오를 때마다 +1(레벨 숫자 톡)
const LV_FILL_MS = 600;
const useLevelFill = (level, pct) => {
  const [seen, setSeen] = useState(level);
  const [phase, setPhase] = useState(0); // 0 평소 · 1 끝까지 채우는 중 · 2 0 으로 놓음(전환 없음) · 3 움직임 줄이기 — 새 값으로 바로(전환 없음)
  const [upN, setUpN] = useState(0);
  if (seen !== level) {
    setSeen(level);
    if (Number.isFinite(seen) && Number.isFinite(level) && level > seen) {
      setUpN(upN + 1);
      setPhase(reducedMotion() ? 3 : 1);
    } else if (phase) setPhase(0);
  }
  useEffect(() => {
    if (phase === 1) {
      const t = setTimeout(() => setPhase(2), LV_FILL_MS);
      return () => clearTimeout(t);
    }
    if (phase === 2 || phase === 3) {
      let r2 = 0;
      const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setPhase(0)); });
      return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
    }
    return undefined;
  }, [phase]);
  return { pct: phase === 1 ? 100 : phase === 2 ? 0 : pct, snap: phase >= 2, upN };
};

// 📌 PC 항해 바탕 미리 켜기(2026-11-14) — 지난번 항해가 켜져 있었고 · 로그인 상태였고 · PC 폭이면 그리기 전에 html 에 lv-space-pre 를 단다(globals.css 바탕 · 머리 줄 규칙).
//    흰 뼈대가 뜬 뒤 우주 바탕으로 확 바뀌던 것. 로그인 · 항해 여부가 정해지면 뗀다(켜졌으면 lv-space 가 이어받는다)
const SPACE_PRE = "lv-space-pre";
const SIGNED_KEY = "lv-signed";
const spacePreGuess = () => {
  if (!EXPLORE_ON) return false;
  try {
    return window.localStorage.getItem("explore-on") === "1" && window.localStorage.getItem(SIGNED_KEY) === "1" && window.matchMedia(DESK_MQ).matches;
  } catch {
    return false;
  }
};

// 불러오기 실패 칸 — 빈 칸(EmptySlot)과 같은 틀에 글 한 줄 + 「다시」
const LoadFail = ({ onRetry, className = "" }) => (
  <div className={`border border-dashed border-black/10 rounded-lg h-[72px] flex items-center justify-center gap-3 px-4 text-[11px] font-bold text-[#a3a3a3] ${className}`}>
    <span>불러오지 못했습니다</span>
    <button
      type="button"
      onClick={onRetry}
      className="shrink-0 h-7 px-3 rounded-full border border-[#c8c8c8] text-[11px] font-black text-[#5a5a5a] hover:border-[#131313] hover:text-[#131313] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/25"
    >
      다시
    </button>
  </div>
);

// 획득 피드 줄 열쇠 — 같은 줄은 늘 같은 열쇠(맨 위에 새 줄이 들어와도 아래 줄이 다시 붙지 않게). 같은 값이 겹치면 순번을 붙인다
const feedKeysOf = (logs) => {
  const seen = new Map();
  return logs.map((l) => {
    const base = `${l.createdAt}|${l.reason}|${l.currency || ""}|${l.amount}|${l.label || l.channelName || ""}`;
    const n = seen.get(base) || 0;
    seen.set(base, n + 1);
    return n ? `${base}#${n}` : base;
  });
};

const fmtRel = (s) => {
  const diff = Date.now() - new Date(s).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "방금 전";
  if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}시간 전`;
  return `${Math.floor(h / 24)}일 전`;
};
const kstTodayStr = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

// XP 사유 이름 — 색 · 아이콘은 아래 FEED_KINDS(채팅 모노 · 음성 아이스 · 출석 레드 · 보상 먹 · 아이템 금빛 — 그 외 유채색 금지)
//    📌 payout = 퀘스트 · 시즌 패스 · 운영진 지급 등 보상 XP(app/api/xp/my-logs). 2026-10-04 "보상 XP도 같이 보여서 'XP가 어디서 늘었는지' 바로 알 수 있습니다"
const REASON_LABELS = { chat: "채팅", voice: "음성", attend: "출석", effect: "아이템 효과", "effect-levelup": "레벨업 효과", payout: "보상" };
// 획득 피드 한 줄의 글자 — 채널 이름이 있으면 그것, 보상은 지급 사유(label), 없으면 사유. 대시보드 칸 · 전체 창이 같이 쓴다
//    📌 2026-10-25 운영자 "획득 피드에서 이모지 표기가 안 돼 · 음성채널에 붙어있는 이모지 말하는 거임" → 채널 이름을 디스코드에 보이는 그대로(앞 이모지 · 구분 점 포함).
//       (10/24 에는 「💬ㆍ수다방」의 이모지 · 점을 떼고 이름만 보였다)
const feedChannel = (n) => String(n || "").trim();
const feedLabel = (l) => (l.channelName ? feedChannel(l.channelName) : "") || l.label || (l.reason === "attend" ? "출석 체크" : REASON_LABELS[l.reason] || "—");
// 📌 2026-10-24 획득 피드 줄 아이콘 · 「오늘」 막대 색 — 종류마다 아이콘 + 진한 색(막대 · 아이콘) · 옅은 판(아이콘 바탕). 막대 순서 = 이 순서
//    아이템 = 채팅 · 음성 · 출석 밖의 활동 XP(아이템 효과 · 레벨업 효과 — API today.effect), 보상 = 퀘스트 · 패스 · 운영진 지급(today.payout)
const FEED_KINDS = [
  { k: "chat", l: "채팅", icon: "chat", c: "#8f95a3", bg: "#eef0f3" },
  { k: "voice", l: "음성", icon: "mic", c: "#4f93b4", bg: "#e5f1f7" },
  { k: "attend", l: "출석", icon: "calendar", c: "#e91e3f", bg: "#fde8ec" },
  { k: "payout", l: "보상", icon: "gift", c: "#131313", bg: "#ededed" },
  { k: "effect", l: "아이템", icon: "sparkles", c: "#c39220", bg: "#f8f0dc" },
];
// 📌 「오늘」 범례 숫자 — 1만부터 「만」 · 1억부터 「억」(소수 한 자리 · 내림)으로 줄여 범례가 늘 한 줄(실데이터 「음성 757,924 · 아이템 89,894」가 두 줄로 넘쳐 판 밖으로 나왔다).
//    위 합계 · 아래 줄 숫자는 그대로 다 적는다
const feedAmt = (n) => {
  const v = Math.max(0, Math.floor(Number(n) || 0));
  if (v >= 1e8) return `${(Math.floor(v / 1e7) / 10).toLocaleString()}억`;
  if (v >= 1e4) return `${(Math.floor(v / 1e3) / 10).toLocaleString()}만`;
  return v.toLocaleString();
};
const feedKindOf = (reason) => FEED_KINDS.find((x) => x.k === reason) || (reason === "effect-levelup" ? FEED_KINDS[4] : FEED_KINDS[0]);

// 📌 2026-10-24 카드 이름 — 칸을 넘으면 글자를 단계로 줄여 한 줄에(운영자 "더 표기 못하나" → "줄여").
//    CSS 기본 크기(폰 20 · PC 26)부터 0.8배 · 0.64배까지(정수 px), 그래도 넘치면 「…」(truncate). 줄 높이는 기본 크기 그대로 —
//    글자가 줄어도 카드 머리 높이 · 아래 「랭크 · 상위 %」 칩 자리가 그대로다. 폭이 바뀔 때(창 크기 · 폰↔PC)만 다시 잰다
//    wrap — 이름 칸이 좁은 테두리(랭커 사자)를 꼈을 때: 가장 작게 해도 넘치면 「…」 대신 줄을 바꾼다(사진 높이 안이라 아래가 안 움직인다)
const FitName = ({ text, className = "", wrap = false }) => {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let lastW = -1;
    const fit = () => {
      const w = el.clientWidth;
      if (w === lastW) return;
      lastW = w;
      el.style.fontSize = "";
      el.style.lineHeight = "";
      el.style.whiteSpace = "";
      el.style.wordBreak = "";
      const base = parseFloat(getComputedStyle(el).fontSize) || 20;
      el.style.lineHeight = `${Math.round(base)}px`;
      for (const k of [1, 0.8, 0.64]) {
        el.style.fontSize = `${Math.round(base * k)}px`;
        if (el.scrollWidth <= el.clientWidth) return;
      }
      if (wrap) { el.style.whiteSpace = "normal"; el.style.wordBreak = "break-all"; el.style.lineHeight = "1.2"; }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, wrap]);
  return <p ref={ref} className={className}>{text}</p>;
};

// 📌 누적 음성 시간 — 분까지("3시간 27분", 1시간 전에는 "27분", 1분 전에는 "42초"). 서버 랭킹과 대시보드 '누적 음성 시간' 칸이 같이 쓴다
//    2026-10-04 "두 곳 모두 '3시간 27분'으로 통일" — 대시보드만 시간 단위로 끊던 것을 없앴다
//    2026-10-03부터 실제 접속 초(봇 features/voiceTime.js) — 그 전 기록은 5분 단위로 쌓여 있다
const fmtVoiceTimeMin = (sec) => {
  const min = Math.floor((sec || 0) / 60);
  if (min < 1) return `${Math.max(0, Math.floor(sec || 0))}초`;
  if (min < 60) return `${min}분`;
  // 딱 떨어지는 시간이면 분을 붙이지 않는다 — "68시간 0분" 말고 "68시간"(2026-10-05)
  const h = Math.floor(min / 60).toLocaleString(), m = min % 60;
  return m ? `${h}시간 ${m}분` : `${h}시간`;
};
// 랭킹 값 글자 — 기준마다 음성 「12시간 30분」 · 출석 「85일」 · 나머지 「1,234 XP」
const rankValueOf = (mode, r) =>
  mode === "voice" ? fmtVoiceTimeMin(r?.voiceSeconds) : isAttendMode(mode) ? `${(Number(r?.days) || 0).toLocaleString()}일` : `${(r?.xp || 0).toLocaleString()} XP`;
// 대시보드 TOP 10 줄 값 — XP 기준은 숫자만(null 이면 RankRows 가 그린다)
const lbFmtOf = (mode) => (mode === "voice" ? (r) => rankValueOf(mode, r) : null);

// 음성 티어 경계·이름·색은 lib/voiceTiers.js 단일 소스 (봇 지급표와 1:1)

// 📌 XP 도구 공용 — 숫자 범위 가두기
const clampLv = (n) => Math.min(1000, Math.max(1, Math.round(Number(n) || 1)));

// 📌 XP 테이블 — 「목표 계산기」(2026-10-25 운영자 시안 승인 — .claude/mockups/xp-table/시안-목표계산기.png).
//    위 먹 판: 목표 레벨(− 숫자 +) · 그 레벨 등급 · 막대(내 레벨에 화살표, 내 레벨 → 목표는 빨간 줄) · 남은 XP · 활동하면 약 N분/N시간(활동 속도 = /api/xp/my-logs pace —
//    최근 7일 XP 를 받은 5분 칸만 센 「활동 1분에 얼마」. 하루 평균은 24시간에 나눠 "다음 레벨 약 1일"로 나와 반려 — 운영자 "나 몇 분만에 10,000XP 받는데") ·
//    그 레벨 필요 · 누적(PC만) · 빠른 고르기(위 줄 내 레벨 · 다음 레벨 · 다음 등급, 아래 줄 Lv 100 · 250 · 500 · 750 · 1000). 로그인 전에는 남은 XP · 속도 대신 필요 · 누적만.
//    폰 정리(2026-10-25 A안 — .claude/mockups/xp-table/시안-폰정리.png · 운영자 "모바일 화면 너무 복잡해"): 「필요 · 누적」 줄 빼기 · 칩은 칸에 맞춘 두 줄 ·
//    표는 레벨 · 필요 XP · 남은 XP 세 칸(누적 XP 는 PC만) · 「2 / 10」 빼기. 「내 레벨」을 누르면 목표가 내 레벨 · 표가 내 등급으로 돌아가 내 줄이 가운데
//    아래 레벨 표: 등급 막대 한 줄(10칸 · ‹ ›) · 고른 등급 줄만 · 남은 XP 칸(지난 레벨 「달성」 · 내 줄 진행도). 줄을 누르면 그 레벨이 목표.
//    평평한 단색(그라데이션 · 번짐 · 큰 그림자 없음 — 운영자 규칙). 화면 글에 가운데 점 · 잡다한 꼬리 없음(운영자 "중간 점 빼라고 제발" · "잡다한 거 다붙이네")
const XPT_CSS = `
.xpt-range { -webkit-appearance: none; appearance: none; background: transparent; width: 100%; height: 34px; margin: 0; cursor: pointer; position: relative; }
.xpt-range:focus { outline: none; }
.xpt-range::-webkit-slider-runnable-track { height: 34px; background: transparent; }
.xpt-range::-webkit-slider-thumb { -webkit-appearance: none; width: 18px; height: 18px; margin-top: 8px; border-radius: 999px; background: #fff; box-shadow: 0 0 0 3px #e91e3f; }
.xpt-range::-moz-range-track { height: 34px; background: transparent; }
.xpt-range::-moz-range-thumb { width: 18px; height: 18px; border: 0; border-radius: 999px; background: #fff; box-shadow: 0 0 0 3px #e91e3f; }
.xpt-range:focus-visible::-webkit-slider-thumb { box-shadow: 0 0 0 3px #e91e3f, 0 0 0 7px rgba(255,255,255,.3); }
.xpt-range:focus-visible::-moz-range-thumb { box-shadow: 0 0 0 3px #e91e3f, 0 0 0 7px rgba(255,255,255,.3); }
.xpt-nums { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr); gap: 14px; }
.xpt-third { display: none; }
.xpt-cols { display: grid; grid-template-columns: 60px repeat(var(--nm), minmax(0,1fr)); align-items: center; }
.xpt-cum { display: none; }
.xpt-pg { display: grid; grid-template-columns: repeat(var(--n), minmax(0,1fr)); gap: 6px; }
.xpt-pg + .xpt-pg { margin-top: 6px; }
@media (min-width: 40rem) {
  .xpt-nums { grid-template-columns: minmax(0,1.1fr) minmax(0,1fr) minmax(0,.9fr); gap: 24px; }
  .xpt-third { display: block; }
  .xpt-cols { grid-template-columns: 96px repeat(var(--n), minmax(0,1fr)); }
  .xpt-cum { display: block; }
  .xpt-picks { display: flex; flex-wrap: wrap; gap: 6px 16px; }
  .xpt-pg { display: flex; }
  .xpt-pg + .xpt-pg { margin-top: 0; }
}
`;
// 목표 레벨 처음 값 — 다음 등급 시작(마지막 등급이면 다음 레벨). 로그인 전에는 Lv 100
const xptDefaultTarget = (my) => {
  if (!(my > 0)) return 100;
  const next = VOICE_TIERS[getTierIndex(my) + 1];
  return next ? next.min : Math.min(1000, my + 1);
};
// 큰 숫자 칸 — 칸을 넘으면 글자를 단계로 줄여 한 줄에(FitName 과 같은 식 · 줄 높이는 기본 크기 그대로라 아래가 안 움직인다).
//   폰에서 Lv 1000 을 고르면 남은 XP 가 9자리(129,990,750 XP)라 옆 칸과 겹쳤다. 값(k)이나 칸 폭이 바뀔 때만 다시 잰다
const XptFit = ({ k, className = "", children }) => {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let lastW = -1;
    const fit = (force) => {
      const w = el.clientWidth;
      if (!force && w === lastW) return;
      lastW = w;
      el.style.fontSize = "";
      el.style.lineHeight = "";
      const base = parseFloat(getComputedStyle(el).fontSize) || 24;
      el.style.lineHeight = `${Math.round(base)}px`;
      for (const r of [1, 0.88, 0.76, 0.64]) {
        el.style.fontSize = `${Math.round(base * r)}px`;
        if (el.scrollWidth <= el.clientWidth) return;
      }
    };
    fit(true);
    const ro = new ResizeObserver(() => fit(false));
    ro.observe(el);
    return () => ro.disconnect();
  }, [k]);
  return <p ref={ref} className={className}>{children}</p>;
};
// 막대 위 자리 — 손잡이(18px) 가운데가 닿는 곳과 같게(양끝 9px 안쪽)
const xptPos = (l) => `calc(9px + (100% - 18px) * ${(clampLv(l) - 1) / 999})`;
const XpTableView = ({ myLevel = 0, myXp = null, perMin = 0, onTone, middle = null }) => {
  const mine = myLevel > 0;
  const [lv, setLv] = useState(xptDefaultTarget(myLevel));
  // 표는 처음에 내 등급(로그인 전에는 목표 레벨의 등급)으로 연다
  const [tierTab, setTierTab] = useState(getTierIndex(mine ? myLevel : xptDefaultTarget(0)));
  const [draft, setDraft] = useState(""); // 숫자 칸을 고치는 중인 값
  const listRef = useRef(null);

  // 로그인 정보가 늦게 오면 한 번만 내 레벨 기준으로 맞춘다
  const seeded = useRef(mine);
  useEffect(() => {
    if (seeded.current || !mine) return;
    seeded.current = true;
    setLv(xptDefaultTarget(myLevel));
    setTierTab(getTierIndex(myLevel));
  }, [mine, myLevel]);

  // 목표 고르기 — 위 판(숫자 · 막대 · 빠른 고르기)에서 고르면 표도 그 등급으로, 표 줄을 누르면 표는 그대로.
  //   위 판에서 고를 때마다 표를 다시 가운데로 맞춘다(같은 값을 다시 눌러도 — 「내 레벨」을 또 누르면 스크롤한 표가 내 줄로 돌아온다)
  const [centerTick, setCenterTick] = useState(0);
  const pick = (n, { tone = true, fromTable = false } = {}) => {
    const v = clampLv(n);
    setLv(v);
    if (!fromTable) {
      setTierTab(getTierIndex(v));
      setCenterTick((t) => t + 1);
    }
    setDraft("");
    if (tone) onTone?.();
  };
  const stepTier = (d) => {
    setTierTab((t) => Math.min(VOICE_TIERS.length - 1, Math.max(0, t + d)));
    onTone?.();
  };

  // 표 안에서 목표 줄(없으면 내 줄)이 가운데 오게 (페이지는 건드리지 않는다)
  const centerRow = useCallback(() => {
    const box = listRef.current;
    const row = box?.querySelector(`[data-lv="${lv}"]`) || (mine ? box?.querySelector(`[data-lv="${myLevel}"]`) : null);
    if (!box || !box.clientHeight) return;
    // 그 등급에 목표 줄도 내 줄도 없으면 맨 위부터(앞 등급에서 내린 자리가 남지 않게)
    if (!row) {
      box.scrollTop = 0;
      return;
    }
    const a = row.getBoundingClientRect(), b = box.getBoundingClientRect();
    box.scrollTop += (a.top - b.top) / fitScale(box) - (box.clientHeight - a.height / fitScale(box)) / 2;
  }, [lv, mine, myLevel]);
  useEffect(() => { centerRow(); }, [centerRow, tierTab, centerTick]);
  // XP 테이블은 숨긴 채(hidden) 먼저 그려져 있어 그때는 잴 수 없다 — 보이게 되는 순간(높이 0 → 생김)에 한 번 더 맞춘다
  useEffect(() => {
    const box = listRef.current;
    if (!box) return;
    let shown = box.clientHeight > 0;
    const ro = new ResizeObserver(() => {
      const now = box.clientHeight > 0;
      if (now && !shown) centerRow();
      shown = now;
    });
    ro.observe(box);
    return () => ro.disconnect();
  }, [centerRow]);

  const cum = getCumulativeXpByLevel(lv);
  const req = lv <= 1 ? 0 : cum - getCumulativeXpByLevel(lv - 1);
  const tier = VOICE_TIERS[getTierIndex(lv)];
  const myCum = mine ? (myXp ?? getCumulativeXpByLevel(myLevel)) : 0;
  const left = mine ? cum - myCum : 0;
  // 목표까지 활동 시간 — 1시간 안이면 분, 넘으면 시간(반올림)
  const mins = left > 0 && perMin > 0 ? Math.max(1, Math.ceil(left / perMin)) : 0;
  const eta = mins <= 0 ? "—" : mins < 60 ? `약 ${mins}분` : `약 ${Math.round(mins / 60).toLocaleString()}시간`;
  const perHour = perMin * 60;
  // 내 레벨 진행도(내 줄) — 이번 레벨에서 다음 레벨까지
  const myBase = mine ? getCumulativeXpByLevel(myLevel) : 0;
  const myNeed = mine && myLevel < 1000 ? getCumulativeXpByLevel(myLevel + 1) - myBase : 0;
  const myPct = myNeed > 0 ? Math.min(100, Math.max(0, Math.floor(((myCum - myBase) / myNeed) * 100))) : 100;

  const nextTier = mine ? VOICE_TIERS[getTierIndex(myLevel) + 1] : null;
  // 빠른 고르기 — 위 줄 내 기준(로그인 때만) · 아래 줄 레벨 다섯(운영자 "250 500 1000은 뭐이리 줄었냐" — 예전 100 · 750 되살림)
  const pickGroups = [
    mine
      ? [
          { l: "내 레벨", v: myLevel },
          // Lv 1000 이면 다음 레벨이 없다(「내 레벨」과 같은 칸이 둘 눌려 보이지 않게)
          ...(myLevel < 1000 ? [{ l: "다음 레벨", v: myLevel + 1 }] : []),
          ...(nextTier ? [{ l: "다음 등급", v: nextTier.min }] : []),
        ]
      : [],
    [100, 250, 500, 750, 1000].map((v) => ({ l: `Lv ${v}`, v })),
  ].filter((g) => g.length);

  // 표 — 고른 등급 구간
  const tt = VOICE_TIERS[tierTab];
  const tNext = VOICE_TIERS[tierTab + 1];
  const rows = [];
  for (let l = Math.max(1, tt.min); l <= (tNext ? tNext.min - 1 : 1000); l++) {
    const c = getCumulativeXpByLevel(l);
    rows.push({ l, c, r: l <= 1 ? 0 : c - getCumulativeXpByLevel(l - 1) });
  }
  const colN = { "--n": mine ? 3 : 2, "--nm": 2 }; // 폰은 누적 XP 칸을 빼(로그인 때) 늘 레벨 + 두 칸
  const myTier = mine ? getTierIndex(myLevel) : -1;
  const lift = (t) => hexLift(t.c, 0.3);

  return (
    <div>
      <style>{XPT_CSS}</style>
      {/* ── 목표 계산기 — 평평한 먹 판 ── */}
      <div className="lv-keep rounded-2xl bg-[#131313] text-white px-5 pt-5 pb-5 sm:px-8 sm:pt-7 sm:pb-7">
        <p className="text-[12px] font-bold text-white/50">목표 레벨</p>
        <div className="flex items-center gap-3.5 mt-2">
          <button type="button" onClick={() => pick(lv - 1)} aria-label="한 레벨 아래" className="w-9 h-9 rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.22)] text-white/75 hover:text-white transition-colors flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-white/50 text-lg font-black">−</button>
          <input
            type="number"
            inputMode="numeric"
            aria-label="목표 레벨"
            value={draft !== "" ? draft : lv}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => draft !== "" && pick(draft)}
            onKeyDown={(e) => e.key === "Enter" && draft !== "" && pick(draft)}
            className="w-[3.4ch] bg-transparent text-center text-[48px] sm:text-[60px] font-black text-white tabular-nums tracking-[-0.04em] leading-none outline-none border-b-2 border-transparent focus:border-[#e91e3f] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <button type="button" onClick={() => pick(lv + 1)} aria-label="한 레벨 위" className="w-9 h-9 rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.22)] text-white/75 hover:text-white transition-colors flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-white/50 text-lg font-black">+</button>
        </div>
        <div className="flex items-center gap-2 mt-3 h-6">
          <TierEmblem tier={tier} size={22} />
          {/* 등급 이름 칸 폭 고정(가장 긴 그랜드마스터) — 등급이 바뀌어도 줄이 안 움직인다 */}
          <span className="inline-block min-w-[6.2em] text-[15px] font-black leading-none" style={{ color: lift(tier) }}>{tier.name}</span>
        </div>

        {/* 막대 — 내 레벨까지 옅게 · 내 레벨 → 목표 빨간 줄 · 「나」 표시. 손잡이는 원래 범위 입력(키보드 · 끌기 그대로) */}
        <div className="relative mt-4 pt-3">
          <div aria-hidden className="absolute left-[9px] right-[9px] top-[26px] h-1.5 bg-[#2b2b2e]"></div>
          {mine && <div aria-hidden className="absolute left-[9px] top-[26px] h-1.5 bg-white/35" style={{ width: `calc(${xptPos(myLevel)} - 9px)` }}></div>}
          {mine && lv > myLevel && <div aria-hidden className="absolute top-[26px] h-1.5 bg-[#e91e3f]" style={{ left: xptPos(myLevel), width: `calc(${xptPos(lv)} - ${xptPos(myLevel)})` }}></div>}
          {mine && (
            <div aria-hidden className="absolute top-[20px] w-0.5 h-[18px] bg-white -translate-x-px" style={{ left: xptPos(myLevel) }}>
              {/* 내 레벨 — 「나」 글자 대신 아래를 가리키는 작은 화살표(운영자 "나 말고 그냥 화살표로") */}
              <svg viewBox="0 0 10 6" className="absolute -top-[9px] left-1/2 -translate-x-1/2 w-2.5 h-1.5 text-white/70"><path d="M0 0h10L5 6z" fill="currentColor" /></svg>
            </div>
          )}
          <input type="range" min="1" max="1000" value={lv} onChange={(e) => pick(e.target.value, { tone: false })} aria-label="목표 레벨 고르기" className="xpt-range" />
        </div>

        <div className="xpt-nums mt-4 pt-5 border-t border-white/10">
          {mine ? (
            <>
              <div className="min-w-0">
                <p className="text-[12px] font-bold text-white/50">남은 XP</p>
                {left > 0 ? (
                  <XptFit k={left} className="mt-2 text-[24px] sm:text-[30px] font-black text-[#ff5c77] tabular-nums tracking-tight leading-none whitespace-nowrap overflow-hidden">{left.toLocaleString()}<span className="ml-1 text-[13px] text-white/45">XP</span></XptFit>
                ) : (
                  <p className="mt-2 text-[24px] sm:text-[30px] font-black text-white leading-none">달성</p>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[12px] font-bold text-white/50">활동하면</p>
                <XptFit k={eta} className="mt-2 text-[24px] sm:text-[30px] font-black text-white tabular-nums tracking-tight leading-none whitespace-nowrap overflow-hidden">{eta}</XptFit>
                {/* 활동 1시간에 버는 XP — 최근 7일. 늘 한 줄 자리를 잡아 아래가 안 움직인다 */}
                <p className="mt-2 text-[12px] font-bold text-white/45 tabular-nums h-4">{perHour > 0 ? `1시간에 약 ${(perHour >= 1000 ? Math.round(perHour / 100) * 100 : Math.round(perHour)).toLocaleString()}` : ""}</p>
              </div>
              {/* 그 레벨 필요 · 누적 — PC만(폰은 아래 레벨 표에 같은 숫자) */}
              <div className="xpt-third min-w-0">
                <p className="text-[12px] font-bold text-white/50">Lv.{lv} 필요</p>
                <p className="mt-1 text-[16px] font-black tabular-nums">{req.toLocaleString()}</p>
                <p className="mt-3 text-[12px] font-bold text-white/50">누적</p>
                <p className="mt-1 text-[16px] font-black tabular-nums">{cum.toLocaleString()}</p>
              </div>
            </>
          ) : (
            <>
              <div className="min-w-0">
                <p className="text-[12px] font-bold text-white/50">필요 XP</p>
                <XptFit k={req} className="mt-2 text-[24px] sm:text-[30px] font-black text-[#ff5c77] tabular-nums tracking-tight leading-none whitespace-nowrap overflow-hidden">{req.toLocaleString()}</XptFit>
              </div>
              <div className="min-w-0">
                <p className="text-[12px] font-bold text-white/50">누적 XP</p>
                <XptFit k={cum} className="mt-2 text-[24px] sm:text-[30px] font-black text-white tabular-nums tracking-tight leading-none whitespace-nowrap overflow-hidden">{cum.toLocaleString()}</XptFit>
              </div>
            </>
          )}
        </div>

        <div className="xpt-picks mt-5">
          {pickGroups.map((g, gi) => (
            <div key={gi} className="xpt-pg" style={{ "--n": g.length }}>
              {g.map((p) => (
                <button key={p.l} type="button" onClick={() => pick(p.v)} aria-pressed={lv === p.v}
                  className={`h-8 px-0 sm:px-3.5 rounded-full text-[12px] font-bold tabular-nums whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/50 ${lv === p.v ? "bg-white text-[#131313]" : "bg-white/[0.08] text-white/75 hover:text-white"}`}>
                  {p.l}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* 계산기와 레벨 표 사이 — 부모가 넣는 칸(2026-11-02 「Lv N 까지」 — 고른 목표 레벨 · 남은 XP 를 넘긴다) */}
      {typeof middle === "function" ? middle({ lv, left, mine }) : middle}

      {/* ── 레벨 표 — 등급 막대 한 줄 + 고른 등급 줄 ── */}
      <section className="mt-9">
        <h3 className="text-xl md:text-2xl font-black text-[#131313] tracking-tight">레벨 표</h3>
        <div className="flex items-center gap-2 mt-4 pt-4">
          <button type="button" onClick={() => stepTier(-1)} disabled={tierTab <= 0} aria-label="앞 등급" className="shrink-0 w-8 h-8 rounded-full shadow-[inset_0_0_0_1px_#a3a3a3] text-[#5a5a5a] hover:text-[#131313] disabled:opacity-35 flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/30">
            <svg aria-hidden viewBox="0 0 20 20" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M12.5 4.5 7 10l5.5 5.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <div role="radiogroup" aria-label="등급" className="flex-1 grid grid-cols-10 gap-[3px]">
            {VOICE_TIERS.map((t, i) => (
              <button key={t.key} type="button" role="radio" aria-checked={tierTab === i} aria-label={t.name} title={t.name}
                onClick={() => { setTierTab(i); onTone?.(); }}
                className={`relative h-3.5 outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/40 transition-opacity ${tierTab === i ? "shadow-[0_0_0_2px_#ffffff,0_0_0_4px_#131313]" : "opacity-35 hover:opacity-60"}`}
                style={{ background: t.c }}>
                {/* 내 등급 — 위에서 가리키는 작은 화살표 */}
                {i === myTier && <svg aria-hidden viewBox="0 0 10 6" className="absolute -top-[11px] left-1/2 -translate-x-1/2 w-2.5 h-1.5 text-[#131313]"><path d="M0 0h10L5 6z" fill="currentColor" /></svg>}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => stepTier(1)} disabled={tierTab >= VOICE_TIERS.length - 1} aria-label="다음 등급 보기" className="shrink-0 w-8 h-8 rounded-full shadow-[inset_0_0_0_1px_#a3a3a3] text-[#5a5a5a] hover:text-[#131313] disabled:opacity-35 flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/30">
            <svg aria-hidden viewBox="0 0 20 20" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M7.5 4.5 13 10l-5.5 5.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
        <div className="flex items-center gap-2 mt-3.5 h-6">
          <TierEmblem tier={tt} size={20} />
          <span className="text-[15px] font-black text-[#131313] leading-none">{tt.name}</span>
          <span className="text-[12px] font-bold text-[#5a5a5a] tabular-nums">{tierRangeLabel(tierTab)}</span>
          <span className="hidden sm:inline ml-auto text-[12px] font-bold text-[#8a8a8a] tabular-nums">{tierTab + 1} / {VOICE_TIERS.length}</span>
        </div>
        <div className="mt-3 border border-[#ededed]">
          {/* 머리 줄도 아래 목록과 같은 스크롤바 자리를 잡는다 — Windows PC 에서 칸이 스크롤바 폭만큼 어긋나지 않게 */}
          <div className="xpt-cols px-3 sm:px-5 h-10 bg-[#f2f2f2] text-[11px] font-bold text-[#5a5a5a]" style={{ ...colN, overflow: "hidden", scrollbarGutter: "stable" }}>
            <span>레벨</span>
            <span className="text-right">필요 XP</span>
            <span className={`text-right ${mine ? "xpt-cum" : ""}`}>누적 XP</span>
            {mine && <span className="text-right">남은 XP</span>}
          </div>
          {/* 📌 relative — 내 줄의 sr-only(「내 레벨」 · absolute)가 이 스크롤 칸을 기준으로 잡히게. 없으면 칸 밖 조상을 기준으로 잡혀
                 표 안 내 줄 위치만큼 페이지가 길어져 푸터 아래가 검게 남았다(2026-11-02 운영자 "이거 뭐냐") */}
          <div ref={listRef} className="relative max-h-[440px] overflow-y-auto" style={{ scrollbarGutter: "stable" }}>
            {rows.map((r) => {
              const me = mine && r.l === myLevel;
              const on = r.l === lv && !me;
              return (
                <button
                  key={r.l}
                  type="button"
                  data-lv={r.l}
                  onClick={() => pick(r.l, { tone: false, fromTable: true })}
                  className={`w-full xpt-cols px-3 sm:px-5 h-[42px] text-left tabular-nums border-b border-[#f2f2f2] last:border-0 transition-colors outline-none focus-visible:bg-black/[0.03] ${
                    me ? "bg-[#fff1f3] shadow-[inset_3px_0_0_#e91e3f]" : on ? "bg-[#f2f2f2] shadow-[inset_3px_0_0_#131313]" : "hover:bg-black/[0.02]"
                  }`}
                  style={colN}
                >
                  <span className="flex items-center gap-1.5 text-[12px] sm:text-[13px] font-black text-[#131313]">
                    {r.l}
                    {/* 내 줄 — 레벨 숫자를 가리키는 작은 빨간 화살표(「나」 알약 대신) */}
                    {me && (
                      <>
                        <svg aria-hidden viewBox="0 0 6 10" className="w-1.5 h-2.5 text-[#e91e3f]"><path d="M6 0v10L0 5z" fill="currentColor" /></svg>
                        <span className="sr-only">내 레벨</span>
                      </>
                    )}
                  </span>
                  <span className={`text-right text-[12px] sm:text-[13px] font-bold ${me || on ? "text-[#131313]" : "text-[#5a5a5a]"}`}>{r.r.toLocaleString()}</span>
                  <span className={`text-right text-[12px] sm:text-[13px] font-bold ${mine ? "xpt-cum" : ""} ${me || on ? "text-[#131313]" : "text-[#5a5a5a]"}`}>{r.c.toLocaleString()}</span>
                  {mine && (
                    <span className="flex items-center justify-end gap-1.5 text-[12px] sm:text-[13px] font-bold">
                      {me ? (
                        <>
                          <span aria-hidden className="w-10 sm:w-16 h-1.5 bg-[#ededed]"><span className="block h-full bg-[#e91e3f]" style={{ width: `${myPct}%` }}></span></span>
                          <span className="font-black text-[#e91e3f]">{myPct}%</span>
                        </>
                      ) : r.l < myLevel ? (
                        <span className="text-[#8a8a8a]">달성</span>
                      ) : (
                        <span className={on ? "text-[#131313]" : "text-[#5a5a5a]"}>{(r.c - myCum).toLocaleString()}</span>
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};

// 📌 등급 안내 모달 — 잉크 패널 위에 등급 사다리를 세운다.
//    현재 등급은 좌측 레일과 은은한 글로우로 표시하고, 나머지는 조용히 둔다.
// 📌 등급 색 → 반투명(카드의 등급 빛) / 흰색 쪽으로 밝히기(등급 이름 그라데이션)
const hexA = (hex, a) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
  return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : `rgba(255,255,255,${a})`;
};
const hexLift = (hex, t) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
  if (!m) return hex;
  const f = (h) => Math.round(parseInt(h, 16) + (255 - parseInt(h, 16)) * t).toString(16).padStart(2, "0");
  return `#${f(m[1])}${f(m[2])}${f(m[3])}`;
};


// 📌 강화 창 — 카드의 "강화" 로 연다. 틀은 PopShell(다른 창과 같은 크기 · 왼쪽 지금 단계 | 오른쪽 다음 단계 · 단계표, plain — 번짐 · 무늬 없는 잉크).
//    2026-10-11 "크기를 키우라는 게 아니라 다른 창에 비해서 아무것도 없다" → 한 칸 좁은 창(compact)을 두 칸 틀로 되돌리고 단계표(단계 · 1회 XP · 비용)를 다시 넣음
//    2026-10-11 운영자 시안 「2 · 대시보드처럼 큰 숫자」: 탭(채팅 · 음성) → 고른 쪽 영문 눈썹 · 아주 큰 +N · 도트 아이콘(말풍선 둘 / 받침 고리 마이크 — lib/enhanceIcons)
//    → 단계 칸 게이지(최대 단계 수만큼) → "채팅 1회 200~650 → 250~700 XP" 한 줄 → 강화 버튼(그쪽 색 단색) · 빙옥 버튼(테두리).
//    재화는 글자만, 그라데이션 · 색 번짐 없음(운영자 "AI 같아서 별로 · 버튼도"). 최대 단계는 숫자 자리 MAX · 칸 금빛 · 버튼 자리 「최대 단계」(같은 높이).
//    강화하면(0.7초 안): 다음 칸이 왼쪽부터 흰빛으로 차오름 → 숫자가 아래에서 올라오며 바뀜 → 아이콘 들썩 · 도트 불티. 마지막 단계는 칸이 왼쪽부터 한 칸씩 금빛으로.
//    탭 폭은 고정(단계 · MAX 가 바뀌어도 탭 줄이 안 밀린다). 비용은 서버와 같은 식(lib/enhance). 최대 단계가 0 인 쪽은 탭을 만들지 않는다.
// 📌 채팅 · 음성 색 — 밝은 하늘 · 라벤더(등급색에 안 묻히게). 켜진 탭 · 강화 버튼은 밝은 바탕에 잉크 글자. 성공음도 갈린다 — 채팅은 높고 맑게, 음성은 낮고 둥글게
const ENH_KIND = {
  chat: { label: "채팅", en: "CHAT", c: "#7dd8ff", tone: 783.99, sfx: [783.99, 987.77, 1174.66, 1567.98], wave: "triangle" },
  voice: { label: "음성", en: "VOICE", c: "#c4b0ff", tone: 523.25, sfx: [392, 493.88, 587.33, 783.99], wave: "sine" },
};
const ENH_GOLD = "#ffd27a";
const sfxEnhance = (kind) => {
  const t = ENH_KIND[kind] || ENH_KIND.chat;
  t.sfx.forEach((f, i) => setTimeout(() => playTone(f, 0.16, t.wave, 0.05), i * 110));
};
// 도트 아이콘 — 같은 색 가로 줄을 한 칸짜리 rect 로 합쳐 그린다(crispEdges · 정수 배율). fluid 면 크기는 .enh-ic 의 --px(폰 3배 · PC 4배)
const EnhPixelIcon = ({ k, scale = 4, fluid = false, className = "", style }) => {
  const a = ENH_PIXEL[k];
  const W = a.rows[0].length, H = a.rows.length;
  const rects = [];
  a.rows.forEach((row, y) => {
    for (let x = 0; x < W;) {
      const ch = row[x];
      if (ch === ".") { x++; continue; }
      let e = x;
      while (e + 1 < W && row[e + 1] === ch) e++;
      rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={e - x + 1} height="1" fill={a.pal[ch.charCodeAt(0) - 97]} />);
      x = e + 1;
    }
  });
  const size = fluid ? { width: `calc(${W}px * var(--px))`, height: `calc(${H}px * var(--px))` } : { width: W * scale, height: H * scale };
  return <svg aria-hidden viewBox={`0 0 ${W} ${H}`} shapeRendering="crispEdges" className={`shrink-0 ${className}`} style={{ ...size, ...style }}>{rects}</svg>;
};
// 📌 채팅 · 음성 탭 — 각진 막대 하나를 반으로 나눠 고른 쪽만 그쪽 색으로 채운다(잉크 글자). 2026-10-11 운영자: 흰 알약 탭은 "밤티" → 3안 「한 줄 둘로 나눔」
//    두 칸이 늘 반반이라 고르는 쪽을 바꿔도 탭 줄이 안 밀린다
const EnhKindBar = ({ kinds, kind, onPick }) => (
  <div role="tablist" aria-label="강화 종류" className="w-full grid grid-cols-2 h-11 sm:h-12 bg-[#1d1d21]">
    {kinds.map((k) => {
      const on = k === kind;
      return (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={on}
          onClick={() => onPick(k)}
          className={`flex items-center justify-center text-[14px] sm:text-[15px] font-black transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/60 ${on ? "text-[#131313]" : "text-white/55 hover:text-white"}`}
          style={on ? { background: ENH_KIND[k].c } : undefined}
        >
          {ENH_KIND[k].label} 강화
        </button>
      );
    })}
  </div>
);
const sparksOf = (n, r0) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2 + (i % 2) * 0.2;
  const r = r0 + (i % 3) * 12;
  return { dx: Math.round(Math.cos(a) * r), dy: Math.round(Math.sin(a) * r), delay: (i % 4) * 45, c: i % 3 === 0 ? "#fff1c2" : i % 2 ? "#ffb040" : "#ff7a4a" };
});
// 시즌 패스 해금 — 불티를 보라 · 분홍 · 흰빛으로
const PASS_SPARKS = sparksOf(20, 110).map((p, i) => ({ ...p, c: ["#d9c6ff", "#ff9fd6", "#ffffff", "#b69cff"][i % 4] }));
// 아이콘 칸 크기(칸) — 채팅 · 음성 그림 중 가장 넓고 높은 값. 탭을 바꿔도 칸이 그대로라 아래가 안 움직인다
const ENH_ICON_BOX = [Math.max(...Object.values(ENH_PIXEL).map((a) => a.rows[0].length)), Math.max(...Object.values(ENH_PIXEL).map((a) => a.rows.length))];
// 📌 강화 순간 도트 불티 — 아이콘 둘레 20개. 칸 크기 = 아이콘 한 칸(--px)이라 그림과 같은 격자. tw = 반짝이(십자 3칸), 아니면 네모 1 · 2칸.
//    거리(dx · dy)는 아이콘 칸 수 — 배율을 곱해 px 로(폰 · PC 가 같은 모양). 흰빛 · 그쪽 색 · 금빛이 섞인다
const ENH_BURST = Array.from({ length: 20 }, (_, i) => {
  const a = (i / 20) * Math.PI * 2 + ((i * 7) % 5) * 0.05;
  const r = [12, 17, 22][i % 3];
  return { dx: +(Math.cos(a) * r).toFixed(1), dy: +(Math.sin(a) * r).toFixed(1), tw: i % 4 === 0, n: i % 3 === 2 ? 2 : 1, d: (i % 4) * 35, c: i % 3 === 0 ? "#ffffff" : i % 3 === 1 ? "kind" : ENH_GOLD };
});
// 📌 모으기 — 무대 가장자리에서 아이콘으로 빨려 드는 불티 14개(칸 격자 · 끊어지는 움직임, 서버 답을 기다리는 동안 되풀이)
const ENH_GATHER = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2 + (i % 2 ? 0.25 : 0);
  const r = i % 2 ? 19 : 25;
  return { dx: +(Math.cos(a) * r).toFixed(1), dy: +(Math.sin(a) * r).toFixed(1), n: i % 3 === 0 ? 2 : 1, d: (i * 47) % 560 };
});
// 📌 터짐 — 빛줄기 8개(가운데에서 뻗는 칸 막대, 대각선은 짧게)
const ENH_RAYS = Array.from({ length: 8 }, (_, i) => ({ deg: i * 45, len: i % 2 ? 9 : 14 }));
// 📌 여운 — 아이콘 둘레에서 위로 떠오르며 사라지는 반짝이
const ENH_DRIFT = Array.from({ length: 10 }, (_, i) => ({ x: [-11, -6, -2, 3, 8, 12, -9, 5, -4, 10][i], y: [2, -3, 4, -1, 3, -2, -6, -5, 6, 0][i], tw: i % 3 === 0, d: i * 70 }));
const ENH_CSS = `
/* 📌 강화 창 스크롤바 숨김(2026-10-11 운영자 "스크롤 바좀 없애") — 단계표 · 폰 본문은 그대로 스크롤된다. 이 창(aria-label 강화)에만 */
[role="dialog"][aria-label="강화"] [data-pop-list], [role="dialog"][aria-label="강화"] [data-pop-body] { scrollbar-width: none; scrollbar-gutter: auto; }
[role="dialog"][aria-label="강화"] [data-pop-list]::-webkit-scrollbar, [role="dialog"][aria-label="강화"] [data-pop-body]::-webkit-scrollbar { display: none; }
.enh-ic { --px: 3; }
@media (min-width: 640px) { .enh-ic { --px: 4; } }
/* 📌 2026-10-24 운영자 "강화창 수정" — PC 는 위아래 스크롤 없음(시즌 패스와 같은 규칙). 낮은 화면은 단추 · 단계표 위 여백을 줄이고, 줄 높이는 EnhanceModal 이 창에 맞춘다(rowH) */
@media (min-width: 640px) and (max-height: 759.98px) { .enh-btns { margin-top: 14px; } .enh-thd { margin-top: 16px; } }
/* 더 낮은 화면(높이 680 미만 — 1366 × 620 등) — 두 판 위아래 여백 · 단추 높이 · 다음 단계 숫자 · 왼쪽 무대 높이도 한 단 줄인다 */
@media (min-width: 640px) and (max-height: 679.98px) {
  [role="dialog"][aria-label="강화"] [data-pop-list], [role="dialog"][aria-label="강화"] [data-pop-body] > :first-child { padding-top: 16px; padding-bottom: 16px; }
  .enh-btns > * { height: 40px; } .enh-btns { margin-top: 10px; } .enh-thd { margin-top: 10px; } .enh-nx { font-size: 28px; }
  .enh-ic { height: 120px; }
}
@keyframes enhSegIn { 0% { transform: scaleX(0); background: #fff; } 55% { transform: scaleX(1); background: #fff; } 100% { transform: scaleX(1); background: var(--kc); } }
@keyframes enhGold { 0% { background: var(--kc); } 45% { background: #fff; } 100% { background: ${ENH_GOLD}; } }
@keyframes enhIn { 0% { transform: translateY(100%); } 62% { transform: translateY(-4%) scale(1.1); } 100% { transform: none; } }
@keyframes enhOut { 0% { transform: none; opacity: 1; } 100% { transform: translateY(-100%); opacity: 0; } }
@keyframes enhHop { 0%, 100% { transform: none; } 30% { transform: translateY(-12px) scale(1.12); } 62% { transform: translateY(2px) scale(0.98); } }
@keyframes enhSpark { 0% { transform: translate(0, 0); opacity: 1; } 65% { opacity: 1; } 100% { transform: translate(calc(var(--dx) * var(--px) * 1px), calc(var(--dy) * var(--px) * 1px)) scale(0.6); opacity: 0; } }
@keyframes enhGather { 0% { transform: translate(calc(var(--dx) * var(--px) * 1px), calc(var(--dy) * var(--px) * 1px)); opacity: 0; } 20% { opacity: 1; } 85% { opacity: 1; } 100% { transform: translate(0, 0); opacity: 0; } }
@keyframes enhTremble { 0% { transform: translate(calc(var(--px) * 0.5px), 0); } 50% { transform: translate(calc(var(--px) * -0.5px), 0); } 100% { transform: translate(calc(var(--px) * 0.5px), calc(var(--px) * -0.5px)); } }
@keyframes enhCharge { 0% { filter: brightness(1); } 100% { filter: brightness(1.9) saturate(1.2); } }
@keyframes enhEdge { 0%, 100% { box-shadow: inset 0 0 0 1px transparent; } 50% { box-shadow: inset 0 0 0 2px var(--kc); } }
@keyframes enhScreen { 0% { opacity: 0.5; } 100% { opacity: 0; } }
@keyframes enhShake { 0%, 100% { transform: none; } 15% { transform: translate(-4px, 2px); } 30% { transform: translate(4px, -2px); } 45% { transform: translate(-3px, -1px); } 60% { transform: translate(3px, 1px); } 80% { transform: translate(-1px, 0); } }
@keyframes enhRay { 0% { transform: rotate(var(--deg)) scaleY(0); opacity: 1; } 35% { transform: rotate(var(--deg)) scaleY(1); opacity: 1; } 100% { transform: rotate(var(--deg)) scaleY(1.25); opacity: 0; } }
@keyframes enhPop { 0% { transform: scale(1.35); filter: brightness(3); } 45% { transform: scale(0.94); filter: brightness(1.4); } 100% { transform: none; filter: none; } }
@keyframes enhRise { 0% { transform: translate(0, 0); opacity: 0; } 15% { opacity: 1; } 100% { transform: translate(0, calc(var(--px) * -16px)); opacity: 0; } }
@keyframes enhFlash { 0% { opacity: 0; } 15% { opacity: 1; } 100% { opacity: 0; } }
@keyframes enhVal { 0%, 35% { color: #ffffff; } 100% { color: var(--kc); } }
@keyframes enhRow { 0% { background: var(--kf); } 100% { background: transparent; } }
`;
const EnhanceModal = ({ open, onClose, enh, balance, busy, onEnhance, voiceMin = 5, policy, onTone, discount = 0, nextDiscount = discount }) => {
  const kinds = ["chat", "voice"].filter((k) => enh[k].max > 0);
  const [pick, setPick] = useState("chat");
  const kind = kinds.includes(pick) ? pick : kinds[0];

  // 📌 강화 연출 3박자(2026-10-11 운영자 "강화는 연출이 생명") —
  //    ① 모으기: 강화를 누른 순간부터 서버 답이 올 때까지 — 불티가 아이콘으로 빨려 들고, 아이콘이 떨며 밝아지고, 무대 테가 그쪽 색으로 깜빡
  //    ② 터짐: 단계가 오르면(모으기가 짧았으면 0.48초를 채우고) — 화면 번쩍 · 판 흔들림 · 빛줄기 8개 · 도트 불티 · 아이콘 튀어 오름(무대 가운데 「+4」 도장은 뺐다 — 운영자 "숫자 +1! 외곽선까지 개짜침", 새 단계는 큰 숫자가 넘어가며 보인다)
  //    ③ 여운: 반짝이가 위로 떠오르고 · 큰 숫자 넘어감 · 새 칸 차오름 · 다음 단계 숫자 · 마친 줄 번쩍. 마지막 단계는 모두 금빛 + 팡파르
  //    실패(단계 그대로)면 모으기만 멈춘다
  const prevLv = useRef({ chat: enh.chat.level, voice: enh.voice.level });
  const [pop, setPop] = useState(null);
  const [charge, setCharge] = useState(null);
  const chargeRef = useRef(null);
  const boomRef = useRef(false);
  useEffect(() => {
    const up = ["chat", "voice"].find((k) => enh[k].level > prevLv.current[k]);
    const from = up ? prevLv.current[up] : 0;
    prevLv.current = { chat: enh.chat.level, voice: enh.voice.level };
    if (!up) return;
    const c = chargeRef.current;
    const wait = c && c.k === up ? Math.max(0, 480 - (performance.now() - c.t0)) : 0;
    boomRef.current = true;
    const ts = [];
    ts.push(setTimeout(() => {
      chargeRef.current = null;
      setCharge(null);
      setPop({ k: up, from });
      // 최종 단계에 닿으면 강화 성공음 뒤에 한 번 더 — 올라가는 팡파르
      if (enh[up].level >= enh[up].max) {
        [659.25, 783.99, 987.77, 1318.51].forEach((f, i) => ts.push(setTimeout(() => playTone(f, 0.2, "triangle", 0.045), 420 + i * 120)));
      }
    }, wait));
    ts.push(setTimeout(() => { setPop(null); boomRef.current = false; }, wait + 1800));
    return () => ts.forEach(clearTimeout);
  }, [enh.chat.level, enh.voice.level]);
  // 강화 누름 — 모으기를 걸고 서버로. 답이 왔는데 단계가 안 올랐으면(실패) 모으기를 거둔다
  // 📌 단계표 줄 높이(PC) — 오른쪽 판에 남은 높이 ÷ 단계 수, 40(기본) ~ 24 사이. 판 크기가 바뀌면 다시 잰다(ResizeObserver).
  //    24 로도 모자란 아주 낮은 창에서만 판이 스크롤된다. 폰(~639)은 rowH 없음 — 예전처럼 h-10
  const rowsRef = useRef(null);
  const [rowH, setRowH] = useState(0);
  const rowCount = kind ? enh[kind].max : 0;
  useLayoutEffect(() => {
    const rows = rowsRef.current;
    const pane = rows?.closest("[data-pop-list]");
    if (!open || !rows || !pane || !rowCount) return;
    const fit = () => {
      if (!window.matchMedia("(min-width: 640px)").matches) { setRowH(0); return; }
      // 표 위까지의 높이(판 위 여백 포함) — offsetTop 은 열림 움직임(transform)에 흔들리지 않는다
      const top = rows.offsetParent === pane.offsetParent ? rows.offsetTop - pane.offsetTop : (rows.getBoundingClientRect().top - pane.getBoundingClientRect().top) / fitScale(pane) + pane.scrollTop;
      const avail = pane.clientHeight - top - (parseFloat(getComputedStyle(pane).paddingBottom) || 0) - 1; // 1 = 표 윗줄
      setRowH(Math.max(24, Math.min(40, Math.floor(avail / rowCount))));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(pane);
    return () => ro.disconnect();
  }, [open, rowCount, kind]);
  const doEnhance = (k, how, cost) => {
    const c = { k, t0: performance.now() };
    chargeRef.current = c;
    setCharge(c);
    Promise.resolve(onEnhance(k, how, cost)).finally(() => {
      setTimeout(() => {
        if (chargeRef.current === c && !boomRef.current) { chargeRef.current = null; setCharge(null); }
      }, 80);
    });
  };

  if (!kind) return null;

  const v = enh[kind];
  const isChat = kind === "chat";
  const kt = ENH_KIND[kind];
  const perLabel = isChat ? "채팅 1회" : `음성 ${voiceMin}분`;
  const atMax = v.level >= v.max;
  const popped = pop?.k === kind;
  const charging = charge?.k === kind && !popped;
  const tick = `${kind}-${v.level}`; // 단계가 바뀔 때마다 움직이는 것들을 새로 그려 애니메이션을 다시 건다
  const lvLabel = (n) => (n >= v.max ? "MAX" : `+${n}`);
  const cc = atMax ? ENH_GOLD : kt.c;
  const cost = v.nextCost || 0;
  // 📌 빙옥으로 낼 때는 XP 비용이 아니라 환산값(÷10,000 올림)과 비교한다
  const pointCost = xpToPoint(cost);
  const canXp = !atMax && !busy && (balance?.xp || 0) >= cost;
  const canPoint = !atMax && !busy && (balance?.point || 0) >= pointCost;
  const fmt = (n) => (n || 0).toLocaleString();
  const stepXp = isChat ? policy.chatEnhanceStep : policy.voiceEnhanceStep;
  // 📌 강화는 '기본 XP'를 올리는 것 — 기본 + 강화만 보인다(등급 · 역할 · 부스트 · 아이템 효과는 빼고). add 만큼 더 강화했을 때
  const gainAt = (add) => (isChat
    ? `${fmt(enh.chat.range[0] + add)}~${fmt(enh.chat.range[1] + add)}`
    : fmt((policy.voiceXp || 0) + (enh.voice.bonus || 0) + add));
  // 단계표 — 단계마다 1회 획득 · 비용(서버와 같은 식 lib/enhance enhanceCost, 할인 반영)
  const base = isChat ? policy.chatEnhanceBaseCost : policy.voiceEnhanceBaseCost;
  const growth = isChat ? policy.chatEnhanceCostGrowthPct : policy.voiceEnhanceCostGrowthPct;
  const steps = [];
  for (let n = 1; n <= v.max; n++) steps.push({ n, g: gainAt((n - v.level) * stepXp), c: discountedCost(enhanceCost(base, growth, n), n === v.level + 1 ? nextDiscount : discount) });
  const COLS = { gridTemplateColumns: "56px minmax(0,1fr) 112px" };

  return (
    <PopShell
      open={open}
      onClose={onClose}
      theme="plain"
      // 📌 2026-10-24 인벤토리 · 시즌 패스와 같은 창 크기(1100 × 800 · 모서리 16 — 운영자 "하나로 통일")
      size="xl"
      corner="2xl"
      title="강화"
      badge={
        <span className="min-w-0 inline-flex items-baseline gap-3 text-[12px] font-black tabular-nums">
          <span className="truncate text-white/60">{fmt(balance?.xp)} XP</span>
          <span className="shrink-0 text-[#5fe0c8]">빙옥 {fmt(balance?.point)}</span>
        </span>
      }
      tabs={kinds.length > 1 ? <EnhKindBar kinds={kinds} kind={kind} onPick={(k) => { setPick(k); onTone?.(k); }} /> : null}
      left={
        <>
          <style>{ENH_CSS}</style>
          {popped && <span key={`sc-${tick}`} aria-hidden className="enh-anim fixed inset-0 z-[130] pointer-events-none bg-white opacity-0" style={{ animation: "enhScreen .38s ease-out both" }}></span>}
          {/* 📌 지금 단계(2026-10-11 「무대」) — PC 는 위에 아이콘 무대(넓게) · 아래 눈썹 · 큰 +N, 폰은 왼쪽 큰 +N | 오른쪽 무대.
                 무대 = 아이콘 크게 가운데 + 발밑 도트 그림자. 강화하면 무대가 그쪽 색으로 번쩍 → 도트 충격파 둘 · 반짝이가 끊어지는 움직임(steps)으로 터지고 아이콘이 들썩.
                 큰 숫자는 옛 단계가 위로 빠지고 새 단계가 아래에서 올라온다(마지막 단계는 금빛 MAX). 탭 구조 · 다른 칸은 그대로(운영자 "탭으로 나눴으면 나눈 대로") */}
          <div key={popped ? `sh-${tick}` : "still"} className="enh-anim flex sm:flex-col items-end sm:items-stretch justify-between gap-4 sm:gap-0" style={popped ? { animation: "enhShake .38s steps(10) both" } : undefined}>
            <div className="min-w-0 order-1 sm:order-2 sm:mt-5">
              <p className="text-[10px] font-black tracking-[0.35em] leading-none" style={{ color: cc }}>{kt.en}</p>
              <div className="relative mt-3 h-[62px] overflow-hidden">
                {popped && (
                  <p aria-hidden className="enh-anim absolute left-0 bottom-0 text-[72px] font-black leading-[0.86] tabular-nums tracking-[-0.04em] whitespace-nowrap text-white" style={{ animation: "enhOut .26s cubic-bezier(0.5,0,0.75,0) both" }}>
                    {lvLabel(pop.from)}
                  </p>
                )}
                <p
                  key={`n-${tick}`}
                  className="enh-anim text-[72px] font-black leading-[0.86] tabular-nums tracking-[-0.04em] whitespace-nowrap origin-bottom-left"
                  style={{ color: atMax ? ENH_GOLD : "#ffffff", ...(popped ? { animation: "enhIn .55s .2s cubic-bezier(0.16,1,0.3,1) both" } : {}) }}
                >
                  {lvLabel(v.level)}
                </p>
              </div>
            </div>
            {/* 📌 무대 — 아이콘 칸은 두 그림 중 큰 쪽(가로 24 · 세로 25칸) 크기로 고정(탭을 바꿔도 아래가 안 밀린다) */}
            <div
              className="enh-ic enh-anim relative shrink-0 order-2 sm:order-1 w-[104px] h-[100px] sm:w-full sm:h-[150px] flex items-center justify-center bg-white/[0.03]"
              style={charging ? { "--kc": kt.c, animation: "enhEdge .36s steps(2) infinite" } : undefined}
            >
              {/* ① 모으기 — 빨려 드는 불티(되풀이) */}
              {charging && ENH_GATHER.map((g, i) => {
                const u = (n) => `calc(var(--px) * ${n}px)`;
                return (
                  <span
                    key={`g${i}`}
                    aria-hidden
                    className="enh-anim absolute left-1/2 top-1/2 pointer-events-none opacity-0"
                    style={{ width: u(g.n), height: u(g.n), marginLeft: u(-g.n / 2), marginTop: u(-g.n / 2), background: i % 3 === 0 ? "#ffffff" : kt.c, "--dx": g.dx, "--dy": g.dy, animation: `enhGather .56s ${g.d}ms steps(6) infinite` }}
                  ></span>
                );
              })}
              {popped && (
                <>
                  {/* ② 터짐 — 무대 번쩍 · 빛줄기(화면 번쩍 · 흔들림은 위 판에서) */}
                  <span key={`f-${tick}`} aria-hidden className="enh-anim absolute inset-0 pointer-events-none opacity-0" style={{ background: hexA(cc, 0.22), animation: "enhFlash .8s ease-out both" }}></span>
                  {ENH_RAYS.map((r, i) => {
                    const u = (n) => `calc(var(--px) * ${n}px)`;
                    return (
                      <span
                        key={`ray${i}-${tick}`}
                        aria-hidden
                        className="enh-anim absolute pointer-events-none opacity-0"
                        style={{ left: `calc(50% - ${u(1)})`, top: `calc(50% - ${u(r.len + 4)})`, width: u(2), height: u(r.len), transformOrigin: `50% calc(100% + ${u(4)})`, background: i % 2 ? "#ffffff" : cc, "--deg": `${r.deg}deg`, animation: `enhRay .5s ${i % 2 ? 40 : 0}ms steps(5) both` }}
                      ></span>
                    );
                  })}
                  {ENH_BURST.map((p, i) => {
                    const col = p.c === "kind" ? cc : p.c;
                    const u = (n) => `calc(var(--px) * ${n}px)`;
                    return (
                      <span
                        key={`p${i}-${tick}`}
                        aria-hidden
                        className="enh-anim absolute left-1/2 top-1/2 pointer-events-none opacity-0"
                        style={{
                          width: u(p.n),
                          height: u(p.n),
                          marginLeft: u(-p.n / 2),
                          marginTop: u(-p.n / 2),
                          background: col,
                          ...(p.tw ? { boxShadow: `${u(1)} 0 0 ${col}, ${u(-1)} 0 0 ${col}, 0 ${u(1)} 0 ${col}, 0 ${u(-1)} 0 ${col}` } : {}),
                          "--dx": p.dx,
                          "--dy": p.dy,
                          animation: `enhSpark .7s ${p.d / 1000}s steps(8) both`,
                        }}
                      ></span>
                    );
                  })}
                  {/* ③ 여운 — 위로 떠오르는 반짝이 */}
                  {ENH_DRIFT.map((d, i) => {
                    const u = (n) => `calc(var(--px) * ${n}px)`;
                    const col = i % 2 ? "#ffffff" : cc;
                    return (
                      <span
                        key={`dr${i}-${tick}`}
                        aria-hidden
                        className="enh-anim absolute pointer-events-none opacity-0"
                        style={{ left: `calc(50% + ${u(d.x)})`, top: `calc(50% + ${u(d.y)})`, width: u(1), height: u(1), background: col, ...(d.tw ? { boxShadow: `${u(1)} 0 0 ${col}, ${u(-1)} 0 0 ${col}, 0 ${u(1)} 0 ${col}, 0 ${u(-1)} 0 ${col}` } : {}), animation: `enhRise 1s ${0.35 + d.d / 1000}s steps(10) both` }}
                      ></span>
                    );
                  })}
                </>
              )}
              <span className="relative flex flex-col items-center justify-end" style={{ width: `calc(${ENH_ICON_BOX[0]}px * var(--px))`, height: `calc(${ENH_ICON_BOX[1] + 3}px * var(--px))` }}>
                <EnhPixelIcon key={`i-${tick}`} k={kind} fluid className="enh-anim relative" style={popped ? { animation: "enhPop .5s cubic-bezier(0.2,0.8,0.2,1) both" } : charging ? { animation: "enhTremble .1s steps(2) infinite, enhCharge .48s ease-in forwards" } : undefined} />
                {/* 발밑 도트 그림자 — 납작한 타원 두 줄(번짐 없이 칸으로) */}
                <span aria-hidden className="block bg-black/45" style={{ marginTop: "calc(var(--px) * 1px)", width: "calc(var(--px) * 14px)", height: "calc(var(--px) * 1px)" }}></span>
                <span aria-hidden className="block bg-black/30" style={{ width: "calc(var(--px) * 10px)", height: "calc(var(--px) * 1px)" }}></span>
              </span>
            </div>
          </div>

          {/* 단계 칸 — 강화한 칸은 그쪽 색(최대 단계는 금빛). 방금 오른 칸은 왼쪽부터 흰빛으로 차오른 뒤 그쪽 색 */}
          <div className="mt-5 flex gap-[3px]">
            {Array.from({ length: v.max }, (_, i) => {
              const n = i + 1;
              const fresh = popped && !atMax && n === v.level;
              return (
                <span key={n} className="relative flex-1 h-3 overflow-hidden bg-white/10">
                  {n <= v.level && (
                    <span
                      className="enh-anim absolute inset-0 origin-left"
                      style={{
                        background: atMax ? ENH_GOLD : kt.c,
                        "--kc": kt.c,
                        ...(fresh ? { animation: "enhSegIn .42s cubic-bezier(0.16,1,0.3,1) both" } : atMax && popped ? { animation: `enhGold .3s ${i * 45}ms ease-out both` } : {}),
                      }}
                    ></span>
                  )}
                </span>
              );
            })}
          </div>
          <div className="mt-2 flex justify-between text-[11px] font-bold text-white/40 tabular-nums"><span>+0</span><span>+{v.max}</span></div>

          <div className="mt-5 sm:mt-auto pt-4 border-t border-white/10">
            <p className="text-[11px] font-bold text-white/45">{perLabel}</p>
            <p className="mt-1.5 text-[20px] font-black text-white tabular-nums leading-none">{gainAt(0)} <span className="text-[11px] text-white/40">XP</span></p>
          </div>
        </>
      }
    >
      {/* 다음 단계 — +N · 1회 획득이 얼마로 오르는지 · 강화 버튼(그쪽 색 단색) · 빙옥 버튼(테두리). 최대 단계도 같은 높이 */}
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-white/45">{atMax ? "최대 단계" : "다음 단계"}</p>
          <p key={`nx-${tick}`} className="enh-nx enh-anim mt-2 text-[34px] font-black tabular-nums leading-none tracking-[-0.02em]" style={{ color: atMax ? ENH_GOLD : kt.c, "--kc": atMax ? ENH_GOLD : kt.c, ...(popped ? { animation: "enhVal .9s .3s ease-out both" } : {}) }}>{atMax ? "MAX" : `+${v.level + 1}`}</p>
        </div>
        <div className="min-w-0 text-right">
          <p className="text-[11px] font-bold text-white/45">{perLabel}</p>
          <p className="mt-2 font-black tabular-nums leading-none truncate">
            {atMax ? (
              <span className="text-[18px] text-white">{gainAt(0)} <span className="text-[11px] text-white/40">XP</span></span>
            ) : (
              <>
                <span className="text-[13px] text-white/45">{gainAt(0)}</span>
                <span className="text-white/40 mx-1.5">→</span>
                <span className="text-[18px]" style={{ color: kt.c }}>{gainAt(stepXp)}</span>
                <span className="text-[11px] text-white/40 ml-1">XP</span>
              </>
            )}
          </p>
        </div>
      </div>
      <div className="enh-btns mt-5 flex gap-2">
        {atMax ? (
          <div className="flex-1 h-12 rounded-full flex items-center justify-center text-[13px] font-black" style={{ color: ENH_GOLD, boxShadow: "inset 0 0 0 1px rgba(255,210,122,0.5)" }}>
            최대 단계
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => doEnhance(kind, "xp", cost)}
              disabled={!canXp}
              aria-label={`${kt.label} 강화 · ${fmt(cost)} XP`}
              className="flex-1 min-w-0 h-12 px-3 rounded-full inline-flex items-center justify-center text-[#131313] text-[14px] font-black tabular-nums transition-[transform,filter] enabled:hover:brightness-105 enabled:active:scale-[0.97] enabled:active:brightness-90 outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-35 disabled:cursor-default"
              style={{ background: kt.c }}
            >
              <span className="truncate">강화 · {fmt(cost)} XP</span>
            </button>
            <button
              type="button"
              onClick={() => doEnhance(kind, "point", cost)}
              disabled={!canPoint}
              aria-label={`${kt.label} 강화 · ${fmt(pointCost)} 빙옥`}
              className="shrink-0 min-w-[104px] h-12 px-4 rounded-full text-white text-[13px] font-black tabular-nums transition-colors enabled:hover:bg-white/[0.06] outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-35 disabled:cursor-default"
              style={{ boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.35)" }}
            >
              {fmt(pointCost)} 빙옥
            </button>
          </>
        )}
      </div>

      {/* 단계표 — 단계마다 1회 획득 · 비용. 지난 단계는 옅게 「완료」, 다음 단계는 그쪽 색 줄 · 바닥, 남은 단계는 그대로 */}
      <div className="enh-thd mt-7 grid items-center gap-x-3 px-3 pb-2 text-[11px] font-bold text-white/40" style={COLS}>
        <span>단계</span>
        <span className="truncate">{perLabel} XP</span>
        <span className="text-right">비용</span>
      </div>
      <div ref={rowsRef} className="border-t border-white/10">
        {steps.map((r) => {
          const done = r.n <= v.level;
          const next = r.n === v.level + 1;
          return (
            <div
              key={popped && r.n === v.level ? `row-${r.n}-${tick}` : r.n}
              className="enh-anim relative grid items-center gap-x-3 h-10 px-3 border-b border-white/[0.06] tabular-nums"
              style={{ ...(next ? { ...COLS, background: hexA(kt.c, 0.1), boxShadow: `inset 3px 0 0 ${kt.c}` } : popped && r.n === v.level ? { ...COLS, "--kf": hexA(cc, 0.28), animation: "enhRow 1s .25s ease-out both" } : COLS), ...(rowH ? { height: rowH } : {}) }}
            >
              <span className={`text-[13px] font-black ${done ? "text-white/35" : next ? "text-white" : "text-white/70"}`}>+{r.n}</span>
              <span className={`text-[12px] font-bold truncate ${done ? "text-white/30" : next ? "text-white" : "text-white/60"}`}>{r.g}</span>
              <span className={`text-[12px] font-black text-right ${done ? "text-white/30" : next ? "" : "text-white/55"}`} style={next ? { color: kt.c } : undefined}>{done ? "완료" : fmt(r.c)}</span>
            </div>
          );
        })}
      </div>
    </PopShell>
  );
};

// 📌 세부 효과 창 — 카드의 "1회 획득" 줄로 연다. 틀은 PopShell(잉크).
//    위: 채팅 · 음성 · 출석 1회 획득과 그 내역(기본 · 강화 · 등급 · 역할 · 부스트 · 아이템) — 한 줄 세 칸(2026-10-24). 출석은 연속 출석 보너스 규칙까지.
//    아래: 카드 숫자에 안 잡히는 것 — 보유 아이템의 효과 문장(서버 my-items 의 effectLines: "매일 음성 120분 +1,000 XP" 같은 발동형,
//    역할 버프, 등급 보상)과 상시 효과(me.perks). 빈 묶음은 그리지 않는다.
const fxFmt = (n) => (Number(n) || 0).toLocaleString();
// 📌 꾸미기 문장(카드 스킨 · 프로필 배지 · 아바타 테두리)은 뺀다 — XP 효과가 아니고 아이템 이름과 같은 말이 한 번 더 붙는다("카드 스킨 · 골드" 아래 "카드 스킨 · 골드").
//    서버가 만든 문장(lib/itemEffects describeEffect)과 같은 식으로 만들어 비교한다.
//    📌 2026-10-18 지금 my-items effectLines 는 꾸미기 문장을 싣지 않고, 관리자가 직접 쓴 문구(effectCustom)면 그 줄 그대로다 — 직접 쓴 줄은 거르지 않는다(옛 응답만 이 표로 거른다)
const FX_COSMETIC_LINES = new Set([
  describeEffect({ on: "profileBadge" }),
  describeEffect({ on: "cardSkin" }),
  ...SKINS.map((s) => describeEffect({ on: "cardSkin", skin: s.v })),
  describeEffect({ on: "cardScene" }),
  ...SCENES.map((s) => describeEffect({ on: "cardScene", scene: s.v })),
  describeEffect({ on: "avatarFrame" }),
  ...FRAMES.map((f) => describeEffect({ on: "avatarFrame", frame: f.v })),
  describeEffect({ on: "avatarFrame", frame: "all" }), // 관리자 전체(9종) 테두리
]);
const fxLinesOf = (it) => (Array.isArray(it.effectLines) ? it.effectLines.filter((l) => l && (it.effectCustom || !FX_COSMETIC_LINES.has(l))) : []);
// 📌 아이템 몫(「아이템」 줄)은 노란 숫자 — 기본 · 강화 · 등급과 갈라 본다(2026-10-24 세부 효과 시안 합격)
const FxRow = ({ l, v, dim }) => {
  const item = /아이템/.test(String(l || ""));
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={`min-w-0 truncate text-[11px] font-bold ${dim ? "text-white/35" : "text-white/45"}`}>{l}</span>
      <span className={`shrink-0 text-[12px] font-black tabular-nums ${item ? "text-[#f2c35a]" : dim ? "text-white/55" : "text-white/80"}`}>{v}</span>
    </div>
  );
};
// 📌 획득 효과 — 1회 획득(채팅 · 음성 · 출석) · 적용 중인 아이템 · 상시 효과. 먹 판 위에 그린다.
//    2026-11-02 A안 — 예전 「효과」 창(카드 [효과] 알약)을 없애고 XP 테이블 계산기 아래 칸으로(top = 위 여백)
const GainFxBody = ({ gain, voiceMin = 5, items, loading, perks, policy, top = "pt-[22px]" }) => {
  const blocks = [
    { k: "chat", icon: "chat", l: "채팅 1회", v: `+${fxFmt(gain.chatLo)}~${fxFmt(gain.chatHi)}`, parts: gain.chatParts },
    { k: "voice", icon: "mic", l: `음성 ${voiceMin}분`, v: `+${fxFmt(gain.voice)}`, parts: gain.voiceParts },
    { k: "attend", icon: "calendar", l: "출석", v: `+${fxFmt(gain.attend)}`, parts: gain.attendParts, extra: gain.streakParts },
  ];
  // 아이템 효과 — 효과 문장이 있는 것만. 같은 아이템을 두 번 샀으면(효과는 한 번) 이름 · 문장이 같은 칸을 하나로
  const seen = new Set();
  const fxItems = [];
  for (const it of items || []) {
    const lines = fxLinesOf(it);
    const key = `${it.name}|${lines.join("|")}`;
    if (!lines.length || seen.has(key)) continue;
    seen.add(key);
    fxItems.push({ it, lines });
  }
  // 📌 상시 효과 — 0 인 것은 뺀다. 봇이 실제로 거는 상한까지 줄여 적는다(bot/src/itemEffects.js perksOf):
  //    쿨타임 단축은 쿨타임의 절반, 음소거 완화는 감소율까지 · 감소 모드가 아니면 효과가 없어 뺀다. 문구는 아이템 효과와 같은 조각(effectParts)
  const perkRows = PERK_KEYS.map((k) => {
    let v = Math.max(0, Number(perks?.[k]) || 0);
    if (k === "cooldownCut") v = Math.min(v, Math.floor(Math.max(0, policy.chatCooldownSec) / 2));
    if (k === "muteRelief") v = policy.muteMode === "reduce" ? Math.min(v, policy.muteReducePct) : 0;
    if (!v) return null;
    const p = effectParts({ on: k, mode: k === "cooldownCut" ? "add" : "percent", amount: v, seconds: v });
    return p && { k, l: p.label, v: `${p.amount}${p.unit}` };
  }).filter(Boolean);
  const empty = !fxItems.length && !perkRows.length;

  return (
        <div className={`px-5 sm:px-[26px] ${top} pb-[26px]`}>
          {/* 📌 2026-10-24 1회 획득 — 채팅 · 음성 · 출석을 한 줄 세 칸으로(왼쪽 좁은 칸에 몰려 창 절반이 비던 것). 상자 없이 칸 사이 세로줄만
                 (운영자 "윗 부분 애들은 굳이 박스일 필요는 없을 듯"). 폰은 위아래로 쌓고 가로줄로 가른다 */}
          <div className="grid grid-cols-1 sm:grid-cols-3">
            {blocks.map((b, i) => (
              <div key={b.k} className={`min-w-0 ${i ? "mt-5 pt-5 border-t border-white/[0.08] sm:mt-0 sm:pt-0 sm:border-t-0 sm:border-l sm:pl-6" : ""} ${i < blocks.length - 1 ? "sm:pr-6" : ""}`}>
                <div className="flex items-baseline justify-between gap-3 sm:block">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold text-white/45">
                    <svg aria-hidden viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9">
                      <path d={ICON_PATHS[b.icon]} strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {b.l}
                  </p>
                  <p className="sm:mt-2 text-[20px] sm:text-[22px] font-black text-white tabular-nums tracking-tight leading-none whitespace-nowrap">
                    {b.v}<span className="text-[11px] text-white/40 ml-1">XP</span>
                  </p>
                </div>
                <div className="mt-3 pt-3 border-t border-dashed border-white/10 space-y-1.5">
                  {b.parts.map((p) => <FxRow key={p.l} l={p.l} v={p.v} />)}
                </div>
                {b.extra?.length > 0 && (
                  <div className="mt-2.5 pt-2.5 border-t border-dashed border-white/10 space-y-1.5">
                    {b.extra.map((p) => <FxRow key={p.l} l={p.l} v={p.v} dim />)}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* 적용 중인 아이템 — 효과 문장이 있는 것만, PC 두 칸씩 */}
          {fxItems.length > 0 && (
            <section className="mt-7">
              <p className="text-[11px] font-bold text-white/45 mb-3">적용 중인 아이템</p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-x-3">
                {fxItems.map(({ it, lines }) => {
                  const accent = invAccentOf(it);
                  const tier = invTierOf(it);
                  return (
                    <li key={it.uid} className="flex items-center gap-3 px-3 py-2.5 rounded-[14px] bg-white/[0.03] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
                      <span
                        aria-hidden
                        className="shrink-0 w-10 h-10 rounded-[11px] flex items-center justify-center"
                        style={{ background: `${accent}22`, boxShadow: `inset 0 0 0 1px ${accent}55` }}
                      >
                        {tier
                          ? <TierEmblem tier={tier} size={22} />
                          : <ItemIcon icon={it.icon} imageUrl={it.imageUrl} type={invIconType(it)} size={32} color={accent} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-black text-white leading-snug break-keep break-words">{it.name}</p>
                        <p className="mt-0.5 text-[11.5px] font-bold text-white/65 leading-relaxed break-keep break-words">{lines.join(" · ")}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {/* 상시 효과 — 작은 알약 */}
          {perkRows.length > 0 && (
            <section className="mt-7">
              <p className="text-[11px] font-bold text-white/45 mb-3">상시 효과</p>
              <div className="flex flex-wrap gap-1.5">
                {perkRows.map((p) => (
                  <span key={p.k} className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-white/[0.06] text-[11.5px] font-bold leading-7 text-white/70">
                    {p.l}<b className="font-black text-white tabular-nums">{p.v}</b>
                  </span>
                ))}
              </div>
            </section>
          )}
          {empty && <p className="mt-7 text-[12px] font-bold text-white/35">{loading ? "불러오는 중…" : "보유 효과 없음"}</p>}
        </div>
  );
};

// 📌 확인 창 — 브라우저 기본 confirm 대신. 팝업 틀과 같은 잉크 카드에 창마다의 색(시즌 패스 보라 · 강화 불씨 · 기본 빨강)
//    금액을 크게, 그 아래 바뀌는 값(잔액 · 레벨)을 줄로 보여 준다. Esc · 바깥 누르기는 취소, 확인 버튼에 처음 초점
const CONFIRM_TONE = {
  ink: { bg: "#131313", glow: "rgba(233,30,63,0.24)", btn: "#e91e3f" },
  pass: { bg: "linear-gradient(160deg, #2a1a4d 0%, #1a1233 55%, #120d22 100%)", glow: "rgba(155,107,255,0.42)", btn: "linear-gradient(135deg, #9b6bff 0%, #e05bb5 100%)" },
  enh: { bg: "linear-gradient(160deg, #3a1411 0%, #1f0d0c 55%, #140a0a 100%)", glow: "rgba(255,84,54,0.38)", btn: "linear-gradient(135deg, #ff4d3a 0%, #ff9a3c 100%)" },
};
const ConfirmDialog = ({ state: stateNow, onDone }) => {
  useEffect(() => {
    if (!stateNow) return;
    // 캡처 단계에서 먼저 받아 막는다 — 뒤 창(패스 · 강화 PopShell)의 Esc 까지 같이 닫히지 않게
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      onDone(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [stateNow, onDone]);
  // 📌 2026-11-14 닫힐 때 내려가며 흐려진 뒤 빠진다(닫는 동안은 마지막 내용 그대로) · Tab 은 창 안에서만 돈다(닫히면 연 단추로 포커스)
  const { shown, leaving } = usePresence(!!stateNow);
  const state = useHeld(stateNow);
  const boxRef = useRef(null);
  const okRef = useRef(null);
  useFocusTrap(boxRef, !!stateNow);
  // 확인 단추에 처음 초점 — 가두기(위)가 연 단추를 먼저 기억한 뒤에
  useEffect(() => { if (stateNow) okRef.current?.focus({ preventScroll: true }); }, [stateNow]);

  if (!shown || !state) return null;
  const t = CONFIRM_TONE[state.tone] || CONFIRM_TONE.ink;
  return (
    <div
      className={`fixed inset-0 z-[140] flex items-center justify-center p-5 ${leaving ? "ux-out-bg" : ""}`}
      style={{ background: "rgba(10,10,10,0.5)", backdropFilter: "blur(4px)", WebkitBackdropFilter: "blur(4px)" }}
      onClick={() => !leaving && onDone(false)}
    >
      <div
        ref={boxRef}
        role="alertdialog"
        aria-modal="true"
        aria-label={state.title}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[380px] overflow-hidden rounded-3xl shadow-[0_40px_90px_-30px_rgba(0,0,0,0.75)]"
        style={{ background: t.bg, animation: leaving ? OUT_ANIM : "tierIn .28s cubic-bezier(0.16,1,0.3,1)" }}
      >
        <div aria-hidden className="absolute -top-24 -right-16 w-64 h-64 blur-[90px] rounded-full pointer-events-none" style={{ background: t.glow }}></div>
        <div className="relative z-10 p-6 sm:p-7">
          <span aria-hidden className="w-11 h-11 rounded-full bg-white/[0.08] ring-1 ring-white/15 flex items-center justify-center text-white/80">
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d={ICON_PATHS[state.icon] || ICON_PATHS.check} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <h4 className="mt-4 text-[18px] font-black text-white tracking-tight break-keep">{state.title}</h4>
          {state.amount != null && (
            <p className="mt-3 flex items-baseline gap-1.5">
              <span className="text-[30px] font-black text-white tabular-nums tracking-tight leading-none">{state.amount}</span>
              <span className="text-[13px] font-black text-white/45">{state.unit}</span>
            </p>
          )}
          {state.rows?.length > 0 && (
            <div className="mt-4 space-y-2">
              {state.rows.map((r) => (
                <div key={r.l} className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-bold text-white/45">{r.l}</span>
                  <span className={`text-[12px] font-black tabular-nums ${r.warn ? "text-[#ffb38a]" : "text-white/85"}`}>{r.v}</span>
                </div>
              ))}
            </div>
          )}
          {state.body && <p className="mt-4 text-[11px] font-bold text-white/45 leading-relaxed break-keep">{state.body}</p>}
          <div className="mt-6 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onDone(false)}
              disabled={leaving}
              className="h-11 rounded-full bg-white/[0.07] border border-white/15 hover:bg-white/[0.12] text-white/80 text-[13px] font-black transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/50"
            >
              취소
            </button>
            <button
              ref={okRef}
              type="button"
              disabled={leaving}
              onClick={() => onDone(true)}
              className="h-11 rounded-full text-white text-[13px] font-black transition-transform hover:-translate-y-px outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              style={{ background: t.btn }}
            >
              {state.ok || "확인"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// 📌 시즌 패스 창 — 카드의 "시즌 패스" 로 연다. 바탕은 보라 · 별빛(POP_THEME.pass) — 화려한 게 이 창의 정체성(2026-10-11 운영자 "시즌 패스는 화려한 게 특징").
//    2026-10-11 운영자 확정 개선(시안 .claude/mockups/시즌패스-개선시안.png):
//      머리 = 시즌 배너 그림(PASS_BANNER, 위에 해금 · 닫기 · D-day). 배너가 없는 시즌은 예전 머리(눈썹 · 큰 제목)
//      → 진행도 하나로(티어 링 | "T8까지 6,500 XP" · 막대 하나) + 대표 보상 칸(앞으로 받을 가장 좋은 보상 하나 — passFeatureOf)
//      → 「다음 보상 · T8」 칸은 뺌(아래 트랙 T8 칸과 같은 내용이라 트랙만 밀어냈다 — 이제 폰 첫 화면에도 트랙이 보인다)
//      → 탭은 밑줄 탭(알약 말고) + 오른쪽 큰 「모두 받기」(받을 개수, 받을 게 없어도 자리는 지키고 흐리게) → 가로 트랙(스크롤바는 숨김 — 휠 · 끌기로 넘긴다)
//    아래: 가로 트랙 — 게임 배틀패스처럼 티어가 왼쪽 → 오른쪽(2026-10-01 "이 부분을 가로로 바꾸던지").
//      칸 하나 = 티어 하나: T 번호 · 필요 XP → 진행선 · 점 → 무료 줄 → 프리미엄 줄. 열면 다음 티어 칸이 가운데 오게 가로로 맞춘다
//    틀은 PopShell 과 같은 문법이지만 왼쪽 | 오른쪽 두 판이 아니라 위 → 아래라 여기서 직접 짠다(PopShell 은 인벤토리 · 강화가 같이 쓴다)
//    수령 · 해금 판정은 서버가 다시 한다 — 여기서는 서버가 준 상태만 그린다.
const PASS_KIND_ICON = { xp: "bolt", point: "sparkles", role: "shieldCheck", item: "gift" };
const CROWN = "M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z";
// 📌 시즌 패스 창 머리 그림 — 시즌 번호 → 배너 PC 판(2400×600). 표는 lib/seasonBanners.js 한 곳(시즌 화면 간판 · 관리 세션 「배너」와 같이). 없는 시즌은 예전 머리로
const PASS_BANNER = Object.fromEntries(Object.entries(SEASON_BANNERS).map(([n, b]) => [n, b.pc]));
// 📌 대표 보상 — 앞으로 받을(아직 못 넘은 티어) 보상 중 가장 좋은 것 하나: 꾸미기 → 아이템 → 역할 순, 같은 급이면 가까운 티어(같은 티어면 프리미엄 먼저).
//    남은 게 XP · 빙옥뿐이면 null(칸을 숨긴다). 2026-10-11 운영자 — 최종 티어를 고정으로 띄우면 별것 없는 시즌엔 초라하다 · 여러 개면 하나만
const passFeatureRank = (r) => (passCosmeticOf(r) ? 0 : r.kind === "item" ? 1 : r.kind === "role" ? 2 : -1);
const passFeatureOf = (tiers, fromIdx) => {
  let best = null;
  for (let i = Math.max(0, fromIdx); i < tiers.length; i++) {
    const t = tiers[i];
    const list = [...(t.paid?.rewards || []).map((r) => ({ r, premium: true })), ...(t.free?.rewards || []).map((r) => ({ r, premium: false }))];
    for (const u of list) {
      const k = passFeatureRank(u.r);
      if (k < 0 || u.r.claimed) continue; // 이미 받은 보상은 빼고(진행도가 내려가 못 넘은 티어가 된 경우)
      if (!best || k < best.k) best = { ...u, k, level: t.level };
    }
  }
  return best;
};
// 티어 링 — size 는 바깥 크기(폰 · PC 를 클래스로 따로 줄 수 있게)
const GlowRing = ({ id, from, to, pct = 0, pop = false, size = "w-[136px] h-[136px]", children }) => {
  const R = 54;
  const C = 2 * Math.PI * R;
  return (
    <div className={`relative shrink-0 ${size} ${pop ? "enh-anim" : ""}`} style={pop ? { animation: "ringPop .7s cubic-bezier(0.16,1,0.3,1)" } : undefined}>
      <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={from} />
            <stop offset="100%" stopColor={to} />
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r={R} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="6" />
        {pct > 0 && (
          <circle
            cx="60" cy="60" r={R} fill="none" stroke={`url(#${id})`} strokeWidth="6" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(100, pct) / 100)}
            style={{ transition: "stroke-dashoffset 0.9s cubic-bezier(0.16,1,0.3,1)" }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
};
const PASS_CHECK = <svg aria-label="수령 완료" viewBox="0 0 24 24" className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7" /></svg>;
const PASS_LOCK = <svg aria-label="잠김" viewBox="0 0 24 24" className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2"><rect x="5" y="11" width="14" height="9" rx="1.5" /><path d="M8 11V7a4 4 0 018 0v4" /></svg>;
const PASS_CROWN_SM = <svg aria-label="프리미엄" viewBox="0 0 24 24" className="w-2.5 h-2.5 shrink-0" fill="currentColor"><path d={CROWN} /></svg>;
// 📌 미리보기 표시 — 꾸미기 보상(카드 스킨 · 프로필 배지) 칸 모서리. 누르면 이름 말풍선 대신 적용 미리보기(PassPreview)
const PASS_EYE = <svg aria-hidden viewBox="0 0 24 24" className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={ICON_PATHS.eye} /></svg>;
const PASS_GRAD = "linear-gradient(135deg, #9b6bff 0%, #e05bb5 100%)";
const passChipBg = (premium) => premium
  ? { background: "linear-gradient(135deg, rgba(182,156,255,0.22), rgba(255,122,198,0.14))", boxShadow: "inset 0 0 0 1px rgba(214,180,255,0.35)" }
  : { background: "rgba(255,255,255,0.06)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.1)" };

// 📌 보상 타일 몸 — 봇 /시즌패스 카드 "다음 보상" 타일과 같은 문법: XP · 빙옥은 큰 숫자 + 단위, 역할 · 아이템은 아이콘 + 이름.
//    big = 큰 타일, 아니면 트랙 칸. 트랙 칸은 2026-10-11 시안대로 키움(칸 높이 44 → 60 · 아이템 아이콘 32 = 도트 2배 · XP · 빙옥 숫자 18px)
//    이름은 두 줄까지(긴 이름 · " · 7일" 꼬리가 한 줄 말줄임에 잘려 안 보이던 것) — 타일 높이는 그대로라 칸이 안 밀린다.
//    트랙 칸은 오른쪽 위 모서리 표시(왕관 · 자물쇠 · ✓)와 첫 줄이 겹치지 않게 오른쪽을 비운다
const PASS_WRAP = { overflowWrap: "anywhere" };
// 📌 보상 분류 · 짧은 이름 · 기간(passKindOf · passShortName · passDays · PassClock)은 PassPreview.tsx 에 — 미리보기 머리도 같은 표기
// 분류 줄 — 분류(작게, 흐리게) + 기간제면 금빛 시계 · 기간. 트랙 칸은 폭이 좁아 기간을 그림 위 작은 딱지로 옮긴다(days={false})
const PassKindLine = ({ r, className = "", days = true, kindClass = "text-white/45" }) => {
  const d = days ? passDays(r) : 0;
  return (
    <span className={`flex items-center gap-1.5 min-w-0 font-black leading-none ${className}`}>
      <span className={`truncate ${kindClass}`}>{passKindOf(r)}</span>
      {d > 0 && <span className="shrink-0 inline-flex items-center gap-0.5 text-[#ffd27a] tabular-nums"><PassClock />{d.toLocaleString()}일</span>}
    </span>
  );
};
// 📌 보상 칸 틀(2026-10-11 운영자 확정 「C 틀 + 재화 도트」 — 시안 .claude/mockups/시즌패스-보상칸-추천(C+도트).png):
//    테 1.5px — 무료 은색 · 프리미엄 금보라, 안은 짙은 판. 왼쪽 그림 칸(빛 받침) | 오른쪽 글자. 칸 높이는 그대로(PT.tile)
const PASS_EDGE = { free: "linear-gradient(135deg, rgba(255,255,255,0.55), rgba(255,255,255,0.12))", paid: "linear-gradient(135deg, #ffd9a0, #c49bff 50%, #ff7ac6)" };
const PASS_FILL = { free: "#1b1630", paid: "#251843" };
// 그림 칸 빛 받침 — XP 금빛 · 빙옥 하늘 · 그 밖은 무료 푸른빛 / 프리미엄 분홍빛
const passGlowOf = (r, premium) => (r.kind === "xp" ? "rgba(255,210,90,0.28)" : r.kind === "point" ? "rgba(122,212,245,0.3)" : r.kind === "fuel" || r.kind === "tank" ? "rgba(127,233,255,0.3)" : premium ? "rgba(255,170,230,0.3)" : "rgba(190,210,255,0.2)");
// 재화 칸(숫자 + 단위) — XP · 빙옥 · 항해 연료 · 연료 탱크(11/15 — 「+2칸」)
const PASS_MONEY = {
  xp: { unit: "XP", c: "#ffe27a" },
  point: { unit: "빙옥", c: "#8fd9f6" },
  fuel: { unit: "연료", c: "#7fe9ff" },
  tank: { unit: "연료 탱크", c: "#7fe9ff", fmt: (n) => `+${n}칸` },
};
// 도트 그림(rows · pal) — 같은 색 가로 줄을 rect 하나로(crispEdges · 정수 배율)
const PassPixel = ({ art, size }) => {
  const W = art.rows[0].length, H = art.rows.length;
  const rects = [];
  art.rows.forEach((row, y) => {
    for (let x = 0; x < W;) {
      const ch = row[x];
      if (!art.pal[ch]) { x++; continue; }
      let e = x;
      while (e + 1 < W && row[e + 1] === ch) e++;
      rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={e - x + 1} height="1" fill={art.pal[ch]} />);
      x = e + 1;
    }
  });
  return <svg aria-hidden viewBox={`0 0 ${W} ${H}`} width={size} height={size} shapeRendering="crispEdges" className="shrink-0">{rects}</svg>;
};
// 그림 칸 속 — XP 번개 도트(lib/itemArt "xp-bolt") · 빙옥 구슬 도트(lib/currencyIcons) · 아이템은 등록 아이콘(기간제면 아래 금빛 시계 딱지) · 역할은 방패
const PassTileArt = ({ r }) => {
  if (r.kind === "xp") return <ItemIcon icon="art:xp-bolt" size={32} />;
  if (r.kind === "point") return <PassPixel art={CURRENCY_PIXEL.point} size={32} />;
  if (r.kind === "fuel") return <PassPixel art={CURRENCY_PIXEL.fuel} size={32} />;
  if (r.kind === "tank") return <PassPixel art={CURRENCY_PIXEL.tank} size={32} />;
  if (r.kind === "item") {
    return (
      <>
        <ItemIcon icon={r.icon} imageUrl={r.imageUrl} type={r.itemType} size={32} color={r.color || (r.itemType ? itemTypeColor(r.itemType) : undefined)} />
        {passDays(r) > 0 && (
          <span className="absolute bottom-1 left-1/2 -translate-x-1/2 inline-flex items-center gap-0.5 h-3.5 px-1 rounded-[4px] text-[9px] font-black tabular-nums leading-none whitespace-nowrap text-[#ffd27a] bg-[#1a1233]" style={{ boxShadow: "inset 0 0 0 1px rgba(255,210,122,0.45)" }}>
            <PassClock />{passDays(r).toLocaleString()}일
          </span>
        )}
      </>
    );
  }
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="w-7 h-7 shrink-0 text-white" fill="none" stroke="currentColor" strokeWidth="1.7">
      <path d={ICON_PATHS[PASS_KIND_ICON[r.kind] || "gift"]} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};
// 글자 칸 — 재화는 단위(그 색) 위 · 수량 크게, 그 밖은 분류(작게) 위 · 짧은 이름(두 줄까지)
const PassTileText = ({ r, stack = false }) => {
  const money = PASS_MONEY[r.kind];
  if (money) {
    return (
      <span className="min-w-0 flex flex-col">
        <span className="text-[10px] font-black leading-none" style={{ color: money.c }}>{money.unit}</span>
        <span className="mt-1 truncate text-[16px] font-black text-white tabular-nums tracking-[-0.02em] leading-none">{money.fmt ? money.fmt(r.amount || 0) : (r.amount || 0).toLocaleString()}</span>
      </span>
    );
  }
  return (
    <span className="min-w-0 flex flex-col">
      {/* 폰 세로 목록(stack)은 분류 글자를 더 진하게 — 좁은 칸에서 45% 는 안 읽혔다 */}
      <PassKindLine r={r} days={false} className="text-[10px]" kindClass={stack ? "text-white/65" : undefined} />
      <span className="mt-1 line-clamp-2 break-keep text-[12px] font-black text-white leading-[1.2]" style={PASS_WRAP}>{passShortName(r)}</span>
    </span>
  );
};

// 📌 이름 말풍선 — 이름이 긴 보상(아이템 · 역할)은 칸 안에서 두 줄로 잘린다. 칸을 누르면 그 자리 위(위가 좁으면 아래)에 전체 이름을 띄운다.
//    칸 크기는 그대로라 트랙이 밀리지 않는다. 다른 곳 누르기 · 트랙 넘기기 · Esc 로 닫힌다(PassModal)
const passNamed = (r) => !PASS_MONEY[r.kind];
const PASS_PEEK_BTN = "cursor-pointer outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/70 transition-[filter] hover:brightness-125";
const PASS_PEEK_ON = { boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.55)" };
const PASS_PEEK_BG = "#2b1f52";
const PassPeek = ({ peek, boxW }) => {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  // 너비를 재고 나서 창 안으로 맞춰 놓는다(재기 전에는 숨김) — 꼬리는 누른 칸 가운데를 가리킨다
  useLayoutEffect(() => { setW(ref.current?.offsetWidth || 0); }, [peek]);
  const M = 12;
  const sx = peek.sx || 0;
  const left = w ? Math.max(sx + M, Math.min(sx + boxW - M - w, peek.cx - w / 2)) : 0;
  const tail = Math.max(14, Math.min(w - 14, peek.cx - left));
  return (
    <div
      ref={ref}
      role="tooltip"
      className="absolute z-40 w-max max-w-[240px] px-3 py-2 rounded-xl text-[13px] font-black text-white leading-[1.35] break-keep pointer-events-none"
      style={{
        left,
        top: peek.y,
        transform: peek.below ? undefined : "translateY(-100%)",
        visibility: w ? "visible" : "hidden",
        overflowWrap: "anywhere",
        background: PASS_PEEK_BG,
        boxShadow: "0 12px 30px -10px rgba(0,0,0,0.7), inset 0 0 0 1px rgba(214,180,255,0.3)",
      }}
    >
      {peek.r.short || peek.r.label}
      <span aria-hidden className="absolute w-2.5 h-2.5 rotate-45" style={{ left: tail - 5, [peek.below ? "top" : "bottom"]: -5, background: PASS_PEEK_BG }}></span>
    </div>
  );
};

// 📌 가로 트랙 치수(px) — 칸 폭은 고정(보상 수가 달라도 옆 칸이 밀리지 않게), 무료 · 프리미엄 줄 높이는 전 티어 중 가장 많은 칸 기준.
//    높이를 여기서 셈해 두면 탭(전체 / 받을 보상)을 바꿔도 트랙 높이가 그대로라 창이 출렁이지 않는다
//    col 140 = 타일 128 — "1,000,000 빙옥" 이 잘리지 않는 폭
//    bar = 트랙 아래 여백 — 스크롤바는 숨긴다(2026-10-11 운영자 "휠 바 안 보이게", 휠 · 끌기 · 트랙패드로 넘긴다)
const PT = { col: 140, gap: 8, head: 40, line: 24, tile: 60, tileGap: 6, slot: 28, rowGap: 8, pad: 6, label: 28, bar: 6 };
// 📌 마디 티어 — 5 · 10 · 15 … 와 마지막 티어. 칸 머리 번호를 금빛 알약으로(트랙에서 큰 고비가 한눈에, 2026-10-11 시안)
const passMilestone = (t, tiers) => t.level % 5 === 0 || t === tiers[tiers.length - 1];
const passRowH = (n) => n * PT.tile + (n - 1) * PT.tileGap + PT.tileGap + PT.slot;
const PASS_VERTICAL = { writingMode: "vertical-rl", textOrientation: "upright", letterSpacing: "0.04em", lineHeight: 1 };

// 📌 폰(640px 미만 — 창이 바텀시트가 되는 폭)은 가로 트랙 대신 세로 목록(2026-10-11 운영자 "세로 ㄱㄱ", 시안 .claude/mockups/pass/시즌패스-폰-가독성-비교.png B안).
//    가로 트랙은 폰 폭(305px)에 칸 하나만 다 보이고 양옆 칸이 반쯤 잘렸고, 줄 높이가 가장 많은 티어 기준이라 받기가 보상에서 138px 아래에 떨어졌다. PC 는 가로 그대로
//    (옛 Safari 는 MediaQueryList.addEventListener 가 없어 addListener 로 받는다 — arctic/BannerSlider 와 같은 문법)
const PASS_NARROW_MQ = "(max-width: 639.98px)";
const subPassNarrow = (cb) => {
  const mq = window.matchMedia(PASS_NARROW_MQ);
  if (mq.addEventListener) { mq.addEventListener("change", cb); return () => mq.removeEventListener("change", cb); }
  mq.addListener(cb);
  return () => mq.removeListener(cb);
};
const usePassNarrow = () => useSyncExternalStore(subPassNarrow, () => window.matchMedia(PASS_NARROW_MQ).matches, () => false);
// 세로 목록 한 줄 = 티어 레일 | 무료 | 프리미엄 — 머리(줄 이름)와 줄이 같은 칸 나눔. grid-template 임의값은 Tailwind 에서 안 먹어 인라인으로
const PASS_LIST_GRID = { display: "grid", gridTemplateColumns: "50px minmax(0,1fr) minmax(0,1fr)", columnGap: 8 };
// 레일 치수 — 티어 알약 가운데가 첫 보상 칸 가운데(PT.tile / 2)에 오게. 진행선은 알약 위 · 필요 XP 아래 두 토막(글자 뒤로 지나가지 않게)
const PASS_RAIL = { pillTop: PT.tile / 2 - 11, lineAfter: 62 };
// 세로 목록 머리 줄 이름 — 보상 칸과 같은 틀(테 1.5px 무료 은색 · 프리미엄 금보라, 안 판 같은 색). 가로라 자리가 있어 프리미엄은 왕관까지
const PassRowChip = ({ premium = false }) => (
  <span className="inline-flex rounded-full p-[1.5px]" style={{ background: PASS_EDGE[premium ? "paid" : "free"] }}>
    <span className={`inline-flex items-center gap-1 h-[17px] px-2 rounded-full text-[10px] font-black leading-none whitespace-nowrap ${premium ? "text-[#e3cfff]" : "text-white/70"}`} style={{ background: PASS_FILL[premium ? "paid" : "free"] }}>
      {premium && <svg aria-hidden viewBox="0 0 24 24" className="w-2.5 h-2.5 shrink-0" fill="currentColor"><path d={CROWN} /></svg>}
      {premium ? "프리미엄" : "무료"}
    </span>
  </span>
);

// 📌 트랙 칸 — 한 티어의 무료(또는 프리미엄) 보상 전부를 위 → 아래로 쌓는다("+N" 으로 접지 않는다, 2026-10-01 "보상도 +1 표기 말고 다 보여주게").
//    맨 아래는 받기 자리(고정 높이) — 받을 수 있으면 받기, 다 받았으면 받음. 받기는 칸 단위(그 칸 보상 전부)
//    모서리 표시: 일부만 받음 ✓ · 잠김 자물쇠 · 프리미엄 왕관 — 글자는 타일 가운데 줄이라 겹치지 않는다
//    stack = 폰 세로 목록 — 칸 높이는 그 칸 보상만큼, 받기 자리는 마지막 보상 바로 아래(받을 것 · 받은 것이 없으면 자리도 없음)
// 📌 2026-11-14 got — 방금 받은 칸이면 몇 ms 뒤에 움직일지(모두 받기는 왼쪽부터 40ms 씩). 「받음」 체크가 톡 · 칸 테가 한 번 번쩍
const PassCell = ({ track, premium = false, locked = false, busy = false, onClaim, peekKey = "", onPeek, stack = false, got = null }) => {
  const list = track?.rewards || [];
  const gotFx = got != null ? { animationDelay: `${got}ms` } : null;
  if (!list.length) return <div className={`${stack ? "" : "h-full "}flex items-center justify-center text-[12px] font-bold text-white/15`} style={stack ? { height: PT.tile } : undefined}>—</div>;
  // 📌 받을 수 있는 칸은 분홍 빛 — 일부만 받은 칸이면 이미 받은 타일은 빼고(받은 것까지 빛나 헷갈리지 않게)
  const glow = { boxShadow: "0 0 18px -3px rgba(255,122,198,0.85)" };
  const tone = premium ? "paid" : "free";
  return (
    <div className={stack ? "flex flex-col" : "h-full flex flex-col"}>
      {list.map((r, j) => {
        const dim = r.claimed || locked;
        const pk = `${premium ? "p" : "f"}:${r.key}`;
        const named = passNamed(r);
        const view = !!passCosmeticOf(r);
        const Tag = named ? "button" : "div";
        return (
          <Tag
            key={r.key}
            {...(named ? { type: "button", "aria-label": r.label, ...(view ? { "aria-haspopup": "dialog" } : {}), onClick: (e) => onPeek?.(e, pk, r) } : { title: r.label })}
            className={`relative shrink-0 block w-full min-w-0 p-[1.5px] rounded-[14px] text-left ${named ? PASS_PEEK_BTN : ""} ${gotFx ? "pass-got" : ""}`}
            style={{ height: PT.tile, marginTop: j ? PT.tileGap : 0, background: PASS_EDGE[tone], ...(track.claimable && !r.claimed ? glow : null), ...(peekKey === pk ? PASS_PEEK_ON : null), ...gotFx }}
          >
            <span className="h-full flex items-center overflow-hidden rounded-[12.5px]" style={{ background: PASS_FILL[tone] }}>
              <span className={`relative shrink-0 w-[46px] h-full flex items-center justify-center ${dim ? "opacity-45" : ""}`} style={{ background: `radial-gradient(circle, ${passGlowOf(r, premium)}, transparent 70%)` }}>
                <PassTileArt r={r} />
              </span>
              <span className={`min-w-0 pr-3.5 ${dim ? "opacity-50" : ""}`}><PassTileText r={r} stack={stack} /></span>
            </span>
            <span className={`absolute top-1.5 right-1.5 inline-flex ${dim ? "text-white/45" : "text-[#d6b4ff]"}`}>
              {r.claimed && !track.claimed ? PASS_CHECK : locked ? PASS_LOCK : premium ? PASS_CROWN_SM : null}
            </span>
            {/* 꾸미기 보상 — 오른쪽 아래 모서리 눈(위 모서리 표시와 같은 띠라 이름 줄과 겹치지 않는다). 받음 · 잠김이어도 미리보기는 열린다 */}
            {view && <span aria-hidden className="absolute bottom-1.5 right-1.5 inline-flex text-white/55">{PASS_EYE}</span>}
          </Tag>
        );
      })}
      {(!stack || track.claimable || track.claimed) && (
      <div className={`${stack ? "" : "mt-auto "}shrink-0 flex items-end`} style={{ height: PT.slot, ...(stack ? { marginTop: PT.tileGap } : null) }}>
        {track.claimable ? (
          <button
            type="button"
            onClick={onClaim}
            disabled={busy}
            className="relative w-full h-7 rounded-full text-[11px] font-black text-white transition-transform hover:-translate-y-px outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-60"
            style={{ background: PASS_GRAD, boxShadow: "0 6px 16px -6px rgba(224,91,181,0.8)" }}
          >
            {/* 📌 받는 중에도 단추 폭은 그대로 — 글자만 가리고 그 자리에 … */}
            <span className={busy ? "invisible" : undefined}>받기</span>
            {busy && <span className="absolute inset-0 flex items-center justify-center">…</span>}
          </button>
        ) : track.claimed ? (
          <span className="w-full h-7 inline-flex items-center justify-center gap-1 text-[11px] font-black text-white/35">
            <span className={`inline-flex ${gotFx ? "ux-pop" : ""}`} style={gotFx || undefined}>{PASS_CHECK}</span>받음
          </span>
        ) : null}
      </div>
      )}
    </div>
  );
};

const PassModal = ({ open, onClose, pass: passNow, tiers = [], tierNo = 0, maxTier = 0, claimable = 0, busyKey = "", onClaim, onClaimAll, onUnlock, balance, dday, onTone, onViewTone, user }) => {
  // 📌 닫는 동안(usePresence) 패스가 비워져도(로그아웃 등) 마지막 내용으로 그린다
  const pass = useHeld(passNow);
  const [tab, setTab] = useState("all");
  // 📌 폰이면 세로 목록(usePassNarrow) — 가로 트랙(trackRef)은 PC 에서만 그려진다
  const narrow = usePassNarrow();
  const trackRef = useRef(null);
  const bodyRef = useRef(null);
  // PC 머리 + 본문 칸 — 아주 낮은 창에서만 통째로 세로로 넘어간다(폰은 contents 라 넘어가지 않는다)
  const paneRef = useRef(null);
  // 📌 폰 탭 바꾸기 — 목록 중간에서 바꿨으면 그린 직후 목록 맨 위(탭 위 요약 높이 = 본문 첫 칸)로. 누를 때 바로 맞추면
  //    목록이 줄며 브라우저 스크롤 고정(scroll anchoring)이 남은 줄을 제자리에 두려고 본문을 맨 위(요약)까지 끌어올렸다
  const tabJumpRef = useRef(false);
  useLayoutEffect(() => {
    if (!tabJumpRef.current) return;
    tabJumpRef.current = false;
    const b = bodyRef.current;
    if (b) b.scrollTop = b.firstElementChild?.offsetHeight || 0;
  }, [tab]);
  const closeRef = useRef(null);
  const dialogRef = useRef(null);
  const nextIdx = (pass?.tierIndex ?? -1) + 1;
  // 📌 관리자가 패스를 꺼 두면 카드 단추가 없다 — 옛 주소(?tab=pass)로 들어와도 창을 띄우지 않는다
  const ready = !!open && !!passNow?.enabled;
  // 📌 2026-11-14 닫힐 때 — PC 는 내려가며 흐려지고 폰(바텀시트)은 아래로 빠진 뒤 없어진다. 바탕막은 흐려짐
  const { shown, leaving } = usePresence(ready);
  // 📌 Tab 은 창 안에서만 — 꾸미기 미리보기(PassPreview, 창 바깥 형제)가 떠 있으면 그 판 안에서만 돈다(가두는 판을 바꿔 끼운다). 닫히면 연 단추로 포커스.
  //    닫기 단추 포커스(아래)보다 먼저 걸어야 연 단추를 기억한다
  const viewBoxRef = useRef(null);
  const trapBox = useMemo(() => ({ get current() { return viewBoxRef.current || dialogRef.current; } }), []);
  useFocusTrap(trapBox, ready);

  // 📌 이름 말풍선(PassPeek) — 누른 칸의 자리를 창 기준 좌표로 잡아 둔다. 같은 칸을 다시 누르면 닫힌다
  const [peek, setPeek] = useState(null);
  // 패스 데이터가 새로 오면(30초 갱신 · 수령) 칸 구성이 바뀔 수 있다 — 말풍선을 닫는다(렌더 중 조정)
  const [peekFor, setPeekFor] = useState(pass);
  if (peekFor !== pass) {
    setPeekFor(pass);
    if (peek) setPeek(null);
  }
  // 📌 꾸미기 보상 미리보기(PassPreview) — 패스 창 위에 겹쳐 뜬다. 30초 갱신에도 닫지 않는다(같은 보상이면 그림도 같다).
  //    닫으면 누른 칸으로 포커스를 돌려준다
  const [view, setView] = useState(null);
  const viewFromRef = useRef(null);
  const closeView = useCallback(() => {
    setView(null);
    viewFromRef.current?.focus?.({ preventScroll: true });
    viewFromRef.current = null;
  }, []);
  const showPeek = (e, key, r) => {
    e.stopPropagation();
    if (passCosmeticOf(r)) {
      setPeek(null);
      viewFromRef.current = e.currentTarget;
      setView({ key, r });
      onViewTone?.();
      return;
    }
    if (peek?.key === key) { setPeek(null); return; }
    const dlg = dialogRef.current;
    const box = dlg?.getBoundingClientRect();
    const t = e.currentTarget.getBoundingClientRect();
    if (!dlg || !box) return;
    // 위로 띄울 자리(말풍선 두 줄 + 꼬리)가 창 머리에 걸리면 아래로.
    //    📌 창(overflow hidden)도 장식 빛 무늬 때문에 스크롤 여유가 있어 포커스 등으로 밀릴 수 있다 — 창 안 좌표에 그 스크롤을 더한다
    const k = fitScale(dlg); // 줄인 창(lib/windowFit)이면 창 안 px 로
    const below = (t.top - box.top) / k < 96;
    const sx = dlg.scrollLeft, sy = dlg.scrollTop;
    setPeek({ key, r, cx: (t.left + t.width / 2 - box.left) / k + sx, y: (below ? (t.bottom - box.top) / k + 8 : (t.top - box.top) / k - 8) + sy, below, sx, boxW: dlg.clientWidth });
    onTone?.();
  };
  const close = () => { setPeek(null); setView(null); onClose(); };

  // 열리면 닫기 단추에 포커스 · Esc 로 닫기 — PopShell 과 같다. 미리보기 · 말풍선이 떠 있으면 Esc 는 그것만 닫는다
  useEffect(() => { if (ready) closeRef.current?.focus({ preventScroll: true }); }, [ready]);
  useEffect(() => {
    if (!ready) return;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (view) { closeView(); return; }
      setPeek(null);
      if (!peek) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, onClose, peek, view, closeView]);

  // 말풍선은 누른 자리에 붙어 있다 — 트랙 · 본문을 넘기거나 창 크기가 바뀌면 자리가 어긋나므로 닫는다
  useEffect(() => {
    if (!peek) return;
    const off = () => setPeek(null);
    const track = trackRef.current;
    const body = bodyRef.current;
    const pane = paneRef.current;
    track?.addEventListener("scroll", off, { passive: true });
    body?.addEventListener("scroll", off, { passive: true });
    pane?.addEventListener("scroll", off, { passive: true });
    window.addEventListener("resize", off);
    return () => {
      track?.removeEventListener("scroll", off);
      body?.removeEventListener("scroll", off);
      pane?.removeEventListener("scroll", off);
      window.removeEventListener("resize", off);
    };
  }, [peek]);

  // 📌 열 때 · 탭을 바꿀 때 — 다음 티어 칸이 트랙 가운데 오게 가로로만 맞춘다(scrollIntoView 는 창 세로 스크롤까지 건드린다).
  //    받을 보상 탭은 처음부터(다음 티어는 아직 못 넘어 거기 없다), 만렙이면 끝으로
  useEffect(() => {
    if (!ready) return;
    const id = requestAnimationFrame(() => {
      const box = trackRef.current;
      if (!box) return;
      const col = box.querySelector('[data-next="1"]');
      box.scrollLeft = col ? col.offsetLeft + col.offsetWidth / 2 - box.clientWidth / 2 : tab === "all" && nextIdx >= tiers.length ? box.scrollWidth : 0;
    });
    return () => cancelAnimationFrame(id);
  }, [ready, tab, nextIdx, tiers.length, narrow]);

  // 📌 PC 마우스 휠 — 트랙 위에서 굴리면 늘 가로로 넘긴다. 가로 끝에 닿았을 때만 막지 않아 창 본문이 위 · 아래로 간다.
  //    (2026-10-24 운영자 "옆으로 안 넘어가지잖아 · 위아래가 대체 왜 움직이냐고" — 예전엔 본문이 세로로 갈 수 있으면 세로가 먼저라,
  //     창 크기를 인벤토리 틀로 맞추며 본문이 조금 넘치는 화면에서 티어 위 휠이 위아래만 움직였다)
  //    트랙패드 가로 밀기 · Ctrl 확대는 그대로. React onWheel 은 passive 라 preventDefault 가 안 돼 직접 붙인다
  useEffect(() => {
    const box = trackRef.current;
    if (!ready || !box) return;
    const onWheel = (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const dy = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? box.clientWidth : 1);
      const to = Math.max(0, Math.min(box.scrollWidth - box.clientWidth, box.scrollLeft + dy));
      if (Math.abs(to - box.scrollLeft) < 1) return;
      e.preventDefault();
      box.scrollLeft = to;
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => box.removeEventListener("wheel", onWheel);
  }, [ready, narrow]);

  // 프리미엄이 막 열리면 — 칩이 번쩍이고, 왕관이 튀고, 불티가 퍼진다
  const prevUnlocked = useRef(!!pass?.unlocked);
  const [unlockPop, setUnlockPop] = useState(false);
  useEffect(() => {
    const now = !!pass?.unlocked;
    const opened = now && !prevUnlocked.current;
    prevUnlocked.current = now;
    if (!opened) return;
    setUnlockPop(true);
    const t = setTimeout(() => setUnlockPop(false), 1300);
    return () => clearTimeout(t);
  }, [pass?.unlocked]);

  // 📌 2026-11-14 티어가 오르면(창이 열려 있을 때) 링이 한 번 톡(GlowRing pop · ringPop)
  const prevTierNo = useRef(tierNo);
  const [ringPop, setRingPop] = useState(false);
  useEffect(() => {
    const up = tierNo > prevTierNo.current;
    prevTierNo.current = tierNo;
    if (up && ready) setRingPop(true);
  }, [tierNo, ready]);
  useEffect(() => {
    if (!ringPop) return undefined;
    const t = setTimeout(() => setRingPop(false), 750);
    return () => clearTimeout(t);
  }, [ringPop]);
  // 📌 2026-11-14 받은 순간 — 받음으로 바뀐 칸만 「tid:free|paid → 늦춤 ms」(왼쪽 티어부터, 한 티어 안은 무료 → 프리미엄 순 40ms 씩). 처음 연 때 · 원래 받은 칸은 없음
  const prevClaimsRef = useRef(null);
  const [gotMap, setGotMap] = useState(null);
  useEffect(() => {
    const now = new Map();
    tiers.forEach((t) => { now.set(`${t.tid}:free`, !!t.free?.claimed); now.set(`${t.tid}:paid`, !!t.paid?.claimed); });
    const prev = prevClaimsRef.current;
    prevClaimsRef.current = now;
    if (!prev || !ready) return;
    const got = [...now.keys()].filter((k) => now.get(k) && prev.get(k) === false);
    if (got.length) setGotMap(Object.fromEntries(got.map((k, i) => [k, i * 40])));
  }, [tiers, ready]);
  useEffect(() => {
    if (!gotMap) return undefined;
    const t = setTimeout(() => setGotMap(null), Object.keys(gotMap).length * 40 + 700);
    return () => clearTimeout(t);
  }, [gotMap]);

  if (!ready && view) setView(null); // 창이 닫히면(패스 꺼짐 포함) 미리보기도 — 다시 열 때 겹쳐 뜨지 않게(렌더 중 조정)
  if (!shown || !pass) return null;
  const th = POP_THEME.pass;
  const fmt = (n) => (n || 0).toLocaleString();
  const rows = tab === "claim" ? tiers.filter((t) => t.free?.claimable || t.paid?.claimable) : tiers;
  // 해금은 빙옥 전용 — 서버가 준 값(unlockPoint)을 쓰고, 없으면(옛 응답) XP 가격을 환율로 (÷10,000 올림)
  const pointPrice = pass.unlockPoint ?? xpToPoint(pass.unlockPrice || 0);
  const byBooster = pass.premiumBy === "booster";
  // 링 · 막대 — 지금 티어에서 다음 티어까지 얼마나 찼나
  const prevNeed = pass.tierIndex >= 0 ? tiers[pass.tierIndex]?.need || 0 : 0;
  const nextTier = tiers[nextIdx];
  // 📌 티어가 하나도 없으면 0(만렙처럼 꽉 찬 링 · 막대 · "MAX" 로 보이지 않게)
  const ringPct = !tiers.length ? 0 : nextTier ? Math.max(0, Math.min(100, ((pass.progress || 0) - prevNeed) / Math.max(1, nextTier.need - prevNeed) * 100)) : 100;
  // 📌 티어마다 필요한 양(앞 티어와의 차이) — 저장은 시즌 누적값(need)이지만 화면은 티어 단위로 보여 준다(2026-10-01 "티어에 필요한 양으로 가야지")
  const stepOf = new Map(tiers.map((t, i) => [t.tid, t.need - (i > 0 ? tiers[i - 1].need : 0)]));
  const seasonNo = pass.season?.number ?? SEASON.number;
  const seasonName = pass.season?.name ?? SEASON.name;
  const needV = !tiers.length ? "—" : nextTier ? fmt(pass.nextNeed ?? nextTier.need - (pass.progress || 0)) : "MAX";
  // 받을 보상 — 무료 · 프리미엄 칸 수 (봇 카드 claimFree · claimPaid 와 같은 셈)
  const claimFree = tiers.filter((t) => t.free?.claimable).length;
  const claimPaid = tiers.filter((t) => t.paid?.claimable).length;
  const claimN = claimFree + claimPaid;
  // 📌 대표 보상 — 앞으로 받을 가장 좋은 보상 하나(passFeatureOf). 남은 게 XP · 빙옥뿐이면 칸을 숨긴다
  const feature = passFeatureOf(tiers, nextIdx);
  const featureKey = feature ? `feat:${feature.premium ? "p" : "f"}:${feature.r.key}` : "";
  // 📌 머리 그림 — 시즌 배너(PASS_BANNER). 없는 시즌은 예전 머리(눈썹 · 큰 제목)
  const banner = PASS_BANNER[seasonNo] || "";
  const ddayLabel = dday?.ended ? "종료" : `D-${Math.max(0, dday?.days ?? 0)}`;
  const md = (d) => (typeof d === "string" && d.length >= 10 ? `${d.slice(5, 7)}.${d.slice(8, 10)}` : "");
  const seasonSpan = md(pass.season?.start) && md(pass.season?.end) ? `${md(pass.season.start)} – ${md(pass.season.end)}` : "";
  // 📌 트랙 줄 높이 — 전 티어 기준(탭과 무관). 진행선은 0 → T1 점 → … → 끝 점, 채움은 지난 티어 점 + 다음 티어 쪽으로 링과 같은 비율
  const hFree = passRowH(Math.max(1, ...tiers.map((t) => t.free?.rewards?.length || 0)));
  const hPaid = passRowH(Math.max(1, ...tiers.map((t) => t.paid?.rewards?.length || 0)));
  const colH = PT.head + PT.line + hFree + PT.rowGap + hPaid + PT.pad;
  const cx = (k) => k * (PT.col + PT.gap) + PT.col / 2;
  const lineW = tiers.length ? cx(tiers.length - 1) : 0;
  const fillW = !tiers.length ? 0 : !nextTier ? lineW : pass.tierIndex < 0 ? (cx(0) * ringPct) / 100 : cx(pass.tierIndex) + ((PT.col + PT.gap) * ringPct) / 100;

  // 📌 프리미엄 칩 — 봇 카드 머리의 칩. 열려 있으면 보라→분홍 칩(서버 부스터면 "부스터" 꼬리 — 부스트를 멈추면 다시 잠긴다),
  //    잠겨 있으면 같은 자리가 해금 단추 — 값(300 빙옥)은 단추에 한 번만(머리 · 단추에 가격이 두 번 나오지 않게, 사용자 요청)
  const crown = (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="enh-anim w-3.5 h-3.5 shrink-0"
      fill="currentColor"
      style={unlockPop ? { animation: "numPop .8s cubic-bezier(0.16,1,0.3,1)" } : undefined}
    >
      <path d={CROWN} />
    </svg>
  );
  const premiumChip = pass.unlocked ? (
    <span
      className="enh-anim relative inline-flex items-center gap-1.5 h-9 pl-3 pr-3.5 rounded-full text-[12px] font-black text-white whitespace-nowrap"
      style={{ background: PASS_GRAD, ...(unlockPop ? { animation: "passUnlock .9s cubic-bezier(0.16,1,0.3,1)" } : {}) }}
    >
      {unlockPop && PASS_SPARKS.map((p, i) => (
        <span
          key={i}
          aria-hidden
          className="enh-anim absolute left-1/2 top-1/2 w-1.5 h-1.5 rounded-full pointer-events-none opacity-0"
          style={{ background: p.c, "--dx": `${p.dx}px`, "--dy": `${p.dy}px`, animation: `sparkFly .9s ${p.delay}ms cubic-bezier(0.16,1,0.3,1) forwards` }}
        ></span>
      ))}
      {crown}
      프리미엄
      {byBooster && <span className="text-white/70">부스터</span>}
    </span>
  ) : (
    // 해금은 빙옥 전용 — XP 로 사면 이미 모은 XP 만큼 티어가 올라 있어 사자마자 전부 풀리는 구조였다
    <button
      type="button"
      onClick={onUnlock}
      disabled={!!busyKey || !!dday?.ended || (balance?.point || 0) < pointPrice}
      className="inline-flex items-center gap-1.5 h-9 pl-3 pr-3.5 rounded-full text-[12px] font-black text-white whitespace-nowrap transition-[transform,opacity] hover:-translate-y-px disabled:hover:translate-y-0 outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-35 disabled:cursor-default"
      style={{ background: PASS_GRAD }}
    >
      {crown}
      <span><span className="hidden md:inline">프리미엄 </span>해금</span>
      <span aria-hidden className="w-px h-3 bg-white/35"></span>
      <span className="tabular-nums">{fmt(pointPrice)} 빙옥</span>
    </button>
  );

  // 닫기 — 배너 위에서는 어두운 바탕을 깔아 그림 위에서도 보이게
  const closeBtn = (onArt) => (
    <button
      ref={closeRef}
      onClick={() => !leaving && close()}
      aria-label="닫기"
      className={`shrink-0 w-9 h-9 rounded-full border transition-colors flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${onArt ? "bg-[rgba(18,13,34,0.55)] border-white/25 text-white/80 hover:text-white hover:border-white/50" : "border-white/15 text-white/55 hover:text-white hover:border-white/35"}`}
    >
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2"><path d={ICON_PATHS.close} strokeLinecap="round" /></svg>
    </button>
  );
  // 📌 대표 보상 칸 — 금빛 테 · 그림 크게 · 이름. 누르면 꾸미기는 적용 미리보기, 그 밖은 이름 말풍선(트랙 칸과 같은 showPeek)
  const featureCard = feature && (
    <button
      type="button"
      aria-label={`T${feature.level} · ${feature.r.label}`}
      {...(passCosmeticOf(feature.r) ? { "aria-haspopup": "dialog" } : {})}
      onClick={(e) => showPeek(e, featureKey, feature.r)}
      className={`w-full min-w-0 flex items-center gap-3 sm:gap-3.5 px-3 sm:px-4 py-2.5 sm:py-3.5 rounded-2xl text-left ${PASS_PEEK_BTN}`}
      style={{ ...passChipBg(true), boxShadow: "inset 0 0 0 1px rgba(255,214,140,0.45), 0 0 30px -10px rgba(255,190,90,0.55)", ...(peek?.key === featureKey ? PASS_PEEK_ON : null) }}
    >
      <span className="shrink-0 w-[52px] h-[52px] sm:w-[68px] sm:h-[68px] rounded-xl flex items-center justify-center" style={{ background: "radial-gradient(circle at 50% 40%, rgba(255,220,150,0.35), transparent 70%)" }}>
        {feature.r.kind === "item" ? (
          <ItemIcon icon={feature.r.icon} imageUrl={feature.r.imageUrl} type={feature.r.itemType} size={48} color={feature.r.color || (feature.r.itemType ? itemTypeColor(feature.r.itemType) : undefined)} />
        ) : (
          <svg aria-hidden viewBox="0 0 24 24" className="w-9 h-9 text-white" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d={ICON_PATHS[PASS_KIND_ICON[feature.r.kind] || "gift"]} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1 text-[10px] font-black tracking-[0.08em] text-[#ffd9a0] whitespace-nowrap">
          {feature.premium && <svg aria-hidden viewBox="0 0 24 24" className="w-3 h-3 shrink-0" fill="currentColor"><path d={CROWN} /></svg>}
          T{feature.level}
          {feature.premium && !pass.unlocked && <span className="ml-0.5 inline-flex text-white/45">{PASS_LOCK}</span>}
        </span>
        <PassKindLine r={feature.r} className="mt-1.5 text-[10px] sm:text-[11px]" />
        <span className="mt-1 text-[14px] sm:text-[16px] font-black text-white leading-[1.25] line-clamp-2 break-keep" style={PASS_WRAP}>{passShortName(feature.r)}</span>
      </span>
    </button>
  );

  return (
    <>
    <div
      className={`fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-6 ${leaving ? "ux-out-bg" : ""}`}
      style={{ background: "rgba(10,10,10,0.55)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
      onClick={() => !leaving && close()}
    >
      {/* 📌 2026-10-24 창 크기는 인벤토리 틀 하나로(운영자 "인벤토리 크기로 시즌 패스, 강화 탭 다 크기 맞춰 · 하나로 통일") — PC 1100 × min(800, 92vh) · 폰 86dvh · 모서리 16.
             PC 는 위아래 스크롤이 없다(운영자 "위 아래 스크롤 되는 거 없애라고") — 창이 내용보다 낮으면 머리 그림이 줄고, 낮은 화면은 요약 · 탭 · 트랙 여백도 줄인다(.pass-sum 등).
             폰은 본문만 세로로 스크롤(세로 목록). 예전: 폭 768 · 높이는 내용만큼 최대 900 */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="시즌 패스"
        onClick={(e) => { e.stopPropagation(); setPeek(null); }}
        className="relative w-full sm:max-w-[1100px] h-[86dvh] sm:h-[min(800px,92vh)] overflow-hidden rounded-t-2xl sm:rounded-2xl shadow-[0_40px_90px_-30px_rgba(0,0,0,0.7)] flex flex-col"
        style={{ background: th.bg, animation: leaving ? (narrow ? OUT_DOWN : OUT_ANIM) : "tierIn .32s cubic-bezier(0.16,1,0.3,1)" }}
      >
        <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ backgroundImage: th.dots }}></div>
        <div aria-hidden className="absolute -top-28 -right-16 w-80 h-80 blur-[100px] rounded-full pointer-events-none" style={{ background: th.glow }}></div>
        <div aria-hidden className="absolute -bottom-32 -left-20 w-80 h-80 blur-[110px] rounded-full pointer-events-none" style={{ background: th.glow2 }}></div>

        {/* 모바일 바텀시트 손잡이 */}
        <div aria-hidden className="sm:hidden relative z-10 flex justify-center pt-2.5"><span className="w-10 h-1 rounded-full bg-white/20"></span></div>

        {/* 📌 머리 — 시즌 배너 그림(2026-10-11 운영자 "배너 뜨는 거 감다살"). 위에 프리미엄 칩 · 닫기(폰은 칩을 오른쪽 아래로 — 좁은 배너에서 가운데 제목 글자를 가리지 않게), 왼쪽 아래 D-day · 기간.
               배너가 없는 시즌은 예전 머리: 눈썹 한 줄 · 제목 줄(제목 | 프리미엄 칩 · 닫기). 탭 · 상태와 무관하게 늘 같은 높이 */}
        {/* 📌 PC — 머리 + 본문을 한 칸에. 본문은 늘 내용 높이라 세로 스크롤이 없고, 창이 모자라면 머리 그림만 줄어든다(184 → 최소 48).
               그래도 모자란 아주 낮은 창에서만 이 칸이 통째로 넘어간다. 폰은 이 칸이 없다(contents) — 머리는 제자리, 본문만 세로로 */}
        <div ref={paneRef} className="contents sm:flex sm:flex-col sm:flex-1 sm:min-h-0 sm:overflow-y-auto sm:overflow-x-hidden no-bar sm:relative sm:z-10">
        {banner ? (
          // 📌 그림 이름(role img)은 따로 깐 빈 칸에 — 단추를 감싸면 화면 읽기에서 단추가 그림 속으로 사라진다. 그림도 그 칸에 깐다(.pass-art — 줄어든 머리에서 제목 자리 맞추기).
          //    가로 자리: 폰이 아주 좁으면(배너가 옆으로 넘칠 때) 제목 오른쪽 끝이 닫기 단추에 안 걸리게 왼쪽으로 조금 민다
          <div className="pass-banner relative z-10 shrink-0 h-[112px] sm:h-[184px] sm:shrink sm:min-h-12">
            <span
              role="img"
              aria-label={`SEASON ${seasonNo}${seasonName ? ` · ${seasonName}` : ""}`}
              className="pass-art absolute inset-0 pointer-events-none"
              style={{ backgroundImage: `url(${banner})`, backgroundPositionX: "min(50%, calc(100% + 44px))" }}
            ></span>
            <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(180deg, rgba(18,13,34,0) 45%, rgba(26,18,51,0.92) 100%)" }}></div>
            <div className="absolute right-3 bottom-2.5 sm:hidden">{premiumChip}</div>
            <div className="absolute top-3 right-3 sm:top-2.5 sm:right-5 flex items-center gap-2">
              <span className="hidden sm:inline-flex">{premiumChip}</span>
              {closeBtn(true)}
            </div>
            <div className="absolute left-5 sm:left-7 bottom-2.5 sm:bottom-3.5 flex items-center gap-2 text-[11px] font-black text-white/75 tabular-nums">
              <span className="px-2 py-0.5 rounded-full bg-[rgba(18,13,34,0.6)] ring-1 ring-white/20">{ddayLabel}</span>
              {seasonSpan && <span className="hidden sm:inline">{seasonSpan}</span>}
            </div>
          </div>
        ) : (
          <div className="relative z-10 shrink-0 px-5 sm:px-7 pt-3 sm:pt-6">
            <p className="flex items-center min-w-0 text-[11px] font-black text-white/50 whitespace-nowrap">
              <span className="shrink-0 tracking-[0.28em]">SEASON {seasonNo}</span>
              {seasonName && <span className="ml-1 min-w-0 truncate tracking-[0.02em]">· {seasonName}</span>}
              <span className="shrink-0 ml-2 text-white/35 tabular-nums">{ddayLabel}</span>
            </p>
            <div className="mt-2 flex items-center justify-between gap-3">
              <h3 className="min-w-0 truncate text-[26px] sm:text-[30px] font-black text-white tracking-tight leading-none">시즌 패스</h3>
              <div className="shrink-0 flex items-center gap-2">
                {premiumChip}
                {closeBtn(false)}
              </div>
            </div>
          </div>
        )}

        {/* 본문 — 요약 → 탭 → 트랙. 폰은 한 번에 세로 스크롤(탭이 위에 붙는다), PC 는 늘 내용 높이(sm:flex-[1_0_auto] — 줄지 않아 스크롤이 생기지 않는다). 가로 넘침은 트랙 안에서만 */}
        <div ref={bodyRef} className="no-bar relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden sm:flex-[1_0_auto]">
          <div className="pass-sum px-5 sm:px-7 pt-4 sm:pt-5 pb-4 sm:pb-5">
            {/* 📌 진행도는 한 번만 — 링(T7 / T20) | "T8까지 6,500 XP" · 막대(링과 같은 비율). 예전 "T7 ━ T8" 막대 · "3,500 / 10,000 XP" · 받을 보상 숫자는 같은 정보라 뺐다(받을 수는 「모두 받기」 단추에).
                   넓은 화면(md~)은 오른쪽에 대표 보상 칸, 그보다 좁으면 그 아래 한 줄(옆에 두면 큰 XP 숫자가 잘린다) */}
            <div className="flex items-center">
              <GlowRing id="passRing" from="#b69cff" to="#ff7ac6" pct={ringPct} pop={ringPop} size="pass-ring w-[84px] h-[84px] sm:w-[112px] sm:h-[112px]">
                <span className="text-[26px] sm:text-[34px] font-black text-white tabular-nums tracking-[-0.03em] leading-none">T{tierNo}</span>
                <span className="mt-1 text-[10px] sm:text-[11px] font-bold text-white/40 tabular-nums">/ T{maxTier}</span>
              </GlowRing>
              <div className="min-w-0 flex-1 ml-4 sm:ml-6">
                <p className="text-[11px] font-bold text-white/50">{!tiers.length ? "다음 티어까지" : nextTier ? `T${nextTier.level}까지` : "최고 티어"}</p>
                <p className="mt-1.5 flex items-baseline min-w-0">
                  <span className="min-w-0 truncate text-[24px] sm:text-[30px] font-black text-white tabular-nums tracking-[-0.02em] leading-none">{needV}</span>
                  {nextTier && <span className="ml-1.5 shrink-0 text-[12px] font-bold text-white/45">XP</span>}
                </p>
                <span className="relative block mt-3 h-1.5 sm:h-2 rounded-full bg-white/10 overflow-hidden">
                  <span
                    className="absolute inset-y-0 left-0 rounded-full"
                    style={{ width: `${ringPct}%`, background: "linear-gradient(90deg, #9b6bff, #e05bb5)", transition: "width .9s cubic-bezier(0.16,1,0.3,1)" }}
                  ></span>
                </span>
              </div>
              {featureCard && <div className="hidden md:block shrink-0 w-[250px] ml-6">{featureCard}</div>}
            </div>
            {featureCard && <div className="md:hidden mt-3">{featureCard}</div>}
          </div>

          {/* 📌 탭 — 밑줄 탭(2026-10-11 운영자 "알약 디자인 말고" → A안): 글자만, 고른 쪽 흰 글자 + 보라→분홍 밑줄(빛). 두 탭 굵기 · 크기가 같아 안 밀린다.
                 오른쪽은 큰 「모두 받기」(받을 수) — 받을 게 없어도 자리는 지키고 흐리게(생겼다 사라지며 줄이 출렁이지 않게).
                 폰에서는 스크롤해도 위에 붙어 있다(바탕을 깔아 아래 트랙이 비치지 않게) — 세로 목록의 줄 이름(무료 · 프리미엄) 머리도 같이 붙는다 */}
          <div className="sticky top-0 z-20 sm:static bg-[#1c1338] sm:bg-transparent">
          <div className="px-5 sm:px-7 flex items-center border-b border-white/[0.08]">
            <div role="tablist" aria-label="시즌 패스 보기" className="flex items-stretch">
              {[["all", "전체 티어", tiers.length], ["claim", "받을 보상", claimable]].map(([k, label, n]) => {
                const on = tab === k;
                return (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => {
                      // 폰 세로 목록 — 목록 중간까지 내려와 있었으면 바꾼 탭의 목록 맨 위(탭 바로 아래)부터 보이게(맞추기는 그린 뒤 — tabJumpRef)
                      const b = bodyRef.current;
                      tabJumpRef.current = narrow && !!b && b.scrollTop > (b.firstElementChild?.offsetHeight || 0);
                      setTab(k);
                      setPeek(null);
                      onTone?.();
                    }}
                    className={`pass-tab relative mr-5 sm:mr-8 last:mr-3 py-3.5 sm:py-4 text-[14px] sm:text-[15px] font-black whitespace-nowrap transition-colors rounded-sm outline-none focus-visible:text-white focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60 ${on ? "text-white" : "text-white/45 hover:text-white/75"}`}
                  >
                    {label}
                    <span className={`ml-1.5 text-[12px] tabular-nums ${on ? "text-[#d9c6ff]" : "text-white/30"}`}>{n}</span>
                    {on && <span aria-hidden className="absolute left-0 right-0 -bottom-px h-[3px]" style={{ background: "linear-gradient(90deg, #9b6bff, #e05bb5)", boxShadow: "0 0 12px rgba(224,91,181,0.8)" }}></span>}
                  </button>
                );
              })}
            </div>
            {onClaimAll && (
              <button
                type="button"
                onClick={onClaimAll}
                disabled={!!busyKey || claimN === 0}
                className="relative ml-auto shrink-0 inline-flex items-center h-9 sm:h-[38px] pl-3 pr-2.5 sm:pl-4 sm:pr-3 rounded-[10px] text-[12px] sm:text-[13px] font-black text-white whitespace-nowrap transition-[transform,opacity] enabled:hover:-translate-y-px disabled:opacity-35 disabled:cursor-default outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                style={{ background: PASS_GRAD, boxShadow: claimN > 0 ? "0 8px 24px -8px rgba(224,91,181,0.95), inset 0 0 0 1px rgba(255,255,255,0.25)" : "inset 0 0 0 1px rgba(255,255,255,0.15)" }}
              >
                <span className={`inline-flex items-center gap-1.5 sm:gap-2 ${busyKey === "all" ? "invisible" : ""}`}>
                  모두 받기
                  <span className="min-w-[26px] h-5 px-1 rounded-md bg-white/95 text-[#9b3c8f] text-[11px] tabular-nums inline-flex items-center justify-center">{claimN}</span>
                </span>
                {busyKey === "all" && <span className="absolute inset-0 flex items-center justify-center">…</span>}
              </button>
            )}
          </div>
          {/* 📌 폰 세로 목록 머리 — 줄 이름(무료 · 프리미엄). 아래 목록과 같은 칸 나눔(PASS_LIST_GRID)이라 칸 바로 위에 선다 */}
          {narrow && rows.length > 0 && (
            <div aria-hidden className="px-5 pt-2.5 pb-2 border-b border-white/[0.06]" style={PASS_LIST_GRID}>
              <span></span>
              <span><PassRowChip /></span>
              <span><PassRowChip premium /></span>
            </div>
          )}
          </div>

          {narrow ? (
            /* 📌 폰 — 세로 목록. 한 줄 = 레일(티어 알약 · 필요 XP · 진행선) | 무료 칸 | 프리미엄 칸. 줄 높이는 그 티어 보상만큼 · 받기는 보상 바로 아래.
                  알약 · 다음 티어 줄 빛 테는 가로 트랙과 같은 문법(넘은 티어 보라→분홍 · 다음 티어 빛 고리 · 마디 티어 금빛). 진행선은 전체 티어 탭에서만 —
                  넘은 티어까지 채우고, 지금 티어 → 다음 티어 사이는 링과 같은 비율. 열 때 세로 스크롤은 건드리지 않는다(요약 · 진행도가 먼저 보이게) */
            <div className="px-5 pt-1.5 pb-4">
              {rows.length === 0 ? (
                <div className="py-12 text-center text-[12px] font-bold text-white/35">{tab === "claim" ? "지금 받을 보상이 없습니다" : "등록된 티어가 없습니다"}</div>
              ) : (
                rows.map((t, i) => {
                  const ti = tiers.indexOf(t);
                  const next = ti === nextIdx;
                  const line = tab === "all";
                  const fill = "linear-gradient(180deg, #9b6bff, #e05bb5)";
                  const seg = "absolute left-1/2 -ml-0.5 w-1 rounded-full";
                  const afterLen = `(100% + 8px - ${PASS_RAIL.lineAfter}px)`;
                  const pill = passMilestone(t, tiers)
                    ? { color: "#2a1a10", background: "linear-gradient(135deg, #ffe29a, #ffb35c)", boxShadow: "0 0 14px -2px rgba(255,190,90,0.7)" }
                    : t.reached
                    ? { color: "#fff", background: "linear-gradient(135deg, #b69cff, #ff7ac6)" }
                    : next
                    ? { color: "#fff", background: "#1a1233", boxShadow: "0 0 0 2px #b69cff, 0 0 12px rgba(182,156,255,0.7)" }
                    : { color: "rgba(255,255,255,0.55)", background: "#1a1233", boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.22)" };
                  return (
                    <div
                      key={t.tid || t.level}
                      data-next={next ? "1" : undefined}
                      className={`relative -mx-1.5 px-1.5 py-2 rounded-2xl ${next ? "bg-white/[0.06]" : ""}`}
                      style={{ ...PASS_LIST_GRID, ...(next ? { boxShadow: "inset 0 0 0 1px rgba(182,156,255,0.4)" } : {}) }}
                    >
                      <div className="relative flex flex-col items-center">
                        {/* 진행선 두 토막 — 위 줄에서 알약 위까지 · 필요 XP 아래에서 다음 줄까지(줄 위아래 여백 8px 까지 이어 그린다) */}
                        {line && i > 0 && (
                          <span aria-hidden className={`${seg} ${ti <= pass.tierIndex ? "" : "bg-white/10"}`} style={{ top: -8, height: PASS_RAIL.pillTop + 8, ...(ti <= pass.tierIndex ? { background: fill } : {}) }}></span>
                        )}
                        {line && i < rows.length - 1 && (
                          <>
                            <span aria-hidden className={`${seg} bg-white/10`} style={{ top: PASS_RAIL.lineAfter, bottom: -8 }}></span>
                            {ti <= pass.tierIndex && (
                              <span aria-hidden className={seg} style={ti < pass.tierIndex
                                ? { top: PASS_RAIL.lineAfter, height: `calc${afterLen}`, background: fill }
                                // 지금 티어 → 다음 티어 — 다음 줄 알약 위까지(줄 사이 여백 · 다음 줄 위 토막 포함)를 링과 같은 비율로. 다음 줄 회색 토막 위에 칠한다
                                : { top: PASS_RAIL.lineAfter, height: `calc((100% + ${PASS_RAIL.pillTop + 16 - PASS_RAIL.lineAfter}px) * ${ringPct / 100})`, background: fill, zIndex: 1, transition: "height .9s cubic-bezier(0.16,1,0.3,1)" }}></span>
                            )}
                          </>
                        )}
                        <span className="relative inline-flex items-center justify-center min-w-[38px] h-[22px] px-[7px] rounded-full text-[12px] font-black tabular-nums leading-none" style={{ marginTop: PASS_RAIL.pillTop, ...pill }}>T{t.level}</span>
                        <span className={`relative mt-[5px] text-[10.5px] font-extrabold tabular-nums leading-[1.1] ${next ? "text-[#e2d4ff]" : "text-white/60"}`}>{fmt(stepOf.get(t.tid) ?? t.need)}</span>
                      </div>
                      <div className="min-w-0">
                        <PassCell stack track={t.free} busy={busyKey === `${t.tid}:free` || busyKey === "all"} onClaim={() => onClaim(t.tid, "free")} peekKey={peek?.key} onPeek={showPeek} got={gotMap?.[`${t.tid}:free`]} />
                      </div>
                      <div className="min-w-0">
                        <PassCell stack track={t.paid} premium locked={!pass.unlocked} busy={busyKey === `${t.tid}:paid` || busyKey === "all"} onClaim={() => onClaim(t.tid, "paid")} peekKey={peek?.key} onPeek={showPeek} got={gotMap?.[`${t.tid}:paid`]} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
          /* 가로 트랙(PC) — 왼쪽 줄 이름(무료 · 프리미엄)은 제자리, 티어 칸만 가로로 넘긴다. 폰은 위 세로 목록 */
          <div className="pass-trk flex px-5 sm:px-7 pt-4 pb-3">
            {rows.length > 0 && (
              <div aria-hidden className="shrink-0 mr-2 flex flex-col" style={{ width: PT.label }}>
                <div className="shrink-0" style={{ height: PT.head + PT.line }}></div>
                {/* 📌 줄 이름은 그 줄 첫 칸과 같은 높이 · 같은 자리(2026-10-11 운영자 "배열 안 맞는 거") — 줄 전체 높이(받기 자리 · 둘째 칸까지)에 걸쳐 가운데 두면 첫 칸과 어긋났다 */}
                {/* 📌 두 줄 이름은 한 벌로 — 보상 칸과 같은 틀(테 1.5px 무료 은색 · 프리미엄 금보라, 모서리 14px, 안 판 같은 색), 같은 글자 크기 · 자간 · 위아래 여백.
                       프리미엄 왕관은 뺐다(60px 칸에 왕관 + 네 글자가 꽉 차 위아래가 테에 붙었다 — 프리미엄 칸 모서리마다 왕관이 이미 있다) */}
                <div className="shrink-0 rounded-[14px] p-[1.5px]" style={{ height: PT.tile, background: PASS_EDGE.free }}>
                  <div className="h-full rounded-[12.5px] flex items-center justify-center text-[10px] font-black text-white/60" style={{ background: PASS_FILL.free }}>
                    <span style={PASS_VERTICAL}>무료</span>
                  </div>
                </div>
                <div className="shrink-0 rounded-[14px] p-[1.5px]" style={{ height: PT.tile, marginTop: hFree - PT.tile + PT.rowGap, background: PASS_EDGE.paid }}>
                  <div className="h-full rounded-[12.5px] flex items-center justify-center text-[10px] font-black text-[#e3cfff]" style={{ background: PASS_FILL.paid }}>
                    <span style={PASS_VERTICAL}>프리미엄</span>
                  </div>
                </div>
              </div>
            )}
            {/* 📌 높이는 고정(칸 높이 + 가로 스크롤바 자리) — 받을 보상 탭처럼 칸이 적어 스크롤바가 사라져도 창 높이가 그대로(PC 는 창이 가운데 정렬이라 줄면 머리 · 탭이 뜬다) */}
            <div
              ref={trackRef}
              className="no-bar min-w-0 flex-1 overflow-x-auto overflow-y-hidden"
              style={{ height: colH + PT.bar, overscrollBehaviorX: "contain", maskImage: "linear-gradient(90deg, transparent 0, #000 24px, #000 calc(100% - 24px), transparent 100%)", WebkitMaskImage: "linear-gradient(90deg, transparent 0, #000 24px, #000 calc(100% - 24px), transparent 100%)" }}
            >
              {rows.length === 0 ? (
                <div className="flex items-center justify-center text-[12px] font-bold text-white/35" style={{ height: colH }}>{tab === "claim" ? "지금 받을 보상이 없습니다" : "등록된 티어가 없습니다"}</div>
              ) : (
                <div className="relative" style={{ width: rows.length * (PT.col + PT.gap) - PT.gap, height: colH }}>
                  {/* 진행선 — 전체 티어 탭에서만(받을 보상 탭은 띄엄띄엄이라 잇지 않는다) */}
                  {tab === "all" && (
                    <>
                      <span aria-hidden className="absolute left-0 h-1 rounded-full bg-white/10" style={{ top: PT.head + PT.line / 2 - 2, width: lineW }}></span>
                      <span
                        aria-hidden
                        className="absolute left-0 h-1 rounded-full"
                        style={{ top: PT.head + PT.line / 2 - 2, width: fillW, background: "linear-gradient(90deg, #9b6bff, #e05bb5)", transition: "width .9s cubic-bezier(0.16,1,0.3,1)" }}
                      ></span>
                    </>
                  )}
                  <div className="absolute inset-0 flex" style={{ gap: PT.gap }}>
                    {rows.map((t) => {
                      const next = tiers.indexOf(t) === nextIdx;
                      return (
                        <div
                          key={t.tid || t.level}
                          data-next={next ? "1" : undefined}
                          className={`relative shrink-0 flex flex-col rounded-2xl ${next ? "bg-white/[0.06]" : ""}`}
                          style={{ width: PT.col, height: colH, ...(next ? { boxShadow: "inset 0 0 0 1px rgba(182,156,255,0.4)" } : {}) }}
                        >
                          <div className="shrink-0 flex flex-col items-center justify-end" style={{ height: PT.head }}>
                            {passMilestone(t, tiers) ? (
                              <span className="inline-flex items-center h-5 px-2 rounded-full text-[12px] font-black tabular-nums leading-none text-[#2a1a10]" style={{ background: "linear-gradient(135deg, #ffe29a, #ffb35c)", boxShadow: "0 0 14px -2px rgba(255,190,90,0.7)" }}>T{t.level}</span>
                            ) : (
                              <span className={`text-[14px] font-black tabular-nums leading-none ${t.reached || next ? "text-white" : "text-white/40"}`}>T{t.level}</span>
                            )}
                            <span className={`mt-1 text-[10px] font-bold tabular-nums leading-none ${next ? "text-[#d9c6ff]" : "text-white/30"}`}>{fmt(stepOf.get(t.tid) ?? t.need)} XP</span>
                          </div>
                          {/* 점 — 넘은 티어는 보라→분홍으로 채우고, 다음 티어는 빛나는 고리 */}
                          <div className="shrink-0 flex items-center justify-center" style={{ height: PT.line }}>
                            <span
                              className={`rounded-full ${t.reached ? "w-3 h-3" : next ? "w-3.5 h-3.5 bg-[#1a1233]" : "w-2.5 h-2.5 ring-1 ring-white/25 bg-[#1a1233]"}`}
                              style={t.reached ? { background: "linear-gradient(135deg, #b69cff, #ff7ac6)" } : next ? { boxShadow: "0 0 0 2px #b69cff, 0 0 12px rgba(182,156,255,0.7)" } : undefined}
                            ></span>
                          </div>
                          <div className="shrink-0 px-1.5" style={{ height: hFree }}>
                            <PassCell track={t.free} busy={busyKey === `${t.tid}:free` || busyKey === "all"} onClaim={() => onClaim(t.tid, "free")} peekKey={peek?.key} onPeek={showPeek} got={gotMap?.[`${t.tid}:free`]} />
                          </div>
                          <div className="shrink-0 px-1.5" style={{ height: hPaid, marginTop: PT.rowGap }}>
                            <PassCell track={t.paid} premium locked={!pass.unlocked} busy={busyKey === `${t.tid}:paid` || busyKey === "all"} onClaim={() => onClaim(t.tid, "paid")} peekKey={peek?.key} onPeek={showPeek} got={gotMap?.[`${t.tid}:paid`]} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
          )}
        </div>
        </div>
        {peek && <PassPeek peek={peek} boxW={peek.boxW} />}
      </div>
    </div>
    {/* 📌 패스 창 바깥(형제)에 둔다 — 미리보기 바깥을 눌러도 패스 창의 닫기(onClick={close})까지 번지지 않게. balance = /api/xp/me 값 */}
    {/* 감싼 칸(display contents)은 Tab 가두기가 이 판을 재는 자리(viewBoxRef) — 그림 · 배치는 그대로 */}
    {view && <div ref={viewBoxRef} className="contents"><PassPreview key={view.key} r={view.r} user={user} me={balance} onClose={closeView} /></div>}
    </>
  );
};

// 📌 획득 XP 한 칸 — 지금 내 조건으로 1회에 받는 양(큰 숫자)과 그 내역(칩).
const GainLine = ({ label, value, parts, padClass = "" }) => (
  <div className={padClass}>
    <div className="flex items-baseline gap-2.5 min-w-0">
      <span className="text-[12px] font-bold text-white/40 shrink-0">{label}</span>
      <span className="text-[20px] font-black text-white tabular-nums truncate">
        {value}<span className="text-[11px] font-black text-white/40 ml-1">XP</span>
      </span>
    </div>
    <div className="flex flex-wrap gap-1.5 mt-2.5">
      {parts.map((p) => (
        <span key={p.l} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.06] text-[10px] font-bold text-white/55 tabular-nums">
          <span className="text-white/35">{p.l}</span>{p.v}
        </span>
      ))}
    </div>
  </div>
);

// 📌 등급 안내 창 — 2026-10-31 확정 A안(.claude/mockups/tier-modal/시안-등급창-A.png)을 2026-11-02 반영(운영자 "등급 안내 표기도 바꾸랬잖어").
//    탭 없이 한 화면: 내 등급 머리(엠블럼 · 이름 · 레벨 · 막대 · 「다음 등급까지 N레벨」) → 「등급 | 음성 5분 보너스」 머리 줄 한 번 → 등급 줄.
//    엠블럼 받침(둥근 상자) 없음 · 줄마다 「추가 XP」 · 영문 이름 · 가운데 점 없음 · 맨 아래 「기본 + 강화 + 등급」 계산 줄 없음.
//    지금 등급 줄은 등급색 옅은 바탕 + 왼쪽 등급색 줄, 지나온 등급은 흐리게.
//    「지난 시즌」 탭은 뺐다 — 지난 시즌은 대시보드 「기록」 판으로 옮겼다(같은 값은 한 곳에, 2026-11-02 운영자 "ㄱㄱ")
const TierModal = ({ open, onClose, level, intervalMin = 5 }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    // 뒤 화면 잠금은 전역 ScrollLock 이 맡는다 — 여기서 body 에 overflow:hidden 을 주면
    // body 가 스크롤 컨테이너가 돼 sticky(따라오는 프로필 카드)가 원래 자리로 튄다
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  // 📌 2026-11-14 닫힐 때 — PC 는 내려가며 흐려지고 폰(바텀시트)은 아래로 빠진다 · 열면 닫기 단추에 초점 · Tab 은 창 안에서만(닫히면 연 단추로)
  const { shown, leaving } = usePresence(!!open);
  const narrow = usePassNarrow();
  const boxRef = useRef(null);
  const closeRef = useRef(null);
  useFocusTrap(boxRef, !!open);
  useEffect(() => { if (open) closeRef.current?.focus({ preventScroll: true }); }, [open]);

  if (!shown) return null;
  const lv = level || 0;
  const curIdx = getTierIndex(lv);
  const cur = VOICE_TIERS[curIdx];
  const next = VOICE_TIERS[curIdx + 1] || null;
  // 막대 — 지금 등급 시작부터 다음 등급 시작까지 어디쯤(마지막 등급이면 가득)
  const pct = next ? Math.max(2, Math.min(100, Math.round(((lv - cur.min) / Math.max(1, next.min - cur.min)) * 100))) : 100;

  return (
    <div
      className={`fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-6 ${leaving ? "ux-out-bg" : ""}`}
      style={{ background: "rgba(10,10,10,0.55)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
      onClick={() => !leaving && onClose()}
    >
      <div
        ref={boxRef}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="등급 안내"
        className="relative w-full sm:max-w-lg max-h-[92dvh] sm:max-h-[86vh] overflow-hidden rounded-t-3xl sm:rounded-3xl bg-[#131313] shadow-[0_40px_90px_-30px_rgba(0,0,0,0.7)] flex flex-col"
        style={{ animation: leaving ? (narrow ? OUT_DOWN : OUT_ANIM) : "tierIn .32s cubic-bezier(0.16,1,0.3,1)" }}
      >
        <div aria-hidden className="absolute inset-0 lux-grid-bg-dark opacity-60 pointer-events-none"></div>

        {/* 머리 — 제목 · 닫기 */}
        <div className="relative z-10 shrink-0 flex items-center justify-between gap-4 px-[22px] sm:px-8 pt-6 pb-[18px] border-b border-white/[0.08]">
          <h2 className="text-[17px] font-black text-white leading-6">등급 안내</h2>
          <button
            ref={closeRef}
            onClick={() => !leaving && onClose()}
            aria-label="닫기"
            className="shrink-0 w-9 h-9 rounded-full border border-white/12 text-white/50 hover:text-white hover:border-white/30 transition-colors flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-white/50"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2"><path d={ICON_PATHS.close} strokeLinecap="round" /></svg>
          </button>
        </div>

        {/* 내 등급 — 엠블럼 · 이름 · 레벨 · 막대 · 다음 등급까지 */}
        <div className="relative z-10 shrink-0 flex items-center gap-4 px-[22px] sm:px-8 pt-5 pb-[18px] border-b border-white/[0.08]">
          <span aria-hidden className="shrink-0 w-14 h-14 flex items-center justify-center"><TierEmblem tier={cur} size={32} shine /></span>
          <div className="min-w-0 flex-1">
            <p className="flex items-baseline gap-2">
              <span className="text-[20px] font-black tracking-tight leading-6" style={tierText(cur)}>{cur.name}</span>
              <span className="text-[14px] font-black text-white/60 tabular-nums">Lv.{lv.toLocaleString()}</span>
            </p>
            <div aria-hidden className="mt-2.5 h-1.5 bg-white/[0.08]">
              <i className="block h-full" style={{ width: `${pct}%`, background: tierPaint(cur), transition: "width 0.8s cubic-bezier(0.16,1,0.3,1)" }}></i>
            </div>
            <p className="mt-2 flex justify-between gap-3 text-[12px] font-bold text-white/50 tabular-nums">
              {next ? (
                <>
                  <span><span style={tierText(next)}>{next.name}</span>까지 <b className="font-black text-white">{Math.max(0, next.min - lv).toLocaleString()}레벨</b></span>
                  <span className="font-black" style={tierText(next)}>Lv.{next.min.toLocaleString()}</span>
                </>
              ) : (
                <span className="font-black text-white">최고 등급</span>
              )}
            </p>
          </div>
        </div>

        {/* 머리 줄 한 번 — 등급 | 음성 N분 보너스 */}
        <div className="relative z-10 shrink-0 flex justify-between px-[22px] sm:px-8 pt-3.5 pb-1 text-[11px] font-extrabold text-white/35">
          <span>등급</span>
          <span>음성 {intervalMin}분 보너스</span>
        </div>

        {/* 등급 줄 — 받침 없는 엠블럼 · 이름(지금이면 「현재」) · 레벨 구간 | 보너스 */}
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto">
          {VOICE_TIERS.map((t, i) => {
            const on = i === curIdx;
            const passed = i < curIdx;
            return (
              <div
                key={t.key}
                className={`relative flex items-center gap-4 px-[22px] sm:px-8 py-3 border-b border-white/[0.06] last:border-0 ${passed ? "opacity-45" : ""}`}
                style={on ? { background: `${t.c}14` } : undefined}
              >
                {on && <span aria-hidden className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: tierPaint(t, 180) }}></span>}
                <span aria-hidden className="shrink-0 w-11 h-11 flex items-center justify-center"><TierEmblem tier={t} size={24} /></span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2">
                    <span className="text-[15px] font-black tracking-tight" style={tierText(t)}>{t.name}</span>
                    {on && (
                      <span className="inline-flex items-center h-5 px-2 rounded-full text-[10px] font-black leading-5 text-white" style={{ background: tierPaint(t) }}>현재</span>
                    )}
                  </p>
                  <p className="mt-1 text-[11px] font-bold text-white/40 tabular-nums">{tierRangeLabel(i)}</p>
                </div>
                <p className={`shrink-0 text-[16px] font-black tabular-nums ${t.bonus > 0 ? "text-white" : "text-white/30"}`}>+{t.bonus.toLocaleString()}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// 📌 음성 티어 계단 — 표 대신 '티어가 오를수록 쌓이는 계단'으로 지급량을 보여준다
const TierStairs = ({ base = 3000, intervalMin = 5 }) => {
  const vals = VOICE_TIERS.map((t) => base + t.bonus);
  const min = Math.min(...vals) - 400;
  const max = Math.max(...vals);
  return (
    <div>
      <div className="flex items-end gap-1.5 md:gap-2 h-48 md:h-56">
        {VOICE_TIERS.map((t, i) => {
          const xp = base + t.bonus;
          const hRatio = (xp - min) / (max - min);
          const top = i === VOICE_TIERS.length - 1;
          return (
            <div key={t.key} className="group relative flex-1 flex flex-col items-center justify-end h-full">
              <span className="text-[9px] md:text-[11px] font-black mb-1.5 tabular-nums text-[#8a8a8a] group-hover:text-[#131313] transition-colors">
                {(xp / 1000).toFixed(xp % 1000 ? 2 : 0).replace(/\.?0+$/, "")}k
              </span>
              <div
                className="w-full rounded-t-[5px] transition-all duration-300 group-hover:brightness-110"
                style={{
                  height: `${10 + hRatio * 86}%`,
                  background: tierPaint(t, 0),
                  opacity: top ? 1 : 0.85,
                  boxShadow: top ? `0 0 18px ${t.c}55` : "none",
                }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex gap-1.5 md:gap-2 border-t border-black/10 pt-2.5 mt-0.5">
        {VOICE_TIERS.map((t) => (
          <div key={t.key} className="flex-1 text-center min-w-0">
            <p className="text-[9px] md:text-[11px] font-black truncate" style={tierText(t)}>{t.name}</p>
            <p className="text-[8px] md:text-[10px] font-bold text-[#a3a3a3] tabular-nums mt-0.5">{t.min}+</p>
          </div>
        ))}
      </div>
      <p className="text-[10px] text-[#a3a3a3] mt-3.5 break-keep">
        음성 {intervalMin}분당 기본 지급량 위에 등급별로 더해지는 금액
      </p>
    </div>
  );
};

// 📌 시즌 설정은 lib/season.js 공용 상수 사용 (홈 티커와 단일 소스)

// 📌 랭킹 이름 옆 프로필 배지 — 최대 3개(/api/xp/leaderboard badges · 관리자 순서).
//    도트 아이콘은 16px 보다 작게 부르면 16px 로 넘쳐 그려지므로 16 으로 부른다. 높이 16px 은 이름 줄(13px 글자의 줄 높이)보다
//    낮아 배지가 있든 없든 줄 높이가 같고, shrink-0 이라 긴 이름은 이름만 줄어든다
// 📌 시상대 사진 + 아바타 테두리(낀 사람만, 2026-10-10 "랭크에 적용되는 건 이번에 바뀐 걸로") — 색 링 대신 테두리.
//    테두리가 사진 밖으로 나가는 만큼 위(paddingTop) · 아래(down 빈 칸)를 띄운다. 크기가 모바일 · sm 이상 둘이라 두 벌을 그려 하나만 보인다
//    📌 2026-11-13 순위 숫자는 단상으로 옮겼다(운영자 "시상대에 1 2 3 숫자를 박아 넣으라고" · "기존 위에 있는 숫자는 없애") — 테두리 아래 숫자 동그라미 자리는 빈 칸만
const PODIUM_PX = { first: [80, 112], rest: [56, 80] }; // 사진 지름 — 테두리 없는 시상대(w-20 · sm:w-28 / w-14 · sm:w-20)와 같다
//    sizes 를 주면 그 크기 한 벌만(폰 슬라이드 — 112 하나, 2026-11-13)
const PodiumFramed = ({ r, c, first, sizes }) =>
  (sizes || (first ? PODIUM_PX.first : PODIUM_PX.rest)).map((px, i, all) => {
    const k = frameSizeOf(px) / FRAME_GRID;
    const [u, d] = FRAME_REACH[r.avatarFrame] || [0, 0];
    const up = Math.max(0, Math.round(u * k - px / 2)), down = Math.max(0, Math.round(d * k - px / 2));
    return (
      <span key={px} className={`${all.length === 1 ? "flex" : i ? "hidden sm:flex" : "flex sm:hidden"} flex-col items-center`} style={{ paddingTop: up }}>
        <span className="relative shrink-0" style={{ width: px, height: px }}>
          <span className="block w-full h-full rounded-full overflow-hidden" style={{ boxShadow: `0 18px 36px -16px ${c}` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={r.avatar || ""} alt="" className="w-full h-full object-cover bg-[#e0e0e0]" />
          </span>
          <AvatarFrame frame={r.avatarFrame} px={px} />
        </span>
        <span aria-hidden className="block" style={{ height: down }} />
      </span>
    );
  });

const RankBadges = ({ badges }) =>
  Array.isArray(badges) && badges.length > 0 ? (
    <span className="shrink-0 inline-flex items-center gap-0.5">
      {badges.slice(0, 3).map((b, i) => (
        <span key={b.itemId || i} title={b.name} aria-label={b.name} role="img" className="inline-flex w-4 h-4">
          <ItemIcon icon={b.icon} imageUrl={b.imageUrl} type={b.type} size={16} color={b.color || itemTypeColor(b.type)} />
        </span>
      ))}
    </span>
  ) : null;

// 조회 결과에 방금 저장한 카드 테두리 · 배지 · 프로필 테두리 · 카드 배경을 지킨다 — 저장보다 먼저 떠난 조회가 옛 값으로 되돌리지 않게(keepSavedSkin · keepSavedBadges · keepSavedFrame · keepSavedScene)
// 📌 관리자 체험(테스트 사이트에서만 — Inventory applyTrial) 값이 있으면 그걸 얹는다 — trial = 관리자로 보는 중(유저 화면 · 다른 계정은 서버 값 그대로)
const keepSaved = (data, t0, skin, badge, frame, scene, trial, bar = null, pet = null, icon = null) => applyTrial(keepSavedIcons(keepSavedPet(keepSavedBar(keepSavedScene(keepSavedFrame(keepSavedBadges(keepSavedSkin(data, t0, skin), t0, badge), t0, frame), t0, scene), t0, bar), t0, pet), t0, icon), trial);

// ══ 진행 중 이벤트 판 — 대시보드 맨 아래 전체 폭(2026-10-03 "따로 새로 디자인해서 내 대시보드 아래에다가") ══
//    이벤트 글(/api/posts?category=이벤트)의 그림 · 제목 · 기간 · 남은 날. 본문 미리보기는 두지 않는다(/event 목록과 같다).
//    1장이면 가로로 넓은 한 장(그림 왼쪽 · 글 오른쪽), 2장이면 반씩, 3장이면 한 줄 셋. 폰은 전부 세로로 쌓는다.
//    모서리 · 그림자는 기준 한 벌(rounded-2xl 16px · shadow-panel 은 올렸을 때만), 바탕 흰색 + 줄 #ededed
// 그림 — 배너(bannerUrl), 없으면 본문 첫 그림(마크다운 ![](주소) · <img src>)
const EVENT_IMG_RE = /!\[[^\]]*\]\(\s*<?([^)\s>]+)>?[^)]*\)|<img[^>]+src=["']([^"']+)["']/i;
const eventImageOf = (ev) => {
  if (ev?.bannerUrl) return ev.bannerUrl;
  const m = String(ev?.content || "").match(EVENT_IMG_RE);
  return m ? m[1] || m[2] || "" : "";
};
// 남은 날 — 종료일(KST 날짜)까지. "~ 상시" · 종료일 없음은 상시, 마지막 날은 D-DAY, 3일 이하는 빨강. 읽을 수 없는 날짜면 칩 없음
const eventDdayOf = (ev) => {
  const [, endStr = ""] = String(ev?.eventPeriod || "").split("~").map((s) => s.trim());
  if (!endStr || endStr === "상시") return { label: "상시", tone: "always" };
  const m = endStr.match(/^(\d{4})\.(\d{1,2})\.(\d{1,2})/);
  if (!m) return null;
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const today = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate());
  const d = Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - today) / 86400000);
  return { label: d <= 0 ? "D-DAY" : `D-${d}`, tone: d <= 3 ? "soon" : "count" };
};
const EVENT_TAGS = new Set(["HOT", "NEW"]);
const EVENT_CHIP = { always: "bg-[#f2f2f2] text-[#5a5a5a]", soon: "bg-[#e91e3f] text-white", count: "bg-[#131313] text-white" };
const EVENT_CARD = "group bg-white border border-[#ededed] rounded-2xl overflow-hidden transition-shadow duration-300 hover:shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)] outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40";

// 그림 칸 — 그림이 있으면 꽉 차게, 없으면 들어간 면(#f2f2f2) 위 점 무늬 + 선물 아이콘(광택 · 그라데이션 그림 없이)
const EventArt = ({ src, big = false }) => (
  <div className="relative w-full aspect-[16/7] bg-[#f2f2f2] overflow-hidden">
    {src ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
    ) : (
      <div aria-hidden className="absolute inset-0 flex items-center justify-center" style={{ backgroundImage: "radial-gradient(#dcdcdc 1.5px, transparent 1.6px)", backgroundSize: "14px 14px" }}>
        <svg viewBox="0 0 24 24" className={big ? "w-10 h-10" : "w-8 h-8"} fill="none" stroke="#a3a3a3" strokeWidth="1.5">
          <path d={ICON_PATHS.gift} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    )}
  </div>
);

// 칩 줄 — 남은 날(알약) · HOT / NEW(글자, /event 목록과 같은 표기)
const EventChips = ({ ev }) => {
  const dd = eventDdayOf(ev);
  const tag = EVENT_TAGS.has(ev?.eventTag) ? ev.eventTag : "";
  if (!dd && !tag) return null;
  return (
    <div className="flex items-center gap-2 min-w-0">
      {dd && <span className={`shrink-0 inline-flex items-center h-6 px-2.5 rounded-full text-[11px] font-black tabular-nums ${EVENT_CHIP[dd.tone]}`}>{dd.label}</span>}
      {tag && <span className={`shrink-0 text-[11px] font-black tracking-[0.06em] ${tag === "HOT" ? "text-[#e91e3f]" : "text-[#131313]"}`}>{tag}</span>}
    </div>
  );
};

const EventBoard = ({ events, className = "" }) => {
  // 불러오는 중 — 한 장 자리를 미리 잡는다(늦게 뜨며 아래 · 바닥이 밀리지 않게). 0개면 판을 통째로 숨긴다
  if (Array.isArray(events) && events.length === 0) return null;
  const list = events || [];
  const head = (
    <div className="flex items-end justify-between mb-5">
      <h3 className="text-xl md:text-2xl font-black text-[#131313] tracking-tight">진행 중 이벤트</h3>
      <Link href="/event" className="text-[11px] font-bold text-[#8a8a8a] hover:text-[#e91e3f] transition-colors">전체 →</Link>
    </div>
  );
  if (!events) {
    return (
      <section className={className} aria-busy="true">
        {head}
        {/* 한 장짜리와 같은 틀 — 그림 칸(16:7, PC 는 왼쪽 7/12) + 폰은 글 칸 높이만큼 */}
        <div className="rounded-2xl bg-black/[0.03] animate-pulse flex flex-col lg:flex-row">
          <div className="w-full lg:w-7/12 aspect-[16/7]"></div>
          <div className="h-[128px] lg:hidden"></div>
        </div>
      </section>
    );
  }
  if (list.length === 1) {
    const ev = list[0];
    return (
      <section className={className}>
        {head}
        <Link href={`/event/${ev._id}`} className={`${EVENT_CARD} flex flex-col lg:flex-row`}>
          <div className="w-full lg:w-7/12 shrink-0"><EventArt src={eventImageOf(ev)} big /></div>
          <div className="min-w-0 flex-1 flex flex-col p-5 lg:p-8">
            <EventChips ev={ev} />
            <p className="mt-3 text-[18px] lg:text-[26px] font-black text-[#131313] tracking-tight leading-snug break-keep line-clamp-2 group-hover:text-[#e91e3f] transition-colors">{ev.title}</p>
            {ev.eventPeriod && <p className="mt-2 text-[12px] font-bold text-[#8a8a8a] tabular-nums">{ev.eventPeriod}</p>}
            {/* 바로 가기 표시 — 글 없이 화살표 하나(카드 전체가 링크) */}
            <span aria-hidden className="hidden lg:flex mt-auto self-end w-10 h-10 rounded-full border border-[#a3a3a3] items-center justify-center text-[#131313] transition-colors group-hover:bg-[#e91e3f] group-hover:border-[#e91e3f] group-hover:text-white">
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2"><path d={ICON_PATHS.arrowRight} strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
          </div>
        </Link>
      </section>
    );
  }
  // 2장 — 반씩(sm 부터), 3장 — 한 줄 셋(md 부터). 그보다 좁으면 세로로 쌓는다(칸이 너무 좁아 제목이 깨지지 않게)
  return (
    <section className={className}>
      {head}
      <div className={`grid grid-cols-1 gap-4 lg:gap-6 ${list.length === 2 ? "sm:grid-cols-2" : "md:grid-cols-3"}`}>
        {list.map((ev) => (
          <Link key={ev._id} href={`/event/${ev._id}`} className={`${EVENT_CARD} flex flex-col`}>
            <EventArt src={eventImageOf(ev)} />
            <div className="min-w-0 flex-1 flex flex-col p-4 lg:p-5">
              <EventChips ev={ev} />
              <p className="mt-2.5 text-[15px] lg:text-[17px] font-black text-[#131313] tracking-tight leading-snug break-keep line-clamp-2 group-hover:text-[#e91e3f] transition-colors">{ev.title}</p>
              {ev.eventPeriod && <p className="mt-1.5 text-[12px] font-bold text-[#8a8a8a] tabular-nums">{ev.eventPeriod}</p>}
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
};

// 📌 2026-10-04 로그인 전 대시보드 부품 — 프로필 카드의 빈 아바타 · 내 것(퀘스트 · 피드) 자리의 잠김 칸.
//    잠김 칸은 빈 슬롯(EmptySlot)과 같은 틀에 자물쇠만 더한다 — 로그인 단추는 프로필 카드에 하나만(같은 일을 하는 단추를 두지 않는다)
const GuestAvatar = ({ className = "" }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5">
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c0-4 3.5-6.5 8-6.5s8 2.5 8 6.5" />
  </svg>
);
const LockedSlot = () => (
  <EmptySlot>
    <span className="inline-flex items-center gap-1.5">
      <svg aria-hidden viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d={ICON_PATHS.lock} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      로그인 필요
    </span>
  </EmptySlot>
);

// 📌 2026-11-02 퀘스트 머리 「남은 시간」 — 고른 주기가 바뀌는 KST 시각(일일 자정 · 주간 월요일 0시 · 월간 1일 0시)까지.
//    30초마다 다시 센다(이 부품만 다시 그린다). 서버 그림과 어긋나지 않게 붙은 뒤부터 센다
const QuestLeft = ({ period }) => {
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  let txt = "";
  if (now) {
    const KST = 9 * 60 * 60 * 1000;
    const k = new Date(now + KST);
    const y = k.getUTCFullYear(), m = k.getUTCMonth(), d = k.getUTCDate();
    const end =
      period === "monthly" ? Date.UTC(y, m + 1, 1)
      : period === "weekly" ? Date.UTC(y, m, d + ((8 - k.getUTCDay()) % 7 || 7))
      : Date.UTC(y, m, d + 1);
    const left = Math.max(0, end - KST - now);
    const dd = Math.floor(left / 86400000), hh = Math.floor((left % 86400000) / 3600000), mm = Math.floor((left % 3600000) / 60000);
    txt = dd > 0 ? `${dd}일 ${hh}시간` : hh > 0 ? `${hh}시간 ${mm}분` : `${mm}분`;
  }
  return (
    <span title="다음 퀘스트까지" className="shrink-0 min-w-[78px] inline-flex items-center justify-end gap-1 text-[12px] font-extrabold text-[#8a8a8a] tabular-nums whitespace-nowrap">
      <svg aria-hidden viewBox="0 0 24 24" className="w-[13px] h-[13px]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
      {txt}
    </span>
  );
};

// 📌 2026-11-02 퀘스트 진행 고리 — 막대 대신(긴 수 「240,853/5,000,000 XP」가 막대 자리를 먹어 막대가 짧아졌다).
//    가운데 = 내림 % (다 하면 체크), 색 = 진행 검정 · 다 함 빨강 · 받음 회색. 폰 42 · PC 46
const QuestRing = ({ pct, done, dim }) => {
  const r = 19;
  const c = 2 * Math.PI * r;
  const col = dim ? "#d6d6d6" : done ? "#e91e3f" : "#131313";
  // 📌 2026-11-14 % → 체크로 바뀔 때 · 받았을 때 체크가 그려진다(stroke-dashoffset). 처음 그린 줄은 그대로 — 렌더 중 맞춤(한 프레임도 다 그린 체크가 먼저 보이지 않게)
  const [seen, setSeen] = useState({ done, dim });
  const [draw, setDraw] = useState(0);
  if (seen.done !== done || seen.dim !== dim) {
    if ((done && !seen.done) || (dim && !seen.dim)) setDraw(draw + 1);
    setSeen({ done, dim });
  }
  return (
    <span aria-hidden className="relative shrink-0 w-[42px] h-[42px] md:w-[46px] md:h-[46px] flex items-center justify-center">
      <svg viewBox="0 0 46 46" className="absolute inset-0 w-full h-full -rotate-90">
        <circle cx="23" cy="23" r={r} fill="none" stroke="rgba(0,0,0,0.07)" strokeWidth="4.5" />
        {pct > 0 && (
          <circle cx="23" cy="23" r={r} fill="none" stroke={col} strokeWidth="4.5" strokeLinecap="round" strokeDasharray={`${((c * pct) / 100).toFixed(1)} ${c.toFixed(1)}`} className="transition-[stroke-dasharray,stroke] duration-700" />
        )}
      </svg>
      {done ? (
        <svg viewBox="0 0 24 24" className="relative w-4 h-4" fill="none" stroke={dim ? "#a3a3a3" : "#e91e3f"} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path key={draw} d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" className={draw ? "q-check-draw" : undefined} /></svg>
      ) : (
        <span className="relative text-[11px] font-black text-[#131313] tabular-nums leading-none">{pct}%</span>
      )}
    </span>
  );
};

export default function LevelPage() {
  // 리뉴얼: 정적 안내 대신 '내 대시보드'가 첫 화면
  // 탭은 URL 이 기준 — 외부에서 /level?tab=pass 처럼 바로 들어올 수 있어야 한다.
  const searchParams = useSearchParams();
  const router = useRouter();
  const tabParam = searchParams.get("tab") || "";
  const urlTab = MAIN_TABS.some((t) => t.id === tabParam && !t.href) ? tabParam : "my";
  // 📌 탭 = 누른 탭(tabPick) → 없으면 주소(?tab=). 누르면 화면은 바로 바뀌고, 주소는 history.replaceState 로만 맞춘다.
  //    router.replace 를 쓰면 안 된다 — /level 은 정적 프리렌더라 ?tab= 이 붙은 채 새로 열면 Next 16.2.7 라우터가 첫 캐시 항목을
  //    그 주소로 잡아 두고, router.replace(?tab=…) 가 그 주소로 되돌아가 약 300초 동안 탭이 안 바뀌었다(모바일 "탭 먹통").
  //    replaceState 는 이동이 아니라 주소만 바꾸고 useSearchParams 도 따라온다(Next 문서 linking-and-navigating · Native History API).
  //    주소가 다른 길(뒤로가기 · 링크 · 옛 주소 정리)로 바뀌면 고른 값을 버리고 주소를 따른다 — 렌더 중 맞춤(이전 값과 비교)
  const [tabPick, setTabPick] = useState(null);
  const [tabSeen, setTabSeen] = useState(tabParam);
  if (tabSeen !== tabParam) {
    setTabSeen(tabParam);
    setTabPick(null);
  }
  const activeMainTab = tabPick ?? urlTab;
  const setActiveMainTab = useCallback(
    (id) => {
      // 같은 탭을 다시 눌렀을 때는 소리를 내지 않는다
      if (id !== activeMainTab) playTone(740, 0.05, "sine", 0.028);
      setTabPick(id);
      // 기본 탭도 ?tab=my 로 남긴다 — 새로고침 · 공유한 주소가 지금 탭을 그대로 연다. 다른 쿼리(가방 등)는 그대로 둔다
      const u = new URL(window.location.href);
      u.searchParams.set("tab", id);
      window.history.replaceState(null, "", u.pathname + u.search + u.hash);
    },
    [activeMainTab]
  );
  // 📌 옛 주소(?tab=arctic) 는 ARCTIC 의 제 주소 /arctic 으로 보낸다 — 찜·검색 패널 쿼리는 들고 간다
  useEffect(() => {
    if (tabParam !== "arctic") return;
    const panel = searchParams.get("panel");
    router.replace(panel ? `/arctic?panel=${panel}` : "/arctic");
  }, [tabParam, searchParams, router]);
  const [invTab, setInvTab] = useState("all");
  const [bagOpen, setBagOpen] = useState(false);
  // /profile 의 인벤토리 줄에서 ?bag=1 로 들어오면 가방을 바로 연다
  const bagParam = searchParams.get("bag");
  useEffect(() => {
    if (bagParam !== "1") return;
    setBagOpen(true);
    // 열고 나면 주소에서 bag 을 지운다 — 남겨 두면 뒤로가기나 다시 들어올 때
    // 가방이 제멋대로 다시 열린다
    const u = new URL(window.location.href);
    u.searchParams.delete("bag");
    window.history.replaceState(null, "", u.pathname + (u.search || "") + u.hash);
  }, [bagParam]);
  // 📌 2026-12-25 인벤토리 · 강화 · 업적 창과 랭킹 「출석」은 본 사이트에서 시즌 3(1/1 0시)부터 새 화면 — true 새 것 · false 예전 · null 아직 모름
  const look3 = useSeason3Look();
  // 📌 폰 LEVEL 새 판(맨 위 탭 줄 · 카드 접기) — 2026-12-31 운영자 「0시에 바뀌게」. 그 전까지는 카드 아래 아이콘 줄 그대로. 시즌 3 이 열리고 나면 예전 줄(!foldOn)은 지워도 된다
  const foldOn = look3 === true;
  const [rankMode, setRankMode] = useState("all");
  const [rankSeason, setRankSeason] = useState(0); // 0 지금 시즌 · 끝난 시즌 번호
  const [rankSeasonOpen, setRankSeasonOpen] = useState(false);
  const rankKey = rankSeason ? `${rankSeason}:${rankMode}` : rankMode; // 읽어 둔 내 순위 · 검색 결과가 지금 기준의 것인지
  const [rankPage, setRankPage] = useState(0);
  const [rankRows, setRankRows] = useState([]);
  const [rankTotal, setRankTotal] = useState(0);
  const [rankMembers, setRankMembers] = useState(0); // 2026-10-25 머리 「N명」 = 서버 사람 수 포함(API members) — rankTotal 은 쪽 넘기기용
  // 처음엔 불러오는 중으로 둔다 — 랭킹 탭을 처음 열 때 "기록이 없습니다" 가 한 번 번쩍였다가 스켈레톤으로 바뀌지 않게
  const [rankLoading, setRankLoading] = useState(true);
  const { data: session, status: authStatus } = useSession();
  // 📌 관리자 판정은 「관리자로 보는 중」(useAdminView().admin) — 「유저 화면으로 보기」를 켜 두면 같은 계정의 일반 유저와 똑같다(비공개 · 꺼진 이벤트 · 승급 미리보기 · 체험 전부)
  const { admin: isAdminUser } = useAdminView();
  const trialRef = useRef(false); // 조회 콜백(loadMe · refreshItems)이 체험 값을 얹을지 — 늘 지금 값을 읽게
  useEffect(() => { trialRef.current = isAdminUser; }, [isAdminUser]);

  // 하이드레이션 불일치 방지 — 서버/클라이언트 첫 페인트는 항상 스켈레톤으로 통일하고,
  // 마운트 후에만 세션 상태에 따라 CTA/대시보드를 가른다
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const authReady = mounted && authStatus !== "loading";
  // 📌 2026-10-04 로그인 전 — 로그인한 사람과 같은 대시보드를 잠긴 채로 그린다(아래 '내 프로필')
  const guest = authReady && !session?.user;

  // ── 내 대시보드: 실시간 데이터 (30초 폴링 + 창 포커스 시 갱신) ──
  const [me, setMe] = useState(null);          // /api/xp/me
  const [relicLvAt, setRelicLvAt] = useState(0); // 📌 유물 레벨업 효과 — 레벨이 오르면 지금 시각(RelicLayers 가 한 번 돌린다)
  const [relicXpAt, setRelicXpAt] = useState(0); // 📌 유물 「조각끼리 이어지는 연출」 — XP 를 얻으면 지금 시각(한 번 · 운영자 "XP 얻을 때의 효과")
  // 테스트 사이트(localhost)에서만 — 콘솔 __relicLevelUp() · __relicXp() 로 레벨업 효과 · XP 연출을 미리 본다
  useEffect(() => { if (["localhost", "127.0.0.1"].includes(window.location.hostname)) { window.__relicLevelUp = () => { setRelicLvAt(Date.now()); playRelicSfx("levelUp"); }; window.__relicXp = () => { setRelicXpAt(Date.now()); playRelicSfx("xp"); }; } }, []);
  // 📌 유물 전용 효과음(2026-11-13 운영자 "전용 효과음(레벨업 / 아이콘 클릭 사운드 등)") — 입었으면 카드 단추 넷 · XP · 레벨업을 유물 소리로(lib/relicSfxEngine). 크기는 상단 바 ♪
  const relicSfxRef = useRef(false);
  const [myLogs, setMyLogs] = useState(null);  // /api/xp/my-logs
  const [meLoaded, setMeLoaded] = useState(false);
  const prevXpRef = useRef(null);              // XP 증가·레벨업 감지용
  // 📌 레벨업 효과음은 내 대시보드 탭에서만 — 폴링은 랭킹 · 안내 탭에서도 돌지만 거기서는 토스트만 띄운다.
  //    prevXpRef 는 탭과 상관없이 갱신되므로 다른 탭에서 지나간 레벨업이 대시보드로 돌아왔을 때 뒤늦게 울리지 않는다
  const onDashRef = useRef(activeMainTab === "my");
  useEffect(() => { onDashRef.current = activeMainTab === "my"; }, [activeMainTab]);

  // 토스트 — XP 획득/레벨업/동기화 피드백. 📌 2026-11-14 공용 토스트(../components/Toast — ARCTIC 과 같은 틀)로.
  //    accent(보상 · 레벨업)는 빨강 체크, 실패 문장은 먹 느낌표, 그 밖은 회색 번개. 4초
  const pushToast = useCallback((msg, accent = false) => {
    showToast(msg, accent ? "ok" : toastKindOf(msg), { ms: 4000 });
  }, []);

  // 이벤트 패스 「유령 펭귄의 초대」 — 카드 아래 바로가기 띠. 열리기 전엔 여는 날만 알리고, 그 뒤엔 패스 창(EventPassModal)
  // 📌 켜짐 · 기간은 설정 문서(GET /api/event-pass?meta=1)를 따른다 — 관리 화면에서 기간을 바꾸면 띠도 같이 바뀐다.
  //    (예전엔 꺼져 있으면 띠를 숨기고 관리자만 보였다 — 아래 📌 2026-10-18 밤 결정으로 누구나. 「비공개」 칩은 관리자 미리보기에만 — 서버 adminPreview)
  const [eventPassMeta, setEventPassMeta] = useState(null); // { enabled, start, end, day, at(읽은 시각) } — 읽기 전 · 실패는 null(띠 없음)
  useEffect(() => {
    let alive = true;
    fetch("/api/event-pass?meta=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        const start = Date.parse(j?.startsAt || ""), end = Date.parse(j?.endsAt || "");
        if (!alive || !j?.ok || !Number.isFinite(start) || !Number.isFinite(end)) return;
        const d = new Date(start + 9 * 60 * 60 * 1000);
        setEventPassMeta({ enabled: !!j.enabled, start, end, day: `${d.getUTCMonth() + 1}. ${d.getUTCDate()}.`, at: Date.now(), title: String(j.title || ""), key: String(j.key || "") });
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  // 📌 2026-10-18 밤 운영자 "비공개긴 한데 이벤트 배너는 들어가지게 바꿔 · 사람들이 클릭해서 화면 보는 건 지금부터" —
  //    꺼져 있어도 · 시작 전이어도 누구나 띠가 보이고 창이 열린다(보기 전용 — 받기는 창 안에서 「10. 19. 에 열립니다」로 잠김). 끝 시각이 지나면 띠가 빠진다
  const eventPassOn = !!eventPassMeta && eventPassMeta.at < eventPassMeta.end;
  // 📌 2026-10-19 운영자 "보상 받을 수 있으면 배너에 뭐라도 띄워" — 띠 오른쪽 위 빨간 숫자(받을 단계 수 · 받기가 열렸을 때만 — 서버 claimable, 닫혀 있으면 0).
  //    읽는 때: 띠가 보일 때 한 번 · XP 가 바뀌면(30초 폴링) 1분에 한 번까지 · 창이 상태를 받을 때마다(받기 · 다시 읽기 — onCount)
  const [eventPassCount, setEventPassCount] = useState(0);
  const evCountAt = useRef(0);
  const signedIn = !!session?.user;
  const loadEventPassCount = useCallback(() => {
    if (!signedIn) return;
    evCountAt.current = Date.now();
    fetch("/api/event-pass", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => { if (j?.ok && !j.guest) setEventPassCount(Math.max(0, Number(j.claimable) || 0)); })
      .catch(() => {});
  }, [signedIn]);
  useEffect(() => {
    if (eventPassOn && Date.now() - evCountAt.current > 60_000) loadEventPassCount();
  }, [eventPassOn, loadEventPassCount, me?.xp]);

  // 📌 2026-10-23 「방구석 심야 괴담회」 — 이벤트 패스 띠 바로 아래 추첨 띠 → 그 자리 창(GoedamModal). 약속 .claude/mockups/goedam/SPEC.md
  //    띠 노출 · 배지는 GET /api/goedam?meta=1 하나(visible = 켜짐 또는 운영진 && 추첨 닫힘 전 — 서버가 센다 · tickets = 내 추첨권 수).
  //    읽는 때: 처음 한 번 · XP 가 바뀌면(30초 폴링) 1분에 한 번까지 · 창이 상태를 받을 때마다(뽑기 · 다시 읽기 — onCount)
  const [goedamMeta, setGoedamMeta] = useState(null); // { visible, end } — 읽기 전 · 실패는 null(띠 없음)
  const [goedamCount, setGoedamCount] = useState(0); // 띠 오른쪽 위 빨간 숫자 — 내 추첨권 수
  const goedamAt = useRef(0);
  const loadGoedamMeta = useCallback(() => {
    goedamAt.current = Date.now();
    fetch("/api/goedam?meta=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        const d = j?.success ? j.data : null;
        if (!d) return;
        setGoedamMeta({ visible: !!d.visible, end: Number(d.end) || 0, title: String(d.title || "") });
        setGoedamCount(Math.max(0, Math.floor(Number(d.tickets) || 0)));
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (Date.now() - goedamAt.current > 60_000) loadGoedamMeta();
  }, [loadGoedamMeta, me?.xp]);
  const goedamOn = !!goedamMeta?.visible;

  // 📌 2026-10-25 「친구 초대」 — 상시 이벤트(끝 날짜 없음) · 이벤트 창 탭(./InviteModal.js). 시안 .claude/mockups/invite/친구초대-창-시안5-보상.png
  //    탭 노출 · 숫자는 GET /api/invite?meta=1 하나(visible = 켜짐 또는 운영진 미리보기 · claimable = 받을 누적 보상 단계 수 — 서버가 센다, 디스코드 조회 없음).
  //    읽는 때: 처음 한 번 · XP 가 바뀌면(30초 폴링) 1분에 한 번까지 · 창이 상태를 받을 때마다(받기 · 코드 넣기 — onCount)
  const [inviteMeta, setInviteMeta] = useState(null); // { visible } — 읽기 전은 null · 첫 읽기 실패는 { visible: false }(탭 없음)
  const [inviteCount, setInviteCount] = useState(0); // 탭 빨간 숫자 — 받을 누적 보상 단계 수
  const inviteAt = useRef(0);
  const loadInviteMeta = useCallback(() => {
    inviteAt.current = Date.now();
    // 📌 첫 읽기가 실패(!ok · 네트워크)하면 「읽었고 안 보임」으로 둔다 — ?event=invite 바로가기가 그 자리에서 풀리게(null 로 두면 몇 분 뒤 다시 읽기에 창이 뒤늦게 뜬다).
    //    이미 받은 meta 는 실패로 덮지 않는다(잠깐의 실패로 탭이 빠지지 않게)
    const miss = () => setInviteMeta((m) => m || { visible: false });
    fetch("/api/invite?meta=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j?.ok) { miss(); return; }
        setInviteMeta({ visible: !!j.visible });
        setInviteCount(Math.max(0, Math.floor(Number(j.claimable) || 0)));
      })
      .catch(miss);
  }, []);
  useEffect(() => {
    if (Date.now() - inviteAt.current > 60_000) loadInviteMeta();
  }, [loadInviteMeta, me?.xp]);
  const inviteOn = !!inviteMeta?.visible;

  // 📌 2026-10-25 「게임 그룹 지원」(괴담회) — 이벤트 창 탭(./GoedamGroupModal.js). 약속 .claude/mockups/goedam-group/SPEC.md
  //    탭 노출 · 숫자는 GET /api/goedam/group?meta=1 하나(visible = 열림 또는 운영진 · 기간 밖이어도 내 그룹이 있으면 · n = 지원할 수 있으면 1 — 서버가 센다, 디스코드 조회 없음).
  //    읽는 때: 괴담회 · 친구 초대와 같다(처음 한 번 · XP 가 바뀌면 1분에 한 번까지 · 창이 상태를 받을 때마다 — onCount)
  const [groupMeta, setGroupMeta] = useState(null); // { visible, end } — 읽기 전 · 실패는 null(탭 없음)
  const [groupCount, setGroupCount] = useState(0); // 탭 빨간 숫자 — 지원할 수 있으면 1
  const groupAt = useRef(0);
  const loadGroupMeta = useCallback(() => {
    groupAt.current = Date.now();
    fetch("/api/goedam/group?meta=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j?.ok) return;
        // 끝 시각(탭 마감 줄) — meta 의 end(ms · 괴담회 meta 와 같은 칸). 없으면 0(마감 줄 없음)
        setGroupMeta({ visible: !!j.visible, end: Number(j.end) > 0 ? Number(j.end) : 0 });
        setGroupCount(Math.max(0, Math.floor(Number(j.n) || 0)));
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (Date.now() - groupAt.current > 60_000) loadGroupMeta();
  }, [loadGroupMeta, me?.xp]);
  const groupOn = !!groupMeta?.visible;

  // 📌 2026-12-17 크리스마스 코인(홀리 나이트) — 이벤트 창 탭 셋(./XmasCoinWindow.js — 퀘스트 · 상점 · 산타 주머니). 약속 .claude/mockups/xmas-event/SPEC.md
  //    탭 노출 · 숫자는 GET /api/event-coin?meta=1 하나(on · phase · 받을 퀘스트 수 · 새로 쌓인 코인 added — 읽을 때 서버가 기록으로 적립을 맞춘다).
  //    읽는 때: 처음 한 번 · XP 가 바뀌면(30초 폴링) 1분에 한 번까지. 새로 쌓였으면 「코인 +N」
  const [coinMeta, setCoinMeta] = useState(null); // { on, phase, endsAt, spendUntil, coinName, claimable } — 읽기 전 · 실패는 null(탭 없음)
  const [coinQuestCount, setCoinQuestCount] = useState(0);
  const coinAt = useRef(0);
  const loadCoinMeta = useCallback(() => {
    coinAt.current = Date.now();
    fetch("/api/event-coin?meta=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j?.ok) return;
        setCoinMeta({ on: !!j.on, phase: String(j.phase || ""), endsAt: Date.parse(j.endsAt || "") || 0, spendUntil: Date.parse(j.spendUntil || "") || 0, coinName: String(j.coinName || "") });
        setCoinQuestCount(Math.max(0, Math.floor(Number(j.claimable) || 0)));
        if (Number(j.added) > 0) {
          pushToast(`${j.coinName || "코인"} +${Number(j.added).toLocaleString("ko-KR")}`, true);
          loadCoinState();
        }
      })
      .catch(() => {});
  }, [pushToast]);
  useEffect(() => {
    if (Date.now() - coinAt.current > 60_000) loadCoinMeta();
  }, [loadCoinMeta, me?.xp]);
  const coinOn = !!coinMeta?.on && coinMeta.phase !== "over";

  // 📌 2026-10-24 「이벤트」 단추 — 카드 아래 띠는 이벤트마다 쌓지 않고 「이벤트」 단추 하나(운영자 "그게 앞으로 이벤트 창 버튼인걸로" ·
  //    "할로윈 컨셉이 아니라 평소에도 사용 가능한 팝업 버튼"). 누르면 이벤트 창(./EventTabs.js EventHub) 하나가 열린다 —
  //    받을 것이 있는 이벤트(빨간 숫자)부터, 그다음 끝나는 날이 가까운 순으로 첫 이벤트를 보여 주고, 창 안 탭으로 다른 이벤트로 넘어간다.
  //    창 틀은 하나라 크기 · 자리 · 탭 줄이 이벤트마다 같다(운영자 "이벤트마다 크기가 달라서 ui 가 이동하면 어쩌자는 거야").
  //    탭 순서는 연 순간에 정해 두고 닫을 때까지 그대로(받기 · 뽑기로 숫자가 바뀌어도 탭 줄이 움직이지 않게).
  //    새 이벤트 = 아래 목록에 한 줄(key · 띠 그림 · 이름 · 숫자 · 끝 시각) + EventHub 안에 그 창을 embedded · open={evTab === key} · onClose={closeEvents} 로.
  //    단추 빨간 숫자 = 이벤트마다 숫자(이벤트 패스 받을 단계 · 괴담회 추첨권)의 합
  const evItems = useMemo(() => {
    const list = [];
    // 친구 초대 — 상시라 끝 시각 없음(end 0 — 탭에 마감 줄 없음) · 탭 줄 맨 앞(아래 openEvents)
    if (inviteOn) list.push({ key: "invite", src: "/banners/invite-strip.png", label: "친구 초대", n: inviteCount, end: 0 });
    // 📌 2026-11-01 탭 이름은 설정 제목(관리 화면에서 바꾸면 탭도 같이 — 이벤트 재사용 1단계). 못 읽으면 예전 글자
    if (eventPassOn) list.push({ key: "pass", src: eventPassMeta?.key === "holy-night" ? "/xmas-event/tab-pass.png" : "/banners/event-pass-strip.png", label: eventPassMeta?.title || "유령 펭귄의 초대", n: eventPassCount, end: eventPassMeta?.end || 0 });
    // 크리스마스 코인 — 퀘스트는 적립 끝까지, 상점 · 주머니는 사용 끝까지(마감 줄)
    if (coinOn) {
      list.push({ key: "xq", src: "/xmas-event/tab-quest.png", label: "산타의 리스트", n: coinQuestCount, end: coinMeta.endsAt });
      list.push({ key: "xs", src: "/xmas-event/tab-shop.png", label: "크리스마스 상점", n: 0, end: coinMeta.spendUntil });
      list.push({ key: "xb", src: "/xmas-event/tab-pouch.png", label: "산타 주머니", n: 0, end: coinMeta.spendUntil });
    }
    if (goedamOn) list.push({ key: "goedam", src: "/banners/goedam-strip.png", label: goedamMeta?.title || "방구석 심야 괴담회", n: goedamCount, end: goedamMeta?.end || 0 });
    // 게임 그룹 지원 — 괴담회 띠 그림 그대로
    if (groupOn) list.push({ key: "group", src: "/banners/goedam-strip.png", label: "게임 그룹 지원", n: groupCount, end: groupMeta?.end || 0 });
    return list;
  }, [inviteOn, inviteCount, eventPassOn, eventPassCount, eventPassMeta?.end, eventPassMeta?.title, eventPassMeta?.key, coinOn, coinQuestCount, coinMeta?.endsAt, coinMeta?.spendUntil, goedamOn, goedamCount, goedamMeta?.end, goedamMeta?.title, groupOn, groupCount, groupMeta?.end]);
  const evTotal = evItems.reduce((a, e) => a + (e.n > 0 ? e.n : 0), 0);
  const [evTab, setEvTab] = useState(null); // 열린 이벤트 key — null 이면 닫힘
  const [evOrder, setEvOrder] = useState([]); // 연 순간의 탭 순서(key)
  const openEvents = useCallback(() => {
    const endOf = (e) => (e.end > 0 ? e.end : Number.MAX_SAFE_INTEGER);
    const sorted = [...evItems].sort((a, b) => Number(b.n > 0) - Number(a.n > 0) || endOf(a) - endOf(b)).map((e) => e.key);
    if (!sorted.length) return;
    // 📌 2026-10-25 운영자 — 친구 초대(상시) 탭은 탭 줄 맨 앞에 고정. 처음 여는 탭은 그대로(받을 것 → 마감이 가까운 순의 첫째)
    const order = sorted.includes("invite") ? ["invite", ...sorted.filter((k) => k !== "invite")] : sorted;
    playTone(660, 0.06, "sine", 0.03);
    setEvOrder(order);
    setEvTab(sorted[0]);
  }, [evItems]);
  const pickEvent = useCallback((key) => {
    playTone(620, 0.04, "sine", 0.025);
    setEvTab(key);
  }, []);
  // 📌 2026-12-20 이벤트 팝업(./EventPopup) 배너 → 그 탭으로 바로 연다(탭 순서는 openEvents 와 같은 셈)
  const openEventKey = useCallback((key) => {
    if (!evItems.some((e) => e.key === key)) return openEvents();
    const endOf = (e) => (e.end > 0 ? e.end : Number.MAX_SAFE_INTEGER);
    const sorted = [...evItems].sort((a, b) => Number(b.n > 0) - Number(a.n > 0) || endOf(a) - endOf(b)).map((e) => e.key);
    playTone(660, 0.06, "sine", 0.03);
    setEvOrder(sorted.includes("invite") ? ["invite", ...sorted.filter((k) => k !== "invite")] : sorted);
    setEvTab(key);
  }, [evItems, openEvents]);
  // 📌 「이벤트」 단추 한 벌 — 폰은 카드 바로 아래(전체 폭), PC 는 2026-10-25 운영자 "카드 아래 말고 현황 - 퀘스트 사이에 넣자 · 길게 해서 · 모바일은 그대로"로
  //    오른쪽 칸 맨 위 [이벤트 띠 | XP 테이블] 줄(탭 줄은 뺐다 — 아래 「PC 맨 위 한 줄」). 자리 class 만 다르게 두 번 그린다
  //    📌 PC 는 먹색 · 그림자 없음(운영자 같은 날 "그리고 검은색으로 바꿔" · "뒤에 그림자 빼면 어때?"). 폰은 검은 카드 바로 아래라 흰 반투명 그대로(먹이면 카드와 붙어 보인다 — 10/24 "검은색 좀 구린데")
  const eventBtn = (place, ink = false) => (
    <button
      type="button"
      onClick={openEvents}
      aria-haspopup="dialog"
      aria-label={evTotal > 0 ? `이벤트 · ${evTotal}` : "이벤트"}
      className={`group relative z-10 ${place} w-full items-center gap-3 h-14 pl-5 pr-4 rounded-2xl ${ink ? "bg-[#131313] hover:bg-[#1f1f1f] text-white" : "bg-white/70 backdrop-blur-xl text-[#131313] shadow-[0_0_0_1px_rgba(0,0,0,0.06),0_6px_18px_-10px_rgba(0,0,0,0.12)]"} transition-[transform,background-color] hover:-translate-y-px outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40`}
    >
      <svg aria-hidden viewBox="0 0 24 24" className={`w-5 h-5 shrink-0 ${ink ? "text-[#ff5c77]" : "text-[#e91e3f]"}`} fill="none" stroke="currentColor" strokeWidth="1.8"><path d={ICON_PATHS.gift} strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span className="text-[15px] font-black tracking-tight">이벤트</span>
      <NewBadge k="event" className="-ml-1" />
      <span className="ml-auto flex items-center gap-2.5">
        {/* 받을 것 있음 — 숫자 대신 빨간 점(2026-11-05 운영자 "왜 빨간 점으로 표현 안 하냐") */}
        {evTotal > 0 && <span aria-hidden className="ux-pop shrink-0 w-2 h-2 rounded-full bg-[#e91e3f]"></span>}
        <svg aria-hidden viewBox="0 0 24 24" className={`w-4 h-4 transition-colors ${ink ? "text-white/45 group-hover:text-white" : "text-[#a3a3a3] group-hover:text-[#131313]"}`} fill="none" stroke="currentColor" strokeWidth="2.4"><path d={ICON_PATHS.chevronRight} strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
    </button>
  );
  // 📌 핫타임 진행도 창(./HotTime.js) — 카드 아래 핫타임 띠로 연다. 여닫는 소리는 이벤트 창과 같다
  const [hotOpen, setHotOpen] = useState(false);
  const openHot = useCallback(() => {
    playTone(660, 0.06, "sine", 0.03);
    setHotOpen(true);
  }, []);
  const closeHot = useCallback(() => {
    setHotOpen(false);
    playTone(659.25, 0.06, "sine", 0.025);
    setTimeout(() => playTone(440, 0.08, "sine", 0.025), 90);
  }, []);
  // 닫는 소리 — 시즌 패스 창과 같다
  const closeEvents = useCallback(() => {
    setEvTab(null);
    playTone(659.25, 0.06, "sine", 0.025);
    setTimeout(() => playTone(440, 0.08, "sine", 0.025), 90);
  }, []);
  const [evLocked, setEvLocked] = useState(false); // 괴담회 뽑기 연출 중 — 다른 탭을 잠근다(GoedamModal onBusy)
  const evTabs = useMemo(() => ({
    items: evOrder.map((k) => evItems.find((e) => e.key === k)).filter(Boolean),
    active: evTab,
    onPick: pickEvent,
    locked: evLocked,
  }), [evOrder, evItems, evTab, pickEvent, evLocked]);

  // 📌 게임 그룹 참여 링크(/level?gg=CODE — ./GoedamGroupModal.js 「링크 복사」) — 이벤트 창을 「게임 그룹 지원」 탭으로 열고 코드를 그 창에 넘긴다(그 그룹 미리보기).
  //    주소에서 gg 는 바로 걷는다(새로 고침 · 뒤로가기에 다시 안 열리게 — ?bag=1 과 같은 replaceState, router.replace 는 위 setActiveMainTab 까닭으로 쓰지 않는다).
  //    탭은 group meta 를 받은 뒤에 연다(보이는 이벤트일 때만). 탭 순서는 「이벤트」 단추(openEvents)와 같은 셈이고, 그 뒤에 meta 가 온 이벤트는 줄 끝에 붙인다
  const ggParam = searchParams.get("gg") || "";
  const [ggSeen, setGgSeen] = useState(""); // 마지막으로 본 gg 값(렌더 중 맞춤)
  const [ggCode, setGgCode] = useState(""); // 그룹 창에 넘길 코드
  const [ggOpened, setGgOpened] = useState(""); // 이벤트 창을 이미 연 코드
  const [ggFill, setGgFill] = useState(false); // 링크로 연 이벤트 창 — 늦게 온 이벤트 탭을 줄 끝에 붙인다
  if (ggParam !== ggSeen) {
    setGgSeen(ggParam);
    const c = ggParam.toUpperCase().replace(/[\s-]+/g, "").slice(0, 6);
    if (c) {
      setGgCode(c);
      setGgOpened("");
    }
  }
  if (ggCode && ggOpened !== ggCode && groupMeta) {
    setGgOpened(ggCode);
    if (groupMeta.visible) {
      const endOf = (e) => (e.end > 0 ? e.end : Number.MAX_SAFE_INTEGER);
      const sorted = [...evItems].sort((a, b) => Number(b.n > 0) - Number(a.n > 0) || endOf(a) - endOf(b)).map((e) => e.key);
      setEvOrder(sorted.includes("invite") ? ["invite", ...sorted.filter((k) => k !== "invite")] : sorted);
      setEvTab("group");
      setGgFill(true);
    }
  }
  if (ggFill) {
    const miss = evTab ? evItems.map((e) => e.key).filter((k) => !evOrder.includes(k)) : [];
    if (!evTab) setGgFill(false);
    else if (miss.length) setEvOrder([...evOrder, ...miss]);
  }
  useEffect(() => {
    if (!ggParam) return;
    const u = new URL(window.location.href);
    u.searchParams.delete("gg");
    window.history.replaceState(null, "", u.pathname + (u.search || "") + u.hash);
  }, [ggParam]);

  // 📌 2026-10-25 이벤트 바로가기(/level?event=invite — /event 목록 「친구 초대」 배너) — 이벤트 창을 그 탭으로 한 번 연다. ?gg 와 같은 결:
  //    탭은 그 이벤트 meta 를 받은 뒤(evItems 에 들어온 뒤)에 열고(안 보이는 이벤트면 열지 않는다), 주소의 event 는 바로 걷는다(replaceState — router.replace 는 위 setActiveMainTab 까닭으로 쓰지 않는다).
  //    탭 순서는 「이벤트」 단추(openEvents)와 같은 셈 · 그 뒤에 meta 가 온 이벤트 탭은 줄 끝에(위 ggFill)
  const evParam = searchParams.get("event") || "";
  const [evPopSkip] = useState(() => !!evParam); // 이벤트 바로가기(?event=)로 들어온 접속은 이벤트 팝업을 띄우지 않는다
  const evLinkMeta = { invite: inviteMeta, pass: eventPassMeta, goedam: goedamMeta, group: groupMeta }; // key → 읽기 전이면 null(친구 초대는 첫 읽기 실패면 { visible: false })
  // 크리스마스 코인 탭 셋(?event=xq · xs · xb) — 코인 meta 하나로 연다
  evLinkMeta.xq = evLinkMeta.xs = evLinkMeta.xb = coinMeta;
  const [evLinkSeen, setEvLinkSeen] = useState(""); // 마지막으로 본 event 값(렌더 중 맞춤)
  const [evLink, setEvLink] = useState(""); // 열 탭 key — 열었거나 안 보이는 이벤트면 비운다
  if (evParam !== evLinkSeen) {
    setEvLinkSeen(evParam);
    if (Object.prototype.hasOwnProperty.call(evLinkMeta, evParam)) setEvLink(evParam);
  }
  // 📌 meta 를 한 번이라도 읽으면(실패로 { visible: false } 인 것도) 바로가기를 푼다 — 안 보이는 이벤트면 열지 않고 비우기만(나중 다시 읽기에 뒤늦게 안 뜨게)
  if (evLink && evLinkMeta[evLink]) {
    setEvLink("");
    if (evItems.some((e) => e.key === evLink)) {
      const endOf = (e) => (e.end > 0 ? e.end : Number.MAX_SAFE_INTEGER);
      const sorted = [...evItems].sort((a, b) => Number(b.n > 0) - Number(a.n > 0) || endOf(a) - endOf(b)).map((e) => e.key);
      setEvOrder(sorted.includes("invite") ? ["invite", ...sorted.filter((k) => k !== "invite")] : sorted);
      setEvTab(evLink);
      setGgFill(true);
    }
  }
  useEffect(() => {
    if (!evParam) return;
    const u = new URL(window.location.href);
    u.searchParams.delete("event");
    window.history.replaceState(null, "", u.pathname + (u.search || "") + u.hash);
  }, [evParam]);

  // 퀘스트 — XP 가 바뀔 때(30초마다 확인 · pollMe) 함께 읽어 진행도가 찬다. XP 없이 오른 진행도는 늦어도 5분 안에
  const [quests, setQuests] = useState(null);
  const [questErr, setQuestErr] = useState(false); // 📌 2026-11-14 퀘스트를 못 읽었다(목록이 아직 없을 때만 실패 칸)
  const [questPeriod, setQuestPeriod] = useState("daily");
  const [questFx, setQuestFx] = useState(false); // 주기 탭을 한 번이라도 바꿨다 — 그 뒤부터 목록이 바뀔 때 ux-fade(처음 그림은 그대로)
  const [tierOpen, setTierOpen] = useState(false);   // 등급 안내 모달
  const [myItems, setMyItems] = useState(null);      // 보유 아이템 (디스코드 역할 대조)
  const [claiming, setClaiming] = useState("");
  // 📌 2026-11-14 받기 · 바꾸기 중인 키(퀘스트 id · rr:id · all) — 같은 키 요청은 끝날 때까지 다시 보내지 않는다(빠른 두 번 누름)
  const questBusyRef = useRef(new Set());
  const [pass, setPass] = useState(null);           // /api/pass — 시즌 패스 상태 (비활성/비로그인이면 null)
  const [passBusy, setPassBusy] = useState("");      // 수령·해금 진행 중 키 ("t2:free" / "unlock") — 티어는 인덱스가 아니라 tid 로 잡는다
  const skinSavedRef = useRef({ at: 0, v: "" });      // 마지막 카드 스킨 저장 — 그 전에 떠난 조회가 옛 스킨으로 되돌리지 않게(keepSavedSkin)
  const badgeSavedRef = useRef({ at: 0, v: [] });     // 마지막 배지 저장 — 같은 이유(keepSavedBadges)
  const frameSavedRef = useRef({ at: 0, v: "" });     // 마지막 아바타 테두리 저장 — 같은 이유(keepSavedFrame)
  const barSavedRef = useRef({ at: 0, v: null });    // 마지막 레벨 막대 저장 — 같은 이유(keepSavedBar · 2026-10-31)
  const iconSavedRef = useRef({ at: 0, v: null });   // 마지막 카드 단추 아이콘 저장 — 같은 이유(keepSavedIcons · 2026-12-17)
  const gearSavedRef = useRef({ at: 0, v: null, lv: {} }); // 마지막 장착 · 아이템 강화 — 같은 이유(keepSavedGear · 2026-12-27)
  const petSavedRef = useRef({ at: 0, v: null });    // 마지막 펫 착용 — 같은 이유(keepSavedPet · 2026-11-07)
  const sceneSavedRef = useRef({ at: 0, v: "" });     // 마지막 카드 배경 저장 — 같은 이유(keepSavedScene)
  const questSavedRef = useRef(0);                    // 마지막 퀘스트 받기 · 바꾸기 응답을 그린 시각 — 그 전에 떠난 조회가 옛 목록 · 옛 바꾸기 횟수로 되돌리지 않게(applyQuests)

  // 📌 퀘스트 받기 · 바꾸기 응답을 그린다 — 그린 시각을 적어 두고, 그보다 먼저 떠난 조회(30초 폴링 · 창 포커스 loadMe)는 퀘스트를 덮지 않는다.
  //    (2026-10-11 바꾸기 직후 남은 무료 횟수가 한 번 옛 값으로 보이던 것 — 누르기 전에 떠난 조회가 응답 뒤에 도착해 바꾸기 전 rr 로 덮었다)
  const applyQuests = useCallback((data) => {
    questSavedRef.current = Date.now();
    setQuests(data);
  }, []);

  // 📌 2026-11-14 운영자 "퀘스트 깼을 때 실시간으로 반영" — 30초 확인(pollMe)이 내 정보가 그대로여도 퀘스트는 따로 읽는다.
  //    반응 · 답글 · 명령어 · 음성 입장처럼 XP 없이 오르는 진행도가 5분 전부 읽기를 기다리지 않게. 봇은 활동 수를 20초마다 모아 쓰므로
  //    XP 변화로 전부 읽은 직후 한 박자 늦게 들어온 진행도도 다음 30초에 따라잡는다.
  //    서버 호출 줄임(3092f50)을 지키려고 이 주기 퀘스트를 다 깼거나 받았으면 읽지 않는다(다음 주기는 5분 전부 읽기가 가져온다)
  const questsRef = useRef(null);
  useEffect(() => { questsRef.current = quests; }, [quests]);
  const pollQuests = useCallback(async () => {
    const list = questsRef.current?.quests;
    if (list && !list.some((q) => !q.done && !q.claimed)) return;
    const t0 = Date.now();
    const j = await fetch("/api/xp/quests", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    if (j?.success && t0 >= questSavedRef.current) { setQuests(j.data); setQuestErr(false); }
  }, []);
  // 📌 2026-11-14 퀘스트를 깬 순간 알림 — 새로 읽은 목록에서 막 깸(done)이 된 줄만. 처음 받은 목록 · 이미 받은 줄은 알리지 않는다
  //    (획득 피드는 받은 XP · 빙옥만 한 건씩 — 깸 자체는 피드가 아니라 알림으로)
  const questDoneRef = useRef(null);
  // 📌 2026-12-31 미뤄 둔 완료 알림 — 영상 · 프롤로그가 걷힐 때(opening-off) 지금 목록으로 한 번 더 견준다(quietEnd).
  //    그동안 도착한 목록에 열린 퀘스트가 하나도 안 남으면 pollQuests 가 다시 읽지 않아, 다음 전부 읽기(5분)까지 알림이 밀렸다
  const [quietEnd, setQuietEnd] = useState(0);
  useEffect(() => {
    const onOff = () => setQuietEnd((n) => n + 1);
    window.addEventListener("opening-off", onOff);
    return () => window.removeEventListener("opening-off", onOff);
  }, []);
  useEffect(() => {
    const list = quests?.quests;
    if (!list) { questDoneRef.current = null; return; }
    const prev = questDoneRef.current;
    // 시즌 3 시작 영상 · 항해 프롤로그가 떠 있으면 알리지 않고 기준도 그대로 둔다 — 걷힌 뒤 다음 목록에서 알린다(아래 applyMe 와 같은 까닭)
    if (prev && filmBusy()) return;
    questDoneRef.current = new Set(list.filter((q) => q.done).map((q) => q.id));
    if (!prev) return;
    const fresh = list.filter((q) => q.done && !q.claimed && !prev.has(q.id));
    if (!fresh.length) return;
    pushToast(fresh.length === 1 ? `퀘스트 「${fresh[0].name}」 완료` : `퀘스트 ${fresh.length}개 완료`, true);
    sfxQuestDone();
  }, [quests, pushToast, quietEnd]);

  const lastFullRef = useRef(0);  // 마지막으로 전부 읽은 시각
  const meSigRef = useRef("");    // 마지막으로 그린 내 정보의 XP · 레벨 · 빙옥 · 출석 · 음성(meSigOf)
  const applyMe = useCallback((meRes, t0) => {
    const d = keepSaved(meRes.data, t0, skinSavedRef.current, badgeSavedRef.current, frameSavedRef.current, sceneSavedRef.current, trialRef.current, barSavedRef.current, petSavedRef.current, iconSavedRef.current);
    // 📌 2026-12-31 시즌 3 시작 영상 · 항해 프롤로그가 떠 있으면(filmBusy) 알리지 않고 기준(prevXpRef)도 그대로 둔다 — 걷힌 뒤 첫 읽기가 그사이 얻은 것을 한 번에 알린다.
    //    주기 읽기는 그동안 쉬므로(useVisiblePoll film) 여기 닿는 건 뜨기 직전에 떠난 읽기뿐이다(항해에서 나오며 부른 것 등)
    const quiet = filmBusy() && !!prevXpRef.current;
    const prev = quiet ? null : prevXpRef.current;
    if (prev && d.xp > prev.xp) { pushToast(`+${(d.xp - prev.xp).toLocaleString()} XP 획득`); if (!d.relic) sfxXp(); else if (d.level === prev.level) { playRelicSfx("xp"); setRelicXpAt(Date.now()); } }
    if (prev && d.level > prev.level) { pushToast(`레벨 업! Lv.${prev.level} → Lv.${d.level}`, true); if (onDashRef.current) { if (d.relic) playRelicSfx("levelUp"); else sfxLevelUp(); } if (d.relic) setRelicLvAt(Date.now()); }
    if (!quiet) prevXpRef.current = d;
    meSigRef.current = meSigOf(meRes.data);
    setMe(d);
  }, [pushToast]);

  // 📌 2026-12-28 「+N 패스 XP」 — 퀘스트 줄 · 받기 알림 · 획득 피드(시즌 3 부터, 서버가 pass.gain 을 줄 때만). 계산은 lib/passXp 한 곳
  const passPlusRef = useRef(null);
  const passRetryRef = useRef(false); // 부스터 확인 실패 — 다음 30초 주기에 패스만 다시 읽는다(5분 전부 읽기를 기다리지 않게)
  const applyPass = useCallback((passRes) => {
    // 로그아웃(401·403) 처럼 서버가 명시적으로 거부했을 때만 비운다.
    // 500 도 { success:false } 인 정상 JSON 이라 본문만 보면 일시 장애와 구분되지 않는다 —
    // 한 번 끊겼다고 패스 탭이 통째로 사라지면 안 되므로 상태 코드로 갈라 본다.
    if (passRes?.body?.success) {
      passRetryRef.current = !!passRes.body.boosterUnknown;
      setPass((cur) => mergePass(cur, passRes.body));
    } else if (passRes && (passRes.status === 401 || passRes.status === 403)) {
      passRetryRef.current = false;
      setPass(null);
    }
  }, []);

  const loadMe = useCallback(async () => {
    try {
      const t0 = Date.now();
      lastFullRef.current = t0;
      const [meRes, logRes, qRes, itemRes, passRes] = await Promise.all([
        fetch("/api/xp/me", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/xp/my-logs", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/xp/quests", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
        fetch("/api/shop/my-items", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
        // 패스도 같이 읽는다 — 봇이 XP 를 넣어 티어가 오르면 화면도 따라 오른다(pollMe 가 XP 변화를 보고 이 전부 읽기를 부른다)
        fetchPass(),
      ]);
      applyPass(passRes);
      if (meRes?.success) applyMe(meRes, t0);
      if (logRes?.success) setMyLogs(logRes.data);
      if (qRes?.success && t0 >= questSavedRef.current) setQuests(qRes.data);
      setQuestErr(!qRes?.success);
      if (itemRes?.success) setMyItems((cur) => mergeMyItems(cur, keepSavedGear(keepSaved(itemRes.data, t0, skinSavedRef.current, badgeSavedRef.current, frameSavedRef.current, sceneSavedRef.current, trialRef.current, barSavedRef.current, petSavedRef.current, iconSavedRef.current), t0, gearSavedRef.current)));
    } catch {
      setQuestErr(true);
    }
    setMeLoaded(true);
  }, [applyMe, applyPass]);
  // 📌 2026-11-14 퀘스트 실패 칸의 「다시」 — 퀘스트만 다시 읽는다(읽는 동안은 실패 칸 대신 빈 자리)
  const retryQuests = useCallback(() => {
    playTone(620, 0.04, "sine", 0.025);
    setQuestErr(false);
    const t0 = Date.now();
    fetch("/api/xp/quests", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j?.success) { setQuestErr(true); return; }
        if (t0 >= questSavedRef.current) setQuests(j.data);
      })
      .catch(() => setQuestErr(true));
  }, []);
  // 📌 30초 주기 — 내 정보만 읽고, XP · 레벨 · 빙옥 · 출석 · 음성이 바뀌었거나 5분이 지났을 때만 전부 읽는다(예전엔 30초마다 API 다섯 개를 다).
  //    XP 알림 · 획득 피드는 XP 가 바뀔 때 함께 오므로 예전과 같은 박자다
  const pollMe = useCallback(async () => {
    if (Date.now() - lastFullRef.current >= ME_FULL_MS) return loadMe();
    const t0 = Date.now();
    const meRes = await fetch("/api/xp/me", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    if (!meRes?.success) return;
    if (meSigOf(meRes.data) !== meSigRef.current) return loadMe();
    applyMe(meRes, t0);
    if (passRetryRef.current) applyPass(await fetchPass());
    await pollQuests();
  }, [loadMe, applyMe, applyPass, pollQuests]);

  // 📌 가방을 열 때 보유 목록만 새로 읽는다 — 30초 폴링을 기다리면 방금 받은 것이 안 보이거나,
  //    직전 조회가 실패했을 때 빈 가방이 새로고침 전까지 남는다
  const refreshItems = useCallback(() => {
    const t0 = Date.now();
    fetch("/api/shop/my-items", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (d?.success) setMyItems((cur) => mergeMyItems(cur, keepSavedGear(keepSaved(d.data, t0, skinSavedRef.current, badgeSavedRef.current, frameSavedRef.current, sceneSavedRef.current, trialRef.current, barSavedRef.current, petSavedRef.current, iconSavedRef.current), t0, gearSavedRef.current))); })
      .catch(() => {});
  }, []);

  // 보상 수령 — 서버가 진행도를 다시 세고 중복을 막는다. 결과는 토스트+효과음으로 알린다.
  const claimQuest = useCallback(async (q) => {
    const key = q.id;
    if (questBusyRef.current.has(key) || questBusyRef.current.has("all")) return;
    questBusyRef.current.add(key);
    setClaiming(key);
    try {
      const res = await fetch("/api/xp/quests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questId: q.id }),
      }).then((r) => r.json());

      if (res?.success) {
        applyQuests(res.data);
        // 화면에 적힌 값은 등록한 값이다 — 퀘스트 보너스(아이템)가 붙으면 다르므로 실제 지급액은 서버가 돌려준 claimed 를 쓴다
        const got = res.data?.claimed;
        const gotXp = Number(got?.amount ?? q.rewardXp) || 0;
        const gotPoint = Number(got?.point) || 0;
        const parts = [];
        if (gotXp > 0) parts.push(`+${gotXp.toLocaleString()} XP`);
        if (gotPoint > 0) parts.push(`+${gotPoint.toLocaleString()} 빙옥`);
        const plus = passPlusRef.current?.(q.period) || 0;
        if (plus > 0) {
          parts.push(`+${plus.toLocaleString()} 패스 XP`);
          fetchPass().then(applyPass);
        }
        pushToast(parts.length ? `${q.name} 보상 ${parts.join(", ")} 수령` : `${q.name} 보상 수령`, true);
        sfxLevelUp();
      } else {
        pushToast(res?.error || "수령하지 못했습니다.");
        sfxNo();
        // 서버 상태와 어긋났을 수 있으니 다시 맞춘다
        loadMe();
      }
    } catch {
      pushToast("네트워크 오류로 수령하지 못했습니다.");
      sfxNo();
    }
    questBusyRef.current.delete(key);
    // 그 사이 다른 받기가 시작됐으면 그 표시는 지우지 않는다 — 내 키일 때만 푼다(패스 받기와 같다)
    setClaiming((k) => (k === key ? "" : k));
  }, [pushToast, loadMe, applyQuests, applyPass]);

  // 📌 퀘스트 바꾸기(리롤 — 2026-10-11 "네가 판단해서 넣어 봐") — 아직 달성하지 않은 퀘스트 한 자리를 그 주기 후보 중 다음 것으로(주기마다 정한 횟수 · 무료).
  //    규칙 · 저장은 서버(lib/questKinds.js "바꾸기"). 테스트 사이트는 저장하지 않고 바뀐 모습만(dry — 새로 고치면 원래대로).
  //    바뀐 줄은 잠깐 옅은 노랑으로 비춘다(rerolled) · 효과음 + 토스트 "옛 이름 → 새 이름"
  const [rerolled, setRerolled] = useState("");
  // expected — 화면이 보여 준 값(무료면 0 · 유료면 칩의 빙옥 N). 서버는 이 값이 지금 값과 같을 때만 뺀다(다르면 409 PRICE_CHANGED — 새 상태로 칩이 다시 그려진다)
  const rerollQuest = useCallback(async (q, expected = 0) => {
    const key = `rr:${q.id}`;
    if (questBusyRef.current.has(key)) return;
    questBusyRef.current.add(key);
    setClaiming(key);
    const t0 = Date.now();
    try {
      const res = await fetch("/api/xp/quests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reroll: q.id, expectedPoint: Math.max(0, Number(expected) || 0) }),
      }).then((r) => r.json());
      // 바꾸기 아이콘이 한 바퀴는 돌고 바뀌게(응답이 빨라도 0.6초 — 11/14 운영자 "빙글빙글 애니메이션")
      const wait = 600 - (Date.now() - t0);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      if (res?.data?.quests) applyQuests(res.data);
      const rr = res?.data?.rerolled;
      if (res?.success && rr) {
        playTone(587.33, 0.07, "triangle", 0.03);
        setTimeout(() => playTone(880, 0.1, "triangle", 0.03), 80);
        const cost = Math.max(0, Number(rr.cost) || 0);
        pushToast(`${rr.from?.name || q.name} → ${rr.to?.name || "새 퀘스트"}${cost > 0 ? ` · 빙옥 −${cost}` : ""}${rr.dry ? " (테스트 사이트 · 저장 안 됨)" : ""}`, true);
        if (cost > 0 && !rr.dry) loadMe(); // 빙옥 잔액을 다시 읽는다
        setRerolled(rr.to?.id || "");
        setTimeout(() => setRerolled((v) => (v === rr.to?.id ? "" : v)), 1400);
      } else {
        pushToast(res?.error || "퀘스트를 바꾸지 못했습니다.");
        sfxNo();
      }
    } catch {
      pushToast("네트워크 오류로 바꾸지 못했습니다.");
      sfxNo();
    }
    questBusyRef.current.delete(key);
    setClaiming((k) => (k === key ? "" : k));
  }, [pushToast, loadMe, applyQuests]);

  // 📌 퀘스트 모두 받기 — 지금 받을 수 있는 퀘스트 전부(일일 · 주간 · 월간). 서버가 퀘스트마다 한 건 수령과 같은 처리를 한다.
  //    누르는 동안 claiming "all" 로 모든 받기 단추를 잠근다. 결과는 합계 토스트 + 효과음, 못 받은 게 있으면 한 줄 더
  const claimAllQuests = useCallback(async () => {
    if (questBusyRef.current.has("all")) return;
    if (questBusyRef.current.size) { sfxNo(); return; } // 한 줄 받기 · 바꾸기가 도는 중이면 기다린다
    questBusyRef.current.add("all");
    setClaiming("all");
    try {
      const res = await fetch("/api/xp/quests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      }).then((r) => r.json());

      const sum = res?.data?.claimedAll;
      if (res?.data?.quests) applyQuests(res.data);
      if (res?.success && sum) {
        const parts = [];
        if (sum.xp > 0) parts.push(`+${sum.xp.toLocaleString()} XP`);
        if (sum.point > 0) parts.push(`+${sum.point.toLocaleString()} 빙옥`);
        const plus = passPlusRef.current ? sum.items.reduce((a, x) => a + passPlusRef.current(x.period), 0) : 0;
        if (plus > 0) {
          parts.push(`+${plus.toLocaleString()} 패스 XP`);
          fetchPass().then(applyPass);
        }
        pushToast(`퀘스트 ${sum.items.length}개 보상${parts.length ? ` ${parts.join(", ")}` : ""} 수령`, true);
        sfxLevelUp();
        if (sum.failed?.length) pushToast(`${sum.failed.length}개는 받지 못했습니다 · ${sum.failed[0].error}`);
      } else {
        pushToast(res?.error || "수령하지 못했습니다.");
        sfxNo();
        loadMe();
      }
    } catch {
      pushToast("네트워크 오류로 수령하지 못했습니다.");
      sfxNo();
    }
    questBusyRef.current.delete("all");
    setClaiming((k) => (k === "all" ? "" : k));
  }, [pushToast, loadMe, applyQuests, applyPass]);

  // 시즌 패스 수령 — 진행도·중복은 서버가 다시 판정한다. 클라이언트 상태는 근거가 아니다.
  // 티어는 tid(안정 식별자)로 지목한다 — 시즌 도중 티어가 추가되면 인덱스가 밀려 엉뚱한 보상을 받게 된다
  const claimPass = useCallback(async (tid, track) => {
    const busyKey = `${tid}:${track}`;
    setPassBusy(busyKey);
    try {
      const res = await fetch("/api/pass/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tid, track }),
      }).then((r) => r.json());

      if (res?.success) {
        // 한 칸(트랙)의 보상을 한꺼번에 받는다 — 문구는 서버가 개수 · 일부 실패까지 담아 준다
        pushToast(res.message || "보상 수령", true);
        sfxLevelUp();
      } else {
        pushToast(res?.message || "수령하지 못했습니다.");
        sfxNo();
      }
    } catch {
      pushToast("네트워크 오류로 수령하지 못했습니다.");
      sfxNo();
    }
    // 성공이든 실패든 서버 상태로 다시 맞춘다 (수령 기록이 어긋난 채 남으면 안 된다).
    // 재조회가 끝난 뒤에 버튼을 풀어야 낡은 claimable 로 한 번 더 눌리지 않는다.
    await loadMe();
    // 다른 작업이 그 사이 시작됐으면 남의 표시를 지우면 안 된다 — 내 키일 때만 푼다
    setPassBusy((k) => (k === busyKey ? "" : k));
  }, [pushToast, loadMe]);

  // 📌 시즌 패스 모두 받기 — 무료 칸 + (프리미엄이면) 유료 칸 중 받을 수 있는 것 전부. 서버가 칸마다 한 칸 받기와 같은 처리를 한다.
  //    누르는 동안 "all" 로 잠그고(칸 받기 · 해금 단추도 같이), 재조회가 끝난 뒤에 푼다(한 칸 받기와 같은 이유)
  const claimAllPass = useCallback(async (opts) => {
    const auto = !!opts?.auto; // 📌 2026-12-20 패스 창을 열면 저절로 받는다(app/level/PassWindow)
    setPassBusy("all");
    try {
      const res = await fetch("/api/pass/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      }).then((r) => r.json());

      if (res?.success) {
        const n = (res.cells || []).reduce((a, c) => a + (c.count || 0), 0);
        pushToast(auto && n && res.message === `보상 ${n}개를 받았습니다.` ? `보상 ${n}개 수령` : res.message || "보상 수령", true);
        sfxLevelUp();
      } else if (!(auto && res?.message === "지금 받을 보상이 없습니다.")) {
        pushToast(res?.message || "수령하지 못했습니다.");
        sfxNo();
      }
    } catch {
      pushToast("네트워크 오류로 수령하지 못했습니다.");
      sfxNo();
    }
    await loadMe();
    setPassBusy((k) => (k === "all" ? "" : k));
  }, [pushToast, loadMe]);

  // 확인 창 — window.confirm 대신. askConfirm 이 true / false 로 풀린다
  const [confirmState, setConfirmState] = useState(null);
  const confirmRef = useRef(null);
  const askConfirm = useCallback((opts) => new Promise((resolve) => {
    confirmRef.current = resolve;
    setConfirmState(opts);
    playTone(587.33, 0.05, "sine", 0.025);
  }), []);
  const closeConfirm = useCallback((ok) => {
    const done = confirmRef.current;
    confirmRef.current = null;
    setConfirmState(null);
    done?.(ok);
  }, []);

  // 프리미엄 해금 — 되돌릴 수 없는 지출이라 한 번 확인받는다. 빙옥 전용(XP 로는 사지 않는다 — app/api/pass/unlock)
  const unlockPass = useCallback(async () => {
    // 가격은 XP 단위로 저장된다 — 서버가 준 빙옥 값(unlockPoint), 없으면 환산값(÷10,000 올림)
    const price = pass?.unlockPoint ?? xpToPoint(pass?.unlockPrice);
    const bal = me?.point || 0;
    const after = Math.max(0, bal - price);
    const ok = await askConfirm({
      tone: "pass",
      icon: "star",
      title: "프리미엄 트랙을 해금할까요?",
      amount: price.toLocaleString(),
      unit: "빙옥",
      rows: [{ l: "보유 빙옥", v: `${bal.toLocaleString()} → ${after.toLocaleString()}` }],
      body: "이번 시즌에만 적용되며 되돌릴 수 없습니다.",
      ok: "해금하기",
    });
    if (!ok) return;
    setPassBusy("unlock");
    try {
      const res = await fetch("/api/pass/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // expectedPoint — 확인창에서 본 금액. 그 사이 해금가가 바뀌었으면 서버가 409(PRICE_CHANGED)로 돌려보내고, 아래 loadMe 가 새 가격을 읽는다
        body: JSON.stringify({ payMethod: "point", expectedPoint: price }),
      }).then((r) => r.json());

      if (res?.success) {
        pushToast(res.message || "프리미엄 트랙을 해금했습니다", true);
        sfxLevelUp();
      } else {
        pushToast(res?.message || "해금하지 못했습니다.");
        sfxNo();
      }
    } catch {
      pushToast("네트워크 오류로 해금하지 못했습니다.");
      sfxNo();
    }
    // 해금 결과가 화면에 반영된 뒤에 버튼을 푼다 (중복 결제 방지)
    await loadMe();
    // 다른 작업이 그 사이 시작됐으면 남의 표시를 지우면 안 된다 — 내 키일 때만 푼다
    setPassBusy((k) => (k === "unlock" ? "" : k));
  }, [pass?.unlockPoint, pass?.unlockPrice, me?.point, askConfirm, pushToast, loadMe]);

  // 📌 2026-12-20 시즌 패스 업그레이드 — 확인(큰 그림 결제창 · 약관 동의)은 PassWindow 가 한다. 성공이면 true(결제창을 닫는다).
  //    expectedPoint = 결제창에서 본 금액(그 사이 바뀌면 서버 409 PRICE_CHANGED). 새 상태는 뒤에서 다시 읽는다(창이 먼저 닫히고 자물쇠가 풀린다)
  const [passPreviewNew, setPassPreviewNew] = useState(false);
  useEffect(() => { setPassPreviewNew(/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)); }, []);
  const buyPass = useCallback(async (price) => {
    setPassBusy("unlock");
    let ok = false;
    try {
      const res = await fetch("/api/pass/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payMethod: "point", expectedPoint: price }),
      }).then((r) => r.json());
      if (res?.success) {
        ok = true;
        pushToast("업그레이드 완료", true);
        sfxLevelUp();
      } else {
        pushToast(res?.message || "업그레이드하지 못했습니다.");
        sfxNo();
      }
    } catch {
      pushToast("네트워크 오류로 업그레이드하지 못했습니다.");
      sfxNo();
    }
    loadMe().finally(() => setPassBusy((k) => (k === "unlock" ? "" : k)));
    return ok;
  }, [pushToast, loadMe]);

  // 강화 — 비용·단계는 서버가 정책으로 다시 계산한다(실패 없음·영구).
  //    응답의 단계·잔액을 바로 반영하고, 레벨·순위는 /api/xp/me 재조회로 맞춘다.
  const [enhBusy, setEnhBusy] = useState("");
  const [enhModal, setEnhModal] = useState(false);
  const [passOpen, setPassOpen] = useState(false); // 시즌 패스 창
  // 테스트 사이트 미리보기 패스(위 PASS_PREVIEW_SEASON) — 화면이 뜨면 한 번 읽어 두고(첫 이동 때 창이 닫혔다 열리지 않게 · 운영자 12/28), 창을 열 때마다 새로 읽는다
  const [passPreview, setPassPreview] = useState(null);
  const passPreviewAt = useRef(false);
  useEffect(() => {
    if (!passPreviewNew || (!passOpen && passPreviewAt.current)) return undefined;
    let live = true;
    passPreviewAt.current = true;
    fetch(`/api/pass?preview=${PASS_PREVIEW_SEASON}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (live && d?.success && d.preview) setPassPreview(d); })
      .catch(() => {});
    return () => { live = false; };
  }, [passOpen, passPreviewNew]);
  const previewBuy = useCallback(async () => {
    pushToast("미리보기는 구매할 수 없습니다");
    sfxNo();
    return false;
  }, [pushToast]);
  // 📌 옛 주소(?tab=pass) — 시즌 패스는 이제 탭이 아니라 대시보드 위 창이다.
  //    주소 정리는 replaceState 로(router.replace 는 정적 프리렌더 첫 주소로 되돌아간다 — 위 setActiveMainTab)
  useEffect(() => {
    if (tabParam !== "pass") return;
    const u = new URL(window.location.href);
    u.searchParams.set("tab", "my");
    window.history.replaceState(null, "", u.pathname + u.search + u.hash);
    setPassOpen(true);
  }, [tabParam]);
  // 📌 ?tab=enhance — ARCTIC 홈 배너 「강화」가 여기로 온다(2026-10-03). 주소는 위 패스처럼 정리하고,
  //    창은 내 정보 · 강화 설정을 받은 뒤(아래 enhOpen 효과) 연다 — 받기 전에 열면 빈 창이 뜬다
  const [enhFromUrl, setEnhFromUrl] = useState(false);
  useEffect(() => {
    if (tabParam !== "enhance") return;
    const u = new URL(window.location.href);
    u.searchParams.set("tab", "my");
    window.history.replaceState(null, "", u.pathname + u.search + u.hash);
    setEnhFromUrl(true);
  }, [tabParam]);
  const enhance = useCallback(async (kind, payMethod, expectedCost, couponId) => {
    const key = `${kind}:${payMethod}`;
    // 📌 토스트 · 효과음도 어느 쪽 강화였는지 말한다 — "채팅 강화 +3", "음성 강화 · 보유 XP가 부족합니다."
    const label = `${ENH_KIND[kind]?.label || ""} 강화`;
    setEnhBusy(key);
    try {
      const res = await fetch("/api/xp/enhance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, payMethod, ...(Number.isFinite(expectedCost) ? { expectedCost } : {}), ...(typeof couponId === "string" ? { coupon: couponId } : {}) }),
      }).then((r) => r.json());

      if (res?.success) {
        setMe((m) => (m ? {
          ...m,
          xp: res.balance?.xp ?? m.xp,
          point: res.balance?.point ?? m.point,
          chatEnhance: res.view?.chat?.level ?? m.chatEnhance,
          voiceEnhance: res.view?.voice?.level ?? m.voiceEnhance,
          // 쓴 강화 쿠폰을 바로 뺀다 — 남은 개수가 단계와 같이 바뀌게(재조회를 기다리지 않는다)
          ...(res.view?.coupons ? { enhanceCouponList: res.view.coupons } : {}),
        } : m));
        const lv = res.view?.[kind]?.level;
        pushToast(`${Number.isFinite(lv) ? `${label} +${lv}` : `${label} 완료`}${res.couponPct ? `, ${res.couponName || "강화 쿠폰"} 사용` : ""}`, true);
        sfxEnhance(kind);
      } else {
        pushToast(res?.message ? `${label} · ${res.message}` : `${label} 실패`);
      }
    } catch {
      pushToast(`${label} · 네트워크 오류`);
    }
    // 성공이든 실패든 서버 상태로 다시 맞춘 뒤 버튼을 푼다 (낡은 잔액으로 한 번 더 눌리지 않게)
    await loadMe();
    setEnhBusy((k) => (k === key ? "" : k));
  }, [pushToast, loadMe]);

  // 📌 2026-12-27 아이템 강화(강화 창 「아이템」 탭) — 잔액 · 단계는 답을 받는 대로, 알림 · 소리는 연출이 결과를 보여 줄 때(itemResult).
  //    연달아 누를 수 있게 전부 읽기는 마지막 시도 2.5초 뒤 한 번만
  const gearTimer = useRef(0);
  useEffect(() => () => clearTimeout(gearTimer.current), []);
  const enhanceItem = useCallback(async (id, payMethod, expectedCost, coupon, expectedLevel) => {
    clearTimeout(gearTimer.current);
    const res = await fetch("/api/xp/gear/enhance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, payMethod, expectedCost, expectedLevel, coupon }),
    }).then((r) => r.json()).catch(() => null);
    if (res?.balance) setMe((m) => (m ? { ...m, xp: res.balance.xp, point: res.balance.point, ...(Array.isArray(res.coupons) ? { enhanceCouponList: res.coupons } : {}) } : m));
    if (res?.item) {
      const one = { [id]: { lv: res.item.lv, fails: res.item.fails } };
      gearSavedRef.current = { ...gearSavedRef.current, at: Date.now(), lv: { ...gearSavedRef.current.lv, ...one } };
      setMyItems((cur) => patchGear(cur, null, one));
    }
    if (!res?.success) { playTone(220, 0.09, "square", 0.02); pushToast(res?.message || "네트워크 오류"); }
    gearTimer.current = setTimeout(loadMe, 2500);
    return res;
  }, [pushToast, loadMe]);
  const itemResult = useCallback((res, name) => {
    if (res.up) {
      [587.33, 739.99, 880, 1174.66].forEach((f, i) => setTimeout(() => playTone(f, 0.16, "triangle", 0.05), i * 110));
      if (res.item.lv >= res.item.max) [659.25, 783.99, 987.77, 1318.51].forEach((f, i) => setTimeout(() => playTone(f, 0.2, "triangle", 0.045), 520 + i * 120));
      pushToast(`${name} +${res.item.lv}`, true);
    } else {
      [293.66, 233.08, 174.61, ...(res.down ? [130.81, 98] : [])].forEach((f, i) => setTimeout(() => playTone(f, 0.2, "triangle", 0.045), i * 130));
      pushToast(`${name} 강화 실패${res.down ? `, ${toLv(res.item.lv)} 하락` : ""}`);
    }
  }, [pushToast]);
  // 강화할 수 있는 아이템 — 장착한 것부터(장착 차례), 그 뒤 인벤토리 차례. 시즌 3 전이면 null(「아이템」 탭 없음)
  const gearList = useMemo(() => {
    if (!myItems?.gear) return null;
    const at = (it) => { const i = myItems.gear.on.indexOf(it.gear.id); return i < 0 ? 99 : i; };
    const seen = new Set();
    return (myItems.items || []).filter((it) => it.gear && !seen.has(it.gear.id) && seen.add(it.gear.id)).sort((a, b) => at(a) - at(b));
  }, [myItems]);
  const [enhPick, setEnhPick] = useState(null); // 인벤토리의 「강화」로 연 아이템 { id }

  // 관리자 테스트 초기화 — 서버가 관리자인지 다시 확인한다 (app/api/xp/reset)
  // 📌 2026-10-17 화면 안 단추(강화 창 · 시즌 패스 창 · 인벤토리)는 빼고 계정 메뉴 「관리 도구」로 올린다(useAdminTools).
  //    한 번 확인 · 토스트 · 소리는 메뉴 줄이 한다 — 여기선 결과 글만 돌려주고, 실패는 throw
  const resetTest = useCallback(async (what) => {
    let res = null;
    try {
      res = await fetch("/api/xp/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ what }),
      }).then((r) => r.json());
    } catch {
      throw new Error("네트워크 오류로 초기화하지 못했습니다.");
    } finally {
      await loadMe();
    }
    if (!res?.success) throw new Error(res?.message || "초기화하지 못했습니다.");
    return res.message || "초기화했습니다.";
  }, [loadMe]);
  useAdminTools(isAdminUser ? [
    { key: "level-reset-shop", label: "상점 구매 초기화", danger: true, run: () => resetTest("shop") },
    { key: "level-reset-enhance", label: "강화 초기화", danger: true, run: () => resetTest("enhance") },
    { key: "level-reset-pass", label: "시즌 패스 초기화", danger: true, run: () => resetTest("pass") },
  ] : null);

  useEffect(() => {
    if (authStatus === "loading") return;
    if (!session?.user) { setMe(null); setMyLogs(null); setQuests(null); setQuestErr(false); setMyItems(null); setPass(null); prevXpRef.current = null; setMeLoaded(true); return; }
    loadMe();
  }, [session?.user?.id, authStatus, loadMe]); // eslint-disable-line react-hooks/exhaustive-deps
  useVisiblePoll(pollMe, 30 * 1000, { enabled: authStatus !== "loading" && !!session?.user, backMs: 15 * 1000, film: true });

  // ── 리더보드 (공개 데이터) — 첫 화면에 네 기준을 다 읽고(탭을 눌러도 기다리지 않게), 그다음은 보는 탭만 60초마다.
  //    다른 탭은 고를 때 60초가 지났으면 다시 읽는다. 「누적」은 시즌 요약(lb.total)도 쓰니 5분마다 같이(2026-11-05 — 예전엔 60초마다 넷 다)
  const [lb, setLb] = useState({ all: null, total: null, month: null, voice: null });
  // 📌 2026-11-14 기준마다 못 읽음 — 받은 목록이 없을 때만 실패 칸(이미 그린 목록은 잠깐의 실패로 지우지 않는다)
  const [lbErr, setLbErr] = useState({});
  const [lbTab, setLbTab] = useState("all");
  const [lbFx, setLbFx] = useState(false); // 기준을 한 번이라도 바꿨다 — 그 뒤부터 목록이 바뀔 때 ux-fade
  const lbAtRef = useRef({});
  const loadLb = useCallback((period) => {
    lbAtRef.current[period] = Date.now();
    const fail = () => setLbErr((e) => (e[period] ? e : { ...e, [period]: true }));
    // me=1 — 로그인했으면 내 순위 한 줄(me)이 같이 온다(TOP 10 밖이면 목록 아래 내 줄). 비로그인은 서버가 null
    fetch(`/api/xp/leaderboard?period=${period}&limit=10&me=1`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!d?.success) return fail();
        setLb((p) => ({ ...p, [period]: d }));
        setLbErr((e) => (e[period] ? { ...e, [period]: false } : e));
      })
      .catch(fail);
  }, []);
  // 실패 칸 「다시」 — 그 기준만 다시 읽는다(읽는 동안은 뼈대)
  const retryLb = (period) => {
    playTone(620, 0.04, "sine", 0.025);
    setLbErr((e) => ({ ...e, [period]: false }));
    loadLb(period);
  };
  useEffect(() => { LB_MODES.forEach(({ id }) => loadLb(id)); }, [loadLb]);
  useEffect(() => { if (look3) loadLb("attend"); }, [look3, loadLb]);
  useEffect(() => { if (Date.now() - (lbAtRef.current[lbTab] || 0) >= 60 * 1000) loadLb(lbTab); }, [lbTab, loadLb]);
  useVisiblePoll(() => {
    loadLb(lbTab);
    if (lbTab !== "total" && Date.now() - (lbAtRef.current.total || 0) >= 5 * 60 * 1000) loadLb("total");
  }, 60 * 1000);

  // 대시보드 파생값
  const prog = me?.levelProgress || { current: 0, required: 1, needToNext: 0 };
  const progPct = Math.min(100, Math.floor((prog.current / Math.max(1, prog.required)) * 100));
  // 📌 2026-11-14 카드 막대 · 사진 고리에 그리는 값 — 레벨이 오르면 끝까지 찬 뒤 0 에서 새 값으로(useLevelFill). barPct · barSnap(전환 끄기)
  const lvFill = useLevelFill(me?.level, progPct);
  const barPct = lvFill.pct;
  const barSnap = lvFill.snap;
  // 📌 2026-11-14 숫자 굴림 — 현재 XP · 오늘 +N(이전 값 → 새 값, 처음 받은 값은 바로). 못 받았으면 null
  const xpRoll = useCountTo(me ? Math.max(0, Number(me.xp) || 0) : null);
  const todayRoll = useCountTo(myLogs ? Math.max(0, Number(myLogs.today?.total) || 0) : null);
  // 레벨 막대 모양(2026-10-31) — 고른 막대 · 안 골랐으면 입은 배경의 짝 막대 · "none" 이면 기본("")
  const cardBarStyle = barStyleOfKey(shownBarOf(me?.cardBarPick || "", me?.cardBar || ""));
  // 📌 유물(2026-11-02) — 입으면 카드 배경 · 테두리 · 레벨바 · 프로필 테두리를 통째로 RelicLayers 가 그린다(다른 꾸미기 겹 · 사진 고리 · 막대는 감춘다)
  const relicOn = !guest && !!me?.relic;
  const relicEdge = relicOn && relicOut(me.relic); // 유물의 렌즈 테 · 지평선 잠식 — 테두리 모양이 곧 카드 모양이라 카드 바탕도 비운다
  const petOn = PETS_ON && !!me?.pet; // 낀 펫 — 카드 오른쪽 아래(PetHome) · 피드 쪽을 돌아다님(PetRoam)
  const nameRoom = relicOn ? 0 : skinNameRoom(me?.cardSkin); // 오른쪽 위가 큰 테두리(랭커 사자) — 이름이 비켜설 폭(카드 오른쪽 끝에서 px)
  const skinOut = relicEdge || (!relicOn && isOutSkin(me?.cardSkin)); // 카드 밖으로 나오는 테두리(lib/cardSkins/out) — 카드 상자가 자르지 않고 배경 겹만 둥글게 자른다
  const cardBgOn = relicOn || (!guest && !!me?.cardScene); // 카드에 배경(유물 포함)을 끼웠나 — 기본 카드 재료(뒤 큰 숫자 · 가로선)를 뺀다
  relicSfxRef.current = relicOn;
  // 카드 단추 아이콘 — 유물을 입고 「아이콘」을 1~3 으로 골랐을 때만 바꾼다(0 기본 = 지금 선 아이콘)
  useEffect(() => startStepTicker(), []); // 늘 도는 그림 넘기기를 한 박자로(렉 줄이기)
  const relicIco = relicOn ? relicIconOf(me.relic, "bag") : 0; // 유물 아이콘을 쓰는지 — 그림은 단추마다 따로(relicIconOf)
  // 📌 카드 단추 아이콘(2026-12-17 운영자 C안 — lib/cardIcons) — 단추마다 고른 팩 그림. 유물을 입으면 유물이 그린다(고른 값은 가린다)
  const cardIco = !guest && !relicOn && me?.cardIcons ? me.cardIcons : {};
  // 📌 프로필 사진 크기 — 테두리를 끼면 링이 빠지므로 사진이 링 자리를 채운다(2026-10-10 "아이템까지 적용시키면 너무 작아짐 · 비율이 안 맞음").
  //    링 칸(모바일 86 · PC 96)은 그대로, 사진은 모바일만 62 → 78(PC 68 그대로). 테두리는 사진 크기에 맞춰 함께 커진다
  const framedAvatar = !!me?.avatarFrame && !!session?.user;
  const avatarPx = framedAvatar ? { m: 78, d: 68 } : { m: 62, d: 68 }; // PC 는 그대로(운영자 "PC까지 키워달라는 게 아니었는데")
  const rankPct = me?.total ? Math.max(1, Math.ceil((me.rank / me.total) * 100)) : null;
  // 📌 2026-11-14 TOP 10 「내 순위」 숫자 굴림 — 기준마다 따로 센다(기준을 바꿀 땐 굴리지 않고 그 기준 값 그대로)
  const lbMineOf = (k) => (guest || !lb[k] ? null : k === "all" ? (lb.all.me ? { ...lb.all.me, rank: me?.rank ?? lb.all.me.rank } : me) : lb[k].me);
  const lbRankOf = (k) => { const r = Number(lbMineOf(k)?.rank) || 0; return r > 0 ? r : null; };
  const lbRankRoll = {
    all: useCountTo(lbRankOf("all")),
    total: useCountTo(lbRankOf("total")),
    month: useCountTo(lbRankOf("month")),
    voice: useCountTo(lbRankOf("voice")),
  };
  const attendedToday = !!me && me.lastAttendDate === kstTodayStr();
  const todayTotal = myLogs?.today?.total ?? 0;
  const seasonPct = getSeasonProgress();

  // 음성 티어 — 현재 티어와 다음 승급 정보 (lib/voiceTiers 단일 소스)
  const tierIdx = getTierIndex(me?.level ?? 0);
  const tierCur = VOICE_TIERS[tierIdx];
  const tierNext = VOICE_TIERS[tierIdx + 1] || null;

  // 퀘스트 — 주기(일일/주간/월간)별로 나눠 본다
  const questAll = quests?.quests || [];
  const questRows = questAll.filter((q) => (q.period || "daily") === questPeriod);
  // 📌 2026-11-14 방금 받은 퀘스트(받음으로 바뀐 줄) — 보상 숫자가 살짝 떠오르며 회색으로. 처음 받은 목록 · 원래 받은 줄은 없음(렌더 중 맞춤)
  const [questSeen, setQuestSeen] = useState({ quests: null, claimed: null, got: null });
  if (quests && questSeen.quests !== quests) {
    const claimed = new Set(questAll.filter((q) => q.claimed).map((q) => q.id));
    const got = questSeen.claimed ? new Set([...claimed].filter((id) => !questSeen.claimed.has(id))) : null;
    setQuestSeen({ quests, claimed, got: got?.size ? got : null });
  } else if (!quests && questSeen.quests) setQuestSeen({ quests: null, claimed: null, got: null }); // 로그아웃 — 다음 계정 첫 목록은 처음처럼
  const questGot = questSeen.got;
  // 📌 2026-11-14 획득 피드 새 줄 — 새로 생긴 줄에만 lv-in(맨 위로 밀려 들어옴). 처음 그린 목록은 없음 · 한 건씩
  const [feedSeen, setFeedSeen] = useState({ logs: null, keys: null, fresh: null });
  const feedKeys = useMemo(() => (myLogs?.logs ? feedKeysOf(myLogs.logs) : []), [myLogs?.logs]);
  if (myLogs?.logs && feedSeen.logs !== myLogs.logs) {
    const fresh = feedSeen.keys ? feedKeys.filter((k) => !feedSeen.keys.has(k)) : [];
    setFeedSeen({ logs: myLogs.logs, keys: new Set(feedKeys), fresh: fresh.length ? new Set(fresh) : null });
  } else if (!myLogs?.logs && feedSeen.logs) setFeedSeen({ logs: null, keys: null, fresh: null });
  // 주기마다 무작위로 뽑아 내보내는 경우 — 안내 문구를 "교체"로 바꾼다
  // 누적 음성 시간은 시즌 2 개시일부터 쌓인다 — 그 전에는 집계 예정임을 알린다
  // 인벤토리 분류 — 가진 항목에서 탭을 만들고, 없는 탭을 고르고 있으면 전체로 되돌린다
  const invAll = myItems?.items || [];
  const invGroups = useMemo(() => buildInvGroups(invAll), [invAll]);
  const invActive = invGroups.find((g) => g.id === invTab) || invGroups[0];
  const invRows = invActive?.items || [];
  // 손봐야 할 것 — 지급 대기·확인 필요는 배지로 알린다
  const invUnread = invAll.filter((i) => !i.pairOf && (i.status === "pending" || i.status === "missing")).length; // pairOf — 배경의 짝 레벨바 칸(배경과 한 건)
  // 가방 여닫는 소리 — 기존 어휘(880·523·620Hz)와 겹치지 않게 낮은음 → 높은음
  // 📌 2026-12-27 네 창 이동 탭(app/components/HubNav) — 시즌 3 새 창만. swap: 탭으로 막 옮긴 것(여닫는 움직임 없이 내용만 바뀐다), 여닫으면 꺼진다
  const [hubSwap, setHubSwap] = useState(false);
  const openBag = () => {
    setHubSwap(false);
    setBagOpen(true);
    refreshItems();
    if (relicSfxRef.current) return playRelicSfx("icon", { i: 0 });
    playTone(392, 0.06, "sine", 0.03);
    setTimeout(() => playTone(587, 0.08, "sine", 0.03), 90);
  };
  const closeBag = () => {
    setHubSwap(false);
    setBagOpen(false);
    playTone(523, 0.06, "sine", 0.025);
    setTimeout(() => playTone(349, 0.08, "sine", 0.025), 90);
  };
  // 강화 창 여닫는 소리 — 가방과 겹치지 않게 조금 높은 삼각파
  const openEnh = () => {
    setHubSwap(false);
    setEnhModal(true);
    if (relicSfxRef.current) return playRelicSfx("icon", { i: 2 });
    playTone(440, 0.06, "triangle", 0.03);
    setTimeout(() => playTone(659.25, 0.08, "triangle", 0.03), 90);
  };
  const closeEnh = () => {
    setEnhModal(false);
    setHubSwap(false);
    playTone(587.33, 0.06, "triangle", 0.025);
    setTimeout(() => playTone(440, 0.08, "triangle", 0.025), 90);
  };
  const openTier = () => {
    setTierOpen(true);
    playTone(660, 0.06, "sine", 0.03);
  };
  // 시즌 패스 창 여닫는 소리 — 강화 · 가방과 겹치지 않게 한 옥타브 위에서
  const openPass = () => {
    setHubSwap(false);
    setPassOpen(true);
    if (relicSfxRef.current) return playRelicSfx("icon", { i: 1 });
    playTone(523.25, 0.06, "sine", 0.03);
    setTimeout(() => playTone(783.99, 0.09, "sine", 0.03), 90);
  };
  const closePass = () => {
    setHubSwap(false);
    setPassOpen(false);
    playTone(659.25, 0.06, "sine", 0.025);
    setTimeout(() => playTone(440, 0.08, "sine", 0.025), 90);
  };

  // 랭킹 — 탭이 열려 있을 때만 부른다. 기준이나 페이지가 바뀌면 다시 부른다.
  const rankPages = Math.max(1, Math.ceil(rankTotal / RANK_PAGE_SIZE));
  // 📌 다시 읽는 동안 목록 칸은 직전 높이를 지킨다 — 스켈레톤 다섯 줄로 줄었다가 다시 늘며 페이지가 위아래로 튀지 않게
  const rankBoxRef = useRef(null);
  const [rankBoxH, setRankBoxH] = useState(0);
  // 📌 내 순위(me=1) — 이 기준에서의 내 순위 · 값 · 쪽. 기준(mode)을 같이 적어 두어 기준을 바꾼 직후 옛 값으로 움직이지 않게
  const [rankMe, setRankMe] = useState({ mode: "", row: null });
  // [내 순위로]를 눌러 두었는지 — 다 읽은 뒤 내 줄로 움직인다(아래 goMyRank)
  const rankJumpRef = useRef(false);
  // 📌 2026-11-14 못 읽음 — 빈 목록(「아직 기록이 없습니다」)과 나눠 실패 칸 + 「다시」(rankRetry 를 올려 같은 쪽을 다시 읽는다)
  const [rankErr, setRankErr] = useState(false);
  const [rankRetry, setRankRetry] = useState(0);
  useEffect(() => {
    if (activeMainTab !== "rank") return;
    let alive = true;
    let hold = false;
    setRankBoxH(rankBoxRef.current?.offsetHeight || 0);
    setRankLoading(true);
    const qs = new URLSearchParams({
      period: rankMode,
      limit: String(RANK_PAGE_SIZE),
      skip: String(rankPage * RANK_PAGE_SIZE),
      me: "1",
      ...(rankSeason ? { season: String(rankSeason) } : {}),
    });
    fetch(`/api/xp/leaderboard?${qs}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        if (!d?.success) {
          setRankErr(true);
          setRankRows([]);
          setRankMe({ mode: rankKey, row: null });
          return;
        }
        setRankErr(false);
        // 기준을 바꾼 직후 [내 순위로]를 눌렀고 내가 다른 쪽이면 — 이 쪽은 그리지 않고 읽는 중인 채로 내 쪽을 바로 읽는다
        if (rankJumpRef.current && d?.me && d.me.page !== rankPage) {
          hold = true;
          setRankMe({ mode: rankKey, row: d.me });
          setRankPage(d.me.page);
          return;
        }
        setRankRows(Array.isArray(d?.data) ? d.data : []);
        setRankTotal(d?.total || 0);
        setRankMembers(d?.members || 0);
        setRankMe({ mode: rankKey, row: d?.me || null });
      })
      .catch(() => { if (alive) { setRankErr(true); setRankRows([]); setRankMe({ mode: rankKey, row: null }); } })
      .finally(() => { if (alive && !hold) setRankLoading(false); });
    return () => { alive = false; };
  }, [activeMainTab, rankMode, rankSeason, rankKey, rankPage, rankRetry]);

  // 📌 [내 순위로] — 내 쪽으로 넘기고(이미 그 쪽이면 그대로) 내 줄을 화면 가운데로 + 한 번 번쩍. 쪽을 넘기면 다 읽은 뒤에 움직인다
  const myRank = rankMe.mode === rankKey ? rankMe.row : null;
  const [rankFlash, setRankFlash] = useState(0);
  const flashTimerRef = useRef(0);
  const scrollToMine = useCallback(() => {
    // 📌 2026-11-13 시상대는 PC 세 칸 · 폰 슬라이드 두 벌이 있어 보이는 쪽을 고른다. inline: 폰 슬라이드면 그 장으로 옆으로도 넘긴다
    const el = [...document.querySelectorAll('[data-rank-me="1"]')].find((e) => e.offsetParent !== null);
    if (!el) return;
    el.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
    // 번쩍임은 한 번만 — 끝나면 지워 둔다(기준을 바꿨다 돌아와 내 줄이 다시 그려질 때 또 번쩍이지 않게)
    clearTimeout(flashTimerRef.current);
    setRankFlash(0);
    requestAnimationFrame(() => setRankFlash(Date.now()));
    flashTimerRef.current = setTimeout(() => setRankFlash(0), 1500);
  }, []);
  useEffect(() => () => clearTimeout(flashTimerRef.current), []);
  const goMyRank = () => {
    // 기준을 바꾼 직후(새 기준의 내 순위를 아직 읽는 중) — 눌린 것은 받아 두고 다 읽은 뒤 내 쪽으로 간다
    if (!myRank) {
      if (!rankLoading) return;
      playTone(680, 0.05, "sine", 0.028);
      rankJumpRef.current = true;
      return;
    }
    playTone(680, 0.05, "sine", 0.028);
    if (myRank.page !== rankPage) {
      rankJumpRef.current = true;
      setRankPage(myRank.page);
    } else {
      scrollToMine();
    }
  };
  useEffect(() => {
    if (rankLoading || !rankJumpRef.current) return;
    rankJumpRef.current = false;
    const id = requestAnimationFrame(scrollToMine);
    return () => cancelAnimationFrame(id);
  }, [rankLoading, rankRows, scrollToMine]);

  // 📌 랭킹 검색(2026-10-31 운영자 "랭킹탭에 검색 기능이랑 편의기능") — 돋보기로 여는 검색 칸 → 지금 기준의 순위로 최대 5명(/api/xp/leaderboard?q=)
  //    → 고르면 그 사람 쪽으로 넘겨 그 줄을 가운데로 + 한 번 번쩍(내 순위로와 같은 길). 고른 줄은 붉은 왼쪽 선 · 옅은 바탕으로 남는다(기준을 바꾸면 지움)
  const [findOpen, setFindOpen] = useState(false);
  const [findQ, setFindQ] = useState("");
  const [findShow, setFindShow] = useState(false); // 후보 목록을 보일지 — 고르면 닫고, 다시 치면 연다
  // 찾은 결과 — { q, mode, list }. 📌 지금 칸의 글자 · 기준과 같을 때만 보이고 고른다(findList) — 2026-10-31 운영자 "검색했던 거 지우고 다시 엔터 치면 검색했던 게 나오는데"
  //    (지운 뒤 · 새 글자를 친 직후 결과가 오기 전에는 옛 결과를 보이지도 고르지도 않는다)
  const [findHits, setFindHits] = useState(null);
  const findList = findHits && findHits.q === findQ.trim() && findHits.mode === rankKey ? findHits.list : null;
  const [findSel, setFindSel] = useState(0);
  const [rankTarget, setRankTarget] = useState(""); // 고른 사람 userId
  const [hitFlash, setHitFlash] = useState(0);
  const hitJumpRef = useRef(false);
  const hitTimerRef = useRef(0);
  const findInputRef = useRef(null);
  // 📌 결과 창 자리 — 입력칸 왼쪽 끝 ~ ✕ 오른쪽 끝(2026-11-02). 창은 가로 스크롤 줄 밖에 있어 줄 안 입력칸 · ✕ 위치를 재서 맞춘다(창 크기가 바뀌면 다시)
  const findBoxRef = useRef(null);
  const findBtnRef = useRef(null);
  const [findPos, setFindPos] = useState(null);
  useLayoutEffect(() => {
    if (!findOpen) return;
    const measure = () => {
      const box = findBoxRef.current, btn = findBtnRef.current, host = box?.closest("[data-rank-find]");
      if (!box || !btn || !host) return;
      const a = box.getBoundingClientRect(), b = btn.getBoundingClientRect(), h = host.getBoundingClientRect();
      const z = host.offsetWidth ? h.width / host.offsetWidth : 1; // 판째 줄인 화면(펼친 폴더블 .lv-page zoom)이면 되돌려 잰다
      setFindPos({ left: Math.round((a.left - h.left) / z), width: Math.round((b.right - a.left) / z) });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [findOpen]);
  useEffect(() => {
    const q = findQ.trim();
    if (!findOpen || !q) return;
    let alive = true;
    const t = setTimeout(() => {
      fetch(`/api/xp/leaderboard?${new URLSearchParams({ period: rankMode, limit: String(RANK_PAGE_SIZE), q, ...(rankSeason ? { season: String(rankSeason) } : {}) })}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => { if (alive) { setFindHits({ q, mode: rankKey, list: Array.isArray(d?.matches) ? d.matches : [] }); setFindSel(0); } })
        .catch(() => { if (alive) setFindHits({ q, mode: rankKey, list: [] }); });
    }, 200);
    return () => { alive = false; clearTimeout(t); };
  }, [findQ, findOpen, rankMode, rankSeason, rankKey]);
  const scrollToHit = useCallback(() => {
    // 보이는 쪽(PC 세 칸 · 폰 슬라이드)만 — scrollToMine 과 같은 이유
    const el = [...document.querySelectorAll('[data-rank-hit="1"]')].find((e) => e.offsetParent !== null);
    if (!el) return;
    el.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
    clearTimeout(hitTimerRef.current);
    setHitFlash(0);
    requestAnimationFrame(() => setHitFlash(Date.now()));
    hitTimerRef.current = setTimeout(() => setHitFlash(0), 1500);
  }, []);
  useEffect(() => () => clearTimeout(hitTimerRef.current), []);
  const pickHit = (h) => {
    if (!h) return;
    playTone(680, 0.05, "sine", 0.028);
    setRankTarget(h.userId);
    setFindQ(h.name);
    setFindShow(false);
    if (h.page !== rankPage) {
      hitJumpRef.current = true;
      setRankPage(h.page);
    } else {
      requestAnimationFrame(scrollToHit);
    }
  };
  useEffect(() => {
    if (rankLoading || !hitJumpRef.current) return;
    hitJumpRef.current = false;
    const id = requestAnimationFrame(scrollToHit);
    return () => cancelAnimationFrame(id);
  }, [rankLoading, rankRows, scrollToHit]);
  const toggleFind = () => {
    playTone(620, 0.04, "sine", 0.025);
    if (findOpen) { setFindOpen(false); setFindQ(""); setFindHits(null); setFindShow(false); setRankTarget(""); return; }
    setFindOpen(true);
    requestAnimationFrame(() => findInputRef.current?.focus());
  };
  // 📌 빈 칸에서 Enter · ✕ — 랭킹 첫 화면으로(고른 줄 표시를 지우고 1쪽 · 맨 위) — 2026-10-31 운영자 "아무것도 없으면 다시 메인으로"
  const backToRankTop = () => {
    setRankTarget("");
    setFindShow(false);
    if (rankPage !== 0) goRankPage(0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const onFindKey = (e) => {
    if (e.key === "Enter" && !findQ.trim()) { e.preventDefault(); backToRankTop(); return; }
    const list = findShow && findList ? findList : [];
    if (e.key === "ArrowDown" && list.length) { e.preventDefault(); setFindSel((i) => (i + 1) % list.length); }
    else if (e.key === "ArrowUp" && list.length) { e.preventDefault(); setFindSel((i) => (i - 1 + list.length) % list.length); }
    else if (e.key === "Enter" && list.length) { e.preventDefault(); pickHit(list[Math.min(findSel, list.length - 1)]); }
    else if (e.key === "Escape") { if (findShow) setFindShow(false); else toggleFind(); }
  };
  // 이름에서 찾은 글자만 빨갛게
  const markFound = (name, q) => {
    const s = String(name || ""), k = q.trim();
    const i = k ? s.toLowerCase().indexOf(k.toLowerCase()) : -1;
    if (i < 0) return s;
    return <>{s.slice(0, i)}<span className="text-[#e91e3f]">{s.slice(i, i + k.length)}</span>{s.slice(i + k.length)}</>;
  };
  // 실패 칸 「다시」 — 지금 기준 · 쪽을 다시 읽는다
  const retryRank = () => {
    playTone(620, 0.04, "sine", 0.025);
    setRankRetry((n) => n + 1);
  };
  // 쪽 넘기기 — 처음 · 끝 · 번호 바로 입력(2026-10-31)
  const goRankPage = (p) => {
    const n = Math.max(0, Math.min(rankPages - 1, p));
    if (n === rankPage) return;
    playTone(n > rankPage ? 680 : 560, 0.04, "sine", 0.025);
    setRankPage(n);
  };
  // 랭킹 탭 한 줄(4위부터 · 목록 밖 내 줄) — 컴포넌트가 아니라 그리는 함수(렌더마다 새 컴포넌트가 되어 줄이 다시 붙지 않게)
  //   검색으로 고른 줄(isHit)은 붉은 왼쪽 선 + 옅은 바탕 — 목록 밖 내 줄(따로 그린 줄)에는 붙이지 않는다(같은 사람이 두 번 표시되지 않게)
  const rankLine = (r, isMe, outside = false) => {
    const isHit = !outside && !!rankTarget && r.userId === rankTarget;
    return (
    <div
      key={r.userId}
      data-rank-me={isMe ? "1" : undefined}
      data-rank-hit={isHit ? "1" : undefined}
      className={`flex items-center gap-3.5 py-3.5 transition-colors ${isMe || isHit ? "bg-[#e91e3f]/[0.05]" : ""} ${isHit ? "shadow-[inset_3px_0_0_#e91e3f]" : ""}`}
      style={(isMe && rankFlash) || (isHit && hitFlash) ? { animation: "rankMeFlash 1.4s ease-out" } : undefined}
    >
      {/* 순위 */}
      <span className={`shrink-0 w-9 text-center tabular-nums ${r.rank <= 3 ? "text-[15px] font-black text-[#e91e3f]" : "text-[13px] font-black text-[#a3a3a3]"}`}>
        {r.rank}
      </span>

      {/* 이름 · 레벨 */}
      <div className="min-w-0 flex-1">
        <p className={`flex items-center gap-1.5 min-w-0 text-[13px] font-black ${isMe ? "text-[#e91e3f]" : "text-[#131313]"}`}>
          <span className="min-w-0 truncate">{r.name}</span>
          <RankBadges badges={r.badges} />
          {isMe && <span className="shrink-0 text-[10px] font-black text-[#e91e3f]/70">나</span>}
        </p>
        <p className="text-[11px] text-[#a3a3a3] tabular-nums mt-0.5">Lv.{r.level ?? 0}</p>
      </div>

      {/* 값 */}
      <span className="shrink-0 whitespace-nowrap text-[13px] font-black text-[#131313] tabular-nums">
        {rankValueOf(rankMode, r)}
      </span>
    </div>
    );
  };

  const voiceTracked = isVoiceTimeTracked();
  const questPool = quests?.pool?.[questPeriod] || null;
  // 📌 바꾸기(리롤) 칩 — 그 주기 남은 무료 · 다음 유료 값(서버 pool[주기].reroll — left · price · can)
  const rrNow = !guest ? questPool?.reroll || null : null;
  const rrFree = Math.max(0, Number(rrNow?.left) || 0);
  const rrPrice = Math.max(0, Number(rrNow?.price) || 0);
  // 탭마다 진행 수(끝낸 것 / 전체) — 탭 옆 「2/3」
  const questCount = { daily: [0, 0], weekly: [0, 0], monthly: [0, 0] };
  for (const q of questAll) {
    const c = questCount[q.period || "daily"];
    if (!c) continue;
    c[1] += 1;
    if (q.claimed || q.done) c[0] += 1;
  }
  // 탭에 붙일 '받을 수 있는 보상' 개수
  const claimableBy = { daily: 0, weekly: 0, monthly: 0 };
  for (const q of questAll) if (q.claimable) claimableBy[q.period || "daily"]++;
  // 모두 받기 단추 · 모바일 아이콘 배지 — 주기 상관없이 받을 수 있는 퀘스트 수
  const claimableAll = claimableBy.daily + claimableBy.weekly + claimableBy.monthly;

  // 진행 중 이벤트 — 대시보드 맨 아래 판(EventBoard). null = 불러오는 중(자리를 잡는다), [] = 없음(판을 숨긴다)
  const [events, setEvents] = useState(null);
  const [eventPosts, setEventPosts] = useState(null); // 이벤트 글 전부(끝난 것도) — 「시즌」 진행표의 이벤트 기간 띠

  // 모바일 대시보드 — 섹션을 길게 늘어놓지 않고 아이콘으로 골라 하나씩 본다
  const [mSec, setMSec] = useState("quest");
  const mNavRef = useRef(null); // 예전 아이콘 줄(!foldOn)
  // 아이콘 줄은 헤더 아래에 붙었을 때만 흰 바탕 — 평소에 깔면 위 카드 그림자가 줄 윗변에서 뚝 잘린다
  const [mNavStuck, setMNavStuck] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      const n = mNavRef.current;
      const v = !!n && n.getBoundingClientRect().top <= 61;
      setMNavStuck((p) => (p === v ? p : v));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [meLoaded, foldOn]);
  const dashCardRef = useRef(null);
  const petHomeRef = useRef(null); // 카드 오른쪽 아래 펫(PetPerch — 돌아다니는 동안 숨는다)
  // 📌 2026-11-02 랭킹 · 안내도 대시보드 판 안에서 — 운영자 "랭킹 탭을 눌러, 그러면 애니메이션으로 카드가 사라지고 왼쪽으로 선이 싹 늘어나, 그다음에 랭킹이 나오면".
  //    deskView = 지금 그려 둔 판(my | rank | intro). 대시보드 ↔ 넓은 판(랭킹 · 안내)이 바뀌면 ① 지금 판이 빠지고(deskOut 220ms)
  //    ② 판을 바꾼다 — 넓은 판이면 카드 묶음 · 대시보드 판을 숨기고 제목 줄 밑선이 왼쪽 끝까지 늘어난 뒤 내용이 올라온다(deskEnter — 늦춘 desk-in).
  //    돌아올 땐 거꾸로(선이 줄고 카드가 왼쪽에서 들어온다). 탭 글자 · 시즌 줄은 늘 제자리. 랭킹 ↔ 안내는 내용만 바꿔 끼운다.
  //    첫 화면(주소 ?tab=rank 로 바로 연 경우 등)은 움직임 없이 바로
  const [deskView, setDeskView] = useState(activeMainTab);
  const [deskOut, setDeskOut] = useState(false);
  const [deskEnterN, setDeskEnterN] = useState(0); // 들어올 때마다 +1 — 같은 값이 이어져도 타이머를 새로 건다
  const [deskEnter, setDeskEnter] = useState(false);
  const [deskCardH, setDeskCardH] = useState(0); // 카드 묶음 높이 — 접히고 펴지는 애니메이션(max-height)이 쓴다
  const deskMountAt = useRef(0);
  const deskGridRef = useRef(null);
  useEffect(() => { deskMountAt.current = performance.now(); }, []);
  // 판 맨 위(시즌 줄 · 제목 줄 · 폰 섹션 줄) 자리 — 내려 본 채 판을 바꾸면 새 판 중간에 떨어지므로 그 아래로 올린다
  const deskTopY = () => {
    const g = deskGridRef.current;
    if (!g || !isLgNow()) return null;
    const hd = document.querySelector("header");
    const HEAD = hd ? Math.round(hd.getBoundingClientRect().height) : 60;
    return Math.max(0, Math.round(g.getBoundingClientRect().top + window.scrollY - HEAD - 12));
  };
  useEffect(() => {
    // 빠지는 중에 원래 판으로 되돌아오면(빠지는 시간 안에 다시 누름) 옅어진 채로 남지 않게 되돌린다
    if (activeMainTab === deskView) { setDeskOut(false); return; }
    // 폰(lg 미만)은 카드가 그대로라 다른 섹션처럼 바로 바꾼다(빠짐 · 접힘 · 선은 PC 만)
    if (performance.now() - deskMountAt.current < 800 || (activeMainTab === "my") === (deskView === "my") || !isLgNow()) {
      startTransition(() => { setDeskView(activeMainTab); setDeskOut(false); });
      return;
    }
    // 대시보드에서 나갈 때 — 카드 높이를 재 두고(접힘), 빠지는 동안 판 맨 위로 부드럽게 올린다(바뀐 뒤 툭 튀지 않게)
    if (deskView === "my") { const h = dashCardRef.current?.offsetHeight; if (h) setDeskCardH(h); }
    setDeskOut(true);
    const top0 = deskTopY();
    if (top0 != null && window.scrollY > top0 + 4) window.scrollTo({ top: top0, behavior: "smooth" });
    // 📌 판 바꾸기는 나눠 그린다(startTransition) — 큰 판(대시보드 · 랭킹)을 한 번에 다시 그리면 느린 폰에서 0.1~0.2초 멈췄다(11/2 실측 · 운영자 "약간 버벅임")
    const t = setTimeout(() => {
      startTransition(() => {
        setDeskView(activeMainTab);
        setDeskOut(false);
        setDeskEnter(true);
        setDeskEnterN((n) => n + 1);
      });
      requestAnimationFrame(() => {
        const top = deskTopY();
        if (top != null && window.scrollY > top + 4) window.scrollTo({ top });
      });
    }, deskView === "my" ? 300 : 220);
    return () => clearTimeout(t);
  }, [activeMainTab, deskView]);
  useEffect(() => {
    if (!deskEnterN) return;
    const t = setTimeout(() => setDeskEnter(false), 1100);
    return () => clearTimeout(t);
  }, [deskEnterN]);
  const deskWide = deskView !== "my";
  // 📌 랭킹을 다시 열면 첫 쪽(1위)부터 — 운영자 "내 순위로 누르고 다른 탭으로 갔다 다시 랭킹 누르면 그 자리 그대로야. 다시 1위 화면". 기준(현재 · 누적 …)은 그대로 둔다
  const rankPrevMain = useRef(activeMainTab);
  useEffect(() => {
    if (activeMainTab === "rank" && rankPrevMain.current !== "rank") { setRankPage(0); setRankTarget(""); setRankSeason(0); }
    if (activeMainTab !== "rank") setRankSeasonOpen(false);
    rankPrevMain.current = activeMainTab;
  }, [activeMainTab]);
  // 📌 2026-11-02 「나 / 시간」 — 섹션 줄 = 오른쪽 판의 시간: 오늘(지금 — 퀘스트 · 획득 피드 · 이벤트 글) · 기록(지난, 로그인했을 때만) · 목표(앞으로)
  //    + 랭킹 · 안내(main — 따로 있던 탭 줄에서 옮겨 왔다. 폰 랭킹은 TOP 10 대신 전체 순위). 순서는 PC 제목 줄과 같다.
  //    키 quest 가 「오늘」(옛 주소 · 퀘스트 배지를 그대로 쓴다)
  const mobSecs = [
    { k: "quest", l: "오늘", icon: "clock", n: claimableAll },
    ...(!guest ? [{ k: "record", l: "기록", icon: "trend", n: 0 }] : []),
    { k: "table", l: "목표", icon: "flag", n: 0 },
    { k: "season", l: "시즌", d: "M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z", n: 0, main: true },
    { k: "rank", l: "랭킹", icon: "trophy", n: 0, main: true },
    { k: "intro", l: "안내", d: "M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z", n: 0, main: true },
  ];
  const mSecOn = mobSecs.some((x) => x.k === mSec && !x.main) ? mSec : "quest";
  const cardBoxRef = useRef(null);
  const { moveRef: foldMoveRef, clipRef: foldClipRef, keepRef: foldKeepRef, lowRef: cardLowRef, moreRef: cardMoreRef, fold: foldCard, tap: tapCard, moving: foldMoving } = useCardFold(`${activeMainTab}|${mSecOn}`, dashCardRef, cardBoxRef, foldOn);
  // PC — 오른쪽 위 단추(기록 · XP 테이블)를 켜면 그 판 하나만, 아니면 지금(퀘스트 · 랭킹 | 획득 피드). 넓은 판(랭킹 · 안내)이면 다 숨긴다
  //    📌 시뮬레이터는 2026-10-01 뺐다(나중에 다시 만들 예정 — 옛 코드는 14ae06a 이전 git 기록)
  const deskOverview = mSecOn !== "table" && mSecOn !== "record";
  // 판이 빠질 때 옅어지고(deskOut), 돌아와 들어올 때 늦춰 올라온다(deskEnter — 선이 다 줄어든 뒤)
  // 돌아올 때 빈 화면이 길면 버벅여 보인다(운영자 "랭킹에서 오늘 기록 목표로 갈 때 약간 버벅임") — 선이 줄어드는 동안 카드 · 판이 겹쳐 들어온다. 폰은 선이 없어 더 일찍
  const deskFx = deskOut ? "opacity-0 transition-opacity duration-200" : deskEnter ? "desk-in [--desk-d:200ms] max-lg:[--desk-d:80ms]" : "";
  // 📌 2026-11-14 판 바꾸기(오늘 · 기록 · 목표 · 랭킹 · 안내 · 시즌, 폰 섹션) — 툭 바뀌던 것을 들어오는 판만 lv-in(4px 떠오름).
  //    판이 한 번 바뀐 뒤부터 판마다 lv-in 을 달아 둔다 — 숨김(display none)에서 보이게 되는 판만 움직이고 그대로 있던 판은 그대로. 첫 그림은 없음.
  //    대시보드로 돌아올 땐 위 desk-in 이 이긴다(같은 굵기 · 뒤에 적힌 규칙). 탭 줄은 그대로
  const viewKey = `${deskView}|${mSecOn}`;
  const [viewSeen, setViewSeen] = useState(viewKey);
  const [viewMoved, setViewMoved] = useState(false);
  if (viewSeen !== viewKey) {
    setViewSeen(viewKey);
    if (!viewMoved) setViewMoved(true);
  }
  const inFx = viewMoved ? "lv-in" : "";
  const secCls = (k) => (deskWide ? "hidden" : `${mSecOn === k ? "block" : "hidden"} ${deskOverview ? "lg:block" : "lg:hidden"} ${deskFx} ${inFx}`);
  // 📌 옛 주소(?tab=table · ?tab=sim) — 테이블은 그 카테고리로, 시뮬레이터(없어짐)는 현황으로 연다. ?tab=record 는 기록
  //    주소 정리는 replaceState 로(위 ?tab=pass 와 같은 이유)
  useEffect(() => {
    if (tabParam !== "table" && tabParam !== "sim" && tabParam !== "record") return;
    setMSec(tabParam === "sim" ? "quest" : tabParam);
    const u = new URL(window.location.href);
    u.searchParams.delete("tab");
    window.history.replaceState(null, "", u.pathname + u.search + u.hash);
  }, [tabParam]);
  const pickSec = (k) => {
    // 랭킹 · 안내 — 폰은 카드를 그대로 두고 이 줄 바로 아래에(다른 섹션과 같다). 거기서 오늘 · 기록 · 목표를 고르면 대시보드 판으로
    const pick = () => {
      if (k === "season" || k === "rank" || k === "intro") setActiveMainTab(k);
      else {
        if (activeMainTab !== "my") setActiveMainTab("my");
        setMSec(k);
      }
    };
    // 새 판 — 카드를 접고 맨 위로: 고른 판의 첫 줄이 접힌 카드 바로 아래에 온다(같은 탭을 다시 눌러도). 판은 접히기 시작한 다음에 만든다(./useCardFold.js)
    if (foldOn) { foldCard(pick); return; }
    pick();
    const nav = mNavRef.current, card = dashCardRef.current;
    // 아이콘 줄이 위에 붙어 있을 때만 — 새 섹션의 첫 줄이 줄 바로 아래에 오게 올린다
    if (nav && card && nav.getBoundingClientRect().top <= 64) {
      requestAnimationFrame(() => window.scrollTo({ top: card.getBoundingClientRect().bottom + window.scrollY + 20 - nav.getBoundingClientRect().top }));
    }
  };
  // 「시즌」 판 「지난 시즌 ›」 — 「기록」으로 넘어가 지난 시즌 줄(#past-seasons)로 내린다. PC 는 카드가 다시 펼쳐진 뒤(넓은 판 → 대시보드 넘김이 끝난 다음)
  const goPast = () => {
    setActiveMainTab("my");
    setMSec("record");
    playTone(620, 0.04, "sine", 0.025);
    const phone = !isLgNow();
    let n = 0;
    const go = () => {
      const el = document.getElementById("past-seasons");
      if (!el || foldMoving()) { if (++n < 30) setTimeout(go, 100); return; }
      window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - (phone ? 140 : 100)), behavior: "smooth" });
    };
    setTimeout(go, phone ? (foldOn ? 520 : 80) : 900); // 폰은 카드가 다 접힌 뒤(./useCardFold.js)
  };
  // 📌 2026-11-02 「기록」 재료(/api/xp/records — 출석 날짜 · 이번 달 출석 · 오늘 채팅 수). 「기록」을 볼 때만 읽는다.
  //    보는 동안 1분마다 · 날이 바뀌거나(KST) 출석이 바뀌면 다시(자정을 넘겨 열어 둬도 어제를 오늘로 보지 않게)
  const [rec, setRec] = useState(null);
  const [recErr, setRecErr] = useState(false);
  const recKey = session?.user?.id && me && activeMainTab === "my" && mSecOn === "record" ? `${session.user.id}|${kstTodayStr()}|${me.lastAttendDate || ""}|${me.attendCount || 0}` : "";
  useEffect(() => {
    if (!recKey) return;
    let live = true;
    const load = () =>
      fetch("/api/xp/records", { cache: "no-store" })
        .then((r) => r.json())
        .then((j) => { if (!live) return; if (j?.success) { setRec(j.data); setRecErr(false); } else setRecErr(true); })
        .catch(() => { if (live) setRecErr(true); });
    load();
    const t = setInterval(() => { if (!document.hidden && !bossBusy()) load(); }, 60 * 1000);
    return () => { live = false; clearInterval(t); };
  }, [recKey]);


  // 📌 PC 대시보드 — 프로필 카드는 제자리에 서 있고 오른쪽 내용만 지나간다(2026-10-05 운영자 결정 "카드는 고정값이고 나머지가 움직이면" — 따라오기보다 "훨씬 깔끔하고 부드럽다").
  //    · 서 있는 자리 = 맨 위에서의 제자리(오른쪽 내용과 윗변이 맞는 곳). 화면이 낮아 다 안 들어가면 카드가 다 보일 만큼만 올라가 선다
  //    · 왼쪽 기둥(그리드 첫 줄) 안에서만 — 그 아래 전체 폭 섹션(획득 피드 등)을 덮지 않게, 기둥이 끝나면 같이 올라간다
  //    · 따라오기(가운데로 미끄러지기)는 "갑자기 훅 내려간다"로 반려 — 다시 만들지 말 것. 모바일(lg 미만)은 그대로
  const cardColRef = useRef(null);
  const seasonRowRef = useRef(null);
  const deskRowRef = useRef(null);
  const [fixTop, setFixTop] = useState(null);
  useEffect(() => {
    const col = cardColRef.current, card = dashCardRef.current;
    if (!col || !card) return;
    const calc = () => {
      // 📌 2026-12-06 넓은 폴드(실제 폴드 8 — PC 판 + 세로 바, 상단 바 없음)도 같은 길: 카드를 화면 키에 맞춰 세운다(판 zoom 은 1)
      const fold = isFoldNow() || isWideFoldNow();
      if (!fold) { card.style.zoom = ""; deskGridRef.current?.style.removeProperty("--lv-cardw"); }
      // 📌 2027-01-01 펼친 폴드 두 칸 — 카드가 탭 줄 아래에 서고, 화면보다 길면 아래 끝이 보일 때까지 같이 올라간 다음 선다
      if (isSideNow()) { setFixTop(card.offsetHeight ? Math.min(124, window.innerHeight - card.offsetHeight - 96) : null); return; }
      if (!isLgNow()) { setFixTop(null); return; }
      if (!card.isConnected || !card.offsetHeight) return; // 탭을 옮겨 카드가 빠지는 순간 — 잰 값을 0 으로 덮지 않는다
      const h = card.offsetHeight, H = window.innerHeight;
      // 📌 2026-12-05 펼친 폴더블(LEVEL 판 통째 0.8배) — 운영자 "카드 안 따라 내려오는데 이럴거면 그에 맞춰 뭘 수정을 하던지".
      //    카드가 화면 키(540 안팎)보다 길어 붙이지 못했다 → 카드 묶음만 화면 키에 들어가게 더 줄여(zoom) PC 처럼 제자리에 세운다. 카드 칸 폭도 같이 줄인다(--lv-cardw · globals.css)
      //    offsetHeight 는 자기 zoom 과 상관없는 안쪽 px 라 몇 번을 재도 같은 배율이 나온다(ResizeObserver 가 돌아도 흔들리지 않음). top 은 카드 안쪽 px(보이는 값 ÷ 배율)
      if (fold) {
        const pg = card.closest(".lv-page");
        const zp = parseFloat(pg ? getComputedStyle(pg).zoom : "1") || 1;
        const pr = card.querySelector("[data-pet-perch]") ? 41 : 0;
        const kz = Math.min(1, Math.floor(((H - 24) / ((h + pr) * zp)) * 100) / 100);
        card.style.zoom = kz < 1 ? String(kz) : "";
        deskGridRef.current?.style.setProperty("--lv-cardw", `${Math.floor(360 * kz)}px`);
        const z = zp * kz;
        const home = col.getBoundingClientRect().top + window.scrollY;
        setFixTop(Math.round(Math.max(12 + pr * z, Math.min(home, H - h * z - 12)) / z));
        return;
      }
      // 상단 바 높이는 재서 쓴다 — 카드는 절대 상단 바 밑으로 들어가지 않는다("랭킹 다녀오면 카드 윗부분이 바 밑에 숨는다")
      const hd = document.querySelector("header");
      const HEAD = Math.max(60, hd ? Math.round(hd.getBoundingClientRect().height) : 60);
      // 📌 펫을 끼면(2026-11-07 카드 위에 걸터앉음) 그만큼 위를 비운다 — 상단 바에 머리가 잘리지 않게
      const petRoom = card.querySelector("[data-pet-perch]") ? 41 : 0;
      // 화면이 낮아 카드가 다 안 들어가면 붙이지 않는다 — 그냥 같이 스크롤(아래까지 내려 볼 수 있게)
      if (h + HEAD + 16 + petRoom > H) { setFixTop(null); return; }
      // 맨 위에서의 자리 — 기둥 맨 위 시즌 줄(2026-11-02) 아래
      const sr = seasonRowRef.current;
      const pre = sr && sr.offsetHeight ? sr.offsetHeight + (parseFloat(getComputedStyle(sr).marginBottom) || 0) : 0; // PC 는 시즌 줄이 없다(0)
      const home = Math.round(col.getBoundingClientRect().top + window.scrollY + pre);
      setFixTop(Math.max(HEAD + 8 + petRoom, Math.min(home, H - h - 8)));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(card); ro.observe(col); ro.observe(document.body); // 위쪽 내용이 늦게 들어와 자리가 밀려도 다시 잰다
    window.addEventListener("resize", calc);
    return () => { ro.disconnect(); window.removeEventListener("resize", calc); };
    // 카드가 생기고 없어질 때만 다시 건다 — 대시보드 탭은 랭킹 · 안내로 옮기면 카드가 빠졌다가 새로 생긴다(activeMainTab).
    //   내 정보가 새로 올 때마다(실시간 동기화) 다시 걸 필요는 없다
    //   📌 펫을 끼거나 빼면 다시 잰다 — 카드 위 41px 를 비워야 머리가 상단 바에 닿지 않는다(petRoom)
  }, [meLoaded, Boolean(me), guest, activeMainTab, Boolean(me?.pet)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // 진행 중인 것만 — 종료 태그 · 종료일이 지난 글 · 시작 전 글은 뺀다 (app/event/page.tsx getEventStatus 와 같은 판정)
    const todayStr = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10).replace(/-/g, ".");
    const ongoing = (ev) => {
      if (ev?.eventTag === "종료") return false;
      if (!ev?.eventPeriod) return true;
      const [startStr = "", endStr = ""] = String(ev.eventPeriod).split("~").map((s) => s.trim());
      if (endStr && endStr !== "상시" && endStr < todayStr) return false;
      return !(startStr > todayStr);
    };
    fetch("/api/posts?category=이벤트", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { const list = Array.isArray(d?.data) ? d.data : []; setEventPosts(list); setEvents(list.filter(ongoing).slice(0, 3)); })
      // 못 읽으면 없는 것으로 — 잡아 둔 자리를 거둔다
      .catch(() => setEvents([]));
  }, []);


  // 📌 현재 XP 정책 — 레벨 대시보드에서 값을 바꾸면 이 페이지 수치도 즉시 따라간다
  const [policy, setPolicy] = useState(null);
  const loadPolicy = useCallback(() => fetch("/api/xp/policy", { cache: "no-store" })
    .then((r) => r.json())
    .then((d) => { if (d?.success) setPolicy(d.data); })
    .catch(() => {}), []);
  useEffect(() => { loadPolicy(); }, [loadPolicy]);
  // 대시보드에서 저장한 값이 열려 있는 화면에도 반영되도록 주기 갱신 — 드물게 바뀌는 설정이라 5분(창으로 돌아오면 1분 지났을 때 바로, 2026-11-05 — 예전 30초)
  useVisiblePoll(loadPolicy, 5 * 60 * 1000, { backMs: 60 * 1000 });

  // 정책값 헬퍼 (로드 전에는 기존 기본값 사용)
  const P = {
    chatXp: policy?.chatXp ?? 200, // (구) 고정 지급량 — 화면은 아래 min/max 랜덤 구간을 쓴다
    // 채팅 랜덤 구간 · 강화 정책 — lib/enhance.js 가 같은 키를 읽는다
    chatXpMin: policy?.chatXpMin ?? 50,
    chatXpMax: policy?.chatXpMax ?? 500,
    chatEnhanceStep: policy?.chatEnhanceStep ?? 50,
    chatEnhanceMax: policy?.chatEnhanceMax ?? 10,
    chatEnhanceBaseCost: policy?.chatEnhanceBaseCost ?? 20000,
    chatEnhanceCostGrowthPct: policy?.chatEnhanceCostGrowthPct ?? 50,
    voiceEnhanceStep: policy?.voiceEnhanceStep ?? 300,
    voiceEnhanceMax: policy?.voiceEnhanceMax ?? 10,
    voiceEnhanceBaseCost: policy?.voiceEnhanceBaseCost ?? 50000,
    voiceEnhanceCostGrowthPct: policy?.voiceEnhanceCostGrowthPct ?? 50,
    chatCooldownSec: policy?.chatCooldownSec ?? 60,
    voiceXp: policy?.voiceXp ?? 3000,
    voiceIntervalSec: policy?.voiceIntervalSec ?? 300,
    attendXp: policy?.attendXp ?? 7000,
    // 출석 인정 기준 (음성 누적 분) — 빠져 있어서 안내 탭에 숫자가 통째로 비어 나왔다
    attendVoiceMin: policy?.attendVoiceMin ?? 60,
    // 연속 출석 보너스 규칙 — 꺼져 있으면 [] (api/xp/policy)
    attendStreakRules: Array.isArray(policy?.attendStreakRules) ? policy.attendStreakRules : [],
    muteMode: policy?.muteMode ?? "reduce",
    muteReducePct: policy?.muteReducePct ?? 90,
    muteTarget: policy?.muteTarget ?? "both",
  };
  const P_voiceMin = Math.max(1, Math.round(P.voiceIntervalSec / 60));
  const P_chatMin = Math.max(1, Math.round(P.chatCooldownSec / 60));
  // 채팅 기본 구간(강화 0) — 안내 문구용. 내 강화 상태는 정책 + 내 단계로 화면에서 바로 만든다 (서버 응답과 같은 식)
  const P_chatBase = chatRange(P, 0);
  // 📌 강화 비용 할인(아이템 효과) — 화면 비용을 서버(api/xp/enhance)가 실제로 빼는 값과 같게
  const enhDisc = Number(me?.enhanceDiscount) || 0;
  //    강화 쿠폰(소모형)은 강화 창에서 고른 것만 더 빼므로 여기 넣지 않는다(app/level/EnhanceWindow).
  //    시즌 2 까지 보이는 예전 창(EnhanceModal)은 고르기가 없어 가장 큰 쿠폰이 저절로 쓰인다 — 다음 1번 비용에 더한다(서버 lib/enhanceCoupon pickCoupon 과 같게, 합해 50% 까지)
  const enhCoupon = look3 === false ? Number(me?.enhanceCoupon) || 0 : 0;
  const enhNextDisc = enhCoupon ? Math.min(50, enhDisc + enhCoupon) : enhDisc;
  const enh = (() => {
    const v = buildEnhanceView(P, me);
    if (!enhNextDisc) return v;
    const d = (x) => ({ ...x, nextCost: x.nextCost == null ? x.nextCost : discountedCost(x.nextCost, enhNextDisc) });
    return { ...v, chat: d(v.chat), voice: d(v.voice) };
  })();
  const enhOpen = enh.chat.max > 0 || enh.voice.max > 0;
  // 렌더 중에 바로 넘긴다(위 tabSeen 과 같은 방식) — 효과로 미루면 한 번 더 그린다
  if (enhFromUrl && me && enhOpen) {
    setEnhFromUrl(false);
    setEnhModal(true);
  }
  // 📌 지금 내 조건으로 1회에 받는 XP — 봇 chatXp/voiceXp 의 식과 같은 항목만 더한다
  //    (채널별 부스트·음소거 감소는 상황마다 달라 뺀다). 내역 칩은 0 인 항목을 생략한다.
  const gain = (() => {
    const buff = Math.max(0, Number(me?.buffXp) || 0);
    const boost = Math.max(0, Number(me?.boostXp) || 0);
    // 보유 아이템 기본 효과 — 채팅 · 음성 따로 (봇 basic-chat · basic-voice 와 같은 값)
    const itemChat = Math.max(0, Number(me?.itemChatXp) || 0);
    const itemVoice = Math.max(0, Number(me?.itemVoiceXp) || 0);
    const chatEnh = enh.chat.level * enh.chat.step;
    const tier = getVoiceBonus(me?.level || 0);
    const voiceEnh = enh.voice.bonus || 0;
    const attendBuff = Math.max(0, Number(me?.attendBuffXp) || 0);
    const attendItem = Math.min(attendBuff, Math.max(0, Number(me?.attendItemXp) || 0));
    const attendRole = attendBuff - attendItem;
    const fmt = (n) => n.toLocaleString();
    const extra = [buff > 0 && { l: "역할", v: `+${fmt(buff)}` }, boost > 0 && { l: "부스트", v: `+${fmt(boost)}` }].filter(Boolean);
    // 📌 핫타임(2026-10-19 운영자 "세부 효과에 핫타임도 넣어 · 핫타임 수치가 있어야지") — 봇과 같은 식: 채팅은 굴린 값(기본 + 강화) × 배수(반올림),
    //    음성은 (기본 + 등급 + 강화) × 배수. 역할 · 부스트 · 아이템 · 출석에는 붙지 않는다. 기간 밖이면 줄 없음(/api/xp/me hotTime)
    const hm = me?.hotTime?.on ? Math.max(1, Number(me.hotTime.mult) || 1) : 1;
    const hl = `핫타임 ×${hm.toLocaleString("en-US", { maximumFractionDigits: 1 })}`;
    const chatHot = (x) => Math.round(x * hm) - x;
    const hotLo = hm > 1 ? chatHot(enh.chat.range[0]) : 0;
    const hotHi = hm > 1 ? chatHot(enh.chat.range[1]) : 0;
    const voiceHot = hm > 1 ? Math.round((P.voiceXp + tier + voiceEnh) * (hm - 1)) : 0;
    return {
      chatLo: enh.chat.range[0] + hotLo + buff + boost + itemChat,
      chatHi: enh.chat.range[1] + hotHi + buff + boost + itemChat,
      chatParts: [{ l: "기본", v: `${fmt(P_chatBase[0])}~${fmt(P_chatBase[1])}` }, chatEnh > 0 && { l: "강화", v: `+${fmt(chatEnh)}` }, hm > 1 && { l: hl, v: `+${fmt(hotLo)}~${fmt(hotHi)}` }, ...extra, itemChat > 0 && { l: "아이템", v: `+${fmt(itemChat)}` }].filter(Boolean),
      voice: P.voiceXp + tier + voiceEnh + voiceHot + buff + boost + itemVoice,
      voiceParts: [{ l: "기본", v: fmt(P.voiceXp) }, tier > 0 && { l: tierCur?.name ? `등급 · ${tierCur.name}` : "등급", v: `+${fmt(tier)}` }, voiceEnh > 0 && { l: "강화", v: `+${fmt(voiceEnh)}` }, hm > 1 && { l: hl, v: `+${fmt(voiceHot)}` }, ...extra, itemVoice > 0 && { l: "아이템", v: `+${fmt(itemVoice)}` }].filter(Boolean),
      // 📌 출석 1회 — 시뮬레이터 출석 줄과 같은 값(기본 + 역할 · 아이템 출석 가산). 아이템 몫은 서버가 따로 준다(attendItemXp)
      attend: P.attendXp + attendBuff,
      attendParts: [{ l: "기본", v: fmt(P.attendXp) }, attendRole > 0 && { l: "역할", v: `+${fmt(attendRole)}` }, attendItem > 0 && { l: "아이템", v: `+${fmt(attendItem)}` }].filter(Boolean),
      // 연속 출석 보너스 — 합계에는 넣지 않는다(그날 연속 일수가 맞을 때만). 봇 streakBonusOf 와 같은 규칙: days 일째 한 번, repeat 면 배수마다
      streakParts: P.attendStreakRules.map((r) => ({
        l: `연속 ${fmt(r.days)}일${r.repeat ? "마다" : ""}`,
        v: [r.xp > 0 && `+${fmt(r.xp)}`, r.point > 0 && `+${fmt(r.point)} 빙옥`].filter(Boolean).join(" · "),
      })),
    };
  })();

  // 티어 지급량은 관리자가 정한 기본 음성 XP 위에 얹힌다 (P 정의 이후여야 한다)
  const tierCurXp = P.voiceXp + tierCur.bonus;
  const tierNextXp = tierNext ? P.voiceXp + tierNext.bonus : null;

  // SYSTEM : LEVEL 공개 여부 — 리뉴얼 후 10월 공개. 비공개면 관리자 외에는 아래 예고 화면만 본다(isAdminUser = 관리자로 보는 중 — 유저 화면이면 예고 화면).
  const levelOpen = !!policy?.levelPublic || isAdminUser;
  // ARCTIC 상점 동선 — 공개 전에는 관리자에게만 노출 (policy.shopPublic). 레벨이 닫혀 있으면 함께 닫힌다.
  const canSeeShop = (!!policy?.shopPublic && levelOpen) || isAdminUser;

  // 📌 승급 화면 — 지금 등급이 마지막으로 본 등급(me.promoSeen)보다 높으면 한 번 띄운다(app/level/PromoOverlay).
  //    promoSeen 이 없으면(처음) 지금 등급을 조용히 적는다 — 기능을 넣기 전부터 그 등급이던 사람에게는 띄우지 않는다.
  //    등급이 내려가 있으면 본 등급도 지금 등급으로 조용히 내린다 — 다시 올라가면 승급 화면이 또 뜬다
  //    닫으면 서버에 적는다(app/api/xp/promo-seen). 관리자는 /level?promo=<등급 키> 로 미리 볼 수 있다(적지 않는다)
  const [promo, setPromo] = useState(null); // { from, to, preview }
  const promoShownRef = useRef(-1);
  const promoInitRef = useRef(false);
  const savePromoSeen = useCallback((tier) => {
    fetch("/api/xp/promo-seen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tier }) }).catch(() => {});
    setMe((cur) => (cur ? { ...cur, promoSeen: tier } : cur));
  }, []);
  useEffect(() => {
    if (!me || guest || !levelOpen) return;
    const ti = getTierIndex(me.level || 0);
    if (me.promoSeen == null) {
      if (!promoInitRef.current) { promoInitRef.current = true; savePromoSeen(ti); }
      return;
    }
    if (ti < me.promoSeen) {
      promoShownRef.current = -1;
      savePromoSeen(ti);
      return;
    }
    if (ti > me.promoSeen && promoShownRef.current < ti) {
      promoShownRef.current = ti;
      setPromo({ from: me.promoSeen, to: ti });
    }
  }, [me?.level, me?.promoSeen, guest, levelOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!isAdminUser) return;
    const k = new URLSearchParams(window.location.search).get("promo");
    const to = VOICE_TIERS.findIndex((t) => t.key === k);
    if (to >= 0) setPromo({ from: to - 1, to, preview: true });
  }, [isAdminUser]);
  // 📌 2026-12-25 선물 연출 — 아직 안 연 선물(me.gift — lib/levelGift)이 있으면 들어올 때 한 번. 승급 화면 다음, 이벤트 팝업 앞. 관리자는 /level?gift=1 로 미리 본다
  const [giftDone, setGiftDone] = useState(false);
  const giftTest = isAdminUser && searchParams.get("gift") === "1";
  const giftOn = !giftDone && !guest && levelOpen && !!me && (!!me.gift || giftTest);
  // 📌 2027-01-01 이벤트 팝업은 내 정보를 기다리지 않고 들어오자마자 뜬다(운영자 「바로바로」) — 그 사이 온 승급 화면 · 선물 연출은 팝업을 닫은 뒤에
  const [popOn, setPopOn] = useState(false);
  // 📌 2026-12-30 시즌 3 시작 영상(./OpeningFilm) — 운영자 "시즌 3 딱 시작하고 system : level 들어가면 이 영상이 나오게 하고 항해로 갈 수 있게 유도 … 항해를 들어가면 딱 프롤로그 글 보이게".
  //    틀지는 서버가 정한다 — 아래 항해 입구 조회(/api/explore?peek=1)의 opening: 항해가 이 사람에게 열림 + 시즌 3 시작 뒤(테스트 사이트는 지금부터) + 아직 안 봄(계정당 한 번 · lib/explore.js exploreOpeningPeek).
  //    그래서 본 사이트는 EXPLORE_ON(lib/wip)을 켜고 항해 시작 시각이 지나야 나온다. 봤다는 건 끝 장면(끝까지 봄 · 건너뜀)에서 적는다(/api/explore/opening)
  //    차례는 맨 앞 — 답을 기다리는 동안(openingWait · 내 정보가 온 뒤 길어야 3초)과 트는 동안(openingBusy) 승급 화면 · 선물 연출 · 이벤트 팝업 · 업적 알림 · 배경 음악이 기다린다.
  //    「항해 시작」으로 항해에 들어가 있는 동안(openingTrip)에도 승급 화면 · 선물 연출 · 이벤트 팝업 · 업적 알림은 기다렸다가 대시보드로 돌아오면 뜬다(프롤로그 글 위에 업적 알림이 겹쳤다).
  //    답은 처음 온 것만 쓴다(늦게 온 답이 다른 연출을 끊지 않게). 관리자는 /level?opening=1 로 미리 본다(적지 않는다)
  const [opening, setOpening] = useState(null); // null 아직 모름 · true 틀 차례 · false 안 틂
  const [openingDone, setOpeningDone] = useState(false);
  const [openingTrip, setOpeningTrip] = useState(false);
  const [openingLanded, setOpeningLanded] = useState(false);
  const openingTest = isAdminUser && searchParams.get("opening") === "1";
  const openingWait = EXPLORE_ON && opening === null && authReady && !!session?.user && levelOpen;
  const openingBusy = !openingDone && !guest && (openingTest || openingWait || opening === true);
  const openingOn = !openingDone && !guest && levelOpen && !!me && (openingTest || opening === true);
  const openingHold = openingBusy || openingTrip;
  // 답이 늦으면 3초 뒤 「안 틂」으로 넘긴다 — 내 정보(me)가 온 뒤부터 센다(그 전엔 어차피 아무것도 안 뜬다. 서버가 막 깨어난 첫 요청은 둘 다 6초쯤 걸려, 입장 때부터 세면 영상이 그냥 넘어갔다)
  const openingClock = openingWait && !!me;
  useEffect(() => {
    if (!openingClock) return undefined;
    const t = setTimeout(() => setOpening((v) => (v === null ? false : v)), 3000);
    return () => clearTimeout(t);
  }, [openingClock]);
  // 📌 2027-01-01 이미 본 계정은 이 기기에 적어 두고 다음 접속부터 답을 기다리지 않는다 — 기다리는 동안 이벤트 팝업이 늦던 것(운영자 「들어오면 바로바로 보이게」)
  const openingUid = useRef("");
  const seenOpening = useCallback(() => {
    fetch("/api/explore/opening", { method: "POST", keepalive: true }).catch(() => {});
  }, []);
  // 폰은 항해 창을 누를 때 실어 온다 — 영상이 도는 동안 미리 받아 두어 「항해 시작」 뒤가 비지 않게
  useEffect(() => {
    if (openingOn) import("../components/ExploreWindow").catch(() => {});
  }, [openingOn]);
  // 📌 2026-12-25 LEVEL 배경 음악(lib/levelBgm) — 정보가 온 뒤부터. 승급 화면(자기 소리가 있음)이 끝난 뒤. 선물 연출에서도 처음부터(운영자 "선물 연출에서 그냥 바로 나오게") — 첫 누름에 바로 나오게 미리 받아 둔다
  const bgmOn = levelOpen && (guest || !!me) && !promo && !openingBusy;
  useEffect(() => { prepLevelBgm(giftOn); }, [giftOn]);
  useEffect(() => { setLevelBgm(bgmOn); }, [bgmOn]);
  useEffect(() => () => { prepLevelBgm(false); setLevelBgm(false); }, []);
  const closePromo = useCallback(() => {
    if (promo && !promo.preview) savePromoSeen(promo.to);
    setPromo(null);
  }, [promo, savePromoSeen]);

  // 📌 업적 — 프로필 카드 「업적」 칸 · 창(app/level/AchievementsModal) · 달성 알림. 서버는 app/api/xp/achievements.
  //    달성 알림은 승급 화면이 떠 있는 동안 미룬다(hold). 테스트 사이트는 받기가 잠기고(claimLocked) 본 기록은 이 브라우저에만.
  //    받으면 서버가 준 잔액(빙옥은 반영된 값 · XP 는 봇이 대기열을 처리하기 전 값)을 바로 넣고 내 정보를 다시 읽는다.
  //    XP 는 퀘스트 받기와 같이 봇이 넣은 뒤(약 30초) loadMe 가 "+N XP 획득" · 레벨 업 알림을 띄운다
  //    📌 ACHIEVEMENTS_ON(lib/achievements) 이 false 면(운영자 "업적은 추후에 하자") 칸 · 창 · 알림을 그리지 않고 훅도 아무것도 부르지 않는다 — 아이콘 줄은 업적 전 그대로
  const [achOpen, setAchOpen] = useState(false);
  const onAchBalance = useCallback((b) => {
    if (!b) return;
    const bx = Number(b.xp);
    if (prevXpRef.current && Number.isFinite(bx)) prevXpRef.current = { ...prevXpRef.current, xp: bx };
    setMe((m) => (m ? { ...m, xp: Number.isFinite(bx) ? bx : m.xp, point: Number.isFinite(Number(b.point)) ? Number(b.point) : m.point } : m));
    loadMe();
  }, [loadMe]);
  const ach = useAchievements({
    userId: session?.user?.id,
    enabled: ACHIEVEMENTS_ON && authReady && !!session?.user && levelOpen,
    hold: !!promo || openingHold,
    pushToast,
    onBalance: onAchBalance,
  });
  const AchWindow = look3 === false ? AchievementsOld : AchievementsModal; // 시즌 2 까지는 예전 창(look3)
  const AchToast = look3 === false ? AchievementNoticeOld : AchievementNotice;
  const achReload = ach.reload;
  const achDismiss = ach.dismiss;
  // 업적 창 여닫는 소리 — 가방 · 강화 · 패스와 겹치지 않게 B → F# 삼각파
  const openAch = useCallback(() => {
    setHubSwap(false);
    setAchOpen(true);
    achDismiss();
    achReload();
    if (relicSfxRef.current) return playRelicSfx("icon", { i: 3 });
    playTone(493.88, 0.06, "triangle", 0.03);
    setTimeout(() => playTone(739.99, 0.09, "triangle", 0.03), 90);
  }, [achReload, achDismiss]);
  const closeAch = useCallback(() => {
    setHubSwap(false);
    setAchOpen(false);
    playTone(622.25, 0.06, "triangle", 0.025);
    setTimeout(() => playTone(466.16, 0.08, "triangle", 0.025), 90);
  }, []);
  // 창 위 이동 탭으로 옮기기 — 여는 소리는 한 음만(여닫는 두 음은 카드에서 열 때)
  //    옮겨 갈 창의 내용이 아직이면(미리보기 패스) 지금 창을 그대로 두고, 오면 그때 옮긴다 — 창이 닫혔다 열리지 않게
  const [hubWait, setHubWait] = useState(false);
  const goHub = (id) => {
    if ({ bag: bagOpen, pass: passOpen, enh: enhModal, ach: achOpen }[id]) return;
    const wait = id === "pass" && passPreviewNew && !passPreview;
    setHubWait(wait);
    if (wait) return;
    setHubSwap(true);
    setBagOpen(id === "bag");
    setPassOpen(id === "pass");
    setEnhModal(id === "enh");
    setAchOpen(id === "ach");
    if (id === "bag") refreshItems();
    if (id === "ach") { achDismiss(); achReload(); }
    const i = { bag: 0, pass: 1, enh: 2, ach: 3 }[id];
    if (relicSfxRef.current) return playRelicSfx("icon", { i });
    playTone([587, 783.99, 659.25, 739.99][i], 0.07, i > 1 ? "triangle" : "sine", 0.03);
  };
  if (hubWait && passPreview) { setHubWait(false); if (bagOpen || enhModal || achOpen) { setHubSwap(true); setBagOpen(false); setEnhModal(false); setAchOpen(false); setPassOpen(true); } }
  const enhanceFromBag = (id) => {
    setEnhPick({ id });
    goHub("enh");
  };
  // 📌 시즌 3 항해 입구(2026-11-07) — 시즌 패스 옆. 열려 있는지만 가볍게 묻는다(?peek=1 — 진행 문서를 만들지 않는다). 지난번 답을 기억해 칸 수가 들썩이지 않게
  //    📌 EXPLORE_ON(lib/wip — 본 사이트는 아직 꺼 둠) 이 false 면 묻지도 않고 늘 닫힘(입구 · PC 우주 바탕 · 창 없음)
  const [exploreOn, setExploreOn] = useState(() => {
    if (!EXPLORE_ON) return false;
    try {
      return typeof window !== "undefined" && window.localStorage.getItem("explore-on") === "1";
    } catch {
      return false;
    }
  });
  const [exploreOpen, setExploreOpen] = useState(false);
  // 📌 2026-12-30 폰 카드 아래 띠(./VoyageStrip.js)에 보일 지금 자리 — 같은 답의 spot. undefined 아직 · null 못 읽음. 항해 창을 닫으면 다시 묻는다(peekExplore)
  const [exploreSpot, setExploreSpot] = useState(undefined);
  const peekSeq = useRef(0);
  const peekExplore = useCallback(() => {
    const seq = ++peekSeq.current;
    fetch("/api/explore?peek=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (seq !== peekSeq.current) return;
        const on = !!j?.on;
        setExploreOn(on);
        if (on && !j.opening) markOpeningSeen(openingUid.current); // 이미 본 계정 — 다음부터는 답을 기다리지 않는다
        const s = j?.spot || null;
        setExploreSpot(s && { ...s, travel: s.travel ? { ...s.travel, end: Date.now() + s.travel.left } : null });
        setOpening((v) => (v === null ? on && !!j?.opening : v)); // 시즌 3 시작 영상을 틀 차례인지(위 opening) — 처음 온 답만
        try {
          window.localStorage.setItem("explore-on", on ? "1" : "0");
        } catch {}
      })
      .catch(() => {
        if (seq !== peekSeq.current) return;
        setExploreSpot((v) => v || null);
        setOpening((v) => (v === null ? false : v));
      });
  }, []);
  useEffect(() => {
    if (!EXPLORE_ON || !authReady || !session?.user || !levelOpen) return undefined;
    openingUid.current = String(session.user.id || session.user.name || "");
    if (openingSeenHere(openingUid.current)) setOpening((v) => (v === null ? false : v));
    peekExplore();
    return () => {
      peekSeq.current++;
    };
  }, [authReady, session?.user, levelOpen, peekExplore]);
  // 핫타임 참여 보상 받음 — 알림 · 소리 뒤 빙옥 잔액을 새로 읽는다
  const onHotGot = useCallback((r, error) => {
    if (error) { sfxNo(); pushToast(error); return; }
    [659.25, 880].forEach((f, i) => setTimeout(() => playTone(f, 0.09, "sine", 0.03), i * 90));
    pushToast(`${r.kind === "point" ? "빙옥" : "연료"} +${r.amount}`, true);
    loadMe();
  }, [pushToast, loadMe]);
  const openExplore = useCallback(() => {
    setExploreOpen(true);
    [392, 587.33].forEach((f, i) => setTimeout(() => playTone(f, 0.08, "square", 0.015), i * 90));
  }, []);
  const closeExplore = useCallback(() => {
    setExploreOpen(false);
    playTone(392, 0.08, "square", 0.012);
    loadMe();
    peekExplore();
  }, [loadMe, peekExplore]);
  // 📌 2026-11-07 PC 항해 = LEVEL 바탕(운영자 B3 "기존 퀘스트 등 냅두고 배경만 갈아끼우는 거 · 어떤 버튼 누르면 UI 카드 등이 애니메이션으로 사라지면서 행성에서 이것저것").
  //    PC(lg~)에서 항해가 열려 있으면 대시보드 바탕이 우주(ExploreWindow stage — 어둡게 · 행성과 배만)이고, 제목 줄 「항해」를 누르면
  //    머리 줄은 위로 · 카드는 왼쪽으로 · 오른쪽 판은 아래로 빠지고(globals.css html[data-voyage]) 그 우주가 그대로 항해 화면(화면 전체)이 된다. 「‹ 나가기」면 거꾸로.
  //    voyage: off → go(빠지는 중) → on → back(돌아오는 중 — 우주 머리 칸이 먼저 걷히고 0.4초 뒤 대시보드가 들어온다) → off
  //    폰은 창 — 입구는 카드 바로 아래 띠(12/30 운영자 「2번으로 만들어」 — ./VoyageStrip.js)
  const [isDesk, setIsDesk] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(DESK_MQ);
    const on = () => setIsDesk(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const spaceOn = exploreOn && !!session?.user && isDesk;
  const voyStrip = exploreOn && !!session?.user; // 📌 2027-01-01 PC 카드 아래에도(운영자 "모바일에 있는 배너 pc에도 넣어도 괜찮을 듯")
  // 📌 2026-11-14 PC 항해 바탕 미리(위 SPACE_PRE) — 이 화면은 브라우저에서만 그려진다(ClientLayout RouteBody 가 마운트 뒤에 그림 — 서버 HTML 에 없다).
  //    그래서 첫 그림 전에 도는 layout effect 로 html 에 단다. 정해지면(로그아웃 · 항해 꺼짐 · 폰 폭 · lv-space 가 이어받음) 렌더 중에 떼서 바탕이 한 프레임도 비지 않게
  const [spacePre, setSpacePre] = useState(() => typeof window !== "undefined" && spacePreGuess());
  if (spacePre && authStatus !== "loading" && (spaceOn || !session?.user || !exploreOn || !window.matchMedia(DESK_MQ).matches)) setSpacePre(false);
  useLayoutEffect(() => {
    document.documentElement.classList.toggle(SPACE_PRE, spacePre);
  }, [spacePre]);
  useEffect(() => () => document.documentElement.classList.remove(SPACE_PRE), []);
  // 다음 방문 때 미리 켤지 — 로그인 상태를 적어 둔다(로그아웃이 확인되면 0)
  useEffect(() => {
    if (authStatus === "loading") return;
    try {
      window.localStorage.setItem(SIGNED_KEY, authStatus === "authenticated" ? "1" : "0");
    } catch {}
  }, [authStatus]);
  const [voyage, setVoyage] = useState("off");
  const voyageT = useRef(0);
  const startVoyage = useCallback(() => {
    if (voyage !== "off") return;
    clearTimeout(voyageT.current);
    setVoyage("go");
    exploreSfx.enter();
    voyageT.current = setTimeout(() => setVoyage("on"), 1000);
  }, [voyage]);
  const endVoyage = useCallback(() => {
    clearTimeout(voyageT.current);
    setVoyage("back");
    exploreSfx.exit();
    loadMe();
    peekExplore(); // 카드 아래 띠의 지금 자리
    voyageT.current = setTimeout(() => setVoyage("off"), 900);
  }, [loadMe, peekExplore]);
  useEffect(() => () => clearTimeout(voyageT.current), []);
  // 📌 2026-12-30 관리 도구 「문지기 연습」 · 「엔딩」 — 계정 메뉴에서 누르면 항해로 들어가 바로 튼다(기록 · 보상 없음). 항해 안에선 계정 메뉴가 가려져 여기서 올린다
  const [bossAsk, setBossAsk] = useState(null);
  const clearBossAsk = useCallback(() => setBossAsk(null), []);
  const askBoss = (from, show = null) => {
    setBossAsk({ from, show });
    if (isDesk) startVoyage(); else openExplore();
    return show ? "엔딩을 틉니다" : "문지기 연습을 시작합니다";
  };
  useAdminTools(isAdminUser && exploreOn && !!session?.user ? [
    { key: "explore-boss-practice-1", label: "문지기 연습", run: () => askBoss(1) },
    { key: "explore-boss-practice-4", label: "문지기 연습 4단계부터", run: () => askBoss(4) },
    { key: "explore-ending-door", label: "엔딩 문 너머", run: () => askBoss(5, "door") },
    { key: "explore-ending-true", label: "엔딩 귀환", run: () => askBoss(5, "true") },
  ] : null);
  // 화면 폭이 폰 쪽으로 줄거나 항해가 닫히면 바로 대시보드로
  useEffect(() => {
    if (!spaceOn && voyage !== "off") {
      clearTimeout(voyageT.current);
      setVoyage("off");
    }
  }, [spaceOn, voyage]);
  useEffect(() => {
    const html = document.documentElement;
    if (voyage === "off") delete html.dataset.voyage;
    else html.dataset.voyage = voyage;
    return () => {
      delete html.dataset.voyage;
    };
  }, [voyage]);
  // 📌 2026-12-30 시즌 3 시작 영상의 「항해 시작」 — 제목 줄 「항해」와 같은 길(PC 는 바탕이 그대로 항해 화면 · 그 밖은 창). 항해가 프롤로그 글부터 띄우게 표시하고(exploreIntro),
  //    항해 첫 화면이 서면(onExploreIntro) 영상이 걷힌다(openingLanded). 항해에서 나오면 openingTrip 을 풀어 기다리던 연출이 뜬다
  //    exploreIntro 는 항해가 답을 제대로 읽으면 내리고(못 읽었으면 「다시 시도」 때 프롤로그가 뜨게 둔다), 항해에서 나오면 반드시 내린다(다음에 들어갈 때 프롤로그가 또 뜨지 않게)
  const [exploreIntro, setExploreIntro] = useState(false);
  const voyageUp = voyage !== "off" || (exploreOn && exploreOpen && !isDesk && !!session?.user); // 항해 화면이 실제로 떠 있나(아래 두 ExploreWindow 가 뜨는 조건 그대로)
  const goVoyageFromFilm = () => {
    setOpeningTrip(true);
    // 항해가 이미 떠 있으면(올 일은 거의 없다) 다시 열 것이 없다 — 영상만 걷는다
    if (voyageUp) {
      setOpeningLanded(true);
      return;
    }
    setExploreIntro(true);
    if (spaceOn) startVoyage();
    else openExplore();
  };
  const onExploreIntro = useCallback((ok) => {
    setOpeningLanded(true);
    if (ok !== false) setExploreIntro(false);
  }, []);
  useEffect(() => {
    // guest — 넘어가는 사이에 로그인이 풀리면 영상이 닫혔다는 말(openingDone) 없이 내려간다. 그때도 풀어 준다
    if (openingTrip && !voyageUp && (openingDone || guest)) {
      setOpeningTrip(false);
      setExploreIntro(false);
    }
  }, [openingTrip, openingDone, voyageUp, guest]);
  // 영상을 실제로 띄울지 — 차례가 정해지기 전에(답 · 파일을 받는 사이) 이미 항해에 들어가 있으면 그 위에 올리지 않고(항해 음악 위로 영상이 돈다), 나오면 튼다
  const openingShow = openingOn && !(voyageUp && !openingTrip);
  // 📌 2026-12-31 영상이 떠 있다는 표시(<html data-opening-film="1">) — 내 정보 주기 읽기(useVisiblePoll film)와 알림(applyMe · 퀘스트 완료)이 이걸 보고 쉰다(운영자 「막기」).
  //    걷히면 opening-off 로 바로 한 번 읽어, 그사이 얻은 XP · 레벨 업 · 퀘스트 완료가 그때 알림과 소리로 뜬다.
  //    「예」로 항해에 들어갔으면 프롤로그 글이 떠 있는 동안에도 미루고(ExploreWindow 의 data-voyage-prologue), 프롤로그가 끝난 뒤 항해 화면에서 뜬다
  useEffect(() => {
    if (!openingShow) return undefined;
    const el = document.documentElement;
    el.dataset.openingFilm = "1";
    return () => {
      delete el.dataset.openingFilm;
      window.dispatchEvent(new Event("opening-off"));
    };
  }, [openingShow]);
  const P_chatCooldownLabel = P.chatCooldownSec >= 60 ? `${Math.round(P.chatCooldownSec / 60)}분` : `${P.chatCooldownSec}초`;

  // ── 시즌 패스 파생값 ──
  // /api/pass 는 비로그인이면 401 이라 pass 가 null 이다 → 그때는 탭을 만들지 않는다 (관리자가 끈 것과 동일 취급)
  const passEnabled = !!pass?.enabled;
  // 이동 탭 — 카드 단추와 같은 차례, 지금 못 여는 창은 뺀다(예전 시즌 패스 창이 뜨는 동안도)
  const passWinNew = (pass?.season?.number ?? 0) >= NEW_PASS_FROM || passPreviewNew;
  // 네 창(인벤토리 · 시즌 패스 · 강화 · 업적)이 열려 카드가 가려졌는지 — 유물 카드 · 아이콘 그림이 쉰다
  const hubOn = bagOpen || passOpen || enhModal || achOpen || openingShow; // 시즌 3 시작 영상이 덮은 동안도
  const hubNav = look3 ? {
    swap: hubSwap,
    go: goHub,
    list: [
      { id: "bag", label: "인벤토리" },
      ...(passEnabled && passWinNew ? [{ id: "pass", label: "시즌 패스" }] : []),
      ...(enhOpen ? [{ id: "enh", label: "강화" }] : []),
      ...(ACHIEVEMENTS_ON && session?.user ? [{ id: "ach", label: "업적" }] : []),
    ],
  } : null;
  const passGain = (passPreviewNew ? passPreview : pass)?.gain || null;
  const passPct = Number(me?.perks?.passBoost) || 0;
  const passPlus = (kind, o) => (passGain ? passGainOf(kind, { premium: passGain.premium, pct: passPct, ...o }) : 0);
  // 피드 한 줄 — 가속 몫은 받을 때 기록된 값으로(서버 my-logs pass), 이번 시즌에 번 것만
  const feedPlus = (l) => (l.pass && passGain && new Date(l.createdAt).getTime() >= passGain.from ? passPlus(l.pass.k, { sec: l.pass.sec, pct: l.pass.pct || 0, boost: l.pass.boost }) : 0);
  useEffect(() => { passPlusRef.current = passGain ? passPlus : null; });
  const passTiers = pass?.tiers || [];
  const passMaxTier = passTiers[passTiers.length - 1]?.level ?? passTiers.length;
  const passClaimable = passTiers.reduce(
    (n, t) => n + (t.free?.claimable ? 1 : 0) + (t.paid?.claimable ? 1 : 0), 0
  );
  const passTierNo = pass && pass.tierIndex >= 0 ? (passTiers[pass.tierIndex]?.level ?? pass.tierIndex + 1) : 0;

  // 시즌 D-Day (KST 기준) — 계산은 lib/season.js 단일 소스
  const seasonDday = useMemo(() => getSeasonDday(), []);
  // 📌 2026-11-02 머리 정리 — 따로 있던 LEVEL 탭 줄(내 대시보드 · 랭킹 · ARCTIC · 시스템 안내 + 시즌 묶음 · 갱신 단추 · 폰 시즌 띠)을 없앴다.
  //    탭은 대시보드 큰 제목 줄 「오늘 기록 목표 | 랭킹 안내」 한 벌로(운영자 "합친 거 좋은데"), 시즌은 카드 위 같은 높이 한 줄(아래 카드 칸).
  //    갱신 단추는 뺐다 — 30초마다 · 창으로 돌아올 때 저절로 맞춘다(loadMe). ARCTIC 은 제목 줄 끝 글자(PC) · 폰은 아래 독
  const seasonLabel = seasonDday.ended ? "시즌 종료" : `시즌 종료까지 ${seasonDday.days}일`;
  const dLabel = seasonDday.ended ? "시즌 종료" : `D-${seasonDday.days}`;

  // 📌 예고 화면 — 비공개면 본문을 그리지 않는다. 세션·정책이 오기 전에는 판단을 미뤄 관리자에게 깜빡이지 않게 한다.
  //    훅은 전부 위에서 이미 호출됐으므로 여기서 갈라도 순서가 흔들리지 않는다.
  if (mounted && authStatus !== "loading" && policy && !levelOpen) {
    return (
      <main className="w-full flex-1 flex flex-col relative">
        <HudStyles />
        <section className="relative w-full flex-1 flex items-center justify-center px-6 py-28 md:py-40">
          <div aria-hidden className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[280px] bg-[#e91e3f]/[0.07] blur-[120px] rounded-full pointer-events-none"></div>
          <div className="relative z-10 text-center max-w-md break-keep">
            <h1 className="text-4xl md:text-6xl font-black tracking-tighter leading-none text-[#131313] mb-5">
              SYSTEM<span className="text-[#e91e3f]"> : </span>LEVEL
            </h1>
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#e91e3f]/10 border border-[#e91e3f]/30 text-[12px] font-black text-[#e91e3f]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#e91e3f]"></span>10월 공개
            </span>
            <p className="text-[13px] text-[#5a5a5a] mt-6">리뉴얼 준비 중입니다. 활동 XP는 계속 쌓이고 있습니다.</p>
            <Link href="/" className="inline-flex items-center gap-1.5 mt-8 text-[12px] font-bold text-[#8a8a8a] hover:text-[#131313] transition-colors">홈으로 <span aria-hidden>→</span></Link>
          </div>
        </section>
      </main>
    );
  }

  // 📌 2026-11-02 넓은 판(랭킹 · 안내) — 대시보드 격자 안 전체 폭 칸으로 그린다(폰 섹션 줄 sticky 가 이 판 위에서도 붙어 있게).
  //    내 정보를 못 읽은 화면(격자 없음)에서도 같은 판을 쓴다 — 랭킹 · 안내는 내 정보와 상관없는 공개 값.
  //    안내 = 한눈에 읽히는 안내판(app/level/SystemGuide, 숫자는 지금 설정값). 랭킹 = 기준 탭 · 검색 · 시상대 · 순위 줄 · 쪽 넘기기.
  //    「시스템 안내」 · 「서버 랭킹」 제목 줄은 탭 이름과 겹쳐 뺐다(운영자 첫 시안 "ㅈㄴ 별론데") — 화면 읽기용 제목만 남긴다. 인원수는 기준 줄 오른쪽
  const deskPanelFx = deskOut ? "opacity-0 transition-opacity duration-200" : deskEnter ? "desk-in [--desk-d:360ms]" : "";
  const introPanel = () => (
          <>
            <h2 className="sr-only">시스템 안내</h2>
            <SystemGuide
              P={P}
              chatBase={P_chatBase}
              chatCooldownLabel={P_chatCooldownLabel}
              voiceMin={P_voiceMin}
              policy={policy}
              pass={pass}
              passEnabled={passEnabled}
              enhOpen={enhOpen}
              canSeeShop={canSeeShop}
              seasonDday={seasonDday}
              me={me}
              tierIdx={tierIdx}
            />
          </>
  );
  // 「시즌」 — 간판 · 진행 · 내 시즌 기록 · 결산 때 받는 것 · 시즌 한정(./SeasonView)
  const seasonPanel = () => (
    <>
      <h2 className="sr-only">시즌</h2>
      <SeasonView
        me={me}
        guest={guest}
        user={session?.user}
        todayTotal={todayTotal}
        seasonTotal={lb.total?.me?.xp ?? null}
        seasonRank={lb.total?.me?.rank ?? 0}
        seasonMembers={lb.total?.members ?? lb.total?.total ?? 0}
        passEnabled={passEnabled}
        passTiers={passTiers}
        passTierNo={passTierNo}
        passMaxTier={passMaxTier}
        eventPosts={eventPosts}
        tierCur={tierCur}
        canSeeShop={canSeeShop}
        onPast={guest ? undefined : goPast}
        onPass={guest ? undefined : openPass}
      />
    </>
  );
  // 시즌 고르기 — 끝난 시즌에 없는 기준(이번 달 · 연속 출석)을 보고 있었으면 가까운 기준으로
  const pickRankSeason = (n) => {
    setRankSeasonOpen(false);
    if (n === rankSeason) return;
    playTone(620, 0.04, "sine", 0.025);
    if (n && PAST_RANK_NONE.includes(rankMode)) setRankMode(rankMode === "streak" ? "attend" : "all");
    setRankSeason(n);
    setRankPage(0);
    setRankTarget("");
  };
  const rankPanel = () => (
          <>
          <h2 className="sr-only">서버 랭킹</h2>
          <Reveal>

            {/* 기준 — 현재 / 누적 / 이번 달 / 음성 시간
                📌 2026-11-02 알약 → 글자 탭(퀘스트 주기 탭과 같은 결 — 색만 바뀜, 운영자 "랭킹 이 부분도 바꿔"). 굵기 · 크기가 같아 고를 때 탭 줄이 안 움직인다.
                글자 탭 넷 + [검색] + [내 순위로]가 폰 360 한 줄에 들어간다([내 순위로]는 폰에서 화살표만 — 2026-10-31 시안대로) */}
            {/* 📌 2026-11-02 검색은 이 줄 안에서 펼친다(운영자 「ㄱㄱ」 — 아래에 검은 상자 줄이 새로 생겨 시상대를 밀던 것 "짜치는"):
                  PC 는 인원수 자리에 밑줄 입력칸, 폰(md 아래)은 입력칸이 탭 자리를 잠깐 덮는다(닫으면 탭 그대로). 줄 높이는 늘 32 — 아래가 안 움직인다.
                  결과는 줄 밖(이 relative 칸 기준)에 뜬 흰 창 — 줄은 가로 스크롤 칸이라 안에 두면 잘린다. z-30: 시상대 붉은 빛무리가 창 위로 번지지 않게 */}
            <div data-rank-find className="relative z-30 mb-6">
            <div className="flex items-center gap-3 overflow-x-auto no-bar">
              <div role="tablist" aria-label="랭킹 기준" className={`flex items-center gap-3.5 max-[359px]:gap-2.5 max-[343px]:gap-1.5 sm:gap-5 ${findOpen ? "max-md:hidden" : ""}`}>
                {(look3 ? RANK_MODES : RANK_MODES_S2).map((m) => {
                  const on = rankMode === m.id || (m.id === "attend" && rankMode === "streak");
                  const none = !!rankSeason && PAST_RANK_NONE.includes(m.id); // 끝난 시즌에 없는 기준 — 자리는 그대로 두고 흐리게
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      disabled={none}
                      onClick={() => { if (!(on && isAttendMode(m.id))) setRankMode(m.id); setRankPage(0); setRankTarget(""); setFindShow(!!findQ.trim()); playTone(620, 0.04, "sine", 0.025); }}
                      className={`shrink-0 whitespace-nowrap h-8 text-[15px] max-[343px]:text-[14px] sm:text-[16px] font-black leading-8 transition-colors outline-none focus-visible:underline ${
                        none ? "text-[#b5b5b5] opacity-40 cursor-default" : on ? "text-[#131313]" : "text-[#b5b5b5] hover:text-[#5a5a5a]"
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
              {/* 📌 검색 — 누구나(랭킹은 공개). 오른쪽 끝 묶음의 첫 칸(ml-auto) — 켜면 먹 테. 검색 · 내 순위로 사이는 예전 간격(6) 그대로 */}
              <span className={`ml-auto shrink-0 flex items-center gap-1 sm:gap-1.5 ${findOpen ? "max-md:flex-1 max-md:min-w-0 max-md:ml-0" : ""}`}>
              {findOpen ? (
                // 검색 칸 — 밑줄만(상자 없음). 이름 일부 → 이 기준의 순위로 최대 5명(↑↓ 고르기 · Enter 이동 · Esc 닫기). 고르면 그 쪽으로 넘겨 그 줄을 가운데 + 번쩍
                <span ref={findBoxRef} className="rank-find-anim flex items-center gap-2 h-8 mr-1.5 sm:mr-2 border-b-2 border-[#131313] max-md:flex-1 max-md:min-w-0 md:w-[260px] lg:w-[300px]" style={{ animation: "rankFindGrow .26s cubic-bezier(0.16,1,0.3,1)" }}>
                  <svg aria-hidden viewBox="0 0 24 24" className="w-[15px] h-[15px] shrink-0 text-[#131313]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></svg>
                  <input
                    ref={findInputRef}
                    value={findQ}
                    onChange={(e) => { setFindQ(e.target.value); setFindShow(true); }}
                    onKeyDown={onFindKey}
                    onFocus={() => { if (findQ.trim()) setFindShow(true); }}
                    onBlur={() => setFindShow(false)}
                    maxLength={20}
                    placeholder="닉네임"
                    aria-label="닉네임으로 찾기"
                    role="combobox"
                    aria-expanded={findShow && !!findList}
                    className="flex-1 min-w-0 h-full bg-transparent outline-none text-[15px] max-md:text-[16px] font-extrabold text-[#131313] placeholder:text-[#a3a3a3] placeholder:font-bold"
                  />
                  {findQ && (
                    <button
                      type="button"
                      aria-label="지우기"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { setFindQ(""); backToRankTop(); findInputRef.current?.focus(); }}
                      className="shrink-0 w-6 h-6 rounded-full inline-flex items-center justify-center text-[#a3a3a3] hover:text-[#131313] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/25"
                    >
                      <svg aria-hidden viewBox="0 0 24 24" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                    </button>
                  )}
                </span>
              ) : rankMembers || rankTotal ? (
                // 인원수 — 예전 「서버 랭킹」 제목 줄 오른쪽에 있던 것. 읽기 전(0)이면 칸만. 검색을 펴면 그 자리를 입력칸이 쓴다
                <span className="hidden sm:inline shrink-0 mr-2 text-[11px] font-bold text-[#a3a3a3] tabular-nums">{(rankMembers || rankTotal).toLocaleString()}명</span>
              ) : (
                <span aria-hidden className="hidden sm:block shrink-0 mr-2 w-9 h-3 rounded-sm bg-black/[0.06] animate-pulse" />
              )}
              {/* 돋보기 — 펴면 먹 동그라미 ✕(누르면 닫힘) */}
              <button
                ref={findBtnRef}
                type="button"
                onClick={toggleFind}
                aria-label={findOpen ? "검색 닫기" : "랭킹 검색"}
                aria-expanded={findOpen}
                className={`shrink-0 inline-flex items-center justify-center w-[30px] h-[30px] rounded-full border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40 ${findOpen ? "border-[#131313] bg-[#131313] text-white hover:bg-[#3a3a3a] hover:border-[#3a3a3a]" : "border-[#a3a3a3] bg-white text-[#131313] hover:border-[#131313]"}`}
              >
                {findOpen ? (
                  <svg aria-hidden viewBox="0 0 24 24" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                ) : (
                  <svg aria-hidden viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></svg>
                )}
              </button>
              {/* 📌 내 순위로 — 로그인하면 늘 같은 자리(오른쪽 끝). 이 기준에 내 순위가 없으면(음성 0 등) 흐리게 — 생기고 사라지며 줄이 밀리지 않게. 폰은 화살표만 */}
              {authReady && session?.user && (
                <button
                  type="button"
                  onClick={goMyRank}
                  // 마지막으로 읽은 결과로만 정한다 — 읽는 동안은 직전 상태 그대로(쪽 · 기준을 넘길 때마다 흐림 ↔ 진함으로 깜빡이지 않게).
                  // 기준을 바꾼 직후(새 기준을 읽는 중) 누르면 다 읽은 뒤 내 쪽으로(goMyRank)
                  disabled={!rankMe.row}
                  aria-label="내 순위로"
                  className="shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-1 w-[30px] h-[30px] sm:w-auto sm:px-3.5 rounded-full border border-[#a3a3a3] bg-white text-[11px] sm:text-[12px] font-bold text-[#131313] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40 enabled:hover:border-[#131313] disabled:opacity-40 disabled:cursor-default"
                >
                  <span className="hidden sm:inline">내 순위로</span>
                  <svg aria-hidden viewBox="0 0 24 24" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.6"><path d="M12 5v14M6 13l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              )}
              </span>
            </div>
            {/* 결과 — 뜬 흰 창(16px 모서리 · 패널 그림자, 상자 줄 없음) — 입력칸 왼쪽 끝 ~ ✕ 오른쪽 끝(findPos), 재기 전엔 줄 전체 폭 */}
            {findOpen && findShow && findList && (
              <div
                role="listbox"
                className="rank-find-anim absolute top-full mt-2.5 left-0 right-0 p-1.5 rounded-2xl border border-[#ededed] bg-white shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)]"
                style={{ animation: "rankFindIn .18s cubic-bezier(0.16,1,0.3,1)", ...(findPos ? { left: findPos.left, right: "auto", width: findPos.width } : null) }}
              >
                {findList.length ? (
                  findList.map((h, i) => (
                    <button
                      key={h.userId}
                      type="button"
                      role="option"
                      aria-selected={i === findSel}
                      onMouseEnter={() => setFindSel(i)}
                      // 누르는 동안 칸의 초점을 지킨다(초점이 빠지면 목록이 먼저 닫혀 고르기가 안 된다)
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pickHit(h)}
                      className={`w-full flex items-center gap-3 h-11 px-3 rounded-[10px] text-left outline-none transition-colors ${i === findSel ? "bg-[#f4f4f5]" : "bg-white"}`}
                    >
                      <span className="shrink-0 w-8 text-[12px] font-black text-[#a3a3a3] tabular-nums">{h.rank.toLocaleString()}</span>
                      <span className="min-w-0 flex-1 truncate text-[14px] font-extrabold text-[#131313]">{markFound(h.name, findQ)}</span>
                      <span className="shrink-0 text-[11px] font-extrabold text-[#8a8a8a] tabular-nums">Lv {h.level ?? 0}</span>
                    </button>
                  ))
                ) : (
                  <p className="h-11 px-3 flex items-center text-[12px] font-bold text-[#a3a3a3]">
                    {isAttendMode(rankMode) ? `${ATTEND_MODES.find((m) => m.id === rankMode).label} 출석` : RANK_MODES.find((m) => m.id === rankMode)?.label} 순위에 없는 이름입니다
                  </p>
                )}
              </div>
            )}
            </div>

            {/* 출석 안의 누적 · 연속 — 시상대 위 왼쪽 빈자리에 띄운다(탭 줄 · 시상대가 안 밀린다). 시상대가 없는 쪽은 그 높이만큼 목록을 내린다 */}
            <div className="relative">
            {/* 📌 2027-01-01 시즌 고르기(시안 base-deco/rank-past — 운영자 "이전 시즌들 랭킹 볼 수 있으면") — 시상대 위 오른쪽 빈자리에 띄운다(탭 줄 · 시상대가 안 밀린다) */}
            {PAST_RANK_SEASONS.length > 0 && (() => {
              const now = SEASONS.find((s) => s.number === (rankSeason || SEASON.number)) || SEASON;
              return (
                <div
                  className="absolute right-0 -top-1.5 z-20"
                  onKeyDown={(e) => { if (e.key === "Escape" && rankSeasonOpen) { e.stopPropagation(); setRankSeasonOpen(false); } }}
                  onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setRankSeasonOpen(false); }}
                >
                  <button
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={rankSeasonOpen}
                    aria-label={`시즌 고르기, 지금 시즌 ${now.number}`}
                    onClick={(e) => { e.currentTarget.focus(); setRankSeasonOpen((v) => !v); playTone(620, 0.04, "sine", 0.025); }}
                    className="h-8 inline-flex items-center gap-1.5 whitespace-nowrap text-[14px] font-black text-[#131313] outline-none rounded-md focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40"
                  >
                    <span className="text-[#e91e3f]">S{now.number}</span>
                    {now.name}
                    <svg aria-hidden viewBox="0 0 24 24" className={`w-3.5 h-3.5 transition-transform ${rankSeasonOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
                  </button>
                  {rankSeasonOpen && (
                    <div
                      role="listbox"
                      aria-label="시즌"
                      className="rank-find-anim absolute right-0 top-full mt-1.5 w-[290px] max-w-[calc(100vw-40px)] p-1.5 rounded-2xl border border-[#ededed] bg-white shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)]"
                      style={{ animation: "rankFindIn .18s cubic-bezier(0.16,1,0.3,1)" }}
                    >
                      {[{ ...SEASON, live: true }, ...PAST_RANK_SEASONS].map((s) => {
                        const on = s.number === now.number;
                        return (
                          <button
                            key={s.number}
                            type="button"
                            role="option"
                            aria-selected={on}
                            onClick={() => pickRankSeason(s.live ? 0 : s.number)}
                            className={`w-full flex items-center gap-2 h-11 px-3 rounded-[10px] text-left outline-none transition-colors hover:bg-[#f4f4f5] focus-visible:bg-[#f4f4f5] ${on ? "bg-[#f4f4f5]" : ""}`}
                          >
                            <span className="shrink-0 text-[14px] font-black text-[#e91e3f]">S{s.number}</span>
                            <span className="min-w-0 flex-1 text-[14px] font-black text-[#131313] whitespace-nowrap">{s.name}</span>
                            <span className="shrink-0 text-[12px] font-extrabold text-[#8a8a8a] tabular-nums">{s.live ? "진행 중" : rankSeasonDays(s)}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}
            {isAttendMode(rankMode) && !rankSeason && (
              <div role="tablist" aria-label="출석 기준" className="absolute left-0 -top-1.5 z-10 flex items-center gap-3">
                {ATTEND_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={rankMode === m.id}
                    onClick={() => {
                      if (rankMode === m.id) return;
                      setRankMode(m.id);
                      setRankPage(0);
                      setRankTarget("");
                      setFindShow(!!findQ.trim());
                      playTone(620, 0.04, "sine", 0.025);
                    }}
                    className="group h-8 flex items-center outline-none"
                  >
                    <span className={`relative whitespace-nowrap text-[13px] font-black transition-colors rounded-sm group-focus-visible:ring-2 group-focus-visible:ring-[#131313]/25 ${rankMode === m.id ? "text-[#131313]" : "text-[#a3a3a3] group-hover:text-[#5a5a5a]"}`}>
                      {m.label}
                      {rankMode === m.id && <span aria-hidden className="absolute inset-x-0 -bottom-[3px] h-[2px] bg-[#e91e3f]" />}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <div ref={rankBoxRef} className={(isAttendMode(rankMode) || PAST_RANK_SEASONS.length > 0) && !(rankPage === 0 && (rankLoading || rankRows.length >= 3)) ? "pt-9" : undefined} style={rankLoading && rankBoxH ? { minHeight: rankBoxH } : undefined}>
            {rankLoading ? (
              // 로딩 뼈대 — 첫 쪽은 시상대까지, 다른 쪽은 순위 줄만(./LevelSkeletons.js, 2026-10-31)
              <RankListSkeleton podium={rankPage === 0} rows={7} />
            ) : rankErr ? (
              <LoadFail onRetry={retryRank} />
            ) : rankRows.length === 0 ? (
              <EmptySlot>
                {rankMode === "voice"
                  ? `누적 음성 시간은 ${+VOICE_TIME_START.slice(5, 7)}월 ${+VOICE_TIME_START.slice(8, 10)}일부터 집계됩니다`
                  : rankMode === "month"
                  ? "이번 달 획득 기록이 아직 없습니다"
                  : "아직 기록이 없습니다"}
              </EmptySlot>
            ) : (
              <>
                {/* 시상대 — 1~3위를 프로필 사진으로 크게. 첫 페이지에서만 나온다.
                    가운데가 1위, 왼쪽 2위, 오른쪽 3위. 단상 높이로 순위를 한 번 더 말한다. */}
                {rankPage === 0 && rankRows.length >= 3 && (
                  <div className="relative mb-10 pt-6">
                    {/* 1위 뒤에서 번지는 빛 */}
                    <div
                      aria-hidden
                      className="absolute top-0 left-1/2 -translate-x-1/2 w-[420px] h-[240px] rounded-full blur-[90px] pointer-events-none"
                      style={{ background: "rgba(233,30,63,0.16)" }}
                    ></div>

                    {/* 📌 2026-11-13 폰 — 세 칸은 너무 좁아(운영자 "모바일에서는 구조 변경이 좀 필요할 듯 너무 좁다" → "폰에서는 걍 슬라이드 가능하게 하자 123위를")
                           1 · 2 · 3위를 한 장에 한 사람씩 크게, 옆으로 넘긴다. 아래 점 표시는 없다(운영자 「표시 없음」) — 옆 장 단상 끝이 살짝 보이는 것으로 넘길 수 있음을 알린다.
                           화면 끝까지 쓰려고 바깥 여백(px-5)만큼 -mx-5, 장 폭 = 가운데 75%(양옆 12.5% 여백에 이웃 장이 보인다). PC(sm~)는 아래 세 칸 그대로 */}
                    <div className="sm:hidden relative -mx-5 px-[12.5%] flex gap-3.5 items-end overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {rankRows.slice(0, 3).map((r) => {
                        const first = r.rank === 1;
                        const c = r.rank === 1 ? "#e91e3f" : r.rank === 2 ? "#8a8a8a" : "#a06a3c";
                        const isMe = r.userId === session?.user?.id;
                        const isHit = !!rankTarget && r.userId === rankTarget;
                        const tier = VOICE_TIERS[getTierIndex(r.level || 0)];
                        return (
                          <div
                            key={r.userId}
                            data-rank-me={isMe ? "1" : undefined}
                            data-rank-hit={isHit ? "1" : undefined}
                            className="basis-full shrink-0 snap-center flex flex-col items-center text-center min-w-0 rounded-t-2xl"
                            style={(isMe && rankFlash) || (isHit && hitFlash) ? { animation: "rankMeFlashPodium 1.4s ease-out" } : undefined}
                          >
                            {/* 왕관 자리 — 2 · 3위는 빈 칸(장마다 사진 높이가 같게) */}
                            {first ? (
                              <svg aria-hidden viewBox="0 0 24 24" className="w-7 h-7 mb-1.5" fill="#e91e3f">
                                <path d="M3 8.5 7 12l5-7 5 7 4-3.5-1.8 10H4.8Z" />
                                <rect x="4.6" y="19" width="14.8" height="2.2" rx="1.1" />
                              </svg>
                            ) : <span aria-hidden className="block w-7 h-7 mb-1.5" />}
                            {r.avatarFrame ? <PodiumFramed r={r} c={c} first={first} sizes={[112]} /> : (
                              <span className="block w-28 h-28 rounded-full overflow-hidden shrink-0" style={{ boxShadow: `0 0 0 3px ${c}, 0 18px 36px -16px ${c}` }}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={r.avatar || ""} alt="" className="w-full h-full object-cover bg-[#e0e0e0]" />
                              </span>
                            )}
                            <p className={`${r.avatarFrame ? "mt-2" : "mt-3.5"} w-full flex items-center justify-center gap-1 min-w-0 font-black text-[16px] ${isMe ? "text-[#e91e3f]" : "text-[#131313]"}`}>
                              <span className="min-w-0 truncate">{r.name}</span>
                              <RankBadges badges={r.badges} />
                            </p>
                            <span className="inline-flex items-center gap-[5px] mt-2 h-[26px] pl-[7px] pr-2.5 rounded-full max-w-full min-w-0" style={{ backgroundColor: hexA(tier.c, 0.08) }}>
                              <span className="inline-flex shrink-0"><TierEmblem tier={tier} size={18} onDark={false} /></span>
                              <span className="shrink-0 text-[11.5px] font-extrabold text-[#6b6b76] tabular-nums">Lv.{r.level ?? 0}</span>
                            </span>
                            <p className="font-black text-[#131313] tabular-nums mt-2 whitespace-nowrap text-[15px]">
                              {rankValueOf(rankMode, r)}
                            </p>
                            {/* 📌 단상 막대는 뺐다(운영자 "아니 바 없애라고") — 순위 숫자만 순위색으로 남긴다 */}
                            <span className="mt-3 font-black leading-none tracking-[-0.04em] tabular-nums text-[40px]" style={{ color: c }} aria-label={`${r.rank}위`}>{r.rank}</span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="relative hidden sm:grid grid-cols-3 gap-2 sm:gap-5 items-end">
                      {[rankRows[1], rankRows[0], rankRows[2]].map((r) => {
                        const first = r.rank === 1;
                        const c = r.rank === 1 ? "#e91e3f" : r.rank === 2 ? "#8a8a8a" : "#a06a3c";
                        const isMe = r.userId === session?.user?.id;
                        const isHit = !!rankTarget && r.userId === rankTarget; // 검색으로 고른 사람 — 번쩍임만(시상대는 이미 눈에 띈다)
                        const tier = VOICE_TIERS[getTierIndex(r.level || 0)];
                        const pedestal = first ? "h-16 sm:h-24" : r.rank === 2 ? "h-10 sm:h-16" : "h-7 sm:h-11";
                        return (
                          <div
                            key={r.userId}
                            data-rank-me={isMe ? "1" : undefined}
                            data-rank-hit={isHit ? "1" : undefined}
                            className="flex flex-col items-center text-center min-w-0 rounded-t-2xl"
                            style={(isMe && rankFlash) || (isHit && hitFlash) ? { animation: "rankMeFlashPodium 1.4s ease-out" } : undefined}
                          >
                            {/* 1위 왕관 */}
                            {first && (
                              <svg aria-hidden viewBox="0 0 24 24" className="w-6 h-6 sm:w-7 sm:h-7 mb-1.5" fill="#e91e3f">
                                <path d="M3 8.5 7 12l5-7 5 7 4-3.5-1.8 10H4.8Z" />
                                <rect x="4.6" y="19" width="14.8" height="2.2" rx="1.1" />
                              </svg>
                            )}

                            {r.avatarFrame ? <PodiumFramed r={r} c={c} first={first} /> : (
                            <span className="relative shrink-0">
                              <span
                                className={`block rounded-full overflow-hidden ${first ? "w-20 h-20 sm:w-28 sm:h-28" : "w-14 h-14 sm:w-20 sm:h-20"}`}
                                style={{ boxShadow: `0 0 0 3px ${c}, 0 18px 36px -16px ${c}` }}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={r.avatar || ""} alt="" className="w-full h-full object-cover bg-[#e0e0e0]" />
                              </span>
                            </span>
                            )}

                            {/* 📌 2026-11-13 사진 아래 순위 동그라미는 뺐다(순위 숫자는 단상에) — 이름 줄 간격도 동그라미 몫만큼 줄임(mt-5 → mt-3) */}
                            <p className={`${r.avatarFrame ? "mt-2" : "mt-3"} w-full flex items-center justify-center gap-1 min-w-0 font-black ${first ? "text-[14px] sm:text-[15px]" : "text-[12px] sm:text-[13px]"} ${isMe ? "text-[#e91e3f]" : "text-[#131313]"}`}>
                              <span className="min-w-0 truncate">{r.name}</span>
                              <RankBadges badges={r.badges} />
                            </p>

                            {/* 등급 · 레벨 — 등급은 레벨에서 바로 나온다. 레벨은 아래 목록 줄과 같은 "Lv.161"(시상대에만 빠져 있었다)
                                📌 2026-10-11 운영자 "랭크 티어 표기 너무 빈약하다" → 등급 칩(A안 — 연한 등급색 바탕 · 등급색 테 알약 안에 엠블럼 18 · 이름 · Lv).
                                   폰은 시상대 칸이 100px 남짓(360px 폰 실측 101px — 한 줄에 다 넣으면 "실버"도 잘림)이고 줄이 쌓여 "복닥복닥" →
                                   칩은 엠블럼 + Lv 만(등급은 엠블럼 · 칩 색으로, 운영자 C안 — "PC 도 티어 이름 표기는 필요 없을 듯"). 이름 → 칩 → XP 세 줄 */}
                            <span
                              className="inline-flex items-center gap-1 sm:gap-[5px] mt-2 h-6 sm:h-[26px] pl-1.5 pr-2 sm:pl-[7px] sm:pr-2.5 rounded-full max-w-full min-w-0"
                              // 📌 2026-10-31 운영자 "이거 테두리 좀 없애" — 옅은 등급색 바탕만(테두리 선 뺌)
                              style={{ backgroundColor: hexA(tier.c, 0.08) }}
                            >
                              <span className="sm:hidden inline-flex shrink-0"><TierEmblem tier={tier} size={16} onDark={false} /></span>
                              <span className="hidden sm:inline-flex shrink-0"><TierEmblem tier={tier} size={18} onDark={false} /></span>
                              <span className="shrink-0 text-[11px] sm:text-[11.5px] font-extrabold text-[#6b6b76] tabular-nums">Lv.{r.level ?? 0}</span>
                            </span>

                            <p className={`font-black text-[#131313] tabular-nums mt-2 whitespace-nowrap ${first ? "text-[12px] sm:text-[15px]" : "text-[12px]"}`}>
                              {rankValueOf(rankMode, r)}
                            </p>

                            {/* 단상 — 📌 2026-11-13 순위 숫자를 단상 가운데에 박는다(운영자 "시상대에 1 2 3 숫자를 박아 넣으라고"). 순위색 · 단상 높이에 맞춘 크기 */}
                            <div
                              className={`w-full mt-3 rounded-t-xl flex items-center justify-center ${pedestal}`}
                              style={{ background: `linear-gradient(180deg, ${c}2e, ${c}08)`, boxShadow: `inset 0 1px 0 ${c}55` }}
                            >
                              <span
                                className={`font-black leading-none tracking-[-0.04em] tabular-nums ${first ? "text-[32px] sm:text-[50px]" : r.rank === 2 ? "text-[22px] sm:text-[34px]" : "text-[17px] sm:text-[26px]"}`}
                                style={{ color: c }}
                                aria-label={`${r.rank}위`}
                              >
                                {r.rank}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {/* 바닥 선 — 단상이 있는 PC 만(폰 슬라이드는 단상 막대가 없어 선도 뺀다) */}
                    <div aria-hidden className="relative h-px bg-black/[0.10] hidden sm:block"></div>
                  </div>
                )}

                {/* 📌 내 줄 — 이 쪽 목록에 내가 없으면 한 줄(목록에 있으면 그 줄 강조만). 내가 이 쪽보다 앞이면 목록 위, 뒤면 목록 아래 — 순위 순서가 뒤집히지 않게.
                       목록과 같은 응답으로 오므로 늦게 끼어들며 줄을 밀지 않는다(앞쪽은 2쪽부터라 시상대와 겹치지 않는다) */}
                {myRank && !rankRows.some((r) => r.userId === myRank.userId) && myRank.rank < (rankRows[0]?.rank ?? 0) && (
                  <>
                    <div className="border-y border-black/[0.08]">{rankLine(myRank, true, true)}</div>
                    <div aria-hidden className="py-1.5 text-center text-[#a3a3a3] text-[10px] font-black tracking-[0.4em]">···</div>
                  </>
                )}

                <div className="border-y border-black/[0.08] divide-y divide-black/[0.06]">
                  {(rankPage === 0 && rankRows.length >= 3 ? rankRows.slice(3) : rankRows).map((r) => rankLine(r, !!session?.user?.id && r.userId === session.user.id))}
                </div>

                {myRank && !rankRows.some((r) => r.userId === myRank.userId) && myRank.rank >= (rankRows[0]?.rank ?? 0) && (
                  <>
                    <div aria-hidden className="py-1.5 text-center text-[#a3a3a3] text-[10px] font-black tracking-[0.4em]">···</div>
                    <div className="border-y border-black/[0.08]">{rankLine(myRank, true, true)}</div>
                  </>
                )}

                {/* 페이지 — 옆으로 넘겨 다음 순위를 본다. 📌 2026-10-31 처음 · 끝 단추 + 쪽 번호 칸(눌러서 바로 입력 · Enter 또는 칸 밖을 누르면 이동). 폰은 단추 글자 없이 기호만 */}
                {rankPages > 1 && (() => {
                  const pagerBtn = "inline-flex items-center gap-1.5 h-9 px-3 sm:px-4 rounded-full text-[12px] font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/25 disabled:opacity-30 disabled:cursor-default bg-black/[0.04] text-[#5a5a5a] enabled:hover:bg-black/[0.08] enabled:hover:text-[#131313]";
                  const commit = (el) => {
                    const n = parseInt(el.value, 10);
                    if (Number.isFinite(n) && n >= 1 && n <= rankPages) goRankPage(n - 1);
                    el.value = String(Number.isFinite(n) && n >= 1 && n <= rankPages ? n : rankPage + 1);
                  };
                  return (
                    <div className="flex items-center justify-between gap-2 sm:gap-4 mt-6">
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => goRankPage(0)} disabled={rankPage === 0} aria-label="처음 쪽" className={pagerBtn}>
                          <span aria-hidden>«</span><span className="hidden sm:inline">처음</span>
                        </button>
                        <button type="button" onClick={() => goRankPage(rankPage - 1)} disabled={rankPage === 0} aria-label="이전 쪽" className={pagerBtn}>
                          <span aria-hidden>←</span><span className="hidden sm:inline">이전</span>
                        </button>
                      </div>

                      <span className="flex items-center gap-1.5 text-[12px] font-black text-[#a3a3a3] tabular-nums">
                        <input
                          key={rankPage}
                          defaultValue={rankPage + 1}
                          inputMode="numeric"
                          aria-label={`쪽 번호(1 ~ ${rankPages})`}
                          onFocus={(e) => e.currentTarget.select()}
                          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
                          onBlur={(e) => commit(e.currentTarget)}
                          className="w-11 h-[30px] text-center border border-[#a3a3a3] bg-white text-[12px] max-md:text-[16px] font-black text-[#131313] tabular-nums outline-none focus:border-[#131313]"
                        />
                        <span>/ {rankPages}</span>
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => goRankPage(rankPage + 1)} disabled={rankPage >= rankPages - 1} aria-label="다음 쪽" className={pagerBtn}>
                          <span className="hidden sm:inline">다음</span><span aria-hidden>→</span>
                        </button>
                        <button type="button" onClick={() => goRankPage(rankPages - 1)} disabled={rankPage >= rankPages - 1} aria-label="끝 쪽" className={pagerBtn}>
                          <span className="hidden sm:inline">끝</span><span aria-hidden>»</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </>
            )}
            </div>
            </div>
          </Reveal>
          </>
  );

  return (
    // ⚠️ main에 overflow-hidden 금지 — 하위 sticky(탭바)가 죽는다. 글로우 가로 넘침은 body의 overflow-x: clip이 전역 처리
    <main className="w-full flex-1 flex flex-col relative">
      <HudStyles />
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 5px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #d4d4d4; border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #e91e3f; }
        input[type="number"]::-webkit-outer-spin-button,
        input[type="number"]::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
        input[type="number"] { -moz-appearance: textfield; }
        @keyframes pulseGlow {
          0%, 100% { opacity: 0.5; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.2); }
        }
        @keyframes shimmer {
          0% { background-position: -200% center; }
          100% { background-position: 200% center; }
        }
        /* 📌 2026-11-14 움직임 — 들어오는 판(lv-in) · 뼈대 뒤 첫 내용(lv-fade)은 globals.css 의 uxIn · uxFade 를 쓰되 끝나면 남기지 않는다(backwards —
               채움이 남으면 판이 겹 · 기준 상자가 돼 안의 창(fixed)이 판에 갇힌다). 판 규칙은 desk-in 보다 위에 둔다(돌아올 땐 desk-in 이 이긴다) */
        .lv-in { animation: uxIn .2s cubic-bezier(0.16,1,0.3,1) backwards; }
        .lv-fade { animation: uxFade .16s ease-out backwards; }
        /* 레벨 숫자 — 오르는 순간 작게 한 번 톡 */
        @keyframes lvNumPop { 0% { transform: scale(1); } 40% { transform: scale(1.07); } 100% { transform: scale(1); } }
        .lv-num-pop { display: inline-block; transform-origin: 0 70%; animation: lvNumPop .32s cubic-bezier(.3,1.6,.5,1); }
        /* 퀘스트 체크 — 고리 가운데 체크가 선으로 그려진다(pathLength 1) */
        @keyframes qCheckDraw { from { stroke-dashoffset: 1.05; } to { stroke-dashoffset: 0; } }
        .q-check-draw { stroke-dasharray: 1 2; animation: qCheckDraw .35s cubic-bezier(0.4,0,0.2,1) backwards; }
        /* 받은 퀘스트 보상 숫자 — 살짝 떠올랐다 제자리(색은 회색으로 바뀌며 transition) */
        @keyframes qGotUp { 0% { transform: translateY(0); } 40% { transform: translateY(-4px); } 100% { transform: translateY(0); } }
        .q-got { animation: qGotUp .45s cubic-bezier(0.16,1,0.3,1); }
        /* 시즌 패스 받은 칸 — 테가 한 번 또렷하게(흐림 없는 선) 떴다 사라진다. 늦춤은 칸마다 style 로 */
        @keyframes passGotRing { 0%, 30% { box-shadow: 0 0 0 2px rgba(255,255,255,0.85); } 100% { box-shadow: 0 0 0 2px rgba(255,255,255,0); } }
        .pass-got { animation: passGotRing .5s ease-out; }
        @media (prefers-reduced-motion: reduce) { .lv-in, .lv-fade, .lv-num-pop, .q-check-draw, .q-got, .pass-got { animation: none; } }
        /* 키보드 초점 고리 — 우주 바탕(lv-space)에선 먹 고리가 안 보여 흰 고리로(카드 · 먹 판 · 창 안은 그대로) */
        .lv-space .focus-visible\\:ring-\\[\\#131313\\]\\/25:focus-visible { --tw-ring-color: rgba(255,255,255,0.5); }
        .lv-space :is(.lv-keep, [class*="fixed inset-0"]) .focus-visible\\:ring-\\[\\#131313\\]\\/25:focus-visible { --tw-ring-color: rgba(19,19,19,0.25); }
        /* 📌 2026-11-02 대시보드 ↔ 넓은 판(랭킹 · 안내) — 들어오는 판은 살짝 올라오며, 카드는 왼쪽에서(늦춤은 붙는 쪽에서 [--desk-d:…] — 줄임말 animation 이 animation-delay 를 0 으로 덮어서 변수로 넘긴다) */
        @keyframes deskIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
        @keyframes deskCardOut { from { clip-path: inset(var(--card-o, 0px) var(--card-o, 0px) var(--card-o, 0px) var(--card-o, 0px) round 24px); max-height: var(--card-h, 900px); opacity: 1; } to { clip-path: inset(var(--card-o, 0px) var(--card-o, 0px) 100% var(--card-o, 0px) round 24px); max-height: 0; opacity: 0.35; } }
        @keyframes deskCardIn { from { clip-path: inset(var(--card-o, 0px) var(--card-o, 0px) 100% var(--card-o, 0px) round 24px); max-height: 0; opacity: 0.35; } to { clip-path: inset(var(--card-o, 0px) var(--card-o, 0px) var(--card-o, 0px) var(--card-o, 0px) round 24px); max-height: var(--card-h, 900px); opacity: 1; } }
        .desk-in { animation: deskIn 0.34s cubic-bezier(0.2,0.8,0.2,1) var(--desk-d, 0s) both; }
        .desk-card-out { animation: deskCardOut 0.3s cubic-bezier(0.55,0,0.7,0.25) forwards; }
        .desk-card-in { animation: deskCardIn 0.38s cubic-bezier(0.2,0.8,0.2,1) var(--desk-d, 0s) backwards; }
        @media (prefers-reduced-motion: reduce) { .desk-in, .desk-card-in, .desk-card-out { animation: none; } }
        @keyframes barSheen {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(320%); }
        }
        .lux-shimmer {
          background: linear-gradient(110deg, #131313 20%, #e91e3f 40%, #ff7a92 50%, #e91e3f 60%, #131313 80%);
          background-size: 200% auto;
          -webkit-background-clip: text;
          background-clip: text;
          -webkit-text-fill-color: transparent;
          animation: shimmer 6s linear infinite;
        }
        /* 📌 2026-10-11 운영자 "엠블럼 마우스 올렸을 때 애니메이션 없애고 반짝 효과로 — 싹 하고 지나가는 거" —
               통통 튀던 emblemHop 을 빼고, 마우스를 올릴 때마다 엠블럼 그림 모양 안에서만 빛 줄기가 한 번 비스듬히 지나간다(TierEmblem shine · app/globals.css .te-shine) */
        .tier-emblem { display: inline-block; }
        /* 팝업 목록 — 스크롤바 자리를 늘 비워 둔다. 목록이 길어 스크롤바가 생기고 없어질 때마다
           폭이 10px 바뀌어 칸이 움찔하던 것(시즌 패스 전체 ↔ 받을 보상). 어두운 창이라 막대는 얇고 옅게 */
        .pop-scroll { scrollbar-gutter: stable; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.22) transparent; }
        /* 📌 2026-10-24 시즌 패스 PC 는 위아래 스크롤 없음(운영자 "위 아래 스크롤 되는 거 없애라고") — 낮은 화면은 요약 · 탭 · 트랙 여백과 링을 줄이고(내용 508 → 460),
               그래도 남는 넘침은 머리 그림이 줄어 받는다(PassModal 머리 sm:shrink) */
        @media (min-width: 640px) and (max-height: 759.98px) {
          .pass-sum { padding-top: 12px; padding-bottom: 12px; }
          .pass-ring { width: 96px; height: 96px; }
          .pass-tab { padding-top: 12px; padding-bottom: 12px; }
          .pass-trk { padding-top: 12px; padding-bottom: 8px; }
        }
        /* 머리 그림 — 줄어든 머리에서 배지 · 제목이 칸 끝에 걸려 잘리지 않게 세로 자리를 고른다(그림 높이 = 폭 / 4 = 25cqw).
           시즌 2 그림 기준: 배지 9~24% · 제목 26~52%(그림 높이 대비). 넉넉하면 예전 자리(32%) · 좀 낮으면 배지 + 제목을 가운데 ·
           더 낮으면 배지는 통째로 빼고(배지 밑에서부터) 큰 제목 */
        .pass-banner { container: pass-banner / size; }
        .pass-art { background-size: cover; background-repeat: no-repeat; background-position-y: 32%; }
        @container pass-banner (min-aspect-ratio: 6/1) { .pass-art { background-position-y: clamp(-1.875cqw, calc(50cqh - 7.625cqw), 0px); } }
        @container pass-banner (min-aspect-ratio: 87/10) { .pass-art { background-position-y: min(-6.2cqw, calc(50cqh - 9.75cqw)); } }
        /* 강화 — 숫자가 튀어 오르고 불티가 퍼진다. 최종 단계는 금빛 링 둘레로 빛이 돈다 */
        @keyframes numPop {
          0%   { transform: scale(0.55); opacity: 0; filter: brightness(2.2); }
          45%  { transform: scale(1.28); opacity: 1; }
          100% { transform: scale(1); filter: brightness(1); }
        }
        @keyframes sparkFly {
          0%   { transform: translate(-50%, -50%) scale(1); opacity: 1; }
          100% { transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) scale(0.2); opacity: 0; }
        }
        @keyframes auraSpin { to { transform: rotate(360deg); } }
        @keyframes auraPulse { 0%, 100% { opacity: 0.5; } 50% { opacity: 0.9; } }
        /* 크기는 그대로 — 카드가 커지면 팝업 왼쪽 칸이 넘쳐 스크롤바가 잠깐 생긴다. 빛과 테두리 번짐만 */
        @keyframes passUnlock {
          0%   { filter: brightness(2); box-shadow: inset 0 0 0 1px rgba(214,180,255,0.7), 0 0 0 0 rgba(182,156,255,0.75); }
          100% { filter: brightness(1); box-shadow: inset 0 0 0 1px rgba(214,180,255,0.3), 0 0 0 18px rgba(182,156,255,0); }
        }
        /* 노드 번짐 색은 고른 쪽(채팅 하늘 · 음성 라벤더) — 노드의 --nf 를 읽는다 */
        @keyframes nodeFill {
          0%   { transform: scale(0.3); box-shadow: 0 0 0 0 var(--nf, rgba(255,122,74,0.8)); }
          60%  { transform: scale(1.6); box-shadow: 0 0 0 8px transparent; }
          100% { transform: scale(1); }
        }
        @media (prefers-reduced-motion: reduce) { .enh-anim { animation: none !important; } }
        @keyframes ringPop {
          0%   { transform: scale(1); filter: brightness(1); }
          35%  { transform: scale(1.08); filter: brightness(1.7); }
          100% { transform: scale(1); filter: brightness(1); }
        }
        @keyframes tierIn {
          from { opacity: 0; transform: translateY(16px) scale(0.985); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        /* 랭킹 검색 — 입력칸은 오른쪽(돋보기 쪽)부터 펼쳐지고, 결과 창은 살짝 내려오며 나타난다 */
        @keyframes rankFindIn {
          from { opacity: 0; transform: translateY(-4px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes rankFindGrow {
          from { clip-path: inset(0 0 0 100%); }
          to   { clip-path: inset(0 0 0 0); }
        }
        @media (prefers-reduced-motion: reduce) { .rank-find-anim { animation: none !important; } }
        /* 랭킹 [내 순위로] — 내 줄이 한 번 진하게 번쩍였다가 평소 강조(accent 5%)로 돌아온다 */
        @keyframes rankMeFlash {
          0%, 35% { background-color: rgba(233,30,63,0.16); }
          100%    { background-color: rgba(233,30,63,0.05); }
        }
        /* 시상대 칸은 평소 바탕이 없다 — 투명으로 끝낸다 */
        @keyframes rankMeFlashPodium {
          0%, 35% { background-color: rgba(233,30,63,0.12); }
          100%    { background-color: rgba(233,30,63,0); }
        }
        @media (prefers-reduced-motion: reduce) { [data-rank-me] { animation: none !important; } }
        .lux-grid-bg-dark {
          background-image: linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),
                            linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px);
          background-size: 46px 46px;
          -webkit-mask-image: radial-gradient(ellipse 90% 70% at 30% 0%, black 30%, transparent 100%);
          mask-image: radial-gradient(ellipse 90% 70% at 30% 0%, black 30%, transparent 100%);
        }
        .lux-grid-bg {
          background-image: linear-gradient(rgba(0,0,0,0.025) 1px, transparent 1px),
                            linear-gradient(90deg, rgba(0,0,0,0.025) 1px, transparent 1px);
          background-size: 44px 44px;
          mask-image: radial-gradient(ellipse 80% 60% at 50% 0%, black 40%, transparent 100%);
          -webkit-mask-image: radial-gradient(ellipse 80% 60% at 50% 0%, black 40%, transparent 100%);
        }
      `}} />

      <TierModal open={tierOpen} onClose={() => setTierOpen(false)} level={me?.level || 0} intervalMin={P_voiceMin} />
      {/* 📌 2026-12-21 강화 창 리뉴얼(app/level/EnhanceWindow — 시안 5 장비가 바뀌는 진화). 본 사이트는 시즌 3 부터, 그 전은 예전 EnhanceModal(look3) */}
      {look3 === false && <EnhanceModal open={enhModal} onClose={closeEnh} enh={enh} discount={enhDisc} nextDiscount={enhNextDisc} balance={me} busy={!!enhBusy} onEnhance={enhance} voiceMin={P_voiceMin} policy={P} onTone={(k) => playTone(ENH_KIND[k]?.tone || 620, 0.04, "sine", 0.025)} />}
      {look3 && <EnhanceWindow open={enhModal} onClose={closeEnh} nav={hubNav} enh={enh} discount={enhDisc} coupons={me?.enhanceCouponList} balance={me} busy={!!enhBusy} onEnhance={enhance} items={gearList} itemPick={enhPick} onEnhanceItem={enhanceItem} onItemResult={itemResult} voiceMin={P_voiceMin} policy={P} onTone={(k) => playTone(ENH_KIND[k]?.tone || 620, 0.04, "sine", 0.025)} onFanfare={() => [659.25, 783.99, 987.77, 1318.51].forEach((f, i) => setTimeout(() => playTone(f, 0.2, "triangle", 0.045), 420 + i * 120))} />}
      {/* 📌 2026-12-20 시즌 패스 창 리뉴얼(app/level/PassWindow)은 시즌 3부터(운영자 "새 시즌 패스는 시즌 3부터"). 시즌 2 까지는 예전 PassModal.
           테스트 사이트(localhost)에서만 지금 시즌에도 새 창을 미리 띄운다 */}
      {!passWinNew ? (
      <PassModal
        open={passOpen}
        onClose={closePass}
        pass={pass}
        tiers={passTiers}
        tierNo={passTierNo}
        maxTier={passMaxTier}
        claimable={passClaimable}
        busyKey={passBusy}
        onClaim={claimPass}
        onClaimAll={claimAllPass}
        onUnlock={unlockPass}
        balance={me}
        dday={seasonDday}
        onTone={() => playTone(620, 0.04, "sine", 0.025)}
        // 꾸미기 보상 미리보기 여는 소리 — 그 자리 팝업(내역 · 세부 효과)과 같은 소리
        onViewTone={() => playTone(660, 0.06, "sine", 0.03)}
        user={session?.user}
      />
      ) : (
      <PassWindow
        open={passOpen}
        onClose={closePass}
        nav={hubNav}
        pass={passPreviewNew ? passPreview : pass}
        busyKey={passBusy}
        onClaimAll={passPreviewNew ? () => {} : claimAllPass}
        onBuy={passPreviewNew ? previewBuy : buyPass}
        balance={me}
        dday={passPreviewNew ? previewDdayOf(passPreview?.season) : seasonDday}
        onTone={() => playTone(620, 0.04, "sine", 0.025)}
        user={session?.user}
      />
      )}
      <ConfirmDialog state={confirmState} onDone={closeConfirm} />
      <BagOverlay
        // 📌 인벤토리 「꾸미기」 무대 카드 글자(시안 A — 레벨 페이지 카드와 같은 값)
        //    📌 2026-11-01 이름은 서버 별명 — /api/xp/me displayName, 없으면 세션 별명(lib/nick)
        cardInfo={me && !guest ? {
          name: me?.displayName || nickOf(session?.user), rank: me.rank, total: me.total, top: rankPct, level: me.level,
          tierName: tierCur.name, tierColor: tierCur.c, pct: progPct,
          cur: prog.current.toLocaleString(), req: prog.required.toLocaleString(), need: prog.needToNext.toLocaleString(),
          stats: [["현재 XP", (me.xp || 0).toLocaleString()], ["최고 레벨", `Lv ${Math.max(me.level || 0, me.maxLevel || 0).toLocaleString()}`], ["연속 출석", `${(me.attendStreak || 0).toLocaleString()}일`], ["누적 음성 시간", fmtVoiceTimeMin(me.voiceSeconds)]],
        } : null}
        open={bagOpen}
        onClose={closeBag}
        nav={hubNav}
        // 📌 장착 창 · 아이템 강화(2026-12-27 — 시즌 3 전이면 gear 가 null)
        gear={myItems?.gear || null}
        onGearChange={(v) => {
          gearSavedRef.current = { ...gearSavedRef.current, at: Date.now(), v };
          setMyItems((cur) => patchGear(cur, v));
        }}
        onRoleChange={(roles) => {
          gearSavedRef.current = { ...gearSavedRef.current, at: Date.now(), roles };
          setMyItems((cur) => patchGear(cur, null, null, roles));
          loadMe(); // 역할 능력이 붙고 빠져 획득 XP 가 바뀐다
        }}
        balance={me ? { xp: me.xp, point: me.point } : null}
        onBalance={loadMe}
        onEnhanceItem={enhanceFromBag}
        groups={invGroups}
        tab={invTab}
        onTab={setInvTab}
        synced={myItems?.synced}
        loading={!!session?.user && myItems === null}
        onTone={() => playTone(620, 0.04, "sine", 0.025)}
        cardSkin={myItems?.cardSkin || ""}
        // 착용 · 해제 즉시 프로필 카드 장식도 바꾼다(다음 폴링을 기다리지 않게)
        onSkinChange={(k) => {
          skinSavedRef.current = { at: Date.now(), v: k };
          setMyItems((cur) => (cur ? { ...cur, cardSkin: k } : cur));
          setMe((cur) => (cur ? { ...cur, cardSkin: k } : cur));
        }}
        cardScene={myItems?.cardScene || ""}
        // 카드 배경도 착용 · 해제 즉시 프로필 카드에(카드 테두리와 같은 흐름 — 따로 고르고 함께 입는다)
        onSceneChange={(k) => {
          sceneSavedRef.current = { at: Date.now(), v: k };
          setMyItems((cur) => (cur ? { ...cur, cardScene: k } : cur));
          setMe((cur) => (cur ? { ...cur, cardScene: k } : cur));
        }}
        // 레벨 막대(2026-10-31)도 착용 · 해제 즉시 프로필 카드에 — { cardBarPick, cardBar }
        cardBar={myItems?.cardBar || ""}
        cardBarPick={myItems?.cardBarPick || ""}
        onBarChange={(v) => {
          barSavedRef.current = { at: Date.now(), v };
          setMyItems((cur) => (cur ? { ...cur, ...v } : cur));
          setMe((cur) => (cur ? { ...cur, ...v } : cur));
        }}
        badges={myItems?.badges}
        // 배지 착용 · 해제 즉시 내 정보 배지도 바꾼다(다음 폴링을 기다리지 않게).
        // 📌 랭킹 줄은 건드리지 않는다 — 랭킹은 구매 기준 배지만 보여서(lib/itemPerks badgesOfUsers) 이 목록을 넣으면 남에게 안 보이는 배지가 잠깐 뜬다
        onBadgesChange={(list) => {
          badgeSavedRef.current = { at: Date.now(), v: list };
          setMyItems((cur) => (cur ? { ...cur, badges: list } : cur));
          setMe((cur) => (cur ? { ...cur, badges: list } : cur));
        }}
        avatarFrame={myItems?.avatarFrame || ""}
        // 테두리 착용 · 해제 즉시 프로필 사진 테두리도 바꾼다(스킨과 같은 흐름)
        onFrameChange={(k) => {
          frameSavedRef.current = { at: Date.now(), v: k };
          setMyItems((cur) => (cur ? { ...cur, avatarFrame: k } : cur));
          setMe((cur) => (cur ? { ...cur, avatarFrame: k } : cur));
        }}
        // 📌 유물(2026-11-02 — 아직 체험으로만) — 착용 · 꾸미기 즉시 프로필 카드에
        relic={me?.relic || null}
        onRelicChange={(v) => setMe((cur) => (cur ? { ...cur, relic: v || undefined } : cur))}
        // 📌 유물 마지막 설정 · 옷장(2026-11-13 — 벗어도 남는 값)
        relicSaved={myItems?.relicSaved || null}
        relicCloset={myItems?.relicCloset || null}
        // 📌 펫(2026-11-07) — 착용 · 해제 즉시 카드 위에도(다음 폴링을 기다리지 않게)
        // 📌 카드 단추 아이콘(2026-12-17 C안) — 착용 · 해제 즉시 카드 단추에도(다음 폴링을 기다리지 않게)
        cardIcons={myItems?.cardIcons || null}
        onIconChange={(v) => {
          iconSavedRef.current = { at: Date.now(), v };
          setMyItems((cur) => (cur ? { ...cur, cardIcons: v } : cur));
          setMe((cur) => (cur ? { ...cur, cardIcons: v } : cur));
        }}
        pet={myItems?.pet?.key || ""}
        onPetChange={(v) => {
          petSavedRef.current = { at: Date.now(), v };
          setMyItems((cur) => (cur ? { ...cur, pet: v } : cur));
          setMe((cur) => (cur ? { ...cur, pet: v } : cur));
        }}
      />

      {exploreOn && exploreOpen && !!session?.user && !isDesk && <QuietBoundary name="explore" onError={() => setExploreOpen(false)}><ExploreWindow open user={session?.user} me={me} bossAsk={bossAsk} onBossAsk={clearBossAsk} onClose={closeExplore} onBalance={loadMe} intro={exploreIntro} onIntro={onExploreIntro} /></QuietBoundary>}
      {/* PC — 항해가 곧 LEVEL 바탕(평소 어둡게 · 「항해」를 누르면 화면 전체 게임). 위 voyage 설명. 터져도 LEVEL 은 살아 있게 QuietBoundary */}
      {spaceOn && <QuietBoundary name="explore-stage" onError={() => { clearTimeout(voyageT.current); setVoyage("off"); }}><ExploreWindow stage open user={session?.user} me={me} bossAsk={voyage === "on" ? bossAsk : null} onBossAsk={clearBossAsk} active={voyage === "go" || voyage === "on"} onClose={endVoyage} onBalance={loadMe} intro={exploreIntro} onIntro={onExploreIntro} /></QuietBoundary>}

      {ACHIEVEMENTS_ON && look3 != null && (
        <AchWindow
          open={achOpen && !!session?.user}
          onClose={closeAch}
          nav={hubNav}
          data={ach.data}
          status={ach.status}
          busy={ach.busy}
          onClaim={ach.claim}
          onClaimAll={ach.claimAll}
          onRetry={ach.reload}
          onTone={() => playTone(620, 0.04, "sine", 0.025)}
        />
      )}

      {/* 이벤트 창 — 카드 아래 「이벤트」 단추로 연다(evTab). 틀 · 탭은 EventHub, 안쪽은 이벤트마다 창(embedded) */}
      <EventHub open={!!evTab} tabs={evTabs} onClose={closeEvents}>
        {/* 이벤트 패스 — 받으면 잔액 · XP 를 다시 읽는다 */}
        <EventPassModal embedded open={evTab === "pass"} onClose={closeEvents} pushToast={pushToast} onClaimed={loadMe} onCount={setEventPassCount} themeKey={eventPassMeta?.key || ""} />
        {/* 괴담회 추첨 — 뽑으면 잔액 · XP 를 다시 읽고, 남은 추첨권 수를 이벤트 숫자에 */}
        <GoedamModal embedded open={evTab === "goedam"} onClose={closeEvents} pushToast={pushToast} onDrawn={loadMe} onCount={setGoedamCount} onBusy={setEvLocked} />
        {/* 친구 초대 — 받거나 코드를 넣으면 잔액 · XP 를, 코드로 추첨권(괴담회 보너스)이 생기면 괴담회 숫자도 다시 읽는다 */}
        <InviteModal embedded open={evTab === "invite"} onClose={closeEvents} pushToast={pushToast} onClaimed={loadMe} onCount={setInviteCount} onTickets={loadGoedamMeta} />
        {/* 게임 그룹 지원 — 지원할 수 있으면 탭 숫자 1. 참여 링크(?gg)로 들어오면 그 코드를 넘긴다(그룹 미리보기) */}
        <GoedamGroupModal embedded open={evTab === "group"} onClose={closeEvents} pushToast={pushToast} onCount={setGroupCount} joinCode={ggCode} />
        {coinOn && (
          <>
            <XmasCoinWindow view="quest" open={evTab === "xq"} onClose={closeEvents} pushToast={pushToast} onCount={setCoinQuestCount} onChanged={loadMe} />
            <XmasCoinWindow view="shop" open={evTab === "xs"} onClose={closeEvents} pushToast={pushToast} onChanged={loadMe} />
            <XmasCoinWindow view="pouch" open={evTab === "xb"} onClose={closeEvents} pushToast={pushToast} onChanged={loadMe} onBusy={setEvLocked} />
          </>
        )}
      </EventHub>

      {/* 핫타임 진행도 — 카드 아래 핫타임 띠로 연다 */}
      <HotTimeModal open={hotOpen && hotShown(me?.hotTime)} onClose={closeHot} hot={me?.hotTime} onGot={onHotGot} />

      {/* 📌 2026-12-30 시즌 3 시작 영상 — 위 opening 설명. 터지거나 못 실어 와도 LEVEL 은 그대로(QuietBoundary 가 차례를 넘긴다) */}
      {openingShow && (
        <QuietBoundary name="opening" onError={() => setOpeningDone(true)}>
          <OpeningFilm canGo={exploreOn && !!session?.user} landed={openingLanded} onSeen={opening === true ? seenOpening : undefined} onGo={goVoyageFromFilm} onClose={() => setOpeningDone(true)} />
        </QuietBoundary>
      )}
      {promo && !openingHold && !popOn && <PromoOverlay from={promo.from} to={promo.to} onClose={closePromo} />}
      {giftOn && !promo && !openingHold && !popOn && <GiftScene gift={me.gift} preview={!me.gift} photo={session?.user?.image || ""} name={me.displayName || nickOf(session?.user)} pushToast={pushToast} onWorn={loadMe} onClose={() => setGiftDone(true)} />}

      {/* 📌 2026-12-20 LEVEL 이벤트 팝업 — 승급 화면 · 이벤트 창이 닫혀 있을 때(./EventPopup 규칙) */}
      <EventPopup
        pops={[...popsNow().map((p) => ({ key: p.key, src: p.src, alt: p.title, href: p.href, open: p.open })), ...(coinOn ? [{ key: "holy-night", src: "/notices/xmas-coin-2026-12.gif", alt: "크리스마스 코인 이벤트", tab: "xq" }] : [])]}
        ready={levelOpen && authReady && (popOn || (!promo && !giftOn)) && !evTab && !openingHold}
        onShow={setPopOn}
        skip={evPopSkip}
        onGo={(x) => (x.open === "pass" && !guest && (passEnabled || !pass) ? openPass() : x.open === "hot" && !guest && (hotShown(me?.hotTime) || !me) ? openHot() : x.href ? router.push(x.href) : openEventKey(x.tab))}
        tone={playTone}
      />

      {/* 와이드 HUD(7xl). 📌 2026-11-02 어느 탭이든 위아래 여백이 같다 — 탭이 대시보드 제목 줄에 있어 여백이 다르면 탭 글자가 움직인다 */}
      {/* 📌 lv-space(PC 항해 바탕) — 회색 글자 · 선 · 흰 칸을 어두운 바탕용으로 바꾼다(globals.css). 카드 · 먹 판 · 창은 lv-keep / 제외 규칙으로 그대로 */}
      <div className={`fold-pc lv-page w-full max-w-7xl mx-auto px-5 md:px-8 fold:px-5 flex-1 py-6 md:py-10 fold:pt-14 ${spaceOn ? "lv-space" : ""}`}>
        {/* 📌 2026-10-31 운영자 "솔직히 난잡하지 않냐" → 본문 맨 위 머리 줄(워드마크 · 시즌 꼬리표 · D-day 막대)을 뺐다 — 「SYSTEM : LEVEL」은 맨 위 사이트 줄에 이미 있다.
               2026-11-02 따로 있던 탭 줄도 뺐다 — 탭은 대시보드 제목 줄, 시즌은 카드 위 한 줄. 제목은 화면 읽기용으로만 남긴다.
               핫타임 알약은 2026-10-25 카드 바로 아래 띠로 옮겼다(운영자 "상단이 아니라 카드 아래로") — ./HotTime.js */}
        <h1 className="sr-only">SYSTEM : LEVEL</h1>


        {/* ══ 대시보드 판 — 게임 프로필 화면 ══
               앵커는 플레이어 배너(레벨 링 + 대형 레벨 + 와이드 XP 게이지) 하나.
               아래는 8:4 비대칭 2열, 한국어 우선 섹션 타이틀, 헤어라인 행 배치.
               📌 2026-11-02 랭킹 · 안내도 이 판의 제목 줄 · 시즌 줄 아래에 그린다(카드 묶음 · 대시보드 판은 숨김 — deskWide) ══ */}
        {(
          <div className="relative">
            {/* ── 로딩 뼈대 — 다 불러온 대시보드와 같은 틀(./LevelSkeletons.js, 2026-10-31) ── */}
            {/* space — 우주 바탕(미리 켠 lv-space-pre · lv-space)이면 어두운 바탕용 뼈대 색 */}
            {(!authReady || (session?.user && !meLoaded)) && <DashSkeleton topTabs={foldOn} view={deskView} space={spacePre || spaceOn} />}

            {/* ── 내 프로필 — 로그인 · 로그인 전(잠김)이 같은 판 ──
                   📌 2026-10-04 로그인 전에도 로그인한 사람과 같은 대시보드(프로필 카드 · 퀘스트 · 랭킹 · 피드 · XP 테이블 · 이벤트)를 그린다.
                      예전 회색 '관전 모드' 카드 + 어두운 XP 테이블은 지금 화면과 따로 놀아 걷었다.
                      값은 지어내지 않는다(— 로 비움). 프로필 카드 위에 자물쇠 + 로그인(사이트 공통 로그인 창), 퀘스트 · 피드는 잠김 칸.
                      랭킹 · XP 테이블 · 이벤트 · 1회 획득(정책 기본값)은 누구에게나 같은 공개 값이라 그대로 */}
            {authReady && (guest || (session?.user && meLoaded && me)) && (
              // 📌 2026-11-14 뼈대 → 내용 — 처음 나올 때 한 번 lv-fade(격자가 처음 붙을 때만 · 끝나면 남지 않음)
              <div ref={deskGridRef} className={`lv-fly-d lv-fade lv-grid ${deskWide ? "lv-wide" : ""} relative grid grid-cols-1 lg:grid-cols-12 gap-x-10 gap-y-5 lg:gap-y-14 items-start`}>

                {/* 📌 폰 탭 줄 — 2026-12-31 사이트 바 바로 아래로(예전 카드 아래 아이콘 줄). 고르면 카드가 접힌다(./useCardFold.js).
                       글자 크기 · 굵기는 늘 같고 색만 바뀐다. 위 여백은 본문 위 여백(py-6 md:py-10)만큼 당겨 바에 붙인다 */}
                {foldOn && (
                <nav aria-label="대시보드 섹션" className="lg:hidden order-first sticky top-14 md:top-12 duofold:top-0 z-30 -mt-6 md:-mt-10 -mx-5 px-5 md:-mx-8 md:px-8 bg-white border-b border-[#ededed]">
                  <div className="flex justify-between md:justify-start md:gap-9">
                    {mobSecs.map((x) => {
                      const on = x.main ? activeMainTab === x.k : activeMainTab === "my" && mSecOn === x.k;
                      return (
                        <button
                          key={x.k}
                          type="button"
                          onClick={() => pickSec(x.k)}
                          aria-pressed={on}
                          className={`relative h-[52px] px-1 -mx-1 text-[18px] font-black leading-[52px] tracking-[-0.02em] whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#e91e3f]/40 transition-colors ${on ? "text-[#131313]" : "text-[#b5b5b5]"}`}
                        >
                          {x.l}
                          {x.n > 0 && <span className="ux-pop absolute top-[7px] -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#e91e3f] text-white text-[9px] font-black leading-none tracking-normal flex items-center justify-center tabular-nums">{x.n}</span>}
                          {on && <span aria-hidden className="absolute left-1 right-1 -bottom-px h-[2px] bg-[#e91e3f]"></span>}
                        </button>
                      );
                    })}
                  </div>
                </nav>
                )}

                {/* 왼쪽 기둥 — 세로 프로필 카드. PC 에서는 제자리에 서 있고 오른쪽 내용만 지나간다(기둥 높이 = 그리드 첫 줄, 오른쪽 열 끝까지)
                       lv-fly-l — 항해로 들어갈 때 왼쪽으로 빠진다(격자 lv-fly-d 는 아래로) */}
                <div ref={cardColRef} className="lv-fly-l lv-cardcol contents lg:block lg:col-span-4 lg:self-stretch min-w-0">
                    {/* 📌 시즌 줄(카드 위)은 2026-11-02 「시즌」 탭으로 옮겨 뺐다 */}
                    {/* 📌 카드 묶음(2026-10-17) — 프로필 카드 + 바로 아래 이벤트 패스 띠를 한 덩어리로 세운다(PC 고정 · 폰 맨 앞).
                           잰 높이(fixTop) · 폰 섹션 이동(pickSec)은 이 묶음 기준.
                           📌 2026-11-02 PC 넓은 판(랭킹 · 안내)에서는 숨긴다(폰은 그대로 — 섹션 줄 아래에 판만 바뀐다) — 빠질 땐 위(제목 줄 밑선 쪽)로 접혀 들어가고(desk-card-out — 아래부터 잘려 올라가며 높이도 줄어 폰은 아래 줄이 따라 올라온다),
                           돌아올 땐 선이 다 줄어든 뒤 위에서 펴진다(desk-card-in). 운영자 "너무 그냥 사라진다" — 옅어지기만 하던 것을 바꿨다 */}
                    <div
                      ref={dashCardRef}
                      className={`group/fold lv-keep order-first relative isolate lg:sticky lg:z-20 ${deskWide ? "lg:hidden" : ""} ${deskWide ? "" : deskOut ? "desk-card-out" : deskEnter ? "desk-card-in [--desk-d:140ms] max-lg:[--desk-d:40ms]" : ""}`}
                      style={{ top: fixTop ?? undefined, "--card-h": deskCardH ? `${deskCardH}px` : undefined, "--card-o": petOn ? "-28px" : skinOut ? "-20px" : undefined }}
                    >
                    {/* 폰 접기 겹 셋(./useCardFold.js) — 바깥은 큰 그림자를 들고 움직이고(접히면서 작은 그림자로 바뀐다), 가운데는 아래를 자르고, 안쪽은 카드를 제자리에 둔다. 멈춰 있을 땐 그냥 상자 */}
                    <span aria-hidden data-fold-shade="small" className="hidden max-lg:group-data-[folding]/fold:block absolute inset-x-0 top-0 rounded-[24px] shadow-[0_30px_70px_-30px_rgba(0,0,0,0.5)]"></span>
                    <div ref={foldMoveRef} className="flow-root relative">
                    <span aria-hidden data-fold-shade="big" className="absolute inset-0 rounded-[24px] shadow-[0_30px_70px_-30px_rgba(0,0,0,0.5)]"></span>
                    <div ref={foldClipRef}>
                    <div ref={foldKeepRef}>
                    {/* 프로필 카드 — 위에서 아래로: 정체성 → 레벨 → 등급 → 경험치 → 인벤토리 · 시즌 패스 · 강화 → 스탯
                           📌 2026-12-31 운영자 「다시 열면 접을 수가 없네」 — 폰은 카드를 눌러 접고 편다(단추 · 단추 줄은 빼고) */}
                    <div
                      ref={cardBoxRef}
                      onClick={(e) => { const t = tapCard(e); if (t) playTone(t > 0 ? 620 : 520, 0.04, "sine", 0.025); }}
                      className={`relative rounded-3xl ${skinOut ? "" : "overflow-hidden"}`}
                      style={{ background: relicEdge ? undefined : `radial-gradient(420px 320px at 86% 30%, ${hexA(tierCur.c, guest ? 0.1 : 0.26)} 0%, ${hexA(tierCur.c, 0)} 72%), linear-gradient(180deg, #1b1b1b 0%, #131313 55%)` }}
                    >
                      {/* 📌 카드 배경(2026-10-15) — 맨 아래 겹에 장면 · 그 위 등급 빛(옅게). 배경이 있으면 바둑판 무늬는 뺀다 */}
                      {relicOn ? (
                        <RelicLayers pick={me.relic} pct={progPct / 100} levelUpAt={relicLvAt} xpAt={relicXpAt} rest={hubOn} />
                      ) : !guest && me?.cardScene ? (
                        <div aria-hidden className="absolute inset-0 rounded-3xl overflow-hidden pointer-events-none"><div className="absolute inset-x-0 top-0" style={{ height: "var(--fold-h, 100%)" }}><SceneBack scene={me.cardScene} glow={`radial-gradient(420px 320px at 86% 30%, ${hexA(tierCur.c, 0.26)} 0%, ${hexA(tierCur.c, 0)} 72%)`} /></div></div>
                      ) : (
                        <div aria-hidden className="absolute inset-0 rounded-3xl lux-grid-bg-dark opacity-70 pointer-events-none"></div>
                      )}
                      {/* 📌 착용한 카드 테두리 — 봇 이미지 카드와 같은 액자를 옅게(등급 색과 헷갈리지 않게 색이 아니라 테두리 · 무늬로) */}
                      {me?.cardSkin && !relicOn && <SkinFrame skin={me.cardSkin} scene={me?.cardScene || ""} />}
                      {/* 📌 2026-11-15 운영자 "카드 배경 적용 시는 뒤에 레벨이 안 나오면" — 뒤 큰 레벨 숫자는 배경(유물 포함)이 없을 때만 */}
                      {!guest && !relicOn && !me?.cardScene && <span aria-hidden className="hidden lg:block absolute inset-0 rounded-3xl overflow-hidden pointer-events-none"><span className="absolute -right-3 -bottom-10 text-[150px] font-black text-white/[0.035] leading-none tracking-tighter tabular-nums select-none">{me.level}</span></span>}

                      {/* 📌 로그인 전 — 카드는 그대로 두고 흐리게, 위에 자물쇠 + 로그인 하나(누르면 사이트 공통 로그인 창) */}
                      {guest && (
                        <div data-fold-mid className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#131313]/45">
                          <button type="button" data-fold-open aria-label="카드 펼치기" aria-expanded={false} className="hidden max-lg:group-data-[folded]/fold:block absolute inset-0 rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]"></button>
                          <span aria-hidden className="mb-4 w-12 h-12 rounded-full border border-white/25 bg-[#131313]/60 flex items-center justify-center text-white max-lg:group-data-[lv]/fold:hidden">
                            <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8">
                              <path d={ICON_PATHS.lock} strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </span>
                          <button
                            type="button"
                            onClick={() => { playTone(660, 0.06, "sine", 0.03); openLogin(); }}
                            className="relative inline-flex items-center h-10 px-7 rounded-full bg-white hover:bg-[#f2f2f2] text-[#131313] text-[13px] font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                          >
                            로그인
                          </button>
                        </div>
                      )}

                      {/* 📌 2026-10-11 운영자(폰) "오른쪽 빈 공간도 많은데 왜 이리 왼쪽에 가 있냐" — 카드 스킨 테(등급 카드 스킨 옆 가운데 장식 등)가 안쪽 15px 까지 들어와
                             여백 20px 이던 글자 · 막대가 왼쪽 테에 붙어 보였다 → 스킨을 낀 카드만 폰 좌우 여백 26px(같은 값, md 부터는 원래 28px) */}
                      <div className={`relative z-10 p-5 ${!guest && me?.cardSkin ? "px-[26px]" : ""} md:p-7 ${guest ? "opacity-45 pointer-events-none select-none" : ""}`} aria-hidden={guest || undefined} inert={guest || undefined}>
                        {/* 정체성 — 아바타 옆에 이름 */}
                        <div className="flex items-center gap-4 lg:gap-5">
                          {/* 📌 착용한 아바타 테두리 — 사진 가운데에 겹친다(감싼 칸이 relative). 이름 줄이 relative 라 테두리 끝보다 위에 그려진다.
                              테두리를 낀 사람만 등급만큼 사진 칸에 여백(frameRoom) — 카드 모서리에 잘리거나 이름 · 칩에 닿지 않게 */}
                          {/* 📌 2026-10-10 운영자 "모바일에서 프로필이 왜 이리 작지?" → 사진 54 → 62px(링 76 → 86px) */}
                          <span data-relic-avatar className="relative shrink-0 lg:hidden" style={guest ? undefined : frameRoom(relicOn ? "" : me?.avatarFrame, avatarPx.m, { box: 86, pad: 20, gap: 16 })}>
                            <RingGauge pct={barPct} snap={barSnap} size={86} stroke={5} trackClass="rgba(255,255,255,0.12)" hideRing={!guest && (!!me?.avatarFrame || relicOn)}>
                              {session?.user?.image ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={session.user.image} alt="" className="rounded-full object-cover" style={{ width: avatarPx.m, height: avatarPx.m }} />
                              ) : (
                                <span className="rounded-full bg-white/10 flex items-center justify-center text-xl font-black text-white/60" style={{ width: avatarPx.m, height: avatarPx.m }}>{guest ? <GuestAvatar className="w-8 h-8" /> : (me?.displayName || nickOf(session.user) || "?").slice(0, 1)}</span>
                              )}
                            </RingGauge>
                            {!guest && !relicOn && <AvatarFrame frame={me?.avatarFrame} px={avatarPx.m} />}
                          </span>
                          <span data-relic-avatar className="relative hidden lg:block" style={guest ? undefined : frameRoom(relicOn ? "" : me?.avatarFrame, avatarPx.d, { box: 96, pad: 28, gap: 20 })}>
                            <RingGauge pct={barPct} snap={barSnap} size={96} stroke={6} trackClass="rgba(255,255,255,0.12)" hideRing={!guest && (!!me?.avatarFrame || relicOn)}>
                              {session?.user?.image ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={session.user.image} alt="" className="rounded-full object-cover" style={{ width: avatarPx.d, height: avatarPx.d }} />
                              ) : (
                                <span className="rounded-full bg-white/10 flex items-center justify-center text-2xl font-black text-white/60" style={{ width: avatarPx.d, height: avatarPx.d }}>{guest ? <GuestAvatar className="w-9 h-9" /> : (me?.displayName || nickOf(session.user) || "?").slice(0, 1)}</span>
                              )}
                            </RingGauge>
                            {!guest && !relicOn && <AvatarFrame frame={me?.avatarFrame} px={avatarPx.d} />}
                          </span>
                          <div data-fold-names className="relative min-w-0 flex-1" style={nameRoom ? { paddingRight: nameRoom - 28 } : undefined}>
                          {/* 📌 2026-10-24 이름 = 서버 별명(/api/xp/me displayName — 랭킹 · 피드와 같은 이름), 없으면 로그인 이름 */}
                          {/* 📌 접힌 카드(폰) — 레벨은 이름 위 한 줄. 오른쪽은 테두리 장식 · 배지 자리라 겹친다 */}
                          {!guest && (
                            <span data-fold-lv className="hidden max-lg:group-data-[lv]/fold:flex items-baseline h-[22px] text-white font-black tabular-nums leading-[22px]">
                              <span className="mr-[3px] text-[12px] text-white/60">Lv</span><span className="text-[18px] tracking-[-0.03em]">{me.level}</span>
                            </span>
                          )}
                          <FitName className="max-w-full text-xl lg:text-[26px] font-black text-white truncate tracking-tight leading-none" wrap={nameRoom > 0} text={guest ? "— — —" : (me?.displayName || nickOf(session.user))} />
                          {/* 📌 2026-12-25 운영자 「아니 걍 랭크를 없애자」 — 「랭크 #N」 「상위 N%」를 빼고 그 자리에 프로필 배지(없으면 이름만). 순위는 랭킹 「내 순위」 판에서 */}
                          {!guest && <CardBadges badges={me?.badges} className="mt-3" />}
                          </div>
                        </div>

                        {/* 카드 아래쪽 전부 — 폰에서 탭을 고르면 접힌다(./useCardFold.js). 접혀도 자리는 남긴다(유물이 막대 자리를 잰다) */}
                        <div ref={cardLowRef} className="flow-root origin-top">
                        {/* 레벨 — 카드의 얼굴. 등급은 바로 아래 한 줄, 안내는 버튼으로 연다 */}
                        {/* 📌 2026-12-25 운영자 「얇은 선, 배경을 끼면 안 보이게」 「기본 카드의 기본 자재」 — 카드의 가로선 둘은 배경(유물 포함)이 없을 때만. 투명하게 둬 자리(글자 · 스킨이 재는 줄)는 그대로 */}
                        <div className={`mt-6 lg:mt-7 pt-5 lg:pt-6 border-t ${cardBgOn ? "border-transparent" : "border-white/10"}`}>
                          <p className="text-[10px] font-black tracking-[0.35em] text-white/40 uppercase mb-2.5">LEVEL</p>
                          {/* 레벨이 오르면 숫자가 작게 한 번 톡(유물은 RelicLayers 가 따로 어긋남 연출) */}
                          <p data-relic-level className="text-[52px] lg:text-6xl font-black text-white tabular-nums tracking-[-0.04em] leading-[0.85]">
                            {guest ? "—" : lvFill.upN && !relicOn ? <span key={lvFill.upN} className="lv-num-pop">{me.level}</span> : me.level}
                          </p>
                          {/* 📌 2026-10-11 운영자 "등급 안내 버튼을 옮기자" — 등급 줄 오른쪽 단추가 등급 카드 스킨 깃발을 잘라 먹었다(단추 위에서 끊김).
                                 단추를 빼고 등급 줄(문장 · 이름 · 다음 등급) 자체를 눌러 등급 창을 연다 — 이름 옆 ⓘ 하나만(운영자가 › · 「등급 안내」 글자 · ⓘ 중 고름). 아이콘 줄은 업적 칸 자리라 늘리지 않는다.
                                 지난 시즌 등급도 나중에 이 창에서 */}
                          <div data-skin-goal className="mt-4 flex items-center">
                            <button
                              type="button"
                              onClick={guest ? undefined : openTier}
                              aria-label={guest ? undefined : "등급 안내 열기"}
                              className="group min-w-0 max-w-full inline-flex items-center gap-3 text-left rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                              // 등급 카드 스킨(깃발)을 꼈으면 깃발 앞까지만 — 좁은 폰에서 긴 이름(그랜드마스터)이 깃발 밑으로 들어가지 않고 … 로 줄어든다
                              style={String(me?.cardSkin || "").startsWith("rank_") ? { maxWidth: "calc(100% - 70px)" } : undefined}
                            >
                            {guest ? (
                              // 로그인 전 — 등급은 모른다. 문장 대신 빈 자리(같은 크기)만
                              <span aria-hidden className="shrink-0 w-8 h-8 rounded-full bg-white/10"></span>
                            ) : (
                              <span className="tier-emblem shrink-0"><TierEmblem tier={tierCur} size={32} shine /></span>
                            )}
                            <span className="min-w-0 block">
                              {guest ? (
                                <span className="block text-[18px] font-black tracking-tight leading-none truncate text-white/40">—</span>
                              ) : (
                              <span className="flex items-center gap-1 min-w-0">
                              <span
                                className="block min-w-0 text-[18px] font-black tracking-tight leading-none truncate"
                                // 📌 background 줄임말이 아니라 backgroundImage — 등급이 바뀌어(구매로 레벨 하락 등) 색만 다시 쓰일 때
                                //    줄임말은 background-clip 을 처음값으로 되돌려, 글자 대신 칸 전체가 그라데이션 막대로 칠해졌다
                                style={{ backgroundImage: `linear-gradient(180deg, ${hexLift(tierCur.c, 0.45)} 0%, ${tierCur.c} 100%)`, WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent", color: tierCur.c }}
                              >
                                {tierCur.name}
                              </span>
                              <svg aria-hidden viewBox="0 0 24 24" className="shrink-0 w-[15px] h-[15px] ml-0.5 text-white/45 group-hover:text-white/90 transition-colors" fill="none" stroke="currentColor" strokeWidth="2.1">
                                <path d={ICON_PATHS.info} strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                              </span>
                              )}
                              {/* 📌 2026-11-03 운영자 「다음 등급까지 N레벨」 줄(골드까지 60레벨) 뺌 — 등급 이름만. 남은 레벨은 등급 안내 창(ⓘ)에서 */}
                            </span>
                            </button>
                          </div>
                        </div>

                        {/* 경험치 — 막대 하나, 글자 둘 */}
                        <div className="mt-6">
                          {/* 📌 레벨 막대(2026-10-31 — 카드 배경에서 떼어 따로 끼운다): 고른 막대 · 안 골랐으면 입은 배경의 짝 막대(유령 꼬리 · 덩굴 줄기) · 아니면 기본 막대 */}
                          {relicOn ? (
                            // 유물 막대는 RelicLayers 가 이 자리에 그린다(자리만 남김)
                            <div data-skin-bar className="h-2.5"></div>
                          ) : !guest && cardBarStyle === "ghostTrail" ? (
                            <div data-skin-bar className="ml-[12px]"><GhostTrailBar pct={barPct} snap={barSnap} /></div>
                          ) : !guest && cardBarStyle === "cloverVine" ? (
                            <div data-skin-bar><CloverVineBar pct={barPct} snap={barSnap} /></div>
                          ) : !guest && String(cardBarStyle).startsWith("ec") ? (
                            <div data-skin-bar><EcBar kind={cardBarStyle} pct={barPct} snap={barSnap} /></div>
                          ) : (
                            <div data-skin-bar className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                              <div className="h-full rounded-full bg-[#e91e3f]" style={{ width: `${barPct}%`, transition: barSnap ? "none" : "width 0.8s cubic-bezier(0.16,1,0.3,1)" }}></div>
                            </div>
                          )}
                          <div className="flex justify-between items-baseline mt-2.5">
                            <span className="text-[11px] font-bold text-white/45 tabular-nums">{guest ? "— / — XP" : `${prog.current.toLocaleString()} / ${prog.required.toLocaleString()} XP`}</span>
                            {guest ? (
                              <span className="text-[11px] font-bold text-white/60">Lv — 까지 <b className="text-white tabular-nums">— XP</b></span>
                            ) : (
                              <span className="text-[11px] font-bold text-white/60">Lv {me.level + 1} 까지 <b className="text-white tabular-nums">{prog.needToNext.toLocaleString()} XP</b></span>
                            )}
                          </div>
                        </div>


                        {/* 인벤토리 · 시즌 패스 · 강화 · 업적 — 한 줄에 넷. 상자도 선도 없이 아이콘과 이름만 */}
                        {/* 로그인 전에도 인벤토리 · 업적 칸은 자리를 둔다(잠긴 카드 안이라 눌리지 않는다) — 로그인한 화면과 같은 줄이 보이게.
                            업적 칸은 업적 목록을 받기 전에도 선다 — 응답이 늦거나 실패해도 줄이 셋 → 넷으로 밀리지 않게(창이 불러오기 · 다시를 맡는다).
                            📌 ACHIEVEMENTS_ON 이 false 면 업적 칸 · 그 칸 때문에 줄을 세우던 session?.user 조건이 같이 빠진다 — 업적 전 줄(인벤토리 · 시즌 패스 · 강화, 빈 칸 없음) */}
                        {(guest || (ACHIEVEMENTS_ON && session?.user) || myItems || passEnabled || enhOpen) && (
                          <div data-nofold className="grid grid-flow-col auto-cols-fr mt-6">
                            {(guest || myItems) && (
                              <button onClick={openBag} aria-label="인벤토리 열기" className="group min-w-0 flex flex-col items-center justify-center gap-2 py-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-white/50">
                                <span aria-hidden className="relative">
                                  {relicIco ? (
                                    <RelicIcon kind="bag" style={relicIconOf(me.relic, "bag")} core={me.relic.core} rest={hubOn} />
                                  ) : cardIco.bag ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={cardIconArtOf(cardIco.bag, "bag")} alt="" width={24} height={24} draggable={false} className="block w-6 h-6 transition-transform group-hover:scale-110" style={{ imageRendering: "pixelated" }} />
                                  ) : (
                                    <svg viewBox="0 0 24 24" className="w-6 h-6 text-white/55 group-hover:text-white transition-colors" fill="none" stroke="currentColor" strokeWidth="1.8">
                                      <path d={ICON_PATHS.bag} strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                  )}
                                  {invUnread > 0 && <span className="ux-pop absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#e91e3f] text-white text-[9px] font-black flex items-center justify-center tabular-nums">{invUnread}</span>}
                                </span>
                                <span className="max-w-full truncate text-[12px] font-bold text-white/80 group-hover:text-white transition-colors">인벤토리</span>
                              </button>
                            )}
                            {passEnabled && (
                              <button onClick={openPass} aria-label="시즌 패스 열기" className="group min-w-0 flex flex-col items-center justify-center gap-2 py-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-white/50">
                                <span aria-hidden className="relative">
                                  {relicIco ? (
                                    <RelicIcon kind="star" style={relicIconOf(me.relic, "star")} core={me.relic.core} rest={hubOn} />
                                  ) : cardIco.star ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={cardIconArtOf(cardIco.star, "star")} alt="" width={24} height={24} draggable={false} className="block w-6 h-6 transition-transform group-hover:scale-110" style={{ imageRendering: "pixelated" }} />
                                  ) : (
                                    <svg viewBox="0 0 24 24" className="w-6 h-6 text-white/55 group-hover:text-white transition-colors" fill="none" stroke="currentColor" strokeWidth="1.8">
                                      <path d={ICON_PATHS.star} strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                  )}
                                  {passClaimable > 0 && <span className="ux-pop absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#e91e3f] text-white text-[9px] font-black flex items-center justify-center tabular-nums">{passClaimable}</span>}
                                </span>
                                <span className="max-w-full truncate text-[12px] font-bold text-white/80 group-hover:text-white transition-colors">시즌 패스</span>
                              </button>
                            )}
                            {enhOpen && (
                              <button type="button" onClick={openEnh} aria-label="강화 열기" className="group min-w-0 flex flex-col items-center justify-center gap-2 py-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-white/50">
                                <span aria-hidden className="relative">
                                  {relicIco ? (
                                    <RelicIcon kind="bolt" style={relicIconOf(me.relic, "bolt")} core={me.relic.core} rest={hubOn} />
                                  ) : cardIco.bolt ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={cardIconArtOf(cardIco.bolt, "bolt")} alt="" width={24} height={24} draggable={false} className="block w-6 h-6 transition-transform group-hover:scale-110" style={{ imageRendering: "pixelated" }} />
                                  ) : (
                                    <svg viewBox="0 0 24 24" className="w-6 h-6 text-white/55 group-hover:text-white transition-colors" fill="none" stroke="currentColor" strokeWidth="1.8">
                                      <path d={ICON_PATHS.bolt} strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                  )}
                                </span>
                                <span className="max-w-full truncate text-[12px] font-bold text-white/80 group-hover:text-white transition-colors">강화</span>
                              </button>
                            )}
                            {ACHIEVEMENTS_ON && (guest || session?.user) && (
                              <button type="button" onClick={openAch} aria-label="업적 열기" className="group min-w-0 flex flex-col items-center justify-center gap-2 py-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-white/50">
                                <span aria-hidden className="relative">
                                  {relicIco ? (
                                    <RelicIcon kind="trophy" style={relicIconOf(me.relic, "trophy")} core={me.relic.core} rest={hubOn} />
                                  ) : cardIco.trophy ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={cardIconArtOf(cardIco.trophy, "trophy")} alt="" width={24} height={24} draggable={false} className="block w-6 h-6 transition-transform group-hover:scale-110" style={{ imageRendering: "pixelated" }} />
                                  ) : (
                                    <svg viewBox="0 0 24 24" className="w-6 h-6 text-white/55 group-hover:text-white transition-colors" fill="none" stroke="currentColor" strokeWidth="1.8">
                                      <path d={ICON_PATHS.trophy} strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                  )}
                                  {/* 받을 보상이 있는 업적 수 — 다른 칸과 같은 빨간 배지 */}
                                  {!guest && ach.claimable > 0 && <span className="ux-pop absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#e91e3f] text-white text-[9px] font-black flex items-center justify-center tabular-nums">{ach.claimable}</span>}
                                </span>
                                <span className="max-w-full truncate text-[12px] font-bold text-white/80 group-hover:text-white transition-colors">업적</span>
                              </button>
                            )}
                          </div>
                        )}

                        {/* 스탯 — 두 줄 두 칸. 선은 위 한 줄과 가운데 세로선만. 빙옥은 재화라 뺐다 */}
                        {/* 스탯 — 예전엔 폰에서 XP 테이블을 볼 때 접었다. 2026-10-25 운영자 "제발 모바일에서 XP 테이블 켰을 때 아래부분 없어지는 거 개선 좀" → 늘 보인다 */}
                        {/* data-skin-line — 카드 스킨(항해도 · 새로운 세계)이 배 · 섬을 이 선 위에 얹는다(SkinFrame) */}
                        {/* 📌 2026-11-02 카드 아래 = 운영자 시안 5번 「XP 크게 + 아래 셋」("모양 그대로 넣어" — 반려 · 새 배치 16개 중 .claude/mockups/card-stats/sheet13).
                               현재 XP 한 줄 크게 → 최고 레벨 · 연속 출석 · 누적 음성 세 칸. 선은 맨 위(스킨이 얹히는 선) 한 줄만 — 운영자 "선이 너무 많긴 한딩" → 가운데 가로선 · 세로선은 뺐다. 단위는 작게, 음성은 시간까지(1시간 전에는 분).
                               연속 출석은 오늘 아직이면 이름 옆 빨간 점(누적 · 최고 · 달력은 「기록」). 「내역」 · 「효과」 알약 없음 */}
                        <div data-skin-line className={`mt-4 border-t ${cardBgOn ? "border-transparent" : "border-white/10"}`}>
                          <div className="pt-3.5 pb-3">
                            <p className="text-[11px] font-bold text-white/45 mb-2">현재 XP</p>
                            <p className="text-[30px] font-black tabular-nums tracking-[-0.03em] leading-none truncate text-white">
                              {guest ? "—" : (xpRoll ?? (me.xp || 0)).toLocaleString()}
                              {!guest && <span className="ml-0.5 text-[11px] font-bold text-white/45 tracking-normal">XP</span>}
                            </p>
                          </div>
                          {/* 펫을 끼면 오른쪽 아래가 펫 자리 — 긴 음성 시간과 겹치지 않게 그만큼 비운다 */}
                          <div className={`grid grid-cols-3 ${petOn && !guest ? "gap-x-2.5 pr-[46px] lg:gap-x-4 lg:pr-11" : "gap-x-4"}`}>
                            {(() => {
                              const vh = Math.floor((Number(me?.voiceSeconds) || 0) / 3600);
                              return [
                                { l: "최고 레벨", v: guest ? "—" : `Lv ${Math.max(me.level || 0, me.maxLevel || 0).toLocaleString()}` },
                                { l: "연속 출석", v: guest ? "—" : (me.attendStreak || 0).toLocaleString(), u: guest ? "" : "일", dot: !guest && !attendedToday },
                                !voiceTracked
                                  ? { l: "누적 음성", v: `${+VOICE_TIME_START.slice(5, 7)}월 ${+VOICE_TIME_START.slice(8, 10)}일부터`, dim: true }
                                  : guest ? { l: "누적 음성", v: "—" }
                                  : vh > 0 ? { l: "누적 음성", v: vh.toLocaleString(), u: "시간" }
                                  : { l: "누적 음성", v: fmtVoiceTimeMin(me.voiceSeconds) },
                              ];
                            })().map((st, i) => (
                              <div key={i} className="min-w-0 pt-1 pb-3">
                                <p className="flex items-center gap-1.5 min-w-0 text-[11px] font-bold text-white/45 mb-[7px]">
                                  <span className="truncate">{st.l}</span>
                                  {st.dot && <span aria-label="오늘 아직 출석 전" className="shrink-0 w-1.5 h-1.5 rounded-full bg-[#e91e3f]"></span>}
                                </p>
                                <p className={`text-base font-black tabular-nums tracking-tight leading-none truncate ${st.dim ? "text-white/30" : "text-white"}`}>
                                  {st.v}
                                  {st.u && <span className="ml-0.5 text-[11px] font-bold text-white/45 tracking-normal">{st.u}</span>}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                        </div>
                      </div>
                      {/* 접힌 카드 어디를 눌러도 펴진다(위 onClick) */}
                      {!guest && <button type="button" data-fold-open aria-label="카드 펼치기" aria-expanded={false} className="hidden max-lg:group-data-[folded]/fold:block absolute inset-0 z-[25] rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]"></button>}
                    </div>
                    </div>
                    </div>
                    </div>

                    {petOn && !guest && <PetHome pet={me.pet} ref={petHomeRef} />}

                    {/* 📌 2026-10-24 「이벤트」 단추 — 앞으로 이벤트 창 단추(위 evItems · openEvents). 카드 바로 아래(PC 카드 폭 · 폰 전체 폭) — 예전 이벤트 패스 · 괴담회 띠 자리.
                           시즌 · 이벤트를 타지 않는 평소 단추(운영자 "할로윈 컨셉이 아니라 평소에도 사용 가능한 팝업 버튼") — 반투명 흰 단추 + 흐림(운영자 "흰 버튼만으로 블러 느낌" — 헤더 창과 같은 흐림 판) · 옅은 테 · 옅은 그림자(진하면 카드와 사이가 어둑해진다 — "그림자 때문에 어둡잖아") · 붉은 선물 아이콘 · 「이벤트」 · 빨간 숫자 · ›.
                           (먹 단추는 "검은색 좀 구린데" — 색 시안 넷 중 2번)
                           진행 중인 이벤트가 없으면 빠진다. 빨간 숫자 = 이벤트마다 숫자의 합(글자 줄 높이 = 높이 22 — 반 픽셀 쏠림 없게)
                           📌 2026-10-25 PC 는 오른쪽 「현황」 탭 줄 아래로 옮겼다(eventBtn) — 여기는 폰만 */}
                    {/* 📌 2026-10-25 핫타임 띠 — 카드 바로 아래(PC 카드 폭 · 폰 전체 폭, 폰은 이벤트 단추 위). 기간 안일 때만, 누르면 진행도 창(./HotTime.js) */}
                    {/* 📌 2026-12-30 폰 항해 입구 — 카드 바로 아래(핫타임 · 이벤트보다 위, 늘 같은 자리) */}
                    <div ref={cardMoreRef} className="flow-root">
                    {voyStrip && <VoyageStrip spot={exploreSpot} onOpen={spaceOn ? startVoyage : openExplore} rest={hubOn || exploreOpen || voyage !== "off"} desk={spaceOn} className={`${nameRoom ? "mt-7" : skinOut ? "mt-5" : "mt-3"} block`} />}
                    {!guest && hotShown(me?.hotTime) && <HotTimeStrip hot={me.hotTime} onOpen={openHot} className={`${!skinOut || voyStrip ? "mt-3" : "mt-5"} flex`} />}
                    {evItems.length > 0 && eventBtn(`${skinOut && !voyStrip && !hotShown(me?.hotTime) ? "mt-5" : "mt-3"} flex lg:hidden`)}
                    </div>
                    </div>

                </div>

                {/* 오른쪽 — 퀘스트는 위 한 줄 전체(내용이 잘리지 않게), 목록 둘은 아래에 반씩 */}
                <div className="lv-main contents lg:grid lg:grid-cols-2 lg:gap-x-10 lg:gap-y-14 lg:col-span-8 lg:col-start-5 lg:items-start min-w-0">
                    {/* 시즌 3 전 폰 — 예전 아이콘 줄(foldOn) */}
                    {!foldOn && (
                    <nav ref={mNavRef} aria-label="대시보드 섹션" className={`lg:hidden sticky top-14 md:top-12 duofold:top-0 z-30 -mx-5 px-5 md:-mx-8 md:px-8 border-b border-[#ededed] transition-colors ${mNavStuck ? "bg-white" : "bg-transparent"}`}>
                      <div className="grid grid-flow-col auto-cols-fr">
                        {mobSecs.map((x) => {
                          const on = x.main ? activeMainTab === x.k : activeMainTab === "my" && mSecOn === x.k;
                          return (
                            <button
                              key={x.k}
                              onClick={() => pickSec(x.k)}
                              aria-pressed={on}
                              className={`relative flex flex-col items-center justify-center gap-1 h-14 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#e91e3f]/40 transition-colors ${on ? "text-[#131313]" : "text-[#a3a3a3]"}`}
                            >
                              <span aria-hidden className="relative">
                                <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8">
                                  <path d={x.d || ICON_PATHS[x.icon]} strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                                {x.n > 0 && <span className="ux-pop absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#e91e3f] text-white text-[9px] font-black flex items-center justify-center tabular-nums">{x.n}</span>}
                              </span>
                              <span className="text-[11px] font-bold">{x.l}</span>
                              {on && <span aria-hidden className="absolute left-4 right-4 bottom-0 h-[2px] rounded-full bg-[#e91e3f]"></span>}
                            </button>
                          );
                        })}
                      </div>
                    </nav>
                    )}

                    {/* 📌 PC 맨 위 한 줄 — 큰 제목 탭 「오늘 · 기록 · XP 테이블」 + 오른쪽 끝 이벤트 알약(2026-11-02 운영자 A안 "일단 a안으로 가봐").
                           예전(10/25~11/2) [이벤트 띠 | 기록 | XP 테이블] 단추 줄은 "이벤트가 위에 있긴한데 좀 어색해 · 아래 바로 카테고리가 있으니"로 뺐다.
                           탭은 글자 굵기 · 크기가 같고 색만 바뀐다(켜진 판 먹 · 나머지 흐림) — 눌러도 줄이 안 움직인다. 아래 선은 이 줄에 한 번만(운영자 "기록 아래에 선 있고 나머지는 없고 · 통일").
                           「XP 테이블」 → 「목표」(앞으로 — 계산기 · Lv N 까지 · 레벨 표). 「오늘」 = 지금(퀘스트 · 랭킹 · 획득 피드),
                           「기록」 = 지난(로그인했을 때만), 「XP 테이블」 = 앞으로. 이벤트 알약은 진행 중 이벤트가 있을 때만(빨간 숫자 = 받을 것의 합). 폰은 아래 아이콘 줄이 같은 일을 한다 */}
                    {/* 📌 2026-11-02 따로 있던 LEVEL 탭 줄을 이 줄로 합쳤다 — 「오늘 기록 목표 | 랭킹 안내」(내 시간 셋 | 넓은 판 둘, 가는 세로선) ……… 시즌 · 이벤트.
                           탭 글자는 대시보드 판 사이에서는 제자리, 넓은 판으로 갈 때만 밑선을 따라 왼쪽 끝으로 간다(운영자 "상단 탭도 약간 움직여야").
                           밑선은 따로 그린 한 줄(absolute) — 넓은 판(랭킹 · 안내)이면 왼쪽 시즌 줄 아래까지 늘어난다(카드 칸 4 + 틈 4 = 이 줄 폭의 절반 + 20px — 격자 gap-x-10 기준이라 재지 않는다. 주소로 바로 열어도 처음부터 그 길이).
                           ARCTIC 은 이벤트 알약 왼쪽 글자(xl 부터 — 좁은 PC 는 위 사이트 줄 「콘텐츠」에 있다) */}
                    <div ref={deskRowRef} role="navigation" aria-label="LEVEL" className="relative hidden lg:flex lg:col-span-2 lg:-mb-6 items-center h-16 pb-4">
                      {/* 탭 묶음 — 넓은 판(랭킹 · 안내)이면 밑선과 같은 시간 · 같은 곡선으로 왼쪽 끝(카드 칸 자리)까지 미끄러진다.
                             겹 폭 = 줄 폭이라 translateX(-50% - 20px) = 카드 칸 4 + 틈 4(밑선과 같은 길이). 겹은 누르기를 막지 않는다(pointer-events) */}
                      <div
                        className="absolute left-0 top-0 w-full h-12 flex items-center gap-[18px] xl:gap-[22px] fold:gap-[13px] pointer-events-none transition-transform duration-[380ms] ease-[cubic-bezier(.4,0,.2,1)]"
                        style={{ transform: deskWide ? "translateX(var(--lv-shift, calc(-50% - 20px)))" : "none" }}
                      >
                      {[
                        { k: "quest", l: "오늘" },
                        ...(!guest ? [{ k: "record", l: "기록" }] : []),
                        { k: "table", l: "목표" },
                        { k: "season", l: "시즌", main: true },
                        // 📌 항해(PC · 항해가 열려 있을 때) — 판을 바꾸지 않고 대시보드를 걷어 바탕 우주로 들어간다(위 startVoyage)
                        // 📌 2026-12-05 펼친 폴더블(fold)은 우주 바탕 없이 폰처럼 창(openExplore)
                        ...(spaceOn || (exploreOn && session?.user) ? [{ k: "voyage", l: "항해", act: true }] : []),
                        { k: "rank", l: "랭킹", main: true },
                        { k: "intro", l: "안내", main: true },
                      ].map((t) => {
                        const on = t.act ? false : t.main ? activeMainTab === t.k : activeMainTab === "my" && (t.k === "quest" ? deskOverview : mSecOn === t.k);
                        return (
                          <Fragment key={t.k}>
                            {t.k === "season" && <i aria-hidden className="shrink-0 w-[1.5px] h-5 bg-[#d6d6d6]"></i>}
                            <button
                              type="button"
                              aria-pressed={t.act ? undefined : on}
                              aria-haspopup={t.act ? "dialog" : undefined}
                              onClick={() => {
                                if (t.act) return spaceOn ? startVoyage() : openExplore();
                                if (on) return;
                                if (t.main) { setActiveMainTab(t.k); return; }
                                if (activeMainTab !== "my") setActiveMainTab("my");
                                setMSec(t.k);
                                playTone(620, 0.04, "sine", 0.025);
                              }}
                              className={`relative pointer-events-auto shrink-0 text-[24px] fold:text-[20px] font-black tracking-[-0.02em] leading-8 transition-colors outline-none focus-visible:underline focus-visible:underline-offset-8 focus-visible:decoration-2 ${on ? "text-[#131313]" : "text-[#c4c4c4] hover:text-[#8a8a8a]"}`}
                            >
                              {t.l}
                              {t.k === "voyage" && <NewBadge k="voyage" className="absolute -top-[18px] left-1/2 -translate-x-1/2" />}
                            </button>
                          </Fragment>
                        );
                      })}
                      </div>
                      {/* 📌 2026-12-05 펼친 폴더블(fold) — 오른쪽 칸이 좁아 탭 글자 20 · 이벤트는 동그라미 아이콘만(빨간 점은 위 오른쪽) */}
                      {/* 오른쪽 끝 — 이벤트. 시즌은 「시즌」 탭으로(2026-11-02 — 여기 꼬리표는 운영자 "별론데"), ARCTIC 은 「시즌」 판 시즌 상점 · 위 사이트 줄 「콘텐츠」 · 폰 독 */}
                      <span className="ml-auto shrink-0 flex items-center gap-5">
                      {evItems.length > 0 && (
                        <button
                          type="button"
                          onClick={openEvents}
                          aria-haspopup="dialog"
                          aria-label={evTotal > 0 ? `이벤트 ${evTotal}` : "이벤트"}
                          className="lv-ev group relative shrink-0 inline-flex items-center justify-center gap-2.5 h-12 pl-5 pr-4 fold:w-12 fold:px-0 rounded-full text-white bg-[#131313] hover:bg-[#1f1f1f] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40"
                        >
                          <svg aria-hidden viewBox="0 0 24 24" className="w-5 h-5 shrink-0 text-[#ff5c77]" fill="none" stroke="currentColor" strokeWidth="1.8"><path d={ICON_PATHS.gift} strokeLinecap="round" strokeLinejoin="round" /></svg>
                          <span className="text-[15px] font-black leading-5 fold:hidden">이벤트</span>
                          <NewBadge k="event" className="absolute -top-1.5 right-3 fold:-right-1.5" />
                          {/* 받을 것 있음 — 숫자 대신 빨간 점(2026-11-05 운영자 "왜 빨간 점으로 표현 안 하냐"). 빨간 판 위 점은 안 보여 판은 늘 먹색.
                              점이 뜨면 알약이 18px 길어진다 — 글자 위에 겹친 판은 운영자 "별로 안 이쁜데"로 되돌림 */}
                          {evTotal > 0 && <span aria-hidden className="ux-pop shrink-0 w-2 h-2 rounded-full bg-[#e91e3f] fold:absolute fold:top-2.5 fold:right-2.5"></span>}
                          <svg aria-hidden viewBox="0 0 24 24" className="fold:hidden w-4 h-4 text-white/70 group-hover:text-white transition-colors" fill="none" stroke="currentColor" strokeWidth="2.4"><path d={ICON_PATHS.chevronRight} strokeLinecap="round" strokeLinejoin="round" /></svg>
                        </button>
                      )}
                      </span>
                      {/* 밑선 — 넓은 판이면 왼쪽 끝(시즌 줄 아래)까지 싹 늘어나고, 돌아오면 다시 준다 */}
                      <span
                        aria-hidden
                        className="absolute bottom-0 right-0 h-px bg-[#131313] transition-[left] duration-[380ms] ease-[cubic-bezier(.4,0,.2,1)]"
                        style={{ left: deskWide ? "var(--lv-shift, calc(-50% - 20px))" : 0 }}
                      ></span>
                    </div>

                    {/* 일일 퀘스트 — 출석(봇 지급) + 관리자가 정의한 퀘스트(원클릭 수령) */}
                    <section className={`${secCls("quest")} lg:col-span-2`}>
                      {/* 📌 2026-11-02 머리 두 겹(운영자 "머리가 겹겹 · 받을 것 신호가 중복" → 시안 B "ㅇㅇ").
                             ① 제목 ……… 모두 받기  ② 글자 탭(색만 바뀜 · 진행 수 · 받을 것 점) ……… 바꾸기 · 남은 시간. 폰은 폭이 좁아 바꾸기 · 남은 시간을 ① 줄로 올린다.
                             예전 「2/4 COMPLETE」 · 전체 막대 · 안내 한 줄(교체 시각) · 받을 카드 붉은 테 · 탭 숫자 배지는 뺐다 —
                             받을 것 신호는 모두 받기(전체) · 탭 점(어느 주기) · 받기 단추(어느 퀘스트) 셋. 줄 높이(min-h-8)는 모두 받기가 생기고 사라져도 같다 */}
                      {(() => {
                        const meta = (
                          <>
                            {rrNow?.can && (rrFree > 0 || rrPrice > 0) && (
                              <span
                                title={rrFree > 0 ? `이번 주기 무료 바꾸기 ${rrFree}번` : `바꾸기 한 번에 빙옥 ${rrPrice}개`}
                                className="shrink-0 inline-flex items-center gap-1 text-[12px] font-black text-[#5a5a5a] tabular-nums whitespace-nowrap"
                              >
                                <svg aria-hidden viewBox="0 0 24 24" className="w-[13px] h-[13px]" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" /><path d="M4 3v5h5" /><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16" /><path d="M20 21v-5h-5" /></svg>
                                {rrFree > 0 ? `무료 ${rrFree}` : `빙옥 ${rrPrice}`}
                              </span>
                            )}
                            <QuestLeft period={questPeriod} />
                          </>
                        );
                        return (
                          <>
                            {/* 제목은 꺾이지 않게(shrink-0 · nowrap) — 폰 360px 에서 바꾸기 · 남은 시간 · 모두 받기가 같이 와도 한 줄(간격 8) */}
                            <div className="flex items-center gap-2 sm:gap-4 min-h-8 mb-3.5 sm:mb-4">
                              <h3 className="shrink-0 whitespace-nowrap mr-auto text-xl md:text-2xl font-black text-[#131313] tracking-tight">퀘스트</h3>
                              <span className="lv-qm-top contents sm:hidden">{meta}</span>
                              {claimableAll > 0 && (
                                <button
                                  type="button"
                                  onClick={claimAllQuests}
                                  disabled={!!claiming}
                                  className="relative shrink-0 inline-flex items-center h-8 px-3.5 rounded-full bg-[#e91e3f] hover:bg-[#d01634] disabled:opacity-60 text-white text-[12.5px] font-black leading-8 tabular-nums whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40"
                                >
                                  {/* 받는 중에도 단추 폭은 그대로 — 글자만 가리고 그 자리에 … */}
                                  <span className={claiming === "all" ? "invisible" : undefined}>모두 받기 {claimableAll}</span>
                                  {claiming === "all" && <span className="absolute inset-0 flex items-center justify-center">…</span>}
                                </button>
                              )}
                            </div>
                            {/* 주기 탭 — 굵기 · 글자 수가 같고 진행 수 칸(min-w) · 점 자리(w-1.5)를 늘 잡아 둬서 고를 때 · 받을 것이 생길 때 탭 줄이 안 움직인다 */}
                            <div role="tablist" aria-label="퀘스트 주기" className="flex items-center gap-3.5 sm:gap-5 mb-1">
                              {[
                                { v: "daily", l: "일일" },
                                { v: "weekly", l: "주간" },
                                { v: "monthly", l: "월간" },
                              ].map((t) => {
                                const on = questPeriod === t.v;
                                const [d, n] = questCount[t.v];
                                const dot = claimableBy[t.v] > 0;
                                return (
                                  <button
                                    key={t.v}
                                    type="button"
                                    role="tab"
                                    aria-selected={on}
                                    onClick={() => {
                                      if (on) return;
                                      setQuestPeriod(t.v);
                                      setQuestFx(true);
                                      playTone(620, 0.04, "sine", 0.025);
                                    }}
                                    className="group shrink-0 inline-flex items-center gap-1.5 h-8 outline-none focus-visible:underline"
                                  >
                                    <span className={`text-[15px] sm:text-[16px] font-black leading-6 transition-colors ${on ? "text-[#131313]" : "text-[#b5b5b5] group-hover:text-[#5a5a5a]"}`}>{t.l}</span>
                                    {!guest && quests && (
                                      <span className={`min-w-[26px] text-left text-[12px] font-black tabular-nums ${on ? "text-[#8a8a8a]" : "text-[#cdcdcd]"}`}>{d}/{n}</span>
                                    )}
                                    <i aria-hidden className={`w-1.5 h-1.5 rounded-full ${dot ? "bg-[#e91e3f]" : ""}`}></i>
                                    {dot && <span className="sr-only">받을 보상 있음</span>}
                                  </button>
                                );
                              })}
                              <span className="flex-1"></span>
                              <span className="lv-qm-row hidden sm:contents">{meta}</span>
                            </div>
                          </>
                        );
                      })()}

                      {/* 퀘스트 줄 — 📌 2026-11-02 B안: 상자 · 선 없이 간격으로(「기록」 판과 같은 결). 진행 고리 | 이름 · 설명 · 정확한 수(세 줄) | 보상 · 단추.
                             보상 · 단추는 PC 나란히(96 · 64 폭 고정 — 줄마다 같은 자리), 폰은 보상 아래 단추. 단추가 없으면 폰은 그 자리를 비우지 않는다.
                             정확한 수는 줄이지 않고 설명 아래 따로 한 줄(운영자 "줄이면 얼마나 얻었는지를 모르잖아" · "한줄에 다 있는 게 맘에 안듦").
                             고리 색 = 진행 검정 · 다 함 빨강 · 받음 회색(초록은 뺐다). 긴 제목 · 설명은 낱말 단위로 줄을 바꾼다. 바꾼 줄은 잠깐 옅은 노랑 */}
                      {/* 📌 2026-11-14 주기 탭을 바꾸면 목록만 다시 그리며 lv-fade(탭 줄은 그대로). 처음 그림은 그대로 */}
                      <div key={questPeriod} className={questFx ? "lv-fade" : undefined}>
                      {questRows.length > 0 && (
                        <div>
                          {questRows.map((q) => {
                            // 내림 — 아직 못 끝냈는데 「100%」로 보이지 않게(다 하면 고리 가운데가 체크)
                            const pct = Math.min(100, Math.floor((q.current / Math.max(1, q.target)) * 100));
                            // 📌 단위는 서버가 정한 값(lib/questKinds.js questUnit — 회 · 분 · 일 · 건 · 개 · XP). 옛 응답이면 세는 방식으로
                            const unit = q.metric === "xp" ? " XP" : q.metric === "point" ? " 빙옥" : q.unit || (q.metric === "minute" ? "분" : "회");
                            const done = q.done;
                            const dim = q.claimed;
                            // POINT 보상은 나중에 서버에 실린 값이라 없을 수도 있다 — 없으면 0 으로 본다
                            const rXp = Number(q.rewardXp) || 0;
                            const rPoint = Number(q.rewardPoint) || 0;
                            const pPlus = rXp > 0 || rPoint > 0 ? passPlus(q.period) : 0;
                            const busy = claiming === q.id || claiming === "all";
                            const rr = quests?.pool?.[q.period]?.reroll;
                            const rrCost = (Number(rr?.left) || 0) > 0 ? 0 : Math.max(0, Number(rr?.price) || 0);
                            // 📌 2026-11-14 방금 받은 줄 — 보상 숫자가 살짝 떠올랐다 제자리 · 색은 회색으로 천천히(transition)
                            const reward = (
                              <span className={`shrink-0 flex flex-col items-end ${questGot?.has(q.id) ? "q-got" : ""}`}>
                                {rXp > 0 && (
                                  <span className={`text-[15px] font-black tabular-nums leading-none whitespace-nowrap transition-colors duration-500 ${dim ? "text-[#a3a3a3]" : "text-[#e91e3f]"}`}>
                                    +{rXp.toLocaleString()}<span className="text-[10px] font-bold ml-1 text-[#a3a3a3]">XP</span>
                                  </span>
                                )}
                                {rPoint > 0 && (
                                  <span className={`${rXp > 0 ? "mt-1 text-[11px]" : "text-[15px] leading-none"} font-black tabular-nums whitespace-nowrap transition-colors duration-500 ${dim ? "text-[#a3a3a3]" : "text-[#2b8c80]"}`}>
                                    +{rPoint.toLocaleString()}<span className="text-[10px] font-bold ml-1 text-[#a3a3a3]">빙옥</span>
                                  </span>
                                )}
                                {pPlus > 0 && (
                                  <span className={`mt-1 text-[11px] font-black tabular-nums whitespace-nowrap transition-colors duration-500 ${dim ? "text-[#a3a3a3]" : "text-[#7b3fe4]"}`}>
                                    +{pPlus.toLocaleString()}<span className="text-[10px] font-bold ml-1 text-[#a3a3a3]">패스 XP</span>
                                  </span>
                                )}
                              </span>
                            );
                            return (
                              <div
                                key={q.id}
                                data-pet-floor="quest"
                                className={`-mx-3 px-3 py-3 md:py-[13px] rounded-xl flex items-center gap-3.5 md:gap-4 transition-colors duration-[1200ms] ${rerolled === q.id ? "bg-[#fff6dc]" : ""}`}
                              >
                                <QuestRing pct={pct} done={done} dim={dim} />
                                {/* 이름 · 설명 · 정확한 수 */}
                                <div className="min-w-0 flex-1">
                                  <p className={`text-[14.5px] font-black tracking-tight leading-snug break-keep [overflow-wrap:anywhere] ${dim ? "text-[#a3a3a3]" : "text-[#131313]"}`}>{q.name}</p>
                                  {q.desc && <p className="text-[11.5px] mt-0.5 leading-relaxed text-[#8a8a8a] break-keep [overflow-wrap:anywhere]">{q.desc}</p>}
                                  <p className={`mt-0.5 text-[12px] font-black tabular-nums whitespace-nowrap ${dim ? "text-[#a3a3a3]" : "text-[#131313]"}`}>
                                    {q.current.toLocaleString()}
                                    <span className={`font-extrabold ${dim ? "text-[#c4c4c4]" : "text-[#8a8a8a]"}`}> / {q.target.toLocaleString()}{unit}</span>
                                  </p>
                                </div>
                                {/* 보상 · 단추 — PC 나란히, 폰 위아래 */}
                                <div className="shrink-0 flex flex-col items-end gap-1.5 md:flex-row md:items-center md:gap-5">
                                  <span className="md:w-24 flex justify-end">{reward}</span>
                                  <div className="h-8 flex items-center justify-end md:justify-center md:w-16 empty:hidden md:empty:flex">
                                    {q.claimable ? (
                                      <button
                                        onClick={() => claimQuest(q)}
                                        disabled={busy}
                                        className="relative h-8 px-3.5 rounded-full bg-[#e91e3f] hover:bg-[#d01634] disabled:opacity-60 text-white text-[12px] font-black leading-8 whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40"
                                      >
                                        {/* 받는 중에도 단추 폭은 "받기" 그대로 — 모두 받기 중이면 받을 줄 전부 … */}
                                        <span className={busy ? "invisible" : undefined}>받기</span>
                                        {busy && <span className="absolute inset-0 flex items-center justify-center">…</span>}
                                      </button>
                                    ) : q.claimed ? (
                                      <span className="inline-flex items-center gap-1 text-[11.5px] font-black text-[#a3a3a3] whitespace-nowrap">
                                        <svg aria-hidden viewBox="0 0 24 24" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="3.2"><path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                                        완료
                                      </span>
                                    ) : done ? (
                                      /* 자동 지급 퀘스트는 달성 직후 봇이 준다 — 잠깐 뜨는 상태 */
                                      <span className="text-[11.5px] font-black text-[#131313] whitespace-nowrap">{q.auto ? "지급 중" : "달성"}</span>
                                    ) : q.auto ? (
                                      <span className="text-[11px] font-bold text-[#a3a3a3] whitespace-nowrap">자동 지급</span>
                                    ) : q.rerollable && !guest ? (
                                      /* 📌 바꾸기 — 아이콘만(값은 탭 줄 오른쪽). 유료도 누르면 바로(서버가 화면에 보인 값 · 잔액 확인) */
                                      <button
                                        type="button"
                                        onClick={() => rerollQuest(q, rrCost)}
                                        disabled={!!claiming}
                                        aria-label={`${q.name} 다른 퀘스트로 바꾸기 (${rrCost > 0 ? `빙옥 ${rrCost}` : "무료"})`}
                                        title={rrCost > 0 ? `다른 퀘스트로 바꾸기 · 빙옥 ${rrCost}` : "다른 퀘스트로 바꾸기 · 무료"}
                                        className={`relative w-8 h-8 rounded-full border border-[#c8c8c8] text-[#5a5a5a] enabled:hover:border-[#131313] enabled:hover:text-[#131313] ${claiming === `rr:${q.id}` ? "" : "disabled:opacity-50"} inline-flex items-center justify-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/40`}
                                      >
                                        {/* 바꾸는 동안 아이콘이 화살표 방향(반시계)으로 빙글빙글 */}
                                        <svg aria-hidden viewBox="0 0 24 24" className={`w-3.5 h-3.5 ${claiming === `rr:${q.id}` ? "animate-spin [animation-direction:reverse] [animation-duration:0.6s]" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" /><path d="M4 3v5h5" /><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16" /><path d="M20 21v-5h-5" /></svg>
                                      </button>
                                    ) : null}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* 관리자가 아직 퀘스트를 등록하지 않은 상태 */}
                      {quests && questRows.length === 0 && (
                        <EmptySlot>등록된 퀘스트가 없습니다</EmptySlot>
                      )}
                      </div>
                      {/* 📌 2026-11-14 못 읽음 — 실패 칸 + 「다시」, 다시 읽는 동안은 같은 높이 빈 칸(실패 칸과 자리가 같다) */}
                      {!guest && !quests && (questErr ? <LoadFail onRetry={retryQuests} /> : <div aria-hidden className="h-[72px] rounded-lg bg-black/[0.04] animate-pulse"></div>)}
                      {/* 로그인 전 — 내 퀘스트는 잠김 칸 하나(로그인은 프로필 카드의 단추 하나만) */}
                      {guest && <LockedSlot />}

                      {/* 📌 2026-10-11 일일 탭에만 붙던 「누적 출석 · 마지막」 줄(출석이 퀘스트이던 때 남은 것 — 10/1 퀘스트에서 출석 뺌)과
                             받은 퀘스트가 있는 탭에만 붙던 「수령한 보상은 잠시 뒤 XP에 반영됩니다」를 뺐다 — 운영자 "일일 주간 월간 UI가 다 다른데".
                             세 탭이 같은 틀(제목 · 탭 · 진행 막대 · 안내 한 줄 · 카드)이다. 누적 출석은 프로필 카드에, 받은 결과는 토스트로 */}
                    </section>

                    {/* 아래 왼쪽 — 서버 랭킹 */}
                    {/* 랭킹 묶음 — 지금(첫 화면) 아래 왼쪽. 폰은 섹션 줄 「랭킹」. 현황이 아닐 때는 빈 틀도 숨긴다 */}
                    <div className={`contents ${!deskWide && deskOverview ? "lg:block" : "lg:hidden"} min-w-0`}>
                    {/* 서버 랭킹 */}
                    <section className={secCls("rank")}>
                      <div className="flex items-end justify-between mb-4">
                        <div>
                          {/* 📌 기준 글자 탭 넷 + 전체 보기가 들어가 칸이 좁은 폭에서는 TOP 10 꼬리를 접는다 — 제목이 두 줄로 꺾이지 않게.
                                 폰 390 미만(2026-11-14 계산: 375 폭 본문 335px 에 제목 약 130 + 오른쪽 약 211 — 넘쳐 「TOP 10」이 꺾였다) · PC 두 칸 lg~xl 약 293px */}
                          <h3 className="text-xl md:text-2xl font-black text-[#131313] tracking-tight">서버 랭킹 <span className="text-xs font-bold text-[#a3a3a3] ml-1.5 max-[390px]:hidden lg:max-xl:hidden">TOP 10</span></h3>
                        </div>
                        <span className="flex items-center gap-3 shrink-0 pb-1">
                          <span role="tablist" aria-label="TOP 10 기준" className="flex items-center gap-3">
                            {LB_MODES.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                role="tab"
                                aria-selected={lbTab === m.id}
                                onClick={() => {
                                  if (lbTab === m.id) return;
                                  setLbTab(m.id);
                                  setLbFx(true);
                                  playTone(620, 0.04, "sine", 0.025);
                                }}
                                className={`relative whitespace-nowrap text-[11px] font-black transition-colors rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/25 ${lbTab === m.id ? "text-[#131313]" : "text-[#a3a3a3] hover:text-[#5a5a5a]"}`}
                              >
                                {m.label}
                                {/* 밑줄은 따로 그린 곧은 선 — 글자 칸 border-b 로 그리면 모서리 둥글기를 따라 양 끝이 말려 올라간다(12/31 운영자 "왜 저렇게 생긴 거야") */}
                                {lbTab === m.id && <span aria-hidden className="absolute inset-x-0 -bottom-[3px] h-[2px] bg-[#e91e3f]" />}
                              </button>
                            ))}
                          </span>
                          {/* 전체 순위는 랭킹 탭에서 — 여기는 TOP 10 만 */}
                          <button
                            onClick={() => { setRankMode(lbTab); setRankPage(0); setActiveMainTab("rank"); }}
                            className="lg:max-xl:hidden whitespace-nowrap text-[11px] font-bold text-[#8a8a8a] hover:text-[#e91e3f] transition-colors rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/25"
                          >
                            전체 보기 →
                          </button>
                        </span>
                      </div>
                      {/* 📌 2026-11-14 기준을 바꾸거나 뼈대 → 목록으로 바뀔 때 목록만 lv-fade(열쇠가 바뀌면 다시 그림). 30초 갱신은 그대로 */}
                      <div key={`${lbTab}:${lb[lbTab] ? 1 : 0}`} className={lbFx || lb[lbTab] ? "lv-fade" : undefined}>
                      {!lb[lbTab] ? (
                        // 로딩 뼈대 — 로그인하면 「내 순위」 판 + TOP 10, 로그인 전이면 TOP 10 만(굵은 윗선). 못 읽었으면 실패 칸 + 「다시」(그 기준만)
                        lbErr[lbTab] ? <LoadFail onRetry={() => retryLb(lbTab)} /> : guest ? <TopListSkeleton rows={10} strongTop /> : <><PanelSkeleton /><TopListSkeleton rows={10} /></>
                      ) : !lb[lbTab].data?.length ? (
                        <EmptySlot>아직 집계된 기록이 없습니다</EmptySlot>
                      ) : (
                        // 📌 TOP 10 밖이면 목록 아래 내 줄 — 누적 · 이번 달은 랭킹 API 의 me. 현재는 순위 숫자만 내 정보(/api/xp/me)의 것으로 —
                        //    같은 화면 프로필 카드 "랭크 #N" · 봇 /레벨 · /랭크 와 같은 순위. 배지 · 이름은 랭킹 API 의 me
                        //    2026-10-04 동점 규칙 하나 — XP 내림차순, 동점은 userId 오름차순(글자 비교 — 가입 순서 아님. 목록 · 내 정보 · 봇이 모두 같다)
                        guest ? (
                          // 로그인 전 — 공개 TOP 10 만(내 순위 판 없음 — 맨 윗줄을 굵은 선으로)
                          <RankRows rows={lb[lbTab].data} strongTop fmt={lbFmtOf(lbTab)} />
                        ) : (() => {
                          // 📌 2026-10-24 「내 순위」 판(운영자 고른 시안 — "아까 넣었던 바 디자인 넣어") — 목록 아래 ··· 내 줄 대신 목록 위에 한 판.
                          //    #순위 / 전체 · 막대 = 전체 중 내 자리(위에서부터 — 상위 N% 와 같은 뜻, 최소 2%) · LV · XP · 상위 N%(프로필 카드 「상위 N%」와 같은 계산).
                          //    「1위까지」 · YOU 는 운영자 "빼고" · "어차피 내 순위로 되어 있으면서"(10/24) — 1위 대비 XP 막대는 글이 빠지니 뜻이 안 보여 자리 막대로 높이 92 — 옆 획득 피드 「오늘」 판과 같아 두 칸 줄이 나란히 간다
                          //    (판을 빼고 「오늘」 판을 아래로 내린 판은 운영자 "내리니까 별론데 · 내 카드도 없어지고" — 되돌림)
                          const mine = lbTab === "all" ? (lb.all.me ? { ...lb.all.me, rank: me.rank ?? lb.all.me.rank } : me) : lb[lbTab].me;
                          const rows = lb[lbTab].data;
                          const myXp = Math.max(0, Number(mine?.xp) || 0);
                          const total = lbTab === "all" ? (me?.total ?? lb.all.members ?? lb.all.total) : (lb[lbTab].members ?? lb[lbTab].total); // 서버 사람 수 포함(2026-10-25)
                          const rk = Math.max(0, Number(mine?.rank) || 0);
                          const pct = total > 0 && rk > 0 ? Math.max(2, Math.min(100, ((total - rk + 1) / total) * 100)) : 0;
                          const topPct = total > 0 && rk > 0 ? Math.max(1, Math.ceil((rk / total) * 100)) : null;
                          return (
                            <>
                              {mine?.rank > 0 && (
                                <div className="border-t border-[#131313] pt-3.5 pb-3 h-[92px]">
                                  <div className="flex items-baseline justify-between gap-3">
                                    <span className="text-[11px] font-bold text-[#5a5a5a]">내 순위</span>
                                    <span className="text-[20px] font-black text-[#131313] tracking-tight tabular-nums leading-none">
                                      #{Number(lbRankRoll[lbTab] ?? mine.rank).toLocaleString()}
                                      {total > 0 && <span className="text-[11px] font-bold text-[#a3a3a3] ml-1">/ {Number(total).toLocaleString()}</span>}
                                    </span>
                                  </div>
                                  <div aria-hidden className="h-2 mt-2.5 rounded-full bg-black/[0.06] overflow-hidden">
                                    <div className="h-full rounded-full bg-[#e91e3f]" style={{ width: `${pct}%`, transition: "width 0.8s cubic-bezier(0.16,1,0.3,1)" }}></div>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-[9px]">
                                    <span className="text-[10.5px] font-extrabold text-[#5a5a5a] whitespace-nowrap">LV <b className="font-black text-[#131313] tabular-nums">{Number(mine.level ?? me?.level ?? 0).toLocaleString()}</b></span>
                                    <span className="text-[10.5px] font-extrabold text-[#5a5a5a] whitespace-nowrap">{lbTab === "voice" ? <b className="font-black text-[#131313] tabular-nums">{rankValueOf(lbTab, mine)}</b> : <><b className="font-black text-[#131313] tabular-nums">{myXp.toLocaleString()}</b> XP</>}</span>
                                    {topPct != null && <span className="text-[10.5px] font-extrabold text-[#5a5a5a] whitespace-nowrap">상위 <b className="font-black text-[#e91e3f] tabular-nums">{topPct}%</b></span>}
                                  </div>
                                </div>
                              )}
                              <RankRows rows={rows} myId={session.user.id} meRow={false} strongTop={!(mine?.rank > 0)} fmt={lbFmtOf(lbTab)} />
                            </>
                          );
                        })()
                      )}
                      </div>
                    </section>
                    </div>

                    {/* 아래 오른쪽 — 획득 피드 (진행 중 이벤트는 2026-10-03 대시보드 맨 아래 전체 폭 판으로 옮겼다 — EventBoard) */}
                    {/* 피드 묶음 — 현황이 아닐 때는 빈 틀도 숨긴다 (남겨 두면 빈 줄 하나만큼 간격이 벌어진다) */}
                    <div className={`contents ${!deskWide && deskOverview ? "lg:block" : "lg:hidden"} lg:space-y-14 min-w-0`}>
                    {/* 획득 피드 — 최근 15건(/api/xp/my-logs FEED_LIMIT). 📌 2026-10-24 운영자 "획득 피드 단추 없애" — 「전체 N건 보기」 · 「접기」 단추를 뺐다.
                           PC 는 10줄 틀 안에서 휠로 나머지를 넘기고, 폰은 피드만 따로 보는 칸이라 15건을 다 늘어놓는다 */}
                    <section className={secCls("quest")}>
                      <div className="flex items-end justify-between mb-4">
                        <div>
                          <h3 className="text-xl md:text-2xl font-black text-[#131313] tracking-tight">획득 피드</h3>
                        </div>
                        {!guest && <span className="flex items-center gap-1.5"><LiveDot /><span className="text-[10px] font-bold text-[#a3a3a3] tabular-nums">{myLogs?.logs?.length || 0}건</span></span>}
                      </div>
                      {guest ? (
                        <LockedSlot />
                      ) : myLogs?.logs?.length ? (
                        <>
                          {/* 📌 2026-10-24 오늘 — 합계 + 종류별 막대 · 범례(XP 가 어디서 늘었는지 한눈에). 0 인 종류는 막대 · 범례에서 뺀다.
                                 옛 응답(today 에 effect · payout 없음)이면 합계에서 채팅 · 음성 · 출석을 뺀 나머지를 아이템으로 본다.
                                 📌 2026-11-02 맨 위 「오늘」 줄로 옮겼다가 운영자 "예전처럼 되돌리기"로 다시 여기 */}
                          {(() => {
                            const td = myLogs.today || {};
                            const val = (k) => Math.max(0, Number(td[k]) || 0);
                            const legacy = td.effect == null && td.payout == null;
                            const rest = legacy ? Math.max(0, (Number(td.total) || 0) - val("chat") - val("voice") - val("attend")) : 0;
                            const parts = FEED_KINDS.map((x) => ({ ...x, v: legacy && x.k === "effect" ? rest : val(x.k) })).filter((x) => x.v > 0);
                            const total = Math.max(0, Number(td.total) || 0);
                            return (
                              <div data-pet-floor="feed" data-pet-edge="top" className="border-t border-[#131313] pt-3.5 pb-3 h-[92px]">
                                <div className="flex items-baseline justify-between gap-3">
                                  <span className="text-[11px] font-bold text-[#5a5a5a]">오늘</span>
                                  <span className="text-[20px] font-black text-[#131313] tracking-tight tabular-nums leading-none">+{(todayRoll ?? total).toLocaleString()}<span className="text-[11px] font-bold text-[#a3a3a3] ml-1">XP</span></span>
                                </div>
                                <div aria-hidden className={`flex h-2 gap-0.5 mt-2.5 rounded-full overflow-hidden ${parts.length ? "" : "bg-black/[0.06]"}`}>
                                  {parts.map((x) => <span key={x.k} className="block h-full" style={{ flex: x.v, background: x.c }}></span>)}
                                </div>
                                {parts.length > 0 && (
                                  <div className="flex flex-nowrap overflow-hidden gap-x-2.5 mt-[9px]">
                                    {parts.map((x) => (
                                      <span key={x.k} className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-[#5a5a5a] whitespace-nowrap">
                                        <span aria-hidden className="w-[7px] h-[7px] rounded-[2px]" style={{ background: x.c }}></span>
                                        {x.l} <b className="font-black text-[#131313] tabular-nums">{feedAmt(x.v)}</b>
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                          {/* 📌 [overflow-anchor:none] — 늘어나는 줄이 스크롤 기준점으로 잡혀 위 화면(퀘스트 · 랭킹)이 밀려 보이지 않게.
                                 2026-10-24 줄 앞 색 점(뜻이 안 보였다) → 종류 아이콘(옅은 판) · 숫자 뒤 XP · 10줄(옆 서버 랭킹 10줄과 나란히 — 두 칸 다 92 판 + 46 줄).
                                 📌 PC 틀 높이는 10줄(1 + 46 × 10 = 461px) 그대로 — 나머지는 틀 안에서 휠로 넘긴다(운영자 "획득피드 펼치면 늘어나는 거 개선") */}
                          <div data-pet-clip className="border-t border-[#ededed] [overflow-anchor:none] lg:max-h-[461px] lg:overflow-y-auto lg:overscroll-contain no-bar">
                            {/* 📌 한 건씩 그대로 나열(2026-11-02 오늘만 · 같은 적립 묶기를 넣었다가 운영자 "기능이 다르다" — 피드는 실시간 한 건씩, 모아 보기는 「기록」 내역) */}
                            {myLogs.logs.map((l, i) => {
                              const fk = feedKeys[i];
                              const kd = feedKindOf(l.reason);
                              const fPlus = feedPlus(l);
                              return (
                                <div key={fk} data-pet-floor="feed" className={`flex items-center h-[46px] gap-3 border-b border-[#ededed] ${feedSeen.fresh?.has(fk) ? "lv-in" : ""}`}>
                                  <span aria-hidden className="w-7 h-7 rounded-lg shrink-0 flex items-center justify-center" style={{ background: kd.bg, color: kd.c }}>
                                    <svg viewBox="0 0 24 24" className="w-[15px] h-[15px]" fill="none" stroke="currentColor" strokeWidth="2"><path d={ICON_PATHS[kd.icon]} strokeLinecap="round" strokeLinejoin="round" /></svg>
                                  </span>
                                  {/* 보상 XP(퀘스트 · 운영진 지급)는 +1,000,000 처럼 길 수 있다 — 기본 폭은 그대로, 넘칠 때만 그 줄이 넓어진다(옆 글자와 겹치지 않게) */}
                                  <span className="shrink-0 min-w-[68px] whitespace-nowrap text-[13.5px] font-black text-[#131313] tabular-nums">+{(l.amount || 0).toLocaleString()}<span className="text-[10px] font-bold text-[#a3a3a3] ml-0.5">{l.currency === "point" ? "빙옥" : "XP"}</span></span>
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[12px] font-bold text-[#5a5a5a]">{feedLabel(l)}</span>
                                    {fPlus > 0 && <span className="block mt-0.5 text-[10.5px] leading-[1.2] font-black tabular-nums text-[#7b3fe4]">+{fPlus.toLocaleString()}<span className="text-[10px] font-bold ml-[3px] text-[#a3a3a3]">패스 XP</span></span>}
                                  </span>
                                  <span className="shrink-0 text-[10px] font-bold text-[#a3a3a3] tabular-nums">{fmtRel(l.createdAt)}</span>
                                </div>
                              );
                            })}
                          </div>
                        </>
                      ) : (
                        <EmptySlot>기록 없음 — 첫 활동을 시작하세요</EmptySlot>
                      )}
                    </section>

                    </div>

                    {/* XP 테이블 — 예전엔 탭, 이제 대시보드 카테고리. 왼쪽 카드와 나란히 오른쪽 8칸 */}
                    <section className={`${!deskWide && mSecOn === "table" ? "block" : "hidden"} lg:col-span-2 min-w-0 ${deskFx} ${inFx}`}>
                      {/* 활동 속도 — 최근 7일 활동 XP ÷ XP 를 받은 분(/api/xp/my-logs pace) · 목표 계산기 「활동하면 약 N분」 */}
                      <XpTableView
                        myLevel={me?.level || 0}
                        myXp={me?.xp ?? null}
                        perMin={myLogs?.pace?.minutes > 0 ? myLogs.pace.xp / myLogs.pace.minutes : 0}
                        onTone={() => playTone(620, 0.04, "sine", 0.025)}
                        middle={({ lv, left, mine }) =>
                          // 📌 2026-11-02 「목표」 — 남은 XP 를 내 1회 획득량으로 나눈 채팅 · 음성 · 출석(./RecordView GoalReach). 예전 검은 「획득 효과」 판(옛 효과 창)은 뺐다 —
                          //    XP 에 붙는 효과는 줄마다 세부 구성에, XP 와 상관없는 상시 효과는 인벤토리 설명에
                          me && mine && left > 0 ? <GoalReach lv={lv} left={left} gain={gain} voiceMin={P_voiceMin} /> : null
                        }
                      />
                    </section>

                    {/* 📌 2026-11-02 「기록」(지난) — XP 테이블처럼 그 자리를 갈아 끼운다(출석 · 시즌 · 내역 — ./RecordView). 켰을 때만 그린다 */}
                    <section className={`${!deskWide && mSecOn === "record" ? "block" : "hidden"} lg:col-span-2 min-w-0 ${deskFx} ${inFx}`}>
                      {!deskWide && mSecOn === "record" && me && (
                        <RecordView
                          me={me}
                          user={session?.user}
                          todayTotal={todayTotal}
                          rec={rec}
                          recErr={recErr}
                          month={myLogs?.month}
                          gain={gain}
                          kinds={FEED_KINDS}
                          attendVoiceMin={P.attendVoiceMin}
                          seasonName={SEASON.name}
                          seasonTotal={lb.total?.me?.xp ?? null}
                          dLabel={dLabel}
                          onTone={() => playTone(620, 0.04, "sine", 0.025)}
                        />
                      )}
                    </section>
                </div>

                {/* ── 진행 중 이벤트 — 격자 마지막 줄 전체 폭 판(EventBoard). PC 는 카테고리와 상관없이 늘 맨 아래,
                       폰은 퀘스트 섹션 맨 아래(2026-11-02 아이콘 줄의 "이벤트" 칸 자리를 「기록」에 내줬다).
                       📌 격자 안에 둔다 — 밖에 두면 폰에서 아이콘 줄(sticky)이 붙어 있을 자리가 없어 같이 올라가 버린다. 간격은 격자 gap-y */}
                <EventBoard events={events} className={`${deskWide ? "hidden" : `${mSecOn === "quest" ? "block" : "hidden"} ${deskOverview ? "lg:block" : "lg:hidden"} ${deskFx} ${inFx}`} lg:col-span-12 min-w-0`} />
                {/* 📌 돌아다니는 펫(2026-12-28) — 격자 위에 겹친 자리 없는 겹(absolute). 창이 열리거나 넓은 판 · 항해면 집에서 쉰다 */}
                {petOn && !guest && <PetRoam pet={me.pet} root={deskGridRef} home={petHomeRef} rest={hubOn || deskWide || deskOut || !!evTab || voyage !== "off"} />}
                {/* 넓은 판 — 제목 줄 바로 아래 전체 폭(PC 는 격자 첫 줄 40 + 줄 사이 56 + 16 — 밑선과 48 띄움) */}
                {deskView === "intro" && <div className={`col-span-full lg:col-span-12 lg:mt-4 min-w-0 ${deskPanelFx || inFx}`}>{introPanel()}</div>}
                {deskView === "season" && <div className={`col-span-full lg:col-span-12 lg:mt-4 min-w-0 ${deskPanelFx || inFx}`}>{seasonPanel()}</div>}
                {deskView === "rank" && <div className={`col-span-full lg:col-span-12 lg:mt-4 min-w-0 ${deskPanelFx || inFx}`}>{rankPanel()}</div>}
              </div>
            )}

            {/* ── 로그인했지만 조회 실패 ── */}
            {authReady && session?.user && meLoaded && !me && (
              <div className="py-16 text-center">
                <p className="text-sm text-[#5a5a5a] mb-5">데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>
                <button onClick={() => loadMe()} className="px-6 py-2.5 bg-[#e91e3f] hover:bg-[#d01634] text-white text-xs font-bold rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/25">다시 시도</button>
                {/* 내 정보를 못 읽어도 랭킹 · 안내(공개 값)는 볼 수 있게 — 제목 줄 · 섹션 줄은 격자와 함께 빠지므로 여기서 연다 */}
                <div className="mt-5 flex items-center justify-center gap-5">
                  {[{ k: "my", l: "오늘" }, { k: "season", l: "시즌" }, { k: "rank", l: "랭킹" }, { k: "intro", l: "안내" }].map((t) => (
                    <button key={t.k} type="button" aria-pressed={activeMainTab === t.k} onClick={() => setActiveMainTab(t.k)} className={`text-[14px] font-black transition-colors outline-none focus-visible:underline ${activeMainTab === t.k ? "text-[#131313]" : "text-[#b5b5b5] hover:text-[#5a5a5a]"}`}>{t.l}</button>
                  ))}
                </div>
              </div>
            )}
            {authReady && session?.user && meLoaded && !me && deskView !== "my" && (
              <div className={`mt-2 ${deskPanelFx || inFx}`}>{deskView === "rank" ? rankPanel() : deskView === "season" ? seasonPanel() : introPanel()}</div>
            )}
          </div>
        )}

        {/* ══ TAB : POLICY ═════════════════ */}
      </div>

      {/* 토스트 — XP 획득/레벨업/동기화 피드백. 📌 2026-10-25 운영자 "위치 좀 옮겨 · 오른 구석이라 보이지도 않아" → 오른쪽 아래 구석에서 위 가운데(헤더 바로 아래)로.
             새 알림이 아래로 쌓이고 위에서 내려오며 나타난다. 업적 달성 알림은 토스트 바로 아래 가운데 */}
      <div className="fixed left-1/2 -translate-x-1/2 top-[68px] md:top-[64px] z-[200] w-max max-w-[calc(100vw-32px)] flex flex-col items-center pointer-events-none">
        {/* 📌 업적 달성 알림 — 토스트 줄 바로 위(absolute 라 토스트 폭을 넓히지 않는다). 누르면 업적 창. 업적 창이 열려 있으면 숨긴다(창 위에 겹쳐 목록을 가렸다) */}
        {ACHIEVEMENTS_ON && ach.notice && !achOpen && (
          <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2">
            <AchToast notice={ach.notice} onOpen={openAch} />
          </div>
        )}
        <div role="status" aria-live="polite" className="flex flex-col items-center">
          <ToastItems />
        </div>
      </div>
    </main>
  );
}
