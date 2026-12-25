"use client";

// 📌 제재 › 「제재」 탭 — 걸려 있는 것 전부를 맨 위 「제재 중 N」에, 지난 것은 달마다 묶는다(GET /api/admin/sanctions). 300줄씩 이어 읽는다
//    줄을 누르면 오른쪽 칸 — 사유 전체 · 서포터즈에게 보이기 · 그 사람의 다른 제재 · 해제. 「기록만」 남긴 줄은 지울 수도 있다
import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SANCTION_KINDS, firstLine } from "@/lib/sanctionKinds";
import { Btn, ConfirmDialog, DefRow, DetailPane, MenuBtn, SearchInput, Switch, sfxTick, type MenuItem } from "../ui";
import { FILTER_PILL, PeriodMenu, periodSpan, pillLabel, useTail, type PeriodV } from "../grant/ledgerParts";
import { DayBar, LedgerEmpty, LedgerSkeleton, MoreRow, WRAP } from "../ledger/bits";
import { KIND_CLS, LIFT_LABEL, LiftDialog, STATE_TEXT, dt, labelOf, msOf, spanOf, type Kind, type Lift, type SRow, type Say } from "./bits";

type Page = { live?: SRow[]; past: SRow[]; next: string };
const read = (qs = ""): Promise<Page | null> => fetch(`/api/admin/sanctions${qs}`, { cache: "no-store" }).then((r) => r.json()).then((d) => (d?.success ? d.data : null)).catch(() => null);
const monthOf = (r: SRow) => new Date(msOf(r.from || r.createdAt) + 9 * 3600e3).toISOString().slice(0, 7);
const monthHead = (m: string) => (m.slice(0, 4) === new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 4) ? "" : `${m.slice(0, 4)}년 `) + `${Number(m.slice(5))}월`;
const ROW = "[data-san-row]";
export const SEARCH = "!w-full md:!w-[240px] [&>input]:!border-[#c4c4c4] [&>input]:focus:!border-[#131313]";

