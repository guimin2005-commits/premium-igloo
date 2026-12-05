"use client";

// 📌 SYSTEM : LEVEL 세션(방) 목록 + 새 세션 창 — 승인 시안 .claude/mockups/admin/session-rooms.png(2026-11-07). 규칙은 lib/levelSessions.js
//    📌 2026-11-14 개편 5단계(기획안 https://claude.ai/artifact/Lpq24Dhv3ZjjcGTiZVEKQY — 운영자 "물어보지 말고 그냥 알아서 해")
//       표 한 장 → 상태별 카드 묶음(진행 중 · 준비 중 · 종료, 종료는 접힘). 카드: 이름 · 종류 · 공개 · 기간(진행 막대) · 들어 있는 것 칩 · 어긋남 한 줄.
//       새 세션 창은 단계 표시 — 종류 → 이름과 기간(달력 펼침) → 넣을 것 → 확인. 지난 단계는 눌러 돌아간다. 상태 말은 「종료」(「끝남」 안 씀)
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AdminPage, Btn, DateRangePicker, FormSheet, PeriodText, PanelSkeleton, PickMark, inputClass, kstToday, useAdminGuard, useToast } from "../ui";
import { MAX_SESSION_TITLE, PART_ORDER, SESSION_KINDS, kindLabel, partLabel, sessionState } from "@/lib/levelSessions";
import { loadSessionStore, useSessionStore, type LevelSession } from "../useAdminRoom";
import { PartPicker, StatePill, type PartPicks } from "../sessionBits";

const emptyForm = { kind: "event", title: "", start: "", end: "" };
const DAY = 864e5;
const dayNum = (d: string) => Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / DAY);
const GROUPS = ["진행 중", "준비 중", "종료"] as const;
const STEPS = ["종류", "이름과 기간", "넣을 것", "확인"] as const;

// 단계 표시 한 줄 — 지난 단계(✓)는 눌러 돌아가고, 다음 단계는 「다음」으로만
function StepBar({ step, labels, onPick }: { step: number; labels: readonly string[]; onPick: (i: number) => void }) {
  return (
    <ol className="flex items-center gap-1.5 mb-6">
      {labels.map((l, i) => {
        const done = i < step;
        const cur = i === step;
        return (
          <li key={l} className={`flex items-center gap-1.5 min-w-0 ${i < labels.length - 1 ? "flex-1" : ""}`}>
            <button
              type="button"
              disabled={!done}
              onClick={() => onPick(i)}
              aria-current={cur ? "step" : undefined}
              className={`shrink-0 inline-flex items-center gap-1.5 min-w-0 outline-none focus-visible:underline ${done ? "cursor-pointer hover:text-[#131313]" : "cursor-default"}`}
            >
              <span className={`shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-full text-[12px] font-black tabular-nums ${cur ? "bg-[#131313] text-white" : done ? "bg-[#e91e3f] text-white" : "bg-[#f2f2f2] text-[#a3a3a3]"}`}>
                {done ? "✓" : i + 1}
              </span>
              <span className={`truncate text-[13px] ${cur ? "font-black text-[#131313]" : done ? "font-bold text-[#5a5a5a]" : "font-bold text-[#a3a3a3]"} ${cur ? "" : "hidden sm:inline"}`}>{l}</span>
            </button>
            {i < labels.length - 1 && <span aria-hidden className={`flex-1 h-px min-w-3 ${done ? "bg-[#e91e3f]" : "bg-[#ededed]"}`} />}
          </li>
        );
      })}
    </ol>
  );
}

// 바로잡을 것 — 현황(lib/levelOverview.js)과 같은 두 가지
function alertOf(s: LevelSession, today: string) {
  if (s.kind !== "event") return "";
  const live = !!s.start && s.start <= today && (!s.end || s.end >= today);
  const ended = !!s.end && s.end < today;
  if (ended && s.published) return "종료됐는데 공개 중입니다.";
  if (live && !s.published && s.parts.some((p) => p.type === "eventPass")) return "기간인데 공개되지 않았습니다.";
  return "";
}

