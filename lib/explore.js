import mongoose from "mongoose";
import Setting from "@/models/Setting";
import XpLog from "@/models/XpLog";
import QuestClaim from "@/models/QuestClaim";
import ExploreState from "@/models/ExploreState";
import ExploreEvent from "@/models/ExploreEvent";
import Item from "@/models/Item";
import { grantRewardAs, notLiveItemIds } from "@/lib/rewardGrant";
import { rewardsOf } from "@/lib/seasonPass";
import { catalogFind } from "@/lib/catalogDraft";
import { cosmeticOf } from "@/lib/itemCosmetic";
import { resolveCategory, shortNameOf } from "@/lib/itemCategory";
import { logWallet } from "@/lib/wallet";
import { addPoints } from "@/lib/points";
import {
  EXPLORE_NODES,
  NODE_KEYS,
  NODE_NAME,
  START_NODE,
  LAST_NODE,
  ROGUE_SPOTS,
  FIRST_DEFAULT,
  FUEL_DEFAULT,
  FUEL_CAP,
  TANK_LIMIT,
  CRAFTS,
  CRAFT_NAME,
  CRAFT_DEFAULT,
  RECORD_NEEDS_DEFAULT,
  TRAVEL_DEFAULT,
  worldOfSpot,
  normalizeRoutes,
} from "@/lib/exploreWorld";
import {
  MASTERY_MAX,
  masteryOf,
  weatherOf,
  nextDay,
  routePlan,
  scanBoost,
  boostRewards,
  bonusSpots,
  fragChance,
  fragOpen,
  fragBlocked,
  fragPityOf,
  debrisOf,
  fuelSureAt,
  wxPreviewAt,
  masteryNeedsOf,
  normalizePlanets,
  normalizeWeather,
  planetRulesView,
  scanFuelOf,
  hyperBlocked,
  hyperPlan,
} from "@/lib/explorePlanets";
import { fetchGuildMember } from "@/lib/discordMember";
import { serverNamesOf } from "@/lib/serverNames";
import { seasonStartMs, seasonByNumber } from "@/lib/season";
import { SEASON3_LOOK } from "@/lib/wip";

// 📌 시즌 3 항해 — 규칙 계산 한 곳(2026-11-07 운영자 합격 규칙안). 판정은 전부 서버가 다시 한다(화면 값은 믿지 않는다).
//    · 설정 = Setting key "explore"(관리 › 항해 — 저장이 바로 실사이트에 뜬다) · 사건 = ExploreEvent(운영자가 직접 추가) · 진행 = ExploreState
//    · 켜기 전(또는 기간 밖)에는 관리자만 연습(run "test") — 보상을 주지 않고 연료는 관리 화면에서 채운다. 유저에게는 입구가 없다
//    · 연료는 새로 세지 않는다 — 출석(XpLog attend) · 음성 시간(XpLog voice sec) · 퀘스트 받기(QuestClaim)를 날마다 읽어 넣는다(봇 수정 없음)
//    · 표식 — XP Payout.source "explore"(lib/season.js PASS_NEUTRAL_SOURCES · 봇 grantQueue PASS_NEUTRAL · STOP_BLOCKED · 봇 views/pass.js · my-logs · ledger · adminEconomy),
//      아이템 Purchase.itemId "explore"(lib/inventory.js srcOf · 관리 › 유저 인벤토리 FREE_IDS), 빙옥 WalletLog.kind "explore"(lib/adminEconomy.js)

export const EXPLORE_KEY = "explore";
export const EXPLORE_SOURCE = "explore";
export const EXPLORE_ITEM_ID = "explore";
const TEST_RUN = "test";
const MARKS = { source: EXPLORE_SOURCE, itemId: EXPLORE_ITEM_ID };
const NUM_MAX = 1_000_000_000;

const clampInt = (v, min, max, def = min) => {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, n));
};
const clampText = (v, max) => String(v ?? "").trim().slice(0, max);
export const refusal = (status, error, extra = {}) => ({ ok: false, status, error, ...extra });

// ── 시각 — KST 날짜 글자 ──
const KST = 9 * 3600000;
const DAY = 86400000;
export const kstDay = (ms = Date.now()) => new Date(Number(ms) + KST).toISOString().slice(0, 10);
const dayStartMs = (day) => Date.parse(`${day}T00:00:00.000+09:00`);
// 그 주 월요일 날짜 글자
export function weekOf(ms = Date.now()) {
  const d = new Date(Number(ms) + KST), wd = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - wd * DAY).toISOString().slice(0, 10);
}
// 다음 월요일 00:00(KST) — 떠도는 행성이 옮기는 시각
const nextWeekMs = (ms = Date.now()) => dayStartMs(weekOf(ms)) + 7 * DAY;

// ── 설정 ──
// 연료 탱크 빙옥 값 — 첫 빈 칸(0 이하)에서 자른다(관리 화면은 고치는 동안 빈 칸을 남긴다). 모자란 단계는 마지막 값(tankPriceOf)
const pricesOf = (raw) => {
  const out = [];
  for (const p of raw.slice(0, 10)) {
    const n = Math.floor(Number(p));
    if (!Number.isFinite(n) || n <= 0) break;
    out.push(Math.min(1000, n));
  }
  return out;
};
const defaultRecords = () => RECORD_NEEDS_DEFAULT.map((need) => ({ need, rewards: [] }));
export function normalizeExploreConfig(raw) {
  const v = raw && typeof raw === "object" ? raw : {};
  const f = v.fuel && typeof v.fuel === "object" ? v.fuel : {};
  const l = v.landing && typeof v.landing === "object" ? v.landing : {};
  const tr = v.travel && typeof v.travel === "object" ? v.travel : {};
  const rs = v.rescan && typeof v.rescan === "object" ? v.rescan : {};
  const cr = v.craft && typeof v.craft === "object" ? v.craft : {};
  const bo = v.boss && typeof v.boss === "object" ? v.boss : {};
  const ec = v.eclipse && typeof v.eclipse === "object" ? v.eclipse : {};
  const first = {};
  for (const k of NODE_KEYS) {
    const r = v.first?.[k] || FIRST_DEFAULT[k];
    first[k] = { xp: clampInt(r?.xp, 0, NUM_MAX, 0), point: clampInt(r?.point, 0, 1000, 0), items: rewardsOf(r?.items).filter((x) => x.kind === "item") };
  }
  // 행성별 콘텐츠 보상(11/8) — 숙련 5단계(행성마다 같은 보상) · 모두 5단계 · 기록 조각 열두 개. 이미 있는 꾸미기를 관리 화면에서 고른다
  const ms = v.mastery && typeof v.mastery === "object" ? v.mastery : {};
  const fr = v.frags && typeof v.frags === "object" ? v.frags : {};
  const rw = (x) => rewardsOf(x).filter((r) => r.kind !== "role");
  const seen = new Set();
  const records = (Array.isArray(v.records) ? v.records : defaultRecords())
    .map((r) => ({ need: clampInt(r?.need, 1, NODE_KEYS.length, 0), rewards: rewardsOf(r?.rewards).filter((x) => x.kind !== "role") }))
    .filter((r) => r.need > 0 && !seen.has(r.need) && seen.add(r.need))
    .sort((a, b) => a.need - b.need);
  const date = (x) => {
    if (!x) return null;
    const d = new Date(x);
    return Number.isFinite(d.getTime()) ? d : null;
  };
  return {
    enabled: !!v.enabled,
    run: clampText(v.run, 20) || "s3",
    startsAt: date(v.startsAt),
    endsAt: date(v.endsAt),
    fuel: {
      attend: clampInt(f.attend, 0, 12, FUEL_DEFAULT.attend),
      voice: clampInt(f.voice, 0, 12, FUEL_DEFAULT.voice),
      voiceMin: clampInt(f.voiceMin, 1, 1440, FUEL_DEFAULT.voiceMin),
      quest: clampInt(f.quest, 0, 12, FUEL_DEFAULT.quest),
      dailyMax: clampInt(f.dailyMax, 1, 48, FUEL_DEFAULT.dailyMax), // 1/1 부터 안 쓴다 — 저장된 값만 그대로 둔다(예전 판이 같은 설정을 읽는다)
      tank: clampInt(f.tank, 1, 12, FUEL_DEFAULT.tank),
      // 11/15 시간 충전(분 — 0 = 끔) · 서버 부스터 매일
      regenMin: clampInt(f.regenMin, 0, 1440, FUEL_DEFAULT.regenMin),
      booster: clampInt(f.booster, 0, 12, FUEL_DEFAULT.booster),
      // 11/15 연료 탱크 업그레이드 — 한 단계 칸 · 최대 칸(기본 칸보다 작지 않게) · 빙옥 단계별 값
      tankStep: clampInt(f.tankStep, 1, 6, FUEL_DEFAULT.tankStep),
      tankMax: Math.max(clampInt(f.tank, 1, 12, FUEL_DEFAULT.tank), clampInt(f.tankMax, 1, TANK_LIMIT, FUEL_DEFAULT.tankMax)),
      tankPrices: pricesOf(Array.isArray(f.tankPrices) ? f.tankPrices : FUEL_DEFAULT.tankPrices),
    },
    pointWeekly: clampInt(v.pointWeekly, 0, 100, 1),
    // 탐사 지점 보너스 — 세 곳 중 한 곳(서버가 도착할 때 정함)에 연료 칸 또는 XP. 연료는 최대 칸을 넘어도 쌓이고(11/15) FUEL_CAP 이면 XP 로
    landing: { xp: clampInt(l.xp, 0, NUM_MAX, 10000), fuel: clampInt(l.fuel, 0, 12, 1), fuelChance: clampInt(l.fuelChance, 0, 100, 50) },
    // 실제 항행 시간 — 기본: 연료 1칸에 minPerFuel 분 · 초고속: 연료 + hyperExtra, 시간 1/hyperDiv(lib/exploreWorld travelPlan)
    travel: {
      minPerFuel: clampInt(tr.minPerFuel, 1, 1440, TRAVEL_DEFAULT.minPerFuel),
      hyperExtra: clampInt(tr.hyperExtra, 0, 12, TRAVEL_DEFAULT.hyperExtra),
      hyperDiv: clampInt(tr.hyperDiv, 1, 100, TRAVEL_DEFAULT.hyperDiv),
    },
    // 다시 하는 탐사(행성마다 하루 1번 — 첫 도착 다음부터) 보상. 보너스(landing)는 첫 도착과 같다
    // 11/15 기체 효과 — 은빛 날개 항행 시간 −% · 그림자 날개 탐사 XP +%
    craft: { silverTravel: clampInt(cr.silverTravel, 0, 90, CRAFT_DEFAULT.silverTravel), shadowXp: clampInt(cr.shadowXp, 0, 300, CRAFT_DEFAULT.shadowXp) },
    // 📌 11/15 보스 「문지기」 — 도전 연료 · 하루 도전 수(0 = 제한 없음) · 단계 최소 초(이보다 빨리 깼다는 기록은 받지 않음) · 격파 보상 · 진 엔딩(조각 열두 개) 보상
    boss: { fuel: clampInt(bo.fuel, 0, 12, 1), dailyTries: clampInt(bo.dailyTries, 0, 50, 0), minStageSec: clampInt(bo.minStageSec, 0, 20, 15), rewards: rewardsOf(bo.rewards).filter((r) => r.kind !== "role"), trueRewards: rewardsOf(bo.trueRewards, 6).filter((r) => r.kind !== "role") },
    // 📌 11/15 검은 태양 개기일식 — 매일 KST start~end 시(끝 시 미만) · 이 시간 검은 태양 탐사 = 코로나 조각 +1(최대 coronaMax)
    eclipse: { start: clampInt(ec.start, 0, 23, 21), end: clampInt(ec.end, 1, 24, 22), coronaMax: clampInt(ec.coronaMax, 1, 9, 3) },
    rescan: { xp: clampInt(rs.xp, 0, NUM_MAX, 5000), point: clampInt(rs.point, 0, 100, 0), dailyMax: clampInt(rs.dailyMax, 1, 10, 3), extraFuel: clampInt(rs.extraFuel, 0, 12, 1), extraPct: clampInt(rs.extraPct, 0, 100, 100) },
    first,
    records,
    mastery: { each: rw(ms.each), all: rw(ms.all) },
    frags: { all: rw(fr.all) },
    // 📌 행성별 세부 설정(11/8 운영자 "세부적으로 다 설정 가능하게 하나하나") — 특성 · 날씨 받음 · 기록 조각 · 숙련 · 탐사 · 탐사 지점 보너스(lib/explorePlanets) · 날씨 종류 · 항로(lib/exploreWorld).
    //    비운 칸은 기본값 = 예전 코드 값. 판정 함수에는 cfg 를 그대로 R 로 넘긴다
    planets: normalizePlanets(v.planets),
    weather: normalizeWeather(v.weather),
    routes: normalizeRoutes(v.routes),
  };
}
let cfgCache = null;
let cfgAt = 0;
export async function loadExploreConfig({ fresh = false } = {}) {
  if (!fresh && cfgCache && Date.now() - cfgAt < 30000) return cfgCache;
  const doc = await Setting.findOne({ key: EXPLORE_KEY }, { value: 1 }).lean();
  cfgCache = normalizeExploreConfig(doc?.value);
  cfgAt = Date.now();
  return cfgCache;
}
export async function writeExploreConfig(next) {
  const value = normalizeExploreConfig(next);
  await Setting.updateOne({ key: EXPLORE_KEY }, { $set: { value, updatedAt: new Date() } }, { upsert: true });
  cfgCache = value;
  cfgAt = Date.now();
  return value;
}
// 지금 유저에게 열려 있나(켜짐 + 기간 안)
export function isExploreLive(cfg, now = Date.now()) {
  if (!cfg.enabled) return false;
  if (cfg.startsAt && now < new Date(cfg.startsAt).getTime()) return false;
  if (cfg.endsAt && now > new Date(cfg.endsAt).getTime()) return false;
  return true;
}
// 이 사람이 지금 들어갈 회차. 못 들어가면 null
const runOf = (cfg, isAdmin) => (isExploreLive(cfg) ? cfg.run : isAdmin ? TEST_RUN : null);
const spotIndexOf = (cfg, now = Date.now()) => {
  const base = cfg.startsAt ? dayStartMs(weekOf(new Date(cfg.startsAt).getTime())) : dayStartMs("2026-01-05");
  return Math.max(0, Math.floor((dayStartMs(weekOf(now)) - base) / (7 * DAY))) % ROGUE_SPOTS.length;
};

