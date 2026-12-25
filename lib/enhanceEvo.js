// 📌 2026-12-21 강화창 진화 그림(시안 .claude/mockups/enh-revamp/mock5.html 「장비가 바뀌는 진화」 그대로) — 48 × 52 도트.
//    채팅 = 키보드(사무용 → 기계식 → 게이밍 → 알루미늄 · 크롬 → 흑요석 분리형), 음성 = 마이크(손 마이크 → 콘덴서 → 방송용 → 프리미엄 → 흑요석 마디 장비).
//    장식 없이 기종이 좋아지고, 강조 부품만 단계 색(희귀도 색 사다리 lib/rarity 와 같은 값). 단계는 0 ~ 10(최대 단계가 10 이 아니면 비율로 맞춘다)
export const EVO_TIERS = [
  { lv: [0], c: "#9aa3b2", n: "일반" }, { lv: [1, 2], c: "#3ccf6a", n: "고급" }, { lv: [3, 4], c: "#45b4ff", n: "희귀" },
  { lv: [5, 6], c: "#a35cff", n: "영웅" }, { lv: [7, 8], c: "#ffb020", n: "전설" }, { lv: [9], c: "#e0409a", n: "신화" }, { lv: [10], c: "#3fe0d0", n: "유물" },
];
export const evoTierOf = (lv) => EVO_TIERS.find((t) => t.lv.includes(lv));
const toHsl = (h) => {
  const r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const dd = mx - mn, s = l > 0.5 ? dd / (2 - mx - mn) : dd / (mx + mn);
  const hh = mx === r ? (g - b) / dd + (g < b ? 6 : 0) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4;
  return [hh * 60, s, l];
};
const toHex = (h, s, l) => {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))).toString(16).padStart(2, "0");
  return `#${f(0)}${f(8)}${f(4)}`;
};
export const GW = 48, GH = 52, CX = 24, BOT = 49, SHADOW = "rgba(0,0,0,.45)", OUT = "#0b0e16";
const GR = { dk: "#1c2130", md: "#2c3445", lt: "#414b60", hl: "#5b667e" };
const ST = { dk: "#4e5568", md: "#7c869c", lt: "#a9b2c5", hl: "#dfe4ee" };
const CH = { dk: "#5a6278", md: "#949eb4", lt: "#cdd4e2", hl: "#ffffff" };
const OB = { dk: "#100c19", md: "#1b1528", lt: "#281f3b", hl: "#382c52" };
const FO = { dk: "#121620", md: "#1b202c", lt: "#262c3b", hl: "#353d50" };
const evoCache = new Map();
export function evoMap(k, lv) {
  const ck = k + lv; if (evoCache.has(ck)) return evoCache.get(ck);
  const grid = Array.from({ length: GH }, () => Array(GW).fill(null));
  const t = evoTierOf(lv), [H, S0, L0] = toHsl(t.c);
  const tone = (l, s = 1) => toHex(H, Math.min(1, S0 * s), l);
  const A = { dk: tone(Math.max(0.26, L0 - 0.24)), md: t.c, lt: tone(Math.min(0.8, L0 + 0.15)), hl: tone(0.93, 0.6) };
  const put = (m, x, y, c) => { if (x >= 0 && y >= 0 && x < GW && y < GH) m.set(x + "," + y, c); };
  const layer = (draw, outline = OUT) => {
    const m = new Map(); draw(m);
    if (outline) for (const kk of m.keys()) {
      const [x, y] = kk.split(",").map(Number);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < GW && ny < GH && !m.has(nx + "," + ny)) grid[ny][nx] = outline; }
    }
    for (const [kk, c] of m) { const [x, y] = kk.split(",").map(Number); grid[y][x] = c; }
  };
  // 원통 음영 — 왼쪽 빛
  const shade = (i, w, p) => { if (w <= 2) return i === 0 ? p.lt : p.md; const tt = i / (w - 1); if (i === 0) return p.lt; if (i === 1 || (i === 2 && w >= 10)) return p.hl; if (tt < 0.42) return p.lt; if (tt < 0.82) return p.md; return p.dk; };
  const row = (m, cx, y, w, ins, p, tex) => { const x0 = cx - w / 2; for (let q = ins; q < w - ins; q++) { let c = shade(q, w, p); if (tex) { const r = tex(x0 + q, y, q, c, w); if (r) c = r; } put(m, x0 + q, y, c); } };
  const cap = (m, cx, y0, w, h, p, top = [], bot = [], tex) => { for (let r = 0; r < h; r++) row(m, cx, y0 + r, w, Math.max(top[r] ?? 0, bot[h - 1 - r] ?? 0), p, tex); };
  const box = (m, x, y, w, h, c) => { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(m, xx, yy, c); };
  const sym = (m, x, y, c) => { put(m, x, y, c); put(m, GW - 1 - x, y, c); };
  const hwOf = (rx, ry, yy) => Math.round(rx * Math.sqrt(Math.max(0, 1 - (yy / (ry + 0.5)) ** 2)));
  const ring = (m, cy, rx, ry, c, part) => { for (let y = -ry; y <= ry; y++) { if ((part === "back" && y > 0) || (part === "front" && y < 0)) continue; const half = hwOf(rx, ry, y), from = Math.abs(y) === ry ? 0 : hwOf(rx, ry, Math.abs(y) + 1); for (let d = from; d < Math.max(half, from + 1); d++) { put(m, CX + d, cy + y, c); put(m, CX - 1 - d, cy + y, c); } } };
  const shadowW = (hw) => { for (let d = 0; d < hw; d++) for (const [yy, w] of [[BOT + 1, hw], [BOT + 2, hw - 3]]) if (d < w) { grid[yy][CX + d] = grid[yy][CX + d] || SHADOW; grid[yy][CX - 1 - d] = grid[yy][CX - 1 - d] || SHADOW; } };
  const lighter = (c, p) => (c === p.dk ? p.md : c === p.md ? p.lt : p.hl);
  const darker = (c, p) => (c === p.hl ? p.lt : c === p.lt ? p.md : p.dk);
  const AP = { dk: A.dk, md: A.md, lt: A.lt, hl: A.hl };
  let cy = 22;
  if (k === "chat") {
    // 키보드 — 윗면(판 + 키) · 앞면. 사무용 → 기계식 → 게이밍 → 알루미늄 · 크롬 → 흑요석 분리형(가운데 빛 심장)
    const PL = { dk: "#4e5568", md: "#6b7387", lt: "#8a93a6", hl: "#a9b1c2" };
    const KPL = { hl: "#f3f5f9", lt: "#d6dbe4", md: "#b4bbc9", dk: "#8a93a6" };
    const KGR = { hl: "#6a7690", lt: "#4a556d", md: "#3a4358", dk: "#161a26" };
    const KST = { hl: ST.hl, lt: ST.lt, md: ST.md, dk: ST.dk };
    const KCR = { hl: "#fffaf0", lt: "#efe6d2", md: "#d8ccb2", dk: "#9c8f72" };
    const KOB = { hl: "#55467a", lt: "#3a2e55", md: "#2a2140", dk: "#120e1c" };
    const KA = { hl: A.hl, lt: A.lt, md: A.md, dk: A.dk };
    const key = (m, x, y, w, kp, mech, lg) => { for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < w; dx++) put(m, x + dx, y + dy, lg && dy === 1 && dx === 1 ? lg : dx === 0 || dy === 0 ? kp.hl : kp.lt); if (mech) for (let dx = 0; dx < w; dx++) put(m, x + dx, y + 3, kp.dk); };
    const board = (m, o) => {
      const { x0, w, yT, hT, hF = 3, body, plate, cols, kpOf, space, mech, glow = [], trim, rows = 4, lgOf } = o;
      for (let y = yT; y < yT + hT; y++) for (let x = x0; x < x0 + w; x++) { if (y === yT && (x === x0 || x === x0 + w - 1)) continue; put(m, x, y, y === yT ? (trim ? shade(x - x0, w, trim) : body.hl) : x === x0 ? body.lt : plate); }
      for (let r = 0; r < hF; r++) for (let x = x0; x < x0 + w; x++) {
        if (r === hF - 1 && (x === x0 || x === x0 + w - 1)) continue;
        let c = r === hF - 1 ? body.dk : x === x0 ? body.lt : body.md;
        if (glow.includes(r) && x > x0 + 1 && x < x0 + w - 2) c = glow.length > 1 && r === glow[0] ? A.lt : A.md;
        put(m, x, yT + hT + r, c);
      }
      const py = mech ? 5 : 4;
      const lr = rows - 1;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        if (r === lr && space && c > space[0] && c <= space[1]) continue;
        key(m, x0 + 2 + c * 4, yT + 1 + r * py, r === lr && space && c === space[0] ? (space[1] - space[0]) * 4 + 3 : 3, kpOf(r, c), mech, lgOf && !(r === lr && space && c === space[0]) ? lgOf(r, c) : null);
      }
    };
    const knob = (m, yT, P, acc) => { for (let y = yT - 3; y < yT; y++) row(m, 39, y, 4, 0, P, (x, yy, q, c) => (yy === yT - 3 ? (acc && q === 1 ? A.lt : acc && q === 2 ? A.md : lighter(c, P)) : null)); };
    if (lv === 0) {
      // 사무용 — 낮은 회색 키
      shadowW(21);
      layer((m) => { board(m, { x0: 4, w: 40, yT: 29, hT: 17, body: PL, plate: PL.lt, cols: 9, kpOf: () => KPL, space: [2, 6], mech: false }); });
      cy = 37;
    } else if (lv <= 4) {
      // 기계식 — 높은 키 · 어두운 판 · Esc 강조, +2 두 가지 색 키 · 노브, +3 밑빛 · 엔터 강조, +4 손목 받침
      shadowW(21);
      const yT = lv === 4 ? 21 : 25;
      const kpOf = (r, c) => (r === 0 && c === 0) || (lv >= 3 && r === 2 && c === 8) ? KA : lv >= 2 && (c === 0 || c === 8 || r === 3) ? KST : KGR;
      if (lv >= 2) layer((m) => knob(m, yT, ST, lv >= 3));
      layer((m) => { board(m, { x0: 4, w: 40, yT, hT: 21, body: GR, plate: GR.dk, cols: 9, kpOf, space: [2, 6], mech: true, glow: lv >= 3 ? [1] : [] }); if (lv === 1) { put(m, 40, 46, A.lt); put(m, 41, 46, A.md); } });
      if (lv === 4) layer((m) => cap(m, CX, 46, 36, 3, FO, [1], [1], (x, y, q, c) => (y === 46 ? lighter(lighter(c, FO), FO) : null)));
      cy = lv === 4 ? 33 : 35;
    } else if (lv <= 6) {
      // 알루미늄 커스텀 — 금속 몸 · 크림 키 · 빛 띠, +6 크롬 · 두꺼운 띠 · 스페이스 강조
      const P = lv === 6 ? CH : ST;
      shadowW(21);
      const kpOf = (r, c) => (r === 0 && c === 0) || (r === 2 && c === 8) || (lv === 6 && r === 3 && c === 2) ? KA : c === 0 || c === 8 || r === 3 ? KGR : KCR;
      layer((m) => knob(m, 25, P, true));
      layer((m) => board(m, { x0: 4, w: 40, yT: 25, hT: 21, body: P, plate: GR.dk, cols: 9, kpOf, space: [2, 6], mech: true, glow: lv === 6 ? [0, 1] : [1] }));
      cy = 35;
    } else {
      // 흑요석 분리형 — 두 쪽 사이 빛 심장 · 판 밑빛, +8 두 쪽이 뜸 · 빛기둥, +9 궤도 고리, +10 떠도는 키 · 빛 알갱이 · 흰 심장
      const lift = lv >= 8 ? 3 : 0, yT = 28 - lift, lg = lv >= 10 ? "#ffffff" : A.md;
      shadowW(21);
      layer((m) => cap(m, CX, 47, 44, 3, OB, [], [1], (x, y) => (y === 47 ? A.md : y === 48 ? CH.md : null)));
      if (lv >= 8) layer((m) => { for (let y = yT + 18; y <= 45; y++) for (const x of [11, 36]) { put(m, x, y, A.lt); put(m, x + 1, y, A.md); } }, null);
      if (lv >= 9) layer((m) => ring(m, yT + 8, 23, 3, A.dk, "back"));
      const half = (x0, sp, accRC) => layer((m) => board(m, { x0, w: 19, yT, hT: 16, hF: 2, body: OB, plate: OB.dk, cols: 4, rows: 3, kpOf: (r, c) => (r === accRC[0] && c === accRC[1] ? KA : KOB), lgOf: (r, c) => (r === accRC[0] && c === accRC[1] ? null : lg), space: sp, mech: true, trim: CH, glow: [0] }));
      half(3, [2, 3], [0, 0]); half(26, [0, 1], [1, 3]);
      layer((m) => cap(m, CX, yT + 4, 4, 9, OB, [1], [1], (x, y, q) => (q === 0 || q === 3 ? A.md : lv >= 10 ? "#ffffff" : A.hl)));
      if (lv >= 9) layer((m) => ring(m, yT + 8, 23, 3, A.lt, "front"));
      if (lv >= 10) {
        for (const [x, y, kp] of [[8, 13, KOB], [22, 9, KA], [37, 14, KOB]]) layer((m) => key(m, x, y, 3, kp, true, kp === KOB ? "#ffffff" : null));
        layer((m) => { for (const [x, y] of [[3, 20], [44, 22], [15, 8], [31, 9]]) { put(m, x, y, "#ffffff"); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(m, x + dx, y + dy, A.lt); } }, null);
      }
      cy = yT + 8;
    }
  } else if (lv === 0) {
    // 손 마이크 — 공 모양 그물 머리 + 손잡이
    shadowW(7);
    layer((m) => { for (let y = 27; y <= 46; y++) row(m, CX, y, y < 34 ? 10 : y < 41 ? 8 : 6, y === 46 ? 1 : 0, GR, (x, yy, q, c) => (yy > 35 && yy % 3 === 0 ? darker(c, GR) : null)); });
    layer((m) => cap(m, CX, 24, 12, 3, ST));
    layer((m) => { for (let y = 5; y <= 22; y++) { const half = Math.round(Math.sqrt(81 - (y - 14 + 0.5) ** 2)); row(m, CX, y, 2 * half, 0, ST, (x, yy, q, c) => ((x + yy) & 1 && c !== ST.hl ? darker(c, ST) : null)); } });
    cy = 20;
  } else if (lv <= 2) {
    // 콘덴서 — 긴 몸 + 그물 위쪽 + 금속 띠 + 불빛, +2 쇼크마운트
    shadowW(10);
    layer((m) => cap(m, CX, 47, 20, 3, GR, [], [1], (x, y, q, c) => (y === 47 ? lighter(c, GR) : null)));
    layer((m) => { box(m, 23, lv === 2 ? 34 : 39, 1, 13, ST.lt); box(m, 24, lv === 2 ? 34 : 39, 1, 13, ST.md); });
    if (lv === 1) layer((m) => { for (let x = 20; x < 28; x++) { put(m, x, 38, shade(x - 20, 8, ST)); put(m, x, 39, darker(shade(x - 20, 8, ST), ST)); } });
    if (lv === 2) {
      layer((m) => { ring(m, 12, 10, 2, ST.md, "back"); ring(m, 32, 10, 2, ST.md, "back"); });
      layer((m) => { for (let q = 0; q < 3; q++) { sym(m, 15 + q, 13 + q, A.md); sym(m, 15 + q, 31 - q, A.md); } }, null);
    }
    layer((m) => cap(m, CX, 4, 12, 34, GR, [3, 1, 1], [2, 1], (x, y, q, c) => {
      if (y <= 19) { const b = shade(q, 12, FO); return (x + y) & 1 ? FO.dk : b === FO.hl ? FO.lt : b; }
      if (y === 20) return shade(q, 12, ST);
      if (y === 21) return darker(shade(q, 12, ST), ST);
      if (y === 27 && (x === 23 || x === 24)) return x === 23 ? A.lt : A.md;
      return null;
    }));
    if (lv === 2) layer((m) => { ring(m, 12, 10, 2, ST.lt, "front"); ring(m, 32, 10, 2, ST.lt, "front"); });
    cy = 21;
  } else if (lv <= 4) {
    // 방송용 — 큰 스펀지 머리 + 갈빗대 몸 + U 받침, +4 강조 띠 · 단추
    shadowW(12);
    layer((m) => cap(m, CX, 47, 22, 3, GR, [], [1], (x, y, q, c) => (y === 47 ? lighter(c, GR) : null)));
    layer((m) => { box(m, 23, 41, 1, 6, ST.lt); box(m, 24, 41, 1, 6, ST.md); });
    layer((m) => {
      for (let y = 24; y <= 38; y++) { sym(m, 13, y, ST.lt); sym(m, 14, y, ST.md); }
      for (let x = 14; x <= 33; x++) put(m, x, 39, x === 14 || x === 33 ? ST.md : ST.lt);
      for (let x = 15; x <= 32; x++) put(m, x, 40, ST.md);
    });
    layer((m) => cap(m, CX, 22, 14, 17, GR, [], [1], (x, y, q, c) => {
      if (lv === 4 && (y === 25 || y === 26)) return y === 25 ? shade(q, 14, { dk: A.md, md: A.lt, lt: A.hl, hl: A.hl }) : shade(q, 14, AP);
      if (y > 27 && (y - 22) % 3 === 2) return darker(c, GR);
      return null;
    }));
    layer((m) => cap(m, CX, 2, 18, 22, FO, [5, 3, 2, 1, 1], [2, 1], (x, y, q, c) => ((x + 2 * y) % 4 === 0 ? lighter(c, FO) : null)));
    layer((m) => { for (const x0 of [10, 35]) { box(m, x0, 25, 3, 3, ST.lt); put(m, x0 + 2, 27, ST.md); put(m, x0 + 1, 26, lv === 4 ? A.md : ST.hl); if (lv === 4) put(m, x0, 25, A.lt); } });
    cy = 16;
  } else if (lv <= 6) {
    // 프리미엄 — 긴 금속 몸 + 세로 틈 + 빛 고리, +6 크롬 · 두꺼운 고리 · 받침 강조
    const P = lv === 6 ? CH : ST;
    shadowW(12);
    layer((m) => { cap(m, CX, 47, 22, lv === 6 ? 2 : 3, P, [], lv === 6 ? [] : [1]); if (lv === 6) row(m, CX, 49, 22, 1, AP); });
    layer((m) => { box(m, 23, 41, 1, 6, P.lt); box(m, 24, 41, 1, 6, P.md); });
    layer((m) => {
      for (let y = 26; y <= 38; y++) { sym(m, 14, y, P.lt); sym(m, 15, y, P.md); }
      for (let x = 15; x <= 32; x++) put(m, x, 39, P.lt);
      for (let x = 16; x <= 31; x++) put(m, x, 40, P.md);
      if (lv === 6) { sym(m, 14, 26, A.lt); sym(m, 15, 26, A.md); }
    });
    const r0 = lv === 6 ? 21 : 22, r1 = lv === 6 ? 25 : 24;
    layer((m) => cap(m, CX, 2, 14, 38, P, [4, 2, 1, 1], [4, 2, 1, 1], (x, y, q, c) => {
      if (y >= r0 && y <= r1) return y === r0 ? (q < 12 ? A.hl : A.lt) : y === r1 ? A.dk : shade(q, 14, AP);
      if ((x === 20 || x === 27) && y >= 7 && y <= 18) return GR.md;
      if ((x === 23 || x === 24) && y >= 6 && y <= 19) return x === 23 ? GR.lt : GR.md;
      return null;
    }));
    cy = 20;
  } else {
    // 마디 장비 — 흑요석 머리 · 빛 심장 · 몸이 마디로 나뉨, +8 마디가 뜸 · 빛기둥, +9 궤도 고리, +10 빛 알갱이 · 흰 심장
    const sep = lv >= 8 ? 2 : 0;
    shadowW(11);
    layer((m) => { for (let y = -2; y <= 2; y++) { const half = hwOf(11, 2, y); row(m, CX, 47 + y, 2 * half, 0, OB, (x, yy) => (yy === 45 ? A.md : yy === 46 ? CH.md : null)); } });
    if (lv >= 8) layer((m) => { for (const y of [42, 43]) { put(m, 23, y, A.lt); put(m, 24, y, A.md); } }, null);
    if (lv >= 9) layer((m) => ring(m, 22, 15, 3, A.dk, "back"));
    layer((m) => cap(m, CX, 4 - sep, 12, 16, OB, [4, 2, 1, 1], [], (x, y, q, c) => {
      const y0 = 4 - sep;
      if (y === y0 + 15) return shade(q, 12, CH);
      if ((x === 21 || x === 26) && y >= y0 + 5 && y <= y0 + 11) return lv >= 10 ? A.lt : A.md;
      if ((x === 23 || x === 24) && y >= y0 + 4 && y <= y0 + 12) return x === 23 ? (lv >= 10 ? A.hl : A.lt) : A.md;
      return null;
    }));
    layer((m) => cap(m, CX, 26 + sep, 12, 13, OB, [], [3, 1, 1], (x, y, q, c) => {
      const y0 = 26 + sep;
      if (y === y0) return shade(q, 12, CH);
      if ((x === 23 || x === 24) && y >= y0 + 2 && y <= y0 + 8) return x === 23 ? A.lt : A.md;
      if (lv >= 10 && (x === 19 || x === 28) && y >= y0 + 2 && y <= y0 + 5) return A.dk;
      return null;
    }));
    layer((m) => cap(m, CX, lv >= 8 ? 21 : 20, 8, lv >= 8 ? 4 : 6, OB, [1], [1], (x, y, q) => (q === 0 || q === 7 ? A.md : lv >= 10 ? "#ffffff" : A.hl)));
    if (lv >= 9) layer((m) => ring(m, 22, 15, 3, A.lt, "front"));
    if (lv >= 10) layer((m) => { for (const [x, y] of [[5, 9], [42, 7], [3, 30], [44, 33], [8, 41], [40, 19]]) { put(m, x, y, "#ffffff"); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(m, x + dx, y + dy, A.lt); } }, null);
    cy = 22;
  }
  grid.cy = cy;
  evoCache.set(ck, grid);
  return grid;
}
// 바닥 그림자만 따로 — 장비가 위아래로 떠다녀도 그림자는 땅에 남는다(장비가 덮고 있던 틈도 이어서 채움)
export const evoShadow = (map) => {
  let r = "";
  for (const y of [BOT + 1, BOT + 2]) {
    const a = map[y].indexOf(SHADOW), b = map[y].lastIndexOf(SHADOW);
    if (a >= 0) r += `<rect x="${a}" y="${y}" width="${b - a + 1}" height="1" fill="${SHADOW}"/>`;
  }
  return `<svg viewBox="0 0 ${GW} ${GH}" shape-rendering="crispEdges" width="100%" height="100%" style="display:block">${r}</svg>`;
};
// 진화 그림 그리기(그림자 빼고) — o.map(지금) · o.mapB(다음) · o.cut(이 줄 아래는 다음 그림, 이 줄은 흰빛) · o.white(흰 실루엣)
export const evoSvg = (o) => {
  const pick = (x, y) => {
    const a = o.map[y][x], b = o.mapB ? o.mapB[y][x] : null;
    if (o.cut != null) { if (y > o.cut) return b; if (y === o.cut) return (a && a !== SHADOW) || (b && b !== SHADOW) ? "#ffffff" : a || b; }
    if (o.white && a && a !== SHADOW) return "#ffffff";
    return a;
  };
  let r = "";
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW;) {
    const c = pick(x, y);
    if (!c || c === SHADOW) { x++; continue; }
    let e = x;
    while (e + 1 < GW && pick(e + 1, y) === c) e++;
    r += `<rect x="${x}" y="${y}" width="${e - x + 1}" height="1" fill="${c}"/>`;
    x = e + 1;
  }
  return `<svg viewBox="0 0 ${GW} ${GH}" shape-rendering="crispEdges" width="100%" height="100%" style="display:block">${r}</svg>`;
};
// 단계 → 그림 단계(0 ~ 10). 최대 단계가 10 이 아니면 비율로
export const evoStage = (lv, max = 10) => {
  const n = Math.max(0, Math.min(max, lv | 0));
  return max === 10 ? n : Math.round((n * 10) / Math.max(1, max));
};