export default function SanctionTab({ turn, toast }: { turn: number; toast: Say }) {
  const router = useRouter();
  const [st, setSt] = useState<{ live: SRow[]; past: SRow[]; next: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<Kind | "">("");
  const [period, setPeriod] = useState<PeriodV>("all");
  const [selId, setSelId] = useState("");
  const [lift, setLift] = useState<Lift | null>(null);
  const [erase, setErase] = useState<SRow | null>(null);
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    const d = await read();
    setFailed(!d);
    if (!d) toast("제재 기록을 불러오지 못했습니다.", true);
    else setSt({ live: d.live || [], past: d.past, next: d.next });
  }, [toast]);
  useEffect(() => { void (async () => { await load(); })(); }, [load, turn]); // turn — 창에서 새로 걸면 오른다
  const more = async () => {
    if (busy || !st?.next) return;
    setBusy(true);
    const d = await read(`?before=${encodeURIComponent(st.next)}`);
    setBusy(false);
    if (!d) return toast("제재 기록을 더 불러오지 못했습니다.", true);
    setSt((s) => {
      if (!s) return s;
      const seen = new Set(s.past.map((r) => r.id));
      return { ...s, past: [...s.past, ...d.past.filter((r) => !seen.has(r.id))], next: d.next };
    });
  };

  // ── 거르기 ──
  const span = periodSpan(period);
  const from = span.since ? msOf(span.since) : -Infinity;
  const to = span.until ? msOf(span.until) : Infinity;
  const word = query.trim().toLowerCase();
  const inTime = (r: SRow) => msOf(r.from) >= from && msOf(r.from) < to && (!word || [r.name, r.username, r.userId].some((v) => v.toLowerCase().includes(word)));
  const pool = [...(st?.live || []), ...(st?.past || [])].filter(inTime);
  const shown = kind ? pool.filter((r) => r.kind === kind) : pool;
  const live = shown.filter((r) => r.active);
  const past = shown.filter((r) => !r.active);
  const oldest = st?.past.length ? msOf(st.past[st.past.length - 1].from) : -Infinity;
  const hasMore = !!st?.next && oldest >= from;
  const months: { m: string; items: SRow[] }[] = [];
  for (const r of past) {
    const m = monthOf(r);
    if (months.at(-1)?.m === m) months.at(-1)!.items.push(r);
    else months.push({ m, items: [r] });
  }
  const tail = useTail(hasMore && !busy, more, st?.past.length || 0);
  const count = (k: string) => pool.filter((r) => r.kind === k).length;
  const kindItems: MenuItem[] = ["", ...(SANCTION_KINDS as Kind[])].map((k) => ({
    key: k || "all", label: k ? labelOf(k) : "전체", on: kind === k, hint: k ? count(k).toLocaleString() : undefined, onSelect: () => { sfxTick(); setKind(k as Kind | ""); },
  }));

  // ── 오른쪽 칸 ──
  const sel = selId ? shown.find((r) => r.id === selId) || null : null;
  const at = sel ? shown.indexOf(sel) : -1;
  const open = (id: string) => { sfxTick(); setSelId(id); };
  const others = sel ? [...(st?.live || []), ...(st?.past || [])].filter((r) => r.userId === sel.userId && r.id !== sel.id).sort((a, b) => msOf(b.from) - msOf(a.from)) : [];
  const jump = (r: SRow) => { if (!shown.some((x) => x.id === r.id)) { setQuery(""); setKind(""); setPeriod("all"); } open(r.id); };
  const askLift = (r: SRow) => { sfxTick(); setLift({ userId: r.userId, name: r.name, kind: r.kind, line: spanOf(r).join(" ") }); };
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

  const send = async (method: "PATCH" | "DELETE", url: string, body?: object) => {
    setActing(true);
    const r = await fetch(url, { method, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setActing(false);
    if (r?.ok && d?.success) return d;
    toast(d?.error || d?.message || "처리하지 못했습니다.", true);
    return null;
  };
  const show = async (r: SRow, visible: boolean) => {
    const d = await send("PATCH", "/api/admin/sanctions", { id: r.id, visible });
    if (!d) return;
    // 기록이 없던 옛 레벨 제재는 이때 기록이 되어 id 가 바뀐다
    const put = (x: SRow) => (x.id === r.id ? { ...x, id: String(d.data?.id || x.id), visible } : x);
    setSt((s) => (s ? { ...s, live: s.live.map(put), past: s.past.map(put) } : s));
    setSelId((id) => (id === r.id ? String(d.data?.id || id) : id));
    toast(d.message);
  };
  const runErase = async () => {
    if (!erase || acting) return;
    const d = await send("DELETE", `/api/admin/sanctions?id=${encodeURIComponent(erase.id)}`);
    if (!d) return;
    setErase(null);
    setSelId("");
    toast(d.message);
    void load();
  };

  const row = (r: SRow) => <Row key={r.id} r={r} on={sel?.id === r.id} onOpen={() => open(r.id)} onLift={() => askLift(r)} />;
  const filtered = !!(word || kind || period !== "all");
  const liftLabel = sel?.active ? LIFT_LABEL[sel.kind] : "";
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="유저 이름" className={SEARCH} />
        <MenuBtn size="md" width={220} maxH={640} label={pillLabel("종류", kind ? labelOf(kind) : "전체")} active={!!kind} items={kindItems} className={FILTER_PILL} />
        <PeriodMenu value={period} onChange={(v) => { sfxTick(); setPeriod(v); }} />
      </div>

      {!st ? (failed ? <LedgerEmpty>불러오지 못했습니다.</LedgerEmpty> : <LedgerSkeleton />) : !shown.length && !hasMore ? <LedgerEmpty>{filtered ? "검색 결과가 없습니다." : "제재 기록이 없습니다."}</LedgerEmpty> : (
        <div className="@container" onKeyDown={onKey}>
          {live.length > 0 && <section><DayBar bad title={`제재 중 ${live.length.toLocaleString()}`} />{live.map(row)}</section>}
          {months.map((g, i) => (
            <section key={g.m}>
              {/* 덜 읽은 달은 수를 적지 않는다(읽는 동안 늘어나 보이지 않게) */}
              <DayBar title={monthHead(g.m)} sum={hasMore && i === months.length - 1 ? undefined : `${g.items.length.toLocaleString()}건`} />
              {g.items.map(row)}
            </section>
          ))}
          {hasMore && <MoreRow tail={tail} busy={busy} onMore={() => void more()} />}
        </div>
      )}

      <DetailPane open={!!sel} onClose={() => setSelId("")} docked dockKey="sanctions" width={440} title={sel?.name || ""}
        sub={sel ? <span className="tabular-nums">{sel.username && sel.username !== sel.name && <span className="mr-2">@{sel.username}</span>}{sel.userId}</span> : undefined}
        nav={sel ? { index: at, total: shown.length, onPrev: () => { if (at > 0) setSelId(shown[at - 1].id); }, onNext: () => { if (at < shown.length - 1) setSelId(shown[at + 1].id); } } : undefined}
        footer={sel ? (
          <>
            <Btn variant="secondary" className="!h-11" onClick={() => router.push(`/admin/users?userId=${encodeURIComponent(sel.userId)}`)}>유저 조회</Btn>
            <span className="ml-auto flex items-center gap-2">
              {sel.record && <Btn variant="ghost" className="!h-11" disabled={acting} onClick={() => { sfxTick(); setErase(sel); }}>기록 지우기</Btn>}
              {liftLabel && <Btn variant="secondary" className="!h-11" onClick={() => askLift(sel)}>{liftLabel}</Btn>}
            </span>
          </>
        ) : undefined}>
        {sel && (
          <>
            <dl>
              <DefRow k="종류"><span className={KIND_CLS[sel.kind]}>{labelOf(sel.kind)}</span>{sel.record && <span className="ml-2 text-[#8a8a8a]">기록만</span>}</DefRow>
              <DefRow k="기간">
                <span className="tabular-nums">{spanOf(sel).join(" ")}</span>
                {STATE_TEXT[sel.state] && <span className={`ml-2 ${sel.state === "ended" ? "text-[#d01634]" : "text-[#8a8a8a]"}`}>{STATE_TEXT[sel.state]}</span>}
              </DefRow>
              <DefRow k="알림">{!sel.notice.sent ? "보내지 않음" : sel.notice.dmSent ? "DM과 알림함으로 보냄" : "알림함으로 보냄"}</DefRow>
              <DefRow k="처리">{sel.by || "기록 없음"}</DefRow>
              {sel.state === "lifted" && <DefRow k="해제"><span className="tabular-nums">{dt(sel.liftedAt)}</span>{sel.liftedBy && <span className="ml-2">{sel.liftedBy}</span>}</DefRow>}
            </dl>
            <p className="mt-[18px] mb-2 text-[13px] font-bold text-[#5a5a5a]">사유</p>
            <p className={`text-[14px] font-semibold leading-[1.65] whitespace-pre-line ${WRAP}`}>{sel.reason || "적지 않음"}</p>
            <div className="mt-[18px] min-h-12 flex items-center justify-between gap-3 border-y border-[#f2f2f2] text-[14px] font-extrabold">
              <span aria-hidden>서포터즈에게 보이기</span>
              <Switch on={sel.visible} disabled={acting} onChange={(v) => { sfxTick(); void show(sel, v); }} label="서포터즈에게 보이기" />
            </div>
            {others.length > 0 && (
              <>
                <p className="mt-[18px] mb-1 text-[13px] font-bold text-[#5a5a5a]">지난 제재</p>
                {others.map((r) => (
                  <button key={r.id} type="button" onClick={() => jump(r)} className="w-full min-h-11 py-2 flex items-center gap-2.5 border-b border-[#f2f2f2] text-left text-[14px] outline-none transition-colors hover:bg-[#f7f7f7] focus-visible:bg-[#f7f7f7]">
                    <b className={`shrink-0 font-extrabold ${KIND_CLS[r.kind]}`}>{labelOf(r.kind)}</b>
                    <span className={`min-w-0 flex-1 font-semibold ${WRAP}`}>{firstLine(r.reason)}</span>
                    <span className="shrink-0 text-[12px] font-bold text-[#8a8a8a] tabular-nums">{dt(r.from)}</span>
                  </button>
                ))}
              </>
            )}
          </>
        )}
      </DetailPane>

      <LiftDialog lift={lift} onClose={() => setLift(null)} toast={toast} onDone={() => void load()} />
      <ConfirmDialog open={!!erase} danger busy={acting} title="기록 지우기" confirmLabel="지우기" onCancel={() => setErase(null)} onConfirm={runErase}
        body={erase ? (
          <>
            <p className="font-bold text-[#131313] break-keep">{erase.name}, {labelOf(erase.kind)}</p>
            <p className="mt-1 break-keep">기록만 지웁니다. 디스코드 제재는 그대로입니다.</p>
          </>
        ) : null} />
    </>
  );
}

