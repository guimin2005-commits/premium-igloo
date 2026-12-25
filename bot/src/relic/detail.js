// 📌 사이트 lib/relic/detail.js 사본(_port_relic.mjs 가 복사) — 여기서 고치지 말 것
// 유물 디테일판 조각(12/23 운영자 「좋다」)
//   📌 .claude/mockups/season3 시안 코드를 옮겨 온 것(_port_relic.mjs) — 그림을 고치면 시안 쪽에서 고치고 다시 옮긴다. 손으로 고치지 말 것
import { grid } from "./grid.js";
import { G, textFadeCell as fadeRaw } from "./geo.js";
import { hzFrame, PCX, PCY } from "./horizon.js";
// 「사건의 지평선」 1번 조각 디테일판(12/23 운영자 "디테일 수정 필요해 · 카드 그림") — 자리 · 길이 · 구도는 그대로, 부품만 실제 구조로
//   제트: 겹친 막대 → 가는 축 + 빛나는 겉껍질 · 조여지는 충격 마디 · 감기는 필라멘트 · 끝의 활 모양 충격파
//   레벨바: 회색 칸막이 → 플랜지(볼트) · 코일 감긴 자석 · 들여다보이는 빔관 / 앞머리 = 충돌에서 휘어 나가는 입자 자국 + 검출기 호
//   원반: 고른 타원 줄 → 밀도 결 · 틈 · 다가오는 쪽이 더 밝음 / 위로 휜 빛 띠: 계단 네 겹 → 가스 결
//   성운: 반지름 경계 계단 없앰 · 네 단 섞기 + 먼지 골
const TAU = Math.PI * 2, f2 = (n) => Math.round(n * 100) / 100, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), sm = (u) => { u = cl(u); return u * u * (3 - 2 * u); };
// 카드 자리가 그대로면 다시 재지 않는다 — 칸마다 글자까지 거리 · 프로필까지 거리(장마다 만 번 가까이 부른다)
let gKey = null, gW = 0, gH = 0, gCX = 0, fadeA = null, polar = null; const plainC = new Map();
const geoSync = () => { if (gKey === G.TEXT && gW === G.CW && gH === G.CH && gCX === G.CX) return; gKey = G.TEXT; gW = G.CW; gH = G.CH; gCX = G.CX; fadeA = new Float32Array(gW * gH).fill(-1); polar = null; plainC.clear(); };
const textFadeCell = (x, y) => { geoSync(); const a = Math.round(x), b = Math.round(y); if (a < 0 || b < 0 || a >= gW || b >= gH) return fadeRaw(x, y); const i = b * gW + a; return fadeA[i] >= 0 ? fadeA[i] : (fadeA[i] = fadeRaw(a, b)); };
const rndOf = (seed) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], bay = (x, y) => (B4[(((y % 4) + 4) % 4) * 4 + (((x % 4) + 4) % 4)] + 0.5) / 16;
const RAMP = ["", "p0", "p1", "p2", "p3", "p4", "w"];
const ramp = (v, x, y, d = 0.7) => { const i = cl(v) * 6, n = Math.floor(i), fr = i - n; return RAMP[Math.min(6, n + (fr > 0.5 + (bay(x, y) - 0.5) * d ? 1 : 0))]; };
const mix = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
export const Q = 1.5; // 고운 칸
const strokes = (C, { w0 = 0.55, w1 = 0.6, o0 = 0.4, o1 = 0.6, tr = "", n = 8 } = {}) => {
  const b = new Map();
  return { seg: (I, d) => { const k = Math.min(n, Math.round(cl(I) * n)); if (k > 0) b.set(k, (b.get(k) || "") + d); },
    out: () => [...b.keys()].sort((p, q) => p - q).map((k) => { const I = k / n; return `<path d="${b.get(k)}" fill="none" stroke="${I > 0.8 ? "#fff" : I > 0.55 ? C.p4 : I > 0.3 ? C.p3 : C.p2}" stroke-width="${f2(w0 + I * w1)}" stroke-opacity="${f2(o0 + o1 * I)}"${tr}/>`; }).join("") };
};

// ── 제트 — 원반과 같은 결: 가는 필라멘트 다발이 축을 감고 돌며, 마디마다 조여졌다 끝에서 풀려 흩어진다 ──
const KN = [0, 0.13, 0.28, 0.46, 0.68];
export function dJets(C, { t = 0 } = {}) {
  const { W, H } = G, g = grid(Math.round(W / Q), Math.round(H / Q)), lines = [], LX = W * 0.55, LY = H * 0.5, AXP = 6.5;
  const jet = (x0, y0, dx, dy, L, seed) => {
    const nx = -dy, ny = dx, rnd = rndOf(seed), P = (s, v) => `${f2(x0 + dx * s + nx * v)} ${f2(y0 + dy * s + ny * v)}`;
    const env = (s) => { // 반폭(px) — 마디에서 조이고 사이에서 부풂, 끝은 풀림
      const f = s / L, base = 0.5 + 5 * sm(f / 0.42), i = KN.findIndex((k) => f < k);
      if (i < 0) return base * (0.4 + 0.6 * sm((f - 0.68) / 0.12)) + 2.2 * sm((f - 0.75) / 0.25);
      return base * (0.4 + 0.6 * Math.pow(Math.sin((Math.PI * (f - KN[i - 1])) / (KN[i] - KN[i - 1])), 0.8));
    };
    const pkAt = (s) => { let p = 0; for (let k = 0; k < 3; k++) { const c = ((k / 3 + t * 2) % 1) * L; p = Math.max(p, Math.exp(-(((s - c) / (s < c ? 16 : 5)) ** 2))); } return p; };
    // 속 빛(고운 칸) — 필라멘트 뒤에 깔리는 짙은 가스
    for (let s = 0; s < L * 0.94; s += Q) { const h = env(s), f = s / L, fd = (1 - sm((f - 0.55) / 0.4)) * sm(f / 0.08), pk = pkAt(s); for (let v = -6; v <= 10; v += Q) {
      const r = Math.abs(v) / (h + 1.2), I = (r < 1 ? 0.5 - 0.22 * r : 0.3 * Math.exp(-(r - 1) * 2.2)) * fd + pk * (r < 1 ? 0.16 : 0); if (I < 0.01) continue;
      const X = Math.floor((x0 + dx * s + nx * v) / Q), Y = Math.floor((y0 + dy * s + ny * v) / Q), i = cl(I) * 6, n = Math.floor(i), c = RAMP[Math.min(4, n + (i - n > bay(X, Y) ? 1 : 0))]; if (c) g.put(X, Y, c);
    } }
    // 필라멘트 열한 가닥 — 뒤로 도는 마디는 짙고 가늘게, 앞은 밝게
    const N = 11, ST = 3.5;
    const bk = strokes(C), ft = strokes(C);
    for (let i = 0; i < N; i++) {
      const lam = [58, 74, 92][i % 3], p0 = (i / N) * TAU + rnd() * 0.5, amp = 0.62 + 0.38 * rnd(), n = 1 + (i % 2), end = 0.84 + rnd() * 0.16;
      const V = (s) => Math.sin((TAU * s) / lam - TAU * n * t + p0) * env(s) * amp;
      for (let s = 3; s < L * end; s += ST) {
        const f = s / L, z = Math.cos((TAU * s) / lam - TAU * n * t + p0), I = cl((0.5 + 0.42 * z) * (1.1 - 0.5 * f) * sm(f / 0.05) * (1 - 0.8 * sm((f / end - 0.66) / 0.34)) + pkAt(s) * 0.3);
        if (I < 0.07) continue;
        (z > 0 ? ft : bk).seg(I, `M${P(s, V(s))}L${P(s + ST + 0.5, V(s + ST + 0.5))}`);
      }
    }
    lines.push(bk.out());
    // 축 — 뿌리는 바늘, 가운데 굵고 끝으로 가늘어지는 흰 심
    for (let s = 0; s < L * 0.86; s += 4) { const f = s / L, w = (0.9 + 1.9 * sm(f / 0.12)) * (1 - 0.8 * sm((f - 0.3) / 0.56)) + pkAt(s) * 1.6; lines.push(`<path d="M${P(s, 0)} L${P(s + 4.4, 0)}" fill="none" stroke="${f < 0.62 ? "#fff" : C.p4}" stroke-width="${f2(w)}" stroke-opacity="${f2(1 - 0.7 * sm((f - 0.6) / 0.26))}"/>`); }
    lines.push(ft.out());
    // 충격 마디 — 조여진 자리의 흰 마름모 + 가로 충격면
    KN.slice(1).forEach((k, i) => { const s = k * L, a = [3.2, 4.4, 5, 4.2][i], v = [2.2, 3, 3.4, 2.8][i]; lines.push(`<polygon points="${[[s - a, 0], [s, -v], [s + a, 0], [s, v]].map(([p, q]) => P(p, q).replace(" ", ",")).join(" ")}" fill="#fff"/><path d="M${P(s, -v - 2.6)} L${P(s, v + 2.6)}" fill="none" stroke="${C.p4}" stroke-width="0.8"/>`); });
    // 끝에서 튀어 나가는 불티
    for (let k = 0; k < 9; k++) { const u = (rnd() + t) % 1, s = L * 0.9 + u * 46, v = (rnd() - 0.4) * 12 * (0.4 + u), X = Math.floor((x0 + dx * s + nx * v) / Q), Y = Math.floor((y0 + dy * s + ny * v) / Q); if (u < 0.88) g.put(X, Y, u < 0.3 ? "p4" : u < 0.6 ? "p3" : "p2"); }
  };
  jet(19, AXP, 1, 0, LX, 11); jet(W - AXP, 19, 0, 1, LY, 23); jet(W - 19, H - AXP, -1, 0, LX, 37); jet(AXP, H - 19, 0, -1, LY, 51);
  return { g, lines: lines.join("") };
}

