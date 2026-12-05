"use client";

import { useEffect, useRef, useState } from "react";
import { PET_NONE, petArtOf } from "@/lib/pets";

// 📌 인벤토리 「펫」 탭 화면(2026-11-07 운영자 "약간 배경도 있고 막 그래야해 아이템 창 느낌이 아니라" · 시안 .claude/mockups/pets/펫방-시안-PC-세로판 · 폰 "이대로 넣어").
//    장면에 고른 펫이 서 있고, 그 아래 이름 · 성장 막대 · 착용. 펫은 계속 늘어나므로("계속 추가 될텐데") 고르는 칸은
//    PC = 오른쪽 세로로 스크롤되는 판(3칸씩 — 가로 줄은 "컴퓨터로는 찾기 힘들지 않을깡?") · 폰 = 장면 아래 가로로 밀어 보는 줄.
//    장면 그림은 public/pets/scene-pc.png(110 × 82칸, 칸 7px) · scene-m.png(96 × 62칸, 칸 5px) — 칸 하나 = 1px, pixelated 로 키운다. 그림 도구 .claude/mockups/pets/src/room.mjs --export
//    바닥에 맞춰 아래 가운데에 붙인다(창이 낮으면 하늘이 잘린다). 펫 자리 수치는 그림의 발밑 그늘 자리와 같다.
//    단계 이름은 숫자만(lib/pets.js — 「아기 · 자람」 반려). 눈금 셋은 글자 없음
const ROOM_CSS = `
.pet-scene { background: #0a0f24 url(/pets/scene-m.png) center bottom / 480px 310px no-repeat; image-rendering: pixelated; height: 306px; }
.pet-stand { position: absolute; width: 120px; height: 120px; left: calc(50% - 60px); bottom: 75px; }
.pet-snow { position: absolute; left: 0; right: 0; top: 0; bottom: 120px; overflow: hidden; pointer-events: none; }
.pet-flake { position: absolute; top: -8px; width: 5px; height: 5px; background: #fff; animation: petFall var(--d) steps(48) var(--w) infinite; }
@media (min-width: 40rem) {
  .pet-scene { background-image: url(/pets/scene-pc.png); background-size: 770px 574px; height: auto; }
  .pet-stand { width: 168px; height: 168px; left: calc(50% - 42px); bottom: 133px; }
  .pet-snow { bottom: 196px; }
  .pet-flake { width: 7px; height: 7px; }
}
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
function Growth({ info }) {
  const st = Number(info?.stage) || 1;
  const fill = st >= 3 ? 100 : (st - 1) * 50 + (Number(info?.pct) || 0) / 2;
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[14px] font-black leading-none text-white">{info?.stageLabel}</span>
        <span className="text-[12px] font-extrabold leading-none text-white/55 tabular-nums whitespace-nowrap">
          {fmt(info?.growth)}{info?.next > 0 ? ` / ${fmt(info.next)}` : ""} XP
        </span>
      </div>
      <div aria-hidden className="relative mt-3 h-2 bg-white/[0.14]">
        {/* 📌 2026-11-14 채움은 폭이 0.3s 로 옮겨 간다(펫을 바꿔 고를 때 · 자랄 때). 움직임 줄이기면 바로 */}
        <div className="h-full bg-white transition-[width] duration-300 ease-out motion-reduce:transition-none" style={{ width: `${fill}%` }}></div>
        {[0, 50, 100].map((t, i) => (
          <span key={t} className={`absolute -top-1 w-[3px] h-4 ${i + 1 <= st ? "bg-white" : "bg-[#6b7080]"}`} style={{ left: t === 0 ? 0 : t === 100 ? "calc(100% - 3px)" : "calc(50% - 1.5px)" }}></span>
        ))}
      </div>
    </div>
  );
}

// 착용 점 — 화면을 연 뒤 새로 낀 펫에만 톡(ux-pop). 열 때 이미 낀 펫은 가만히(붙은 순간의 값을 쥐고 있다)
function WornDot({ pop }) {
  const [a] = useState(!!pop);
  return <span aria-hidden className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#e91e3f]${a ? " ux-pop" : ""}`}></span>;
}
// 고르는 칸 — 펫 그림만(이름은 위에 큰 글자로). 고른 칸은 흰 테, 착용 중은 빨간 점. 두 번 누르면 착용 · 해제
function PetSlot({ it, on, worn, name, size, onPick, onWear, pop = false }) {
  return (
    <button
      type="button"
      title={name}
      aria-label={name}
      aria-pressed={on}
      onClick={onPick}
      onDoubleClick={onWear}
      className={`relative shrink-0 flex items-center justify-center bg-[#0c0c0c] outline-none focus-visible:ring-2 focus-visible:ring-white/60 transition-colors ${on ? "border-2 border-white" : "border border-[#3a3f4d] hover:border-white/50"} w-[72px] h-[72px] sm:w-auto sm:h-auto sm:aspect-square`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={petArtOf(it.petKey)} alt="" width={size} height={size} className="block w-12 h-12 sm:w-[72px] sm:h-[72px]" />
      {worn && <WornDot pop={pop} />}
    </button>
  );
}

// rows: 「펫」 탭 칸(lib/inventory petKey · petInfo) · cur: 낀 펫 키 · busy: 저장 중 · onWear(키 | "none") · kindOf(it): 등급 알약 + 종류 · nameOf(it): 보일 이름
export default function PetRoom({ rows, cur, busy, onWear, onTone, kindOf, nameOf }) {
  // 착용 중인 펫이 맨 앞 — 탭을 열 때 한 번 정한다(착용을 눌러도 칸이 자리를 옮기지 않게)
  const [first] = useState(cur);
  const list = first ? [...rows.filter((it) => it.petKey === first), ...rows.filter((it) => it.petKey !== first)] : rows;
  const [pick, setPick] = useState("");
  const sel = list.find((it) => it.uid === pick) || list[0];
  // 📌 2026-11-14 착용 순간 — 장면의 펫이 한 번 더 폴짝(pet-hop 을 새로 건다) · 칸의 빨간 점은 톡. 화면을 연 직후 이미 낀 펫은 가만히
  const ready = useRef(false);
  useEffect(() => { ready.current = true; }, []);
  const [hop, setHop] = useState(0);
  const [lastCur, setLastCur] = useState(cur);
  if (lastCur !== cur) {
    setLastCur(cur);
    if (cur && cur !== PET_NONE && cur === sel?.petKey) setHop((n) => n + 1);
  }
  if (!sel) return null;
  const wornSel = sel.petKey === cur;
  const wear = (it) => { if (!busy) onWear?.(it.petKey === cur ? PET_NONE : it.petKey); };
  const pickIt = (it) => { if (it.uid !== sel.uid) { setPick(it.uid); onTone?.(); } };
  const btn = `h-11 rounded-full text-[13px] font-black flex items-center justify-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-60 ${
    wornSel ? "border border-white/25 hover:border-white/50 text-white" : "bg-white text-[#131313] hover:bg-white/90"
  }`;
  return (
    <div className="sm:h-full sm:flex bg-[#141414]">
      <style>{ROOM_CSS}</style>
      <div className="min-w-0 sm:flex-1 sm:flex sm:flex-col">
        {/* 장면 — 눈은 CSS 로 내린다 · 펫은 고를 때마다 한 번 폴짝 */}
        <div className="pet-scene relative overflow-hidden sm:flex-1 sm:min-h-0">
          <div aria-hidden className="pet-snow">
            {FLAKES.map(([x, w, d]) => <span key={x} className="pet-flake" style={{ left: `${x}%`, "--w": `-${w}s`, "--d": `${d}s` }}></span>)}
          </div>
          <div key={`${sel.petKey}-${hop}`} className="pet-stand pet-hop">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={petArtOf(sel.petKey)} alt={nameOf(sel)} className="pet-bob-big block w-full h-full" />
          </div>
        </div>
        {/* 이름 · 성장 · 착용 — PC 는 한 줄, 폰은 위아래 */}
        <div className="shrink-0 border-t border-white/10 px-5 sm:px-7 pt-4 pb-1 sm:py-0 sm:h-[104px] sm:flex sm:items-center sm:gap-7">
          <div className="min-w-0 sm:w-[190px] sm:shrink-0">
            {kindOf(sel)}
            <p className="mt-2 text-[21px] sm:text-[23px] font-black text-white leading-tight truncate">{nameOf(sel)}</p>
          </div>
          <div className="mt-3 sm:mt-0 min-w-0 sm:flex-1"><Growth info={sel.petInfo} /></div>
          <button type="button" disabled={busy} onClick={() => wear(sel)} className={`${btn} mt-4 sm:mt-0 w-full sm:w-[150px] sm:shrink-0`}>
            {wornSel ? "착용 해제" : "착용"}
          </button>
        </div>
      </div>
      {/* 고르는 칸 — PC 오른쪽 세로 판(안에서 스크롤) · 폰 가로로 밀어 보는 줄 */}
      <div className="sm:w-[340px] sm:shrink-0 sm:border-l border-white/10 sm:overflow-y-auto pop-scroll">
        <div className="flex gap-2 overflow-x-auto no-bar px-5 py-4 sm:grid sm:grid-cols-3 sm:gap-2.5 sm:overflow-visible sm:px-5 sm:py-5">
          {list.map((it) => (
            <PetSlot key={it.uid} it={it} name={nameOf(it)} size={72} on={it.uid === sel.uid} worn={it.petKey === cur} pop={ready.current} onPick={() => pickIt(it)} onWear={() => wear(it)} />
          ))}
        </div>
      </div>
    </div>
  );
}
