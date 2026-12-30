export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import { getCumulativeXpByLevel } from "@/lib/leveling";
import UserXp from "@/models/UserXp";
import RoleConfig from "@/models/RoleConfig";
import XpBoost from "@/models/XpBoost";
import Purchase from "@/models/Purchase";
import Item from "@/models/Item";
import ShopItem from "@/models/ShopItem";
import BotSetting from "@/models/BotSetting";
import { hotTimeOutlook } from "@/lib/hotTime";
import { hotClaimEntry, hotRewardState, hotPending, hotTodayPending } from "@/lib/hotReward";
import { hotClaimUntil } from "@/lib/hotRewardRules";
import { kstToday } from "@/lib/kst";
import { fetchMemberRoleInfo } from "@/lib/discordMember";
import { serverMemberCount } from "@/lib/serverMembers";
import { rankTotalOf } from "@/lib/rankBoards";
import { ownedItems } from "@/lib/ownedItems";
import { OWN_PURCHASE_QUERY, OWN_PURCHASE_FIELDS, PERK_ITEM_FIELDS, withDraftBadgeLook } from "@/lib/itemPerks";
import { petInfoOf, pickPet } from "@/lib/pets";
import { pickCardIcons } from "@/lib/cardIcons";
import { perksOfItems, discountedCost, pickCardSkin, pickCardScene, pickCardBar, pickAvatarFrame, pickBadges, PERK_KEYS, cashbackRuleOf, withSeasonFrame, withSeasonSkin, normalizeEffects } from "@/lib/itemEffects";
import { buildEnhanceView } from "@/lib/enhance";
import { couponItemView } from "@/lib/enhanceCoupon";
import { normPick } from "@/lib/relic/meta";
import { VOICE_TIERS, getTier } from "@/lib/voiceTiers";
import { giftOf } from "@/lib/levelGift";
import { gearOpen, gearFrom, gearedOwned } from "@/lib/itemGearServer";

// 📌 지난 시즌 기록(UserXp.seasonHistory — 봇 시즌 결산이 붙인다) — 최근 시즌부터, 시즌마다 한 줄. 등급 키가 낯설면 그때 레벨로 다시 고른다
const TIER_KEYS = new Set(VOICE_TIERS.map((t) => t.key));
const toInt = (v) => Math.max(0, Math.floor(Number(v) || 0));
const seasonHistoryOf = (doc) => {
  const seen = new Set();
  return (Array.isArray(doc?.seasonHistory) ? doc.seasonHistory : [])
    .map((h) => {
      const level = toInt(h?.level);
      const at = h?.at ? new Date(h.at) : null;
      return {
        season: toInt(h?.season),
        name: String(h?.name || ""),
        level,
        tier: TIER_KEYS.has(h?.tier) ? h.tier : getTier(level).key,
        rank: toInt(h?.rank),
        total: toInt(h?.total),
        at: at && !Number.isNaN(at.getTime()) ? at.toISOString() : null,
        // 📌 2026-11-02 시즌 탭 「내 시즌 기록」과 같은 값(봇 seasonSettle 이 적는다 — 이 칸이 생기기 전 줄은 0)
        seasonXp: toInt(h?.seasonXp),
        seasonRank: toInt(h?.seasonRank),
        maxLevel: toInt(h?.maxLevel),
        passTier: toInt(h?.passTier),
        passMax: toInt(h?.passMax),
        // 📌 2026-12-26 그 시즌의 음성(초) · 출석(일) — 이 칸이 생기기 전 줄은 null(화면 「—」)
        voiceSec: h?.voiceSec == null ? null : toInt(h.voiceSec),
        attendDays: h?.attendDays == null ? null : toInt(h.attendDays),
      };
    })
    .filter((h) => h.season > 0 && !seen.has(h.season) && seen.add(h.season))
    .sort((a, b) => b.season - a.season)
    .slice(0, 20);
};

