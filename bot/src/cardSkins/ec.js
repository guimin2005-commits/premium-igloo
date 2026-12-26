// 📌 시즌 3 일식 카드 테두리 넷(2026-11-07 실제 카드 시안 합격) — 다이아몬드 링(패스 · 신화 · 움직임) · 다중 노출(개기일식 세트) · 떠도는 행성 · 각성 결정. 그림은 ec_art.js(시안 코드를 옮긴 것).
//    deco(w, h, S, site, ctx) → { defs, under, over } — 다른 cardSkins 와 같은 꼴. 카드를 칠하지 않는다(테 · 장식만 — 카드 배경을 끼어도 그대로)
//    칸: 사이트 3px(시안 그대로) · 봇 2.25 × S(bs_feather 와 같은 값). 폰은 글자 여백이 좁아(테두리를 끼면 26px — app/level/page.js) 테를 한 칸 바깥으로(setCard thin)
//    📌 live(다이아몬드 링만) — 사이트 움직임: 120장 × 110ms(약 13초) · 장마다 칸을 다시 그려 app/components/LiveSkin 의 캔버스에 찍는다. 봇 · 움직임 줄이기는 over(멈춘 그림)
//    ⚠️ lib/cardSkins/ec.js 와 bot/src/cardSkins/ec.js 는 같은 파일이다
import { setCard, borderDiamond, borderRogue, borderCrystal, borderVoyage, borderAt, barGem, barOrbit, barBand, barVein, barMeteor, CW, CH, S3 } from "./ec_art.js";
import { borderCloud, barWake } from "./dawn_art.js"; // 여명의 운해 세트(2026-12-25)
import { borderCloudOut } from "./cloud_out.js"; // 꽃구름 — 카드 밖으로 풀려 사라지는 판(2026-12-27)
import { borderCorona } from "./corona_art.js"; // 개기일식 세트 카드 테두리(2026-12-25 다시 그림)
import { BARS as MYTH_BARS } from "./myth/bars.js"; // 신화의 새해 레벨바 넷(2026-12-25)

const colorOf = (c) => S3[c] || c;
// 고래의 항적 — 시안 barWake(막대 칸 폭 · 진행)를 다른 막대와 같은 꼴 { g, x, y } 로(막대 왼쪽 = ox 칸 · 가운데 줄 = oy 칸)
const wakeOf = (p, at, bar = barWake) => { const b = bar(Math.round(at.w / 3), p, 0); return { g: b.g, x: at.x - b.ox * 3, y: at.cy - (b.oy + 0.5) * 3 }; };

// 칸 지도 → 색마다 path 하나(가로로 이어지는 칸은 사각형 하나 — ev_ghost · bs_feather 와 같은 꼴)
//    m 은 "x,y" → 색 Map 이거나, 칸을 바로 훑는 판(each — myth/core.js 빠른 판)
function rowsOf(m) {
  const byC = new Map();
  const add = (x, y, c) => {
    const hex = colorOf(c);
    let rows = byC.get(hex);
    if (!rows) byC.set(hex, (rows = new Map()));
    const xs = rows.get(y);
    if (xs) xs.push(x); else rows.set(y, [x]);
  };
  if (m.each) m.each(add);
  else for (const [key, c] of m) { const [x, y] = key.split(",").map(Number); add(x, y, c); }
  return byC;
}
const cellsOf = (g) => (g.each ? g : g.m);
function svgOf(m, P, ox, oy) {
  let s = "";
  for (const [hex, rows] of rowsOf(m)) {
    let p = "";
    for (const [y, xs] of rows) {
      xs.sort((a, b) => a - b);
      for (let i = 0; i < xs.length; ) { let j = i; while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++; p += `M${ox + xs[i] * P} ${oy + y * P}h${(j - i + 1) * P}v${P}h${-(j - i + 1) * P}z`; i = j + 1; }
    }
    s += `<path d="${p}" fill="${hex}"/>`;
  }
  return `<g shape-rendering="crispEdges">${s}</g>`;
}
// 칸 지도 → 캔버스가 찍을 묶음 [[색, [x, y, 칸 수, …]], …](LiveSkin)
function runsOf(m) {
  const out = [];
  for (const [hex, rows] of rowsOf(m)) {
    const list = [];
    for (const [y, xs] of rows) {
      xs.sort((a, b) => a - b);
      for (let i = 0; i < xs.length; ) { let j = i; while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++; list.push(xs[i], y, j - i + 1); i = j + 1; }
    }
    out.push([hex, list]);
  }
  return out;
}
// 칸 판 잡기 — 글자 시작(ctx.lineX0 · goalLeft — SkinFrame 이 잰다)이 27px 안쪽이면 폰(모르면 카드 폭으로)
function boardOf(w, h, S, site, ctx, cells = null) {
  // cells — 봇 카드 칸 크기 { small 글 많은 카드, big 레벨업 · 역할 지급 }(작을수록 장식이 작아진다 — 신화의 새해)
  const own = ctx.kind === "levelUp" || ctx.kind === "roleGrant" ? cells?.big : cells?.small;
  const P = site ? 3 : own || Math.max(3, Math.round(2.25 * S));
  const K = site && ctx.out ? 2 : 0; // 📌 밖으로(열두 항구 2026-12-27) — 판을 카드보다 사방 2칸 크게, 행성은 거기서 4칸 더 밖까지(SkinFrame 이 svg 넘침을 보이게 둔다)
  const cw = Math.floor(w / P) + K * 2, ch = Math.floor(h / P) + K * 2;
  const ox = Math.floor((w - cw * P) / 2), oy = Math.floor((h - ch * P) / 2);
  const tx = site ? [ctx.lineX0, ctx.goalLeft].find((v) => Number.isFinite(v)) : undefined;
  // small — 봇 가로 카드 중 위 오른쪽에 글이 있는 카드(/레벨 등): 큰 장식이 「LEVEL」 · 큰 숫자를 덮지 않게 모서리에 작게. 가운데 정렬 카드(레벨업 · 역할 지급)는 사이트처럼 크게
  const small = !site && ctx.kind !== "levelUp" && ctx.kind !== "roleGrant";
  const thin = site && (Number.isFinite(tx) ? tx < 27 : w < 365);
  setCard(cw, ch, K ? { thin, small, edge: 4 } : { thin, small });
  return { P, ox, oy, small, thin, cw, ch, out: K > 0, done: () => { if (K) setCard(cw, ch, { thin, small }); } }; // done — 넘침 허용은 이 그림에서만
}
export const skin = (key, label, draw, extra = {}) => ({
  meta: { key, label, grid: "line", tint: "#ffffff", gridOp: 0.05 },
  deco(w, h, S = 1, site = true, ctx = {}) {
    const { P, ox, oy, small, thin, cw, ch, out, done } = boardOf(w, h, S, site, ctx, extra.cells);
    const g = draw(P, small, site, thin, cw, ch, out);
    done();
    return { defs: "", under: "", over: svgOf(cellsOf(g), P, ox, oy) };
  },
  ...extra,
});

