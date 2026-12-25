"use client";

// 📌 관리 › 운영 › 알림 발송(운영자 「이대로 만들기」 — 시안 .claude/mockups/admin-tidy/draft-notify).
//    알림 발송, 유저 조회 「알림」, 괴담회 「홍보 DM」에 흩어져 있던 것을 한 곳으로. 보내는 창은 유저 조회와 같은 것(./NoticeSheet)
//      한 번 보낸 것이 한 줄 — 여러 명 · 서버 전체도 한 줄(GET /api/admin/notices). 맨 위 「보내는 중」은 봇이 한 통씩 보내고 있는 것
//    주소: ?open=send 보내기 창
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { NOTICE_COLOR, NOTICE_TYPES, etaMin } from "@/lib/noticeKinds";
import { RenderFormattedText } from "../../components/FormattedText";
import { AdminPage, Btn, ConfirmDialog, DefRow, DetailPane, sfxTick, useAdminGuard, useToast } from "../ui";
import { AddFab, DayBar, ListBar, ListBody, ListEmpty, ListRow, ListSearch, ListSkeleton, PaneLabel, PeriodMenu, PillMenu, WRAP, dt, monthsOf, navOf, periodSpan, type PeriodV } from "../listParts";
import { useTail } from "../grant/ledgerParts";
import { MoreRow } from "../ledger/bits";
import NoticeSheet from "./NoticeSheet";

// 목록 한 줄 — lib/adminNotices.js. status 가 있으면 단체 발송(ok · bad 는 DM), 없으면 한 명 · 몇 명(read 읽은 수)
type NRow = { id: string; type: string; title: string; at: string; to: string; n: number; read?: number; bad: number; ok?: number; status?: string };
type Detail = {
  id: string; content: string; link: { label: string; url: string } | null; by: string; read: number | null; stoppedBy?: string;
  dm?: { ok: number; bad: number } | null;
  people?: { userId: string; name: string; read: boolean; noDm: boolean }[];
  fails?: { userId: string; name: string; why: string }[];
};
const COLOR = NOTICE_COLOR as Record<string, string>;
const POLL = 8000;
const num = (n: number) => n.toLocaleString("ko-KR");
const isLive = (r: NRow) => r.status === "queued" || r.status === "sending";
const doneOf = (r: NRow) => (r.ok || 0) + r.bad;
const api = async (qs: string, init?: RequestInit) => {
  const r = await fetch(`/api/admin/notices${qs}`, { cache: "no-store", ...init }).catch(() => null);
  const d = await r?.json().catch(() => null);
  return { ok: !!r?.ok && !!d?.success, d, message: d?.message || "서버와 통신 중 오류가 발생했습니다." };
};

