"use client";

import { useEffect, useId, useState } from "react";
import SheetCanvas from "../components/SheetCanvas";
import NewBadge from "./NewBadge";
import { SHEET_F, SPIN, FRAMES, sheetFile, fmtDur } from "@/lib/exploreSheet";

// 📌 폰 LEVEL 의 항해 입구 — 카드 바로 아래 띠(2026-12-30 운영자 「2번으로 만들어」, 시안 .claude/mockups/season3/phoneentry.mjs 2번).
//    카드 아이콘 줄 「항해」를 대신한다. PC 카드 아래에도 같은 띠(2027-01-01) — desk: 우주 바탕 위라 옅은 테를 두르고, NEW 는 제목 줄 「항해」에만.
//    오른쪽에 지금 머무는 행성(항행 중이면 가는 행성), 왼쪽에 이름 + 한 줄:
//      처음 「항해 시작」 · 평소 「탐사 1 / 3」 · 항행 중 「도착까지 12분」 → 「도착」 · 「탐사 지점 선택」 · 「사건 발생」
//    spot — /api/explore?peek=1 의 spot(page.js 가 받는다 · travel.end 는 이 기기 시계로 옮긴 값). undefined 아직 · null 못 읽음(이름 자리에 「항해」)
//    rest — 다른 창이 덮은 동안 행성을 멈춘다
const STARS = (() => {
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const small = [], big = [];
  // 띠 폭은 폰 280 ~ 태블릿 960 — 넓은 쪽까지 뿌려 두고 넘친 것은 띠가 자른다
  for (let i = 0; i < 112; i++) (rnd() > 0.82 ? big : small).push(`${Math.round(rnd() * 980)}px ${Math.round(rnd() * 74)}px 0 rgba(214,224,255,${(0.25 + rnd() * 0.6).toFixed(2)})`);
  return { small: small.join(","), big: big.join(",") };
})();
// 그림(230 × 210)을 띠에 거는 높이 — 몸통 위쪽이 보이게. 관측소는 위로 솟은 돔이 보이게 내린다
const TOP = { obs: -18 };
const calmNow = () => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

export default function VoyageStrip({ spot, onOpen, rest = false, desk = false, className = "" }) {
  const id = useId();
  const [calm] = useState(calmNow);
  const [now, setNow] = useState(() => Date.now());
  const end = spot?.travel ? spot.travel.end : 0;
  const left = end ? end - now : 0;
  const going = left > 0;
  // 항행 중에만 1초마다(도착하면 멈춘다)
  useEffect(() => {
    if (!end || !going) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [end, going]);

  const key = spot ? (spot.travel ? spot.travel.to : spot.at) : "";
  const name = spot ? (spot.travel ? spot.travel.toName : spot.name) : "항해";
  const line = !spot
    ? ""
    : spot.travel
      ? going ? `도착까지 ${fmtDur(left)}` : "도착"
      : spot.todo === "landing" ? "탐사 지점 선택"
        : spot.todo === "event" ? "사건 발생"
          : !spot.begun ? "항해 시작" : `탐사 ${spot.used} / ${spot.max}`;
  const done = !!spot && !spot.travel && !spot.todo && spot.begun && spot.used >= spot.max;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-label="항해 열기"
      aria-describedby={id}
      className={`group relative z-10 ${className} w-full h-[76px] rounded-[20px] overflow-hidden bg-[#07061a] text-left text-white transition-transform hover:-translate-y-px outline-none focus-visible:ring-2 focus-visible:ring-[#7fe9ff] ${desk ? "border border-white/20" : ""}`}
    >
      <i aria-hidden className="absolute left-0 top-0 w-px h-px" style={{ boxShadow: STARS.small }}></i>
      <i aria-hidden className="absolute left-0 top-0 w-[2px] h-[2px]" style={{ boxShadow: STARS.big }}></i>
      {key && (
        <span key={key} aria-hidden className="absolute" style={{ right: -52, top: TOP[key] ?? -54 }}>
          <SheetCanvas src={`/explore/big/${sheetFile(key)}-m.png`} frames={FRAMES[key] || SHEET_F} perRow={SHEET_F} fw={230} fh={210} scale={1} dur={(SPIN[key] || 6) * 1.25} still={calm || rest} />
        </span>
      )}
      {/* 글자 뒤는 어둡게 — 좁은 폰에서 도는 달 · 파편이 글자를 가리지 않게 */}
      <i aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(to left, rgba(7,6,26,0) 112px, rgba(7,6,26,.85) 203px)" }}></i>
      {spot !== undefined && (
        <span id={id} className="absolute left-5 inset-y-0 flex flex-col justify-center">
          <span className="flex items-center gap-1 text-[17px] font-black leading-[22px] whitespace-nowrap">
            {name}
            <svg aria-hidden viewBox="0 0 24 24" className="shrink-0 w-[18px] h-[18px] text-[#7fe9ff]" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {!desk && <NewBadge k="voyage" className="ml-1" />}
          </span>
          {line && <span className={`mt-[3px] text-[13px] font-extrabold leading-[18px] tabular-nums whitespace-nowrap ${done ? "text-[#93a6cf]" : "text-[#7fe9ff]"}`}>{line}</span>}
        </span>
      )}
    </button>
  );
}
