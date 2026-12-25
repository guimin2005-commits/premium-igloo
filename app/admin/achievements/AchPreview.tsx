"use client";

// 📌 업적이 유저 화면에서 보이는 모습(2026-12-24) — 업적 창 왼쪽 상세 칸(app/level/AchievementsModal.js Detail · .ac-*)의 색 · 크기 그대로, 달성한 모습
import { ArtIcon } from "../../components/ItemIcon";
import { ACH_DIFF_LABEL, diffOf } from "@/lib/achievements";
import { WRAP } from "../listParts";

// 난이도 색 — AchievementsModal TONES 와 같은 값 [글자, 바탕 옅은 쪽, 바탕 짙은 쪽]
const TONES = [
  ["#b4c2e0", "#1a2439", "#2b3957"], ["#d9925a", "#1f2036", "#4d3038"], ["#b4c2e0", "#1a2439", "#2b3957"], ["#ffb020", "#1f203b", "#523342"],
  ["#4aa8ff", "#142a4c", "#1a4a78"], ["#ff5d73", "#1f1b3d", "#561f55"], ["#b48cff", "#1c1f4a", "#382979"],
];

export default function AchPreview({ achKey, icon, title, desc, xp, point, small = false }: { achKey: string; icon: string; title: string; desc: string; xp: number; point: number; small?: boolean }) {
  const diff = Number(diffOf(achKey)) || 0;
  const [c, r0, r2] = TONES[diff] || TONES[0];
  const n = (v: number) => (Number(v) || 0).toLocaleString();
  return (
    <div className="mx-auto w-full max-w-[348px] overflow-hidden rounded-xl bg-[#17223b] text-white">
      <div className={`relative grid place-items-center ${small ? "h-[112px]" : "h-[196px]"}`} style={{ background: `linear-gradient(to top, ${r2} 0%, ${r0} 58%, #17223b 92%)` }}>
        {icon ? <ArtIcon k={icon} size={small ? 72 : 144} /> : <span aria-hidden className={`rounded-xl bg-white/[0.05] ${small ? "h-[72px] w-[72px]" : "h-[144px] w-[144px]"}`} />}
        <i aria-hidden className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: c }} />
      </div>
      <div className={small ? "px-6 pt-3.5 pb-4" : "px-7 pt-[18px] pb-6"}>
        {diff > 0 && <p className="text-[13px] font-black leading-4" style={{ color: c }}>{ACH_DIFF_LABEL[diff]}</p>}
        <p className={`mt-1 font-black ${small ? "text-[20px] leading-[26px]" : "text-[24px] leading-[30px]"} tracking-[-0.02em] ${WRAP} ${title ? "" : "text-white/30"}`}>{title || "이름"}</p>
        <p className={`mt-1.5 text-[13.5px] font-bold leading-[19px] ${WRAP} ${desc ? "text-[#b4c2e0]" : "text-white/30"}`}>{desc || "설명"}</p>
        {(xp > 0 || point > 0) && (
          <p className={`${small ? "mt-3" : "mt-[18px]"} flex min-h-[38px] items-center justify-between gap-3 border-y border-[#1f2d4c] text-[13px] font-black`}>
            <span className="text-[#9fb0d0]">보상</span>
            <span className="flex flex-wrap justify-end gap-x-2.5 tabular-nums">{xp > 0 && <b className="font-black">+{n(xp)} XP</b>}{point > 0 && <b className="font-black text-[#5fe0c4]">+{n(point)} 빙옥</b>}</span>
          </p>
        )}
      </div>
    </div>
  );
}
