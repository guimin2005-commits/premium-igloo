// 📌 시즌 3 일식 상품 칸 그림 — 카드 테두리 넷(다이아몬드 링 · 다중 노출 · 떠도는 행성 · 각성 결정) · 레벨바 둘(보석 사슬 · 일식 궤도).
//   ⚠️ .claude/mockups/season3 합격 시안 코드를 옮겨 온 것(_port_ec.mjs) — 그림을 고치면 시안에서 고치고 다시 옮긴다. 손으로 고치지 말 것
//   lib/cardSkins/ec_art.js 와 bot/src/cardSkins/ec_art.js 는 같은 파일이다. 화면 · 봇이 같이 쓰므로 DOM · 파일 의존이 없어야 한다
//   칸 판 크기(CW · CH)와 폰 여부(THIN)는 setCard 로 넣고 곧바로 그린다(그리는 동안만 쓰는 값 — 비동기 없음)
//   setCard 의 edge — 판 밖으로 넘어가도 되는 칸(카드 밖으로 나온 「열두 항구」, 2026-12-27). 없으면 판 안만
import { roundRing } from "./round.js";
export let CW = 120, CH = 185, THIN = 0, CFG = {};
export const setCard = (w, h, o = {}) => { CW = w; CH = h; THIN = o.thin ? 1 : 0; CFG = o; };
export const S3 = {
  e0: "#0a0a0e", e1: "#1b1428", e2: "#3b1e54", e3: "#69378f", e4: "#a77bd0", e5: "#d9c2f0",
  h0: "#5a2e12", h1: "#b0641c", h2: "#efb043", h3: "#ffe08f", h4: "#fff8e7",
  z0: "#06313d", z1: "#05788a", z2: "#00bccf", z3: "#00f0ff", z4: "#c8feff",
  w: "#ffffff",
};


function grid(w, h) {
  const m = new Map(), E = CFG.edge || 0;
  const key = (x, y) => x + "," + y;
  const g = {
    w, h, m,
    put(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= -E && y >= -E && x < w + E && y < h + E && c) m.set(key(x, y), c); },
    get(x, y) { return m.get(key(x, y)); },
    del(x, y) { m.delete(key(x, y)); },
    has(x, y) { return m.has(key(x, y)); },
    // rows: 문자열 줄 · pal: 글자→색 이름(S3) · "." 투명
    stamp(rows, x0, y0, pal) { rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== "." && ch !== " ") g.put(x0 + i, y0 + j, pal ? pal[ch] : ch); })); },
    // 빈 칸 중 채워진 칸과 4방향으로 닿는 칸에 외곽
    outline(c, diag = false) {
      const add = [];
      for (let y = -1 - E; y <= h + E; y++) for (let x = -1 - E; x <= w + E; x++) {
        if (g.has(x, y)) continue;
        const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].concat(diag ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : []);
        if (n.some(([a, b]) => g.has(x + a, y + b))) add.push([x, y]);
      }
      add.forEach(([x, y]) => g.put(x, y, c));
    },
  };
  return g;
}
const hyp = Math.hypot;
const barOut = (g, x, y) => ({ g, x, y });
function frameLine(g, inset, cut, col) {
  inset -= THIN;
  const pts = [];
  for (let x = inset + cut; x <= CW - 1 - inset - cut; x++) pts.push([x, inset], [x, CH - 1 - inset]);
  for (let y = inset + cut; y <= CH - 1 - inset - cut; y++) pts.push([inset, y], [CW - 1 - inset, y]);
  for (let k = 1; k < cut; k++) pts.push([inset + k, inset + cut - k], [CW - 1 - inset - k, inset + cut - k], [inset + k, CH - 1 - inset - cut + k], [CW - 1 - inset - k, CH - 1 - inset - cut + k]);
  for (const [x, y] of pts) { const c = col(x, y); if (c) g.put(x, y, c); }
}
const inPoly = (px, py, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c; } return c; };

function crystal(g, cx, cy, s = 1, lean = 0.12, opt = {}) {
  const L = -6 * s, l = -2 * s, r = 3 * s, R = 6 * s, top = -19 * s, sh = -9 * s, bs = 11 * s, bot = 19 * s;
  const X = (x, y) => cx + x - y * lean, Y = (y) => cy + y;
  const P = (pts) => pts.map(([x, y]) => [X(x, y), Y(y)]);
  const tipT = [0.5 * s, top], tipB = [1 * s, bot];
  const faces = [
    [P([tipT, [L, sh], [l, sh + 1.5 * s]]), opt.capL || "e5"],
    [P([tipT, [l, sh + 1.5 * s], [r, sh + 1.5 * s]]), "e4"],
    [P([tipT, [r, sh + 1.5 * s], [R, sh]]), "e3"],
    [P([[L, sh], [l, sh + 1.5 * s], [l, bs - 1.5 * s], [L, bs]]), "e4"],
    [P([[l, sh + 1.5 * s], [r, sh + 1.5 * s], [r, bs - 1.5 * s], [l, bs - 1.5 * s]]), "e3"],
    [P([[r, sh + 1.5 * s], [R, sh], [R, bs], [r, bs - 1.5 * s]]), "e2"],
    [P([[L, bs], [l, bs - 1.5 * s], tipB]), "e3"],
    [P([[l, bs - 1.5 * s], [r, bs - 1.5 * s], tipB]), "e2"],
    [P([[r, bs - 1.5 * s], [R, bs], tipB]), "e1"],
  ];
  const cells = new Map();
  const xs = faces.flatMap(([p]) => p.map((q) => q[0])), ys = faces.flatMap(([p]) => p.map((q) => q[1]));
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
    for (const [p, c] of faces) if (inPoly(x + 0.5, y + 0.5, p)) { cells.set(x + "," + y, c); break; }
  }
  const has = (x, y) => cells.has(x + "," + y);
  // 왼쪽 결 선(밝게) — 왼쪽 면과 가운데 면 사이
  if (s >= 0.5) for (let y = Math.ceil(sh + 2 * s); y < bs - 2 * s; y++) { const x = Math.round(X(l, y) - 0.5); if (has(x, Math.round(Y(y)))) cells.set(x + "," + Math.round(Y(y)), "e5"); }
  // 오른쪽 테 · 아래 오른쪽 테 시안
  for (const k of [...cells.keys()]) { const [x, y] = k.split(",").map(Number); if (!has(x + 1, y) && (y > cy + sh || !has(x, y - 1))) cells.set(k, opt.rim || "z3"); }
  for (const k of cells.keys()) { const [x, y] = k.split(",").map(Number); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!has(x + a, y + b)) g.put(x + a, y + b, "e0"); }
  for (const [k, c] of cells) { const [x, y] = k.split(",").map(Number); g.put(x, y, c); }
  return cells;
}
function circlePts(cx, cy, r) {
  const out = new Set(); let x = r, y = 0, e = 1 - r;
  while (x >= y) { for (const [a, b] of [[x, y], [y, x], [-y, x], [-x, y], [-x, -y], [-y, -x], [y, -x], [x, -y]]) out.add((cx + a) + "," + (cy + b)); y++; if (e < 0) e += 2 * y + 1; else { x--; e += 2 * (y - x) + 1; } }
  return [...out].map((k) => k.split(",").map(Number));
}
function discPts(cx, cy, r) { const out = []; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y < r * r - r * 0.2) out.push([cx + x, cy + y]); return out; }
// 기운 타원 길(차례대로 · 한 칸 두께로 정리 — L자 모서리 칸 뺌)
export function ellipsePath(cx, cy, a, b, tilt) {
  const raw = [];
  for (let t = 0; t < 3600; t++) { const r = (t * Math.PI) / 1800, u = a * Math.cos(r), v = b * Math.sin(r); const p = [Math.round(cx + u * Math.cos(tilt) - v * Math.sin(tilt)), Math.round(cy + u * Math.sin(tilt) + v * Math.cos(tilt)), Math.sin(r) > 0, r]; const q = raw[raw.length - 1]; if (!q || q[0] !== p[0] || q[1] !== p[1]) raw.push(p); }
  const out = [];
  for (let i = 0; i < raw.length; i++) { const p = raw[i], a0 = out[out.length - 1], n = raw[(i + 1) % raw.length]; if (a0 && n && (a0[0] === p[0] || a0[1] === p[1]) && (n[0] === p[0] || n[1] === p[1]) && a0[0] !== n[0] && a0[1] !== n[1]) continue; out.push(p); }
  return out.map(([x, y, front, r]) => ({ x, y, front, r }));
}
const wob = (t, seed) => 0.5 + 0.22 * Math.sin(3 * t + seed) + 0.16 * Math.sin(7 * t + seed * 2.3) + 0.12 * Math.sin(13 * t + seed * 0.7);

