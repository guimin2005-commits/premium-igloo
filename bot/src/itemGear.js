// 📌 2026-12-27 아이템 「장착」 · 아이템 강화 규칙 — 운영자 확정("이대로 만들어"). ⚠️ lib/itemGear.js 와 bot/src/itemGear.js 는 글자 그대로 같은 파일이다
//    (봇은 따로 배포라 사이트 파일을 못 읽는다). 한쪽을 고치면 그대로 옮길 것 — scripts/test-item-gear.mjs 가 맞춰 본다. 다른 파일을 불러오지 않는다(화면 · 서버 · 봇 공용)
//    · 장착 대상 = 채팅 · 음성 능력이 붙은 「영구」 아이템. 나머지 능력(강화 할인 · 캐시백 · 출석 · 퀘스트 · 패스 · 레벨업 …)은 갖고만 있으면 그대로 적용
//    · 기간제 · 서버 부스터 혜택 · 역할만 든 것은 칸 없이 예전처럼 적용(강화는 안 붙는다)
//    · 시즌 3 시작부터 — 켜는 시각은 부르는 쪽이 본다(사이트 lib/itemGearServer gearOpen · 봇 itemEffects gearOn)
//    · 저장은 UserXp.gear 한 칸: { on: [장착한 아이템 id], off: [일부러 뺀 id], slots: 산 칸 수, lv: { id: 단계 }, fail: { id: 연속 실패 — 같은 요청이 두 번 처리되는 것을 막는 데만 쓴다 }, paid: { xp, point } }

// 장착해야 붙는 능력(효과 on). 기본 효과 칸 chatBuffXp · voiceBuffXp 도 같다
export const GEAR_ON = ["chat", "voice", "voiceDaily", "firstChat", "chatJackpot", "voiceParty", "voiceStay", "voiceCandy", "wispHunt", "welcomeReply"];
const GEAR_SET = new Set(GEAR_ON);
export const isGearEffect = (e) => GEAR_SET.has(e?.on);
// 장착하는 아이템인가 — 역할 · 기프트카드 유형은 아니다
export const isGearItem = (it) => !!it && it.type !== "role" && it.type !== "physical"
  && (Number(it.chatBuffXp) > 0 || Number(it.voiceBuffXp) > 0 || (Array.isArray(it.effects) && it.effects.some(isGearEffect)));

// ── 칸 ── 처음 4칸(시즌 3 전에 이미 더 갖고 있던 사람은 그 개수만큼), 최대 9칸. 값은 그 번째 칸의 XP
export const SLOT_FREE = 4;
export const SLOT_MAX = 9;
export const SLOT_COST = { 5: 790000, 6: 1790000, 7: 3490000, 8: 6490000, 9: 11900000 };

// ── 강화 ── 한 번 성공마다 원래 능력의 +10%. 실패하면 낸 값이 사라지고, 낮은 확률(GEAR_DROP)로 한 단계 떨어진다(12/30 운영자 "모든 등급에 넣어 · 확률은 낮겠지 · 단계가 많아지니 자연스레 확률도 올라갈테고"). 확률은 단계마다 고정(12/27 운영자 "실패했다고 늘어나는 것도 좀 .. 깨지는 것도 아닌데" — 다음 확률 +5%p 없앰)
// 12/27 운영자 "너무 싼 거 같은데" → 2배로
const COST = {
  uncommon: [19000, 39000, 59000],
  rare: [39000, 59000, 99000, 159000, 239000],
  epic: [59000, 99000, 159000, 239000, 339000, 479000, 659000],
  legendary: [99000, 159000, 259000, 379000, 539000, 759000, 1090000, 1390000, 1790000, 2390000],
};
// 등급 없음 · 일반 = 고급과 같게, 신화 · 유물 = 전설과 같게
const COST_OF = { common: "uncommon", mythic: "legendary", relic: "legendary" };
const costsOf = (rarity) => COST[rarity] || COST[COST_OF[rarity]] || COST.uncommon;
export const GEAR_ODDS = [100, 95, 90, 80, 70, 60, 50, 40, 30, 20];
// 한 단계 떨어질 확률(% — 성공 · 하락 · 그대로를 합쳐 100). 등급과 상관없이 지금 단계로만 정한다. 0번째는 실패가 없어 0
export const GEAR_DROP = [0, 1, 2, 3, 4, 5, 7, 9, 12, 15];
export const gearMaxOf = (rarity) => costsOf(rarity).length;
export const gearCostOf = (rarity, lv) => costsOf(rarity)[lv] ?? null; // 최대 단계면 null
export const gearOddsOf = (lv) => GEAR_ODDS[lv] ?? null;
export const gearDropOf = (lv) => GEAR_DROP[lv] ?? 0;
// 한 번 굴린 결과 — roll: 0~99 정수. 반환 1 성공 · 0 그대로 · -1 하락
export const gearRoll = (lv, roll) => (roll < gearOddsOf(lv) ? 1 : roll >= 100 - gearDropOf(lv) ? -1 : 0);

