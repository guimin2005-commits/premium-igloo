// 📌 항해 행성별 규칙(2026-11-08 운영자 "탐사 말고도 뭘 넣을까 행성별로" → 규칙안 1 기록 조각 · 2 숙련 · 3 특성 · 4 우주 날씨 · 5 정박 인원(지금 있는 사람만) ·
//    7 기념 꾸미기("이미 만들어져 있는 꾸미기로 대체") "이대로" → 시안 "일단 만들고 나중에 수정하자")
//    서버(lib/explore.js)와 항해 창(app/components/ExploreWindow.js)이 같이 쓰는 계산 — 화면은 미리 보여 주기만, 판정은 서버가 다시 한다(DB · DOM 의존 없음)
//    ⚠ 화면 글은 효과 문구만(11/8 "자잘구리하게 적지 말랬지") · 문장 금지, 아이템 효과처럼(11/8 "탐사 보너스가 늘 연료 이딴식으로 말 적지 말라니까") — 확률 · 남은 횟수 · 배수 근거는 화면에 쓰지 않는다
//    📌 11/8 운영자 "행성별 드는 연료던지 행성별로 설정 가능한 거던지 세부적으로 다 설정 가능하게 하나하나" → 관리 › 항해 「행성」 탭.
//       박혀 있던 값은 아래 기본값 표로 옮겼다(그대로 두면 예전과 똑같다). 함수마다 마지막 인자 R = { planets, weather }(normalizeExploreConfig 가 채운 설정 — 화면은 view.planetRules) — 없으면 기본값
import { travelPlan, TRAVEL_DEFAULT, NODE_KEYS, LAST_NODE } from "@/lib/exploreWorld";

const r2 = (n) => Math.round(n * 100) / 100;
const numIn = (v, min, max, def) => {
  const n = Number(v);
  return Number.isFinite(n) ? r2(Math.min(max, Math.max(min, n))) : def;
};
const intIn = (v, min, max, def) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};
// 비우면(null · "") 공통값을 쓰는 칸
const optInt = (v, min, max) => (v === null || v === undefined || v === "" ? null : intIn(v, min, max, null));
const textIn = (v, max, def) => {
  const s = String(v ?? "").trim().slice(0, max);
  return s || def;
};

// ── 2 숙련 — 그 행성 탐사 횟수(ExploreState.scanN)로 5단계. 단계마다 그 행성 「다시 하는 탐사」 XP +10% ──
//    단계 수는 5 고정(숙련 5단계 보상), 단계마다 필요 탐사 수 · XP % 는 행성마다 고칠 수 있다
export const MASTERY_NEEDS = [1, 3, 6, 8, 11]; // 11/8 운영자 "1 3 6 8 11이 낫겠다" — 행성별 설정을 비웠을 때 쓰는 값
export const MASTERY_MAX = MASTERY_NEEDS.length;
export const MASTERY_XP_PCT = 10;
// needs 가 배열이 아니면 기본 단계(.map(masteryOf) 처럼 둘째 인자에 순번이 들어와도 예전과 같게)
export const masteryOf = (n, needs) => (Array.isArray(needs) ? needs : MASTERY_NEEDS).filter((x) => (Number(n) || 0) >= x).length;