// ── 레벨바 — 가속기 ──
export function dBar(C, { t = 0, pct = 0.49 } = {}) {
  const X0 = Math.round(G.BX0 / Q), X1 = Math.round(G.BX1 / Q), YT = Math.round((G.BY - 12) / Q), BH = 18, g = grid(Math.round(G.W / Q), Math.round(G.H / Q)), lines = [], rnd = rndOf(7);
  const W = X1 - X0, N = Math.round(W / 34), hx = Math.round(X0 + 2 + (W - 5) * pct), cy = YT + 8.5;
  const stC = new Map(), steel = (k) => { const q = Math.round(k * 40); if (!stC.has(q)) stC.set(q, mix(mix("#0b0a12", "#b9b6cc", q / 40), C.p2, 0.22)); return stC.get(q); }, PIT = W / N;
  const fl = Array.from({ length: N + 1 }, (_, i) => Math.round(X0 + i * PIT) - (i === 0 ? 0 : i === N ? 4 : 2));
  for (let x = X0; x < X1; x++) {
    const on = x <= hx, near = Math.exp(-(((x - hx) / 16) ** 2)) * (on ? 1 : 0.55), fi = fl.findIndex((a) => x >= a && x < a + 4), m = (x - X0) % 4;
    if (fi >= 0) { // 플랜지 — 네 칸: 밝은 모 · 몸 · 몸 · 그늘, 볼트 둘
      const k = x - fl[fi];
      for (let y = -1; y <= BH; y++) { const sh = 1 - Math.abs(y - 5) / 17; let v = [0.62, 0.42, 0.3, 0.14][k] * sh + near * 0.12; if ((k === 1 || k === 2) && (y === 2 || y === 15)) v = k === 1 ? 0.75 : 0.05; g.put(x, YT + y, (y === -1 || y === BH) && (k === 0 || k === 3) ? "k0" : steel(cl(v))); }
      if (on) for (let y = 7; y <= 10; y++) g.put(x, YT + y, y === 8 || y === 9 ? "p4" : "p2");
      continue;
    }
    const f = (x - X0) / Math.max(1, hx - X0), wv = Math.sin(TAU * ((x - X0) / 19 - t * 4)) * 2.4; let pk = 0; if (on) for (let k = 0; k < 5; k++) { const p = (k / 5 + t * 2) % 1 * (hx - X0) + X0; pk = Math.max(pk, Math.exp(-(((x - p) / (x < p ? 6 : 2)) ** 2))); }
    const k0 = fl.filter((q) => q <= x).pop() ?? X0, inn = x - k0 - 4, len = Math.round(PIT) - 5, end = Math.min(inn, len - inn);
    for (let y = 0; y < BH; y++) {
      if (y < 5 || y > 12) { // 자석 몸통 — 코일 감긴 줄. 켜진 쪽은 코일이 빛을 머금음
        const top = y < 5, e = top ? y : 17 - y; // e 0 = 바깥
        let c; // 세로로 자르는 줄 없이 관을 따라 누운 권선 — 모듈 끝에서 둥글게 감겨 돌아 들어간다
        if (e === 0) c = end < 2 ? "k0" : top ? steel(on ? 0.4 : 0.26) : steel(0.07);
        else if (e === 4) c = on ? (top ? "p3" : "p2") : steel(0.04);
        else if (end < 1) c = "k0";
        else if (end === 1 || e === 1) c = end <= 1 && e === 1 ? "k0" : on ? "p2" : steel(top ? 0.2 : 0.12); // 바깥 권선
        else if (end === 2 || e === 2) c = "k1"; // 권선 사이 골
        else c = on ? "p1" : steel(top ? 0.12 : 0.08); // 안쪽 권선
        if (e >= 1 && e <= 3 && Math.abs(inn - len / 2) < 2.5) c = e === 2 && Math.abs(inn - len / 2) < 1.2 ? (on ? "w" : steel(0.5)) : steel(top ? 0.24 : 0.14); // 가운데 전원 단자
        g.put(x, YT + y, c);
      } else { // 빔관
        const d = Math.abs(y - 8.5);
        if (!on) { g.put(x, YT + y, d > 3 ? "k0" : d < 1 && (x - X0) % 6 < 2 ? "p1" : "k1"); continue; }
        const st = Math.min(Math.abs(y - 8.5 - wv), Math.abs(y - 8.5 + wv));
        const v = Math.max(Math.exp(-((d / 1.0) ** 2)) * (0.8 + 0.35 * f), 0.26 + 0.12 * f - d * 0.03, Math.exp(-((st / 0.6) ** 2)) * 0.68, pk * Math.exp(-((d / 2.4) ** 2)) * 1.05);
        g.put(x, YT + y, ramp(v, x, y, 0.5) || "p0");
      }
    }
  }
  // 충돌 — 앞머리 흰 점 + 휘어 나가는 자국 + 검출기 호(끝에 박힌 칸)
  const px = (hx + 0.5) * Q, py = (cy + 0.5) * Q, ph = Math.floor(t * 8) % 8, r2 = rndOf(101 + ph * 17);
  const arcP = (r, a0, a1) => `M${f2(px + Math.cos(a0) * r)} ${f2(py + Math.sin(a0) * r)} A${r} ${r} 0 0 1 ${f2(px + Math.cos(a1) * r)} ${f2(py + Math.sin(a1) * r)}`;
  [[11, 0.8, C.p2, 1.15], [15.5, 1.2, C.p3, 0.95], [20, 0.8, C.p2, 0.72]].forEach(([r, w, c, sp]) => lines.push(`<path d="${arcP(r, -sp, sp)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="0.9"/>`)); // 검출기 겹 — 앞쪽(나아가는 쪽)만
  for (let i = 0; i < 9; i++) { // 입자 자국 — 앞으로 모인 다발, 가장자리일수록 자기장에 더 휨
    const s0 = (i - 4) / 4, a = s0 * 0.85 + (r2() - 0.5) * 0.16, hot = i === 3 || i === 5, len = hot ? 21 : 12 + r2() * 8, k = s0 * 0.035; let x = px, y = py, th = a, d = `M${f2(x)} ${f2(y)}`;
    for (let q = 0; q < len; q += 1.5) { th += k; x += Math.cos(th) * 1.5; y += Math.sin(th) * 1.5; d += ` L${f2(x)} ${f2(y)}`; }
    lines.push(`<path d="${d}" fill="none" stroke="${hot ? "#fff" : i % 2 ? C.p3 : C.p4}" stroke-width="${hot ? 1.1 : 0.7}" stroke-opacity="0.9"/>`);
    if (len > 15) lines.push(`<rect x="${f2(Math.round(x / Q) * Q)}" y="${f2(Math.round(y / Q) * Q - Q / 2)}" width="${hot ? 3 : Q}" height="${hot ? 3 : Q}" fill="${hot ? "#fff" : C.p4}"/>`);
  }
  for (const [dx, dy, L] of [[0, -1, 9], [0, 1, 8], [-1, 0, 6]]) for (let k = 3; k <= L; k++) g.put(hx + dx * k, Math.round(cy) + dy * k, k < 5 ? "w" : k < 7 ? "p4" : "p3");
  for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const m = Math.hypot(a, b); if (m <= 3.2) g.put(hx + a, Math.round(cy) + b, m < 2 ? "w" : "p4"); }
  return { g, lines: lines.join("") };
}

