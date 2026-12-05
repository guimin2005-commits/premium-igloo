"use client";

import { Sk, SkWrap } from "./Sk";

// 📌 결제 로딩 뼈대(../checkout/page.tsx) — 2026-11-14 새 결제창(연회색 바탕 위 둥근 흰 카드)과 같은 틀 · 같은 크기:
//    돌아가기 줄 · 제목(28/32px, 줄 36/40px) · 왼쪽 = 주문 상품 카드(제목 17px · 줄 py-3 · 썸네일 w-14 rounded-xl · 이름 15px · 분류 12px · 가격 16px)
//    · 할인 카드(제목 · 쿠폰 이름 줄 + 채워진 칸 58px · 빙옥 이름 줄 + 칸 58px) / 오른쪽 = 결제 금액 카드(금액 줄 · 결제 XP 큰 숫자 · 점선 아래 결제 후 두 줄 · PC 는 동의 줄 50px + 결제 단추 58px)
//    폰은 아래 결제 띠(동의 줄 + 결제 단추) — 다 불러온 화면처럼 독 대신
//    📌 줄 높이는 글자 크기 × 1.5(본문 줄 높이)를 그대로 — 칸만 작게 그려도 줄 자리는 같다
//    rows — 장바구니 줄 수(불러오기 전에 이미 안다). 세트 구성 줄 · 수령 정보 카드는 상품을 받아야 알아 뺀다

const NAME_W = ["62%", "48%", "70%", "54%", "66%", "44%", "58%", "50%"];
const CARD = "bg-white rounded-[20px] px-5 pt-[22px] pb-5 md:px-6 md:pt-6 md:pb-[22px]";
// PC(lg 이상)는 흰 바탕 + 선 구분, 상자는 결제 금액 하나(../checkout/page.tsx 와 같은 규칙)
const SEC = `${CARD} lg:rounded-none lg:px-0 lg:pt-[26px] lg:pb-[26px] lg:border-b lg:border-[#ededed]`;
const BOX = `${CARD} lg:border lg:border-[#ededed]`;
const FIELD = "h-[58px] rounded-[14px] !bg-black/[0.04]";

