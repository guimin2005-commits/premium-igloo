"use client";

// 📌 내역 › 구매 — 값을 내고 산 것 · 쓴 것(GET /api/shop/orders). 날짜로 묶고, 손이 가야 하는 대기 주문은 맨 위 「처리 대기」에 모은다.
//    줄을 누르면 오른쪽 칸(발송 처리 · 취소 · 환불). 500건씩 이어 읽고, 대기는 오래된 것도 빠지지 않게 따로 다 받는다
import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ConfirmDialog, Btn, DefRow, DetailPane, FormSheet, MenuBtn, StatusChip, inputClass, numClass, sfxTick, type MenuItem } from "../ui";
import { ADMIN_COUNTS_EVENT } from "../adminIndex";
import { downloadCsv, ymd } from "../csv";
import { FILTER_PILL, PeriodMenu, periodSpan, pillLabel, useTail, type PeriodV } from "../grant/ledgerParts";
import { DayBar, LedgerBar, LedgerEmpty, LedgerSkeleton, MoreRow, WRAP, daysOf, fmtFull, hm, type Say } from "./bits";
import { GONE, STATUS_LABEL, STATUS_TONE, buyerOf, groupLines, kindOf, lineName, nameOf, paidOf, paidText, partsOf, refundPool, sumOf, tintOf, type Order, type OrderLine } from "./orders";

type Page = { success?: boolean; data?: Order[]; hasMore?: boolean; next?: string };
const read = (qs: string): Promise<Page | null> => fetch(`/api/shop/orders${qs}`, { cache: "no-store" }).then((r) => r.json()).then((d) => (d?.success && Array.isArray(d.data) ? d : null)).catch(() => null);
const uniq = (rows: Order[]) => { const seen = new Set<string>(); return rows.filter((r) => (seen.has(r._id) ? false : (seen.add(r._id), true))); };
const PAGE = 500, DEPTH_MAX = 5000;
const STATUS = ["pending", "completed", "cancelled", "refunded", "expired"];
const ROW = "[data-order-row]";