const int = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.floor(Number(v)) || 0));
export const gearLvOf = (gear, id) => int(gear?.lv?.[id], 0, GEAR_ODDS.length);
export const gearFailOf = (gear, id) => int(gear?.fail?.[id], 0, 99);

// 강화한 능력 하나 — 더하기는 정수, % 는 소수 첫째 자리. 머물수록 증가(voiceStay)는 오르는 속도와 최대가 같이, 무작위(voiceCandy)는 구간 값이 커진다. 확률 · 시간 조건은 그대로
//    candy: 구간 표가 없는 효과의 기본 표(CANDY_TIERS)
export function boostEffect(e, lv, candy = null) {
  if (!(lv > 0) || !isGearEffect(e)) return e;
  const add = (v) => Math.round((Number(v) || 0) * (10 + lv) / 10);
  const pct = (v) => Math.round((Number(v) || 0) * (10 + lv)) / 10;
  if (e.on === "voiceStay") return { ...e, amount: pct(e.amount), maxPct: pct(e.maxPct) };
  if (e.on === "voiceCandy") {
    const tiers = Array.isArray(e.candyTiers) && e.candyTiers.length ? e.candyTiers : candy;
    return tiers ? { ...e, candyTiers: tiers.map((t) => ({ ...t, min: add(t.min), max: add(t.max) })) } : e;
  }
  return { ...e, amount: e.mode === "percent" ? pct(e.amount) : add(e.amount) };
}
// 한 아이템의 효과 목록 — put { gear: 장착하는 아이템인가, on: 장착했나, base: 칸 없이도 붙나(기간제로도 가짐), lv }
export function gearEffects(list, put, candy = null) {
  if (!put?.gear) return list;
  if (put.on) return put.lv > 0 ? list.map((e) => boostEffect(e, put.lv, candy)) : list;
  return put.base ? list : list.filter((e) => !isGearEffect(e));
}

// 받은 때(ms) — 구매 문서 id 에 든 시각(따로 읽지 않아도 되게)
export const atOfId = (id) => parseInt(String(id || "").slice(0, 8), 16) * 1000 || 0;
// 구매 줄 [{ id: 아이템 id, exp: 만료 ms(0 = 영구), at: 받은 ms }] → 영구로 가진 것(처음 받은 시각) · 기간제로 가진 것
export function splitOwned(rows, now = Date.now()) {
  const perm = new Map();
  const timed = new Set();
  for (const r of rows || []) {
    if (!r?.id) continue;
    if (!r.exp) { const at = Number(r.at) || 0; if (!perm.has(r.id) || at < perm.get(r.id)) perm.set(r.id, at); }
    else if (r.exp > now) timed.add(r.id);
  }
  return { perm, timed };
}

// 지금 장착 — own: 영구로 가진 장착 아이템 Map(id → 받은 ms) · gear: UserXp.gear · from: 시즌 3 시작 ms(그 전에 받은 개수가 4개를 넘으면 그만큼 무료 칸)
//    한 번도 안 만졌으면 받은 순서대로 칸만큼 저절로 장착. 만진 뒤에는 고른 것 그대로, 그 뒤 새로 얻은 것(on · off 어디에도 없는 것)은 빈 칸이 있을 때만 저절로 장착
export function gearStateOf({ own, gear, from = 0 }) {
  const ids = [...(own || new Map())].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(([id]) => id);
  const free = Math.min(SLOT_MAX, Math.max(SLOT_FREE, ids.filter((id) => own.get(id) < from).length));
  const bought = int(gear?.slots, 0, SLOT_MAX - free);
  const slots = free + bought;
  const picked = Array.isArray(gear?.on);
  const have = new Set(ids);
  const on = picked ? [...new Set(gear.on.map(String))].filter((id) => have.has(id)).slice(0, slots) : [];
  const skip = new Set([...(picked ? gear.on : []), ...(picked && Array.isArray(gear.off) ? gear.off : [])].map(String));
  for (const id of ids) {
    if (on.length >= slots) break;
    if (!skip.has(id)) on.push(id);
  }
  return { ids, on, free, bought, slots, nextCost: slots < SLOT_MAX ? SLOT_COST[slots + 1] : null };
}
