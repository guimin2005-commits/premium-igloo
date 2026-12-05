"use client";

// 📌 세션(방) 개요 — 이름 · 기간 + 들어 있는 것 + 넣기 · 빼기. 왼쪽 메뉴는 AdminNav 가 이 방 메뉴로 바꾼다. 규칙은 lib/levelSessions.js
//    📌 2026-11-14 개편 5단계 — 맨 위 어긋남 띠(종료됐는데 공개 중 · 기간인데 비공개 → 그 자리 단추), 기간은 달력, 들어 있는 것은 카드 묶음(⋮ 빼기 · 끝에 ＋ 넣기),
//       세션 지우기는 머리 ⋯(비어 있을 때만), 목록으로는 머리 경로 줄 「세션」(AdminPage — 왼쪽 메뉴는 바꾸지 않는다)
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AdminPage, AlertStrip, Btn, DateRangePicker, PeriodText, EmptyRow, FieldRow, FormSheet, MoreMenu, Panel, RowMenu, SaveBar, inputClass, kstToday, useAdminGuard, useToast } from "../../ui";
import { MAX_SESSION_TITLE, PART_ORDER, kindLabel, partHref, partLabel, sessionState } from "@/lib/levelSessions";
import { loadSessionStore, useSessionStore, type LevelSession } from "../../useAdminRoom";
import { PART_ICON, PartPicker, StatePill, kstInputOf, spanLabel, spanOfSession, type PartPicks } from "../../sessionBits";
import Icon from "../../../components/Icons";

type Basics = { title: string; start: string; end: string };
const basicsOf = (s: LevelSession | null): Basics => ({ title: s?.title || "", start: s?.start || "", end: s?.end || "" });
const dateText = (v: string) => v || "미정";

