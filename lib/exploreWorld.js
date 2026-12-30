// 📌 시즌 3 항해(2026-11-07 운영자 시안 합격) — 세계 자료. 서버(lib/explore.js) · 게임 창(app/components/ExploreWindow.js) · 관리 화면이 같이 쓴다(DB · DOM 의존 없음).
//    좌표 단위는 칸(그림 1칸 = 화면 3px). 그림은 public/explore(.claude/mockups/season3/_port_explore.mjs 가 굽는다 — 시안과 같은 코드)
//    📌 비용은 거리 그대로가 아니라 손으로 — 처음은 1~2칸(출석 한 번으로 움직이게), 멀수록 3~4칸. 떠도는 행성 자리 A 기준 전부 들르는 최소 연료 37칸(합의한 약 40칸)
//    📌 떠도는 행성은 매주 월요일 자리를 옮긴다(모두 같은 자리 · 타고 있으면 같이 간다). 유성 무덤은 떠도는 행성에서만 가는 막다른 곳이라 자리마다 이어 둔다

// 📌 2026-11-07 운영자 "맵도 좀 넓혀보고" → "좀더 넓혀도 돼" — 시안 좌표(880 × 610)를 2배로 벌렸다(행성 크기 · 항로 연료는 그대로, 사이만 넓어짐)
export const MAP_SCALE = 2;
const sc = (v) => Math.round(v * MAP_SCALE);
export const EXPLORE_W = sc(880);
export const EXPLORE_H = sc(610);
export const START_NODE = "base";
export const ROGUE_NODE = "rogue";
export const LAST_NODE = "horizon";

export const EXPLORE_NODES = [
  { key: "base", name: "초승 정거장", x: 96, y: 486, r: 18 },
  { key: "obs", name: "버려진 관측소", x: 236, y: 530, r: 17 },
  { key: "gem", name: "보석 소행성대", x: 206, y: 376, r: 16 },
  { key: "rogue", name: "떠도는 행성", x: 372, y: 446, r: 19 },
  { key: "moons", name: "일곱 달 궤도", x: 186, y: 206, r: 18 },
  { key: "dawn", name: "여명의 운해", x: 416, y: 306, r: 20 },
  { key: "meteor", name: "유성 무덤", x: 552, y: 472, r: 17 },
  { key: "eclipse", name: "검은 태양", x: 366, y: 100, r: 17 },
  { key: "crystal", name: "결정 위성", x: 640, y: 356, r: 17 },
  { key: "lens", name: "중력 렌즈", x: 572, y: 150, r: 16 },
  { key: "swirl", name: "암흑 소용돌이", x: 780, y: 262, r: 18 },
  { key: "horizon", name: "사건의 지평선", x: 790, y: 84, r: 18 },
].map((n) => ({ ...n, x: sc(n.x), y: sc(n.y) }));
export const NODE_KEYS = EXPLORE_NODES.map((n) => n.key);
export const NODE_NAME = Object.fromEntries(EXPLORE_NODES.map((n) => [n.key, n.name]));

// 떠도는 행성과 이어지지 않는 고정 항로 [가, 나, 연료]
export const FIXED_EDGES = [
  ["base", "obs", 1], ["base", "gem", 2], ["obs", "gem", 2], ["gem", "moons", 3],
  ["moons", "dawn", 4], ["moons", "eclipse", 3], ["dawn", "eclipse", 4], ["dawn", "crystal", 4],
  ["eclipse", "lens", 4], ["crystal", "lens", 4], ["crystal", "swirl", 3], ["lens", "swirl", 3],
  ["lens", "horizon", 4], ["swirl", "horizon", 4],
  // 📌 11/8 운영자 "점선 없앴으니까 좀 더 다양한 루트를 만들어" → 안(.claude/mockups/season3/exploreroutes2.mjs) "넣어".
  //    그 뒤 "원래 구조 안 이랬지 않아..?" — 보석 소행성대–여명의 운해 · 버려진 관측소–유성 무덤은 떠도는 행성(자리 A) 길과 겹쳐 두 줄로 보여 뺐다(넷만).
  //    유성 무덤은 결정 위성 길로 막다른 곳이 아니다
  ["dawn", "lens", 3], ["base", "moons", 4], ["meteor", "crystal", 3], ["crystal", "horizon", 4],
];
// 떠도는 행성 자리 — 주마다 차례로. links: [이어진 곳, 연료]
export const ROGUE_SPOTS = [
  { x: 372, y: 446, links: [["obs", 2], ["gem", 2], ["dawn", 3], ["meteor", 4]] },
  { x: 668, y: 486, links: [["meteor", 2], ["crystal", 3], ["dawn", 4]] },
  { x: 476, y: 176, links: [["eclipse", 3], ["lens", 3], ["dawn", 3], ["meteor", 4]] },
  { x: 292, y: 318, links: [["gem", 2], ["moons", 3], ["dawn", 2], ["meteor", 4]] },
].map((s) => ({ ...s, x: sc(s.x), y: sc(s.y) }));
// 📌 폰 · 폴드 지도 자리(2026-12-31 운영자 "이대로 만들어" — 끌고 다니는 우주 + 안개). 세로로 긴 우주라 PC 자리를 못 쓴다(아래 = 출발, 위 = 사건의 지평선). 화면이 여기에 배율을 곱한다(app/components/ExplorePhoneMap.js)
//    떠도는 행성은 주마다 옮기는 자리 넷이 ROGUE_SPOTS 와 같은 차례 — 다른 행성 · 이름과 안 겹치게 잰 값
export const PHONE_POS = { horizon: [64, 106], swirl: [206, 112], lens: [84, 226], crystal: [234, 214], meteor: [328, 292], dawn: [186, 330], eclipse: [62, 356], moons: [68, 484], gem: [192, 470], obs: [328, 506], base: [226, 584] };
export const PHONE_ROGUE = [[322, 400], [332, 190], [26, 294], [130, 424]];
export const phonePosOf = (n) => (n.key === ROGUE_NODE ? PHONE_ROGUE[Math.max(0, ROGUE_SPOTS.findIndex((s) => s.x === n.x && s.y === n.y))] : PHONE_POS[n.key] || [n.x / 5, n.y / 2]);

