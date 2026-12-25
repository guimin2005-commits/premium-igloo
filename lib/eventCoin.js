// 📌 2026-12-17 이벤트 코인(크리스마스 코인) — 자동 적립 · 이벤트 퀘스트 · 코인 상점 · 산타 주머니(뽑기).
//    약속 문서 .claude/mockups/xmas-event/SPEC.md · 운영자 결정 memory xmas-coin-event-2026-12.
//    · 이벤트 키 = 세션 키(holy-night). 코인 설정 · 지갑 · 내역 · 이벤트 패스 문서가 같은 키를 쓴다
//    · 코인은 빙옥과 따로 — 이벤트 키마다 지갑 한 줄(EventCoinWallet), 잔액은 조건부 $inc 로만 바꾼다
//    · 적립은 사이트가 기록(XpLog · QuestClaim)으로 다시 센다 — 봇 수정 없음, 화면이 늦게 열려도 시작일부터 번 몫이 다 들어간다
//    · 지급 표식은 이벤트 패스와 같은 글자(source / itemId "event-pass", 빙옥 WalletLog "event-pass-point") — 봇이 이미 아는 글자라
//      시즌 패스 진행도 중립 · XP 획득 중단 막기가 봇 배포 없이 맞는다
import crypto from "crypto";
import mongoose from "mongoose";
import EventCoin from "@/models/EventCoin";
import EventCoinWallet from "@/models/EventCoinWallet";
import EventCoinLog from "@/models/EventCoinLog";
import EventCoinClaim from "@/models/EventCoinClaim";
import EventCoinStock from "@/models/EventCoinStock";
import XpLog from "@/models/XpLog";
import QuestClaim from "@/models/QuestClaim";
import ActivityStat from "@/models/ActivityStat";
import BotSetting from "@/models/BotSetting";
import Payout from "@/models/Payout";
import Item from "@/models/Item";
import ShopItem from "@/models/ShopItem";
import Purchase from "@/models/Purchase";
import ShopLock from "@/models/ShopLock";
import { QUEST_REASONS, questReasonOf, questSrc, questMeasure, questUnit, normalizeQuestCond, questCondLabel, hasQuestHours } from "@/lib/questKinds";
import { pickByWeight, totalWeight } from "@/lib/goedamRules";
import { normalizeRarity, rarityRank } from "@/lib/rarity";
import { grantRewardAs, rewardViewsLoader, isDup, REWARD_NOT_LIVE } from "@/lib/rewardGrant";
import { MAX_REWARD_DAYS, rewardLabel } from "@/lib/seasonPass";
import { unitThingSet } from "@/lib/unitSale";
import { logWallet } from "@/lib/wallet";
import UserXp from "@/models/UserXp";
import { planPayment } from "@/lib/shopPay";
import { getLevelByXp } from "@/lib/leveling";

// ── 기본값 ─────────────────────────────────────────
export const COIN_EVENT_KEY = "holy-night";
const KST_MS = 9 * 60 * 60 * 1000;
const kstAt = (ymd, hh = 0) => new Date(Date.parse(`${ymd}T${String(hh).padStart(2, "0")}:00:00Z`) - KST_MS);
export const COIN_DEFAULTS = {
  title: "홀리 나이트",
  coinName: "크리스마스 코인",
  // 12. 18. 00:00 ~ 12. 31. 23:59 적립 · 1. 3. 23:59 까지 쓰기(운영자 12/17)
  startsAt: kstAt("2026-12-18"),
  endsAt: kstAt("2027-01-05"), // 12/20 운영자 "1/4까지 맞춰" — 적립 · 사용 모두 1/4 23:59 까지
  spendUntil: kstAt("2027-01-05"),
};
// 📌 12/20 운영자 "XP와 빙옥 물가를 반영" — 코인 1개 = 1,000 XP(10개 = 빙옥 1) 눈금으로 다시 잡음(전엔 한 자리 수)
// 📌 12/20 운영자 "음성 10분당 · 채팅 입력당 코인, 하루 할당량은 정해져 있고 · 퀘스트 코인 더 늘려" — 음성 10분 40 · 채팅 1번 5(XP 받은 채팅만, 쿨타임이 도배를 막음)
export const COIN_RATE_DEFAULTS = {
  voiceMin: 10, voiceCoin: 40, voiceDayMax: 800,
  chatPer: 1, chatCoin: 5, chatDayMax: 500,
  attend: 100,
  questDaily: 300, questWeekly: 800, questMonthly: 1500,
};
export const COIN_RATE_KEYS = Object.keys(COIN_RATE_DEFAULTS);
export const POUCH_PRICE_DEFAULT = 200; // 📌 12/20 운영자 "뽑기 가격 200 / 2000으로" (holy-night 문서도 300 → 200)
// 📌 12/20 ARCTIC 에서 코인 사기(운영자 "ARCTIC에서 코인 구매 가능하게") — 코인 1개 값(XP, 빙옥으로도 낼 수 있음) · 한 번에 최대 개수
//    ARCTIC 상품 문서(ShopItem)를 만들지 않는다 — 공유 DB 라 본 사이트(코인 코드 없음)에 깨진 상품이 뜬다. 목록 · 상세 · 결제 API 가 이 설정으로 가상 상품을 끼운다
// 📌 12/20 운영자 "1개 4개가 아니라 100개 1000개 이런 식으로" — ARCTIC 상품 한 개 = 코인 unit 개(「크리스마스 코인 100개」), 이벤트 창 구매 창은 packs 묶음
//    price = 코인 1개 값(XP). 묶음은 unit 의 배수 · unit × maxPerOrder 이하만
// 📌 12/20 운영자 "비싼 걸 살수록 손해 보지 않게(싼 걸 여러 번 사는 게 이득인 구조 X)" — bonus = 묶음 개수 → 덤 코인.
//    덤 비율(덤 ÷ 묶음)은 큰 묶음일수록 같거나 커야 한다(normBonus 가 맞춤). 묶음 밖 수량(ARCTIC 에서 직접 고른 수)은 그 아래 가장 큰 묶음 비율로(coinBonusOf)
export const COIN_ARCTIC_DEFAULTS = { enabled: true, price: 1000, unit: 100, maxPerOrder: 99, packs: [100, 1000, 2500, 5000], bonus: { 1000: 200, 2500: 750, 5000: 2500 } }; // 12/20 "550 없애고 … 중간 사이를 하나" (holy-night 문서도 같은 값)
const normBonus = (raw, packs) => {
  const src = raw && typeof raw === "object" ? raw : COIN_ARCTIC_DEFAULTS.bonus;
  const out = {};
  let rate = 0;
  for (const p of packs) {
    let add = Math.max(0, Math.floor(Number(src[p] ?? src[String(p)]) || 0));
    if (add / p < rate) add = Math.ceil(rate * p); // 앞 묶음보다 비율이 낮으면 끌어올림
    if (add > 0) out[p] = add;
    rate = Math.max(rate, add / p);
  }
  return out;
};
export const coinBonusOf = (arctic, coins) => {
  const b = arctic?.bonus || {};
  const at = (arctic?.packs || []).filter((p) => p <= coins && b[p] > 0).pop();
  if (!at) return 0;
  return at === coins ? b[at] : Math.floor((coins * b[at]) / at);
};
const normPacks = (list, unit, cap) => {
  const ok = (arr) => [...new Set(arr.map((v) => Math.floor(Number(v) / unit) * unit).filter((v) => Number.isFinite(v) && v >= unit && v <= unit * cap))].sort((x, y) => x - y).slice(0, 4);
  const out = ok(Array.isArray(list) ? list : []);
  if (out.length) return out;
  const def = ok(COIN_ARCTIC_DEFAULTS.packs);
  return def.length ? def : [unit];
};
export const QUEST_SCOPES = [
  { v: "daily", l: "매일" },
  { v: "event", l: "기간 한 번" },
];
// 이벤트 퀘스트에 쓰는 대상 — 기록(XpLog) · 활동(ActivityStat)으로 세는 것만
export const COIN_QUEST_REASONS = QUEST_REASONS.filter((r) => r.src === "log" || r.src === "act");
// 📌 12/20 운영자 "황금 종소리랑 한밤의 썰매는 묶음 상품으로" — bundle = 아이템 여러 개(2~4, 무기한)를 한 상품으로.
//    이미 가진 구성은 빼고 값을 그 몫만큼 깎는다(ARCTIC 세트 상품과 같은 규칙 — 운영자 결정 "가진 만큼 가격을 깎아 줌"). 다 가졌으면 교환 불가
export const SHOP_KINDS = ["item", "bundle", "xp", "point", "role"];
export const BUNDLE_MAX_PARTS = 4;
export const POUCH_KINDS = ["item", "xp", "point", "role", "coin", "none"];
export const POUCH_DRAWS = [1, 10];
export const COIN_MARKS = { source: "event-pass", itemId: "event-pass" };
const POINT_KIND = "event-pass-point";
const MAX = 1_000_000_000;

