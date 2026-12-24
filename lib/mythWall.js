// 📌 신화의 새해(2026-12-25 운영자 「이대로 만들기」) — ARCTIC 첫 화면 메인 배너 아래와 테마 탭 맨 위에 서는 네 칸 벽(app/arctic/MythWall).
//    세트는 구성의 카드 배경(scene) 키로 찾는다 — 상품 번호에 묶지 않아 세트를 다시 만들어도 그대로 선다. 파는(또는 관리자가 미리 보는) 세트가 없으면 벽도 없다
//    그림 public/arctic/stage/myth-<key>.png(멈춤) · -live.webp(40장 × 90ms) — 222×213칸, 화면에서 3배. 원본 .claude/mockups/base-deco/_port_wall.mjs
export const MYTH_THEME = "myth"; // 이벤트 테마 키(lib/shopThemes) — 전용 탭 ?type=myth
export const MYTH_NAME = "신화의 새해";
const OPEN = Date.parse("2026-12-25T00:00:00+09:00"); // 2026-12-25 운영자 「판매를 걍 오늘부터」
export const mythOpen = () => Date.now() >= OPEN; // 이때부터 상품을 받는 동안 벽 자리를 미리 잡아 둔다(뼈대)
export const MYTH_WALL = [
  { key: "gold", scene: "sc_gold", name: "골드", bg: "#0e0704" },
  { key: "aurora", scene: "sc_aurora", name: "오로라", bg: "#070a1d" },
  { key: "ice", scene: "sc_ice", name: "아이스", bg: "#06080d" },
  { key: "crimson", scene: "sc_crimson", name: "크림슨", bg: "#0d0306" },
];

/** 벽에 설 세트 — [{ it, wall }] (골드 · 오로라 · 아이스 · 크림슨 차례) */
export const mythSets = (list) => MYTH_WALL.flatMap((wall) => {
  const it = (list || []).find((x) => x?.type === "bundle" && x.active !== false && (x.bundleItems || []).some((c) => c?.cosmeticKeys?.scene === wall.scene));
  return it ? [{ it, wall }] : [];
});
