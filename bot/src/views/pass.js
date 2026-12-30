// ── /시즌패스 표시용 계산 — 현재 티어 · 진행도 · 다음 보상 · 받을 보상 · 프리미엄 여부 ──
//    ⚠️ 사이트 lib/seasonPass.js 의 getPassState · normalizeTiers · rewardsOf · rewardKeys · rewardShort · isBoosterMember 를 옮긴 사본이다.
//       봇은 별도 배포라 import 할 수 없다 — 사이트 쪽 규칙을 바꾸면 여기도 같이 고칠 것.
//    봇은 읽기만 한다. 시즌이 바뀐 문서(passSeason ≠ 지금 시즌)도 봇은 다시 찍지 않고(그건 사이트가 조회 때 한다),
//    사이트가 찍을 값과 같은 기준(시즌 시작 시점 기준선 · 해금 · 수령 초기화)으로 보여 주기만 한다.
//    📌 시즌 종료 전 미수령 DM(features/passReminder.js)도 passView 의 claimable 로 대상을 고른다 — 판정을 따로 두지 않는다
import mongoose from "mongoose";
import { isBoosterMember } from "../booster.js";
import { UserXp, XpLog, Payout, Item } from "../db.js";
import { currentSeason, seasonPassKey, seasonStartMs, seasonEndMs } from "../leveling.js";
import { rarityRank } from "../rarity.js";
import { progressBar } from "../botMessages.js";
import { usesPassXp, passXpLogPipeline, passXpQuestPipeline, questCountsOf, passXpOf, passGainOf } from "../passXp.js";
import { perksOf } from "../itemEffects.js";

// 📌 읽기 전용 모델 — 사이트 models/SeasonPass.js 와 같은 컬렉션(seasonpasses). 인덱스 · 컬렉션을 봇이 만들지 않는다
export const SeasonPass =
  mongoose.models.SeasonPass ||
  mongoose.model(
    "SeasonPass",
    new mongoose.Schema(
      { key: String, enabled: Boolean, unlockPrice: Number, tiers: [mongoose.Schema.Types.Mixed], nextTid: Number },
      { strict: false, versionKey: false, autoIndex: false, autoCreate: false }
    )
  );

// 📌 11/15 「fuel」 시즌 3 항해 연료 · 「tank」 연료 탱크 업그레이드(사이트 lib/seasonPass.js 와 같다). 봇은 보여 주기만 한다(받기는 사이트)
const REWARD_KINDS = ["none", "xp", "point", "fuel", "tank", "role", "item"];
const FUEL_REWARD_MAX = 99; // lib/seasonPass.js FUEL_REWARD_MAX 와 같아야 한다
const TANK_REWARD_MAX = 6; // lib/seasonPass.js TANK_REWARD_MAX 와 같아야 한다
const MAX_TIERS = 100;
const MAX_REWARDS = 4; // lib/seasonPass.js 의 MAX_REWARDS 와 같아야 한다
const MAX_REWARD_DAYS = 3650; // 📌 아이템 보상 기간 상한(일) — lib/seasonPass.js 와 같아야 한다
const PASS_CARD_MAX = MAX_REWARDS * 2; // 📌 이미지 카드의 다음 보상 칸 최대 — 한 티어의 무료 + 프리미엄 전부. botCards.js PASS_MAX 와 같다

const num = (v, { min = 0, max = 1_000_000_000 } = {}) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.floor(n)));
};

// 아이템 보상 기간 꼬리 — " · 7일"(0 = 무기한이면 없음). lib/seasonPass.js daysTail 과 같다
const daysTail = (r) => {
  const days = r?.kind === "item" ? num(r?.days, { max: MAX_REWARD_DAYS }) : 0;
  return days > 0 ? ` · ${days.toLocaleString("ko-KR")}일` : "";
};

