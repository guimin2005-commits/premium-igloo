"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import SkinFrame from "../components/SkinFrame";
import { isOutSkin, skinNameRoom } from "@/lib/cardSkins/outKeys";
import { relicOut, relicIconOf } from "@/lib/relic/meta";
import { cardIconsOf, cardIconArtOf } from "@/lib/cardIcons";
import { SceneBack, barStyleOfKey, GhostTrailBar, CloverVineBar, EcBar } from "../components/SceneBack";
import { sceneMetaOf } from "@/lib/cardScenes";
import TierEmblem from "../components/TierEmblem";
import AvatarFrame, { frameRoom } from "../components/AvatarFrame";
import ItemIcon from "../components/ItemIcon";
import CardBadges from "../components/CardBadges";
import { RingGauge } from "../components/Hud";
import { VOICE_TIERS, getTierIndex, tierPaint } from "@/lib/voiceTiers";
import { getCumulativeXpByLevel } from "@/lib/leveling";
import { itemTypeColor } from "@/lib/items";
import { COSMETIC_SAMPLE } from "@/lib/cosmeticSample";
import { MAX_BADGES } from "@/lib/itemEffects";
import { nickOf } from "@/lib/nick";
import { ICON_PATHS } from "../components/Icons";
import { ACHIEVEMENTS_ON } from "@/lib/achievements";

// 유물 그림은 커서 유물 카드를 그릴 때만 실어 온다(레벨 페이지와 같은 방식)
const RelicLayers = dynamic(() => import("../components/RelicLayers"), { ssr: false });
const RelicIcon = dynamic(() => import("../components/RelicIcon"), { ssr: false, loading: () => <span aria-hidden className="block w-6 h-6"></span> });
export type RelicPick = { key: string; core: string; frame: number; border: number; bg: number; bar: number; icon: number };

// 📌 꾸미기 상품의 '적용 모습' 부품 — 상품 상세 '적용 미리보기'(AppliedPreview, 효과 아래)가 쓴다.
//    레벨 페이지 프로필 카드 · 프로필 헤더 · 랭킹 줄과 같은 모양을 가볍게 다시 그린 것(그 화면들을 통째로 옮기지 않는다 — 고칠 때 모양만 맞춘다).
//    크기는 고정 폭(PC 모양) 한 벌 — 칸에 맞추는 건 FitBox 가 transform 으로 줄인다(글자 줄바꿈이 칸마다 달라지지 않게).

export type Badge = { itemId: string; name: string; icon: string; imageUrl: string; color: string; type: string };
// 미리보기의 사람 — 로그인했으면 나(/api/xp/me), 아니면 예시(lib/cosmeticSample.js — 디스코드 카드와 같은 값)
export type Who = {
  name: string; image: string; level: number; rank: number; total: number; xp: number;
  cur: number; req: number; need: number; attendCount: number; voiceSeconds: number; badges: Badge[];
  // 최고 레벨 · 연속 출석 — 카드 아래 세 칸(2026-12-20 지금 카드 모양으로). 모르면 레벨 · 0
  maxLevel?: number; attendStreak?: number;
  // 오늘 획득 XP — 로그인했으면 내 기록(/api/xp/my-logs today.total — 부르는 쪽이 넘긴다), 아니면 예시 값. 모르면 null(「—」)
  today: number | null;
};

// /api/xp/me 의 data 중 미리보기가 쓰는 칸
type MeData = {
  displayName?: string;
  level?: number; rank?: number; total?: number; xp?: number; attendCount?: number; voiceSeconds?: number; maxLevel?: number; attendStreak?: number;
  levelProgress?: { current?: number; required?: number; needToNext?: number }; badges?: Badge[];
};
export type ShopItemLike = { _id?: unknown; itemId?: string; name?: string; icon?: string; itemImageUrl?: string; color?: string; type?: string };

