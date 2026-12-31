"use client";
// 📌 2026-12-20 운영자 "system : level 들어갔을 때 이벤트 팝업창이 나오면 좋겠어" · "약간 배너 뜨고 그런 거"
//    → "X로 대체하고 오늘 하루 보지 않기는 좀 작은 버튼으로 · 모바일은 닫기 버튼이 낫겠다"
//    규칙: LEVEL 들어갈 때마다(이 화면이 뜰 때 한 번) · 진행 중인 이벤트가 있을 때만 · 승급 화면 · 이벤트 창이 떠 있으면 그 뒤에
//          배너 누르면 그 이벤트 창 · 「오늘 하루 보지 않기」 = 그날 밤 12시(KST)까지 안 뜸(기기 저장) · 닫기 = 다음 접속 때 다시
//          PC(640~) = 배너 오른쪽 위 X, 폰 = 아래 줄 오른쪽 「닫기」
//    📌 2026-12-25 운영자 「팝업에도 추가할 거야」 — 배너가 여럿이면 한 창에서 넘겨 본다(6초마다 · 올려 두면 멈춤 · 아래 점 · 폰은 밀어 넘김). 「오늘 하루 보지 않기」는 보이는 것 모두
//    📌 2027-01-01 운영자 「이 팝업창 ui 좀 바꾸고 system : level 들어오면 바로바로 보이게」 — 기다리던 5초(12/25 「좀 나중에」)를 없앴다. 내 정보 · 크리스마스 코인을 기다리지 않고 들어오자마자 뜬다(늦게 온 배너는 뒤에 붙는다). 다른 창이 떠 있을 때만 그 창이 닫힌 뒤.
//          승급 화면 · 선물 연출은 팝업을 닫은 뒤에(onShow 로 page.js 가 미룬다). 시즌 3 시작 영상만 먼저
//          모양: 상자 · 테두리 · 아래 줄을 걷고 배너를 그대로 크게(PC 880) 띄운다. 점 대신 아래에 작은 배너를 늘어놓아 진행 중인 이벤트가 한눈에 — 누르면 그 배너로.
//          작은 배너는 다섯까지 한 줄, 여섯부터 두 줄(늘어도 창 안 스크롤 없음). 뜨는 순간의 헛누름은 TAP_MS 동안 받지 않는다
import { useEffect, useRef, useState } from "react";
import { ICON_PATHS } from "../components/Icons";
import { popsNow } from "@/lib/promos";

const LEAVE_MS = 160;
const TURN_MS = 6000;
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

// 첫 배너 그림은 화면이 붙기 전에 먼저 받는다 — 붙은 뒤에 받으면 레벨 정보 요청들 뒤에 줄을 서서 팝업이 3초 넘게 늦게 떴다(2027-01-01)
if (typeof window !== "undefined") {
  const p = popsNow().find((x) => x?.src && !hiddenToday(x.key));
  if (p) Object.assign(new Image(), { fetchPriority: "high" }).src = p.src;
}

const CSS = `
.evp-dim { position: fixed; inset: 0; z-index: 130; display: grid; place-items: center; padding: 16px; background: rgba(6, 5, 12, .95); animation: evpFade .16s ease-out; }
.evp-dim.out { animation: evpFadeOut ${LEAVE_MS}ms ease-in forwards; pointer-events: none; }
.evp { position: relative; width: min(880px, 100%, (100vh - 150px) * var(--r)); width: min(880px, 100%, (100dvh - 150px) * var(--r)); animation: evpUp .22s cubic-bezier(0.16, 1, 0.3, 1); }
.evp-dim.out .evp { animation: evpDown ${LEAVE_MS}ms ease-in forwards; }
.evp-view { overflow: hidden; border-radius: 20px; }
.evp-row { display: flex; transition: transform .45s cubic-bezier(.22, .61, .36, 1); }
.evp-go { display: block; flex: 0 0 100%; width: 100%; padding: 0; border: 0; background: #0c0916; cursor: pointer; }
.evp-go img { display: block; width: 100%; height: auto; aspect-ratio: 1984 / 868; }
.evp-go:focus-visible { outline: 3px solid #ffc46b; outline-offset: -5px; border-radius: 20px; }
.evp-x { display: grid; place-items: center; width: 40px; height: 40px; margin: 0 -8px 8px auto; padding: 0; border: 0; border-radius: 10px; background: transparent; color: #fff; cursor: pointer; transition: background-color .15s; }
.evp-x:hover { background: rgba(255, 255, 255, .14); }
.evp-tabs { display: grid; gap: 10px; margin-top: 12px; }
.evp-tabs button { display: block; padding: 0; border: 0; border-radius: 10px; overflow: hidden; background: #0c0916; cursor: pointer; transition: box-shadow .15s; }
.evp-tabs button[aria-current="true"] { box-shadow: 0 0 0 3px #ffc46b; }
.evp-tabs img { display: block; width: 100%; height: auto; aspect-ratio: 1984 / 868; opacity: .5; transition: opacity .15s; }
.evp-tabs button:hover img { opacity: .85; }
.evp-tabs button[aria-current="true"] img { opacity: 1; }
.evp-foot { display: flex; align-items: center; justify-content: center; margin-top: 14px; }
.evp-foot button { height: 40px; padding: 0 12px; border: 0; border-radius: 10px; background: transparent; line-height: 20px; cursor: pointer; transition: color .15s, background-color .15s; }
.evp-today { color: #b9afcf; font-size: 14px; font-weight: 800; }
.evp-today:hover { color: #fff; }
.evp-foot .evp-close { display: none; min-width: 88px; background: #fff; color: #131313; font-size: 15px; font-weight: 900; }
.evp-x:focus-visible, .evp-today:focus-visible, .evp-close:focus-visible, .evp-tabs button:focus-visible { outline: 3px solid #ffc46b; outline-offset: 2px; }
@media (max-width: 639px) {
  .evp-x { display: none; }
  .evp-view { border-radius: 16px; }
  .evp-go:focus-visible { border-radius: 16px; }
  .evp-tabs { gap: 8px; margin-top: 10px; }
  .evp-tabs button { border-radius: 7px; }
  .evp-tabs button[aria-current="true"] { box-shadow: 0 0 0 2px #ffc46b; }
  .evp-foot { justify-content: space-between; }
  .evp-today { margin-left: -12px; }
  .evp-foot .evp-close { display: block; }
}
@keyframes evpFade { from { opacity: 0; } to { opacity: 1; } }
@keyframes evpFadeOut { to { opacity: 0; } }
@keyframes evpUp { from { opacity: 0; transform: translateY(14px) scale(.98); } to { opacity: 1; transform: none; } }
@keyframes evpDown { to { opacity: 0; transform: translateY(6px) scale(.98); } }
@media (prefers-reduced-motion: reduce) { .evp-dim, .evp { animation: none !important; } .evp-row { transition: none; } }
`;

