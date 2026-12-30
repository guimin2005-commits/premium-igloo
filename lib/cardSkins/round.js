// 📌 카드 밖으로 나온 둥근 테(2026-12-27) — 카드보다 사방 K 칸 큰 둥근 상자의 테 칸을 바깥부터 훑는다. 칸 자리는 카드 왼쪽 위가 (0, 0)
//    R — 바깥 모서리 반지름(칸): 카드 모서리 24px + 밖으로 나온 6px. 2px 칸이면 15, 3px 칸이면 10
//    ⚠️ lib/cardSkins/round.js 와 bot/src/cardSkins/round.js 는 같은 파일이다(DOM · 파일 의존 없음)

// 바깥에서 몇 번째 줄인가(0 = 맨 바깥 · 음수 = 상자 밖)
export const ringAt = (x, y, cw, ch, K, R) => {
  const ex = Math.min(x + K, cw - 1 + K - x), ey = Math.min(y + K, ch - 1 + K - y);
  return ex < R && ey < R ? Math.floor(R - Math.hypot(R - ex - 0.5, R - ey - 0.5) + 0.35) : Math.min(ex, ey);
};

// 테 band 줄만 훑는다 — put(x, y, e, lit). lit: 위 · 왼쪽 반(빛 받는 쪽)
export function roundRing(cw, ch, K, R, band, put) {
  for (let y = -K; y < ch + K; y++) {
    const ey = Math.min(y + K, ch - 1 + K - y);
    for (let x = -K; x < cw + K; x++) {
      if (ey >= band && x + K >= R && x < cw + K - R) { x = cw + K - R - 1; continue; } // 가운데는 건너뛴다
      const e = ringAt(x, y, cw, ch, K, R);
      if (e >= 0 && e < band) put(x, y, e, Math.min(x, y) <= Math.min(cw - 1 - x, ch - 1 - y));
    }
  }
}

// 모서리 판 가운데 — 바깥에서 b 칸 안쪽 줄이 45도에서 지나는 자리(카드 모서리에서 잰 칸)
export const cornerAt = (K, R, b) => R - K - (R - b) * Math.SQRT1_2;
