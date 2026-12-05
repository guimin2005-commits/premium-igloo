"use client";

// 📌 유물 꾸미기 창(2026-11-02 운영자 시안 합격 "좋다" · 주사위 단추 추가) — 인벤토리 꾸미기에서 「사건의 지평선」 [커스텀] 으로 그 자리에 연다
//    배지 창(Inventory.js BadgeWindow)과 같은 판: 먹 #131313 · 옅은 격자 · 고른 코어 색 번짐 · 홈 칸 · 흰 알약 단추
//    PC: 왼쪽 미리보기 카드(글자 없음 · 움직임 + 이어지는 연출) · 오른쪽 위 탭 「커스텀 | 옷장」 · 커스텀 = 코어 색 칸 넷 + 줄 다섯(라벨 옆 고른 이름 · 칸엔 번호만) · 오른쪽 아래 [초기화] [주사위] [적용]
//    폰: 바닥 창 — 미리보기 240 · 코어 색 · 같은 폭 밑줄 탭 여섯(프로필 · 테두리 · 배경 · 레벨바 · 아이콘 · 옷장 — 탭 줄 안 움직임) · 아래 [초기화] [주사위] [적용]
//    한 묶음: 코어 색 하나 + 조각마다 1 · 2 · 3(「안 씀」 없음). 고르면 미리보기가 바로 바뀌고 「적용」 한 번에 저장(바뀐 게 없으면 꺼짐)
//    주사위 — 코어 색 · 조각 넷 · 아이콘을 무작위로 골라 미리보기에(저장은 「적용」)
//    📌 2026-11-03 「아이콘」 줄 — 대시보드 카드 단추 아이콘(1 궤도 · 2 파편 · 3 렌즈). 칸엔 인벤토리 아이콘이 그 모양으로 움직인다. 미리보기 카드에도 단추 아이콘 셋
//    📌 2026-11-13 운영자 추가 · 수정(시안 .claude/mockups/season3/relicwin3.mjs B 합격 "옷장 칸 따로 있는 게 좋네")
//      · 아이콘 「기본」 삭제 — 궤도 · 파편 · 렌즈 셋만
//      · 옷장 — 탭 「옷장」에 카드 6칸(빈 칸 누르면 지금 미리보기 저장 · 찬 칸 누르면 미리보기로 불러옴(입기는 「적용」) · × 바로 비움). 저장은 계정(onCloset)
//      · 초기화 — 주사위 왼쪽 ↺: 미리보기를 기본(보이드 · 1 1 1 1 · 궤도)으로(저장은 「적용」)
//      · 전용 효과음(lib/relicSfxEngine — playRelicSfx): 칸 고르기 · 탭 tick, 주사위 dice, 옷장 저장 xp. 크기는 LEVEL 상단 바 ♪(모두 같은 효과음 크기)
//      · PC 칸 58 → 50(탭 줄이 들어가도 창 높이 그대로 — PC 창 세로 스크롤 0)
import { useEffect, useMemo, useRef, useState } from "react";
import RelicLayers from "./RelicLayers";
import { useFocusTrap } from "./usePresence";
import { CORE_KEYS, PIECES, NAMES2, RELIC_NAME, RELIC_CLOSET, coreName, coreColors, normPick, randomPick, samePick } from "@/lib/relic";
import { relicPieceThumb, relicCardThumb } from "@/lib/relic/thumb";
import { ICON_NAMES, relicIconSvg } from "@/lib/relic/icons";
import { playRelicSfx } from "@/lib/sfx";
import RelicIcon from "./RelicIcon";
import { ICON_PATHS } from "./Icons";

