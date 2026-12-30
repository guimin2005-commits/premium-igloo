"use client";

import { useEffect, useRef } from "react";
import { EXPLORE_W, EXPLORE_H } from "@/lib/exploreWorld";

// 📌 항해 먼 하늘(2026-11-07 운영자 "배경도 움직이고 · 배경은 도트 말고도 다른 걸로도") — 캔버스로 그리는 부드러운 우주.
//    행성 · 배 · 항로는 도트 그대로, 이 겹만 그림.
//    · 성운 — 미리 한 장(⅓ 크기)에 구워 두고 늘려 그린다. 예전 도트 하늘의 비스듬한 띠 자리를 이어받고, 어두운 먼지 줄이 가로지른다. 천천히 흘러가고 숨 쉬듯 밝아졌다 어두워진다
//    · 별 — 깊이가 다른 세 겹(멀수록 작고 느리다). 카메라를 따라 조금씩만 움직이고(멀리 있는 느낌), 저절로도 천천히 흘러가며 반짝인다. 가까운 밝은 별 몇은 십자 빛
//    · 별똥별 — 몇 초에 한 번
//    camRef(칸 단위) 를 매 장 읽는다. fast(조작 중) 면 초당 60장, 아니면(LEVEL 바탕) 30장. 움직임 줄이기면 멈춘 그림(카메라가 움직일 때만 다시 그림)
const NEB_P = 0.3; // 성운이 카메라를 따라가는 정도
const NEB_S = 3; // 성운 그림 축소 배율
const TILE_W = 1700, TILE_H = 1100;
const LAYERS = [
  { n: 520, r: [0.45, 0.9], a: [0.25, 0.6], f: 0.1, drift: 2.2, tw: [0.4, 1.1] },
  { n: 190, r: [0.75, 1.3], a: [0.4, 0.85], f: 0.22, drift: 4.5, tw: [0.6, 1.6] },
  { n: 60, r: [1.1, 1.9], a: [0.65, 1], f: 0.4, drift: 8, tw: [0.8, 2.2] },
];
const STAR_C = ["#ffffff", "#e9e6ff", "#cfd9ff", "#ffe9d6", "#d8fbff"];
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

function bakeNebula(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  const rnd = seeded(1979);
  const blob = (x, y, r, col, a) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col.replace("A", a));
    gr.addColorStop(0.45, col.replace("A", a * 0.55));
    gr.addColorStop(1, col.replace("A", 0));
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  g.globalCompositeOperation = "lighter";
  // 비스듬한 띠 — 예전 도트 하늘(왼쪽 아래 → 오른쪽 위) 자리
  const PAL = ["rgba(98,58,170,A)", "rgba(62,52,150,A)", "rgba(150,52,128,A)", "rgba(30,104,128,A)", "rgba(120,70,190,A)"];
  for (let i = 0; i < 70; i++) {
    const t = rnd(), x = w * (0.05 + t * 0.95), y = h * (0.95 - t * 0.9) + (rnd() - 0.5) * h * 0.22;
    blob(x, y, (30 + rnd() * 80) * (w / 900), PAL[Math.floor(rnd() * PAL.length)], 0.05 + rnd() * 0.07);
  }
  // 흩어진 구름
  for (let i = 0; i < 26; i++) blob(rnd() * w, rnd() * h, (40 + rnd() * 120) * (w / 900), PAL[Math.floor(rnd() * PAL.length)], 0.025 + rnd() * 0.04);
  // 따뜻한 기운 한 군데(여명 쪽)
  blob(w * 0.42, h * 0.48, 90 * (w / 900), "rgba(190,110,70,A)", 0.05);
  g.globalCompositeOperation = "source-over";
  // 어두운 먼지 줄
  for (let i = 0; i < 16; i++) {
    const t = 0.15 + rnd() * 0.7, x = w * (0.05 + t * 0.95), y = h * (0.95 - t * 0.9) + (rnd() - 0.5) * h * 0.08;
    g.save();
    g.translate(x, y);
    g.rotate(-0.75 + (rnd() - 0.5) * 0.3);
    g.scale(1, 0.28);
    const r = (30 + rnd() * 60) * (w / 900);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
    gr.addColorStop(0, "rgba(4,3,12,0.38)");
    gr.addColorStop(1, "rgba(4,3,12,0)");
    g.fillStyle = gr;
    g.fillRect(-r, -r, r * 2, r * 2);
    g.restore();
  }
  // 고운 낟알 — 매끈한 그라데이션 띠가 지지 않게
  const img = g.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const k = (rnd() - 0.5) * 7;
    d[i] = Math.max(0, Math.min(255, d[i] + k));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + k));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + k));
  }
  g.putImageData(img, 0, 0);
  return c;
}

function makeStars() {
  const rnd = seeded(4242);
  return LAYERS.map((L) =>
    Array.from({ length: L.n }, () => ({
      x: rnd() * TILE_W,
      y: rnd() * TILE_H,
      r: L.r[0] + rnd() * (L.r[1] - L.r[0]),
      a: L.a[0] + rnd() * (L.a[1] - L.a[0]),
      tw: L.tw[0] + rnd() * (L.tw[1] - L.tw[0]),
      ph: rnd() * 6.283,
      c: STAR_C[Math.floor(rnd() * STAR_C.length)],
      glint: L.f > 0.3 && rnd() < 0.25,
    }))
  );
}