// 한 줄 — 넓으면 종류 · 이름 · 사유 · 기간 · 해제, 좁으면(폰) 이름 옆에 종류, 아래에 사유 · 기간
function Row({ r, on, onOpen, onLift }: { r: SRow; on: boolean; onOpen: () => void; onLift: () => void }) {
  const span = spanOf(r);
  const state = STATE_TEXT[r.state];
  const bad = r.state === "ended";
  const only = r.record && <span className="ml-1.5 text-[12px] font-extrabold text-[#8a8a8a] whitespace-nowrap">기록만</span>;
  const btn = r.active && <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}><Btn variant="secondary" size="sm" onClick={onLift}>해제</Btn></span>;
  return (
    <div data-san-row role="button" tabIndex={0} aria-pressed={on} onClick={onOpen}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onOpen(); } }}
      className={`flex items-center gap-3 min-h-[52px] px-2 @2xl:px-2.5 py-2.5 @2xl:py-2 border-b cursor-pointer outline-none transition-colors focus-visible:bg-[#f7f7f7] ${on ? "bg-[#f7f7f7] rounded-xl border-transparent shadow-[inset_0_0_0_1px_#131313]" : "border-[#f2f2f2] hover:bg-[#f7f7f7]"}`}>
      <span className={`hidden @2xl:block w-[104px] shrink-0 text-[13px] font-black leading-[1.35] ${WRAP} ${KIND_CLS[r.kind]}`}>{labelOf(r.kind)}</span>
      <span className={`hidden @2xl:block w-[84px] @4xl:w-[150px] shrink-0 text-[14px] font-black ${WRAP}`}>{r.name}</span>
      <div className="min-w-0 flex-1">
        <p className="@2xl:hidden mb-0.5 flex flex-wrap items-baseline gap-x-2 text-[14px] font-black">
          <span className={WRAP}>{r.name}</span><span className={`text-[13px] ${KIND_CLS[r.kind]}`}>{labelOf(r.kind)}</span>{r.record && <span className="text-[12px] font-extrabold text-[#8a8a8a]">기록만</span>}
        </p>
        <p className={`text-[13px] font-bold leading-normal text-[#5a5a5a] ${WRAP}`}>{firstLine(r.reason) || "사유 없음"}<span className="hidden @2xl:inline">{only}</span></p>
        <p className="@2xl:hidden mt-0.5 text-[12px] font-bold text-[#8a8a8a] tabular-nums">{span.join(" ")}{state && <span className={`ml-2 ${bad ? "font-black text-[#d01634]" : ""}`}>{state}</span>}</p>
      </div>
      <span className="hidden @2xl:block w-[112px] shrink-0 text-[12px] font-bold leading-normal text-[#5a5a5a] tabular-nums">
        {span.map((l) => <span key={l} className="block whitespace-nowrap">{l}</span>)}
        {r.active && state && <b className={`block font-black ${bad ? "text-[#d01634]" : ""}`}>{state}</b>}
      </span>
      <span className={`shrink-0 @2xl:w-16 justify-end text-[12px] font-extrabold text-[#8a8a8a] ${r.active ? "flex" : "hidden @2xl:flex"}`}>{btn || state}</span>
    </div>
  );
}
