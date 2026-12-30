// 📌 밖으로 나오는 테두리 공용 판(2026-12-26 운영자 합격) — .claude/mockups/base-deco 시안에서 옮긴 것(_port_out.cjs). 손으로 고치지 말 것 · 사이트 전용(봇 카드는 ../myth)
import * as core from "../myth/core.js"; export * from "../myth/core.js";
export const OUT = 2, PAD = 4, RAD = 10;
export function grid(w, h) { const b = core.grid(w + PAD * 2, h + PAD * 2); return { w, h, raw: b, put: (x, y, c) => b.put(Math.round(x) + PAD, Math.round(y) + PAD, c), get: (x, y) => b.get(x + PAD, y + PAD), has: (x, y) => b.has(x + PAD, y + PAD), del: (x, y) => b.del(x + PAD, y + PAD), each: (f) => b.each((x, y, c) => f(x - PAD, y - PAD, c)), outline: (c, d) => b.outline(c, d) }; }
// 덩어리(빛 자락 · 눈밭)를 둥근 상자 모양으로 — 상자 밖은 지우고 둘레 한 칸은 외곽 색
export function round(g, W, H, O, R = RAD) { const del = [], rim = []; g.each((x, y) => { const ex = Math.min(x, W - 1 - x), ey = Math.min(y, H - 1 - y); let e = Math.min(ex, ey); if (e >= 0 && ex < R && ey < R) e = Math.floor(R - Math.hypot(R - ex - 0.5, R - ey - 0.5) + 0.35); if (e < 0) del.push([x, y]); else if (e === 0) rim.push([x, y]); }); del.forEach(([x, y]) => g.del(x, y)); rim.forEach(([x, y]) => g.put(x, y, O)); return g; }
export const wrap = (draw) => (W, H, t = 0, ph = W < 120) => draw(W + OUT * 2, H + OUT * 2, t, ph).raw; // 카드 왼쪽 위 = (OUT + PAD, OUT + PAD) = (6, 6)