const SLOT_BG = "#0c0c0c";
const slotShadow = (on) => `${on ? "0 0 0 2px #ffffff" : "0 0 0 1px #262626"}, inset 2px 2px 0 rgba(0,0,0,0.55), inset -1px -1px 0 rgba(255,255,255,0.06)`;
const FOCUS = "outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70";
// 줄 — 카드 조각 넷 + 아이콘(1~3)
const ROWS = [...PIECES, ["icon", "아이콘"]];
const TAB = { frame: "프로필", border: "테두리", bg: "배경", bar: "레벨바", icon: "아이콘", closet: "옷장" };
const OPTS = [1, 2, 3];
const nameOf = (p, v) => (p === "icon" ? ICON_NAMES[v] : NAMES2[p][v - 1]);
// 미리보기 카드 단추 아이콘 — 실제 카드(PC 378 × 649)의 단추 줄 자리를 360 × 556 판 비율로: 가로 0.216 · 0.5 · 0.784, 레벨바 가운데에서 76 아래
const PREVIEW_ICONS = [["bag", 78], ["star", 180], ["bolt", 282]], PREVIEW_ICON_Y = 339 + 76;
// 예전 값(아이콘 0)이 들어와도 — 카드와 같은 선 아이콘
const LineIcon = ({ kind }) => (
  <svg viewBox="0 0 24 24" className="block w-6 h-6 text-white/55" fill="none" stroke="currentColor" strokeWidth="1.8"><path d={ICON_PATHS[kind]} strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const glowOf = (core) => { const n = parseInt(coreColors(core).p2.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},0.24)`; };

// 미리보기 카드 — 360 × 556 판을 w 폭으로 줄여(인벤토리 무대 카드와 같은 자리 · 사진 (76, 76) 지름 68)
function PreviewCard({ pick, w, image, name }) {
  const k = w / 360;
  return (
    <div className="relative overflow-hidden shrink-0" style={{ width: w, height: Math.round(556 * k), borderRadius: 24 * k, boxShadow: "0 0 0 1px rgba(255,255,255,0.12), 0 18px 40px -18px rgba(0,0,0,0.85)" }}>
      <div className="absolute left-0 top-0 overflow-hidden" style={{ width: 360, height: 556, transform: `scale(${k})`, transformOrigin: "0 0", background: "#06050a" }}>
        <RelicLayers pick={pick} preview />
        <div className="absolute flex items-center justify-center" style={{ left: 42, top: 42, width: 68, height: 68, zIndex: 5 }}>
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" draggable={false} className="rounded-full object-cover" style={{ width: 68, height: 68 }} />
          ) : (
            <span className="rounded-full bg-white/10 flex items-center justify-center text-2xl font-black text-white/60" style={{ width: 68, height: 68 }}>{(name || "?").slice(0, 1)}</span>
          )}
        </div>
        {PREVIEW_ICONS.map(([kind, x], i) => (
          <span key={kind} aria-hidden className="absolute" style={{ left: x - 12, top: PREVIEW_ICON_Y - 12, zIndex: 5 }}>
            {pick.icon ? <RelicIcon kind={kind} style={pick.icon} core={pick.core} i={i} /> : <LineIcon kind={kind} />}
          </span>
        ))}
      </div>
    </div>
  );
}
// 옷장 칸 그림 — 멈춘 작은 카드(lib/relic/thumb) + 단추 아이콘 셋(멈춘 한 장). 폭은 칸에 맞춰 늘어난다(판 비율 360 : 556)
function ClosetCard({ pick }) {
  const [url, setUrl] = useState("");
  const key = JSON.stringify(pick);
  useEffect(() => { setUrl(relicCardThumb(pick, 140)); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span aria-hidden className="absolute inset-0 pointer-events-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt="" draggable={false} className="absolute inset-0 w-full h-full" />}
      <svg viewBox="0 0 360 556" className="absolute inset-0 w-full h-full overflow-visible">
        {PREVIEW_ICONS.map(([kind, x], i) => (
          <svg key={kind} x={x - 24} y={PREVIEW_ICON_Y - 24} width="48" height="48" viewBox="-24 -24 48 48" overflow="visible" dangerouslySetInnerHTML={{ __html: relicIconSvg(kind, pick.icon, pick.core, 0.3, i) }} />
        ))}
      </svg>
    </span>
  );
}
// 📌 2026-11-14 주사위 움직임 — 누르면 주사위가 네 칸 계단으로 한 바퀴(도트 결), 바뀐 칸(코어 색 · 조각 · 아이콘)만 흰 덮개가 세 칸으로 짧게 깜빡. 움직임 줄이기면 없음
const RELIC_CSS = `
@keyframes relicDice { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
.relic-dice-roll { animation: relicDice .32s steps(4, end); }
@keyframes relicBlink { from { opacity: .5; } to { opacity: 0; } }
.relic-blink { animation: relicBlink .3s steps(3, end) forwards; }
@media (prefers-reduced-motion: reduce) { .relic-dice-roll { animation: none; } .relic-blink { display: none; } }
`;
const Dice = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8">
    <rect x="4" y="4" width="16" height="16" rx="3.5" />
    <circle cx="9" cy="9" r="1.2" fill="currentColor" stroke="none" /><circle cx="15" cy="15" r="1.2" fill="currentColor" stroke="none" /><circle cx="15" cy="9" r="1.2" fill="currentColor" stroke="none" /><circle cx="9" cy="15" r="1.2" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);
const Reset = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" /><path d="M4.5 4.5v4h4" />
  </svg>
);
const Plus = ({ z = 20 }) => (
  <svg aria-hidden viewBox="0 0 24 24" width={z} height={z} fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="2" strokeLinecap="round"><path d="M12 6v12M6 12h12" /></svg>
);

// closet — 옷장 칸(RELIC_CLOSET 개 · 빈 칸 null) · onCloset(칸, 모습 | null) → 성공하면 true · onSay(글, 종류) — 공용 토스트(ok 성공 · info 그 밖)
// leaving — 닫히는 0.22s 동안 그려 둔다(가방 · 배지 창과 같은 닫힘 — PopShell 의 pop-anim · pop-out)
export default function RelicWindow({ cur, closet = [], onClose, onSave, onCloset, onSay, busy = false, image = "", name = "", leaving = false }) {
  const [draft, setDraft] = useState(() => normPick(cur));
  const [tab, setTab] = useState("frame"); // 폰 탭(조각 넷 · 아이콘 · 옷장)
  const [pcTab, setPcTab] = useState("custom"); // PC 탭(커스텀 · 옷장)
  const [closetBusy, setClosetBusy] = useState(-1);
  // 주사위 — n: 굴린 횟수(주사위 아이콘 · 깜빡 덮개를 새로 그려 움직임을 다시 건다) · keys: 이번에 바뀐 줄(core · 조각 · icon)
  const [rolled, setRolled] = useState({ n: 0, keys: [] });
  const saved = normPick(cur), dirty = !samePick(draft, saved);
  const slots = Array.from({ length: RELIC_CLOSET }, (_, i) => closet?.[i] || null);
  const closeRef = useRef(null);
  const panelRef = useRef(null);
  // 📌 Tab 은 이 창 안에서만(가방 위 맨 위 창) · 닫히면 연 단추([커스텀])로 돌려준다(useFocusTrap). 아래 포커스보다 먼저 걸어 연 단추를 기억한다
  useFocusTrap(panelRef, !leaving);
  // 열리면 닫기 단추에 포커스 · Esc 는 이 창만(뒤 가방까지 가지 않게)
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (leaving) return undefined;
    const onKey = (e) => { if (e.key !== "Escape") return; e.stopPropagation(); onClose(); };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose, leaving]);
  // 고르기 칸 그림 — 코어 색 · 조각 · 번호마다 한 장(조각만 그린다 — 다른 조각과 상관없다)
  const thumbs = useMemo(() => {
    if (typeof document === "undefined") return {};
    const out = {};
    for (const [p] of PIECES) out[p] = OPTS.map((n) => relicPieceThumb({ core: draft.core, frame: 1, border: 1, bg: 1, bar: 1, [p]: n }, p));
    return out;
  }, [draft.core]);
  // 손으로 고르면 주사위 깜빡 표시는 거둔다(새로 고른 칸이 다시 깜빡이지 않게)
  const tick = () => { playRelicSfx("tick"); setRolled((r) => (r.keys.length ? { n: r.n, keys: [] } : r)); };
  const pickPiece = (p, n) => { if (draft[p] === n) return; setDraft((d) => ({ ...d, [p]: n })); tick(); };
  const pickCore = (k) => { if (draft.core === k) return; setDraft((d) => ({ ...d, core: k })); tick(); };
  const roll = () => {
    const next = randomPick(draft);
    const keys = ["core", ...ROWS.map(([p]) => p)].filter((k) => next[k] !== draft[k]);
    setDraft(next);
    setRolled((r) => ({ n: r.n + 1, keys }));
    playRelicSfx("dice");
  };
  const reset = () => { const d = normPick(null); if (samePick(draft, d)) return; setDraft(d); tick(); onSay?.("기본 모습으로 되돌렸습니다", "info"); };
  const apply = async () => { if (!dirty || busy) return; await onSave(draft); };
  // 옷장 — 빈 칸: 지금 미리보기 저장 · 찬 칸: 미리보기로 불러옴 · ×: 비움
  const toCloset = async (i, pick) => {
    if (closetBusy >= 0 || !onCloset) return;
    setClosetBusy(i);
    const ok = await onCloset(i, pick).finally(() => setClosetBusy(-1));
    if (!ok) return;
    if (pick) { playRelicSfx("xp"); onSay?.("옷장에 저장했습니다", "ok"); } else { tick(); onSay?.("옷장에서 지웠습니다", "ok"); }
  };
  const loadSlot = (i) => { const p = slots[i]; if (!p || samePick(draft, p)) return; setDraft(normPick(p)); tick(); };
  const goTab = (t) => { if (t === tab) return; setTab(t); tick(); };
  const goPcTab = (t) => { if (t === pcTab) return; setPcTab(t); tick(); };

  // 주사위로 바뀐 줄의 고른 칸 — 흰 덮개 한 장(굴릴 때마다 새로 그려 다시 깜빡)
  const blinkOn = (k) => (rolled.n > 0 && rolled.keys.includes(k) ? <span key={`blink-${rolled.n}`} aria-hidden className="relic-blink absolute inset-0 bg-white pointer-events-none"></span> : null);
  const swatches = (size) => (
    <div className="flex gap-2.5">
      {CORE_KEYS.map((k) => {
        const c = coreColors(k), on = draft.core === k;
        return (
          <button key={k} type="button" aria-pressed={on} aria-label={coreName(k)} title={coreName(k)} onClick={() => pickCore(k)}
            className={`relative shrink-0 flex items-center justify-center transition-[filter] ${on ? "" : "hover:brightness-125"} ${FOCUS}`}
            style={{ width: size, height: size, background: SLOT_BG, boxShadow: slotShadow(on) }}>
            <span aria-hidden className="block rounded-full" style={{ width: size / 2, height: size / 2, background: c.p3, boxShadow: `inset 0 0 0 2px ${c.p1}` }}></span>
            {on && blinkOn("core")}
          </button>
        );
      })}
    </div>
  );
  const tile = (p, n, size, full = false) => {
    const on = draft[p] === n;
    return (
      <button key={n} type="button" aria-pressed={on} aria-label={`${n} ${nameOf(p, n)}`} title={nameOf(p, n)} onClick={() => pickPiece(p, n)}
        className={`relative shrink-0 overflow-hidden transition-[filter] ${on ? "" : "hover:brightness-125"} ${full ? "aspect-square w-full" : ""} ${FOCUS}`}
        style={{ ...(full ? {} : { width: size, height: size }), background: SLOT_BG, boxShadow: slotShadow(on) }}>
        {p === "icon" ? (
          <span aria-hidden className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <RelicIcon kind="bag" style={n} core={draft.core} />
          </span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          thumbs[p]?.[n - 1] && <img src={thumbs[p][n - 1]} alt="" draggable={false} className="block w-full h-full pointer-events-none" />
        )}
        <span aria-hidden className={`absolute top-[5px] left-[7px] text-[10px] font-black leading-none tabular-nums pointer-events-none ${on ? "text-white" : "text-white/40"}`}>{n}</span>
        {on && blinkOn(p)}
      </button>
    );
  };
  // 옷장 칸 하나 — 칸 폭은 격자가 정한다(카드 비율)
  const closetSlot = (i, round) => {
    const p = slots[i], wait = closetBusy === i;
    if (!p) {
      return (
        <button key={i} type="button" onClick={() => toCloset(i, draft)} disabled={closetBusy >= 0} aria-label={`옷장 ${i + 1}에 지금 모습 저장`} title="지금 모습 저장"
          className={`relative w-full flex items-center justify-center transition-[filter] hover:brightness-150 disabled:opacity-60 ${FOCUS}`}
          style={{ aspectRatio: "360 / 556", borderRadius: round, background: SLOT_BG, boxShadow: slotShadow(false) }}>
          {wait ? <span className="w-4 h-4 rounded-full border-2 border-white/25 border-t-white/70 animate-spin"></span> : <Plus />}
        </button>
      );
    }
    const on = samePick(draft, p);
    return (
      <div key={i} className="relative group w-full" style={{ aspectRatio: "360 / 556" }}>
        <button type="button" onClick={() => loadSlot(i)} aria-pressed={on} aria-label={`옷장 ${i + 1} 불러오기`}
          className={`absolute inset-0 overflow-hidden transition-[filter] ${on ? "" : "hover:brightness-110"} ${FOCUS}`}
          style={{ borderRadius: round, background: SLOT_BG, boxShadow: slotShadow(on) }}>
          <ClosetCard pick={p} />
        </button>
        <button type="button" onClick={() => toCloset(i, null)} disabled={closetBusy >= 0} aria-label={`옷장 ${i + 1} 비우기`} title="비우기"
          className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-black/80 flex items-center justify-center shadow-[0_0_0_1px_rgba(255,255,255,0.3)] transition-opacity sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 ${FOCUS}`}>
          <svg aria-hidden viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
    );
  };
  const label = (head, val) => (
    <div className="flex items-baseline gap-2 h-[14px]">
      {head && <span className="text-[11px] font-bold leading-none text-white/45">{head}</span>}
      <span className="text-[12px] font-black leading-none text-white/90">{val}</span>
    </div>
  );
  const roundBtn = (cls) => `shrink-0 rounded-full border border-white/15 text-white/70 hover:text-white hover:border-white/35 transition-colors flex items-center justify-center ${FOCUS} ${cls}`;
  const btnReset = (cls) => (
    <button type="button" onClick={reset} aria-label="기본 모습으로 되돌리기" title="초기화" className={roundBtn(cls)}><Reset /></button>
  );
  const btnDice = (cls) => (
    <button type="button" onClick={roll} aria-label="무작위로 고르기" title="무작위" className={roundBtn(cls)}>
      <span key={rolled.n} className={`flex${rolled.n ? " relic-dice-roll" : ""}`}><Dice /></span>
    </button>
  );
  const btnApply = (cls) => (
    <button type="button" onClick={apply} disabled={!dirty || busy}
      className={`rounded-full bg-white text-[#131313] text-[12px] font-black transition-[opacity,background-color] hover:bg-white/90 disabled:opacity-35 disabled:hover:bg-white ${FOCUS} ${cls}`}>
      적용
    </button>
  );
  const tabBtn = (on, text, onClick, key) => (
    <button key={key} type="button" role="tab" aria-selected={on} onClick={onClick}
      className={`py-2.5 text-[11px] font-black text-center ${on ? "text-white shadow-[inset_0_-2px_0_#fff]" : "text-white/45 hover:text-white/70"} ${FOCUS}`}>
      {text}
    </button>
  );

  return (
    <div className={`fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-6${leaving ? " ux-out-bg" : ""}`} style={{ background: "rgba(0,0,0,0.45)" }} onClick={leaving ? undefined : onClose}>
      {/* 열림 tierIn · 닫힘 pop-out — PopShell 의 POP_CSS(가방이 열려 있는 동안 늘 실려 있다) */}
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label={RELIC_NAME} aria-busy={busy || undefined} onClick={(e) => e.stopPropagation()}
        className={`pop-anim${leaving ? " pop-out" : ""} relative w-full sm:w-auto sm:max-w-[940px] max-h-[92dvh] sm:max-h-[94vh] overflow-hidden rounded-t-2xl sm:rounded-2xl shadow-[0_40px_90px_-30px_rgba(0,0,0,0.8)] flex flex-col`}
        style={{ background: "#131313" }}>
        <style>{RELIC_CSS}</style>
        <div aria-hidden className="absolute inset-0 lux-grid-bg-dark opacity-60 pointer-events-none"></div>
        <div aria-hidden className="absolute -top-28 -right-16 w-72 h-72 blur-[100px] rounded-full pointer-events-none" style={{ background: glowOf(draft.core), transition: "background-color .5s ease" }}></div>
        <div aria-hidden className="sm:hidden relative z-10 flex justify-center pt-2.5"><span className="w-10 h-1 rounded-full bg-white/20"></span></div>

        {/* 머리 — 배지 창과 같은 문법(아이콘 · 제목 · 닫기) */}
        <div className="relative z-10 shrink-0 px-5 sm:px-7 pt-4 sm:pt-7 flex items-center justify-between gap-4">
          <div className="min-w-0 flex items-center gap-3">
            <svg aria-hidden viewBox="0 0 24 24" className="w-[22px] h-[22px] shrink-0 text-white/55" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="12" r="5" /><ellipse cx="12" cy="12" rx="10" ry="3.2" transform="rotate(-24 12 12)" />
            </svg>
            <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-none truncate">{RELIC_NAME}</h3>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="닫기"
            className="shrink-0 w-9 h-9 rounded-full border border-white/15 text-white/55 hover:text-white hover:border-white/35 transition-colors flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-white/60">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" /></svg>
          </button>
        </div>

        {/* PC */}
        <div className="hidden sm:flex relative z-10 gap-9 px-7 pt-6 pb-7">
          <PreviewCard pick={draft} w={360} image={image} name={name} />
          <div className="w-[488px] h-[556px] flex flex-col">
            <div role="tablist" className="w-[200px] grid grid-cols-2 shadow-[inset_0_-1px_0_rgba(255,255,255,0.08)]">
              {tabBtn(pcTab === "custom", "커스텀", () => goPcTab("custom"), "custom")}
              {tabBtn(pcTab === "closet", "옷장", () => goPcTab("closet"), "closet")}
            </div>
            {pcTab === "custom" ? (
              <>
                <div className="mt-4">
                  {label("코어 색", coreName(draft.core))}
                  <div className="mt-2">{swatches(40)}</div>
                </div>
                <div className="mt-3.5">
                  {ROWS.map(([p, head], j) => (
                    <div key={p} className={j ? "mt-2" : ""}>
                      {label(head, nameOf(p, draft[p]))}
                      <div className="mt-1.5 flex gap-2.5">{OPTS.map((n) => tile(p, n, 50))}</div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="mt-5 grid" style={{ gridTemplateColumns: "repeat(3, 132px)", gap: 14 }}>{slots.map((_, i) => closetSlot(i, 9))}</div>
            )}
            <div className="mt-auto flex items-center justify-end gap-2">
              {btnReset("w-10 h-10")}
              {btnDice("w-10 h-10")}
              {btnApply("h-10 px-7")}
            </div>
          </div>
        </div>

        {/* 폰 */}
        <div className="sm:hidden relative z-10 min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-5 pt-5">
          <div className="flex justify-center"><PreviewCard pick={draft} w={240} image={image} name={name} /></div>
          <div className="mt-6">
            {label("코어 색", coreName(draft.core))}
            <div className="mt-2">{swatches(40)}</div>
          </div>
          <div role="tablist" className="mt-5 grid grid-cols-6 shadow-[inset_0_-1px_0_rgba(255,255,255,0.08)]">
            {[...ROWS.map(([p]) => p), "closet"].map((p) => tabBtn(tab === p, TAB[p], () => goTab(p), p))}
          </div>
          {tab === "closet" ? (
            <div className="mt-4 grid pb-4" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>{slots.map((_, i) => closetSlot(i, 7))}</div>
          ) : (
            <>
              <div className="mt-3.5">{label("", nameOf(tab, draft[tab]))}</div>
              <div className="mt-2 grid grid-cols-3 gap-3 pb-4">{OPTS.map((n) => tile(tab, n, 0, true))}</div>
            </>
          )}
        </div>
        <div className="sm:hidden relative z-10 shrink-0 flex items-center gap-2 px-5 pt-3" style={{ paddingBottom: "max(20px, env(safe-area-inset-bottom))" }}>
          {btnReset("w-11 h-11")}
          {btnDice("w-11 h-11")}
          {btnApply("flex-1 h-11")}
        </div>
      </div>
    </div>
  );
}
