// 📌 상시형 아이템 효과(perk) 읽기 — 사이트에서 "지금 이 유저가 가진 상시 효과"를 묻는 한 곳 (서버 전용).
//    · 보유 판정: lib/ownedItems.js (인벤토리 · 봇과 같은 (A)(B) 규칙, 소모된 건 제외)
//    · 합산 · 상한 · 배지 · 카드 스킨: lib/itemEffects.js perksOfItems (화면도 부를 수 있는 순수 함수)
//    · 디스코드 역할: lib/discordMember.js 캐시(60초) — 조회에 실패하면(null) 구매 건(A)만 본다
//    쓰는 곳: 강화 비용 할인(app/api/xp/enhance · xp/me) · 캐시백(shop/checkout · purchase) · 퀘스트 보상(xp/quests)
//    ⚠️ 봇 사본은 bot/src/itemEffects.js perksOf(member) — 같은 규칙 · 같은 상한이어야 한다
import { connectToDatabase } from "@/lib/mongodb";
import { fetchMemberRoleInfo } from "@/lib/discordMember";
import { serverBoosterIds } from "@/lib/serverMembers";
import { ownedItems } from "@/lib/ownedItems";
import { perksOfItems, pickBadges, pickAvatarFrame, withSeasonFrame, SKIN_NONE } from "@/lib/itemEffects";
import { isDraftMode, catalogFind } from "@/lib/catalogDraft";
import Purchase from "@/models/Purchase";
import UserXp from "@/models/UserXp";
import Item from "@/models/Item";
import ShopItem from "@/models/ShopItem";

// 보유 판정 재료 — 봇(bot/src/itemEffects.js)이 읽는 조건과 같게: 결제된 건(pending · completed) · 기프트카드 제외 · 소모 안 된 것
export const OWN_PURCHASE_QUERY = (userId) => ({
  userId,
  status: { $in: ["pending", "completed"] },
  itemType: { $ne: "physical" },
  consumedAt: null,
});
export const OWN_PURCHASE_FIELDS = { status: 1, itemRef: 1, itemId: 1, roleId: 1, itemType: 1, expiresAt: 1, consumedAt: 1, gift: 1 };
// 효과 · 배지 표기에 필요한 아이템 칸 (sortOrder · createdAt 순 — "첫 아이템" · 관리자 순서)
export const PERK_ITEM_FIELDS = {
  name: 1, type: 1, roleId: 1, visible: 1, icon: 1, imageUrl: 1, color: 1,
  chatBuffXp: 1, voiceBuffXp: 1, attendBuffXp: 1, effects: 1, sortOrder: 1, createdAt: 1,
  // 서버 부스터 혜택 아이템인가(lib/booster.js isBoosterPerkItem — 부스팅 중인 동안 가진 것으로 친다)
  boosterPerk: 1,
};

// 이 유저가 지금 가진 아이템 — heldRoles 를 주면(배열 · Set · null) 그대로 쓰고, 안 주면(undefined) 디스코드 캐시에서 읽는다.
//    booster(서버 부스터인가 — 부스터 혜택 아이템 (C))도 같다: 주면 그대로, 안 주면 heldRoles 를 안 준 때만 같은 멤버 조회에서 읽는다(heldRoles 만 주면 아님)
export async function loadOwnedItems(userId, { heldRoles, booster } = {}) {
  if (!userId) return [];
  await connectToDatabase();
  const info = heldRoles === undefined ? fetchMemberRoleInfo(userId).catch(() => ({ roles: null, booster: null })) : null;
  const [roleInfo, doc, purchases, items, shopItems] = await Promise.all([
    info,
    UserXp.findOne({ userId }, { "roleWear.off": 1 }).lean(), // 벗어 둔 역할(lib/roleWear.js)
    Purchase.find(OWN_PURCHASE_QUERY(userId), OWN_PURCHASE_FIELDS).lean(),
    Item.find({}, PERK_ITEM_FIELDS).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    ShopItem.find({}, { itemId: 1 }).lean(),
  ]);
  const roles = heldRoles !== undefined ? heldRoles : roleInfo?.roles ?? null;
  const isBooster = booster !== undefined ? booster === true : roleInfo?.booster === true;
  return ownedItems({ purchases, items, shopItems, heldRoles: roles, booster: isBooster, roleOff: doc?.roleWear?.off });
}