// 짧은 라벨 — lib/seasonPass.js 의 rewardShort 와 같아야 한다
const rewardShort = (r) => {
  const amount = num(r?.amount);
  if (r?.kind === "xp") return `${amount.toLocaleString("ko-KR")} XP`;
  if (r?.kind === "point") return `${amount.toLocaleString("ko-KR")} 빙옥`;
  if (r?.kind === "fuel") return `${amount.toLocaleString("ko-KR")} 연료`;
  if (r?.kind === "tank") return `탱크 +${amount}칸`;
  if (r?.kind === "role") return r?.roleName || "역할";
  if (r?.kind === "item") return `${r?.itemName || "아이템"}${daysTail(r)}`;
  return "-";
};

const blankReward = () => ({ kind: "none", amount: 0, roleId: "", roleName: "", itemId: "", itemName: "", days: 0 });

const normalizeReward = (r) => {
  const kind = REWARD_KINDS.includes(r?.kind) ? r.kind : "none";
  if (kind === "role") {
    const roleId = String(r?.roleId || "").trim();
    if (!roleId) return blankReward();
    return { kind, amount: 0, roleId, roleName: String(r?.roleName || "").trim(), itemId: "", itemName: "", days: 0 };
  }
  if (kind === "item") {
    const itemId = String(r?.itemId || "").trim();
    if (!itemId) return blankReward();
    return { kind, amount: 0, roleId: "", roleName: "", itemId, itemName: String(r?.itemName || "").trim(), days: num(r?.days, { max: MAX_REWARD_DAYS }) };
  }
  if (kind === "xp" || kind === "point" || kind === "fuel" || kind === "tank") {
    const amount = num(r?.amount, kind === "fuel" ? { max: FUEL_REWARD_MAX } : kind === "tank" ? { max: TANK_REWARD_MAX } : undefined);
    if (amount <= 0) return blankReward();
    return { kind, amount, roleId: "", roleName: "", itemId: "", itemName: "", days: 0 };
  }
  return blankReward();
};

// 한 칸(트랙)의 보상 목록 — lib/seasonPass.js 의 rewardsOf 와 같아야 한다 (옛 문서의 객체 하나도 [객체] 로)
const rewardsOf = (v) => {
  const list = Array.isArray(v) ? v : v && typeof v === "object" ? [v] : [];
  return list.map(normalizeReward).filter((r) => r.kind !== "none").slice(0, MAX_REWARDS);
};

// 보상 하나의 부분 수령 표시 키 — lib/seasonPass.js 의 rewardKeys 와 같아야 한다
function rewardKeys(tid, list) {
  const seen = new Map();
  return list.map((r) => {
    const base = `${r.kind}:${r.kind === "item" ? r.itemId : r.kind === "role" ? r.roleId : num(r.amount)}`;
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return `${tid}#${base}${n > 1 ? `~${n}` : ""}`;
  });
}

// 📌 서버 부스터 판정 — 2026-10-24 공용 블록 ../booster.js(사이트 lib/booster.js 와 글자 그대로)로 옮겼다(위 import)

// 📌 티어 정리 — lib/seasonPass.js 의 normalizeTiers 와 같아야 한다.
//    tid 가 없는 옛 티어에 붙는 번호까지 같아야 수령 기록(passClaimed*)이 사이트와 같게 맞는다
export function normalizeTiers(tiers, startTid = 1) {
  const rows = Array.isArray(tiers) ? tiers : [];
  const kept = rows.slice(0, MAX_TIERS);
  const used = new Set();
  let maxUsed = 0;
  for (const t of kept) {
    const tid = String(t?.tid || "").trim();
    if (!tid) continue;
    used.add(tid);
    const m = /^t(\d+)$/.exec(tid);
    if (m) maxUsed = Math.max(maxUsed, Number(m[1]));
  }
  let nextTid = Math.max(1, Math.floor(Number(startTid) || 1), maxUsed + 1);
  const allocTid = () => {
    let tid = `t${nextTid++}`;
    while (used.has(tid)) tid = `t${nextTid++}`;
    used.add(tid);
    return tid;
  };
  const seen = new Set();
  return kept
    .map((t) => {
      let tid = String(t?.tid || "").trim();
      if (!tid || seen.has(tid)) tid = allocTid();
      seen.add(tid);
      return { tid, need: num(t?.need), free: rewardsOf(t?.free), paid: rewardsOf(t?.paid) };
    })
    .sort((a, b) => a.need - b.need)
    .map((t, i) => ({ tid: t.tid, level: i + 1, need: t.need, free: t.free, paid: t.paid }));
}