// ── 프로필 — 강착원반 ──
export function dDisk(C, { t = 0 } = {}) {
  const { CX, CY, PR } = G, tr = ` transform="rotate(-36 ${f2(CX)} ${f2(CY)})"`, o = { w0: 0.6, w1: 0.95, o0: 0.35, o1: 0.65, tr, n: 10 }, back = strokes(C, o), front = strokes(C, o), N = 19, SEG = 30, rnd = rndOf(5);
  for (let i = 0; i < N; i++) {
    const f = i / (N - 1); if (i === 11) { rnd(); rnd(); continue; } // 틈
    const rx = PR + 6 + i * 1.75, ry = rx * 0.19, p1 = rnd() * TAU, p2 = rnd() * TAU, turns = f < 0.35 ? 3 : f < 0.7 ? 2 : 1;
    const P = (a) => `${f2(CX + Math.cos(a) * rx)} ${f2(CY + Math.sin(a) * ry)}`;
    for (let k = 0; k < SEG; k++) {
      const a0 = (k / SEG) * TAU, a1 = ((k + 1.04) / SEG) * TAU, am = (a0 + a1) / 2, u = am - t * TAU * turns;
      const den = 0.5 + 0.32 * Math.sin(u * 2 + p1) + 0.25 * Math.sin(u * 5 + p2), dop = 1 - 0.38 * Math.cos(am), I = cl((1.25 - f * 0.85) * (0.35 + 0.75 * den) * dop);
      if (I < 0.1) continue;
      (Math.sin(am) > 0 ? front : back).seg(I, `M${P(a0)}A${f2(rx)} ${f2(ry)} 0 0 1 ${P(a1)}`);
    }
  }
  return { back: back.out(), front: front.out() };
}
// 위로 휘어 넘는 빛 띠(가스 결) + 광자 고리 — 칸 크기는 지금과 같다
export function dLens({ t = 0 } = {}) {
  const px = hzFrame({ rot: t * 720, s: 1, disk: false, shadow: false, lens: false }), back = px.back, PRc = 28;
  for (let y = 0; y < 92; y++) for (let x = 0; x < 96; x++) {
    const dx = x + 0.5 - PCX, dy = y + 0.5 - PCY, d = Math.hypot(dx, dy); if (d <= PRc + 1) continue;
    const a = Math.atan2(dy, dx), up = Math.max(0, -Math.sin(a + 0.2)), th = 2.6 + 8.2 * Math.pow(up, 0.8), f = (d - PRc - 1) / th;
    if (f > 1.15) continue;
    const u = a - t * TAU, wisp = 0.5 + 0.28 * Math.sin(u * 4 + d * 1.5) + 0.22 * Math.sin(u * 9 - d * 2.3 + 1), lane = Math.exp(-(((f - 0.52) / 0.09) ** 2)) * (th > 6 ? 0.42 : 0);
    const c = ramp((1.12 - f * 0.95) * (0.68 + 0.42 * wisp) * (up > 0 ? 1 : 0.62) * (1 - 0.15 * Math.cos(a)) - lane, x, y, 0.9); if (c) back.put(x, y, c);
  }
  return px;
}

