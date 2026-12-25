"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { RenderFormattedText } from "../../components/FormattedText";
import { useAdminGuard, AdminPage, Btn, RowMenu, ConfirmDialog, DefRow, DetailPane, Switch, useToast, sfxTick, type MenuItem } from "../ui";
import {
  AddFab, DayBar, ListBar, ListBody, ListEmpty, ListRow, ListSearch, ListSkeleton, PaneLabel, PeriodMenu, PillMenu, WRAP,
  dt, monthsOf, msOf, navOf, periodSpan, type PeriodV,
} from "../listParts";

/* 📌 2026-12-07 관리 › 콘텐츠 › 글 목록(운영자 "현재 글쓴 것들을 모두 보여주는 목록창이 필요함" → 「새 메뉴 글 목록」).
   쓴 글 전부 — 가린 글 · 예약 글 · 서포터즈 글까지(app/api/admin/posts, 목록 칸만).
   📌 2026-12-24 알림 발송과 같은 틀로(운영자 "알림 발송 시안처럼") — 탭 두 줄 → 거르기 알약, 표 → 달마다 묶은 줄(예약은 맨 위), 줄을 누르면 옆 칸.
      옆 칸: 종류 · 올린 때 · 디스코드 공지 · 공개 스위치 · 배너 · 내용 · 수정. 글 내용은 줄을 연 뒤 그 글만 읽는다
   줄 끝 ⋮ — 수정 · 보기 · 가리기/보이기(되돌리기 토스트) · 삭제(확인 창, 디스코드로 나간 공지는 「디스코드 공지도 지우기」). 고치기는 글쓰기 화면 하나 */

type Row = {
  _id: string;
  title: string;
  category: string;
  recruitSubCategory?: string;
  hidden?: boolean;
  publishAt?: string | null;
  createdAt: string;
  isPinned?: boolean;
};
type Body = { content: string; banner: string };
type Dc = { hasMessage: boolean; error: string };

const KINDS = ["공지사항", "이벤트", "구인", "대회", "서포터즈"] as const;
const KIND_CLS: Record<string, string> = { 공지사항: "text-[#1f6fb2]", 이벤트: "text-[#d01634]", 구인: "text-[#7a3ea8]", 대회: "text-[#0a7d4b]", 서포터즈: "text-[#9a6a00]" };
// 글 화면 주소 — 종류마다 다르다
const VIEW_PATH: Record<string, string> = {
  공지사항: "/notice",
  이벤트: "/event",
  구인: "/recruit",
  대회: "/tournament",
  서포터즈: "/supporters/notice",
};
const viewHref = (r: Row) => `${VIEW_PATH[r.category] || "/notice"}/${r._id}`;
const editHref = (r: Row) => `/write?id=${r._id}`;

type State = "open" | "hidden" | "scheduled";
const stateOf = (r: Row, now: number): State => (r.hidden ? "hidden" : msOf(r.publishAt) > now ? "scheduled" : "open");
const STATE_LABEL: Record<State, string> = { open: "공개", hidden: "숨김", scheduled: "예약" };
const STATE_CLS: Record<State, string> = { open: "text-[#8a8a8a]", hidden: "text-[#d01634]", scheduled: "text-[#1f6fb2]" };
const shownAt = (r: Row) => r.publishAt || r.createdAt;

