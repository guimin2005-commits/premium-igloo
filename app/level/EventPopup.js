"use client";
// 📌 2026-12-20 운영자 "system : level 들어갔을 때 이벤트 팝업창이 나오면 좋겠어" · "약간 배너 뜨고 그런 거"
//    → "X로 대체하고 오늘 하루 보지 않기는 좀 작은 버튼으로 · 모바일은 닫기 버튼이 낫겠다"
//    규칙: LEVEL 들어갈 때마다(이 화면이 뜰 때 한 번) · 진행 중인 이벤트가 있을 때만 · 승급 화면 · 이벤트 창이 떠 있으면 그 뒤에
//          배너 누르면 그 이벤트 창 · 「오늘 하루 보지 않기」 = 그날 밤 12시(KST)까지 안 뜸(기기 저장) · 닫기 = 다음 접속 때 다시
//          PC(640~) = 배너 오른쪽 위 X, 폰 = 아래 줄 오른쪽 「닫기」
import { useEffect, useState } from "react";
import { ICON_PATHS } from "../components/Icons";

const LEAVE_MS = 160;
const todayKst = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const keyOf = (k) => `lv-evpop-${k}`;
const hiddenToday = (k) => {
  try { return window.localStorage.getItem(keyOf(k)) === todayKst(); } catch { return false; }
};

const CSS = `
.evp-dim { position: fixed; inset: 0; z-index: 130; display: grid; place-items: center; padding: 16px; background: rgba(5, 9, 18, .72); animation: evpFade .16s ease-out; }
.evp-dim.out { animation: evpFadeOut ${LEAVE_MS}ms ease-in forwards; pointer-events: none; }
.evp { position: relative; width: min(720px, 100%); border-radius: 14px; overflow: hidden; background: #0b1324; border: 2px solid #2a3b5e; animation: evpUp .2s cubic-bezier(0.16, 1, 0.3, 1); }
.evp-dim.out .evp { animation: evpDown ${LEAVE_MS}ms ease-in forwards; }
.evp-go { display: block; width: 100%; padding: 0; border: 0; background: #0b1324; cursor: pointer; }
.evp-go img { display: block; width: 100%; height: auto; aspect-ratio: 1984 / 868; }
.evp-go:focus-visible { outline: 2px solid #ffe08a; outline-offset: -4px; }
.evp-x { position: absolute; top: 12px; right: 12px; width: 36px; height: 36px; display: grid; place-items: center; padding: 0; border: 2px solid #2a3b5e; border-radius: 8px; background: #0b1324; color: #fff; cursor: pointer; transition: border-color .15s; }
.evp-x:hover { border-color: #5a6f99; }
.evp-x:focus-visible, .evp-today:focus-visible, .evp-close:focus-visible { outline: 2px solid #ffe08a; outline-offset: 2px; }
.evp-bar { display: flex; align-items: center; height: 44px; padding: 0 0 0 14px; border-top: 2px solid #2a3b5e; }
.evp-today { height: 28px; padding: 0 6px; margin-left: -6px; border: 0; border-radius: 6px; background: transparent; color: #8fa3c7; font-size: 13px; font-weight: 800; line-height: 28px; cursor: pointer; transition: color .15s; }
.evp-today:hover { color: #fff; }
.evp-close { display: none; margin-left: auto; height: 100%; min-width: 96px; padding: 0 18px; border: 0; border-left: 2px solid #2a3b5e; background: transparent; color: #fff; font-size: 15px; font-weight: 900; line-height: 20px; cursor: pointer; }
@media (max-width: 639px) {
  .evp-x { display: none; }
  .evp-close { display: block; }
  .evp-bar { height: 48px; }
}
@keyframes evpFade { from { opacity: 0; } to { opacity: 1; } }
@keyframes evpFadeOut { to { opacity: 0; } }
@keyframes evpUp { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: none; } }
@keyframes evpDown { to { opacity: 0; transform: translateY(6px) scale(.98); } }
@media (prefers-reduced-motion: reduce) { .evp-dim, .evp { animation: none !important; } }
`;

// pops = [{ key, src, alt, tab }] — 앞의 것 하나만 띄운다(오늘 그만 본 것은 건너뜀)
// ready = 지금 띄워도 되는지(LEVEL 열림 · 정보 읽음 · 승급 화면 · 이벤트 창 없음), skip = 이번 접속은 띄우지 않음(이벤트 바로가기로 들어옴)
export default function EventPopup({ pops, ready, skip, onGo, tone }) {
  const [pick, setPick] = useState(undefined); // 이번 접속에 띄울 것 — 처음 ready 때 한 번 정하면 그대로(null = 안 띄움)
  const [out, setOut] = useState(false);
  const [done, setDone] = useState(false);
  if (pick === undefined && ready) setPick(skip ? null : (pops || []).find((x) => x?.src && !hiddenToday(x.key)) || null);

  const show = !!pick && ready && !done;
  const leave = (then) => {
    if (out) return;
    setOut(true);
    setTimeout(() => { setDone(true); setOut(false); then?.(); }, LEAVE_MS);
  };
  const close = () => { tone?.(520, 0.04, "sine", 0.025); leave(); };
  const hideToday = () => {
    try { window.localStorage.setItem(keyOf(pick.key), todayKst()); } catch {}
    tone?.(520, 0.04, "sine", 0.025);
    leave();
  };
  const go = () => leave(() => onGo?.(pick.tab));

  useEffect(() => {
    if (!show) return;
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  if (!show) return null;
  return (
    <div className={`evp-dim${out ? " out" : ""}`} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <style>{CSS}</style>
      <div className="evp" role="dialog" aria-modal="true" aria-label={pick.alt} data-fit-pop="1">
        <button type="button" className="evp-go" onClick={go} aria-label={`${pick.alt} 보기`}>
          <img src={pick.src} alt={pick.alt} width={1984} height={868} />
        </button>
        <button type="button" className="evp-x" onClick={close} aria-label="닫기">
          <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4"><path d={ICON_PATHS.close} strokeLinecap="round" /></svg>
        </button>
        <div className="evp-bar">
          <button type="button" className="evp-today" onClick={hideToday}>오늘 하루 보지 않기</button>
          <button type="button" className="evp-close" onClick={close}>닫기</button>
        </div>
      </div>
    </div>
  );
}