export default function BuyTab({ notify, toast }: { notify: Say; toast: Say }) {
  const [st, setSt] = useState<{ rows: Order[]; waits: Order[]; next: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const depth = useRef(0);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [period, setPeriod] = useState<PeriodV>("all");
  const [selId, setSelId] = useState("");
  const [note, setNote] = useState<{ o: OrderLine; text: string } | null>(null);
  const [refund, setRefund] = useState<{ o: OrderLine; pool: Order[]; count: string } | null>(null);
  const [acting, setActing] = useState(false);

  // 처음 · 처리 뒤 — 더 보기로 펼친 만큼 다시 읽는다(찾아 둔 옛 주문이 목록에서 사라지지 않게)
  const load = useCallback(async () => {
    const [d, w] = await Promise.all([read(depth.current > PAGE ? `?limit=${Math.min(DEPTH_MAX, depth.current)}` : ""), read(`?status=pending&limit=${DEPTH_MAX}`)]);
    if (!d || !w) notify("구매 내역을 불러오지 못했습니다.", true);
    setSt((s) => {
      const rows = d ? uniq(d.data || []) : s?.rows || [];
      depth.current = rows.length;
      return { rows, waits: w ? w.data || [] : s?.waits || [], next: d ? (d.hasMore && d.next) || "" : s?.next || "" };
    });
  }, [notify]);
  useEffect(() => { void (async () => { await load(); })(); }, [load]);
  const more = async () => {
    if (busy || !st?.next) return;
    setBusy(true);
    const d = await read(`?before=${encodeURIComponent(st.next)}`);
    setBusy(false);
    if (!d) return notify("구매 내역을 더 불러오지 못했습니다.", true);
    setSt((s) => {
      if (!s) return s;
      const rows = uniq([...s.rows, ...(d.data || [])]);
      depth.current = rows.length;
      return { ...s, rows, next: (d.hasMore && d.next) || "" };
    });
  };

  // ── 거르기 ──
  const span = periodSpan(period);
  const from = span.since ? new Date(span.since).getTime() : -Infinity;
  const to = span.until ? new Date(span.until).getTime() : Infinity;
  const t = (o: Order) => new Date(o.createdAt || 0).getTime();
  const word = query.trim().toLowerCase();
  const rows = uniq([...(st?.rows || []), ...(st?.waits || [])]).sort((a, b) => t(b) - t(a));
  const hit = (o: Order) => !word || [o.itemName, nameOf(o), o.bundleName, kindOf(o), o.userName, o.nick, o.userId, o.contact, o.adminNote].some((v) => String(v || "").toLowerCase().includes(word));
  const inTime = rows.filter((o) => t(o) >= from && t(o) < to && hit(o));
  const inKind = kind ? inTime.filter((o) => kindOf(o) === kind) : inTime;
  const lines = groupLines(status ? inKind.filter((o) => o.status === status) : inKind);
  const waits = lines.filter((o) => o.status === "pending");
  // 고른 기간보다 옛것까지 읽었으면 더 읽지 않는다
  const oldest = st?.rows.length ? t(st.rows[st.rows.length - 1]) : -Infinity;
  const hasMore = !!st?.next && oldest >= from;
  const days = daysOf(lines.filter((o) => o.status !== "pending"), (o) => o.createdAt, hasMore ? st?.rows.at(-1)?.createdAt : undefined);
  const tail = useTail(hasMore && !busy, more, st?.rows.length || 0);
  const shown = [...waits, ...days.flatMap((d) => d.items)];
  const filtered = !!(word || kind || status || period !== "all");

  const counts = new Map<string, number>();
  for (const o of groupLines(inTime)) counts.set(kindOf(o), (counts.get(kindOf(o)) || 0) + 1);
  if (kind && !counts.has(kind)) counts.set(kind, 0);
  const pick = (set: (v: string) => void) => (v: string) => { sfxTick(); set(v); };
  const kindItems: MenuItem[] = [["", 0] as [string, number], ...[...counts].sort((a, b) => b[1] - a[1])].map(([k, n]) => ({ key: k || "all", label: k || "전체", on: kind === k, hint: k ? n.toLocaleString() : undefined, onSelect: () => pick(setKind)(k) }));
  const statusItems: MenuItem[] = ["", ...STATUS].map((s) => ({ key: s || "all", label: s ? STATUS_LABEL[s] : "전체", on: status === s, hint: s ? groupLines(inKind.filter((o) => o.status === s)).length.toLocaleString() : undefined, onSelect: () => pick(setStatus)(s) }));

  // ── 오른쪽 칸 ──
  const sel = selId ? shown.find((o) => o._id === selId) || null : null;
  const at = sel ? shown.indexOf(sel) : -1;
  const open = (o: OrderLine) => { sfxTick(); setSelId(o._id); };
  // ↑ ↓ 로 줄을 옮긴다(칸이 열려 있으면 내용도 따라간다)
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const cur = e.target as HTMLElement;
    if (!cur.matches?.(ROW)) return;
    const els = [...e.currentTarget.querySelectorAll<HTMLElement>(ROW)];
    const next = els[els.indexOf(cur) + (e.key === "ArrowDown" ? 1 : -1)];
    if (!next) return;
    e.preventDefault();
    next.focus();
    if (sel) next.click();
  };

  // ── 처리 — 건 id 여러 개를 한 번에. 서버가 건마다 조건부로 처리하고 처리 · 건너뜀 수를 준다 ──
  const act = async (ids: string[], to2: "completed" | "cancelled" | "refunded", adminNote = "") => {
    if (acting) return;
    setActing(true);
    const res = await fetch("/api/shop/orders", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, status: to2, adminNote }) }).catch(() => null);
    const d = await res?.json().catch(() => null);
    setActing(false);
    setNote(null);
    setRefund(null);
    if (!res?.ok || !d?.success) return notify(d?.message || "처리에 실패했습니다.", true);
    void load();
    try { window.dispatchEvent(new Event(ADMIN_COUNTS_EVENT)); } catch {} // 왼쪽 메뉴 「내역」 숫자
    const many = Number(d.done) > 1 ? `${d.done}개를 ` : "";
    const msg = to2 === "completed" ? "발송 처리했습니다." : to2 === "refunded" ? `${many}환불했습니다.` : `${many}취소하고 환불했습니다.`;
    if (Number(d.skipped) > 0) notify(`${msg}\n이미 처리했거나 사용한 ${d.skipped}개는 건너뛰었습니다.`);
    else toast(msg);
  };
  const askRefund = (o: OrderLine) => {
    const pool = refundPool(o);
    if (!pool.length) return notify("돌려줄 수 있는 건이 없습니다. 이미 사용했거나 처리한 건입니다.", true);
    setRefund({ o, pool, count: String(pool.length) });
  };
  const askShip = (o: OrderLine) => { sfxTick(); setNote({ o, text: "" }); };
  const refundN = refund ? Math.min(refund.pool.length, Math.max(1, Math.floor(Number(refund.count) || 0))) : 0;

  const csv = () => {
    downloadCsv(`orders-${ymd(new Date())}.csv`, [
      ["상태", "상품", "세트", "종류", "유저", "아이디", "수량", "금액", "일시", "메모", "지급 실패"],
      ...shown.map((o) => [STATUS_LABEL[o.status] || o.status, nameOf(o), o.bundleName || "", kindOf(o), buyerOf(o), o.userName || "", o.qty, paidText(o), fmtFull(o.createdAt), o.adminNote || "", o.error || ""]),
    ]);
    toast(`${shown.length.toLocaleString()}건 내보냈습니다.`);
  };

  const row = (o: OrderLine) => <OrderRow key={o._id} o={o} on={sel?._id === o._id} onOpen={() => open(o)} onShip={o.status === "pending" && o.itemType === "physical" ? () => askShip(o) : undefined} />;
  const ship = !!sel && sel.status === "pending" && sel.itemType === "physical";
  const canBack = !!sel && !sel.spend && (sel.status === "pending" || (sel.status === "completed" && sel.itemType !== "physical"));
  return (
    <>
      <LedgerBar query={query} onQuery={setQuery} placeholder="상품, 유저" onCsv={csv} csvOff={!shown.length}>
        <MenuBtn size="md" width={200} maxH={640} label={pillLabel("종류", kind || "전체")} active={!!kind} items={kindItems} className={FILTER_PILL} />
        <MenuBtn size="md" width={160} label={pillLabel("상태", status ? STATUS_LABEL[status] : "전체")} active={!!status} items={statusItems} className={FILTER_PILL} />
        <PeriodMenu value={period} onChange={(v) => { sfxTick(); setPeriod(v); }} />
      </LedgerBar>
      {/* 거른 것 전체의 합 — 다 읽은 뒤에만(덜 센 값을 내지 않는다) */}
      {st && filtered && !hasMore && lines.length > 0 && (
        <p className="mt-3 px-2 text-[13px] font-bold text-[#5a5a5a] tabular-nums break-keep"><b className="font-black text-[#131313]">{lines.length.toLocaleString()}건</b>{sumOf(lines) ? `, ${sumOf(lines)}` : ""}</p>
      )}

      {!st ? <LedgerSkeleton /> : !shown.length && !hasMore ? <LedgerEmpty>{filtered ? "검색 결과가 없습니다." : "구매 내역이 없습니다."}</LedgerEmpty> : (
        <div className="@container" onKeyDown={onKey}>
          {waits.length > 0 && <section><DayBar bad title={`처리 대기 ${waits.length.toLocaleString()}`} />{waits.map(row)}</section>}
          {days.map((d) => <section key={d.day}><DayBar title={d.head} sum={sumOf(d.items)} />{d.items.map(row)}</section>)}
          {hasMore && <MoreRow tail={tail} busy={busy} onMore={() => void more()} />}
        </div>
      )}

      <DetailPane open={!!sel} onClose={() => setSelId("")} docked dockKey="ledger-orders" width={440} title={sel ? lineName(sel) : ""}
        nav={sel ? { index: at, total: shown.length, onPrev: () => { if (at > 0) setSelId(shown[at - 1]._id); }, onNext: () => { if (at < shown.length - 1) setSelId(shown[at + 1]._id); } } : undefined}
        footer={sel && canBack ? (
          <>
            {ship && <Btn className="flex-1 !h-11" onClick={() => askShip(sel)}>발송 처리</Btn>}
            <Btn variant="secondary" className="flex-1 !h-11" onClick={() => askRefund(sel)}>{sel.status === "pending" ? "취소하고 환불" : "환불"}</Btn>
          </>
        ) : undefined}>
        {sel && (
          <dl>
            <DefRow k="유저">
              <span className="flex flex-wrap items-baseline gap-x-1.5">
                {buyerOf(sel)}
                {!!sel.nick && !!sel.userName && sel.nick !== sel.userName && <span className="text-[12px] font-semibold text-[#8a8a8a]">@{sel.userName}</span>}
                {sel.userId && <Link href={`/admin/users?userId=${encodeURIComponent(sel.userId)}`} className="ml-auto font-extrabold hover:underline underline-offset-[3px]">유저 조회 ›</Link>}
              </span>
            </DefRow>
            <DefRow k="금액"><span className="tabular-nums">{paidText(sel)}</span></DefRow>
            <DefRow k="종류">{kindOf(sel)}</DefRow>
            {sel.bundleName && <DefRow k="세트">{sel.bundleName}</DefRow>}
            {sel.qty > 1 && <DefRow k="수량"><span className="tabular-nums">{sel.qty}개{partsOf(sel) ? `, ${partsOf(sel)}` : ""}</span></DefRow>}
            <DefRow k="상태"><StatusChip tone={STATUS_TONE[sel.status] || "neutral"} className="!h-auto !text-[13px]">{STATUS_LABEL[sel.status] || sel.status}</StatusChip></DefRow>
            <DefRow k="일시"><span className="tabular-nums">{fmtFull(sel.createdAt)}</span></DefRow>
            {sel.qty === 1 && sel.consumedAt && <DefRow k="사용"><span className="tabular-nums">{fmtFull(sel.consumedAt)}</span></DefRow>}
            {sel.error && <DefRow k="지급 실패"><span className="text-[#d01634]">{sel.error}</span></DefRow>}
            {sel.contact && <DefRow k="수령 정보"><span className="font-normal whitespace-pre-wrap [overflow-wrap:anywhere]">{sel.contact}</span></DefRow>}
            {sel.adminNote && <DefRow k="메모"><span className="font-normal">{sel.adminNote}</span></DefRow>}
          </dl>
        )}
      </DetailPane>

      <FormSheet open={!!note} onClose={() => setNote(null)} title="발송 처리" sub={note ? `${buyerOf(note.o)}, ${lineName(note.o)}` : undefined} width={480} busy={acting}
        onSubmit={() => { if (note) void act(note.o.ids, "completed", note.text); }}
        footer={<><Btn variant="ghost" onClick={() => setNote(null)}>취소</Btn><Btn type="submit">완료 처리</Btn></>}>
        {note?.o.contact && <p className="mb-4 text-[13px] text-[#5a5a5a] whitespace-pre-wrap [overflow-wrap:anywhere]">{note.o.contact}</p>}
        <input autoFocus aria-label="메모" placeholder="운송장 번호 등 메모 (선택)" value={note?.text || ""} onChange={(e) => setNote((n) => (n ? { ...n, text: e.target.value } : n))} className={inputClass} />
      </FormSheet>

      <ConfirmDialog open={!!refund} danger busy={acting} title={refund?.o.status === "completed" ? "환불" : "취소하고 환불"} confirmLabel={refund?.o.status === "completed" ? "환불" : "취소하고 환불"} cancelLabel="닫기"
        onCancel={() => setRefund(null)}
        onConfirm={() => { if (refund) void act(refund.pool.slice(0, refundN).map((r) => String(r._id)), refund.o.status === "completed" ? "refunded" : "cancelled"); }}
        body={refund ? <RefundBody o={refund.o} pool={refund.pool} n={refundN} count={refund.count} onCount={(count) => setRefund((r) => (r ? { ...r, count } : r))} /> : null} />
    </>
  );
}