export default function NotifyPage() {
  const { isAdmin, gate } = useAdminGuard();
  const { toast, toastEl } = useToast();
  const router = useRouter();
  const wantSend = useSearchParams().get("open") === "send";

  const [sheet, setSheet] = useState(false);
  const [seenSend, setSeenSend] = useState(false);
  if (wantSend !== seenSend) {
    setSeenSend(wantSend);
    if (wantSend) setSheet(true);
  }
  const [query, setQuery] = useState("");
  const [word, setWord] = useState(""); // 입력을 멈추면 찾는다
  const [type, setType] = useState("");
  const [period, setPeriod] = useState<PeriodV>("all");
  const [rows, setRows] = useState<NRow[] | null>(null);
  const [live, setLive] = useState<NRow[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selId, setSelId] = useState("");
  const [details, setDetails] = useState<Record<string, Detail>>({});
  const [erase, setErase] = useState<NRow | null>(null);
  const [halt, setHalt] = useState<NRow | null>(null);
  const [acting, setActing] = useState(false);
  const turn = useRef(0); // 늦게 온 옛 조건의 응답은 버린다

  useEffect(() => { const t = setTimeout(() => setWord(query.trim()), 300); return () => clearTimeout(t); }, [query]);
  const span = periodSpan(period);
  const qs = new URLSearchParams({ ...(word ? { q: word } : {}), ...(type ? { type } : {}), ...(span.since ? { since: span.since } : {}), ...(span.until ? { until: span.until } : {}) }).toString();

  const load = useCallback(async () => {
    const t = ++turn.current;
    const { ok, d } = await api(`?${qs}`);
    if (t !== turn.current) return;
    setFailed(!ok);
    if (!ok) return toast("보낸 알림을 불러오지 못했습니다.", true);
    setRows(d.rows);
    setNext(d.next);
    setLive(d.live || []);
  }, [qs, toast]);
  useEffect(() => { if (isAdmin) void (async () => { await load(); })(); }, [isAdmin, load]);
  const more = async () => {
    if (busy || !next) return;
    const t = turn.current;
    setBusy(true);
    const { ok, d } = await api(`?${qs}&before=${encodeURIComponent(next)}`);
    setBusy(false);
    if (t !== turn.current) return;
    if (!ok) return toast("더 불러오지 못했습니다.", true);
    setRows((l) => { const had = new Set((l || []).map((r) => r.id)); return [...(l || []), ...(d.rows as NRow[]).filter((r) => !had.has(r.id))]; });
    setNext(d.next);
  };
  const tail = useTail(!!next && !busy, more, rows?.length || 0);

  // 보내는 중 — 막대가 저절로 찬다. 다 보낸 것은 아래 목록으로 내려간다
  const polling = live.length > 0;
  const liveNow = useRef(live);
  useEffect(() => { liveNow.current = live; });
  useEffect(() => {
    if (!polling) return;
    const id = setInterval(async () => {
      if (document.hidden) return;
      const { ok, d } = await api("?live=1");
      if (!ok) return;
      const list = d.live as NRow[];
      const gone = liveNow.current.filter((r) => !list.some((x) => x.id === r.id));
      setLive(list);
      if (!gone.length) return;
      setDetails((m) => Object.fromEntries(Object.entries(m).filter(([k]) => !gone.some((g) => g.id === k))));
      void load();
    }, POLL);
    return () => clearInterval(id);
  }, [polling, load]);

  // ── 오른쪽 칸 ──
  const liveShown = live.filter((r) => (!type || r.type === type) && (!word || r.title.toLowerCase().includes(word.toLowerCase()) || r.to.toLowerCase().includes(word.toLowerCase())));
  const shown = [...liveShown, ...(rows || [])];
  const sel = selId ? shown.find((r) => r.id === selId) || null : null;
  const at = sel ? shown.indexOf(sel) : -1;
  const detail = sel ? details[sel.id] : undefined;
  const needId = sel && !detail ? sel.id : "";
  useEffect(() => {
    if (!needId) return;
    let alive = true;
    void api(`?id=${encodeURIComponent(needId)}`).then(({ ok, d, message }) => {
      if (!alive) return;
      if (ok) setDetails((m) => ({ ...m, [needId]: d.data }));
      else { toast(message, true); setSelId(""); }
    });
    return () => { alive = false; };
  }, [needId, toast]);
  const open = (id: string) => { sfxTick(); setSelId(id); };
  const act = async (r: NRow, method: "PATCH" | "DELETE", done: string) => {
    if (acting) return false;
    setActing(true);
    const { ok, message } = method === "DELETE"
      ? await api(`?id=${encodeURIComponent(r.id)}`, { method })
      : await api("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id, action: "stop" }) });
    setActing(false);
    toast(ok ? done : message, !ok);
    if (ok) { setDetails((m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== r.id))); void load(); }
    return ok;
  };
  const closeSheet = () => {
    setSheet(false);
    if (wantSend) window.history.replaceState(null, "", "/admin/notify");
  };

  if (gate || !isAdmin) return gate;
  const months = monthsOf(rows || [], (r) => r.at);
  const row = (r: NRow) => <Row key={r.id} r={r} on={sel?.id === r.id} onOpen={() => open(r.id)} onStop={() => { sfxTick(); setHalt(r); }} />;
  return (
    <AdminPage section="운영" title="알림 발송" actions={<span className="hidden md:inline-flex"><Btn onClick={() => { sfxTick(); setSheet(true); }}>알림 보내기</Btn></span>}>
      <ListBar>
        <ListSearch value={query} onChange={setQuery} placeholder="제목 또는 유저 이름" />
        <PillMenu name="종류" value={type} width={160} options={[{ v: "", l: "전체" }, ...NOTICE_TYPES.map((t) => ({ v: t, l: t }))]} onChange={setType} />
        <PeriodMenu value={period} onChange={(v) => { sfxTick(); setPeriod(v); }} />
      </ListBar>

      {!rows ? (failed ? <ListEmpty>불러오지 못했습니다.</ListEmpty> : <ListSkeleton />) : !shown.length ? <ListEmpty>{word || type || period !== "all" ? "검색 결과가 없습니다." : "보낸 알림이 없습니다."}</ListEmpty> : (
        <ListBody paneOpen={!!sel}>
          {liveShown.length > 0 && <section><DayBar title={`보내는 중 ${liveShown.length}`} />{liveShown.map(row)}</section>}
          {months.map((g, i) => (
            <section key={g.m}>
              {/* 덜 읽은 달은 수를 적지 않는다(읽는 동안 늘어나 보이지 않게) */}
              <DayBar title={g.head} sum={next && i === months.length - 1 ? undefined : `${num(g.items.length)}건`} />
              {g.items.map(row)}
            </section>
          ))}
          {next && <MoreRow tail={tail} busy={busy} onMore={() => void more()} />}
        </ListBody>
      )}

      <DetailPane open={!!sel} onClose={() => setSelId("")} docked dockKey="notify" width={440} title={sel?.title || ""}
        nav={navOf(shown, at, (r) => setSelId(r.id))}
        footer={sel ? (isLive(sel)
          ? <Btn variant="secondary" className="!h-11" onClick={() => { sfxTick(); setHalt(sel); }}>멈추기</Btn>
          : <Btn variant="secondary" className="!h-11" onClick={() => { sfxTick(); setErase(sel); }}>지우기</Btn>) : undefined}>
        {sel && <Body key={sel.id} r={sel} d={detail} onUser={(id) => router.push(`/admin/users?userId=${encodeURIComponent(id)}`)} />}
      </DetailPane>

      <AddFab onClick={() => { sfxTick(); setSheet(true); }}>알림</AddFab>
      {sheet && <NoticeSheet toast={toast} onClose={closeSheet} onDone={() => void load()} />}
      <ConfirmDialog open={!!halt} busy={acting} title="보내기 멈추기" confirmLabel="멈추기" onCancel={() => setHalt(null)} onConfirm={async () => { if (halt && await act(halt, "PATCH", "멈췄습니다.")) setHalt(null); }}
        body={<><p className={`font-bold text-[#131313] ${WRAP}`}>{halt?.title}</p><p className="mt-1">이미 받은 사람은 그대로이고, 이어서 보낼 수 없습니다.</p></>} />
      <ConfirmDialog open={!!erase} danger busy={acting} title="알림 지우기" confirmLabel="지우기" onCancel={() => setErase(null)} onConfirm={async () => { if (erase && await act(erase, "DELETE", "지웠습니다.")) { setErase(null); setSelId(""); } }}
        body={<><p className={`font-bold text-[#131313] ${WRAP}`}>{erase?.title}</p><p className="mt-1">받은 사람의 알림함에서도 지워집니다. 디스코드 DM은 남습니다.</p></>} />
      {toastEl}
    </AdminPage>
  );
}

