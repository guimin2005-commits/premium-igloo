// 📌 2026-12-27 아이템 「장착」 · 강화 — 서버 쪽(규칙은 lib/itemGear.js, 봇 적용은 bot/src/itemEffects.js). 서버 전용
//    켜는 때: 시즌 3 시작(2027-01-01 0시 KST). 테스트 사이트는 지금부터(lib/wip SEASON3_LOOK) — 그 전 본 사이트는 예전처럼 갖고만 있으면 적용
import { seasonByNumber, seasonStartMs } from "@/lib/season";
import { SEASON3_LOOK } from "@/lib/wip";
import { OWN_PURCHASE_QUERY } from "@/lib/itemPerks";
import { catalogFind } from "@/lib/catalogDraft";
import { CANDY_TIERS } from "@/lib/itemEffects";
import { atOfId, isGearItem, isGearEffect, splitOwned, gearStateOf, gearEffects, gearLvOf, gearFailOf, gearMaxOf } from "@/lib/itemGear";
import Purchase from "@/models/Purchase";
import ShopItem from "@/models/ShopItem";
import Item from "@/models/Item";

export const GEAR_FROM = seasonStartMs(seasonByNumber(3));
export const gearOpen = (now = Date.now()) => SEASON3_LOOK || now >= GEAR_FROM;

const ms = (d) => (d ? new Date(d).getTime() : 0);

// 구매 건 → 아이템 id — lib/ownedItems.js (A) 와 같은 차례(itemRef > 상품의 itemId > 상품도 없는 옛 건은 같은 역할의 첫 아이템)
export function itemIdResolver(items, shopItems) {
  const ids = new Set(items.map((i) => String(i._id)));
  const byRole = new Map();
  for (const i of items) if (i.roleId && !byRole.has(i.roleId)) byRole.set(i.roleId, String(i._id));
  const shop = new Map(shopItems.map((s) => [String(s._id), String(s.itemId || "")]));
  return (p) => {
    const ref = String(p.itemRef || ""), via = shop.get(String(p.itemId)) || "";
    if (ref && ids.has(ref)) return ref;
    if (via && ids.has(via)) return via;
    return !shop.has(String(p.itemId)) && p.roleId ? byRole.get(p.roleId) || "" : "";
  };
}

// 지금 장착 상태 — purchases: 살아 있는 구매 건(pending · completed · 소모 안 됨). 반환 { perm, timed, itemOf, state }
export function gearFrom({ purchases, items, shopItems, gear, now = Date.now() }) {
  const idOf = itemIdResolver(items, shopItems);
  const itemOf = new Map(items.map((i) => [String(i._id), i]));
  const { perm, timed } = splitOwned(purchases.map((p) => ({ id: idOf(p), exp: ms(p.expiresAt), at: atOfId(p._id) })), now);
  const own = new Map([...perm].filter(([id]) => isGearItem(itemOf.get(id))));
  return { own, timed, itemOf, state: gearStateOf({ own, gear, from: GEAR_FROM }) };
}

// 아이템 문서에 장착 · 강화를 적용한 사본 — 장착하는 아이템이 아니면 그대로
export function gearedItem(it, put) {
  if (!put?.gear || !it) return it;
  const basic = (on, v) => gearEffects([{ on, mode: "add", amount: Number(v) || 0 }], put)[0]?.amount || 0;
  return {
    ...it,
    chatBuffXp: basic("chat", it.chatBuffXp),
    voiceBuffXp: basic("voice", it.voiceBuffXp),
    effects: gearEffects(Array.isArray(it.effects) ? it.effects : [], put, CANDY_TIERS),
  };
}
// 보유 아이템 목록(lib/ownedItems)에 장착 · 강화 적용 — /api/xp/me 의 1회 획득 계산. 기간제로도 가진 것은 장착 안 해도 기본 능력이 붙는다
export function gearedOwned(owned, { own, timed, state }, gear) {
  const on = new Set(state.on);
  return owned.map((it) => {
    const id = String(it._id);
    return own.has(id) ? gearedItem(it, { gear: true, on: on.has(id), base: timed.has(id), lv: gearLvOf(gear, id) }) : it;
  });
}

// 화면에 줄 능력 원본(강화 전 — 화면이 단계마다 셈한다) · 기본 효과 두 칸도 같은 모양으로
export const gearFxOf = (it) => [
  ...[["chat", it.chatBuffXp], ["voice", it.voiceBuffXp]].filter(([, v]) => Number(v) > 0).map(([on, v]) => ({ on, mode: "add", amount: Number(v) })),
  ...(Array.isArray(it.effects) ? it.effects : []).filter(isGearEffect),
];
// 인벤토리 칸에 다는 장착 정보
export const gearCellOf = (it, id, gear) => ({ id, lv: gearLvOf(gear, id), fails: gearFailOf(gear, id), max: gearMaxOf(it.rarity), fx: gearFxOf(it) });
export const gearViewOf = (state) => ({ on: state.on, slots: state.slots, free: state.free, nextCost: state.nextCost });

const GEAR_ITEM_FIELDS = { name: 1, type: 1, roleId: 1, rarity: 1, effects: 1, chatBuffXp: 1, voiceBuffXp: 1, sortOrder: 1, createdAt: 1 };
// API 용 — 영구로 가진 것만 묶어 읽는다(추첨권처럼 몇천 건인 유저도 한 줄씩). gear 는 부르는 쪽이 읽은 UserXp.gear
export async function loadGear(userId, gear) {
  const [rows, items, shopItems] = await Promise.all([
    Purchase.aggregate([
      { $match: { ...OWN_PURCHASE_QUERY(userId), expiresAt: null } },
      { $group: { _id: { itemRef: "$itemRef", itemId: "$itemId", roleId: "$roleId" }, first: { $min: "$_id" } } },
    ]),
    catalogFind(Item, {}, { select: GEAR_ITEM_FIELDS, sort: { sortOrder: 1, createdAt: 1 } }),
    ShopItem.find({}, { itemId: 1 }).lean(),
  ]);
  return gearFrom({ purchases: rows.map((r) => ({ ...r._id, _id: r.first })), items, shopItems, gear });
}
