"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { birthText, manAge, parseBirth } from "@/lib/birth";
import { ADMIN_COUNTS_EVENT } from "../adminIndex";
import NoticeSheet from "../notify/NoticeSheet";
import { useAdminGuard, AdminPage, Btn, ConfirmDialog, DefRow, DetailPane, sfxTick, useToast } from "../ui";
import { DayBar, ListBar, ListBody, ListEmpty, ListRow, ListSearch, ListSkeleton, PaneLabel, PillMenu, WRAP, dt, monthsOf, navOf } from "../listParts";

/* 📌 2026-12-24 관리 › 운영 › 구인 지원자(운영자 "1:1 문의랑 지원도 개선해줘") — 유저 구인 화면(/recruit?admin=1)에 얹혀 있던 지원자 카드를 관리자 틀로 옮겼다.
   심사 중은 맨 위에 모으고 판정한 것은 달마다, 줄을 누르면 옆 칸에서 읽고 판정한다. 옛 주소는 next.config.ts 가 여기로 넘긴다.
   합격 · 불합격은 바로 바뀌고 토스트 「되돌리기」 · 「심사 중으로」로 되돌린다. 판정이 본인에게 저절로 가지는 않는다 — 「결과 알리기」가 알림 보내기 창을 연다 */

type App = { _id: string; discordTag: string; userId?: string; position: string; age?: number; birthDate?: string; intro: string; experience?: string; status?: string; createdAt: string };

const WAIT = "심사 중";
const STATES = [WAIT, "합격", "불합격"];
const STATE_CLS: Record<string, string> = { [WAIT]: "text-[#d01634]", 합격: "text-[#0a7d4b]" };
const stateOf = (a: App) => a.status || WAIT; // 비어 있는 옛 문서도 심사 중
const stateCls = (s: string) => STATE_CLS[s] || "text-[#8a8a8a]";
// 생년월일로 받은 지원서는 지금 만 나이, 옛 지원서는 적어 낸 나이 그대로
const ageOf = (a: App) => { const b = parseBirth(a.birthDate); return b ? `만 ${manAge(b)}세` : a.age ? `${a.age}세` : ""; };
const LINK = "font-extrabold whitespace-nowrap outline-none hover:underline focus-visible:underline underline-offset-[3px]";

