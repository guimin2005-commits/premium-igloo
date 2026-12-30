"use client";

import { useEffect, useRef } from "react";
import { startPetRoam } from "../level/petRoam";

// 📌 펫 자리(2026-12-28 운영자 "카드 오른쪽 아래 ㄱ" → "한 자리에만 있으면 좀 그렇잖아 · 피드를 돌아댕기면") — 집은 프로필 카드 오른쪽 아래(PC 96 · 폰 72), 틈틈이 피드 쪽으로 나가 돌아다니다 돌아온다.
//    PetHome 은 카드 바로 뒤 높이 0 칸(카드가 overflow-hidden 이라 카드 밖)에, PetRoam 은 대시보드 격자 위에 겹친다. 움직임은 app/level/petRoam.js
//    그림은 public/pets(24칸 — 집 96 = 4배 · 다닐 때 48 = 2배). 움직임 줄이기면 집에 가만히 있는다
const PET_CSS = `
@keyframes petBob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2px); } }
@keyframes petWaddle { 0%, 100% { transform: rotate(-6deg); } 50% { transform: rotate(6deg) translateY(-1px); } }
[data-pet-home] img { animation: petBob 1.8s ease-in-out infinite; }
[data-pet-out], [data-pet-body], [data-pet-out] img { transform-origin: 50% 100%; }
[data-pet-walk] img { animation: petWaddle .42s steps(2, jump-none) infinite; }
@media (prefers-reduced-motion: reduce) { [data-pet-home] img { animation: none; } }
`;

const Art = ({ src }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={src} alt="" draggable={false} className="block w-full h-full max-w-none" />
);

export function PetHome({ pet, ref }) {
  if (!pet?.art) return null;
  return (
    <div aria-hidden className="relative z-30 h-0">
      <style>{PET_CSS}</style>
      <span ref={ref} data-pet-home className="absolute -bottom-[10px] -right-3 lg:-right-[26px] w-[72px] h-[72px] lg:w-24 lg:h-24 select-none cursor-pointer">
        <span data-pet-body className="block w-full h-full"><Art src={pet.art} /></span>
      </span>
    </div>
  );
}

// root: 대시보드 격자 ref · home: PetHome ref · rest: 쉬어야 할 때(창이 열림 · 카드가 없는 넓은 판) — 바로 집으로
export function PetRoam({ pet, root, home, rest = false }) {
  const layer = useRef(null), out = useRef(null), resting = useRef(rest);
  useEffect(() => { resting.current = rest; }, [rest]);
  const art = pet?.art || "";
  useEffect(() => {
    if (!art || !root.current || !home.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    return startPetRoam({ root: root.current, layer: layer.current, out: out.current, home: home.current, rest: () => resting.current });
  }, [art, root, home]);
  if (!art) return null;
  return (
    <div ref={layer} aria-hidden className="absolute inset-0 z-20 pointer-events-none">
      <span ref={out} data-pet-out className="absolute left-0 top-0 w-12 h-12 select-none cursor-pointer pointer-events-auto" style={{ visibility: "hidden" }}>
        <span data-pet-flip className="block w-full h-full"><span data-pet-body className="block w-full h-full"><Art src={art} /></span></span>
      </span>
    </div>
  );
}