// ── 3 특성 — 행성마다 하나(이름 · 효과 문구 + 효과 값). 효과 값은 아래 칸을 행성마다 골라 조합한다 ──
//    xpMul · pointMul 탐사 XP · 빙옥 배수 / weekday · dayMul 그 요일(KST 0 일 ~ 6 토, -1 끔) 탐사 보상 배수 / scanFuel 탐사 시작 연료 / spotsAdd 탐사 지점 보너스 자리 +
//    fuelSure 보너스가 늘 연료 / fragMul 기록 조각 확률 배수 / pointPct · pointAmt 다시 하는 탐사 때 확률로 빙옥 / departFuel · departHyperFuel 이곳에서 떠날 때 연료 ± ·
//    초고속이면 더 ± / departTimePct 떠날 때 항행 시간 % / noHyperIn 초고속으로 들어올 수 없음 / wxPreview 머무는 동안 내일 날씨 보기
export const TRAIT_KNOBS = { xpMul: 1, pointMul: 1, weekday: -1, dayMul: 1, scanFuel: 0, spotsAdd: 0, fuelSure: false, fragMul: 1, pointPct: 0, pointAmt: 1, departFuel: 0, departHyperFuel: 0, departTimePct: 100, noHyperIn: false, wxPreview: false };
const TRAIT_DEFAULT = {
  base: { name: "보급 기지", text: "탐사 보너스 연료 확정", fuelSure: true },
  obs: { name: "먼 관측", text: "내일 날씨 미리 보기", wxPreview: true },
  gem: { name: "빛나는 광맥", text: "탐사 XP 1.5배", xpMul: 1.5 },
  rogue: { name: "표류", text: "출발 항행 시간 -50%", departTimePct: 50 },
  // 11/8 운영자 "1 ㄱ" — 「일곱 번째 달」(7의 배수 날) → 「일곱째 날」 일요일 탐사 보상 2배
  moons: { name: "일곱째 날", text: "일요일 탐사 보상 2배", weekday: 0, dayMul: 2 },
  dawn: { name: "끝나지 않는 새벽", text: "보너스 확률 2배", spotsAdd: 1 },
  meteor: { name: "잔해 수집", text: "탐사 시 확률로 빙옥 +1", pointPct: 25, pointAmt: 1 },
  eclipse: { name: "멈춘 계기", text: "탐사 보상 2배 / 탐사 시 연료 1 소모", xpMul: 2, pointMul: 2, scanFuel: 1 },
  crystal: { name: "비친 하늘", text: "기록 조각 확률 2배", fragMul: 2 },
  lens: { name: "휘어진 빛", text: "출발 초고속 연료 -1", departHyperFuel: -1 },
  swirl: { name: "끌어당김", text: "탐사 XP 2배 / 출발 연료 +1", xpMul: 2, departFuel: 1 },
  horizon: { name: "닫힌 경계", text: "초고속 항행 불가", noHyperIn: true },
};
// 이름 · 효과 문구(예전 이름 그대로 — 화면 · 다른 곳에서 읽던 모양)
export const TRAITS = Object.fromEntries(Object.entries(TRAIT_DEFAULT).map(([k, t]) => [k, { name: t.name, text: t.text }]));
// 유성 무덤 「잔해 수집」 기본 확률(%) — 예전 이름
export const DEBRIS_POINT_PCT = 25;
const normTrait = (raw, def) => {
  const v = raw && typeof raw === "object" ? raw : {};
  const d = { ...TRAIT_KNOBS, ...def };
  const has = (k) => v[k] !== undefined;
  return {
    name: textIn(has("name") ? v.name : d.name, 20, d.name || ""),
    text: textIn(has("text") ? v.text : d.text, 60, d.text || ""),
    xpMul: numIn(has("xpMul") ? v.xpMul : d.xpMul, 0, 10, d.xpMul),
    pointMul: numIn(has("pointMul") ? v.pointMul : d.pointMul, 0, 10, d.pointMul),
    weekday: intIn(has("weekday") ? v.weekday : d.weekday, -1, 6, d.weekday),
    dayMul: numIn(has("dayMul") ? v.dayMul : d.dayMul, 0, 10, d.dayMul),
    scanFuel: intIn(has("scanFuel") ? v.scanFuel : d.scanFuel, 0, 12, d.scanFuel),
    spotsAdd: intIn(has("spotsAdd") ? v.spotsAdd : d.spotsAdd, 0, 2, d.spotsAdd),
    fuelSure: has("fuelSure") ? !!v.fuelSure : !!d.fuelSure,
    fragMul: numIn(has("fragMul") ? v.fragMul : d.fragMul, 0, 10, d.fragMul),
    pointPct: intIn(has("pointPct") ? v.pointPct : d.pointPct, 0, 100, d.pointPct),
    pointAmt: intIn(has("pointAmt") ? v.pointAmt : d.pointAmt, 1, 100, d.pointAmt),
    departFuel: intIn(has("departFuel") ? v.departFuel : d.departFuel, -12, 12, d.departFuel),
    departHyperFuel: intIn(has("departHyperFuel") ? v.departHyperFuel : d.departHyperFuel, -12, 12, d.departHyperFuel),
    departTimePct: intIn(has("departTimePct") ? v.departTimePct : d.departTimePct, 1, 1000, d.departTimePct),
    noHyperIn: has("noHyperIn") ? !!v.noHyperIn : !!d.noHyperIn,
    wxPreview: has("wxPreview") ? !!v.wxPreview : !!d.wxPreview,
  };
};
export const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
// 날짜 글자("YYYY-MM-DD") → 요일 0 일 ~ 6 토(모르면 -1)
export const weekdayOf = (day) => { const t = Date.parse(`${day}T00:00:00Z`); return Number.isFinite(t) ? new Date(t).getUTCDay() : -1; };
// 효과 값 → 효과 문구(관리 화면 「문구 다시 만들기」) — 아이템 효과처럼 짧게, 근거 · 확률은 쓰지 않는다
const mulTxt = (m) => (Number.isInteger(m) ? `${m}배` : `${m}배`);
export function traitText(t) {
  const out = [];
  if (t.xpMul !== 1 && t.pointMul !== 1 && t.xpMul === t.pointMul) out.push(`탐사 보상 ${mulTxt(t.xpMul)}`);
  else {
    if (t.xpMul !== 1) out.push(`탐사 XP ${mulTxt(t.xpMul)}`);
    if (t.pointMul !== 1) out.push(`탐사 빙옥 ${mulTxt(t.pointMul)}`);
  }
  if (t.weekday >= 0 && t.dayMul !== 1) out.push(`${WEEKDAYS[t.weekday]}요일 탐사 보상 ${mulTxt(t.dayMul)}`);
  if (t.scanFuel > 0) out.push(`탐사 시 연료 ${t.scanFuel} 소모`);
  if (t.spotsAdd > 0) out.push(`보너스 확률 ${t.spotsAdd + 1}배`);
  if (t.fuelSure) out.push("탐사 보너스 연료 확정");
  if (t.fragMul !== 1) out.push(`기록 조각 확률 ${mulTxt(t.fragMul)}`);
  if (t.pointPct > 0) out.push(`탐사 시 확률로 빙옥 +${t.pointAmt}`);
  if (t.departFuel) out.push(`출발 연료 ${t.departFuel > 0 ? "+" : ""}${t.departFuel}`);
  if (t.departHyperFuel) out.push(`출발 초고속 연료 ${t.departHyperFuel > 0 ? "+" : ""}${t.departHyperFuel}`);
  if (t.departTimePct !== 100) out.push(`출발 항행 시간 ${t.departTimePct > 100 ? "+" : "-"}${Math.abs(100 - t.departTimePct)}%`);
  if (t.noHyperIn) out.push("초고속 항행 불가");
  if (t.wxPreview) out.push("내일 날씨 미리 보기");
  return out.join(" / ");
}