// 📌 시즌 시작 시점 기준선 — lib/seasonPass.js 의 seasonStartBaseXp 와 같은 식(시즌 시작 뒤 봇 지급 로그 + 패스 보상 뺀 지급 대기열, 둘 다 가속분 포함).
//    사이트 쪽 집계 식은 lib/season.js passEarnedPipelines 하나 — 바꾸면 같이
//    세는 구간은 시즌 시작과 지금 문서가 생긴 시각(_id) 중 늦은 쪽부터 — 퇴장 초기화로 지운 문서 시절 로그는 넣지 않는다
export async function seasonStartBaseXp(userId, xp, season, docId) {
  const seasonStart = new Date(`${season.start}T00:00:00+09:00`).getTime();
  const born = docId?.getTimestamp?.()?.getTime?.() || 0;
  const since = new Date(Math.max(seasonStart, born));
  const [logs, pays] = await Promise.all([
    XpLog.aggregate([
      { $match: { userId, createdAt: { $gte: since } } },
      // 📌 패스 가속(아이템 효과 passBoost)으로 더 오른 진행도도 이번 시즌에 번 것으로 친다
      { $group: { _id: null, s: { $sum: { $add: ["$amount", { $ifNull: ["$passBoost", 0] }] } } } },
    ]),
    // 📌 패스 보상 · 역할 환불(role-refund)은 뺀다 — 지급할 때 기준선도 같이 올리는 지급(grantQueue PASS_NEUTRAL). 관리자 초기화(kind "reset")도 뺀다. 사이트 lib/season.js passEarnedPipelines 와 같게
    //    📌 퀘스트 보상의 패스 가속(Payout.passBoost — grantQueue PASS_BOOSTED)도 XpLog 처럼 더한다 — 빠지면 기준선을 되짚을 때 가속분이 사라진다
    //    📌 2026-10-23 괴담회 추첨 XP 상품(source "goedam") · 2026-10-25 최초 부스팅 보상(source "booster")도 뺀다 — 사이트 lib/season.js PASS_NEUTRAL_SOURCES · grantQueue PASS_NEUTRAL 과 같은 글자
    //    📌 2026-10-25 친구 초대 누적 보상(source "invite")도 뺀다 — 사이트 lib/season.js PASS_NEUTRAL_SOURCES · grantQueue PASS_NEUTRAL 과 같은 글자
    Payout.aggregate([
      { $match: { userId, status: "paid", currency: { $ne: "point" }, source: { $nin: ["pass", "role-refund", "event-pass", "goedam", "booster", "invite", "achievement", "explore"] }, kind: { $ne: "reset" }, paidAt: { $gte: since } } },
      { $group: { _id: null, s: { $sum: { $add: ["$amount", { $ifNull: ["$passBoost", 0] }] } } } },
    ]),
  ]);
  const earned = (Number(logs[0]?.s) || 0) + (Number(pays[0]?.s) || 0);
  // 가속분이 있으면 기준선이 0 아래일 수 있다 — 잘라 내면 가속으로 오른 진행도가 사라진다
  return Math.min(xp, xp - earned);
}

// 📌 패스 경험치(시즌 3 부터 — ../passXp.js) — 사이트 lib/seasonPass.js passXpFor 와 같은 계산(봇은 출발점을 찍지 않고 읽기만).
//    doc: UserXp(_id · voiceSeconds · attendCount · passSeason · passVoiceBase · passAttendBase · passBoostXp). 아직 이번 시즌으로 안 넘어온 문서면 로그로 되짚는다
export async function passXpFor(userId, doc, season, premium) {
  if (!doc) return 0;
  const start = new Date(`${season.start}T00:00:00+09:00`).getTime();
  const since = new Date(Math.max(start, doc._id?.getTimestamp?.()?.getTime?.() || 0));
  const stamped = (doc.passSeason || 0) === season.number && doc.passVoiceBase != null && doc.passAttendBase != null;
  const [rows, logs] = await Promise.all([
    mongoose.connection.collection("questclaims").aggregate(passXpQuestPipeline({ userId, createdAt: { $gte: since } })).toArray(),
    stamped ? null : XpLog.aggregate(passXpLogPipeline(userId, since)),
  ]);
  const voiceSec = stamped ? (doc.voiceSeconds || 0) - doc.passVoiceBase : logs[0]?.v || 0;
  const attend = stamped ? (doc.attendCount || 0) - doc.passAttendBase : logs[0]?.a || 0;
  const boost = stamped ? doc.passBoostXp : logs[0]?.b;
  return passXpOf({ voiceSec, attend, boost, quests: questCountsOf(rows) }, premium);
}