// ── 사건 ──
export function normalizeEvent(raw) {
  const v = raw && typeof raw === "object" ? raw : {};
  const choices = (Array.isArray(v.choices) ? v.choices : []).slice(0, 4).map((c) => ({
    label: clampText(c?.label, 30),
    sub: clampText(c?.sub, 40),
    outcomes: (Array.isArray(c?.outcomes) ? c.outcomes : []).slice(0, 10).map((o) => {
      const xpMin = clampInt(o?.xpMin, 0, NUM_MAX, 0), xpMax = clampInt(o?.xpMax, 0, NUM_MAX, xpMin);
      const itemId = mongoose.isValidObjectId(String(o?.itemId || "")) ? String(o.itemId) : "";
      return {
        weight: clampInt(o?.weight, 1, 1000, 1),
        text: clampText(o?.text, 120),
        xpMin: Math.min(xpMin, xpMax),
        xpMax: Math.max(xpMin, xpMax),
        point: clampInt(o?.point, 0, 100, 0),
        fuel: clampInt(o?.fuel, 0, 12, 0),
        itemId,
        itemName: itemId ? clampText(o?.itemName, 80) : "",
        days: itemId ? clampInt(o?.days, 0, 3650, 0) : 0,
      };
    }),
  }));
  return {
    title: clampText(v.title, 30),
    text: clampText(v.text, 140),
    nodes: (Array.isArray(v.nodes) ? v.nodes : []).map(String).filter((k) => NODE_KEYS.includes(k)),
    weight: clampInt(v.weight, 1, 1000, 1),
    enabled: v.enabled === undefined ? true : !!v.enabled,
    choices,
  };
}
// 저장 전 검사 — 괜찮으면 ""
export function checkEvent(e) {
  if (!e.title) return "사건 이름을 입력해 주십시오.";
  if (!e.text) return "장면 문장을 입력해 주십시오.";
  if (e.choices.length < 1) return "고르기를 하나 이상 넣어 주십시오.";
  for (const c of e.choices) {
    if (!c.label) return "고르기 이름을 입력해 주십시오.";
    if (!c.outcomes.length) return `「${c.label}」에 결과를 하나 이상 넣어 주십시오.`;
  }
  return "";
}
let evCache = null;
let evAt = 0;
export const clearEventCache = () => {
  evCache = null;
};
async function liveEvents() {
  if (evCache && Date.now() - evAt < 30000) return evCache;
  evCache = await ExploreEvent.find({ enabled: true }).lean();
  evAt = Date.now();
  return evCache;
}
const pickWeighted = (list, weightOf, rnd = Math.random) => {
  const total = list.reduce((s, x) => s + Math.max(0, weightOf(x)), 0);
  if (total <= 0) return null;
  let r = rnd() * total;
  for (const x of list) {
    r -= Math.max(0, weightOf(x));
    if (r < 0) return x;
  }
  return list[list.length - 1];
};
const eventsAt = (events, node) => events.filter((e) => !e.nodes?.length || e.nodes.includes(node));
const pendingView = (p) => (p ? { node: p.node, name: NODE_NAME[p.node] || "", title: p.title, text: p.text, choices: (p.choices || []).map((c) => ({ label: c.label, sub: c.sub })) } : null);

// ── 기체(11/15) — 고른 기체 · 효과 ──
const craftOf = (state) => (CRAFTS.includes(state?.craft) ? state.craft : "");
// 항행 시간 비율(%) — 은빛 날개면 100 − silverTravel
const craftTimePct = (state, cfg) => (craftOf(state) === "silver" ? 100 - cfg.craft.silverTravel : 100);
// 탐사 XP — 그림자 날개면 +shadowXp%(100 단위로 반올림)
const craftXp = (list, state, cfg) => {
  if (craftOf(state) !== "shadow" || !cfg.craft.shadowXp) return list;
  return list.map((r) => (r.kind === "xp" ? { ...r, amount: Math.round((r.amount * (100 + cfg.craft.shadowXp)) / 100 / 100) * 100 } : r));
};
// 바꿀 수 있나 — 초승 정거장에 정박(항행 · 탐사 · 사건 없음). 처음 고르기는 어디서나
const craftSwitchable = (state) => !craftOf(state) || (state.at === START_NODE && !state.travel && !state.landing && !state.pending);

// ── 보상 줄 ──
const labelOf = (r) => (r.kind === "xp" ? `XP ${Number(r.amount).toLocaleString()}` : r.kind === "point" ? `빙옥 ${Number(r.amount).toLocaleString()}` : r.kind === "fuel" ? `연료 +${r.amount}` : r.kind === "tank" ? `연료 탱크 +${r.amount}칸` : `${r.itemName || "아이템"}${r.days ? ` ${r.days}일` : ""}`);
// 탐사 지점 — 보너스 자리(bonusAt 첫 자리 · bonusMore 여명의 운해 · 유성우로 늘어난 자리). 초승 정거장 「보급 기지」는 보너스가 늘 연료
// 행성별로 덮어쓴 값(비우면 공통) — 탐사 지점 보너스 · 다시 하는 탐사(11/8 행성별 세부 설정)
const own = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, x]) => x !== null && x !== undefined));
const landRulesOf = (cfg, node) => { const b = own(cfg.planets?.[node]?.bonus); delete b.spots; return { ...cfg.landing, ...b }; };
const scanRulesOf = (cfg, node) => ({ ...cfg.rescan, ...own(cfg.planets?.[node]?.scan) });
const landingSet = (cfg, node, rewards, again = false, wx = {}) => {
  const L = landRulesOf(cfg, node), useFuel = L.fuel > 0 && (fuelSureAt(node, cfg) || Math.random() * 100 < L.fuelChance);
  const bonus = useFuel ? { kind: "fuel", amount: L.fuel } : L.xp > 0 ? { kind: "xp", amount: L.xp } : null;
  const spots = [0, 1, 2];
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  const n = bonusSpots(node, wx, cfg);
  return { node, bonusAt: spots[0], ...(n > 1 ? { bonusMore: spots.slice(1, n) } : {}), bonus, rewards, ...(again ? { again: true } : {}) };
};
const rescanBase = (cfg, node) => { const S = scanRulesOf(cfg, node); return [...(S.xp ? [{ kind: "xp", amount: S.xp }] : []), ...(S.point ? [{ kind: "point", amount: S.point }] : [])]; };
// 오늘 이 행성에서 한 탐사 수(11/8 하루 여러 번) — scanUse { node: { d, n } }, 예전 문서는 scanDay 가 오늘이면 1번
const scansToday = (state, node, today = kstDay()) => {
  const u = (state?.scanUse || {})[node];
  if (u && u.d === today) return u.n || 0;
  return (state?.scanDay || {})[node] === today ? 1 : 0;
};
// 이번 탐사에 드는 연료 — 두 번째부터 extraFuel + 검은 태양 「멈춘 계기」 1
const scanCost = (cfg, state, node, today = kstDay()) => (scansToday(state, node, today) >= 1 ? scanRulesOf(cfg, node).extraFuel : 0) + scanFuelOf(node, cfg);
// 다시 하는 탐사 보상 — 숙련 · 특성 · 날씨 배수를 넣은 값, 두 번째부터는 extraPct %(화면 「금일 탐사」도 이 값)
const rescanRewards = (cfg, state, node = state?.at, day = kstDay()) => {
  const list = boostRewards(rescanBase(cfg, node), scanBoost({ node, n: (state?.scanN || {})[node] || 0, day, weather: weatherOf(day, cfg), R: cfg }));
  const pct = scansToday(state, node, day) >= 1 ? scanRulesOf(cfg, node).extraPct : 100;
  if (pct >= 100) return craftXp(list, state, cfg);
  return craftXp(list.map((r) => (r.kind === "xp" ? { ...r, amount: Math.round((r.amount * pct) / 100 / 100) * 100 } : r.kind === "point" ? { ...r, amount: Math.floor((r.amount * pct) / 100) } : r)).filter((r) => r.amount > 0), state, cfg);
};
const firstRewards = (cfg, node) => {
  const f = cfg.first[node] || { xp: 0, point: 0 };
  return [...(f.xp ? [{ kind: "xp", amount: f.xp }] : []), ...(f.point ? [{ kind: "point", amount: f.point }] : []), ...(f.items || [])];
};
// 지급 — 하나가 실패해도 나머지는 준다. 연습(test)은 보여 주기만. 빙옥은 합계 한 줄을 원장에
async function pay({ userId, userName, test }, rewards, cell, refId) {
  const shown = [];
  let pointSum = 0;
  // 📌 2027-01-01 보상 카드에 아이템 실제 그림 — 아이템 보상이 있을 때만 읽는다. 못 읽어도 지급은 그대로
  const ids = [...new Set(rewards.filter((r) => r.kind === "item" && r.itemId).map((r) => String(r.itemId)))];
  const looks = ids.length ? await itemLooksOf(ids).catch(() => ({})) : {};
  const showOf = (r) => ({ kind: r.kind, label: labelOf(r), ...(looks[String(r.itemId || "")] ? { item: looks[String(r.itemId)] } : {}) });
  for (const r of rewards) {
    // 연료 · 연료 탱크는 진행 문서에 이미 넣었다(giveFuel · applyVoyageRewards) — 보여 주기만
    if (r.kind === "fuel" || r.kind === "tank") {
      shown.push(showOf(r));
      continue;
    }
    if (test) {
      shown.push(showOf(r));
      continue;
    }
    try {
      const g = await grantRewardAs(MARKS, userId, r, cell, userName);
      if (g.kind === "point") pointSum += g.amount;
      shown.push(showOf(r));
    } catch (e) {
      console.error(`[explore] 보상 지급 실패 (${userId} ${cell}):`, e);
    }
  }
  if (pointSum > 0) await logWallet({ userId, currency: "point", amount: pointSum, kind: "explore", label: cell, refId });
  return shown;
}

// ── 기록 탭(11/8) — 통계 · 최근 기록 · 행성별 탐사 · 첫 도착 시각. 고친 문서를 돌려준다(실패하면 null) ──
// 길 열쇠 — 방향 없이 "가|나"
const routeKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const sumOf = (list, kind) => list.filter((r) => r.kind === kind).reduce((t, r) => t + (Number(r.amount) || 0), 0);
async function note(id, { stats = {}, inc = {}, entry = null, set = null } = {}) {
  const u = {}, $inc = { ...inc };
  for (const [k, v] of Object.entries(stats)) if (v) $inc[`stats.${k}`] = v;
  if (Object.keys($inc).length) u.$inc = $inc;
  if (entry) u.$push = { log: { $each: [{ t: new Date(), ...entry }], $slice: -30 } };
  if (set) u.$set = set;
  if (!Object.keys(u).length) return null;
  try {
    return await ExploreState.findOneAndUpdate({ _id: id }, u, { new: true }).lean();
  } catch (e) {
    console.error("[explore] 기록 실패", e?.message);
    return null;
  }
}

