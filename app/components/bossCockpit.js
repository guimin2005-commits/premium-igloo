// 📌 1인칭 조종석 — 11/17 운영자 "전투기 1인칭 디자인이 진짜 맥아리 없지 않은지" → 답 「둘 다」(캐노피 테두리 · 계기판 + 반동 · 불꽃 · 흔들림 · 장전)
//   캐노피: 위 띠 + 양옆 기둥(위 모서리는 둥글게 꺾임) · 안쪽 모서리 밝은 테 · 위 띠 안쪽 기체 색 가는 선
//   계기판: 아래 낮은 띠 + 가운데 솟은 덮개(레이더 창) · 양옆 작은 등. 평평한 색 + 또렷한 테(광택 그라데이션 · 흐린 빛 없음)
//   bakeCockpit 로 기기 해상도 한 장을 구워 두고, 그릴 땐 흔들림만큼 밀어서 찍는다. 레이더 내용은 bossHud 가 매 장 그림(COCKPIT_RADAR 자리)
const PALS = {
  silver: { face: "#454b65", hi: "#8a90b0", lo: "#2a2e44", deep: "#1b1e30", ink: "#05040c", acc: "#7fe9ff" },
  shadow: { face: "#2a2e44", hi: "#565c78", lo: "#1b1e30", deep: "#12141f", ink: "#05040c", acc: "#ff5fae" },
};
// 레이더 창 자리(화면 비율) — bossHud 가 같은 값으로 그림
export const COCKPIT_RADAR = () => null; // 11/19 계기판 배치(승인) — 레이더 자리에 궁극기 원 · 스킬 · 탄 · 부스터
// 계기판 자리(기기 px) — bakeCockpit 과 bossHud 가 같은 값을 씀. PC 만(폰은 단추 무리)
export const DASH = (dw, dh, phone) => {
  if (phone) return null;
  const u = Math.min(dw / 1440, dh / 900);
  const cx = dw / 2;
  return { u, ult: { x: cx, y: dh - 62 * u, r: 45 * u }, ks: 52 * u };
};
// 흔들려도 가장자리가 비지 않게 사방으로 M 만큼 크게 굽는다
export const COCKPIT_M = 40;