// 📌 여러 유저의 보유 구매 기록 — 같은 유저 · 같은 아이템은 한 줄로 묶어 받는다(랭킹 배지 · 테두리 · 보호막용).
//    2026-12-25 서버 랭킹이 늘 5초 — 보유 5,308건 중 4,681건이 같은 「[할로윈] 추첨권」이라 상위 50명 몫만 395KB, DB 전송(초당 ~100KB)에 4초가 걸렸다.
//    ownedItems 는 같은 아이템을 몇 건 가져도 한 번만 세므로 묶어도 판정이 같다. 기간이 지난 건은 ownedItems 와 같은 기준으로 여기서 뺀다
async function ownRowsOf(userIds) {
  const rows = await Purchase.aggregate([
    { $match: { ...OWN_PURCHASE_QUERY({ $in: userIds }), $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] } },
    { $group: { _id: { userId: "$userId", status: "$status", itemRef: "$itemRef", itemId: "$itemId", roleId: "$roleId", itemType: "$itemType" } } },
  ]);
  return rows.map((r) => r._id);
}

// 📌 여러 유저의 프로필 배지를 한 번에 — 랭킹(app/api/xp/leaderboard)용. 반환: Map(userId → badges[] — 유저가 정한 순서, 배지 없는 유저는 빠진다)
//    유저가 단 배지(badgePick)를 적용한다(lib/itemEffects pickBadges — 내 정보 · 인벤토리와 같은 규칙).
//    읽기는 아이템 · 상품 · 구매 기록 · 고른 배지 각 한 번(유저 수와 무관) — 넷을 함께 읽는다.
//    📌 구매 기록 기준 보유(A)만 본다(heldRoles null) — 한 쪽이 최대 100명이라 유저마다 디스코드 멤버(역할)를 물으면
//       요청이 몰려 429 · 지연이 난다. 구매 기록 없이 역할만 든 경우(B)는 랭킹에서 배지가 빠질 수 있다(내 정보는 역할까지 본다).
//    📌 2026-10-25 서버 부스터(보유 (C) — 부스터 혜택 아이템)는 센다 — 부스터 명단은 서버 멤버 목록(lib/serverMembers.js serverBoosterIds, 10분 기억 ·
//       서버 인원 세기와 같은 읽기)에서. 봇 /랭크(perksOf)와 같게. 명단을 모르면(읽기 실패) 부스터 혜택 아이템은 빠진다
export async function badgesOfUsers(userIds) {
  const ids = [...new Set((Array.isArray(userIds) ? userIds : []).filter(Boolean).map(String))];
  const out = new Map();
  if (!ids.length) return out;
  await connectToDatabase();
  const [items, purchases, shopItems, pickDocs, boosters] = await Promise.all([
    Item.find({}, PERK_ITEM_FIELDS).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    ownRowsOf(ids),
    ShopItem.find({}, { itemId: 1 }).lean(),
    // 📌 단 배지(UserXp.badgePick) — 고른 유저만 한 번에. 칸이 없는 유저는 배지 없음(2026-10-04 자동으로 달지 않음 — pickBadges)
    UserXp.find({ userId: { $in: ids }, badgePick: { $exists: true } }, { userId: 1, badgePick: 1, "roleWear.off": 1 }).lean(),
    serverBoosterIds().catch(() => new Set()),
  ]);
  const pickOf = new Map(pickDocs.map((d) => [d.userId, d.badgePick]));
  const offOf = new Map(pickDocs.map((d) => [d.userId, d.roleWear?.off]));
  const byUser = new Map();
  for (const p of purchases) {
    const list = byUser.get(p.userId);
    if (list) list.push(p);
    else byUser.set(p.userId, [p]);
  }
  // 구매 기록이 없어도 부스터면 본다(부스터 혜택 배지)
  for (const id of ids) if (boosters.has(id) && !byUser.has(id)) byUser.set(id, []);
  for (const [userId, mine] of byUser) {
    const { allBadges } = perksOfItems(ownedItems({ purchases: mine, items, shopItems, heldRoles: null, booster: boosters.has(userId), roleOff: offOf.get(userId) }));
    const badges = pickBadges(allBadges, pickOf.get(userId));
    if (badges.length) out.set(userId, badges);
  }
  return withDraftBadgeLook(out);
}

