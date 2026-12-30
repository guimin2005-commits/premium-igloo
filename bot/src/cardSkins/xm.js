// 📌 2026-12-17 크리스마스 카드 테두리 둘 — 「황금 종소리」(xm_bells) · 「한밤의 썰매」(xm_sleigh). 11/2 운영자 "좋네 음" 합격 시안(.claude/mockups/christmas xmas2.mjs · final2.mjs)
//    그림은 xm_art.js(시안 코드를 글자 그대로 옮긴 것 — _port_xm.mjs). deco(w, h, S, site, ctx) → { defs, under, over } — 다른 cardSkins 와 같은 꼴
//    카드를 칠하지 않는다(테 · 장식만 — 카드 배경 ctx.onScene 을 끼어도 그대로). 모든 그림은 over 겹
//    칸: 사이트 3px(시안 그대로) · 봇 2.25 × S(ec · bs_feather 와 같은 값). 폰(글자 여백 27px 안쪽)은 시안 폰 판(테 한 칸 바깥 · 종 0.78배 · 썰매 1.05배)
//    봇: 위 오른쪽 큰 그림(가랜드 · 리본 · 금종 / 썰매 · 루돌프 · 별)은 가운데 정렬 카드(레벨업 · 역할 지급 — hwFloor botTopOpen)에만.
//        /레벨 · /랭크 · /출석체크 · /퀘스트 · /인벤토리 · /시즌패스 카드는 위 오른쪽까지 글 · 칸이 차서 테만(유령 펭귄의 초대 · 랭크 깃발과 같은 규칙)
//    ⚠️ lib/cardSkins/xm.js 와 bot/src/cardSkins/xm.js 는 같은 파일이다
import { setCard, borderBells2, borderSleigh2, grid, band, XM, CW, CH } from "./xm_art.js";
import { botTopOpen } from "./hwFloor.js";

const colorOf = (c) => XM[c] || c;

// 칸 지도 → 색마다 path 하나(가로로 이어지는 칸은 사각형 하나 — ec · ev_ghost 와 같은 꼴)
function svgOf(m, P, ox, oy) {
  const byC = new Map();
  for (const [key, c] of m) {
    const [x, y] = key.split(",").map(Number), hex = colorOf(c);
    if (!byC.has(hex)) byC.set(hex, new Map());
    const rows = byC.get(hex);
    if (!rows.has(y)) rows.set(y, []);
    rows.get(y).push(x);
  }
  let s = "";
  for (const [hex, rows] of byC) {
    let p = "";
    for (const [y, xs] of rows) {
      xs.sort((a, b) => a - b);
      for (let i = 0; i < xs.length; ) { let j = i; while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++; p += `M${ox + xs[i] * P} ${oy + y * P}h${(j - i + 1) * P}v${P}h${-(j - i + 1) * P}z`; i = j + 1; }
    }
    s += `<path d="${p}" fill="${hex}"/>`;
  }
  return `<g shape-rendering="crispEdges">${s}</g>`;
}

// 칸 판 잡기 — 폰 판: 시안 규칙(카드 120칸 미만 — 1024 창의 좁은 PC 카드도) + 글자 시작(ctx.lineX0 · goalLeft — SkinFrame 이 잰다)이 27px 안쪽(폰 레벨 카드 26px)
function boardOf(w, h, S, site, ctx) {
  const P = site ? 3 : Math.max(3, Math.round(2.25 * S)), K = site && ctx.out ? 2 : 0; // K — 카드 밖으로(2026-12-27) 판을 사방 2칸 크게
  const cw = Math.floor(w / P) + K * 2, ch = Math.floor(h / P) + K * 2;
  const ox = Math.floor((w - cw * P) / 2), oy = Math.floor((h - ch * P) / 2);
  const tx = site ? [ctx.lineX0, ctx.goalLeft].find((v) => Number.isFinite(v)) : undefined;
  // 📌 12/17 좁은 PC 카드(1024 · 1180 창 — 120칸 미만인데 글자 시작 28px · 알약 두 줄)는 pcNarrow — 가랜드를 이름 뒤에서 · 썰매를 작게
  setCard(cw, ch, { out: K > 0, thin: site && (cw - K * 2 < 120 || (Number.isFinite(tx) && tx < 27)), pcNarrow: site && cw - K * 2 < 120 && Number.isFinite(tx) && tx >= 27 });
  return { P, ox, oy };
}

// 테만 — 시안 그림 첫 줄들과 같은 테(봇은 폰 판이 아니라 바깥 줄 inset 2칸). lines: [[inset, 모서리, 색], …]
function frameOnly(lines) {
  const g = grid(CW, CH);
  for (const [inset, r, c] of lines) band(g, inset, 1, r, () => c);
  return g;
}

const skin = (key, label, draw, frame) => ({
  meta: { key, label, grid: "line", tint: "#ffffff", gridOp: 0.05 },
  deco(w, h, S = 1, site = true, ctx = {}) {
    const { P, ox, oy } = boardOf(w, h, S, site, ctx);
    const g = site || botTopOpen(ctx) ? draw({ dy: ctx.dy, bare: ctx.bare }) : frameOnly(frame);
    return { defs: "", under: "", over: svgOf(g.m, P, ox, oy) };
  },
});

export const xm_bells = skin("xm_bells", "황금 종소리", (o) => borderBells2(o), [[2, 5, "y3"], [4, 4, "y1"]]);
export const xm_sleigh = skin("xm_sleigh", "한밤의 썰매", (o) => borderSleigh2(o), [[2, 5, "i1"]]);