function corona(g, cx, cy, r, { seed = 1, base = 2.4, spread = 2.6, rays = [], slim = 1 } = {}) {
  const R = r + base + spread + 9;
  for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
    const d = hyp(x + 0.5 - cx, y + 0.5 - cy), q = d - r;
    if (q < 0 || q > R - r) continue;
    const t = Math.atan2(y + 0.5 - cy, x + 0.5 - cx);
    let T = base + spread * wob(t, seed);
    if (slim < 1) T *= 1 - (1 - slim) * Math.max(0, Math.min(1, 0.5 + 0.9 * (Math.cos(t) - Math.sin(t)))); // slim — 위 오른쪽 빛만 얇게
    for (const [ang, len, w] of rays) { const da = Math.abs(((t * 57.3 - ang + 540) % 360) - 180); if (da < w) T += len * (1 - da / w); }
    const k = q / T;
    const c = q < 1 ? "h4" : k < 0.42 ? "h3" : k < 0.7 ? "h2" : k < 1 ? ((x + y) % 2 === 0 ? "h1" : k < 0.85 ? "h2" : null) : null; // 바깥 흩어진 점은 뺌
    if (c) g.put(x, y, c);
  }
}
export function borderDiamond(opt = {}) {
  const { warm = 1, cor = 1, flash = 1, pulse = null, motes = [], meet = 0 } = opt;
  const g = grid(CW, CH);
  // 검은 달 — 위 오른쪽 모서리에 걸쳐 크게(카드 밖으로 잘림). 실제 카드는 「상위 %」 알약을 덮지 않게 모서리로 더 붙이고, 폰은 작게
  //    CFG.small — 봇 가로 카드 중 위 오른쪽에 글이 있는 카드(/레벨 등): 달을 모서리에 작게, 빛 갈래도 짧게(「LEVEL」 · 큰 숫자를 덮지 않게)
  const SM = CFG.small ? 0.55 : 1, OUT = CFG.edge > 0; // OUT — 카드 밖으로(2026-12-27): 달이 잘리지 않고 모서리에 걸쳐 뜬다
  const MR = CFG.small ? 8 : THIN ? 12 : 14, MX = CW - (OUT ? MR : CW === 120 && CH === 185 ? 9 : CFG.small ? 5 : THIN ? 6 : 7), MY = OUT ? MR - 1 : CFG.small ? 6 : THIN ? 9 : 12;
  const BA = (152 * Math.PI) / 180;                        // 터지는 자리 — 달의 왼쪽 아래 가장자리
  const FX = Math.round(MX + (MR + 0.5) * Math.cos(BA)), FY = Math.round(MY + (MR + 0.5) * Math.sin(BA));
  //   두 칸 띠(바깥 짙게 · 안 밝게) + 한 칸 띄운 실선. 달에서 멀어질수록 금 → 주황 → 자주 → 짙은 보라(단색 계단 — 체크 점선은 끊긴 점처럼 보여 뺌)
  const dd = (x, y) => (hyp(x - MX, y - MY) - MR) / Math.max(warm, 0.01);
  const tone = (d, x, y, a2, b2, m, c) => (d < 18 ? a2 : d < 40 ? b2 : d < 56 ? m : c);
  // 길 거리 — 위 오른쪽 모서리에서 테를 따라 잰 칸 수(위 테 · 왼쪽 테로 한 줄기, 오른쪽 테 · 아래 테로 한 줄기, 아래 왼쪽에서 만남)
  const pathS = (x, y) => (y <= 6 ? CW - 1 - x : x <= 6 ? CW + y : x >= CW - 7 ? y : CH + (CW - 1 - x));
  const lit = (x, y, base) => {
    const sv = pathS(x, y);
    if (pulse != null) { const k = pulse - sv; if (k >= -2 && k < 2) return "w"; if (k >= 2 && k < 6) return "h4"; if (k >= 6 && k < 14) return "h3"; if (k >= 14 && k < 24) return "h2"; }
    for (const m of motes) if (Math.abs(sv - m) < 1.5) return "h4";
    if (meet > 0 && hyp(x - 3, y - (CH - 4)) < 22 * meet) return "h3";
    return base;
  };
  const f0 = (x, y) => lit(x, y, tone(dd(x, y), x, y, "h2", "h1", "#5a2a48", "e2")), f1 = (x, y) => lit(x, y, tone(dd(x, y), x, y, "h4", "h3", "#8a4a5a", "e3"));
  if (!OUT) { frameLine(g, 2, 4, f0); frameLine(g, 3, 3, f1); }
  const f3 = (x, y) => { const c = lit(x, y, null); return c === "w" || c === "h4" ? "h3" : c ? "h1" : tone(dd(x, y) + 6, x, y, "h2", "h1", "#3a1f45", "#2a1640"); };
  if (OUT) roundRing(CW, CH, 0, 10, 4, (x, y, e) => { const c = e === 0 ? f0(x, y) : e === 1 ? f1(x, y) : e === 2 ? "#0d0912" : f3(x, y); if (c) g.put(x, y, c); });
  else frameLine(g, 5, 2, f3);
  // 코로나 — 기운 축(위 왼쪽 ↔ 아래 오른쪽)으로 긴 줄기
  // 밖으로 나온 달 — 위 · 오른쪽은 카드 밖 4칸까지만 새어 나오게 빛을 얇게(slim), 왼쪽 아래는 원래 두께 · 갈래 그대로
  if (OUT) corona(g, MX, MY, MR, { seed: 2.1, base: 2.2 * cor, spread: 2.4 * cor, slim: 0.62, rays: [[150, 5 * cor, 14], [110, 3 * cor, 9], [190, 3 * cor, 8], [70, 2 * cor, 8]] });
  else corona(g, MX, MY, MR, { seed: 2.1, base: 2.2 * cor * SM, spread: 2.4 * cor * SM, rays: [[150, 5 * cor * SM, 14], [-30, 5 * cor * SM, 12], [110, 3 * cor * SM, 9], [190, 3 * cor * SM, 8], [70, 2 * cor * SM, 8]] });
  // 검은 달
  if (OUT) for (let y = MY - MR - 1; y <= MY + MR; y++) for (let x = MX - MR - 1; x <= MX + MR; x++) if (hyp(x + 0.5 - MX, y + 0.5 - MY) < MR) g.put(x, y, "e0"); // 달과 빛 사이 빈칸으로 카드 밖 화면이 비치지 않게
  for (const [x, y] of discPts(MX, MY, MR)) g.put(x, y, "e0");
  if (flash > 0) {
    // 베일리의 구슬 — 터지는 자리 양옆 가장자리 작은 빛
    for (const [x, y] of circlePts(MX, MY, MR)) { const a2 = Math.atan2(y - MY, x - MX) * 57.3; if (Math.abs(a2 - 132) < 2.5 || Math.abs(a2 - 170) < 2.5 || Math.abs(a2 - 120) < 1.5) g.put(x, y, "h4"); }
    // 터지는 빛 — 가로 · 세로 긴 네 갈래(가늘게) + 짧은 대각 + 둘레 체크 빛
    const B = 4.6 * Math.min(flash, 1.6);
    for (let y = FY - 9; y <= FY + 9; y++) for (let x = FX - 9; x <= FX + 9; x++) { const d = hyp(x - FX, y - FY); if (d > 1.6 && d < B && (x + y) % 2 === 0) g.put(x, y, d < B * 0.65 ? "h4" : "h3"); }
    const seg = (len) => (k) => { const f = k / len; return f <= 0.16 ? "w" : f <= 0.36 ? "h4" : f <= 0.6 ? "h3" : f <= 0.82 ? "h2" : "h1"; };
    const arm = (dx, dy, len) => { len = Math.round(len * flash * SM); const c = seg(len); for (let k = 1; k <= len; k++) g.put(FX + dx * k, FY + dy * k, c(k)); };
    arm(-1, 0, 15); arm(1, 0, 12); arm(0, -1, 12); arm(0, 1, 20);
    arm(-1, -1, 4); arm(1, -1, 4); arm(-1, 1, 4); arm(1, 1, 4);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 0], [-2, 0], [2, 0], [0, -2], [0, 2]]) g.put(FX + dx, FY + dy, "w");
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.put(FX + dx, FY + dy, "h4");
  } else {
    // 숨 멈춤 — 가장자리만 가는 흰 테
    for (const [x, y] of circlePts(MX, MY, MR)) if (x < MX + 2 && y > MY - 6) g.put(x, y, "h3");
  }
  // 만남 — 아래 왼쪽 모서리에서 두 빛이 만나 작은 별
  if (meet > 0) { const mx = 4, my = CH - 5, L = Math.round(7 * meet); for (let k = 1; k <= L; k++) { const c = k <= 2 ? "w" : k <= 4 ? "h4" : "h3"; g.put(mx + k, my, c); g.put(mx, my - k, c); } g.put(mx, my, "w"); }
  return g;
}
export function borderCrystal() {
  const g = grid(CW, CH);
  // 실제 카드 — 「상위 %」 알약 줄을 비키게 결정 · 고리를 모서리로(폰은 작게). 옛 카드 값은 그대로
  //    CFG.small — 봇 가로 카드 중 위 오른쪽에 글이 있는 카드: 결정을 모서리에 작게(「LEVEL」을 덮지 않게), 떨어져 나온 덩어리는 뺀다
  const OUT = CFG.edge > 0; // 카드 밖으로(2026-12-27)
  const OLD = CH === 185 && !OUT, KS = CFG.small ? 0.5 : THIN ? 0.66 : 0.8, RA = CFG.small ? 5 : THIN ? 8 : 11;
  const KX = CW - (OUT ? (THIN ? 6 : 9) : OLD ? 16 : CFG.small ? 6 : 11), KY = OUT ? (THIN ? 13 : 15) : OLD ? 22 : CFG.small ? 11 : THIN ? 18 : 19;
  const BREAK_X = CW - 40, BREAK_Y = 46;
  // 테 — 보랏빛 한 줄(위 · 왼쪽 밝게). 위 오른쪽 모서리는 깨져 나감
  //   세 칸 띠 — 위 · 왼쪽은 [밝음 · 보통 · 그늘], 아래 · 오른쪽은 한 단씩 어둡게. 깨진 자리 가까이는 시안 기운
  const STAG = [0, 2, -1];
  const bevel = (i) => (x, y) => {
    const topL = y <= 6 || x <= 6;
    const bx = BREAK_X + STAG[i], by = BREAK_Y + STAG[i];
    if (y <= 6 && x > bx) return null;
    if (x >= CW - 7 && y < by) return null;
    if ((y <= 6 && x > bx - 6) || (x >= CW - 7 && y < by + 6)) return ["z3", "z4", "z2"][i];
    return topL ? ["e4", "e3", "e2"][i] : ["e3", "e2", "e1"][i];
  };
  if (OUT) roundRing(CW, CH, 0, 10, 4, (x, y, e) => { const c = e === 0 ? bevel(1)(x, y) && "e2" : bevel(e - 1)(x, y); if (c) g.put(x, y, c); });
  else { frameLine(g, 2, 4, bevel(0)); frameLine(g, 3, 3, bevel(1)); frameLine(g, 4, 3, bevel(2)); }
  // 깨진 끝 — 금 간 계단 + 떨어져 나가는 부스러기(결정 쪽으로)
  const chunk = (x0, y0, rows) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== ".") g.put(x0 + i, y0 + j, { a: "e4", b: "e3", c: "e2", z: "z3", o: "e0" }[ch]); }));
  chunk(BREAK_X + 5, OUT ? -3 : 1, ["..oooo", ".oaaazo", "obbbbo.", "occco.."]);
  if (OUT) { chunk(BREAK_X + 14, -1, [".oo", "oao", "obz", ".o."]); chunk(CW - 2, BREAK_Y - 4, [".oo.", "oabo", "obzo", ".oo."]); }
  chunk(OUT ? CW - 1 : CW - 9, BREAK_Y - (OUT ? 13 : 11), ["..oo", ".oao", "oabo", "obco", "ozco", ".oo."]);
  // 기운 고리 — 뒤 반쪽(어둡게)
  const RING = ellipsePath(KX + 1, KY + Math.round((9 * KS) / 0.8), RA, 2.4, 0);
  for (const p of RING) if (!p.front) g.put(p.x, p.y, "e2");
  // 테 토막 — 깨진 모서리가 고리를 따라 맴돈다(테와 같은 한 칸 줄)
  const piece = (x0, y0, dx, dy, n, dim) => { for (let k = 0; k < n; k++) g.put(x0 + Math.round(dx * k), y0 + Math.round(dy * k), dim ? "e3" : k === n - 1 ? "z3" : "e4"); };
  // 각성한 결정
  crystal(g, KX, KY, KS, 0.12);
  [[KX + 1, KY - 2], [KX + 1, KY - 1], [KX + 1, KY]].forEach(([x, y]) => g.put(x, y, "z4"));
  for (const p of RING) if (p.front) g.put(p.x, p.y, Math.cos(p.r) < -0.4 ? "z4" : Math.cos(p.r) < 0.5 ? "z3" : "z2");
  // 떨어져 나온 테 덩어리 하나 더 — 결정 왼쪽 아래로 떠 있음
  if (!CFG.small) chunk(KX - 9, KY + 20, ["..ooo", ".oaao", "obbzo", "occo.", ".oo.."]);
  // 아래 왼쪽 구석 — 모서리에서 자라난 결정 셋(테 앞)
  // 실제 카드는 스탯 아래 여백이 좁다 — 글자에 닿지 않게 바닥 쪽으로(옛 카드 값 176 · 179 · 180 = CH − 9 · − 6 · − 5)
  const LOW = OLD ? 0 : 2;
  if (THIN) { // 폰은 스탯 아래가 더 좁다 — 「Lv 293」 을 가리지 않게
    crystal(g, 11, CH - 5, 0.24, -0.34);
    crystal(g, 18, CH - 4, 0.17, -0.5);
    crystal(g, 6, CH - 4, 0.14, -0.12);
  } else {
    crystal(g, 11, CH - 9 + LOW, 0.3, -0.34);
    crystal(g, 18, CH - 6 + LOW, 0.2, -0.5);
    crystal(g, 6, CH - 5 + LOW, 0.17, -0.12);
  }
  [[KX - 11, KY - 9, "z3"], [KX + (OUT ? 8 : 12), KY - (OUT ? 11 : 4), "e5"], [KX + 9, KY + 16, "z3"]].forEach(([x, y, c]) => g.put(x, y, c));
  return g;
}
export const RP = { s0: "#08070f", s1: "#141026", s2: "#241b42", s3: "#3a2c66", v1: "#2c1f4f", v2: "#4d3787", z1: "#05788a", z2: "#00bccf", z3: "#00f0ff", z4: "#c8feff", w: "#ffffff" };
const L = (() => { const v = [-0.8, -0.52, -0.12], n = hyp(...v); return v.map((a) => a / n); })(); // 먼 별빛 — 왼쪽 위 조금 뒤에서(얼굴은 거의 어둡고 가장자리만 초승으로)


