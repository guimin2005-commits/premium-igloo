"use client";

import { useEffect, useRef, useState } from "react";
import { PET_NONE, petArtOf } from "@/lib/pets";

// 📌 인벤토리 「펫」 탭 장면(2026-11-07 운영자 "약간 배경도 있고 막 그래야해 아이템 창 느낌이 아니라" · 시안 .claude/mockups/pets/펫방-시안-PC-세로판 · 폰 "이대로 넣어").
//    장면에 고른 펫이 서 있고, 그 아래 이름 · 성장 막대 · 착용. 고르는 칸은 다른 탭과 같은 목록(한 쪽씩 넘김) — 2026-12-21 새 인벤토리 창(InventoryWindow)에 맞춰 장면 · 성장만 여기 둔다.
//    장면 그림은 public/pets/scene-pc.png(110 × 82칸, 칸 7px) · scene-m.png(96 × 62칸, 칸 5px) — 칸 하나 = 1px, pixelated 로 키운다. 그림 도구 .claude/mockups/pets/src/room.mjs --export
//    바닥에 맞춰 아래 가운데에 붙인다(창이 낮으면 하늘이 잘린다). 펫 자리 수치는 그림의 발밑 그늘 자리와 같다.
//    단계 이름은 숫자만(lib/pets.js — 「아기 · 자람」 반려). 눈금 셋은 글자 없음
const ROOM_CSS = `
.pet-scene { position: absolute; z-index: 1; overflow: hidden; background: #0a0f24 url(/pets/scene-m.png) center bottom / 480px 310px no-repeat; image-rendering: pixelated; }
.pet-stand { position: absolute; width: 120px; height: 120px; left: calc(50% - 60px); bottom: 75px; }
.pet-snow { position: absolute; left: 0; right: 0; top: 0; bottom: 120px; overflow: hidden; pointer-events: none; }
.pet-flake { position: absolute; top: -8px; width: 5px; height: 5px; background: #fff; animation: petFall var(--d) steps(48) var(--w) infinite; }
.pet-scene.pc { background-image: url(/pets/scene-pc.png); background-size: 770px 574px; }
.pc .pet-stand { width: 168px; height: 168px; left: calc(50% - 42px); bottom: 133px; }
.pc .pet-snow { bottom: 196px; }
.pc .pet-flake { width: 7px; height: 7px; }
@keyframes petFall { to { transform: translateY(600px); } }
@keyframes petBobBig { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
@keyframes petHop { 0% { transform: translateY(0); } 40% { transform: translateY(-16px); } 100% { transform: translateY(0); } }
.pet-bob-big { animation: petBobBig 1.8s ease-in-out infinite; }
.pet-hop { animation: petHop .28s steps(5); }
@media (prefers-reduced-motion: reduce) { .pet-flake, .pet-bob-big, .pet-hop { animation: none; } .pet-flake { display: none; } }
`;
// 내리는 눈 — 자리 · 늦춤 · 빠르기(고정값 · 그릴 때마다 안 바뀐다)
const FLAKES = [[6, 0, 9], [14, 3.1, 11], [23, 1.2, 8], [31, 5.4, 10], [38, 2.3, 12], [47, 6.2, 9], [55, 0.8, 11], [62, 4.1, 8], [70, 2.9, 10], [78, 7.1, 12], [85, 1.7, 9], [93, 4.8, 11]];

const fmt = (n) => (Number(n) || 0).toLocaleString();

// 성장 막대 — 위 왼쪽 단계 숫자 · 오른쪽 XP, 눈금 셋(칸마다 한 단계). 지금 단계 안 비율을 눈금 사이에 채운다
export function PetGrowth({ info }) {
  const st = Number(info?.stage) || 1;
  const fill = st >= 3 ? 100 : (st - 1) * 50 + (Number(info?.pct) || 0) / 2;
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[14px] font-black leading-none text-[#fff4dc]">{info?.stageLabel}</span>
        <span className="text-[12px] font-extrabold leading-none text-[#9fb0d0] tabular-nums whitespace-nowrap">
          {fmt(info?.growth)}{info?.next > 0 ? ` / ${fmt(info.next)}` : ""} XP
        </span>
      </div>
      <div aria-hidden className="relative mt-3 h-2 bg-[#22304f]">
        {/* 📌 2026-11-14 채움은 폭이 0.3s 로 옮겨 간다(펫을 바꿔 고를 때 · 자랄 때). 움직임 줄이기면 바로 */}
        <div className="h-full bg-[#fff4dc] transition-[width] duration-300 ease-out motion-reduce:transition-none" style={{ width: `${fill}%` }}></div>
        {[0, 50, 100].map((t, i) => (
          <span key={t} className={`absolute -top-1 w-[3px] h-4 ${i + 1 <= st ? "bg-[#fff4dc]" : "bg-[#4a5d8a]"}`} style={{ left: t === 0 ? 0 : t === 100 ? "calc(100% - 3px)" : "calc(50% - 1.5px)" }}></span>
        ))}
      </div>
    </div>
  );
}

// 장면 — 눈은 CSS 로 내린다 · 펫은 고를 때마다 한 번 폴짝, 착용한 순간 한 번 더(화면을 연 직후 이미 낀 펫은 가만히)
export function PetScene({ petKey, name, cur, pc, style }) {
  const [hop, setHop] = useState(0);
  const last = useRef(cur);
  useEffect(() => {
    if (last.current === cur) return;
    last.current = cur;
    if (cur && cur !== PET_NONE && cur === petKey) setHop((n) => n + 1);
  }, [cur, petKey]);
  return (
    <div className={`pet-scene${pc ? " pc" : ""}`} style={style}>
      <style>{ROOM_CSS}</style>
      <div aria-hidden className="pet-snow">
        {FLAKES.map(([x, w, d]) => <span key={x} className="pet-flake" style={{ left: `${x}%`, "--w": `-${w}s`, "--d": `${d}s` }}></span>)}
      </div>
      {petKey && (
        <div key={`${petKey}-${hop}`} className="pet-stand pet-hop">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={petArtOf(petKey)} alt={name} className="pet-bob-big block w-full h-full" />
        </div>
      )}
    </div>
  );
}