// ── 성운 바탕(3px 칸) ──
export function dNeb({ t = 0 } = {}) {
  const CW = G.CW, CH = G.CH, AX = G.CX / 3, AY = G.CY / 3, g = grid(CW, CH), K = 1.35, rnd = rndOf(21), D = ["k1", "k2", "k3", "p0", "p1", "p2", "p3"];
  geoSync(); if (!polar) { polar = new Float32Array(CW * CH * 2); for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { const dx = x + 0.5 - AX, dy = y + 0.5 - AY, r = Math.max(Math.hypot(dx, dy), 1); polar[(y * CW + x) * 2] = r; polar[(y * CW + x) * 2 + 1] = Math.atan2(dy, dx) + K * Math.log(r); } }
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const pi = (y * CW + x) * 2, r = polar[pi], phi = polar[pi + 1] - t * TAU;
    const arm = 0.5 + 0.5 * Math.cos(2 * phi), n1 = 0.5 + 0.25 * Math.sin(phi * 4 + r * 0.09) + 0.15 * Math.sin(phi * 6 - r * 0.21 + 1.1) + 0.1 * Math.sin(phi * 10 + r * 0.37 + 2.3);
    const dust = Math.exp(-(((Math.cos(phi - 0.42 + 0.12 * Math.sin(r * 0.16)) ** 2 - 0.86) / 0.06) ** 2)) * 0.55; // 팔 안쪽 모를 따라 난 먼지 골
    const neb = Math.pow(arm, 1.6) * (0.72 + 0.5 * n1) * Math.max(0.25, 1 - r / 210) * (1 - dust) * (0.3 + 0.7 * textFadeCell(x, y));
    const v = cl(1.6 - r / 75, 0, 1.6) * 0.9 + neb * 3.75, i = Math.floor(v); g.put(x, y, D[Math.min(5, i + (v - i > bay(x, y) ? 1 : 0))]);
  }
  for (let i = 0; i < 150; i++) { // 별 — 크기 셋(작은 점 · 밝은 점 · 십자)
    const u = (rnd() + t * (1 + (i % 3))) % 1, a0 = rnd() * TAU, b = rnd(), r = 195 - u * 179, th = a0 + K * Math.log(195 / r), x = Math.round(AX + Math.cos(th) * r), y = Math.round(AY + Math.sin(th) * r);
    if (x < 0 || y < 0 || x >= CW || y >= CH || textFadeCell(x, y) < 0.3) continue;
    g.put(x, y, b < 0.18 ? "w" : b < 0.45 ? "p3" : "p2"); if (b < 0.05 && textFadeCell(x, y) > 0.7) for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.put(x + p, y + q, "p2");
  }
  return g;
}

// ═════════ 2번 · 3번 조각 ═════════
const inName = (x, y) => x > G.NX - 7 && y > G.CY - 28; // 이름 자리

// 프로필 3 「소용돌이」 — 팔마다 가는 가스 결이 감겨 들고, 밝은 덩어리가 안쪽으로 미끄러진다. 팔 안쪽엔 먼지 골 · 바깥엔 갈라진 잔가지
export function dVortex(C, { t = 0 } = {}) {
  const { CX, CY, PR } = G, b = strokes(C, { w0: 0.5, w1: 0.95, o0: 0.3, o1: 0.7, n: 9 }), rnd = rndOf(29), R = 88, K = 2.28;
  for (let arm = 0; arm < 3; arm++) for (let j = 0; j < 17; j++) {
    const f = j / 16, a0 = (arm * TAU) / 3 + TAU * t + (j - 3) * 0.052, ph = rnd() * TAU, spur = j > 11 ? (j - 11) * 0.05 : 0, dim = j === 5 || j === 6 ? 0.35 : 1, rTop = R - rnd() * 16 - (j > 11 ? 8 : 0); let prev = null;
    for (let r = rTop; r >= PR + 1; r -= 2.2) {
      const th = a0 + K * Math.log(R / r) + spur * ((r - PR) / 40), x = CX + Math.cos(th) * r, y = CY + Math.sin(th) * r, bad = Math.cos(th) > 0.3 && Math.sin(th) > -0.9 && r > G.NX - CX - 3;
      if (prev && !bad) { const flow = 0.5 + 0.5 * Math.sin(r * 0.24 + TAU * t * 3 + ph * 0.5 + arm * 2), I = cl((1.12 - f * 0.85) * (0.5 + 0.55 * flow) * dim * sm((rTop - r + 3) / 24) * (0.75 + 0.5 * sm((62 - r) / 26))); if (I > 0.06) b.seg(I, `M${prev}L${f2(x)} ${f2(y)}`); }
      prev = bad ? null : `${f2(x)} ${f2(y)}`;
    }
  }
  const d = ["", "", ""]; // 가스 알갱이
  for (let i = 0; i < 110; i++) { const u = (rnd() + t * (1 + (i % 2))) % 1, r = R - 4 - u * (R - PR - 8), th = ((i % 3) * TAU) / 3 + TAU * t + K * Math.log(R / r) + (rnd() - 0.12) * 0.7, x = CX + Math.cos(th) * r, y = CY + Math.sin(th) * r, z = rnd() < 0.2 ? 1.8 : 1.2; if (Math.cos(th) > 0.3 && Math.sin(th) > -0.9 && r > G.NX - CX - 4) continue; d[i % 3] += `M${f2(Math.round(x / 1.2) * 1.2)} ${f2(Math.round(y / 1.2) * 1.2)}h${z}v${z}h${-z}z`; }
  const ring = strokes(C, { w0: 1.1, w1: 1.3, o0: 0.5, o1: 0.5, n: 6 }); // 입구 — 고른 고리 대신 밝기가 도는 광자 고리 두 겹
  for (let k = 0; k < 36; k++) { const a0 = (k / 36) * TAU, a1 = ((k + 1.05) / 36) * TAU, I = 0.72 + 0.3 * Math.sin(a0 * 3 - TAU * t * 3); ring.seg(I, `M${f2(CX + Math.cos(a0) * (PR + 1.3))} ${f2(CY + Math.sin(a0) * (PR + 1.3))}A${f2(PR + 1.3)} ${f2(PR + 1.3)} 0 0 1 ${f2(CX + Math.cos(a1) * (PR + 1.3))} ${f2(CY + Math.sin(a1) * (PR + 1.3))}`); }
  return { back: b.out() + d.map((p, k) => `<path d="${p}" fill="${["#fff", C.p4, C.p3][k]}"/>`).join(""), front: ring.out() + `<circle cx="${f2(CX)}" cy="${f2(CY)}" r="${f2(PR + 3.6)}" fill="none" stroke="${C.p3}" stroke-width="0.6" stroke-opacity="0.8"/>` };
}