export function barGem(pct = 0.49, at = null) { // at — 실제 막대 자리 { x, w, cy }(칸 판 px)
  const BW = at ? Math.round(at.w / 3) : 104, W = BW + 6, H = 15, ox = 3, oy = 7, g = grid(W, H);
  const head = Math.round(4 + (BW - 9) * pct);
  // 고리 줄 — 위아래 두 줄(채운 쪽 금 · 빈 쪽 흐린 보라)
  for (let x = 1; x < BW - 1; x++) { const on = x < head; g.put(x + ox, oy - 1, on ? "h1" : "#2e2242"); g.put(x + ox, oy + 1, on ? "h2" : "#3a2a50"); }
  // 보석 — 6칸마다 마름모(반지름 2) + 테
  for (let gx = 4; gx < BW - 3; gx += 6) {
    if (Math.abs(gx - head) < 5) continue;
    const on = gx < head;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const m = Math.abs(dx) + Math.abs(dy), x = gx + dx + ox, y = oy + dy;
      if (m === 3) g.put(x, y, on ? "h0" : "#2a1f3a");
      else if (m <= 2) g.put(x, y, !on ? (m === 2 ? "#4a3a6a" : "#120d1c") : dx + dy < 0 ? (m === 0 ? "w" : "h4") : dx + dy === 0 ? "h3" : "h2");
    }
    if (on) g.put(gx - 1 + ox, oy - 1, "w");
  }
  // 앞머리 — 큰 다이아몬드(반지름 4, 위 반 밝은 면 · 가운데 허리선 · 아래 반 그늘) + 네 갈래 빛
  const hx = head + ox, hy = oy;
  for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
    const m = Math.abs(dx) + Math.abs(dy);
    if (m === 5) g.put(hx + dx, hy + dy, "h0");
    else if (m <= 4) g.put(hx + dx, hy + dy, dy < 0 ? (dx < 0 ? (m <= 2 ? "w" : "h4") : "h4") : dy === 0 ? "h1" : dx < 0 ? "h3" : "h2");
  }
  g.put(hx - 1, hy - 2, "w"); g.put(hx - 2, hy - 1, "w");
  const arm = (dx, dy, n) => { for (let k = 6; k <= 5 + n; k++) g.put(hx + dx * k, hy + dy * k, k <= 7 ? "h4" : k <= 9 ? "h3" : "h2"); };
  arm(1, 0, 6); arm(-1, 0, 4); arm(0, -1, 2); arm(0, 1, 2);
  return barOut(g, (at ? at.x : 28) - ox * 3, (at ? at.cy : 338) - oy * 3);
}
// 다이아몬드 링 테두리 움직임 단계 값(합격 판 — animkeys.mjs)
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));
const seg = (f, a, b) => ease((f - a) / (b - a));
const N = 120;

