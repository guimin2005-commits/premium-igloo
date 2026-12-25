"use client";

// 📌 시즌/이벤트(세션) 창 · 동작 한 벌 — 2026-12-23 승인 시안(.claude/mockups/admin-tidy/draft). 목록(sessions/page.tsx)과 방 머리(RoomHead)가 같이 쓴다.
//    · 이름과 기간은 BasicsSheet 한 곳에서만 고친다(든 것의 이름 · 기간은 서버가 함께 맞춘다 — lib/levelSessionStore syncPartPeriods · syncPartTitles)
//    · 공개는 스위치 하나(usePublish) — 든 것 전부가 따라 켜지고 꺼진다(publishSession). 진행 중인 것을 끌 때만 한 번 묻는다(본 사이트에서 바로 사라진다)
//    · 새로 만들기는 네 단계를 한 창으로(CreateSheet) — PC 는 왼쪽 이름 · 넣을 것 / 오른쪽 달력, 폰은 위아래
import { useCallback, useState } from "react";
import { Btn, ConfirmDialog, DateRangePicker, FormSheet, PeriodText, PickMark, Segmented, inputClass, useMedia } from "./ui";
import { MAX_SESSION_TITLE, SESSION_KINDS, partsFor, sessionState } from "@/lib/levelSessions";
import { loadSessionStore, putSession, useSessionStore, type LevelSession } from "./useAdminRoom";
import { PartPicker, announceRoomChange, type PartPicks } from "./sessionBits";
import { ADMIN_COUNTS_EVENT } from "./adminIndex";

type ToastFn = (msg: string, isError?: boolean) => void;
type SaveResult = { ok: true; session: LevelSession; synced: string[] } | { ok: false; message: string };