// 카드 테두리 2 「렌즈 테」 — 줄 다섯 → 휘어지는 시공간 그물 띠: 밝기가 흐르는 겹선 + 촘촘한 가로 살(프로필 쪽으로 끌려 휨) + 늘어난 별빛 호
export function dLensFrame(C, { t = 0 } = {}) {
  const { CX, CY, PR, W, H } = G, INS = [4, 6.4, 8.6, 11.2, 14.4], out = [];
  const rr = (n) => { const R = Math.max(7, 15 - n * 0.5), x0 = n, y0 = n, x1 = W - n, y1 = H - n, pts = []; // 어느 겹이든 점 수가 같다 → 가로 살을 그대로 잇는다
    const seg = (ax, ay, bx, by, k) => { for (let i = 0; i < k; i++) pts.push([ax + ((bx - ax) * i) / k, ay + ((by - ay) * i) / k]); }, arc = (cx, cy, a0) => { for (let k = 0; k < 6; k++) { const a = a0 + (k / 6) * (Math.PI / 2); pts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]); } }, nx = Math.round(W / 5), ny = Math.round(H / 5);
    seg(x0 + R, y0, x1 - R, y0, nx); arc(x1 - R, y0 + R, -Math.PI / 2); seg(x1, y0 + R, x1, y1 - R, ny); arc(x1 - R, y1 - R, 0); seg(x1 - R, y1, x0 + R, y1, nx); arc(x0 + R, y1 - R, Math.PI / 2); seg(x0, y1 - R, x0, y0 + R, ny); arc(x0 + R, y0 + R, Math.PI); return pts; };
  const pull = ([x, y]) => { const dx = CX - x, dy = CY - y, r = Math.hypot(dx, dy) || 1, d = Math.min(r - (PR + 22), 26 * Math.exp(-(r - 40) / 55)); return d > 0 ? [x + (dx / r) * d, y + (dy / r) * d] : [x, y]; };
  const L = INS.map((n) => rr(n).map(pull)), N = L[0].length, s = (p) => `${f2(p[0])} ${f2(p[1])}`;
  const near = (p) => Math.exp(-Math.max(0, Math.hypot(p[0] - CX, p[1] - CY) - PR - 10) / 70);
  const flow = (i, k) => { const u = i / N; let m = 0; for (let q = 0; q < 3; q++) { let d = (((u - q / 3 - t) % 1) + 1) % 1; d = 1 - d; m = Math.max(m, Math.exp(-d * (d < 0.5 ? 22 : 22)) , Math.exp(-(1 - d) * 160)); } return m; };
  L.forEach((p, k) => { const b = strokes(C, { w0: [0.9, 0.6, 0.5, 0.45, 0.4][k], w1: [1.5, 0.7, 0.6, 0.5, 0.5][k], o0: 0.3, o1: 0.7, n: 9 }), base = [1, 0.62, 0.42, 0.28, 0.16][k]; for (let i = 0; i < N; i++) { const I = cl(base * (0.82 + 0.18 * Math.sin((i / N) * TAU * 9 + k)) + near(p[i]) * 0.3 + flow(i, k) * 0.55 * (1 - k * 0.14)); b.seg(I, `M${s(p[i])}L${s(p[(i + 1) % N])}`); } out.unshift(b.out()); });
  const ribs = strokes(C, { w0: 0.35, w1: 0.6, o0: 0.2, o1: 0.7, n: 7 });
  for (let i = 0; i < N; i += 2) for (let k = 0; k < 4; k++) { if (k === 3 && i % 4) continue; const I = cl([0.62, 0.42, 0.28, 0.2][k] * 0.8 + near(L[k][i]) * 0.35 + flow(i, k) * 0.6); ribs.seg(I, `M${s(L[k][i])}L${s(L[k + 1][i])}`); }
  out.unshift(ribs.out());
  // 늘어난 별빛 — 렌즈 둘레를 따라 휘어 보이는 뒤쪽 별(짧은 호, 가운데 굵게)
  const rnd = rndOf(31), arcs = strokes(C, { w0: 0.5, w1: 1.1, o0: 0.4, o1: 0.6, n: 6 });
  for (let i = 0; i < 9; i++) { const r = PR + 20 + rnd() * 26, a0 = rnd() * TAU + Math.sin(TAU * t + i) * 0.05, sp = 0.12 + rnd() * 0.22; for (const [q0, q1, I] of [[-1, -0.35, 0.4], [-0.4, 0.4, 0.95], [0.35, 1, 0.4]]) { const A = a0 + sp * q0, B = a0 + sp * q1, x = CX + Math.cos(a0) * r, y = CY + Math.sin(a0) * r; if (inName(x + 14, y) || x < 5 || y < 5) continue; arcs.seg(I * (0.7 + 0.3 * Math.sin(TAU * t * 2 + i * 2)), `M${f2(CX + Math.cos(A) * r)} ${f2(CY + Math.sin(A) * r)}A${f2(r)} ${f2(r)} 0 0 1 ${f2(CX + Math.cos(B) * r)} ${f2(CY + Math.sin(B) * r)}`); } }
  out.push(arcs.out());
  return out.join("");
}

// 카드 테두리 3 「지평선 잠식」 — 경계 모양 · 촉수 자리는 encroach 그대로. 안쪽에 겹겹의 지층선 · 갈라져 뻗는 실금 · 경계에서 부서져 나가는 부스러기를 더한다
export function dEncroach(C, enc, { t = 0 } = {}) { // enc = encroach(C, { t })
  const { W, H, CW, CH } = G, m = /d="M([^"]+?) Z"/.exec(enc.lines)[1], pts = m.split(" L").map((q) => q.split(" ").map(Number)), N = pts.length, rnd = rndOf(43), out = [];
  const edge = (i) => (i < CW ? [(i + 0.5) * 3, 0] : i < CW + CH ? [W, (i - CW + 0.5) * 3] : i < 2 * CW + CH ? [(2 * CW + CH - 1 - i + 0.5) * 3, H] : [0, (2 * CW + 2 * CH - 1 - i + 0.5) * 3]), nrm = (i) => (i < CW ? [0, 1] : i < CW + CH ? [-1, 0] : i < 2 * CW + CH ? [0, -1] : [1, 0]);
  const g = grid(Math.round(W / Q), Math.round(H / Q)), at = (i, k) => { const e = edge(i), p = pts[i]; return [e[0] + (p[0] - e[0]) * k, e[1] + (p[1] - e[1]) * k]; }, s = (p) => `${f2(p[0])} ${f2(p[1])}`;
  for (const [k, c, w, o] of [[0.28, C.p1, 0.8, 0.9], [0.52, C.p2, 0.7, 0.6], [0.76, C.p2, 0.8, 0.9]]) { let d = "", on = false; for (let i = 0; i < N; i++) { const gap = Math.sin(i * 0.23 + k * 20) + Math.sin(i * 0.071 + k * 7) > 0.75; if (gap) { on = false; continue; } const p = at(i, k + 0.05 * Math.sin(i * 0.9)); d += (on ? "L" : "M") + s(p); on = true; } out.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}" stroke-linejoin="round"/>`); }
  // 경계 — 굵기 · 밝기가 달리는 빛 결
  const halo = strokes(C, { w0: 2.6, w1: 1.6, o0: 0.12, o1: 0.3, n: 4 }), b = strokes(C, { w0: 0.7, w1: 1.1, o0: 0.6, o1: 0.4, n: 8 });
  for (let i = 0; i < N; i++) { const u = i / N, fl = Math.pow(0.5 + 0.5 * Math.sin(TAU * (u * 5 - t * 2)), 3), I = cl(0.6 + 0.4 * fl + 0.12 * Math.sin(i * 1.7)), d = `M${s(pts[i])}L${s(pts[(i + 1) % N])}`; b.seg(I, d); halo.seg(0.42, d); }
  out.push(halo.out(), b.out());
  // 실금 — 촉수 끝에서 안쪽으로 갈라짐(글자 앞에서 멈춤)
  const cr = strokes(C, { w0: 0.4, w1: 0.6, o0: 0.4, o1: 0.6, n: 5 });
  for (let i = 4; i < N; i++) { const q = at(i, 1), dep = Math.hypot(q[0] - edge(i)[0], q[1] - edge(i)[1]), a = Math.hypot(...[0, 1].map((k) => at((i + 3) % N, 1)[k] - edge((i + 3) % N)[k])), c = Math.hypot(...[0, 1].map((k) => at(i - 4, 1)[k] - edge(i - 4)[k])); if (dep < 13 || dep < a + 2 || dep < c + 2) continue; const n0 = nrm(i); let th = Math.atan2(n0[1], n0[0]);
    const grow = (p, a0, len, I) => { let [x, y] = p, w = a0; for (let k = 0; k < len; k++) { w = a0 + (rnd() - 0.5) * 1.5; const X = x + Math.cos(w) * 3.4, Y = y + Math.sin(w) * 3.4; if (textFadeCell(X / 3, Y / 3) < 0.12) return; cr.seg(I * (1 - k / (len + 1)), `M${f2(x)} ${f2(y)}L${f2(X)} ${f2(Y)}`); if (k === 1 && I > 0.6) grow([X, Y], a0 + (rnd() < 0.5 ? 0.9 : -0.9), 3, 0.5); x = X; y = Y; } };
    grow(q, th, 5, 0.95); i += 5; }
  out.push(cr.out());
  // 부스러기 — 경계에서 떨어져 안쪽으로 떠가며 옅어짐
  for (let k = 0; k < 130; k++) { const i = Math.floor(rnd() * N), u = (rnd() + t * (1 + (k % 2))) % 1, n = nrm(i), p = pts[i], x = p[0] + n[0] * (2 + u * 13), y = p[1] + n[1] * (2 + u * 13); if (textFadeCell(x / 3, y / 3) < 0.15) continue; const X = Math.floor(x / Q), Y = Math.floor(y / Q), c = u < 0.25 ? "p4" : u < 0.55 ? "p3" : u < 0.8 ? "p2" : "p1"; g.put(X, Y, c); if (u < 0.3 && k % 3 === 0) { g.put(X + 1, Y, "p3"); g.put(X, Y + 1, "p2"); } }
  // 저편 — 먹힌 자리 안의 먼 별
  for (let k = 0; k < 60; k++) { const i = Math.floor(rnd() * N), p = at(i, 0.15 + rnd() * 0.5); g.put(Math.floor(p[0] / Q), Math.floor(p[1] / Q), rnd() < 0.3 ? "p4" : "p2"); }
  return { g, lines: out.join("") };
}

