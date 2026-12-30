"use client";

// 📌 「사건의 지평선」 카드 단추 아이콘(lib/relic/icons — 묶음 1~6) — 미리 구운 그림 한 장을 110ms 마다 한 칸씩 넘긴다(40장)
//    한 화면의 아이콘이 타이머 하나를 같이 쓴다. ⚠ CSS 애니메이션으로 넘기지 말 것 — 화면이 바뀔 때마다 다시 계산돼 느려진다(2026-12-30 "렉")
//    자리는 지금 아이콘 칸(24 × 24) 그대로 두고, 그림은 그 둘레 48 × 48 로 넘친다(고리 · 꼬리가 칸 밖까지). 레벨 페이지가 next/dynamic 으로 부른다
//    마우스를 올리면 다른 단추 아이콘처럼 커진다(부모 단추의 group — 2026-12-30 운영자 "왜 마우스를 올려도 반응이 없어?")
//    rest — 창에 가려진 카드의 아이콘은 쉰다 · still — 멈춘 한 장 · quiet — 감싼 것이 이 선택자에 걸리는 동안 쉰다(커스텀 창의 안 고른 칸). 움직임 줄이기 설정이면 늘 멈춘 한 장
import { useEffect, useRef } from "react";
import { iconSheetOf, iconRowOf, ICON_FRAMES, ICON_PITCH, ICON_STILL } from "@/lib/relic/icons";

const FRAME_MS = 110, xOf = (f) => `${-(f * ICON_PITCH + 1)}px`;
const subs = new Set();
let timer = null;
const tick = () => { if (document.hidden) return; const f = Math.floor(performance.now() / FRAME_MS) % ICON_FRAMES; subs.forEach((fn) => fn(f)); };
const subscribe = (fn) => {
  subs.add(fn);
  if (!timer) timer = setInterval(tick, FRAME_MS);
  return () => { subs.delete(fn); if (!subs.size && timer) { clearInterval(timer); timer = null; } };
};

export default function RelicIcon({ kind, style, core, rest = false, still = false, quiet = "", className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || rest || still || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    return subscribe((f) => { if (!quiet || !el.closest(quiet)) el.style.backgroundPositionX = xOf(f); });
  }, [rest, still, quiet]);
  return (
    <span aria-hidden className={`relative block w-6 h-6 transition-transform group-hover:scale-110 ${className}`}>
      <span ref={ref} className="rl-ico absolute pointer-events-none"
        style={{ left: -12, top: -12, width: 48, height: 48, backgroundImage: `url(${iconSheetOf(style, core)})`, backgroundSize: `${ICON_FRAMES * ICON_PITCH}px ${4 * ICON_PITCH}px`, backgroundRepeat: "no-repeat", imageRendering: "pixelated", backgroundPositionX: xOf(ICON_STILL), backgroundPositionY: -(iconRowOf(kind) * ICON_PITCH + 1) }} />
    </span>
  );
}