export default function CheckoutSkeleton({ rows = 1 }: { rows?: number }) {
  const n = Math.max(1, Math.min(12, Math.floor(rows) || 1));
  return (
    <SkWrap className="fold-pc arc-cart-fold max-w-5xl mx-auto px-3 md:px-6 pt-6 md:pt-9 pb-12 lg:pb-24">
      <div className="px-2 md:px-0">
        {/* 돌아가기 줄 — BackLink(inline · mb-3) */}
        <span className="inline-flex items-center gap-1.5 text-[12px] mb-3">
          <Sk i={0} className="w-3.5 h-3.5 rounded-sm" />
          <span className="flex items-center h-[1.5em]"><Sk i={0} className="h-[11px] w-11 rounded-sm" /></span>
        </span>
        {/* 제목 */}
        <div className="h-9 md:h-10 mb-4 md:mb-6 flex items-center"><Sk i={0} className="h-7 md:h-8 w-[60px] md:w-[68px] rounded-md" /></div>
      </div>

      <div className="lg:flex lg:items-start">
        <div className="lg:flex-1 lg:min-w-0">
          {/* 주문 상품 */}
          <div className={`${SEC} lg:!pt-1`}>
            <span className="flex items-center h-[25.5px] mb-1.5"><Sk i={1} className="h-4 w-[84px] rounded" /></span>
            <div className="divide-y divide-[#f2f2f2]">
              {Array.from({ length: n }, (_, k) => (
                <div key={k} className="py-3 flex gap-3.5 items-center">
                  <Sk i={2 + k} className="w-14 h-14 rounded-xl shrink-0" />
                  <div className="flex-1 min-w-0">
                    <span className="flex items-center h-[22.5px]"><Sk i={2 + k} className="h-[14px] max-w-full rounded" style={{ width: NAME_W[k % NAME_W.length] }} /></span>
                    <span className="flex items-center h-[18px] mt-0.5"><Sk i={2 + k} className="h-[10px] w-24 rounded-sm !bg-black/[0.04]" /></span>
                  </div>
                  <span className="shrink-0 flex items-center h-6"><Sk i={2 + k} className="h-[15px] w-20 rounded" /></span>
                </div>
              ))}
            </div>
          </div>

          {/* 할인 — 쿠폰 · 빙옥 */}
          <div className={`${SEC} mt-3 md:mt-4 lg:mt-0`}>
            <span className="flex items-center h-[25.5px] mb-3.5"><Sk i={3 + n} className="h-4 w-10 rounded" /></span>
            {[0, 1].map((k) => (
              <div key={k} className={k ? "mt-[18px]" : ""}>
                <div className="flex items-center justify-between mx-1 mb-2 h-[21px]">
                  <Sk i={4 + n + k} className="h-3 w-8 rounded-sm" />
                  <Sk i={4 + n + k} className="h-[10px] w-12 rounded-sm !bg-black/[0.04]" />
                </div>
                <Sk i={4 + n + k} className={FIELD} />
              </div>
            ))}
          </div>
        </div>

        {/* 결제 금액 */}
        <div className="mt-3 md:mt-4 lg:mt-0 lg:ml-5 lg:w-[384px] lg:shrink-0">
          <div className={BOX}>
            <span className="flex items-center h-[25.5px] mb-2.5"><Sk i={1} className="h-4 w-[68px] rounded" /></span>
            {/* 금액 줄 셋 — 상품 금액 · 쿠폰 · 빙옥(📌 2026-11-14 줄은 늘 같은 자리 — 안 쓰면 「0 XP」), 줄마다 py-1.5 · 14px(33px) */}
            {[96, 40, 40].map((w, k) => (
              <div key={k} className="flex items-center justify-between h-[33px]"><Sk i={2} className="h-3 w-14 rounded-sm !bg-black/[0.04]" /><Sk i={2} className="h-3 rounded-sm" style={{ width: w }} /></div>
            ))}
            <div className="mt-2 pt-4 border-t border-[#f0f0f0] flex items-center justify-between h-[46px] lg:h-[48px]">
              <Sk i={3} className="h-4 w-14 rounded" /><Sk i={3} className="h-[26px] w-40 rounded-md" />
            </div>
            {/* 결제 후 셋 — XP · 빙옥 · 레벨(늘 같은 자리), 줄마다 py-1 · 13px(27.5px) */}
            <div className="mt-4 pt-3 border-t border-dashed border-[#e0e0e0]">
              {[0, 1, 2].map((k) => (
                <div key={k} className="flex items-center justify-between h-[27.5px]">
                  <Sk i={4 + k} className="h-[11px] w-16 rounded-sm !bg-black/[0.04]" />
                  <Sk i={4 + k} className="h-[11px] w-32 rounded-sm" />
                </div>
              ))}
            </div>
            <div className="hidden lg:block">
              <Sk i={6} className="mt-5 h-[50px] rounded-[14px] !bg-black/[0.04]" />
              <Sk i={7} className="mt-2.5 h-[58px] rounded-2xl" />
            </div>
          </div>
        </div>
      </div>

      {/* 폰 결제 띠 */}
      <div className="lg:hidden fold:hidden fixed inset-x-0 bottom-0 railr:right-[62px] z-[90] bg-white rounded-t-[20px] shadow-[0_-1px_0_#ededed] px-3 pt-2.5 pb-[calc(14px+env(safe-area-inset-bottom))]">
        <Sk i={6} className="h-[50px] rounded-[14px] !bg-black/[0.04]" />
        <Sk i={7} className="mt-2.5 h-14 rounded-2xl" />
      </div>
    </SkWrap>
  );
}
