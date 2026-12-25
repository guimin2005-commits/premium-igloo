"use client";

// 📌 2026-12-23 지급 내역 읽기(관리 › 지급) — 운영진 지급 네 목록(XP · 빙옥 / 아이템 / 쿠폰 / 코인)을 따로 읽어 시간순으로 합친다(봇이 준 것은 내역 › 봇 자동 — app/admin/ledger/useBotLog.ts).
//    유저 · 기간은 서버에서 거른다. 이름 검색은 읽은 것 안에서.
//    「전체」는 더 남은 목록들의 읽은 끝 중 가장 새 것까지만 보인다 — 한 목록만 깊이 읽어 중간이 빈 것처럼 보이지 않게
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { groupOrders } from "@/lib/orderGroups";
import { batchRows, periodSpan, type CoinLite, type CouponLite, type GrantLite, type LBatch, type LRow, type PayoutLite, type PeriodV } from "./ledgerParts";

export type LedgerUser = { userId: string; name: string };
type Doc = { _id: string; createdAt: string };

const ts = (v: string | Date) => new Date(v).getTime();
const uniqById = <T extends Doc>(rows: T[]) => {
  const seen = new Set<string>();
  return rows.filter((r) => (seen.has(String(r._id)) ? false : (seen.add(String(r._id)), true)));
};
const PAYOUT_SOURCE: Record<string, string> = { manual: "수동", admin: "수동", quest: "퀘스트", code: "코드", referral: "초대", etc: "기타" };

