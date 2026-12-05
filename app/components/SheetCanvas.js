"use client";

import { useEffect, useRef } from "react";

// 📌 11/15 큰 행성(도착 장면 · 행성 화면) — CSS 배경 띠(가로 칸 · 세로 줄 두 애니메이션, 9120px 띠를 3배로 늘려 그림) 대신 캔버스에 한 장씩 그린다.
//    운영자 "떠도는 행성 · 관측소가 가만히 보다 멀리 확 튐"(헤드리스 GPU 실측으로는 재현 안 됨). 브라우저가 큰 띠를 메모리에서 내렸다 다시 풀거나
//    애니메이션이 처음부터 다시 돌면 멈췄다 건너뛸 수 있어 셋을 막는다:
//      ① 띠는 한 번만 풀어 둔다(createImageBitmap — 풀린 채 남는다) ② 시계 하나(장 번호 = 지금 시각 ÷ 장 길이)
//      ③ 장 번호를 절대 시각으로 정해 — 탭을 오가 다시 붙어도 0장부터가 아니라 이어서 돈다
//    캔버스는 띠 한 장 크기(1칸 = 1px) 그대로, 화면은 CSS 로 scale 배(pixelated) — 예전 배경 그림과 같은 칸
const sheets = new Map(); // src → Promise<ImageBitmap | HTMLImageElement>
function loadSheet(src) {
  if (sheets.has(src)) return sheets.get(src);
  const p = (async () => {
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    await img.decode();
    try {
      return await createImageBitmap(img);
    } catch {
      return img;
    }
  })();
  p.catch(() => sheets.delete(src));
  sheets.set(src, p);
  // 풀린 띠는 최근 셋만 들고 있는다(한 장 9120 × 1020 ≈ 37MB)
  if (sheets.size > 3) sheets.delete(sheets.keys().next().value);
  return p;
}

// src 띠 그림 · frames 장 수 · perRow 한 줄 장 수 · fw × fh 한 장 크기 · scale 화면 배율 · dur 한 바퀴 초 · still 이면 0장에 멈춤
export default function SheetCanvas({ src, frames, perRow = 24, fw, fh, scale = 3, dur = 6, still = false, style }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current;
    const g = cv?.getContext("2d");
    if (!g) return undefined;
    let raf = 0, dead = false, last = -1, sheet = null;
    const per = (dur * 1000) / frames;
    const frameNow = () => (still ? 0 : Math.floor((performance.timeOrigin + performance.now()) / per) % frames);
    const paint = () => {
      if (dead) return;
      const f = frameNow();
      if (sheet && f !== last) {
        last = f;
        g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, fw, fh);
        g.drawImage(sheet, (f % perRow) * fw, Math.floor(f / perRow) * fh, fw, fh, 0, 0, fw, fh);
      }
      if (!still) raf = requestAnimationFrame(paint);
    };
    loadSheet(src).then((s) => {
      if (dead) return;
      sheet = s;
      last = -1;
      if (still) paint(); // 움직일 때는 돌고 있는 rAF 가 다음 틀에 그린다(두 줄로 돌지 않게)
    }, () => {});
    if (!still) raf = requestAnimationFrame(paint);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
    };
  }, [src, frames, perRow, fw, fh, dur, still]);
  return <canvas ref={ref} width={fw} height={fh} aria-hidden data-sheet={src} style={{ display: "block", width: fw * scale, height: fh * scale, imageRendering: "pixelated", ...style }} />;
}