// ── 진행 문서 ──
let indexed = false;
async function ensureIndexes() {
  if (indexed) return;
  await ExploreState.createIndexes().catch((e) => console.error("[explore] 인덱스 오류", e?.message));
  indexed = true;
}
async function getState(userId, run, cfg) {
  const had = await ExploreState.findOne({ userId, run }).lean();
  if (had) return had;
  await ensureIndexes();
  // 처음 들어온 사람 — 연습은 연료를 채워 주고, 본 회차는 시작일부터 번 연료를 아래 syncFuel 이 넣는다
  const startDay = run === TEST_RUN ? kstDay() : kstDay(cfg.startsAt ? new Date(cfg.startsAt).getTime() : Date.now());
  try {
    return await ExploreState.findOneAndUpdate(
      { userId, run },
      // 시간 충전 시계 — 본 회차는 시작 시각부터 센다(번 연료처럼 안 열어도 찬다) · 연습은 가득이라 멈춤
      { $setOnInsert: { userId, run, at: START_NODE, visited: [START_NODE], fuel: run === TEST_RUN ? cfg.fuel.tank : 0, fuelDay: startDay, fuelDayEarned: 0, fuelTickAt: run === TEST_RUN ? null : new Date(Math.min(Date.now(), cfg.startsAt ? new Date(cfg.startsAt).getTime() : Date.now())), createdAt: new Date() } },
      { upsert: true, new: true }
    ).lean();
  } catch (e) {
    if (e?.code === 11000) return ExploreState.findOne({ userId, run }).lean();
    throw e;
  }
}
// 날마다 번 연료 — 그날 출석 · 음성 시간 · 퀘스트 받기로
//    📌 2027-01-01 운영자 "금일 충전 제한 없애 걍" → 하루 최대를 없애고, 하루 한 번만 세던 음성 · 퀘스트도 음성은 voiceMin 분마다 · 퀘스트는 받을 때마다. 최대 칸(tank)까지만 차는 것은 그대로
const earnedOf = (fuel, d) => (d?.attend ? fuel.attend : 0) + Math.floor((d?.voiceSec || 0) / Math.max(60, fuel.voiceMin * 60)) * fuel.voice + (d?.quest || 0) * fuel.quest;
async function activityByDay(userId, fromMs) {
  const since = new Date(fromMs);
  const [logs, claims] = await Promise.all([
    XpLog.aggregate([
      { $match: { userId, createdAt: { $gte: since }, reason: { $in: ["attend", "voice"] } } },
      { $group: { _id: { d: { $dateToString: { date: "$createdAt", format: "%Y-%m-%d", timezone: "+09:00" } }, r: "$reason" }, sec: { $sum: { $ifNull: ["$sec", 0] } }, n: { $sum: 1 } } },
    ]),
    QuestClaim.aggregate([
      { $match: { userId, createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { date: "$createdAt", format: "%Y-%m-%d", timezone: "+09:00" } }, n: { $sum: 1 } } },
    ]),
  ]);
  const days = new Map();
  const at = (d) => {
    if (!days.has(d)) days.set(d, { attend: 0, voiceSec: 0, quest: 0 });
    return days.get(d);
  };
  for (const l of logs) {
    if (l._id.r === "attend") at(l._id.d).attend += l.n;
    else at(l._id.d).voiceSec += l.sec;
  }
  for (const c of claims) at(c._id).quest += c.n;
  return days;
}
// 📌 시간 충전(11/15) — 최대 칸보다 적으면 regenMin 분마다 1칸. 가득(또는 넘침)이면 시계를 멈추고(null), 줄어든 때부터 다시 센다
//    돌려줌 { fuel, tickAt } — tickAt = 다음 칸을 세기 시작한 시각(Date) · 멈췄으면 null
const regenStep = (cfg) => (cfg.fuel.regenMin > 0 ? cfg.fuel.regenMin * 60000 : 0);
// 이 사람의 최대 칸 — 설정 tank + 연료 탱크 업그레이드(tankMax 까지)
const tankOf = (state, cfg) => Math.min(cfg.fuel.tankMax, cfg.fuel.tank + Math.max(0, Number(state?.tankBonus) || 0));
function regenOf(fuel, tickAt, cfg, tank, now = Date.now()) {
  const step = regenStep(cfg);
  if (!step || fuel >= tank) return { fuel, tickAt: null };
  const t0 = tickAt ? Math.min(now, new Date(tickAt).getTime()) : now;
  const n = Math.max(0, Math.floor((now - t0) / step));
  const next = Math.min(tank, fuel + n);
  return { fuel: next, tickAt: next >= tank ? null : new Date(t0 + n * step) };
}
const msOf = (d) => (d ? new Date(d).getTime() : null);
// 연료 넣기 — 마지막으로 넣은 날부터 오늘까지 차례로(그때그때 최대 칸을 넘는 몫은 버린다). 같은 날 또 부르면 늘어난 만큼만. 그다음 시간 충전
//    연습(test)은 출석 · 음성 · 퀘스트를 세지 않고 시간 충전만
async function syncFuel(state, cfg) {
  const now = Date.now(), today = kstDay(now), test = state.run === TEST_RUN;
  const fromDay = state.fuelDay || today;
  let fuel = state.fuel, todayEarned = state.fuelDayEarned || 0;
  const tank = tankOf(state, cfg);
  if (!test) {
    const startMs = dayStartMs(fromDay);
    const days = await activityByDay(state.userId, startMs);
    for (let ms = startMs; ms <= dayStartMs(today); ms += DAY) {
      const d = kstDay(ms), earned = earnedOf(cfg.fuel, days.get(d));
      const add = Math.max(0, earned - (d === fromDay ? state.fuelDayEarned || 0 : 0));
      if (fuel < tank) fuel = Math.min(tank, fuel + add); // 이미 넘게 가졌으면(받은 연료 · 최대 칸을 줄인 뒤) 깎지 않는다
      if (d === today) todayEarned = earned;
    }
  }
  const r = regenOf(fuel, state.fuelTickAt, cfg, tank, now);
  fuel = r.fuel;
  const delta = fuel - state.fuel;
  const tickSame = msOf(r.tickAt) === msOf(state.fuelTickAt);
  if ((test || (fromDay === today && todayEarned === state.fuelDayEarned)) && delta === 0 && tickSame) return state;
  // 같은 날 · 같은 값 · 같은 연료일 때만 넣는다 — 동시에 불려도 두 번 넣지 않게. 진 쪽은 새 값을 다시 읽는다
  const next = await ExploreState.findOneAndUpdate(
    { _id: state._id, fuelDay: state.fuelDay, fuelDayEarned: state.fuelDayEarned, fuel: state.fuel, fuelTickAt: state.fuelTickAt ?? null },
    { $set: { ...(test ? {} : { fuelDay: today, fuelDayEarned: todayEarned }), fuelTickAt: r.tickAt, updatedAt: new Date() }, ...(delta ? { $inc: { fuel: delta } } : {}) },
    { new: true }
  ).lean();
  return next || (await ExploreState.findById(state._id).lean());
}
// 연료를 쓴 뒤 — 최대 칸 아래로 내려왔고 시계가 멈춰 있으면 쓴 순간부터 센다
async function startTick(doc, cfg, at = Date.now()) {
  if (!doc || doc.fuel >= tankOf(doc, cfg) || doc.fuelTickAt || !regenStep(cfg)) return doc;
  return (await ExploreState.findOneAndUpdate({ _id: doc._id, fuelTickAt: null }, { $set: { fuelTickAt: new Date(at) } }, { new: true }).lean()) || doc;
}
// 📌 받는 연료(11/15 — 시즌 패스 · 서버 부스터 · 탐사 보너스 · 사건): 최대 칸을 넘어도 FUEL_CAP 까지 쌓는다. 가득 이상이면 시간 충전 시계를 멈춘다
//    extra — 같은 쓰기에 함께 넣을 $set. 연료가 그 사이 바뀌었으면 다시 읽어 세 번까지. 돌려줌 { state, add }(실제로 넣은 칸)
async function giveFuel(state, cfg, n, extra = {}) {
  let cur = state;
  for (let i = 0; i < 3 && cur; i++) {
    const add = Math.max(0, Math.min(Math.floor(Number(n)) || 0, FUEL_CAP - cur.fuel));
    const full = cur.fuel + add >= tankOf(cur, cfg);
    const next = await ExploreState.findOneAndUpdate(
      { _id: cur._id, fuel: cur.fuel },
      { $set: { ...extra, ...(full ? { fuelTickAt: null } : {}), updatedAt: new Date() }, ...(add ? { $inc: { fuel: add } } : {}) },
      { new: true }
    ).lean();
    if (next) return { state: next, add };
    cur = await ExploreState.findById(cur._id).lean();
  }
  return { state: cur || state, add: 0 };
}
// 서버 부스터 매일 연료 — 그날 항해를 처음 열 때 한 번(지난날 몰아 받지 않음). 부스터 여부도 적어 둔다(화면 도움말 줄)
//    isBooster 를 모르면(undefined — 조회 말고 다른 요청) 건너뛴다
async function boostFuel(state, cfg, isBooster) {
  if (isBooster === undefined) return { state, add: 0 };
  const today = kstDay();
  if (isBooster && cfg.fuel.booster > 0 && state.boostDay !== today) {
    const g = await giveFuel(state, cfg, cfg.fuel.booster, { boostDay: today, booster: true });
    if (g.state?.boostDay === today) return g;
  }
  if (!!state.booster !== !!isBooster) {
    const s = await ExploreState.findOneAndUpdate({ _id: state._id }, { $set: { booster: !!isBooster } }, { new: true }).lean();
    return { state: s || state, add: 0 };
  }
  return { state, add: 0 };
}
// 시즌 패스 「연료」 보상(lib/seasonPass grantReward) — 지금 회차 진행에 바로 넣는다. 항해를 안 연 사람도 문서를 만들어 넣어 두면 처음 열 때 들어 있다
export async function grantExploreFuel(userId, amount) {
  const cfg = await loadExploreConfig();
  let state = await getState(String(userId), cfg.run, cfg);
  state = await syncFuel(state, cfg);
  const g = await giveFuel(state, cfg, amount);
  return { add: g.add, fuel: g.state?.fuel ?? null };
}
// 📌 연료 탱크 업그레이드(11/15) — 최대 칸을 n칸 늘린다(tankMax 까지). 이미 최대라 못 늘린 칸은 그만큼 연료로 넣는다(받는 연료와 같은 규칙).
//    늘어난 뒤 최대 칸 아래면 시간 충전 시계를 다시 센다. 돌려줌 { state, tank(늘린 칸), fuel(대신 넣은 연료) }
//    spill false — 못 늘린 칸을 연료로 바꾸지 않는다(빙옥 업그레이드: 동시에 두 번 눌러 진 쪽은 빙옥을 돌려준다)
async function giveTank(state, cfg, n, spill = true) {
  let cur = state;
  const want = Math.max(0, Math.floor(Number(n)) || 0);
  for (let i = 0; i < 3 && cur; i++) {
    const bonus = Math.max(0, Number(cur.tankBonus) || 0);
    const room = Math.max(0, cfg.fuel.tankMax - (cfg.fuel.tank + bonus));
    const up = Math.min(want, room);
    if (!up) break;
    const next = await ExploreState.findOneAndUpdate(
      { _id: cur._id, tankBonus: cur.tankBonus ? cur.tankBonus : { $in: [null, 0] } },
      { $inc: { tankBonus: up }, $set: { updatedAt: new Date() } },
      { new: true }
    ).lean();
    if (!next) {
      cur = await ExploreState.findById(cur._id).lean();
      continue;
    }
    const ticked = await startTick(next, cfg);
    const rest = want - up;
    if (!rest || !spill) return { state: ticked, tank: up, fuel: 0 };
    const g = await giveFuel(ticked, cfg, rest);
    return { state: g.state, tank: up, fuel: g.add };
  }
  if (!spill) return { state: cur || state, tank: 0, fuel: 0 };
  const g = await giveFuel(cur || state, cfg, want);
  return { state: g.state, tank: 0, fuel: g.add };
}
// 시즌 패스 「연료 탱크」 보상(lib/seasonPass grantReward) — 지금 회차 진행에(안 연 사람도 문서를 만들어)
export async function grantExploreTank(userId, amount) {
  const cfg = await loadExploreConfig();
  let state = await getState(String(userId), cfg.run, cfg);
  state = await syncFuel(state, cfg);
  const g = await giveTank(state, cfg, amount);
  return { tank: g.tank, fuel: g.fuel };
}
// 항해 진행 보상(도착 기록 · 탐사 레벨 · 기록 조각) 중 연료 · 연료 탱크 — 진행 문서에 바로 넣고, 보이는 수를 실제로 넣은 만큼으로 바꾼다
async function applyVoyageRewards(state, cfg, rewards) {
  let cur = state;
  const out = [];
  for (const r of rewards) {
    if (r.kind === "fuel") {
      const g = await giveFuel(cur, cfg, r.amount);
      cur = g.state;
      if (g.add > 0) out.push({ ...r, amount: g.add });
    } else if (r.kind === "tank") {
      const g = await giveTank(cur, cfg, r.amount);
      cur = g.state;
      if (g.tank > 0) out.push({ ...r, amount: g.tank });
      if (g.fuel > 0) out.push({ kind: "fuel", amount: g.fuel });
    } else out.push(r);
  }
  return { state: cur, rewards: out };
}
// 빙옥 업그레이드 값 — 다음 단계(지금까지 늘린 칸 / 한 단계 칸) 값. 끝났거나 꺼졌으면 0
const tankPriceOf = (state, cfg) => {
  const list = cfg.fuel.tankPrices || [];
  if (!list.length || tankOf(state, cfg) >= cfg.fuel.tankMax) return 0;
  const stage = Math.floor(Math.max(0, Number(state?.tankBonus) || 0) / cfg.fuel.tankStep);
  return list[Math.min(stage, list.length - 1)] || 0;
};
// 도착 기록 보상 — 넘긴 단계를 한 번씩. 지급 전 자물쇠 · 아이템이 아직 실사이트에 없으면 자물쇠를 풀어 다음에 다시
async function settleRecords(state, cfg, ctx) {
  const out = [];
  const count = state.visited.length;
  for (const r of cfg.records) {
    if (count < r.need || (state.recordsDone || []).includes(r.need)) continue;
    const held = await ExploreState.findOneAndUpdate({ _id: state._id, recordsDone: { $ne: r.need } }, { $addToSet: { recordsDone: r.need } }, { new: true }).lean();
    if (!held) continue;
    state = held;
    if (!ctx.test && (await notLiveItemIds(r.rewards)).length) {
      await ExploreState.updateOne({ _id: state._id }, { $pull: { recordsDone: r.need } }).catch(() => {});
      continue;
    }
    const a = await applyVoyageRewards(state, cfg, r.rewards);
    state = a.state;
    const shown = await pay(ctx, a.rewards, `항해 도착 기록 ${r.need}곳`, `rec:${r.need}`);
    out.push({ need: r.need, rewards: shown });
  }
  return { state, out };
}