// 관리 화면 기본값 — 첫 도착 합계 XP 60만 · 빙옥 12(운영자 합격 규칙안). 연료 = 출석 +2 · 음성 120분 +1 · 퀘스트 1개 이상 +1 · 하루 최대 4 · 최대 12칸
export const FIRST_DEFAULT = {
  base: { xp: 0, point: 0 },
  obs: { xp: 20000, point: 0 },
  gem: { xp: 20000, point: 0 },
  rogue: { xp: 40000, point: 1 },
  moons: { xp: 40000, point: 1 },
  dawn: { xp: 40000, point: 1 },
  meteor: { xp: 40000, point: 1 },
  eclipse: { xp: 70000, point: 1 },
  crystal: { xp: 70000, point: 1 },
  lens: { xp: 70000, point: 1 },
  swirl: { xp: 90000, point: 1 },
  horizon: { xp: 100000, point: 4 },
};
// 📌 11/15 연료 개편(운영자 "시간 지나면 연료 자동으로 차오르게 · 서버 부스터는 연료 추가 부여" → 규칙안 "이대로 만들어")
//    regenMin 최대 칸보다 적으면 이 분마다 1칸(0 = 끔) · booster 서버 부스터 매일(그날 항해를 처음 열 때) · 하루 최대(dailyMax)와 따로
//    저절로 차는 연료(출석 · 음성 · 퀘스트 · 시간 충전)는 최대 칸(tank)까지만, 받는 연료(시즌 패스 · 부스터 · 탐사 보너스 · 사건)는 FUEL_CAP 까지 넘쳐 쌓인다
//    📌 연료 탱크 업그레이드(11/15 운영자 "연료 담는 통 업그레이드하면 칸 수가 늘어나는 것도" → 시즌 패스 보상 · 빙옥 · 항해 진행 보상 셋 다, 2칸씩 최대 18칸)
//    tankStep 한 단계에 늘어나는 칸 · tankMax 최대 · tankPrices 빙옥 업그레이드 단계별 값(비우면 빙옥 업그레이드 끔 · 모자라면 마지막 값). 회차마다 처음(tank)부터
export const FUEL_DEFAULT = { attend: 2, voice: 1, voiceMin: 120, quest: 1, dailyMax: 4, tank: 12, regenMin: 240, booster: 2, tankStep: 2, tankMax: 18, tankPrices: [5, 10, 20] };
export const FUEL_CAP = 99;
// 📌 11/15 기체(운영자 "색은 사용자가 고를 수 있게 · 프롤로그 후 선택권 · 기체 둘 다 각자의 효과" → "적당한 각자의 버프" · 시안 "ㅇㅋ ㄱ")
//    silver 은빛 날개(항행 시간 −silverTravel%) · shadow 그림자 날개(탐사 XP +shadowXp%). 단점 없음. 바꾸기는 초승 정거장(START_NODE)에서만(처음 고르기는 어디서나)
export const CRAFTS = ["silver", "shadow"];
export const CRAFT_NAME = { silver: "은빛 날개", shadow: "그림자 날개" };
export const CRAFT_DEFAULT = { silverTravel: 15, shadowXp: 10 };
export const TANK_LIMIT = 30;
export const RECORD_NEEDS_DEFAULT = [4, 8, 12];
// 📌 실제 항행 시간(11/7 운영자 "실제 도착 시간 · 기본 모드 · 초고속 모드는 연료 더 들고" → 규칙안 "이대로 진행")
//    기본 = 항로 연료 그대로, 연료 1칸에 minPerFuel 분 · 초고속 = 연료 + hyperExtra 칸, 시간 1/hyperDiv(최소 1분). 관리 › 항해 규칙에서 바꾼다
export const TRAVEL_DEFAULT = { minPerFuel: 50, hyperExtra: 2, hyperDiv: 10 };
export const TRAVEL_MODES = ["base", "hyper"];
// 화면 · 서버가 같은 계산을 쓴다 — { fuel, ms }
export function travelPlan(cost, rules = TRAVEL_DEFAULT, mode = "base") {
  const c = Math.max(0, Number(cost) || 0), r = { ...TRAVEL_DEFAULT, ...(rules || {}) };
  const baseMs = c * r.minPerFuel * 60000;
  if (mode === "hyper") return { fuel: c + r.hyperExtra, ms: Math.max(60000, Math.round(baseMs / Math.max(1, r.hyperDiv) / 60000) * 60000) };
  return { fuel: c, ms: Math.max(60000, baseMs) };
}