const num = (v, { min = 0, max = MAX, def = 0 } = {}) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, Math.floor(n)));
};
const str = (v, max = 60) => String(v ?? "").trim().slice(0, max);
const dateOr = (v, def) => {
  const d = v ? new Date(v) : null;
  return d && Number.isFinite(d.getTime()) ? d : def;
};
const kstDateKey = (d) => new Date(new Date(d).getTime() + KST_MS).toISOString().slice(0, 10);

// ── 설정 정리 ───────────────────────────────────────
// 문서(또는 관리자 본문) → 늘 같은 모양. 모르는 칸은 버린다
export function normalizeCoinConfig(doc, key = COIN_EVENT_KEY) {
  const d = doc || {};
  const r = d.rates || {};
  const rates = Object.fromEntries(COIN_RATE_KEYS.map((k) => [k, num(r[k], { def: COIN_RATE_DEFAULTS[k], max: 100_000 })]));
  if (rates.voiceMin < 1) rates.voiceMin = 1;
  if (rates.chatPer < 1) rates.chatPer = 1;
  const quests = (Array.isArray(d.quests) ? d.quests : []).map(normQuest).filter(Boolean);
  const shop = (Array.isArray(d.shop) ? d.shop : []).map(normShop).filter(Boolean);
  const ac = d.arctic || {};
  const unit = num(ac.unit, { min: 1, def: COIN_ARCTIC_DEFAULTS.unit, max: 10_000 });
  const maxPerOrder = num(ac.maxPerOrder, { min: 1, def: COIN_ARCTIC_DEFAULTS.maxPerOrder, max: 99 });
  const arctic = {
    enabled: ac.enabled !== false,
    price: num(ac.price, { min: 1, def: COIN_ARCTIC_DEFAULTS.price, max: 10_000_000 }),
    unit,
    maxPerOrder,
    packs: normPacks(ac.packs, unit, maxPerOrder),
  };
  arctic.bonus = normBonus(ac.bonus, arctic.packs);
  const p = d.pouch || {};
  const pouch = {
    enabled: p.enabled !== false,
    price: num(p.price, { min: 1, def: POUCH_PRICE_DEFAULT, max: 100_000 }),
    prizes: (Array.isArray(p.prizes) ? p.prizes : []).map(normPrize).filter(Boolean),
  };
  return {
    key: String(d.key || key),
    enabled: !!d.enabled,
    title: str(d.title, 40) || COIN_DEFAULTS.title,
    coinName: str(d.coinName, 20) || COIN_DEFAULTS.coinName,
    startsAt: dateOr(d.startsAt, COIN_DEFAULTS.startsAt),
    endsAt: dateOr(d.endsAt, COIN_DEFAULTS.endsAt),
    spendUntil: dateOr(d.spendUntil, COIN_DEFAULTS.spendUntil),
    rates,
    quests,
    shop,
    pouch,
    arctic,
    nextId: num(d.nextId, { min: 1, def: 1 }),
  };
}
function normQuest(q) {
  if (!q) return null;
  const qid = str(q.qid, 20);
  if (!qid) return null;
  const scope = QUEST_SCOPES.some((s) => s.v === q.scope) ? q.scope : "daily";
  const reason = COIN_QUEST_REASONS.some((x) => x.v === q.reason) ? q.reason : "chat";
  // 매일 퀘스트에 연속 일수는 1을 넘지 못한다 — 그 대상의 기본 방식으로
  const cond = normalizeQuestCond({ ...q, reason, ...(scope === "daily" && q.metric === "run" ? { metric: "" } : {}) });
  return {
    qid,
    scope,
    name: str(q.name, 40),
    desc: str(q.desc, 120),
    ...cond,
    target: num(q.target, { min: 1, def: 1 }),
    rewardCoin: num(q.rewardCoin, { max: 100_000 }),
    rewardXp: num(q.rewardXp),
    enabled: q.enabled !== false,
    order: num(q.order, { max: 999 }),
  };
}
const stockOr = (v) => (v === null || v === undefined || v === "" ? null : num(v, { max: 1_000_000 }));
function normShop(s) {
  if (!s) return null;
  const sid = str(s.sid, 20);
  if (!sid) return null;
  const kind = SHOP_KINDS.includes(s.kind) ? s.kind : "item";
  return {
    sid,
    kind,
    amount: kind === "xp" || kind === "point" ? num(s.amount) : 0,
    itemId: kind === "item" ? str(s.itemId, 40) : "",
    itemName: kind === "item" ? str(s.itemName, 60) : "",
    days: kind === "item" ? num(s.days, { max: MAX_REWARD_DAYS }) : 0,
    roleId: kind === "role" ? str(s.roleId, 30) : "",
    roleName: kind === "role" ? str(s.roleName, 60) : "",
    name: kind === "bundle" ? str(s.name, 40) : "",
    parts: kind === "bundle" ? normParts(s.parts) : [],
    price: num(s.price, { min: 1, def: 1, max: 1_000_000 }),
    perUser: num(s.perUser, { max: 1000 }), // 0 = 제한 없음
    stock: stockOr(s.stock), // null = 무제한
    enabled: s.enabled !== false,
    order: num(s.order, { max: 999 }),
  };
}
// 묶음 구성 — 같은 아이템은 한 번만, 몸값(value)은 「가진 구성 빼기」 비율에만 쓴다(코인)
function normParts(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : [])
    .map((x) => ({ itemId: str(x?.itemId, 40), itemName: str(x?.itemName, 60), value: num(x?.value, { max: 1_000_000 }) }))
    .filter((x) => x.itemId && !seen.has(x.itemId) && seen.add(x.itemId))
    .slice(0, BUNDLE_MAX_PARTS);
}
const partReward = (x) => ({ kind: "item", amount: 0, itemId: x.itemId, itemName: x.itemName, days: 0, roleId: "", roleName: "" });
// 가진 구성을 뺀 값 — 몸값 합이 0 이면 같은 몫씩, 10 단위로 올림
export function bundlePriceFor(row, held) {
  const parts = row.parts || [];
  const left = parts.filter((x) => !held.has(x.itemId));
  if (!left.length) return 0;
  if (left.length === parts.length) return row.price;
  const total = parts.reduce((t, x) => t + (x.value || 0), 0);
  const ratio = total > 0 ? left.reduce((t, x) => t + (x.value || 0), 0) / total : left.length / parts.length;
  return Math.max(1, Math.min(row.price, Math.ceil((row.price * ratio) / 10) * 10));
}
const bundleLabel = (row) => row.name || row.parts.map((x) => x.itemName).filter(Boolean).join(" + ") || "묶음";

function normPrize(p) {
  if (!p) return null;
  const pid = str(p.pid, 20);
  if (!pid) return null;
  const kind = POUCH_KINDS.includes(p.kind) ? p.kind : "none";
  return {
    pid,
    kind,
    name: str(p.name, 40),
    amount: ["xp", "point", "coin"].includes(kind) ? num(p.amount) : 0,
    itemId: kind === "item" ? str(p.itemId, 40) : "",
    itemName: kind === "item" ? str(p.itemName, 60) : "",
    days: kind === "item" ? num(p.days, { max: MAX_REWARD_DAYS }) : 0,
    roleId: kind === "role" ? str(p.roleId, 30) : "",
    roleName: kind === "role" ? str(p.roleName, 60) : "",
    qty: stockOr(p.qty),
    weight: num(p.weight, { min: 0, def: 1, max: 1_000_000 }),
    rarity: normalizeRarity(p.rarity),
    enabled: p.enabled !== false,
  };
}
// 보상 모양(lib/rewardGrant) — 상점 상품 · 주머니 상품 → { kind, amount, itemId, itemName, days, roleId, roleName }
const rewardOf = (x) => ({ kind: x.kind, amount: x.amount || 0, itemId: x.itemId || "", itemName: x.itemName || "", days: x.days || 0, roleId: x.roleId || "", roleName: x.roleName || "" });

// ── 단계 ─────────────────────────────────────────
// off: 꺼짐 · before: 시작 전 · earn: 적립 · 퀘스트 중 · spend: 적립 끝, 상점 · 주머니만 · over: 끝
export function coinPhase(cfg, now = Date.now()) {
  if (!cfg) return "off";
  const t = Number(now);
  if (t < cfg.startsAt.getTime()) return "before";
  if (t < cfg.endsAt.getTime()) return "earn";
  if (t < cfg.spendUntil.getTime()) return "spend";
  return "over";
}