// 바탕 2 · 3 공용 — 어두운 바탕에 프로필 둘레로만 번지는 빛(네 단 섞기) + 별(점 · 밝은 점 · 십자)
export function dPlain({ seed = 3, glow = 1 } = {}) {
  geoSync(); if (plainC.has(seed)) return plainC.get(seed);
  const CW = G.CW, CH = G.CH, AX = G.CX / 3, AY = G.CY / 3, g = grid(CW, CH), rnd = rndOf(seed), D = ["k1", "k2", "k3", "p0", "p1", "p2"];
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { const r = Math.hypot(x + 0.5 - AX, y + 0.5 - AY), v = cl(0.45 + 1.4 * Math.exp(-r / 60) * glow + 2.3 * glow * Math.exp(-(((r - 13) / 9) ** 2)), 0, 4.4), i = Math.floor(v); g.put(x, y, D[i + (v - i > bay(x, y) ? 1 : 0)]); }
  for (let i = 0; i < 110; i++) { const x = Math.floor(rnd() * CW), y = Math.floor(rnd() * CH), b = rnd(); if (textFadeCell(x, y) < 0.3) continue; g.put(x, y, b < 0.12 ? "w" : b < 0.4 ? "p3" : b < 0.7 ? "p2" : "p1"); if (b < 0.05 && textFadeCell(x, y) > 0.7) for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.put(x + p, y + q, "p2"); }
  plainC.set(seed, g);
  return g;
}
// 배경 2 「중력 우물」 — 그물이 우물로 갈수록 촘촘하고 밝아지고, 목 안쪽은 겹겹의 둘레선 + 떨어지는 빛 알갱이
export function dWell(C, { t = 0 } = {}) {
  const { CX, CY, PR, W, H } = G, ST = 22, b = strokes(C, { w0: 0.45, w1: 0.6, o0: 0.16, o1: 0.62, n: 10 }), nodes = [], rnd = rndOf(19);
  const pull = (x, y) => { const dx = x - CX, dy = y - CY, r = Math.hypot(dx, dy) || 1, d = Math.min(r * 0.84, 2100 / (r + 20)), w = 0.5 * Math.exp(-r / 75) + 0.18 * Math.exp(-r / 110) * Math.sin(t * TAU), c = Math.cos(w), s = Math.sin(w), ux = (dx * c - dy * s) / r, uy = (dx * s + dy * c) / r; return [CX + ux * (r - d), CY + uy * (r - d), r - d]; };
  const run = (f, a0, a1, major) => { let p = pull(...f(a0)); for (let a = a0 + 5.5; a <= a1; a += 5.5) { const q = pull(...f(a)), r = (p[2] + q[2]) / 2; if (r > PR + 3) { const I = (major ? 0.3 : 0.13) + 0.62 * Math.exp(-(r - PR) / 48) * (major ? 1 : 0.8); if (q[0] > -9 && q[0] < W + 9 && q[1] > -9 && q[1] < H + 9 && (major || r < 190)) b.seg(I * (0.62 + 0.38 * textFadeCell(q[0] / 3, q[1] / 3)), `M${f2(p[0])} ${f2(p[1])}L${f2(q[0])} ${f2(q[1])}`); } p = q; } };
  for (let k = -4; k * (ST / 2) <= H + ST * 2; k++) run((a) => [a, k * (ST / 2)], -44, W + 44, k % 2 === 0);
  for (let k = -4; k * (ST / 2) <= W + ST * 2; k++) run((a) => [k * (ST / 2), a], -44, H + 44, k % 2 === 0);
  for (let i = -2; i * ST < W + 40; i++) for (let j = -2; j * ST < H + 40; j++) { const p = pull(i * ST, j * ST); if (p[2] > PR + 8 && p[2] < 150 && textFadeCell(p[0] / 3, p[1] / 3) > 0.4) nodes.push(`M${f2(p[0] - 0.9)} ${f2(p[1] - 0.9)}h1.8v1.8h-1.8z`); } // 마디 점
  const c = strokes(C, { w0: 0.5, w1: 1, o0: 0.35, o1: 0.6, n: 8 });
  for (let i = 0; i < 6; i++) { const u = (i + t * 2) / 6 % 1, r = PR + 4 + 38 * Math.pow(1 - u, 1.7), I0 = 0.25 + 0.65 * u; for (let k = 0; k < 24; k++) { const a0 = (k / 24) * TAU, a1 = ((k + 1.03) / 24) * TAU, I = I0 * sm(u / 0.15) * (0.78 + 0.3 * Math.sin(a0 * 2 + i)); c.seg(I, `M${f2(CX + Math.cos(a0) * r)} ${f2(CY + Math.sin(a0) * r)}A${f2(r)} ${f2(r)} 0 0 1 ${f2(CX + Math.cos(a1) * r)} ${f2(CY + Math.sin(a1) * r)}`); } } // 우물 목
  const f = strokes(C, { w0: 0.5, w1: 0.9, o0: 0.4, o1: 0.6, n: 6 });
  for (let i = 0; i < 24; i++) { const u0 = (rnd() + t * (1 + (i % 2))) % 1, a0 = rnd() * TAU; let prev = null; for (let k = 0; k < 5; k++) { const u = u0 - (4 - k) * 0.016; if (u <= 0) { prev = null; continue; } const a = a0 + u ** 3 * 2.2, r = PR + 5 + 190 * (1 - u) ** 1.5, x = CX + Math.cos(a) * r, y = CY + Math.sin(a) * r; if (textFadeCell(x / 3, y / 3) < 0.4) { prev = null; continue; } if (prev) f.seg((0.25 + 0.6 * u0) * (0.3 + 0.7 * (k / 4)) * Math.min(1, u0 * 6), `M${prev}L${f2(x)} ${f2(y)}`); prev = `${f2(x)} ${f2(y)}`; } } // 떨어지는 빛
  return b.out() + `<path d="${nodes.join("")}" fill="${C.p3}" fill-opacity="0.75"/>` + c.out() + f.out();
}
// 배경 3 「워프 터널」 — 빛줄기는 머리가 희고 꼬리로 갈수록 옅게, 터널 벽은 끊긴 호 겹(가까울수록 굵게)
export function dWarp(C, { t = 0 } = {}) {
  const { CX, CY, PR, W, H } = G, b = strokes(C, { w0: 0.45, w1: 1.1, o0: 0.18, o1: 0.75, n: 10 }), rnd = rndOf(17), r2 = rndOf(77);
  for (let i = 0; i < 6; i++) { const u = (i / 6 + t) % 1, r = PR + 12 + 420 * u ** 2; let a = r2() * TAU; const end = a + TAU; while (a < end - 0.05) { const w = 0.12 + r2() * 0.55, e = Math.min(end, a + w), I = 0.5 * Math.sin(Math.PI * Math.sqrt(u)) * (0.4 + r2() * 0.6), x = CX + Math.cos((a + e) / 2) * r, y = CY + Math.sin((a + e) / 2) * r; if (x > -30 && x < W + 30 && y > -30 && y < H + 30) b.seg(I * (0.45 + 0.55 * textFadeCell(x / 3, y / 3)), `M${f2(CX + Math.cos(a) * r)} ${f2(CY + Math.sin(a) * r)}A${f2(r)} ${f2(r)} 0 0 1 ${f2(CX + Math.cos(e) * r)} ${f2(CY + Math.sin(e) * r)}`); a = e + 0.04 + r2() * 0.22; } }
  for (let i = 0; i < 330; i++) {
    const a = rnd() * TAU, u = (rnd() + t * (1 + (i % 3))) % 1, br = rnd(), r1 = 560 - u * 500, len = 26 + 120 * (r1 / 560), r0 = Math.max(PR + 14, r1 - len), cx = Math.cos(a), sy = Math.sin(a); // 머리 = 안쪽(빨려 드는 쪽)
    if (r0 > 640 || r1 < PR + 16) continue;
    for (let k = 0; k < 4; k++) { const p = r1 + ((r0 - r1) * k) / 4, q = r1 + ((r0 - r1) * (k + 1.02)) / 4, x = CX + cx * q, y = CY + sy * q; if (x < -30 || x > W + 30 || y < -30 || y > H + 30) continue; const fd = textFadeCell(x / 3, y / 3); b.seg((0.2 + 0.8 * ((k + 1) / 4) ** 1.6) * (br < 0.16 ? 0.92 : br < 0.6 ? 0.62 : 0.42) * (0.3 + 0.7 * fd) * (0.55 + 0.45 * Math.exp(-(q - PR) / 150)), `M${f2(CX + cx * p)} ${f2(CY + sy * p)}L${f2(x)} ${f2(y)}`); }
  }
  return b.out();
}

