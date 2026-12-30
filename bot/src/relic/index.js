// 📌 사이트 lib/relic/index.js 사본(_port_relic.mjs 가 복사) — 여기서 고치지 말 것
// 📌 유물 「사건의 지평선」(2026-11-02 운영자 확정 — 시즌 3 패스 최종 보상, 한 묶음) — 사이트 그리기 입구
//   한 묶음: 입으면 카드 배경 · 카드 테두리 · 레벨바 · 프로필 테두리 네 칸을 통째로 차지(다른 꾸미기와 섞어 입기 금지 — 운영자 "다른 거 못 끼게")
//   고르는 것: 코어 색 하나(void · white · gold · sakura) + 조각마다 1 · 2 · 3. 조각끼리 이어지는 연출 · 레벨업 효과는 늘 켜짐
//   그림 코드는 .claude/mockups/season3 시안을 옮겨 온 것(./horizon · ./vhorizon · ./hybrid · ./pieces — _port_relic.mjs). 이 파일은 겹 모으기만
//   relicLayers → { under, over, cells }: under = 카드 바탕 쪽(글자 뒤), over = 글자 위(사진 앞 그림 · 막대 · 테두리). 문자열은 SVG 조각 + <cells i/> 표식 — ./draw 가 캔버스에 그린다
import { resetCells, cellsSvg, cellsOf } from "./grid.js";
import { G, setGeo } from "./geo.js";
import { CORES, colorsOf, hzFrame, PCX, PCY } from "./horizon.js";
import { vBg } from "./vhorizon.js";
import { encroach, vDebris, vLink, levelUpState, NAMES2, syncPieces } from "./pieces.js";
import { Q, dJets, dBar, dDisk, dLens, dNeb, dVortex, dLensFrame, dEncroach, dPlain, dWell, dWarp, dHelix, dHole } from "./detail.js";

import { RELIC_KEY, RELIC_NAME, CORE_KEYS, RELIC_CLOSET, normPick, normCloset, samePick, relicOut, RELIC_ICON_KINDS, relicIconOf } from "./meta.js";

export { setGeo, levelUpState, NAMES2, RELIC_KEY, RELIC_NAME, CORE_KEYS, RELIC_CLOSET, normPick, normCloset, samePick, relicOut, RELIC_ICON_KINDS, relicIconOf };
export const coreName = (k) => (CORES[k] || CORES.void).name;
export const coreColors = (k) => colorsOf(CORE_KEYS.includes(k) ? k : "void");
export const PIECES = [["frame", "프로필 테두리"], ["border", "카드 테두리"], ["bg", "배경"], ["bar", "레벨바"]];
export const LOOP_MS = 64 * 110; // 한 바퀴 7.04초(시안 GIF 와 같다)
// 주사위 — 코어 색 · 조각 넷 · 아이콘(1~3 — 11/13 기본 삭제)을 무작위로(지금과 똑같으면 한 번 더)
export const randomPick = (cur) => {
  const r3 = () => 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < 6; i++) {
    const p = { key: RELIC_KEY, core: CORE_KEYS[Math.floor(Math.random() * CORE_KEYS.length)], frame: r3(), border: r3(), bg: r3(), bar: r3(), icons: Object.fromEntries(RELIC_ICON_KINDS.map((k) => [k, 1 + Math.floor(Math.random() * 6)])) };
    if (!cur || !samePick(p, cur)) return normPick(p);
  }
  return normPick(cur);
};
// 인벤토리 미리보기 카드 자리(EquipCard 360 × 556 — 사진 가운데 (76, 76) 지름 68, 막대 28~332 · 가운데 339). 글자 자리 없음
export const PREVIEW_GEO = { W: 360, H: 556, CW: 120, CH: 185, R: 24, CX: 76, CY: 76, PR: 34, NX: 144, BX0: 28, BX1: 332, BY: 339, BW: 101, TEXT: [] };

