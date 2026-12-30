import WalletLog from "@/models/WalletLog";
import EventCoinLog from "@/models/EventCoinLog";
import UserXp from "@/models/UserXp";

// 📌 관리 구매 내역의 「상품 밖 사용」 — 상점 상품(Purchase)이 아닌데 XP · 빙옥 · 이벤트 코인을 낸 기록(2026-12-23 운영자 "xp를 소모한 부분이 나오지 않는다").
//    ARCTIC 에서 산 이벤트 코인은 Purchase 를 만들지 않아 구매 내역에 아예 없었다 — 원장(WalletLog)의 나간 줄 · 코인 내역(EventCoinLog)의 교환을 같은 모양의 줄로 바꿔 준다.
//    읽기만 한다. 처리(환불 · 발송)는 없다 — 화면은 spend 가 있으면 단추를 내지 않는다
export const SPEND_KINDS = {
  "event-coin": "이벤트 코인",
  enhance: "강화",
  "gear-slot": "장비 칸",
  "pass-unlock": "시즌 패스",
  "quest-reroll": "퀘스트 바꾸기",
  "explore-tank": "연료 탱크",
};
export const COIN_SHOP = "coin-shop";
export const COIN_SHOP_LABEL = "이벤트 상점";

// 원장 이름에서 분류와 겹치는 앞머리를 뗀다("강화 · 음성 3단계" → "음성 3단계") — 분류는 옆 칸에 따로 있다
const nameOf = (kind, label) => {
  const s = String(label || "").trim();
  if (kind === "enhance") return s.replace(/^강화\s*·\s*/, "") || SPEND_KINDS[kind];
  if (kind === COIN_SHOP) return s.replace(/^(아이템|역할|꾸미기)\s*·\s*/, "").replace(/\s*·\s*/g, " ") || COIN_SHOP_LABEL; // "아이템 · 산타의 우유 · 7일" → "산타의 우유 7일"
  return s || SPEND_KINDS[kind];
};

// after(포함) ~ before(미포함) 사이의 사용 줄. userId 를 주면 그 사람 것만. 최신순
export async function spendRows({ userId = "", after = null, before = null, limit = 5000 } = {}) {
  const range = { ...(after ? { $gte: after } : {}), ...(before ? { $lt: before } : {}) };
  const at = Object.keys(range).length ? range : null;
  const who = userId ? { userId } : {};
  const [logs, swaps] = await Promise.all([
    WalletLog.find({ ...who, kind: { $in: Object.keys(SPEND_KINDS) }, amount: { $lt: 0 }, ...(at ? { createdAt: at } : {}) }, { userId: 1, currency: 1, amount: 1, kind: 1, label: 1, refId: 1, createdAt: 1 })
      .sort({ createdAt: -1 }).limit(limit).lean(),
    EventCoinLog.find({ ...who, kind: "shop", delta: { $lt: 0 }, ...(at ? { at } : {}) }, { userId: 1, delta: 1, label: 1, at: 1 })
      .sort({ at: -1 }).limit(limit).lean(),
  ]);
  // 코인을 XP + 빙옥으로 나눠 내면 원장이 두 줄이다 — 같은 주문(refId)은 한 줄로
  const byRef = new Map();
  const rows = [];
  for (const w of logs) {
    const key = w.kind === "event-coin" && w.refId ? `${w.userId}|${w.refId}` : "";
    let r = key ? byRef.get(key) : null;
    if (!r) {
      r = base(`w:${w._id}`, w.kind, SPEND_KINDS[w.kind], nameOf(w.kind, w.label), w.userId, w.createdAt);
      rows.push(r);
      if (key) byRef.set(key, r);
    }
    if (w.currency === "point") r.paidPoint -= w.amount;
    else r.paidXp -= w.amount;
  }
  for (const c of swaps) rows.push({ ...base(`c:${c._id}`, COIN_SHOP, COIN_SHOP_LABEL, nameOf(COIN_SHOP, c.label), c.userId, c.at), paidCoin: -c.delta });
  return rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, limit);
}
const base = (id, kind, category, name, userId, createdAt) => ({
  _id: id, spend: kind, status: "completed", itemId: "", orderId: "", itemType: `spend:${kind}`, itemName: name, shortName: name, categoryLabel: category,
  userId, userName: "", paidXp: 0, paidPoint: 0, paidCoin: 0, price: 0, billed: true, createdAt,
});

// 줄마다 서버 별명(nick)과 빈 userName 을 채운다 — 이름은 별명이 먼저, 아이디는 뒤에
export async function withNames(rows) {
  const ids = [...new Set(rows.map((r) => r.userId).filter(Boolean))];
  if (!ids.length) return rows;
  const users = await UserXp.find({ userId: { $in: ids } }, { userId: 1, username: 1, displayName: 1 }).lean();
  const by = new Map(users.map((u) => [u.userId, u]));
  return rows.map((r) => {
    const u = by.get(r.userId);
    return { ...r, userName: r.userName || u?.username || r.userId, nick: u?.displayName || "" };
  });
}
