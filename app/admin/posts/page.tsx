"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useAdminGuard,
  useMedia,
  AdminPage,
  Toolbar,
  Segmented,
  SearchInput,
  Btn,
  DataTable,
  RowMenu,
  StatusChip,
  ConfirmDialog,
  useToast,
  type Column,
  type MenuItem,
} from "../ui";

/* 📌 2026-12-07 관리 › 콘텐츠 › 글 목록(운영자 "현재 글쓴 것들을 모두 보여주는 목록창이 필요함" → 「새 메뉴 글 목록」).
   쓴 글 전부 — 가린 글 · 예약 글 · 서포터즈 글까지(app/api/admin/posts, 목록 칸만).
   목록 틀: 도구 줄(검색 · 종류 · 상태 · 새 글) → 표. PC 는 줄을 누르면 글쓰기(수정), 폰은 제목을 누르면 수정.
   줄 끝 ⋮ — 보기(글 화면) · 가리기/보이기(되돌리기 토스트) · 삭제(확인 창, 디스코드로 나간 공지는 「디스코드 공지도 지우기」).
   오른쪽 상세 칸은 두지 않는다(운영자 "우측에 뜨는 것 남발" — 한 건을 여러 칸으로 고칠 때만). 고치기는 글쓰기 화면 하나 */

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

const KINDS = ["공지사항", "이벤트", "구인", "대회", "서포터즈"] as const;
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
const stateOf = (r: Row, now: number): State =>
  r.hidden ? "hidden" : r.publishAt && new Date(r.publishAt).getTime() > now ? "scheduled" : "open";
const STATE_LABEL: Record<State, string> = { open: "공개", hidden: "숨김", scheduled: "예약" };

// 한국 시각 — 목록은 날짜, 예약은 날짜 + 시각
const kstParts = (v: string) => {
  const d = new Date(new Date(v).getTime() + 9 * 3600e3);
  const p = (n: number) => String(n).padStart(2, "0");
  return { y: d.getUTCFullYear(), md: `${p(d.getUTCMonth() + 1)}.${p(d.getUTCDate())}`, hm: `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}` };
};
const dayText = (v: string) => { const k = kstParts(v); return `${k.y}.${k.md}`; };
const shownAt = (r: Row) => r.publishAt || r.createdAt;

