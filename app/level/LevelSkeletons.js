"use client";

import { Fragment, useEffect, useState } from "react";
import { EXPLORE_ON } from "@/lib/wip";
import { ACHIEVEMENTS_ON } from "@/lib/achievements";

// 📌 LEVEL 탭 로딩 뼈대(2026-10-31 운영자 "랭킹창 등 들어갈 때 로딩되는 탭 좀 개선 · 모든 탭") — 다 불러온 화면과 같은 틀 · 같은 크기로 미리 그린다.
//    다 불러오면 그 자리에 그대로 채워져 화면이 튀지 않는다(예전: 둥근 회색 칸 몇 개 → 다 불러오면 모양이 확 바뀜).
//    📌 기준은 로그인한 화면(운영자 "왜 자꾸 로그아웃 기준 뼈대야 · 당연히 로그인 기준이지")
//    · 평평한 단색 칸만(그라데이션 · 번지는 빛 없음). 위에서 아래로 차례로 옅어졌다 진해진다(animate-pulse + 칸마다 늦춤)
//    · 크기는 실제 화면 값 그대로 — 랭킹 줄(page.js rankLine · py-3.5 + 이름 13px · Lv 11px), 시상대(PC 사진 w-28 · w-20, 단상 h-24 · h-16 · h-11 / 폰 한 사람씩 넘기는 장),
//      TOP 10 줄(Hud.js RankRows · h-[46px]), 대시보드(그리드 4 : 8 · 카드 rounded-3xl · 폰 이벤트 단추 h-14 · 탭 줄 h-52)
//    · 글자 자리는 그 글자의 줄 높이 칸(크기 × 1.5, leading 지정이면 그 값) 안에 막대를 세운다 — 칸 높이가 실제 줄과 같아야 다 불러올 때 아래가 안 밀린다
//    📌 2026-11-14 space — PC 항해 우주 바탕(page.js spaceOn)이면 오른쪽 판 칸 · 글자 · 선을 어두운 바탕용으로(lg 부터만 — 폰은 늘 흰 바탕)

const wave = (i) => ({ animationDelay: `${Math.round(i * 90)}ms` });
// 칸 색 — tone: base(기본) · soft(작은 글자) · faint(꺼진 탭 · 단상) · strong(켜진 탭). space 면 lg 부터 흰 옅은 칸
const TONE = {
  base: "bg-black/[0.06]",
  soft: "bg-black/[0.04]",
  faint: "bg-black/[0.035]",
  strong: "bg-black/[0.12]",
};
const TONE_SPACE = {
  base: "bg-black/[0.06] lg:bg-white/[0.08]",
  soft: "bg-black/[0.04] lg:bg-white/[0.055]",
  faint: "bg-black/[0.035] lg:bg-white/[0.045]",
  strong: "bg-black/[0.12] lg:bg-white/[0.16]",
};
// 칸 하나 — light: 흰 바탕용, dark: 프로필 카드(먹 바탕)용
function Sk({ className = "", i = 0, dark = false, space = false, tone = "base", style }) {
  const bg = dark ? "bg-white/[0.07]" : (space ? TONE_SPACE : TONE)[tone] || TONE.base;
  return <span aria-hidden className={`block animate-pulse ${bg} ${className}`} style={{ ...wave(i), ...style }} />;
}
const NAME_W = [64, 48, 72, 44, 58, 52, 66, 40, 56, 50];
// 어두운 바탕(space)일 때 선 · 글자 색 — lg 부터만
const lineCls = (space) => `border-[#ededed]${space ? " lg:border-white/[0.16]" : ""}`;
const inkLineCls = (space) => `border-[#131313]${space ? " lg:border-white/85" : ""}`;
const inkCls = (space) => `text-[#131313]${space ? " lg:text-[#f2f2f4]" : ""}`;

