import GoedamDraw from "@/models/GoedamDraw";
import EventCoinLog from "@/models/EventCoinLog";
import Purchase from "@/models/Purchase";
import Payout from "@/models/Payout";
import WalletLog from "@/models/WalletLog";
import { withNames } from "@/lib/adminOrders";

// 📌 관리 › 내역 › 뽑기(2026-12-23 운영자 "뽑기는 뽑기대로 따로 구분") — 괴담회 추첨 · 산타 주머니를 한 목록으로. 읽기만 한다.
//    한 줄 = 한 사람이 한 번 누른 것(주머니) · 같은 분에 이어 뽑은 것(괴담회). 화면은 이 줄들을 하루 · 한 사람으로 다시 묶는다(app/admin/ledger/DrawTab.tsx)
//    줄: { id, src, userId, userName, nick, at, n(뽑은 수), spent · unit(쓴 것), bad(미지급 수), prizes }
//        prizes: 나온 것 [{ name, kind, n, amt(xp · point · coin 의 합), codes(받은 코드), fails(미지급 [{ id, error }] — 다시 지급에 쓴다) }] — 나온 차례
//    괴담회 : GoedamDraw 가 뽑기마다 한 줄이라 DB 에서 사람 · 분으로 묶어 받는다(3천 줄을 그대로 옮기면 몇 초 걸린다 — DB 전송이 느리다)
//    주머니 : 누를 때 코인 내역(kind "pouch" · delta −)이 한 줄, 나온 것은 종류마다 다른 곳에 남는다 — 코인은 코인 내역(+), 아이템은 Purchase, XP 는 Payout, 빙옥은 WalletLog
//             한 사람의 뽑기는 자물쇠로 한 번씩만 돌아(lib/eventCoin.js withLock) 그 사람의 「바로 앞 누름」에 붙이면 맞는다
const MINUTE = 60e3;
const POUCH_RE = /산타 주머니$/;
const PAGE = 100; // 처음 한 쪽
const PAGE_MORE = 500; // 더 보기 · 찾기는 크게 이어 받는다
const LIVE_KEY = { $not: /-revoked$/ };

async function goedamRows(before, limit, since, fail) {
  const end = before ? new Date(Math.floor(before / MINUTE) * MINUTE + MINUTE) : null; // 그 분 끝까지 읽어 묶음이 반으로 갈리지 않게
  const span = { ...(end ? { $lt: end } : {}), ...(since ? { $gte: new Date(since) } : {}) };
  const rows = await GoedamDraw.aggregate([
    { $match: { eventKey: LIVE_KEY, ...(fail ? { granted: false } : {}), ...(Object.keys(span).length ? { createdAt: span } : {}) } },
    { $sort: { createdAt: 1 } },
    {
      $group: {
        _id: { u: "$userId", m: { $dateTrunc: { date: "$createdAt", unit: "minute" } }, p: "$prizeName", k: "$kind" },
        n: { $sum: 1 }, amt: { $sum: { $ifNull: ["$amount", 0] } }, bad: { $sum: { $cond: ["$granted", 0, 1] } },
        codes: { $push: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ["$code", ""] } }, 0] }, "$code", "$$REMOVE"] } },
        fails: { $push: { $cond: ["$granted", "$$REMOVE", { id: { $toString: "$_id" }, error: { $ifNull: ["$error", ""] } }] } },
        at: { $max: "$createdAt" }, first: { $min: "$createdAt" }, name: { $last: "$userName" },
      },
    },
    { $sort: { first: 1 } },
    { $group: { _id: { u: "$_id.u", m: "$_id.m" }, n: { $sum: "$n" }, bad: { $sum: "$bad" }, at: { $max: "$at" }, name: { $last: "$name" }, prizes: { $push: { name: "$_id.p", kind: "$_id.k", n: "$n", amt: "$amt", codes: "$codes", fails: "$fails" } } } },
    ...(before ? [{ $match: { at: { $lt: new Date(before) } } }] : []),
    { $sort: { at: -1 } },
    { $limit: limit },
  ]);
  return rows.map((r) => ({
    id: `g:${r._id.u}:${new Date(r._id.m).getTime()}`, src: "goedam", userId: r._id.u, userName: r.name || "", at: r.at,
    n: r.n, spent: r.n, unit: "장", bad: r.bad,
    prizes: r.prizes.map((p) => ({
      name: p.kind === "none" ? "꽝" : p.name || "이름 없는 상품", kind: p.kind || "none", n: p.n, amt: p.kind === "xp" || p.kind === "point" ? p.amt : 0,
      ...(p.codes?.length ? { codes: p.codes } : {}), ...(p.fails?.length ? { fails: p.fails } : {}),
    })),
  }));
}