function SessionCard({ s, today }: { s: LevelSession; today: string }) {
  const st = sessionState(s);
  const span = s.start && s.end ? dayNum(s.end) - dayNum(s.start) + 1 : null;
  const live = st === "진행 중";
  const passed = live && span ? Math.max(0, Math.min(span, dayNum(today) - dayNum(s.start) + 1)) : null;
  const alert = alertOf(s, today);
  return (
    <Link
      href={`/admin/sessions/${encodeURIComponent(s.key)}`}
      className={`group flex flex-col min-h-[168px] rounded-2xl border bg-white p-4 md:p-5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/20 ${alert ? "border-[#f5c04a]" : "border-[#ededed] hover:border-[#131313]"}`}
    >
      <span className="flex items-start gap-2">
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[16px] font-black">{s.title}</b>
          <span className="block text-[12px] font-bold text-[#8a8a8a]">
            {kindLabel(s.kind)}{s.kind === "event" ? (s.published ? ", 공개 중" : ", 비공개") : ""}
          </span>
        </span>
        <StatePill state={st} />
      </span>
      <span className="mt-3 block">
        <PeriodText from={s.start} until={s.end || null} open={!s.end} />
      </span>
      {passed != null && span ? (
        <span className="mt-2 flex items-center gap-2">
          <span className="relative flex-1 h-1.5 rounded-full bg-[#f2f2f2] overflow-hidden">
            <span className="absolute inset-y-0 left-0 rounded-full bg-[#131313]" style={{ width: `${Math.round((passed / span) * 100)}%` }} />
          </span>
          <span className="text-[11px] font-bold text-[#8a8a8a] tabular-nums">{passed} / {span}일</span>
        </span>
      ) : null}
      <span className="mt-auto pt-3 flex flex-wrap gap-x-3">
        {s.parts.length ? (
          s.parts.map((p) => (
            <span key={p.type} className="inline-flex items-center h-6 text-[12px] font-bold text-[#5a5a5a]">{partLabel(p)}</span>
          ))
        ) : (
          <span className="text-[12px] font-bold text-[#a3a3a3]">비어 있음</span>
        )}
      </span>
      {alert && <span className="mt-3 block text-[12px] font-bold text-[#b45309]">{alert}</span>}
    </Link>
  );
}

