// 📌 유물 「사건의 지평선」 봇 카드 그림(2026-11-02) — /레벨 · 레벨업 카드에 깔 두 장(SVG 문자열): under = 바탕 쪽(글 뒤) · over = 글 위(사진 앞 · 막대 · 테두리)
//   그림은 사이트와 같은 코드(./index.js — 사이트 lib/relic 사본). 사이트는 캔버스로, 봇은 칸(<cells>)을 사각형으로 풀어 SVG 로 굽는다
//   칸은 같은 색이 가로로 이어지면 한 사각형으로 합친다(사각형 수를 줄여 resvg 가 빨리 그린다). t 0~1 · f 장 번호 — GIF 는 장마다 다시 부른다(botCards renderRelicGif)
//   geo: 카드 자리(그림 px — 칸 3px). 카드 px 폭 = width(1200) → 그림 폭 geo.W 를 늘려 덮는다(viewBox)
import { relicLayers, setGeo, normPick, coreColors } from "./index.js";
import { OUT, outBorderOf } from "./out.js";

// 카드 밖으로 나오는 테두리(렌즈 테 · 지평선 잠식)면 사방 여백(그림 px), 제트는 0
export const relicOutPad = (pick) => (outBorderOf(normPick(pick).border) ? OUT : 0);
export const relicColors = (pick) => coreColors(normPick(pick).core);

function cellRects({ g, colors, cs, ox, oy }) {
  const rows = new Map();
  for (const [k, c] of g.m) {
    const i = k.indexOf(","), x = +k.slice(0, i), y = +k.slice(i + 1);
    let r = rows.get(y);
    if (!r) rows.set(y, (r = []));
    r.push([x, (colors && colors[c]) || c]);
  }
  let out = "";
  for (const [y, r] of rows) {
    r.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < r.length; ) {
      let j = i + 1;
      while (j < r.length && r[j][0] === r[j - 1][0] + 1 && r[j][1] === r[i][1]) j++;
      out += `<rect x="${ox + r[i][0] * cs}" y="${oy + y * cs}" width="${(j - i) * cs}" height="${cs}" fill="${r[i][1]}"/>`;
      i = j;
    }
  }
  return out;
}

export function relicCardSvgs(pick, geo, pct, width, height, t = 0.3, f = 19, { pad = 0, bare = false } = {}) { // pad — 밖으로 나오는 판 여백 · bare — 레벨 막대 없는 카드(출석)
  setGeo(geo);
  const p = normPick(pick);
  const L = relicLayers(p.core, t, f, { ...p, pct, outBorder: pad ? outBorderOf(p.border) : null, lv: bare ? { sy: 0, pct: 0.4 } : undefined });
  const expand = (frag) => (frag || "").replace(/<cells i="(\d+)"\/>/g, (_, i) => `<g shape-rendering="crispEdges">${cellRects(L.cells[+i])}</g>`);
  const wrap = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${-pad} ${-pad} ${geo.W + pad * 2} ${geo.H + pad * 2}" preserveAspectRatio="none">${body}</svg>`;
  if (pad) {
    // 카드 몸(테두리 모양)으로 자르고, 테두리는 자르지 않고 맨 위에
    const cut = (body) => `<defs><clipPath id="relic-body"><path d="${L.body}"/></clipPath></defs><g clip-path="url(#relic-body)">${body}</g>`;
    return { under: wrap((L.floor || "") + cut(expand(L.under))), over: wrap(cut(expand(L.over)) + expand(L.edge)) };
  }
  return { under: wrap(expand(L.under)), over: wrap(expand(L.over)) };
}
