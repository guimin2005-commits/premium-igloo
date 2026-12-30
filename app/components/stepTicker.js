// 📌 늘 도는 작은 움직임(행성 그림 넘기기 · 점선 · 펫 · 깜빡이는 점)을 한 박자에 모은다(2026-12-30 운영자 "사건의 지평선 때문인지 렉") — 이런 CSS 애니메이션은 화면이 바뀔 때마다(320Hz 화면이면 1초에 320번)
//    전부 다시 계산된다. 멈춰 두고 STEP_MS 마다 시간만 옮겨 주면 보이는 그림은 같고 계산은 1초에 18번이면 된다. 레벨 페이지가 켠다
//    CSS 로 멈추라고 한 것(창에 가려진 카드 · 움직임 줄이기)은 그대로 멈춘다
const NAMES = /^(explore-(sheet-|flow$|mk-dash$|bob$)|petBob$|ping$)/;
const STEP_MS = 55; // 그림 한 장이 110ms 안팎 — 그 절반
export function startStepTicker() {
  if (typeof document === "undefined" || !document.getAnimations) return undefined;
  const own = new Map(); // 애니메이션 → 마지막으로 옮긴 때
  const tick = () => {
    if (document.hidden) return;
    const now = performance.now(), seen = new Set();
    for (const a of document.getAnimations()) {
      if (!NAMES.test(a.animationName || "")) continue;
      seen.add(a);
      const last = own.get(a);
      if (last === undefined) { if (a.playState !== "running") continue; a.pause(); }
      own.set(a, now);
      if (last === undefined || getComputedStyle(a.effect.target, a.effect.pseudoElement || null).animationPlayState.startsWith("paused")) continue;
      a.currentTime = (a.currentTime || 0) + Math.min(now - last, 250);
    }
    for (const a of own.keys()) if (!seen.has(a)) own.delete(a);
  };
  const id = setInterval(tick, STEP_MS);
  return () => { clearInterval(id); own.forEach((_, a) => { try { a.play(); } catch {} }); own.clear(); };
}