async function request(method: string, body: Record<string, unknown>): Promise<SaveResult> {
  const d = await fetch("/api/admin/sessions", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .then((r) => r.json())
    .catch(() => null);
  if (!d?.success) return { ok: false, message: d?.message || "저장하지 못했습니다." };
  if (method === "PUT") putSession(d.session, d.summary);
  window.dispatchEvent(new Event(ADMIN_COUNTS_EVENT));
  return { ok: true, session: d.session, synced: Array.isArray(d.synced) ? d.synced : [] };
}

// ── 공개 스위치 ────────────────────────────────────────
export function usePublish(toast: ToastFn) {
  const [busy, setBusy] = useState("");
  const [ask, setAsk] = useState<LevelSession | null>(null);
  const run = async (s: LevelSession, on: boolean) => {
    setBusy(s.key);
    const r = await request("PUT", { key: s.key, publish: on });
    setBusy("");
    setAsk(null);
    if (!r.ok) return toast(r.message, true);
    announceRoomChange(s.key);
    toast(on ? "공개했습니다." : "비공개로 바꿨습니다.");
  };
  const toggle = (s: LevelSession) => {
    if (busy) return;
    if (s.published && sessionState(s) === "진행 중") return setAsk(s);
    void run(s, !s.published);
  };
  const dialog = (
    <ConfirmDialog
      open={!!ask}
      danger
      title={ask ? `${ask.title} 비공개` : ""}
      body="유저 화면에서 바로 사라집니다."
      confirmLabel="비공개"
      busy={!!busy}
      onCancel={() => setAsk(null)}
      onConfirm={() => { if (ask) void run(ask, false); }}
    />
  );
  return { busy, toggle, dialog };
}

// ── 빼기 · 지우기 ───────────────────────────────────────
export function useSessionActions(toast: ToastFn) {
  const removePart = useCallback(async (s: LevelSession, type: string, label: string) => {
    const r = await request("PUT", { key: s.key, removePart: type });
    toast(r.ok ? `${label} 뺐습니다. 다시 추가하면 설정이 그대로입니다.` : r.message, !r.ok);
    return r.ok ? r.session : null;
  }, [toast]);
  const removeSession = useCallback(async (s: LevelSession) => {
    const d = await fetch(`/api/admin/sessions?key=${encodeURIComponent(s.key)}`, { method: "DELETE" }).then((r) => r.json()).catch(() => null);
    if (!d?.success) {
      toast(d?.message || "지우지 못했습니다.", true);
      return false;
    }
    await loadSessionStore(true);
    toast("지웠습니다.");
    return true;
  }, [toast]);
  return { removePart, removeSession };
}

// ── 기간 고르기(이름과 기간 · 새로 만들기 공용) ─────────────────
type Period = { start: string; end: string; open: boolean }; // open — 끝 없음
const periodOf = (s: LevelSession | null): Period => ({ start: s?.start || "", end: s?.end || "", open: !!s?.start && !s?.end });
function PeriodField({ value, onChange, exceptKey = "" }: { value: Period; onChange: (v: Period) => void; exceptKey?: string }) {
  const { sessions } = useSessionStore();
  const wide = useMedia("(min-width: 768px)");
  return (
    <div>
      <div className="flex items-center justify-between min-h-6 mb-1.5">
        <span className="text-[13px] font-bold">기간</span>
        <button
          type="button"
          aria-pressed={value.open}
          onClick={() => onChange({ ...value, open: !value.open, end: value.open ? value.end || value.start : value.end })}
          className="group/pick inline-flex items-center gap-2 h-8 text-[13px] font-bold text-[#5a5a5a] outline-none focus-visible:underline"
        >
          <PickMark on={value.open} />
          끝 없음
        </button>
      </div>
      <DateRangePicker
        inline={wide}
        openEnd={value.open}
        value={value.start ? { from: value.start, until: value.open ? value.start : value.end || value.start } : null}
        onChange={(v) => onChange({ ...value, start: v.from, end: v.until })}
        busy={sessions.filter((x) => x.kind === "event" && x.key !== exceptKey && x.start).map((x) => ({ from: x.start, until: x.end || x.start, label: x.title }))}
      />
    </div>
  );
}
function NameField({ value, onChange, autoFocus = false, example = "홀리 나이트" }: { value: string; onChange: (v: string) => void; autoFocus?: boolean; example?: string }) {
  return (
    <label className="block">
      <span className="block mb-1.5 text-[13px] font-bold">이름</span>
      <input type="text" autoFocus={autoFocus} value={value} maxLength={MAX_SESSION_TITLE} onChange={(e) => onChange(e.target.value)} placeholder={`예: ${example}`} className={inputClass} />
    </label>
  );
}
const ErrLine = ({ msg }: { msg: string }) => (msg ? <p role="alert" className="mt-4 text-[13px] font-bold text-[#d01634]">{msg}</p> : null);

// ── 이름과 기간 ─────────────────────────────────────────
//    열릴 때마다 새로 붙인다(부르는 쪽이 {session && <BasicsSheet …/>})
export function BasicsSheet({ session, onClose, toast }: { session: LevelSession; onClose: () => void; toast: ToastFn }) {
  const [title, setTitle] = useState(session.title);
  const [period, setPeriod] = useState<Period>(() => periodOf(session));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const isSeason = session.kind === "season";
  const submit = async () => {
    if (busy) return;
    if (!title.trim()) return setErr("이름을 입력해 주십시오.");
    setBusy(true);
    const r = await request("PUT", { key: session.key, title: title.trim(), ...(isSeason ? {} : { start: period.start, end: period.open ? "" : period.end }) });
    setBusy(false);
    if (!r.ok) return setErr(r.message);
    announceRoomChange(session.key);
    toast(r.synced.length ? `저장했습니다. ${r.synced.join(", ")} 기간도 함께 바꿨습니다.` : "저장했습니다.");
    onClose();
  };
  return (
    <FormSheet
      open
      onClose={onClose}
      title="이름과 기간"
      busy={busy}
      width={560}
      onSubmit={submit}
      footer={<><Btn variant="secondary" onClick={onClose} disabled={busy}>취소</Btn><Btn onClick={submit} busy={busy}>저장</Btn></>}
    >
      <div className="mb-5"><NameField value={title} onChange={(v) => { setTitle(v); setErr(""); }} /></div>
      {isSeason ? (
        // 시즌 기간은 시즌 표(lib/season.js SEASONS)가 정한다 — 보기만
        <div>
          <span className="block mb-1.5 text-[13px] font-bold">기간</span>
          <PeriodText from={session.start} until={session.end || null} open={!session.end} />
        </div>
      ) : (
        <PeriodField value={period} onChange={(v) => { setPeriod(v); setErr(""); }} exceptKey={session.key} />
      )}
      <ErrLine msg={err} />
    </FormSheet>
  );
}

// 넣을 수 있는 것 — 그 종류의 것 중 아직 없는 것. 친구 초대는 설정이 하나뿐이라 다른 이벤트에 있으면 고르지 않는다
export const addableOf = (session: LevelSession, sessions: LevelSession[]): string[] =>
  (partsFor(session.kind) as string[]).filter((t) => !session.parts.some((p) => p.type === t) && !(t === "invite" && sessions.some((s) => s.parts.some((p) => p.type === "invite"))));

// ── 추가 ───────────────────────────────────────────────
export function AddPartSheet({ session, onClose, onAdded, toast }: { session: LevelSession; onClose: () => void; onAdded: (s: LevelSession, firstType: string) => void; toast: ToastFn }) {
  const { sessions, sources } = useSessionStore();
  const [types] = useState(() => addableOf(session, sessions)); // 넣는 동안 줄이 하나씩 사라지지 않게 연 순간의 목록
  const [picks, setPicks] = useState<PartPicks>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const list = types.filter((t) => picks[t]?.on);
  const submit = async () => {
    if (busy) return;
    if (!list.length) return setErr("추가할 것을 골라 주십시오.");
    setBusy(true);
    let last: LevelSession | null = null;
    for (const type of list) {
      const r = await request("PUT", { key: session.key, addPart: { type, copyFrom: picks[type].copyFrom } });
      if (!r.ok) {
        setBusy(false);
        return setErr(r.message);
      }
      last = r.session;
    }
    setBusy(false);
    toast("추가했습니다.");
    onClose();
    if (last) onAdded(last, list[0]);
  };
  return (
    <FormSheet
      open
      onClose={onClose}
      title="추가"
      sub={session.title}
      busy={busy}
      width={560}
      onSubmit={submit}
      footer={<><Btn variant="secondary" onClick={onClose} disabled={busy}>취소</Btn><Btn onClick={submit} busy={busy} disabled={!types.length}>추가</Btn></>}
    >
      {types.length ? <PartPicker types={types} picks={picks} onChange={(v) => { setPicks(v); setErr(""); }} sources={sources} /> : <p className="py-8 text-center text-[13px] text-[#8a8a8a]">더 추가할 것이 없습니다.</p>}
      <ErrLine msg={err} />
    </FormSheet>
  );
}

// ── 새로 만들기 ─────────────────────────────────────────
export function CreateSheet({ onClose, onMade, toast }: { onClose: () => void; onMade: (s: LevelSession) => void; toast: ToastFn }) {
  const { sessions, sources } = useSessionStore();
  const [kind, setKind] = useState("event");
  const [title, setTitle] = useState("");
  const [period, setPeriod] = useState<Period>({ start: "", end: "", open: false });
  const [picks, setPicks] = useState<PartPicks>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const isSeason = kind === "season";
  const types = (partsFor(kind) as string[]).filter((t) => t !== "invite" || !sessions.some((s) => s.parts.some((p) => p.type === "invite")));
  const submit = async () => {
    if (busy) return;
    if (!title.trim()) return setErr("이름을 입력해 주십시오.");
    setBusy(true);
    setErr("");
    const r = await request("POST", {
      kind,
      title: title.trim(),
      ...(isSeason ? {} : { start: period.start, end: period.open ? "" : period.end }),
      parts: types.filter((t) => picks[t]?.on).map((type) => ({ type, copyFrom: picks[type].copyFrom })),
    });
    if (!r.ok) {
      setBusy(false);
      return setErr(r.message);
    }
    await loadSessionStore(true);
    setBusy(false);
    toast("만들었습니다.");
    onMade(r.session);
  };
  return (
    <FormSheet
      open
      onClose={onClose}
      title="새로 만들기"
      busy={busy}
      width={isSeason ? 560 : 720}
      onSubmit={submit}
      footer={<><Btn variant="secondary" onClick={onClose} disabled={busy}>취소</Btn><Btn onClick={submit} busy={busy}>만들기</Btn></>}
    >
      <div className={isSeason ? "" : "md:grid md:grid-cols-2 md:gap-8"}>
        <div className="min-w-0">
          <div className="mb-4"><Segmented options={SESSION_KINDS} value={kind} onChange={(v) => { setKind(v); setPicks({}); setErr(""); }} /></div>
          <div className="mb-5"><NameField autoFocus example={isSeason ? "시즌 4" : undefined} value={title} onChange={(v) => { setTitle(v); setErr(""); }} /></div>
          {!isSeason && <div className="mb-5 md:hidden"><PeriodField value={period} onChange={setPeriod} /></div>}
          <span className="block mb-1 text-[13px] font-bold">넣을 것</span>
          <PartPicker types={types} picks={picks} onChange={setPicks} sources={sources} />
        </div>
        {!isSeason && <div className="hidden md:block min-w-0"><PeriodField value={period} onChange={setPeriod} /></div>}
      </div>
      <ErrLine msg={err} />
    </FormSheet>
  );
}