// ── 읽기 ─────────────────────────────────────────
// 설정 문서 — 15초 기억(레벨 페이지가 1분마다 meta 를 읽는다 · 관리자 저장은 이 서버 기억을 바로 비운다)
const cfgCache = new Map();
export async function loadCoinConfig(key = COIN_EVENT_KEY, { fresh = false } = {}) {
  const hit = cfgCache.get(key);
  if (!fresh && hit && Date.now() - hit.at < 15_000) return hit.cfg;
  const doc = await EventCoin.findOne({ key }).lean();
  const cfg = doc ? normalizeCoinConfig(doc, key) : null;
  cfgCache.set(key, { at: Date.now(), cfg });
  return cfg;
}
// 유저 화면의 이벤트 — 켜진 문서 중 쓰기 끝이 안 지난 것(시작이 이른 쪽). 30초 기억
let live = { at: 0, key: null, job: null };
export async function liveCoinKey(now = Date.now()) {
  if (live.key !== null && now - live.at < 30_000) return live.key;
  if (!live.job) {
    live.job = EventCoin.find({ enabled: true, spendUntil: { $gt: new Date(now) } }, { key: 1, startsAt: 1 })
      .sort({ startsAt: 1 })
      .limit(1)
      .lean()
      .then((rows) => {
        live = { at: Date.now(), key: rows[0]?.key || "", job: null };
        return live.key;
      })
      .catch((e) => {
        console.error("[event-coin] 공개 이벤트 읽기 실패:", e?.message || e);
        live.job = null;
        return "";
      });
  }
  return live.job;
}
export const forgetLiveCoinKey = () => { live = { at: 0, key: null, job: null }; };
// 유저 · 관리자 미리보기 — 공개된 것이 없으면 관리자에게만 기본 키 문서(꺼져 있어도)를 미리 보여 준다
export async function resolveCoinConfig({ isAdmin = false, now = Date.now() } = {}) {
  const key = await liveCoinKey(now);
  if (key) {
    const cfg = await loadCoinConfig(key);
    if (cfg) return { cfg, preview: false };
  }
  if (!isAdmin) return { cfg: null, preview: false };
  const cfg = (await loadCoinConfig(COIN_EVENT_KEY)) || normalizeCoinConfig({ key: COIN_EVENT_KEY });
  return { cfg, preview: true };
}

// ── 인덱스 ─────────────────────────────────────────
let indexed = null;
export const ensureCoinIndexes = () => {
  if (!indexed) {
    indexed = Promise.all([EventCoinWallet, EventCoinLog, EventCoinClaim, EventCoinStock].map((M) => M.createIndexes())).catch((e) => {
      indexed = null;
      throw e;
    });
  }
  return indexed;
};

// ── 지갑 ─────────────────────────────────────────
async function walletOf(key, userId, userName = "") {
  await ensureCoinIndexes();
  const w = await EventCoinWallet.findOne({ eventKey: key, userId }).lean();
  if (w) return w;
  try {
    await EventCoinWallet.create({ eventKey: key, userId, userName });
  } catch (e) {
    if (!isDup(e)) throw e;
  }
  return EventCoinWallet.findOne({ eventKey: key, userId }).lean();
}
const logCoin = (key, userId, delta, kind, ref, label) =>
  EventCoinLog.create({ eventKey: key, userId, delta, kind, ref: String(ref || ""), label: String(label || "").slice(0, 80) }).catch((e) =>
    console.error("[event-coin] 내역 남기기 실패", { userId, delta, kind, err: e?.message })
  );
// 코인 넣기(퀘스트 · 패스 · 주머니 · 관리자) — 지갑이 없으면 만든다
export async function addCoins(key, userId, amount, { kind = "admin", ref = "", label = "", userName = "" } = {}) {
  const n = num(amount);
  if (!(n > 0)) return null;
  await ensureCoinIndexes();
  const doc = await EventCoinWallet.findOneAndUpdate(
    { eventKey: key, userId },
    { $inc: { balance: n, earned: n }, $setOnInsert: { userName, createdAt: new Date() } },
    { upsert: true, returnDocument: "after", projection: { balance: 1 } }
  ).lean();
  await logCoin(key, userId, n, kind, ref, label);
  return doc;
}
// 📌 2026-12-23 관리 › 지급 — 여러 명에게 같은 수(전체 유저도 한 번에). rows: [{ userId, userName }]
//    지갑을 한꺼번에 올리고(없으면 만든다) 된 사람만 내역을 남긴다. 같은 때 지갑이 새로 생겨 겹친 줄(고유 인덱스)만 한 번 더 한다.
//    반환 { done: 된 사람 수, failed: 안 된 사람 수 } — 도중에 끊겨도 된 사람의 내역은 남는다
export async function addCoinsMany(key, rows, amount, { label = "", by = "", dm = false, coinName = "코인" } = {}) {
  const n = num(amount);
  if (!(n > 0) || !rows.length) return { done: 0, failed: 0 };
  await ensureCoinIndexes();
  const run = async (list) => {
    const ops = list.map((t) => ({
      updateOne: {
        filter: { eventKey: key, userId: t.userId },
        update: { $inc: { balance: n, earned: n }, $setOnInsert: { userName: t.userName || "", createdAt: new Date() } },
        upsert: true,
      },
    }));
    try {
      await EventCoinWallet.bulkWrite(ops, { ordered: false });
      return { ok: list, dup: [], bad: 0 };
    } catch (e) {
      // 줄마다 난 오류가 아니면(연결 끊김 등) 어디까지 됐는지 모른다 — 그대로 올려 실패로 알린다
      const errs = [].concat(e?.writeErrors || []);
      if (!errs.length) throw e;
      const codeOf = new Map(errs.map((w) => [w.index ?? w.err?.index, w.code ?? w.err?.code]));
      return { ok: list.filter((_, i) => !codeOf.has(i)), dup: list.filter((_, i) => codeOf.get(i) === 11000), bad: [...codeOf.values()].filter((c) => c !== 11000).length };
    }
  };
  const first = await run(rows);
  const again = first.dup.length ? await run(first.dup) : { ok: [], dup: [], bad: 0 };
  const ok = [...first.ok, ...again.ok];
  const at = new Date();
  if (ok.length) {
    await EventCoinLog.insertMany(
      ok.map((t) => ({
        eventKey: key, userId: t.userId, userName: t.userName || "", delta: n, kind: "admin", ref: "", label: String(label || "").slice(0, 80), by, at,
        ...(dm ? { grantDm: true, grantDmAt: null, grantDmWhat: `${coinName} ${n.toLocaleString("ko-KR")}개`, grantDmUnit: coinName } : {}),
      })),
      { ordered: false }
    ).catch((e) => console.error("[event-coin] 관리자 지급 내역 남기기 실패", { key, n, people: ok.length, err: e?.message }));
  }
  return { done: ok.length, failed: rows.length - ok.length };
}
// 코인 빼기 — 잔액이 모자라면 false
async function takeCoins(key, userId, cost, { kind, ref, label }) {
  const r = await EventCoinWallet.updateOne({ eventKey: key, userId, balance: { $gte: cost } }, { $inc: { balance: -cost, spent: cost } });
  if (!r.modifiedCount) return false;
  await logCoin(key, userId, -cost, kind, ref, label);
  return true;
}
async function giveBackCoins(key, userId, cost, label) {
  if (!(cost > 0)) return;
  await EventCoinWallet.updateOne({ eventKey: key, userId }, { $inc: { balance: cost, spent: -cost } }).catch((e) =>
    console.error("[event-coin] 코인 되돌리기 실패 — 수동 확인 필요", { userId, cost, err: e?.message })
  );
  await logCoin(key, userId, cost, "refund", "", label);
}