// ── 랭킹 탭 — 시상대(첫 쪽만) + 순위 줄
//    시상대는 page.js 와 같은 갈림(sm) — 폰은 한 장에 한 사람씩 옆으로 넘기는 줄(가운데 75% 장 · 옆 장 끝이 보인다, 단상 막대 · 바닥 선 없음),
//    sm 부터 세 칸 + 단상
export function RankListSkeleton({ podium = true, rows = 7, space = false }) {
  return (
    <div role="status" aria-label="불러오는 중">
      {podium && (
        <div className="relative mb-10 pt-6">
          {/* 폰 — 1 · 2 · 3위 장(왕관 칸 · 사진 112 · 이름 16px · 등급 칩 26 · XP 15px · 순위 숫자 40px) */}
          <div className="sm:hidden relative -mx-5 px-[12.5%] flex gap-3.5 items-end overflow-hidden">
            {[1, 2, 3].map((r, k) => (
              <div key={r} className="basis-full shrink-0 flex flex-col items-center min-w-0">
                {r === 1 ? <Sk i={k} space={space} className="w-7 h-7 mb-1.5 rounded-md" /> : <span aria-hidden className="block w-7 h-7 mb-1.5" />}
                <Sk i={k} space={space} className="w-28 h-28 rounded-full" />
                <span className="mt-3.5 h-6 flex items-center"><Sk i={k + 1} space={space} className="h-4 w-24 rounded" /></span>
                <Sk i={k + 1} space={space} className="mt-2 h-[26px] w-[74px] rounded-full" />
                <span className="mt-2 h-[22.5px] flex items-center"><Sk i={k + 2} space={space} className="h-[14px] w-24 rounded" /></span>
                <Sk i={k + 2} space={space} className="mt-3 h-10 w-7 rounded-md" />
              </div>
            ))}
          </div>
          {/* sm 부터 — 세 칸(2 · 1 · 3위). 이름 15/13px · 칩 26 · XP 15/12px · 단상 mt-3 */}
          <div className="relative hidden sm:grid grid-cols-3 gap-5 items-end">
            {[2, 1, 3].map((r, k) => {
              const first = r === 1;
              return (
                <div key={r} className="flex flex-col items-center min-w-0">
                  {first && <Sk i={k} space={space} className="w-7 h-7 mb-1.5 rounded-md" />}
                  <Sk i={k} space={space} className={`rounded-full ${first ? "w-28 h-28" : "w-20 h-20"}`} />
                  <span className={`mt-3 flex items-center ${first ? "h-[22.5px]" : "h-[19.5px]"}`}><Sk i={k + 1} space={space} className={`${first ? "h-[14px]" : "h-3"} w-20 rounded`} /></span>
                  <Sk i={k + 1} space={space} className="mt-2 h-[26px] w-20 rounded-full" />
                  <span className={`mt-2 flex items-center ${first ? "h-[22.5px]" : "h-[18px]"}`}><Sk i={k + 2} space={space} className={`${first ? "h-[13px]" : "h-3"} w-24 rounded`} /></span>
                  <Sk i={k + 2} space={space} tone="faint" className={`mt-3 w-full rounded-t-xl ${first ? "h-24" : r === 2 ? "h-16" : "h-11"}`} />
                </div>
              );
            })}
          </div>
          <div aria-hidden className={`relative h-px bg-black/[0.10] hidden sm:block${space ? " lg:bg-white/[0.13]" : ""}`}></div>
        </div>
      )}
      <div className={`border-y border-black/[0.08] divide-y divide-black/[0.06]${space ? " lg:border-white/15 lg:divide-white/10" : ""}`}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-3.5 py-3.5">
            <span className="shrink-0 w-9 flex justify-center"><Sk i={i + 3} space={space} className="h-3 w-4 rounded-sm" /></span>
            <div className="min-w-0 flex-1">
              <span className="flex items-center h-[19px]"><Sk i={i + 3} space={space} className="h-[13px] rounded" style={{ width: NAME_W[i % NAME_W.length] }} /></span>
              <span className="flex items-center h-[16px] mt-0.5"><Sk i={i + 3} space={space} tone="soft" className="h-[10px] w-11 rounded-sm" /></span>
            </div>
            <Sk i={i + 3} space={space} className="h-[13px] w-24 sm:w-28 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}

// ── 대시보드 서버 랭킹 TOP 10 — 줄 h-[46px](Hud.js RankRows 와 같은 칸)
export function TopListSkeleton({ rows = 10, strongTop = false, space = false }) {
  return (
    <div role="status" aria-label="불러오는 중" className={`border-t ${strongTop ? inkLineCls(space) : lineCls(space)}`}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`flex items-center gap-[11px] h-[46px] border-b ${lineCls(space)}`}>
          <span className="shrink-0 w-7 h-7 flex items-center justify-center">
            <Sk i={i} space={space} className={i < 3 ? "w-7 h-7 rounded-md" : "w-3 h-3 rounded-sm"} />
          </span>
          <span className="min-w-0 flex-1"><Sk i={i} space={space} className="h-[13px] rounded" style={{ width: NAME_W[i % NAME_W.length] }} /></span>
          <span className="shrink-0 w-12 flex justify-end"><Sk i={i} space={space} tone="soft" className="h-[10px] w-9 rounded-sm" /></span>
          <span className="shrink-0 w-[92px] flex justify-end"><Sk i={i} space={space} className="h-[13px] w-[68px] rounded" /></span>
        </div>
      ))}
    </div>
  );
}

