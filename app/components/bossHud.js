// 📌 보스전 화면 표시 — 매끈한 선(11/17 운영자 "굳이 체력 · 궁극기 게이지 등 다 도트로 해야 하는 이유가 있는지")
//   기기 해상도 겹 캔버스에 그린다(평평한 색 + 또렷한 테 · 흐린 빛 없음). 도트 판(bossFP)의 같은 표시는 g.noHud 로 끈다.
//   조준점 · 남은 탄(오른쪽 세로) · 부스터(아래 가로) · 궁극기 고리 · 맞힘 X · 맞은 쪽 붉은 호 · 피해 숫자 · 화면 밖 화살(보스 · 수리 키트 · 다가오는 탄) · 고정 괄호
//   시안: .claude/mockups/season3/hud2/hud.html ?v=H
import { V3 } from "./bossFP";
import { COCKPIT_RADAR, DASH } from "./bossCockpit";

// 계기판 레이더(11/19 조종석) — 앞쪽 반원을 가로로 편 방위 창: 가로 = 방향(왼쪽 90도 ~ 오른쪽 90도) · 세로 = 거리(아래가 가까움)
//   보스 금 마름모 · 잡몹 분홍 점 · 수리 키트 초록 · 뒤쪽은 양 끝 작은 꺾쇠. 창 테두리는 조종석 판(bossCockpit)이 굽는다
function drawRadar(X, g, { dw, dh, dpr, phone, ox = 0, oy = 0 }) {
  const RD = COCKPIT_RADAR(phone), pl = g.p; if (!RD || !pl) return;
  const w = dw * RD.w, h = dh * (RD.top - RD.bottom), cx = dw * RD.cx + ox, y0 = dh - dh * RD.top + oy, x0 = cx - w / 2;
  const F = pl.F, fl = Math.hypot(F[0], F[2]) || 1, fh = [F[0] / fl, 0, F[2] / fl], rt = [fh[2], 0, -fh[0]];
  X.save(); X.beginPath(); X.rect(x0, y0, w, h); X.clip();
  X.fillStyle = "rgba(127,233,255,.16)"; for (let i = 1; i < 4; i++) X.fillRect(x0, y0 + (h * i) / 4, w, 1 * dpr);
  X.fillStyle = "rgba(127,233,255,.45)"; X.fillRect(cx - 0.5 * dpr, y0, 1 * dpr, h);
  const put = (P, col, sz, shape) => { const d = V3.sub(P, pl.pos), fx = V3.dot(d, fh), rx = V3.dot(d, rt), be = Math.atan2(rx, fx), back = Math.abs(be) > Math.PI / 2, xr = clamp(be / (Math.PI / 2), -1, 1), yr = clamp(Math.hypot(fx, rx) / 1600, 0, 1); const x = x0 + 4 * dpr + ((xr + 1) / 2) * (w - 8 * dpr), y = y0 + h - 3 * dpr - yr * (h - 6 * dpr); X.fillStyle = col; if (back) { const sx = xr < 0 ? x0 + 2 * dpr : x0 + w - 2 * dpr; X.beginPath(); X.moveTo(sx, y - sz); X.lineTo(sx + (xr < 0 ? sz : -sz), y); X.lineTo(sx, y + sz); X.fill(); return; } if (shape === "d") { X.beginPath(); X.moveTo(x, y - sz); X.lineTo(x + sz, y); X.lineTo(x, y + sz); X.lineTo(x - sz, y); X.closePath(); X.fill(); } else X.fillRect(x - sz / 2, y - sz / 2, sz, sz); };
  for (const e of g.eb) if (e.hp && e.life > 0) put([e.x, e.y, e.z], MAG, 3 * dpr);
  for (const kt of g.kits || []) put([kt.x, kt.y, kt.z], KIT, 3.5 * dpr);
  if (!(g.won && g.deadT > 0.5)) put([g.boss.x, g.boss.y, g.boss.z], GOLD, 4.5 * dpr, "d");
  X.restore();
}