export default function AdminApplyPage() {
  const { gate } = useAdminGuard();
  const sp = useSearchParams();
  const { toast, toastEl } = useToast();

  // 상태 · 공고 · 연 지원서는 주소가 원본(?state= · ?post= · ?id=)
  const state = sp.get("state") || "";
  const post = sp.get("post") || "";
  const selId = sp.get("id") || "";
  const setParams = (next: { state?: string; post?: string; id?: string }) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ state, post, id: selId, ...next })) if (v) p.set(k, v);
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `/admin/apply?${qs}` : "/admin/apply");
  };

  const [rows, setRows] = useState<App[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<App | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<App | null>(null);

  const load = useCallback(async () => {
    const d = await fetch("/api/user/applies?admin=true", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    const ok = !!d?.success && Array.isArray(d.data);
    if (ok) setRows(d.data);
    setFailed(!ok);
    setLoading(false);
  }, []);
  useEffect(() => { void (async () => { await load(); })(); }, [load]);
  const recount = () => { try { window.dispatchEvent(new Event(ADMIN_COUNTS_EVENT)); } catch {} }; // 왼쪽 메뉴 숫자

  // 검색 → 공고 → 상태
  const q = query.trim().toLowerCase();
  const pool = useMemo(() => (q ? rows.filter((r) => [r.discordTag, r.userId, r.position, r.intro, r.experience].some((v) => String(v || "").toLowerCase().includes(q))) : rows), [rows, q]);
  const posts = useMemo(() => [...new Set(rows.map((r) => r.position).filter(Boolean))], [rows]);
  const states = useMemo(() => [...STATES, ...new Set(rows.map(stateOf).filter((s) => !STATES.includes(s)))], [rows]);
  const inPost = post ? pool.filter((r) => r.position === post) : pool;
  const shown = state ? inPost.filter((r) => stateOf(r) === state) : inPost;
  const waits = shown.filter((r) => stateOf(r) === WAIT);
  const done = shown.filter((r) => stateOf(r) !== WAIT);
  const order = [...waits, ...done];
  const sel = selId ? order.find((r) => r._id === selId) || null : null;
  const pick = (r: App) => { if (r._id === selId) return; sfxTick(); setParams({ id: r._id }); };

  const setStatus = async (a: App, status: string, undo = true) => {
    if (busy) return;
    setBusy(true);
    const r = await fetch("/api/user/applies", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: a._id, status }) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok || !d?.success) return toast("바꾸지 못했습니다", true);
    // 그 사이 본인이 취소했으면 문서가 없다
    if (!d.data) { toast("이미 취소된 지원서입니다", true); void load(); return; }
    setRows((list) => list.map((x) => (x._id === a._id ? { ...x, status } : x)));
    recount();
    const before = stateOf(a);
    toast(status === WAIT ? "심사 중으로 되돌렸습니다" : `${status} 처리했습니다`, false, undo ? { action: { label: "되돌리기", onClick: () => void setStatus({ ...a, status }, before, false) } } : undefined);
  };
  const runDelete = async () => {
    if (!del) return;
    setDeleting(true);
    const r = await fetch(`/api/user/applies?id=${del._id}`, { method: "DELETE" }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setDeleting(false);
    if (!r?.ok && r?.status !== 404) return toast(d?.error || "삭제하지 못했습니다", true);
    setRows((list) => list.filter((x) => x._id !== del._id));
    if (selId === del._id) setParams({ id: "" });
    setDel(null);
    recount();
    toast("지원서를 삭제했습니다");
  };

  if (gate) return gate;

  const row = (r: App) => {
    const s = stateOf(r);
    return (
      <ListRow key={r._id} on={sel?._id === r._id} onOpen={() => pick(r)}>
        <span className={`hidden @2xl:block w-[160px] shrink-0 text-[14px] font-black leading-normal ${WRAP}`}>{r.discordTag}</span>
        <div className="min-w-0 flex-1">
          <p className="@2xl:hidden mb-0.5 flex flex-wrap items-baseline gap-x-2 text-[12px] font-bold text-[#8a8a8a] tabular-nums">
            <b className={`text-[14px] font-black text-[#131313] ${WRAP}`}>{r.discordTag}</b>
            <span>{ageOf(r)}</span>
            <span>{dt(r.createdAt)}</span>
            {s !== WAIT && <b className={`font-extrabold ${stateCls(s)}`}>{s}</b>}
          </p>
          <p className={`text-[14px] font-bold leading-normal text-[#5a5a5a] ${WRAP}`}>{r.position}</p>
        </div>
        <span className="hidden @2xl:block w-[64px] shrink-0 text-right text-[13px] font-bold text-[#5a5a5a] tabular-nums whitespace-nowrap">{ageOf(r)}</span>
        <span className={`hidden @2xl:block w-[60px] shrink-0 text-right text-[12px] font-extrabold ${stateCls(s)}`}>{s === WAIT ? "" : s}</span>
        <span className="hidden @2xl:block w-[92px] shrink-0 text-right text-[12px] font-bold text-[#8a8a8a] tabular-nums whitespace-nowrap">{dt(r.createdAt)}</span>
      </ListRow>
    );
  };

  const s = sel ? stateOf(sel) : WAIT;
  const others = sel && sel.userId ? rows.filter((r) => r.userId === sel.userId && r._id !== sel._id) : [];

  return (
    <AdminPage section="운영" title="구인 지원자">
      <ListBar>
        <ListSearch value={query} onChange={setQuery} placeholder="이름, 내용" />
        <PillMenu name="상태" width={180} value={state} onChange={(v) => setParams({ state: v })}
          options={[{ v: "", l: "전체" }, ...states.map((x) => ({ v: x, l: x, n: inPost.filter((r) => stateOf(r) === x).length }))]} />
        <PillMenu name="공고" width={300} value={post} onChange={(v) => setParams({ post: v })}
          options={[{ v: "", l: "전체" }, ...posts.map((x) => ({ v: x, l: x, n: pool.filter((r) => r.position === x).length }))]} />
      </ListBar>

      {loading ? <ListSkeleton /> : failed ? (
        <ListEmpty>
          지원서를 불러오지 못했습니다.
          <span className="mt-3 block"><Btn variant="secondary" size="sm" onClick={() => { setLoading(true); void load(); }}>다시 불러오기</Btn></span>
        </ListEmpty>
      ) : !shown.length ? <ListEmpty>{q || post || state ? "검색 결과가 없습니다." : "들어온 지원서가 없습니다."}</ListEmpty> : (
        <ListBody paneOpen={!!sel}>
          {waits.length > 0 && <section><DayBar bad title={`심사 중 ${waits.length}`} />{waits.map(row)}</section>}
          {monthsOf(done, (r) => r.createdAt).map((g) => <section key={g.m}><DayBar title={g.head} sum={`${g.items.length}건`} />{g.items.map(row)}</section>)}
        </ListBody>
      )}

      <DetailPane open={!!sel} onClose={() => setParams({ id: "" })} docked dockKey="apply" width={480} title={sel?.discordTag || ""}
        nav={sel ? navOf(order, order.indexOf(sel), pick) : undefined}
        footer={sel ? (
          <>
            <Btn variant="ghost" className="!h-11" onClick={() => { sfxTick(); setDel(sel); }} disabled={busy}>삭제</Btn>
            <span className="ml-auto flex items-center gap-2">
              {s === WAIT ? (
                <>
                  <Btn variant="secondary" className="!h-11" onClick={() => void setStatus(sel, "불합격")} disabled={busy}>불합격</Btn>
                  <Btn className="!h-11" onClick={() => void setStatus(sel, "합격")} disabled={busy}>합격</Btn>
                </>
              ) : (
                <>
                  <Btn variant="secondary" className="!h-11" onClick={() => void setStatus(sel, WAIT)} disabled={busy}>심사 중으로</Btn>
                  {sel.userId && <Btn className="!h-11" onClick={() => { sfxTick(); setNotice(sel); }} disabled={busy}>결과 알리기</Btn>}
                </>
              )}
            </span>
          </>
        ) : undefined}>
        {sel && (
          <>
            <dl>
              <DefRow k="상태">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className={stateCls(s)}>{s}</span>
                  {sel.userId && <Link href={`/admin/users?userId=${encodeURIComponent(sel.userId)}`} className={LINK}>유저 조회 ›</Link>}
                </span>
              </DefRow>
              <DefRow k="공고"><span className={WRAP}>{sel.position}</span></DefRow>
              {parseBirth(sel.birthDate)
                ? <DefRow k="생년월일"><span className="tabular-nums">{birthText(sel.birthDate)}<span className="ml-2 text-[#5a5a5a] whitespace-nowrap">{ageOf(sel)}</span></span></DefRow>
                : ageOf(sel) && <DefRow k="나이"><span className="tabular-nums">{ageOf(sel)}</span></DefRow>}
              <DefRow k="지원한 때"><span className="tabular-nums">{dt(sel.createdAt)}</span></DefRow>
            </dl>
            <PaneLabel>자기소개 및 포부</PaneLabel>
            <p className={`text-[14px] font-bold leading-relaxed whitespace-pre-wrap ${WRAP}`}>{sel.intro}</p>
            {sel.experience && (
              <>
                <PaneLabel>관련 경험</PaneLabel>
                <p className={`text-[14px] font-bold leading-relaxed whitespace-pre-wrap ${WRAP}`}>{sel.experience}</p>
              </>
            )}
            {others.length > 0 && (
              <>
                <PaneLabel n={others.length}>이 유저의 다른 지원</PaneLabel>
                <div className="border-t border-[#ededed]">
                  {others.map((r) => (
                    <button key={r._id} type="button" onClick={() => { sfxTick(); setQuery(""); setParams({ id: r._id, state: "", post: "" }); }}
                      className="w-full min-h-11 py-2 flex items-baseline gap-3 border-b border-[#ededed] text-left text-[13px] outline-none transition-colors hover:bg-[#f7f7f7] focus-visible:bg-[#f7f7f7]">
                      <span className={`min-w-0 flex-1 font-bold ${WRAP}`}>{r.position}</span>
                      <b className={`shrink-0 text-[12px] font-extrabold ${stateCls(stateOf(r))}`}>{stateOf(r)}</b>
                      <span className="shrink-0 text-[12px] font-bold text-[#8a8a8a] tabular-nums">{dt(r.createdAt, false)}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </DetailPane>

      {notice && (
        <NoticeSheet fixed={{ userId: notice.userId || "", name: notice.discordTag }} toast={toast} onClose={() => setNotice(null)} onDone={() => {}}
          init={{ type: stateOf(notice) === "합격" ? "축하" : "안내", title: `${notice.position} 지원 결과`.slice(0, 100), label: "지원 내역 보기", url: "/profile/recruit" }} />
      )}
      <ConfirmDialog open={!!del} title="지원서를 삭제할까요?" danger busy={deleting} confirmLabel="삭제"
        body={del && (
          <>
            <p className="font-bold text-[#131313] break-keep">{del.discordTag}</p>
            <p className="mt-1">지원자의 지원 내역에서도 사라지고 되돌릴 수 없습니다.</p>
          </>
        )}
        onConfirm={() => void runDelete()} onCancel={() => { if (!deleting) setDel(null); }} />
      {toastEl}
    </AdminPage>
  );
}
