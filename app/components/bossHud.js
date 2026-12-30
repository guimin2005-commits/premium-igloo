// 📌 보스전 화면 표시 — 매끈한 선(11/17 운영자 "굳이 체력 · 궁극기 게이지 등 다 도트로 해야 하는 이유가 있는지")
//   기기 해상도 겹 캔버스에 그린다(평평한 색 + 또렷한 테 · 흐린 빛 없음). 도트 판(bossFP)의 같은 표시는 g.noHud 로 끈다.
//   조준점 · 남은 탄(오른쪽 세로) · 부스터(아래 가로) · 궁극기 고리 · 맞힘 X · 맞은 쪽 붉은 호 · 피해 숫자 · 화면 밖 화살(보스 · 수리 키트 · 다가오는 탄) · 고정 괄호
//   시안: .claude/mockups/season3/hud2/hud.html ?v=H
import { V3 } from "./bossFP";
import { COCKPIT_RADAR, DASH } from "./bossCockpit";
import { num } from "./bossNum";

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
  if (!g || !R || !R.iw || g.film) return;
  drawRadar(X, g, { dw, dh, dpr, phone, ox: g.ckOff ? g.ckOff[0] : 0, oy: g.ckOff ? g.ckOff[1] : 0 });
  const k = dpr * (phone ? 1.05 : 1.25), CX = dw / 2, CYY = dh / 2, t = g.t, pl = g.p, PXd = R.PX; // 낮은 해상도 → 기기 픽셀
  const cam = R.cam;
  const line = (x0, y0, x1, y1, col, w) => { X.lineCap = "round"; X.strokeStyle = INK; X.lineWidth = w + 3 * dpr; X.beginPath(); X.moveTo(x0, y0); X.lineTo(x1, y1); X.stroke(); X.strokeStyle = col; X.lineWidth = w; X.beginPath(); X.moveTo(x0, y0); X.lineTo(x1, y1); X.stroke(); };
  const arc = (cx, cy, r, a0, a1, col, w, ol = true) => { X.lineCap = "butt"; if (ol) { X.strokeStyle = INK; X.lineWidth = w + 3 * dpr; X.beginPath(); X.arc(cx, cy, r, a0, a1); X.stroke(); } X.strokeStyle = col; X.lineWidth = w; X.beginPath(); X.arc(cx, cy, r, a0, a1); X.stroke(); };
  const text = (s, x, y, size, col) => { if (/^\d+$/.test(s)) { num(X, s, x, y + size * 0.38, size * 0.76, col, 0.5, Math.max(2 * dpr, size / 11)); return; } X.font = `900 ${size}px Pretendard, sans-serif`; X.textAlign = "center"; X.textBaseline = "middle"; X.lineJoin = "round"; X.strokeStyle = INK; X.lineWidth = Math.max(3 * dpr, size / 6); X.strokeText(s, x, y); X.fillStyle = col; X.fillText(s, x, y); };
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
    if (g.pre === "tut" && !TV) for (const e of g.eb) if (e.tut) { const D = dirAng([e.x, e.y, e.z]); if (!D.on) edgeArrow(D.an, GOLD, 13 * k); else { const q = toScr([e.x, e.y, e.z]); if (q) { const r = Math.max(15 * k, Math.min(46 * k, (30 * R.f * PXd) / q[2])); for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { line(q[0] + sx * r, q[1] + sy * r, q[0] + sx * (r - 7 * k), q[1] + sy * r, GOLD, 2 * dpr); line(q[0] + sx * r, q[1] + sy * r, q[0] + sx * r, q[1] + sy * (r - 7 * k), GOLD, 2 * dpr); } } } } // 연습 표적 — 화면 안이면 금 모서리 · 밖이면 화살
    if (!(g.won && g.deadT > 0.5) && !g.pre) { const b = g.boss, D = dirAng([b.x, b.y, b.z]); if (!D.on) edgeArrow(D.an, GOLD, 13 * k); else if (g.lockOn) { const q = toScr([b.x, b.y, b.z]); if (q) { const r = (22 + Math.sin(t * 12) * 2) * k; for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { line(q[0] + sx * r, q[1] + sy * r, q[0] + sx * (r - 9 * k), q[1] + sy * r, GOLD, 2 * dpr); line(q[0] + sx * r, q[1] + sy * r, q[0] + sx * r, q[1] + sy * (r - 9 * k), GOLD, 2 * dpr); } } } }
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
    const keyTag = (ch, x, y, lit = true) => {
      const pl4 = (d) => { X.beginPath(); X.moveTo(x - (15 + d) * U, y - (8 + d) * U); X.lineTo(x + (15 + d) * U, y - (8 + d) * U); X.lineTo(x + (10.5 + d * 0.6) * U, y + (8 + d) * U); X.lineTo(x - (10.5 + d * 0.6) * U, y + (8 + d) * U); X.closePath(); };
      pl4(2); X.fillStyle = INK; X.fill(); pl4(0); X.fillStyle = lit ? "#ddd4dc" : "#3a4163"; X.fill();
      X.save(); pl4(0); X.clip(); X.fillStyle = lit ? "#a79db5" : "#2a3050"; X.fillRect(x - 16 * U, y + 4.6 * U, 32 * U, 5 * U); X.restore();
      num(X, ch, x, y + 5 * U, 11 * U, lit ? "#0b0d1c" : "#8f9ac0", 0.5, 0, 0.19, 0);
    };
    // ── 궁극기 원 — 차오름(금) · 다 차면 깜빡 · 쓰는 동안 남은 시간(시안) · 가운데 일식 그림 ──
    const ux = DS.ult.x + ox, uy = DS.ult.y + oy, ur = DS.ult.r, uf = clamp(g.ult || 0, 0, 1), act = !!g.ultMode || !!g.torp, full = uf >= 1; // 11/22 일식 어뢰 동안 흰 고리
    const on = full || act, flat = (col, f) => { X.fillStyle = col; X.beginPath(); f(); X.fill(); };
    // 둘레 — 24칸(8칸씩 세 묶음)
    X.lineCap = "butt"; X.lineWidth = 5.5 * U;
    for (let i = 0; i < 24; i++) { const g3 = Math.floor(i / 8), a0 = -Math.PI / 2 + (g3 / 3) * Math.PI * 2 + 0.09 + (i % 8) * 0.2395, lit = act || i < Math.floor(uf * 24 + 1e-6);
      X.strokeStyle = act ? "#ffffff" : full ? ((i + Math.floor(t * 12)) % 24 < 3 ? "#ffffff" : GOLD) : lit ? GOLD : "#22304a"; X.beginPath(); X.arc(ux, uy, ur - 4 * U, a0, a0 + 0.185); X.stroke(); }
    if (g.segFx) { X.strokeStyle = `rgba(255,246,220,${(1 - g.segFx.t / 0.5).toFixed(3)})`; X.lineWidth = 3 * U; X.beginPath(); X.arc(ux, uy, ur + 4 * U + g.segFx.t * 24 * U, 0, Math.PI * 2); X.stroke(); }
    X.save(); X.beginPath(); X.arc(ux, uy, ur - 8.5 * U, 0, Math.PI * 2); X.clip(); X.translate(ux, uy);
    const rs = (on ? 16 : 16.5) * U, wob = Math.sin(t * 2.2);
    if (on) {
      // 코로나 — 좌우로 길고 위아래로 짧은 흐름 가닥(실제 개기일식 꼴), 두 겹이 천천히 숨 쉼
      const cor = (list, k2, col) => flat(col, () => { for (const [a, len, w] of list) { const l2 = rs + len * U * k2, ca = Math.cos(a), sa = Math.sin(a), P2 = (q, d) => [ca * q - sa * d, sa * q + ca * d], w2 = w * U; X.moveTo(...P2(rs * 0.72, -w2)); X.quadraticCurveTo(...P2(rs * 1.18, -w2 * 0.62), ...P2(l2, w2 * 0.25)); X.quadraticCurveTo(...P2(rs * 1.12, w2 * 0.75), ...P2(rs * 0.72, w2)); X.closePath(); } });
      const A = []; for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2, e2 = Math.abs(Math.cos(a)) ** 1.6; A.push([a - 0.42 + Math.sin(i * 5.3) * 0.07, 5 + 16 * e2 * (i % 2 ? 0.62 : 1) + (i % 3) * 1.4, 2.6 + 2.2 * e2]); }
      flat(act ? "#ffcf7a" : "#a85f28", () => X.arc(0, 0, rs + 4.6 * U, 0, 7)); cor(A, 0.95 + 0.05 * wob, act ? "#ffe2a4" : "#d98a34");
      flat(act ? "#fff0cc" : GOLD, () => X.arc(0, 0, rs + 3 * U, 0, 7)); cor(A.map(([a, l, w]) => [a + 0.05, l * 0.5, w * 0.7]), 1 - 0.06 * wob, act ? "#ffffff" : GOLD);
      flat("#fff6dc", () => X.arc(0, 0, rs + 1.8 * U, 0, 7)); flat(INK, () => X.arc(0, 0, rs, 0, 7));
      // 다이아몬드 반지 — 오른쪽 위 빛 알
      const ba = -0.8, bx = Math.cos(ba) * rs, by = Math.sin(ba) * rs, bs = (8 + 1.6 * Math.sin(t * 7)) * U; flat("#ffffff", () => { for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, q = i % 2 ? bs * 0.26 : bs; if (i) X.lineTo(bx + Math.cos(a) * q, by + Math.sin(a) * q); else X.moveTo(bx + q, by); } X.closePath(); });
    } else {
      // 차는 동안 — 달은 가운데(그 위에 퍼센트), 해가 오른쪽 위에서 달 뒤로 들어감
      const off = 1 - uf, sx = off * 19 * U, sy = -off * 15 * U, rm = 23 * U;
      flat("#6e4a26", () => X.arc(sx, sy, rm + 2.6 * U, 0, 7)); flat("#d99a44", () => X.arc(sx, sy, rm, 0, 7)); flat("#ffc35a", () => X.arc(sx + 2 * U, sy - 2 * U, rm * 0.82, 0, 7));
      flat(INK, () => X.arc(0, 0, rm + 1.8 * U, 0, 7)); flat("#141b36", () => X.arc(0, 0, rm, 0, 7)); X.strokeStyle = "#46527c"; X.lineWidth = 1.4 * U; X.beginPath(); X.arc(0, 0, rm - 0.7 * U, 0, Math.PI * 2); X.stroke();
      num(X, String(Math.floor(uf * 100)), 0, 10.5 * U, 21 * U, "#ffffff", 0.5, 0, 0.17);
    }
    X.restore();
    keyTag("X", ux, uy + ur + 3 * U, on);
    const icon1 = (kind, x, y, r, col) => {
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
    const phN = pl.phN ?? 2, rel = pl.reloadT > 0 && !ov, SK = 0.36, TILT = 0.055;
    // 판자리 — side 1 = 왼쪽(원점 왼쪽 끝) · -1 = 오른쪽(원점 오른쪽 끝), 안쪽으로 갈수록 살짝 올라감. 안의 좌표는 1 = u
    const side = (sd, f) => { X.save(); X.transform(U, -sd * TILT * U, 0, U, (sd > 0 ? 0 : dw) + ox, dh + oy); f(); X.restore(); };
    const slab = (a, y0, w, hh, col) => { const k2 = hh * SK; X.fillStyle = col; X.beginPath(); X.moveTo(a + k2, y0); X.lineTo(a + w + k2, y0); X.lineTo(a + w, y0 + hh); X.lineTo(a, y0 + hh); X.closePath(); X.fill(); };
    const bar = (a, y0, w, hh, n, gp, val, lag, col, lagCol = RED) => { slab(a - 3, y0 - 3, w + 6, hh + 6, INK); const cw = (w - gp * (n - 1)) / n; for (let i = 0; i < n; i++) { const x0 = a + i * (cw + gp), fv = clamp(val * n - i, 0, 1), lv = Math.max(fv, clamp(lag * n - i, 0, 1)); slab(x0, y0, cw, hh, "#2c3757"); if (lv > fv) slab(x0 + cw * fv, y0, cw * (lv - fv), hh, lagCol); if (fv > 0) slab(x0, y0, cw * fv, hh, col); } };
    const word = (str, a, y, size, col, al = "left") => { X.font = `900 ${size}px Pretendard, sans-serif`; X.textAlign = al; X.textBaseline = "alphabetic"; X.lineJoin = "round"; X.strokeStyle = INK; X.lineWidth = 6; X.strokeText(str, a, y); X.fillStyle = col; X.fillText(str, a, y); };
    // ── 왼쪽 — 체력 숫자 · 큰 칸 열 · 부스터 가는 줄 ──
    {
      const hpM = g.hpMaxP || 100, hpV = pl.hp ?? hpM, hf = clamp(hpV / hpM, 0, 1), lowHp = hpV <= hpM * 0.3, hdt = clamp(t - (g._hpT ?? t), 0, 0.1);
      g._hpT = t; if (g._hpL == null || hf > g._hpL) g._hpL = hf; if (hf < (g._hpF ?? hf) - 1e-6) g._hpAt = t; g._hpF = hf; if (t - (g._hpAt ?? -9) > 0.45) g._hpL = Math.max(hf, g._hpL - hdt * 0.35);
      side(1, () => {
        const nw = num(X, String(Math.ceil(hpV)), 58, -82, 34, lowHp ? "#ff6a8a" : "#ffffff", 0, 4); num(X, String(hpM), 58 + nw + 22, -82, 17, "#e3e9fb", 0, 3.6);
        X.strokeStyle = INK; X.lineWidth = 9; X.beginPath(); X.moveTo(58 + nw + 11, -81); X.lineTo(58 + nw + 18, -101); X.stroke(); X.strokeStyle = "#e3e9fb"; X.lineWidth = 2.6; X.stroke();
        if (g.hurtMsg && t - g.hurtMsg.at < 1.4 && t >= g.hurtMsg.at) word(g.hurtMsg.text, 372, -84, 16, "#ff6a8a", "right");
        bar(48, -72, 316, 22, 10, 4, hf, g._hpL, lowHp ? "#ff5a7a" : "#ffffff", lowHp ? CREAM : RED); // 낮을 땐 남은 칸도 붉으니 잃은 칸은 크림색
        bar(44, -42, 312, 7, 1, 0, bf, 0, pl.boostLock ? MAG : CY);
      });
    }
    // ── 오른쪽 — 스킬 둘 + 큰 탄 숫자 ──
    side(-1, () => {
      // 탄: 큰 숫자 / 작은 전체
      // 장전 — 글자 없이 숫자가 0 → 36 으로 차오름(12/24 운영자 "이걸 왜 장전으로 표기해")
      { const lowA = !rel && am < 0.25, lc = ov || lowA ? GOLD : rel ? CY : "#ffffff"; num(X, String(MN), -56, -58, 18, "#e3e9fb", 1, 3.6); X.strokeStyle = INK; X.lineWidth = 9; X.beginPath(); X.moveTo(-105, -57); X.lineTo(-97, -80); X.stroke(); X.strokeStyle = "#e3e9fb"; X.lineWidth = 2.6; X.stroke(); num(X, String(rel ? Math.floor(clamp(am, 0, 1) * MN) : Math.max(0, Math.ceil(pl.ammo ?? MN))), -108, -58, 40, lc, 1, 4.4); bar(-166, -42, 106, 7, 12, 2, am, 0, lc); }
      [{ key: "Q", cd: pl.misCd, max: 8, ic: "mis" }, { key: "F", cd: phN > 0 ? 0 : pl.phCd, max: g.phCdMax || 4, ic: "phase", n: phN, nf: phN < 2 ? clamp(1 - (pl.phCd || 0) / (g.phCdMax || 4), 0, 1) : 1, on: pl.ctrT > 0 }].forEach((sk, i) => {
        const a = -340 + i * 74, w = 60, hh = 50, y0 = -104, ready = !(sk.cd > 0), k2 = hh * SK, mx = a + w / 2 + k2 / 2, my = y0 + hh / 2;
        slab(a - 3, y0 - 3, w + 6, hh + 6, INK); slab(a, y0, w, hh, ready ? "#26315a" : "#12172e");
        if (ready) { slab(a, y0 + hh - 4, w, 4, sk.on ? GOLD : CY); }
        else { const f = clamp(1 - sk.cd / sk.max, 0, 1); slab(a, y0 + hh * (1 - f), w, hh * f, "#34406c"); }
        X.globalAlpha = ready ? 1 : 0.22; icon1(sk.ic, mx, my - 1, 18, ready ? (sk.on ? GOLD : CYL) : "rgba(147,166,207,.55)"); X.globalAlpha = 1;
        if (!ready) num(X, String(Math.ceil(sk.cd)), mx, my + 14, 28, "#ffffff", 0.5, 2.6);
        if (sk.n !== undefined) for (let j = 0; j < 2; j++) { const f = j < sk.n ? 1 : j === sk.n ? sk.nf : 0; slab(a + k2 + 2 + j * 28, y0 - 11, 24, 5, INK); if (f > 0) slab(a + k2 + 2 + j * 28, y0 - 11, 24 * f, 5, j < sk.n ? "#ffffff" : "#8fa3cc"); }
        // 키 — 기운 작은 판
        const kx = a + w / 2 - 14; slab(kx - 3, -46, 30, 20, INK); slab(kx - 0.6, -44, 26, 16, ready ? "#eef2ff" : "#39446c"); num(X, sk.key, kx + 15, -30.5, 11, ready ? "#0b0d1c" : "#aebbdc", 0.5, 0, 0.19, 0);
      });
    });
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