const INK = "#05040c", CY = "#7fe9ff", CYL = "#c8feff", GOLD = "#ffc35a", CREAM = "#fff6dc", RED = "#ff4d6d", MAG = "#ff5fae", MAGD = "#c23a80", TICK = "#c9c3ff", TRACK = "rgba(201,195,255,.45)", KIT = "#3dff9a";
// 탄창 · 장전 시간 — 게임(BossFight MAG · RELOAD)이 g.magN · g.reloadMax 로 넘김(11/20 운영자 "총알은 왜 반밖에 장전 안 돼": 60 으로 나눠 36발이 60%로 보였음)
const MAGN = 36, RLD = 0.8;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function drawHud(X, g, R, { dw, dh, dpr = 1, phone = false }) {
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.clearRect(0, 0, dw, dh);
  if (!g || !R || !R.iw) return;
  drawRadar(X, g, { dw, dh, dpr, phone, ox: g.ckOff ? g.ckOff[0] : 0, oy: g.ckOff ? g.ckOff[1] : 0 });
  const k = dpr * (phone ? 1.05 : 1.25), CX = dw / 2, CYY = dh / 2, t = g.t, pl = g.p, PXd = R.PX; // 낮은 해상도 → 기기 픽셀
  const cam = R.cam;
  const line = (x0, y0, x1, y1, col, w) => { X.lineCap = "round"; X.strokeStyle = INK; X.lineWidth = w + 3 * dpr; X.beginPath(); X.moveTo(x0, y0); X.lineTo(x1, y1); X.stroke(); X.strokeStyle = col; X.lineWidth = w; X.beginPath(); X.moveTo(x0, y0); X.lineTo(x1, y1); X.stroke(); };
  const arc = (cx, cy, r, a0, a1, col, w, ol = true) => { X.lineCap = "butt"; if (ol) { X.strokeStyle = INK; X.lineWidth = w + 3 * dpr; X.beginPath(); X.arc(cx, cy, r, a0, a1); X.stroke(); } X.strokeStyle = col; X.lineWidth = w; X.beginPath(); X.arc(cx, cy, r, a0, a1); X.stroke(); };
  const text = (s, x, y, size, col) => { X.font = `900 ${size}px Pretendard, sans-serif`; X.textAlign = "center"; X.textBaseline = "middle"; X.lineJoin = "round"; X.strokeStyle = INK; X.lineWidth = Math.max(3 * dpr, size / 6); X.strokeText(s, x, y); X.fillStyle = col; X.fillText(s, x, y); };
  // 세계 → 기기 픽셀(화면 안이면 [x,y,z])
  const toScr = (P) => { const q = R.proj(P); return q ? [q[0] * PXd, q[1] * PXd, q[2]] : null; };
  // 화면 밖 방향(가장자리 화살용) — 카메라 기준 각
  const dirAng = (P) => { const d = V3.sub(P, cam.C), z = V3.dot(d, cam.F), x = V3.dot(d, cam.Rt), y = -V3.dot(d, cam.Up); return { on: z > 6 && Math.abs((x * R.f) / z) < R.iw / 2 - 8 && Math.abs((y * R.f) / z) < R.ih / 2 - 8, an: Math.atan2(z > 0 ? y : -y, z > 0 ? x : -x) }; };
  const edgeArrow = (an, col, size = 11 * k) => {
    const mx = dw / 2 - 30 * k, my = dh / 2 - 30 * k, c = Math.cos(an), s = Math.sin(an), sc = Math.min(mx / Math.max(1e-6, Math.abs(c)), my / Math.max(1e-6, Math.abs(s))), x = CX + c * sc, y = CYY + s * sc;
    X.save(); X.translate(x, y); X.rotate(an); X.beginPath(); X.moveTo(size, 0); X.lineTo(-size * 0.7, size * 0.75); X.lineTo(-size * 0.3, 0); X.lineTo(-size * 0.7, -size * 0.75); X.closePath(); X.lineJoin = "round"; X.strokeStyle = INK; X.lineWidth = 3 * dpr; X.stroke(); X.fillStyle = col; X.fill(); X.restore();
  };

  // 피해 숫자(세계 자리에서 떠오름)
  for (const e of g.fx) {
    if (e.kind !== "num") continue;
    const q = toScr([e.x, e.y, e.z]); if (!q) continue;
    const kk = 1 - e.life / e.max; if (kk > 0.75 && Math.floor(t * 20) % 2) continue;
    const size = (e.crit ? 34 : e.gold ? 30 : e.gray ? 14 : 18) * dpr * (phone ? 0.85 : 1); // 11/22 치명타(헤드샷) 숫자는 조금 더 크게
    text(String(e.v), q[0] + e.jx * dpr, q[1] - (10 + kk * 26) * dpr, size, e.gold ? GOLD : e.gray ? "#9a96b8" : "#ffffff");
  }
  // 11/22 일식 어뢰 시점(어뢰 뒤 · 블랙홀 앞) — 계기판 · 조준점 · 다가오는 탄 화살은 끄고 어뢰 조준만
  const TV = (g.torpView || 0) > 0.02, TP = g.torp; // 조종석 그림이 숨는 순간(boss3d · 쌍포 겹)과 같이
  // 화면 밖 — 다가오는 탄(나를 스쳐 갈 것) · 수리 키트 · 보스
  if (!g.dead) {
    const near = TV ? [] : g.eb.filter((e) => e.kind !== "mine" && e.kind !== "tentacle").map((e) => { const r = V3.sub([e.x, e.y, e.z], cam.C), v = [e.vx, e.vy, e.vz], vv = V3.dot(v, v) || 1, tt = -V3.dot(r, v) / vv; return { e, d: V3.len(r), ok: tt > 0 && V3.len(V3.add(r, V3.mul(v, tt))) < 60 }; }).filter((o) => o.ok && o.d < 460).sort((a, b) => a.d - b.d).slice(0, 10);
    for (const { e } of near) { const D = dirAng([e.x, e.y, e.z]); if (!D.on) edgeArrow(D.an, MAG, 9 * k); }
    if (!TV) for (const kt of g.kits || []) { const D = dirAng([kt.x, kt.y, kt.z]); if (!D.on) edgeArrow(D.an, KIT, 11 * k); }
    if (!(g.won && g.deadT > 0.5)) { const b = g.boss, D = dirAng([b.x, b.y, b.z]); if (!D.on) edgeArrow(D.an, GOLD, 13 * k); else if (g.lockOn) { const q = toScr([b.x, b.y, b.z]); if (q) { const r = (22 + Math.sin(t * 12) * 2) * k; for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { line(q[0] + sx * r, q[1] + sy * r, q[0] + sx * (r - 9 * k), q[1] + sy * r, GOLD, 2 * dpr); line(q[0] + sx * r, q[1] + sy * r, q[0] + sx * r, q[1] + sy * (r - 9 * k), GOLD, 2 * dpr); } } } }
  }
  // 11/21 3D 판 — 도트 체크무늬 테(움직일 때 깨져 보임) 대신 매끈한 테: 맞음(붉게 짧게) · 레일포 / 노려보기 겨눔(분홍 깜빡 → 잠기면 굵게) · 끌림(보라 줄이 보스 쪽으로 빨려 듦)
  if (g.craft3d && !g.dead && !(g.won && g.deadT > 0.4) && !TV) {
    const b = g.boss, eyeK = g.bossKind === "eye";
    const edge = (col, w, a) => { X.save(); X.globalAlpha = a; X.strokeStyle = col; X.lineWidth = w; X.strokeRect(w / 2, w / 2, dw - w, dh - w); X.restore(); };
    if (g.redT > 0) edge(RED, 5 * dpr, Math.min(1, g.redT / 0.18));
    const rl = !eyeK && b && b.rail && b.rail.t > 0.5 ? b.rail : null, gz = eyeK && b && b.gaze && b.gaze.t > 0.6 ? b.gaze : null;
    const locked = (rl && rl.t <= 0.9) || (gz && gz.t <= 1.0);
    if ((rl || gz) && (locked || Math.floor(t * 8) % 2)) { edge(MAG, (locked ? 6 : 3) * dpr, 0.9); edge("#ffd0e8", 1 * dpr, 0.8); }
    if (eyeK && b && b.pull > 0) {
      const q = toScr([b.x, b.y, b.z]) || [dw / 2, dh / 2];
      X.save(); X.strokeStyle = "rgba(185,166,255,.55)"; X.lineWidth = 1.5 * dpr; X.lineCap = "round";
      for (let i = 0; i < 46; i++) { const an = i * 2.39996, rr = (1 - ((t * 0.9 + i * 0.137) % 1)) * Math.hypot(dw, dh) * 0.55; X.beginPath(); X.moveTo(q[0] + Math.cos(an) * rr, q[1] + Math.sin(an) * rr); X.lineTo(q[0] + Math.cos(an) * (rr - 22 * dpr), q[1] + Math.sin(an) * (rr - 22 * dpr)); X.stroke(); }
      X.restore();
    }
  }
  if (g.dead || (g.won && g.deadT > 0.4) || !pl) return;
  // 11/22 일식 어뢰 시점 — 속도선(빨라질수록 진하게) · 조준(크림 마름모 넷 + 남은 시간 금 고리 + X 칸) · 열린 약점 금 꺾쇠
  if (TV) {
    if (TP && TP.ph === "fly") {
      const vk = clamp(((TP.v || 380) - 380) / 1120, 0, 1), diag = Math.hypot(dw, dh) / 2;
      X.save(); X.lineCap = "round";
      for (let i = 0; i < 30; i++) { const a = i * 2.39996 + (i % 3) * 0.3, ph = (t * (2.2 + (i % 5) * 0.4) * (0.6 + vk) + i * 0.137) % 1, r0 = diag * (0.5 + ph * 0.5), r1 = r0 + diag * (0.05 + 0.12 * ph) * (0.6 + vk); X.strokeStyle = `rgba(255,236,200,${((0.16 + 0.3 * vk) * (1 - ph * 0.5)).toFixed(3)})`; X.lineWidth = (1 + (i % 3)) * dpr; X.beginPath(); X.moveTo(CX + Math.cos(a) * r0, CYY + Math.sin(a) * r0); X.lineTo(CX + Math.cos(a) * r1, CYY + Math.sin(a) * r1); X.stroke(); }
      X.restore();
      const left = clamp(1 - TP.t / 4, 0, 1), rr = 40 * k, col = left < 0.25 && Math.floor(t * 8) % 2 ? RED : GOLD;
      arc(CX, CYY, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left, col, 3 * k);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = CX + dx * 17 * k, y = CYY + dy * 17 * k, s = 4.5 * k; X.beginPath(); X.moveTo(x, y - s); X.lineTo(x + s, y); X.lineTo(x, y + s); X.lineTo(x - s, y); X.closePath(); X.lineJoin = "round"; X.strokeStyle = INK; X.lineWidth = 3 * dpr; X.stroke(); X.fillStyle = CREAM; X.fill(); }
      { const h = 8 * k, y = CYY + rr + 17 * k; X.fillStyle = INK; X.fillRect(CX - h, y - h, h * 2, h * 2); X.strokeStyle = GOLD; X.lineWidth = 1.5 * dpr; X.strokeRect(CX - h + 0.5, y - h + 0.5, h * 2 - 1, h * 2 - 1); X.font = `900 ${11 * k}px Pretendard, sans-serif`; X.textAlign = "center"; X.textBaseline = "middle"; X.fillStyle = CREAM; X.fillText("X", CX, y + 0.5 * dpr); }
    }
    for (const w of g.weakView || []) { const q = toScr(w); if (!q) continue; const r = (22 + Math.sin(t * 10) * 3) * k, a0 = t * 1.6; for (let j = 0; j < 4; j++) { const a = a0 + (j * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), px = -s, py = c; line(q[0] + c * r + px * r * 0.42, q[1] + s * r + py * r * 0.42, q[0] + c * r * 0.7, q[1] + s * r * 0.7, GOLD, 2.5 * dpr); line(q[0] + c * r - px * r * 0.42, q[1] + s * r - py * r * 0.42, q[0] + c * r * 0.7, q[1] + s * r * 0.7, GOLD, 2.5 * dpr); } }
    if (g.hitT > 0) for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) line(CX + sx * 11 * k, CYY + sy * 11 * k, CX + sx * 18 * k, CYY + sy * 18 * k, "#ffffff", 2 * k);
    return;
  }
  // 11/22 위상 회피 — 움직인 쪽 반대로 흐르는 가는 줄(0.35초 · 옆이면 가로로 · 앞뒤면 둘레로) + 처음 0.12초 시안 테
  if (g.phaseFx) {
    const pf = g.phaseFx, kq = clamp(pf.t / 0.35, 0, 1), d = pf.dir || [1, 0, 0], sx = V3.dot(d, cam.Rt), sy = -V3.dot(d, cam.Up), m = Math.hypot(sx, sy), diag = Math.hypot(dw, dh) / 2, fw = V3.dot(d, cam.F) >= 0 ? 1 : -1;
    X.save(); X.lineCap = "round";
    for (let i = 0; i < 28; i++) {
      const r1 = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1), r2 = Math.abs((Math.sin(i * 78.233 + 1.7) * 24634.6345) % 1);
      X.strokeStyle = `rgba(200,254,255,${(0.6 * (1 - kq)).toFixed(3)})`; X.lineWidth = (1 + (i % 3)) * dpr; X.beginPath();
      if (m > 0.3) { const ux = -sx / m, uy = -sy / m, px = r1 * dw, py = r2 * dh; if (Math.hypot(px - CX, py - CYY) < dh * 0.2) continue; const len = (70 + 170 * r2) * dpr * (0.5 + kq), off = kq * 240 * dpr; X.moveTo(px + ux * off, py + uy * off); X.lineTo(px + ux * (off + len), py + uy * (off + len)); }
      else { const a = i * 2.39996, r0 = diag * (0.42 + 0.45 * r1 + fw * kq * 0.25), rl = diag * (0.06 + 0.1 * r2); X.moveTo(CX + Math.cos(a) * r0, CYY + Math.sin(a) * r0); X.lineTo(CX + Math.cos(a) * (r0 + rl), CYY + Math.sin(a) * (r0 + rl)); }
      X.stroke();
    }
    X.restore();
    if (pf.t < 0.12) { X.save(); X.globalAlpha = 1 - pf.t / 0.12; X.strokeStyle = CY; X.lineWidth = 4 * dpr; X.strokeRect(2 * dpr, 2 * dpr, dw - 4 * dpr, dh - 4 * dpr); X.restore(); }
  }
  // 완벽 회피 — 금 테 + 조준점에서 퍼지는 금 고리
  if (g.perfFx) { const kq = clamp(g.perfFx.t / 0.6, 0, 1); X.save(); X.globalAlpha = 1 - kq; X.strokeStyle = GOLD; X.lineWidth = 6 * dpr; X.strokeRect(3 * dpr, 3 * dpr, dw - 6 * dpr, dh - 6 * dpr); X.restore(); if (kq < 1) arc(CX, CYY, (24 + 150 * (1 - (1 - kq) ** 3)) * k, 0, Math.PI * 2, kq < 0.4 ? CREAM : GOLD, Math.max(1, 4 * (1 - kq)) * k); }
  // 부스터 쓰는 동안 — 화면 가장자리 속도선(바깥으로 흐름 · 가운데는 비움)
  const bk = g.boostFx || 0;
  // 11/20 — 가장자리 띠에만 · 22줄 · 계기판 · 위 체력 줄 위로는 안 그음
  if (bk > 0.03) { const diag = Math.hypot(dw, dh) / 2, yTop = 90 * k, yBot = dh - 120 * k; X.save(); X.beginPath(); X.rect(0, yTop, dw, Math.max(0, yBot - yTop)); X.clip(); X.lineCap = "round"; for (let i = 0; i < 22; i++) { const a = i * 2.39996 + (i % 3) * 0.3, ph = (t * (1.7 + (i % 5) * 0.3) + i * 0.137) % 1, r0 = diag * (0.62 + ph * 0.4), r1 = r0 + diag * (0.04 + 0.08 * ph); X.strokeStyle = `rgba(200,254,255,${(0.32 * bk * (1 - ph * 0.5)).toFixed(3)})`; X.lineWidth = (1 + (i % 3)) * dpr; X.beginPath(); X.moveTo(CX + Math.cos(a) * r0, CYY + Math.sin(a) * r0); X.lineTo(CX + Math.cos(a) * r1, CYY + Math.sin(a) * r1); X.stroke(); } X.restore(); }
  // 미사일 표적 — 쏜 순간 노리는 것마다 시안 꺾쇠가 조여듦(0.7초)
  if (g.misLock && t - g.misLock.at < 0.7) { const k2 = (t - g.misLock.at) / 0.7; for (const o of g.misLock.list || []) { const P = o ? [o.x, o.y, o.z] : [g.boss.x, g.boss.y, g.boss.z], q = toScr(P); if (!q) continue; const r = (30 - k2 * 14) * k; for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { line(q[0] + sx * r, q[1] + sy * r, q[0] + sx * (r - 8 * k), q[1] + sy * r, CYL, 2 * dpr); line(q[0] + sx * r, q[1] + sy * r, q[0] + sx * r, q[1] + sy * (r - 8 * k), CYL, 2 * dpr); } } }
  // 과부하 — 화면 양 가장자리에 금빛 갈매기 줄이 맥박치며 위로 흐름
  if (pl.ovT > 0) { const pulse = 0.5 + 0.5 * Math.sin(t * 14), a = Math.min(1, pl.ovT) * (0.55 + 0.45 * pulse); X.strokeStyle = `rgba(255,195,90,${a.toFixed(3)})`; X.lineWidth = 3 * dpr; X.lineCap = "round"; for (const sd of [-1, 1]) { const ex = sd < 0 ? 18 * k : dw - 18 * k; for (let i = 0; i < 7; i++) { const y = ((i / 7 + t * 0.9) % 1) * dh; X.beginPath(); X.moveTo(ex - sd * 10 * k, y + 10 * k); X.lineTo(ex, y); X.lineTo(ex - sd * 10 * k, y - 10 * k); X.stroke(); } } }
  // 조준점 — 네 눈금 + 가운데 점
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) line(CX + dx * 8 * k, CYY + dy * 8 * k, CX + dx * 16 * k, CYY + dy * 16 * k, pl.ctrT > 0 ? GOLD : CY, 2 * k); // 반격 동안 금빛
  X.fillStyle = INK; X.beginPath(); X.arc(CX, CYY, 2.6 * k, 0, 7); X.fill(); X.fillStyle = CYL; X.beginPath(); X.arc(CX, CYY, 1.6 * k, 0, 7); X.fill();
  const MN = g.magN || MAGN, RL = g.reloadMax || RLD;
  const DS = DASH(dw, dh, phone), ov = pl.ovT > 0, am = ov ? 1 : pl.reloadT > 0 ? 1 - pl.reloadT / RL : clamp((pl.ammo ?? MN) / MN, 0, 1), bf = clamp(pl.boostE ?? 1, 0, 1);
  const amCol = ov ? GOLD : pl.reloadT > 0 ? "#ffffff" : am < 0.25 ? GOLD : CYL, bfCol = pl.boostLock ? MAGD : pl.boosting ? "#ffffff" : CYL;
  if (!DS) {
    // 폰 — 조준점 옆 작게
    const len = 34 * k, gp = 24 * k;
    X.fillStyle = TRACK; X.fillRect(CX + gp, CYY - len / 2, Math.max(1, dpr), len); X.fillRect(CX - len / 2, CYY + gp, len, Math.max(1, dpr));
    if (am > 0.01) line(CX + gp, CYY + len / 2, CX + gp, CYY + len / 2 - len * am, amCol, 2.5 * k);
    if (bf > 0.01) line(CX - len / 2, CYY + gp, CX - len / 2 + len * bf, CYY + gp, bfCol, 2.5 * k);
  } else {
    const ox = g.ckOff ? g.ckOff[0] : 0, oy = g.ckOff ? g.ckOff[1] : 0, U = DS.u;
    const keyTag = (ch, x, y) => { const h = 7 * U; X.fillStyle = INK; X.fillRect(x - h, y - h, h * 2, h * 2); X.strokeStyle = TICK; X.lineWidth = 1 * U; X.strokeRect(x - h + 0.5, y - h + 0.5, h * 2 - 1, h * 2 - 1); X.font = `900 ${10 * U}px Pretendard, sans-serif`; X.textAlign = "center"; X.textBaseline = "middle"; X.fillStyle = "#e6efff"; X.fillText(ch, x, y + 0.5 * U); };
    // ── 궁극기 원 — 차오름(금) · 다 차면 깜빡 · 쓰는 동안 남은 시간(시안) · 가운데 일식 그림 ──
    const ux = DS.ult.x + ox, uy = DS.ult.y + oy, ur = DS.ult.r, uf = clamp(g.ult || 0, 0, 1), act = !!g.ultMode || !!g.torp, full = uf >= 1; // 11/22 일식 어뢰 동안 흰 고리
    X.lineCap = "butt"; X.lineWidth = 6 * U;
    for (let s = 0; s < 3; s++) {
      const a0 = -Math.PI / 2 + (s / 3) * Math.PI * 2 + 0.07, a1 = a0 + (Math.PI * 2) / 3 - 0.14, fs = act ? 1 : clamp(uf * 3 - s, 0, 1);
      X.strokeStyle = "rgba(127,233,255,.16)"; X.beginPath(); X.arc(ux, uy, ur - 4 * U, a0, a1); X.stroke();
      if (fs > 0.004) { X.strokeStyle = act ? "#ffffff" : full ? (Math.floor(t * 6) % 2 ? "#ffffff" : GOLD) : fs >= 1 ? GOLD : CY; X.beginPath(); X.arc(ux, uy, ur - 4 * U, a0, a0 + (a1 - a0) * fs); X.stroke(); }
    }
    if (g.segFx) { X.strokeStyle = `rgba(255,246,220,${(1 - g.segFx.t / 0.5).toFixed(3)})`; X.lineWidth = 3 * U; X.beginPath(); X.arc(ux, uy, ur + 4 * U + g.segFx.t * 24 * U, 0, Math.PI * 2); X.stroke(); }
    // 11/22 운영자 "궁극기 아이콘 바꿔라 · 부스터랑 디자인 왜이러냐"(어뢰 + 꼬리 불꽃이 부스터 불꽃과 닮음) → 일식 문장: 검은 달이 해를 가림 · 금 코로나 가시(긴 것 · 짧은 것 번갈아) · 크림 속 코로나 · 크림 광자 테 · 오른쪽 위 「다이아몬드 반지」 빛 알(다 차면 코로나가 천천히 돌고 빛 알이 반짝)
    const on = full || act, s0 = ur * 0.44, rot = on ? t * 0.35 : 0;
    X.save(); X.translate(ux, uy); X.lineJoin = "miter"; X.lineCap = "butt";
    const star = (n, r0, r1, r2, ph) => { X.beginPath(); for (let i = 0; i < n * 2; i++) { const a = ph + (i / (n * 2)) * Math.PI * 2, rr = i % 2 ? r0 : i % 4 === 0 ? r1 : r2; if (i) X.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else X.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } X.closePath(); };
    star(12, s0 * 0.84, s0 * 1.42, s0 * 1.14, rot); X.lineWidth = 3 * U; X.strokeStyle = INK; X.stroke(); X.fillStyle = on ? GOLD : "rgba(255,195,90,.38)"; X.fill();
    star(12, s0 * 0.84, s0 * 1.08, s0 * 0.98, rot + Math.PI / 12); X.fillStyle = on ? "#fff6dc" : "rgba(255,246,220,.32)"; X.fill();
    X.beginPath(); X.arc(0, 0, s0 * 0.8, 0, Math.PI * 2); X.fillStyle = INK; X.fill();
    X.lineWidth = 1.8 * U; X.strokeStyle = on ? "#fff6dc" : "rgba(255,246,220,.45)"; X.beginPath(); X.arc(0, 0, s0 * 0.8, 0, Math.PI * 2); X.stroke();
    X.lineWidth = 1 * U; X.strokeStyle = on ? "rgba(255,195,90,.8)" : "rgba(255,195,90,.3)"; X.beginPath(); X.arc(0, 0, s0 * 0.62, 0, Math.PI * 2); X.stroke();
    { const ba = -0.75, bx = Math.cos(ba) * s0 * 0.8, by = Math.sin(ba) * s0 * 0.8, bs = s0 * (on ? 0.3 + 0.07 * Math.sin(t * 9) : 0.16);
      X.beginPath(); X.moveTo(bx, by - bs); X.lineTo(bx + bs * 0.24, by - bs * 0.24); X.lineTo(bx + bs, by); X.lineTo(bx + bs * 0.24, by + bs * 0.24); X.lineTo(bx, by + bs); X.lineTo(bx - bs * 0.24, by + bs * 0.24); X.lineTo(bx - bs, by); X.lineTo(bx - bs * 0.24, by - bs * 0.24); X.closePath();
      X.lineWidth = 2.2 * U; X.strokeStyle = INK; X.stroke(); X.fillStyle = on ? "#ffffff" : "rgba(255,246,220,.5)"; X.fill(); }
    X.restore();
    keyTag("X", ux, uy + ur + 1 * U);
    // ── Q 미사일 · F 과부하 — 아이콘 칸(쿨이면 어둠이 위에서 내려오고 남은 초) ──
    const icon = (kind, x, y, r, col) => {
      X.fillStyle = col; X.strokeStyle = col; X.lineJoin = "round"; X.lineCap = "round";
      if (kind === "abs") { X.lineWidth = r * 0.24; X.beginPath(); X.arc(x, y, r * 0.8, 0, Math.PI * 2); X.stroke(); for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k / 4) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), px = -sn, py = c; X.beginPath(); X.moveTo(x + c * r * 0.2, y + sn * r * 0.2); X.lineTo(x + c * r * 0.56 + px * r * 0.17, y + sn * r * 0.56 + py * r * 0.17); X.lineTo(x + c * r * 0.56 - px * r * 0.17, y + sn * r * 0.56 - py * r * 0.17); X.closePath(); X.fill(); } }
      else if (kind === "mis") {
        // 11/22 운영자 "Q 스킬 아이콘 바꾸고" — 유도 미사일 둘이 휘는 꼬리를 그리며 위 오른쪽 조준 꺾쇠로 모임(잉크 테 · 밝은 / 그늘 두 톤 · 시안 머리)
        const ready = col !== "rgba(147,166,207,.55)", light = ready ? "#eef4ff" : "#7c86a8", shade = ready ? "#a3b3dc" : "#565f80", acc = ready ? col : "#6d7697";
        X.save(); X.translate(x, y); X.lineCap = "round"; X.lineJoin = "round";
        const bx = r * 0.62, by = -r * 0.62, bs = r * 0.36, bl = r * 0.16;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { X.beginPath(); X.moveTo(bx + sx * bs, by + sy * (bs - bl)); X.lineTo(bx + sx * bs, by + sy * bs); X.lineTo(bx + sx * (bs - bl), by + sy * bs); X.lineWidth = r * 0.2; X.strokeStyle = INK; X.stroke(); X.lineWidth = r * 0.09; X.strokeStyle = ready ? GOLD : acc; X.stroke(); }
        const trail = (x0, y0, cx, cy, x1, y1) => { X.beginPath(); X.moveTo(x0, y0); X.quadraticCurveTo(cx, cy, x1, y1); X.lineWidth = r * 0.2; X.strokeStyle = INK; X.stroke(); X.setLineDash([r * 0.16, r * 0.12]); X.lineWidth = r * 0.08; X.strokeStyle = acc; X.stroke(); X.setLineDash([]); };
        trail(-r * 0.98, r * 0.3, -r * 0.62, -r * 0.4, -r * 0.08, -r * 0.3); trail(-r * 0.45, r * 0.98, r * 0.3, r * 0.78, r * 0.2, r * 0.18);
        const mis = (mx, my, ang, s) => { X.save(); X.translate(mx, my); X.rotate(ang); const q = r * s;
          const body = () => { X.beginPath(); X.moveTo(0, -q); X.quadraticCurveTo(q * 0.36, -q * 0.74, q * 0.3, -q * 0.4); X.lineTo(q * 0.3, q * 0.5); X.lineTo(q * 0.62, q * 0.9); X.lineTo(0, q * 0.78); X.lineTo(-q * 0.62, q * 0.9); X.lineTo(-q * 0.3, q * 0.5); X.lineTo(-q * 0.3, -q * 0.4); X.quadraticCurveTo(-q * 0.36, -q * 0.74, 0, -q); X.closePath(); };
          body(); X.lineWidth = q * 0.34; X.strokeStyle = INK; X.stroke(); body(); X.fillStyle = light; X.fill();
          X.save(); body(); X.clip(); X.fillStyle = shade; X.fillRect(0.02 * q, -q * 1.2, q, q * 2.4); X.fillStyle = acc; X.fillRect(-q, -q * 1.2, q * 2, q * 0.66); X.restore(); X.restore(); };
        mis(-r * 0.02, -r * 0.34, Math.PI * 0.36, 0.5); mis(r * 0.26, r * 0.1, Math.PI * 0.2, 0.46);
        X.restore();
      }
      else if (kind === "phase") {
        // 11/22 위상 회피 문장 — 앞 갈매기(잉크 테 · 밝은 면 / 그늘 면 두 톤) + 뒤로 남는 잔상 갈매기 둘(색 테만) + 끝 반짝 별
        const ready = col !== "rgba(147,166,207,.55)", light = ready ? "#eef4ff" : "#7c86a8", shade = ready ? "#a3b3dc" : "#565f80", acc = ready ? col : "#6d7697";
        const chev = (dx) => { X.beginPath(); X.moveTo(dx - r * 0.5, -r * 0.82); X.lineTo(dx - r * 0.02, -r * 0.82); X.lineTo(dx + r * 0.6, 0); X.lineTo(dx - r * 0.02, r * 0.82); X.lineTo(dx - r * 0.5, r * 0.82); X.lineTo(dx + r * 0.08, 0); X.closePath(); };
        X.save(); X.translate(x, y);
        for (const [dx, a] of [[-r * 0.86, 0.45], [-r * 0.38, 0.8]]) { chev(dx); X.lineWidth = r * 0.2; X.strokeStyle = INK; X.stroke(); X.globalAlpha = a; chev(dx); X.lineWidth = r * 0.09; X.strokeStyle = acc; X.stroke(); X.globalAlpha = 1; }
        const fx = r * 0.22; chev(fx); X.lineWidth = r * 0.24; X.strokeStyle = INK; X.stroke(); chev(fx); X.fillStyle = light; X.fill();
        X.save(); chev(fx); X.clip(); X.fillStyle = shade; X.fillRect(fx - r, 0, r * 2, r); X.fillStyle = acc; X.fillRect(fx - r, -r * 0.1, r * 2, r * 0.13); X.restore();
        if (ready) { const sx = fx + r * 0.72, sy = -r * 0.62, s = r * 0.26; X.beginPath(); X.moveTo(sx, sy - s); X.lineTo(sx + s * 0.28, sy - s * 0.28); X.lineTo(sx + s, sy); X.lineTo(sx + s * 0.28, sy + s * 0.28); X.lineTo(sx, sy + s); X.lineTo(sx - s * 0.28, sy + s * 0.28); X.lineTo(sx - s, sy); X.lineTo(sx - s * 0.28, sy - s * 0.28); X.closePath(); X.lineWidth = r * 0.12; X.strokeStyle = INK; X.stroke(); X.fillStyle = "#fff6dc"; X.fill(); }
        X.restore();
      }
      else if (kind === "misOld") { X.save(); X.translate(x, y); X.rotate(-Math.PI / 4); for (const dx of [-0.42, 0.42]) { X.beginPath(); X.moveTo(dx * r, -r * 0.95); X.lineTo(dx * r + r * 0.16, -r * 0.62); X.lineTo(dx * r + r * 0.16, r * 0.55); X.lineTo(dx * r + r * 0.34, r * 0.9); X.lineTo(dx * r - r * 0.34, r * 0.9); X.lineTo(dx * r - r * 0.16, r * 0.55); X.lineTo(dx * r - r * 0.16, -r * 0.62); X.closePath(); X.fill(); } X.restore(); }
      else { X.lineWidth = r * 0.26; for (const dx of [-0.38, 0.22]) { X.beginPath(); X.moveTo(x + (dx - 0.22) * r, y - r * 0.62); X.lineTo(x + (dx + 0.22) * r, y); X.lineTo(x + (dx - 0.22) * r, y + r * 0.62); X.stroke(); } }
    };
    // 11/22 F 위상 회피 — 2칸(아래 작은 띠 둘 · 차는 중인 칸은 차오른 만큼) · 다 비면 어둠 + 남은 초 · 반격 동안 금 테
    const phN = pl.phN ?? 2;
    [{ key: "Q", cd: pl.misCd, max: 8, ic: "mis" }, { key: "F", cd: phN > 0 ? 0 : pl.phCd, max: g.phCdMax || 4, ic: "phase", n: phN, nf: phN < 2 ? clamp(1 - (pl.phCd || 0) / (g.phCdMax || 4), 0, 1) : 1, on: pl.ctrT > 0 }].forEach((sk, i) => {
      const kp = DS.keys[i], h = DS.ks / 2, x0 = kp.x + ox, y0 = kp.y + oy, ready = !(sk.cd > 0);
      icon(sk.ic, x0, y0, h * 0.62, ready ? (sk.on ? GOLD : CYL) : "rgba(147,166,207,.55)");
      if (!ready) { X.fillStyle = "rgba(5,4,12,.66)"; X.fillRect(x0 - h, y0 - h, DS.ks, DS.ks * clamp(sk.cd / sk.max, 0, 1)); if (sk.max > 1) text(String(Math.ceil(sk.cd)), x0, y0, 17 * U, "#ffffff"); }
      if (sk.n !== undefined) for (let j = 0; j < 2; j++) { const bw = (DS.ks - 14 * U) / 2 - 1.5 * U, bx = x0 - h + 5 * U + j * (bw + 3 * U), by = y0 + h - 5 * U, fill = j < sk.n ? 1 : j === sk.n ? sk.nf : 0; X.fillStyle = INK; X.fillRect(bx - U, by - 2.5 * U, bw + 2 * U, 4 * U); X.fillStyle = "rgba(147,166,207,.35)"; X.fillRect(bx, by - 1.5 * U, bw, 2 * U); if (fill > 0) { X.fillStyle = j < sk.n ? CYL : "rgba(200,254,255,.55)"; X.fillRect(bx, by - 1.5 * U, bw * fill, 2 * U); } }
      if (sk.on) { X.strokeStyle = GOLD; X.lineWidth = 2 * U; X.strokeRect(x0 - h + U, y0 - h + U, DS.ks - 2 * U, DS.ks - 2 * U); }
      keyTag(sk.key, x0 + h - 7 * U, y0 + h - 7 * U - (sk.n !== undefined ? 3 * U : 0));
    });
    // ── 탄(20칸 · 칸마다 3발) · 부스터(띠) — 왼쪽 작은 그림이 이름 대신 ──
    const gx0 = DS.gx0 + ox, gx1 = DS.gx1 + ox, gw = gx1 - gx0, gh = DS.gh, n = 20, cw = gw / n;
    const ga = DS.ga + oy, gb = DS.gb + oy;
    for (let i = 0; i < n; i++) { const lit = i < Math.round(am * n); X.fillStyle = lit ? amCol : "rgba(127,233,255,.12)"; X.fillRect(gx0 + i * cw + U, ga - gh / 2 + U, cw - 2 * U, gh - 2 * U); }
    X.fillStyle = "rgba(127,233,255,.12)"; X.fillRect(gx0 + U, gb - gh / 2 + U, gw - 2 * U, gh - 2 * U);
    if (bf > 0.005) { X.fillStyle = bfCol; X.fillRect(gx0 + U, gb - gh / 2 + U, (gw - 2 * U) * bf, gh - 2 * U); }
    // 이름 대신 그림 — 탄(총알) · 부스터(불꽃)
    const ix = gx0 - 14 * U;
    // 11/22 운영자 "총알 · 부스트 아이콘 바꾸고" — 탄: 가는 에너지 탄 둘(잉크 테 · 흰 심 · 금 탄피 띠) / 부스터: 불꽃(잉크 테 · 흰 심) + 왼쪽 속도 줄 둘
    X.save(); X.lineJoin = "round"; X.lineCap = "round";
    const rnd = (cx) => { X.beginPath(); X.moveTo(cx - 2 * U, ga + 5.5 * U); X.lineTo(cx - 2 * U, ga - 1.5 * U); X.quadraticCurveTo(cx - 2 * U, ga - 5.5 * U, cx, ga - 7 * U); X.quadraticCurveTo(cx + 2 * U, ga - 5.5 * U, cx + 2 * U, ga - 1.5 * U); X.lineTo(cx + 2 * U, ga + 5.5 * U); X.closePath(); };
    for (const dx of [-2.7, 2.7]) { rnd(ix + dx * U); X.lineWidth = 2.2 * U; X.strokeStyle = INK; X.stroke(); rnd(ix + dx * U); X.fillStyle = amCol; X.fill(); X.fillStyle = "#ffffff"; X.fillRect(ix + dx * U - 0.5 * U, ga - 3.5 * U, U, 5 * U); X.fillStyle = GOLD; X.fillRect(ix + dx * U - 2 * U, ga + 3 * U, 4 * U, 2.5 * U); }
    const fl = (s) => { X.beginPath(); X.moveTo(ix + 1 * U, gb - 7 * U * s); X.quadraticCurveTo(ix + 6 * U * s, gb - 1 * U * s, ix + 3.5 * U * s, gb + 4.5 * U * s); X.quadraticCurveTo(ix + 1 * U, gb + 6.5 * U * s, ix - 1.5 * U * s, gb + 4.5 * U * s); X.quadraticCurveTo(ix - 4 * U * s, gb - 1 * U * s, ix + 1 * U, gb - 7 * U * s); X.closePath(); };
    fl(1); X.lineWidth = 2.2 * U; X.strokeStyle = INK; X.stroke(); fl(1); X.fillStyle = bfCol; X.fill(); fl(0.5); X.fillStyle = "#ffffff"; X.fill();
    for (const dy of [-2.5, 1.5]) { X.beginPath(); X.moveTo(ix - 9.5 * U, gb + dy * U); X.lineTo(ix - 5.5 * U, gb + dy * U); X.lineWidth = 2.6 * U; X.strokeStyle = INK; X.stroke(); X.lineWidth = 1.2 * U; X.strokeStyle = bfCol; X.stroke(); }
    X.restore();
    // ── 11/28 내 체력 — 운영자 시안 A 「계기판으로」 그대로(왼쪽 아래 판 · 위 · 사선 · 오른쪽 테 · 리벳 · 「기체」 · 큰 숫자 /100 · 맞은 것 · 사선 열 칸), 계기판과 같이 흔들림 ──
    {
      const s = U, top = dh - 100 * s + oy, bot = dh - 16 * s + oy, x0 = ox, x1 = 392 * s + ox, cut = 44 * s, it = top + 2 * s; // 11/28 운영자 "안보여?" — 판 오른쪽 끝(432)이 가운데 계기판 어깨가 시작하는 자리(425)와 겹쳐 어깨선이 판 모서리에서 삐져나옴 → 392 로 줄여 바닥 띠 33 만큼 띄움
      const hpM = g.hpMaxP || 100, hpV = pl.hp ?? hpM, hf = clamp(hpV / hpM, 0, 1), lowHp = hpV <= hpM * 0.3, hdt = clamp(t - (g._hpT ?? t), 0, 0.1);
      g._hpT = t; if (g._hpL == null || hf > g._hpL) g._hpL = hf; if (hf < (g._hpF ?? hf) - 1e-6) g._hpAt = t; g._hpF = hf; if (t - (g._hpAt ?? -9) > 0.45) g._hpL = Math.max(hf, g._hpL - hdt * 0.35);
      const poly = (pts, col) => { X.fillStyle = col; X.beginPath(); pts.forEach(([px, py], i) => (i ? X.lineTo(px, py) : X.moveTo(px, py))); X.closePath(); X.fill(); };
      poly([[x0 - 40 * s, top], [x1 - cut, top], [x1, top + cut], [x1, bot], [x0 - 40 * s, bot]], "#5a6285");
      poly([[x0 - 40 * s, it], [x1 - cut - 1 * s, it], [x1 - 2 * s, top + cut + 1 * s], [x1 - 2 * s, bot], [x0 - 40 * s, bot]], "rgb(27,30,48)");
      X.fillStyle = "#7c86a8"; X.fillRect(x0 + 8 * s, it + 8 * s, 3 * s, 3 * s); X.fillRect(x0 + 8 * s, bot - 11 * s, 3 * s, 3 * s); X.fillRect(x1 - 56 * s, it + 8 * s, 3 * s, 3 * s);
      const on = lowHp ? "#ff6a8a" : CY, tg = Math.tan((20 * Math.PI) / 180);
      for (let i = 0; i < 10; i++) {
        const f = clamp(hf * 10 - i, 0, 1), l = Math.max(f, clamp(g._hpL * 10 - i, 0, 1)), cw = 19 * s, ch = 18 * s;
        X.save(); X.translate(x0 + 136 * s + i * 23 * s + cw / 2, it + 36 * s + ch / 2); X.transform(1, 0, -tg, 1, 0, 0);
        X.fillStyle = INK; X.fillRect(-cw / 2 - 1 * s, -ch / 2 - 1 * s, cw + 2 * s, ch + 2 * s); X.fillStyle = "rgb(27,30,48)"; X.fillRect(-cw / 2, -ch / 2, cw, ch);
        X.fillStyle = "rgba(127,233,255,.14)"; X.fillRect(-cw / 2, -ch / 2, cw, ch);
        if (l > f) { X.fillStyle = CREAM; X.fillRect(-cw / 2 + cw * f, -ch / 2, cw * (l - f), ch); }
        if (f > 0) { X.fillStyle = on; X.fillRect(-cw / 2, -ch / 2, cw * f, ch); }
        X.restore();
      }
      X.save(); X.textAlign = "left"; X.textBaseline = "alphabetic";
      if ("letterSpacing" in X) X.letterSpacing = (2.64 * s).toFixed(2) + "px";
      X.font = `900 ${11 * s}px Pretendard, sans-serif`; X.fillStyle = "#93a6cf"; X.fillText("기체", x0 + 24 * s, it + 22.5 * s);
      if ("letterSpacing" in X) X.letterSpacing = "0px";
      const hpS = String(Math.ceil(hpV)), yb = it + 62.3 * s; X.font = `900 ${38 * s}px Pretendard, sans-serif`; X.fillStyle = lowHp ? "#ff6a8a" : "#ffffff"; X.fillText(hpS, x0 + 22 * s, yb);
      const nw = X.measureText(hpS).width; X.font = `900 ${13 * s}px Pretendard, sans-serif`; X.fillStyle = "#93a6cf"; X.fillText("/" + hpM, x0 + 22 * s + nw + 3 * s, yb);
      if (g.hurtMsg && t - g.hurtMsg.at < 1.4 && t >= g.hurtMsg.at) { X.font = `900 ${12 * s}px Pretendard, sans-serif`; X.fillStyle = "#ff6a8a"; X.fillText(g.hurtMsg.text, x0 + 132 * s, it + 22.4 * s); }
      X.restore();
    }
  }
  // 맞힘 X — 치명타 부위면 금색 · 조금 크게(11/22)
  if (g.hitT > 0) { const cr = g.critT > 0; for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) line(CX + sx * (cr ? 12 : 11) * k, CYY + sy * (cr ? 12 : 11) * k, CX + sx * (cr ? 21 : 18) * k, CYY + sy * (cr ? 21 : 18) * k, cr ? GOLD : "#ffffff", (cr ? 2.6 : 2) * k); }
  // 11/22 콤보 — 조준점 오른쪽 위: 숫자(맞힐 때 톡 커짐) · 10마다 +10%(최대 +50%) · 단이 오르면 금 고리 · 끊기면 회색으로 떨어지며 사라짐
  { const cb = g.combo || 0, ux = CX + 40 * k, uy = CYY - 30 * k;
    if (cb >= 3) {
      const tier = Math.min(5, Math.floor(cb / (g.comboStep || 10))), pop = 1 + 0.35 * Math.max(0, (g.comboPop || 0) / 0.12), col = tier >= 5 ? GOLD : tier >= 1 ? CREAM : CYL;
      text(String(cb), ux, uy, 17 * k * pop, col);
      // 11/22 운영자 "피격시 나오는 +50% 이딴 거 없애고 · 잡다해" → 보너스 % 글자 · 단 오름 금 고리 뺌(숫자 색만 단을 알려 줌)
    }
    if (g.comboBreak) { const q = g.comboBreak.t / 0.5; X.save(); X.globalAlpha = 1 - q; text(String(g.comboBreak.n), ux, uy + q * 14 * k, 17 * k, "#8a8aa6"); X.restore(); } }
  // 맞은 쪽 — 붉은 호(날아온 방향 · 뒤면 아래)
  if (g.hurtT > 0 && g.hurtDir && (g.hurtT > 0.3 || Math.floor(t * 12) % 2)) {
    const dx = V3.dot(g.hurtDir, cam.Rt), dy = -V3.dot(g.hurtDir, cam.Up), dz = V3.dot(g.hurtDir, cam.F), an = Math.hypot(dx, dy) < 0.08 ? (dz > 0 ? -Math.PI / 2 : Math.PI / 2) : Math.atan2(dy, dx);
    arc(CX, CYY, 66 * k, an - 0.45, an + 0.45, RED, 4 * k);
  }
}
