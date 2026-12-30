// 📌 사이트 lib/relic/out.js 사본(_port_relic.mjs 가 복사) — 여기서 고치지 말 것
// 유물 카드 테두리 — 카드 밖으로 나오는 판(2026-12-27 운영자 "사건의 지평선도 … 일부는" · "제트는 굳이 안 나와도" · "번개선이 카드의 테두리가 되게")
//   2 렌즈 테 · 3 지평선 잠식만. 1 제트는 원래대로 카드 안(./detail dJets). 봇 카드는 셋 다 원래대로(이 파일을 안 쓴다)
//   돌려주는 것: { lines, g(고운 칸 판), o(판 시작 자리), body(카드 몸을 자를 길), rim(몸 둘레 어두운 색 — 흰 바탕에서 흰 선이 묻히지 않게) }
//   📌 시안은 .claude/mockups/season3/relicout(_new.js → _port_out.cjs 가 옮긴다). 움직임은 한 바퀴(t 0~1)가 이음새 없이 돈다
import { grid } from "./grid.js";
import { G, inTextPx, textFade } from "./geo.js";
import { Q } from "./detail.js";

export const OUT = 18; // 카드 밖 그림 여백(px) — 폰 옆 여백 20px 안쪽
const TAU = Math.PI * 2, f2 = (n) => Math.round(n * 100) / 100, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const rndOf = (seed) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const strokes = (C, { w0 = 0.55, w1 = 0.6, o0 = 0.4, o1 = 0.6, n = 8 } = {}) => {
  const B = Array.from({ length: n }, () => []), col = (i) => { const f = (i + 0.5) / n; return f < 0.22 ? C.p1 : f < 0.42 ? C.p2 : f < 0.64 ? C.p3 : f < 0.84 ? C.p4 : "#fff"; };
  return { seg(I, d) { B[Math.min(n - 1, Math.floor(cl(I) * n))].push(d); }, out: () => B.map((b, i) => (b.length ? `<path d="${b.join("")}" fill="none" stroke="${col(i)}" stroke-width="${f2(w0 + (w1 * (i + 0.5)) / n)}" stroke-opacity="${f2(o0 + (o1 * (i + 0.5)) / n)}" stroke-linecap="round"/>` : "")).join("") };
};
// 카드 둘레(둥근 모서리까지) — [x, y, 안쪽 nx, ny] · 3px 간격
function ring(step = 3, R = G.R || 24) {
  const { W, H } = G, L = [W - 2 * R, (Math.PI / 2) * R, H - 2 * R, (Math.PI / 2) * R, W - 2 * R, (Math.PI / 2) * R, H - 2 * R, (Math.PI / 2) * R], P = L.reduce((a, b) => a + b, 0), N = Math.round(P / step), out = [];
  const at = (d) => { let k = 0; while (d > L[k] && k < 7) d -= L[k++]; const a = d / R; return [
    () => [R + d, 0, 0, 1], () => [W - R + Math.sin(a) * R, R - Math.cos(a) * R, -Math.sin(a), Math.cos(a)], () => [W, R + d, -1, 0], () => [W - R + Math.cos(a) * R, H - R + Math.sin(a) * R, -Math.cos(a), -Math.sin(a)],
    () => [W - R - d, H, 0, -1], () => [R - Math.sin(a) * R, H - R + Math.cos(a) * R, Math.sin(a), -Math.cos(a)], () => [0, H - R - d, 1, 0], () => [R - Math.cos(a) * R, R - Math.sin(a) * R, Math.cos(a), Math.sin(a)]][k](); };
  for (let i = 0; i < N; i++) out.push(at((i / N) * P));
  return out;
}
const pathOf = (pts) => "M" + pts.map(([x, y]) => `${f2(x)} ${f2(y)}`).join("L") + "Z";
// 지평선 잠식 — 번개 선(촉수)을 카드 가장자리로 밀어내고, 그 선이 곧 카드 테두리(카드 몸을 선 모양대로 자른다 · 바깥 검은 띠 없음)
function oEncroach(C, { t = 0, shift = 13 } = {}) {
  const per = ring(3, 13), N = per.length, k = (w) => (Math.max(1, Math.round((N * w) / TAU)) * TAU) / N, ks = Math.round(N * 0.061) / N, w1 = k(0.13), w2 = k(0.53), w3 = k(1.37), w4 = k(0.02);
  const spike = (s) => { const u = ((s * ks) % 1 + 1) % 1, c = Math.abs(u - 0.5); return c < 0.05 ? (0.05 - c) * 90 : 0; };
  const depth0 = (s) => 3 + 1.4 * Math.sin(s * w1 + t * TAU) + 0.9 * Math.sin(s * w2 + 1.3 - t * TAU * 2) + 0.6 * Math.sin(s * w3 + 2) + spike(s + (t * 2) / ks) * (0.7 + 0.3 * Math.sin(s * w4));
  const room = per.map(([x, y, nx, ny]) => { for (let q = 0; q < 16; q++) if (inTextPx(x + nx * (q + 0.5) * 3, y + ny * (q + 0.5) * 3)) return q - 1.4; return 99; });
  const bent = per.map(([, , nx, ny]) => Math.abs(nx * ny) > 0.02); // 모서리에서는 촉수를 짧게(선이 서로 엇갈리지 않게)
  const LIM = room.map((_, i) => Math.min(...[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((d) => { const j = (i + d + N) % N; return Math.min(room[j], bent[j] ? 1.6 : 99); })));
  const D = per.map((_, i) => { const d = depth0(i) - shift / 3, L = LIM[i], a = L * 0.6; return (d <= a ? d : a + (L - a) * Math.tanh((d - a) / Math.max(L - a, 0.1))) * 3; });
  const pt = (i, d) => [per[i][0] + per[i][2] * d, per[i][1] + per[i][3] * d], pts = per.map((_, i) => pt(i, D[i]));
  const s = (p) => `${f2(p[0])} ${f2(p[1])}`, out = [], rnd = rndOf(43);
  const g0 = grid(Math.round((G.W + OUT * 2) / Q), Math.round((G.H + OUT * 2) / Q)), g = { put: (x, y, c) => g0.put(Math.floor((x + OUT) / Q), Math.floor((y + OUT) / Q), c) };
  const halo = strokes(C, { w0: 2.6, w1: 1.6, o0: 0.12, o1: 0.3, n: 4 }), b = strokes(C, { w0: 0.7, w1: 1.1, o0: 0.6, o1: 0.4, n: 8 });
  for (let i = 0; i < N; i++) { const u = i / N, fl = Math.pow(0.5 + 0.5 * Math.sin(TAU * (u * 5 - t * 2)), 3), I = cl(0.6 + 0.4 * fl + 0.12 * Math.sin(i * 1.7)), d = `M${s(pts[i])}L${s(pts[(i + 1) % N])}`; b.seg(I, d); halo.seg(0.42, d); }
  out.push(halo.out(), b.out());
  // 실금 — 촉수 끝에서 안쪽으로(글자 앞에서 멈춤)
  const cr = strokes(C, { w0: 0.4, w1: 0.6, o0: 0.4, o1: 0.6, n: 5 });
  for (let i = 0; i < N; i++) { const dep = D[i] + shift; if (dep < 13 || dep < D[(i + 3) % N] + shift + 2 || dep < D[(i - 4 + N) % N] + shift + 2) continue; const th = Math.atan2(per[i][3], per[i][2]);
    const grow = (p, a0, len, I) => { let [x, y] = p, w = a0; for (let q = 0; q < len; q++) { w = a0 + (rnd() - 0.5) * 1.5; const X = x + Math.cos(w) * 3.4, Y = y + Math.sin(w) * 3.4; if (textFade(X, Y) < 0.12) return; cr.seg(I * (1 - q / (len + 1)), `M${f2(x)} ${f2(y)}L${f2(X)} ${f2(Y)}`); if (q === 1 && I > 0.6) grow([X, Y], a0 + (rnd() < 0.5 ? 0.9 : -0.9), 3, 0.5); x = X; y = Y; } };
    grow(pts[i], th, 5, 0.95); i += 5; }
  out.push(cr.out());
  // 부스러기 — 안쪽(원래) + 선 밖으로 떨어져 나가는 것 조금
  for (let q = 0; q < 130; q++) { const i = Math.floor(rnd() * N), u = (rnd() + t * (1 + (q % 2))) % 1, x = pts[i][0] + per[i][2] * (2 + u * 13), y = pts[i][1] + per[i][3] * (2 + u * 13); if (textFade(x, y) < 0.15) continue; const c = u < 0.25 ? "p4" : u < 0.55 ? "p3" : u < 0.8 ? "p2" : "p1"; g.put(x, y, c); if (u < 0.3 && q % 3 === 0) { g.put(x + Q, y, "p3"); g.put(x, y + Q, "p2"); } }
  for (let q = 0; q < 70; q++) { const i = Math.floor(rnd() * N), u = (rnd() + t) % 1, d = -D[i] + 1.5 + u * 8; if (d > OUT - 2) continue; g.put(per[i][0] - per[i][2] * d, per[i][1] - per[i][3] * d, u < 0.4 ? "p3" : u < 0.7 ? "p2" : "p1"); }
  return { g: g0, lines: out.join(""), o: -OUT, body: pathOf(pts), rim: C.p1 };
}
// 렌즈 테 — 다섯 겹을 카드 가장자리 밖으로(모서리는 카드와 같은 중심), 사진 쪽 휘는 결은 그대로
function oLens(C, { t = 0, ins = [-7, -4.6, -2.4, 0.2, 3.4] } = {}) {
  const { CX, CY, PR, W, H } = G, RC = G.R || 24, out = [];
  const rr = (n) => { const R = Math.max(7, RC - n), x0 = n, y0 = n, x1 = W - n, y1 = H - n, pts = [];
    const seg = (ax, ay, bx, by, k) => { for (let i = 0; i < k; i++) pts.push([ax + ((bx - ax) * i) / k, ay + ((by - ay) * i) / k]); }, arc = (cx, cy, a0) => { for (let k = 0; k < 8; k++) { const a = a0 + (k / 8) * (Math.PI / 2); pts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]); } }, nx = Math.round(W / 5), ny = Math.round(H / 5);
    seg(x0 + R, y0, x1 - R, y0, nx); arc(x1 - R, y0 + R, -Math.PI / 2); seg(x1, y0 + R, x1, y1 - R, ny); arc(x1 - R, y1 - R, 0); seg(x1 - R, y1, x0 + R, y1, nx); arc(x0 + R, y1 - R, Math.PI / 2); seg(x0, y1 - R, x0, y0 + R, ny); arc(x0 + R, y0 + R, Math.PI); return pts; };
  const pull = ([x, y]) => { const dx = CX - x, dy = CY - y, r = Math.hypot(dx, dy) || 1, d = Math.min(r - (PR + 22), 26 * Math.exp(-(r - 40) / 55)); return d > 0 ? [x + (dx / r) * d, y + (dy / r) * d] : [x, y]; };
  const L = ins.map((n) => rr(n).map(pull)), N = L[0].length, s = (p) => `${f2(p[0])} ${f2(p[1])}`, near = (p) => Math.exp(-Math.max(0, Math.hypot(p[0] - CX, p[1] - CY) - PR - 10) / 70);
  const flow = (i) => { const u = i / N; let m = 0; for (let q = 0; q < 3; q++) { let d = (((u - q / 3 - t) % 1) + 1) % 1; d = 1 - d; m = Math.max(m, Math.exp(-d * 22), Math.exp(-(1 - d) * 160)); } return m; };
  L.forEach((p, k) => { const b = strokes(C, { w0: [0.9, 0.6, 0.5, 0.45, 0.4][k], w1: [1.5, 0.7, 0.6, 0.5, 0.5][k], o0: 0.3, o1: 0.7, n: 9 }), base = [1, 0.62, 0.42, 0.28, 0.16][k]; for (let i = 0; i < N; i++) { const I = cl(base * (0.82 + 0.18 * Math.sin((i / N) * TAU * 9 + k)) + near(p[i]) * 0.3 + flow(i) * 0.55 * (1 - k * 0.14)); b.seg(I, `M${s(p[i])}L${s(p[(i + 1) % N])}`); } out.unshift(b.out()); });
  const ribs = strokes(C, { w0: 0.35, w1: 0.6, o0: 0.2, o1: 0.7, n: 7 });
  for (let i = 0; i < N; i += 2) for (let k = 0; k < 4; k++) { if (k === 3 && i % 4) continue; ribs.seg(cl([0.62, 0.42, 0.28, 0.2][k] * 0.8 + near(L[k][i]) * 0.35 + flow(i) * 0.6), `M${s(L[k][i])}L${s(L[k + 1][i])}`); }
  out.unshift(ribs.out());
  return { lines: out.join(""), body: pathOf(L[0]), rim: C.p1 };
}

// 테두리 번호 → 그리는 함수(없으면 카드 안 테두리)
export const outBorderOf = (n) => (n === 2 ? oLens : n === 3 ? oEncroach : null);
