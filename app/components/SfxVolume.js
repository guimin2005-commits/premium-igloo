"use client";

// 📌 효과음 크기(2026-11-13 운영자 "효과음 수치 조절 가능한 기능을 넣으라구" — 모두에게, 대시보드에서) — LEVEL 상단 바 알림 종 왼쪽 ♪
//    누르면 작은 창: 「효과음」 + 끄기 단추 + 10칸 막대(기본 7 = 예전 크기). 바꾸면 바로 들려 준다(짧은 소리). 이 기기에 기억(lib/sfx setSfx)
//    창은 알림 창과 같은 판(hdr-pop — LEVEL 우주 바탕이면 globals.css 가 어둡게 입힌다). 막대 색은 바탕을 보고 고른다
//    📌 2026-12-25 운영자 "효과음 말고도 아예 소리 설정이 가능한 부분을 만들어" → 「소리」 창에 「배경 음악」(lib/music) · 「효과음」(lib/sfx) 두 줄, 따로 조절 · 따로 끄기
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getSfx, setSfx, subscribeSfx, playTone, SFX_STEPS } from "@/lib/sfx";
import { getMusic, setMusic, subscribeMusic, musicTaste } from "@/lib/music";
import { levelBgmPlaying } from "@/lib/levelBgm";
import { railPopStyle } from "@/lib/foldMedia";

const NOTE = "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z";

const SPEAKER = "M11 5 6 9H3v6h3l5 4V5Z";
// 한 줄 — 끄기 단추 · 이름 · 10칸 막대. s = { vol, off }, onSet = 값 바꾸기, hear = 바뀐 크기로 한 번 들려주기
function Line({ name, s, onSet, hear, C, music = false }) {
  const drag = useRef(false);
  const pick = (v) => {
    const n = Math.max(1, Math.min(SFX_STEPS, v));
    if (n === s.vol && !s.off) return;
    onSet({ vol: n, off: false });
    hear();
  };
  const fromX = (e) => { const r = e.currentTarget.getBoundingClientRect(); pick(Math.ceil(((e.clientX - r.left) / Math.max(1, r.width)) * SFX_STEPS)); };
  const mute = () => { onSet({ off: !s.off }); if (s.off) hear(); else if (music) playTone(440, 0.06, "sine", 0.03); };
  return (
    <div className="flex items-center gap-3 h-9">
      <button type="button" onClick={mute} aria-label={`${name} ${s.off ? "켜기" : "끄기"}`} aria-pressed={!s.off}
        className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40"
        style={{ boxShadow: `inset 0 0 0 1px ${C.ring}`, color: s.off ? C.dim : C.ink }}>
        <svg aria-hidden viewBox="0 0 24 24" width={music ? 16 : 17} height={music ? 16 : 17} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d={music ? NOTE : SPEAKER} />
          {music ? s.off && <path d="M3 3l18 18" /> : s.off ? <path d="M16 9l5 6M21 9l-5 6" /> : <><path d="M16.5 9a4 4 0 0 1 0 6" /><path d="M19 6.5a7.5 7.5 0 0 1 0 11" /></>}
        </svg>
      </button>
      <span className="text-[13px] leading-[20px] font-bold whitespace-nowrap" style={{ color: s.off ? C.dim : C.ink }}>{name}</span>
      <span role="slider" tabIndex={0} aria-label={`${name} 크기`} aria-valuemin={1} aria-valuemax={SFX_STEPS} aria-valuenow={s.vol}
        className="ml-auto flex items-end gap-[3px] h-6 py-0 cursor-pointer touch-none outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40 rounded-sm"
        onPointerDown={(e) => { drag.current = true; e.currentTarget.setPointerCapture?.(e.pointerId); fromX(e); }}
        onPointerMove={(e) => { if (drag.current) fromX(e); }}
        onPointerUp={() => { drag.current = false; }}
        onPointerCancel={() => { drag.current = false; }}
        onKeyDown={(e) => { const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0; if (d) { e.preventDefault(); pick(s.vol + d); } }}>
        {Array.from({ length: SFX_STEPS }, (_, i) => (
          <i key={i} className="block" style={{ width: 8, height: 6 + i * 2, background: !s.off && i < s.vol ? C.on : C.off, transition: "background-color .12s" }} />
        ))}
      </span>
    </div>
  );
}

