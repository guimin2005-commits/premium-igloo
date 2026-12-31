"use client";

// 📌 폰 · 폴드 항해 지도(2026-12-31 운영자 "모바일 지도는 근데 좀 그렇다 · 탐사하는 맛이 없어" → 체험 시안 .claude/mockups/season3/voyagemap.mjs "이대로 만들어")
//    화면보다 큰 우주를 손가락으로 끌고 다닌다. 안 가 본 곳은 안개가 덮고, 가 본 행성 둘레와 지나온 길만 걷혀 있다. 새로 도착한 뒤 처음 열면 그 자리 안개가 걷힌다.
//    · 자리는 lib/exploreWorld PHONE_POS(떠도는 행성은 PHONE_ROGUE) × Z. 가로로 펼친 화면(side)은 우주도 가로로(왼쪽 = 출발)
//    · 카메라 = 가운데 자리(cx · cy)와 배율 z, 화면 속 가운데 높이 oy(아래 판이 올라오면 그만큼 위로). 전부 ref 에 두고 DOM 을 직접 옮긴다
//    · ⚠ rAF 는 끌기 · 미끄러짐 · 카메라 옮김 · 출발 · 안개 걷힘 동안만 돈다(kick). 가만히 있으면 0
//    · 항행 중 배 자리는 부모가 1초마다 주는 tick 으로 옮긴다
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { phonePosOf } from "@/lib/exploreWorld";
import { SPIN, sheetFile } from "@/lib/exploreSheet";
import { fitScale } from "@/lib/windowFit";
import { SP, Cells, clamp, ease, dirOf, flameRow, shipSrc, SHIP, SHIP_BG, sheetSize, sheetAnim } from "./exploreUi";

// Z 행성 사이 — 📌 2027-01-01 운영자 "모바일 지도 탭 좀 더 넓혀 행성별 거리를 왜캐 좁냐" → 2.5 → 3.5. 고르거나 항행 중일 때는 두 곳이 다 보이게 카메라가 물러난다(MIN 까지)
const Z = 3.5, MIN = 0.32, PAD = 210, FOG = 6, FM = 480, VIO = "#b9a6ff", BG = "#07061a", SEEN_KEY = "explore-map-seen";
const SHADE = `0 0 5px ${BG}, 0 0 5px ${BG}, 0 0 8px ${BG}`;

// ── 우주 자리 · 항로 ──
function geoOf(nodes, edges, side) {
  const pos = {};
  for (const n of nodes) {
    const [x, y] = phonePosOf(n);
    pos[n.key] = side ? [PAD + (584 - y) * Z, PAD + (x - 62) * Z * 0.92 + 40] : [PAD + (x - 62) * Z, PAD + (y - 106) * Z];
  }
  const all = Object.values(pos), GW = Math.max(...all.map((p) => p[0])) + PAD, GH = Math.max(...all.map((p) => p[1])) + PAD;
  // 휜 길 — 다른 행성을 덮으면 반대로 휜다(떠도는 행성 자리에 따라). 어느 쪽에서 떠나도 같은 길
  const raw = (a, b, s) => (t) => {
    const [ax, ay] = pos[a], [bx, by] = pos[b], k = Math.sin(t * Math.PI) * s;
    return [ax + (bx - ax) * t + k * (by - ay) * 0.12, ay + (by - ay) * t - k * (bx - ax) * 0.1];
  };
  const bow = new Map();
  for (const { a, b } of edges) {
    if (!pos[a] || !pos[b]) continue;
    const room = (s) => {
      const c = raw(a, b, s);
      let m = Infinity;
      for (let i = 1; i < 40; i++) { const [x, y] = c(i / 40); for (const k in pos) if (k !== a && k !== b) m = Math.min(m, Math.hypot(x - pos[k][0], y - pos[k][1])); }
      return m;
    };
    bow.set(`${a}|${b}`, room(1) < 74 && room(-1) >= 74 ? -1 : 1);
  }
  const curve = (a, b) => {
    if (bow.has(`${a}|${b}`) || !bow.has(`${b}|${a}`)) return raw(a, b, bow.get(`${a}|${b}`) || 1);
    const c = raw(b, a, bow.get(`${b}|${a}`));
    return (t) => c(1 - t);
  };
  // 배가 다니는 몫 — 출발 행성 밖 ~ 도착 행성 앞
  const span = (a, b) => {
    const c = curve(a, b), far = (t, k) => { const [x, y] = c(t); return Math.hypot(x - pos[k][0], y - pos[k][1]) > 96; };
    let t0 = 0, t1 = 1;
    while (t0 < 0.45 && !far(t0, a)) t0 += 0.01;
    while (t1 > 0.55 && !far(t1, b)) t1 -= 0.01;
    return [t0, t1];
  };
  return { pos, GW, GH, curve, span };
}

