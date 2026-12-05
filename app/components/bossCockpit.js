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
  return { u, D1: 18 * u, D2: 84 * u, hx0: dw * 0.345, hx1: dw * 0.655, ult: { x: dw * 0.5, y: dh - 46 * u, r: 38 * u }, ks: 48 * u, keys: [{ x: dw * 0.566, y: dh - 38 * u }, { x: dw * 0.61, y: dh - 38 * u }], gx0: dw * 0.378, gx1: dw * 0.452, ga: dh - 56 * u, gb: dh - 30 * u, gh: 11 * u };
};
// 흔들려도 가장자리가 비지 않게 사방으로 M 만큼 크게 굽는다
export const COCKPIT_M = 40;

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
  // 계기판 홈 — 궁극기 원(가운데 · 위로 솟음) · 스킬 칸 둘(오른쪽) · 탄 · 부스터 띠 홈(왼쪽). 내용은 bossHud
  if (DS) {
    const U = DS.u, sock = (col, f) => { x.fillStyle = col; x.beginPath(); f(); x.fill(); };
    sock(P.ink, () => x.arc(DS.ult.x, DS.ult.y, DS.ult.r + 7 * U, 0, Math.PI * 2)); sock(P.face, () => x.arc(DS.ult.x, DS.ult.y, DS.ult.r + 5 * U, 0, Math.PI * 2)); sock("#070a1c", () => x.arc(DS.ult.x, DS.ult.y, DS.ult.r + 1 * U, 0, Math.PI * 2));
    x.strokeStyle = P.hi; x.lineWidth = 2 * U; x.beginPath(); x.arc(DS.ult.x, DS.ult.y, DS.ult.r + 5 * U, Math.PI * 1.1, Math.PI * 1.9); x.stroke();
    for (const k of DS.keys.slice(0, 2)) { const h = DS.ks / 2; x.fillStyle = P.ink; x.fillRect(k.x - h - 3 * U, k.y - h - 3 * U, DS.ks + 6 * U, DS.ks + 6 * U); x.fillStyle = "#070a1c"; x.fillRect(k.x - h, k.y - h, DS.ks, DS.ks); x.fillStyle = P.hi; x.fillRect(k.x - h - 3 * U, k.y - h - 3 * U, DS.ks + 6 * U, 2 * U); } // 11/22 Q · F 두 칸
    for (const gy of [DS.ga, DS.gb]) { x.fillStyle = P.ink; x.fillRect(DS.gx0 - 3 * U, gy - DS.gh / 2 - 3 * U, DS.gx1 - DS.gx0 + 6 * U, DS.gh + 6 * U); x.fillStyle = "#070a1c"; x.fillRect(DS.gx0, gy - DS.gh / 2, DS.gx1 - DS.gx0, DS.gh); }
  }
  x.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}

// 흔들림 · 반동만큼 밀어 찍기
export function drawCockpit(ctx, ck, ox = 0, oy = 0) { if (ck) ctx.drawImage(ck, Math.round(ox) - COCKPIT_M, Math.round(oy) - COCKPIT_M); }