// ── 한 줄 ──
//    넓으면 종류 · 제목 · 받는 사람 · 읽음과 DM · 보낸 때, 좁으면(폰) 제목 아래로. 보내는 중은 막대와 멈추기
const bads = (n: number) => <span className="block whitespace-nowrap text-[#d01634]">DM 못 보냄 {num(n)}</span>;
function State({ r }: { r: NRow }) {
  if (r.status) return <>{r.status === "stopped" && <span className="block whitespace-nowrap">멈춤</span>}<span className="block whitespace-nowrap">DM 보냄 {num(r.ok || 0)}</span>{r.bad > 0 && bads(r.bad)}</>;
  return <><span className="block whitespace-nowrap">{r.n > 1 ? `읽음 ${num(r.read || 0)}명` : r.read ? "읽음" : "안 읽음"}</span>{r.bad > 0 && (r.n > 1 ? bads(r.bad) : <span className="block whitespace-nowrap text-[#d01634]">DM 못 보냄</span>)}</>;
}
function Row({ r, on, onOpen, onStop }: { r: NRow; on: boolean; onOpen: () => void; onStop: () => void }) {
  const live = isLive(r);
  const done = doneOf(r);
  const part = `${num(done)} / ${r.n ? num(r.n) : "—"}`;
  const bar = <span className="block h-1 rounded-sm bg-[#ededed] overflow-hidden"><span className="block h-full rounded-sm bg-[#131313] transition-[width] duration-500" style={{ width: `${r.n ? Math.min(100, (done / r.n) * 100) : 0}%` }} /></span>;
  const kind = <span className={`font-black ${COLOR[r.type] || ""}`}>{r.type}</span>;
  return (
    <ListRow on={on} onOpen={onOpen} className={live ? "@2xl:min-h-16" : ""}>
      <span className="hidden @2xl:block w-11 shrink-0 text-[13px]">{kind}</span>
      <div className="min-w-0 flex-1">
        <p className={`text-[14px] font-extrabold leading-[1.45] ${WRAP}`}><span className="@2xl:hidden mr-2 text-[13px]">{kind}</span>{r.title}</p>
        <p className={`@2xl:hidden mt-0.5 text-[13px] font-bold text-[#5a5a5a] ${WRAP}`}>{r.to}</p>
        {live
          ? <div className="@2xl:hidden mt-2 flex items-center gap-2.5"><span className="flex-1">{bar}</span><span className="shrink-0 text-[12px] font-black tabular-nums">{r.status === "queued" ? "기다리는 중" : part}</span></div>
          : <div className="@2xl:hidden mt-0.5 flex flex-wrap gap-x-2 text-[12px] font-bold text-[#8a8a8a] tabular-nums"><span>{dt(r.at)}</span><State r={r} /></div>}
      </div>
      {/* 보내는 중은 오른쪽(막대 · 멈추기)이 71px 넓다 — 그만큼 좁혀 받는 사람 줄을 맞춘다 */}
      <span className={`hidden @2xl:block shrink-0 ${live ? "w-[calc(27%-71px)]" : "w-[27%]"} text-[13px] font-bold leading-[1.45] text-[#5a5a5a] ${WRAP}`}>{r.to}</span>
      {live ? (
        <>
          <span className="hidden @2xl:block shrink-0 w-[176px]">
            <span className="mb-1.5 flex justify-between gap-2 text-[12px] font-extrabold text-[#8a8a8a] tabular-nums whitespace-nowrap">
              {r.status === "queued" ? <b className="font-black text-[#131313]">기다리는 중</b> : <><b className="font-black text-[#131313]">{part}</b>약 {etaMin(r.n - done)}분 남음</>}
            </span>
            {bar}
          </span>
          <span className="shrink-0" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}><Btn variant="secondary" size="sm" onClick={onStop}>멈추기</Btn></span>
        </>
      ) : (
        <>
          <span className="hidden @2xl:block shrink-0 w-[92px] text-right text-[12px] font-extrabold leading-normal text-[#5a5a5a] tabular-nums"><State r={r} /></span>
          <span className="hidden @2xl:block shrink-0 min-w-[76px] text-right text-[12px] font-bold text-[#8a8a8a] tabular-nums whitespace-nowrap">{dt(r.at)}</span>
        </>
      )}
    </ListRow>
  );
}