// ── 1 선발대 기록 조각 기본 — 행성마다 하나. 탐사할 때 확률, 네 번째 시도엔 반드시. 지평선 조각은 나머지를 모은 뒤 ──
export const FRAG_CHANCE = 25;
export const FRAG_PITY = 4;

// ── 행성 한 곳 설정 — 특성 · 날씨 받음 · 기록 조각 · 숙련 · 탐사(비우면 공통값) · 탐사 지점 보너스(비우면 공통값) ──
const planetDefault = (k) => ({
  trait: normTrait(null, TRAIT_DEFAULT[k] || { name: "", text: "" }),
  weather: k !== LAST_NODE,
  frag: { chance: FRAG_CHANCE, pity: FRAG_PITY, afterAll: k === LAST_NODE },
  mastery: { needs: [...MASTERY_NEEDS], xpPct: MASTERY_XP_PCT },
  scan: { xp: null, point: null, dailyMax: null, extraFuel: null, extraPct: null },
  bonus: { spots: 1, xp: null, fuel: null, fuelChance: null },
});
const normNeeds = (v) => {
  if (!Array.isArray(v) || v.length !== MASTERY_MAX) return [...MASTERY_NEEDS];
  const out = [];
  for (const x of v) out.push(Math.max(intIn(x, 1, 9999, 1), (out[out.length - 1] || 0) + 1));
  return out;
};
export function normalizePlanets(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const out = {};
  for (const k of NODE_KEYS) {
    const v = src[k] && typeof src[k] === "object" ? src[k] : {};
    const d = planetDefault(k);
    const f = v.frag && typeof v.frag === "object" ? v.frag : {};
    const m = v.mastery && typeof v.mastery === "object" ? v.mastery : {};
    const s = v.scan && typeof v.scan === "object" ? v.scan : {};
    const b = v.bonus && typeof v.bonus === "object" ? v.bonus : {};
    out[k] = {
      trait: normTrait(v.trait, TRAIT_DEFAULT[k] || { name: "", text: "" }),
      weather: v.weather === undefined ? d.weather : !!v.weather,
      frag: { chance: intIn(f.chance ?? d.frag.chance, 0, 100, d.frag.chance), pity: intIn(f.pity ?? d.frag.pity, 1, 99, d.frag.pity), afterAll: f.afterAll === undefined ? d.frag.afterAll : !!f.afterAll },
      mastery: { needs: m.needs === undefined ? d.mastery.needs : normNeeds(m.needs), xpPct: intIn(m.xpPct ?? d.mastery.xpPct, 0, 1000, d.mastery.xpPct) },
      scan: { xp: optInt(s.xp, 0, 1_000_000_000), point: optInt(s.point, 0, 100), dailyMax: optInt(s.dailyMax, 1, 10), extraFuel: optInt(s.extraFuel, 0, 12), extraPct: optInt(s.extraPct, 0, 100) },
      bonus: { spots: intIn(b.spots ?? 1, 1, 3, 1), xp: optInt(b.xp, 0, 1_000_000_000), fuel: optInt(b.fuel, 0, 12), fuelChance: optInt(b.fuelChance, 0, 100) },
    };
  }
  return out;
}