export function borderAt(f) {
  if (f < 30) return { flash: 1 + 0.12 * Math.sin((f / 30) * Math.PI * 4) };
  if (f < 50) { const t = seg(f, 30, 49); const motes = [0, 1, 2, 3].map((i) => 200 - i * 45 - t * 190).filter((m) => m > 4); return { warm: lerp(1, 0.12, t), cor: lerp(1, 0.3, t), flash: lerp(1, 0, t), motes }; }
  if (f < 58) return { warm: 0.12, cor: 0.3, flash: 0 };
  if (f < 64) { const t = seg(f, 58, 61); return { warm: lerp(0.12, 1.2, t), cor: lerp(0.3, 1.4, t), flash: lerp(0, 1.9, t) }; }
  if (f < 96) { const t = (f - 64) / 31; return { warm: 1.2, cor: lerp(1.4, 1, t), flash: lerp(1.9, 0.8, t), pulse: lerp(0, 305, t) }; }
  if (f < 106) { const t = (f - 96) / 9; return { warm: lerp(1.2, 1.05, t), flash: 0.8, meet: Math.sin(t * Math.PI) }; }
  const t = seg(f, 106, 119);
  return { warm: lerp(1.05, 1, t), flash: lerp(0.8, 1, t) };
}
// 떠도는 행성 · 각성 결정 레벨바(11/7 「행성 띠」 · 「결정 맥」)
const dA = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const LA = -135;
function shard(g, cx, cy, L, W, deg) {
  const a = (deg * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux, sign = -0.7 * vx - 0.7 * vy >= 0 ? 1 : -1, R = L + W + 2, cells = new Map();
  for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, t = dx * ux + dy * uy, s = dx * vx + dy * vy;
    if (t > L || t < -L * 0.55) continue;
    const tip = L < 7 ? 0.1 : 0.55; // 큰 결정은 곧은 옆면 + 짧은 끝(끝을 길게 깎으면 잎처럼 보였다) · 작은 결정은 끝을 길게(곧으면 말뚝처럼 보였다)
    const hw = t > L * tip ? W * (1 - (t - L * tip) / (L * (1 - tip))) : t < -L * 0.35 ? W * (1 - (-L * 0.35 - t) / (L * 0.2)) : W;
    if (hw <= 0 || Math.abs(s) > hw) continue;
    const f = (s / hw) * sign;
    cells.set(`${x},${y}`, f > 0.45 ? "e5" : f > -0.1 ? "e4" : f > -0.62 ? "e3" : "z3");
  }
  for (const k of cells.keys()) { const [x, y] = k.split(",").map(Number); for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!cells.has(`${x + p},${y + q}`)) g.put(x + p, y + q, "e0"); }
  for (const [k, c] of cells) { const [x, y] = k.split(",").map(Number); g.put(x, y, c); }
}
// 12/23 디테일판(ecdetail.mjs) — 다중 노출 · 떠도는 행성 테두리, 일식 궤도 · 행성 띠 레벨바
const DETAIL = (() => {
// ── 옮김 시작
const TAU = Math.PI * 2, hyp = Math.hypot, fl = Math.floor, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), sm = (v) => { v = clamp(v); return v * v * (3 - 2 * v); }, rad = (d) => (d * Math.PI) / 180;
const h3 = (x, y, z) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y, z = 0) => { const a = fl(x), b = fl(y), c = fl(z), u = sm(x - a), v = sm(y - b), w = sm(z - c), m = (p, q, t) => p + (q - p) * t; return m(m(m(h3(a, b, c), h3(a + 1, b, c), u), m(h3(a, b + 1, c), h3(a + 1, b + 1, c), u), v), m(m(h3(a, b, c + 1), h3(a + 1, b, c + 1), u), m(h3(a, b + 1, c + 1), h3(a + 1, b + 1, c + 1), u), v), w); };
const fbm = (x, y, z = 0) => (noise(x, y, z) * 4 + noise(x * 2.03 + 7, y * 2.03 + 3, z) * 2 + noise(x * 4.1 + 1, y * 4.1 + 9, z)) / 7;
const ck = (x, y) => (x + y) % 2 === 0;
const pick = (ramp, v, x, y, d = 0.5) => ramp[clamp(fl(v * ramp.length + (ck(x, y) ? 0.25 : -0.25) * d), 0, ramp.length - 1)];
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const dA = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const wob = (t, seed) => 0.5 + 0.22 * Math.sin(3 * t + seed) + 0.16 * Math.sin(7 * t + seed * 2.3) + 0.12 * Math.sin(13 * t + seed * 0.7);
// ───── 코로나 — 실 다발이 긴 갈래 쪽으로 모인다. 원반 안은 아무것도 없는 검정
const COR = ["h0", "#8a4a16", "h1", "#d08a2c", "h2", "#f8cd6c", "h3", "h4", "w"];
function corona2(g, cx, cy, R, { cs = 1, rs = 1, phase = 0, rays = [], base = 0.2, wide = 0.2, prom = [], disc = true } = {}) {
  const M = R * 2.6 + 4, n1 = Math.max(3.4, R * 0.62), n2 = n1 * 1.9;
  for (let y = fl(cy - M); y <= cy + M; y++) for (let x = fl(cx - M); x <= cx + M; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = hyp(dx, dy), q = d - R; if (q < 0) { if (disc) g.put(x, y, "#040306"); continue; }
    const t = Math.atan2(dy, dx), deg = t * 57.2958, k0 = q / R; let T = R * (base + wide * wob(t + 0.1 * Math.sin(phase), 0.9)) * cs, lean = 0, ray = 0;
    for (const [a0, len, w] of rays) { const da = ((deg - a0 + 540) % 360 + 360) % 360 - 180, a = Math.abs(da); if (a < w) ray = Math.max(ray, R * len * rs * (1 + 0.1 * Math.sin(phase + a0)) * (1 - a / w) ** 1.25); if (a < 36) lean += (da / 36) * (1 - a / 36) * len * 0.45; }
    const ta = t + lean * Math.min(1, k0) * 0.5, sx = Math.cos(ta), sy = Math.sin(ta), s = noise(sx * n1 + 40, sy * n1 + 40, k0 * 0.9 + 0.25 * Math.sin(phase)) * 0.6 + noise(sx * n2 + 90, sy * n2 + 90, k0 * 1.2 + 0.25 * Math.cos(phase)) * 0.4;
    const k = q / (T * (0.35 + 1.3 * s) + ray * (0.78 + 0.35 * s)); if (k >= 1) continue;
    const v = (1 - k) * 0.72 + (s - 0.5) * 1.25 * sm(k0 * 7) + 0.42 * Math.exp(-k0 * 13);
    if (v < 0.06) continue; g.put(x, y, q < 1 ? "h4" : pick(COR, clamp(v), x, y, 0.6));
  }
  // 홍염 — 뿌리 둘에서 솟아 만나는 고리
  for (const [a0, h, w] of prom) for (let t = -w; t <= w; t += 1) { const u = t / w, r = R + 0.6 + h * (1 - u * u) ** 0.45; g.put(fl(cx + Math.cos(rad(a0 + t)) * r), fl(cy + Math.sin(rad(a0 + t)) * r), Math.abs(u) < 0.45 ? "#ffa9c6" : "#f0608f"); }
}

