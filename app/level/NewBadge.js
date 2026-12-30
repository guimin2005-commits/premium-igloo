import { isNewBadge } from "@/lib/newBadges";

// 「NEW」 배지 — 기간은 lib/newBadges.js. 이 화면은 브라우저에서만 그려져 지금 시각으로 바로 정한다
export default function NewBadge({ k, className = "" }) {
  if (!isNewBadge(k)) return null;
  return <span className={`ux-pop shrink-0 inline-block h-[18px] px-1.5 rounded-full bg-[#e91e3f] text-white text-[10px] font-black leading-[18px] tracking-normal ${className}`}>NEW</span>;
}