// ── 4 우주 날씨 — 날마다(KST 0시) 행성 셋에 하나씩. 날짜 글자만으로 정해져 서버 · 화면 · 모두가 같다(사건의 지평선은 빼고) ──
//    📌 11/8 운영자 "이대로 넣어" — 6종(긍정 · 복합 넷 + 부정 둘, 문구는 운영자 표 그대로). 하루에 긍정 · 복합에서 good 곳, 부정에서 bad 곳(기본 2 + 1)
//    종류마다 이름 · 효과 문구 · 사용 + 효과 값(xpMul · pointMul 탐사 배수 / spotsAdd 보너스 자리 + / fragMul 조각 확률 배수 / fragBlock 조각 못 찾음(시도 수도 안 셈) /
//    arriveFuel 이곳으로 올 때 연료 ± / arriveTimePct 올 때 항행 시간 %). group(good | bad)은 종류마다 정해져 있다
export const WX_KNOBS = { xpMul: 1, pointMul: 1, spotsAdd: 0, fragMul: 1, fragBlock: false, arriveFuel: 0, arriveTimePct: 100 };
const WX_DEFAULT = {
  wind: { name: "태양풍", text: "도착 항행 시간 50% 단축", group: "good", arriveTimePct: 50 },
  meteor: { name: "유성우", text: "보너스 획득 확률 2배 증가", group: "good", spotsAdd: 1 },
  calm: { name: "고요", text: "기록 조각 획득 확률 2배 증가", group: "good", fragMul: 2 },
  storm: { name: "자기 폭풍", text: "탐사 XP 2배 (도착 연료 1 추가)", group: "good", xpMul: 2, arriveFuel: 1 },
  fog: { name: "성운 안개", text: "도착 항행 시간 50% 증가", group: "bad", arriveTimePct: 150 },
  jam: { name: "전파 교란", text: "탐사 XP 50% 감소 / 기록 조각 획득 불가", group: "bad", xpMul: 0.5, fragBlock: true },
};
export const WEATHER = Object.fromEntries(Object.entries(WX_DEFAULT).map(([k, w]) => [k, { name: w.name, text: w.text }]));
export const WX_KEYS = Object.keys(WX_DEFAULT);
export const WX_GROUP = Object.fromEntries(Object.entries(WX_DEFAULT).map(([k, w]) => [k, w.group]));
const WX_GOOD = 2, WX_BAD = 1;
export function normalizeWeather(raw) {
  const v = raw && typeof raw === "object" ? raw : {};
  const t = v.types && typeof v.types === "object" ? v.types : {};
  const types = {};
  for (const k of WX_KEYS) {
    const x = t[k] && typeof t[k] === "object" ? t[k] : {};
    const d = { ...WX_KNOBS, ...WX_DEFAULT[k] };
    const has = (q) => x[q] !== undefined;
    types[k] = {
      name: textIn(has("name") ? x.name : d.name, 20, d.name),
      text: textIn(has("text") ? x.text : d.text, 60, d.text),
      group: d.group,
      on: has("on") ? !!x.on : true,
      xpMul: numIn(has("xpMul") ? x.xpMul : d.xpMul, 0, 10, d.xpMul),
      pointMul: numIn(has("pointMul") ? x.pointMul : d.pointMul, 0, 10, d.pointMul),
      spotsAdd: intIn(has("spotsAdd") ? x.spotsAdd : d.spotsAdd, 0, 2, d.spotsAdd),
      fragMul: numIn(has("fragMul") ? x.fragMul : d.fragMul, 0, 10, d.fragMul),
      fragBlock: has("fragBlock") ? !!x.fragBlock : !!d.fragBlock,
      arriveFuel: intIn(has("arriveFuel") ? x.arriveFuel : d.arriveFuel, -12, 12, d.arriveFuel),
      arriveTimePct: intIn(has("arriveTimePct") ? x.arriveTimePct : d.arriveTimePct, 1, 1000, d.arriveTimePct),
    };
  }
  return { good: intIn(v.good ?? WX_GOOD, 0, NODE_KEYS.length, WX_GOOD), bad: intIn(v.bad ?? WX_BAD, 0, NODE_KEYS.length, WX_BAD), types };
}
// 효과 값 → 효과 문구(관리 화면 「값으로 다시 만들기」) — 운영자 표 말투(「50% 단축」 · 「2배 증가」)
export function weatherText(w) {
  const out = [];
  const pct = (m) => Math.round(Math.abs(1 - m) * 100);
  if (w.xpMul !== 1) out.push(w.xpMul < 1 ? `탐사 XP ${pct(w.xpMul)}% 감소` : `탐사 XP ${mulTxt(w.xpMul)}`);
  if (w.pointMul !== 1) out.push(w.pointMul < 1 ? `탐사 빙옥 ${pct(w.pointMul)}% 감소` : `탐사 빙옥 ${mulTxt(w.pointMul)}`);
  if (w.spotsAdd > 0) out.push(`보너스 획득 확률 ${w.spotsAdd + 1}배 증가`);
  if (w.fragBlock) out.push("기록 조각 획득 불가");
  else if (w.fragMul !== 1) out.push(w.fragMul < 1 ? `기록 조각 획득 확률 ${pct(w.fragMul)}% 감소` : `기록 조각 획득 확률 ${mulTxt(w.fragMul)} 증가`);
  if (w.arriveTimePct !== 100) out.push(`도착 항행 시간 ${Math.abs(100 - w.arriveTimePct)}% ${w.arriveTimePct < 100 ? "단축" : "증가"}`);
  if (w.arriveFuel) out.push(`도착 연료 ${Math.abs(w.arriveFuel)} ${w.arriveFuel > 0 ? "추가" : "절약"}`);
  return out.join(" / ");
}

