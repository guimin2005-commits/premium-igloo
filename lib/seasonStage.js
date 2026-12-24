// 📌 ARCTIC 시즌 탭 「세트 무대」(2026-12-25 운영자 "세트 무대" → "이대로 만들기") — 세트마다 제 무대 그림 · 제목 글자가 있다.
//    무대는 세트 구성의 카드 배경(scene) 키로 찾는다 — 상품 번호에 묶지 않아 세트를 다시 만들어도 그대로 선다. 그림이 없는 세트는 예전처럼 아래 목록에 카드로 선다.
//    그림 public/arctic/stage/ — <key>-pc.png · <key>-ph.png(도트 1칸 = 1px, 화면에서 3배) · title-<key>.webp(운영자가 준 그림을 딴 것. w·h 그림 크기, x·y·cw·ch 그 안의 글자 상자 — 자리는 글자 상자로 잡고 빛은 밖으로 넘친다) · front: 카드 발치를 덮는 앞 구름(dawn-front-*)
//    원본 .claude/mockups/season-stage/(stage.mjs → _wide.cjs → stage-site.mjs · title-cut.mjs)
export const STAGES = {
  sc_eclipse: { key: "eclipse", season: 3, title: { src: "/arctic/stage/title-eclipse.webp", w: 759, h: 644, x: 93, y: 134, cw: 661, ch: 395 }, front: false },
  sc_ecwhale: { key: "dawn", season: 3, title: { src: "/arctic/stage/title-dawn.webp", w: 841, h: 498, x: 75, y: 113, cw: 710, ch: 274 }, front: true },
};
const ORDER = Object.keys(STAGES);

/** 이 상품이 설 무대 — 세트이고 구성에 무대가 있는 카드 배경이 있을 때만. 없으면 null */
export const stageOf = (it) => {
  if (it?.type !== "bundle") return null;
  for (const c of Array.isArray(it.bundleItems) ? it.bundleItems : []) {
    const s = STAGES[c?.cosmeticKeys?.scene || ""];
    if (s) return s;
  }
  return null;
};
/** 무대에 설 세트 — [{ it, stage }] (STAGES 차례 · 같은 무대는 하나만) */
export const stagedSets = (list) => {
  const got = new Map();
  for (const it of list || []) { const s = stageOf(it); if (s && !got.has(s.key)) got.set(s.key, { it, stage: s }); }
  return ORDER.map((k) => got.get(STAGES[k].key)).filter(Boolean);
};
/** 이 시즌에 무대가 있나 — 상품을 받기 전 뼈대 바탕을 고르는 데만 쓴다 */
export const seasonHasStage = (n) => Object.values(STAGES).some((s) => s.season === Number(n));
