"use client";

import { Sk, SkWrap } from "./Sk";
import ArcticDockFold from "../ArcticDockFold";

// 📌 장바구니 로딩 뼈대(2026-11-01) — ../cart/page.tsx 의 다 불러온 화면(로그인 기준)과 같은 틀 · 같은 크기:
//    section(max-w-5xl px-3 md:px-6 pt-8 lg:pt-9 pb-24) → 제목(h1 3xl/4xl, PC 32px 진짜 글자) → 목록 + 요약
//    📌 2026-11-15 PC(lg~)는 결제 화면 결 — 왼쪽은 상자 없이 선으로만(전체 선택 줄 아래 선 · 줄 사이 선 · 아래 선), 오른쪽 384 둥근 테 상자(결제 금액).
//       체크는 둥근 22px(폰도). 폰은 연회색 바탕 위 둥근 흰 카드 그대로
//    📌 rows — 저장된 장바구니 줄 수(읽기 전이면 3줄). 0 이면 빈 장바구니 판(아이콘 원 · 두 줄 · 단추)
const NAME_W = ["62%", "48%", "70%", "54%", "66%", "44%"];
const DESC_W = ["78%", "64%", "84%", "58%", "72%", "68%"];
// 폰 요약 줄 — 선택한 상품 · 상품 금액 · 보유 XP · 보유 빙옥(이름 폭 · 값 폭)
const SUM_W: [number, number][] = [[60, 28], [52, 72], [44, 84], [52, 56]];

