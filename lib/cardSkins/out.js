// 📌 카드 밖으로 나오는 테두리(2026-12-26 운영자 "테두리를 튀어 나오게는 못하나" · 골드 "빼는 게 이쁘지") — 테는 카드보다 2칸 밖에서 둥글게, 귀퉁이 장식은 잘리지 않고 최대 6칸(18px) 밖까지.
//    새로 그린 넷(골드 · 오로라 · 아이스 · 크림슨). 랭크 · 열두 항구 · 유령 · 깃털은 원래 그림 파일이 밖까지 그린다(ctx.out). 테두리마다 따로 고른다(./outKeys)
//    사이트 전용 — 봇 카드와 관리 화면의 봇 카드 미리보기는 lib/cardSkins/myth.js 그대로(그림 파일은 카드 밖이 없다)
//    그리는 곳은 app/components/SkinFrame. 부르는 카드는 isOutSkin(./outKeys — 새로 넣으면 키도 같이)이면 카드 상자의 overflow-hidden 을 풀고 배경 겹만 둥글게 자른다
import { border as gold } from "./out/gold.js";
import { border as aurora } from "./out/aurora.js";
import { border as ice } from "./out/ice.js";
import { border as crimson } from "./out/crimson.js";

const P = 3; // 한 칸 px
const M = 6; // 그림 판이 카드 밖으로 두는 칸
export const OUT_PAD = P * M;

// 칸 판 → 캔버스가 찍을 묶음 [[색, [x, y, 칸 수, …]], …](LiveSkin paintRuns)
function runsOf(g) {
  const byColor = new Map();
  let run = null; // 판은 줄마다 왼쪽부터 훑는다(myth/core.js each)
  g.each((x, y, c) => {
    if (run && run.c === c && run.y === y && run.x + run.n === x) { run.n++; return; }
    run = { c, x, y, n: 1 };
    const L = byColor.get(c);
    if (L) L.push(run); else byColor.set(c, [run]);
  });
  return [...byColor].map(([c, L]) => [c, L.flatMap((r) => [r.x, r.y, r.n])]);
}

const make = (draw, n = 40, ms = 90) => {
  const kept = new Map(); // 카드 크기마다 그려 둔 장
  // w · h 는 카드 밖 여백까지 더한 그림 판 크기(px)
  const frame = (w, h, ctx, f = 0) => {
    const cw = w - OUT_PAD * 2, ch = h - OUT_PAD * 2, W = Math.floor(cw / P), H = Math.floor(ch / P), key = `${W}x${H}`;
    if (!kept.has(key)) { if (kept.size >= 6) kept.delete(kept.keys().next().value); kept.set(key, []); }
    const L = kept.get(key);
    return { P, ox: Math.floor((cw - W * P) / 2), oy: Math.floor((ch - H * P) / 2), runs: (L[f] ||= runsOf(draw(W, H, f / n))) };
  };
  // 움직임 줄이기 — 멈춘 그림(SVG path)
  const still = (w, h) => {
    const { ox, oy, runs } = frame(w, h);
    return runs.map(([c, L]) => { let d = ""; for (let i = 0; i < L.length; i += 3) d += `M${ox + L[i] * P} ${oy + L[i + 1] * P}h${L[i + 2] * P}v${P}h${-L[i + 2] * P}z`; return [c, d]; });
  };
  return { n, ms, frame, still };
};

export const OUT_SKINS = { gold: make(gold), aurora: make(aurora), ice: make(ice), crimson: make(crimson) };