export default function AdminSessionsPage() {
  const { gate } = useAdminGuard();
  const { toast, toastEl } = useToast();
  const router = useRouter();
  const sp = useSearchParams();
  const { sessions, sources, loaded } = useSessionStore();
  const today = kstToday();
  const [endedOpen, setEndedOpen] = useState(false);

  // 새 세션 창 — ?new=1(기능 검색)로도 열린다
  const [open, setOpen] = useState(false);
  const wantNew = sp.get("new") === "1";
  useEffect(() => { if (wantNew) setOpen(true); }, [wantNew]);
  const [form, setForm] = useState(emptyForm);
  const [picks, setPicks] = useState<PartPicks>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [step, setStep] = useState(0);
  const labels = form.kind === "season" ? STEPS.map((l) => (l === "이름과 기간" ? "이름" : l)) : STEPS;
  // 다음 — 이름 단계에서만 막는다(기간은 비워 두면 준비 중)
  const next = () => {
    if (step === 1) {
      if (!form.title.trim()) return setErr("이름을 입력해 주십시오.");
      if (form.kind !== "season" && form.start && form.end && form.end < form.start) return setErr("종료일은 시작일 이후로 지정해 주십시오.");
    }
    setErr("");
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };
  const back = () => {
    setErr("");
    setStep((s) => Math.max(0, s - 1));
  };

  const groups = useMemo(() => {
    const by: Record<string, LevelSession[]> = { "진행 중": [], "준비 중": [], 종료: [] };
    for (const s of sessions) (by[sessionState(s)] || by["준비 중"]).push(s);
    by["진행 중"].sort((a, b) => (a.end || "9999").localeCompare(b.end || "9999"));
    by["준비 중"].sort((a, b) => (a.start || "9999").localeCompare(b.start || "9999"));
    by["종료"].sort((a, b) => (b.end || "").localeCompare(a.end || ""));
    return by;
  }, [sessions]);

  const close = () => {
    if (busy) return;
    setOpen(false);
    setErr("");
    setStep(0);
    if (wantNew) router.replace("/admin/sessions");
  };
  const submit = async () => {
    if (busy) return;
    if (!form.title.trim()) return setErr("이름을 입력해 주십시오.");
    if (form.kind !== "season" && form.start && form.end && form.end < form.start) return setErr("종료일은 시작일 이후로 지정해 주십시오.");
    setBusy(true);
    setErr("");
    const parts = PART_ORDER.filter((t: string) => picks[t]?.on).map((type: string) => ({ type, copyFrom: picks[type].copyFrom }));
    const d = await fetch("/api/admin/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, title: form.title.trim(), parts }),
    }).then((r) => r.json()).catch(() => null);
    setBusy(false);
    if (!d?.success) {
      const msg = d?.message || "만들지 못했습니다.";
      setErr(msg);
      toast(msg, true);
      return;
    }
    await loadSessionStore(true);
    toast("세션을 만들었습니다.");
    setOpen(false);
    setForm(emptyForm);
    setPicks({});
    setStep(0);
    router.push(`/admin/sessions/${encodeURIComponent(d.session.key)}`);
  };

  if (gate) return gate;
  return (
    <>
      <AdminPage
        section="SYSTEM : LEVEL"
        title="세션"
        actions={<Btn onClick={() => { setErr(""); setOpen(true); }}>＋ 새 세션</Btn>}
      >
        {!loaded && sessions.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"><PanelSkeleton /><PanelSkeleton /><PanelSkeleton /></div>
        ) : sessions.length === 0 ? (
          <p className="py-16 text-center text-[13px] text-[#8a8a8a]">세션이 없습니다.</p>
        ) : (
          <div className="space-y-8">
            {GROUPS.map((g) => {
              const list = groups[g];
              if (!list.length) return null;
              const folded = g === "종료" && !endedOpen;
              return (
                <section key={g}>
                  {g === "종료" ? (
                    <button type="button" aria-expanded={!folded} onClick={() => setEndedOpen((v) => !v)} className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-black text-[#5a5a5a] hover:text-[#131313] outline-none focus-visible:underline">
                      {g}<span className="text-[#a3a3a3] tabular-nums">{list.length}</span>
                      <svg aria-hidden viewBox="0 0 24 24" className={`w-3.5 h-3.5 text-[#8a8a8a] transition-transform ${folded ? "" : "rotate-180"}`} fill="none" stroke="currentColor" strokeWidth={2.6}><path d="m6 9 6 6 6-6" /></svg>
                    </button>
                  ) : (
                    <h2 className="mb-3 text-[13px] font-black text-[#5a5a5a]">{g}<span className="ml-1.5 text-[#a3a3a3] tabular-nums">{list.length}</span></h2>
                  )}
                  {!folded && (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {list.map((s) => <SessionCard key={s.key} s={s} today={today} />)}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </AdminPage>

      <FormSheet
        open={open}
        onClose={close}
        title="새 세션"
        busy={busy}
        width={640}
        onSubmit={step < STEPS.length - 1 ? next : submit}
        footer={
          <>
            {step > 0 ? <Btn variant="secondary" onClick={back} disabled={busy}>이전</Btn> : <Btn variant="secondary" onClick={close} disabled={busy}>취소</Btn>}
            {step < STEPS.length - 1 ? <Btn onClick={next}>다음</Btn> : <Btn onClick={submit} busy={busy}>만들기</Btn>}
          </>
        }
      >
        <StepBar step={step} labels={labels} onPick={(i) => { setErr(""); setStep(i); }} />
        <div className="space-y-5">
          {step === 0 && (
            <div role="radiogroup" aria-label="종류" className="grid grid-cols-2 gap-3">
              {SESSION_KINDS.map((k) => {
                const on = form.kind === k.v;
                return (
                  <button
                    key={k.v}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setForm({ ...form, kind: k.v })}
                    onDoubleClick={() => { setForm({ ...form, kind: k.v }); setStep(1); }}
                    className={`flex items-center gap-3 h-12 text-left text-[15px] font-black transition-colors outline-none focus-visible:underline ${on ? "text-[#131313]" : "text-[#5a5a5a] hover:text-[#131313]"}`}
                  >
                    <PickMark on={on} />
                    {k.l}
                  </button>
                );
              })}
            </div>
          )}
          {step === 1 && (
            <>
              <label className="block">
                <span className="block mb-1.5 text-[13px] font-bold">이름</span>
                <input
                  type="text"
                  autoFocus
                  value={form.title}
                  maxLength={MAX_SESSION_TITLE}
                  onChange={(e) => { setForm({ ...form, title: e.target.value }); if (err) setErr(""); }}
                  placeholder="예: 홀리 나이트"
                  className={inputClass}
                />
              </label>
              {/* 시즌 기간은 시즌 표가 정한다(lib/levelSessions.js) — 이벤트만 받는다. 다른 세션 기간은 파란 줄 */}
              {form.kind !== "season" && (
                <div>
                  <p className="mb-1.5 text-[13px] font-bold">기간</p>
                  <DateRangePicker
                    inline
                    value={form.start ? { from: form.start, until: form.end || form.start } : null}
                    onChange={(v) => setForm({ ...form, start: v.from, end: v.until })}
                    busy={sessions.filter((s) => s.start).map((s) => ({ from: s.start, until: s.end || s.start, label: s.title }))}
                  />
                </div>
              )}
            </>
          )}
          {step === 2 && <PartPicker types={PART_ORDER} picks={picks} onChange={setPicks} sources={sources} />}
          {step === 3 && (
            <dl className="border-y border-[#ededed] divide-y divide-[#ededed]">
              {[
                ["종류", <b key="k" className="text-[14px] font-black">{kindLabel(form.kind)}</b>],
                ["이름", <b key="t" className="text-[14px] font-black break-keep">{form.title.trim()}</b>],
                ...(form.kind !== "season" ? [["기간", <PeriodText key="p" from={form.start || null} until={form.end || null} />]] : []),
                [
                  "넣을 것",
                  PART_ORDER.some((t: string) => picks[t]?.on) ? (
                    <span key="parts" className="flex flex-wrap gap-1.5">
                      {PART_ORDER.filter((t: string) => picks[t]?.on).map((t: string) => {
                        const from = picks[t].copyFrom ? [...sources.eventPass, ...sources.goedam].find((x) => x.key === picks[t].copyFrom)?.title : "";
                        return (
                          <span key={t} className="inline-flex flex-wrap items-baseline gap-x-1.5 text-[13px] font-bold text-[#131313]">
                            <span className="whitespace-nowrap">{partLabel({ type: t })}</span>
                            {from ? <span className="whitespace-nowrap text-[#8a8a8a]">{from}에서 복사</span> : null}
                          </span>
                        );
                      })}
                    </span>
                  ) : <span key="none" className="text-[13px] font-bold text-[#a3a3a3]">비어 있음</span>,
                ],
              ].map(([k, v]) => (
                <div key={String(k)} className="flex items-start gap-4 py-3">
                  <dt className="w-16 shrink-0 pt-0.5 text-[12px] font-bold text-[#8a8a8a]">{k}</dt>
                  <dd className="min-w-0 flex-1">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {err && <p role="alert" className="text-[13px] font-bold text-[#d01634]">{err}</p>}
        </div>
      </FormSheet>
      {toastEl}
    </>
  );
}