export function CartSkeleton({ rows, count }: { rows?: number; count?: number }) {
  const n = rows == null ? 3 : Math.min(Math.max(0, rows), 12);
  return (
    // 📌 2026-11-15 폰(lg 아래)은 다 불러온 화면처럼 연회색 바탕 위 둥근 흰 카드(테 없음) · 줄은 값이 이름 아래(sm 아래) — 바탕색은 page.tsx 로딩 판이 깐다
    <section className="fold-pc arc-cart-fold max-w-5xl mx-auto px-3 md:px-6 pt-8 lg:pt-9 pb-24">
      <SkWrap>
        {/* 제목 — 📌 2026-11-14 찜 화면과 같게 글자는 처음부터 진짜(수는 다 불러온 뒤 빨갛게 붙는다) */}
        <div className="flex items-baseline justify-between gap-4 mb-5 md:mb-8 lg:mb-6 px-2 md:px-0">
          {/* 📌 2026-11-14 개수도 처음부터(저장된 장바구니 수량 합 — 다 불러온 제목과 같은 자리 · 같은 빨강). 운영자 「ARCTIC 스켈레톤도 다 최신화 안 됐어」 */}
          <h1 className="text-3xl md:text-4xl lg:text-[32px] lg:leading-10 font-black tracking-tighter text-[#131313]">장바구니 {!!count && n > 0 && <span className="text-[#e91e3f]">{count}</span>}</h1>
        </div>

        {n === 0 ? (
          // 빈 장바구니 판 — py-24 · 아이콘 원 w-14 · 두 줄(14px · 12px) · 단추(py-3.5 rounded-full)
          <div className="py-24 bg-white rounded-2xl border border-[#ededed]">
            <Sk i={1} className="w-14 h-14 mx-auto mb-5 rounded-full" />
            <span className="flex items-center justify-center h-5 mb-1.5"><Sk i={2} className="h-[13px] w-[160px] max-w-full rounded" /></span>
            <span className="flex items-center justify-center h-4 mb-7"><Sk i={2} className="h-[11px] w-[168px] max-w-full rounded-sm !bg-black/[0.04]" /></span>
            <span className="flex justify-center"><Sk i={3} className="h-12 w-[156px] rounded-full" /></span>
          </div>
        ) : (
          <div className="lg:flex lg:items-start">
            {/* 좌 — 담은 상품 */}
            <div className="lg:flex-1 lg:min-w-0">
              {/* 전체 선택 줄 — 둥근 체크 22 + 「전체 선택 (n/n)」 | 「전체 비우기」. PC 는 상자 없이 아래 선 */}
              <div className="flex items-center justify-between px-4 md:px-5 py-[15px] mb-3 bg-white rounded-[20px] lg:bg-transparent lg:rounded-none lg:px-0 lg:pt-1 lg:pb-3.5 lg:mb-0 lg:border-b lg:border-[#ededed]">
                <span className="flex items-center gap-2.5 h-[22px]">
                  <Sk i={1} className="w-[22px] h-[22px] rounded-full" />
                  <Sk i={1} className="h-3 lg:h-[13px] w-[84px] lg:w-[88px] rounded-sm" />
                </span>
                <Sk i={1} className="h-3 w-[58px] rounded-sm !bg-black/[0.04]" />
              </div>

              <div className="bg-white rounded-[20px] overflow-hidden divide-y divide-[#f2f2f2] lg:bg-transparent lg:rounded-none lg:overflow-visible lg:py-1.5 lg:border-b lg:border-[#ededed]">
                {Array.from({ length: n }, (_, k) => (
                  <div key={k} className="p-4 sm:p-5 lg:py-3.5 lg:px-0 flex flex-wrap sm:flex-nowrap gap-3.5 sm:gap-4 lg:gap-3.5 items-center">
                    <Sk i={2 + k} className="shrink-0 w-[22px] h-[22px] rounded-full" />
                    <Sk i={2 + k} className="shrink-0 w-16 h-16 sm:w-20 sm:h-20 lg:w-14 lg:h-14 rounded-xl" />
                    <div className="flex-1 min-w-0 pr-7 sm:pr-0">
                      {/* 분류 칩(줄 24px, PC 없음) → 이름 + 기간 딱지(폰 15px 줄 22.5 · sm 14px 줄 20 · PC 15px 줄 22.5) → 설명(sm~lg) · PC 회색 한 줄(12px) */}
                      <span className="lg:hidden block h-6"><Sk i={2 + k} className="h-[18px] w-14 max-w-full rounded-full" /></span>
                      <span className="flex items-center gap-1.5 h-[22.5px] sm:h-5 lg:h-[22.5px]">
                        <Sk i={2 + k} className="min-w-0 h-[13px] rounded" style={{ width: NAME_W[k % NAME_W.length] }} />
                        {k % 2 === 0 && <Sk i={2 + k} className="shrink-0 h-[19px] w-9 rounded" />}
                      </span>
                      <span className="hidden lg:flex items-center gap-2 h-[18px] mt-0.5">
                        <Sk i={2 + k} className="h-[10px] w-10 rounded-sm !bg-black/[0.04]" />
                        <Sk i={2 + k} className="h-[10px] w-6 rounded-sm !bg-black/[0.04]" />
                      </span>
                      <span className="hidden sm:flex lg:hidden items-center h-[16.5px] mt-0.5"><Sk i={2 + k} className="h-[10px] max-w-full rounded-sm !bg-black/[0.04]" style={{ width: DESC_W[k % DESC_W.length] }} /></span>
                      {/* 폰 — 값(17px · 줄 25.5px)은 이름 아래 */}
                      <span className="sm:hidden flex items-center h-[25.5px] mt-1.5"><Sk i={2 + k} className="h-[15px] w-[92px] rounded" /></span>
                    </div>
                    {/* 가격(16px 굵게 · 줄 24px) — 오른쪽 맞춤 */}
                    <span className="hidden sm:flex shrink-0 items-center h-6"><Sk i={2 + k} className="h-4 w-[76px] rounded" /></span>
                    {/* 삭제 ✕(32px 동그라미) */}
                    <span className="hidden sm:flex shrink-0 w-8 h-8 -mr-1 lg:mr-0 lg:ml-1 items-center justify-center"><Sk i={2 + k} className="w-3.5 h-3.5 rounded-sm !bg-black/[0.04]" /></span>
                  </div>
                ))}
              </div>
            </div>

            {/* 우 — 요약. 폰은 주문 요약 카드, PC 는 결제 금액 상자(테 · 따라 내려옴) */}
            <div className="mt-3 lg:mt-0 lg:ml-5 lg:w-[384px] lg:shrink-0 lg:sticky lg:top-24">
              <div className="bg-white rounded-[20px] p-5 md:p-6 lg:px-6 lg:pt-6 lg:pb-[22px] lg:border lg:border-[#ededed]">
                {/* ── 폰 · 태블릿 */}
                <div className="lg:hidden">
                  <span className="flex items-center h-[25.5px] mb-4"><Sk i={1} className="h-[15px] w-[72px] rounded" /></span>
                  <div className="space-y-2.5 mb-4">
                    {SUM_W.map(([a, b], k) => (
                      <div key={k} className="flex items-center justify-between h-[21px]">
                        <Sk i={2 + k} className="h-[11px] rounded-sm !bg-black/[0.04]" style={{ width: a }} />
                        <Sk i={2 + k} className="h-[11px] rounded-sm" style={{ width: b }} />
                      </div>
                    ))}
                  </div>
                  <div className="h-px bg-[#ededed] mb-4"></div>
                  {/* 예상 결제 — 이름(14px) | 값(20px 굵게 · 줄 28px) */}
                  <div className="flex items-center justify-between gap-3 h-7">
                    <Sk i={6} className="shrink-0 h-[13px] w-20 rounded" />
                    <Sk i={6} className="h-5 w-28 rounded" />
                  </div>
                </div>
                {/* ── PC — 제목(17px) · 상품 금액 줄(14px · py-1.5) · 선 · 큰 숫자(32px) · 점선 · 결제 후 XP(13px · py-1) · 단추(58) */}
                <div className="hidden lg:block">
                  <span className="flex items-center h-[25.5px] mb-2.5"><Sk i={1} className="h-[15px] w-[72px] rounded" /></span>
                  <div className="flex items-center justify-between h-[33px]">
                    <Sk i={2} className="h-[11px] w-[52px] rounded-sm !bg-black/[0.04]" />
                    <Sk i={2} className="h-[11px] w-[76px] rounded-sm" />
                  </div>
                  <div className="mt-2 pt-4 border-t border-[#f0f0f0] flex items-center justify-between h-[49px]">
                    <Sk i={4} className="h-[14px] w-[84px] rounded" />
                    <Sk i={4} className="h-7 w-[150px] rounded-md" />
                  </div>
                  <div className="mt-4 pt-3 border-t border-dashed border-[#e0e0e0]">
                    <div className="flex items-center justify-between h-[27.5px]">
                      <Sk i={5} className="h-[10px] w-[60px] rounded-sm !bg-black/[0.04]" />
                      <Sk i={5} className="h-[10px] w-[132px] rounded-sm" />
                    </div>
                  </div>
                  <Sk i={7} className="mt-5 h-[58px] w-full rounded-2xl" />
                </div>
              </div>
            </div>
          </div>
        )}
      </SkWrap>
      {/* 📌 2026-11-14 폰(lg 미만) 아래 고정 결제 띠 — 다 불러온 화면과 같은 칸(예상 결제 두 줄 | 단추 w-[56%] h-[54px]) */}
      {n > 0 && (
        // 📌 2026-11-15 띠 위 동그라미 독 — 다 불러온 화면과 같은 부품 · 같은 자리(띠는 맨 아래)
        <div className="lg:hidden fold:hidden fixed inset-x-0 bottom-0 railr:right-[62px] z-[91] bg-white rounded-t-[20px] shadow-[0_-1px_0_#ededed] px-3 pt-2.5 pb-[calc(14px+env(safe-area-inset-bottom))]">
          <ArcticDockFold />
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1 pl-2">
              <span className="flex items-center h-[16.5px]"><Sk i={7} className="h-[10px] w-16 rounded-sm !bg-black/[0.04]" /></span>
              <span className="flex items-center h-[25.5px] mt-0.5"><Sk i={7} className="h-4 w-28 rounded" /></span>
            </div>
            <Sk i={7} className="shrink-0 w-[56%] h-[54px] rounded-2xl" />
          </div>
        </div>
      )}
    </section>
  );
}