// rail — 펼친 폴더블 세로 바 안 단추(바의 다른 칸과 같은 크기 · 창은 바 옆)
export default function SfxVolume({ light = true, scrolled = false, rail = false }) {
  const [open, setOpen] = useState(false);
  const [s, setS] = useState({ vol: 7, off: false });
  const [m, setM] = useState({ vol: 1, off: false });
  const [pos, setPos] = useState(null);
  const [dark, setDark] = useState(!light);
  const btnRef = useRef(null), panelRef = useRef(null);
  useEffect(() => { setS(getSfx()); return subscribeSfx(setS); }, []);
  useEffect(() => { setM(getMusic()); return subscribeMusic(setM); }, []);
  // 자리 — 알림 창과 같이(좁은 화면은 화면 폭에 맞춤)
  useEffect(() => {
    if (!open) return undefined;
    const update = () => {
      const r = btnRef.current?.getBoundingClientRect();
      if (r) setPos({ top: r.bottom + 10, right: Math.max(12, window.innerWidth - r.right), narrow: window.innerWidth < 640, side: railPopStyle(btnRef.current) });
    };
    update();
    setDark(!light || !!document.querySelector(".lv-space"));
    const away = (e) => { if (btnRef.current?.contains(e.target) || panelRef.current?.contains(e.target)) return; setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, { passive: true });
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { window.removeEventListener("resize", update); window.removeEventListener("scroll", update); document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open, light]);

  const hear = () => setTimeout(() => playTone(880, 0.07, "sine", 0.035), 30); // 바뀐 크기로 한 번
  const toggle = () => { setOpen((o) => !o); playTone(open ? 523 : 660, 0.06, "sine", 0.03); };
  const C = dark ? { on: "#ffffff", off: "rgba(255,255,255,0.14)", ring: "rgba(255,255,255,0.16)", ink: "#f2f2f4", dim: "rgba(255,255,255,0.4)" } : { on: "#131313", off: "#e6e6e6", ring: "#e6e6e6", ink: "#131313", dim: "#b5b5b5" };

  return (
    <div className={rail ? "flex flex-col" : "relative flex items-center"}>
      <button ref={btnRef} type="button" onClick={toggle} aria-label="소리 설정" aria-expanded={open} title="소리"
        className={rail
          ? `flex items-center justify-center py-3 rounded-full transition-all active:scale-95 outline-none ${open ? "text-[#e91e3f] bg-[#e91e3f]/[0.1]" : light ? "text-[#8a8a8a] hover:text-[#131313]" : "text-gray-500 hover:text-white"}`
          : `relative transition-[padding,color] duration-500 ease-out outline-none focus:outline-none ${open ? "text-[#e91e3f]" : light ? "text-[#5a5a5a] hover:text-[#131313]" : "text-gray-400 hover:text-white"} ${scrolled ? "p-1.5" : "p-2"}`}>
        <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={`transition-all duration-500 ${rail ? "w-5 h-5" : scrolled ? "w-[18px] h-[18px]" : "w-5 h-5"}`}>
          <path d={NOTE} strokeLinecap="round" strokeLinejoin="round" />
          {s.off && m.off && <path d="M3 3l18 18" strokeLinecap="round" />}
        </svg>
      </button>
      {open && pos && createPortal(
        <div ref={panelRef} role="dialog" aria-label="소리 설정"
          style={pos.side || (pos.narrow ? { position: "fixed", top: pos.top, left: 12, right: 12, zIndex: 45 } : { position: "fixed", top: pos.top, right: pos.right, zIndex: 45 })}
          className={`hdr-pop ${pos.side ? "w-[264px]" : "sm:w-[264px]"} rounded-2xl border overflow-hidden overlay-in backdrop-blur-xl ${light ? "bg-white/95 border-[#ededed] shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)]" : "bg-[#141414]/90 border-white/[0.08] shadow-[0_28px_56px_-28px_rgba(0,0,0,0.8)]"}`}>
          <div className={`px-5 h-12 flex items-center border-b ${light ? "border-[#ededed]" : "border-white/[0.07]"}`}>
            <span className="text-[14px] font-black" style={{ color: C.ink }}>소리</span>
          </div>
          <div className="px-5 pt-3 pb-4">
            <Line name="배경 음악" music s={m} onSet={setMusic} hear={() => { if (!levelBgmPlaying()) musicTaste(); }} C={C} />
            <div className="mt-1.5"><Line name="효과음" s={s} onSet={setSfx} hear={hear} C={C} /></div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
