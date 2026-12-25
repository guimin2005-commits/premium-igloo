"use client";

// 📌 내역 › 뽑기 — 산타 주머니 · 괴담회 추첨(GET /api/admin/draws — lib/adminDraws.js). 한 사람이 하루에 뽑은 것이 한 줄, 누르면 누른 차례대로 나온 것이 펼쳐진다.
//    괴담회 — 받은 코드가 펼친 줄에 보이고, 지급이 실패한 결과는 「다시 지급」(POST /api/admin/goedam/grant { drawId }). 미지급이 있을 때만 도구 줄에 「미지급 N」
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ConfirmDialog, MenuBtn, StatusChip, sfxTick, type MenuItem } from "../ui";
import { downloadCsv, ymd } from "../csv";
import { FILTER_PILL, PeriodMenu, periodSpan, pillLabel, useTail, type PeriodV } from "../grant/ledgerParts";
import { Caret, DayBar, LedgerBar, LedgerEmpty, LedgerSkeleton, MoreRow, Parts, WRAP, daysOf, fmtFull, hm, type Say } from "./bits";

type Fail = { id: string; error: string };
type Prize = { name: string; kind: string; n: number; amt: number; codes?: string[]; fails?: Fail[] };
type Press = { id: string; src: "pouch" | "goedam"; userId: string; userName: string; nick?: string; at: string; n: number; spent: number; unit: string; bad: number; prizes: Prize[] };
type Page = { success?: boolean; data?: Press[]; next?: string; fails?: number };
type Group = { k: string; rows: Press[] };

const KINDS: [string, string][] = [["", "전체"], ["pouch", "산타 주머니"], ["goedam", "괴담회"]];
const SRC = { pouch: { l: "산타 주머니", c: "text-[#9a6a00]" }, goedam: { l: "괴담회", c: "text-[#7a3ea8]" } };
const nameOf = (r: Press) => r.nick || r.userName || r.userId;
const prizeText = (p: Prize) => `${p.name}${p.n > 1 ? ` ×${p.n}` : ""}`;
const sum = (rows: Press[], f: (r: Press) => number) => rows.reduce((n, r) => n + f(r), 0);
// 나온 것 한 줄 요약 — XP · 빙옥 · 코인은 더하고 아이템은 개수, 상품권 · 역할은 이름 그대로
const gotText = (rows: Press[]) => {
  const amt = { xp: 0, point: 0, coin: 0 } as Record<string, number>;
  let items = 0, none = 0;
  const named = new Map<string, number>();
  for (const r of rows) for (const p of r.prizes) {
    if (p.kind in amt) amt[p.kind] += p.amt;
    else if (p.kind === "item") items += p.n;
    else if (p.kind === "none") none += p.n;
    else named.set(p.name, (named.get(p.name) || 0) + p.n);
  }
  const n = (v: number, u: string) => (v ? `${v.toLocaleString()} ${u}` : "");
  return [...[...named].map(([l, c]) => (c > 1 ? `${l} ×${c}` : l)), n(amt.xp, "XP"), n(amt.point, "빙옥"), n(amt.coin, "코인"), items ? `아이템 ${items.toLocaleString()}개` : "", none ? `꽝 ${none.toLocaleString()}번` : ""].filter(Boolean).join(", ");
};
const spentText = (rows: Press[]) => {
  const by = new Map<string, number>();
  for (const r of rows) by.set(r.unit, (by.get(r.unit) || 0) + r.spent);
  return [...by].map(([u, v]) => (u === "장" ? `추첨권 ${v.toLocaleString()}장` : `${v.toLocaleString()} ${u}`)).join(", ");
};

