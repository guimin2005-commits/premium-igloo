"use client";
// 📌 2026-12-20 운영자 "system : level 들어갔을 때 이벤트 팝업창이 나오면 좋겠어" · "약간 배너 뜨고 그런 거"
//    → "X로 대체하고 오늘 하루 보지 않기는 좀 작은 버튼으로 · 모바일은 닫기 버튼이 낫겠다"
//    규칙: LEVEL 들어갈 때마다(이 화면이 뜰 때 한 번) · 진행 중인 이벤트가 있을 때만 · 승급 화면 · 이벤트 창이 떠 있으면 그 뒤에
//          배너 누르면 그 이벤트 창 · 「오늘 하루 보지 않기」 = 그날 밤 12시(KST)까지 안 뜸(기기 저장) · 닫기 = 다음 접속 때 다시
//          PC(640~) = 배너 오른쪽 위 X, 폰 = 아래 줄 오른쪽 「닫기」
//    📌 2026-12-25 운영자 「팝업에도 추가할 거야」 — 배너가 여럿이면 한 창에서 넘겨 본다(6초마다 · 올려 두면 멈춤 · 아래 점 · 폰은 밀어 넘김). 「오늘 하루 보지 않기」는 보이는 것 모두
//    📌 2026-12-25 운영자 「그 팝업은 좀 나중에 뜨게」 — 들어오자마자 · 선물 연출 바로 뒤가 아니라, 창이 하나도 없는 채로 QUIET_MS 지난 뒤에.
//          그사이 창을 열면 다시 처음부터 센다(보던 창 위로 뜨지 않게). 뜨는 순간의 헛누름은 TAP_MS 동안 받지 않는다
import { useEffect, useRef, useState } from "react";
import { ICON_PATHS } from "../components/Icons";

