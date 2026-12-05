"use client";

import React, { useEffect, useRef } from "react";

// 📌 칸이 장마다 바뀌는 카드 테두리(lib/cardSkins live — 다이아몬드 링) — 캔버스에 칸을 찍는다. SVG 로 장마다 바꾸면 칸이 많아 무겁고, 칸 수가 적어 다시 계산해도 1~2ms 라 저장해 두지 않는다.
//    창이 안 보이면 건너뛴다. 움직임 줄이기는 부르는 쪽(SkinFrame)이 멈춘 SVG 를 그린다. 글자 겹 아래 — SkinFrame 의 그림 자리 그대로
export default function LiveSkin({ live, box }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current;
    const c = cv?.getContext("2d");
    if (!c) return undefined;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(box.w * dpr);
    cv.height = Math.round(box.h * dpr);
    let f = 0;
    const draw = () => {
      const { P, ox, oy, runs } = live.frame(box.w, box.h, box, f);
      c.clearRect(0, 0, cv.width, cv.height);
      const X = (v) => Math.round((ox + v * P) * dpr), Y = (v) => Math.round((oy + v * P) * dpr);
      for (const [hex, list] of runs) {
        c.fillStyle = hex;
        for (let i = 0; i < list.length; i += 3) {
          const x = X(list[i]), y = Y(list[i + 1]);
          c.fillRect(x, y, X(list[i] + list[i + 2]) - x, Y(list[i + 1] + 1) - y);
        }
      }
    };
    draw();
    const t = setInterval(() => {
      if (document.hidden) return;
      f = (f + 1) % live.n;
      draw();
    }, live.ms);
    return () => clearInterval(t);
  }, [live, box]);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 block" style={{ width: box.w, height: box.h }} />;
}