// ── 상세 ──
const SHOW = 10;
function Body({ r, d, onUser }: { r: NRow; d?: Detail; onUser: (id: string) => void }) {
  const [all, setAll] = useState(false);
  // 단체 발송은 못 받은 사람, 몇 명에게 보낸 것은 받은 사람마다 읽었는지
  const list: { userId: string; name: string; side: React.ReactNode }[] = d?.fails
    ? d.fails.map((f) => ({ ...f, side: f.why }))
    : (d?.people || []).map((p) => ({ ...p, side: <>{p.noDm && <span className="mr-2 text-[#d01634]">DM 못 보냄</span>}<span className={p.read ? "text-[#131313]" : ""}>{p.read ? "읽음" : "안 읽음"}</span></> }));
  const dm = r.status ? { ok: r.ok || 0, bad: r.bad } : d?.dm;
  const one = !r.status && r.n === 1;
  return (
    <>
      <dl>
        <DefRow k="종류"><span className={COLOR[r.type]}>{r.type}</span></DefRow>
        <DefRow k="보낸 때"><span className="tabular-nums">{dt(r.at)}</span></DefRow>
        <DefRow k="보낸 사람">{d ? d.by || "기록 없음" : " "}</DefRow>
        <DefRow k="받는 사람">{!r.status && r.n > 1 ? `${num(r.n)}명` : r.to}</DefRow>
        {isLive(r) && <DefRow k="진행"><span className="tabular-nums">{r.status === "queued" ? "기다리는 중" : `${num(doneOf(r))} / ${num(r.n)}, 약 ${etaMin(r.n - doneOf(r))}분 남음`}</span></DefRow>}
        {r.status === "stopped" && <DefRow k="멈춤">{d ? d.stoppedBy || "기록 없음" : " "}</DefRow>}
        {dm && (dm.ok > 0 || dm.bad > 0) && (
          <DefRow k="DM">
            {one ? (dm.bad ? <span className="text-[#d01634]">못 보냄</span> : "보냄")
              : <>{dm.ok > 0 && `${num(dm.ok)}명 보냄`}{dm.ok > 0 && dm.bad > 0 && ", "}{dm.bad > 0 && <span className="text-[#d01634]">{num(dm.bad)}명 못 보냄</span>}</>}
          </DefRow>
        )}
        {d && d.read != null && (one || r.status) && <DefRow k="읽음">{one ? (d.read ? "읽음" : "안 읽음") : `${num(d.read)}명`}</DefRow>}
      </dl>
      <PaneLabel>내용</PaneLabel>
      {d ? <div className={`text-[14px] font-semibold leading-[1.65] ${WRAP}`}><RenderFormattedText text={d.content} /></div> : <div className="h-20 rounded-xl bg-[#f7f7f7] animate-pulse" />}
      {d?.link && <dl className="mt-3.5 border-t border-[#ededed]"><DefRow k="단추">{d.link.label}</DefRow></dl>}
      {list.length > 0 && !one && (
        <>
          <PaneLabel n={list.length}>{d?.fails ? "못 받은 사람" : "받은 사람"}</PaneLabel>
          {(all ? list : list.slice(0, SHOW)).map((p) => (
            <button key={p.userId || p.name} type="button" disabled={!p.userId} onClick={() => onUser(p.userId)} className="w-full min-h-[42px] py-1.5 flex items-center gap-2.5 border-b border-[#f2f2f2] text-left text-[14px] font-extrabold outline-none transition-colors hover:bg-[#f7f7f7] focus-visible:bg-[#f7f7f7]">
              <span className={`min-w-0 flex-1 ${WRAP}`}>{p.name}</span>
              <span className="shrink-0 text-[12px] font-extrabold text-[#8a8a8a]">{p.side}</span>
            </button>
          ))}
          {list.length > SHOW && <button type="button" onClick={() => { sfxTick(); setAll(!all); }} className="h-10 text-[12px] font-bold text-[#5a5a5a] outline-none hover:text-[#131313] focus-visible:underline">{all ? "접기" : `외 ${num(list.length - SHOW)}명 모두 보기`}</button>}
        </>
      )}
    </>
  );
}