// 📌 출석 카드의 「+N 패스 XP」 — 시즌 3 부터, 패스가 켜져 있을 때만(아니면 0). 출석은 이미 끝났으니 못 읽어도 던지지 않는다
export async function attendPassXp(member) {
  const season = currentSeason();
  if (!usesPassXp(season)) return 0;
  try {
    const [cfg, u] = await Promise.all([
      SeasonPass.findOne({ key: seasonPassKey(season) }, { enabled: 1 }).lean(),
      UserXp.findOne({ userId: member.id }, { passSeason: 1, passUnlocked: 1, passFast: 1 }).lean(),
    ]);
    if (!cfg?.enabled) return 0;
    const premium = ((u?.passSeason || 0) === season.number && (!!u.passUnlocked || !!u.passFast)) || isBoosterMember(member);
    return passGainOf("attend", { premium, pct: perksOf(member).passBoost });
  } catch (e) {
    console.error("출석 패스 XP 계산 오류:", e?.message || e);
    return 0;
  }
}

/**
 * @param {string} userId
 * @param {import("discord.js").GuildMember | object | null} [member] 명령을 쓴 멤버(interaction.member) — 서버 부스터 자동 해금 판정용.
 *   안 주면 구매한 해금만 본다.
 * @returns {Promise<{ enabled: false } | { enabled: true, season: number, seasonName: string, passTier: number, passMax: number,
 *   passProgressBar: string, nextReward: string, claimable: number, premium: "해금" | "미해금", premiumBy: "purchase" | "booster" | null }>}
 */
