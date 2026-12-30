// 📌 사이트 lib/relic/meta.js 사본(_port_relic.mjs 가 복사) — 여기서 고치지 말 것
// 📌 유물 「사건의 지평선」 이름 · 저장 값 모양만(그림 코드 없이) — 인벤토리 · 레벨 페이지가 부른다. 그림은 lib/relic(index)
//   저장 값(pick): { key: "horizon", core: "void" | "white" | "gold" | "sakura", frame, border, bg, bar: 1 | 2 | 3, icon: 1 ~ 6, icons: { bag, star, bolt, trophy: 1 ~ 6 } }
//   icons — 대시보드 카드 단추 아이콘, 단추마다 따로(2026-12-30): 1 궤도 · 2 파편 · 3 렌즈 · 4 천체 · 5 탐사 · 6 시공(lib/relic/icons). 읽을 땐 relicIconOf(값, 단추)
//     icon — 예전 값(넷이 한 묶음, 2026-11-03). icons 가 없으면 이 값을 넷에 쓰고, 저장할 땐 인벤토리 단추 값을 적어 둔다
//     📌 2026-11-13 운영자 "아이콘 - 기본 삭제" — 0 기본(선 아이콘)은 고를 수 없다. 예전 값 0 · 칸 없음은 1 궤도로 읽는다
//   📌 2026-11-13 설정 남기기 — 입은 값(UserXp.relicPick)과 따로 마지막 설정(relicSaved)을 둔다: 벗거나 다른 카드를 입어도 남고, 다시 입으면 그대로.
//     옷장(relicCloset) — 고른 묶음을 RELIC_CLOSET 칸에 저장(빈 칸 null)
export const RELIC_KEY = "horizon";
export const RELIC_NAME = "사건의 지평선";
export const RELIC_COLOR = "#3fe0d0"; // 유물 등급 색(lib/rarity)
export const CORE_KEYS = ["void", "white", "gold", "sakura"];
export const RELIC_CLOSET = 6;
const clamp3 = (v) => (v === 2 || v === 3 ? v : 1);
const clamp6 = (v) => (Number.isInteger(v) && v >= 1 && v <= 6 ? v : 1); // 단추 아이콘은 묶음이 여섯
// 카드 단추 넷 — 인벤토리 · 시즌 패스 · 강화 · 업적
export const RELIC_ICON_KINDS = ["bag", "star", "bolt", "trophy"];
export const relicIconOf = (p, kind) => p?.icons?.[kind] || p?.icon || 0;
// 모르는 값은 기본(보이드 · 1 · 아이콘 궤도)
export const normPick = (p) => {
  const icons = Object.fromEntries(RELIC_ICON_KINDS.map((k) => [k, clamp6(relicIconOf(p, k))]));
  return { key: RELIC_KEY, core: CORE_KEYS.includes(p?.core) ? p.core : "void", frame: clamp3(p?.frame), border: clamp3(p?.border), bg: clamp3(p?.bg), bar: clamp3(p?.bar), icon: icons.bag, icons };
};
// 카드 밖으로 나오는 테두리인지(2026-12-27 — 2 렌즈 테 · 3 지평선 잠식). 이러면 카드 상자가 자르지 않고 바탕 · 얇은 테도 비운다(카드 몸은 RelicLayers 가 테두리 모양대로 그린다)
export const relicOut = (p) => !!p && (p.border === 2 || p.border === 3);
// 옷장 — 늘 RELIC_CLOSET 칸(찬 칸은 normPick · 빈 칸 null)
export const normCloset = (a) => Array.from({ length: RELIC_CLOSET }, (_, i) => (Array.isArray(a) && a[i] && typeof a[i] === "object" ? normPick(a[i]) : null));
// 같은 모습인지(코어 색 · 조각 넷 · 아이콘)
export const samePick = (a, b) => !!a && !!b && ["core", "frame", "border", "bg", "bar"].every((k) => a[k] === b[k]) && RELIC_ICON_KINDS.every((k) => relicIconOf(a, k) === relicIconOf(b, k));
