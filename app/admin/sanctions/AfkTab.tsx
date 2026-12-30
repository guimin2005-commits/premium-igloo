"use client";

// 📌 제재 › 「잠수」 탭 — 잠수로 음성 XP 를 쌓는 유저 가려 보기 + 잠수 채널로 옮겨진 기록(2026-12-24 「잠수 이동」과 「이상 활동」을 한 표로)
//    GET /api/admin/activity?period= (셈의 정의는 lib/adminActivity.js). 받은 것을 여기서 정렬 · 검색한다. 정렬 · 기간은 주소(?sort= · ?period=)에 싣는다
//    줄을 누르면 오른쪽 칸 — 이동 기록 · 이동 횟수 지우기 · 제재하기. 칸이 열려 좁아지면 표는 앞의 중요한 열만 남긴다
//    제재 중인 유저의 다음 첫 확인 = 경우마다의 값 − 제재 중 이동 횟수 × 5분, 10분이 바닥(lib/afkCheck.js)
//    2026-12-27 제재 중이 아니어도 24시간 안에 옮겨졌으면 줄어든다 — 그때도 「다음 첫 확인」 · 「응답 시간」을 보인다
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Btn, ConfirmDialog, DefRow, DetailPane, MenuBtn, SearchInput, sfxTick, type MenuItem } from "../ui";
import { FILTER_PILL, pillLabel } from "../grant/ledgerParts";
import { LedgerEmpty, LedgerSkeleton, WRAP } from "../ledger/bits";
import { KIND_CLS, dt, labelOf, msOf, type SRow, type Say, type Who } from "./bits";
import { SEARCH } from "./SanctionTab";

type Period = "today" | "7d" | "30d";
type Sort = "score" | "moves" | "voice" | "dayMax" | "streak" | "alone" | "muted" | "deaf" | "idle" | "live" | "chat" | "xp";
type ActRow = {
  userId: string; displayName: string; username: string;
  voiceN: number; voiceSec: number; dayMaxSec: number; streakSec: number;
  aloneN: number; aloneSec: number; aloneRate: number; mutedSec: number; mutedRate: number;
  exactN: number; approx: boolean; deafSec: number; deafRate: number; liveRate: number; idleSec: number | null;
  chatN: number; voiceXp: number; score: number; voiceOff?: boolean; moves: number; sanctionMoves: number; movedAt: string | null;
};
type Act = { period: Period; approx?: boolean; rows: ActRow[] };
type LogRow = { id: string; channelName: string; sanctioned: boolean; waitMin: number; at: string | null };
type Pane = { id: string; failed?: boolean; user: { afkMoves: number; afkSanctionMoves: number; afkMovedAt: string | null; voiceOff: object | null; xpStop: object | null; nextWaitMin: number; nextWaitMutedMin: number | null; recentMoves: number; replyMin: number } | null; logs: LogRow[]; mod: SRow[] };
const PERIODS: [Period, string][] = [["today", "오늘"], ["7d", "7일"], ["30d", "30일"]];