// 📌 잔잔한 반복 움직임(2026-12-25 상점 두 세트 카드 테두리) — draw(t 0~1, thin). 한 장 계산이 4~5ms 라 판 크기마다 한 번만 그려 두고 돌려 쓴다
export const loop = (n, ms, draw) => {
  const kept = new Map();
  return {
    n, ms,
    frame(w, h, ctx, f) {
      const { P, ox, oy, thin, out, done } = boardOf(w, h, 1, true, ctx), key = `${CW}x${CH}/${thin}${out ? "/out" : ""}`;
      if (!kept.has(key)) { if (kept.size >= 6) kept.delete(kept.keys().next().value); kept.set(key, []); }
      const L = kept.get(key);
      L[f] ||= runsOf(cellsOf(draw(f / n, thin, CW, CH, out)));
      done();
      return { P, ox, oy, runs: L[f] };
    },
  };
};

export const ec_ring = skin("ec_ring", "다이아몬드 링", () => borderDiamond(), {
  live: {
    n: 120,
    ms: 110,
    frame(w, h, ctx, f) {
      const { P, ox, oy, done } = boardOf(w, h, 1, true, ctx);
      const o = borderAt(f);
      // 흐르는 빛 위치는 시안 카드 길이(305칸) 기준 — 이 카드 둘레에 맞춰 늘린다(아래 왼쪽에서 만나도록)
      if (o.pulse != null) o.pulse = (o.pulse * (CW + CH)) / 305;
      const m = borderDiamond(o).m;
      done();
      return { P, ox, oy, runs: runsOf(m) };
    },
  },
});
// 📌 2026-12-25 다시 그림 — 카드가 달, 뒤에서 새는 초승 햇빛(예전 그림은 ec_art.js borderTotality)
export const ec_multi = skin("ec_multi", "다중 노출", (P, small, site, thin, cw, ch, out) => borderCorona({ W: CW, H: CH, thin, scale: site ? 1 : small ? 0.6 : 0.8, out }), {
  live: loop(56, 110, (t, thin, cw, ch, out) => borderCorona({ W: CW, H: CH, thin, t, out })),
});
export const ec_rogue = skin("ec_rogue", "떠도는 행성", (P, small, site, thin, cw, ch, out) => borderRogue(CW, CH, out ? { rc: 10, r: thin ? 14 : 16, out } : small ? { rc: Math.round(24 / P), r: 14, py: 62 } : { rc: Math.round(24 / P) }));
export const ec_crystal = skin("ec_crystal", "각성 결정", () => borderCrystal());
// 📌 2026-11-07 항해 도착 기록 12곳 전용 — 상점 · 패스에 없다
export const ec_voyage = skin("ec_voyage", "열두 항구", (P, small, site, thin, cw, ch, out) => borderVoyage(CW, CH, { rc: out ? 10 : Math.round(24 / P), small }));
// 📌 2026-12-25 시즌 상점 「여명의 운해 세트」 — 구름이 네 모서리에 걸린 테. 봇 가로 카드는 구름을 줄인다(small — 글이 많은 카드는 더 작게)
export const ec_cloud = skin("ec_cloud", "꽃구름", (P, small, site, thin, cw, ch, out) => out ? borderCloudOut({ W: cw, H: ch, thin }) : borderCloud({ W: CW, H: CH, thin, scale: site ? 0 : small ? 0.5 : 0.8 }), {
  live: loop(56, 130, (t, thin, cw, ch, out) => (out ? borderCloudOut : borderCloud)({ W: cw, H: ch, thin, t })),
});