// 오늘 획득 XP — 로그인했으면 내 기록(/api/xp/my-logs 의 today.total) 한 번 읽는다. 로그인 안 했거나 아직 못 읽었으면 null(예시 사람은 whoOf 가 예시 값)
export function useTodayXp(on: boolean): number | null {
  const [v, setV] = useState<number | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    fetch("/api/xp/my-logs", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (live && d?.success) setV(Math.max(0, Number(d?.data?.today?.total) || 0)); })
      .catch(() => {});
    return () => { live = false; };
  }, [on]);
  return on ? v : null;
}

export function whoOf(user: { name?: string | null; image?: string | null } | null | undefined, meRaw: unknown, today: number | null = null): Who {
  const me = meRaw && typeof meRaw === "object" ? (meRaw as MeData) : null;
  if (user && me) {
    const lp = me.levelProgress || {};
    return {
      // 📌 2026-11-01 이름은 서버 별명 — /api/xp/me displayName → 세션 별명(nickOf). 계정 이름(.hu_na 같은)은 안 보인다
      name: String(me.displayName || nickOf(user)), image: String(user.image || ""),
      // 레벨은 0 부터(새 유저) — 레벨 페이지 카드처럼 받은 값 그대로
      level: Math.max(0, Math.floor(Number(me.level) || 0)), rank: Number(me.rank) || 0, total: Number(me.total) || 0, xp: Number(me.xp) || 0,
      cur: Number(lp.current) || 0, req: Math.max(1, Number(lp.required) || 1), need: Number(lp.needToNext) || 0,
      attendCount: Number(me.attendCount) || 0, voiceSeconds: Number(me.voiceSeconds) || 0,
      maxLevel: Number(me.maxLevel) || 0, attendStreak: Number(me.attendStreak) || 0,
      badges: Array.isArray(me.badges) ? me.badges : [],
      today,
    };
  }
  const s = COSMETIC_SAMPLE;
  const base = getCumulativeXpByLevel(s.level);
  const req = getCumulativeXpByLevel(s.level + 1) - base;
  const cur = Math.floor(req * s.progress);
  return {
    // 📌 사진은 사람 모양 기본 프로필(public/avatar-default.png) — 2026-10-31 운영자 "미리보기 펭귄 좀 없애 · 사람 모양 프로필"(예전엔 로고 펭귄)
    name: s.name, image: "/avatar-default.png", level: s.level, rank: s.rank, total: s.total, xp: base + cur,
    cur, req, need: req - cur, attendCount: s.attendCount, voiceSeconds: s.voiceSeconds, badges: [], today: s.today,
    maxLevel: s.level, attendStreak: s.attendStreak,
  };
}

// 상품의 배지 그림 — 상품에 복사된 등록 아이템 스냅샷(icon · itemImageUrl · color · type). 상품 고유 이미지(imageUrl)는 배지가 아니다
export const badgeOfItem = (it: ShopItemLike): Badge => ({
  itemId: String(it?.itemId || it?._id || ""), name: String(it?.name || ""), icon: String(it?.icon || ""),
  imageUrl: String(it?.itemImageUrl || ""), color: String(it?.color || ""), type: String(it?.type || "cosmetic"),
});

// 📌 디스코드 /레벨 미리보기 주소에 붙이는 배지(2026-12-25 등급 아래 배지 줄) — 도트 그림("art:키") 배지만 앞에서 셋. 없으면 "" (예전 주소 그대로)
export const badgeQuery = (badges: Badge[] | null | undefined) => {
  const keys = (badges || []).map((b) => (/^art:[a-z0-9_-]{1,40}$/i.test(b?.icon || "") ? b.icon.slice(4) : "")).filter(Boolean).slice(0, MAX_BADGES);
  return keys.length ? `&badge=${keys.join(",")}` : "";
};