// 한 번만 주는 보상(숙련 5단계 · 기록 조각 열두 개) — 자물쇠를 먼저 걸고 지급. 아이템이 아직 실사이트에 없으면 자물쇠를 풀어 다음에 다시
//   lock: { filter, set, unset } — filter 가 맞을 때만 set, 못 주면 unset 으로 되돌린다
async function payOnce(state, ctx, rewards, lock, cell, refId) {
  if (!rewards.length) return { state, shown: [] };
  const held = await ExploreState.findOneAndUpdate({ _id: state._id, ...lock.filter }, lock.set, { new: true }).lean();
  if (!held) return { state, shown: [] };
  if (!ctx.test && (await notLiveItemIds(rewards)).length) {
    await ExploreState.updateOne({ _id: state._id }, lock.unset).catch(() => {});
    return { state, shown: [] };
  }
  // 연료 · 연료 탱크 보상(11/15)은 진행 문서에 바로
  if (rewards.some((r) => r.kind === "fuel" || r.kind === "tank")) {
    const a = await applyVoyageRewards(held, await loadExploreConfig(), rewards);
    return { state: a.state, shown: await pay(ctx, a.rewards, cell, refId) };
  }
  return { state: held, shown: await pay(ctx, rewards, cell, refId) };
}

// ── 정박 인원(11/8 행성별 콘텐츠 5번 "처음 도착한 사람 이름은 남기지 말고 현재 있는 사람만") ──
//    항행 중이 아닌 사람을 행성마다 센다. 1분 캐시(서버리스 인스턴스마다 따로 — 속도용). 얼굴은 지금 행성만 최근 움직인 5명
const harborCache = new Map();
const faceCache = new Map();
const avatarCache = new Map();
const HARBOR_TTL = 60000;
const defaultAvatar = (id) => {
  let n = 0;
  try {
    n = Number((BigInt(id) >> 22n) % 6n);
  } catch {
    n = 0;
  }
  return `https://cdn.discordapp.com/embed/avatars/${n}.png`;
};
async function avatarOf(id) {
  const hit = avatarCache.get(id);
  if (hit && Date.now() - hit.at < 10 * 60000) return hit.url;
  let url = defaultAvatar(id);
  try {
    const r = await fetchGuildMember(id);
    const m = r.status === "ok" ? r.member : null;
    const G = process.env.DISCORD_GUILD_ID;
    if (m?.avatar && G) url = `https://cdn.discordapp.com/guilds/${G}/users/${id}/avatars/${m.avatar}.png?size=64`;
    else if (m?.user?.avatar) url = `https://cdn.discordapp.com/avatars/${id}/${m.user.avatar}.png?size=64`;
  } catch {}
  avatarCache.set(id, { at: Date.now(), url });
  return url;
}
async function harborOf(run, key) {
  const now = Date.now();
  try {
    let c = harborCache.get(run);
    if (!c || now - c.at > HARBOR_TTL) {
      const rows = await ExploreState.aggregate([{ $match: { run, travel: null } }, { $group: { _id: "$at", n: { $sum: 1 } } }]);
      c = { at: now, counts: Object.fromEntries(rows.map((r) => [r._id, r.n])) };
      harborCache.set(run, c);
    }
    const fk = `${run}:${key}`;
    let f = faceCache.get(fk);
    if (!f || now - f.at > HARBOR_TTL) {
      const docs = await ExploreState.find({ run, travel: null, at: key }, { userId: 1 }).sort({ updatedAt: -1 }).limit(5).lean();
      const ids = docs.map((d) => String(d.userId));
      const names = await serverNamesOf(ids);
      f = { at: now, faces: await Promise.all(ids.map(async (id) => ({ name: names.get(id) || "", avatar: await avatarOf(id) }))) };
      faceCache.set(fk, f);
    }
    return { counts: c.counts, faces: f.faces };
  } catch (e) {
    console.error("[explore] 정박 인원 오류", e?.message);
    return { counts: {}, faces: [] };
  }
}

// ── 화면에 줄 모습 ──
async function fullView(state, cfg) {
  return { ...viewOf(state, cfg, await liveEvents()), harbor: await harborOf(state.run, state.at), rewardItems: await rewardItemsOf(cfg) };
}
// 📌 12/31 기록 탭 보상 그림(도착 보상 · Lv.5 보상) — 글자뿐이던 보상을 실제 꾸미기 그림으로. { 아이템 id: 아이콘 · 분류 · 짧은 이름 · 꾸미기 }, 1분 기억
let rewardItemsCache = { key: "", at: 0, map: {} };
async function itemLooksOf(ids) {
  const docs = await catalogFind(Item, { _id: { $in: ids } }, { select: { icon: 1, imageUrl: 1, color: 1, type: 1, rarity: 1, effects: 1, name: 1, category: 1 } });
  return Object.fromEntries(docs.map((d) => [String(d._id), { name: shortNameOf(d.name), kind: resolveCategory(d), icon: d.icon || "", imageUrl: d.imageUrl || "", type: d.type || "", color: d.color || "", rarity: d.rarity || "", cosmetic: cosmeticOf(d) }]));
}
async function rewardItemsOf(cfg) {
  const ids = [...new Set([...cfg.records.flatMap((r) => r.rewards), ...cfg.mastery.each, ...cfg.mastery.all].filter((x) => x.kind === "item" && x.itemId).map((x) => String(x.itemId)))].sort();
  const key = ids.join(","), now = Date.now();
  if (!ids.length) return {};
  if (rewardItemsCache.key === key && now - rewardItemsCache.at < 60000) return rewardItemsCache.map;
  try {
    const map = await itemLooksOf(ids);
    rewardItemsCache = { key, at: now, map };
    return map;
  } catch (e) {
    console.error("[explore] 보상 그림 오류", e?.message);
    return rewardItemsCache.key === key ? rewardItemsCache.map : {};
  }
}
// 보상 한 칸 — 그림은 rewardItems 에서 itemId 로 찾는다
const slimOf = (x) => ({ kind: x.kind, amount: x.amount || 0, itemId: String(x.itemId || ""), days: x.days || 0, label: labelOf(x) });
function viewOf(state, cfg, events) {
  const now = Date.now();
  const { nodes, edges } = worldOfSpot(spotIndexOf(cfg, now), cfg.routes);
  const visited = new Set(state.visited);
  const traveled = new Set(state.routes || []);
  const week = weekOf(now);
  const evDone = state.evWeek === week ? new Set(state.evDone || []) : new Set();
  const lockedLast = !visited.has(LAST_NODE) && visited.size < NODE_KEYS.length - 1;
  const costOf = new Map();
  for (const e of edges) {
    if (e.a === state.at) costOf.set(e.b, e.cost);
    else if (e.b === state.at) costOf.set(e.a, e.cost);
  }
  return {
    test: state.run === TEST_RUN,
    at: state.at,
    fuel: state.fuel,
    tank: tankOf(state, cfg),
    today: state.run === TEST_RUN ? 0 : state.fuelDayEarned || 0,
    fuelRules: cfg.fuel,
    // 11/15 시간 충전 — 다음 칸 시각(ms · 멈췄으면 null) · 받는 연료 상한 · 서버 부스터(마지막으로 본 여부 · 오늘 받았나)
    regenAt: state.fuelTickAt && regenStep(cfg) && state.fuel < tankOf(state, cfg) ? new Date(state.fuelTickAt).getTime() + regenStep(cfg) : null,
    fuelCap: FUEL_CAP,
    // 연료 탱크 업그레이드 — 기본 칸 · 최대 칸 · 한 단계 칸 · 다음 단계 빙옥 값(0 = 끝 · 꺼짐)
    tankUp: { base: cfg.fuel.tank, max: cfg.fuel.tankMax, step: cfg.fuel.tankStep, price: tankPriceOf(state, cfg) },
    // 11/15 기체 — 고른 기체("" = 아직) · 지금 바꿀 수 있나 · 효과 값 · 항행 시간 비율(화면 routePlan 에 그대로)
    craft: craftOf(state),
    craftSwitch: craftSwitchable(state),
    craftRules: cfg.craft,
    craftTimePct: craftTimePct(state, cfg),
    // 11/15 보스 · 코로나 조각 · 개기일식(검은 태양)
    boss: bossView(state, cfg),
    corona: state.corona || 0,
    coronaMax: cfg.eclipse.coronaMax,
    eclipse: { ...eclipseTimes(cfg, now), start: cfg.eclipse.start, end: cfg.eclipse.end },
    booster: !!state.booster,
    boostToday: state.boostDay === kstDay(now),
    count: visited.size,
    total: NODE_KEYS.length,
    weekEndsAt: nextWeekMs(now),
    nodes: nodes.map((n) => {
      const seen = visited.has(n.key), lock = n.key === LAST_NODE && lockedLast, open = costOf.has(n.key) && !lock;
      const known = seen || open;
      return {
        key: n.key,
        name: known ? n.name : "???",
        x: n.x,
        y: n.y,
        r: n.r,
        seen,
        open,
        lock,
        cost: open ? costOf.get(n.key) : null,
        first: !seen && open ? (cfg.first[n.key] || null) : null,
        event: known && !evDone.has(n.key) && eventsAt(events, n.key).length > 0,
      };
    }),
    // 지도에 그리는 길 — open 지금 자리에서 갈 수 있는 길 · done 실제로 지나간 길 · far 나머지(그리지 않음)
    edges: edges.map((e) => ({ ...e, kind: (e.a === state.at && !(e.b === LAST_NODE && lockedLast)) || (e.b === state.at && !(e.a === LAST_NODE && lockedLast)) ? "open" : traveled.has(routeKey(e.a, e.b)) ? "done" : "far" })),
    records: cfg.records.map((r) => ({ need: r.need, done: visited.size >= r.need, rewards: r.rewards.map((x) => labelOf(x)), kinds: r.rewards.map((x) => x.kind), items: r.rewards.map(slimOf) })),
    // 도착한 차례(항해 창 「기록」 탭의 별자리 길) — visited 는 $addToSet 으로 뒤에 붙으므로 들른 차례 그대로다
    order: [...state.visited],
    pending: pendingView(state.pending),
    // 보너스 자리는 연습 도구 「보너스 자리 보기」를 켠 연습 문서에만 보낸다
    landing: state.landing ? { node: state.landing.node, name: NODE_NAME[state.landing.node] || "", again: !!state.landing.again, ...(state.run === TEST_RUN && state.showBonus ? { bonusAt: state.landing.bonusAt } : {}) } : null,
    // 지금 자리에서 오늘 탐사할 수 있나(행성마다 하루 1번 — 11/7 운영자) · 다시 하는 탐사 보상 모습
    canScan: !state.travel && !state.landing && !state.pending && scansToday(state, state.at) < scanRulesOf(cfg, state.at).dailyMax,
    // 오늘 이 행성 탐사 수 · 하루 최대(11/8 하루 여러 번)
    scanUsed: scansToday(state, state.at),
    scanMax: scanRulesOf(cfg, state.at).dailyMax,
    rescan: rescanRewards(cfg, state).map((r) => labelOf(r)),
    // 행성별 콘텐츠(11/8) — 오늘 날씨 { 행성: 날씨 } · 내일 날씨(버려진 관측소 「먼 관측」에 있을 때만) · 탐사에 드는 연료 · 찾은 기록 조각 · 숙련 보상 글
    weather: weatherOf(kstDay(now), cfg),
    weatherTomorrow: wxPreviewAt(state.at, cfg) && !state.travel ? weatherOf(nextDay(kstDay(now)), cfg) : null,
    // 행성별 세부 설정 중 화면 미리 보기에 쓰는 몫(특성 · 숙련 · 날씨 — 11/8)
    planetRules: planetRulesView(cfg),
    scanFuel: scanCost(cfg, state, state.at),
    frags: [...(state.frags || [])],
    masteryReward: cfg.mastery.each.map((x) => labelOf(x)),
    masteryAllReward: cfg.mastery.all.map((x) => labelOf(x)),
    masteryItems: { each: cfg.mastery.each.map(slimOf), all: cfg.mastery.all.map(slimOf) },
    masteryDone: [...(state.masteryDone || [])],
    // 열두 조각 보상 글 · 받았나(11/15 기록 탭 「교신」 쪽)
    fragReward: cfg.frags.all.map((x) => labelOf(x)),
    fragsDone: !!state.fragsDone,
    // 항행 중 — 화면은 startAt ~ endAt 으로 배 자리 · 남은 시간을 그린다(now = 서버 시각, 화면 시계 어긋남 맞춤)
    travel: state.travel
      ? { from: state.travel.from, to: state.travel.to, toName: NODE_NAME[state.travel.to] || "", fromName: NODE_NAME[state.travel.from] || "", mode: state.travel.mode, startAt: new Date(state.travel.startAt).getTime(), endAt: new Date(state.travel.endAt).getTime() }
      : null,
    travelRules: cfg.travel,
    // 프롤로그를 아직 안 봤으면 true — 화면이 처음 들어올 때 한 번 띄운다
    prologue: !state.prologueAt,
    // 첫 안내를 봤나(11/15) — stage PC · win 창(폰). 안 봤으면 화면이 기체 고르기 뒤 한 번 띄운다
    guide: { stage: !!state.guideAt?.stage, win: !!state.guideAt?.win },
    // 기록 탭(11/8) — 이날부터 센 통계 · 행성별 탐사 · 첫 도착 시각(시작점은 문서 만든 때) · 최근 기록 12건(새 것부터)
    stats: { moves: 0, fuelUsed: 0, travelMs: 0, scans: 0, bonusHits: 0, events: 0, xp: 0, point: 0, ...(state.stats || {}) },
    scanN: state.scanN || {},
    firstAt: Object.fromEntries(Object.entries({ ...(state.createdAt ? { [START_NODE]: state.createdAt } : {}), ...(state.firstAt || {}) }).map(([k, v]) => [k, new Date(v).getTime()])),
    log: (state.log || []).slice(-12).reverse().map((e) => ({ t: new Date(e.t).getTime(), k: e.k, node: NODE_NAME[e.node] || "", from: NODE_NAME[e.from] || "", to: NODE_NAME[e.to] || "", mode: e.mode || "", ms: e.ms || 0, hit: !!e.hit, again: !!e.again, text: e.text || "", rewards: e.rewards || [] })),
    now: Date.now(),
    showBonus: state.run === TEST_RUN && !!state.showBonus,
  };
}