// 📌 레벨바 넷 — kind: "ecGem" 보석 사슬(패스) · "ecOrbit" 일식 궤도(개기일식 세트) · "ecBand" 행성 띠(떠도는 행성) · "ecVein" 결정 맥(각성 결정) · "ecMeteor" 유성 꼬리(패스 무료) · "ecWake" 고래의 항적(여명의 운해 세트). 칸 3px 기준(s 배로 키움 — 봇 카드 2).
//    w: 막대 폭(px) · pct: 0~1 → { body(SVG 조각 — 막대 왼쪽 위가 0,0 · 장식이 막대 밖으로 나간다), left · top(그림 판 왼쪽 위) · width · height(그림 판 크기), flow(일식 궤도 흐르는 흰 토막 자리 — 사이트 CSS) }
//    막대 자리 높이는 h(사이트 10px)로 친다 — 가운데 줄이 h / 2. still — 흰 토막을 그림에 박는다(봇 카드 — 사이트는 CSS 로 흘린다)
// 📌 고래의 항적 움직임(2026-12-25) — 장마다 { runs, P, left, top, width, height }. 사이트 EcBar 가 캔버스에 찍는다(봇 · 움직임 줄이기는 ecBarArt 멈춘 그림)
//    📌 신화의 새해 막대 넷도 같은 꼴(그림 myth/bars.js — 막대 칸 폭 · 진행 · 때 → { g, ox, oy })
const MYTH_BAR = { ecGold: MYTH_BARS.gold, ecAurora: MYTH_BARS.aurora, ecIce: MYTH_BARS.ice, ecCrimson: MYTH_BARS.crimson };
export const LIVE_BARS = { ecWake: { n: 72, ms: 110 }, ecGold: { n: 40, ms: 90 }, ecAurora: { n: 40, ms: 90 }, ecIce: { n: 40, ms: 90 }, ecCrimson: { n: 40, ms: 90 } };
export function liveBarFrame(kind, pct, w, f, h = 10) {
  const b = (MYTH_BAR[kind] || barWake)(Math.round(w / 3), Math.max(0, Math.min(1, Number(pct) || 0)), f / LIVE_BARS[kind].n);
  return { runs: runsOf(cellsOf(b.g)), P: 3, left: -b.ox * 3, top: h / 2 - (b.oy + 0.5) * 3, width: b.g.w * 3, height: b.g.h * 3 };
}
export function ecBarArt(kind, pct, w, s = 1, h = 10, still = false) {
  const p = Math.max(0, Math.min(1, Number(pct) || 0)), at = { x: 0, w: w / s, cy: h / s / 2 };
  const b = kind === "ecOrbit" ? barOrbit(p, still ? 0 : null, at) : kind === "ecBand" ? barBand(p, at) : kind === "ecVein" ? barVein(p, at) : kind === "ecMeteor" ? barMeteor(p, at) : kind === "ecWake" ? wakeOf(p, at) : MYTH_BAR[kind] ? wakeOf(p, at, MYTH_BAR[kind]) : barGem(p, at);
  const P = 3 * s, x0 = b.x * s, y0 = b.y * s;
  const body = svgOf(cellsOf(b.g), P, x0, y0);
  let flow = null;
  if (kind === "ecOrbit" && !still) {
    // 시안 barOrbit 과 같은 값 — 왼쪽 판 ox 2 · 가운데 줄은 그림이 알려 준다(b.cy) · 흐름 구간 X0 ~ 앞머리 5칸 앞
    const BW = Math.round(w / s / 3) + 2, X0 = 11, X1 = 2 + BW - 10, head = Math.round(X0 + (X1 - X0) * p);
    if (head - 5 > X0) flow = { left: x0 + X0 * P, width: (head - 5 - X0) * P, top: y0 + (b.cy ?? 7) * P, height: P };
  }
  return { body, left: x0, top: y0, width: b.g.w * P, height: b.g.h * P, flow };
}
