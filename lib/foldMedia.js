// 📌 2026-12-05 펼친 폴더블 가로(갤럭시 Z 폴드 8 · 아이폰 듀오) 판 — JS 에서 쓰는 조건.
//    app/globals.css 의 @custom-variant fold · lg 와 같은 값이다. 하나를 바꾸면 둘 다 바꾼다.
//    FOLD_MQ: 폭 768~1023 · 키 480~767 · 가로가 더 긴 화면. 사이트는 태블릿(md) 판, PC(lg) 판은 .fold-pc 안(LEVEL)만.
//    LG_MQ: LEVEL(.fold-pc) 안에서 Tailwind lg: 가 켜지는 화면(1024 이상 또는 FOLD) — ⚠ LEVEL 본문 밖에서 쓰지 말 것.
//    ⚠ LEVEL 우주 바탕(항해)은 여기 말고 예전대로 1024 이상만 — 폰 · 폴더블에서 3D 바탕을 늘 그리지 않는다.
export const FOLD_MQ = "(min-width: 48rem) and (max-width: 63.99rem) and (min-height: 30rem) and (max-height: 47.99rem) and (orientation: landscape)";
export const LG_MQ = `(min-width: 64rem), ${FOLD_MQ}`;

// 📌 2026-12-05 접은 아이폰 듀오(466×590 세로) — 폰 판 그대로, 아래 독 대신 오른쪽 세로 바(globals.css @custom-variant duofold · rail · railr 와 같은 값)
export const DUOFOLD_MQ = "(min-width: 28.125rem) and (max-width: 37.49rem) and (min-height: 31.25rem) and (orientation: portrait)";
const isIos = () => typeof document !== "undefined" && document.documentElement.dataset.os === "ios";
// 📌 2026-12-06 넓은 폴드 — 실제 갤럭시 Z 폴드 8 펼침(4:3 가로, 브라우저 폭 1100 안팎). 안드로이드(html[data-os=android] — app/layout.tsx)만.
//    판은 PC(lg) 그대로, 상단 바 대신 세로 바(왼쪽) · 낮은 화면 창 맞춤만. globals.css rail 변형 · 「넓은 폴드」 블록과 같은 값
export const WIDEFOLD_MQ = "(min-width: 64rem) and (max-width: 79.99rem) and (min-height: 30rem) and (max-height: 56.24rem) and (orientation: landscape)";
const isAndroid = () => typeof document !== "undefined" && document.documentElement.dataset.os === "android";
export const isWideFoldNow = () => typeof window !== "undefined" && isAndroid() && window.matchMedia(WIDEFOLD_MQ).matches;

export const isFoldNow = () => typeof window !== "undefined" && window.matchMedia(FOLD_MQ).matches;
// 세로 바가 있는 화면 — 펼친 폴더블(FOLD) 또는 접은 아이폰 듀오
export const isRailNow = () => typeof window !== "undefined" && (window.matchMedia(FOLD_MQ).matches || (isIos() && window.matchMedia(DUOFOLD_MQ).matches) || isWideFoldNow());
// 바뀌면 cb — 두 조건 다 듣는다(useSyncExternalStore 등)
export const subscribeRail = (cb) => {
  const ms = [window.matchMedia(FOLD_MQ), window.matchMedia(DUOFOLD_MQ), window.matchMedia(WIDEFOLD_MQ)];
  ms.forEach((m) => m.addEventListener("change", cb));
  return () => ms.forEach((m) => m.removeEventListener("change", cb));
};
// 📌 2027-01-01 펼쳐서 세로로 든 폴드 · 세로 태블릿 — LEVEL 은 폰 판 글자 그대로, 카드 왼쪽 · 내용 오른쪽 두 칸(globals.css 「펼친 폴드 두 칸」과 같은 값)
export const SIDE_MQ = "(min-width: 37.5rem) and (max-width: 47.99rem) and (min-height: 37.5rem), (min-width: 48rem) and (max-width: 63.99rem) and (min-height: 48rem)";
export const isSideNow = () => typeof window !== "undefined" && window.matchMedia(SIDE_MQ).matches;
// 📌 2027-01-01 PC 항해(LEVEL 바탕이 우주 · 화면 전체)를 쓰는 화면 — 폭 1024 이상이면서 손가락 화면이 아닌 것. 폴드 · 태블릿은 폭이 1024 를 넘게 잡혀도 전용 배치(창)로
export const DESK_MQ = "(min-width: 1024px) and (pointer: fine), (min-width: 1024px) and (pointer: none), (min-width: 1536px)";
export const isLgNow = () => typeof window !== "undefined" && window.matchMedia(LG_MQ).matches;

// 📌 FOLD 에서는 상단 바가 없고 알림 · 프로필 · 효과음 단추가 세로 바(#site-rail) 안에 있다.
//    그 단추에 매단 창은 아래로 떨어뜨리지 않고 바 옆에 — 폴드(왼쪽 바)는 오른쪽, 듀오(오른쪽 바)는 왼쪽.
//    바 아래쪽 단추(폴드)는 창 아래 끝을 단추 아래 끝에, 위쪽 단추(듀오 — 도구가 바 위)는 창 위 끝을 단추 위 끝에 맞춘다. 화면 끝 12px 은 비운다.
//    ⚠ 2026-12-05 예전엔 늘 아래 끝에 맞춰 듀오에서 알림 · 프로필 창이 화면 위로 넘어갔다. 바 밖 단추면 null(예전 자리 그대로)
export const railPopStyle = (el) => {
  const rail = el?.closest?.("#site-rail");
  if (!rail) return null;
  const b = rail.getBoundingClientRect(), r = el.getBoundingClientRect();
  const vh = window.innerHeight;
  const v = r.top + r.height / 2 < vh / 2
    ? { top: Math.max(12, Math.round(r.top - 6)) }
    : { bottom: Math.max(12, Math.round(vh - r.bottom - 6)) };
  return b.left < window.innerWidth / 2
    ? { position: "fixed", left: Math.round(b.right + 12), ...v, zIndex: 45 }
    : { position: "fixed", right: Math.round(window.innerWidth - b.left + 12), ...v, zIndex: 45 };
};