// ── 「내 순위」 · 「오늘」 판 — border-t 먹 · h-[92px] · 큰 숫자 + 막대 h-2 + 작은 줄(page.js 대시보드 서버 랭킹 · 획득 피드 위 판)
export function PanelSkeleton({ i = 0, space = false }) {
  return (
    <div aria-hidden className={`border-t ${inkLineCls(space)} pt-3.5 pb-3 h-[92px]`}>
      <div className="flex items-center justify-between gap-3"><Sk i={i} space={space} className="h-[11px] w-12 rounded-sm" /><Sk i={i} space={space} className="h-5 w-24 rounded" /></div>
      <Sk i={i} space={space} className="h-2 mt-2.5 rounded-full" />
      <div className="flex gap-2.5 mt-[9px]"><Sk i={i} space={space} tone="soft" className="h-[10px] w-12 rounded-sm" /><Sk i={i} space={space} tone="soft" className="h-[10px] w-16 rounded-sm" /><Sk i={i} space={space} tone="soft" className="h-[10px] w-12 rounded-sm" /></div>
    </div>
  );
}

// ── 대시보드 전체 — 로그인한 화면 값 그대로(page.js 대시보드):
//    카드(p-5 md:p-7 · 링 86/96 · 이름 20/26px · LEVEL 52/60px · 등급 줄 32 · 경험치 막대 h-2.5 · 바로가기 줄 · 현재 XP + 세 칸),
//    바로가기 = 인벤토리 · 시즌 패스 · 강화 · 업적. 폰 항해 띠는 page.js 와 같은 키(localStorage explore-on)로 지난번 답을 따른다
//    폰 순서 = 탭 줄(h-52) → 카드 → 항해 띠(mt-3 · h-76 · 짙은 판) → 「이벤트」 단추(mt-3 · h-14 · 흰 둥근 판) → 퀘스트
//    오른쪽(PC: 제목 탭 줄 「오늘 기록 목표 | 시즌 (항해) 랭킹 안내」 + 이벤트 알약 · 퀘스트 줄 3개 · 서버 랭킹 「내 순위」 판 + TOP 10 · 획득 피드 「오늘」 판 + 줄)
//    view = rank · intro · season(주소로 바로 연 경우) — PC 는 카드 · 대시보드 판 없이 제목 줄만(탭 묶음 · 밑선이 왼쪽 끝까지), 켜진 탭 자리만 진하게
//    space = PC 항해 우주 바탕(page.js spaceOn) — 오른쪽 칸 · 선을 어두운 바탕용으로, 제목 줄에 「항해」 탭 자리
export function DashSkeleton({ view = "my", space = false, topTabs = false }) {
  const wide = view !== "my";
  // 항해 띠(폰) — 하이드레이션이 어긋나지 않게 그린 뒤 읽는다
  const [explore, setExplore] = useState(false);
  useEffect(() => {
    try {
      setExplore(EXPLORE_ON && window.localStorage.getItem("explore-on") === "1");
    } catch {}
  }, []);
  const tabs = ["quest", "record", "table", "season", ...(space ? ["voyage"] : []), "rank", "intro"];
  const tabOn = (k) => (wide ? view === k : k === "quest");
  // 📌 lib/wip — 본 사이트에서 꺼 둔 항해 띠 · 업적 칸은 뼈대에도 없다(page.js 단추 줄과 칸 수를 맞춘다)
  const shortcuts = ["bag", "pass", "enhance", ...(ACHIEVEMENTS_ON ? ["ach"] : [])];
  return (
    <div role="status" aria-label="불러오는 중" className="lv-grid grid grid-cols-1 lg:grid-cols-12 gap-x-10 gap-y-5 lg:gap-y-14 items-start">
      {/* 폰 — 탭 줄(오늘 · 기록 · 목표 · 시즌 · 랭킹 · 안내) — 사이트 바 바로 아래 · h-52 + 밑선 1px(page.js nav) */}
      {topTabs && (
      <div className="lg:hidden -mt-6 md:-mt-10 -mx-5 px-5 md:-mx-8 md:px-8 bg-white border-b border-[#ededed]">
        <div className="flex justify-between md:justify-start md:gap-9 h-[52px] items-center">
          {[0, 1, 2, 3, 4, 5].map((k) => <Sk key={k} i={k} className="h-[18px] w-8 rounded" />)}
        </div>
      </div>
      )}

      {/* 카드 묶음 — 프로필 카드 + (폰) 이벤트 단추. 넓은 판이면 PC 에서만 숨긴다(폰은 섹션 줄 아래에 판만 바뀐다) */}
      <div className="lv-cardcol lg:col-span-4 min-w-0">
        <div className={wide ? "lg:hidden" : ""}>
          <div className="relative rounded-3xl overflow-hidden bg-[#151515] p-5 md:p-7">
            {/* 정체성 — 링 86(폰) · 96(PC), 이름 20 · 26px 줄 */}
            <div className="flex items-center gap-4 lg:gap-5">
              <span aria-hidden className="relative shrink-0 w-[86px] h-[86px] lg:w-24 lg:h-24">
                <span className="absolute inset-[2px] rounded-full border-[4px] lg:border-[5px] border-white/[0.07]"></span>
              </span>
              <div className="min-w-0 flex-1">
                <span className="flex items-center h-5 lg:h-[26px]"><Sk dark i={0} className="h-[17px] lg:h-[22px] w-28 lg:w-32 rounded" /></span>
              </div>
            </div>
            {/* 레벨 · 등급 — LEVEL 10px 줄 · 큰 숫자(52/60px × 0.85) · 등급 줄(엠블럼 32 + 이름 18px) */}
            <div className="mt-6 lg:mt-7 pt-5 lg:pt-6 border-t border-white/10">
              <span className="flex items-center h-[15px] mb-2.5"><Sk dark i={1} className="h-2 w-12 rounded-sm" /></span>
              <Sk dark i={1} className="h-11 lg:h-[51px] w-32 lg:w-36 rounded-md" />
              <div className="mt-4 flex items-center gap-3 h-8">
                <Sk dark i={2} className="shrink-0 w-8 h-8 rounded-full" />
                <Sk dark i={2} className="h-[18px] w-24 rounded" />
              </div>
            </div>
            {/* 경험치 — 막대 + 11px 글자 줄 */}
            <div className="mt-6">
              <Sk dark i={3} className="h-2.5 w-full rounded-full" />
              <div className="flex justify-between items-center mt-2.5 h-[16.5px]"><Sk dark i={3} className="h-[11px] w-24 rounded-sm" /><Sk dark i={3} className="h-[11px] w-28 rounded-sm" /></div>
            </div>
            {/* 바로가기 — page.js 카드 단추 줄(grid-flow-col · py-3 · 아이콘 24px · 이름 12px 줄 18) */}
            <div className="grid grid-flow-col auto-cols-fr mt-6">
              {shortcuts.map((k) => (
                <div key={k} className="min-w-0 flex flex-col items-center justify-center gap-2 py-3">
                  <Sk dark i={4} className="w-6 h-6 rounded-md" />
                  <span className="h-[18px] flex items-center"><Sk dark i={4} className="h-3 w-11 max-w-full rounded-sm" /></span>
                </div>
              ))}
            </div>
            {/* 스탯 — 현재 XP 크게 한 줄 + 최고 레벨 · 연속 출석 · 누적 음성 세 칸(2026-11-02 시안 5번) */}
            <div className="mt-4 border-t border-white/10">
              <div className="pt-3.5 pb-3">
                <span className="flex items-center mb-2 h-[16.5px]"><Sk dark i={5} className="h-[11px] w-12 rounded-sm" /></span>
                <Sk dark i={5} className="h-[30px] w-40 rounded" />
              </div>
              <div className="grid grid-cols-3 gap-x-4">
                {[0, 1, 2].map((k) => (
                  <div key={k} className="min-w-0 pt-1 pb-3">
                    <span className="flex items-center mb-[7px] h-[16.5px]"><Sk dark i={6} className="h-[11px] w-12 rounded-sm" /></span>
                    <Sk dark i={6} className="h-4 w-14 rounded" />
                  </div>
                ))}
              </div>
            </div>
          </div>
          {/* 폰 — 항해 띠 자리(./VoyageStrip.js) */}
          {explore && (
            <div aria-hidden className="relative mt-3 lg:hidden h-[76px] rounded-[20px] bg-[#07061a]">
              <span className="absolute left-5 inset-y-0 flex flex-col justify-center gap-[7px]"><Sk dark i={7} className="h-[17px] w-24 rounded" /><Sk dark i={7} className="h-[13px] w-16 rounded-sm" /></span>
            </div>
          )}
          {/* 폰 — 「이벤트」 단추 자리(page.js eventBtn · mt-3 · h-14 · rounded-2xl · 선물 아이콘 20 · 이름 15px · ›) */}
          <div aria-hidden className="mt-3 flex lg:hidden items-center gap-3 h-14 pl-5 pr-4 rounded-2xl bg-white border border-black/[0.06]">
            <Sk i={7} className="shrink-0 w-5 h-5 rounded-md" />
            <Sk i={7} className="h-[15px] w-11 rounded" />
            <Sk i={7} className="ml-auto w-4 h-4 rounded-sm" />
          </div>
        </div>
      </div>

      <div className="lv-main lg:col-span-8 min-w-0 lg:grid lg:grid-cols-2 lg:gap-x-10 lg:gap-y-14 lg:items-start">
        {/* PC 맨 위 한 줄 — 큰 제목 탭(오늘 기록 목표 | 시즌 (항해) 랭킹 안내) + 오른쪽 끝 이벤트 알약.
               넓은 판이면 탭 묶음 · 밑선이 왼쪽 끝(카드 칸 자리)까지 — page.js 와 같은 translateX(-50% - 20px) */}
        <div className="relative hidden lg:flex lg:col-span-2 lg:-mb-6 items-center h-16 pb-4">
          <div className="absolute left-0 top-0 w-full h-12 flex items-center gap-[18px] xl:gap-[22px]" style={{ transform: wide ? "translateX(var(--lv-shift, calc(-50% - 20px)))" : "none" }}>
            {tabs.map((k) => (
              <Fragment key={k}>
                {k === "season" && <i aria-hidden className={`shrink-0 w-[1.5px] h-5 ${space ? "bg-white/20" : "bg-[#d6d6d6]"}`}></i>}
                <Sk i={0} space={space} tone={tabOn(k) ? "base" : "faint"} className="shrink-0 h-6 w-12 rounded" />
              </Fragment>
            ))}
          </div>
          <Sk i={0} space={space} className="ml-auto shrink-0 h-12 w-[132px] rounded-full" />
          <span aria-hidden className={`absolute bottom-0 right-0 h-px ${space ? "bg-white/30" : "bg-[#131313]"}`} style={{ left: wide ? "var(--lv-shift, calc(-50% - 20px))" : 0 }}></span>
        </div>
        {/* 시즌 3 전 폰 — 예전 섹션 아이콘 줄 자리(page.js !foldOn) */}
        {!topTabs && (
        <div className="lg:hidden -mx-5 px-5 md:-mx-8 md:px-8 border-b border-[#ededed]">
          <div className="grid grid-cols-6">
            {[0, 1, 2, 3, 4, 5].map((k) => (
              <span key={k} className="flex flex-col items-center justify-center gap-1 h-14">
                <Sk i={k} className="w-[22px] h-[22px] rounded-md" />
                <span className="h-[16.5px] flex items-center"><Sk i={k} className="h-2 w-9 rounded-sm" /></span>
              </span>
            ))}
          </div>
        </div>
        )}
        {/* 퀘스트 — 머리 두 겹(제목 / 글자 탭 + 진행 수 ……… 바꾸기 · 남은 시간) · 상자 없는 줄 3개(퀘스트는 주기마다 3개 — 2026-11-02 운영자 "제발 3개만").
               줄 = 진행 고리 | 이름(14.5px · 줄 20) · 설명(11.5px · 줄 18.7) · 정확한 수(12px · 줄 18) | 보상 · 단추(PC 나란히 96 · 64, 폰 위아래).
               폰은 섹션 줄과 격자 틈(gap-y-5)만큼 띄운다 */}
        <section className={`mt-5 lg:mt-0 lg:col-span-2 ${wide ? "hidden" : ""}`}>
          <div className="flex items-center min-h-8 mb-3.5 sm:mb-4">
            <h3 className={`text-xl md:text-2xl font-black tracking-tight ${inkCls(space)}`}>퀘스트</h3>
          </div>
          <div className="flex items-center gap-3.5 sm:gap-5 mb-1">
            {[0, 1, 2].map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5 h-8">
                <Sk i={1} space={space} tone={k ? "base" : "strong"} className="h-4 w-8 rounded" />
                <Sk i={1} space={space} tone="soft" className="h-2.5 w-[26px] rounded-sm" />
                <i className="w-1.5" />
              </span>
            ))}
            <Sk i={1} space={space} tone="soft" className="hidden sm:block ml-auto h-3 w-28 rounded-sm" />
          </div>
          {[0, 1, 2].map((k) => (
            <div key={k} className="-mx-3 px-3 py-3 md:py-[13px] flex items-center gap-3.5 md:gap-4">
              <Sk i={3 + k} space={space} className="shrink-0 w-[42px] h-[42px] md:w-[46px] md:h-[46px] rounded-full" />
              <div className="min-w-0 flex-1">
                <span className="flex items-center h-5"><Sk i={3 + k} space={space} className="h-[14px] max-w-full rounded" style={{ width: [132, 108, 150][k] }} /></span>
                <span className="mt-0.5 flex items-center h-[18.7px]"><Sk i={3 + k} space={space} tone="soft" className="h-[11px] max-w-full rounded-sm" style={{ width: [180, 220, 200][k] }} /></span>
                <span className="mt-0.5 flex items-center h-[18px]"><Sk i={3 + k} space={space} className="h-[11px] w-16 rounded-sm" /></span>
              </div>
              <div className="shrink-0 flex flex-col items-end gap-1.5 md:flex-row md:items-center md:gap-5">
                <span className="md:w-24 flex justify-end"><Sk i={3 + k} space={space} className="h-[15px] w-16 rounded" /></span>
                <span className="h-8 flex items-center justify-end md:justify-center md:w-16"><Sk i={3 + k} space={space} className="h-8 w-8 rounded-full" /></span>
              </div>
            </div>
          ))}
        </section>
        {/* 서버 랭킹 — 「내 순위」 판 + TOP 10 (PC 만 — 폰은 아이콘 줄로 하나씩 본다) */}
        <section className={`hidden ${wide ? "" : "lg:block"}`}>
          <div className="flex items-end justify-between mb-4">
            <h3 className={`text-xl md:text-2xl font-black tracking-tight ${inkCls(space)}`}>서버 랭킹</h3>
            <Sk i={4} space={space} className="h-3 w-36 rounded-sm" />
          </div>
          <PanelSkeleton i={4} space={space} />
          <TopListSkeleton rows={10} space={space} />
        </section>
        {/* 획득 피드 — 「오늘」 판 + 줄(h-[46px] · 아이콘 칸 · 양 · 사유 · 시각) */}
        <section className={`hidden ${wide ? "" : "lg:block"}`}>
          <div className="flex items-end justify-between mb-4">
            <h3 className={`text-xl md:text-2xl font-black tracking-tight ${inkCls(space)}`}>획득 피드</h3>
            <Sk i={5} space={space} className="h-2.5 w-10 rounded-sm" />
          </div>
          <PanelSkeleton i={5} space={space} />
          <div className={`border-t ${lineCls(space)}`}>
            {Array.from({ length: 10 }, (_, i) => (
              <div key={i} className={`flex items-center h-[46px] gap-3 border-b ${lineCls(space)}`}>
                <Sk i={6 + i} space={space} className="w-7 h-7 rounded-lg shrink-0" />
                <span className="shrink-0 min-w-[68px]"><Sk i={6 + i} space={space} className="h-[13px] w-14 rounded" /></span>
                <span className="min-w-0 flex-1"><Sk i={6 + i} space={space} tone="soft" className="h-3 max-w-full rounded-sm" style={{ width: [96, 120, 84, 132, 104, 90, 116, 80, 124, 100][i] }} /></span>
                <Sk i={6 + i} space={space} tone="soft" className="shrink-0 h-[10px] w-9 rounded-sm" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