// 📌 칸에 맞춰 줄이기 — 안의 부품은 제 크기(고정 폭)로 그리고, 칸 폭 · 높이의 pad 배 안에 들어가게 transform 으로만 줄인다(가운데).
//    재기 전 한 번은 숨긴다. 칸 크기는 바깥이 정하므로 아무것도 밀지 않는다. 부모는 relative overflow-hidden
export function FitBox({ children, pad = 0.86, max = 1.25 }: { children: React.ReactNode; pad?: number; max?: number }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const fit = () => {
      const W = o.clientWidth, H = o.clientHeight, w = i.offsetWidth, h = i.offsetHeight;
      if (W && H && w && h) setScale(Math.min(max, (W * pad) / w, (H * pad) / h));
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fit);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, [pad, max]);
  return (
    <div ref={outer} aria-hidden className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none select-none">
      <div ref={inner} className="shrink-0" style={{ transform: `scale(${scale || 1})`, visibility: scale ? "visible" : "hidden" }}>
        {children}
      </div>
    </div>
  );
}

// 등급 색 → 반투명(카드의 등급 빛) / 흰색 쪽으로 밝히기(등급 이름 그라데이션) — 레벨 페이지와 같은 계산
const hexA = (hex: string, a: number) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
  return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : `rgba(255,255,255,${a})`;
};
const hexLift = (hex: string, t: number) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
  if (!m) return hex;
  const f = (h: string) => Math.round(parseInt(h, 16) + (255 - parseInt(h, 16)) * t).toString(16).padStart(2, "0");
  return `#${f(m[1])}${f(m[2])}${f(m[3])}`;
};
// 📌 누적 음성 시간 — 레벨 페이지 대시보드 · 서버 랭킹(app/level/page.js fmtVoiceTimeMin)과 같은 표기("3시간 27분", 1시간 전에는 "27분", 1분 전에는 "42초")
//    2026-10-04 "두 곳 모두 '3시간 27분'으로 통일" — 같은 프로필 카드를 그리는 미리보기도 같이
const fmtVoiceTime = (sec: number) => {
  const min = Math.floor((sec || 0) / 60);
  if (min < 1) return `${Math.max(0, Math.floor(sec || 0))}초`;
  if (min < 60) return `${min}분`;
  // 딱 떨어지는 시간이면 분을 붙이지 않는다 — "68시간 0분" 말고 "68시간"(2026-10-05)
  const h = Math.floor(min / 60).toLocaleString(), m = min % 60;
  return m ? `${h}시간 ${m}분` : `${h}시간`;
};
// 레벨 페이지 카드의 옅은 격자(lux-grid-bg-dark) — 그 화면의 style 태그에 있어 여기선 인라인으로
const GRID_DARK: React.CSSProperties = {
  backgroundImage: "linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)",
  backgroundSize: "46px 46px",
  WebkitMaskImage: "radial-gradient(ellipse 90% 70% at 30% 0%, black 30%, transparent 100%)",
  maskImage: "radial-gradient(ellipse 90% 70% at 30% 0%, black 30%, transparent 100%)",
};

// 이름 글자 크기 — 이름 칸(폭 room)에 다 들어가게 줄인다(26 → 12). 한글은 약 0.92칸, 나머지는 약 0.58칸
const nameFit = (name: string, room: number) => {
  const w = [...String(name || "")].reduce((a, ch) => a + (/[\u1100-\uffdc]/.test(ch) ? 0.92 : 0.58), 0);
  return Math.max(12, Math.min(26, Math.floor(room / Math.max(1, w))));
};
export function Avatar({ who, px, text }: { who: Who; px: number; text: string }) {
  return who.image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={who.image} alt="" draggable={false} className="rounded-full object-cover bg-white/10" style={{ width: px, height: px }} />
  ) : (
    <span className={`rounded-full bg-white/10 flex items-center justify-center font-black text-white/60 ${text}`} style={{ width: px, height: px }}>
      {(who.name || "?").slice(0, 1)}
    </span>
  );
}