// 카드 밖으로 나오는 테두리(ch.outBorder — ./out, 사이트 RelicLayers 만 넘긴다): 배경 칸을 카드 밖 여섯 칸까지 거울로 잇는다(카드 몸이 원래 카드보다 조금 넓다). 밝은 칸은 어둡게 눌러 경계에 얼룩이 안 보이게
const MIR = 6;
function mirrorEdge(g) {
  if (g.mir) return g.mir; // 배경 2 · 3 은 판을 한 번만 만들어 두고 쓴다 — 이은 판도 한 번만
  const m = new Map(g.m), w = G.CW, h = G.CH, add = [];
  const dim = (c) => (/^(k|p0|p1)/.test(c) ? c : "k1");
  const at = (x, y, X, Y) => { const c = m.get(x + "," + y); if (c) add.push([X + "," + Y, dim(c)]); };
  for (let k = 0; k < MIR; k++) {
    for (let x = 0; x < w; x++) { at(x, k, x, -1 - k); at(x, h - 1 - k, x, h + k); }
    for (let y = 0; y < h; y++) { at(k, y, -1 - k, y); at(w - 1 - k, y, w + k, y); }
    for (let j = 0; j < MIR; j++) { at(k, j, -1 - k, -1 - j); at(w - 1 - k, j, w + k, -1 - j); at(k, h - 1 - j, -1 - k, h + j); at(w - 1 - k, h - 1 - j, w + k, h + j); }
  }
  for (const [k, c] of add) m.set(k, c);
  return (g.mir = { ...g, m });
}
// 한 장 — t 0~1(한 바퀴), f 장 번호(막대 불티 섞기), ch { core, frame, border, bg, bar, pct(0~1), lv(levelUpState), linkT(XP 얻었을 때 연출 진행 0~1), link, only, outBorder }
export function relicLayers(core, t, f, ch) {
  syncPieces();
  resetCells();
  const { W, H, CX, CY, PR } = G;
  const f2 = (n) => Math.round(n * 100) / 100;
  const L = ch.lv || null, tb = t + (L?.tb || 0), pct = L ? L.pct : Math.max(0.006, Math.min(1, ch.pct ?? 0.49)), sy = L ? L.sy : 1;
  const C = coreColors(core), cs = PR / 28, tf = t + (L?.tr || 0), ox = CX - PCX * cs, oy = CY - PCY * cs;
  const cellsAt = (g) => `<g>${cellsSvg(g, C, cs, ox, oy)}</g>`;
  const fine = (o) => `<g>${cellsSvg(o.g, C, Q)}</g>${o.lines}`; // 고운 칸(1.5px) + 선
  // 배경 — 칸 판(카드 높이가 칸 정수배가 아니면 아래를 바탕색으로 잇는다) + 선
  const O = ch.outBorder ? ch.outBorder(C, { t }) : null; // 카드 밖으로 나오는 테두리
  const bgG = ch.bg === 1 ? dNeb({ t: tb }) : dPlain({ seed: ch.bg, glow: ch.bg === 2 ? 1 : 0.7 }), bgCells = cellsSvg(O ? mirrorEdge(bgG) : bgG, C);
  const vbg = ch.bg === 1 ? vBg(C, { s: 1, t: tb, base: false, nStars: 200 }) : ch.bg === 2 ? dWell(C, { t: tb }) : dWarp(C, { t: tb });
  const base = O ? "" : `<rect x="0" y="0" width="${W}" height="${H}" fill="#06050a"/>`;
  // 프로필 — 사진 뒤(back) · 사진 앞(front)
  let back, front;
  if (ch.frame === 1) { const d = dDisk(C, { t: tf }), l = dLens({ t: tf }); back = d.back + cellsAt(l.back); front = cellsAt(l.front) + d.front; }
  // 2 「파편 고리」는 원래 그림 그대로 — 운영자 "투박한 맛으로 쓰는 건데 너무 디테일해졌다"(12/23)
  else if (ch.frame === 2) { const d = vDebris(C, { rot: tf * 360 }), l = hzFrame({ rot: tf * 720, s: 1, disk: false, shadow: false, lens: false }); back = d.back + cellsAt(l.back); front = cellsAt(l.front) + d.front; }
  else ({ back, front } = dVortex(C, { t: tf }));
  const photo = `<circle cx="${f2(CX)}" cy="${f2(CY)}" r="${f2(PR)}" fill="#3e3e46"/>`;
  // 레벨바
  let bar = fine((ch.bar === 1 ? dBar : ch.bar === 2 ? dHelix : dHole)(C, { t, pct }));
  bar = sy <= 0.02 ? "" : sy < 1 ? `<g transform="translate(0 ${f2(G.BY)}) scale(1 ${f2(sy)}) translate(0 ${f2(-G.BY)})">${bar}</g>` : bar;
  // 카드 테두리
  let border;
  if (O) border = (O.g ? O.lines + `<g>${cellsSvg(O.g, C, Q, O.o, O.o)}</g>` : O.lines);
  else if (ch.border === 1) border = fine(dJets(C, { t }));
  else if (ch.border === 2) border = dLensFrame(C, { t });
  else { const e = encroach(C, { t }); border = `<g>${cellsSvg(e.cells, C)}</g>${fine(dEncroach(C, e, { t }))}`; }
  // 고르기 칸 그림 — 그 조각만
  if (ch.only === "bg") return { under: base + bgCells + vbg, over: "", cells: cellsOf() };
  const floor = O ? `<path d="${O.body}" fill="#06050a" stroke="${O.rim}" stroke-width="4.4" stroke-linejoin="round"/>` : ""; // 카드 몸(테두리 모양 — 둘레 어두운 테는 흰 바탕에서 흰 선이 묻히지 않게)
  if (ch.only) return { under: "", floor, over: { frame: back + photo + front, border, bar }[ch.only], cells: cellsOf() };
  // 조각끼리 이어지는 연출 — XP 를 얻을 때만 한 번(ch.linkT 0~1 = 그 한 번의 진행, 없으면 안 돎 · 레벨업 중엔 쉼). 터지는 자리는 실제 막대 앞머리(pct)
  const link = ch.linkT == null || ch.link === false || L ? { under: "", over: "" } : vLink(C, { t: ch.linkT, pct });
  // 밖으로 나오는 판 — 카드 몸(body)으로 자를 것(under · over)과 자르지 않을 것(floor 몸 바탕 · edge 테두리)을 나눈다.
  //   레벨업의 어둠막은 몸 전체로 넓히고, 카드 둘레 번쩍(둥근 네모 둘)은 테두리 모양을 따라 번쩍이게 바꾼다
  if (O) {
    const veil = (L?.veil || "").replace(/<rect width="[^"]*" height="[^"]*"/, `<rect x="-20" y="-20" width="${W + 40}" height="${H + 40}"`);
    let flash = "";
    const lvOver = (L?.over || "").replace(/<rect x="2" y="2"[^>]*stroke-opacity="([^"]*)"\/><rect x="7" y="7"[^>]*\/>/, (_, o) => { flash = `<path d="${O.body}" fill="none" stroke="#fff" stroke-width="3.4" stroke-opacity="${o}" stroke-linejoin="round"/>`; return ""; });
    return {
      floor, body: O.body,
      under: bgCells + vbg + back + link.under + (L?.under || "") + photo,
      over: veil + front + bar + link.over + lvOver,
      edge: border + flash,
      cells: cellsOf(),
    };
  }
  return {
    under: base + bgCells + vbg + back + link.under + (L?.under || "") + photo,
    over: (L?.veil || "") + front + bar + border + link.over + (L?.over || ""),
    cells: cellsOf(),
  };
}
