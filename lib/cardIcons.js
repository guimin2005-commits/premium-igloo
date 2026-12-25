// 📌 카드 단추 아이콘(2026-12-17 운영자 C안 — 꾸미기 「아이콘」 칸, 단추마다 고르기 · 팩 여러 개)
//    대시보드 프로필 카드 아래 단추 넷(인벤토리 · 시즌 패스 · 강화 · 업적)의 아이콘을 바꾼다. 폰 「항해」 단추는 늘 선 아이콘.
//    · 아이템 효과 cardIcon(lib/itemEffects) 의 icon 칸 = 팩 키("xmas1" — 단추 넷 한 벌) 또는 낱개("xmas1:bag" — 그 단추 하나)
//    · 고른 값 UserXp.cardIconPick { bag, star, bolt, trophy } — 칸마다 팩 키(없거나 "" = 기본 선 아이콘). 착용 API app/api/xp/card-icon
//    · 그림 public/card-icons/<팩>/<단추>.png — 96×96 투명 PNG(24칸 × 4배), 화면은 24px pixelated.
//      크리스마스 팩 셋은 「크리스마스 테두리 아이템」 세션이 그린다(원본 .claude/mockups/xmas-event/iconpack3.mjs) — 같은 이름으로 덮어쓰면 끝
//    · 유물을 입으면 유물이 단추를 그린다(고른 아이콘은 그대로 두고 가린다 — 다른 카드 꾸미기와 같다)
//    순수 JS(DB · React 의존 없음) — 사이트 공용. 봇은 모른다(봇 이미지 카드엔 단추가 없다)

export const CARD_ICON_KINDS = [
  { v: "bag", l: "인벤토리" },
  { v: "star", l: "시즌 패스" },
  { v: "bolt", l: "강화" },
  { v: "trophy", l: "업적" },
];
export const CARD_ICON_KIND_OF = Object.fromEntries(CARD_ICON_KINDS.map((k) => [k.v, k]));

// 팩 — l 은 아이템이 없을 때만 쓰는 이름(화면은 아이템 이름이 먼저 — 운영자 2026-10-26 「꾸미기 이름 = 아이템 이름」)
export const ICON_PACKS = [
  // 📌 2026-12-20 운영자 "1번 팩 2번 팩 이렇게 가면 좀 그래 · 바꿔줘" — 그림 성격대로 이름
  { v: "xmas1", l: "산타의 공방" }, // 산타 자루 · 금별 · 엘프 망치 · 황금 종
  { v: "xmas2", l: "성탄 전야" }, // 선물 상자 · 트리 · 촛불 · 메달
  { v: "xmas3", l: "벽난로 앞" }, // 양말 · 리스 · 오너먼트 · 트로피
  // 📌 2026-12-24 시즌 3 — 원본 .claude/mockups/season3/passitems.mjs
  { v: "ec1", l: "해를 삼킨 달" }, // 개기일식 세트 — 주머니 · 검은 해 별 · 번개 · 검은 해 잔
  { v: "ec2", l: "관측대" }, // 시즌 패스 — 가죽 가방 · 나침반 · 놋쇠 망치 · 혼천의
  // 📌 2026-12-25 여명의 운해 세트 — 원본 .claude/mockups/season3-dawn/icons.mjs
  { v: "ec3", l: "아침노을" }, // 보물 상자 · 새벽별 · 구름 번개 · 고래 꼬리 잔
  // 📌 2026-12-25 상점 테마 「신화의 새해」 — 원본 .claude/mockups/base-deco/icons.mjs
  { v: "mygold", l: "여의주" },
  { v: "myaurora", l: "하늘 등불" },
  { v: "myice", l: "얼음 조각" },
  { v: "mycrimson", l: "불씨" },
];
export const ICON_PACK_OF = Object.fromEntries(ICON_PACKS.map((p) => [p.v, p]));

// 관리 화면 고르는 칸 — 팩(한 벌)과 낱개
export const CARD_ICON_OPTIONS = ICON_PACKS.flatMap((p) => [
  { v: p.v, l: p.l, pack: p.v, kind: "" },
  ...CARD_ICON_KINDS.map((k) => ({ v: `${p.v}:${k.v}`, l: `${p.l} ${k.l}`, pack: p.v, kind: k.v })),
]);

export const cardIconArtOf = (pack, kind) => (ICON_PACK_OF[pack] && CARD_ICON_KIND_OF[kind] ? `/card-icons/${pack}/${kind}.png` : "");

// 효과 값 → { pack, kind }("" 이면 한 벌) · 모르는 값은 null
export function parseCardIcon(v) {
  const [pack, kind = ""] = String(v || "").split(":");
  if (!ICON_PACK_OF[pack]) return null;
  if (kind && !CARD_ICON_KIND_OF[kind]) return null;
  return { pack, kind };
}
// 효과 값 → 가진 아이콘 ["xmas1:bag", …](모르는 값은 [])
export function cardIconsOf(v) {
  const p = parseCardIcon(v);
  if (!p) return [];
  return p.kind ? [`${p.pack}:${p.kind}`] : CARD_ICON_KINDS.map((k) => `${p.pack}:${k.v}`);
}
// 효과 문구 이름 — 「크리스마스 1번 팩」 · 「크리스마스 1번 팩 강화」
export function cardIconLabelOf(v) {
  const p = parseCardIcon(v);
  if (!p) return "기본";
  return p.kind ? `${ICON_PACK_OF[p.pack].l} ${CARD_ICON_KIND_OF[p.kind].l}` : ICON_PACK_OF[p.pack].l;
}

// 고른 값 정리 — 가진 것만 남긴 { bag: "xmas1", … }(안 고른 칸 · 더 이상 없는 칸은 뺀다). owned: ["xmas1:bag", …]
export function pickCardIcons(owned, pick) {
  const have = new Set(Array.isArray(owned) ? owned : []);
  const out = {};
  for (const { v } of CARD_ICON_KINDS) {
    const p = String(pick?.[v] || "");
    if (p && have.has(`${p}:${v}`)) out[v] = p;
  }
  return out;
}
// 저장 전 정리 — 아는 팩 키만(가졌는지는 보지 않는다)
export function normCardIconPick(pick) {
  const out = {};
  for (const { v } of CARD_ICON_KINDS) {
    const p = String(pick?.[v] || "");
    if (ICON_PACK_OF[p]) out[v] = p;
  }
  return out;
}
export const sameCardIcons = (a, b) => CARD_ICON_KINDS.every(({ v }) => String(a?.[v] || "") === String(b?.[v] || ""));