// ── 카드 테두리 · 카드 배경 — 레벨 페이지 프로필 카드(PC 모양)와 같은 잉크 판에 SkinFrame 으로 입힌다(배경 위에 테두리) ──
//    프로필 테두리(frame)는 사진(68px) 가운데에 겹친다 — 이름 칸은 relative 라 테두리 위에 그려진다
//    📌 카드 배경(scene) — 레벨 페이지 카드와 같은 겹: 맨 아래 장면(SceneBack) + 그 위 등급 빛(옅게) · 바둑판 무늬는 뺀다 · 📌 레벨 막대(2026-10-31 따로 끼운다) — bar 를 주면 그 막대("" 기본), 없으면 배경의 짝 막대(배경 상품 미리보기는 분리 전 모습 그대로)
//    📌 유물(relic) — 배경 · 테두리 · 레벨바 · 프로필 테두리 · 아이콘을 통째로(다른 꾸미기 겹은 뺀다). 시즌 패스 창의 기울인 판에서 쓴다(flat)
//    📌 cardIcon(2026-12-25) — 카드 단추 아이콘 효과 값("ec3" 한 벌 · "ec3:bag" 낱개). 그 단추만 도트 그림으로 바뀐다(유물이면 유물이 그린다)
//    📌 badges(2026-12-25) — 이름 아래 프로필 배지 줄(레벨 페이지 카드와 같은 자리). 안 주면 그 사람이 단 배지. badgeRoom = 비어도 자리만 지킨다(시즌 탭 세트 무대에서 배지를 벗겼을 때 이름이 안 움직이게)
//    📌 cardIcons(2026-12-25) — 그 사람이 단추마다 고른 아이콘 { bag: "xmas1", … }(관리자 유저 조회 — 운영자 "아이콘 바뀐 거는 안 보여")
export function ProfileCardPreview({ who, skin, scene = "", bar, frame, relic, cardIcon = "", cardIcons = null, badges, badgeRoom = false }: { who: Who; skin: string; scene?: string; bar?: string; frame?: string; relic?: RelicPick; cardIcon?: string; cardIcons?: Record<string, string> | null; badges?: Badge[]; badgeRoom?: boolean }) {
  const pixIcons: Record<string, string> = Object.fromEntries(cardIconsOf(cardIcon).map((v: string) => { const [pack, kind] = v.split(":"); return [kind, cardIconArtOf(pack, kind)]; }));
  for (const [kind, pack] of Object.entries(cardIcons || {})) { const src = cardIconArtOf(pack, kind); if (src) pixIcons[kind] = src; }
  const barStyle = barStyleOfKey(bar || ""); // 배경은 막대를 바꾸지 않는다(2026-10-31 레벨바 분리)
  const tIdx = getTierIndex(who.level);
  const tier = VOICE_TIERS[tIdx];
  const pct = Math.min(100, Math.floor((who.cur / Math.max(1, who.req)) * 100));
  const sceneOn = !!sceneMetaOf(scene);
  const glow = `radial-gradient(420px 320px at 86% 30%, ${hexA(tier.c, 0.26)} 0%, ${hexA(tier.c, 0)} 72%)`;
  const max = who.level >= 1000;
  const line = relic || sceneOn ? "border-transparent" : "border-white/10"; // 가로선은 기본 카드 재료 — 배경 · 유물을 끼면 안 보인다(2026-12-25, 레벨 페이지 카드와 같이)
  // 📌 2026-12-20 운영자 "카드 디자인 왜 옛날 버전이냐" — 레벨 페이지 카드(app/level/page.js)의 11/2 모양 그대로: 등급 줄 ⓘ(다음 등급 줄 없음) · 아이콘 줄 · 현재 XP 크게 + 최고 레벨 · 연속 출석 · 누적 음성 세 칸
  const vh = Math.floor((who.voiceSeconds || 0) / 3600);
  const stats: { l: string; v: string; u?: string }[] = [
    { l: "최고 레벨", v: `Lv ${Math.max(who.level, who.maxLevel || 0).toLocaleString()}` },
    { l: "연속 출석", v: (who.attendStreak || 0).toLocaleString(), u: "일" },
    vh > 0 ? { l: "누적 음성", v: vh.toLocaleString(), u: "시간" } : { l: "누적 음성", v: fmtVoiceTime(who.voiceSeconds) },
  ];
  const tight = relic ? 0 : skinNameRoom(skin); // 오른쪽 위가 큰 테두리(랭커 사자) — 이름이 비켜설 폭(카드 오른쪽 끝에서), 넘치면 줄을 바꾼다
  const icons: [string, string][] = [["bag", "인벤토리"], ["star", "시즌 패스"], ["bolt", "강화"], ...(ACHIEVEMENTS_ON ? [["trophy", "업적"] as [string, string]] : [])];
  return (
    <div
      className={`relative rounded-3xl ${(relic ? relicOut(relic) : isOutSkin(skin)) ? "" : "overflow-hidden"} shadow-[0_30px_70px_-30px_rgba(0,0,0,0.5)] text-left`}
      style={{
        width: 360,
        background: relicOut(relic) ? undefined : `${glow}, linear-gradient(180deg, #1b1b1b 0%, #131313 55%)`, // 유물 테두리가 카드 밖으로 나오면 그 모양이 곧 카드
      }}
    >
      {relic ? <RelicLayers pick={relic} pct={max ? 1 : pct / 100} flat /> : sceneOn ? <div className="absolute inset-0 rounded-3xl overflow-hidden pointer-events-none"><SceneBack scene={scene} glow={glow} /></div> : <div className="absolute inset-0 rounded-3xl opacity-70 pointer-events-none" style={GRID_DARK}></div>}
      {skin && !relic && <SkinFrame skin={skin} scene={scene} />}
      {/* 레벨 페이지 카드와 같이 — 배경을 끼우면 뒤 큰 레벨 숫자는 뺀다(2026-11-15) */}
      {!sceneOn && !relic && <span className="absolute inset-0 rounded-3xl overflow-hidden pointer-events-none"><span className="absolute -right-3 -bottom-10 text-[150px] font-black text-white/[0.035] leading-none tracking-tighter tabular-nums select-none">{who.level}</span></span>}

      <div className="relative z-10 p-7">
        {/* 정체성 — 아바타(진행 링) 옆에 이름 · 배지 */}
        <div className="flex items-center gap-5">
          <div data-relic-avatar={relic ? "" : undefined} className="relative shrink-0" style={frame ? frameRoom(frame, 68, { box: 96, pad: 28, gap: 20 }) : undefined}>
            <RingGauge pct={pct} size={96} stroke={6} trackClass="rgba(255,255,255,0.12)" hideRing={!!frame || !!relic}>
              <Avatar who={who} px={68} text="text-2xl" />
            </RingGauge>
            <AvatarFrame frame={frame} px={68} />
          </div>
          <div className="relative min-w-0 flex-1">
            <p className={`max-w-full font-black text-white tracking-tight ${tight ? "break-all leading-[1.2]" : "whitespace-nowrap leading-none"}`} style={{ fontSize: nameFit(who.name, tight ? 216 - tight : 168), maxWidth: tight ? 216 - tight : undefined }}>{who.name}</p>
            <CardBadges badges={badges ?? who.badges} room={badgeRoom} className="mt-3" />
          </div>
        </div>

        {/* 레벨 · 등급 */}
        <div className={`mt-7 pt-6 border-t ${line}`}>
          <p className="text-[10px] font-black tracking-[0.35em] text-white/40 uppercase mb-2.5">LEVEL</p>
          <p className="text-6xl font-black text-white tabular-nums tracking-[-0.04em] leading-[0.85]">{who.level}</p>
          <div data-skin-goal className="mt-4 flex items-center gap-3">
            <span className="shrink-0"><TierEmblem tier={tier} size={32} /></span>
            <div className="min-w-0 flex items-center gap-1">
              <p
                className="text-[18px] font-black tracking-tight leading-none truncate"
                style={{ backgroundImage: `linear-gradient(180deg, ${hexLift(tier.c, 0.45)} 0%, ${tier.c} 100%)`, WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent", color: tier.c }}
              >
                {tier.name}
              </p>
              <svg aria-hidden viewBox="0 0 24 24" className="shrink-0 w-[15px] h-[15px] ml-0.5 text-white/45" fill="none" stroke="currentColor" strokeWidth="2.1">
                <path d={ICON_PATHS.info} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </div>
        </div>

        {/* 경험치 */}
        <div className="mt-6">
          {relic ? (
            <div data-skin-bar className="h-2.5"></div>
          ) : barStyle === "ghostTrail" ? (
            <div data-skin-bar className="ml-[12px]"><GhostTrailBar pct={max ? 100 : pct} /></div>
          ) : barStyle === "cloverVine" ? (
            <div data-skin-bar><CloverVineBar pct={max ? 100 : pct} /></div>
          ) : String(barStyle).startsWith("ec") ? (
            <div data-skin-bar><EcBar kind={barStyle} pct={max ? 100 : pct} /></div>
          ) : (
            <div data-skin-bar className="h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full rounded-full bg-[#e91e3f]" style={{ width: `${max ? 100 : pct}%` }}></div>
            </div>
          )}
          <div className="flex justify-between items-baseline mt-2.5">
            <span className="text-[11px] font-bold text-white/45 tabular-nums">{who.cur.toLocaleString()} / {who.req.toLocaleString()} XP</span>
            <span className="text-[11px] font-bold text-white/60">
              {max ? "MAX" : <>Lv {who.level + 1} 까지 <b className="text-white tabular-nums">{who.need.toLocaleString()} XP</b></>}
            </span>
          </div>
        </div>

        {/* 아이콘 줄 — 레벨 페이지 카드와 같은 자리 · 크기(미리보기라 눌리지 않는다) */}
        <div className="grid grid-flow-col auto-cols-fr mt-6">
          {icons.map(([k, l], i) => (
            <span key={k} className="min-w-0 flex flex-col items-center justify-center gap-2 py-3">
              {relic ? <span aria-hidden className="relative"><RelicIcon kind={k} style={relicIconOf(relic, k)} core={relic.core} /></span> : pixIcons[k] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={pixIcons[k]} alt="" width={24} height={24} draggable={false} className="block w-6 h-6" style={{ imageRendering: "pixelated" }} />
              ) : (
              <svg aria-hidden viewBox="0 0 24 24" className="w-6 h-6 text-white/55" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d={ICON_PATHS[k as keyof typeof ICON_PATHS]} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              )}
              <span className="max-w-full text-[12px] font-bold text-white/80 whitespace-nowrap">{l}</span>
            </span>
          ))}
        </div>

        {/* 현재 XP 크게 + 아래 세 칸 — 선은 맨 위 한 줄(스킨이 얹히는 선 data-skin-line) */}
        <div data-skin-line className={`mt-4 border-t ${line}`}>
          <div className="pt-3.5 pb-3">
            <p className="text-[11px] font-bold text-white/45 mb-2">현재 XP</p>
            <p className="text-[30px] font-black tabular-nums tracking-[-0.03em] leading-none text-white">
              {who.xp.toLocaleString()}<span className="ml-0.5 text-[11px] font-bold text-white/45 tracking-normal">XP</span>
            </p>
          </div>
          <div className="grid grid-cols-3 gap-x-4">
            {stats.map((st) => (
              <div key={st.l} className="min-w-0 pt-1 pb-3">
                <p className="text-[11px] font-bold text-white/45 mb-[7px] whitespace-nowrap">{st.l}</p>
                <p className="text-base font-black tabular-nums tracking-tight leading-none text-white whitespace-nowrap">
                  {st.v}{st.u && <span className="ml-0.5 text-[11px] font-bold text-white/45 tracking-normal">{st.u}</span>}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const BadgeIcons = ({ list, size, gap }: { list: Badge[]; size: number; gap: string }) => (
  <span className={`shrink-0 inline-flex items-center ${gap}`}>
    {list.map((b, i) => (
      <span key={b.itemId || i} className="inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <ItemIcon icon={b.icon} imageUrl={b.imageUrl} type={b.type} size={size} color={b.color || itemTypeColor(b.type)} />
      </span>
    ))}
  </span>
);

// ── 프로필 배지 — 프로필 헤더(이름 옆 28px)와 랭킹 한 줄(이름 옆 16px). 이 상품의 배지만(2026-10-11 운영자 "배지 미리보기에서 이미 장착 되어 있는 건 좀 빼" — 내가 단 배지는 안 보인다) ──
//    📌 badges — 상품(세트면 구성)의 배지들. 이름 옆 자리 수(MAX_BADGES = 3)까지 앞에서부터 — 산 뒤 다 달았을 때 모습. 넷 이상이면 어떤 셋을 앞에 둘지는 부르는 쪽이 정한다
export function BadgePreview({ who, badges }: { who: Who; badges: Badge[] }) {
  const tier = VOICE_TIERS[getTierIndex(who.level)];
  const list = (Array.isArray(badges) ? badges : []).slice(0, MAX_BADGES);
  const pct = Math.min(1, Math.max(0, who.cur / Math.max(1, who.req)));
  const C = 2 * Math.PI * 46; // 링 둘레 (viewBox 100, r 46) — 프로필 헤더와 같다
  const medal = who.rank > 0 && who.rank <= 3;
  return (
    <div className="text-left" style={{ width: 360 }}>
      {/* 프로필 헤더 — 잉크 띠 · 사진(레벨 링 · Lv 배지) · 이름 옆 배지 · 등급 줄 */}
      <div className="relative overflow-hidden rounded-3xl bg-[#131313] text-white px-6 py-6">
        <div
          className="absolute inset-0 pointer-events-none opacity-60"
          style={{ backgroundImage: "linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)", backgroundSize: "28px 28px" }}
        ></div>
        <div className="relative z-10 flex items-center">
          <div className="relative shrink-0 w-20 h-20">
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full -rotate-90">
              <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="6" />
              <circle cx="50" cy="50" r="46" fill="none" stroke="#e91e3f" strokeWidth="6" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
            </svg>
            <span className="absolute" style={{ inset: 10 }}><Avatar who={who} px={60} text="text-xl" /></span>
            <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 inline-flex items-center h-6 px-2.5 rounded-full bg-[#e91e3f] text-white text-[12px] font-black tabular-nums whitespace-nowrap ring-[3px] ring-[#131313]">
              Lv.{who.level.toLocaleString()}
            </span>
          </div>
          <div className="min-w-0 flex-1 ml-5">
            <div className="flex items-center gap-2 min-w-0">
              <p className="min-w-0 text-[22px] font-black text-white tracking-tight leading-tight truncate">{who.name}</p>
              <BadgeIcons list={list} size={28} gap="gap-1" />
            </div>
            <p className="mt-1.5 flex items-center gap-x-1.5 text-[12px] font-bold text-white/65 tabular-nums">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: tierPaint(tier) }}></span>
              <span className="text-white">{tier.name}</span>
              <span>·</span>
              <span>서버 #{who.rank ? who.rank.toLocaleString() : "—"}</span>
            </p>
          </div>
        </div>
      </div>

      {/* 랭킹 한 줄 — 순위 · 이름 옆 배지 · 레벨 · XP */}
      <div className="mt-3 flex items-center gap-3.5 py-3.5 pr-4 rounded-2xl bg-white border border-[#ededed]">
        <span className={`shrink-0 w-9 text-center tabular-nums ${medal ? "text-[15px] font-black text-[#e91e3f]" : "text-[13px] font-black text-[#a3a3a3]"}`}>
          {who.rank || "—"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 min-w-0 text-[13px] font-black text-[#131313]">
            <span className="min-w-0 truncate">{who.name}</span>
            <BadgeIcons list={list} size={16} gap="gap-0.5" />
          </p>
          <p className="text-[11px] text-[#a3a3a3] tabular-nums mt-0.5">Lv.{who.level}</p>
        </div>
        <span className="shrink-0 text-[13px] font-black text-[#131313] tabular-nums">{who.xp.toLocaleString()} XP</span>
      </div>
    </div>
  );
}
