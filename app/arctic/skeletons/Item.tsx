"use client";

import { Sk, SkWrap, CardSk } from "./Sk";
import ArcticDockFold from "../ArcticDockFold";

// 📌 상품 상세 로딩 뼈대(../item/[id]/page.tsx) — 로그인한 화면 값 그대로(./Sk 부품만, 평평한 단색 칸). 경로 줄(ArcticStoreBar) + 아래 본문(2026-11-14 새 배치 — 본문 주석 참고).
//    📌 효과 줄 하나 · 정보 줄 넷 · 설명 한 줄은 흔한 상품 기준 — 없는 상품이면 그만큼만 위로 당겨진다(틀 · 폭은 그대로)

export function ItemSkeleton() {
  return (
    <SkWrap>
      {/* 경로 줄 — ArcticStoreBar 와 같은 칸(로그인: 인벤토리 아이콘 + PC 찜 · 장바구니) */}
      <div className="w-full bg-white border-b border-[#ededed]">
        <div className="max-w-5xl mx-auto px-6 flex items-center gap-4 h-12 md:h-[52px]">
          <div className="min-w-0 flex-1 flex items-center gap-3">
            <Sk className="h-3 w-12 rounded-sm" />
            <Sk className="h-3 w-10 rounded-sm" />
            <Sk className="h-3 w-20 rounded-sm" />
          </div>
          {/* 📌 2026-11-15 지갑 · 인벤토리 두 칸(붙여 gap-1) — 지갑이 들어오며 ArcticStoreBar 가 아이콘 둘이 됐다(예전 뼈대는 하나) */}
          <div className="shrink-0 flex items-center gap-1">
            {[0, 1].map((k) => (
              <span key={k} className="w-9 h-9 flex items-center justify-center"><Sk className="w-[18px] h-[18px] rounded-md" /></span>
            ))}
          </div>
          <div className="hidden md:flex items-center gap-1 shrink-0 -ml-3">
            {[0, 1].map((k) => (
              <span key={k} className="w-9 h-9 flex items-center justify-center"><Sk className="w-[18px] h-[18px] rounded-md" /></span>
            ))}
          </div>
        </div>
      </div>

      {/* 📌 2026-11-14 상세 새 배치와 같은 틀(운영자 「ARCTIC 스켈레톤도 다 최신화 안 됐어」):
             section(max-w-5xl px-5 md:px-6 pt-5 md:pt-8) → 폰 한 줄 / md 두 칸(왼쪽 큰 그림 flex-1 · 오른쪽 구매 칸 md:w-[340px] lg:w-[420px] · md:ml-8 lg:ml-11)
             구매 칸: 찜 동그라미(44px, 오른쪽 위) · 유형 칩 h-6 + 희귀도 · 이름(26/30px leading-tight) · 설명 한 줄(23px) · 가격(32/36px) ·
             효과 줄(연분홍 상자 · 아이콘 34px + 이름 | 크기) · 정보 줄(얇은 선 · py-3 · 13px) 넷 · 보유 줄 · PC 담기 + 구매(h-14 rounded-2xl).
             폰은 담기 + 구매가 아래 띠(h-[54px])로 붙는다. 아래: 다른 상품 한 줄(PC 4칸 · 폰 156px 가로 줄) */}
      <section className="max-w-5xl mx-auto px-5 md:px-6 pt-5 md:pt-8 pb-44 md:pb-24">
        <div className="flex flex-col md:flex-row md:items-start">
          {/* 좌 — 큰 그림(aspect-square rounded-[20px]) */}
          <div className="flex-1 min-w-0">
            <Sk i={1} className="aspect-square w-full rounded-[20px]" />
          </div>

          {/* 우 — 구매 칸 */}
          <div className="relative mt-6 md:mt-0 md:ml-8 lg:ml-11 md:w-[340px] lg:w-[420px] md:shrink-0">
            <Sk i={1} className="absolute top-0 right-0 w-11 h-11 rounded-full" />
            <div className="flex items-center gap-1.5 mb-3 pr-14">
              <Sk i={1} className="h-6 w-14 rounded-full" />
              <Sk i={1} className="h-5 w-10 rounded-full" />
            </div>
            {/* 이름 — 26 · 30px leading-tight(32.5 · 37.5px) */}
            <div className="flex items-center h-[32.5px] md:h-[37.5px] pr-14"><Sk i={2} className="h-[22px] md:h-[26px] w-40 md:w-48 rounded" /></div>
            {/* 설명 한 줄(14px · 23px) */}
            <span className="flex items-center h-[23px] mt-2"><Sk i={2} className="h-[12px] w-4/5 rounded-sm !bg-black/[0.04]" /></span>
            {/* 가격 — 32 · 36px 숫자 + 「XP / 기간」 */}
            <div className="mt-5 flex items-center gap-2 h-8 md:h-9">
              <Sk i={3} className="h-[28px] md:h-[30px] w-32 md:w-36 rounded" />
              <Sk i={3} className="h-[13px] w-14 rounded-sm" />
            </div>
            {/* 효과 줄 — 연분홍 상자 · 아이콘 + 이름 | 크기 */}
            <div className="mt-5 rounded-[14px] bg-[#fff1f3] px-4 py-3.5 flex items-center gap-3">
              <Sk i={4} className="w-[34px] h-[34px] shrink-0 rounded-[10px] !bg-[#e91e3f]/15" />
              <Sk i={4} className="flex-1 max-w-[120px] h-3 rounded-sm !bg-[#e91e3f]/10" />
              <Sk i={4} className="ml-auto h-5 w-20 rounded !bg-[#e91e3f]/15" />
            </div>
            {/* 정보 줄 — 얇은 선 · 이름 | 값 */}
            <div className="mt-4 border-t border-[#f0f0f0]">
              {[44, 64, 40, 84].map((w, k) => (
                <div key={k} className="flex items-center justify-between gap-4 px-0.5 py-3 border-b border-[#f0f0f0]">
                  <span className="flex items-center h-[19.5px]"><Sk i={5 + k} className="h-[11px] w-12 rounded-sm !bg-black/[0.04]" /></span>
                  <Sk i={5 + k} className="h-3 rounded-sm" style={{ width: w }} />
                </div>
              ))}
              {/* 보유 — 12px 한 줄 */}
              <div className="flex items-center justify-between gap-4 px-0.5 pt-3.5 h-[33.5px]">
                <Sk i={9} className="h-[10px] w-7 rounded-sm !bg-black/[0.04]" />
                <Sk i={9} className="h-[11px] w-36 rounded-sm" />
              </div>
            </div>
            {/* 담기 + 구매 — PC 는 여기(h-14 rounded-2xl) */}
            <div className="hidden md:flex gap-2 mt-4">
              <Sk i={10} className="flex-1 h-14 rounded-2xl" />
              <Sk i={10} className="flex-1 h-14 rounded-2xl !bg-black/[0.12]" />
            </div>
          </div>
        </div>

        {/* 다른 상품 — 머리 줄 + 카드 한 줄(PC 4칸 · 폰 가로 줄 156px, 넘침은 이 줄 안에서만) */}
        <div className="mt-16 pt-10 border-t border-[#ededed]">
          <div className="flex items-center justify-between gap-4 h-6 mb-5">
            <Sk i={11} className="h-4 w-40 rounded" />
            <Sk i={11} className="shrink-0 h-3 w-12 rounded-sm" />
          </div>
          <div className="-mx-5 px-5 -my-2 py-2 flex gap-3 overflow-hidden md:mx-0 md:px-0 md:my-0 md:py-0 md:grid md:grid-cols-4 md:gap-5 md:overflow-visible">
            {[0, 1, 2, 3].map((k) => (
              <div key={k} className="shrink-0 w-[156px] md:w-auto"><CardSk i={12 + k} /></div>
            ))}
          </div>
        </div>
      </section>

      {/* 폰 — 아래 구매 띠(담기 + 구매 h-[54px] rounded-2xl) + 띠 위 동그라미 독(📌 2026-11-15 — 다 불러온 화면과 같은 자리 · 같은 부품) */}
      <div className="md:hidden fixed inset-x-0 bottom-0 duofold:right-[62px] z-[91] bg-white rounded-t-[20px] shadow-[0_-1px_0_#ededed] px-3 pt-2.5 flex gap-2 pb-[calc(14px+env(safe-area-inset-bottom))]">
        <Sk i={10} className="flex-1 h-[54px] rounded-2xl" />
        <Sk i={10} className="flex-1 h-[54px] rounded-2xl !bg-black/[0.12]" />
        <ArcticDockFold />
      </div>
    </SkWrap>
  );
}