export default function AdminSessionRoomPage({ params }: { params: Promise<{ key: string }> }) {
  const { key: rawKey } = use(params);
  const key = decodeURIComponent(rawKey);
  const { gate, isAdmin } = useAdminGuard();
  const { toast, toastEl } = useToast();
  const router = useRouter();
  const sp = useSearchParams();
  const { sources, sessions } = useSessionStore();

  const [session, setSession] = useState<LevelSession | null>(() => sessions.find((s) => s.key === key) || null);
  const [summary, setSummary] = useState<Record<string, string>>({});
  // 📌 2026-11-14 부품 기간(이벤트 패스 · 추첨) — 카드에 「세션 기간」 또는 따로 정한 기간 한 줄. synced: 세션 기간을 따라 함께 바뀐 부품
  const [spans, setSpans] = useState<Record<string, { startsAt: string; endsAt: string }>>({});
  const syncedRef = useRef<string[]>([]);
  const [missing, setMissing] = useState(false);
  const [form, setForm] = useState<Basics>(() => basicsOf(sessions.find((s) => s.key === key) || null));
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    return fetch(`/api/admin/sessions?key=${encodeURIComponent(key)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && d.session) {
          setSession(d.session);
          setForm(basicsOf(d.session));
          setSummary(d.summary || {});
          setSpans(d.spans || {});
          setMissing(false);
        } else setMissing(true);
      })
      .catch(() => setMissing(true));
  }, [key]);
  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  // 보내고 받은 값으로 화면 · 메뉴를 같이 맞춘다
  const send = async (body: Record<string, unknown>) => {
    const d = await fetch("/api/admin/sessions", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, ...body }),
    }).then((r) => r.json()).catch(() => null);
    if (!d?.success) {
      toast(d?.message || "저장하지 못했습니다.", true);
      return false;
    }
    setSession(d.session);
    setSummary(d.summary || {});
    setSpans(d.spans || {});
    syncedRef.current = Array.isArray(d.synced) ? d.synced : [];
    void loadSessionStore(true);
    return d.session as LevelSession;
  };

  const base = useMemo(() => basicsOf(session), [session]);
  const changes = [
    form.title !== base.title ? `이름 ${base.title} → ${form.title}` : "",
    form.start !== base.start || form.end !== base.end ? `기간 ${dateText(base.start)} ~ ${dateText(base.end)} → ${dateText(form.start)} ~ ${dateText(form.end)}` : "",
  ].filter(Boolean);
  const save = async () => {
    if (saving) return;
    if (!form.title.trim()) return toast("이름을 입력해 주십시오.", true);
    if (form.start && form.end && form.end < form.start) return toast("종료일은 시작일 이후로 지정해 주십시오.", true);
    setSaving(true);
    const s = await send({ ...form, title: form.title.trim() });
    setSaving(false);
    if (s) {
      setForm(basicsOf(s));
      const synced = syncedRef.current;
      toast(synced.length ? `저장했습니다. ${synced.join(", ")} 기간도 함께 바꿨습니다.` : "저장했습니다.");
    }
  };

  // 넣기 창 — 메뉴 「+ 넣기」(?add=1)로도 열린다
  const wantAdd = sp.get("add") === "1";
  const [addOpen, setAddOpen] = useState(false);
  useEffect(() => { if (wantAdd) setAddOpen(true); }, [wantAdd]);
  const [picks, setPicks] = useState<PartPicks>({});
  const [adding, setAdding] = useState(false);
  const addable = PART_ORDER.filter((t: string) => !session?.parts.some((p) => p.type === t));
  const closeAdd = () => {
    if (adding) return;
    setAddOpen(false);
    setPicks({});
    if (wantAdd) router.replace(`/admin/sessions/${encodeURIComponent(key)}`);
  };
  const submitAdd = async () => {
    if (adding) return;
    const list = addable.filter((t: string) => picks[t]?.on);
    if (!list.length) return toast("넣을 것을 골라 주십시오.", true);
    setAdding(true);
    let ok = 0;
    for (const type of list) {
      const s = await send({ addPart: { type, copyFrom: picks[type].copyFrom } });
      if (!s) break;
      ok++;
    }
    setAdding(false);
    if (ok === list.length) {
      toast("넣었습니다.");
      setAddOpen(false);
      setPicks({});
      void load();
      if (wantAdd) router.replace(`/admin/sessions/${encodeURIComponent(key)}`);
    }
  };

  const removePart = async (type: string, label: string) => {
    if (await send({ removePart: type })) toast(`${label}을(를) 뺐습니다.`);
  };
  // 📌 공개 · 공개 취소 — 이벤트 세션만(시즌은 시즌 표 날짜에 저절로 열린다). 막히면 서버가 이유를 돌려준다(겹친 세션 · 반영 전 아이템 등)
  const [publishing, setPublishing] = useState(false);
  const togglePublish = async () => {
    if (publishing || !session) return;
    const on = !session.published;
    setPublishing(true);
    const s = await send({ publish: on });
    setPublishing(false);
    if (s) toast(on ? "공개했습니다." : "공개를 취소했습니다.");
  };
  const isSeason = session?.kind === "season";
  const removeSession = async () => {
    const d = await fetch(`/api/admin/sessions?key=${encodeURIComponent(key)}`, { method: "DELETE" }).then((r) => r.json()).catch(() => null);
    if (!d?.success) return toast(d?.message || "지우지 못했습니다.", true);
    await loadSessionStore(true);
    toast("세션을 지웠습니다.");
    router.push("/admin/sessions");
  };

  // 어긋남 — 현황(lib/levelOverview.js)과 같은 두 가지
  const today = kstToday();
  const live = !!session?.start && session.start <= today && (!session.end || session.end >= today);
  const ended = !!session?.end && session.end < today;
  const alert = session && !isSeason
    ? ended && session.published ? "세션이 종료됐는데 공개 중입니다. 유저 화면에 계속 보입니다."
      : live && !session.published && session.parts.some((p) => p.type === "eventPass") ? "세션 기간인데 공개되지 않았습니다."
      : ""
    : "";

  if (gate) return gate;
  if (missing && !session) {
    return (
      <AdminPage section="세션" title="세션을 찾을 수 없습니다">
        <EmptyRow>
          <Link href="/admin/sessions" className="font-bold underline underline-offset-2">세션 목록</Link>
        </EmptyRow>
      </AdminPage>
    );
  }
  return (
    <>
      <AdminPage
        section="세션"
        title={session?.title || ""}
        actions={
          <span className="inline-flex items-center gap-2">
            {session && !isSeason && (
              <Btn variant={session.published ? "secondary" : "primary"} onClick={togglePublish} busy={publishing}>
                {session.published ? "공개 취소" : "공개"}
              </Btn>
            )}
            {session && (
              <MoreMenu
                label="세션 메뉴"
                align="end"
                width={220}
                items={[{ key: "del", label: "세션 지우기", danger: true, disabled: session.parts.length > 0, hint: session.parts.length > 0 ? "비어 있을 때만" : undefined, onSelect: removeSession }]}
              />
            )}
          </span>
        }
        footer={<SaveBar dirty={changes.length > 0} changes={changes} onSave={save} onReset={() => setForm(base)} saving={saving} />}
      >
        {alert && (
          <AlertStrip className="mb-4" action={<Btn variant="secondary" size="sm" busy={publishing} onClick={togglePublish}>{session?.published ? "공개 취소" : "공개"}</Btn>}>
            {alert}
          </AlertStrip>
        )}
        <Panel title="기본" flush className="mb-5">
          <FieldRow label="이름" changed={form.title !== base.title}>
            <input type="text" value={form.title} maxLength={MAX_SESSION_TITLE} onChange={(e) => setForm({ ...form, title: e.target.value })} aria-label="이름" className={`${inputClass} md:max-w-[420px]`} />
          </FieldRow>
          <FieldRow label="종류">
            <span className="text-[14px] font-bold">{kindLabel(session?.kind)}</span>
          </FieldRow>
          {isSeason ? (
            // 시즌 기간은 시즌 표(lib/season.js SEASONS)가 정한다 — 보기만
            <FieldRow label="기간">
              <PeriodText from={base.start} until={base.end || null} open={!base.end} />
            </FieldRow>
          ) : (
            <FieldRow label="기간" changed={form.start !== base.start || form.end !== base.end}>
              {/* 날짜 칸 둘 대신 달력 범위(다른 세션 기간은 파란 줄) */}
              <DateRangePicker
                value={form.start ? { from: form.start, until: form.end || form.start } : null}
                onChange={(v) => setForm({ ...form, start: v.from, end: v.until })}
                busy={sessions.filter((x) => x.key !== key && x.start).map((x) => ({ from: x.start, until: x.end || x.start, label: x.title }))}
              />
            </FieldRow>
          )}
          <FieldRow label="상태">
            {session && (
              <span className="inline-flex items-center gap-2">
                <StatePill state={sessionState(session)} />
                {!isSeason && <span className="text-[12px] font-bold text-[#8a8a8a]">{session.published ? "공개 중" : "비공개"}</span>}
              </span>
            )}
          </FieldRow>
        </Panel>

        {/* 들어 있는 것 — 카드 묶음. 카드를 누르면 그 부품 화면, ⋮ 는 빼기. 끝 칸은 ＋ 넣기 */}
        <div className="flex items-baseline gap-1.5 mb-3">
          <h2 className="text-[15px] font-black">들어 있는 것</h2>
          <span className="text-[13px] font-bold text-[#8a8a8a] tabular-nums">{session?.parts.length || 0}</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {session?.parts.map((p) => {
            const label = partLabel(p);
            return (
              <div key={p.type} className="group relative flex flex-col min-h-[132px] rounded-2xl border border-[#ededed] bg-white p-4 md:p-5 transition-colors hover:border-[#131313]">
                <Link href={partHref(session, p)} aria-label={label} className="absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/20" />
                <span className="flex items-start gap-3">
                  <span aria-hidden className="shrink-0 inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#131313] text-white">
                    <Icon name={PART_ICON[p.type] || "sparkles"} size={20} />
                  </span>
                  <span className="min-w-0 flex-1 pt-0.5">
                    <b className="block truncate text-[15px] font-black">{label}</b>
                    <span className="block text-[12px] font-bold text-[#8a8a8a] break-keep">{summary[p.type] || ""}</span>
                    {spans[p.type] && (() => {
                      const s = kstInputOf(spans[p.type].startsAt);
                      const e = kstInputOf(spans[p.type].endsAt);
                      const ss = spanOfSession(session);
                      const same = !!ss && ss.s === s && ss.e === e;
                      return <span className="block mt-0.5 text-[12px] font-bold text-[#5a5a5a] tabular-nums break-keep">{same ? "세션 기간" : `따로 ${spanLabel(s, e)}`}</span>;
                    })()}
                  </span>
                  <span className="relative z-10 -mr-1.5 -mt-1">
                    <RowMenu label={`${label} 메뉴`} items={[{ key: "rm", label: "빼기", danger: true, onSelect: () => removePart(p.type, label) }]} />
                  </span>
                </span>
                <span className="mt-auto pt-3 text-[12px] font-extrabold text-[#5a5a5a] group-hover:text-[#131313]">열기 ›</span>
              </div>
            );
          })}
          {addable.length > 0 && (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="flex flex-col items-center justify-center gap-1.5 min-h-[132px] rounded-2xl border border-dashed border-[#c4c4c4] text-[#5a5a5a] hover:border-[#131313] hover:text-[#131313] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/20"
            >
              <span className="text-[22px] font-black leading-none">＋</span>
              <span className="text-[13px] font-extrabold">넣기</span>
            </button>
          )}
        </div>
        {session && session.parts.length === 0 && addable.length === 0 && <EmptyRow>비어 있습니다.</EmptyRow>}
      </AdminPage>

      <FormSheet
        open={addOpen}
        onClose={closeAdd}
        title="넣기"
        busy={adding}
        width={600}
        onSubmit={submitAdd}
        footer={
          <>
            <Btn variant="secondary" onClick={closeAdd} disabled={adding}>취소</Btn>
            <Btn onClick={submitAdd} disabled={adding || addable.length === 0}>넣기</Btn>
          </>
        }
      >
        {addable.length ? <PartPicker types={addable} picks={picks} onChange={setPicks} sources={sources} /> : <EmptyRow>더 넣을 것이 없습니다.</EmptyRow>}
      </FormSheet>
      {toastEl}
    </>
  );
}