// ── 안개 — 작은 캔버스(1/6)에 미리 구운 둥근 얼룩으로. ⚠ 둥근 그라데이션을 바로 칠하면 그물 무늬가 생긴다 ──
const blobOf = (rgb, core) => {
  const S = 96, c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d"), im = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const r = Math.hypot(x - S / 2 + 0.5, y - S / 2 + 0.5) / (S / 2), t = clamp((1 - r) / (1 - core), 0, 1), i = (y * S + x) * 4;
    im.data[i] = rgb[0]; im.data[i + 1] = rgb[1]; im.data[i + 2] = rgb[2]; im.data[i + 3] = 255 * t * t * (3 - 2 * t);
  }
  g.putImageData(im, 0, 0);
  return c;
};
let fogCache = null; // { w, h, cloud, hole }
function fogParts(w, h) {
  if (fogCache?.w === w && fogCache.h === h) return fogCache;
  const cloud = document.createElement("canvas");
  cloud.width = w; cloud.height = h;
  const g = cloud.getContext("2d"), B = [[104, 78, 190], [62, 74, 172], [138, 82, 178], [44, 98, 150]].map((c) => blobOf(c, 0));
  g.fillStyle = "rgba(33,27,82,.7)";
  g.fillRect(0, 0, w, h);
  let s = 4242;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0, n = Math.round((w * h) / 350); i < n; i++) {
    const x = rnd() * w, y = rnd() * h, r = 10 + rnd() * rnd() * 56;
    g.globalAlpha = 0.07 + rnd() * 0.13;
    g.drawImage(B[(rnd() * 4) | 0], x - r * 1.35, y - r * 0.8, r * 2.7, r * 1.6);
  }
  fogCache = { w, h, cloud, hole: blobOf([0, 0, 0], 0.4) };
  return fogCache;
}

const CSS = `
.xpm-sky { overflow: hidden; overflow: clip; touch-action: none; cursor: grab } .xpm-sky:active { cursor: grabbing }
.xpm-sky button { padding: 0; border: 0; background: none; outline: none; cursor: pointer; -webkit-tap-highlight-color: transparent }
.xpm-sky button:focus-visible { outline: 2px solid ${SP.hi} !important; outline-offset: 2px !important }
.xpm-w { position: absolute; left: 0; top: 0; transform-origin: 0 0; will-change: transform }
.xpm-n { position: absolute; width: 270px; height: 270px; background-repeat: no-repeat; image-rendering: pixelated; transition: filter 1.2s; pointer-events: none }
.xpm-lb { position: absolute; width: 160px; margin-left: -80px; transform: scale(var(--k, 1)); transform-origin: 50% 0; display: flex; flex-direction: column; align-items: center; gap: 5px; font-size: 15px; line-height: 18px; font-weight: 900; white-space: nowrap; text-shadow: ${SHADE}; pointer-events: none; transition: opacity .5s }
.xpm-pg { position: absolute; width: 120px; height: 120px; margin: -60px 0 0 -60px; box-sizing: border-box; border-radius: 50%; border: 2px solid ${SP.amber}; pointer-events: none; animation: xpm-pg 2.6s ease-out infinite }
@keyframes xpm-pg { 0% { transform: scale(.55); opacity: .9 } 100% { transform: scale(1.7); opacity: 0 } }
.xpm-go { stroke-dasharray: 2 14; animation: xpm-go 1.1s linear infinite }
@keyframes xpm-go { to { stroke-dashoffset: -16 } }
.xpm-rt { transition: opacity .7s }
.xpm-new .xpm-lb, .xpm-new .xpm-pg, .xpm-new .xpm-rt { opacity: 0 !important }
.xpm-ch { position: absolute; width: 52px; height: 52px; margin: -26px 0 0 -26px; box-sizing: border-box; border-radius: 50%; opacity: 0; transition: opacity .2s }
.xpm-ar { position: absolute; left: 50%; top: 50%; width: 0; height: 0 }
.xpm-ar::after { content: ""; position: absolute; left: 29px; top: -6px; border-left: 9px solid var(--c); border-top: 6px solid transparent; border-bottom: 6px solid transparent }
@media (prefers-reduced-motion: reduce) { .xpm-pg, .xpm-go { animation: none !important } }`;

const readSeen = () => { try { const v = JSON.parse(window.localStorage.getItem(SEEN_KEY) || "null"); return Array.isArray(v) ? v : null; } catch { return null; } };
const writeSeen = (v) => { try { window.localStorage.setItem(SEEN_KEY, JSON.stringify(v)); } catch {} };

