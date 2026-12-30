// 📌 「사건의 지평선」 아이콘 — 대시보드 카드 단추 넷(인벤토리 · 시즌 패스 · 강화 · 업적). 단추마다 묶음을 따로 고른다(2026-12-30 운영자 "개별 아이콘 지정")
//   묶음 1 궤도 · 2 파편 · 3 렌즈(디테일판) · 4 천체 · 5 탐사 · 6 시공. 색은 코어 색을 따른다
//   그림은 미리 구운 한 장(public/relic-icons/<묶음>-<코어>.webp) — 가로 40장 · 세로 가방/별/번개/트로피, 한 칸 48 + 둘레 1. 화면은 넘겨 보여 주기만 한다(그 자리에서 그리면 한 장 최대 30ms)
//   그림을 고치면 .claude/mockups/season3/relicicon5 의 icons2.mjs(1~3) · sets.mjs(4~6) → bake.mjs 로 다시 굽고 ICON_VER 를 올린다
import { RELIC_ICON_KINDS, CORE_KEYS } from "./meta.js";

export const ICON_NAMES = ["", "궤도", "파편", "렌즈", "천체", "탐사", "시공"];
export const ICON_SETS = [1, 2, 3, 4, 5, 6];
export const ICON_FRAMES = 40, ICON_PITCH = 50, ICON_STILL = 8; // 멈춘 그림은 아홉째 장
const ICON_VER = 3;
export const iconSheetOf = (style, core) => `/relic-icons/${ICON_SETS.includes(style) ? style : 1}-${CORE_KEYS.includes(core) ? core : "void"}.webp?v=${ICON_VER}`;
export const iconRowOf = (kind) => Math.max(0, RELIC_ICON_KINDS.indexOf(kind));