// 12/24 PC 계기판 — 총과 같은 재료: 남색 몸통 · 밝은 장갑판(면마다 다른 색) · 하늘색 줄 · 잉크 이음선 · 파인 화면. 가운데 아래가 원점(1 = u)
function bakeDash(x, dw, dh, DS, craft) {
  const u = DS.u, L = -dw / 2 / u, sh = craft === "shadow";
  const K = sh ? { n0: "#12141f", n1: "#1b1e30", n2: "#262a40", n3: "#3c425e", a1: "#6b7090", a2: "#4d5272", a3: "#5c4a68", cy: "#ff5fae" } : { n0: "#14172a", n1: "#1d2138", n2: "#2a3050", n3: "#4a5279", a1: "#c2b6bf", a2: "#8d849f", a3: "#b0937c", cy: "#7fe9ff" };
  const INKC = "#05040c", SCR = "#070a1c", M2 = COCKPIT_M / u + 2;
  x.save(); x.translate(dw / 2, dh); x.scale(u, u); x.lineJoin = "round";
  const path = (p) => { x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); };
  const P = (p, col) => { path(p); x.fillStyle = col; x.fill(); };
  const S = (p, col, w, close = false) => { x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); if (close) x.closePath(); x.strokeStyle = col; x.lineWidth = w; x.stroke(); };
  const part = (p, col) => { P(p, col); S(p, INKC, 2, true); };
  const bolt = (a, b) => { x.fillStyle = INKC; x.beginPath(); x.arc(a, b, 3, 0, 7); x.fill(); x.fillStyle = K.n3; x.beginPath(); x.arc(a, b, 1.9, 0, 7); x.fill(); S([[a - 1.4, b + 1], [a + 1.4, b - 1]], INKC, 0.9); };
  // 파인 화면 — 바깥 잉크 · 위는 그늘 턱 · 아래는 빛 받는 턱
  const screen = (x0, y0, x1, y1, c = 8) => { const f = (d) => [[x0 - d, y0 - d + c], [x0 - d + c, y0 - d], [x1 + d - c, y0 - d], [x1 + d, y0 - d + c], [x1 + d, y1 + d - c], [x1 + d - c, y1 + d], [x0 - d + c, y1 + d], [x0 - d, y1 + d - c]]; P(f(5), INKC); P(f(3.6), K.n0); x.save(); path(f(3.6)); x.clip(); P([[x0 - 9, y1], [x1 + 9, y1], [x1 + 9, y1 + 9], [x0 - 9, y1 + 9]], K.n3); P([[x1, y0 + 4], [x1 + 9, y0 - 5], [x1 + 9, y1 + 9], [x1, y1]], K.n2); x.restore(); P(f(0.6), INKC); P(f(-0.6), SCR); };
  const vent = (a, b, n, w = 13) => { for (let i = 0; i < n; i++) { P([[a + i * 6, b], [a + i * 6 + 3, b], [a + i * 6 + 3 - w * 0.35, b + w], [a + i * 6 - w * 0.35, b + w]], INKC); } };
  // 얇은 받침 — 가운데만 살짝 솟아 궁극기 원을 받침
  const R = -L, F = [[L - M2, -14], [-176, -14], [-112, -34], [112, -34], [176, -14], [R + M2, -14]], back = ([a, b]) => [a * 0.965, b - 9];
  P([...F, [R + M2, M2], [L - M2, M2]], K.n1);
  const TOP = [K.a2, K.a2, K.a1, K.a3, K.a2]; F.slice(0, -1).forEach((a, n) => { const b = F[n + 1]; part([a, b, back(b), back(a)], TOP[n]); });
  for (const s of [-1, 1]) { for (const a of [260, 420, 580]) S([[s * a, -14], back([s * a, -14])], INKC, 1.6); part([[s * 300, -14], [s * 380, -14], back([s * 380, -14]), back([s * 300, -14])], K.a1); bolt(s * 96, -20); }
  P([[L - M2, -5], [R + M2, -5], [R + M2, M2], [L - M2, M2]], K.n0);
  S(F.map(([a, b]) => [a, b + 5]), K.cy, 1.6); S(F, INKC, 2.2); S(F.map(back), INKC, 2.4);
  // 일식 원
  { const y = -62, r = 45, C = (rr, col) => { x.fillStyle = col; x.beginPath(); x.arc(0, y, rr, 0, 7); x.fill(); };
    C(r + 13, INKC); C(r + 11.4, K.n2); x.save(); x.beginPath(); x.rect(-80, y - 80, 160, 66); x.clip(); C(r + 11.4, K.n3); x.restore(); C(r + 7.5, INKC); C(r + 6.3, K.n1);
    for (const a of [-Math.PI / 2, Math.PI * 0.94, Math.PI * 0.06]) { const w = 0.27, q = [[r + 15, a - w], [r + 15, a - w / 3], [r + 15, a + w / 3], [r + 15, a + w], [r + 5, a + w * 0.86], [r + 5, a - w * 0.86]].map(([rr, t]) => [Math.cos(t) * rr, y + Math.sin(t) * rr]); part(q, K.a1); P([q[2], q[3], q[4], [(q[4][0] + q[5][0]) / 2, (q[4][1] + q[5][1]) / 2]], K.a2); S(q, INKC, 1.8, true); }
    C(r + 2.5, INKC); C(r + 1, SCR);
  }
  x.restore();
}

