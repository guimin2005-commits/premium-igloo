"use client";

// 📌 유물 꾸미기 창(2026-11-02 운영자 시안 합격 "좋다" · 주사위 단추 추가) — 인벤토리 꾸미기에서 「사건의 지평선」 [커스텀] 으로 그 자리에 연다
// 📌 2026-12-21 새 인벤토리와 한 벌로 다시 짬(운영자 "커스텀 창 ui 안 바꼈다잉") — 틀 · 탭 · 단추 모양은 InventoryWindow.js 의 iv- 묶음 그대로
//    PC 980 × 700: 왼쪽 반 = 떠다니는 미리보기 카드(바닥은 고른 코어 색) · 오른쪽 반 = 코어 색 + 줄 다섯(왼쪽 이름 · 오른쪽 칸 셋), 아래 [초기화] [주사위] [적용]
//    폰: 왼쪽 카드 | 오른쪽 코어 색 + 단추, 아래 줄 다섯 — 한 화면에 다 보인다(창 안 스크롤 없음). 위 탭 「커스텀 | 옷장」은 PC 와 같다
//    한 묶음: 코어 색 하나 + 조각마다 1 · 2 · 3(「안 씀」 없음). 고르면 미리보기가 바로 바뀌고 「적용」 한 번에 저장(바뀐 게 없으면 꺼짐)
//    주사위 — 코어 색 · 조각 넷 · 아이콘을 무작위로 골라 미리보기에(저장은 「적용」)
//    📌 2026-11-03 「아이콘」 줄 — 대시보드 카드 단추 아이콘(1 궤도 · 2 파편 · 3 렌즈). 칸엔 인벤토리 아이콘이 그 모양으로 움직인다. 미리보기 카드에도 단추 아이콘 셋
//    📌 2026-12-30 운영자 "개별 아이콘 지정" — 「아이콘」 탭: 묶음 여섯 줄 × 단추 넷. 아이콘을 누르면 그 단추만, 묶음 이름을 누르면 한 벌로. 커스텀 탭은 코어 색 + 조각 넷
//    📌 2026-11-13 운영자 추가 · 수정(시안 .claude/mockups/season3/relicwin3.mjs B 합격 "옷장 칸 따로 있는 게 좋네")
//      · 아이콘 「기본」 삭제 — 궤도 · 파편 · 렌즈 셋만
//      · 옷장 — 탭 「옷장」에 카드 6칸(빈 칸 누르면 지금 미리보기 저장 · 찬 칸 누르면 미리보기로 불러옴(입기는 「적용」) · × 바로 비움). 저장은 계정(onCloset)
//      · 초기화 — 주사위 왼쪽 ↺: 미리보기를 기본(보이드 · 1 1 1 1 · 궤도)으로(저장은 「적용」)
//      · 전용 효과음(lib/relicSfxEngine — playRelicSfx): 칸 고르기 · 탭 tick, 주사위 dice, 옷장 저장 xp. 크기는 LEVEL 상단 바 ♪(모두 같은 효과음 크기)
import { useEffect, useRef, useState } from "react";
import RelicLayers from "./RelicLayers";
import { useFocusTrap } from "./usePresence";
import { CORE_KEYS, PIECES, NAMES2, RELIC_NAME, RELIC_CLOSET, coreName, coreColors, normPick, randomPick, samePick, relicOut, relicIconOf } from "@/lib/relic";
import { useRelicThumb } from "./relicThumbs";
import { ICON_NAMES, ICON_SETS, ICON_FRAMES, ICON_PITCH, ICON_STILL, iconSheetOf, iconRowOf } from "@/lib/relic/icons";
import { playRelicSfx } from "@/lib/sfx";
import RelicIcon from "./RelicIcon";
import { useInvFit } from "./InventoryWindow";
import { ACHIEVEMENTS_LIVE } from "@/lib/wip";