// ── 자동 적립 ───────────────────────────────────────
// 📌 [시작, min(지금, 끝)) 의 기록을 KST 날짜별로 다시 센다 — 음성(XpLog voice 실제 초) · 채팅(XP 받은 채팅 줄) · 출석 · 일반 퀘스트 받기(QuestClaim — 날짜 키 모양으로 주기를 가른다)
//    하루 코인 = min(음성 상한, ⌊음성분 ÷ voiceMin⌋ × voiceCoin) + min(채팅 상한, ⌊채팅 ÷ chatPer⌋ × chatCoin) + 출석 + 퀘스트 받기 값
export async function earnedByDay(cfg, userId, now = Date.now()) {
  const from = cfg.startsAt;
  const to = new Date(Math.min(Number(now), cfg.endsAt.getTime()));
  if (!(to > from)) return { days: [], total: 0 };
  const [logs, claims] = await Promise.all([
    XpLog.aggregate([
      { $match: { userId, createdAt: { $gte: from, $lt: to }, reason: { $in: ["voice", "chat", "attend"] } } },
      {
        $group: {
          _id: { r: "$reason", d: { $dateToString: { date: "$createdAt", format: "%Y-%m-%d", timezone: "+09:00" } } },
          n: { $sum: 1 },
          s: { $sum: { $cond: [{ $eq: ["$reason", "voice"] }, { $ifNull: ["$sec", 300] }, 0] } },
        },
      },
    ]),
    QuestClaim.find({ userId, createdAt: { $gte: from, $lt: to } }, { date: 1, createdAt: 1 }).lean(),
  ]);
  const byDay = new Map();
  const day = (d) => {
    if (!byDay.has(d)) byDay.set(d, { d, voiceSec: 0, chat: 0, attend: 0, qd: 0, qw: 0, qm: 0 });
    return byDay.get(d);
  };
  for (const b of logs) {
    const x = day(b._id?.d || "");
    if (b._id?.r === "voice") x.voiceSec += Number(b.s) || 0;
    else if (b._id?.r === "chat") x.chat += Number(b.n) || 0;
    else if (b._id?.r === "attend") x.attend += Number(b.n) || 0;
  }
  for (const c of claims) {
    const x = day(kstDateKey(c.createdAt));
    const k = String(c.date || "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(k)) x.qd++;
    else if (/-W/.test(k)) x.qw++;
    else if (/^\d{4}-\d{2}$/.test(k)) x.qm++;
  }
  const R = cfg.rates;
  let total = 0;
  const days = [...byDay.values()].sort((a, b) => (a.d < b.d ? -1 : 1)).map((x) => {
    const voiceMin = Math.floor(x.voiceSec / 60);
    const voice = Math.min(R.voiceDayMax, Math.floor(voiceMin / R.voiceMin) * R.voiceCoin);
    const chat = Math.min(R.chatDayMax, Math.floor(x.chat / R.chatPer) * R.chatCoin);
    const attend = x.attend > 0 ? R.attend : 0;
    const quest = x.qd * R.questDaily + x.qw * R.questWeekly + x.qm * R.questMonthly;
    const sum = voice + chat + attend + quest;
    total += sum;
    return { d: x.d, voiceMin, chatN: x.chat, voice, chat, attend, quest, total: sum };
  });
  return { days, total };
}
// 📌 지갑 맞추기 — 다시 센 합 − accrued 만큼만 더한다(accrued 가 읽은 값일 때만 — 동시에 열어도 한 번). 줄어들면 그대로 둔다. 20초에 한 번까지
export async function syncCoins(cfg, userId, userName = "", { force = false, now = Date.now() } = {}) {
  const w = await walletOf(cfg.key, userId, userName);
  const fresh = !force && w?.syncAt && Number(now) - new Date(w.syncAt).getTime() < 20_000;
  const earned = await earnedByDay(cfg, userId, now);
  if (fresh) return { wallet: w, added: 0, earned };
  const delta = earned.total - (Number(w.accrued) || 0);
  let added = 0;
  if (delta > 0) {
    const r = await EventCoinWallet.updateOne(
      { _id: w._id, accrued: Number(w.accrued) || 0 },
      { $inc: { balance: delta, accrued: delta, earned: delta }, $set: { syncAt: new Date(now) } }
    );
    if (r.modifiedCount) {
      added = delta;
      await logCoin(cfg.key, userId, delta, "accrue", "", "활동 적립");
    }
  } else {
    await EventCoinWallet.updateOne({ _id: w._id }, { $set: { syncAt: new Date(now) } });
  }
  const wallet = await EventCoinWallet.findOne({ _id: w._id }).lean();
  return { wallet, added, earned };
}

// ── 이벤트 퀘스트 ───────────────────────────────────
// 📌 12/20 운영자 「산타가 오는 밤」(22~2시) "0시에 초기화되면 결국 22~24시" — 자정을 넘는 시간대의 매일 퀘스트는 시작한 날 밤으로 묶는다.
//    12/20 22시 ~ 12/21 2시 = 12/20 의 밤(받기 키도 12/20). 0시 ~ 끝 시각 사이엔 어젯밤 퀘스트를 그대로 보여 주고 받게 한다.
//    예전엔 0시 날짜로 끊어 그 날 0~2시(전날 밤 끝) + 22~24시를 합쳐 셌다 — 23:30~00:30 같은 한 번의 밤이 두 날로 쪼개졌다.
const nightEndOf = (q) => (q.scope === "daily" && hasQuestHours(q) && Number(q.hourFrom) > Number(q.hourTo) ? Number(q.hourTo) : 0);
const prevDayKey = (k) => new Date(Date.parse(`${k}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
async function questRows(cfg, userId, now, claimed) {
  const qs = cfg.quests.filter((q) => q.enabled).sort((a, b) => a.order - b.order);
  if (!qs.length) return [];
  const phase = coinPhase(cfg, now);
  const to = new Date(Math.min(Number(now), cfg.endsAt.getTime()));
  const todayKey = kstDateKey(now);
  const startKey = kstDateKey(cfg.startsAt);
  let logs = [];
  let acts = [];
  let tickSec = 300;
  if (to > cfg.startsAt) {
    const needLog = qs.some((q) => questSrc(q.reason) === "log");
    const needAct = qs.some((q) => questSrc(q.reason) === "act");
    const logQs = qs.filter((q) => questSrc(q.reason) === "log");
    const byCh = qs.some((q) => (Array.isArray(q.channelIds) && q.channelIds.length) || q.metric === "channel");
    const byVoice = logQs.some((q) => q.reason === "voice" && (Number(q.minPeople) >= 2 || q.live || q.micOn));
    const gid = {
      r: "$reason",
      d: { $dateToString: { date: "$createdAt", format: "%Y-%m-%d", timezone: "+09:00" } },
      h: { $hour: { date: "$createdAt", timezone: "+09:00" } },
      ...(byCh ? { ch: { $ifNull: ["$pt", "$channelId"] }, pc: "$pc" } : {}),
      ...(byVoice ? { cn: "$ctx.n", lv: "$ctx.live", mu: "$ctx.mute", df: "$ctx.deaf" } : {}),
    };
    const endKey = kstDateKey(cfg.endsAt.getTime() - 1);
    const [bks, actRows, setting] = await Promise.all([
      needLog
        ? XpLog.aggregate([
            { $match: { userId, createdAt: { $gte: cfg.startsAt, $lt: to } } },
            { $group: { _id: gid, n: { $sum: 1 }, xp: { $sum: "$amount" }, s: { $sum: { $cond: [{ $eq: ["$reason", "voice"] }, { $ifNull: ["$sec", 300] }, 0] } } } },
          ])
        : [],
      needAct ? ActivityStat.find({ u: userId, d: { $gte: startKey, $lte: endKey } }, { _id: 0, k: 1, d: 1, h: 1, ch: 1, pc: 1, n: 1 }).lean() : [],
      BotSetting.findOne({ key: "main" }, { voiceIntervalSec: 1 }).lean(),
    ]);
    tickSec = Math.max(30, Number(setting?.voiceIntervalSec) || 300);
    logs = bks.map((b) => {
      const k = b._id || {};
      return { r: k.r || "", d: k.d || "", h: Number(k.h) || 0, ch: k.ch || "", pc: k.pc || "", cn: k.cn, lv: k.lv, mu: k.mu, df: k.df, n: b.n || 0, xp: b.xp || 0, s: b.s || 0 };
    });
    acts = actRows.map((a) => ({ r: a.k || "", d: a.d || "", h: Number(a.h) || 0, ch: a.ch || "", pc: a.pc || "", n: a.n || 0, xp: 0 }));
  }
  const nowHour = new Date(Number(now) + KST_MS).getUTCHours();
  return qs.map((q) => {
    const daily = q.scope === "daily";
    const nightEnd = nightEndOf(q); // 자정을 넘는 시간대면 끝 시각(22~2 → 2), 아니면 0
    const dayKey = nightEnd && nowHour < nightEnd ? prevDayKey(todayKey) : todayKey;
    const pk = daily ? dayKey : "all";
    const src = questSrc(q.reason);
    const base = src === "act" ? acts : logs;
    // 밤 퀘스트는 끝 시각 전(0~2시) 기록을 전날 밤으로 옮겨 센다
    const rows = nightEnd ? base.map((b) => (b.h < nightEnd ? { ...b, d: prevDayKey(b.d) } : b)) : base;
    const raw = to > cfg.startsAt ? questMeasure(rows, q, daily ? dayKey : startKey, tickSec) : 0;
    const current = Math.min(raw, q.target);
    const done = current >= q.target;
    const isClaimed = claimed.has(`${q.qid}:${pk}`);
    // 매일 퀘스트는 적립 기간 안에서만, 기간 퀘스트는 쓰기 끝까지 받을 수 있다
    // 밤 퀘스트는 적립 마지막 밤도 끝 시각(2시)까지 받을 수 있다
    const nightTail = nightEnd > 0 && phase !== "earn" && Number(now) < cfg.endsAt.getTime() + nightEnd * 3600000;
    const open = daily ? phase === "earn" || nightTail : phase === "earn" || phase === "spend";
    return {
      qid: q.qid,
      scope: q.scope,
      name: q.name,
      desc: q.desc,
      cond: questCondLabel(q),
      unit: questUnit(q),
      target: q.target,
      current,
      done,
      claimed: isClaimed,
      claimable: open && done && !isClaimed && (q.rewardCoin > 0 || q.rewardXp > 0),
      rewardCoin: q.rewardCoin,
      rewardXp: q.rewardXp,
      pk,
    };
  });
}
export async function claimCoinQuest(cfg, { userId, userName = "", qid, now = Date.now() }) {
  const claimedSet = await claimedQuestSet(cfg.key, userId);
  const rows = await questRows(cfg, userId, now, claimedSet);
  const row = rows.find((r) => r.qid === String(qid));
  if (!row) return { ok: false, status: 404, error: "퀘스트를 찾을 수 없습니다." };
  if (row.claimed) return { ok: false, status: 409, error: "이미 받았습니다." };
  if (!row.claimable) return { ok: false, status: 400, error: row.done ? "지금은 받을 수 없습니다." : "아직 달성하지 않았습니다." };
  await ensureCoinIndexes();
  const ref = `${row.qid}:${row.pk}`;
  try {
    await EventCoinClaim.create({ eventKey: cfg.key, userId, kind: "quest", ref, label: row.name });
  } catch (e) {
    if (isDup(e)) return { ok: false, status: 409, error: "이미 받았습니다." };
    throw e;
  }
  try {
    if (row.rewardCoin > 0) await addCoins(cfg.key, userId, row.rewardCoin, { kind: "quest", ref, label: row.name, userName });
    if (row.rewardXp > 0) {
      await Payout.create({ userName: userName || userId, userId, amount: row.rewardXp, reason: `${cfg.title} 퀘스트 · ${row.name}`, source: COIN_MARKS.source });
    }
  } catch (e) {
    await EventCoinClaim.deleteOne({ eventKey: cfg.key, userId, kind: "quest", ref }).catch(() => {});
    throw e;
  }
  return { ok: true, coin: row.rewardCoin, xp: row.rewardXp, name: row.name };
}
async function claimedQuestSet(key, userId) {
  const rows = await EventCoinClaim.find({ eventKey: key, userId, kind: "quest" }, { _id: 0, ref: 1 }).lean();
  return new Set(rows.map((r) => r.ref));
}

// ── 재고 ─────────────────────────────────────────
async function takeStock(key, ref, limit) {
  if (limit == null) return true;
  if (!(limit > 0)) return false;
  await EventCoinStock.updateOne({ eventKey: key, ref }, { $setOnInsert: { given: 0 } }, { upsert: true }).catch((e) => {
    if (!isDup(e)) throw e;
  });
  const r = await EventCoinStock.updateOne({ eventKey: key, ref, given: { $lt: limit } }, { $inc: { given: 1 } });
  return r.modifiedCount > 0;
}
const giveBackStock = (key, ref) =>
  EventCoinStock.updateOne({ eventKey: key, ref, given: { $gt: 0 } }, { $inc: { given: -1 } }).catch((e) =>
    console.error("[event-coin] 재고 되돌리기 실패 — 수동 확인 필요", { ref, err: e?.message })
  );
async function stockMap(key) {
  const rows = await EventCoinStock.find({ eventKey: key }, { _id: 0, ref: 1, given: 1 }).lean();
  return new Map(rows.map((r) => [r.ref, Number(r.given) || 0]));
}

// ── 자물쇠 ─────────────────────────────────────────
// 📌 상점 결제 자물쇠(ShopLock)와 같은 모음이지만 이름표를 "coin:<userId>" 로 따로 — 기간제 아이템 지급(lib/rewardGrant grantRewardAs)이
//    안에서 유저 ID 자물쇠를 잡기 때문(같은 이름표면 자기 자물쇠에 막혀 지급이 실패한다)
async function withLock(userId, fn) {
  let lock = null;
  for (let i = 0; i < 5 && !lock; i++) {
    lock = await ShopLock.acquire(`coin:${userId}`);
    if (!lock) await new Promise((r) => setTimeout(r, 300));
  }
  if (!lock) return { ok: false, status: 409, error: "처리 중인 요청이 있습니다. 잠시 뒤 다시 시도해 주세요." };
  try {
    return await fn();
  } finally {
    await ShopLock.release(lock);
  }
}
const canSpend = (cfg, now) => {
  const ph = coinPhase(cfg, now);
  return ph === "earn" || ph === "spend";
};

// ── 아이템 판정(쌓임 · 1인 1개) ─────────────────────────
// 쌓이는 아이템(1개 단위 판매 · 소모형)이 아니면 1인 1개 — 이미 살아 있는 채로 가졌으면 상점은 막고 주머니는 후보에서 뺀다
async function itemFacts(itemIds) {
  const ids = [...new Set(itemIds.filter((v) => mongoose.isValidObjectId(v)))];
  if (!ids.length) return new Map();
  const [items, shops] = await Promise.all([
    Item.find({ _id: { $in: ids } }).lean(),
    ShopItem.find({ itemId: { $in: ids } }, { type: 1, roleId: 1, itemId: 1, unitSale: 1, durations: 1 }).lean(),
  ]);
  const units = unitThingSet(shops, items);
  return new Map(items.map((it) => {
    const id = String(it._id);
    const stackable = units.has(`i:${id}`);
    return [id, { stackable, once: !stackable && it.type !== "physical", shopIds: shops.filter((x) => String(x.itemId) === id).map((x) => String(x._id)) }];
  }));
}
// 📌 forever — 무기한으로 가진 것만(기간제 줄은 안 셈). 12/20 운영자 "상점에서는 기간제로 팔지만 뽑기에서는 영구제로" — 주머니는 기간제를 쓰는 중이어도 영구를 줄 수 있고,
//    상점 기간제 칸은 영구로 가졌을 때만 「보유」
async function heldOnce(userId, facts, { forever = false } = {}) {
  const once = [...facts].filter(([, x]) => x.once);
  if (!userId || !once.length) return new Set();
  const ids = once.map(([id]) => id);
  const shopTo = new Map(once.flatMap(([id, x]) => x.shopIds.map((sid) => [sid, id])));
  const rows = await Purchase.find(
    {
      userId,
      status: { $in: ["pending", "completed"] },
      consumedAt: null,
      $and: [
        { $or: [{ itemRef: { $in: ids } }, ...(shopTo.size ? [{ itemId: { $in: [...shopTo.keys()] } }] : [])] },
        forever ? { expiresAt: null } : { $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] },
      ],
    },
    { itemRef: 1, itemId: 1 }
  ).lean();
  const held = new Set();
  for (const r of rows) {
    const ref = String(r.itemRef || "");
    if (ids.includes(ref)) held.add(ref);
    else if (shopTo.has(String(r.itemId))) held.add(shopTo.get(String(r.itemId)));
  }
  return held;
}

// ── 상점 ─────────────────────────────────────────
export async function buyCoinShop(cfg, { userId, userName = "", sid, now = Date.now() }) {
  if (!canSpend(cfg, now)) return { ok: false, status: 409, error: "지금은 교환할 수 없습니다." };
  const row = cfg.shop.find((s) => s.sid === String(sid) && s.enabled);
  if (!row) return { ok: false, status: 404, error: "상품을 찾을 수 없습니다." };
  await ensureCoinIndexes();
  return withLock(userId, async () => {
    // 1인 한도 — 자리(sid#n)를 먼저 잡는다
    let seat = "";
    if (row.perUser > 0) {
      // 빈 자리(sid#1 .. sid#한도) 중 하나를 잡는다 — 되돌린 자리가 중간에 비어 있어도 쓴다
      const taken = new Set((await EventCoinClaim.find({ eventKey: cfg.key, userId, kind: "buy", ref: { $regex: `^${row.sid}#` } }, { _id: 0, ref: 1 }).lean()).map((x) => x.ref));
      for (let n = 1; n <= row.perUser && !seat; n++) {
        const ref = `${row.sid}#${n}`;
        if (taken.has(ref)) continue;
        try {
          await EventCoinClaim.create({ eventKey: cfg.key, userId, kind: "buy", ref });
          seat = ref;
        } catch (e) {
          if (!isDup(e)) throw e;
        }
      }
      if (!seat) return { ok: false, status: 409, error: "교환 한도를 다 썼습니다." };
    }
    const freeSeat = () => (seat ? EventCoinClaim.deleteOne({ eventKey: cfg.key, userId, kind: "buy", ref: seat }).catch(() => {}) : null);
    if (row.kind === "bundle") return buyBundle(cfg, row, { userId, userName, freeSeat });
    // 1인 1개 아이템을 이미 가졌으면 막는다(기간제는 이어 붙이므로 통과)
    if (row.kind === "item" && !row.days) {
      const facts = await itemFacts([row.itemId]);
      if ((await heldOnce(userId, facts)).has(row.itemId)) {
        await freeSeat();
        return { ok: false, status: 409, error: "이미 가지고 있는 아이템입니다." };
      }
    }
    const stockRef = `shop:${row.sid}`;
    if (!(await takeStock(cfg.key, stockRef, row.stock))) {
      await freeSeat();
      return { ok: false, status: 409, error: "품절되었습니다." };
    }
    const label = rewardLabel(rewardOf(row));
    const took = await takeCoins(cfg.key, userId, row.price, { kind: "shop", ref: row.sid, label });
    if (!took) {
      if (row.stock != null) await giveBackStock(cfg.key, stockRef);
      await freeSeat();
      return { ok: false, status: 402, error: `${cfg.coinName}이 부족합니다.` };
    }
    try {
      const g = await grantRewardAs(COIN_MARKS, userId, rewardOf(row), `${cfg.title} 상점`, userName);
      // 이미 무기한으로 가진 아이템의 기간제 — 아무것도 만들지 않았다. 코인 · 재고 · 자리를 되돌린다
      if (g?.kept) {
        await giveBackCoins(cfg.key, userId, row.price, `${label} 교환 취소`);
        if (row.stock != null) await giveBackStock(cfg.key, stockRef);
        await freeSeat();
        return { ok: false, status: 409, error: "이미 가지고 있는 아이템입니다." };
      }
      if (row.kind === "point" && row.amount > 0) await logWallet({ userId, currency: "point", amount: row.amount, kind: POINT_KIND, label: `${cfg.title} 상점`, refId: row.sid });
      return { ok: true, label, queued: !!g?.queued };
    } catch (e) {
      await giveBackCoins(cfg.key, userId, row.price, `${label} 교환 취소`);
      if (row.stock != null) await giveBackStock(cfg.key, stockRef);
      await freeSeat();
      if (e?.code === REWARD_NOT_LIVE) return { ok: false, status: 409, error: "아직 준비 중인 상품입니다." };
      throw e;
    }
  });
}