// 목록 하나 — 처음 읽기 · 다시 읽기(펼친 만큼) · 이어 읽기. 조건(qs)이 바뀐 뒤 늦게 온 응답은 버린다
function useSource<T extends Doc>(on: boolean, url: string, qs: string, page: number, max: number, onFail: () => void) {
  const [st, setSt] = useState<{ qs: string; rows: T[]; next: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const now = useRef({ qs, onFail, rows: [] as T[] });
  useEffect(() => { now.current = { qs, onFail, rows: st?.qs === qs ? st.rows : [] }; });
  const read = useCallback((limit: number, before: string) =>
    fetch(`${url}?limit=${limit}${before ? `&before=${encodeURIComponent(before)}` : ""}${qs ? `&${qs}` : ""}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!d?.success || !Array.isArray(d.data)) return null;
        const rows = d.data as T[];
        return { rows, next: d.hasMore && rows.length ? String(d.next || rows[rows.length - 1].createdAt) : "" };
      })
      .catch(() => null), [url, qs]);
  const reload = useCallback(async () => {
    const got = await read(Math.min(max, Math.max(page, now.current.rows.length)), "");
    if (now.current.qs !== qs) return;
    if (got) setSt({ qs, rows: uniqById(got.rows), next: got.next });
    else { setSt((s) => (s?.qs === qs ? s : { qs, rows: [], next: "" })); now.current.onFail(); }
  }, [read, qs, page, max]);
  useEffect(() => {
    if (!on) return;
    void reload();
  }, [on, reload]);
  const fresh = st?.qs === qs ? st : null;
  const rows = useMemo(() => fresh?.rows || [], [fresh]);
  const next = fresh?.next || "";
  const more = async () => {
    if (busy || !next) return;
    setBusy(true);
    const got = await read(page, next);
    setBusy(false);
    if (now.current.qs !== qs) return;
    if (!got) return now.current.onFail();
    setSt((s) => (s?.qs === qs ? { qs, rows: uniqById([...s.rows, ...got.rows]), next: got.next } : s));
  };
  return { rows, next, loaded: !!fresh, busy, reload, more, end: next && rows.length ? ts(rows[rows.length - 1].createdAt) : -Infinity };
}

export function useLedger({ on, filter, user, period, query, notify }: {
  on: boolean; filter: string; user: LedgerUser | null; period: PeriodV; query: string; notify: (m: string, err?: boolean) => void;
}) {
  const span = periodSpan(period);
  const qs = [user ? `userId=${encodeURIComponent(user.userId)}` : "", span.since ? `since=${encodeURIComponent(span.since)}` : "", span.until ? `until=${encodeURIComponent(span.until)}` : ""].filter(Boolean).join("&");
  const fail = () => notify("지급 내역을 불러오지 못했습니다.", true);
  const money = useSource<PayoutLite>(on, "/api/xp/grant", qs, 100, 300, fail);
  const items = useSource<GrantLite>(on, "/api/admin/items/grant", qs, 300, 3000, fail);
  const coupons = useSource<CouponLite>(on, "/api/shop/coupons/issue", qs, 100, 300, fail);
  const coins = useSource<CoinLite>(on, "/api/admin/event-coin/grant", qs, 100, 300, fail);

  // 대기열 — 봇이 아직 못 넣은 XP(대기 · 처리 중)와 실패. 퀘스트 · 코드 · 초대로 생긴 것도 들어 있다
  const [queue, setQueue] = useState<PayoutLite[]>([]);
  const loadQueue = useCallback(() => {
    void Promise.all(["pending", "processing", "failed"].map((s) =>
      fetch(`/api/payout?status=${s}`, { cache: "no-store" }).then((r) => r.json()).then((d) => (d?.success && Array.isArray(d.data) ? (d.data as PayoutLite[]) : [])).catch(() => [] as PayoutLite[]),
    )).then((lists) => setQueue(lists.flat().sort((a, b) => ts(b.createdAt) - ts(a.createdAt))));
  }, []);
  useEffect(() => { if (on) loadQueue(); }, [on, loadQueue]);

  // ── 한 모양으로 ──
  const ql = user ? "" : query.trim().toLowerCase();
  const hit = (r: LRow) => (!user || r.userId === user.userId) && (!ql || r.name.toLowerCase().includes(ql));
  const payoutRow = (g: PayoutLite, src: "manual" | "pending"): LRow => ({
    k: (src === "pending" ? "p" : "m") + g._id, src, kind: src === "pending" ? PAYOUT_SOURCE[g.source || ""] || "기타" : "수동", at: g.createdAt,
    userId: g.userId || "", name: g.userName || g.userId || "", amount: g.amount || 0, unit: g.currency === "point" ? "빙옥" : "XP",
    note: g.reason || (src === "manual" ? "관리자 지급" : ""), status: g.status, error: g.error, payout: g,
  });
  const plain = (s?: string) => (s && s !== "관리자 지급" ? s : "");
  const moneyRows = () => money.rows.map((g) => payoutRow(g, "manual")).filter(hit);
  // 한 사람에게 여러 개 준 건(같은 orderId)은 한 줄 ×N — lib/orderGroups.js
  const itemRows = () => (groupOrders(items.rows) as GrantLite[]).map((g): LRow => {
    if (g.bundleName) return { k: "i" + g._id, src: "item", kind: "세트", at: g.createdAt, userId: g.userId || "", name: g.userName || g.userId || "", qty: 1, note: [g.bundleName, plain(g.adminNote)].filter(Boolean).join(", "), base: g.bundleName, status: g.status, grant: g };
    const base = `${g.itemName || "아이템"} ${(g.days || 0) > 0 ? `${g.days}일` : "영구"}`;
    return { k: "i" + g._id, src: "item", kind: "아이템", at: g.createdAt, userId: g.userId || "", name: g.userName || g.userId || "", qty: g.qty || 1, note: [base, plain(g.adminNote)].filter(Boolean).join(", "), base, status: g.status, grant: g };
  }).filter(hit);
  const couponRows = () => coupons.rows.map((c): LRow => {
    const base = [c.code, c.benefit].filter(Boolean).join(", ");
    return { k: "c" + c._id, src: "coupon", kind: "쿠폰", at: c.createdAt, userId: c.userId, name: c.userName || c.userId, note: [base, plain(c.reason)].filter(Boolean).join(", "), base, status: c.status, coupon: c };
  }).filter(hit);
  const coinRows = () => coins.rows.map((c): LRow => ({ k: "e" + c._id, src: "coin", kind: "코인", at: c.createdAt, userId: c.userId, name: c.userName || c.userId, amount: c.amount, unit: c.coinName, note: c.reason || "관리자 지급", coin: c })).filter(hit);
  const inSpan = (at: string) => (!span.since || ts(at) >= ts(span.since)) && (!span.until || ts(at) < ts(span.until));
  const queueRows = (failed: boolean) => queue.filter((g) => (g.status === "failed") === failed && inSpan(g.createdAt)).map((g) => payoutRow(g, "pending")).filter(hit);

  const all = [money, items, coupons, coins];
  const src = filter === "xp" || filter === "point" ? [money] : filter === "item" ? [items] : filter === "coupon" ? [coupons] : filter === "coin" ? [coins] : filter === "" ? all : [];
  const cut = Math.max(...src.map((s) => s.end), -Infinity);
  const rows: LRow[] =
        filter === "xp" ? moneyRows().filter((r) => r.unit === "XP")
    : filter === "point" ? moneyRows().filter((r) => r.unit === "빙옥")
    : filter === "item" ? itemRows()
    : filter === "coupon" ? couponRows()
    : filter === "coin" ? coinRows()
    : filter === "pending" ? queueRows(false)
    : filter === "failed" ? queueRows(true)
    : [...moneyRows(), ...itemRows(), ...couponRows(), ...coinRows()].filter((r) => ts(r.at) >= cut).sort((a, b) => ts(b.at) - ts(a.at));
  const batches: LBatch[] = batchRows(rows);

  // 더 읽기 — 화면을 자르고 있는(읽은 끝이 가장 새 것인) 목록부터
  const more = async () => { await [...src].sort((a, b) => b.end - a.end)[0]?.more(); };
  const failCount = queue.filter((g) => g.status === "failed").length;
  return {
    rows, batches,
    loading: src.some((s) => !s.loaded),
    hasMore: src.some((s) => !!s.next),
    busy: src.some((s) => s.busy),
    more,
    waitCount: queue.length - failCount, failCount,
    reload: () => { for (const s of all) void s.reload(); loadQueue(); },
    // 최근에 직접 적은 사유 — 사유 칸의 자동 완성(서버가 채운 「관리자 지급」은 뺀다)
    recentReasons: [...new Set(money.rows.map((g) => String(g.reason || "").trim()).filter((s) => s && s.length <= 24 && !s.startsWith("관리자 ")))].slice(0, 6),
  };
}