// ───── 위상 원반 — 해 겉면(쌀알 무늬 · 흑점 · 어두워지는 가장자리). 가린 쪽엔 달을 그리지 않는다
function phase2(g, cx, cy, r, cover, side, { rays = 1 } = {}) {
  if (cover >= 1) return corona2(g, cx, cy, r + 0.4, { base: 0.3, wide: 0.35, rays: [[-150, 1.15 * rays, 13], [30, 1.15 * rays, 13], [-90, 0.5, 10], [92, 0.5, 10]] });
  const mx = cx + side * (2 * r + 1) * (1 - cover), my = cy - 0.4 * (1 - cover);
  for (let y = fl(cy - r - 2); y <= cy + r + 2; y++) for (let x = fl(cx - r - 2); x <= cx + r + 2; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = hyp(dx, dy); if (d > r + 0.5 || hyp(x + 0.5 - mx, y + 0.5 - my) <= r + 0.45) continue;
    const e = hyp(dx + r * 0.22, dy + r * 0.22) / r, spot = hyp(dx - r * 0.12, dy - r * 0.42) < 0.75 && cover < 0.6; g.put(x, y, spot ? "h1" : d > r - 0.4 ? (dx + dy < 0 ? "h2" : "h1") : e < 0.46 ? "h4" : e < 0.8 ? "h3" : "#f8cd6c");
  }
}
function borderTotality() {
  const g = grid(CW, CH), N = 7, X0 = 40, X1 = CW - 9;
  // 테 — 세 겹(짙은 보라 · 밝은 보라 · 어두운 홈) + 안쪽 금빛 궤적(다섯 칸마다 굵은 눈금)
  frameLine(g, 2, 4, (x, y) => (y <= 6 || x <= 6 ? "e3" : "e2")); frameLine(g, 3, 3, () => "#1a1426");
  frameLine(g, 5, 2, (x, y) => ((x + y) % 3 === 0 ? ((x + y) % 15 === 0 ? "h3" : y <= 7 ? "h2" : "h1") : null));
  for (let i = 0; i < N; i++) { const t = i / (N - 1), x = Math.round(X0 + (X1 - X0) * t), y = Math.round(6 + 2.2 * Math.sin(t * Math.PI)); for (let b = y - 5; b <= y + 5; b++) for (let a = x - 5; a <= x + 5; a++) if (i !== 3 && hyp(a - x, b - y) < 5) g.del(a, b); phase2(g, x + 0.5, y + 0.5, i === 3 ? 4.6 : 4, [0.22, 0.5, 0.78, 1, 0.78, 0.5, 0.22][i], i < 3 ? 1 : -1); }
  return g;
}
// ───── 떠도는 행성 — 항해 지도의 새 행성과 같은 결: 밝은 낮 가장자리 · 말려 드는 가스 띠 · 폭풍 눈 · 밤쪽 윤곽
const LN = (() => { const v = [-0.8, -0.52, -0.1], n = hyp(...v); return v.map((a) => a / n); })();
const NIGHT = [["#46337a", "#33265c", "#241b42"], ["#2b2150", "#1e173a", "#141026"], ["#6a50aa", "#47358a", "#2d2152"], ["#231b44", "#171230", "#0e0b1c"], ["#4d3a86", "#33265c", "#1a1436"], ["#1c1638", "#120e26", "#0b0918"], ["#5a4396", "#3d2e70", "#291f4c"], ["#2a204c", "#1a1436", "#110d22"]];
const DAY = ["#0d3a52", "#05687a", "#0298ac", "#00bccf", "#00f0ff", "#86f8ff", "#c8feff", "#ffffff"];
function planet2(g, cx, cy, R, { n = 8, storm = R > 9 } = {}) {
  const C = Math.cos(rad(-18)), S = Math.sin(rad(-18));
  for (let y = fl(cy - R - 2); y <= cy + R + 2; y++) for (let x = fl(cx - R - 2); x <= cx + R + 2; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = hyp(dx, dy); if (d > R) { const a = (dx * LN[0] + dy * LN[1]) / d; if (d <= R + 1 && a > 0.3) g.put(x, y, a > 0.75 ? "z3" : "z2"); else if (d <= R + 2 && a > 0.7 && ck(x, y) && R > 9) g.put(x, y, "z1"); continue; }
    const nx = dx / R, ny = dy / R, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), l = nx * LN[0] + ny * LN[1] + nz * LN[2], u = nx * C + ny * S, v = -nx * S + ny * C, w = noise(u * 2.6 + 5, v * 5 + 5) - 0.5, st = noise(u * 2.2 + 11, (v + w * 0.2) * R * 0.55 + 30);
    const day = l + (st - 0.5) * 0.16; if (day > 0.34) { g.put(x, y, pick(DAY, clamp((day - 0.32) / 0.56), x, y, 0.7)); continue; }
    if (storm) { const e = hyp((u - 0.3) / 0.36, (v - 0.22) / 0.17); if (e < 1) { g.put(x, y, e > 0.74 ? "#1a1436" : e > 0.45 ? "#6a50aa" : e > 0.2 ? "#33265c" : "#a58af0"); continue; } }
    const q = clamp(((v + w * 0.22 + 1) / 2) * n, 0, n - 0.01), B = NIGHT[fl(q) % 8]; let i = st > 0.6 ? 0 : st > 0.38 ? 1 : 2; if (nz < 0.42) i = Math.max(0, i - 1); g.put(x, y, nz < 0.3 && d > R - 1 ? "#4d3a86" : B[i]);
  }
}
function moon2(g, cx, cy, r) { // 충돌구 난 작은 달
  for (let y = fl(cy - r - 1); y <= cy + r + 1; y++) for (let x = fl(cx - r - 1); x <= cx + r + 1; x++) { const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = hyp(dx, dy); if (d > r) continue; const l = (dx * LN[0] + dy * LN[1]) / r; let c = l > 0.72 ? "z4" : l > 0.45 ? "z3" : l > 0.2 ? "z1" : l > -0.25 ? "#3a2c66" : "#241b42"; if (r > 2.4 && hyp(dx - r * 0.25, dy - r * 0.2) < r * 0.3) c = "#171230"; g.put(x, y, c); }
}
function borderRogue(W = CW, H = CH, { py = null, rc = 5, r: rIn = null, out = false } = {}) { // out — 카드 밖으로(2026-12-27)
  const g = grid(W, H), rnd = seeded(29), R = rIn ?? Math.round(W * 0.14), cx = out ? W + 3 - R : W - 2, cy = py ?? Math.round(H * (out ? 0.3 : 0.34)), inP = (x, y) => hyp(x + 0.5 - cx, y + 0.5 - cy) <= R + 2.5;
  const edge = (x, y) => { const ex = Math.min(x, W - 1 - x), ey = Math.min(y, H - 1 - y); return ex < rc && ey < rc ? rc - hyp(rc - ex - 0.5, rc - ey - 0.5) : Math.min(ex, ey); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const e = edge(x, y); if (e < -0.3 || e >= 3 || (!out && inP(x, y))) continue; g.put(x, y, e < 0.9 ? RP.v1 : e < 1.9 ? RP.v2 : out ? RP.s1 : null); }
  let s = 0; const walk = []; for (let x = rc; x < W - rc; x++) walk.push([x, 1]); for (let y = rc; y < H - rc; y++) walk.push([W - 2, y]); for (let x = W - rc - 1; x >= rc; x--) walk.push([x, H - 2]); for (let y = H - rc - 1; y >= rc; y--) walk.push([1, y]);
  for (const [x, y] of walk) { if (!inP(x, y) && !(x > W - 16 && y > cy - R - 16 && y < cy - R + 2)) { if (s % 6 === 0) g.put(x, y, s % 24 === 0 ? RP.z3 : RP.z1); } s++; }
  // 뒤따르는 얼음 부스러기 — 중력에 끌려 줄지어 온다
  for (let i = 0; i < 26; i++) { const t = rnd(), a = 100 + 74 * t, q = R + 5 + 4 * rnd() + 3 * t, x = cx + Math.cos(rad(a)) * q, y = cy + Math.sin(rad(a)) * q, b = rnd(); if (y > cy + R + 12) continue; g.put(x, y, b < 0.2 ? "z4" : b < 0.55 ? "z1" : "#4d3a86"); if (b < 0.2) g.put(x + 1, y + 1, "#241b42"); }
  planet2(g, cx, cy, R); moon2(g, cx - R - 8, cy + R - 3, 3.6);
  for (let k = 0; k <= 44; k++) { const t = k / 44, p = [[W - 2, cy - R - 16], [W - 14, cy - R - 6], [cx - R + 1, cy - R + 1]], q = (i) => (1 - t) ** 2 * p[0][i] + 2 * (1 - t) * t * p[1][i] + t * t * p[2][i]; if (k % (t < 0.4 ? 3 : 2)) continue; g.put(q(0), q(1), t > 0.7 ? RP.z3 : t > 0.35 ? RP.z2 : RP.z1); }
  for (let i = 0; i < 9; i++) { const x = W - 4 - fl(rnd() * 12), y = 4 + fl(rnd() * (H - 8)); if (!inP(x, y) && Math.abs(y - cy) > R + 4) g.put(x, y, rnd() < 0.4 ? RP.z4 : RP.z2); }
  const sx = W - 9, sy = Math.max(6, cy - R - 22); [[0, 0, RP.w], [1, 0, RP.z3], [-1, 0, RP.z3], [0, 1, RP.z3], [0, -1, RP.z3]].forEach(([a, b, c]) => g.put(sx + a, sy + b, c));
  return g;
}
// ───── 레벨바 「일식 궤도」 — 앞머리 코로나가 뒤로 쓸리고, 채운 쪽은 불꽃 결
function barOrbit(pct = 0.49, flow = 0, at) {
  const BW = Math.round(at.w / 3) + 2, W = BW + 6, H = 19, ox = 2, oy = 6, CY = oy + 3, X0 = ox + 9, X1 = ox + BW - 10, g = grid(W, H), head = Math.round(X0 + (X1 - X0) * pct);
  for (let x = ox + 4; x <= ox + BW - 5; x++) for (let y = oy; y <= oy + 6; y++) g.put(x, y, y === oy ? "e3" : y === oy + 6 ? "e2" : "#0c0a12");
  for (let x = X0; x < head - 4; x++) { const f = (x - X0) / Math.max(1, head - X0); for (let d = -2; d <= 2; d++) { const n = noise(x * 0.16 + d * 3.1, d * 5 + 3), v = 0.24 + f * 0.52 - Math.abs(d) * 0.17 + (n - 0.5) * 0.5; if (v > 0.03) g.put(x, CY + d, pick(COR, clamp(v), x, CY + d, 0)); } }
  for (let x = head + 8; x < X1; x++) { if ((x - head) % 3 === 0) g.put(x, CY, "#4a3a6a"); if ((x - head) % 12 === 0) { g.put(x, CY - 1, "#6b5790"); g.put(x, CY + 1, "#6b5790"); } }
  phase2(g, ox + 4.5, CY + 0.5, 4, 0.55, 1);
  const ex = ox + BW - 5; for (const [x, y] of circlePts(ex, CY, 4)) g.put(x, y, x > ex && y < CY ? "h1" : "#5a3a2a"); for (let y = CY - 3; y <= CY + 3; y++) for (let x = ex - 3; x <= ex + 3; x++) if (hyp(x - ex, y - CY) < 3.6) g.put(x, y, "#0c0a12");
  [[3, -3, "h2"], [4, -3, "h1"], [3, -4, "h1"], [2, -3, "h1"], [3, -2, "h1"]].forEach(([a, b, c]) => g.put(ex + a, CY + b, c));
  corona2(g, head + 0.5, CY + 0.5, 5.2, { base: 0.3, wide: 0.3, rays: [[180, 1.5, 13], [158, 0.9, 10], [202, 0.9, 10], [-90, 0.45, 10], [90, 0.45, 10], [-35, 0.4, 10], [35, 0.4, 10]] });
  if (flow != null) for (let x = X0; x < head - 5; x++) if ((x - X0 + 7 - flow) % 7 < 2) g.put(x, CY, "h4"); // 멈춘 그림(봇) — 사이트는 CSS 로 흘린다
  return { ...barOut(g, at.x - ox * 3 - 3, at.cy - CY * 3), cy: CY };
}

