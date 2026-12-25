// 📌 2026-12-21 도트 아이콘에서 실제로 그려진 몸통의 자리 — 인벤토리에서 아이콘 크기를 고르게 맞출 때 쓴다(운영자 "아이콘 크기를 좀 맞춰야 하지 않을까").
//    아이콘마다 칸 수(16 · 24 …)와 둘레 여백이 달라, 같은 크기로 불러도 어떤 건 48px · 어떤 건 64px 로 보였다.
//    떨어져 반짝이는 작은 점은 몸통으로 세지 않는다(그림에는 그대로 나온다)
import { itemArtBody, artGridOf } from "./itemArt";

const cache = new Map();
export function artBoxOf(key) {
  if (cache.has(key)) return cache.get(key);
  const n = artGridOf(key), on = new Uint8Array(n * n);
  for (const m of itemArtBody(key).matchAll(/<rect ([^>]*)>/g)) {
    const v = (k, d) => { const x = new RegExp(`\\b${k}="([\\d.]+)"`).exec(m[1]); return x ? Math.round(+x[1]) : d; };
    const x = v("x", 0), y = v("y", 0), w = v("width", 1), h = v("height", 1);
    for (let j = y; j < Math.min(n, y + h); j++) for (let i = x; i < Math.min(n, x + w); i++) on[j * n + i] = 1;
  }
  // 이어진 덩어리(대각선 포함)로 나눠 큰 것만
  const seen = new Uint8Array(n * n), parts = [];
  for (let s = 0; s < n * n; s++) {
    if (!on[s] || seen[s]) continue;
    const q = [s], p = { c: 0, x0: n, y0: n, x1: 0, y1: 0 };
    seen[s] = 1;
    while (q.length) {
      const a = q.pop(), x = a % n, y = (a / n) | 0;
      p.c++; p.x0 = Math.min(p.x0, x); p.y0 = Math.min(p.y0, y); p.x1 = Math.max(p.x1, x + 1); p.y1 = Math.max(p.y1, y + 1);
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const X = x + i, Y = y + j, b = Y * n + X;
        if (X >= 0 && Y >= 0 && X < n && Y < n && on[b] && !seen[b]) { seen[b] = 1; q.push(b); }
      }
    }
    parts.push(p);
  }
  const total = parts.reduce((a, p) => a + p.c, 0), main = parts.filter((p) => p.c >= Math.max(6, total * 0.08));
  const box = main.length
    ? main.reduce((a, p) => ({ x0: Math.min(a.x0, p.x0), y0: Math.min(a.y0, p.y0), x1: Math.max(a.x1, p.x1), y1: Math.max(a.y1, p.y1) }), { x0: n, y0: n, x1: 0, y1: 0 })
    : { x0: 0, y0: 0, x1: n, y1: n };
  const out = { n, x: box.x0, y: box.y0, w: box.x1 - box.x0, h: box.y1 - box.y0 };
  cache.set(key, out);
  return out;
}
// 몸통이 size 상자에 들어가는 가장 큰 정수 배(도트가 번지지 않게)
export const artScaleOf = (key, size) => { const b = artBoxOf(key); return Math.max(1, Math.floor(size / Math.max(b.w, b.h))); };