export default function DrawTab({ start, notify, toast }: { start: string; notify: Say; toast: Say }) {
  const [kind, setKind] = useState(start === "fail" || KINDS.some(([v]) => v === start) ? start : "");
  const [period, setPeriod] = useState<PeriodV>("all");
  const [query, setQuery] = useState("");
  const [st, setSt] = useState<{ qs: string; rows: Press[]; next: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [fails, setFails] = useState(0);
  const [openRows, setOpenRows] = useState<Set<string>>(() => new Set());
  const [ask, setAsk] = useState<{ press: Press; prize: string; fail: Fail } | null>(null);
  const [granting, setGranting] = useState(false);

  const span = periodSpan(period);
  const ms = (v?: string) => (v ? String(new Date(v).getTime()) : "");
  const qs = [kind && `src=${kind}`, span.since && `since=${ms(span.since)}`, span.until && `until=${ms(span.until)}`].filter(Boolean).join("&");
  const now = useRef(qs); // 거르기를 바꾼 뒤 늦게 온 앞 응답은 버린다
  useEffect(() => { now.current = qs; }, [qs]);
  const read = useCallback((before: string): Promise<Page | null> =>
    fetch(`/api/admin/draws?${qs}${before ? `&before=${before}` : ""}`, { cache: "no-store" }).then((r) => r.json()).then((d) => (d?.success && Array.isArray(d.data) ? d : null)).catch(() => null), [qs]);
  const load = useCallback(async () => {
    const d = await read("");
    if (now.current !== qs) return;
    if (!d) notify("뽑기 내역을 불러오지 못했습니다.", true);
    setSt({ qs, rows: d?.data || [], next: d?.next || "" });
    if (d) setFails(Number(d.fails) || 0);
  }, [read, qs, notify]);
  useEffect(() => { void (async () => { await load(); })(); }, [load]);
  const fresh = st?.qs === qs ? st : null;
  const more = async () => {
    if (busy || !fresh?.next) return;
    setBusy(true);
    const d = await read(fresh.next);
    setBusy(false);
    if (now.current !== qs) return;
    if (!d) return notify("뽑기 내역을 더 불러오지 못했습니다.", true);
    setSt((s) => (s?.qs === qs ? { qs, rows: [...s.rows, ...(d.data || []).filter((r) => !s.rows.some((x) => x.id === r.id))], next: d.next || "" } : s));
  };

  const word = query.trim().toLowerCase();
  const hit = (r: Press) => !word || [r.nick, r.userName, r.userId, SRC[r.src].l].some((v) => String(v || "").toLowerCase().includes(word));
  // 이름이 맞으면 그 사람 것 전부, 나온 것 · 코드가 맞으면 그 번만
  const presses = (fresh?.rows || []).filter((r) => hit(r) || r.prizes.some((p) => [p.name, ...(p.codes || [])].some((v) => v.toLowerCase().includes(word))));
  const hasMore = !!fresh?.next;
  const tail = useTail(hasMore && !busy, more, fresh?.rows.length || 0);
  const days = daysOf(presses, (r) => r.at, hasMore ? fresh?.rows.at(-1)?.at : undefined).map((d) => {
    const by = new Map<string, Group>();
    for (const r of d.items) {
      const k = `${d.day}|${r.src}|${r.userId}`;
      const g = by.get(k);
      if (g) g.rows.push(r);
      else by.set(k, { k, rows: [r] });
    }
    return { ...d, groups: [...by.values()] };
  });
  const toggle = (k: string) => { sfxTick(); setOpenRows((s) => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n; }); };
  const go = (v: string) => { sfxTick(); setKind(v); setOpenRows(new Set()); };

  const regrant = async () => {
    if (!ask || granting) return;
    setGranting(true);
    const res = await fetch("/api/admin/goedam/grant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ drawId: ask.fail.id }) }).catch(() => null);
    const d = await res?.json().catch(() => null);
    setGranting(false);
    setAsk(null);
    const ok = !!res?.ok && d?.success === true;
    toast(ok ? "지급했습니다." : d?.error || "지급에 실패했습니다.", !ok);
    void load();
  };
  const csvRows = days.flatMap((d) => d.items);
  const csv = () => {
    downloadCsv(`draws-${ymd(new Date())}.csv`, [
      ["뽑기", "횟수", "유저", "아이디", "나온 것", "코드", "쓴 것", "미지급", "일시"],
      ...csvRows.map((r) => [SRC[r.src].l, r.n, nameOf(r), r.userName, r.prizes.map(prizeText).join(", "), r.prizes.flatMap((p) => p.codes || []).join(", "), spentText([r]), r.bad || "", fmtFull(r.at)]),
    ]);
    toast(`${csvRows.length.toLocaleString()}건 내보냈습니다.`);
  };

  const kindItems: MenuItem[] = [
    ...KINDS.map(([v, l]) => ({ key: v || "all", label: l, on: kind === v, onSelect: () => go(v) })),
    { key: "fail", label: "미지급", on: kind === "fail", divider: true, hint: fails ? fails.toLocaleString() : undefined, onSelect: () => go("fail") },
  ];
  return (
    <>
      <LedgerBar query={query} onQuery={setQuery} placeholder="유저, 나온 것" onCsv={csv} csvOff={!csvRows.length}>
        <MenuBtn size="md" width={180} label={pillLabel("종류", kind === "fail" ? "미지급" : KINDS.find(([v]) => v === kind)?.[1] || "전체")} active={!!kind} items={kindItems} className={FILTER_PILL} />
        <PeriodMenu value={period} onChange={(v) => { sfxTick(); setPeriod(v); setOpenRows(new Set()); }} />
        {fails > 0 && kind !== "fail" && <button type="button" onClick={() => go("fail")} className="h-10 px-1.5 text-[13px] font-extrabold text-[#d01634] underline underline-offset-[3px] tabular-nums outline-none">미지급 {fails.toLocaleString()}</button>}
      </LedgerBar>

      {!fresh ? <LedgerSkeleton /> : !days.length && !hasMore ? <LedgerEmpty>{word ? "검색 결과가 없습니다." : kind === "fail" ? "미지급이 없습니다." : "뽑기 내역이 없습니다."}</LedgerEmpty> : (
        <div className="@container">
          {days.map((d) => (
            <section key={d.day}>
              <DayBar title={d.head} sum={`${sum(d.items, (r) => r.n).toLocaleString()}번, ${spentText(d.items)}`} />
              {d.groups.map((g) => <DrawRow key={g.k} g={g} open={openRows.has(g.k)} onToggle={() => toggle(g.k)} onRegrant={(press, prize, fail) => { sfxTick(); setAsk({ press, prize, fail }); }} />)}
            </section>
          ))}
          {hasMore && <MoreRow tail={tail} busy={busy} onMore={() => void more()} />}
        </div>
      )}
      <ConfirmDialog open={!!ask} title="다시 지급" confirmLabel="지급" busy={granting} onCancel={() => setAsk(null)} onConfirm={() => void regrant()} body={ask ? `${nameOf(ask.press)}, ${ask.prize}` : null} />
    </>
  );
}

function DrawRow({ g, open, onToggle, onRegrant }: { g: Group; open: boolean; onToggle: () => void; onRegrant: (press: Press, prize: string, fail: Fail) => void }) {
  const r0 = g.rows[0];
  const src = SRC[r0.src];
  const n = sum(g.rows, (r) => r.n), bad = sum(g.rows, (r) => r.bad), spent = sum(g.rows, (r) => r.spent);
  const got = gotText(g.rows);
  const count = <span className="inline-flex items-center gap-1 text-[12px] font-extrabold text-[#5a5a5a] tabular-nums whitespace-nowrap">{n.toLocaleString()}번<Caret open={open} /></span>;
  const chip = bad > 0 && <StatusChip tone="bad" className="!h-auto shrink-0">미지급 {bad}</StatusChip>;
  return (
    <div className="border-b border-[#f2f2f2]">
      <button type="button" aria-expanded={open} onClick={onToggle} className="w-full flex items-center gap-3 min-h-[52px] px-2 @2xl:px-2.5 py-2 text-left outline-none rounded-xl transition-colors hover:bg-[#f7f7f7] focus-visible:bg-[#f7f7f7]">
        <span className={`hidden @2xl:block w-[78px] shrink-0 text-[12px] font-black ${src.c}`}>{src.l}</span>
        <span className={`hidden @2xl:block w-[150px] shrink-0 text-[14px] font-black ${WRAP}`}>{nameOf(r0)}</span>
        <span className="hidden @2xl:block w-[62px] shrink-0">{count}</span>
        <span className="min-w-0 flex-1">
          <span className="@2xl:hidden flex flex-wrap items-baseline gap-x-2"><b className={`min-w-0 text-[14px] font-black ${WRAP}`}>{nameOf(r0)}</b>{count}{chip}</span>
          <span className={`max-@2xl:mt-0.5 block text-[12px] @2xl:text-[13px] font-bold text-[#8a8a8a] @2xl:text-[#5a5a5a] tabular-nums ${WRAP}`}>
            <span className={`@2xl:hidden mr-2 font-black ${src.c}`}>{src.l}</span><Parts text={got} />{bad > 0 && <span className="hidden @2xl:inline-block ml-2 align-baseline">{chip}</span>}
          </span>
        </span>
        <span className="hidden @2xl:block w-11 shrink-0 text-[12px] font-bold text-[#8a8a8a] tabular-nums">{hm(r0.at)}</span>
        <span className="shrink-0 @2xl:w-[112px] text-right text-[14px] font-black tabular-nums whitespace-nowrap">{spent.toLocaleString()}<small className="ml-0.5 text-[11px] font-extrabold">{r0.unit}</small></span>
      </button>
      {open && (
        <ul className="ml-2 @2xl:ml-[88px] mb-2.5 border-l-2 border-[#ededed]">
          {g.rows.map((r) => (
            <li key={r.id} className="flex items-baseline gap-3 pl-3.5 pr-2 py-2 text-[13px] tabular-nums">
              <span className="w-11 shrink-0 text-[12px] font-bold text-[#8a8a8a]">{hm(r.at)}</span>
              <span className="w-[34px] shrink-0 text-[12px] font-extrabold text-[#5a5a5a] whitespace-nowrap">{r.n}번</span>
              <div className="min-w-0 flex-1">
                <p className={`font-semibold leading-[1.55] ${WRAP}`}><Parts text={r.prizes.map(prizeText).join(", ") || "나온 것 없음"} /></p>
                {r.prizes.flatMap((p) => (p.codes || []).map((c) => <p key={c} className={`text-[12px] font-bold text-[#5a5a5a] ${WRAP}`}>{p.name} <span className="inline-block max-w-full font-mono text-[#131313]">{c}</span></p>))}
                {r.prizes.flatMap((p) => (p.fails || []).map((f) => (
                  <p key={f.id} className={`flex flex-wrap items-baseline gap-x-2.5 text-[12px] font-bold text-[#d01634] ${WRAP}`}>
                    <span className="min-w-0">{p.name} 미지급{f.error ? `: ${f.error}` : ""}</span>
                    <button type="button" onClick={() => onRegrant(r, p.name, f)} className="font-extrabold text-[#131313] underline underline-offset-[3px] outline-none whitespace-nowrap">다시 지급</button>
                  </p>
                )))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