// 묶음 — 안 가진 구성만 주고 그 몫만 받는다. 중간에 실패하면 못 준 몫을 돌려준다
async function buyBundle(cfg, row, { userId, userName, freeSeat }) {
  if (!row.parts.length) {
    await freeSeat();
    return { ok: false, status: 409, error: "아직 준비 중인 상품입니다." };
  }
  const facts = await itemFacts(row.parts.map((x) => x.itemId));
  if (row.parts.some((x) => !facts.has(x.itemId))) {
    await freeSeat();
    return { ok: false, status: 409, error: "아직 준비 중인 상품입니다." };
  }
  const held = await heldOnce(userId, facts);
  const price = bundlePriceFor(row, held);
  if (!price) {
    await freeSeat();
    return { ok: false, status: 409, error: "이미 모두 가지고 있습니다." };
  }
  const stockRef = `shop:${row.sid}`;
  if (!(await takeStock(cfg.key, stockRef, row.stock))) {
    await freeSeat();
    return { ok: false, status: 409, error: "품절되었습니다." };
  }
  const label = bundleLabel(row);
  const took = await takeCoins(cfg.key, userId, price, { kind: "shop", ref: row.sid, label });
  if (!took) {
    if (row.stock != null) await giveBackStock(cfg.key, stockRef);
    await freeSeat();
    return { ok: false, status: 402, error: `${cfg.coinName}이 부족합니다.` };
  }
  const todo = row.parts.filter((x) => !held.has(x.itemId));
  const done = [];
  let fail = null;
  for (const part of todo) {
    try {
      const g = await grantRewardAs(COIN_MARKS, userId, partReward(part), `${cfg.title} 상점`, userName);
      if (!g?.kept) done.push(part);
    } catch (e) {
      fail = e;
      console.error("[event-coin] 묶음 구성 지급 실패:", { userId, sid: row.sid, itemId: part.itemId, err: e?.message });
    }
  }
  if (done.length === todo.length) return { ok: true, label, queued: false };
  // 못 준 몫 — 아무것도 못 줬으면 다 되돌리고, 일부면 그 몫만 돌려준다
  if (!done.length) {
    await giveBackCoins(cfg.key, userId, price, `${label} 교환 취소`);
    if (row.stock != null) await giveBackStock(cfg.key, stockRef);
    await freeSeat();
    if (fail?.code === REWARD_NOT_LIVE) return { ok: false, status: 409, error: "아직 준비 중인 상품입니다." };
    return { ok: false, status: 409, error: "이미 모두 가지고 있습니다." };
  }
  const valOf = (list) => list.reduce((t, x) => t + (x.value || 0), 0);
  const missed = todo.filter((x) => !done.includes(x));
  const tv = valOf(todo);
  const refund = Math.min(price, Math.floor(price * (tv > 0 ? valOf(missed) / tv : missed.length / todo.length)));
  if (refund > 0) await giveBackCoins(cfg.key, userId, refund, `${label} 일부 되돌림`);
  return { ok: true, label, partial: true, queued: false };
}