// ───── 레벨바 「행성 띠」 — 구름 띠가 말려 흐르는 겉면 + 작은 폭풍 하나, 앞 끝은 초승
function barBand(pct = 0.49, at) {
  const BW = Math.round(at.w / 3), W = BW + 14, H = 17, ox = 2, CY = 8, g = grid(W, H), X0 = ox, X1 = ox + BW - 1, head = Math.round(X0 + 5 + (X1 - X0 - 12) * pct), C = ["#1e173a", "#33265c", "#4d3787", "#6a50aa", "#8f78d8", "#b9a4f0"];
  for (let x = X0 + 1; x <= X1; x++) { g.put(x, CY - 3, x <= head ? "#8f78d8" : "#241b42"); g.put(x, CY + 3, x <= head ? "#4d3787" : "#141026"); for (let d = -2; d <= 2; d++) if (x > head) g.put(x, CY + d, "#0a0813"); }
  for (let x = head + 6; x < X1; x += 7) g.put(x, CY - 1 + (x % 3), x % 2 ? "z2" : "#3a2c66");
  for (let y = CY - 2; y <= CY + 2; y++) g.put(X1 + 1, y, "#241b42");
  const sx = X0 + (head - X0) * 0.62;
  for (let x = X0; x <= head; x++) for (let d = -2; d <= 2; d++) { const f = (x - X0) / Math.max(1, head - X0), w = noise(x * 0.12 + 4, 3) * 2.4, n = noise(x * 0.17 + d * 0.5, (d + w) * 0.95 + 12), e = hyp((x + 0.5 - sx) / 4.2, (d - 0.2) / 2.1); let v = 0.24 + f * 0.36 + (n - 0.5) * 0.8 - (d === 2 ? 0.1 : 0); if (head - X0 > 26 && e < 1) v = e > 0.7 ? 0.2 : e > 0.3 ? 0.66 : 0.84; g.put(x, CY + d, C[clamp(fl(v * 6), 0, 5)]); }
  const cc = head - 2; for (let y = CY - 5; y <= CY + 5; y++) for (let x = head - 4; x <= head + 7; x++) { const d = hyp(x + 0.5 - cc, y - CY); if (d > 7 || x + 0.5 < cc) continue; const q = 7 - d + (noise(x * 0.8, y * 0.8) - 0.5) * 1.1; g.put(x, y, q < 1 ? "z4" : q < 2 ? "z3" : q < 3.1 ? "z2" : q < 4.2 ? "z1" : "#0d3a52"); }
  g.put(head + 3, CY - 1, "w"); g.put(head + 3, CY, "w"); g.put(head + 2, CY - 2, "w"); moon2(g, head + 12.5, CY - 4.5, 2.9);
  return barOut(g, at.x - ox * 3, at.cy - CY * 3);
}

const TAIL = ["#3b1e54", "#51297a", "#69378f", "#8857b4", "#a77bd0", "#c9a6e4", "#f0e2ff"];
const rockHead = (g, cx, cy, r, dir) => { const ux = Math.cos(dir), uy = Math.sin(dir); for (let y = fl(cy - r - 1); y <= cy + r + 1; y++) for (let x = fl(cx - r - 1); x <= cx + r + 1; x++) { const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = hyp(dx, dy) + (noise(dx * 0.6 + 9, dy * 0.6 + 9) - 0.5) * 0.8; if (d > r) continue; const f = (dx * ux + dy * uy) / r; g.put(x, y, d > r - 1.3 && f > 0.1 ? (f > 0.7 ? "h4" : f > 0.4 ? "h3" : "h2") : d > r - 2.3 && f > 0.35 ? "h1" : hyp(dx + r * 0.2, dy + r * 0.2) < r * 0.3 ? "#171028" : hyp(dx - r * 0.2, dy - r * 0.35) < r * 0.2 ? "#171028" : f < -0.45 ? "#69378f" : dx + dy < 0 ? "#4f3a78" : "#33245a"); } };
function barMeteor(pct = 0.49, at) {
  const BW = Math.round(at.w / 3), W = BW + 8, H = 17, ox = 3, CY = 8, X0 = ox, X1 = ox + BW - 1, g = grid(W, H), head = Math.round(X0 + 5 + (X1 - X0 - 10) * pct);
  for (let x = head + 6; x <= X1; x++) if ((x - head) % 5 === 0) g.put(x, CY, "#4a3a6a"); else if ((x - head) % 17 === 8) g.put(x, CY - 2, "#6b5790");
  for (let x = X0; x < head; x++) { const f = (x - X0) / Math.max(1, head - X0), hw = 0.8 + 3.4 * f ** 1.3; for (let d = -5; d <= 5; d++) { const n = noise(x * 0.13 + d * 0.4, d * 0.9 + 30), e = Math.abs(d + 0.9 * Math.sin(x * 0.23) * (1 - f)) / hw; if (e > 0.7 + n * 0.6) continue; g.put(x, CY + d, pick(TAIL, clamp(0.24 + f * 0.7 - e * 0.45 + (n - 0.5) * 0.6), x, CY + d, 0)); } }
  for (const [q, d] of [[0.2, -3], [0.42, 4], [0.6, -5], [0.78, 5]]) { const x = X0 + (head - X0) * q; g.put(x, CY + d, "#d9c2f0"); g.put(x - 1, CY + d, "#69378f"); g.put(x - 2, CY + d, "#3b1e54"); }
  rockHead(g, head + 1, CY + 0.5, 5.6, 0.25);
  return barOut(g, at.x - ox * 3, at.cy - CY * 3);
}

