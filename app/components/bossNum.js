"use client";
// 📌 보스전 숫자 — 12/24 운영자 "숫자 표기 너무 구리고 · 많넹" → 글꼴 대신 모서리 깎인 획. PC · 폰 캔버스(num)와 폰 DOM(BossNum)이 같은 획을 씀
const INK = "#05040c";
// 계기 숫자 · 키 글자 — 가로 0 ~ 1 · 세로 0 ~ 1 칸 안의 획(왼쪽 위 · 오른쪽 아래 모서리만 깎음). 오른쪽으로 12도 기울임
const Cq = 0.32, Dq = 0.2;
export const GLYPH = {
  0: [[[Cq, 0], [1, 0], [1, 1 - Dq], [1 - Cq, 1], [0, 1], [0, Dq], [Cq, 0], [1, 0]]],
  1: [[[0, 0.02], [0.55, 0.02], [0.55, 1.08]]],
  2: [[[-0.14, 0], [1, 0], [1, 0.5], [0, 0.5], [0, 1], [1.14, 1]]],
  3: [[[-0.1, 0], [1, 0], [1, 1 - Dq], [1 - Cq, 1], [-0.1, 1]], [[0.2, 0.5], [1, 0.5]]],
  4: [[[0, -0.08], [0, 0.62], [1.14, 0.62]], [[0.78, 0.2], [0.78, 1.08]]],
  5: [[[1.14, 0], [0, 0], [0, 0.47], [1, 0.47], [1, 1 - Dq], [1 - Cq, 1], [-0.14, 1]]],
  6: [[[1.1, 0], [Cq, 0], [0, Dq], [0, 1], [1 - Cq, 1], [1, 1 - Dq], [1, 0.47], [0, 0.47]]],
  7: [[[-0.14, 0], [1, 0], [1, 0.3], [0.42, 1.08]]],
  8: [[[Cq, 0], [1, 0], [1, 0.36], [0.8, 0.49], [1, 0.62], [1, 1 - Dq], [1 - Cq, 1], [0, 1], [0, 0.62], [0.2, 0.49], [0, 0.36], [0, Dq], [Cq, 0], [1, 0]], [[0.2, 0.49], [0.8, 0.49]]],
  9: [[[-0.1, 1], [1 - Cq, 1], [1, 1 - Dq], [1, 0], [Cq, 0], [0, Dq], [0, 0.53], [1, 0.53]]],
  Q: [[[Cq, 0], [1, 0], [1, 1], [0, 1], [0, Dq], [Cq, 0], [1, 0]], [[0.5, 0.55], [1.22, 1.27]]],
  F: [[[1.14, 0], [0, 0], [0, 1.1]], [[0, 0.5], [0.9, 0.5]]],
  X: [[[0, -0.05], [1, 1.05]], [[1, -0.05], [0, 1.05]]],
  R: [[[0, 1.1], [0, 0], [1, 0], [1, 0.55], [0, 0.55]], [[0.45, 0.55], [1.05, 1.08]]],
};
// al 0 왼쪽 · 0.5 가운데 · 1 오른쪽 맞춤, y = 밑줄, h = 높이, ol = 잉크 테 굵기. 폭을 돌려줌
export function num(X, str, x, y, h, col, al = 0, ol = 0, wt = 0.16, sk = 0.2) {
  const lw = h * wt, w = h * 0.46, ch = h - lw, gap = lw + h * 0.14, cs = [...str], cw = (c) => (c === "1" ? w * 0.55 : w), W = cs.reduce((a, c) => a + cw(c) + gap, 0) - gap + lw;
  X.save(); X.translate(x - W * al, y); X.transform(1, 0, -sk, 1, -sk * h * al, 0); X.lineJoin = "miter"; X.miterLimit = 3; X.lineCap = "butt";
  for (const pass of ol ? [1, 0] : [0]) { let px = lw / 2; X.strokeStyle = pass ? INK : col; X.lineWidth = lw + (pass ? ol * 2 : 0); if (pass) X.lineCap = "square"; else X.lineCap = "butt";
    for (const c of cs) { for (const st of GLYPH[c] || []) { X.beginPath(); st.forEach(([a, b], i) => { const gx = px + a * w, gy = -h + lw / 2 + b * ch; if (i) X.lineTo(gx, gy); else X.moveTo(gx, gy); }); X.stroke(); } px += cw(c) + gap; } }
  X.restore(); return W;
}

// DOM 용 — h = 높이(px)
export function BossNum({ v, h, col = "#fff", style }) {
  const lw = h * 0.16, w = h * 0.46, ch = h - lw, gap = lw + h * 0.14, sk = 0.2, cs = [...String(v)], cw = (c) => (c === "1" ? w * 0.55 : w);
  const xs = cs.map((_, i) => lw / 2 + cs.slice(0, i).reduce((a, c) => a + cw(c) + gap, 0)), W = cs.reduce((a, c) => a + cw(c) + gap, 0) - gap + lw + sk * h;
  return (
    <svg width={W} height={h} viewBox={`0 0 ${W} ${h}`} role="img" aria-label={String(v)} style={{ display: "block", overflow: "visible", ...style }}>
      <g transform={`matrix(1 0 ${-sk} 1 ${sk * h} 0)`} fill="none" stroke={col} strokeWidth={lw} strokeLinejoin="miter" strokeMiterlimit="3">
        {cs.map((c, i) => (GLYPH[c] || []).map((st, j) => <polyline key={i + "-" + j} points={st.map(([a, b]) => `${xs[i] + a * w},${lw / 2 + b * ch}`).join(" ")} />))}
      </g>
    </svg>
  );
}