// L 화면 틀(ExplorePhone phoneLay) · dockH 아래 판 키 · sel 고른 곳 · needOf 드는 연료 · tick 항행 중 1초마다 바뀌는 값 · nowS 서버 시계
// ref.launch(view) — 출발: 배가 행성 곁에서 항로로 떠오르고 카메라가 따라간다(끝나면 resolve) · home 내 자리로 · look(key) 비추기만
const ExplorePhoneMap = forwardRef(function ExplorePhoneMap({ L, view, sel, dockH, needOf, tick, nowS, calm, camRef, onPick, onClear }, ref) {
  const { SW, H, side } = L, tr = view.travel, at = view.at;
  const sig = `${side}|${view.nodes.map((n) => `${n.key}${n.x},${n.y}`).join(";")}|${view.edges.map((e) => `${e.a}${e.b}`).join(";")}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(() => geoOf(view.nodes, view.edges, side), [sig]);
  const [fresh, setFresh] = useState(false); // 방금 도착한 자리 안개가 걷히는 동안(이름 · 길을 잠깐 뺀다)
  const [off, setOff] = useState(false); // 출발 장면
  const skyRef = useRef(null), wRef = useRef(null), fogRef = useRef(null), lnRef = useRef(null), shipRef = useRef(null), chips = useRef({});
  const S = useRef({ cx: 0, cy: 0, z: 1, vx: 0, vy: 0, oy: 0, zt: null, glide: null, drag: null, dragged: false, follow: true, keep: false, launch: null, grow: null, burst: 0, raf: 0, last: 0, born: 0, k: "", lines: null });
  const P = useRef(null), F = useRef(null);
  useLayoutEffect(() => { P.current = { L, geo, view, sel, dockH, calm, fresh, off, tr, at }; });

  // ── 손으로 옮기는 것들 — 늘 P(지금 값)를 읽는다. 처음 한 번만 만든다
  if (F.current === null) {
    const f = {};
    f.vp = () => { const { L: l, dockH: d } = P.current, y1 = l.H - (l.side ? 0 : l.TAB + d); return { cx: l.SW / 2, cy: (54 + y1) / 2, y0: 54, y1 }; };
    f.scr = (x, y) => { const s = S.current; return [(x - s.cx) * s.z + P.current.L.SW / 2, (y - s.cy) * s.z + s.oy]; };
    f.park = (k) => { const [x, y] = P.current.geo.pos[k]; return [x - 88, y - 78]; };
    // 배 자리 — 항행 중이면 항로 위(서버 시각), 아니면 행성 왼쪽 위
    f.shipXY = () => {
      const { tr: t, geo: g, at: a } = P.current;
      if (!t || !g.pos[t.from] || !g.pos[t.to]) return { x: f.park(a)[0], y: f.park(a)[1], dir: 1, row: 0, t: 0 };
      const p = clamp((nowS() - t.startAt) / Math.max(1, t.endAt - t.startAt), 0, 1), c = g.curve(t.from, t.to), [t0, t1] = g.span(t.from, t.to), q = t0 + p * (t1 - t0);
      const [x, y] = c(q), [nx, ny] = c(Math.min(1, q + 0.01));
      return { x, y, dir: dirOf(Math.atan2(ny - y, nx - x)), row: flameRow(t.mode, Math.floor(Date.now() / 250) % 2), t: q };
    };
    f.seat = (x, y, dir, row) => {
      const el = shipRef.current;
      if (!el) return;
      el.style.left = `${Math.round(x - SHIP / 2)}px`;
      el.style.top = `${Math.round(y - SHIP / 2)}px`;
      el.style.backgroundPosition = `${-dir * SHIP}px ${-row * SHIP}px`;
    };
    f.fog = (trail) => {
      const cv = fogRef.current, { geo: g, view: v, tr: t } = P.current, s = S.current;
      if (!cv) return;
      const { cloud, hole } = fogParts(cv.width, cv.height), c = cv.getContext("2d");
      c.globalCompositeOperation = "copy";
      c.drawImage(cloud, 0, 0);
      c.globalCompositeOperation = "destination-out";
      const dig = (x, y, r) => c.drawImage(hole, (x + FM - r) / FOG, (y + FM - r) / FOG, (r * 2) / FOG, (r * 2) / FOG);
      const seen = new Set(v.nodes.filter((n) => n.seen).map((n) => n.key));
      for (const k of seen) dig(...g.pos[k], s.grow?.k === k ? s.grow.r : 250);
      for (const e of v.edges) if (seen.has(e.a) && seen.has(e.b) && s.grow?.k !== e.a && s.grow?.k !== e.b) { const p = g.curve(e.a, e.b); for (let i = 1; i < 11; i++) dig(...p(i / 11), 120); }
      const go = trail || (t && { a: t.from, b: t.to, t: f.shipXY().t });
      if (go) { const p = g.curve(go.a, go.b); for (let i = 0; i <= go.t; i += 0.04) dig(...p(i), 150); dig(...p(go.t), 150); }
    };
    // 화면에 놓기 — 우주 · 하늘(camRef, 칸) · 화면 밖 행성 화살표
    f.place = () => {
      const s = S.current, w = wRef.current, { L: l, geo: g, view: v, sel: picked, fresh: nw, off: fly, tr: t, at: a } = P.current;
      if (!w) return;
      const e = 150;
      s.cx = clamp(s.cx, e, g.GW - e);
      s.cy = clamp(s.cy, e, g.GH - e);
      const [tx, ty] = f.scr(0, 0);
      w.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${s.z.toFixed(4)})`;
      const lk = (1 / s.z).toFixed(2);
      if (lk !== s.k) { s.k = lk; w.style.setProperty("--k", lk); }
      camRef.current = { x: s.cx / 3, y: s.cy / 3 };
      const b = f.vp(), X0 = 40, X1 = l.SW - 40, Y0 = b.y0 + 34, Y1 = b.y1 - 40, put = [], solid = [], hide = !!picked || fly || nw, ship = f.shipXY();
      for (const n of v.nodes) {
        const [x, y] = f.scr(...g.pos[n.key]);
        if (x > -60 && x < l.SW + 60 && y > b.y0 - 60 && y < b.y1 + 60) { solid.push([x, y, 104], [x, y + 80 * s.z, 74]); if (n.key === a && !t) solid.push([x - 88, y - 78, 86]); }
      }
      for (const k in chips.current) {
        const el = chips.current[k];
        if (!el) continue;
        const me = k === "*ship", [x, y] = me ? (t ? f.scr(ship.x, ship.y) : f.scr(...g.pos[a])) : f.scr(...g.pos[k]), hx = me && !t ? x - 40 : x, hy = me && !t ? y - 40 : y;
        const inn = hx > -34 && hx < l.SW + 34 && hy > b.y0 - 26 && hy < b.y1 + 34;
        el.style.opacity = inn || hide ? 0 : 1;
        el.style.visibility = inn || hide ? "hidden" : "visible";
        if (inn) continue;
        const dx = x - b.cx, dy = y - b.cy, q = Math.min(dx > 0 ? (X1 - b.cx) / dx : dx < 0 ? (X0 - b.cx) / dx : 9, dy > 0 ? (Y1 - b.cy) / dy : dy < 0 ? (Y0 - b.cy) / dy : 9);
        let px = b.cx + dx * q, py = b.cy + dy * q;
        const onX = px <= X0 + 2 || px >= X1 - 2;
        // 행성 · 이름 · 다른 화살표와 겹치면 가장자리를 따라 비킨다
        for (let r = 0; r < 4; r++) for (const o of put.concat(solid)) {
          const need = o[2] || 72;
          if (Math.hypot(o[0] - px, o[1] - py) >= need) continue;
          if (onX) { const d = Math.sqrt(need * need - (o[0] - px) ** 2) + 2; py = o[1] + (py >= o[1] ? d : -d); if (py > Y1) py = o[1] - d; if (py < Y0) py = o[1] + d; }
          else { const d = Math.sqrt(need * need - (o[1] - py) ** 2) + 2; px = o[0] + (px >= o[0] ? d : -d); if (px > X1) px = o[0] - d; if (px < X0) px = o[0] + d; }
        }
        px = clamp(px, X0, X1);
        py = clamp(py, Y0, Math.max(Y0, Y1));
        put.push([px, py]);
        el.style.left = `${px.toFixed(1)}px`;
        el.style.top = `${py.toFixed(1)}px`;
        const an = Math.atan2(y - py, x - px), fu = el.querySelector("[data-fu]");
        el.querySelector(".xpm-ar").style.transform = `rotate(${an.toFixed(3)}rad)`;
        if (fu) fu.style.top = Math.sin(an) > 0.35 ? "-9px" : "44px";
      }
    };
    f.goTo = (x, y, ms = 720, z = 1) => {
      const s = S.current, m = P.current.calm ? 1 : ms;
      s.vx = s.vy = 0;
      s.zt = null;
      s.glide = { x0: s.cx, y0: s.cy, z0: s.z, x1: x, y1: y, z1: z, t0: performance.now(), ms: m };
      f.kick();
    };
    // 고른 곳 — 지금 자리와 같이 보이게(멀면 멀어진다). 갈 수 없는 곳은 그 자리로
    f.fit = (k) => {
      const { geo: g, at: a, view: v, L: l } = P.current, p = g.pos[k], b = f.vp();
      if (!p) return;
      if (!v.nodes.find((n) => n.key === k)?.open || k === a) return f.goTo(p[0], p[1] + 14, 620, 1);
      const q = [g.pos[a][0] - 30, g.pos[a][1] - 24], z = clamp(Math.min((l.SW - 170) / Math.max(1, Math.abs(q[0] - p[0])), (b.y1 - b.y0 - (l.tiny ? 150 : l.H < 640 ? 100 : 190)) / Math.max(1, Math.abs(q[1] - p[1]))), MIN, 1);
      f.goTo((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + (l.tiny ? 30 : 12), 760, z);
    };
    // 항행 중 — 떠난 곳과 갈 곳이 이름까지 함께 보이게(배는 그 사이). [x, y, 배율]
    f.trip = (t) => { const { geo: g, L: l } = P.current, a = g.pos[t.from], b = g.pos[t.to], v = f.vp(); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + (l.tiny ? 24 : 12), clamp(Math.min((l.SW - 150) / Math.max(1, Math.abs(a[0] - b[0])), (v.y1 - v.y0 - (l.tiny ? 150 : l.H < 640 ? 100 : 190)) / Math.max(1, Math.abs(a[1] - b[1]))), MIN, 1)]; };
    f.home = (ms = 700) => { const { tr: t, geo: g, at: a } = P.current; S.current.follow = true; if (t) { const [x, y, z] = f.trip(t); f.goTo(x, y, ms, z); } else f.goTo(...g.pos[a], ms); };
    f.kick = () => { const s = S.current; if (!s.raf) { s.last = performance.now(); s.raf = requestAnimationFrame(f.tick); } };
    f.wipe = () => { const c = lnRef.current; if (c) c.getContext("2d").clearRect(0, 0, c.width, c.height); };
    f.tick = (now) => {
      const s = S.current, { L: l, geo: g, at: a } = P.current, dt = clamp(now - s.last, 0, 40), lg = lnRef.current?.getContext("2d");
      s.last = now;
      s.raf = 0;
      let on = false;
      if (s.launch) {
        // 출발 — 배가 항로로 떠오르고 별이 줄지어 흐른다
        const q = s.launch, t = clamp((now - q.t0) / q.ms, 0, 1), k = ease(t), x = q.from[0] + (q.to[0] - q.from[0]) * k, y = q.from[1] + (q.to[1] - q.from[1]) * k, c = 1 - 0.9 ** (dt / 16), pw = Math.sin(t * Math.PI);
        f.seat(x, y, q.dir, flameRow(q.mode, Math.floor(now / 90) % 2));
        s.cx += (x + Math.cos(q.ang) * 50 - s.cx) * c;
        s.cy += (y + Math.sin(q.ang) * 50 - s.cy) * c;
        s.z += (1.12 - s.z) * (1 - 0.95 ** (dt / 16));
        if (lg) {
          s.lines ||= Array.from({ length: 26 }, () => [Math.random(), Math.random(), 0.5 + Math.random()]);
          lg.clearRect(0, 0, l.SW, l.H);
          lg.strokeStyle = q.mode === "hyper" ? "#ffe2ad" : "#cfe9ff";
          for (const n of s.lines) {
            n[0] = (n[0] - Math.cos(q.ang) * dt * 0.0011 * n[2] * (0.3 + pw) + 1) % 1;
            n[1] = (n[1] - Math.sin(q.ang) * dt * 0.0006 * n[2] * (0.3 + pw) + 1) % 1;
            const len = 46 * pw * n[2] * (q.mode === "hyper" ? 2 : 1);
            lg.globalAlpha = Math.min(1, 0.45 * pw * n[2]);
            lg.lineWidth = n[2] * 1.4;
            lg.beginPath();
            lg.moveTo(n[0] * l.SW, n[1] * l.H);
            lg.lineTo(n[0] * l.SW + Math.cos(q.ang) * len, n[1] * l.H + Math.sin(q.ang) * len);
            lg.stroke();
          }
        }
        on = true;
        if (t >= 1) { s.launch = null; f.wipe(); f.fog({ a: q.a, b: q.b, t: q.t }); setOff(false); s.follow = true; const [ex, ey, ez] = f.trip({ from: q.a, to: q.b }); f.goTo(ex, ey, 800, ez); q.done(); }
      } else if (s.glide) {
        const q = s.glide, t = clamp((now - q.t0) / q.ms, 0, 1), k = 1 - (1 - t) ** 3;
        s.cx = q.x0 + (q.x1 - q.x0) * k;
        s.cy = q.y0 + (q.y1 - q.y0) * k;
        s.z = q.z0 + (q.z1 - q.z0) * k;
        if (t >= 1) s.glide = null;
        on = true;
      } else if (!s.drag && Math.abs(s.vx) + Math.abs(s.vy) > 0.01) {
        s.cx += s.vx * dt;
        s.cy += s.vy * dt;
        const k = 0.95 ** (dt / 16);
        s.vx *= k;
        s.vy *= k;
        on = true;
      }
      if (s.zt != null && !s.glide && !s.launch) { s.z += (s.zt - s.z) * (1 - 0.84 ** (dt / 16)); if (Math.abs(s.zt - s.z) < 0.004) { s.z = s.zt; s.zt = null; } on = true; }
      if (s.grow) { s.grow.r = Math.min(250, s.grow.r + dt * 0.2); const end = s.grow.r >= 250; if (end) s.grow = null; f.fog(); on = true; }
      if (s.burst && lg) {
        const t = (now - s.burst) / 1100;
        lg.clearRect(0, 0, l.SW, l.H);
        if (t >= 1) s.burst = 0;
        else {
          const [x, y] = f.scr(...g.pos[a]);
          lg.globalAlpha = clamp(1 - t, 0, 1);
          lg.strokeStyle = SP.hi;
          for (const o of [0, 0.18]) if (t > o) { lg.lineWidth = 3 * (1 - t) + 0.5; lg.beginPath(); lg.arc(x, y, 40 + (t - o) * 300, 0, 7); lg.stroke(); }
          on = true;
        }
      }
      const oy = f.vp().cy;
      if (Math.abs(oy - s.oy) > 0.3) { s.oy = P.current.calm ? oy : s.oy + (oy - s.oy) * (1 - 0.86 ** (dt / 16)); on = true; }
      f.place();
      if (on || s.drag) f.kick();
    };
    F.current = f;
  }
  const fn = F.current;

  useImperativeHandle(ref, () => ({
    launch: (v) => new Promise((done) => {
      const t = v?.travel, g = P.current.geo;
      if (!t || !g.pos[t.from] || !g.pos[t.to] || P.current.calm) return done();
      const c = g.curve(t.from, t.to), [t0] = g.span(t.from, t.to), to = c(t0), q = c(Math.min(1, t0 + 0.03)), ang = Math.atan2(q[1] - to[1], q[0] - to[0]);
      Object.assign(S.current, { glide: null, zt: null, vx: 0, vy: 0, drag: null, launch: { t0: performance.now(), ms: 1700, from: fn.park(t.from), to, ang, dir: dirOf(ang), mode: t.mode, a: t.from, b: t.to, t: t0, done } });
      setOff(true);
      fn.kick();
      return undefined;
    }),
    home: () => fn.home(),
    // 고르지 않고 그쪽만 비추기(안개 속 행성 · 항행 중)
    look: (k) => { const s = S.current, p = P.current.geo.pos[k]; if (!p || s.launch) return; s.keep = !!P.current.sel; s.follow = false; fn.goTo(p[0], p[1], 620); },
  }), [fn]);

  // 처음 — 내 자리(항행 중이면 배)에서. 지난번 지도를 본 뒤 새로 도착한 곳이면 안개가 걷힌다
  useLayoutEffect(() => {
    const s = S.current, { geo: g, at: a, tr: t, view: v, calm: still } = P.current;
    [s.cx, s.cy, s.z = 1] = t ? fn.trip(t) : g.pos[a];
    s.oy = fn.vp().cy;
    s.born = performance.now();
    const old = readSeen(), seen = v.nodes.filter((n) => n.seen).map((n) => n.key);
    let id = 0;
    if (s.grow || (old && !t && !still && seen.includes(a) && !old.includes(a))) {
      s.grow = { k: a, r: 90 };
      s.burst = performance.now();
      setFresh(true);
      id = setTimeout(() => setFresh(false), 1300);
      fn.kick();
    }
    writeSeen(seen);
    return () => { clearTimeout(id); cancelAnimationFrame(s.raf); s.raf = 0; s.launch?.done(); s.launch = null; };
  }, [fn]);
  // 배 자리 · 안개 · 놓기 — 값이 바뀌거나 1초가 지날 때
  const fogP = tr ? Math.round(clamp((nowS() - tr.startAt) / Math.max(1, tr.endAt - tr.startAt), 0, 1) * 60) : -1;
  useLayoutEffect(() => {
    const s = S.current, p = fn.shipXY();
    if (s.launch) return;
    fn.seat(p.x, p.y, p.dir, p.row);
    if (P.current.tr && s.follow && !s.glide && !s.drag) [s.cx, s.cy, s.z] = fn.trip(P.current.tr);
    fn.place();
  }, [fn, tick, tr, at, geo, sel, fresh, off, SW, H, view]);
  useLayoutEffect(() => { if (!S.current.launch) fn.fog(); }, [fn, geo, view.nodes, fogP, tr?.to]);
  // 화면 크기가 바뀌면(접고 펼치기) 내 자리로
  const size = `${SW}x${H}|${side}`, sizeWas = useRef(size);
  useLayoutEffect(() => {
    if (sizeWas.current === size) return;
    sizeWas.current = size;
    const s = S.current, { geo: g, at: a, tr: t } = P.current;
    Object.assign(s, { glide: null, zt: null, vx: 0, vy: 0, drag: null, z: 1, oy: fn.vp().cy });
    [s.cx, s.cy, s.z = 1] = t ? fn.trip(t) : g.pos[a];
    fn.place();
    if (P.current.sel) fn.fit(P.current.sel);
  }, [fn, size]);
  // 고른 곳이 바뀌면 카메라 — 끌다가 풀렸으면(keep) 보던 자리 그대로
  const selWas = useRef(null);
  useEffect(() => {
    const s = S.current, was = selWas.current;
    selWas.current = sel;
    if (s.launch || tr) return;
    if (sel) { s.keep = false; fn.fit(sel); }
    else if (was) { if (s.keep) s.keep = false; else fn.home(); }
  }, [fn, sel, tr, dockH]);
  // 아래 판이 오르내리면 가운데도 따라간다(처음 열 때는 바로)
  useLayoutEffect(() => {
    const s = S.current;
    if (performance.now() - s.born < 90) { s.oy = fn.vp().cy; fn.place(); }
    else fn.kick();
  }, [fn, dockH]);

  // ── 끌기 — 놓으면 미끄러진다. 8px 넘게 움직여야 끈 것(그 전엔 누르기)
  const onDown = (e) => {
    const s = S.current;
    if (s.launch) return;
    s.glide = null;
    s.vx = s.vy = 0;
    s.dragged = false;
    s.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), far: false, k: fitScale(e.currentTarget) };
  };
  const clearRef = useRef(onClear);
  useEffect(() => { clearRef.current = onClear; }, [onClear]);
  useEffect(() => {
    const s = S.current;
    const move = (e) => {
      const d = s.drag;
      if (!d || e.pointerId !== d.id) return;
      if (!d.far && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) <= 8) return;
      if (!d.far) {
        d.far = true;
        s.dragged = true;
        s.follow = false;
        d.x = e.clientX; d.y = e.clientY;
        if (P.current.sel) { s.keep = true; s.zt = 1; clearRef.current?.(true); }
        fn.kick();
        return;
      }
      const now = performance.now(), dx = (e.clientX - d.x) / d.k, dy = (e.clientY - d.y) / d.k, dt = Math.max(1, now - d.t);
      s.cx -= dx / s.z;
      s.cy -= dy / s.z;
      s.vx = s.vx * 0.6 - (dx / dt / s.z) * 0.4;
      s.vy = s.vy * 0.6 - (dy / dt / s.z) * 0.4;
      Object.assign(d, { x: e.clientX, y: e.clientY, t: now });
    };
    const up = (e) => {
      const d = s.drag;
      if (!d || e.pointerId !== d.id) return;
      s.drag = null;
      if (!d.far || P.current.calm || performance.now() - d.t > 80) s.vx = s.vy = 0;
      if (s.dragged) setTimeout(() => { s.dragged = false; }, 0); // 뒤따라오는 click 은 끈 것이라 거른다
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    const el = skyRef.current;
    const wheel = (e) => { e.preventDefault(); if (s.launch) return; const k = e.deltaMode === 1 ? 16 : 1; s.glide = null; s.follow = false; s.cx += (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * k; s.cy += (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * k; fn.place(); };
    const still = () => { el.scrollLeft = 0; el.scrollTop = 0; }; // 화면 밖 단추로 초점이 가도 안쪽 틀이 밀리지 않게
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("scroll", still);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); el.removeEventListener("wheel", wheel); el.removeEventListener("scroll", still); };
  }, [fn]);
  const press = (k) => { if (!S.current.dragged && !S.current.launch) onPick(k); };

  // ── 그리기 ──
  const { pos, GW, GH } = geo, seen = new Set(view.nodes.filter((n) => n.seen).map((n) => n.key));
  const routes = useMemo(() => view.edges.map((e) => {
    if (!pos[e.a] || !pos[e.b]) return null;
    const f = e.b === at ? [e.b, e.a] : [e.a, e.b], c = geo.curve(...f);
    // 행성 · 이름 칸 밖만
    const far = (p, k) => { const dx = p[0] - pos[k][0], dy = p[1] - pos[k][1]; return Math.hypot(dx, dy) > 64 && !(Math.abs(dx) < 64 && dy > 40 && dy < (k === at ? 94 : 112)); };
    const pts = Array.from({ length: 61 }, (_, i) => c(i / 60)).filter((p) => far(p, e.a) && far(p, e.b));
    return pts.length > 1 ? { key: `${e.a}-${e.b}`, a: f[0], b: f[1], kind: e.kind, d: `M${pts.map((p) => p.map((v) => v.toFixed(1)).join(" ")).join("L")}` } : null;
  }).filter(Boolean), [geo, pos, view.edges, at]);
  const rt = { fill: "none", strokeLinecap: "round" };
  const reach = tr || off ? [] : view.nodes.filter((n) => n.open && n.key !== at);
  return (
    <div ref={skyRef} className={`xpm-sky${fresh ? " xpm-new" : ""}`} onPointerDown={onDown} onClick={(e) => { if (!e.target.closest("button") && !S.current.dragged && sel) onClear?.(false); }} style={{ position: "absolute", left: 0, top: 0, width: SW, height: H }}>
      <style>{CSS}</style>
      <div ref={wRef} className="xpm-w" style={{ width: GW, height: GH }}>
        {view.nodes.map((n, i) => (
          <i key={n.key} aria-hidden className="xpm-n" style={{ left: pos[n.key][0] - 135, top: pos[n.key][1] - 135, backgroundImage: `url(/explore/n/${sheetFile(n.key)}.png)`, backgroundSize: sheetSize(n.key, 270, 270), filter: n.seen ? "none" : n.open || n.key === tr?.to ? "brightness(.95)" : "brightness(.75) saturate(.7)", animation: calm || !(n.seen || n.open) ? "none" : sheetAnim(n.key, "explore-sheet-n", 270, SPIN[n.key] || 6, -i * 0.9) }} />
        ))}
        <canvas ref={fogRef} aria-hidden width={Math.ceil((GW + FM * 2) / FOG)} height={Math.ceil((GH + FM * 2) / FOG)} style={{ position: "absolute", left: -FM, top: -FM, width: GW + FM * 2, height: GH + FM * 2, pointerEvents: "none" }} />
        <svg aria-hidden className="xpm-rt" width={GW} height={GH} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}>
          {routes.map((r) => {
            const now = tr ? (r.a === tr.from && r.b === tr.to) || (r.a === tr.to && r.b === tr.from) : sel && r.a === at && r.b === sel && r.kind === "open", near = !tr && r.kind === "open";
            if (now) return <g key={r.key}><path {...rt} d={r.d} stroke={VIO} strokeWidth="9" strokeOpacity=".35" /><path {...rt} d={r.d} stroke="#fff" strokeWidth="3.5" /></g>;
            if (!near && !(seen.has(r.a) && seen.has(r.b))) return null;
            return <g key={r.key}><path {...rt} d={r.d} stroke={near ? VIO : SP.hi} strokeWidth="2" strokeOpacity={near ? 0.5 : 0.35} />{near && !off && <path {...rt} className="xpm-go" d={r.d} stroke="#fff" strokeWidth="3" strokeOpacity=".9" />}</g>;
          })}
        </svg>
        {reach.filter((n) => !n.seen).map((n) => [0, -1.3].map((d) => <i key={`${n.key}${d}`} aria-hidden className="xpm-pg" style={{ left: pos[n.key][0], top: pos[n.key][1], animationDelay: `${d}s` }} />))}
        {view.nodes.map((n) => {
          const [x, y] = pos[n.key], here = n.key === at && !tr, known = n.seen || n.open || n.key === tr?.to, need = reach.includes(n) ? needOf(n) : 0;
          return (
            <div key={n.key}>
              <span aria-hidden className="xpm-lb" style={{ left: x, top: y + 68, color: here ? SP.hi : known ? "#fff" : "#7a86b4" }}>{known ? (n.key === tr?.to ? tr.toName : n.name) : "???"}{need > 0 && <Cells n={need} of={need} col={view.fuel < need ? SP.red : VIO} w={6} h={9} gap={3} />}</span>
              <button type="button" data-coach={here ? "here" : undefined} data-k={n.key} onClick={() => press(n.key)} aria-label={known ? `${n.key === tr?.to ? tr.toName : n.name}${need ? `, 연료 ${need}칸` : ""}` : "미확인 지역"} style={{ position: "absolute", left: x - 60, top: y - 60, width: 120, height: 120, borderRadius: "50%" }} />
            </div>
          );
        })}
        <i ref={shipRef} aria-hidden style={{ position: "absolute", width: SHIP, height: SHIP, backgroundImage: `url(${shipSrc(view.craft)})`, backgroundSize: SHIP_BG, imageRendering: "pixelated", pointerEvents: "none", animation: calm || tr || off ? "none" : "explore-bob .8s steps(1) infinite" }} />
      </div>
      <canvas ref={lnRef} aria-hidden width={SW} height={H} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }} />
      {/* 화면 밖 — 갈 수 있는 행성과 내 배를 가리키는 화살표 */}
      {[...reach.map((n) => n.key), "*ship"].map((k) => {
        const me = k === "*ship", n = me ? null : view.nodes.find((x) => x.key === k), need = me ? 0 : needOf(n), col = me ? SP.hi : VIO;
        return (
          <button key={k} type="button" ref={(el) => { if (el) chips.current[k] = el; else delete chips.current[k]; }} className="xpm-ch" onClick={() => { if (S.current.dragged) return; if (me) fn.home(); else press(k); }} aria-label={me ? "내 위치로" : `${n.name}, 연료 ${need}칸`} style={{ "--c": col, background: "rgba(9,12,34,.9)", border: `1.5px solid ${col}` }}>
            <span aria-hidden className="xpm-ar" />
            {me ? <i aria-hidden style={{ position: "absolute", left: 4, top: 4, width: 40, height: 40, backgroundImage: `url(${shipSrc(view.craft)})`, backgroundSize: "640px 160px", backgroundPosition: "-40px 0", imageRendering: "pixelated" }} />
              : <i aria-hidden style={{ position: "absolute", left: -21, top: -21, width: 90, height: 90, clipPath: "circle(23px)", backgroundImage: `url(/explore/n/${sheetFile(k)}.png)`, backgroundSize: sheetSize(k, 90, 90), backgroundRepeat: "no-repeat", imageRendering: "pixelated", filter: n.seen ? "none" : "brightness(.75)" }} />}
            {!me && <span data-fu="" aria-hidden style={{ position: "absolute", left: "50%", top: 44, transform: "translateX(-50%)", padding: "3px 4px", background: "rgba(9,12,34,.95)" }}><Cells n={need} of={need} col={view.fuel < need ? SP.red : VIO} w={5} h={7} gap={3} /></span>}
          </button>
        );
      })}
    </div>
  );
});
export default ExplorePhoneMap;
