"use client";

import { useEffect, useRef } from "react";

// 📌 11/15 기록 탭 「교신」 쪽 무전기(운영자 "무전기지.." → 세 쪽 시안 "이대로 넣어") — 선발대가 남긴 휴대 무전기, 도트 46 × 76.
//    시안 그림 .claude/mockups/season3/recordmock.mjs radio() 와 같은 칸. 화면 글자(CH 번호)만 고른 채널로 바뀐다.
//    캔버스에 1칸 = 1px 로 그리고 CSS 로 정수배 키움(pixelated)
export const RADIO_W = 46;
export const RADIO_H = 76;
const FONT = {
  C: ["111", "100", "100", "100", "111"], H: ["101", "101", "111", "101", "101"], "-": ["000", "000", "111", "000", "000"], "?": ["111", "001", "011", "000", "010"],
  0: ["111", "101", "101", "101", "111"], 1: ["010", "110", "010", "010", "111"], 2: ["111", "001", "111", "100", "111"], 3: ["111", "001", "111", "001", "111"], 4: ["101", "101", "111", "001", "001"],
  5: ["111", "100", "111", "001", "111"], 6: ["111", "100", "111", "101", "111"], 7: ["111", "001", "010", "010", "010"], 8: ["111", "101", "111", "101", "111"], 9: ["111", "101", "111", "001", "111"],
};
const P = { out: "#0b0d1a", b0: "#46528a", b1: "#313a64", b2: "#252c50", b3: "#1a1f3a", met: "#7480b4", bez: "#0e1128", sbg: "#2a1806", s1: "#7a4a14", s2: "#ffc35a", s3: "#fff1c4", knob: "#4b5688", kd: "#283058", kh: "#8e98cc", led: "#ff5a6e", ledh: "#ffd0d6", ptt: "#00bccf", pttd: "#05788a", grill: "#0c0f22" };
const WAVE = [1, 2, 4, 2, 5, 3, 1, 3, 5, 4, 2, 1, 3, 4, 2, 5, 3, 2, 1, 2, 4, 3];