// ── 조회 ──
export async function exploreOpenFor(isAdmin) {
  const cfg = await loadExploreConfig();
  return !!runOf(cfg, isAdmin);
}
// isBooster — 세션의 서버 부스터 여부(최대 10분 묵은 값 — 하루 한 번 주는 연료라 충분). 주면 그날 첫 조회에 부스터 연료를 넣고 boost(넣은 칸)로 알린다
export async function getExploreView({ userId, userName = "", isAdmin = false, isBooster }) {
  const cfg = await loadExploreConfig();
  const run = runOf(cfg, isAdmin);
  if (!run) return { ok: true, on: false };
  const ctx = { userId, userName, test: run === TEST_RUN };
  let state = await getState(userId, run, cfg);
  state = await syncFuel(state, cfg);
  const b = await boostFuel(state, cfg, isBooster);
  state = b.state;
  // 도착 시각이 지났으면 지금 도착 처리 — 이 응답이 도착을 처음 알리면 arrive 를 함께 준다(화면이 도착 장면을 튼다)
  const t = await settleTravel(state, cfg, ctx);
  state = t.state;
  const settled = await settleRecords(state, cfg, ctx);
  return { ok: true, on: true, ...(await fullView(settled.state, cfg)), arrive: t.arrive, ...(b.add ? { boost: b.add } : {}) };
}

// ── 도착 처리 — 항행이 끝난 자리에서(첫 도착 · 탐사 지점 · 도착 기록 · 사건) ──
async function arriveAt(state, cfg, ctx, key) {
  // 첫 도착 — 처음 한 번만
  const firstHeld = await ExploreState.findOneAndUpdate({ _id: state._id, visited: { $ne: key } }, { $addToSet: { visited: key } }, { new: true }).lean();
  const first = !!firstHeld;
  let landing = false;
  if (firstHeld) state = firstHeld;
  state = (await note(state._id, { entry: { k: first ? "first" : "arrive", node: key }, set: first ? { [`firstAt.${key}`]: new Date() } : null })) || state;
  if (firstHeld) {
    // 📌 첫 도착 보상은 바로 주지 않는다(운영자 "도착이라고 보상 바로 주지 말고") — 탐사 지점 세 곳 중 하나를 고르면 그때(exploreLand). 보너스 자리 · 종류는 지금 정해 둔다
    // 첫 도착 탐사도 그날 그 행성 탐사로 친다(하루 1번)
    const set = landingSet(cfg, key, craftXp(firstRewards(cfg, key), state, cfg), false, weatherOf(kstDay(), cfg));
    const withLand = await ExploreState.findOneAndUpdate({ _id: state._id, landing: null }, { $set: { landing: set, [`scanDay.${key}`]: kstDay(), [`scanUse.${key}`]: { d: kstDay(), n: 1 } } }, { new: true }).lean();
    if (withLand) {
      state = withLand;
      landing = true;
    }
  }
  // 도착 기록 단계
  const settled = await settleRecords(state, cfg, ctx);
  state = settled.state;
  // 사건 — 그곳에서 이번 주 처음이면 하나
  const week = weekOf();
  if (state.evWeek !== week) {
    const w = await ExploreState.findOneAndUpdate({ _id: state._id, evWeek: state.evWeek }, { $set: { evWeek: week, evDone: [] } }, { new: true }).lean();
    if (w) state = w;
  }
  const events = await liveEvents();
  const pool = (state.evDone || []).includes(key) ? [] : eventsAt(events, key);
  const ev = pickWeighted(pool, (e) => e.weight || 1);
  if (ev) {
    const pending = { eventId: String(ev._id), node: key, title: ev.title, text: ev.text, choices: ev.choices };
    const withEv = await ExploreState.findOneAndUpdate({ _id: state._id, pending: null, evDone: { $ne: key } }, { $set: { pending }, $addToSet: { evDone: key } }, { new: true }).lean();
    if (withEv) {
      state = withEv;
      // 사건마다 만난 수(관리 › 항해 「현황」 · 「사건」, 11/8부터 셈) — 연습은 세지 않는다
      if (!ctx?.test) try { await ExploreEvent.updateOne({ _id: ev._id }, { $inc: { met: 1 } }); } catch {}
    }
  }
  return { state, arrive: { key, name: NODE_NAME[key], first, landing, rewards: [], records: settled.out, event: pendingView(state.pending) } };
}
// 항행이 끝났으면 도착 — 자물쇠: 같은 항행을 비우는 요청 하나만 도착을 처리한다
async function settleTravel(state, cfg, ctx, now = Date.now()) {
  const tr = state.travel;
  if (!tr || new Date(tr.endAt).getTime() > now) return { state, arrive: null };
  const held = await ExploreState.findOneAndUpdate(
    { _id: state._id, "travel.to": tr.to, "travel.endAt": tr.endAt },
    { $set: { at: tr.to, travel: null, updatedAt: new Date() } },
    { new: true }
  ).lean();
  if (!held) return { state: (await ExploreState.findById(state._id).lean()) || state, arrive: null };
  return arriveAt(held, cfg, ctx, tr.to);
}

// ── 출발 — 연료를 빼고 도착 예정 시각을 적는다(11/7 운영자 "실제 도착 시간 · 기본 / 초고속"). 도착은 그 시각이 지난 뒤 settleTravel ──
export async function exploreMove({ userId, userName = "", isAdmin = false, to, mode }) {
  const cfg = await loadExploreConfig();
  const run = runOf(cfg, isAdmin);
  if (!run) return refusal(403, "항해를 이용할 수 없습니다.");
  const key = String(to || "");
  if (!NODE_KEYS.includes(key)) return refusal(400, "존재하지 않는 지역입니다.");
  const how = mode === "hyper" ? "hyper" : "base";
  const ctx = { userId, userName, test: run === TEST_RUN };
  let state = await getState(userId, run, cfg);
  state = await syncFuel(state, cfg);
  state = (await settleTravel(state, cfg, ctx)).state;
  if (state.travel) return refusal(409, "항행 중입니다.");
  if (state.landing) return refusal(409, "탐사 지점을 먼저 선택해 주십시오.");
  if (state.pending) return refusal(409, "진행 중인 사건을 먼저 완료해 주십시오.");
  if (state.at === key) return refusal(400, "현재 위치입니다.");
  const { edges } = worldOfSpot(spotIndexOf(cfg), cfg.routes);
  const edge = edges.find((e) => (e.a === state.at && e.b === key) || (e.b === state.at && e.a === key));
  if (!edge) return refusal(400, "연결된 항로가 없습니다.");
  if (key === LAST_NODE && !state.visited.includes(LAST_NODE) && state.visited.length < NODE_KEYS.length - 1) return refusal(403, "개방되지 않은 지역입니다.");
  if (how === "hyper" && hyperBlocked(key, cfg)) return refusal(400, "초고속 항행으로 갈 수 없는 지역입니다.");
  // 특성(소용돌이 · 렌즈 · 떠도는 행성) · 오늘 날씨(태양풍 · 자기 폭풍)를 넣은 연료 · 시간
  const plan = routePlan({ from: state.at, to: key, cost: edge.cost, mode: how, rules: cfg.travel, weather: weatherOf(kstDay(), cfg), R: cfg, timePct: craftTimePct(state, cfg) });
  if (state.fuel < plan.fuel) return refusal(400, "연료가 부족합니다.");

  // 자물쇠 — 있던 자리 · 연료가 그대로이고 항행 · 탐사 · 사건이 없을 때만. 두 번 눌러도 한 번만 떠난다
  const now = Date.now();
  const travel = { from: state.at, to: key, mode: how, cost: plan.fuel, startAt: new Date(now), endAt: new Date(now + plan.ms) };
  const moved = await ExploreState.findOneAndUpdate(
    { _id: state._id, at: state.at, fuel: { $gte: plan.fuel }, pending: null, landing: null, travel: null },
    { $inc: { fuel: -plan.fuel, moves: 1 }, $set: { travel, updatedAt: new Date() }, $addToSet: { routes: routeKey(state.at, key) } },
    { new: true }
  ).lean();
  if (!moved) return refusal(409, "다시 시도해 주십시오.");
  const noted = await note(moved._id, { stats: { moves: 1, fuelUsed: plan.fuel, travelMs: plan.ms }, entry: { k: "depart", from: travel.from, to: key, mode: how, ms: plan.ms } });
  return { ok: true, view: { on: true, ...(await fullView(await startTick(noted || moved, cfg, now), cfg)) } };
}

