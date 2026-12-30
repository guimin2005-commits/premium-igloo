"use client";

import { useEffect, useRef, useState } from "react";

// 📌 2026-11-14 움직임 공용 부품 — 창 닫힘 · 숫자 굴림 · 포커스 가두기. 운영자 "애니메이션 넣을 곳 · UI 개선 다 고쳐"
//    CSS 는 globals.css 맨 끝 「ux-」 묶음(ux-out · ux-out-bg · ux-out-down · ux-in · ux-fade · ux-pop). 움직임 줄이기를 켠 사람은 다 꺼진다

const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// 닫힘 움직임 이름 — 창 판이 이미 인라인 animation(tierIn 등)을 쓰면 클래스가 못 이기니 이 값으로 갈아 끼운다
export const OUT_ANIM = "uxOut .18s cubic-bezier(0.4,0,1,1) forwards";
export const OUT_BG = "uxOutFade .18s ease-in forwards";
export const OUT_DOWN = "uxOutDown .22s cubic-bezier(0.4,0,1,1) forwards";
export const OUT_MS = 180;

// 창이 꺼져도 ms 동안 그대로 그려 두고 leaving 을 켠다 — 창 판에 ux-out(또는 OUT_ANIM), 바탕막에 ux-out-bg 를 붙이면 내려가며 흐려진 뒤 빠진다.
//   const { shown, leaving } = usePresence(open);  if (!shown) return null;
//   cut: 닫힘 움직임 없이 그 자리에서 뺀다(창 사이를 탭으로 옮길 때 — HubNav)
export function usePresence(open, ms = OUT_MS, cut = false) {
  const [shown, setShown] = useState(!!open);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (open) {
      setShown(true);
      setLeaving(false);
      return undefined;
    }
    if (!shown) return undefined;
    if (cut || reduced()) {
      setShown(false);
      setLeaving(false);
      return undefined;
    }
    setLeaving(true);
    const t = setTimeout(() => {
      setShown(false);
      setLeaving(false);
    }, ms);
    return () => clearTimeout(t);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return { shown: (shown && !(cut && !open)) || !!open, leaving: leaving && !open };
}

// 닫히는 동안 비워진 값 대신 마지막 값을 쥐고 있는다(부모가 고른 칸을 null 로 지우며 창을 닫는 경우)
export function useHeld(value) {
  const r = useRef(value);
  if (value != null) r.current = value;
  return value ?? r.current;
}

// 숫자가 바뀌면 이전 값에서 새 값까지 굴러간다(처음 받은 값은 바로) — 현재 XP · 오늘 +N · 순위 같은 갱신 숫자
export function useCountTo(target, ms = 600) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    if (typeof target !== "number" || !Number.isFinite(target) || typeof start !== "number" || !Number.isFinite(start) || start === target || reduced()) {
      from.current = target;
      setV(target);
      return undefined;
    }
    let raf = 0;
    let t0 = 0;
    const step = (t) => {
      if (!t0) t0 = t;
      const k = Math.min(1, (t - t0) / ms);
      const cur = Math.round(start + (target - start) * (1 - Math.pow(1 - k, 3)));
      from.current = cur;
      setV(cur);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

// 창 안에 Tab 을 가두고, 닫히면 열기 전 자리로 포커스를 돌려준다. 겹친 창은 맨 위 창만 가둔다
const trapStack = [];
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
export function useFocusTrap(ref, active) {
  useEffect(() => {
    if (!active) return undefined;
    const token = {};
    trapStack.push(token);
    const prev = typeof document !== "undefined" ? document.activeElement : null;
    const onKey = (e) => {
      if (e.key !== "Tab" || trapStack[trapStack.length - 1] !== token) return;
      const box = ref.current;
      if (!box) return;
      const list = [...box.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      const cur = document.activeElement;
      if (!box.contains(cur)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && cur === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && cur === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const i = trapStack.indexOf(token);
      if (i >= 0) trapStack.splice(i, 1);
      if (prev && typeof prev.focus === "function" && document.contains(prev)) prev.focus({ preventScroll: true });
    };
  }, [active, ref]);
}