// 한 줄 — 넓으면 분류 · 유저 · 상품 · 시각 · 금액, 좁으면(폰 · 옆 칸이 열렸을 때) 상품 아래에 분류 · 유저 · 시각
function OrderRow({ o, on, onOpen, onShip }: { o: OrderLine; on: boolean; onOpen: () => void; onShip?: () => void }) {
  const kind = kindOf(o);
  const wait = o.status === "pending";
  const gone = GONE.includes(o.status);
  const when = wait ? `${fmtFull(o.createdAt).slice(5)}` : hm(o.createdAt);
  const paid = paidOf(o);
  const chip = o.status !== "completed" && !(wait && onShip) && <StatusChip tone={STATUS_TONE[o.status] || "neutral"} className="!h-auto shrink-0">{STATUS_LABEL[o.status] || o.status}</StatusChip>;
  const tail = [o.bundleName, partsOf(o), o.adminNote].filter(Boolean).join(", ");
  return (
    <div data-order-row role="button" tabIndex={0} aria-pressed={on} onClick={onOpen}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onOpen(); } }}
      className={`flex items-center gap-3 min-h-[52px] px-2 @2xl:px-2.5 py-2 border-b cursor-pointer outline-none transition-colors focus-visible:bg-[#f7f7f7] ${on ? "bg-[#f7f7f7] rounded-xl border-transparent shadow-[inset_0_0_0_1px_#131313]" : "border-[#f2f2f2] hover:bg-[#f7f7f7]"}`}>
      <span className={`hidden @2xl:block w-[78px] shrink-0 text-[12px] font-black ${WRAP} ${tintOf(kind)}`}>{kind}</span>
      <span className={`hidden @2xl:block w-[150px] shrink-0 text-[14px] font-black ${WRAP}`}>{buyerOf(o)}</span>
      <div className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <b className={`min-w-0 text-[14px] font-extrabold ${WRAP}`}>{lineName(o)}</b>{chip}
        </span>
        {o.error && <span className={`block text-[12px] font-bold text-[#d01634] ${WRAP}`}>지급 실패: {o.error}</span>}
        {tail && <span className={`block text-[12px] font-bold text-[#8a8a8a] ${WRAP}`}>{tail}</span>}
        <span className="@2xl:hidden mt-0.5 flex flex-wrap items-baseline gap-x-2 text-[12px] font-bold text-[#8a8a8a] tabular-nums">
          <span className={`font-black ${tintOf(kind)}`}>{kind}</span><span className={WRAP}>{buyerOf(o)}</span><span>{when}</span>
        </span>
      </div>
      <span className={`hidden @2xl:block shrink-0 text-[12px] font-bold text-[#8a8a8a] tabular-nums ${wait ? "" : "w-11"}`}>{when}</span>
      <span className={`shrink-0 @2xl:w-[112px] text-right text-[14px] font-black tabular-nums whitespace-nowrap ${gone ? "line-through text-[#8a8a8a]" : ""}`}>
        {onShip ? <span className="inline-block no-underline" onClick={(e) => e.stopPropagation()}><Btn size="sm" onClick={onShip}>발송 처리</Btn></span>
          : paid.length ? paid.map((p) => <span key={p.u} className={`block ${gone ? "" : p.c}`}>{p.v.toLocaleString()}<small className="ml-0.5 text-[11px] font-extrabold">{p.u}</small></span>)
          : paidText(o)}
      </span>
    </div>
  );
}

