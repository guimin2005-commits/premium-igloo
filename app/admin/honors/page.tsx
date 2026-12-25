"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { parseIds, useDiscordProfiles } from "../../components/DiscordIds";
import { useAdminGuard, AdminPage, AdminTabs, Btn, ConfirmDialog, DefRow, DetailPane, useToast, sfxTick } from "../ui";
import { AddFab, DayBar, ListBar, ListBody, ListEmpty, ListRow, ListSearch, ListSkeleton, PaneLabel, PillMenu, WRAP, navOf } from "../listParts";
import HonorSheet, { EMPTY_HONOR, type HonorForm } from "./HonorSheet";
import { HONOR_CATEGORIES, yearsOf } from "@/lib/honors";
import { statusOf } from "@/lib/tournamentPhase";

/* 📌 명예의 전당 관리 — 등재 · 수정 · 삭제를 이 한 곳에서. 탭은 주소가 원본(?tab=tournament · &missing=1 · ?new=1 은 새 기록 창을 연다)
   📌 2026-12-24 알림 발송과 같은 틀로(운영자 "알림 발송 시안처럼") — 머리 검은 단추 「기록 추가」, 해마다 묶은 줄, 줄을 누르면 옆 칸(보기),
      쓰기는 창 하나(HonorSheet — 오른쪽에 공개 화면에서 보이는 모습). 우승자를 적지 않은 대회는 맨 위에 모은다 */

type Row = HonorForm & { game?: string; prize?: string };
const BASE = "/admin/honors";
const TABS = [{ id: "manual", short: "수동 기록" }, { id: "tournament", short: "대회 우승" }];
const CAT_CLS: Record<string, string> = { "SYSTEM : LEVEL": "text-[#1f6fb2]", 대회: "text-[#0a7d4b]", 이벤트: "text-[#d01634]" };