// ── 항행 중 초고속 전환(12/30) — 연료를 빼고 남은 시간을 줄인다(lib/explorePlanets hyperPlan). 한 항행에 한 번(그 뒤로는 초고속 항행) ──
//    도착 시각이 지난 항행은 여기서 도착 처리하지 않는다 — 화면이 다시 읽을 때(getExploreView) 도착 장면과 함께 처리된다
export async function exploreHyper({ userId, isAdmin = false }) {
  const cfg = await loadExploreConfig();
  const run = runOf(cfg, isAdmin);
  if (!run) return refusal(403, "항해를 이용할 수 없습니다.");
  const state = await syncFuel(await getState(userId, run, cfg), cfg);
  const tr = state.travel, now = Date.now();
  if (!tr) return refusal(409, "항행 중이 아닙니다.");
  if (tr.mode !== "base") return refusal(409, "이미 초고속 항행 중입니다.");
  if (hyperBlocked(tr.to, cfg)) return refusal(400, "초고속 항행으로 갈 수 없는 지역입니다.");
  const plan = hyperPlan({ travel: tr, rules: cfg.travel, R: cfg, now });
  if (!plan) return refusal(409, "곧 도착합니다.");
  if (state.fuel < plan.fuel) return refusal(400, "연료가 부족합니다.");
  // 자물쇠 — 읽은 그 항행이 그대로일 때만(두 번 눌러도 연료는 한 번)
  const held = await ExploreState.findOneAndUpdate(
    { _id: state._id, "travel.to": tr.to, "travel.endAt": tr.endAt, "travel.mode": "base", fuel: { $gte: plan.fuel } },
    { $inc: { fuel: -plan.fuel }, $set: { travel: { ...tr, mode: "hyper", cost: (tr.cost || 0) + plan.fuel, startAt: new Date(plan.startAt), endAt: new Date(plan.endAt) }, updatedAt: new Date() } },
    { new: true }
  ).lean();
  if (!held) return refusal(409, "다시 시도해 주십시오.");
  const noted = await note(held._id, { stats: { fuelUsed: plan.fuel, travelMs: plan.endAt - new Date(tr.endAt).getTime() }, entry: { k: "hyper", from: tr.from, to: tr.to, mode: "hyper", ms: plan.left } });
  return { ok: true, view: { on: true, ...(await fullView(await startTick(noted || held, cfg, now), cfg)) } };
}

// ── 탐사(행성마다 하루 1번) — 📌 11/7 운영자 "탐사 가능한 기준이 뭔데" → 「행성마다 하루 1번」 ──
//    머무는 행성에서 오늘 아직 탐사하지 않았으면 탐사 지점 세 곳을 연다(고르면 exploreLand 가 rescan 보상 + 보너스). 첫 도착 탐사도 그날 1번으로 친다
export async function exploreScan({ userId, userName = "", isAdmin = false }) {
  const cfg = await loadExploreConfig();
  const run = runOf(cfg, isAdmin);
  if (!run) return refusal(403, "항해를 이용할 수 없습니다.");
  const ctx = { userId, userName, test: run === TEST_RUN };
  let state = await getState(userId, run, cfg);
  state = await syncFuel(state, cfg); // 시간 충전으로 찬 칸까지 넣고 연료를 본다
  state = (await settleTravel(state, cfg, ctx)).state;
  if (state.travel) return refusal(409, "항행 중입니다.");
  if (state.landing) return refusal(409, "탐사 지점을 먼저 선택해 주십시오.");
  if (state.pending) return refusal(409, "진행 중인 사건을 먼저 완료해 주십시오.");
  const today = kstDay(), at = state.at;
  const used = scansToday(state, at, today);
  if (used >= scanRulesOf(cfg, at).dailyMax) return refusal(409, "금일 이 지역 탐사를 완료했습니다.");
  // 연료 — 두 번째부터 extraFuel, 검은 태양 「멈춘 계기」는 늘 1 더
  const need = scanCost(cfg, state, at, today);
  if (need && state.fuel < need) return refusal(400, "연료가 부족합니다.");
  // 보상 — 숙련 · 특성 · 날씨 배수, 유성 무덤 「잔해 수집」은 가끔 빙옥 1
  const rewards = rescanRewards(cfg, state, at, today);
  const debris = debrisOf(at, cfg);
  if (debris.pct > 0 && Math.random() * 100 < debris.pct) rewards.push({ kind: "point", amount: debris.amount });
  // 자물쇠 — 그 행성 오늘 탐사가 아직이고 항행 · 탐사 · 사건이 없을 때만(연료가 들면 그만큼 있을 때만)
  const held = await ExploreState.findOneAndUpdate(
    // 오늘 횟수가 읽은 그대로일 때만(두 번 눌러도 한 번) — 처음 · 이어서 · 예전 문서(scanDay 만) 세 경우
    { _id: state._id, at, landing: null, pending: null, travel: null, ...(used === 0 ? { [`scanDay.${at}`]: { $ne: today }, [`scanUse.${at}.d`]: { $ne: today } } : (state.scanUse || {})[at]?.d === today ? { [`scanUse.${at}.d`]: today, [`scanUse.${at}.n`]: used } : { [`scanDay.${at}`]: today, [`scanUse.${at}.d`]: { $ne: today } }), ...(need ? { fuel: { $gte: need } } : {}) },
    { $set: { landing: landingSet(cfg, at, rewards, true, weatherOf(today, cfg)), [`scanDay.${at}`]: today, [`scanUse.${at}`]: { d: today, n: used + 1 }, updatedAt: new Date() }, ...(need ? { $inc: { fuel: -need } } : {}) },
    { new: true }
  ).lean();
  if (!held) return refusal(409, "다시 시도해 주십시오.");
  return { ok: true, view: { on: true, ...(await fullView(need ? await startTick(held, cfg) : held, cfg)) } };
}

// ── 개기일식 · 보스(11/15) ──
export const BOSS_STAGES = 5;
const ECLIPSE_NODE = "eclipse";
const kstHour = (ms = Date.now()) => new Date(Number(ms) + KST).getUTCHours();
const eclipseOn = (cfg, ms = Date.now()) => { const h = kstHour(ms), { start, end } = cfg.eclipse; return start < end ? h >= start && h < end : h >= start || h < end; };
// 다음 개기일식 시작 · 지금 것의 끝(ms) — 화면 시계
function eclipseTimes(cfg, ms = Date.now()) {
  const day = kstDay(ms), base = dayStartMs(day), { start, end } = cfg.eclipse;
  const s0 = base + start * 3600000, e0 = base + end * 3600000 + (end <= start ? DAY : 0);
  const next = (t) => [t - DAY, t, t + DAY].find((v) => v > ms);
  return eclipseOn(cfg, ms) ? { on: true, endsAt: next(e0) } : { on: false, startsAt: next(s0) };
}
const bossTriesToday = (state, today = kstDay()) => (state?.bossTries?.d === today ? state.bossTries.n || 0 : 0);
// 보스에 도전할 수 있나 — 사건의 지평선에 정박 · 항행 · 탐사 · 사건 없음(관리자 연습은 계정 메뉴 「관리 도구」 「문지기 연습」 — 서버를 거치지 않음)
const bossReady = (state) => state.at === LAST_NODE && !state.travel && !state.landing && !state.pending;
const bossEndingOf = (state) => (!state.bossWonAt ? "" : (state.frags || []).length >= NODE_KEYS.length ? "true" : "door");
function bossView(state, cfg) {
  return {
    cleared: state.bossCleared || 0,
    stages: BOSS_STAGES,
    won: !!state.bossWonAt,
    order: state.bossOrder || 0,
    ending: bossEndingOf(state),
    tries: bossTriesToday(state),
    triesMax: cfg.boss.dailyTries,
    fuel: cfg.boss.fuel,
    ready: bossReady(state),
    rewards: cfg.boss.rewards.map((x) => labelOf(x)),
    trueRewards: cfg.boss.trueRewards.map((x) => labelOf(x)),
  };
}
// 도전 시작 — 연료를 빼고 도전권(id)을 준다. 이긴 뒤에도 다시 도전할 수 있다(보상 없음 · 1단계부터)
export async function exploreBossStart({ userId, isAdmin = false }) {
  const cfg = await loadExploreConfig();
  const run = runOf(cfg, isAdmin);
  if (!run) return refusal(403, "항해를 이용할 수 없습니다.");
  let state = await getState(userId, run, cfg);
  state = await syncFuel(state, cfg);
  if (!bossReady(state)) return refusal(409, "사건의 지평선에 정박해야 도전할 수 있습니다.");
  const today = kstDay(), tries = bossTriesToday(state, today);
  if (cfg.boss.dailyTries && tries >= cfg.boss.dailyTries) return refusal(409, "금일 도전을 모두 사용했습니다.");
  const need = cfg.boss.fuel;
  if (need && state.fuel < need) return refusal(400, "연료가 부족합니다.");
  // 11/19 운영자 "죽으면 처음부터 진행되게" — 늘 1단계부터(이어 하기 없음)
  const from = 1;
  const id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const runDoc = { id, from, at: new Date(), corona: state.corona || 0 };
  const held = await ExploreState.findOneAndUpdate(
    { _id: state._id, fuel: state.fuel, ...(need ? { fuel: { $gte: need } } : {}) },
    { $set: { bossRun: runDoc, bossTries: { d: today, n: tries + 1 }, updatedAt: new Date() }, ...(need ? { $inc: { fuel: -need } } : {}) },
    { new: true }
  ).lean();
  if (!held) return refusal(409, "다시 시도해 주십시오.");
  const ticked = need ? await startTick(held, cfg) : held;
  return { ok: true, run: { id, from, corona: runDoc.corona, replay: !!state.bossWonAt }, view: { on: true, ...(await fullView(ticked, cfg)) } };
}
// 도전 끝 — cleared 이번에 깬 마지막 단계(from-1 이면 하나도 못 깸) · won 다섯 단계를 다 깼나 · corona 쓴 조각 수
//   브라우저가 낸 결과라 서버는 도전권 · 걸린 시간(단계마다 최소 초) · 조각 수만 거른다
export async function exploreBossEnd({ userId, userName = "", isAdmin = false, id, cleared, won, corona }) {
  const cfg = await loadExploreConfig();
  const run = runOf(cfg, isAdmin);
  if (!run) return refusal(403, "항해를 이용할 수 없습니다.");
  const ctx = { userId, userName, test: run === TEST_RUN };
  const state = await getState(userId, run, cfg);
  const R = state.bossRun;
  if (!R || R.id !== String(id || "")) return refusal(409, "도전 기록이 없습니다.");
  const from = R.from || 1;
  let upto = clampInt(cleared, from - 1, BOSS_STAGES, from - 1);
  const win = !!won && upto >= BOSS_STAGES;
  const elapsed = Date.now() - new Date(R.at).getTime();
  const need = Math.max(0, upto - from + 1) * cfg.boss.minStageSec * 1000;
  if (elapsed < need) upto = from - 1; // 너무 빨리 깼다는 기록 — 깬 단계는 인정하지 않는다
  const used = clampInt(corona, 0, R.corona || 0, 0);
  const replay = !!state.bossWonAt;
  const set = { bossRun: null, updatedAt: new Date() };
  if (!replay) set.bossCleared = Math.max(state.bossCleared || 0, upto);
  // 자물쇠 — 같은 도전권을 비우는 요청 하나만
  let cur = await ExploreState.findOneAndUpdate({ _id: state._id, "bossRun.id": R.id }, { $set: set, ...(used ? { $inc: { corona: -used } } : {}) }, { new: true }).lean();
  if (!cur) return refusal(409, "이미 처리된 도전입니다.");
  let result = { cleared: upto, won: false, replay };
  if (win && elapsed >= need && !replay) {
    const order = (await ExploreState.countDocuments({ run, bossWonAt: { $ne: null } })) + 1;
    const w = await ExploreState.findOneAndUpdate({ _id: cur._id, bossWonAt: null }, { $set: { bossWonAt: new Date(), bossOrder: order, bossCleared: BOSS_STAGES } }, { new: true }).lean();
    if (w) {
      cur = w;
      const shown = await pay(ctx, cfg.boss.rewards, "항해 문지기 격파", "boss:won");
      let trueShown = [];
      if (bossEndingOf(cur) === "true" && cfg.boss.trueRewards.length) {
        const t = await ExploreState.findOneAndUpdate({ _id: cur._id, bossTruePaid: { $ne: true } }, { $set: { bossTruePaid: true } }, { new: true }).lean();
        if (t) { cur = t; trueShown = await pay(ctx, cfg.boss.trueRewards, "항해 진 엔딩 귀환", "boss:true"); }
      }
      cur = (await note(cur._id, { entry: { k: "boss", node: LAST_NODE, text: `문지기 격파 ${order}번째`, rewards: [...shown, ...trueShown].map((r) => r.label) } })) || cur;
      result = { cleared: BOSS_STAGES, won: true, order, ending: bossEndingOf(cur), rewards: shown, trueRewards: trueShown, replay: false };
    }
  } else if (win && replay) result = { cleared: BOSS_STAGES, won: true, replay: true, ending: bossEndingOf(cur) };
  return { ok: true, result, view: { on: true, ...(await fullView(cur, cfg)) } };
}