// 레벨바 2 「플라즈마 나선」 — 양끝 마개 달린 유리관(위 반사 · 아래 테) 속에 꼬인 두 리본 + 사이를 잇는 살, 앞머리는 둥근 플라즈마 덩어리
export function dHelix(C, { t = 0, pct = 0.49 } = {}) {
  const X0 = Math.round(G.BX0 / Q), X1 = Math.round(G.BX1 / Q), cy = Math.round((G.BY + 1.5) / Q), g = grid(Math.round(G.W / Q), Math.round(G.H / Q)), hx = Math.round(X0 + 5 + (X1 - X0 - 12) * pct), R = 7, A = 4.4, K = TAU / 27, ph = -t * TAU * 3, lines = [];
  const steel = (k) => mix(mix("#0b0a12", "#c4c1d6", k), C.p2, 0.22);
  for (let x = X0; x < X1; x++) { const e = Math.min(x - X0, X1 - 1 - x), on = x <= hx;
    for (let y = -R; y <= R; y++) { const m = Math.abs(y); let c;
      if (e < 5) { if (e === 0 && m > 5) continue; c = steel(cl([0.3, 0.5, 0.34, 0.12, 0.4][e] * (1 - Math.abs(y + 3) / 13))); if (e === 2 && m === 4) c = steel(0.7); }
      else if (m === R) c = y < 0 ? (on ? "p3" : steel(0.32)) : on ? "p2" : steel(0.16);
      else if (y === -R + 2 && (x - X0) % 37 < 25) c = on ? "p2" : steel(0.2); // 유리 반사
      else c = on ? (m < 3 ? (bay(x, y) < 0.45 ? "p1" : "p0") : bay(x, y) < 0.4 ? "p0" : "k1") : m === 0 && (x - X0) % 6 < 2 ? "p1" : m > 4 ? "k0" : "k1";
      g.put(x, cy + y, c); } }
  for (let x = X0 + 5; x <= hx; x++) { const a = K * x + ph, fd = Math.min(1, (x - X0 - 4) / 12), amp = A * fd, y1 = Math.sin(a) * amp, z = Math.cos(a);
    const pk = Math.max(...[0, 1, 2].map((k) => { const p = ((k / 3 + t * 2) % 1) * (hx - X0) + X0; return Math.exp(-(((x - p) / (x < p ? 9 : 3)) ** 2)); }));
    for (const [y, fr] of (z > 0 ? [[-y1, 0], [y1, 1]] : [[y1, 0], [-y1, 1]])) { const w = 1 + Math.abs(z) * 0.9, Y = Math.round(y); for (let d = -2; d <= 2; d++) { if (Math.abs(d) > w + 0.2) continue; g.put(x, cy + Y + d, fr ? (d < 0 ? "w" : d === 0 ? (pk > 0.4 ? "w" : "p4") : "p3") : d < 0 ? (pk > 0.5 ? "p3" : "p2") : d === 0 ? "p2" : "p1"); } } }
  const px = (hx + 0.5) * Q, py = (cy + 0.5) * Q;
  for (let a = -6; a <= 6; a++) for (let b2 = -6; b2 <= 6; b2++) { const d = Math.hypot(a, b2), n = 0.7 * Math.sin(Math.atan2(b2, a) * 5 + t * TAU * 3); if (d > 5.6 + n) continue; g.put(hx + a, cy + b2, Math.hypot(a + 1.4, b2 + 1.4) < 2.6 ? "w" : d < 3.4 ? "p4" : d < 4.7 ? "p3" : "p2"); }
  const cor = strokes(C, { w0: 0.5, w1: 0.8, o0: 0.35, o1: 0.55, n: 6 }); // 덩어리 둘레 자기장 고리 — 끊긴 호 둘이 엇갈려 돈다
  for (const [r, dir, I] of [[12, 1, 0.85], [15, -1, 0.5]]) for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + dir * t * TAU, P = (q) => `${f2(px + Math.cos(q) * r)} ${f2(py + Math.sin(q) * r)}`; cor.seg(I, `M${P(a)}A${r} ${r} 0 0 1 ${P(a + 1.25)}`); }
  return { g, lines: lines.join("") + cor.out() };
}
// 레벨바 3 「블랙홀 흡입」 — 홈을 따라 흐르는 가스 줄기가 앞머리로 갈수록 모이고 밝아져 원반으로 감겨 들고, 앞쪽 눈금은 렌즈에 휘어 비켜 간다
export function dHole(C, { t = 0, pct = 0.49 } = {}) {
  const X0 = Math.round(G.BX0 / Q), X1 = Math.round(G.BX1 / Q), cy = Math.round((G.BY + 1.5) / Q), g = grid(Math.round(G.W / Q), Math.round(G.H / Q)), HX = G.BX0 + 8 + (G.BX1 - G.BX0 - 20) * pct, py = (cy + 0.5) * Q, hx = HX / Q, R = 6, rnd = rndOf(61);
  const steel = (k) => mix(mix("#0b0a12", "#c4c1d6", k), C.p2, 0.22);
  for (let x = X0; x < X1; x++) { const e = Math.min(x - X0, X1 - 1 - x), on = x < hx, nr = Math.exp(-Math.abs(x - hx) / 22);
    for (let y = -R; y <= R; y++) { const m = Math.abs(y); if (e < 3 && m > 2 + e * 1.4) continue; let c;
      if (m === R || (e < 3 && m > 1 + e * 1.4)) c = y < 0 ? steel(0.34 + 0.4 * nr) : steel(0.14 + 0.3 * nr);
      else if (m === R - 1) c = "k0";
      else { const v = (on ? 0.12 + 0.24 * ((x - X0) / Math.max(1, hx - X0)) : 0) * (1 - m / 6) + nr * 0.2; c = ramp(v, x, y, 1) || "k1"; }
      g.put(x, cy + y, c); } }
  for (let x = Math.round(hx + 17); x < X1 - 5; x += 6) { const k = Math.exp(-(x - hx) / 16) * 5; for (const q of k > 1 ? [-1, 1] : [0]) { g.put(x, Math.round(cy + q * k), "p2"); g.put(x + 1, Math.round(cy + q * k), "p1"); } }
  // 가스 줄기 — 가닥 아홉, 앞머리로 갈수록 가운데로 모이고 빨라짐
  const s = strokes(C, { w0: 0.5, w1: 1.1, o0: 0.3, o1: 0.7, n: 9 }), xs = G.BX0 + 4, xe = HX - 15;
  if (xe > xs + 6) for (let i = 0; i < 9; i++) { const y0 = (i - 4) * 1.75, p0 = rnd() * TAU, n = 1 + (i % 3); let prev = null; for (let x = xs; x <= xe; x += 3) { const u = (x - xs) / (xe - xs), c = 1 - 0.86 * u ** 2.2, y = py + (y0 + 1.1 * Math.sin(x * 0.07 + p0 - TAU * t)) * c, I = cl((0.22 + 0.6 * u) * (0.55 + 0.65 * Math.sin(Math.pow(u, 0.7) * 26 + p0 - TAU * t * n * 2)) + 0.18 * u); if (prev) s.seg(I, `M${prev}L${f2(x)} ${f2(y)}`); prev = `${f2(x)} ${f2(y)}`; } }
  // 앞머리 블랙홀 — 프로필과 같은 원반(밀도 결 · 다가오는 쪽이 밝음) + 위로 휜 빛 + 광자 고리
  const tr = ` transform="rotate(-18 ${f2(HX)} ${f2(py)})"`, o = { w0: 0.5, w1: 0.8, o0: 0.4, o1: 0.6, tr, n: 8 }, db = strokes(C, o), df = strokes(C, o), le = strokes(C, { w0: 0.7, w1: 0.9, o0: 0.4, o1: 0.6, n: 6 });
  for (let i = 0; i < 6; i++) { const rx = 9.5 + i * 1.8, ry = rx * 0.23, p1 = rnd() * TAU; for (let k = 0; k < 18; k++) { const a0 = (k / 18) * TAU, a1 = ((k + 1.05) / 18) * TAU, am = (a0 + a1) / 2, I = cl((1.15 - i * 0.12) * (0.62 + 0.4 * Math.sin(am * 2 - TAU * t * 4 + p1)) * (1 - 0.35 * Math.cos(am))); (Math.sin(am) > 0 ? df : db).seg(I, `M${f2(HX + Math.cos(a0) * rx)} ${f2(py + Math.sin(a0) * ry)}A${f2(rx)} ${f2(ry)} 0 0 1 ${f2(HX + Math.cos(a1) * rx)} ${f2(py + Math.sin(a1) * ry)}`); } }
  for (let i = 0; i < 3; i++) { const r = 8.4 + i * 1.5, sp = 1.35 - i * 0.22; for (let k = 0; k < 8; k++) { const a0 = -Math.PI / 2 - sp + (k / 8) * sp * 2, a1 = a0 + (sp * 2.08) / 8; le.seg((0.95 - i * 0.28) * (0.75 + 0.3 * Math.sin(k * 1.4 - TAU * t * 2)), `M${f2(HX + Math.cos(a0) * r)} ${f2(py + Math.sin(a0) * r)}A${f2(r)} ${f2(r)} 0 0 1 ${f2(HX + Math.cos(a1) * r)} ${f2(py + Math.sin(a1) * r)}`); } }
  return { g, lines: s.out() + db.out() + le.out() + `<circle cx="${f2(HX)}" cy="${f2(py)}" r="6.4" fill="#000" stroke="#fff" stroke-width="1.3"/>` + df.out() };
}