// 📌 아이템 하나의 고정 가산(채팅 1회당 · 음성 1회당 · 출석 시) — 봇 itemEffectList · effectXp 와 같은 규칙.
//    기본 효과 세 칸(봇 basic-chat · basic-voice · basic-attend — 정수 · 0 ~ 1,000,000) + 추가 효과 중 조건 없는 add 줄(「추가 효과로 옮기기」가 만드는 모양).
//    두 쪽에 같은 값이 있으면 봇도 둘 다 더하므로 여기도 둘 다 더한다. percent 줄 · 요일 · 시간대 · 채널 조건 줄은 상황마다 달라 뺀다
const FLAT_ON = ["chat", "voice", "attend"];
const basicXpOf = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(1_000_000, Math.max(0, n)) : 0;
};
function flatItemXp(it) {
  const out = { chat: basicXpOf(it.chatBuffXp), voice: basicXpOf(it.voiceBuffXp), attend: basicXpOf(it.attendBuffXp) };
  for (const e of normalizeEffects(it.effects)) {
    if (!FLAT_ON.includes(e.on) || e.mode !== "add") continue;
    if (e.days?.length || e.hourFrom != null || e.channelIds?.length) continue;
    out[e.on] += e.amount;
  }
  return out;
}

// ── [조회] 로그인한 유저 본인의 XP·레벨·순위 ──────────────────
export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });
    }

    await connectToDatabase();
    const doc = await UserXp.findOne({ userId: session.user.id }).lean();

    const xp = doc?.xp || 0;
    const level = doc?.level || 0;

    const now = new Date();
    // 📌 순위 = 나보다 위인 사람 + 1. 동점은 userId 오름차순 — 서버 랭킹(app/api/xp/leaderboard) · 봇 /레벨 · /랭크와 같은 규칙
    //    2026-10-04 "규칙 하나로 맞추면, 같은 사람이 화면마다 다른 순위로 보이는 일이 없습니다" — 예전엔 동점이면 모두 같은 순위였다
    //    📌 2026-10-25 전체 인원 = 서버 사람 수와 기록 수 중 큰 쪽(rankTotalOf — 기록 없는 멤버도 센다)
    const [above, docCount, members, roleInfo, buffCfgs, boostRows, myPurchases, itemsAll, shopItems, setting] = await Promise.all([
      UserXp.countDocuments({ $or: [{ xp: { $gt: xp } }, { xp, userId: { $lt: session.user.id } }] }),
      UserXp.countDocuments(),
      serverMemberCount().catch(() => 0),
      // 역할 · 서버 부스터 — 같은 멤버 조회(60초 캐시). 확인 못 하면 역할 null(구매 건만) · 부스터 null(부스터 혜택 아이템 없음)
      fetchMemberRoleInfo(session.user.id).catch(() => ({ roles: null, booster: null })),
      RoleConfig.find({ $or: [{ buffXp: { $gt: 0 } }, { attendBuffXp: { $gt: 0 } }] }, { roleId: 1, roleName: 1, buffXp: 1, attendBuffXp: 1 }).lean(),
      XpBoost.find({ startAt: { $lte: now }, endAt: { $gte: now } }, { name: 1, boostXp: 1, targetRoleId: 1, targetChannelId: 1 }).lean(),
      // 📌 보유 아이템 판정 재료 — 봇(bot/src/itemEffects.js)이 읽는 조건과 같게: 결제된 건(pending · completed), 기프트카드 · 소모된 건 제외
      //    (lib/itemPerks.js 와 같은 조건 — 상시 효과 · 배지도 이 판정으로 붙는다)
      Purchase.find(OWN_PURCHASE_QUERY(session.user.id), OWN_PURCHASE_FIELDS).lean(),
      Item.find({}, PERK_ITEM_FIELDS).sort({ sortOrder: 1, createdAt: 1 }).lean(),
      ShopItem.find({}, { itemId: 1 }).lean(),
      // 강화 정책 — 다음 단계 비용(할인 반영)을 여기서 함께 준다(app/api/xp/enhance 와 같은 값)
      BotSetting.findOne({ key: "main" }).lean(),
    ]);
    const heldRoles = roleInfo.roles;
    // 📌 서버 부스터면 부스터 혜택 아이템(Item.boosterPerk)도 가진 것 — 봇 채팅 · 음성 · 출석 가산과 같은 판정(lib/booster.js ↔ bot/src/booster.js)
    const ownedAll = ownedItems({ purchases: myPurchases, items: itemsAll, shopItems, heldRoles, booster: roleInfo.booster === true, roleOff: doc?.roleWear?.off });
    // 📌 2026-12-27 장착 · 강화(시즌 3부터 — lib/itemGear) — 채팅 · 음성 능력은 장착한 것만, 강화한 값으로. 나머지 능력은 그대로
    const owned = gearOpen() ? gearedOwned(ownedAll, gearFrom({ purchases: myPurchases, items: itemsAll, shopItems, gear: doc?.gear }), doc?.gear) : ownedAll;
    // 📌 상시 효과(강화 할인 · 캐시백 · 퀘스트 보상 …) · 프로필 배지 · 카드 스킨 — lib/itemPerks.js getPerks 와 같은 계산
    const perks = perksOfItems(owned);

    // 📌 획득 XP 계산 재료 — 봇 chatXp/voiceXp 의 가산 항목과 같은 것만 (채널 부스트는 채널마다 달라 뺀다)
    const held = new Set(heldRoles || []);
    const heldCfgs = buffCfgs.filter((c) => held.has(c.roleId));
    const buffs = heldCfgs.filter((c) => c.buffXp > 0).map((c) => ({ name: c.roleName || "역할", xp: c.buffXp }));
    // 출석 1회에만 붙는 역할 가산 (봇 getAttendBuffXp 와 같은 값) — 시뮬레이터 출석 줄이 읽는다
    let attendBuffXp = heldCfgs.reduce((s, c) => s + Math.max(0, Number(c.attendBuffXp) || 0), 0);
    // 📌 보유 아이템의 고정 가산 — 디스코드 역할과 무관하게 인벤토리에 가진 아이템(lib/ownedItems.js, 봇과 같은 판정).
    //    같은 아이템은 몇 번 사도 한 번. 역할 조회에 실패하면(null) 구매 건(A)만 본다. 기본 효과 세 칸 + 조건 없는 추가 효과 add 줄(flatItemXp)
    //    채팅 · 음성을 따로 정하므로 역할 버프(buffs — 둘 다에 붙는다)와 나눠 준다
    const itemBuffs = [];
    let attendItemXp = 0; // 출석 가산 중 보유 아이템 몫 — 세부 효과 창이 역할 · 아이템을 나눠 적는다
    for (const it of owned) {
      if (it.type === "physical") continue;
      const { chat, voice, attend } = flatItemXp(it);
      if (chat > 0 || voice > 0) itemBuffs.push({ name: it.name || "아이템", chat, voice });
      attendItemXp += attend;
    }
    attendBuffXp += attendItemXp;
    const boosts = boostRows
      .filter((b) => !b.targetChannelId && (!b.targetRoleId || held.has(b.targetRoleId)))
      .map((b) => ({ name: b.name || "부스트", xp: Math.max(0, Number(b.boostXp) || 0) }));

    const currentCum = getCumulativeXpByLevel(level);
    const nextCum = getCumulativeXpByLevel(level + 1);

    // 📌 다음 강화 비용(XP) — 강화 비용 할인(enhanceDiscount)을 반영한 값. 강화 API 가 실제로 빼는 값과 같다(빙옥은 이 값의 환산)
    const enh = buildEnhanceView(setting, doc);
    // 📌 2026-12-20 강화 쿠폰(소모형 enhanceCoupon — lib/enhanceCoupon) — 다음 1번에만, 가진 것 중 가장 큰 % · 상시 할인과 합해 50% 까지
    const couponPctOf = new Map(itemsAll.map((it) => [String(it._id), normalizeEffects(it.effects).filter((e) => e.on === "enhanceCoupon").reduce((m, e) => Math.max(m, Number(e.amount) || 0), 0)]).filter(([, v]) => v > 0));
    const couponShopOf = new Map(shopItems.map((s) => [String(s._id), String(s.itemId || "")]));
    const couponRows = couponPctOf.size ? myPurchases.filter((p) => !p.consumedAt && !p.roleId && couponPctOf.has(String(p.itemRef || "") || couponShopOf.get(String(p.itemId)) || "")) : [];
    const couponIdOf = (p) => String(p.itemRef || "") || couponShopOf.get(String(p.itemId)) || "";
    const enhanceCoupon = couponRows.reduce((m, p) => Math.max(m, couponPctOf.get(couponIdOf(p)) || 0), 0);
    // 가진 쿠폰 — 종류마다 한 줄, 할인 큰 순(강화 창에서 고른다). 강화 응답 view.coupons 와 같은 모양(lib/enhanceCoupon enhanceCouponsOf)
    const enhanceCouponList = [...new Set(couponRows.map(couponIdOf))]
      .map((id) => ({ id, pct: couponPctOf.get(id) || 0, have: couponRows.filter((p) => couponIdOf(p) === id).length, ...couponItemView(itemsAll.find((it) => String(it._id) === id)) }))
      .sort((a, b) => b.pct - a.pct);
    const nextDisc = Math.min(50, (perks.enhanceDiscount || 0) + enhanceCoupon);
    const enhanceNextCost = {
      chat: enh.chat.nextCost == null ? null : discountedCost(enh.chat.nextCost, nextDisc),
      voice: enh.voice.nextCost == null ? null : discountedCost(enh.voice.nextCost, nextDisc),
    };
    const { allBadges, cardSkins } = perks;
    // 상시 효과 합만 — 배지 · 카드 스킨은 아래에서 유저가 고른 것으로 따로 준다
    const perkSums = Object.fromEntries(PERK_KEYS.map((k) => [k, perks[k]]));
    // 📌 캐시백은 관리자 설정 상한(상점 관리 › 설정 — cashbackRuleOf)까지 — 결제 API 가 실제로 돌려주는 값과 같게(세부 효과 창이 이 값을 보인다).
    //    10/4 결정: 숨은 상한은 관리자 칸에만 적고 유저 화면에는 실제 값. 설정을 못 읽었으면(null) 기본 상한(30%)
    perkSums.shopCashback = Math.min(perkSums.shopCashback || 0, cashbackRuleOf(setting).cap);
    // 📌 카드 스킨 — 유저가 인벤토리에서 고른 것(cardSkinPick)만. 안 골랐거나 끔이거나 더 이상 없으면 "" (기본 카드 — 봇 카드와 같은 규칙, 2026-10-04 자동 착용 없음)
    const cardSkin = pickCardSkin(withSeasonSkin(cardSkins, doc), doc?.cardSkinPick || ""); // 시즌 등급 카드 스킨(seasonFrame 등급)도 가진 것
    // 📌 카드 배경 — 카드 스킨과 같은 규칙(고른 것만, 더 이상 없으면 ""). 카드 테두리와 따로 고르고 함께 입는다
    const cardScene = pickCardScene(perks.cardScenes, doc?.cardScenePick || "");
    // 📌 레벨 막대(2026-10-31) — 고른 막대 · 안 골랐으면 입은 배경의 짝 막대 · "none" 이면 기본(""). cardBarPick 은 고른 값 그대로(인벤토리 착용 표시)
    const cardBar = pickCardBar(perks.cardBars, doc?.cardBarPick || "");
    const cardBarPick = String(doc?.cardBarPick || "");
    // 📌 카드 단추 아이콘(2026-12-17 — lib/cardIcons) — 고른 것 중 지금 가진 것만 { bag: "xmas1", … }. 빈 칸은 기본 선 아이콘
    const cardIcons = pickCardIcons(perks.cardIcons, doc?.cardIconPick);
    // 📌 펫(2026-11-07) — 고른 것만, 더 이상 없으면 null(카드 위에서 내려온다). 자란 값은 lib/pets.js
    const pet = petInfoOf(doc, pickPet(perks.pets, doc?.petPick || ""));
    // 📌 2026-11-02 연속 출석 · 보호막 · 최고 레벨 · 오늘 음성 — 카드 「연속 출석」 칸 · 기록 화면(app/level/RecordView.js)
    //    연속은 마지막 출석이 오늘 · 어제일 때만 이어진 것으로 본다(봇 attend.js 와 같은 판정 — 그 전이면 다음 출석이 1일부터라 0).
    //    기록이 0 인 옛 문서는 봇처럼 1일로 본다. 보호막 = 아직 안 쓴 streakShield 구매 건 수(봇이 하나씩 consumedAt 으로 소모)
    const today = kstToday();
    const dayBefore = (d) => new Date(Date.parse(`${d}T00:00:00Z`) - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const yesterday = dayBefore(today);
    const shieldItemIds = new Set(itemsAll.filter((it) => normalizeEffects(it.effects).some((e) => e.on === "streakShield")).map((it) => String(it._id)));
    const shopItemOf = new Map(shopItems.map((s) => [String(s._id), String(s.itemId || "")]));
    const streakShields = shieldItemIds.size
      ? myPurchases.filter((p) => !p.consumedAt && shieldItemIds.has(String(p.itemRef || "") || shopItemOf.get(String(p.itemId)) || "")).length
      : 0;
    // 보호막이 있으면 그제까지 출석한 사람도 이어진 것으로 본다 — 오늘 출석할 때 봇이 보호막 하나를 써서 잇는다(attend.js)
    const alive = doc?.lastAttendDate === today || doc?.lastAttendDate === yesterday || (streakShields > 0 && doc?.lastAttendDate === dayBefore(yesterday));
    const attendStreak = alive ? Math.max(1, toInt(doc?.attendStreak)) : 0;
    // 📌 프로필 배지 — 유저가 인벤토리에서 단 것(badgePick) 중 지금 가진 것만(최대 3). 안 골랐거나 전부 뗐으면 [] (2026-10-04 자동으로 달지 않음)
    // 테스트 사이트(초안 모드)면 배지 겉모습만 초안 값으로(lib/itemPerks withDraftBadgeLook — 실사이트는 그대로)
    const badges = await withDraftBadgeLook(pickBadges(allBadges, doc?.badgePick));
    // 📌 아바타 테두리 — 카드 스킨과 같은 규칙(고른 것만, 더 이상 없으면 "")
    const avatarFrame = pickAvatarFrame(withSeasonFrame(perks.avatarFrames, doc), doc?.avatarFramePick || ""); // 시즌 티어 테두리(seasonFrame)도 가진 것
    // 📌 유물(2026-11-02) — 고른 값(relicPick) 중 지금 가진 유물만. 없거나 더 이상 없으면 null(카드는 다른 꾸미기 그대로)
    const relic = doc?.relicPick?.key && (perks.relics || []).includes(doc.relicPick.key) ? normPick(doc.relicPick) : null;

    return NextResponse.json({
      success: true,
      data: {
        xp,
        level,
        rank: above + 1,
        total: rankTotalOf(docCount, members),
        // 📌 2026-10-24 표시 이름 — 랭킹(app/api/xp/leaderboard)과 같은 서버 별명(봇이 적는 displayName → 없으면 username). 대시보드 카드가 쓴다
        //    (운영자 "다른 거 다 별명인데 얘만 굳이 이거일 필요가 있을까" — 카드만 디스코드 계정 이름이었다). 둘 다 비면 "" — 화면이 로그인 이름으로
        displayName: String(doc?.displayName || doc?.username || "").trim(),
        point: doc?.point || 0,
        attendCount: doc?.attendCount || 0,
        // 통산 음성 참여 시간(초) — 시즌이 바뀌어도 이어진다
        voiceSeconds: doc?.voiceSeconds || 0,
        lastAttendDate: doc?.lastAttendDate || "",
        // 강화 단계(영구) — 레벨 페이지 강화 카드·시뮬레이터 기본값이 이 값을 읽는다 (lib/enhance.js)
        chatEnhance: Math.max(0, Math.floor(Number(doc?.chatEnhance) || 0)),
        voiceEnhance: Math.max(0, Math.floor(Number(doc?.voiceEnhance) || 0)),
        // 지금 내 역할 버프·부스트 — 채팅·음성 1회 지급에 더해지는 가산 (획득 XP 줄)
        buffXp: buffs.reduce((s, b) => s + b.xp, 0),
        buffs,
        // 보유 아이템의 고정 가산(기본 효과 + 조건 없는 추가 효과) — 채팅 1회당 · 음성 1회당 따로
        itemChatXp: itemBuffs.reduce((s, b) => s + b.chat, 0),
        itemVoiceXp: itemBuffs.reduce((s, b) => s + b.voice, 0),
        itemBuffs,
        attendBuffXp,
        attendItemXp,
        boostXp: boosts.reduce((s, b) => s + b.xp, 0),
        boosts,
        // 상시 효과 합(상한 적용) — { enhanceDiscount, shopCashback, questBonus, passBoost, cooldownCut, muteRelief }
        perks: perkSums,
        // 강화 비용 할인 % 와 할인을 반영한 다음 단계 비용 { chat, voice } (최대 단계면 null) — 강화 창 비용 표시가 이 값을 쓴다
        enhanceDiscount: perks.enhanceDiscount,
        // 강화 쿠폰 — 다음 1번에 쓰는 % · 가진 개수(enhanceNextCost 에 이미 들어 있다)
        enhanceCoupon,
        enhanceCoupons: couponRows.length,
        enhanceCouponList,
        enhanceNextCost,
        // 단 프로필 배지(최대 3, 유저가 정한 순서) [{ itemId, name, icon, imageUrl, color, type }] · 카드 스킨 키("" 이면 기본)
        badges,
        cardSkin,
        // 지금 쓰는 카드 배경 키("" 이면 없음 — 카드 테두리 cardSkin 과 함께 입는다)
        cardScene,
        // 지금 보이는 레벨 막대 키("" 이면 기본 막대) · 고른 값("" 안 고름 · "none" 기본 · 키)
        cardBar,
        cardBarPick,
        // 고른 카드 단추 아이콘 { bag, star, bolt, trophy } — 칸마다 팩 키(없으면 기본 선 아이콘 · 유물을 입으면 유물이 그린다)
        cardIcons,
        // 낀 펫 { key, art, stage, stageLabel, growth, next, pct } · 없으면 null
        pet,
        // 연속 출석(지금 이어진 일수 — 끊겼으면 0) · 최고 연속 · 남은 연속 보호막 · 최고 도달 레벨 · 오늘 음성 분(봇 voiceTodayMin, 날이 바뀌었으면 0)
        attendStreak,
        attendBestStreak: Math.max(attendStreak, toInt(doc?.attendBestStreak)),
        streakShields,
        maxLevel: Math.max(level, toInt(doc?.maxLevel)),
        voiceTodayMin: doc?.voiceTodayDate === today ? toInt(doc?.voiceTodayMin) : 0,
        // 지금 쓰는 아바타 테두리 키("" 이면 없음) — public/avatar-borders/<키>.svg
        avatarFrame,
        // 입은 유물 { key, core, frame, border, bg, bar } · 안 입었으면 null — 카드를 통째로 그린다(app/components/RelicLayers)
        relic,
        // 승급 화면을 마지막으로 본 등급 인덱스(null = 아직 안 적음) — app/level/PromoOverlay
        promoSeen: Number.isInteger(doc?.promoSeen) ? doc.promoSeen : null,
        // 아직 안 연 선물 { key, badgeId } · 없으면 null — app/level/GiftScene(2026-12-25)
        gift: giftOf(myPurchases, itemsAll, now.getTime()),
        // 지난 시즌 기록 — 최근 시즌부터 [{ season, name, level, tier, rank, total, at }] (등급 창 「지난 시즌」 탭)
        seasonHistory: seasonHistoryOf(doc),
        rolesSynced: heldRoles !== null,
        // 📌 지금 핫타임(lib/hotTime — 관리 › 레벨 설정 「핫타임」) — 레벨 화면 카드 아래 핫타임 띠(app/level/HotTime.js — 2026-10-25 머리 줄에서 옮김). 꺼짐 · 기간 밖이면 on false
        //    from · until — 띠의 남은 시간 · 기간 진행 줄
        //    📌 2026-11-14 핫타임 일정 — 시간대가 있는 일정이면 오늘 그 시간대(windowFrom · windowUntil)로 센다(운영자 "오늘 24:00까지 이런 건 빼자" — 글 없이 숫자만)
        //    📌 2026-12-05 예고 — 운영자 "기간이 예정되어 있거나 진행 중인 기간에는 그냥 배너 띄우도록": on 은 지금 배수가 붙는 때만(XP 계산 줄이 쓴다),
        //       state 로 띠를 띄운다 — live(지금) · wait(기간 안 · 시간대 밖) · soon(기간 전) · none. wait · soon 은 from · until 이 일정 기간, next 가 다음 시간대 시작, mult 는 그 시간대 배수
        //    📌 2026-12-31 참여 보상(lib/hotReward) — pending 은 받을 칸 수(띠의 노란 점). 끝난 뒤 받을 것이 남았으면 state "claim" 으로 띠를 하루 더 띄운다
        hotTime: await (async () => {
          const h = hotTimeOutlook(setting, now.getTime());
          const ended = h.state === "none" ? hotClaimEntry(setting, now.getTime()) : null;
          if (ended) {
            const pending = hotPending(await hotRewardState(session.user.id, ended, now.getTime()));
            if (pending > 0) return { on: false, state: "claim", mult: 1, name: ended.name, from: ended.from, until: hotClaimUntil(ended), pending };
          }
          if (h.state === "live") return { on: true, state: "live", pending: await hotTodayPending(session.user.id, h.entry, doc?.voiceTodayDate === today ? toInt(doc?.voiceTodayMin) : 0, now.getTime()), mult: h.mult, weekend: h.weekend, name: h.name, from: h.windowFrom ?? h.from, until: h.windowUntil ?? h.until };
          if (h.state === "none") return { on: false, state: "none", mult: 1 };
          return { on: false, state: h.state, mult: h.mult, name: h.name, from: h.from, until: h.until, next: h.next };
        })(),
        // 진행률 표시용: 현재 레벨 구간 내 진행 XP / 구간 총 XP
        levelProgress: {
          current: Math.max(0, xp - currentCum),
          required: Math.max(1, nextCum - currentCum),
          needToNext: Math.max(0, nextCum - xp),
        },
      },
    });
  } catch (e) {
    console.error("XP 조회 오류:", e);
    return NextResponse.json({ success: false, error: "조회 중 오류가 발생했습니다." }, { status: 500 });
  }
}