export function bakeCockpit(dw, dh, phone = false, craft = "silver") {
  const M = COCKPIT_M, c = document.createElement("canvas"); c.width = dw + M * 2; c.height = dh + M * 2;
  const x = c.getContext("2d"), P = PALS[craft] || PALS.silver, u = Math.min(dw / 1440, dh / 900) * (phone ? 0.75 : 1);
  const line = (pts, col, w) => { x.strokeStyle = col; x.lineWidth = w; x.lineJoin = "round"; x.beginPath(); pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.stroke(); };
  // ── 캐노피(왼쪽 반을 그리고 뒤집어 오른쪽) ──
  const T = (phone ? 18 : 26) * u, S = (phone ? 12 : 22) * u, low = dh * (phone ? 0.46 : 0.58), R0 = (phone ? 70 : 120) * u;
  const inner = [[dw / 2, T], [dw * 0.3, T + 4 * u], [S + R0 * 0.9, T + 10 * u], [S + R0 * 0.35, T + R0 * 0.45], [S + 6 * u, T + R0], [S, dh * 0.3], [S * 0.45, low]];
  for (const side of []) { // 11/20 캐노피 테두리 지움(운영자 "그래픽이 너무 구려" · 평평한 2D 테두리가 UI 테처럼 보임)
    x.setTransform(side, 0, 0, 1, (side < 0 ? dw : 0) + M, M);
    x.fillStyle = P.face; x.fillRect(-M, -M, dw / 2 + M, M); x.fillRect(-M, -M, M, low + 30 * u + M); // 바깥 여백
    x.fillStyle = P.face; x.beginPath(); x.moveTo(0, 0); x.lineTo(dw / 2, 0); inner.forEach(([a, b]) => x.lineTo(a, b)); x.lineTo(0, low + 30 * u); x.closePath(); x.fill();
    // 아래쪽 반(그늘) — 바깥 가장자리 쪽 짙게
    x.fillStyle = P.lo; x.beginPath(); x.moveTo(0, 0); x.lineTo(dw / 2, 0); x.lineTo(dw / 2, T * 0.45); x.lineTo(dw * 0.3, T * 0.5); x.lineTo(S * 0.5 + R0 * 0.5, T * 0.55); x.lineTo(S * 0.5, T + R0 * 0.6); x.lineTo(S * 0.4, low * 0.9); x.lineTo(0, low + 30 * u); x.closePath(); x.fill();
    // 볼트 자국(위 띠 · 기둥)
    x.fillStyle = P.deep; for (let k = 1; k < 6; k++) x.fillRect(dw * (0.5 - k * 0.075) - 2 * u, T * 0.62, 4 * u, 3 * u);
    for (let k = 1; k < 4; k++) x.fillRect(S * 0.32, T + R0 + k * (low - T - R0) / 4.2, 3 * u, 4 * u);
    // 안쪽 모서리 — 잉크 테 · 밝은 테 · 기체 색 가는 선
    line(inner, P.ink, 4 * u); line(inner.map(([a, b]) => [a - 0.5 * u, b - 1.5 * u]), P.hi, 2 * u);
    line(inner.slice(0, 3).map(([a, b]) => [a, b - T * 0.42]), P.acc, 1.4 * u);
  }
  x.setTransform(1, 0, 0, 1, M, M);
  x.fillStyle = P.deep; x.fillRect(-M, dh - 2, dw + M * 2, M + 2); // 아래 여백
  // ── 계기판 — 낮은 띠 + 가운데 덮개 ──
  if (!phone) { bakeDash(x, dw, dh, DASH(dw, dh, false), craft); x.setTransform(1, 0, 0, 1, 0, 0); return c; }
  const DS = DASH(dw, dh, phone), D1 = DS ? DS.D1 : 10 * u, D2 = DS ? DS.D2 : 22 * u, hx0 = DS ? DS.hx0 : dw * 0.38, hx1 = DS ? DS.hx1 : dw * 0.62;
  const dash = [[0, dh - D1], [hx0 - dw * 0.05, dh - D1], [hx0, dh - D2], [hx1, dh - D2], [hx1 + dw * 0.05, dh - D1], [dw, dh - D1]];
  x.fillStyle = P.lo; x.beginPath(); x.moveTo(0, dh); dash.forEach(([a, b]) => x.lineTo(a, b)); x.lineTo(dw, dh); x.closePath(); x.fill();
  x.fillStyle = P.deep; x.beginPath(); x.moveTo(0, dh); x.lineTo(0, dh - D1 * 0.45); x.lineTo(hx0 - dw * 0.05, dh - D1 * 0.45); x.lineTo(hx0, dh - D2 * 0.55); x.lineTo(hx1, dh - D2 * 0.55); x.lineTo(hx1 + dw * 0.05, dh - D1 * 0.45); x.lineTo(dw, dh - D1 * 0.45); x.lineTo(dw, dh); x.closePath(); x.fill();
  // 11/20 밤 "다 고퀄리티로" — 위 비스듬한 밝은 면 띠 · 세로 이음선 + 볼트 · 아래 가장자리 노랑 · 먹 경고 띠(격납고 그림) · 종이 결 알갱이
  { const bv = 6 * u;
    x.fillStyle = P.face; x.beginPath(); dash.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); for (let i = dash.length - 1; i >= 0; i--) x.lineTo(dash[i][0], dash[i][1] + bv); x.closePath(); x.fill();
    const seams = [0.06, 0.15, 0.24, 0.76, 0.85, 0.94].map((f) => f * dw).concat(DS ? [hx0 + (hx1 - hx0) * 0.25, hx0 + (hx1 - hx0) * 0.75] : []);
    for (const sx of seams) { const top = sx < hx0 - dw * 0.05 || sx > hx1 + dw * 0.05 ? dh - D1 : sx > hx0 && sx < hx1 ? dh - D2 : dh - D1; x.fillStyle = P.ink; x.fillRect(sx - 1 * u, top + bv, 2 * u, dh - top - bv); x.fillStyle = P.hi; x.globalAlpha = 0.35; x.fillRect(sx + 1 * u, top + bv, 1 * u, dh - top - bv); x.globalAlpha = 1; for (const by of [top + bv + 4 * u]) { x.fillStyle = P.ink; x.beginPath(); x.arc(sx - 6 * u, by, 2.2 * u, 0, Math.PI * 2); x.arc(sx + 6 * u, by, 2.2 * u, 0, Math.PI * 2); x.fill(); x.fillStyle = P.hi; x.fillRect(sx - 6.8 * u, by - 1.4 * u, 1.2 * u, 1.2 * u); x.fillRect(sx + 5.2 * u, by - 1.4 * u, 1.2 * u, 1.2 * u); } }
    const hz = (x0, x1) => { const y0 = dh - 6 * u, y1 = dh - 1 * u; x.save(); x.beginPath(); x.rect(x0, y0, x1 - x0, y1 - y0); x.clip(); x.fillStyle = "#e8b23a"; x.fillRect(x0, y0, x1 - x0, y1 - y0); x.fillStyle = P.ink; for (let s = x0 - 20 * u; s < x1 + 20 * u; s += 14 * u) { x.beginPath(); x.moveTo(s, y1); x.lineTo(s + 7 * u, y1); x.lineTo(s + 7 * u + (y1 - y0), y0); x.lineTo(s + (y1 - y0), y0); x.closePath(); x.fill(); } x.restore(); x.fillStyle = P.ink; x.fillRect(x0, y0 - 1.5 * u, x1 - x0, 1.5 * u); };
    hz(dw * 0.012, hx0 - dw * 0.065); hz(hx1 + dw * 0.065, dw * 0.988);
    let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    x.save(); x.beginPath(); x.moveTo(0, dh); dash.forEach(([a, b]) => x.lineTo(a, b)); x.lineTo(dw, dh); x.closePath(); x.clip();
    for (let i = 0; i < 2600; i++) { const px = rnd() * dw, py = dh - D2 + rnd() * D2; x.fillStyle = rnd() < 0.5 ? "rgba(0,0,0,.09)" : "rgba(255,255,255,.035)"; x.fillRect(px, py, 1.5 * u, 1.5 * u); }
    x.restore();
  }
  line(dash, P.ink, 4 * u); line(dash.map(([a, b]) => [a, b + 1.5 * u]), P.hi, 2 * u);
  x.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}

// 흔들림 · 반동만큼 밀어 찍기
export function drawCockpit(ctx, ck, ox = 0, oy = 0) { if (ck) ctx.drawImage(ck, Math.round(ox) - COCKPIT_M, Math.round(oy) - COCKPIT_M); }