// ── 기체 고르기 · 바꾸기(11/15) — 처음은 어디서나, 그 뒤는 초승 정거장에 정박했을 때만 ──
export async function exploreCraft({ userId, isAdmin = false, craft }) {
  const cfg = await loadExploreConfig();
  const run = runOf(cfg, isAdmin);
  if (!run) return refusal(403, "항해를 이용할 수 없습니다.");
  const pick = String(craft || "");
  if (!CRAFTS.includes(pick)) return refusal(400, "존재하지 않는 기체입니다.");
  const state = await getState(userId, run, cfg);
  if (craftOf(state) === pick) return { ok: true, result: { craft: pick, name: CRAFT_NAME[pick], same: true }, view: { on: true, ...(await fullView(state, cfg)) } };
  if (!craftSwitchable(state)) return refusal(409, "기체는 초승 정거장에서 바꿀 수 있습니다.");
  // 자물쇠 — 읽은 기체 그대로일 때만(두 번 눌러도 한 번)
  const next = await ExploreState.findOneAndUpdate(
    { _id: state._id, craft: state.craft ? state.craft : { $in: [null, ""] } },
    { $set: { craft: pick, craftAt: new Date(), updatedAt: new Date() } },
    { new: true }
  ).lean();
  if (!next) return refusal(409, "다시 시도해 주십시오.");
  return { ok: true, result: { craft: pick, name: CRAFT_NAME[pick] }, view: { on: true, ...(await fullView(next, cfg)) } };
}

// ── 연료 탱크 빙옥 업그레이드(11/15) — 한 단계(tankStep 칸)씩, 값은 단계마다(tankPrices). 연습은 빙옥을 받지 않는다 ──
export async function exploreTankBuy({ userId, userName = "", isAdmin = false, expect }) {
  const cfg = await loadExploreConfig();
  const run = runOf(cfg, isAdmin);
  if (!run) return refusal(403, "항해를 이용할 수 없습니다.");
  const test = run === TEST_RUN;
  let state = await getState(userId, run, cfg);
  state = await syncFuel(state, cfg);
  const price = tankPriceOf(state, cfg);
  if (tankOf(state, cfg) >= cfg.fuel.tankMax) return refusal(409, "연료 탱크가 최대입니다.");
  if (!price) return refusal(409, "지금은 업그레이드할 수 없습니다.");
  // 화면이 본 값과 다르면(그 사이 관리자가 값을 바꿈) 받지 않는다
  if (expect !== undefined && Number(expect) !== price) return refusal(409, "업그레이드 값이 바뀌었습니다. 다시 확인해 주십시오.", { code: "PRICE_CHANGED" });
  const stage = Math.floor(Math.max(0, Number(state.tankBonus) || 0) / cfg.fuel.tankStep) + 1;
  if (!test) {
    const paid = await addPoints(userId, -price);
    if (!paid) return refusal(400, "빙옥이 부족합니다.", { code: "NO_POINT" });
  }
  const g = await giveTank(state, cfg, cfg.fuel.tankStep, false);
  if (!g.tank) {
    // 그 사이 다른 요청이 올렸다 — 빙옥을 돌려준다
    if (!test) await addPoints(userId, price);
    return refusal(409, "다시 시도해 주십시오.");
  }
  if (!test) await logWallet({ userId, currency: "point", amount: -price, kind: "explore-tank", label: `연료 탱크 ${stage}단계`, refId: `tank:${cfg.run}:${stage}` });
  return { ok: true, result: { tank: tankOf(g.state, cfg), add: g.tank, price: test ? 0 : price }, view: { on: true, ...(await fullView(g.state, cfg)) } };
}

// ── 프롤로그 봄(11/8 「끊기지 않은 신호」) — 출항 · 건너뛰기에서. 한 번 적으면 다시 띄우지 않는다(기록 탭 다시 보기는 화면만) ──
export async function exploreSeenPrologue({ userId, isAdmin = false }) {
  const cfg = await loadExploreConfig();
  const run = runOf(cfg, isAdmin);
  if (!run) return refusal(403, "항해를 이용할 수 없습니다.");
  const state = await getState(userId, run, cfg);
  if (!state.prologueAt) await ExploreState.updateOne({ _id: state._id, prologueAt: null }, { $set: { prologueAt: new Date() } });
  return { ok: true };
}

// ── 시즌 3 시작 영상(12/30 — app/level/OpeningFilm) — LEVEL 에 들어올 때 한 번. 봤는지는 회차 문서 openingAt(연습 문서는 따로라 테스트가 본 회차를 건드리지 않는다) ──
//    exploreOpeningPeek — LEVEL 입구용(/api/explore?peek=1): 열려 있는지(on) + 영상을 틀 차례인지(opening) + 폰 카드 아래 띠에 보일 지금 자리(spot). 읽기만 한다(문서를 만들지 않는다).
//      틀 차례 = 항해가 이 사람에게 열림 + 시즌 3 시작 뒤(테스트 사이트는 지금부터 — SEASON3_LOOK) + 아직 안 봄
//    exploreSeenOpening — 끝 화면(끝까지 봄 · 건너뜀)에서 적는다. 한 번 적으면 다시 틀지 않는다
const OPENING_FROM = seasonStartMs(seasonByNumber(3));
export async function exploreOpeningPeek({ userId, isAdmin = false }) {
  const cfg = await loadExploreConfig();
  const run = runOf(cfg, isAdmin);
  if (!run) return { on: false, opening: false };
  const state = await ExploreState.findOne({ userId, run }, { openingAt: 1, prologueAt: 1, at: 1, travel: 1, scanUse: 1, scanDay: 1, "landing.node": 1, "pending.node": 1 }).lean();
  const early = !SEASON3_LOOK && Date.now() < OPENING_FROM;
  return { on: true, opening: !early && !state?.openingAt, spot: spotView(state, cfg) };
}
// 띠(app/level/VoyageStrip)에 보일 몫 — 항행은 남은 시간(ms)으로 준다(기기 시계가 어긋나도 맞게). 도착 처리는 항해에 들어갈 때(settleTravel)라 여기서는 0 까지만
function spotView(state, cfg) {
  const at = state?.at || START_NODE, tr = state?.travel;
  return {
    at,
    name: NODE_NAME[at] || "",
    used: scansToday(state, at),
    max: scanRulesOf(cfg, at).dailyMax,
    begun: !!state?.prologueAt,
    todo: state?.landing ? "landing" : state?.pending ? "event" : "",
    travel: tr ? { to: tr.to, toName: NODE_NAME[tr.to] || "", left: Math.max(0, new Date(tr.endAt).getTime() - Date.now()) } : null,
  };
}
export async function exploreSeenOpening({ userId, isAdmin = false }) {
  const cfg = await loadExploreConfig();
  const run = runOf(cfg, isAdmin);
  if (!run) return refusal(403, "항해를 이용할 수 없습니다.");
  const state = await getState(userId, run, cfg);
  if (!state.openingAt) await ExploreState.updateOne({ _id: state._id, openingAt: null }, { $set: { openingAt: new Date() } });
  return { ok: true };
}

// ── 첫 안내 봄(11/15 코치마크) — 끝내거나 건너뛰면 그 화면(stage | win) 몫만 적는다. 한 번 적으면 다시 띄우지 않는다 ──
export async function exploreSeenGuide({ userId, isAdmin = false, kind }) {
  if (kind !== "stage" && kind !== "win") return refusal(400, "잘못된 요청입니다.");
  const cfg = await loadExploreConfig();
  const run = runOf(cfg, isAdmin);
  if (!run) return refusal(403, "항해를 이용할 수 없습니다.");
  const state = await getState(userId, run, cfg);
  if (!state.guideAt?.[kind]) await ExploreState.updateOne({ _id: state._id, [`guideAt.${kind}`]: { $in: [null] } }, { $set: { [`guideAt.${kind}`]: new Date() } });
  return { ok: true };
}

// ── 사건 고르기 ──
export async function exploreChoose({ userId, userName = "", isAdmin = false, choice }) {
  const cfg = await loadExploreConfig();
  const run = runOf(cfg, isAdmin);
  if (!run) return refusal(403, "항해를 이용할 수 없습니다.");
  const ctx = { userId, userName, test: run === TEST_RUN };
  // 시간 충전으로 찬 칸을 먼저 넣는다 — 사건 연료로 가득 차며 시계가 멈출 때 쌓인 몫이 사라지지 않게
  const state = await syncFuel(await getState(userId, run, cfg), cfg);
  if (state.landing) return refusal(409, "탐사 지점을 먼저 선택해 주십시오.");
  const p = state.pending;
  if (!p) return refusal(409, "진행 중인 사건이 없습니다.");
  const c = p.choices?.[clampInt(choice, 0, 99, -1)];
  if (!c) return refusal(400, "선택할 수 없는 항목입니다.");
  // 자물쇠 — 사건을 비우는 요청 하나만 결과를 받는다
  const held = await ExploreState.findOneAndUpdate({ _id: state._id, "pending.eventId": p.eventId, "pending.node": p.node }, { $set: { pending: null, updatedAt: new Date() } }, { new: true }).lean();
  if (!held) return refusal(409, "이미 처리된 사건입니다.");
  let cur = held;

  // 고를 수 있는 결과 — 이번 주 빙옥 상한을 다 받았으면 빙옥 결과는 빼고, 아직 실사이트에 없는 아이템 결과도 뺀다
  const week = weekOf();
  const usedPoint = cur.pointWeek === week ? cur.pointWeekN || 0 : 0;
  let outcomes = c.outcomes || [];
  if (usedPoint >= cfg.pointWeekly) outcomes = outcomes.filter((o) => !o.point);
  if (!ctx.test) {
    const items = outcomes.filter((o) => o.itemId).map((o) => ({ kind: "item", itemId: o.itemId }));
    const dead = new Set(items.length ? await notLiveItemIds(items) : []);
    outcomes = outcomes.filter((o) => !o.itemId || !dead.has(o.itemId));
  }
  const o = pickWeighted(outcomes, (x) => x.weight || 1);
  const list = [];
  if (o) {
    if (o.xpMax > 0) {
      const raw = o.xpMin + Math.random() * (o.xpMax - o.xpMin);
      list.push({ kind: "xp", amount: Math.round(raw / 100) * 100 || o.xpMin });
    }
    if (o.point > 0) {
      // 상한 자물쇠 — 그 주 값이 그대로일 때만 늘린다(동시 요청은 사건 자물쇠가 이미 막았다)
      const nextN = usedPoint + o.point;
      const ok = await ExploreState.findOneAndUpdate({ _id: cur._id }, { $set: { pointWeek: week, pointWeekN: nextN } }, { new: true }).lean();
      if (ok) {
        cur = ok;
        list.push({ kind: "point", amount: o.point });
      }
    }
    if (o.fuel > 0) {
      // 📌 11/15 받는 연료 — 최대 칸을 넘어도 쌓는다(예전엔 넘친 몫을 버리고 「연료 +n」만 보였다). 보이는 수 = 실제로 넣은 칸
      const g = await giveFuel(cur, cfg, o.fuel);
      cur = g.state;
      if (g.add > 0) list.push({ kind: "fuel", amount: g.add });
    }
    if (o.itemId) list.push({ kind: "item", itemId: o.itemId, itemName: o.itemName, days: o.days, amount: 0 });
  }
  const rewards = await pay(ctx, list, `항해 사건 ${p.title}`, `ev:${p.eventId}:${week}`);
  cur = (await note(cur._id, { stats: { events: 1, xp: sumOf(list, "xp"), point: sumOf(list, "point") }, entry: { k: "event", node: p.node, text: `「${p.title}」`, rewards: rewards.map((r) => r.label) } })) || cur;
  return {
    ok: true,
    result: { text: o?.text || "", rewards },
    view: { on: true, ...(await fullView(cur, cfg)) },
  };
}