// ── 산타 주머니 ───────────────────────────────────────
export async function drawCoinPouch(cfg, { userId, userName = "", count = 1, now = Date.now() }) {
  if (!canSpend(cfg, now)) return { ok: false, status: 409, error: "지금은 뽑을 수 없습니다." };
  if (!cfg.pouch.enabled) return { ok: false, status: 409, error: "지금은 뽑을 수 없습니다." };
  const n = POUCH_DRAWS.includes(Number(count)) ? Number(count) : 1;
  const prizes = cfg.pouch.prizes.filter((p) => p.enabled && p.weight > 0);
  if (!prizes.length) return { ok: false, status: 409, error: "준비 중입니다." };
  await ensureCoinIndexes();
  return withLock(userId, async () => {
    const cost = cfg.pouch.price * n;
    const took = await takeCoins(cfg.key, userId, cost, { kind: "pouch", ref: String(n), label: `산타 주머니 ${n}번` });
    if (!took) return { ok: false, status: 402, error: `${cfg.coinName}이 부족합니다.` };
    const facts = await itemFacts(prizes.filter((p) => p.kind === "item").map((p) => p.itemId));
    const liveIds = new Set([...facts.keys()]);
    const held = await heldOnce(userId, facts, { forever: true }); // 영구로 가진 것만 뺀다 — 상점 기간제를 쓰는 중이어도 영구는 나온다
    const given = await stockMap(cfg.key);
    const results = [];
    let refund = 0;
    for (let i = 0; i < n; i++) {
      const pool = prizes.filter((p) => {
        if (p.kind === "item" && !liveIds.has(p.itemId)) return false; // 실사이트에 없는 아이템은 후보에서 뺀다
        // 영구로 가진 아이템은 영구 · 7일 둘 다 뺀다(7일을 뽑아도 줄 게 없어 한 번을 날린다 — 12/20 주머니에 7일 상품을 넣으며)
        if (p.kind === "item" && facts.get(p.itemId)?.once && held.has(p.itemId)) return false;
        if (p.qty != null && (given.get(`pouch:${p.pid}`) || 0) >= p.qty) return false;
        return true;
      });
      let got = null;
      while (pool.length && !got) {
        const sum = totalWeight(pool);
        if (sum <= 0) break;
        const k = pickByWeight(pool, crypto.randomInt(0, sum));
        if (k < 0) break;
        const p = pool[k];
        if (!(await takeStock(cfg.key, `pouch:${p.pid}`, p.qty))) {
          pool.splice(k, 1);
          continue;
        }
        got = p;
      }
      if (!got) {
        refund += cfg.pouch.price;
        continue;
      }
      try {
        const label = `${cfg.title} 산타 주머니`;
        if (got.kind === "coin") await addCoins(cfg.key, userId, got.amount, { kind: "pouch", ref: got.pid, label: got.name || `${got.amount} 코인`, userName });
        else if (got.kind !== "none") {
          const g = await grantRewardAs(COIN_MARKS, userId, rewardOf(got), label, userName);
          if (g?.kept) throw Object.assign(new Error("이미 무기한으로 가진 아이템"), { kept: true });
          if (got.kind === "point" && got.amount > 0) await logWallet({ userId, currency: "point", amount: got.amount, kind: POINT_KIND, label, refId: got.pid });
        }
        if (got.qty != null) given.set(`pouch:${got.pid}`, (given.get(`pouch:${got.pid}`) || 0) + 1);
        if (got.kind === "item" && facts.get(got.itemId)?.once && !got.days) held.add(got.itemId);
        results.push(prizeOut(got));
      } catch (e) {
        console.error("[event-coin] 주머니 상품 지급 실패:", { userId, pid: got.pid, err: e?.message });
        if (got.qty != null) await giveBackStock(cfg.key, `pouch:${got.pid}`);
        refund += cfg.pouch.price;
      }
    }
    if (refund > 0) await giveBackCoins(cfg.key, userId, refund, "산타 주머니 되돌림");
    return { ok: true, results, refund };
  });
}
const prizeOut = (p) => ({ pid: p.pid, kind: p.kind, name: p.name, amount: p.amount, itemId: p.itemId, days: p.days, rarity: p.rarity || "" });