// pops = [{ key, src, alt, tab | href | open }] — 앞의 것부터 넘겨 본다(오늘 그만 본 것은 건너뜀). 누르면 onGo(그 배너) — tab 이벤트 창의 그 탭 · open LEVEL 창 · href 그 화면
// ready = 지금 띄워도 되는지(LEVEL 열림 · 정보 읽음 · 승급 화면 · 이벤트 창 없음), skip = 이번 접속은 띄우지 않음(이벤트 바로가기로 들어옴), onShow = 떠 있는지 알림
export default function EventPopup({ pops, ready, skip, onShow, onGo, tone }) {
  const [list, setList] = useState(null); // 이번 접속에 띄울 것들 — 처음 ready 때 한 번 정하면 그대로(빈 목록 = 안 띄움)
  const [at, setAt] = useState(0);
  const [hold, setHold] = useState(false);
  const touchX = useRef(null), swiped = useRef(false);
  const [out, setOut] = useState(false);
  const [done, setDone] = useState(false);
  const able = () => (skip ? [] : (pops || []).filter((x) => x?.src && !hiddenToday(x.key)));
  if (list === null && ready) setList(able());
  // 늦게 온 배너(크리스마스 코인 — 정보를 받아야 안다)는 보던 자리를 건드리지 않게 뒤에 붙인다
  const late = list && !skip ? (pops || []).filter((x) => x?.src && !list.some((y) => y.key === x.key) && !hiddenToday(x.key)) : [];
  if (late.length) setList([...list, ...late]);

  const n = list?.length || 0, pick = list?.[at], first = list?.[0]?.src;
  const [got, setGot] = useState(false); // 첫 그림을 받은 뒤에 띄운다 — 느린 폰에서 빈 창이 먼저 뜨던 것(2026-12-25)
  const [due, setDue] = useState(false); // 떠 있는 창이 없는지 봤다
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

  const soon = pops?.[0]?.src;
  useEffect(() => { if (soon && !skip) new Image().src = soon; }, [soon, skip]); // 띄우기 전에 첫 그림부터 받아 둔다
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
    const look = () => { if (!document.hidden && !windowOpen()) setDue(true); };
    const t = setInterval(look, 120);
    look();
    return () => clearInterval(t);
  }, [first, ready, due]);

  useEffect(() => { if (show) shownAt.current = Date.now(); onShow?.(show); }, [show, onShow]);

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
  const cols = n > 5 ? Math.ceil(n / 2) : Math.max(n, 3), rows = n > 5 ? 2 : 1; // 작은 배너 — 다섯까지 한 줄, 여섯부터 두 줄
  const ratio = 1 / ((868 / 1984) * (1 + (n > 1 ? rows / cols : 0))); // 폭 ÷ 높이 — 낮은 화면(폰 가로)에서 넘치지 않게 폭을 줄인다
  return (
    <div className={`evp-dim${out ? " out" : ""}`} onClick={(e) => { if (e.target === e.currentTarget && !early()) close(); }}>
      <style>{CSS}</style>
      <div className="evp" style={{ "--r": ratio.toFixed(3) }} role="dialog" aria-modal="true" aria-label={pick.alt} data-fit-pop="1" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}>
        <button type="button" className="evp-x" onClick={close} aria-label="닫기">
          <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4"><path d={ICON_PATHS.close} strokeLinecap="round" /></svg>
        </button>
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
        {n > 1 && (
          <div className="evp-tabs" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {list.map((x, k) => (
              <button key={x.key} type="button" aria-label={`${x.alt} 배너`} aria-current={k === at} onClick={() => { tone?.(620, 0.04, "sine", 0.025); turn(k); }}>
                <img src={x.src} alt="" width={1984} height={868} draggable={false} />
              </button>
            ))}
          </div>
        )}
        <div className="evp-foot">
          <button type="button" className="evp-today" onClick={hideToday}>오늘 하루 보지 않기</button>
          <button type="button" className="evp-close" onClick={close}>닫기</button>
        </div>
      </div>
    </div>
  );
}