export default function AdminHonorsPage() {
  // 화면 가리기 전용 — 실제 방어는 /api/honors 가 서버에서 한 번 더 한다
  const { gate } = useAdminGuard();
  const router = useRouter();
  const sp = useSearchParams();
  const tab: "manual" | "tournament" = sp.get("tab") === "tournament" ? "tournament" : "manual";
  const missingOnly = tab === "tournament" && sp.get("missing") === "1";
  const wantNew = sp.get("new") === "1";
  const { toast, toastEl } = useToast();
  const { profiles, load } = useDiscordProfiles();

  const [honors, setHonors] = useState<Row[]>([]);
  const [tours, setTours] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("");
  const [selId, setSelId] = useState("");
  const [form, setForm] = useState<HonorForm | null>(null);
  const [del, setDel] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);

  // ?new=1 — 창을 열고 주소에서 지운다(새로고침에 또 열리지 않고, 같은 바로가기를 다시 누르면 또 열린다). 렌더 중 조정
  const [seenNew, setSeenNew] = useState(false);
  if (seenNew !== wantNew) { setSeenNew(wantNew); if (wantNew) setForm({ ...EMPTY_HONOR }); }
  useEffect(() => { if (wantNew) router.replace(BASE, { scroll: false }); }, [wantNew, router]);

  const fetchAll = useCallback(async () => {
    const read = (u: string) => fetch(u, { cache: "no-store" }).then((r) => r.json()).then((d) => (Array.isArray(d?.data) ? d.data : [])).catch(() => []);
    const [hn, tn] = await Promise.all([read("/api/honors"), read("/api/posts?category=대회&all=1")]);
    const h: Row[] = hn.map((x: Partial<HonorForm> & { _id: string }) => ({
      _id: x._id, source: "manual", category: x.category || "기타", title: x.title || "", winner: x.winner || "",
      winnerId: x.winnerId || "", detail: x.detail || "", dateLabel: x.dateLabel || "", createdAt: x.createdAt,
    }));
    const t: Row[] = tn.filter((p: { _id: string }) => statusOf(p) === "종료됨").map((p: Record<string, string>) => ({
      _id: p._id, source: "tournament", category: "대회", title: p.title || "", winner: p.tournamentWinner || "", winnerId: p.tournamentWinnerId || "",
      detail: p.tournamentPrize || "", dateLabel: p.tournamentDate || "", createdAt: p.createdAt, game: p.tournamentGame || "",
    }));
    setHonors(h);
    setTours(t);
    setLoading(false);
    load(Array.from(new Set([...h, ...t].flatMap((r) => parseIds(r.winnerId)))));
  }, [load]);
  useEffect(() => { void (async () => { await fetchAll(); })(); }, [fetchAll]);

  // ── 저장 ──
  const save = async () => {
    if (!form || busy) return;
    const tour = form.source === "tournament";
    // _id · createdAt 까지 함께 보내면 몽고가 불변 필드 수정으로 보고 막는다 — 입력 칸만 추린다
    const fields = { category: form.category, title: form.title.trim(), winner: form.winner.trim(), winnerId: form.winnerId || "", detail: form.detail || "", dateLabel: form.dateLabel || "" };
    const [url, method, body] = tour ? [`/api/posts/${form._id}`, "PUT", { tournamentWinner: fields.winner, tournamentWinnerId: fields.winnerId }]
      : form._id ? ["/api/honors", "PUT", { id: form._id, ...fields }] : ["/api/honors", "POST", fields];
    setBusy(true);
    const r = await fetch(url as string, { method: method as string, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return toast(form._id ? "저장하지 못했습니다." : "추가하지 못했습니다.", true);
    toast(form._id ? "저장했습니다." : "명예의 전당에 올렸습니다.");
    if (tour) setTours((l) => l.map((x) => (x._id === form._id ? { ...x, winner: fields.winner, winnerId: fields.winnerId } : x)));
    setForm(null);
    void fetchAll();
  };
  const runDelete = async () => {
    if (!del || busy) return;
    setBusy(true);
    const r = await fetch(`/api/honors?id=${del._id}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return toast("삭제하지 못했습니다.", true);
    setHonors((l) => l.filter((h) => h._id !== del._id));
    setSelId("");
    setDel(null);
    toast("삭제했습니다.");
  };

  // ── 거르기 · 묶기 ──
  const q = query.trim().toLowerCase();
  const pool = useMemo(() => (tab === "manual" ? honors : tours).filter((r) => !q || [r.title, r.winner, r.category, r.detail, r.game || ""].some((v) => v.toLowerCase().includes(q))), [tab, honors, tours, q]);
  const shown = tab === "manual" ? (cat ? pool.filter((r) => r.category === cat) : pool) : missingOnly ? pool.filter((r) => !r.winner.trim()) : pool;
  const missing = tab === "tournament" ? shown.filter((r) => !r.winner.trim()) : [];
  const done = shown.filter((r) => !missing.includes(r)).sort((a, b) => yearsOf(b)[0] - yearsOf(a)[0]);
  const years = [...new Set(done.map((r) => yearsOf(r)[0]))].map((y) => ({ y, items: done.filter((r) => yearsOf(r)[0] === y) }));
  const order = [...missing, ...done];
  const sel = order.find((r) => r._id === selId) || null;
  const missingN = tours.filter((r) => !r.winner.trim()).length;
  const setMissing = (v: string) => window.history.replaceState(null, "", `${BASE}?tab=tournament${v ? "&missing=1" : ""}`);

  if (gate) return gate;

  const open = (r: Row) => { sfxTick(); setSelId(r._id); };
  const edit = (r: HonorForm) => { sfxTick(); setForm({ ...r }); };
  const membersOf = (r: Row) => parseIds(r.winnerId).map((id) => profiles[id]).filter((p) => p && !p.failed);
  const Faces = ({ r }: { r: Row }) => {
    const list = membersOf(r);
    if (!list.length) return null;
    return (
      <span className="inline-flex shrink-0 -space-x-2">
        {list.slice(0, 5).map((p) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={p.id} src={p.avatarUrl} alt="" title={p.globalName} className="w-6 h-6 rounded-full bg-[#f2f2f2] object-cover ring-2 ring-white" />
        ))}
        {list.length > 5 && <span className="w-6 h-6 rounded-full bg-[#f2f2f2] ring-2 ring-white grid place-items-center text-[9px] font-bold text-[#5a5a5a]">+{list.length - 5}</span>}
      </span>
    );
  };
  const kindOf = (r: Row) => (r.source === "tournament" ? r.game || "대회" : r.category);
  const kindCls = (r: Row) => (r.source === "tournament" ? "text-[#5a5a5a]" : CAT_CLS[r.category] || "text-[#5a5a5a]");
  const row = (r: Row) => {
    const span = r.dateLabel.split("~").map((x) => x.trim()).filter(Boolean);
    const name = r.winner.trim();
    return (
      <ListRow key={r._id} on={sel?._id === r._id} onOpen={() => open(r)}>
        <span className={`hidden @2xl:block w-[104px] shrink-0 text-[12px] font-black leading-[1.35] ${WRAP} ${kindCls(r)}`}>{kindOf(r)}</span>
        <div className="min-w-0 flex-1">
          <p className={`@2xl:hidden mb-0.5 text-[12px] font-black ${WRAP} ${kindCls(r)}`}>{kindOf(r)}</p>
          <div className="flex items-center gap-2 text-[14px]">
            <Faces r={r} />
            <b className={`min-w-0 font-black ${WRAP} ${name ? "" : "text-[#d01634]"}`}>{name || "우승자 없음"}</b>
          </div>
          <p className={`mt-0.5 text-[13px] font-bold leading-normal text-[#5a5a5a] ${WRAP}`}>{r.title}</p>
          <p className="@2xl:hidden mt-0.5 text-[12px] font-bold text-[#8a8a8a] tabular-nums">{r.dateLabel}</p>
        </div>
        <span className="hidden @2xl:block w-[104px] shrink-0 text-right text-[12px] font-bold leading-normal text-[#8a8a8a] tabular-nums">
          {span.map((l, i) => <span key={i} className="block">{l}{i < span.length - 1 ? " ~" : ""}</span>)}
        </span>
      </ListRow>
    );
  };
  const members = sel ? parseIds(sel.winnerId) : [];
  const filtered = !!(q || cat || missingOnly);

  return (
    <AdminPage section="콘텐츠" title="명예의 전당"
      actions={
        <>
          <Btn variant="secondary" onClick={() => router.push("/hall-of-fame")}>공개 화면</Btn>
          {tab === "manual" && <span className="hidden md:inline-flex"><Btn onClick={() => edit(EMPTY_HONOR)}>기록 추가</Btn></span>}
        </>
      }
      tabs={<AdminTabs tabs={TABS.map((t) => (t.id === "tournament" ? { ...t, n: missingN } : t))} current={tab}
        onSelect={(id) => { if (id === tab) return; sfxTick(); setSelId(""); setCat(""); window.history.replaceState(null, "", id === "tournament" ? `${BASE}?tab=tournament` : BASE); }} />}
    >
      <ListBar>
        <ListSearch value={query} onChange={setQuery} placeholder="제목 또는 우승자" />
        {tab === "manual"
          ? <PillMenu name="분류" value={cat} onChange={setCat} options={[{ v: "", l: "전체" }, ...HONOR_CATEGORIES.map((c) => ({ v: c, l: c, n: pool.filter((r) => r.category === c).length }))]} />
          : <PillMenu name="우승자" value={missingOnly ? "1" : ""} onChange={setMissing} options={[{ v: "", l: "전체" }, { v: "1", l: "없음", n: missingN }]} />}
      </ListBar>

      {loading ? <ListSkeleton /> : !shown.length ? <ListEmpty>{filtered ? "검색 결과가 없습니다." : tab === "manual" ? "기록이 없습니다." : "끝난 대회가 없습니다."}</ListEmpty> : (
        <ListBody paneOpen={!!sel}>
          {missing.length > 0 && <section><DayBar bad title={`우승자 없음 ${missing.length}`} />{missing.map(row)}</section>}
          {years.map((g) => <section key={g.y}><DayBar title={`${g.y}년`} sum={`${g.items.length}건`} />{g.items.map(row)}</section>)}
        </ListBody>
      )}
      {tab === "manual" && <AddFab onClick={() => edit(EMPTY_HONOR)}>기록</AddFab>}

      <DetailPane open={!!sel} onClose={() => setSelId("")} docked dockKey="honors" width={440} title={sel ? sel.winner.trim() || "우승자 없음" : ""}
        nav={sel ? navOf(order, order.indexOf(sel), (r) => setSelId(r._id)) : undefined}
        footer={sel ? (
          <>
            {sel.source === "manual"
              ? <Btn variant="ghost" className="!h-11" onClick={() => { sfxTick(); setDel(sel); }}>삭제</Btn>
              : <Btn variant="secondary" className="!h-11" onClick={() => router.push(`/write?id=${sel._id}`)}>대회 글</Btn>}
            <Btn className="!h-11 ml-auto" onClick={() => edit(sel)}>{sel.source === "manual" ? "수정" : sel.winner.trim() ? "우승 정보 수정" : "우승자 적기"}</Btn>
          </>
        ) : undefined}>
        {sel && (
          <>
            <dl>
              <DefRow k={sel.source === "manual" ? "분류" : "게임"}><span className={kindCls(sel)}>{kindOf(sel)}</span></DefRow>
              <DefRow k={sel.source === "manual" ? "기록" : "대회"}>{sel.title}</DefRow>
              {sel.dateLabel && <DefRow k="기간"><span className="tabular-nums">{sel.dateLabel}</span></DefRow>}
              {sel.detail && <DefRow k={sel.source === "manual" ? "설명" : "보상"}><span className="whitespace-pre-line">{sel.detail}</span></DefRow>}
            </dl>
            {members.length > 0 && (
              <>
                <PaneLabel n={members.length}>명단</PaneLabel>
                {members.map((id) => {
                  const p = profiles[id];
                  return (
                    <div key={id} className="min-h-11 py-2 flex items-center gap-2.5 border-b border-[#f2f2f2] text-[14px] font-extrabold">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p && !p.failed ? <img src={p.avatarUrl} alt="" className="w-7 h-7 shrink-0 rounded-full bg-[#f2f2f2] object-cover" /> : <span className="w-7 h-7 shrink-0 rounded-full bg-[#f2f2f2]" />}
                      {p ? <span className={`min-w-0 flex-1 ${WRAP}`}>{p.failed ? id : p.globalName}</span> : <span aria-hidden className="h-4 w-24 rounded bg-[#f2f2f2] animate-pulse" />}
                    </div>
                  );
                })}
              </>
            )}
          </>
        )}
      </DetailPane>

      {form && <HonorSheet form={form} onChange={setForm} onClose={() => setForm(null)} onSave={save} busy={busy} />}
      <ConfirmDialog open={!!del} danger busy={busy} title="기록을 삭제할까요?" confirmLabel="삭제" onConfirm={runDelete} onCancel={() => setDel(null)}
        body={del && <><p className="font-bold text-[#131313] break-keep">{del.winner}, {del.title}</p><p className="mt-1">되돌릴 수 없습니다.</p></>} />
      {toastEl}
    </AdminPage>
  );
}
