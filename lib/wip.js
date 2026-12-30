// 📌 본 사이트에 아직 안 여는 기능 — 2026-11-28 운영자 "본 사이트 빌드 예정 · 펫, 업적은 안 보이게 처리(추후 추가 예정) · 시즌3 항해도 모두 보이지 않게".
//    테스트 사이트(이 PC 빌드 — localhost)에서는 그대로 보이고, 본 사이트(Vercel 빌드)에서만 꺼진다.
//    값은 빌드할 때 정해져 화면 · 서버 코드에 박힌다(next.config.ts env SHOW_WIP). 이 PC에서 본 사이트처럼 숨겨 보려면 LIVE_CHECK=1 로 빌드.
//    본 사이트에 열 때는 그 기능 줄을 true 로 바꾼다.
//    · 펫     — 카드 위 펫 · 인벤토리 「펫」 탭 · 펫 체험 칸 · /api/xp/pet (lib/pets pickPet 이 낀 펫을 비운다)
//    · 업적   — lib/achievements ACHIEVEMENTS_ON(업적 칸 · 창 · 알림 · /api/xp/achievements)
//    · 항해   — LEVEL 「항해」 입구 · PC 우주 바탕(lv-space) · 미리 켜기(app/layout.tsx) · /api/explore/** (관리자 시험판 포함)
//    관리 화면(업적 · 세션 › 항해)은 설정용이라 그대로 둔다
const SHOW_WIP = process.env.SHOW_WIP === "1";

export const PETS_ON = SHOW_WIP;
export const ACHIEVEMENTS_LIVE = true; // 2026-12-20 본 사이트 공개 — 12월 20일 업데이트 안내에 업적 시스템이 실림
export const EXPLORE_ON = true; // 2027-01-01 0시 시즌 3 새 판
// 📌 2026-12-25 인벤토리 · 강화 · 업적 창과 랭킹 「출석」 — 본 사이트는 시즌 3 시작(2027-01-01 0시)에 저절로 새 화면(app/components/useSeason3Look.js). true 면 지금부터 새 화면
export const SEASON3_LOOK = SHOW_WIP;
// 📌 2026-12-26 홈 새 첫 화면(app/components/HomeFirst.tsx) — 운영자 「2번으로 정해」. 본 사이트에 올릴 때 true 로(그 전까지 본 사이트는 예전 첫 화면)
export const HOME_NEW = true; // 2027-01-01 0시 시즌 3 새 판