export async function passView(userId, member = null) {
  const season = currentSeason();
  const [cfg, user] = await Promise.all([
    // 📌 2026-11-07 지금 시즌의 패스 문서(시즌 2 까지 "main", 시즌 3 부터 "season-3" … — 사이트 getPassState 와 같다)
    SeasonPass.findOne({ key: seasonPassKey(season) }).lean(),
    UserXp.findOne(
      { userId },
      // _id — 문서가 생긴 시각을 기준선 계산에 쓴다(사이트 getPassState 와 같다)
      { _id: 1, xp: 1, passSeason: 1, passBaseXp: 1, passUnlocked: 1, passClaimedFree: 1, passClaimedPaid: 1, voiceSeconds: 1, attendCount: 1, passVoiceBase: 1, passAttendBase: 1, passBoostXp: 1, passFast: 1 }
    ).lean(),
  ]);
  if (!cfg?.enabled) return { enabled: false };

  const tiers = normalizeTiers(cfg.tiers, cfg.nextTid);
  const xp = user?.xp || 0;
  let baseXp = user?.passBaseXp || 0;
  let unlocked = !!user?.passUnlocked;
  let claimedFree = Array.isArray(user?.passClaimedFree) ? user.passClaimedFree : [];
  let claimedPaid = Array.isArray(user?.passClaimedPaid) ? user.passClaimedPaid : [];
  // 새 시즌인데 사이트가 아직 다시 찍지 않은 문서 — 사이트가 찍을 값으로 본다
  if (user && (user.passSeason || 0) !== season.number) {
    if (!usesPassXp(season)) baseXp = await seasonStartBaseXp(userId, xp, season, user._id);
    unlocked = false;
    claimedFree = [];
    claimedPaid = [];
  }

  // 프리미엄 — 산 사람은 부스트와 무관하게 유지, 아니면 지금 부스팅 중인 서버 부스터(사이트 getPassState 와 같다)
  const premiumBy = unlocked ? "purchase" : isBoosterMember(member) ? "booster" : null;

  const fast = !!premiumBy || ((user?.passSeason || 0) === season.number && !!user?.passFast);
  const progress = usesPassXp(season) ? await passXpFor(userId, user, season, fast) : Math.max(0, xp - baseXp);
  const freeSet = new Set(claimedFree.map(String));
  const paidSet = new Set(claimedPaid.map(String));
  // 받을 게 남은 칸 — 칸 전체 수령(tid)이 없고, 부분 수령 표시(rewardKeys)로 다 덮이지 않은 보상이 있으면
  const pending = (t, list, set) => !set.has(t.tid) && rewardKeys(t.tid, list).some((k) => !set.has(k));

  let tierIndex = -1;
  let claimable = 0; // 받기 단위(티어 · 트랙) 개수 — 사이트 "받을 보상" 탭 수와 같다
  let claimFree = 0; // 그중 무료 트랙 · 프리미엄 트랙 (이미지 카드)
  let claimPaid = 0;
  tiers.forEach((t, i) => {
    if (progress < t.need) return;
    tierIndex = i; // need 오름차순 — 마지막으로 넘은 인덱스가 남는다
    if (pending(t, t.free, freeSet)) {
      claimable += 1;
      claimFree += 1;
    }
    if (premiumBy && pending(t, t.paid, paidSet)) {
      claimable += 1;
      claimPaid += 1;
    }
  });

  // 진행 막대 — 사이트 패스 창의 링과 같다: 지금 티어에서 다음 티어까지 얼마나 찼나 (다 넘었으면 가득)
  const prevNeed = tierIndex >= 0 ? tiers[tierIndex].need : 0;
  const nextTier = tiers[tierIndex + 1];
  const ratio = nextTier ? (progress - prevNeed) / Math.max(1, nextTier.need - prevNeed) : tiers.length ? 1 : 0;

  // 📌 다음 보상 — 지금 향해 가는 티어(nextTier) 하나의 보상 전부. 무료 → 프리미엄 순으로 " · " 로 잇고
  //    프리미엄 첫 보상 앞에 "프리미엄" 을 붙인다. 접지 않는다("외 N개" 없음). 그 티어에 보상이 없거나 다 넘었으면 빈 글자
  const nextParts = nextTier
    ? [...nextTier.free.map(rewardShort), ...nextTier.paid.map((r, j) => (j === 0 ? `프리미엄 ${rewardShort(r)}` : rewardShort(r)))]
    : [];
  const nextReward = nextParts.length ? `T${nextTier.level} · ${nextParts.join(" · ")}` : "";

  // 📌 다음 보상 칸 — 같은 티어의 무료 → 프리미엄 전부(트랙마다 최대 MAX_REWARDS, 합쳐 PASS_CARD_MAX) (이미지 카드)
  const upcoming = nextTier
    ? [...nextTier.free.map((r) => [r, false]), ...nextTier.paid.map((r) => [r, true])]
        .slice(0, PASS_CARD_MAX)
        .map(([r, premium]) => ({
          tier: nextTier.level,
          kind: r.kind,
          amount: r.amount,
          label: r.kind === "role" ? r.roleName : r.kind === "item" ? `${r.itemName}${daysTail(r)}` : "",
          itemId: r.itemId,
          premium,
        }))
    : [];

  return {
    enabled: true,
    season: season.number,
    seasonName: season.name,
    passTier: tierIndex >= 0 ? tiers[tierIndex].level : 0,
    passMax: tiers.length,
    passProgressBar: progressBar(ratio),
    nextReward,
    claimable,
    premium: premiumBy ? "해금" : "미해금", // 부스터 자동 해금도 "해금"
    premiumBy,
    // ── 이미지 카드용(passCardData) ──
    ratio,
    need: nextTier ? Math.max(0, nextTier.need - progress) : 0,
    claimFree,
    claimPaid,
    nextTier: nextTier ? nextTier.level : 0, // 다음 보상 티어 — 다 넘었으면 0
    upcoming,
    // 시즌 3부터의 카드(passWindowCard) — 단계 목록 · 수령 기록 · 이번 단계 경험치
    tiers,
    freeSet,
    paidSet,
    progress,
    cur: nextTier ? Math.max(0, progress - prevNeed) : 0,
    span: nextTier ? Math.max(1, nextTier.need - prevNeed) : 0,
    // 남은 날 — 사이트 app/level/page.js 의 seasonDday 와 같은 식
    dday: Math.max(0, Math.ceil((seasonEndMs(season) - Math.max(Date.now(), seasonStartMs(season))) / 86400000)),
    ended: Date.now() > seasonEndMs(season),
  };
}