// 📌 테스트 사이트(초안 모드)에서만 — 배지 겉모습(이름 · 아이콘 · 그림 · 색)은 초안을 덧씌워 보여 준다(2026-11-10 서포터즈 배지 아이콘을 초안에서 바꿨는데
//    랭킹엔 옛 아이콘이 떠 "적용 안 됐잖아"). 누가 어떤 배지를 가졌는지 · 효과는 봇과 같게 실사이트 그대로. 실사이트 모드는 그대로 돌려준다(추가 조회 0).
//    badges: 배지 배열 하나 또는 Map(userId → 배지 배열)
export async function withDraftBadgeLook(badges) {
  if (!isDraftMode()) return badges;
  const lists = badges instanceof Map ? [...badges.values()] : [badges];
  const ids = [...new Set(lists.flat().map((b) => String(b?.itemId || "")).filter((id) => /^[0-9a-f]{24}$/.test(id)))];
  if (!ids.length) return badges;
  const rows = await catalogFind(Item, { _id: { $in: ids } }, { select: { name: 1, icon: 1, imageUrl: 1, color: 1 } }).catch(() => []);
  const by = new Map(rows.map((r) => [String(r._id), r]));
  const look = (list) => list.map((b) => { const d = by.get(String(b?.itemId || "")); return d ? { ...b, name: d.name ?? b.name, icon: d.icon ?? b.icon, imageUrl: d.imageUrl ?? b.imageUrl, color: d.color ?? b.color } : b; });
  if (!(badges instanceof Map)) return look(badges);
  for (const [k, list] of badges) badges.set(k, look(list));
  return badges;
}

// 📌 연속 출석 보호막(streakShield)을 가진 사람 — 랭킹 연속 출석(lib/rankBoards attendBoard shieldHolders)용. 반환: Set(userId)
//    내 정보(app/api/xp/me streakShields)와 같은 판정 — 결제된 건 중 안 쓴 것. 기간이 지난 건은 봇(consumeOne)이 쓰지 못하므로 뺀다
export async function streakShieldHolders(userIds) {
  if (!userIds?.length) return new Set();
  await connectToDatabase();
  const [items, shopItems, purchases] = await Promise.all([
    Item.find({ "effects.on": "streakShield" }, { _id: 1 }).lean(),
    ShopItem.find({}, { itemId: 1 }).lean(),
    ownRowsOf(userIds),
  ]);
  const ids = new Set(items.map((i) => String(i._id)));
  const viaShop = new Map(shopItems.map((s) => [String(s._id), String(s.itemId || "")]));
  return new Set(
    purchases
      .filter((p) => ids.has(String(p.itemRef || "") || viaShop.get(String(p.itemId)) || ""))
      .map((p) => p.userId)
  );
}

// 📌 여러 유저가 지금 낀 아바타 테두리를 한 번에 — 랭킹 시상대(app/api/xp/leaderboard)용. 반환: Map(userId → 테두리 키, 안 낀 사람은 빠진다)
//    고른 테두리(avatarFramePick)가 있는 사람만 본다. 가진 테두리 = 구매 기록 기준 보유(A — badgesOfUsers 와 같은 이유로 역할은 묻지 않는다) + 시즌 티어 테두리(seasonFrame)
//    + 서버 부스터 혜택 아이템(보유 (C) — badgesOfUsers 와 같은 부스터 명단, 2026-10-25)
export async function framesOfUsers(userIds) {
  const ids = [...new Set((Array.isArray(userIds) ? userIds : []).filter(Boolean).map(String))];
  const out = new Map();
  if (!ids.length) return out;
  await connectToDatabase();
  const picks = await UserXp.find({ userId: { $in: ids }, avatarFramePick: { $nin: ["", SKIN_NONE, null] } }, { userId: 1, avatarFramePick: 1, seasonFrame: 1, "roleWear.off": 1 }).lean();
  if (!picks.length) return out;
  const who = picks.map((p) => p.userId);
  const [items, purchases, shopItems, boosters] = await Promise.all([
    Item.find({}, PERK_ITEM_FIELDS).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    ownRowsOf(who),
    ShopItem.find({}, { itemId: 1 }).lean(),
    serverBoosterIds().catch(() => new Set()),
  ]);
  for (const doc of picks) {
    const mine = purchases.filter((p) => p.userId === doc.userId);
    const { avatarFrames } = perksOfItems(ownedItems({ purchases: mine, items, shopItems, heldRoles: null, booster: boosters.has(doc.userId), roleOff: doc.roleWear?.off }));
    const frame = pickAvatarFrame(withSeasonFrame(avatarFrames, doc), doc.avatarFramePick);
    if (frame) out.set(doc.userId, frame);
  }
  return out;
}

// → { enhanceDiscount, shopCashback, shopDiscount, questBonus, passBoost, cooldownCut, muteRelief, badges: [...], allBadges: [...], cardSkin, cardSkins, avatarFrames }
//    합은 상한을 적용한 값(%, cooldownCut 만 초). 가진 게 없으면 전부 0 · [] · ""
export async function getPerks(userId, { heldRoles, booster } = {}) {
  if (!userId) return perksOfItems([]);
  return perksOfItems(await loadOwnedItems(userId, { heldRoles, booster }));
}
