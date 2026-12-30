"use client";

// 📌 유물 「사건의 지평선」 카드 겹(2026-11-02 운영자 "이제 한 번 사이트에 넣어봐") — 카드 안 아무 데나 두면 부모(카드)를 덮는 캔버스 둘을 그린다
//    아래 겹(z 0) — 배경 · 사진 뒤 그림 · 사진 자리(카드 글자 칸 z-10 보다 아래) / 위 겹(z 11) — 사진 앞 그림 · 레벨바 · 카드 테두리 · 이어지는 연출 · 레벨업 효과
//    그림은 lib/relic(시안 코드 그대로) — 칸은 기기 화소에 맞춰, 선은 매끈하게(lib/relic/draw). 한 바퀴 7.04초, 12장/초 안팎(레벨업 중엔 20장)
//    카드 자리(사진 · 막대 · 이름 · 글자 칸)는 카드 DOM 을 재서 맞춘다: [data-relic-avatar](사진 칸) · [data-skin-bar](막대) · [data-relic-level](레벨 숫자 — 레벨업 때 색 어긋남)
//    preview — 인벤토리 미리보기 카드(360 × 556 판, 글자 없음). still — 멈춘 한 장(움직임 줄이기도 같다)
//    levelUpAt — 바뀔 때마다 레벨업 효과 한 번(약 4.5초). xpAt — 바뀔 때마다 「조각끼리 이어지는 연출」 한 번(약 4초 — XP 를 얻을 때. 운영자 "XP 얻을 때의 효과 아니었어?").
//    📌 2026-12-27 카드 밖으로 나오는 테두리(렌즈 테 · 지평선 잠식 — lib/relic/out): 두 캔버스가 카드보다 사방 18px 크고, 카드 몸을 테두리 모양대로 잘라 그린다.
//       부르는 카드는 relicOut(pick) 이면 overflow-hidden · 바탕 · 얇은 테를 비운다(그대로 두면 테두리가 안으로 휜 자리에 원래 카드 모서리가 삐져나온다)
//    pct 0~1 — 레벨 진행(막대 — 이어지는 연출도 이 앞머리에서 터진다)
//    📌 2026-12-27 "사건의 지평선 때문에 버벅이는 경우" — 계산 · 그리기는 화면 밖 일꾼(relic.worker) 하나가 카드들을 돌아가며 그리고, 화면은 다 된 그림만 갈아 끼운다.
//       일꾼을 못 쓰는 브라우저(또는 일꾼이 죽었을 때)는 예전처럼 화면에서 그린다. rest — 창에 가려진 카드는 쉰다(레벨업 · XP 연출은 그대로)
import { useEffect, useRef, useSyncExternalStore } from "react";
import { normPick, coreColors, PREVIEW_GEO, LOOP_MS } from "@/lib/relic";
import { outBorderOf, OUT } from "@/lib/relic/out";
import { paintRelic } from "./relicPaint";

const LV_MS = 4500;

