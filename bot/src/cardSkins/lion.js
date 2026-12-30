// 📌 랭커 전용 카드 테두리 셋(2026-12-30 운영자 "넣어") — 시즌 1위 금 · 2위 은 · 3위 동. 오른쪽 위 사자가 테를 물고, 꼬리가 왼쪽 아래를 감는다
//    키 lion_<gold|silver|bronze>. 프로필 테두리 lionf_* · 배지 art:badge-lion-* 와 한 벌. 그림은 lion/art.js(.claude/mockups/ranker 시안 그대로)
//    테는 카드보다 2칸 밖, 갈기 · 꼬리는 최대 6칸(18px) 밖까지(outKeys — 부르는 카드가 자르지 않는다). 멈춘 그림
//    ctx.bare · ctx.short — 봇 카드가 고른다(오른쪽 위에 글이 있는 카드는 구석에 작은 사자)
//    ⚠️ lib/cardSkins/lion.js 와 bot/src/cardSkins/lion.js 는 같은 파일이다
import { border, M } from "./lion/art.js";

const P = 3;
function svgOf(g, ox, oy) {
  const byC = new Map();
  let run = null; // 판은 줄마다 왼쪽부터 훑는다(myth/core.js each)
  const flush = () => { if (!run) return; const d = `M${ox + run.x * P} ${oy + run.y * P}h${run.n * P}v${P}h${-run.n * P}z`; byC.set(run.c, (byC.get(run.c) || "") + d); };
  g.each((x, y, c) => { if (run && run.c === c && run.y === y && run.x + run.n === x) { run.n++; return; } flush(); run = { c, x, y, n: 1 }; });
  flush();
  return `<g shape-rendering="crispEdges">${[...byC].map(([c, d]) => `<path d="${d}" fill="${c}"/>`).join("")}</g>`;
}
const lion = (key, label, rank) => ({
  meta: { key, label, grid: "line", tint: "#ffffff", gridOp: 0.05 },
  deco(w, h, S = 1, site = true, ctx = {}) {
    const W = Math.floor(w / P), H = Math.floor(h / P), ox = Math.floor((w - W * P) / 2) - M * P, oy = Math.floor((h - H * P) / 2) - M * P;
    return { defs: "", under: "", over: svgOf(border(W, H, rank, { mini: !!ctx.bare || !!ctx.short }), ox, oy) };
  },
});
export const lion_gold = lion("lion_gold", "황금 사자", 1);
export const lion_silver = lion("lion_silver", "은빛 사자", 2);
export const lion_bronze = lion("lion_bronze", "청동 사자", 3);
