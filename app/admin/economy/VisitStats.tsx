"use client";

// 📌 2026-12-13 통계 › 방문 탭(운영자 "둘 다 모으는데 나만 볼 수 있게") — 사이트 방문자 · 글 조회. 관리자만(app/api/admin/visits)
//    기간 한 줄 → 숫자 4칸(오늘 · 기간 방문자 · 하루 평균 · 글 열람) → 일별 막대(로그인 | 비로그인 쌓기) → 방문한 사람 → 글 조회
//    글 줄을 누르면 그 글을 읽은 사람 칸. 기록은 app/components/SiteTracker.tsx → app/api/track(관리자 계정 · 봇 · 본 도메인 밖은 빼고)
//    날짜 · 시각은 모두 KST

import { useEffect, useState } from "react";
import { Toolbar, Segmented, StatRow, Panel, DataTable, DetailPane, EmptyRow, type Column } from "../ui";

type Period = "7d" | "30d" | "60d";
type Day = { d: string; users: number; anon: number };
type Person = { vid: string; name: string; account: string; days: number; hits: number; last: string | null };
type PostRow = { id: string; title: string; category: string; at: string | null; readers: number; users: number; hits: number; last: string | null };
type Data = {
  period: Period; since: string; start: string | null; today: Day; days: Day[];
  total: { all: number; users: number; anon: number }; people: Person[]; posts: PostRow[];
};
type Reader = { name: string; account: string; logged: boolean; hits: number; first: string | null; last: string | null };

const PERIODS: { v: Period; l: string }[] = [
  { v: "7d", l: "7일" },
  { v: "30d", l: "30일" },
  { v: "60d", l: "60일" },
];
const INK = "#131313";
const SOFT = "#c9c9c9";
const META = "text-[12px] text-[#8a8a8a] tabular-nums";
const KST = 9 * 60 * 60 * 1000;
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const NBSP = " ";

const num = (n: number) => Math.round(n || 0).toLocaleString();
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const dayLabel = (d: string) => `${md(d)} (${WEEK[new Date(`${d}T00:00:00Z`).getUTCDay()]})`;
// "12/13 18:59" (KST)
const at = (iso: string | null) => {
  if (!iso) return "—";
  const k = new Date(new Date(iso).getTime() + KST);
  return `${k.getUTCMonth() + 1}/${k.getUTCDate()} ${String(k.getUTCHours()).padStart(2, "0")}:${String(k.getUTCMinutes()).padStart(2, "0")}`;
};
const ml = (l: string) => <span className="md:hidden">{l} </span>;