// 카드 재기 — 그림 판은 칸(3px) 정수배로 맞춘 폭(k 배 — 1 에 아주 가깝다)
// flat — 기울인 3D 판(시즌 패스 창) 위의 카드: 화면 자리는 비뚤어지니 놓인 자리(offset)로 잰다. svg 는 offset 이 없어 감싼 칸으로
function flatRect(card, el) {
  let e = el;
  while (e && !(e instanceof HTMLElement)) e = e.parentElement;
  if (!e) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  let left = 0, top = 0;
  for (let n = e; n && n !== card; n = n.offsetParent) { left += n.offsetLeft; top += n.offsetTop; }
  const width = e.offsetWidth, height = e.offsetHeight;
  return { left, top, right: left + width, bottom: top + height, width, height };
}
function measureCard(card, flat = false) {
  const rectOf = (el) => (flat ? flatRect(card, el) : el.getBoundingClientRect());
  const R = rectOf(card);
  if (!R.width || !R.height) return null;
  const sx = card.offsetWidth ? R.width / card.offsetWidth : 1; // 화면 배율(transform)이 걸렸으면 되돌려 잰다
  const cw = R.width / sx, ch = R.height / sx;
  const CW = Math.round(cw / 3), k = (CW * 3) / cw, CH = Math.round((ch * k) / 3);
  const box = (r) => [((r.left - R.left) / sx) * k, ((r.top - R.top) / sx) * k, ((r.right - R.left) / sx) * k, ((r.bottom - R.top) / sx) * k];
  const shown = (el) => { const r = rectOf(el); if (!r.width || !r.height) return null; const cs = getComputedStyle(el); return cs.visibility === "hidden" || cs.display === "none" ? null : r; };
  // 사진 — 보이는 [data-relic-avatar] 안에서 가장 작은 정사각 사진(지름 40px 넘게)
  let pc = [76 * k, 76 * k, 34 * k], avatarBox = null;
  for (const el of card.querySelectorAll("[data-relic-avatar]")) {
    if (!shown(el)) continue;
    avatarBox = el;
    let best = null;
    for (const e of el.querySelectorAll("img, span, div")) { const r = rectOf(e); if (r.width / sx >= 40 && Math.abs(r.width - r.height) < 2 && (!best || r.width < best.width)) best = r; }
    const r = best || rectOf(el), b = box(r);
    pc = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, (b[2] - b[0]) / 2];
    break;
  }
  // 막대 — 보이지 않게 숨겨 둔 기본 막대 자리도 그대로 잰다
  let bar = null;
  for (const el of card.querySelectorAll("[data-skin-bar]")) { const r = rectOf(el); if (r.width && r.height) { bar = box(r); break; } }
  const W = CW * 3, H = CH * 3;
  if (!bar) bar = [28 * k, H * 0.52, W - 28 * k, H * 0.52 + 10];
  // 글자 · 아이콘 칸 — 보이는 잎 글자 + 작은 그림(사진 칸 · 뒤 큰 숫자 · 캔버스 빼고). 이름 왼쪽 끝 = 사진 오른쪽에 처음 나오는 글자
  const text = [];
  let nx = pc[0] + pc[2] + 30;
  let nameSeen = false;
  for (const e of card.querySelectorAll("*")) {
    if (e.tagName === "CANVAS" || (avatarBox && avatarBox.contains(e))) continue;
    const isText = e.children.length === 0 && (e.textContent || "").trim() && e.tagName !== "svg";
    const isIcon = ((e.tagName === "svg" || e.tagName === "IMG") && !e.closest("svg svg")) || e.classList.contains("rl-ico"); // rl-ico: 유물 단추 아이콘(RelicIcon)
    if (!isText && !isIcon) continue;
    const r = shown(e);
    if (!r) continue;
    if (isIcon && (r.width / sx > 64 || r.height / sx > 64)) continue;
    const cs = getComputedStyle(e);
    if (parseFloat(cs.fontSize) / 1 > 100 || parseFloat(cs.opacity) < 0.2) continue;
    const b = box(r);
    text.push([b[0] - 4, b[1] - 4, b[2] + 4, b[3] + 4]);
    if (!nameSeen && isText && b[1] < pc[1] + pc[2] && b[0] > pc[0]) { nx = b[0]; nameSeen = true; }
  }
  return {
    W, H, CW, CH, R: (parseFloat(getComputedStyle(card).borderTopLeftRadius) || 24) * k,
    CX: pc[0], CY: pc[1], PR: pc[2], NX: nx,
    BX0: bar[0], BX1: bar[2], BY: (bar[1] + bar[3]) / 2, BW: Math.round((bar[2] - bar[0]) / 3), TEXT: text,
  };
}
// 레벨업 새 숫자 색 어긋남 — 숫자 글자에 코어 색 · 흰 그림자를 좌우로 어긋나게 잠깐(흐림 없음)
function glitch(card, core) {
  const el = card.querySelector("[data-relic-level]");
  if (!el?.animate) return;
  const c = coreColors(core);
  el.animate(
    [
      { textShadow: `-7px 0 ${c.p3}, 7px 0 rgba(255,255,255,0.85)` },
      { textShadow: `-4px 0 ${c.p3}, 4px 0 rgba(255,255,255,0.6)`, offset: 0.4 },
      { textShadow: `-1px 0 ${c.p3}, 1px 0 rgba(255,255,255,0.3)`, offset: 0.8 },
      { textShadow: "0 0 rgba(0,0,0,0), 0 0 rgba(0,0,0,0)" },
    ],
    { duration: 1100, easing: "steps(7, end)" }
  );
}

