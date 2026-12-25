"use client";

// 📌 내역 › 봇 자동 읽기 — 채팅 · 음성 · 출석 · 효과로 봇이 준 XP(GET /api/xp-logs). 50건씩, 유저 · 기간 · 이름 검색은 서버에서 거른다
import { useCallback, useEffect, useRef, useState } from "react";
import { periodSpan, type LBatch, type PeriodV } from "../grant/ledgerParts";
import type { LedgerUser } from "../grant/useLedger";

type BotLog = { _id: string; createdAt: string; reason: string; userId?: string; displayName?: string; amount?: number; channelName?: string };
const REASON: Record<string, string> = { chat: "채팅", voice: "음성", attend: "출석", effect: "효과", "effect-levelup": "효과" };

export function useBotLog({ filter, user, period, query, onFail }: { filter: string; user: LedgerUser | null; period: PeriodV; query: string; onFail: () => void }) {
  const span = periodSpan(period);
  const q = user ? "" : query.trim();
  const qs = [
    "limit=50", filter && `reason=${encodeURIComponent(filter)}`, q && `q=${encodeURIComponent(q)}`, user && `userId=${encodeURIComponent(user.userId)}`,
    span.since && `since=${encodeURIComponent(span.since)}`, span.until && `until=${encodeURIComponent(span.until)}`,
  ].filter(Boolean).join("&");
  const [st, setSt] = useState<{ qs: string; rows: BotLog[]; total: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const now = useRef(qs);
  useEffect(() => { now.current = qs; }, [qs]);
  const read = useCallback((skip: number) =>
    fetch(`/api/xp-logs?${qs}&skip=${skip}`, { cache: "no-store" }).then((r) => r.json()).then((d) => (Array.isArray(d?.data) ? { rows: d.data as BotLog[], total: Number(d.total) || 0 } : null)).catch(() => null), [qs]);
  useEffect(() => {
    // 이름을 치는 동안은 잠깐 기다렸다 한 번
    const t = setTimeout(() => { void read(0).then((d) => { if (now.current === qs) setSt({ qs, rows: d?.rows || [], total: d?.total || 0 }); }); }, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [qs, q, read]);
  const rows = st?.qs === qs ? st.rows : null;
  const more = async () => {
    if (busy || !rows) return;
    setBusy(true);
    const d = await read(rows.length);
    setBusy(false);
    if (now.current !== qs) return;
    if (!d) return onFail();
    setSt((s) => {
      if (s?.qs !== qs) return s;
      const seen = new Set(s.rows.map((r) => r._id));
      return { qs, rows: [...s.rows, ...d.rows.filter((r) => !seen.has(r._id))], total: d.rows.length ? d.total : s.rows.length };
    });
  };
  const batches: LBatch[] = (rows || []).map((l) => ({
    k: `b${l._id}`,
    rows: [{
      k: `b${l._id}`, src: "bot", kind: REASON[l.reason] || "봇", at: l.createdAt, userId: l.userId || "", name: l.displayName || l.userId || "",
      amount: l.amount || 0, note: l.reason === "effect" || l.reason === "effect-levelup" ? "아이템 효과" : l.channelName ? `#${l.channelName}` : "",
    }],
  }));
  return { batches, loading: !rows, busy, more, n: rows?.length || 0, total: st?.total || 0, hasMore: !!rows && rows.length < (st?.total || 0) };
}