// ── 탐사 지점 고르기(첫 도착) ──
//    세 곳 중 하나 — 고르면 첫 도착 보상을 주고, 보너스 자리를 맞히면 보너스를 더 준다. 자물쇠로 한 번만
export async function exploreLand({ userId, userName = "", isAdmin = false, spot }) {
  const cfg = await loadExploreConfig();
  const run = runOf(cfg, isAdmin);
  if (!run) return refusal(403, "항해를 이용할 수 없습니다.");
  const ctx = { userId, userName, test: run === TEST_RUN };
  const state = await syncFuel(await getState(userId, run, cfg), cfg); // 보너스 연료 전에 시간 충전 몫부터
  const L = state.landing;
  if (!L) return refusal(409, "진행 중인 탐사가 없습니다.");
  const n = Number(spot), pick = Number.isInteger(n) && n >= 0 && n <= 2 ? n : -1; // 범위 밖은 끝값으로 눌러 받지 않고 거절
  if (pick < 0) return refusal(400, "선택할 수 없는 지점입니다.");
  const held = await ExploreState.findOneAndUpdate({ _id: state._id, "landing.node": L.node }, { $set: { landing: null, updatedAt: new Date() } }, { new: true }).lean();
  if (!held) return refusal(409, "이미 처리된 탐사입니다.");
  let cur = held;
  const list = [...(L.rewards || [])];
  // 보너스 자리 — 첫 자리 + 여명의 운해 · 유성우로 늘어난 자리
  const hit = (pick === L.bonusAt || (L.bonusMore || []).includes(pick)) && !!L.bonus;
  let bonus = null;
  if (hit) {
    if (L.bonus.kind === "fuel") {
      // 📌 11/15 받는 연료 — 최대 칸을 넘어도 쌓는다. 받는 연료 상한(FUEL_CAP)이라 한 칸도 못 넣으면 XP 로
      const g = await giveFuel(cur, cfg, L.bonus.amount);
      cur = g.state;
      if (g.add > 0) bonus = { kind: "fuel", amount: g.add };
      else if (landRulesOf(cfg, L.node).xp > 0) bonus = { kind: "xp", amount: landRulesOf(cfg, L.node).xp };
    } else bonus = { kind: "xp", amount: L.bonus.amount };
    if (bonus) list.push(bonus);
  }
  const rewards = await pay(ctx, list, L.again ? `항해 탐사 ${NODE_NAME[L.node]}` : `항해 첫 도착 ${NODE_NAME[L.node]}`, L.again ? `scan:${L.node}:${kstDay()}` : `first:${L.node}`);
  const before = masteryOf((cur.scanN || {})[L.node] || 0, masteryNeedsOf(L.node, cfg));
  cur = (await note(cur._id, { stats: { scans: 1, bonusHits: hit && bonus ? 1 : 0, xp: sumOf(list, "xp"), point: sumOf(list, "point") }, inc: { [`scanN.${L.node}`]: 1 }, entry: { k: "scan", node: L.node, again: !!L.again, hit: !!(hit && bonus), text: hit && bonus ? `보너스 발견 ${labelOf(bonus)}` : "", rewards: rewards.map((r) => r.label) } })) || cur;
  const extra = await afterScan(cur, cfg, ctx, L.node, before);
  // 11/15 개기일식 시간에 검은 태양을 탐사하면 코로나 조각 +1(최대 coronaMax)
  let coronaGot = 0;
  if (L.node === ECLIPSE_NODE && eclipseOn(cfg)) {
    const c = await ExploreState.findOneAndUpdate({ _id: extra.state._id, corona: { $lt: cfg.eclipse.coronaMax } }, { $inc: { corona: 1 } }, { new: true }).lean();
    if (c) { extra.state = c; coronaGot = 1; }
  }
  cur = extra.state;
  return {
    ok: true,
    // bonusAt — 맞혔으면 고른 자리(보너스 자리가 여럿이어도 화면은 고른 곳을 금색으로), 빗나가면 첫 자리(화면은 빗나간 보너스 자리를 보이지 않는다)
    result: { node: L.node, name: NODE_NAME[L.node], spot: pick, bonusAt: hit ? pick : L.bonusAt, hit, bonus: bonus ? labelOf(bonus) : null, rewards, again: !!L.again, mastery: extra.mastery, frag: extra.frag, finale: extra.finale, extra: extra.shown, corona: coronaGot },
    view: { on: true, ...(await fullView(cur, cfg)) },
  };
}

// ── 탐사 뒤(11/8 행성별 콘텐츠) — 숙련 단계 오름 · 5단계 보상 · 모두 5단계 보상 · 기록 조각 · 열두 조각 보상 ──
//    shown: [{ title, rewards:[{kind,label}] }] — 탐사 보고에 따로 보이는 보상 묶음
async function afterScan(state, cfg, ctx, node, before) {
  const out = { state, mastery: null, frag: null, finale: false, shown: [] };
  const after = masteryOf((state.scanN || {})[node] || 0, masteryNeedsOf(node, cfg));
  if (after > before) out.mastery = { from: before, to: after };
  // 숙련 5단계 — 그 행성 보상 한 번
  if (after >= MASTERY_MAX && !(state.masteryDone || []).includes(node)) {
    const r = await payOnce(out.state, ctx, cfg.mastery.each, { filter: { masteryDone: { $ne: node } }, set: { $addToSet: { masteryDone: node } }, unset: { $pull: { masteryDone: node } } }, `항해 탐사 레벨 ${NODE_NAME[node]}`, `mastery:${node}`);
    out.state = r.state;
    if (r.shown.length) out.shown.push({ title: `${NODE_NAME[node]} 탐사 레벨 5`, rewards: r.shown });
  }
  // 모두 5단계 — 한 번
  const allDone = NODE_KEYS.every((k) => masteryOf((out.state.scanN || {})[k] || 0, masteryNeedsOf(k, cfg)) >= MASTERY_MAX);
  if (allDone && !(out.state.masteryDone || []).includes("*all")) {
    const r = await payOnce(out.state, ctx, cfg.mastery.all, { filter: { masteryDone: { $ne: "*all" } }, set: { $addToSet: { masteryDone: "*all" } }, unset: { $pull: { masteryDone: "*all" } } }, "항해 탐사 레벨 모두 5", "mastery:all");
    out.state = r.state;
    if (r.shown.length) out.shown.push({ title: "모든 행성 탐사 레벨 5", rewards: r.shown });
  }
  // 기록 조각 — 그 행성 것을 아직 못 찾았고 열려 있으면(지평선은 나머지 열하나 뒤). 확률, 네 번째 시도엔 반드시
  const frags = out.state.frags || [];
  // 전파 교란(조각 막는 날씨)인 날은 뽑지도 시도 수를 올리지도 않는다(11/8 운영자 날씨 6종)
  if (!frags.includes(node) && fragOpen(node, frags, cfg) && !fragBlocked(node, weatherOf(kstDay(), cfg), cfg)) {
    const tries = ((out.state.fragTry || {})[node] || 0) + 1;
    const found = tries >= fragPityOf(node, cfg) || Math.random() * 100 < fragChance(node, weatherOf(kstDay(), cfg), cfg);
    if (found) {
      const got = await ExploreState.findOneAndUpdate({ _id: out.state._id, frags: { $ne: node } }, { $addToSet: { frags: node }, $set: { [`fragTry.${node}`]: 0 } }, { new: true }).lean();
      if (got) {
        out.state = got;
        out.frag = { key: node, count: got.frags.length };
        const noted = await note(got._id, { entry: { k: "frag", node } });
        if (noted) out.state = noted;
      }
    } else {
      const t = await ExploreState.findOneAndUpdate({ _id: out.state._id }, { $inc: { [`fragTry.${node}`]: 1 } }, { new: true }).lean();
      if (t) out.state = t;
    }
  }
  // 열두 조각 — 「마지막 교신」 한 번(보상은 설정에 있으면)
  if ((out.state.frags || []).length >= NODE_KEYS.length && !out.state.fragsDone) {
    out.finale = !!out.frag;
    const r = cfg.frags.all.length
      ? await payOnce(out.state, ctx, cfg.frags.all, { filter: { fragsDone: { $ne: true } }, set: { $set: { fragsDone: true } }, unset: { $set: { fragsDone: false } } }, "항해 기록 조각 열두 개", "frags:all")
      : { state: (await ExploreState.findOneAndUpdate({ _id: out.state._id, fragsDone: { $ne: true } }, { $set: { fragsDone: true } }, { new: true }).lean()) || out.state, shown: [] };
    out.state = r.state;
    if (r.shown.length) out.shown.push({ title: "마지막 교신", rewards: r.shown });
    // 11/15 이미 문지기를 이겼다면 — 진 엔딩 「귀환」 보상
    if (out.state.bossWonAt && cfg.boss.trueRewards.length) {
      const t = await ExploreState.findOneAndUpdate({ _id: out.state._id, bossTruePaid: { $ne: true } }, { $set: { bossTruePaid: true } }, { new: true }).lean();
      if (t) { out.state = t; const sh = await pay(ctx, cfg.boss.trueRewards, "항해 진 엔딩 귀환", "boss:true"); if (sh.length) out.shown.push({ title: "귀환", rewards: sh }); }
    }
  }
  return out;
}

// ── 관리 ──
export async function exploreAdminState(userId) {
  const [cfg, events, players, mine] = await Promise.all([
    loadExploreConfig({ fresh: true }),
    ExploreEvent.find({}).sort({ createdAt: 1 }).lean(),
    (async () => {
      const c = await loadExploreConfig();
      return ExploreState.countDocuments({ run: c.run });
    })(),
    ExploreState.findOne({ userId, run: TEST_RUN }, { at: 1, fuel: 1, visited: 1 }).lean(),
  ]);
  return {
    cfg: { ...cfg, live: isExploreLive(cfg) },
    events: events.map((e) => ({ ...e, _id: String(e._id) })),
    players,
    test: mine ? { at: mine.at, fuel: mine.fuel, count: mine.visited?.length || 0 } : null,
    nodes: EXPLORE_NODES.map((n) => ({ key: n.key, name: n.name })),
  };
}
// 관리자 연습 — 연습 문서(run "test")만 건드린다. 연습은 보상을 실제로 주지 않는다(pay test)
//   📌 11/7 운영자 "연습 모드니까 좀 편리 기능 좀 만들어봐" → 항해 화면 「연습 도구」(app/api/explore/test):
//   fill 연료 채우기 · reset 처음부터 다시 · arrive 바로 도착(항행 시간 건너뛰기) · warp 원하는 곳으로 이동(도착 장면부터 그대로) ·
//   bonus 보너스 자리 보기 켜고 끄기 · event 사건 다시 받기(이번 주 만난 곳 비우고 지금 자리에서 바로 하나)
//   잘 되면 "" · 안 되면 이유 글자
export async function exploreTestAction(userId, action, arg = {}) {
  const cfg = await loadExploreConfig();
  if (action === "reset") {
    await ExploreState.deleteOne({ userId, run: TEST_RUN });
    return "";
  }
  const state = await getState(userId, TEST_RUN, cfg);
  if (action === "fill") {
    await ExploreState.updateOne({ _id: state._id }, { $set: { fuel: tankOf(state, cfg), fuelTickAt: null } });
    return "";
  }
  if (action === "arrive") {
    if (!state.travel) return "항행 중이 아닙니다.";
    await ExploreState.updateOne({ _id: state._id, "travel.to": state.travel.to }, { $set: { "travel.endAt": new Date() } });
    return "";
  }
  if (action === "warp") {
    const key = String(arg.to || "");
    if (!NODE_KEYS.includes(key)) return "존재하지 않는 지역입니다.";
    if (key === state.at && !state.travel) return "현재 위치입니다.";
    // 하던 탐사 · 사건 · 항행은 접고 바로 그곳 도착으로(다음 조회에서 도착 장면부터)
    const now = new Date();
    await ExploreState.updateOne({ _id: state._id }, { $set: { landing: null, pending: null, travel: { from: state.at, to: key, mode: "warp", cost: 0, startAt: now, endAt: now }, updatedAt: now } });
    return "";
  }
  if (action === "rescan") {
    await ExploreState.updateOne({ _id: state._id }, { $set: { [`scanDay.${state.at}`]: "", [`scanUse.${state.at}`]: { d: "", n: 0 } } });
    return "";
  }
  if (action === "bonus") {
    await ExploreState.updateOne({ _id: state._id }, { $set: { showBonus: !state.showBonus } });
    return "";
  }
  if (action === "event") {
    if (state.travel) return "항행 중에는 받을 수 없습니다.";
    if (state.landing) return "탐사 지점을 먼저 선택해 주십시오.";
    const events = await liveEvents();
    const ev = pickWeighted(eventsAt(events, state.at), (e) => e.weight || 1);
    if (!ev) return "이곳에 등록된 사건이 없습니다.";
    const pending = { eventId: String(ev._id), node: state.at, title: ev.title, text: ev.text, choices: ev.choices };
    await ExploreState.updateOne({ _id: state._id }, { $set: { pending, evWeek: weekOf(), evDone: [state.at] } });
    return "";
  }
  return "할 수 없는 동작입니다.";
}
// 항해 화면 「연습 도구」 — 지금 연습 회차일 때(항해를 켜기 전 관리자)만
export async function exploreTestTool({ userId, isAdmin = false, action, to }) {
  const cfg = await loadExploreConfig();
  if (runOf(cfg, isAdmin) !== TEST_RUN) return refusal(403, "연습 모드에서만 사용할 수 있습니다.");
  const err = await exploreTestAction(userId, String(action || ""), { to });
  if (err) return refusal(400, err);
  return { ok: true };
}
export { LAST_NODE };
