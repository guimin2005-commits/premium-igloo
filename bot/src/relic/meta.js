// 📌 사이트 lib/relic/meta.js 사본(_port_relic.mjs 가 복사) — 여기서 고치지 말 것
// 📌 유물 「사건의 지평선」 이름 · 저장 값 모양만(그림 코드 없이) — 인벤토리 · 레벨 페이지가 부른다. 그림은 lib/relic(index)
//   저장 값(pick): { key: "horizon", core: "void" | "white" | "gold" | "sakura", frame, border, bg, bar: 1 | 2 | 3, icon: 1 | 2 | 3 }
//   icon — 대시보드 카드 단추 아이콘(2026-11-03): 1 궤도 · 2 파편 · 3 렌즈(lib/relic/icons).
//     📌 2026-11-13 운영자 "아이콘 - 기본 삭제" — 0 기본(선 아이콘)은 고를 수 없다. 예전 값 0 · 칸 없음은 1 궤도로 읽는다
//   📌 2026-11-13 설정 남기기 — 입은 값(UserXp.relicPick)과 따로 마지막 설정(relicSaved)을 둔다: 벗거나 다른 카드를 입어도 남고, 다시 입으면 그대로.
//     옷장(relicCloset) — 고른 묶음을 RELIC_CLOSET 칸에 저장(빈 칸 null)
export const RELIC_KEY = "horizon";
export const RELIC_NAME = "사건의 지평선";
export const RELIC_COLOR = "#3fe0d0"; // 유물 등급 색(lib/rarity)
export const CORE_KEYS = ["void", "white", "gold", "sakura"];
export const RELIC_CLOSET = 6;
const clamp3 = (v) => (v === 2 || v === 3 ? v : 1);
// 모르는 값은 기본(보이드 · 1 · 아이콘 궤도)
export const normPick = (p) => ({ key: RELIC_KEY, core: CORE_KEYS.includes(p?.core) ? p.core : "void", frame: clamp3(p?.frame), border: clamp3(p?.border), bg: clamp3(p?.bg), bar: clamp3(p?.bar), icon: clamp3(p?.icon) });
// 옷장 — 늘 RELIC_CLOSET 칸(찬 칸은 normPick · 빈 칸 null)
export const normCloset = (a) => Array.from({ length: RELIC_CLOSET }, (_, i) => (Array.isArray(a) && a[i] && typeof a[i] === "object" ? normPick(a[i]) : null));
// 같은 모습인지(코어 색 · 조각 넷 · 아이콘)
export const samePick = (a, b) => !!a && !!b && ["core", "frame", "border", "bg", "bar", "icon"].every((k) => a[k] === b[k]);
