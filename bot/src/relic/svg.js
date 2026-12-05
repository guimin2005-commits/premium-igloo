// 📌 유물 「사건의 지평선」 봇 카드 그림(2026-11-02) — /레벨 · 레벨업 카드에 깔 두 장(SVG 문자열): under = 바탕 쪽(글 뒤) · over = 글 위(사진 앞 · 막대 · 테두리)
//   그림은 사이트와 같은 코드(./index.js — 사이트 lib/relic 사본). 사이트는 캔버스로, 봇은 칸(<cells>)을 사각형으로 풀어 SVG 로 굽는다
//   칸은 같은 색이 가로로 이어지면 한 사각형으로 합친다(사각형 수를 줄여 resvg 가 빨리 그린다). t 0~1 · f 장 번호 — GIF 는 장마다 다시 부른다(botCards renderRelicGif)
//   geo: 카드 자리(그림 px — 칸 3px). 카드 px 폭 = width(1200) → 그림 폭 geo.W 를 늘려 덮는다(viewBox)
import { relicLayers, setGeo, normPick } from "./index.js";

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

export function relicCardSvgs(pick, geo, pct, width, height, t = 0.3, f = 19) {
  setGeo(geo);
  const p = normPick(pick);
  const L = relicLayers(p.core, t, f, { ...p, pct });
  const expand = (frag) => frag.replace(/<cells i="(\d+)"\/>/g, (_, i) => `<g shape-rendering="crispEdges">${cellRects(L.cells[+i])}</g>`);
  const wrap = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${geo.W} ${geo.H}" preserveAspectRatio="none">${body}</svg>`;
  return { under: wrap(expand(L.under)), over: wrap(expand(L.over)) };
}