// 📌 보상 분류 이름 — 사이트 lib/itemCategory.js resolveCategory 와 같은 순서(직접 정한 분류 > 효과 > 유형). 유물 한 벌은 패스 창처럼 「유물」(PassWindow kindOf). 옛 이름 머리말은 시즌 3 아이템에 없어 보지 않는다
const COSMETIC_LABEL = [["relic", "유물"], ["pet", "펫"], ["cardScene", "카드 배경"], ["cardSkin", "카드 테두리"], ["cardBar", "레벨바"], ["cardIcon", "아이콘"], ["avatarFrame", "프로필 테두리"], ["profileBadge", "프로필 배지"]];
const TYPE_LABEL = { role: "역할", perk: "권한", cosmetic: "꾸미기", physical: "기프트카드" }; // 사이트 lib/items.js ITEM_TYPE_LABEL
const effectList = (it) => (Array.isArray(it?.effects) ? it.effects : []);
const cosmeticLabel = (it) => (it?.type === "physical" ? "" : COSMETIC_LABEL.find(([on]) => effectList(it).some((e) => e?.on === on))?.[1] || "");
const categoryOf = (it) => (effectList(it).some((e) => e?.on === "relic") ? "유물" : "") || String(it?.category || "").trim() || cosmeticLabel(it) || (it?.type !== "physical" && effectList(it).some((e) => /^voiceRoom/.test(String(e?.on || ""))) ? "권한" : TYPE_LABEL[it?.type] || "아이템");

// 📌 시즌 3부터의 카드 자료 — 사이트 시즌 패스 창(app/level/PassWindow.js)과 같은 규칙
//    steps: 지금 단계부터 앞으로 STEP_CELLS 칸, 자리가 남으면 지난 단계로 채운다. hero: 앞으로 받을 가장 좋은 보상(꾸미기 → 아이템 → 역할 → 재화, 같으면 높은 등급)
const STEP_CELLS = 6; // botCards.js PASS_CELLS 와 같다
async function passSteps(v, cards) {
  const all = v.tiers
    .map((t) => {
      const track = (list, set, free) => {
        const keys = rewardKeys(t.tid, list);
        return list.map((r, i) => ({ ...r, free, claimed: set.has(t.tid) || set.has(keys[i]) }));
      };
      return { level: t.level, reached: v.progress >= t.need, rewards: [...track(t.free, v.freeSet, true), ...track(t.paid, v.paidSet, false)] };
    })
    .filter((s) => s.rewards.length);
  if (!all.length) return { steps: [], hero: null };

  const ids = [...new Set(all.flatMap((s) => s.rewards).filter((r) => r.kind === "item" && mongoose.isValidObjectId(r.itemId)).map((r) => r.itemId))];
  const docs = ids.length ? await Item.find({ _id: { $in: ids } }, { name: 1, type: 1, icon: 1, imageUrl: 1, color: 1, rarity: 1, category: 1, effects: 1 }).lean() : [];
  const byId = new Map(docs.map((d) => [String(d._id), d]));

  const rankOf = (r) => (r.kind === "item" ? (cosmeticLabel(byId.get(r.itemId)) ? 0 : 1) : r.kind === "role" ? 2 : 3);
  const rarOf = (r) => (r.kind === "item" && byId.get(r.itemId)?.rarity ? rarityRank(byId.get(r.itemId).rarity) || 0 : 0);
  const best = (list) => list.reduce((b, r) => (!b || (rankOf(r) - rankOf(b) || rarOf(b) - rarOf(r)) < 0 ? r : b), null);
  const hero = best(all.filter((s) => !s.reached).flatMap((s) => s.rewards.filter((r) => !r.claimed))) || best(all.flatMap((s) => s.rewards));

  const found = all.findIndex((s) => s.level >= Math.max(1, v.passTier));
  const from = found < 0 ? all.length - 1 : found;
  const picked = [];
  let n = 0;
  const room = (s) => !picked.length || n + s.rewards.length <= STEP_CELLS;
  for (let i = from; i < all.length && room(all[i]); i++) {
    picked.push(all[i]);
    n += all[i].rewards.length;
  }
  for (let i = from - 1; i >= 0 && room(all[i]); i--) {
    picked.unshift(all[i]);
    n += all[i].rewards.length;
  }

  const view = async (r) => {
    const base = { kind: r.kind, amount: r.amount, days: r.days, free: r.free, claimed: r.claimed };
    if (r.kind === "role") return { ...base, label: r.roleName };
    if (r.kind !== "item") return base;
    const it = byId.get(r.itemId);
    const image = it?.imageUrl && cards?.fetchImageDataUri ? await cards.fetchImageDataUri(it.imageUrl).catch(() => null) : null;
    return { ...base, label: r.itemName || it?.name || "", cat: categoryOf(it), type: it?.type || "item", color: it?.color || "", rarity: it?.rarity || "", icon: it?.imageUrl && !image ? "" : it?.icon || "", image };
  };
  const [steps, heroView] = await Promise.all([Promise.all(picked.map(async (s) => ({ level: s.level, reached: s.reached, rewards: await Promise.all(s.rewards.map(view)) }))), view(hero)]);
  return { steps, hero: heroView };
}