// 기본 규칙(설정이 없을 때) · 행성 · 날씨 꺼내기
export const DEFAULT_RULES = { planets: normalizePlanets(null), weather: normalizeWeather(null) };
const P = (R, k) => R?.planets?.[k] || DEFAULT_RULES.planets[k] || planetDefault(k);
const WX = (R) => R?.weather || DEFAULT_RULES.weather;
export const traitOf = (node, R) => P(R, node).trait;
export const weatherInfo = (key, R) => WX(R).types?.[key] || null;
export const masteryNeedsOf = (node, R) => P(R, node).mastery.needs;
export const masteryPctOf = (node, R) => P(R, node).mastery.xpPct;
// 검은 태양 「멈춘 계기」 — 탐사 시작에 드는 연료
export const scanFuelOf = (node, R) => P(R, node).trait.scanFuel;
// 사건의 지평선 — 초고속으로 못 간다
export const hyperBlocked = (to, R) => !!P(R, to).trait.noHyperIn;
// 유성 무덤 「잔해 수집」 — { pct, amount }
export const debrisOf = (node, R) => ({ pct: P(R, node).trait.pointPct, amount: P(R, node).trait.pointAmt });
// 초승 정거장 「보급 기지」 — 보너스가 늘 연료 · 버려진 관측소 「먼 관측」 — 내일 날씨
export const fuelSureAt = (node, R) => !!P(R, node).trait.fuelSure;
export const wxPreviewAt = (node, R) => !!P(R, node).trait.wxPreview;

