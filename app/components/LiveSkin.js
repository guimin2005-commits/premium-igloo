"use client";

import React, { useEffect, useRef, useSyncExternalStore } from "react";

// 움직임 줄이기가 아닌가 — 서버 · 첫 그림은 false(멈춘 그림)
const calmOf = () => window.matchMedia("(prefers-reduced-motion: reduce)");
export const useMotionOk = () => useSyncExternalStore((cb) => { const q = calmOf(); q.addEventListener("change", cb); return () => q.removeEventListener("change", cb); }, () => !calmOf().matches, () => false);

// 칸 묶음([[색, [x, y, 칸 수, …]], …])을 캔버스에 찍는다 — 칸 경계는 기기 픽셀에 맞춘다
export function paintRuns(c, { P, ox, oy, runs }, dpr) {
  const X = (v) => Math.round((ox + v * P) * dpr), Y = (v) => Math.round((oy + v * P) * dpr);
  for (const [hex, list] of runs) {
    c.fillStyle = hex;
    for (let i = 0; i < list.length; i += 3) {
      const x = X(list[i]), y = Y(list[i + 1]);
      c.fillRect(x, y, X(list[i] + list[i + 2]) - x, Y(list[i + 1] + 1) - y);
    }
  }
}
// 장 넘기기 — 창이 가려졌거나 화면 밖이면 쉰다. 멈추는 함수를 돌려준다
export function runFrames(el, n, ms, draw) {
  let f = 0, seen = true;
  const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { seen = e.isIntersecting; });
  io?.observe(el);
  draw(0);
  const t = setInterval(() => { if (document.hidden || !seen) return; f = (f + 1) % n; draw(f); }, ms);
  return () => { clearInterval(t); io?.disconnect(); };
}

// 📌 칸이 장마다 바뀌는 카드 테두리(lib/cardSkins live — 다이아몬드 링) — 캔버스에 칸을 찍는다. SVG 로 장마다 바꾸면 칸이 많아 무겁고, 칸 수가 적어 다시 계산해도 1~2ms 라 저장해 두지 않는다.
//    창이 안 보이면 건너뛴다. 움직임 줄이기는 부르는 쪽(SkinFrame)이 멈춘 SVG 를 그린다. 글자 겹 아래 — SkinFrame 의 그림 자리 그대로
//    pad — 카드 밖으로 나오는 테두리(2026-12-27 다이아몬드 링 · 다중 노출)는 캔버스를 카드보다 사방 pad 만큼 크게 둔다
export default function LiveSkin({ live, box, pad = 0 }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current;
    const c = cv?.getContext("2d");
    if (!c) return undefined;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round((box.w + pad * 2) * dpr);
    cv.height = Math.round((box.h + pad * 2) * dpr);
    return runFrames(cv, live.n, live.ms, (f) => {
      c.clearRect(0, 0, cv.width, cv.height);
      const r = live.frame(box.w, box.h, box, f);
      paintRuns(c, pad ? { ...r, ox: r.ox + pad, oy: r.oy + pad } : r, dpr);
    });
  }, [live, box, pad]);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 block" style={{ left: -pad, top: -pad, width: box.w + pad * 2, height: box.h + pad * 2 }} />;
}