export default function AdminPostsPage() {
  const { gate } = useAdminGuard();
  const router = useRouter();
  const sp = useSearchParams();
  const isPc = useMedia("(min-width: 768px)");
  const { toast, toastEl } = useToast();

  // 종류 · 상태는 주소가 원본(?kind= · ?state=) — 글을 고치고 뒤로 오면 보던 목록 그대로
  const kindParam = sp.get("kind") || "all";
  const kind = (KINDS as readonly string[]).includes(kindParam) ? kindParam : "all";
  const stateParam = sp.get("state") || "all";
  const state = ["open", "hidden", "scheduled"].includes(stateParam) ? stateParam : "all";
  const setParams = (next: { kind?: string; state?: string }) => {
    const k = next.kind ?? kind;
    const s = next.state ?? state;
    const q = new URLSearchParams();
    if (k !== "all") q.set("kind", k);
    if (s !== "all") q.set("state", s);
    const qs = q.toString();
    router.replace(qs ? `/admin/posts?${qs}` : "/admin/posts", { scroll: false });
  };

  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [now, setNow] = useState(() => Date.now());
  // 디스코드로 나간 공지(봇이 보낸 글이 있다) — 지울 때 「디스코드 공지도 지우기」를 보인다
  const [dcSent, setDcSent] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [del, setDel] = useState<Row | null>(null);
  const [dcAlso, setDcAlso] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/posts", { cache: "no-store" });
      const d = await res.json().catch(() => null);
      if (!res.ok || !d?.success) throw new Error();
      setRows(d.data || []);
      setFailed(false);
      setNow(Date.now());
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
    fetch("/api/admin/notice-discord?list=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setDcSent(new Set((d?.data?.items || []).filter((x: any) => x.hasMessage).map((x: any) => String(x.postId)))))
      .catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);

  // 검색 → 종류 개수 → 종류 → 상태 개수 → 상태
  const q = query.trim().toLowerCase();
  const searched = useMemo(() => (q ? rows.filter((r) => r.title.toLowerCase().includes(q)) : rows), [rows, q]);
  const inKind = useMemo(() => (kind === "all" ? searched : searched.filter((r) => r.category === kind)), [searched, kind]);
  const shown = useMemo(() => (state === "all" ? inKind : inKind.filter((r) => stateOf(r, now) === state)), [inKind, state, now]);
  const kindOptions = [
    { v: "all", l: "전체", n: searched.length },
    ...KINDS.map((k) => ({ v: k, l: k, n: searched.filter((r) => r.category === k).length })),
  ];
  const stateOptions = [
    { v: "all", l: "전체", n: inKind.length },
    ...(["open", "hidden", "scheduled"] as State[]).map((s) => ({ v: s, l: STATE_LABEL[s], n: inKind.filter((r) => stateOf(r, now) === s).length })),
  ];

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
    const withDc = dcAlso && dcSent.has(del._id);
    setDeleting(true);
    try {
      const res = await fetch(`/api/posts/${del._id}${withDc ? "?discord=delete" : ""}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setRows((list) => list.filter((x) => x._id !== del._id));
      toast(withDc ? "글을 삭제하고 디스코드 공지도 지웁니다" : "글을 삭제했습니다");
      setDel(null);
    } catch {
      toast("삭제하지 못했습니다", true);
    } finally {
      setDeleting(false);
    }
  };

  if (gate) return gate;

  const menuOf = (r: Row): MenuItem[] => [
    ...(isPc ? [] : [{ key: "edit", label: "수정", onSelect: () => router.push(editHref(r)) }]),
    { key: "view", label: "글 보기", onSelect: () => router.push(viewHref(r)) },
    { key: "hide", label: r.hidden ? "가리기 풀기" : "가리기", disabled: busyId === r._id, onSelect: () => setHidden(r, !r.hidden) },
    { key: "del", label: "삭제", danger: true, divider: true, onSelect: () => askDelete(r) },
  ];

  const columns: Column<Row>[] = [
    { key: "kind", label: "종류", className: "w-28", render: (r) => <span className="text-[13px] font-bold text-[#5a5a5a] whitespace-nowrap">{r.category}</span> },
    {
      key: "title",
      label: "제목",
      mobile: "title",
      wrap: true,
      sortValue: (r) => r.title,
      render: (r) => (
        <span className="inline-flex items-baseline gap-2 min-w-0">
          {r.isPinned && r.category === "공지사항" && <span className="shrink-0 text-[11px] font-black text-[#e91e3f]">고정</span>}
          {/* 폰은 줄 카드가 단추가 아니라(⋮ 를 두려고) 제목이 수정으로 가는 길 */}
          <Link href={editHref(r)} onClick={(e) => e.stopPropagation()} className="min-w-0 font-bold text-[#131313] break-keep hover:underline underline-offset-2 outline-none focus-visible:underline">{r.title}</Link>
        </span>
      ),
    },
    {
      key: "state",
      label: "상태",
      className: "w-44",
      sortValue: (r) => ["scheduled", "hidden", "open"].indexOf(stateOf(r, now)),
      render: (r) => {
        const s = stateOf(r, now);
        if (s === "scheduled") { const k = kstParts(r.publishAt as string); return <StatusChip tone="info">예약 {k.md} {k.hm}</StatusChip>; }
        return <StatusChip tone={s === "hidden" ? "warn" : "neutral"}>{STATE_LABEL[s]}</StatusChip>;
      },
    },
    {
      key: "date",
      label: "날짜",
      className: "w-32",
      sortValue: (r) => new Date(shownAt(r)).getTime(),
      render: (r) => <span className="text-[13px] text-[#8a8a8a] tabular-nums whitespace-nowrap">{dayText(shownAt(r))}</span>,
    },
    {
      key: "menu",
      label: "",
      align: "right",
      className: "w-12",
      render: (r) => <RowMenu label={`${r.title} 메뉴`} items={menuOf(r)} />,
    },
  ];

  return (
    <AdminPage
      section="콘텐츠"
      title="글 목록"
      actions={<Btn onClick={() => router.push(`/write?category=${encodeURIComponent(kind === "all" ? "공지사항" : kind)}`)}>＋ 새 글</Btn>}
    >
      <Toolbar>
        <SearchInput value={query} onChange={setQuery} placeholder="제목 검색" />
        <Segmented options={kindOptions} value={kind} onChange={(v) => setParams({ kind: v })} />
      </Toolbar>
      <Toolbar>
        <Segmented options={stateOptions} value={state} onChange={(v) => setParams({ state: v })} />
      </Toolbar>

      {loading ? (
        <div className="py-16 text-center text-[13px] text-[#8a8a8a]">불러오는 중…</div>
      ) : failed ? (
        <div className="py-16 text-center text-[13px] text-[#8a8a8a]">
          글 목록을 불러오지 못했습니다.
          <div className="mt-3"><Btn variant="secondary" size="sm" onClick={() => { setLoading(true); load(); }}>다시 불러오기</Btn></div>
        </div>
      ) : (
        <DataTable
          columns={columns}
          rows={shown}
          rowKey={(r) => r._id}
          onRowClick={isPc ? (r) => router.push(editHref(r)) : undefined}
          empty={q ? "검색 결과가 없습니다." : "글이 없습니다."}
        />
      )}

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
              {dcSent.has(del._id) && (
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