async function pouchRows(before, limit, since) {
  const range = { ...(before ? { $lt: new Date(before) } : {}), ...(since ? { $gte: new Date(since) } : {}) };
  const presses = await EventCoinLog.find({ kind: "pouch", delta: { $lt: 0 }, ...(Object.keys(range).length ? { at: range } : {}) }).sort({ at: -1 }).limit(limit).lean();
  if (!presses.length) return [];
  const from = presses[presses.length - 1].at;
  const to = new Date(new Date(presses[0].at).getTime() + 2 * MINUTE);
  const span = { $gte: from, $lt: to };
  // guards — 이 쪽보다 새 누름(다음 2분). 그 누름의 결과가 이 쪽 맨 위 줄에 붙지 않게 짝만 지어 주고 버린다
  const [coins, items, xps, points, backs, guards] = await Promise.all([
    EventCoinLog.find({ kind: "pouch", delta: { $gt: 0 }, at: span }, { userId: 1, label: 1, delta: 1, at: 1 }).lean(),
    Purchase.find({ itemId: "event-pass", createdAt: span, passCell: POUCH_RE }, { userId: 1, itemName: 1, days: 1, createdAt: 1 }).lean(),
    Payout.find({ source: "event-pass", createdAt: span, reason: POUCH_RE }, { userId: 1, amount: 1, createdAt: 1 }).lean(),
    WalletLog.find({ kind: "event-pass-point", createdAt: span, label: POUCH_RE }, { userId: 1, amount: 1, createdAt: 1 }).lean(),
    EventCoinLog.find({ kind: "refund", delta: { $gt: 0 }, at: span, label: "산타 주머니 되돌림" }, { userId: 1, delta: 1, at: 1 }).lean(),
    before ? EventCoinLog.find({ kind: "pouch", delta: { $lt: 0 }, at: { $gte: new Date(before), $lt: to } }, { userId: 1, at: 1 }).sort({ at: 1 }).lean() : [],
  ]);
  const num = (v) => Number(v || 0).toLocaleString("ko-KR");
  const got = [
    ...coins.map((c) => ({ u: c.userId, at: c.at, kind: "coin", name: c.label, amt: c.delta })),
    ...items.map((p) => ({ u: p.userId, at: p.createdAt, kind: "item", name: `${p.itemName}${p.days > 0 ? ` ${p.days}일` : ""}` })),
    ...xps.map((p) => ({ u: p.userId, at: p.createdAt, kind: "xp", name: `${num(p.amount)} XP`, amt: p.amount })),
    ...points.map((p) => ({ u: p.userId, at: p.createdAt, kind: "point", name: `${num(p.amount)} 빙옥`, amt: p.amount })),
    ...backs.map((p) => ({ u: p.userId, at: p.at, kind: "back", name: "", back: p.delta })),
  ].sort((a, b) => new Date(a.at) - new Date(b.at));
  const byUser = new Map(); // 사람마다 누른 차례(오래된 것부터)
  const rows = presses.map((p) => ({
    id: `p:${p._id}`, src: "pouch", userId: p.userId, userName: "", at: p.at, n: Math.max(1, Number(p.ref) || 1), coin: -p.delta, bad: 0, prizes: [],
  }));
  for (const r of [...[...rows].reverse(), ...guards.map((x) => ({ userId: x.userId, at: x.at, coin: 0, prizes: [] }))]) byUser.set(r.userId, [...(byUser.get(r.userId) || []), r]);
  for (const g of got) {
    const list = byUser.get(g.u) || [];
    let hit = null;
    for (const r of list) { if (new Date(r.at) <= new Date(g.at)) hit = r; else break; }
    if (!hit) continue;
    if (g.kind === "back") { hit.coin -= g.back; continue; }
    const same = hit.prizes.find((x) => x.name === g.name && x.kind === g.kind);
    if (same) { same.n += 1; same.amt += Number(g.amt) || 0; }
    else hit.prizes.push({ name: g.name, kind: g.kind, n: 1, amt: Number(g.amt) || 0 });
  }
  return rows.map(({ coin, ...r }) => ({ ...r, spent: coin, unit: "코인" }));
}

// { src: "" | "pouch" | "goedam" | "fail"(미지급만), before · since · until: ms } → { rows, next, fails }
//   next 는 다음 쪽 before(없으면 "") · fails 는 미지급 수(첫 쪽에만)
export async function drawPage({ src = "", before = 0, since = 0, until = 0 } = {}) {
  const size = before ? PAGE_MORE : PAGE;
  const to = before && until ? Math.min(before, until) : before || until;
  const fail = src === "fail";
  const [a, b, fails] = await Promise.all([
    src === "goedam" || fail ? [] : pouchRows(to, size + 1, since),
    src === "pouch" ? [] : goedamRows(to, size + 1, since, fail),
    before ? null : GoedamDraw.countDocuments({ eventKey: LIVE_KEY, granted: false }),
  ]);
  const all = [...a, ...b].sort((x, y) => new Date(y.at) - new Date(x.at));
  const rows = all.slice(0, size);
  return { rows: await withNames(rows), next: all.length > size ? String(new Date(rows[rows.length - 1].at).getTime()) : "", ...(fails === null ? {} : { fails }) };
}
