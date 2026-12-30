"use client";

// 📌 2026-12-27 네 창(인벤토리 · 시즌 패스 · 강화 · 업적)을 한 곳에서 오가는 이동 탭 — 운영자 "한 공간에서 이동 가능하게", 시안 「이대로 만들기」(.claude/mockups/item-equip/draw-nav.js).
//    글자만(아이콘은 "굳이"). 고른 탭은 창 맨 윗줄 색으로 이어지고 첫 탭은 창 왼쪽 끝과 한 줄(창 왼쪽 위 모서리는 각지게 — 틈 · 실금 없음).
//    nav(app/level/page.js 가 넘긴다): { list: [{ id, label }], swap, go(id) }. swap = 탭으로 막 옮긴 것 — 떠난 창은 그 자리에서 사라지고 새 창은 올라오는 움직임 없이 내용만 바뀐다.
//    nav 가 없으면(내 정보 · ARCTIC 의 인벤토리, 시즌 3 전 창) 탭도 없다
import { useLayoutEffect } from "react";

export const HUB_H = { pc: 42, m: 36 }; // 탭 키 — 창은 그만큼 내려앉는다(useInvFit)
const TOP = { bag: "#0d1526", pass: "#07060c", enh: "#05080f", ach: "#0d1526" }; // 창 맨 윗줄 색

const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function HubTabs({ nav, id, fit, inside = false }) {
  if (!nav || !fit) return null;
  return (
    <nav aria-label="창 이동" className={`hn${fit.tab === HUB_H.m ? " m" : ""}${fit.full ? " full" : ""}`} style={{ "--nb": TOP[id], ...(inside && fit.full ? { top: -fit.tab } : null) }}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {nav.list.map((t) => (
        <button key={t.id} type="button" className={t.id === id ? "on" : ""} aria-current={t.id === id ? "page" : undefined} onClick={(e) => { e.stopPropagation(); nav.go(t.id); }}>{t.label}</button>
      ))}
    </nav>
  );
}

// 탭으로 옮겼을 때 창 자리가 다르면(장비 창을 연 인벤토리 ↔ 다른 창) 옛 자리에서 미끄러져 온다 — 탭이 순간이동하지 않게
let last = null;
export function useHubSlide(ref, { open, swap, pc, sig = "" }) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    const at = { x: el.offsetLeft, y: el.offsetTop }, old = last;
    last = at;
    if (!swap || !old || !el.animate || reduced()) return;
    const dx = pc ? old.x - at.x : 0, dy = pc ? 0 : Math.max(0, old.y - at.y);
    if (Math.abs(dx) > 1 || dy > 1) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.16,1,.3,1)" });
    // 옮긴 순간만 — 창 크기 · 장비 창 여닫기(sig)로는 자리만 다시 적는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useLayoutEffect(() => {
    if (open && ref.current) last = { x: ref.current.offsetLeft, y: ref.current.offsetTop };
  }, [open, sig, ref]);
}

// ⚠ data-no-fit 필수 — 빼면 펼친 폴더블에서 lib/windowFit 이 이 틀을 화면에 꽉 채워 탭이 위로 밀려난다
// 업적 · 강화 · 시즌 패스 창을 싸는 틀 — 탭 + 창이 한 덩어리로 뜨고 내려간다(움직임은 창이 아니라 이 틀에). nav 가 없으면 그냥 감싸기만
//    boxRef: 포커스를 가둘 상자 · animation: 여닫는 움직임(탭으로 옮긴 직후엔 쓰지 않는다)
export function HubHold({ boxRef, nav, id, fit, open, leaving, label, animation, children }) {
  const { pc, full, tab, push } = fit, swap = !!nav?.swap;
  useHubSlide(boxRef, { open: !!nav && open, swap, pc, sig: `${fit.winW}|${fit.winH}` });
  return (
    <div ref={boxRef} role="dialog" aria-modal="true" data-no-fit aria-label={label} className={`hn-hold${pc ? "" : " m"}`}
      style={{ width: pc ? undefined : "100%", position: "relative", flex: "none", pointerEvents: leaving ? "none" : undefined, animation: swap && !leaving ? undefined : animation, marginLeft: (nav && push) || undefined, marginTop: nav && full ? tab : undefined }}>
      {nav && <HubTabs nav={nav} id={id} fit={fit} inside />}
      {children}
    </div>
  );
}

const CSS = `
.hn{--t:42px;--s:36px;--r:14px;--f:12px;position:relative;z-index:1;display:flex;align-items:flex-end;width:max-content;height:var(--t);font-weight:900;white-space:nowrap}
.hn.m{--t:36px;--s:32px;--r:12px;--f:10px}
.hn::before{content:"";position:absolute;left:0;right:0;bottom:0;height:var(--s);border-radius:var(--r) var(--r) 0 0;background:#0a1020}
.hn.full{position:absolute;left:0;right:0;top:0;width:auto}
.hn.full::before{height:auto;top:0;border-radius:0}
.hn button{position:relative;flex:none;height:var(--s);padding:0 21px;border:0;background:none;font:inherit;font-size:14px;line-height:var(--s);color:#7d8db3;text-align:center;cursor:pointer;transition:color .15s}
.hn.m button{padding:0 15px;font-size:13px}
.hn button:hover{color:#fff4dc}
.hn button:focus-visible{outline:2px solid #fff4dc;outline-offset:-4px;border-radius:var(--r)}
.hn button.on{z-index:1;height:var(--t);line-height:var(--t);color:#fff4dc;border-radius:var(--r) var(--r) 0 0;background:var(--nb);box-shadow:0 1px 0 var(--nb);cursor:default}
.hn button.on::before,.hn button.on::after{content:"";position:absolute;bottom:0;width:var(--f);height:var(--f);pointer-events:none}
.hn button.on::before{right:100%;background:radial-gradient(circle at 0 0,transparent calc(var(--f) - .5px),var(--nb) var(--f))}
.hn button.on::after{left:100%;background:radial-gradient(circle at 100% 0,transparent calc(var(--f) - .5px),var(--nb) var(--f))}
.hn button.on:first-of-type::before{display:none}
.iv-hold{position:relative;flex:none}
.iv-hold.m{width:100%}
.iv-hold.in{animation:ivIn .32s cubic-bezier(.16,1,.3,1)}
.iv-hold.out{animation:uxOut .18s cubic-bezier(.4,0,1,1) forwards;pointer-events:none}
.iv-hold.m.out{animation:uxOutDown .22s cubic-bezier(.4,0,1,1) forwards}
.iv-hold.in>.iv-win.iv-win,.iv-hold.swap>.iv-win.iv-win,.iv-hold.out>.iv-win.iv-win{animation:none}
.hn~.iv-win,.hn~.ew-win,.hn~.pw-win{border-top-left-radius:0}
.hn-in{animation:hnIn .14s ease-out}
@keyframes hnIn{from{opacity:0}}
@media (prefers-reduced-motion:reduce){.hn-in,.iv-hold.in,.iv-hold.out{animation:none}.hn button{transition:none}}
`;