const LINK_MS = 4000;

// 일꾼 하나를 모든 카드가 같이 쓴다. soft — 일꾼 없이 화면에서 그리기(한 번 켜지면 이 화면에서는 계속)
let worker = null, soft = false, seq = 0;
const waits = new Map(), softSubs = new Set();
const canWork = () => typeof Worker !== "undefined" && typeof ImageBitmapRenderingContext !== "undefined" && typeof OffscreenCanvas !== "undefined" && !!OffscreenCanvas.prototype.transferToImageBitmap;
const goSoft = () => { if (soft) return; soft = true; worker?.terminate(); worker = null; waits.clear(); softSubs.forEach((f) => f()); };
const getWorker = () => {
  if (worker || soft) return worker;
  try {
    if (!canWork()) throw new Error("일꾼 없음");
    worker = new Worker(new URL("./relic.worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => { if (data.err) goSoft(); else { const f = waits.get(data.id); waits.delete(data.id); if (f) f(data); else { data.u.close(); data.v.close(); } } };
    worker.onerror = goSoft;
  } catch { goSoft(); }
  return worker;
};
const subSoft = (f) => { softSubs.add(f); return () => softSubs.delete(f); };
const isSoft = () => soft || !canWork();

export default function RelicLayers({ pick, pct = 0.49, levelUpAt = 0, xpAt = 0, preview = false, still = false, flat = false, rest = false }) {
  const underRef = useRef(null);
  const overRef = useRef(null);
  const st = useRef({ geo: null, pick: normPick(pick), pct, prevPct: pct, lvStart: 0, lvFrom: pct, glitched: false, linkStart: 0, dirty: true, rest });
  const drawHere = useSyncExternalStore(subSoft, isSoft, () => false);
  // 받은 값 — 그리기 고리가 늘 최신을 읽게
  const s = st.current;
  const np = normPick(pick), out = !!outBorderOf(np.border);
  if (JSON.stringify(np) !== JSON.stringify(s.pick)) { s.pick = np; s.dirty = true; }
  if (pct !== s.pct) { s.prevPct = s.pct; s.pct = pct; s.dirty = true; }
  const wake = useRef(null); // 자고 있는 그리기 고리를 바로 깨운다
  const pickKey = JSON.stringify(np);
  useEffect(() => { st.current.rest = rest; wake.current?.(); }, [rest, pickKey, pct]);
  useEffect(() => {
    if (!levelUpAt) return;
    const c = st.current;
    c.lvStart = performance.now();
    c.lvFrom = c.prevPct;
    c.glitched = false;
    wake.current?.();
  }, [levelUpAt]);
  useEffect(() => {
    if (!xpAt) return;
    st.current.linkStart = performance.now();
    wake.current?.();
  }, [xpAt]);

  useEffect(() => {
    const under = underRef.current, over = overRef.current, card = under?.parentElement;
    if (!under || !over || !card) return;
    const id = ++seq;
    let raf = 0, timer = 0, last = -1e9, measured = -1e9, alive = true, visible = true, busy = false, sentGeo = null, geoText = "", w = 1, h = 1;
    const a = under.getContext(drawHere ? "2d" : "bitmaprenderer"), b = over.getContext(drawHere ? "2d" : "bitmaprenderer");
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); if (visible) wake.current?.(); }) : null;
    io?.observe(card);
    const remeasure = () => {
      const c = st.current;
      const g = preview ? PREVIEW_GEO : measureCard(card, flat || !!card.closest("[data-folding]")) || c.geo, text = JSON.stringify(g); // 자리가 그대로면 같은 것을 계속 쓴다(재 둔 값을 버리지 않게)
      const r = flat ? { width: card.offsetWidth, height: card.offsetHeight } : card.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      const grow = out && card.offsetWidth ? (OUT * 2 * r.width) / card.offsetWidth : 0; // 카드 밖 여백(화면 px — 화면 배율까지)
      const nw = Math.max(1, Math.round((r.width + grow) * dpr)), nh = Math.max(1, Math.round((r.height + grow) * dpr));
      if (text !== geoText || !c.geo) { geoText = text; c.geo = g; c.dirty = true; }
      if (nw !== w || nh !== h) { w = nw; h = nh; c.dirty = true; }
    };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { measured = -1e9; wake.current?.(); }) : null;
    ro?.observe(card);
    const draw = (now) => {
      const c = st.current, geo = c.geo;
      if (!geo) return;
      const t = still || reduce ? 0.3 : (now % LOOP_MS) / LOOP_MS;
      let lvP = null;
      if (!preview && c.lvStart && now - c.lvStart < LV_MS) {
        lvP = (now - c.lvStart) / LV_MS;
        if (lvP >= 0.62 && !c.glitched) { c.glitched = true; glitch(card, c.pick.core); }
      }
      const linkT = !preview && lvP == null && c.linkStart && now - c.linkStart < LINK_MS ? (now - c.linkStart) / LINK_MS : null;
      const job = { pick: c.pick, pct: c.pct, t, lvP, lvFrom: c.lvFrom, linkT, cardW: card.offsetWidth };
      const fit = () => { for (const cv of [under, over]) if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } };
      if (drawHere) { fit(); paintRelic(a, b, { ...job, geo }); c.dirty = false; return; }
      const wk = getWorker();
      if (!wk) return;
      busy = true;
      c.dirty = false;
      waits.set(id, ({ u, v }) => {
        busy = false;
        if (!alive) { u.close(); v.close(); return; }
        for (const [cv, x, bmp] of [[under, a, u], [over, b, v]]) { if (cv.width !== bmp.width || cv.height !== bmp.height) { cv.width = bmp.width; cv.height = bmp.height; } x.transferFromImageBitmap(bmp); }
      });
      wk.postMessage({ id, w, h, geo: sentGeo === geo ? null : geo, ...job });
      sentGeo = geo;
    };
    // 📌 2026-12-30 "렉" — 화면이 바뀔 때마다(320Hz 면 1초에 320번) 돌지 않고, 다음에 그릴 때까지 잔다. step 이 몇 ms 뒤에 다시 볼지 돌려준다
    const step = (now) => {
      if (busy) return 12;
      if (!visible || document.hidden) return 250;
      if (now - measured > 2000) { remeasure(); measured = now; }
      const c = st.current, lvOn = (c.lvStart && now - c.lvStart < LV_MS) || (c.linkStart && now - c.linkStart < LINK_MS);
      if (c.rest && !lvOn && !c.dirty) return 250; // 창에 가려진 카드
      const gap = still || reduce ? (c.dirty ? 0 : 1e9) : lvOn ? 50 : 83;
      if (now - last < gap) return Math.min(500, gap - (now - last));
      last = now;
      draw(now);
      return Math.min(500, still || reduce ? 500 : gap);
    };
    const loop = (now) => {
      if (!alive) return;
      const ms = step(now);
      clearTimeout(timer);
      timer = setTimeout(() => { raf = requestAnimationFrame(loop); }, Math.max(0, ms - 5));
    };
    wake.current = () => { clearTimeout(timer); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => { alive = false; wake.current = null; clearTimeout(timer); cancelAnimationFrame(raf); io?.disconnect(); ro?.disconnect(); waits.delete(id); worker?.postMessage({ drop: id }); };
  }, [preview, still, flat, out, drawHere]);

  const base = out
    ? { position: "absolute", left: -OUT, top: -OUT, width: `calc(100% + ${OUT * 2}px)`, height: `calc(100% + ${OUT * 2}px)`, maxWidth: "none", pointerEvents: "none" }
    : { position: "absolute", left: 0, top: 0, width: "100%", height: "100%", pointerEvents: "none" };
  return (
    <>
      <canvas key={drawHere ? "u2" : "u"} ref={underRef} aria-hidden style={{ ...base, zIndex: 0 }} />
      <canvas key={drawHere ? "o2" : "o"} ref={overRef} aria-hidden style={{ ...base, zIndex: 11 }} />
    </>
  );
}
