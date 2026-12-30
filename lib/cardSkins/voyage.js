// 📌 항해 전용 카드 테두리 「열두 항구」(키 ec_voyage — 2026-12-31 다시 그림). 오른쪽 위 관문에서 배가 튀어나오고, 강철 레일을 따라 빛이 관문으로 흐른다
//    프로필 테두리 ecf_voyage 「순항 궤도」 · 배지 art:ec-voyager 「항해사」와 한 벌. 그림은 voyage/art.js(.claude/mockups/voyage-deco 시안 그대로)
//    레일은 카드 밖 3칸, 관문 · 동력로는 최대 6칸(18px) 밖까지(outKeys). live — 사이트 움직임 24장 × 100ms, 봇 · 움직임 줄이기는 멈춘 그림
//    ctx.bare · ctx.short — 봇 카드가 고른다(오른쪽 위에 글이 있는 카드는 구석에 작은 관문)
//    ⚠️ lib/cardSkins/voyage.js 와 bot/src/cardSkins/voyage.js 는 같은 파일이다
import { border, M } from "./voyage/art.js";

const P = 3, N = 24, MS = 100;
const at = (w, h) => { const W = Math.floor(w / P), H = Math.floor(h / P); return { W, H, ox: Math.floor((w - W * P) / 2) - M * P, oy: Math.floor((h - H * P) / 2) - M * P }; };
// 칸 → 색마다 가로 줄 [x, y, 칸 수, …](판은 줄마다 왼쪽부터 훑는다 — myth/core.js each)
function runsOf(g) {
  const byC = new Map();
  let run = null;
  const flush = () => { if (!run) return; if (!byC.has(run.c)) byC.set(run.c, []); byC.get(run.c).push(run.x, run.y, run.n); };
  g.each((x, y, c) => { if (run && run.c === c && run.y === y && run.x + run.n === x) { run.n++; return; } flush(); run = { c, x, y, n: 1 }; });
  flush();
  return [...byC];
}
const kept = new Map(); // 카드 크기마다 장별 칸 묶음 — 한 번 그린 장은 다시 계산하지 않는다
export const ec_voyage = {
  meta: { key: "ec_voyage", label: "열두 항구", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  deco(w, h, S = 1, site = true, ctx = {}) {
    const { W, H, ox, oy } = at(w, h);
    const s = runsOf(border(W, H, ctx.bare || ctx.short ? { mini: true } : {})).map(([c, l]) => { let d = ""; for (let i = 0; i < l.length; i += 3) d += `M${ox + l[i] * P} ${oy + l[i + 1] * P}h${l[i + 2] * P}v${P}h${-l[i + 2] * P}z`; return `<path d="${d}" fill="${c}"/>`; }).join("");
    return { defs: "", under: "", over: `<g shape-rendering="crispEdges">${s}</g>` };
  },
  live: {
    n: N, ms: MS,
    frame(w, h, ctx, f) {
      const { W, H, ox, oy } = at(w, h), key = `${W}x${H}`;
      if (!kept.has(key)) { if (kept.size >= 6) kept.delete(kept.keys().next().value); kept.set(key, []); }
      const L = kept.get(key);
      L[f] ||= runsOf(border(W, H, { t: f / N }));
      return { P, ox, oy, runs: L[f] };
    },
  },
};