// 줄 — 카드 조각 넷(1~3). 단추 아이콘은 「아이콘」 탭에서 단추마다 따로(2026-12-30)
const ROWS = PIECES;
const OPTS = [1, 2, 3];
const nameOf = (p, v) => NAMES2[p][v - 1];
const BTN_NAMES = { bag: "인벤토리", star: "시즌 패스", bolt: "강화", trophy: "업적" };
// 미리보기 카드 단추 아이콘 — 실제 카드(PC 378 × 649)의 단추 줄 자리를 360 × 556 판 비율로: 가로 0.216 · 0.5 · 0.784, 레벨바 가운데에서 76 아래
// 📌 2026-12-21 업적이 열린 곳은 넷 — 인벤토리 카드(Inventory.js CARD_ICONS)와 같은 자리(운영자 "꾸미기 예시에 업적이 추가 안 되어 있다")
const PREVIEW_ICONS = ACHIEVEMENTS_LIVE ? [["bag", 66], ["star", 142], ["bolt", 218], ["trophy", 294]] : [["bag", 78], ["star", 180], ["bolt", 282]], PREVIEW_ICON_Y = 339 + 76;
const ICON_BTNS = PREVIEW_ICONS.map(([k]) => k); // 고를 수 있는 단추(업적이 닫힌 곳은 셋)
// 미리보기 카드 — 360 × 556 판을 w 폭으로 줄여(인벤토리 무대 카드와 같은 자리 · 사진 (76, 76) 지름 68)
function PreviewCard({ pick, w, image, name }) {
  const k = w / 360, out = relicOut(pick); // out: 카드 밖으로 나오는 테두리(렌즈 테 · 지평선 잠식) — 자르지 않고 바탕 · 얇은 테를 비운다
  return (
    <div className={`relative shrink-0 ${out ? "" : "overflow-hidden"}`} style={{ width: w, height: Math.round(556 * k), borderRadius: 24 * k, boxShadow: `${out ? "" : "0 0 0 1px rgba(255,255,255,0.12), "}0 24px 44px -18px rgba(0,0,0,0.75)` }}>
      <div className={`absolute left-0 top-0 ${out ? "" : "overflow-hidden"}`} style={{ width: 360, height: 556, transform: `scale(${k})`, transformOrigin: "0 0", background: out ? undefined : "#06050a" }}>
        <RelicLayers pick={pick} preview />
        <div className="absolute flex items-center justify-center" style={{ left: 42, top: 42, width: 68, height: 68, zIndex: 5 }}>
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" draggable={false} className="rounded-full object-cover" style={{ width: 68, height: 68 }} />
          ) : (
            <span className="rounded-full bg-white/10 flex items-center justify-center text-2xl font-black text-white/60" style={{ width: 68, height: 68 }}>{(name || "?").slice(0, 1)}</span>
          )}
        </div>
        {PREVIEW_ICONS.map(([kind, x]) => (
          <span key={kind} aria-hidden className="absolute" style={{ left: x - 12, top: PREVIEW_ICON_Y - 12, zIndex: 5 }}>
            <RelicIcon kind={kind} style={relicIconOf(pick, kind)} core={pick.core} />
          </span>
        ))}
      </div>
    </div>
  );
}
// 고르기 칸 그림 — 코어 색 · 조각 · 번호마다 한 장(조각만 그린다 — 다른 조각과 상관없다)
function PieceImg({ core, p, n }) {
  const url = useRelicThumb({ core, frame: 1, border: 1, bg: 1, bar: 1, [p]: n }, p, 160);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt="" draggable={false} /> : null;
}
// 옷장 칸 그림 — 멈춘 작은 카드(lib/relic/thumb) + 단추 아이콘(멈춘 한 장). 폭은 칸에 맞춰 늘어난다(판 비율 360 : 556)
function ClosetCard({ pick }) {
  const url = useRelicThumb(pick, null, 140);
  return (
    <span aria-hidden className="absolute inset-0 pointer-events-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt="" draggable={false} className="absolute inset-0 w-full h-full" />}
      <svg viewBox="0 0 360 556" className="absolute inset-0 w-full h-full overflow-visible">
        {PREVIEW_ICONS.map(([kind, x]) => (
          <svg key={kind} x={x - 24} y={PREVIEW_ICON_Y - 24} width="48" height="48" viewBox="0 0 48 48" overflow="hidden">
            <image href={iconSheetOf(relicIconOf(pick, kind), pick.core)} x={-(ICON_STILL * ICON_PITCH + 1)} y={-(iconRowOf(kind) * ICON_PITCH + 1)} width={ICON_FRAMES * ICON_PITCH} height={4 * ICON_PITCH} style={{ imageRendering: "pixelated" }} />
          </svg>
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
.relic-blink { position: absolute; inset: 0; background: #fff; pointer-events: none; animation: relicBlink .3s steps(3, end) forwards; }
.iv button.iv-tab[aria-selected="true"] { color: #fff4dc; }
.rw-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.rw-l { min-width: 0; font-weight: 900; }
.rw-l span { display: block; font-size: 12.5px; line-height: 16px; color: #9fb0d0; white-space: nowrap; }
.rw-l b { display: block; margin-top: 2px; font-size: 16px; line-height: 21px; font-weight: 900; word-break: keep-all; }
.iv.m .rw-l span { font-size: 12px; line-height: 15px; }
.iv.m .rw-l b { margin-top: 1px; font-size: 14.5px; line-height: 19px; }
.rw-tiles { flex: none; display: flex; }
.rw-t { position: relative; flex: none; display: grid; place-items: center; overflow: hidden; border-radius: 11px; transition: filter .15s, transform .12s; touch-action: manipulation; }
.iv button.rw-t { background: #17223b; }
.rw-t:hover { filter: brightness(1.16); }
.rw-t:active { transform: scale(.95); }
.rw-t[aria-pressed="true"], .iv button.rw-t[aria-pressed="true"]:focus-visible { outline: 3px solid #fff4dc; outline-offset: 2px; }
.iv.m button.rw-t[aria-pressed="true"], .iv.m button.rw-t[aria-pressed="true"]:focus-visible { outline-width: 2.5px; outline-offset: 1.5px; }
.rw-t img { display: block; width: 100%; height: 100%; pointer-events: none; }
.rw-c { border-radius: 50%; }
.rw-ig { display: grid; align-items: center; }
.iv button.rw-set { width: 100%; border-radius: 11px; font-weight: 900; font-size: 16px; color: #c9d4ea; background: #111b30; transition: filter .15s, transform .12s; touch-action: manipulation; }
.iv.m button.rw-set { font-size: 14.5px; }
.iv button.rw-set:hover { filter: brightness(1.25); }
.rw-set:active { transform: scale(.96); }
.iv button.rw-set[aria-pressed="true"] { background: #fff4dc; color: #17223b; }
.rw-ig .rw-t { width: 100%; }
.rw-ig .rw-t .rl-ico { transition: transform .15s; }
@media (hover: hover) { .rw-ig .rw-t:hover .rl-ico { transform: scale(1.14); } }
.rw-slots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.iv.m .rw-slots { gap: 10px; }
.rw-s { position: relative; }
.iv button.rw-s1 { position: absolute; inset: 0; width: 100%; display: grid; place-items: center; border-radius: 11px; background: #17223b; transition: filter .15s, transform .12s; }
.iv button.rw-s1:hover { filter: brightness(1.16); }
.rw-s1:active { transform: scale(.97); }
.iv button.rw-s1.none { background: #111b30; color: #6f82ad; }
.rw-s1[aria-pressed="true"], .iv button.rw-s1[aria-pressed="true"]:focus-visible { outline: 3px solid #fff4dc; outline-offset: 2px; }
.rw-card { position: relative; display: block; overflow: hidden; border-radius: 9px; box-shadow: 0 10px 20px -8px rgba(0,0,0,.7); }
.iv button.rw-x { position: absolute; right: 6px; top: 6px; width: 24px; height: 24px; display: grid; place-items: center; border-radius: 50%; background: #2d406d; color: #fff4dc; }
.iv button.rw-x:hover { background: #3d548c; }
.rw-spin { width: 18px; height: 18px; border-radius: 50%; border: 2px solid rgba(255,244,220,.25); border-top-color: #fff4dc; animation: rwSpin .7s linear infinite; }
@keyframes rwSpin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .relic-dice-roll { animation: none; } .relic-blink { display: none; } .rw-t, .rw-s1 { transition: none; } }
`;
const Dice = () => (
  <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
    <rect x="4" y="4" width="16" height="16" rx="3.5" />
    <circle cx="9" cy="9" r="1.2" fill="currentColor" stroke="none" /><circle cx="15" cy="15" r="1.2" fill="currentColor" stroke="none" /><circle cx="15" cy="9" r="1.2" fill="currentColor" stroke="none" /><circle cx="9" cy="15" r="1.2" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);
const Reset = () => (
  <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" /><path d="M4.5 4.5v4h4" />
  </svg>
);
const Plus = () => (
  <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 6v12M6 12h12" /></svg>
);
const Cross = ({ z = 18, w = 2.4 }) => (
  <svg aria-hidden viewBox="0 0 24 24" width={z} height={z} fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
);

// closet — 옷장 칸(RELIC_CLOSET 개 · 빈 칸 null) · onCloset(칸, 모습 | null) → 성공하면 true · onSay(글, 종류) — 공용 토스트(ok 성공 · info 그 밖)
// leaving — 닫히는 0.22s 동안 그려 둔다(인벤토리 창과 같은 닫힘 — iv-win.out)
export default function RelicWindow({ cur, closet = [], onClose, onSave, onCloset, onSay, busy = false, image = "", name = "", leaving = false }) {
  const [draft, setDraft] = useState(() => normPick(cur));
  const [tab, setTab] = useState("custom"); // 커스텀 · 아이콘 · 옷장
  const fit = useInvFit();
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
  // 손으로 고르면 주사위 깜빡 표시는 거둔다(새로 고른 칸이 다시 깜빡이지 않게)
  const tick = () => { playRelicSfx("tick"); setRolled((r) => (r.keys.length ? { n: r.n, keys: [] } : r)); };
  const pickPiece = (p, n) => { if (draft[p] === n) return; setDraft((d) => ({ ...d, [p]: n })); tick(); };
  // 단추 아이콘 — 한 단추만 · 묶음 이름을 누르면 넷(보이는 단추 모두)을 그 묶음으로
  const setIcons = (kinds, n) => { if (kinds.every((k) => relicIconOf(draft, k) === n)) return; setDraft((d) => normPick({ ...d, icons: { ...d.icons, ...Object.fromEntries(kinds.map((k) => [k, n])) } })); tick(); };
  const pickCore = (k) => { if (draft.core === k) return; setDraft((d) => ({ ...d, core: k })); tick(); };
  const roll = () => {
    const next = randomPick(draft);
    const keys = [...["core", ...ROWS.map(([p]) => p)].filter((k) => next[k] !== draft[k]), ...ICON_BTNS.filter((k) => relicIconOf(next, k) !== relicIconOf(draft, k))];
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

  // 크기 — PC 는 980 × 700 판(작은 화면은 통째로 줄임), 폰은 인벤토리 바닥 창과 같은 크기
  const { pc, full } = fit;
  const z = pc ? Math.min(full ? 1.2 : 1, (fit.winW - (full ? 32 : 0)) / 980, (fit.winH * (full ? 0.96 : 1)) / 700) : fit.z;
  const W = pc ? 980 : fit.W, H = pc ? 700 : fit.H;
  const ch = pc ? 525 : Math.max(180, Math.min(300, H - 438)), cw = Math.round((ch * 360) / 556);
  const y0 = 94 + ch + 18; // 폰 — 카드 아래 줄이 시작하는 자리
  const rowH = pc ? 92 : Math.min(80, Math.floor((H - y0 - 12) / 4)), tileW = pc ? 76 : rowH - 11;
  const icoH = pc ? 78 : Math.min(66, Math.floor((H - y0 - 12) / ICON_SETS.length)), icoT = pc ? 68 : icoH - 8; // 「아이콘」 탭 — 묶음 여섯 줄
  const { p2 } = coreColors(draft.core);
  const ground = `linear-gradient(180deg, #17223b 0%, #151d38 46%, color-mix(in srgb, ${p2} 34%, #101831) 100%)`;

  // 주사위로 바뀐 줄의 고른 칸 — 흰 덮개 한 장(굴릴 때마다 새로 그려 다시 깜빡)
  const blinkOn = (k) => (rolled.n > 0 && rolled.keys.includes(k) ? <span key={`blink-${rolled.n}`} aria-hidden className="relic-blink"></span> : null);
  const label = (head, val) => <p className="rw-l"><span>{head}</span><b>{val}</b></p>;
  const swatches = (size) => CORE_KEYS.map((k) => {
    const c = coreColors(k), on = draft.core === k;
    return (
      <button key={k} type="button" aria-pressed={on} aria-label={coreName(k)} title={coreName(k)} onClick={() => pickCore(k)} className="rw-t rw-c"
        style={{ width: size, height: size, background: c.p3, boxShadow: `inset 0 0 0 ${Math.round(size * 0.13)}px ${c.p1}` }}>
        {on && blinkOn("core")}
      </button>
    );
  });
  const tile = (p, n) => {
    const on = draft[p] === n;
    return (
      <button key={n} type="button" aria-pressed={on} aria-label={`${n} ${nameOf(p, n)}`} title={nameOf(p, n)} onClick={() => pickPiece(p, n)} className="rw-t" style={{ width: tileW, height: tileW }}>
        <PieceImg core={draft.core} p={p} n={n} />
        {on && blinkOn(p)}
      </button>
    );
  };
  const gap = pc ? 14 : 12, tilesW = tileW * 3 + gap * 2;
  const rows = ROWS.map(([p, head]) => (
    <div key={p} className="rw-row" style={{ height: rowH }}>
      {label(head, nameOf(p, draft[p]))}
      <div className="rw-tiles" style={{ gap }}>{OPTS.map((n) => tile(p, n))}</div>
    </div>
  ));
  // 「아이콘」 탭 — 한 줄이 묶음 하나: 이름(누르면 한 벌로) + 단추 넷(누르면 그 단추만). 고른 칸 · 가리킨 칸만 움직인다
  const iconRows = ICON_SETS.map((n) => (
    <div key={n} className="rw-ig" style={{ height: icoH, gap: pc ? 12 : 9, gridTemplateColumns: `${pc ? 92 : 60}px repeat(${ICON_BTNS.length}, minmax(0, 1fr))` }}>
      <button type="button" aria-pressed={ICON_BTNS.every((k) => relicIconOf(draft, k) === n)} aria-label={`${ICON_NAMES[n]}로 모두 맞추기`} title="한 벌로 맞추기" onClick={() => setIcons(ICON_BTNS, n)} className="rw-set" style={{ height: icoT }}>{ICON_NAMES[n]}</button>
      {ICON_BTNS.map((k) => {
        const on = relicIconOf(draft, k) === n;
        return (
          <button key={k} type="button" aria-pressed={on} aria-label={`${BTN_NAMES[k]} ${ICON_NAMES[n]}`} title={BTN_NAMES[k]} onClick={() => setIcons([k], n)} className="rw-t" style={{ height: icoT }}>
            <span aria-hidden style={{ display: "block", pointerEvents: "none", transform: icoT < 46 ? `scale(${icoT / 48})` : undefined }}><RelicIcon kind={k} style={n} core={draft.core} quiet=".rw-t:not(:hover):not([aria-pressed='true'])" /></span>
            {on && blinkOn(k)}
          </button>
        );
      })}
    </div>
  ));
  // 옷장 칸 — 빈 칸: 지금 미리보기 저장 · 찬 칸: 불러옴 · ×: 비움
  const slotH = pc ? 228 : Math.min(172, Math.floor((H - y0 - 26) / 2));
  const closetSlot = (i) => {
    const p = slots[i], on = !!p && samePick(draft, p), h = slotH - (pc ? 34 : 24);
    return (
      <div key={i} className="rw-s" style={{ height: slotH }}>
        <button type="button" onClick={() => (p ? loadSlot(i) : toCloset(i, draft))} disabled={!p && closetBusy >= 0} aria-pressed={p ? on : undefined}
          aria-label={p ? `옷장 ${i + 1} 불러오기` : `옷장 ${i + 1}에 지금 모습 저장`} title={p ? undefined : "지금 모습 저장"} className={`rw-s1${p ? "" : " none"}`}>
          {closetBusy === i ? <span className="rw-spin"></span> : p ? <span className="rw-card" style={{ height: h, width: Math.round((h * 360) / 556), boxShadow: relicOut(p) ? "none" : undefined }}><ClosetCard pick={p} /></span> : <Plus />}
        </button>
        {p && <button type="button" onClick={() => toCloset(i, null)} disabled={closetBusy >= 0} aria-label={`옷장 ${i + 1} 비우기`} title="비우기" className="rw-x"><Cross z={11} w={3.4} /></button>}
      </div>
    );
  };
  const round = (
    <>
      <button type="button" onClick={reset} aria-label="기본 모습으로 되돌리기" title="초기화" className="iv-fav"><Reset /></button>
      <button type="button" onClick={roll} aria-label="무작위로 고르기" title="무작위" className="iv-fav">
        <span key={rolled.n} className={rolled.n ? "relic-dice-roll" : ""}><Dice /></span>
      </button>
    </>
  );
  const applyBtn = <button type="button" onClick={apply} disabled={!dirty || busy} className="iv-bn p" style={{ flex: 1 }}>적용</button>;
  const card = <div className="iv-bob"><PreviewCard pick={draft} w={cw} image={image} name={name} /></div>;

  return (
    <div className={`fixed inset-0 z-[130] flex justify-center ${pc ? "items-center" : "items-end"}${leaving ? " ux-out-bg" : ""}`} style={{ background: "rgba(5,8,16,0.6)" }} onClick={leaving ? undefined : onClose}>
      <style>{RELIC_CSS}</style>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label={RELIC_NAME} aria-busy={busy || undefined} data-no-fit onClick={(e) => e.stopPropagation()}
        className={`iv-win ${pc ? "pc" : "m"}${leaving ? " out" : ""}`} style={pc ? { width: Math.round(W * z), height: Math.round(H * z) } : { width: "100%", height: fit.winH }}>
        <div className={`iv ${pc ? "pc" : "m"}`} style={{ width: pc ? W : "100%", height: H, zoom: z === 1 ? undefined : String(z) }}>
          {!pc && <i aria-hidden className="iv-grip"></i>}
          <div className="iv-head">
            <p className="iv-ttl"><span>{RELIC_NAME}</span></p>
            <div role="tablist" className="iv-tabs">
              {[["custom", "커스텀"], ["icon", "아이콘"], ["closet", "옷장"]].map(([k, l]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => goTab(k)} className="iv-tab" style={{ position: "relative" }}>
                  {l}{tab === k && <i aria-hidden className="iv-ln"></i>}
                </button>
              ))}
            </div>
          </div>
          <button ref={closeRef} type="button" className="iv-x" aria-label="닫기" onClick={onClose}><Cross z={23} w={2.6} /></button>

          {pc ? (
            <>
              <div className="iv-half" style={{ left: 0, top: 108, width: 420, height: H - 108, background: ground, transition: "background .3s" }}>
                {card}<i aria-hidden style={{ background: p2 }}></i>
              </div>
              <div className="iv-panel" style={{ left: 420 }}></div>
              <div className="iv-ab" style={{ left: 456, right: 36, top: 126 }}>
                {tab === "custom" ? (
                  <>
                    <div className="rw-row" style={{ height: rowH }}>
                      {label("코어 색", coreName(draft.core))}
                      <div className="rw-tiles" style={{ width: tilesW, justifyContent: "space-between" }}>{swatches(44)}</div>
                    </div>
                    {rows}
                  </>
                ) : tab === "icon" ? iconRows : <div className="rw-slots" style={{ paddingTop: 6 }}>{slots.map((_, i) => closetSlot(i))}</div>}
              </div>
              <div className="iv-ab iv-act" style={{ left: 456, right: 36, bottom: 30 }}>{round}{applyBtn}</div>
            </>
          ) : (
            <>
              <div className="iv-ab" style={{ left: 16, top: 94 }}>{card}</div>
              <div className="iv-col" style={{ left: 34 + cw, right: 16, top: 98, height: ch - 4, gap: 10 }}>
                {label("코어 색", coreName(draft.core))}
                <div style={{ flex: 1, display: "grid", alignContent: "start", justifyContent: "start", gap: 12, gridTemplateColumns: `repeat(${cw < 160 ? 4 : 2}, 42px)` }}>{swatches(42)}</div>
                {cw < 160 ? <div className="iv-act">{round}{applyBtn}</div> : <><div className="iv-act">{round}</div><div className="iv-act">{applyBtn}</div></>}
              </div>
              <div className="iv-ab" style={{ left: 16, right: 16, top: y0 }}>
                {tab === "custom" ? rows : tab === "icon" ? iconRows : <div className="rw-slots">{slots.map((_, i) => closetSlot(i))}</div>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