/**
 * 📌 /시즌패스 이미지 카드 data(botCards.js cmdPass 모양) — passView 결과로 만든다(같은 계산 · 읽기만).
 *    아이템 보상은 등록 아이템(Item)의 아이콘 · 이미지로 — 이미지는 1.5초 · 캐시, 못 받으면 유형 기본 아이콘
 * @param {object} v passView 결과(enabled true)
 * @param {object} cards 그림 모듈(botCards.js) — buildMessageWithCard 가 넘겨준다
 */
export async function passCardData(v, cards) {
  if (v.season >= (cards?.PASS_NEW_FROM || 3)) {
    return {
      season: v.season,
      seasonName: v.seasonName,
      tier: v.passTier,
      maxTier: v.passMax,
      progress: v.ratio,
      cur: v.cur,
      span: v.span,
      dday: v.dday,
      ended: v.ended,
      claimFree: v.claimFree,
      claimPaid: v.claimPaid,
      premium: !!v.premiumBy,
      ...(await passSteps(v, cards)),
    };
  }
  const ids = [...new Set(v.upcoming.filter((r) => r.kind === "item" && mongoose.isValidObjectId(r.itemId)).map((r) => r.itemId))];
  const docs = ids.length ? await Item.find({ _id: { $in: ids } }, { name: 1, type: 1, icon: 1, imageUrl: 1, color: 1 }).lean() : [];
  const byId = new Map(docs.map((d) => [String(d._id), d]));
  const next = await Promise.all(
    v.upcoming.map(async (r) => {
      if (r.kind !== "item") return r;
      const it = byId.get(String(r.itemId));
      if (!it) return { ...r, type: "item" };
      const image = it.imageUrl && cards?.fetchImageDataUri ? await cards.fetchImageDataUri(it.imageUrl).catch(() => null) : null;
      return { ...r, label: r.label || it.name || "", type: it.type || "item", color: it.color || "", icon: it.imageUrl && !image ? "" : it.icon || "", image };
    })
  );
  return {
    season: v.season,
    seasonName: v.seasonName,
    tier: v.passTier,
    maxTier: v.passMax,
    progress: v.ratio,
    need: v.need,
    claimFree: v.claimFree,
    claimPaid: v.claimPaid,
    premium: !!v.premiumBy,
    nextTier: v.nextTier,
    next,
  };
}