// 환불 확인 — 1개 단위 주문은 개수를 고른다(기본 전부). 안 쓴 건 중 최근 것부터 그만큼, 금액 · 캐시백은 고른 건들의 합
function RefundBody({ o, pool, n, count, onCount }: { o: OrderLine; pool: Order[]; n: number; count: string; onCount: (v: string) => void }) {
  const picked = pool.slice(0, n);
  // 서버는 billed 면 몫이 0 이어도 그 몫을 돌려준다 — 확인창도 같은 값을 보여야 한다
  const split = (r: Order) => !!r.billed || (r.paidXp || 0) > 0 || (r.paidPoint || 0) > 0;
  const sum = (f: (r: Order) => number) => picked.reduce((s, r) => s + f(r), 0);
  const xp = sum((r) => (split(r) ? r.paidXp || 0 : r.price || 0));
  const pt = sum((r) => (split(r) ? r.paidPoint || 0 : 0));
  const cb = sum((r) => r.cashbackXp || 0);
  const back = [xp > 0 && `${xp.toLocaleString()} XP`, pt > 0 && `${pt.toLocaleString()} 빙옥`].filter(Boolean).join(" + ") || (o.pointOnly ? "0 빙옥" : "0 XP");
  return (
    <>
      <span className="block font-bold text-[#131313]">{lineName(o)}</span>
      <span className="block mb-3 tabular-nums">{buyerOf(o)}, {back} 환불{cb > 0 && `, 캐시백 ${cb.toLocaleString()} XP 회수`}</span>
      {pool.length > 1 && (
        <span className="flex items-center gap-2 mb-3">
          <input type="number" min={1} max={pool.length} value={count} aria-label="개수" className={numClass}
            onChange={(e) => onCount(e.target.value === "" ? "" : String(Math.min(pool.length, Math.max(1, Math.floor(Number(e.target.value) || 0)))))}
            onBlur={() => onCount(String(n))} />
          <span className="tabular-nums">/ {pool.length}개</span>
        </span>
      )}
      {o.status === "completed" ? "결제한 XP와 빙옥을 돌려주고 디스코드 역할은 봇이 회수합니다." : "결제한 XP와 빙옥을 돌려주고 재고를 되돌립니다."}
    </>
  );
}