return { borderTotality, borderRogue, barOrbit, barBand, barMeteor };
})();
export const { borderTotality, borderRogue, barOrbit, barBand, barMeteor } = DETAIL;
export function barVein(pct = 0.49, at = null) {
  const BW = Math.round(at.w / 3), W = BW + 8, H = 25, ox = 2, CY = 15, g = grid(W, H);
  const X0 = ox, X1 = ox + BW - 1, head = Math.round(X0 + 4 + (X1 - X0 - 10) * pct);
  // 길이가 다른 면 — 면마다 한 색, 경계는 비스듬히
  const FACETS = [["e3", 8], ["e4", 13], ["e3", 6], ["e5", 4], ["e4", 10], ["e3", 11], ["e4", 7], ["e5", 3]];
  const facetAt = (u) => { let n = FACETS.reduce((a, f) => a + f[1], 0), v = ((u % n) + n) % n; for (const [c, l] of FACETS) { if (v < l) return c; v -= l; } return "e3"; };
  for (let x = X0; x <= X1; x++) {
    if (x < head) {
      for (let dy = -2; dy <= 2; dy++) g.put(x, CY + dy, dy === -2 ? "e5" : dy === 2 ? (x > X0 + (head - X0) * 0.5 ? "z3" : "z1") : facetAt(x - X0 + dy));
      g.put(x, CY - 3, "e0"); g.put(x, CY + 3, "e0");
    } else {
      g.put(x, CY - 1, "e1"); g.put(x, CY + 1, "e1"); g.put(x, CY, "#0e0b17");
      if ((x - head) % 13 === 6) { g.put(x, CY - 1, "e3"); g.put(x + 1, CY, "e3"); g.put(x + 2, CY + 1, "e3"); }
    }
  }
  // 채운 쪽 위로 돋은 작은 결정(앞머리에 가까울수록 크다)
  const n = Math.max(1, head - X0);
  for (const f of [0.3, 0.58, 0.82]) shard(g, X0 + n * f, CY - 4, 3 + 2.5 * f, 1.2 + 0.7 * f, -82 - f * 6);
  for (let x = X0; x < head; x++) for (let dy = -2; dy <= 2; dy++) g.put(x, CY + dy, dy === -2 ? "e5" : dy === 2 ? (x > X0 + n * 0.5 ? "z3" : "z1") : facetAt(x - X0 + dy)); // 돋은 결정 아랫부분은 띠에 묻힌다
  // 앞머리 — 막대 끝에서 위로 자란 굵은 결정 + 앞쪽 작은 결정
  shard(g, head + 4, CY - 2, 6, 2.4, -52);
  shard(g, head, CY - 3, 11, 3.6, -80);
  shard(g, head - 2, CY + 3, 4.5, 2, 110);
  [[head + 10, CY - 8, "z3"], [head + 13, CY - 3, "e5"], [head - 7, CY - 11, "z2"]].forEach(([x, y, c]) => g.put(x, y, c));
  return barOut(g, at.x - ox * 3, at.cy - CY * 3);
}
// ── 항해 전용 카드 테두리 「열두 항구」 시작 ── explorereward.mjs borderVoyage(_port_explore_items.mjs 가 옮김)
export const borderVoyage = (() => {
const rad = (d) => (d * Math.PI) / 180;
const disc = (g, cx, cy, r, c) => { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (hyp(x + 0.5 - cx, y + 0.5 - cy) <= r) g.put(x, y, c); };
const inPoly = (px, py, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c; } return c; };

function drawShip(g, cx, cy, ang, flame = 0, k = 1) {
  const R = (x, y) => [cx + x * k * Math.cos(ang) - y * k * Math.sin(ang), cy + x * k * Math.sin(ang) + y * k * Math.cos(ang)];
  const poly = (pts, c) => { const P = pts.map(([x, y]) => R(x, y)), xs = P.map((p) => p[0]), ys = P.map((p) => p[1]); for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) if (inPoly(x + 0.5, y + 0.5, P)) g.put(x, y, c); };
  if (flame > 0) { poly([[-7, -2], [-7 - flame, 0], [-7, 2]], "#00bccf"); poly([[-7, -1], [-7 - flame * 0.55, 0], [-7, 1]], "#c8feff"); }
  poly([[-4, -2], [-8, -7], [-3, -6], [2, -2]], "#6a50b8");
  poly([[-4, 2], [-8, 7], [-3, 6], [2, 2]], "#3f2f70");
  poly([[9, 0], [3, -3], [-7, -3], [-7, 0]], "#ffffff");
  poly([[9, 0], [3, 3], [-7, 3], [-7, 0]], "#b4b1cc");
  poly([[6, 0], [3, -1.6], [1, -1.6], [1, 1.6], [3, 1.6]], "#00f0ff");
}

const put3 = (g, x, y, r, stops) => { for (let b = Math.floor(y - r); b <= y + r; b++) for (let a = Math.floor(x - r); a <= x + r; a++) { const dx = a + 0.5 - x, dy = b + 0.5 - y, d = hyp(dx, dy); if (d > r) continue; const l = -dx / r * 0.7 - dy / r * 0.7; g.put(a, b, d > r - 0.9 && l < -0.1 ? stops[3] : l > 0.42 ? stops[0] : l > -0.12 ? stops[1] : stops[2]); } };