// ── 화면 상태 ─────────────────────────────────────────
// 보상 칸 그림 재료 — 아이템은 rewardViewsLoader(이벤트 패스와 같은 표기), 코인 · 꽝은 직접
async function viewsFor(cfg) {
  const lists = [cfg.shop.flatMap((s) => (s.kind === "bundle" ? s.parts.map(partReward) : [rewardOf(s)])), cfg.pouch.prizes.filter((p) => p.kind !== "coin" && p.kind !== "none").map(rewardOf)];
  return rewardViewsLoader(lists);
}
export async function getCoinState(userId, { userName = "", isAdmin = false, now = Date.now() } = {}) {
  const { cfg, preview } = await resolveCoinConfig({ isAdmin, now });
  if (!cfg) return { on: false };
  const phase = coinPhase(cfg, now);
  const base = {
    on: true,
    preview,
    key: cfg.key,
    title: cfg.title,
    coinName: cfg.coinName,
    phase,
    startsAt: cfg.startsAt,
    endsAt: cfg.endsAt,
    spendUntil: cfg.spendUntil,
    rates: cfg.rates,
    // 12/20 ARCTIC 에서 코인 사는 상품 id — 파는 중일 때만(이벤트 창 잔액 옆 「+」 링크)
    buyId: cfg.arctic.enabled && canSpend(cfg, now) ? coinProductId(cfg.key) : "",
    buyPrice: cfg.arctic.price,
    buyUnit: cfg.arctic.unit,
    buyPacks: cfg.arctic.packs,
    buyBonus: cfg.arctic.bonus,
  };
  const views = await viewsFor(cfg);
  const given = await stockMap(cfg.key);
  const shopBase = cfg.shop.filter((s) => s.enabled).sort((a, b) => a.order - b.order);
  const prizes = cfg.pouch.prizes.filter((p) => p.enabled && p.weight > 0);
  // 묶음 — 구성 보기 여럿(상세 창 미리보기 · 효과), 등급은 가장 높은 구성
  const bundleView = (x) => {
    const parts = x.parts.map((p) => views.viewOf(partReward(p), false));
    const rarity = parts.reduce((best, v) => (v.rarity && (!best || rarityRank(v.rarity) > rarityRank(best)) ? v.rarity : best), "");
    return { kind: "bundle", name: bundleLabel(x), title: x.name || "", rarity, parts };
  };
  const viewOf = (x) => (x.kind === "bundle" ? bundleView(x) : x.kind === "coin" ? { kind: "coin", name: x.name || `${x.amount} 코인`, amount: x.amount } : x.kind === "none" ? { kind: "none", name: x.name || "꽝" } : { ...views.viewOf(rewardOf(x), false), ...(x.name ? { title: x.name } : {}) });
  if (!userId) {
    return {
      ...base,
      guest: true,
      shop: shopBase.map((s) => ({ sid: s.sid, price: s.price, perUser: s.perUser, left: s.stock == null ? null : Math.max(0, s.stock - (given.get(`shop:${s.sid}`) || 0)), stock: s.stock, view: viewOf(s) })),
      pouch: pouchOut(cfg, prizes, given, viewOf),
      quests: [],
    };
  }
  const { wallet, added, earned } = await syncCoins(cfg, userId, userName, { now });
  const [claimedSet, buys, logs] = await Promise.all([
    claimedQuestSet(cfg.key, userId),
    EventCoinClaim.find({ eventKey: cfg.key, userId, kind: "buy" }, { _id: 0, ref: 1 }).lean(),
    EventCoinLog.find({ eventKey: cfg.key, userId }, { _id: 0, delta: 1, kind: 1, label: 1, at: 1 }).sort({ at: -1 }).limit(30).lean(),
  ]);
  const quests = await questRows(cfg, userId, now, claimedSet);
  // 이미 가진 무기한 아이템 — 「보유」 표시 · 묶음은 가진 구성만큼 값을 깎아 보여 준다(교환 때 같은 계산)
  const onceIds = shopBase.flatMap((s) => (s.kind === "bundle" ? s.parts.map((x) => x.itemId) : s.kind === "item" && !s.days ? [s.itemId] : []));
  const held = onceIds.length ? await heldOnce(userId, await itemFacts(onceIds)) : new Set();
  // 상점 기간제 칸 — 주머니에서 영구로 받았으면 「보유」(기간제를 쓰는 중인 건 아님 — 다시 사면 이어 붙는다)
  const timedIds = shopBase.filter((s) => s.kind === "item" && s.days).map((s) => s.itemId);
  const heldForever = timedIds.length ? await heldOnce(userId, await itemFacts(timedIds), { forever: true }) : new Set();
  const ownItem = (s) => (s.days ? heldForever : held).has(s.itemId);
  const bought = new Map();
  for (const b of buys) {
    const sid = String(b.ref).split("#")[0];
    bought.set(sid, (bought.get(sid) || 0) + 1);
  }
  const today = earned.days.find((d) => d.d === kstDateKey(now)) || { voiceMin: 0, chatN: 0, voice: 0, chat: 0, attend: 0, quest: 0, total: 0 };
  return {
    ...base,
    balance: Number(wallet?.balance) || 0,
    earned: Number(wallet?.earned) || 0,
    spent: Number(wallet?.spent) || 0,
    added,
    today,
    quests,
    claimable: quests.filter((q) => q.claimable).length,
    shop: shopBase.map((s) => ({
      sid: s.sid,
      price: s.kind === "bundle" ? bundlePriceFor(s, held) || s.price : s.price,
      basePrice: s.price,
      owned: s.kind === "bundle" ? s.parts.filter((x) => held.has(x.itemId)).length : s.kind === "item" && ownItem(s) ? 1 : 0,
      ownedAll: s.kind === "bundle" ? !!s.parts.length && s.parts.every((x) => held.has(x.itemId)) : s.kind === "item" && ownItem(s),
      perUser: s.perUser,
      bought: bought.get(s.sid) || 0,
      stock: s.stock,
      left: s.stock == null ? null : Math.max(0, s.stock - (given.get(`shop:${s.sid}`) || 0)),
      view: viewOf(s),
    })),
    pouch: pouchOut(cfg, prizes, given, viewOf),
    logs,
  };
}
function pouchOut(cfg, prizes, given, viewOf) {
  const sum = totalWeight(prizes);
  return {
    enabled: cfg.pouch.enabled,
    price: cfg.pouch.price,
    draws: POUCH_DRAWS,
    prizes: prizes.map((p) => ({
      pid: p.pid,
      kind: p.kind,
      name: p.name,
      rarity: p.rarity,
      chance: sum > 0 ? Math.round((p.weight / sum) * 10000) / 100 : 0,
      qty: p.qty,
      left: p.qty == null ? null : Math.max(0, p.qty - (given.get(`pouch:${p.pid}`) || 0)),
      view: viewOf(p),
    })),
  };
}
// 레벨 페이지 「이벤트」 단추용 — 켜짐 · 잔액 · 받을 퀘스트 수(적립 맞추기 포함)
export async function getCoinMeta(userId, { userName = "", isAdmin = false, now = Date.now() } = {}) {
  const { cfg, preview } = await resolveCoinConfig({ isAdmin, now });
  if (!cfg) return { on: false };
  const phase = coinPhase(cfg, now);
  if (phase === "over" && !preview) return { on: false };
  const out = { on: true, preview, key: cfg.key, title: cfg.title, coinName: cfg.coinName, phase, startsAt: cfg.startsAt, endsAt: cfg.endsAt, spendUntil: cfg.spendUntil };
  if (!userId) return out;
  const { wallet, added } = await syncCoins(cfg, userId, userName, { now });
  const quests = await questRows(cfg, userId, now, await claimedQuestSet(cfg.key, userId));
  return { ...out, balance: Number(wallet?.balance) || 0, added, claimable: quests.filter((q) => q.claimable).length };
}