const mix = (h) => {
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
};
const seedOf = (s) => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
};
// "YYYY-MM-DD" → { 행성 키: 날씨 키 } — 받는 행성 중 처음 good 곳은 긍정 · 복합(켠 것)에서, 다음 bad 곳은 부정에서. 켠 종류가 없는 쪽은 건너뛴다
export function weatherOf(day, R) {
  const W = WX(R);
  const pool = NODE_KEYS.filter((k) => P(R, k).weather);
  const on = (g) => WX_KEYS.filter((k) => W.types?.[k]?.on !== false && (W.types?.[k]?.group || WX_GROUP[k]) === g);
  const plan = [...Array(W.good ?? WX_GOOD).fill(on("good")), ...Array(W.bad ?? WX_BAD).fill(on("bad"))].filter((l) => l.length);
  const out = {};
  let h = seedOf(`wx:${day}`);
  for (let i = 0; i < plan.length && pool.length; i++) {
    h = mix(h + i);
    const k = pool.splice(h % pool.length, 1)[0];
    h = mix(h ^ 0x9e3779b9);
    out[k] = plan[i][h % plan[i].length];
  }
  return out;
}
// 다음 날 날짜 글자
export const nextDay = (day) => new Date(Date.parse(`${day}T00:00:00.000Z`) + 86400000).toISOString().slice(0, 10);

// ── 항행 — 기본 계산(travelPlan) 위에 떠나는 곳 특성 · 가는 곳 날씨. 연료는 1칸 아래로 안 내려가고, 시간은 분 단위 · 최소 1분 ──
// timePct — 기체 효과(11/15 은빛 날개 「항행 시간 −15%」 → 85). 화면 · 서버가 같은 값을 넘긴다(view.craftTimePct)
export function routePlan({ from, to, cost, mode = "base", rules, weather = {}, R, timePct = 100 }) {
  const p = travelPlan(cost, rules, mode);
  const t = P(R, from).trait, w = weather[to] ? weatherInfo(weather[to], R) : null;
  let fuel = p.fuel, ms = p.ms;
  fuel += t.departFuel;
  if (w) fuel += w.arriveFuel;
  if (mode === "hyper") fuel += t.departHyperFuel;
  ms = (ms * t.departTimePct) / 100;
  if (w) ms = (ms * w.arriveTimePct) / 100;
  ms = (ms * (Number(timePct) || 100)) / 100;
  return { fuel: Math.max(1, fuel), ms: Math.max(60000, Math.round(ms / 60000) * 60000) };
}