// ── 일별 막대 — 하루 한 막대(아래 로그인 · 위 비로그인). 마우스를 올리면 그날 값 ──
function VisitBars({ days }: { days: Day[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = days.length;
  const max = Math.max(1, ...days.map((d) => d.users + d.anon));
  const every = n <= 10 ? 1 : n <= 31 ? 5 : 10;
  const h = (v: number) => (v > 0 ? `max(2px, ${(v / max) * 100}%)` : "0px");
  const hd = hover != null ? days[hover] : null;
  const tipX = hover != null ? ((hover + 0.5) / n) * 100 : 0;
  const tipShift = hover == null ? "" : hover < n / 4 ? "translateX(-12px)" : hover >= (n * 3) / 4 ? "translateX(calc(-100% + 12px))" : "translateX(-50%)";
  return (
    <div className="overflow-x-auto no-bar">
      <div className="relative pt-5" style={{ minWidth: n * 14 }}>
        <span className={`absolute left-0 top-0 ${META}`}>{num(max)}</span>
        <div className="relative h-40 border-b border-[#ededed]">
          <div aria-hidden className="absolute inset-x-0 top-0 border-t border-[#ededed]" />
          <div aria-hidden className="absolute inset-x-0 top-1/2 border-t border-[#ededed]" />
          <div className="absolute inset-0 flex items-end">
            {days.map((d, i) => (
              <div
                key={d.d}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover((x) => (x === i ? null : x))}
                aria-label={`${dayLabel(d.d)} 로그인 ${d.users}명 비로그인 ${d.anon}명`}
                className={`flex-1 min-w-0 h-full flex items-end justify-center px-px transition-colors ${hover === i ? "bg-[#f2f2f2]" : ""}`}
              >
                <span className="flex flex-col justify-end w-full max-w-[18px]" style={{ height: h(d.users + d.anon) }}>
                  <span style={{ flex: d.anon, background: SOFT }} />
                  <span style={{ flex: d.users, background: INK }} />
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="flex mt-1.5">
          {days.map((d, i) => (
            <span key={d.d} className={`flex-1 min-w-0 text-center whitespace-nowrap ${META}`}>{i % every === 0 || i === n - 1 ? md(d.d) : ""}</span>
          ))}
        </div>
        {hd && (
          <div
            role="tooltip"
            className="pointer-events-none absolute top-0 z-10 min-w-[140px] px-3 py-2.5 bg-white border border-[#ededed] shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)] text-[12px]"
            style={{ left: `${tipX}%`, transform: tipShift }}
          >
            <p className="font-black text-[#131313]">{dayLabel(hd.d)}</p>
            <p className="mt-1 flex items-center gap-1.5 text-[#5a5a5a]">
              <span aria-hidden className="w-2 h-2 shrink-0" style={{ background: INK }} />로그인
              <span className="ml-auto pl-3 font-bold text-[#131313] tabular-nums">{num(hd.users)}</span>
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[#5a5a5a]">
              <span aria-hidden className="w-2 h-2 shrink-0" style={{ background: SOFT }} />비로그인
              <span className="ml-auto pl-3 font-bold text-[#131313] tabular-nums">{num(hd.anon)}</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function VisitStats() {
  const [period, setPeriod] = useState<Period>("7d");
  const [shown, setShown] = useState<{ period: Period; data: Data } | null>(null);
  const [failed, setFailed] = useState("");
  const [open, setOpen] = useState<PostRow | null>(null);
  const [readers, setReaders] = useState<{ id: string; rows: Reader[] } | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/admin/visits?period=${period}`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json().catch(() => null);
        if (!r.ok || !d?.success) throw new Error(d?.error || "불러오지 못했습니다.");
        if (alive) { setShown({ period, data: d.data }); setFailed(""); }
      })
      .catch(() => { if (alive) setFailed(period); });
    return () => { alive = false; };
  }, [period]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    fetch(`/api/admin/visits?post=${open.id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (alive && d?.success) setReaders({ id: open.id, rows: d.readers || [] }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [open]);

  const data = shown?.data ?? null;
  const loading = shown?.period !== period && failed !== period;
  const dim = `transition-opacity ${loading ? "opacity-60" : ""}`;
  const t = data?.total;
  const today = data ? data.today.users + data.today.anon : 0;
  const avg = data && data.days.length ? data.days.reduce((s, d) => s + d.users + d.anon, 0) / data.days.length : 0;
  const opens = data ? data.posts.reduce((s, p) => s + p.hits, 0) : 0;
  const readTotal = data ? data.posts.reduce((s, p) => s + p.readers, 0) : 0;
  // 모으기 시작한 때가 기간 시작보다 늦으면 그때부터
  const from = data ? (data.start && data.start > data.since ? data.start : data.since) : null;
  const shownReaders = open && readers?.id === open.id ? readers.rows : null;

  const personCols: Column<Person>[] = [
    {
      key: "name", label: "이름", mobile: "title", sortValue: (p) => p.name,
      render: (p) => (
        <span className="inline-flex items-baseline gap-1.5 min-w-0">
          <span className="font-bold">{p.name || p.account}</span>
          {p.account && p.account !== p.name && <span className={META}>{p.account}</span>}
        </span>
      ),
    },
    { key: "days", label: "방문 일수", align: "right", sortValue: (p) => p.days, render: (p) => <span className="tabular-nums">{ml("방문")}{num(p.days)}일</span> },
    { key: "last", label: "마지막", align: "right", sortValue: (p) => p.last || "", render: (p) => <span className="tabular-nums">{at(p.last)}</span> },
  ];
  const postCols: Column<PostRow>[] = [
    {
      key: "title", label: "글", mobile: "title", wrap: true, sortValue: (p) => p.at || "",
      render: (p) => (
        <span className="min-w-0">
          <span className="font-bold break-keep">{p.title}</span>
          <span className={`ml-1.5 whitespace-nowrap ${META}`}>{p.category}</span>
        </span>
      ),
    },
    { key: "readers", label: "읽은 사람", align: "right", sortValue: (p) => p.readers, render: (p) => <span className="tabular-nums">{ml("읽은 사람")}{num(p.readers)}</span> },
    { key: "hits", label: "열람", align: "right", sortValue: (p) => p.hits, render: (p) => <span className="tabular-nums">{ml("열람")}{num(p.hits)}</span> },
    { key: "last", label: "마지막", align: "right", sortValue: (p) => p.last || "", render: (p) => <span className="tabular-nums">{at(p.last)}</span> },
  ];

  const legend = (
    <span className="inline-flex items-center gap-3 text-[12px] text-[#5a5a5a]">
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className="w-2.5 h-2.5" style={{ background: INK }} />로그인</span>
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className="w-2.5 h-2.5" style={{ background: SOFT }} />비로그인</span>
    </span>
  );

  return (
    <div className="space-y-5">
      <Toolbar className="!mb-0">
        <Segmented options={PERIODS} value={period} onChange={(v) => setPeriod(v as Period)} />
        <span className={`ml-auto ${META}`}>{from ? `${at(from).split(" ")[0]} 부터` : ""}</span>
      </Toolbar>

      <div className={dim}>
        <StatRow
          items={[
            { label: "오늘 방문", value: data ? num(today) : "—", sub: data ? `로그인 ${num(data.today.users)}` : NBSP },
            { label: "기간 방문자", value: t ? num(t.all) : "—", sub: t ? `로그인 ${num(t.users)}` : NBSP },
            { label: "하루 평균", value: data ? num(avg) : "—", sub: NBSP },
            { label: "글 열람", value: data ? num(opens) : "—", sub: data ? `읽은 사람 ${num(readTotal)}` : NBSP },
          ]}
        />
      </div>

      {data ? (
        <div className={`${dim} space-y-5`} aria-busy={loading || undefined}>
          <Panel title="일별" right={legend} flush>
            <div className="p-5">
              <VisitBars days={data.days} />
            </div>
          </Panel>
          {/* 두 표는 위아래로 — 옆에 두면 글 칸을 열었을 때 폭이 모자라 오른쪽 칸이 잘렸다 */}
          <Panel title="방문한 사람" right={<span className={META}>{num(data.people.length)}명</span>} flush>
            <DataTable columns={personCols} rows={data.people} rowKey={(p) => p.vid} empty="없음" className="!rounded-none !border-0" />
          </Panel>
          <Panel title="글 조회" right={<span className={META}>{num(data.posts.length)}개</span>} flush>
            <DataTable
              columns={postCols}
              rows={data.posts}
              rowKey={(p) => p.id}
              onRowClick={(p) => setOpen(p)}
              selectedKey={open?.id ?? null}
              empty="없음"
              className="!rounded-none !border-0"
            />
          </Panel>
        </div>
      ) : (
        <EmptyRow>{loading ? "불러오는 중…" : "불러오지 못했습니다."}</EmptyRow>
      )}

      <DetailPane open={!!open} onClose={() => setOpen(null)} title={open?.title || ""} sub={open ? `읽은 사람 ${num(open.readers)} 열람 ${num(open.hits)}` : undefined}>
        {shownReaders == null ? (
          <EmptyRow>불러오는 중…</EmptyRow>
        ) : shownReaders.length ? (
          <ul className="divide-y divide-[#ededed]">
            {shownReaders.map((r, i) => (
              <li key={i} className="py-3 flex items-baseline gap-2 text-[13px]">
                <span className="min-w-0 break-keep">
                  <span className="font-bold">{r.logged ? r.name || r.account : "비로그인"}</span>
                  {r.logged && r.account && r.account !== r.name && <span className={`ml-1.5 ${META}`}>{r.account}</span>}
                </span>
                <span className={`ml-auto shrink-0 ${META}`}>{num(r.hits)}번</span>
                <span className={`shrink-0 w-[76px] text-right ${META}`}>{at(r.last)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyRow>아직 없음</EmptyRow>
        )}
      </DetailPane>
    </div>
  );
}