export default function ExploreSky({ camRef, W, H, scale = 3, fast = true, calm = false }) {
  const ref = useRef(null);
  const fastRef = useRef(fast);
  useEffect(() => {
    fastRef.current = fast;
  }, [fast]);

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !W || !H) return undefined;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    const g = cv.getContext("2d");
    const worldW = EXPLORE_W * scale, worldH = EXPLORE_H * scale;
    const nw = Math.ceil((W + worldW * NEB_P) / NEB_S) + 40, nh = Math.ceil((H + worldH * NEB_P) / NEB_S) + 40;
    const neb = bakeNebula(nw, nh);
    const stars = makeStars();
    const base = g.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, "#06051a");
    base.addColorStop(1, "#0d0a24");
    const shoots = [];
    let nextShoot = 3 + Math.random() * 5;
    let raf = 0, last = 0, lastCam = "";
    const t0 = performance.now();

    const draw = (now) => {
      const t = calm ? 0 : (now - t0) / 1000;
      const cam = camRef.current || { x: 0, y: 0 };
      const cx = cam.x * scale, cy = cam.y * scale;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.globalAlpha = 1;
      g.fillStyle = base;
      g.fillRect(0, 0, W, H);
      // 성운 — 카메라의 30% + 느린 흐름, 숨쉬기
      const ox = (cx * NEB_P + 18 * Math.sin(t / 23) + t * 1.2) / NEB_S + 20, oy = (cy * NEB_P + 12 * Math.cos(t / 31)) / NEB_S + 20;
      const sw = W / NEB_S, sh = H / NEB_S;
      // 끝에 닿으면 되돌아 흐른다(끊김 없이)
      const m = Math.max(1, nw - sw), p = ((ox % (2 * m)) + 2 * m) % (2 * m);
      const sx = p > m ? 2 * m - p : p, sy = Math.max(0, Math.min(nh - sh, oy));
      g.globalAlpha = 0.9 + 0.1 * Math.sin(t / 7);
      g.imageSmoothingEnabled = true;
      g.drawImage(neb, sx, sy, sw, sh, 0, 0, W, H);
      // 두 번째 겹 — 살짝 어긋나게 겹쳐 구름이 꿈틀대는 느낌
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = 0.18 + 0.08 * Math.sin(t / 5.3);
      g.drawImage(neb, Math.max(0, Math.min(nw - sw, sx + 14 * Math.sin(t / 11))), Math.max(0, Math.min(nh - sh, sy + 9 * Math.cos(t / 13))), sw, sh, 0, 0, W, H);
      g.globalCompositeOperation = "source-over";
      // 별 세 겹
      for (let li = 0; li < LAYERS.length; li++) {
        const L = LAYERS[li];
        const offX = -(cx * L.f + t * L.drift), offY = -(cy * L.f);
        for (const s of stars[li]) {
          const a = s.a * (0.62 + 0.38 * Math.sin(t * s.tw + s.ph));
          const px = (((s.x + offX) % TILE_W) + TILE_W) % TILE_W;
          const py = (((s.y + offY) % TILE_H) + TILE_H) % TILE_H;
          for (let X = px; X < W + 4; X += TILE_W) for (let Y = py; Y < H + 4; Y += TILE_H) {
            g.globalAlpha = a;
            g.fillStyle = s.c;
            if (s.r < 1) g.fillRect(X, Y, s.r * 1.4, s.r * 1.4);
            else {
              g.beginPath();
              g.arc(X, Y, s.r, 0, 6.283);
              g.fill();
            }
            if (s.glint) {
              g.globalAlpha = a * 0.55;
              const L2 = s.r * 4.5 * (0.7 + 0.3 * Math.sin(t * s.tw * 1.3 + s.ph));
              g.fillRect(X - L2, Y - 0.5, L2 * 2, 1);
              g.fillRect(X - 0.5, Y - L2, 1, L2 * 2);
            }
          }
        }
      }
      // 별똥별
      if (!calm) {
        if (t > nextShoot) {
          nextShoot = t + 5 + Math.random() * 9;
          const dir = Math.random() < 0.5 ? -1 : 1;
          shoots.push({ x: W * (0.15 + Math.random() * 0.7), y: H * (0.05 + Math.random() * 0.35), vx: dir * (520 + Math.random() * 260), vy: 260 + Math.random() * 160, born: t, life: 0.75 + Math.random() * 0.35 });
        }
        for (let i = shoots.length - 1; i >= 0; i--) {
          const s = shoots[i], k = (t - s.born) / s.life;
          if (k >= 1) { shoots.splice(i, 1); continue; }
          const hx = s.x + s.vx * (t - s.born), hy = s.y + s.vy * (t - s.born), len = 0.16;
          const gr = g.createLinearGradient(hx, hy, hx - s.vx * len, hy - s.vy * len);
          const fade = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8;
          gr.addColorStop(0, `rgba(255,255,255,${0.85 * fade})`);
          gr.addColorStop(1, "rgba(180,200,255,0)");
          g.globalAlpha = 1;
          g.strokeStyle = gr;
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(hx, hy);
          g.lineTo(hx - s.vx * len, hy - s.vy * len);
          g.stroke();
        }
      }
      g.globalAlpha = 1;
    };

    // 📌 2026-12-30 "렉" — 그릴 때까지 잔다. 화면이 바뀔 때마다(320Hz 면 1초에 320번) 깨우면 다른 애니메이션 계산까지 매번 같이 돈다
    let timer = 0;
    const loop = (now) => {
      timer = setTimeout(() => { raf = requestAnimationFrame(loop); }, calm || !fastRef.current ? 27 : 10);
      const camKey = `${camRef.current?.x}|${camRef.current?.y}`;
      if (calm) {
        if (camKey === lastCam) return;
      } else if (now - last < (fastRef.current ? 15 : 32)) return;
      last = now;
      lastCam = camKey;
      draw(now);
    };
    raf = requestAnimationFrame(loop);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); };
  }, [W, H, scale, calm, camRef]);

  return <canvas ref={ref} aria-hidden style={{ position: "absolute", left: 0, top: 0, width: W, height: H, pointerEvents: "none" }} />;
}