// 📌 항로 설정(11/8 운영자 "행성별 드는 연료던지 … 세부적으로 다 설정 가능하게" → 관리 › 항해 「항로」 탭) —
//    { fixed: [{ a, b, cost }], spots: [ [{ to, cost }] × 떠도는 행성 자리 수 ] }. 기본 = 위 표 그대로. 설정은 lib/explore.js normalizeExploreConfig 가 이걸로 고른다
export const ROUTES_DEFAULT = {
  fixed: FIXED_EDGES.map(([a, b, cost]) => ({ a, b, cost })),
  spots: ROGUE_SPOTS.map((s) => s.links.map(([to, cost]) => ({ to, cost }))),
};
export const routeCostOk = (c) => Math.min(12, Math.max(1, Math.floor(Number(c)) || 1));
export function normalizeRoutes(raw) {
  const v = raw && typeof raw === "object" ? raw : null;
  if (!v) return { fixed: ROUTES_DEFAULT.fixed.map((e) => ({ ...e })), spots: ROUTES_DEFAULT.spots.map((l) => l.map((x) => ({ ...x }))) };
  const keys = new Set(NODE_KEYS), seen = new Set(), fixed = [];
  for (const e of Array.isArray(v.fixed) ? v.fixed : []) {
    const a = String(e?.a || ""), b = String(e?.b || "");
    if (!keys.has(a) || !keys.has(b) || a === b || a === ROGUE_NODE || b === ROGUE_NODE) continue;
    const id = [a, b].sort().join("|");
    if (seen.has(id)) continue;
    seen.add(id);
    fixed.push({ a, b, cost: routeCostOk(e.cost) });
  }
  const spots = ROGUE_SPOTS.map((_, i) => {
    const src = Array.isArray(v.spots?.[i]) ? v.spots[i] : ROUTES_DEFAULT.spots[i];
    const s = new Set(), out = [];
    for (const x of src) {
      const to = String(x?.to || "");
      if (!keys.has(to) || to === ROGUE_NODE || s.has(to)) continue;
      s.add(to);
      out.push({ to, cost: routeCostOk(x.cost) });
    }
    return out;
  });
  return { fixed, spots };
}
// 그 주의 세계 — 고정 항로 + 그 주 떠도는 행성 자리(routes 를 안 주면 기본 항로)
export function worldOfSpot(spotIndex = 0, routes = ROUTES_DEFAULT) {
  const n = ROGUE_SPOTS.length, i = ((spotIndex % n) + n) % n, spot = ROGUE_SPOTS[i];
  const R = routes || ROUTES_DEFAULT;
  const nodes = EXPLORE_NODES.map((p) => (p.key === ROGUE_NODE ? { ...p, x: spot.x, y: spot.y } : { ...p }));
  const edges = [...(R.fixed || []).map((e) => ({ a: e.a, b: e.b, cost: e.cost })), ...((R.spots || [])[i] || []).map((x) => ({ a: ROGUE_NODE, b: x.to, cost: x.cost }))];
  return { nodes, edges };
}
// 항로 위 한 점 — 시안 그림과 같은 휜 선(t 0~1). a · b 는 { x, y }
export function routePoint(a, b, t) {
  const bow = (b.y - a.y) * 0.12;
  return [a.x + (b.x - a.x) * t + Math.sin(t * Math.PI) * bow, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * (b.x - a.x) * 0.1];
}
