"use client";

// 📌 제재 창 머리의 「대상」 칸 — 이름 · ID 로 찾아 한 명을 고른다(GET /api/admin/users?q=). 서버를 나간 사람도 디스코드 ID 를 다 적으면 고를 수 있다
//    고르고 나면 이름 + ×. ↑ ↓ Enter 로도 고르고, Esc 는 목록만 닫는다
import { useEffect, useRef, useState } from "react";
import { sfxTick } from "../ui";
import type { Who } from "./bits";

type Hit = { userId: string; username?: string; displayName?: string; noXp?: boolean };
const SHOW = 6;
const nameOf = (h: Hit) => h.displayName || h.username || h.userId;

export default function TargetPick({ who, onPick, onClear }: { who: Who | null; onPick: (w: Who) => void; onClear: () => void }) {
  const [text, setText] = useState("");
  const [res, setRes] = useState<{ q: string; rows: Hit[]; failed?: boolean } | null>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const q = text.trim();
  useEffect(() => {
    if (!q) return;
    let alive = true;
    const t = setTimeout(() => {
      fetch(`/api/admin/users?q=${encodeURIComponent(q)}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => { if (alive) { setRes({ q, rows: Array.isArray(d?.data) ? d.data.slice(0, SHOW) : [], failed: !d?.success }); setAt(0); } })
        .catch(() => { if (alive) setRes({ q, rows: [], failed: true }); });
    }, 200);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);
  const rows = q && res ? res.rows : [];
  const show = open && !!q && !!res;
  const pick = (h: Hit) => {
    sfxTick();
    setText("");
    setOpen(false);
    onPick({ userId: h.userId, name: nameOf(h), username: h.username || "" });
  };
  const box = "relative w-full flex items-center h-11 rounded-[10px] border bg-white px-3.5";
  const cap = <span className="shrink-0 mr-2.5 text-[13px] font-bold text-[#8a8a8a]">대상</span>;

  if (who) {
    return (
      <div className={`${box} border-[#c4c4c4]`}>
        {cap}
        <b className="min-w-0 mr-auto text-[14px] font-extrabold leading-tight break-keep [overflow-wrap:anywhere]">{who.name}</b>
        <button type="button" aria-label="대상 다시 고르기" onClick={() => { sfxTick(); onClear(); setTimeout(() => input.current?.focus(), 0); }}
          className="shrink-0 -mr-2 inline-flex items-center justify-center w-9 h-9 text-[#8a8a8a] hover:text-[#131313] outline-none focus-visible:text-[#131313]">
          <svg aria-hidden viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
    );
  }
  return (
    <div className={`${box} border-[#c4c4c4] focus-within:border-[#131313] focus-within:ring-2 focus-within:ring-[#131313]/10`}>
      {cap}
      <input ref={input} autoFocus value={text} spellCheck={false} autoComplete="off" aria-label="대상" placeholder="이름 또는 ID" role="combobox" aria-expanded={show} aria-controls="sanction-target-list"
        onChange={(e) => { setText(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") { e.preventDefault(); if (show && res?.q === q && rows[at]) pick(rows[at]); }
          else if (e.key === "Escape" && show) { e.preventDefault(); setOpen(false); }
          else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && rows.length) { e.preventDefault(); setOpen(true); setAt((i) => (i + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length); }
        }}
        className="min-w-0 flex-1 h-full bg-transparent text-[14px] font-bold text-[#131313] outline-none placeholder:font-medium placeholder:text-[#a3a3a3]" />
      {show && (
        <ul id="sanction-target-list" role="listbox" className="absolute left-0 right-0 top-full mt-1.5 z-10 py-1.5 rounded-2xl border border-[#ededed] bg-white shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)]">
          {rows.map((h, i) => (
            <li key={h.userId} role="option" aria-selected={i === at}>
              <button type="button" tabIndex={-1} onPointerDown={(e) => e.preventDefault()} onPointerEnter={() => setAt(i)} onClick={() => pick(h)}
                className={`w-full min-h-10 px-3.5 py-1.5 flex flex-wrap items-baseline gap-x-2 text-left ${i === at ? "bg-[#f7f7f7]" : ""}`}>
                <b className="text-[14px] font-extrabold break-keep [overflow-wrap:anywhere]">{nameOf(h)}</b>
                {h.username && h.username !== h.displayName && <span className="text-[12px] font-semibold text-[#8a8a8a] [overflow-wrap:anywhere]">@{h.username}</span>}
                {h.noXp && <span className="ml-auto text-[12px] font-semibold text-[#8a8a8a]">XP 기록 없음</span>}
              </button>
            </li>
          ))}
          {!rows.length && <li className="px-3.5 py-2.5 text-[13px] font-bold text-[#8a8a8a]">{res?.failed ? "불러오지 못했습니다." : "찾는 유저가 없습니다."}</li>}
        </ul>
      )}
    </div>
  );
}