// ch: 두 글자("04" · "??" · "--"). quiet 면 파형 대신 납작한 선(받은 교신 없음)
function paint(ch, quiet) {
  const m = new Map();
  const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < RADIO_W && y < RADIO_H && c) m.set(x + "," + y, c); };
  const box = (x0, y0, w, h, c) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) put(x, y, c); };
  const X = 5, Y = 22, BW = 36, BH = 52;
  // 안테나 — 받침 → 마디 둘(굵기 다름) → 끝 공
  box(8, 17, 8, 5, P.b2); box(8, 17, 8, 1, P.b0); box(15, 17, 1, 5, P.b3);
  for (let y = 4; y < 17; y++) { const seg = y < 10 ? 1 : 2, x0 = y < 10 ? 11 : 10; box(x0, y, seg, 1, y % 4 === 0 ? P.met : y < 10 ? P.b0 : P.b1); if (seg === 2) put(x0 + 1, y, P.b3); }
  box(10, 1, 3, 3, P.b1); put(10, 1, P.met); put(11, 1, P.kh); box(10, 3, 3, 1, P.b3);
  // 채널 손잡이(홈) · 볼륨 손잡이 · 빨간 불
  box(28, 14, 9, 8, P.knob); for (let x = 28; x < 37; x += 2) box(x, 15, 1, 7, P.kd); box(28, 14, 9, 1, P.kh); box(28, 21, 9, 1, P.kd);
  box(19, 18, 5, 4, P.knob); box(19, 18, 5, 1, P.kh); box(23, 18, 1, 4, P.kd);
  box(25, 19, 2, 2, P.led); put(25, 19, P.ledh);
  // 몸통 — 모서리 깎음 · 왼쪽 위 밝게 · 오른쪽 아래 어둡게
  for (let y = Y; y < Y + BH; y++) for (let x = X; x < X + BW; x++) {
    const cx = Math.min(x - X, X + BW - 1 - x), cy = Math.min(y - Y, Y + BH - 1 - y);
    if (cx + cy < 2) continue;
    let c = P.b1;
    if (x - X <= 1 || y - Y <= 1) c = P.b0;
    if (X + BW - 1 - x <= 2) c = X + BW - 1 - x === 0 ? P.b3 : P.b2;
    if (Y + BH - 1 - y <= 1) c = P.b3;
    put(x, y, c);
  }
  // 화면 — 테 · 호박색 바탕 · CH 글자 · 신호 막대 · 파형
  box(9, 26, 28, 18, P.bez); box(10, 27, 26, 16, P.sbg);
  [..."CH" + ch].forEach((g, i) => (FONT[g] || FONT["-"]).forEach((row, j) => [...row].forEach((b, k) => b === "1" && put(12 + i * 4 + k, 29 + j, P.s2))));
  [1, 2, 3, 4].forEach((h, i) => box(28 + i * 2, 33 - h, 1, h, quiet ? P.s1 : i < 3 ? P.s2 : P.s1));
  if (quiet) box(12, 38, 22, 1, P.s1);
  else WAVE.forEach((a, i) => { for (let d = -a; d <= a; d++) { const y = 38 + Math.round(d * 0.6); if (y >= 35 && y <= 41) put(12 + i, y, Math.abs(d) === a ? P.s1 : P.s2); } });
  box(10, 27, 26, 1, "#3a2208"); put(34, 41, P.s3);
  // 스피커 홈 넷 · 버튼 셋 · 배터리 이음 · 나사
  for (let k = 0; k < 4; k++) { const y = 48 + k * 4; box(11, y, 24, 2, P.grill); box(11, y + 2, 24, 1, P.b0); }
  for (let k = 0; k < 3; k++) { const x = 11 + k * 9; box(x, 65, 6, 3, P.knob); box(x, 65, 6, 1, P.kh); box(x, 67, 6, 1, P.kd); }
  box(X + 2, 70, BW - 4, 1, P.b3);
  for (const [x, y] of [[7, 24], [38, 24], [7, 71], [38, 71]]) { put(x, y, P.met); put(x + 1, y + 1, P.b3); }
  // 옆 송신 단추(시안) · 벨트 고리 · 벗겨진 칠
  box(2, 32, 3, 14, P.ptt); box(2, 32, 1, 14, "#7fe9ff"); box(4, 32, 1, 14, P.pttd); box(2, 45, 3, 1, P.pttd);
  box(41, 30, 2, 22, P.b3); box(41, 30, 2, 1, P.b2);
  for (const [x, y] of [[6, 23], [7, 23], [6, 24], [39, 72], [38, 72], [13, 46], [30, 63], [31, 63], [20, 46], [36, 58]]) put(x, y, P.met);
  // 외곽 — 빈 칸 중 채운 칸과 네 방향으로 닿는 칸
  const edge = [];
  for (let y = 0; y < RADIO_H; y++) for (let x = 0; x < RADIO_W; x++) {
    if (m.has(x + "," + y)) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => m.has(x + a + "," + (y + b)))) edge.push([x, y]);
  }
  edge.forEach(([x, y]) => put(x, y, P.out));
  return m;
}

export default function ExploreRadio({ ch = "--", quiet = false, scale = 6, style }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current;
    const g = cv?.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, RADIO_W, RADIO_H);
    for (const [k, c] of paint(ch, quiet)) {
      const [x, y] = k.split(",").map(Number);
      g.fillStyle = c;
      g.fillRect(x, y, 1, 1);
    }
  }, [ch, quiet]);
  return <canvas ref={ref} width={RADIO_W} height={RADIO_H} aria-hidden style={{ display: "block", width: RADIO_W * scale, height: RADIO_H * scale, imageRendering: "pixelated", ...style }} />;
}