// ── 관리 ─────────────────────────────────────────
// 관리자 저장 — 온 칸만 덮어쓴다. 새 퀘스트 · 상품에는 id 를 붙인다(지운 id 를 다시 쓰지 않게 nextId)
export async function saveCoinConfig(key, body) {
  const cur = (await EventCoin.findOne({ key }).lean()) || { key };
  cfgCache.delete(key);
  let nextId = num(cur.nextId, { min: 1, def: 1 });
  const stamp = (list, idKey, prefix) =>
    (Array.isArray(list) ? list : []).map((x) => (x && !str(x[idKey], 20) ? { ...x, [idKey]: `${prefix}${nextId++}` } : x));
  const merged = { ...cur };
  for (const k of ["enabled", "title", "coinName", "startsAt", "endsAt", "spendUntil", "rates", "arctic"]) if (body?.[k] !== undefined) merged[k] = body[k];
  if (body?.quests !== undefined) merged.quests = stamp(body.quests, "qid", "q");
  if (body?.shop !== undefined) merged.shop = stamp(body.shop, "sid", "s");
  if (body?.pouch !== undefined) merged.pouch = { ...(cur.pouch || {}), ...body.pouch, prizes: stamp(body.pouch?.prizes ?? cur.pouch?.prizes, "pid", "p") };
  const cfg = normalizeCoinConfig({ ...merged, nextId }, key);
  if (!(cfg.endsAt > cfg.startsAt)) return { ok: false, status: 400, error: "적립 끝은 시작보다 늦어야 합니다." };
  if (cfg.spendUntil < cfg.endsAt) return { ok: false, status: 400, error: "사용 끝은 적립 끝과 같거나 늦어야 합니다." };
  const doc = { ...cfg };
  delete doc.key;
  await EventCoin.updateOne({ key }, { $set: { ...doc, updatedAt: new Date() } }, { upsert: true });
  forgetLiveCoinKey();
  return { ok: true, cfg: await loadCoinConfig(key, { fresh: true }) };
}
// 관리 화면 요약 — 지갑 수 · 받은 합 · 쓴 합 · 재고
export async function coinAdminStats(key) {
  const [agg, given] = await Promise.all([
    EventCoinWallet.aggregate([{ $match: { eventKey: key } }, { $group: { _id: null, n: { $sum: 1 }, earned: { $sum: "$earned" }, spent: { $sum: "$spent" }, balance: { $sum: "$balance" } } }]).catch(() => []),
    stockMap(key).catch(() => new Map()),
  ]);
  const a = agg[0] || {};
  return { wallets: a.n || 0, earned: a.earned || 0, spent: a.spent || 0, balance: a.balance || 0, given: Object.fromEntries(given) };
}
export { questReasonOf };

// ── ARCTIC 코인 상품(12/20) ─────────────────────────────
// 가상 상품 id — ShopItem _id(ObjectId)와 겹치지 않는 글자
export const coinProductId = (key = COIN_EVENT_KEY) => `coin-${key}`;
export const isCoinProductId = (id) => /^coin-[a-z0-9-]{1,40}$/.test(String(id || ""));
export const COIN_PRODUCT_IMAGE = "/xmas-event/coin-product.png";
// 상점 목록 · 상세가 받는 ShopItem 모양 — 이벤트가 켜져 있고(관리자는 미리 보기) 쓰는 기간이면
export async function coinProductFor({ isAdmin = false, now = Date.now() } = {}) {
  const { cfg } = await resolveCoinConfig({ isAdmin, now });
  if (!cfg || !cfg.arctic.enabled || !canSpend(cfg, now)) return null;
  return {
    _id: coinProductId(cfg.key),
    name: `${cfg.coinName} ${cfg.arctic.unit.toLocaleString("ko-KR")}개`,
    description: `${cfg.title} 이벤트 상점과 산타 주머니에서 쓰는 코인입니다.`,
    icon: "",
    imageUrl: COIN_PRODUCT_IMAGE,
    itemId: "",
    itemImageUrl: "",
    category: "",
    categoryLabel: "이벤트",
    shortName: `${cfg.coinName} ${cfg.arctic.unit.toLocaleString("ko-KR")}개`,
    backdrop: "",
    color: "#e7b23c",
    type: "item",
    roleId: "",
    roleName: "",
    price: cfg.arctic.price * cfg.arctic.unit,
    durations: [],
    unitSale: true,
    maxPerOrder: cfg.arctic.maxPerOrder,
    bundle: [],
    detachOnSeason: false,
    pointOnly: false,
    theme: "",
    discountPct: 0,
    discountUntil: null,
    saleUntil: cfg.spendUntil,
    stock: -1,
    soldCount: 0,
    active: true,
    sortOrder: -1,
    createdAt: cfg.startsAt,
    consumable: true,
    eventCoin: { key: cfg.key, coinName: cfg.coinName },
  };
}
// ARCTIC 결제 — XP · 빙옥(pointUse 개)으로 코인 qty 개. 주문 id 한 번만(EventCoinClaim kind "arctic"), 사람마다 ARCTIC 결제 자물쇠(유저 id)
//    지갑 기록은 XP · 빙옥 쓴 만큼 한 줄씩(kind "event-coin"), 코인 기록은 kind "arctic". 코인 넣기에 실패하면 낸 값 · 주문 표시를 되돌린다
export async function buyCoinsArctic({ userId, userName = "", productId, qty = 1, pointUse = 0, expectedPrice = null, orderId = "", isAdmin = false, now = Date.now() }) {
  const { cfg } = await resolveCoinConfig({ isAdmin, now });
  if (!cfg || coinProductId(cfg.key) !== String(productId) || !cfg.arctic.enabled) return { ok: false, status: 404, error: "판매 중인 상품이 아닙니다." };
  if (!canSpend(cfg, now)) return { ok: false, status: 409, error: "판매가 끝난 상품입니다." };
  // qty = ARCTIC 상품 개수(코인 unit 개 묶음) — 받는 코인 = qty × unit
  const n = Math.max(1, Math.min(cfg.arctic.maxPerOrder, Math.floor(Number(qty) || 1)));
  const coins = n * cfg.arctic.unit;
  const bonus = coinBonusOf(cfg.arctic, coins);
  const total = cfg.arctic.price * coins;
  if (expectedPrice != null && Number(expectedPrice) !== total) return { ok: false, status: 409, code: "PRICE_CHANGED", error: "가격이 바뀌었습니다. 바뀐 금액을 확인하고 다시 구매해 주세요." };
  const ref = String(orderId || new mongoose.Types.ObjectId());
  const lock = await ShopLock.acquire(userId);
  if (!lock) return { ok: false, status: 409, error: "처리 중인 결제가 있습니다. 잠시 후 다시 시도해 주세요." };
  try {
    await ensureCoinIndexes();
    try {
      await EventCoinClaim.create({ eventKey: cfg.key, userId, kind: "arctic", ref });
    } catch (e) {
      if (!isDup(e)) throw e;
      const w = await UserXp.findOne({ userId }, { xp: 1, point: 1 }).lean();
      return { ok: true, duplicate: true, qty: coins + bonus, bonus, remain: { xp: w?.xp ?? 0, point: w?.point ?? 0 } };
    }
    const pay = planPayment({ lines: [{ price: total, pointOnly: false }], pointUse });
    const xp = pay.chargedXp, pt = pay.point;
    const shortOf = (w) => ((w?.point ?? 0) < pt ? "보유 빙옥이 부족합니다." : (w?.xp ?? 0) < xp ? "보유 XP가 부족합니다." : "");
    const filter = { userId }, inc = {};
    if (xp > 0) { filter.xp = { $gte: xp }; inc.xp = -xp; inc.passBaseXp = -xp; }
    if (pt > 0) { filter.point = { $gte: pt }; inc.point = -pt; }
    if (Object.keys(inc).length) {
      const paid = await UserXp.updateOne(filter, { $inc: inc, $set: { updatedAt: new Date() } });
      if (!paid.matchedCount) {
        await EventCoinClaim.deleteOne({ eventKey: cfg.key, userId, kind: "arctic", ref });
        const w = await UserXp.findOne({ userId }, { xp: 1, point: 1 }).lean();
        return { ok: false, status: 400, error: shortOf(w) || "보유 XP가 부족합니다." };
      }
    }
    const label = `${cfg.coinName} ${coins.toLocaleString("ko-KR")}개`;
    try {
      await addCoins(cfg.key, userId, coins + bonus, { kind: "arctic", ref, label: bonus > 0 ? `ARCTIC 구매(덤 ${bonus.toLocaleString("ko-KR")})` : "ARCTIC 구매", userName });
    } catch (e) {
      const back = Object.fromEntries(Object.entries(inc).map(([k, v]) => [k, -v]));
      if (Object.keys(back).length) await UserXp.updateOne({ userId }, { $inc: back }).catch(() => {});
      await EventCoinClaim.deleteOne({ eventKey: cfg.key, userId, kind: "arctic", ref }).catch(() => {});
      throw e;
    }
    if (xp > 0) await logWallet({ userId, currency: "xp", amount: -xp, kind: "event-coin", label, refId: ref, meta: { eventKey: cfg.key, qty: coins } });
    if (pt > 0) await logWallet({ userId, currency: "point", amount: -pt, kind: "event-coin", label, refId: ref, meta: { eventKey: cfg.key, qty: coins } });
    const doc = await UserXp.findOne({ userId }, { xp: 1, point: 1 }).lean();
    if (xp > 0) await UserXp.updateOne({ userId }, { $set: { level: getLevelByXp(doc?.xp ?? 0), needsRoleSync: true } });
    const w = await EventCoinWallet.findOne({ eventKey: cfg.key, userId }, { balance: 1 }).lean();
    return { ok: true, qty: coins + bonus, bonus, coinName: cfg.coinName, balance: Number(w?.balance) || 0, paidXp: xp, paidPoint: pt, remain: { xp: doc?.xp ?? 0, point: doc?.point ?? 0 } };
  } finally {
    await ShopLock.release(lock);
  }
}