export default function AdminPostsPage() {
  const { gate } = useAdminGuard();
  const router = useRouter();
  const sp = useSearchParams();
  const { toast, toastEl } = useToast();

  // 종류 · 상태 · 연 글은 주소가 원본(?kind= · ?state= · ?id=) — 글을 고치고 뒤로 오면 보던 목록 그대로
  const kindParam = sp.get("kind") || "";
  const kind = (KINDS as readonly string[]).includes(kindParam) ? kindParam : "";
  const stateParam = sp.get("state") || "";
  const state = ["open", "hidden", "scheduled"].includes(stateParam) ? stateParam : "";
  const selId = sp.get("id") || "";
  const setParams = (next: { kind?: string; state?: string; id?: string }) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ kind, state, id: selId, ...next })) if (v) q.set(k, v);
    const qs = q.toString();
    window.history.replaceState(null, "", qs ? `/admin/posts?${qs}` : "/admin/posts");
  };

  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState<PeriodV>("all");
  const [now, setNow] = useState(() => Date.now());
  // 디스코드로 나간 공지(봇이 보낸 글이 있다) — 지울 때 「디스코드 공지도 지우기」를 보인다
  const [dc, setDc] = useState<Map<string, Dc>>(new Map());
  const [bodies, setBodies] = useState<Record<string, Body | null>>({}); // null = 못 읽음
  const [busyId, setBusyId] = useState<string | null>(null);
  const [del, setDel] = useState<Row | null>(null);
  const [dcAlso, setDcAlso] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/posts", { cache: "no-store" });
      const d = await res.json().catch(() => null);
      if (!res.ok || !d?.success) throw new Error();
      setRows([...((d.data || []) as Row[])].sort((a, b) => msOf(shownAt(b)) - msOf(shownAt(a))));
      setFailed(false);
      setNow(Date.now());
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
    fetch("/api/admin/notice-discord?list=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setDc(new Map((d?.data?.items || []).map((x: { postId: string; hasMessage: boolean; error: string }) => [String(x.postId), { hasMessage: !!x.hasMessage, error: x.error || "" }]))))
      .catch(() => {});
  }, []);
  useEffect(() => { void (async () => { await load(); })(); }, [load]);

  // 연 글의 내용 — 그 글만, 한 번만
  useEffect(() => {
    if (!selId || bodies[selId] !== undefined) return;
    let off = false;
    fetch(`/api/posts/${selId}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (!off) setBodies((b) => ({ ...b, [selId]: d?.success ? { content: d.data?.content || d.data?.recruitIntro || "", banner: d.data?.bannerUrl || "" } : null })); })
      .catch(() => { if (!off) setBodies((b) => ({ ...b, [selId]: null })); });
    return () => { off = true; };
  }, [selId, bodies]);

  // 검색 · 기간 → 종류 → 상태
  const q = query.trim().toLowerCase();
  const pool = useMemo(() => {
    const span = periodSpan(period);
    const from = span.since ? msOf(span.since) : -Infinity;
    const to = span.until ? msOf(span.until) : Infinity;
    return rows.filter((r) => (!q || r.title.toLowerCase().includes(q)) && msOf(shownAt(r)) >= from && msOf(shownAt(r)) < to);
  }, [rows, q, period]);
  const inKind = kind ? pool.filter((r) => r.category === kind) : pool;
  const shown = state ? inKind.filter((r) => stateOf(r, now) === state) : inKind;
  const reserved = shown.filter((r) => stateOf(r, now) === "scheduled");
  const rest = shown.filter((r) => stateOf(r, now) !== "scheduled");
  const order = [...reserved, ...rest];
  const sel = selId ? order.find((r) => r._id === selId) || null : null;
  const open = (r: Row) => { sfxTick(); setParams({ id: r._id }); };

  // 가리기 · 보이기 — 글 API 에 hidden 한 칸만. 토스트 「되돌리기」로 바로 되돌린다
  const setHidden = async (r: Row, hidden: boolean, undo = true) => {
    setBusyId(r._id);
    try {
      const res = await fetch(`/api/posts/${r._id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hidden }) });
      if (!res.ok) throw new Error();
      setRows((list) => list.map((x) => (x._id === r._id ? { ...x, hidden } : x)));
      toast(hidden ? "글을 가렸습니다" : "글을 공개했습니다", false, undo ? { action: { label: "되돌리기", onClick: () => setHidden({ ...r, hidden }, !hidden, false) } } : undefined);
    } catch {
      toast("바꾸지 못했습니다", true);
    } finally {
      setBusyId(null);
    }
  };

  const askDelete = (r: Row) => { setDcAlso(false); setDel(r); };
  const runDelete = async () => {
    if (!del) return;
    const withDc = dcAlso && !!dc.get(del._id)?.hasMessage;
    setDeleting(true);
    try {
      const res = await fetch(`/api/posts/${del._id}${withDc ? "?discord=delete" : ""}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setRows((list) => list.filter((x) => x._id !== del._id));
      if (selId === del._id) setParams({ id: "" });
      toast(withDc ? "글을 삭제하고 디스코드 공지도 지웁니다" : "글을 삭제했습니다");
      setDel(null);
    } catch {
      toast("삭제하지 못했습니다", true);
    } finally {
      setDeleting(false);
    }
  };

  if (gate) return gate;

  const write = () => router.push(`/write?category=${encodeURIComponent(kind || "공지사항")}`);
  const menuOf = (r: Row): MenuItem[] => [
    { key: "edit", label: "수정", onSelect: () => router.push(editHref(r)) },
    { key: "view", label: "글 보기", onSelect: () => router.push(viewHref(r)) },
    { key: "hide", label: r.hidden ? "가리기 풀기" : "가리기", disabled: busyId === r._id, onSelect: () => setHidden(r, !r.hidden) },
    { key: "del", label: "삭제", danger: true, divider: true, onSelect: () => askDelete(r) },
  ];
  const row = (r: Row) => {
    const s = stateOf(r, now);
    const pin = r.isPinned && r.category === "공지사항" && <span className="ml-2 text-[12px] font-black text-[#e91e3f] whitespace-nowrap">고정</span>;
    return (
      <ListRow key={r._id} on={sel?._id === r._id} onOpen={() => open(r)}>
        <span className={`hidden @2xl:block w-[72px] shrink-0 text-[13px] font-black ${KIND_CLS[r.category] || ""}`}>{r.category}</span>
        <div className="min-w-0 flex-1">
          <p className="@2xl:hidden mb-0.5 flex flex-wrap items-baseline gap-x-2 text-[12px] font-bold text-[#8a8a8a] tabular-nums">
            <b className={`text-[13px] font-black ${KIND_CLS[r.category] || ""}`}>{r.category}</b>
            <span>{dt(shownAt(r), s === "scheduled")}</span>
            {s !== "open" && <b className={`font-black ${STATE_CLS[s]}`}>{STATE_LABEL[s]}</b>}
          </p>
          <p className={`text-[14px] font-extrabold leading-normal ${WRAP}`}>{r.title}{pin}</p>
        </div>
        <span className={`hidden @2xl:block w-12 shrink-0 text-right text-[12px] font-extrabold ${STATE_CLS[s]}`}>{s === "open" ? "" : STATE_LABEL[s]}</span>
        <span className="hidden @2xl:block w-[92px] shrink-0 text-right text-[12px] font-bold text-[#8a8a8a] tabular-nums whitespace-nowrap">{dt(shownAt(r))}</span>
        <RowMenu label={`${r.title} 메뉴`} items={menuOf(r)} />
      </ListRow>
    );
  };

  const count = (list: Row[], k: string) => list.filter((r) => r.category === k).length;
  const filtered = !!(q || kind || state || period !== "all");
  const selState = sel ? stateOf(sel, now) : "open";
  const selDc = sel ? dc.get(sel._id) : undefined;
  const body = sel ? bodies[sel._id] : undefined;

  return (
    <AdminPage section="콘텐츠" title="글 목록" actions={<span className="hidden md:inline-flex"><Btn onClick={write}>새 글</Btn></span>}>
      <ListBar>
        <ListSearch value={query} onChange={setQuery} placeholder="제목" />
        <PillMenu name="종류" value={kind} onChange={(v) => setParams({ kind: v })} options={[{ v: "", l: "전체" }, ...KINDS.map((k) => ({ v: k, l: k, n: count(pool, k) }))]} />
        <PillMenu name="상태" value={state} width={180} onChange={(v) => setParams({ state: v })}
          options={[{ v: "", l: "전체" }, ...(["open", "hidden", "scheduled"] as State[]).map((s) => ({ v: s, l: STATE_LABEL[s], n: inKind.filter((r) => stateOf(r, now) === s).length }))]} />
        <PeriodMenu value={period} onChange={(v) => { sfxTick(); setPeriod(v); }} />
      </ListBar>

      {loading ? <ListSkeleton /> : failed ? (
        <ListEmpty>
          글 목록을 불러오지 못했습니다.
          <span className="mt-3 block"><Btn variant="secondary" size="sm" onClick={() => { setLoading(true); load(); }}>다시 불러오기</Btn></span>
        </ListEmpty>
      ) : !shown.length ? <ListEmpty>{filtered ? "검색 결과가 없습니다." : "글이 없습니다."}</ListEmpty> : (
        <ListBody paneOpen={!!sel}>
          {reserved.length > 0 && <section><DayBar title={`예약 ${reserved.length}`} />{reserved.map(row)}</section>}
          {monthsOf(rest, shownAt).map((g) => <section key={g.m}><DayBar title={g.head} sum={`${g.items.length}건`} />{g.items.map(row)}</section>)}
        </ListBody>
      )}
      <AddFab onClick={write}>새 글</AddFab>

      <DetailPane open={!!sel} onClose={() => setParams({ id: "" })} docked dockKey="posts" width={440} title={sel?.title || ""}
        nav={sel ? navOf(order, order.indexOf(sel), (r) => setParams({ id: r._id })) : undefined}
        footer={sel ? (
          <>
            <Btn variant="ghost" className="!h-11" onClick={() => askDelete(sel)}>삭제</Btn>
            <span className="ml-auto flex items-center gap-2">
              <Btn variant="secondary" className="!h-11" onClick={() => router.push(viewHref(sel))}>글 보기</Btn>
              <Btn className="!h-11" onClick={() => router.push(editHref(sel))}>수정</Btn>
            </span>
          </>
        ) : undefined}>
        {sel && (
          <>
            <dl>
              <DefRow k="종류"><span className={KIND_CLS[sel.category] || ""}>{sel.category}</span>{sel.isPinned && sel.category === "공지사항" && <span className="ml-2 text-[#e91e3f]">고정</span>}</DefRow>
              <DefRow k={selState === "scheduled" ? "올릴 때" : "올린 때"}><span className="tabular-nums">{dt(shownAt(sel))}</span></DefRow>
              {selDc && (selDc.hasMessage || selDc.error) && <DefRow k="디스코드 공지">{selDc.error ? <span className="text-[#d01634]">보내지 못함</span> : "보냄"}</DefRow>}
            </dl>
            <div className="min-h-12 flex items-center justify-between gap-3 border-y border-[#ededed] text-[14px] font-extrabold">
              <span aria-hidden>공개{selState === "scheduled" && <span className="ml-2 text-[13px] text-[#1f6fb2]">예약</span>}</span>
              <Switch on={!sel.hidden} disabled={busyId === sel._id} onChange={(v) => { sfxTick(); void setHidden(sel, !v); }} label="공개" />
            </div>
            <PaneLabel>내용</PaneLabel>
            {body === undefined ? <div aria-busy="true" className="h-32 rounded-xl bg-[#f7f7f7] animate-pulse" />
              : body === null ? <p className="text-[13px] font-bold text-[#8a8a8a]">내용을 불러오지 못했습니다.</p>
              : (
                // 앞부분만 — 긴 글은 아래가 옅어지고, 전체는 「글 보기」
                <div className="relative max-h-[420px] overflow-hidden rounded-xl border border-[#ededed] p-4 text-[13px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {body.banner && <img src={body.banner} alt="" className="block w-full h-auto mb-4 rounded-lg" />}
                  {body.content ? <RenderFormattedText text={body.content} /> : !body.banner && <p className="font-bold text-[#8a8a8a]">본문이 없는 글입니다.</p>}
                  <span aria-hidden className="pointer-events-none absolute inset-x-0 top-[372px] h-12 bg-[linear-gradient(rgba(255,255,255,0),#fff)]" />
                </div>
              )}
          </>
        )}
      </DetailPane>

      <ConfirmDialog
        open={!!del}
        title="글을 삭제할까요?"
        danger
        busy={deleting}
        confirmLabel="삭제"
        body={
          del && (
            <>
              <p className="font-bold text-[#131313] break-keep">{del.title}</p>
              <p className="mt-1">되돌릴 수 없습니다.</p>
              {dc.get(del._id)?.hasMessage && (
                <label className="mt-3 flex items-center gap-2 text-[13px] font-bold text-[#131313] cursor-pointer select-none">
                  <input type="checkbox" checked={dcAlso} onChange={(e) => setDcAlso(e.target.checked)} className="w-4 h-4 accent-[#e91e3f]" />
                  디스코드 공지도 지우기
                </label>
              )}
            </>
          )
        }
        onConfirm={runDelete}
        onCancel={() => { if (!deleting) setDel(null); }}
      />
      {toastEl}
    </AdminPage>
  );
}