// 작은 행성 12 — 테두리에 박히는 크기. 지도의 열두 곳을 색과 윤곽만 남겨 줄인다
const MINI = {
  base(g, x, y, r) { put3(g, x, y, r, ["#e6e4f2", "#6b6888", "#2a2840", "#1c1a30"]); for (let i = -r - 2; i <= r + 2; i++) g.put(x + i, y + i * -0.28, "#a9a6c4"); },
  obs(g, x, y, r) { put3(g, x, y, r, ["#c9c7de", "#7d7a9a", "#3c3956", "#262440"]); disc(g, x - r * 0.3, y - r - 0.5, r * 0.55, "#e6e4f2"); g.put(x + 1, y + 1, "#3c3956"); },
  gem(g, x, y, r) { for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const m = Math.abs(a) + Math.abs(b); if (m <= r) g.put(x + a, y + b, m === r ? "h1" : a + b < 0 ? "h4" : "h2"); } g.put(x - 1, y - 1, "w"); },
  rogue(g, x, y, r) { for (let b = Math.floor(y - r); b <= y + r; b++) for (let a = Math.floor(x - r); a <= x + r; a++) { const dx = a + 0.5 - x, dy = b + 0.5 - y, d = hyp(dx, dy); if (d > r) continue; const l = -dx / r * 0.8 - dy / r * 0.6; g.put(a, b, l > 0.55 ? "z4" : l > 0.3 ? "z3" : l > 0.05 ? "z1" : "#1a1436"); } },
  moons(g, x, y, r) { put3(g, x, y, r, ["#a58af0", "#6a50b8", "#3f2f70", "#231a42"]); g.put(x + r + 2, y - 1, "h4"); g.put(x + r + 2, y, "h3"); g.put(x - r - 2, y + 1, "h3"); },
  dawn(g, x, y, r) { for (let b = Math.floor(y - r); b <= y + r; b++) for (let a = Math.floor(x - r); a <= x + r; a++) { const dx = a + 0.5 - x, dy = b + 0.5 - y, d = hyp(dx, dy); if (d > r) continue; const l = dx / r * 0.6 - dy / r * 0.7; g.put(a, b, dy > r * 0.2 ? "#7a3a48" : l > 0.3 ? "h4" : l > -0.1 ? "h2" : "h1"); } },
  meteor(g, x, y, r) { put3(g, x, y, r, ["#b4a9d6", "#7d70a8", "#372e58", "#231c3e"]); for (let i = -r; i <= r; i++) g.put(x + i * 0.3 + (i % 2), y + i, "e5"); },
  eclipse(g, x, y, r) { disc(g, x, y, r + 1, "h3"); disc(g, x, y, r, "e0"); [[-1, -1]].forEach(([p, q]) => { g.put(x + p * (r + 1.5), y + q * (r + 1.5), "h4"); g.put(x + p * (r + 2.5), y + q * (r + 2.5), "h3"); }); },
  crystal(g, x, y, r) { for (let b = Math.floor(y - r); b <= y + r; b++) for (let a = Math.floor(x - r); a <= x + r; a++) { const dx = a + 0.5 - x, dy = b + 0.5 - y; if (hyp(dx, dy) > r) continue; const u = dx + dy, v = dx - dy; g.put(a, b, u < -r * 0.4 ? "w" : v > r * 0.5 ? "e4" : u > r * 0.6 ? "z2" : "e5"); } },
  lens(g, x, y, r) { for (let t = 0; t < 360; t += 8) g.put(x + Math.cos(rad(t)) * r, y + Math.sin(rad(t)) * r, t % 90 < 54 ? "z3" : "z1"); disc(g, x, y, Math.max(1, r * 0.42), "h3"); g.put(x, y, "w"); },
  swirl(g, x, y, r) { for (let b = Math.floor(y - r); b <= y + r; b++) for (let a = Math.floor(x - r); a <= x + r; a++) { const dx = a + 0.5 - x, dy = b + 0.5 - y, d = hyp(dx, dy); if (d > r) continue; const q = Math.cos(2 * Math.atan2(dy, dx) + 3.4 * Math.log(d / r + 0.2)); g.put(a, b, d < r * 0.28 ? "e0" : q > 0.25 ? "e5" : q > -0.3 ? "e3" : "e2"); } },
};
// 12/23 디테일판 — 항해 지도의 지금 행성 그림을 줄인 것(season3-events/mini.mjs 가 만든 mini.json). 순항 궤도는 위의 MINI 그대로
const MINI2 = {"base":{"pal":["#fefeff","#262347","#36335f","#1f1b3d","#676290","#1c359e","#dad5f3","#bbb6d9","#eabc6e","#171434"],"map":["..............","..............",".....0642.....","....007211....","...00642199247","..006421999931","..00421399907.","526421199967..","514421167139..","57688239999...","5...999999....",".....9999.....","..............",".............."]},"obs":{"pal":["#c7c2ea","#bdb8e0","#d5d1f7","#e6e3ff","#f2efff","#59557e","#9692c0","#aca7d4","#7c78a5","#323058"],"map":["..............","....10.9......","...15017......","...0344206....","...34432065...","...34330175...","...02207655...","...77177559...","...68675599...","...55555999...","....999999....","..............","..............",".............."]},"gem":{"pal":["#d0c1fe","#c9baf8","#abade6","#335587","#d7e6ff","#4b3a7d","#695f9b","#bdb4f2","#1a1042","#1d3d6d"],"map":["..............","..............","..............",".....0023.....","....402266....","...77702555...","...27423555...","...71935588...","...61136888...","....669988....",".....8988.....","..............","..............",".............."]},"rogue":{"pal":["#0098b4","#05f5ff","#50ffff","#140c3a","#070320","#0e072c","#1d144c","#05436b","#261c61","#302171"],"map":["..............","............9.","....20779...63","...20773336...","..210753663...","..1076544445..","..1764453669..","..0756998335..","..7898355368..","..783366896...","...66983533...",".....3536.....","..............",".............."]},"moons":{"pal":["#ffedff","#c696ff","#fffffc","#362274","#e5c1ff","#5938a1","#fac3ff","#f39760","#180d3f","#fef6c1"],"map":["..............","..............","..............","..............","....004118...8","....622015...8","...2241115....","8...166778.92.","....613388....",".93..3998.....","..............","..............","..............",".............."]},"dawn":{"pal":["#ffc52c","#fff982","#ffc95c","#bd4e2f","#fffffa","#ffffba","#f98931","#892f4a","#491a4a","#210e35"],"map":["..............","..............","....011444....","...30154444...","...302544444..","..7360154444..","..7360115545..","..7766666222..","..8877733673..","...888777777..","...99888888...",".....9999.....","..............",".............."]},"meteor":{"pal":["#e6d9ff","#b299e9","#5a3b93","#e1c2fb","#cdb8fb","#48337c","#ffeee9","#7c60bc","#1e1544","#2e1d59"],"map":["..............","..............","......3477..93",".......4172...","..500723175...","...0036669.2..","...4446661559.","..11116661598.","...777267498..","...552529.98..","....998825....",".....925......","..............",".............."]},"eclipse":{"pal":["#e98f12","#ffffdf","#0d0206","#000000","#fff3b1","#000000","#000000","#000000","#ffe65f","#fffff6"],"map":["..............","..............",".0............","..88041940....","...8123331....","...42333334...","...13333334...","...13333334...","...433333318..","....1333394...","....84444880..","............0.","..............",".............."]},"crystal":{"pal":["#fee7ff","#eeffff","#fffbff","#cb91fe","#ffffff","#3f257f","#e9beff","#025876","#7432b0","#bfffff"],"map":["..............","..............","..............","......42......","....444063....","....444038....","...44426355...","....2063855...","....368885....",".9.1888577....","......77......","..............","..............",".............."]},"lens":{"pal":["#526fc0","#9aacf1","#d0f4ff","#90ffff","#ffbe49","#fa9d33","#59ffff","#ef9927","#ffb036","#9ae2ff"],"map":["..............","..............","..............","..............",".....91.9.6...","....2....1.3..","...2..445.9...","..33.748..2...","..3.0....2....","..6..2..1.....","......2.......","..............","..............",".............."]},"swirl":{"pal":["#1e132f","#521e82","#44176e","#2f114f","#deacfe","#7e3cb7","#030209","#682a9f","#fce6ff","#5b2194"],"map":["..............","..............",".....03333....",".......3292...","....212..952..","..39888432473.","..28453082473.",".37415664482..",".37423888873..","..259..191....","...2923.......","....33330.....","..............",".............."]}};
const stamp2 = (g, k, x, y) => { const M = MINI2[k], h = M.map.length / 2, on = (i, j) => !!M.map[j] && !!M.map[j][i] && M.map[j][i] !== "."; for (let j = -1; j <= M.map.length; j++) for (let i = -1; i <= M.map.length; i++) { if (on(i, j)) { g.put(x + i - h, y + j - h, M.pal[M.map[j][i]]); continue; } let near = false; for (let p = -1; p <= 1; p++) for (let t = -1; t <= 1; t++) near = near || on(i + p, j + t); if (near) g.put(x + i - h, y + j - h, "#0a0816"); } };
// 마지막 곳 — 모서리에 크게
function miniHorizon(g, x, y, r) {
  const T = rad(-16), C = Math.cos(T), S = Math.sin(T), A = r * 1.9, B = r * 0.4;
  const disk = (front) => { for (let b = Math.floor(y - r * 1.4); b <= y + r * 1.4; b++) for (let a = Math.floor(x - A - 1); a <= x + A + 1; a++) { const dx = a + 0.5 - x, dy = b + 0.5 - y, u = dx * C + dy * S, v = -dx * S + dy * C, e = hyp(u / A, v / B); if (e > 1 || e < 0.42 || front !== v >= 0) continue; if (!front && hyp(dx, dy) < r) continue; g.put(a, b, e < 0.62 ? "e5" : e < 0.84 ? "e4" : "e3"); } };
  disk(false); disc(g, x, y, r + 1, "e5"); for (let a = 170; a < 300; a += 4) g.put(x + Math.cos(rad(a)) * (r + 0.6), y + Math.sin(rad(a)) * (r + 0.6), "w"); disc(g, x, y, r, "#000000"); disk(true);
}
const shipLined = (g, x, y, a, fl, k) => { const t = grid(g.w, g.h); drawShip(t, x, y, a, fl, k); for (const [c] of t.m) { const [p, q] = c.split(",").map(Number); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!t.has(p + u, q + v)) g.put(p + u, q + v, "e0"); } for (const [c, v] of t.m) { const [p, q] = c.split(",").map(Number); g.put(p, q, v); } };
// 카드 테두리 「열두 항구」 — 지나온 항로가 카드를 거의 한 바퀴 돌고, 그 위에 들른 곳 열하나, 위 오른쪽 끝에 지평선과 도착한 배
return function borderVoyage(W = CW, H = CH, { rc = 6, small = false } = {}) {
  const g = grid(W, H), D = 2, R0 = Math.max(rc - D, 1);
  // 둘레를 칸 줄로 — 오른쪽 아래쪽 → 아래 → 왼쪽 → 위 → 위 오른쪽
  const P = []; const push = (x, y) => { const l = P[P.length - 1]; if (!l || l[0] !== x || l[1] !== y) P.push([x, y]); };
  const x0 = D, y0 = D, x1 = W - 1 - D, y1 = H - 1 - D, arc = (cx, cy, a0, a1) => { const n = Math.ceil(R0 * 3); for (let i = 0; i <= n; i++) { const t = rad(a0 + ((a1 - a0) * i) / n); push(Math.round(cx + Math.cos(t) * R0), Math.round(cy + Math.sin(t) * R0)); } };
  const startY = Math.round(H * 0.55);
  for (let y = startY; y <= y1 - R0; y++) push(x1, y);
  arc(x1 - R0, y1 - R0, 0, 90);
  for (let x = x1 - R0; x >= x0 + R0; x--) push(x, y1);
  arc(x0 + R0, y1 - R0, 90, 180);
  for (let y = y1 - R0; y >= y0 + R0; y--) push(x0, y);
  arc(x0 + R0, y0 + R0, 180, 270);
  for (let x = x0 + R0; x <= x1 - R0; x++) push(x, y0);
  const N = P.length;
  // 바탕 띠 — 짙은 남색 세 칸, 안쪽 금 한 칸(둥근 모서리 따라)
  const edge = (x, y) => { const ex = Math.min(x, W - 1 - x), ey = Math.min(y, H - 1 - y); if (ex < rc && ey < rc) return rc - hyp(rc - ex - 0.5, rc - ey - 0.5); return Math.min(ex, ey); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const e = edge(x, y); if (e < -0.3 || e >= 4) continue; g.put(x, y, e < 0.7 ? "#0a0816" : e < 3 ? "#16112e" : "#2f2356"); }
  // 지나온 길 — 시안 긴 칸 점선, 끝으로 갈수록 밝게
  P.forEach(([x, y], i) => { const f = i / N; if (i % 17 === 16) return; g.put(x, y, f > 0.82 ? "z4" : f > 0.5 ? "z3" : f > 0.2 ? "z2" : "z1"); });
  // 들른 곳 열하나 — 항로 위 거의 고른 간격
  const ORDER = ["base", "obs", "gem", "rogue", "moons", "dawn", "meteor", "eclipse", "crystal", "lens", "swirl"], SZ = { base: 3.4, obs: 3.2, gem: 3.4, rogue: 3.8, moons: 3.2, dawn: 3.8, meteor: 3.2, eclipse: 3, crystal: 3.4, lens: 3.4, swirl: 3.6 };
  // 글자 없는 자리 — 왼쪽은 사진 아래(0.235) · 막대 글 아래 아이콘 줄(0.62 · 0.72), 큰 숫자(0.29~0.39) · 등급(0.41~0.47) · 현재 XP(0.78~0.95)는 피한다
  const SPOT = { base: ["r", 0.66], obs: ["r", 0.86], gem: ["b", 0.84], rogue: ["b", 0.5], moons: ["b", 0.16], dawn: ["l", 0.72], meteor: ["l", 0.62], eclipse: ["l", 0.225], crystal: ["t", 0.36], lens: ["t", 0.47], swirl: ["t", 0.58] };
  const IN = 5;
  ORDER.forEach((k) => { const [side, q] = SPOT[k], r = SZ[k], x = side === "l" ? IN : side === "r" ? W - IN : Math.round(W * q), y = side === "t" ? IN : side === "b" ? H - IN : Math.round(H * q); void r; stamp2(g, k, x, y); });
  // 끝 — 위 오른쪽 모서리 지평선 + 막 도착한 배
  const hx = small ? W - 10 : W - 15, hy = small ? 10 : 14;
  miniHorizon(g, hx, hy, small ? 4 : 6);
  shipLined(g, Math.round(W * 0.7), 5, 0, 3, 0.62);
  return g;
}

})();
// ── 항해 전용 카드 테두리 끝 ──