// ── 항행 중 초고속 전환(12/30 운영자 "항해 간에 갑자기 시간을 줄이고 싶을 수 있으니까 중간 연료 소모 가능하게도") ──
//    남은 시간만 1/hyperDiv(최소 1분), 연료는 초고속 추가 칸(+ 떠난 곳 특성). 화면 · 서버가 같은 계산. 할 수 없으면 null
//    진행(지나온 몫)은 그대로 두고 시작 · 도착 시각을 같이 옮긴다 — 배가 항로 위에서 튀지 않게
export function hyperPlan({ travel, rules, R, now }) {
  if (!travel || travel.mode !== "base" || hyperBlocked(travel.to, R)) return null;
  const r = { ...TRAVEL_DEFAULT, ...(rules || {}) };
  const s = new Date(travel.startAt).getTime(), e = new Date(travel.endAt).getTime(), left = e - now;
  const next = Math.max(60000, Math.round(left / Math.max(1, r.hyperDiv) / 1000) * 1000);
  if (!(next < left)) return null; // 거의 다 왔으면 줄일 것이 없다
  const p = Math.min(0.999, Math.max(0, (now - s) / Math.max(1, e - s)));
  return { fuel: Math.max(0, r.hyperExtra + P(R, travel.from).trait.departHyperFuel), left: next, startAt: Math.round(now - (p * next) / (1 - p)), endAt: now + next };
}

// ── 다시 하는 탐사 보상 배수 — 숙련 · 특성 · 날씨. { xp, point } 곱하는 값 ──
export function scanBoost({ node, n = 0, day = "", weather = {}, R }) {
  const pl = P(R, node), t = pl.trait, w = weather[node] ? weatherInfo(weather[node], R) : null;
  let xp = 1 + (masteryOf(n, pl.mastery.needs) * pl.mastery.xpPct) / 100, point = 1;
  xp *= t.xpMul;
  if (w) {
    xp *= w.xpMul;
    point *= w.pointMul;
  }
  point *= t.pointMul;
  if (t.weekday >= 0 && day && weekdayOf(day) === t.weekday) {
    xp *= t.dayMul;
    point *= t.dayMul;
  }
  return { xp, point };
}
// 배수 적용 — XP 는 100 단위로 반올림, 빙옥은 정수
export const boostRewards = (list, b) =>
  list.map((r) => (r.kind === "xp" ? { ...r, amount: Math.max(100, Math.round((r.amount * b.xp) / 100) * 100) } : r.kind === "point" ? { ...r, amount: Math.max(1, Math.round(r.amount * b.point)) } : r));

// ── 탐사 지점 보너스 자리 수 — 행성 기본(1) + 특성(여명의 운해 +1) + 날씨(유성우 +1), 최대 3 ──
export const bonusSpots = (node, weather = {}, R) => {
  const pl = P(R, node), w = weather[node] ? weatherInfo(weather[node], R) : null;
  return Math.min(3, Math.max(1, pl.bonus.spots + pl.trait.spotsAdd + (w ? w.spotsAdd : 0)));
};

// ── 기록 조각 — 확률(행성 · 특성 · 날씨 배수) · 반드시 찾는 시도 · 열리는 조건(afterAll 이면 그런 곳을 뺀 나머지를 다 모은 뒤) ──
// 그날 날씨가 조각을 막으면(전파 교란) 찾지 못하고 시도 수도 세지 않는다(lib/explore.js afterScan)
export const fragBlocked = (node, weather = {}, R) => !!(weather[node] && weatherInfo(weather[node], R)?.fragBlock);
export const fragChance = (node, weather = {}, R) => {
  if (fragBlocked(node, weather, R)) return 0;
  const pl = P(R, node), w = weather[node] ? weatherInfo(weather[node], R) : null;
  return Math.min(100, pl.frag.chance * pl.trait.fragMul * (w ? w.fragMul : 1));
};
export const fragPityOf = (node, R) => P(R, node).frag.pity;
export const fragOpen = (node, frags = [], R) => {
  if (!P(R, node).frag.afterAll) return true;
  const plain = NODE_KEYS.filter((k) => !P(R, k).frag.afterAll);
  return plain.every((k) => frags.includes(k));
};
// 화면에 보낼 몫(특성 · 숙련 · 날씨) — 항해 창 미리 보기용
export const planetRulesView = (R) => ({
  planets: Object.fromEntries(NODE_KEYS.map((k) => [k, { trait: P(R, k).trait, mastery: P(R, k).mastery }])),
  weather: WX(R),
});