const dur = (sec: number) => {
  const m = Math.round((sec || 0) / 60), h = Math.floor(m / 60), r = m % 60;
  return h ? (r ? `${h}시간 ${r}분` : `${h}시간`) : `${r}분`;
};
const pct = (v: number) => `${(v || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
const num = (v: number) => (v || 0).toLocaleString();
// 헤드셋 · 무활동 · 화면은 새 기록(ctx)이 있는 줄만 안다 — 없으면 「—」
type Col = { k: Sort; l: string; v: (r: ActRow) => number | null; main: (r: ActRow) => React.ReactNode; sub?: (r: ActRow) => string; at?: string };
const MID = "hidden @min-[860px]:table-cell", FULL = "hidden @min-[1060px]:table-cell";
const COLS: Col[] = [
  { k: "score", l: "의심", v: (r) => r.score, main: (r) => <b className="text-[14px] font-black">{r.score.toFixed(1)}</b> },
  { k: "moves", l: "잠수 이동", v: (r) => r.moves, main: (r) => <span className={r.moves ? "font-black text-[#b45309]" : "text-[#c4c4c4]"}>{num(r.moves)}회</span>, sub: (r) => (r.moves ? dt(r.movedAt) : "") },
  { k: "voice", l: "음성", v: (r) => r.voiceSec, main: (r) => dur(r.voiceSec), sub: (r) => `${num(r.voiceN)}건` },
  { k: "dayMax", l: "하루 최대", v: (r) => r.dayMaxSec, main: (r) => dur(r.dayMaxSec), at: MID },
  { k: "streak", l: "최장 연속", v: (r) => r.streakSec, main: (r) => dur(r.streakSec) },
  { k: "alone", l: "혼자", v: (r) => r.aloneRate, main: (r) => pct(r.aloneRate), sub: (r) => dur(r.aloneSec) },
  { k: "muted", l: "음소거", v: (r) => r.mutedRate, main: (r) => pct(r.mutedRate), sub: (r) => dur(r.mutedSec) },
  { k: "deaf", l: "헤드셋", v: (r) => (r.exactN ? r.deafRate : null), main: (r) => (r.exactN ? pct(r.deafRate) : "—"), sub: (r) => (r.exactN ? dur(r.deafSec) : ""), at: FULL },
  { k: "idle", l: "무활동", v: (r) => (r.exactN ? r.idleSec : null), main: (r) => (!r.exactN ? "—" : r.idleSec == null ? "모름" : dur(r.idleSec)), at: MID },
  { k: "live", l: "화면, 캠", v: (r) => (r.exactN ? r.liveRate : null), main: (r) => (r.exactN ? pct(r.liveRate) : "—"), at: FULL },
  { k: "chat", l: "채팅", v: (r) => r.chatN, main: (r) => num(r.chatN), at: FULL },
  { k: "xp", l: "음성 XP", v: (r) => r.voiceXp, main: (r) => num(r.voiceXp), at: MID },
];
const colOf = (k: Sort) => COLS.find((c) => c.k === k) || COLS[0];
const ROW = "[data-afk-row]";

export default function AfkTab({ turn, toast, onSanction }: { turn: number; toast: Say; onSanction: (who: Who) => void }) {
  const router = useRouter();
  const sp = useSearchParams();
  const pq = sp.get("period"), sq = sp.get("sort");
  const period: Period = PERIODS.some(([p]) => p === pq) ? (pq as Period) : "7d";
  const sort: Sort = COLS.some((c) => c.k === sq) ? (sq as Sort) : "score";
  const put = (p: Period, s: Sort) => {
    sfxTick();
    window.history.replaceState(null, "", `/admin/sanctions?tab=afk${p === "7d" ? "" : `&period=${p}`}${s === "score" ? "" : `&sort=${s}`}`);
  };
  const [got, setGot] = useState<{ key: string; data: Act | null } | null>(null);
  const [query, setQuery] = useState("");
  const [selId, setSelId] = useState("");
  const [pane, setPane] = useState<Pane | null>(null);
  const [reset, setReset] = useState<{ userId: string; name: string; line: string } | null>(null);
  const [acting, setActing] = useState(false);
  const wanted = useRef("");

  useEffect(() => {
    let alive = true; // 빠르게 바꾸면 늦게 온 이전 응답을 버린다
    fetch(`/api/admin/activity?period=${period}`, { cache: "no-store" }).then((r) => r.json()).catch(() => null).then((d) => {
      if (!alive) return;
      if (!d?.success) toast(d?.error || "불러오지 못했습니다.", true);
      setGot((g) => ({ key: period, data: d?.success ? d.data : g?.data || null }));
    });
    return () => { alive = false; };
  }, [period, toast]);
  const act = got?.data || null;
  const loading = got?.key !== period;

  const word = query.trim().toLowerCase();
  const col = colOf(sort);
  const rows = (act?.rows || [])
    .filter((r) => !word || [r.displayName, r.username, r.userId].some((v) => v.toLowerCase().includes(word)))
    .map((r, i) => ({ r, i, v: col.v(r) }))
    .sort((a, b) => (b.v ?? -1) - (a.v ?? -1) || (sort === "moves" ? msOf(b.r.movedAt) - msOf(a.r.movedAt) : 0) || a.i - b.i)
    .map((x) => x.r);

  const loadPane = useCallback(async (id: string) => {
    wanted.current = id;
    const d = await fetch(`/api/admin/sanctions?userId=${encodeURIComponent(id)}`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    if (wanted.current !== id) return;
    setPane(d?.success ? { id, user: d.data.user || null, logs: d.data.logs || [], mod: d.data.mod || [] } : { id, failed: true, user: null, logs: [], mod: [] });
  }, []);
  const open = (id: string) => { sfxTick(); setSelId(id); void loadPane(id); };
  useEffect(() => { if (turn && wanted.current) void (async () => { await loadPane(wanted.current); })(); }, [turn, loadPane]); // 여기서 제재를 걸고 난 뒤
  const sel = selId ? act?.rows.find((r) => r.userId === selId) || null : null;
  const at = sel ? rows.indexOf(sel) : -1;
  const pd = pane && pane.id === selId ? pane : null;
  const moves = pd?.user?.afkMoves ?? sel?.moves ?? 0;
  const sanMoves = pd?.user?.afkSanctionMoves ?? sel?.sanctionMoves ?? 0;
  const heldNow = (pd?.mod || []).filter((m) => m.active);
  const nameOf = (r: ActRow) => r.displayName || r.username || r.userId;

  const runReset = async () => {
    if (!reset || acting) return;
    setActing(true);
    const r = await fetch("/api/admin/sanctions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: reset.userId, action: "resetAfk" }) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setActing(false);
    if (!r?.ok || !d?.success) return toast(d?.error || d?.message || "처리하지 못했습니다.", true);
    const id = reset.userId;
    setReset(null);
    toast(d.message || "이동 횟수를 지웠습니다.");
    setGot((g) => (g?.data ? { ...g, data: { ...g.data, rows: g.data.rows.map((x) => (x.userId === id ? { ...x, moves: 0, sanctionMoves: 0 } : x)) } } : g));
    void loadPane(id);
  };
  const onKey = (e: React.KeyboardEvent<HTMLElement>) => {
    if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const cur = e.target as HTMLElement;
    if (!cur.matches?.(ROW)) return;
    const els = [...e.currentTarget.querySelectorAll<HTMLElement>(ROW)].filter((x) => x.getClientRects().length);
    const next = els[els.indexOf(cur) + (e.key === "ArrowDown" ? 1 : -1)];
    if (!next) return;
    e.preventDefault();
    next.focus();
    if (sel) next.click();
  };
  const rowProps = (r: ActRow) => ({
    "data-afk-row": true, tabIndex: 0, onClick: () => open(r.userId),
    onKeyDown: (e: React.KeyboardEvent) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); open(r.userId); } },
  });

  const periodItems: MenuItem[] = PERIODS.map(([p, l]) => ({ key: p, label: l, on: period === p, onSelect: () => put(p, sort) }));
  const sortItems: MenuItem[] = COLS.map((c) => ({ key: c.k, label: c.l, on: sort === c.k, onSelect: () => put(period, c.k) }));
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="유저 이름" className={SEARCH} />
        <span className="md:hidden"><MenuBtn size="md" width={160} maxH={640} label={pillLabel("정렬", col.l)} active={sort !== "score"} items={sortItems} className={FILTER_PILL} /></span>
        <MenuBtn size="md" width={140} label={pillLabel("기간", PERIODS.find(([p]) => p === period)?.[1] || "")} active={period !== "7d"} items={periodItems} className={FILTER_PILL} />
        {act?.approx && <span className="ml-1 text-[12px] font-bold text-[#8a8a8a]">혼자, 음소거는 근사치</span>}
      </div>

      {!act ? (loading ? <LedgerSkeleton /> : <LedgerEmpty>불러오지 못했습니다.</LedgerEmpty>) : !rows.length ? <LedgerEmpty>{word ? "검색 결과가 없습니다." : "기록이 없습니다."}</LedgerEmpty> : (
        <div className={`@container mt-3.5 transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading || undefined} onKeyDown={onKey}>
          <table className="hidden @xl:table w-full border-separate border-spacing-0 tabular-nums [&_th]:border-b [&_th]:border-[#ededed] [&_td]:border-b [&_td]:border-[#f2f2f2]">
            <thead>
              <tr className="text-[12px]">
                <th className="py-2.5 pl-2 pr-3 text-left font-extrabold text-[#5a5a5a]">유저</th>
                {COLS.map((c) => {
                  const on = sort === c.k;
                  return (
                    <th key={c.k} aria-sort={on ? "descending" : undefined} className={`p-0 text-right last:pr-2 ${c.at || ""}`}>
                      {/* 화살표 자리는 늘 둔다 — 고른 열이 바뀌어도 머리가 밀리지 않게 */}
                      <button type="button" onClick={() => put(period, on ? "score" : c.k)} className={`h-10 pl-2 inline-flex items-center gap-1 whitespace-nowrap font-extrabold outline-none hover:text-[#131313] focus-visible:underline ${on ? "text-[#131313]" : "text-[#5a5a5a]"}`}>
                        {c.l}<svg aria-hidden viewBox="0 0 10 6" className={`w-2 h-[5px] ${on ? "" : "invisible"}`}><path d="M1 .5h8L5 5.5z" fill="currentColor" /></svg>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.userId} {...rowProps(r)} aria-selected={sel === r} className={`cursor-pointer rounded-xl ${sel === r ? "bg-[#f7f7f7] outline outline-1 -outline-offset-1 outline-[#131313] [&>td]:!border-transparent" : "outline-none hover:bg-[#f7f7f7] focus-visible:bg-[#f7f7f7]"}`}>
                  <td className="py-2 pl-2 pr-3 text-left">
                    <b className={`block text-[14px] font-black leading-5 ${WRAP}`}>{nameOf(r)}{r.voiceOff && <span className="ml-1.5 text-[12px] font-extrabold text-[#d01634] whitespace-nowrap">음성 XP 정지</span>}</b>
                    <small className="block min-h-4 text-[11px] font-semibold leading-4 text-[#8a8a8a] [overflow-wrap:anywhere]">{r.username ? `@${r.username}` : ""}</small>
                  </td>
                  {COLS.map((c) => (
                    <td key={c.k} className={`py-2 pl-2 pr-3 last:pr-5 text-right text-[13px] font-bold leading-5 whitespace-nowrap ${c.at || ""}`}>
                      {c.main(r)}<small className="block min-h-4 text-[11px] font-semibold leading-4 text-[#8a8a8a]">{c.sub?.(r) || ""}</small>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {/* 폰 — 이름 · 잠수 이동, 아래 두 줄, 오른쪽에 고른 정렬 값 */}
          <div className="@xl:hidden">
            {rows.map((r) => (
              <div key={r.userId} {...rowProps(r)} role="button" aria-pressed={sel === r} className="flex items-center gap-3 px-2 py-2.5 border-b border-[#f2f2f2] cursor-pointer outline-none focus-visible:bg-[#f7f7f7] active:bg-[#f7f7f7]">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-baseline gap-x-2 text-[14px] font-black"><span className={WRAP}>{nameOf(r)}</span>{r.moves > 0 && <span className="text-[12px] text-[#b45309] tabular-nums">잠수 이동 {num(r.moves)}회</span>}{r.voiceOff && <span className="text-[12px] text-[#d01634]">음성 XP 정지</span>}</p>
                  <p className="mt-0.5 text-[12px] font-bold leading-[1.55] text-[#8a8a8a] tabular-nums break-keep">음성 {dur(r.voiceSec)}, 최장 {dur(r.streakSec)}<br />혼자 {pct(r.aloneRate)}, 음소거 {pct(r.mutedRate)}</p>
                </div>
                <b className="shrink-0 text-[17px] font-black tabular-nums">{sort === "score" || sort === "moves" ? r.score.toFixed(1) : <span className="text-[14px]">{col.main(r)}</span>}</b>
              </div>
            ))}
          </div>
        </div>
      )}

      <DetailPane open={!!sel} onClose={() => { wanted.current = ""; setSelId(""); }} docked dockKey="sanctions-afk" width={440} title={sel ? nameOf(sel) : ""}
        sub={sel ? <span className="tabular-nums">{sel.username && <span className="mr-2">@{sel.username}</span>}{sel.userId}</span> : undefined}
        nav={sel ? { index: at, total: rows.length, onPrev: () => { if (at > 0) open(rows[at - 1].userId); }, onNext: () => { if (at < rows.length - 1) open(rows[at + 1].userId); } } : undefined}
        footer={sel ? (
          <>
            <Btn variant="secondary" className="!h-11" onClick={() => router.push(`/admin/users?userId=${encodeURIComponent(sel.userId)}`)}>유저 조회</Btn>
            <Btn className="!h-11 ml-auto" onClick={() => { sfxTick(); onSanction({ userId: sel.userId, name: nameOf(sel), username: sel.username }); }}>제재하기</Btn>
          </>
        ) : undefined}>
        {sel && (
          <>
            <dl>
              <DefRow k="잠수 이동">
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="mr-auto tabular-nums">{num(moves)}회{sanMoves > 0 && `, 제재 중 ${num(sanMoves)}회`}</span>
                  {moves + sanMoves > 0 && <Btn variant="secondary" size="sm" className="-my-1" disabled={acting} onClick={() => { sfxTick(); setReset({ userId: sel.userId, name: nameOf(sel), line: `전체 ${num(moves)}회, 제재 중 ${num(sanMoves)}회` }); }}>횟수 지우기</Btn>}
                </span>
              </DefRow>
              {(pd?.user?.afkMovedAt || sel.movedAt) && <DefRow k="마지막 이동"><span className="tabular-nums">{dt(pd?.user?.afkMovedAt || sel.movedAt)}</span></DefRow>}
              {heldNow.length > 0 && <DefRow k="제재 중"><span className="flex flex-wrap gap-x-3">{heldNow.map((m) => <span key={m.id} className={KIND_CLS[m.kind]}>{labelOf(m.kind)}</span>)}</span></DefRow>}
              {!!pd?.user?.recentMoves && <DefRow k="24시간 안 이동"><span className="tabular-nums">{num(pd.user.recentMoves)}회</span></DefRow>}
              {pd?.user && (pd.user.voiceOff || pd.user.xpStop || pd.user.recentMoves > 0) && <DefRow k="다음 첫 확인"><span className="tabular-nums">혼자 {pd.user.nextWaitMin}분{pd.user.nextWaitMutedMin != null ? `, 마이크 끔 ${pd.user.nextWaitMutedMin}분` : ""}</span></DefRow>}
              {!!pd?.user?.recentMoves && <DefRow k="응답 시간"><span className="tabular-nums">{pd.user.replyMin}분</span></DefRow>}
            </dl>
            <p className="mt-[18px] mb-1 text-[13px] font-bold text-[#5a5a5a]">활동 {PERIODS.find(([p]) => p === (act?.period || period))?.[1]}</p>
            <div className="grid grid-cols-2 gap-x-6">
              {COLS.filter((c) => c.k !== "moves").map((c) => (
                <p key={c.k} className="flex items-baseline justify-between gap-2 min-h-9 py-2 border-b border-[#f2f2f2] text-[13px] tabular-nums">
                  <span className="shrink-0 font-bold text-[#8a8a8a]">{c.l}</span><span className="text-right font-extrabold break-keep [&_b]:text-[13px] [&_b]:font-extrabold">{c.main(sel)}</span>
                </p>
              ))}
            </div>
            <p className="mt-[18px] mb-1 text-[13px] font-bold text-[#5a5a5a]">이동 기록</p>
            {!pd ? <p className="py-2 text-[13px] font-bold text-[#8a8a8a]">불러오는 중</p>
              : pd.failed ? <Btn variant="secondary" size="sm" className="mt-1" onClick={() => void loadPane(sel.userId)}>다시 불러오기</Btn>
              : !pd.logs.length ? <p className="py-2 text-[13px] font-bold text-[#8a8a8a]">없음</p>
              : pd.logs.map((l) => (
                <p key={l.id} className="flex items-baseline gap-3 py-2 border-b border-[#f2f2f2] text-[13px] font-bold tabular-nums">
                  <span className="shrink-0 w-[84px] text-[#8a8a8a]">{dt(l.at)}</span>
                  <span className={`min-w-0 flex-1 ${WRAP}`}>{l.channelName || "—"}{l.sanctioned && <span className="ml-1.5 text-[12px] font-extrabold text-[#d01634]">제재 중</span>}</span>
                  <span className="shrink-0">{l.waitMin ? `${l.waitMin}분` : "—"}</span>
                </p>
              ))}
          </>
        )}
      </DetailPane>

      <ConfirmDialog open={!!reset} danger busy={acting} title="이동 횟수 지우기" confirmLabel="지우기" onCancel={() => setReset(null)} onConfirm={runReset}
        body={reset ? <><p className="font-bold text-[#131313] break-keep">{reset.name}</p><p className="mt-1 tabular-nums">{reset.line}</p></> : null} />
    </>
  );
}