const LEAVE_MS = 160;
const TURN_MS = 6000;
const QUIET_MS = 5000;
const TAP_MS = 400;
const WAIT_MS = 8000; // 첫 그림을 이만큼 기다려도 못 받으면 이번 접속은 안 띄움(한참 뒤 불쑥 뜨지 않게)
// 📌 12/30 누를 수 없는 바탕은 창이 아니다 — PC 는 항해 화면이 LEVEL 바탕으로 늘 깔려 있어(fixed inset-0 · aria-hidden · pointer-events none) 그것까지 세면 팝업이 끝내 안 뜬다.
//    창(role=dialog)은 예전처럼 보이기만 하면 센다 — 항해는 들어가는 순간 dialog 가 되므로(올라오기 전 0.46초 포함) 그 위로 뜨지 않는다
const windowOpen = () => [...document.querySelectorAll('[role="dialog"], [class*="fixed inset-0"]')].some((el) => (el.checkVisibility?.({ visibilityProperty: true }) ?? el.getClientRects().length > 0) && (el.getAttribute("role") === "dialog" || getComputedStyle(el).pointerEvents !== "none"));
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
.evp-view { overflow: hidden; }
.evp-row { display: flex; transition: transform .45s cubic-bezier(.22, .61, .36, 1); }
.evp-go { display: block; flex: 0 0 100%; width: 100%; padding: 0; border: 0; background: #0b1324; cursor: pointer; }
.evp-go img { display: block; width: 100%; height: auto; aspect-ratio: 1984 / 868; }
.evp-go:focus-visible { outline: 2px solid #ffe08a; outline-offset: -4px; }
.evp-x { position: absolute; top: 12px; right: 12px; width: 36px; height: 36px; display: grid; place-items: center; padding: 0; border: 2px solid #2a3b5e; border-radius: 8px; background: #0b1324; color: #fff; cursor: pointer; transition: border-color .15s; }
.evp-x:hover { border-color: #5a6f99; }
.evp-x:focus-visible, .evp-today:focus-visible, .evp-close:focus-visible { outline: 2px solid #ffe08a; outline-offset: 2px; }
.evp-dots { position: absolute; left: 50%; transform: translateX(-50%); display: flex; }
.evp-dots button { width: 26px; height: 32px; display: grid; place-items: center; padding: 0; border: 0; background: transparent; cursor: pointer; }
.evp-dots i { width: 8px; height: 8px; background: #3d5078; transition: background-color .15s; }
.evp-dots button:hover i { background: #8fa3c7; }
.evp-dots button[aria-current="true"] i { background: #fff; }
.evp-dots button:focus-visible { outline: 2px solid #ffe08a; outline-offset: -4px; }
.evp-bar { position: relative; display: flex; align-items: center; height: 44px; padding: 0 0 0 14px; border-top: 2px solid #2a3b5e; }
.evp-today { height: 28px; padding: 0 6px; margin-left: -6px; border: 0; border-radius: 6px; background: transparent; color: #8fa3c7; font-size: 13px; font-weight: 800; line-height: 28px; cursor: pointer; transition: color .15s; }
.evp-today:hover { color: #fff; }
.evp-close { display: none; margin-left: auto; height: 100%; min-width: 96px; padding: 0 18px; border: 0; border-left: 2px solid #2a3b5e; background: transparent; color: #fff; font-size: 15px; font-weight: 900; line-height: 20px; cursor: pointer; }
@media (max-width: 639px) {
  .evp-x { display: none; }
  .evp-close { display: block; }
  .evp-bar { height: 48px; }
  .evp-many .evp-close { min-width: 72px; }
  .evp-many .evp-dots { left: 58%; }
}
@keyframes evpFade { from { opacity: 0; } to { opacity: 1; } }
@keyframes evpFadeOut { to { opacity: 0; } }
@keyframes evpUp { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: none; } }
@keyframes evpDown { to { opacity: 0; transform: translateY(6px) scale(.98); } }
@media (prefers-reduced-motion: reduce) { .evp-dim, .evp { animation: none !important; } .evp-row { transition: none; } }
`;

// pops = [{ key, src, alt, tab | href }] — 앞의 것부터 넘겨 본다(오늘 그만 본 것은 건너뜀). 누르면 tab = 이벤트 창의 그 탭, href = 그 화면
// ready = 지금 띄워도 되는지(LEVEL 열림 · 정보 읽음 · 승급 화면 · 이벤트 창 없음), skip = 이번 접속은 띄우지 않음(이벤트 바로가기로 들어옴)
export default function EventPopup({ pops, ready, skip, onGo, tone }) {
  const [list, setList] = useState(null); // 이번 접속에 띄울 것들 — 처음 ready 때 한 번 정하면 그대로(빈 목록 = 안 띄움)
  const [at, setAt] = useState(0);
  const [hold, setHold] = useState(false);
  const touchX = useRef(null), swiped = useRef(false);
  const [out, setOut] = useState(false);
  const [done, setDone] = useState(false);
  if (list === null && ready) setList(skip ? [] : (pops || []).filter((x) => x?.src && !hiddenToday(x.key)));

  const n = list?.length || 0, pick = list?.[at], first = list?.[0]?.src;
  const [got, setGot] = useState(false); // 첫 그림을 받은 뒤에 띄운다 — 느린 폰에서 빈 창이 먼저 뜨던 것(2026-12-25)
  const [due, setDue] = useState(false); // 조용히 QUIET_MS 지났는지
  const shownAt = useRef(0);
  const show = !!pick && ready && !done && got && due;
  const turn = (k) => setAt(((k % n) + n) % n);
  const leave = (then) => {
    if (out) return;
    setOut(true);
    setTimeout(() => { setDone(true); setOut(false); then?.(); }, LEAVE_MS);
  };
  const close = () => { tone?.(520, 0.04, "sine", 0.025); leave(); };
  const hideToday = () => {
    try { for (const x of list) window.localStorage.setItem(keyOf(x.key), todayKst()); } catch {}
    tone?.(520, 0.04, "sine", 0.025);
    leave();
  };
  const early = () => Date.now() - shownAt.current < TAP_MS;
  const go = () => { if (!swiped.current && !early()) leave(() => onGo?.(pick)); };

  useEffect(() => {
    if (!first) return;
    const im = new Image();
    const t = setTimeout(() => { im.onload = null; }, WAIT_MS);
    im.onload = () => { clearTimeout(t); setGot(true); };
    im.src = first;
    return () => { clearTimeout(t); im.onload = null; };
  }, [first]);

  useEffect(() => {
    if (!first || !ready || due) return;
    let quiet = 0;
    const t = setInterval(() => {
      quiet = document.hidden || windowOpen() ? 0 : quiet + 250;
      if (quiet >= QUIET_MS) setDue(true);
    }, 250);
    return () => clearInterval(t);
  }, [first, ready, due]);

  useEffect(() => { if (show) shownAt.current = Date.now(); }, [show]);

  useEffect(() => {
    if (!show || n < 2 || hold) return;
    const t = setTimeout(() => setAt((v) => (v + 1) % n), TURN_MS);
    return () => clearTimeout(t);
  }, [show, n, hold, at]);

  useEffect(() => {
    if (!show) return;
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  if (!show) return null;
  return (
    <div className={`evp-dim${out ? " out" : ""}`} onClick={(e) => { if (e.target === e.currentTarget && !early()) close(); }}>
      <style>{CSS}</style>
      <div className={`evp${n > 1 ? " evp-many" : ""}`} role="dialog" aria-modal="true" aria-label={pick.alt} data-fit-pop="1" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}>
        <div
          className="evp-view"
          onTouchStart={(e) => { touchX.current = e.touches[0].clientX; swiped.current = false; setHold(true); }}
          onTouchEnd={(e) => {
            const dx = touchX.current == null ? 0 : e.changedTouches[0].clientX - touchX.current;
            touchX.current = null;
            setHold(false);
            if (n < 2 || Math.abs(dx) < 40) return;
            swiped.current = true; // 넘긴 손가락은 배너 누르기로 치지 않는다
            setTimeout(() => { swiped.current = false; }, 350);
            turn(at + (dx < 0 ? 1 : -1));
          }}
        >
          <div className="evp-row" style={{ transform: `translateX(-${at * 100}%)` }}>
            {list.map((x, k) => (
              <button key={x.key} type="button" className="evp-go" onClick={go} tabIndex={k === at ? 0 : -1} aria-hidden={k !== at} aria-label={`${x.alt} 보기`}>
                <img src={x.src} alt={x.alt} width={1984} height={868} draggable={false} />
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="evp-x" onClick={close} aria-label="닫기">
          <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4"><path d={ICON_PATHS.close} strokeLinecap="round" /></svg>
        </button>
        <div className="evp-bar">
          <button type="button" className="evp-today" onClick={hideToday}>오늘 하루 보지 않기</button>
          {n > 1 && (
            <div className="evp-dots">
              {list.map((x, k) => <button key={x.key} type="button" aria-label={`${x.alt} 배너`} aria-current={k === at} onClick={() => { tone?.(620, 0.04, "sine", 0.025); turn(k); }}><i /></button>)}
            </div>
          )}
          <button type="button" className="evp-close" onClick={close}>닫기</button>
        </div>
      </div>
    </div>
  );
}
