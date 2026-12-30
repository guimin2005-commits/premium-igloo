"use client";

// 📌 유물 멈춘 그림을 화면 밖 일꾼에서 그린다(2026-12-30 운영자 "사건의 지평선 때문인지 렉") — 커스텀 창을 열거나 색을 바꿀 때 칸 그림 12장을 화면에서 그리느라 0.3~0.4초씩 멈췄다
//    useRelicThumb(값, 조각 · null = 카드 전체, 크기) → 그림 주소. 다 그려질 때까지는 앞 그림을 그대로 둔다. 한 번 그린 그림은 다시 쓴다
//    일꾼은 움직이는 카드용(RelicLayers)과 따로 — 같이 쓰면 재 둔 값(lib/relic setGeo)을 서로 지운다. 8초 동안 할 일이 없으면 닫는다. 못 쓰는 브라우저는 예전처럼 화면에서
import { useEffect, useState } from "react";
import { normPick } from "@/lib/relic/meta";
import { relicPieceThumb, relicCardThumb } from "@/lib/relic/thumb";

let worker = null, soft = false, seq = 0, idle = 0;
const urls = new Map(), jobs = new Map(), byKey = new Map(); // 그림 주소 · 번호 → 일 · 같은 그림은 한 번만 맡긴다
const here = (o) => (o.piece ? relicPieceThumb(o.pick, o.piece, o.size) : relicCardThumb(o.pick, o.size));
const goSoft = () => {
  soft = true; worker?.terminate(); worker = null;
  const left = [...jobs.values()]; jobs.clear(); byKey.clear();
  left.forEach((j) => j.done(here(j)));
};
const getWorker = () => {
  if (worker || soft) return worker;
  try {
    if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" || !OffscreenCanvas.prototype.convertToBlob) throw new Error("일꾼 없음");
    worker = new Worker(new URL("./relic.worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      const j = jobs.get(data.id);
      if (data.err || !data.blob) { goSoft(); return; }
      if (!j) return;
      jobs.delete(data.id); byKey.delete(j.key);
      j.done(URL.createObjectURL(data.blob));
      if (!jobs.size) { clearTimeout(idle); idle = setTimeout(() => { if (!jobs.size) { worker?.terminate(); worker = null; } }, 8000); }
    };
    worker.onerror = goSoft;
  } catch { goSoft(); }
  return worker;
};
// 단추 아이콘은 그림에 안 들어가니 열쇠에서도 뺀다
const keyOf = (p, piece, size) => [p.core, p.frame, p.border, p.bg, p.bar, piece || "card", size].join("-");
function load(p, piece, size, key) {
  if (byKey.has(key)) return byKey.get(key);
  const w = getWorker();
  if (!w) { const u = here({ pick: p, piece, size }); urls.set(key, u); return Promise.resolve(u); }
  const id = ++seq;
  const pr = new Promise((ok) => { jobs.set(id, { pick: p, piece, size, key, done: (u) => { urls.set(key, u); ok(u); } }); });
  byKey.set(key, pr);
  w.postMessage({ id, thumb: { pick: p, piece, size } });
  return pr;
}
export function useRelicThumb(pick, piece, size) {
  const p = normPick(pick), key = keyOf(p, piece, size), done = urls.get(key);
  const [url, setUrl] = useState(done || "");
  useEffect(() => {
    let on = true;
    if (!urls.has(key)) load(p, piece, size, key).then((u) => { if (on) setUrl(u); });
    else setUrl(urls.get(key)); // eslint-disable-line react-hooks/set-state-in-effect
    return () => { on = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return done || url;
}
