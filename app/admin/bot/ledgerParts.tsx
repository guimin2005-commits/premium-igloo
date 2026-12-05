"use client";

// 📌 2026-11-15 레벨 설정 › 지급·내역 다시 짜기(운영자 「이대로 만들어」 — 시안 .claude/mockups/admin-level/ledger/시안-지급내역.png)
//    운영자 반려 "개선이 아니라 퇴보 · 편의 기능도 없어 · 달라진 것도 없어" 뒤의 판:
//    · 운영진 지급 | 봇 자동 두 보기 — 수동 · 아이템 · 대기가 봇 로그 14만 건에 묻히지 않게
//    · 같은 때(2분 안) 같은 사유로 여러 명에게 준 건 한 줄(펼치면 명단) — batchRows
//    · 줄에서 다시 지급 · 되돌리기(오른쪽 지급 칸을 채운다) · 이름 누르면 그 유저만
//    · 기간 거르기(전체 · 오늘 · 7일 · 30일 · 기간) · 날짜 묶음 머리에 그날 합계
//    여기는 그리는 부품과 묶는 계산만. 상태 · 요청 · 지급 칸은 page.tsx
import React, { useEffect, useRef, useState } from "react";
import { parseTargetKeys, MAX_TARGETS } from "@/lib/adminTargetKeys";
import { DateRangePicker, RowMenu, StatusChip, dayLabel, kstToday, type DayRange, type MenuItem } from "../ui";

export type PayoutLite = {
  _id: string; userName?: string; userId?: string; amount?: number; currency?: string; reason?: string;
  status?: string; error?: string; source?: string; kind?: string; createdAt: string;
};
export type GrantLite = {
  _id: string; ids?: string[]; userName?: string; userId?: string; itemRef?: string; itemName?: string; qty?: number;
  days?: number; adminNote?: string; status: string; createdAt: string;
};
// 내역 한 줄 — 봇(XpLog) · 수동(Payout) · 아이템(Purchase 운영진 지급) · 대기열(Payout 대기 · 처리 중 · 실패)
export type LRow = {
  k: string;
  src: "bot" | "manual" | "item" | "pending";
  kind: string; // 칩 글자 — 채팅 · 음성 · 출석 · 효과 · 퀘스트 …(수동은 XP · 빙옥, 아이템은 「아이템」)
  at: string;
  userId: string;
  name: string;
  amount?: number;
  unit?: "XP" | "빙옥";
  qty?: number;
  note: string;
  base?: string; // 아이템 — 사유를 뺀 글(아이템 이름 · 기간). 묶음 안 사유가 서로 다르면(퇴장 초기화 등) 묶음 줄은 이것만
  status?: string | null;
  error?: string | null;
  payout?: PayoutLite;
  grant?: GrantLite;
};
export type LBatch = { k: string; rows: LRow[] };
export type StatusOf = (r: LRow) => { l: string; tone: "ok" | "warn" | "bad" | "info" | "neutral" } | null;

const KST = 9 * 3600e3;
const ms = (at: string) => new Date(at).getTime();
export const kstDayOf = (at: string) => new Date(ms(at) + KST).toISOString().slice(0, 10);
const hhmm = (at: string) => new Date(ms(at) + KST).toISOString().slice(11, 16);
export const signedText = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toLocaleString()}`;

// ── 한 번에 준 건 묶기 — 시간순(새 것 위) 목록에서 붙어 있는 줄만. 같은 종류 · 같은 부호 · 같은 사유(아이템은 같은 아이템 · 기간 · 수량),
//    바로 앞 줄과 2분 안, 이미 든 사람은 다시 넣지 않는다(같은 사람에게 두 번 준 건 두 줄). 대기열 · 봇 줄은 묶지 않는다.
//    아이템은 사유를 보지 않는다 — 나중에 몇 명만 사유가 바뀌어도(「· 퇴장 초기화」 덧붙음 등) 한 번에 준 묶음이 쪼개지지 않게
export const BATCH_GAP_MS = 120e3;
const batchKey = (r: LRow) =>
  r.src === "manual" ? `m|${r.unit}|${(r.amount || 0) < 0 ? "-" : "+"}|${r.note}`
  : r.src === "item" ? `i|${r.grant?.itemRef || r.grant?.itemName || ""}|${r.grant?.days || 0}|${r.qty || 1}`
  : "";
export function batchRows(rows: LRow[]): LBatch[] {
  const out: LBatch[] = [];
  for (const r of rows) {
    const k = batchKey(r);
    const last = out[out.length - 1];
    const prev = last?.rows[last.rows.length - 1];
    if (k && last && prev && batchKey(last.rows[0]) === k && Math.abs(ms(prev.at) - ms(r.at)) <= BATCH_GAP_MS && !last.rows.some((x) => x.userId && x.userId === r.userId)) {
      last.rows.push(r);
    } else {
      out.push({ k: r.k, rows: [r] });
    }
  }
  return out;
}
// 날짜 묶음(KST)
export function byDay(batches: LBatch[]) {
  const out: { day: string; items: LBatch[] }[] = [];
  for (const b of batches) {
    const d = kstDayOf(b.rows[0].at);
    const last = out[out.length - 1];
    if (last && last.day === d) last.items.push(b);
    else out.push({ day: d, items: [b] });
  }
  return out;
}
export const dayHead = (day: string) => (day === kstToday() ? `오늘 ${dayLabel(day)}` : dayLabel(day));
// 그날 합계 — 운영진 지급만(XP · 빙옥 부호 더하기 · 아이템 건수)
export function daySum(batches: LBatch[]) {
  let xp = 0, pt = 0, items = 0, hasXp = false, hasPt = false;
  for (const b of batches) {
    for (const r of b.rows) {
      if (r.src === "manual") {
        if (r.unit === "빙옥") { pt += r.amount || 0; hasPt = true; } else { xp += r.amount || 0; hasXp = true; }
      } else if (r.src === "item") items++;
    }
  }
  return [hasXp ? `${signedText(xp)} XP` : "", hasPt ? `${signedText(pt)} 빙옥` : "", items ? `아이템 ${items}건` : ""].filter(Boolean).join(", ");
}

// ── 기간 ──
export type PeriodV = "all" | "today" | "7" | "30" | DayRange;
const at0 = (day: string) => new Date(Date.parse(`${day}T00:00:00+09:00`)).toISOString();
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export function periodSpan(p: PeriodV): { since?: string; until?: string } {
  const today = kstToday();
  if (p === "all") return {};
  if (p === "today") return { since: at0(today) };
  if (p === "7") return { since: at0(addDays(today, -6)) };
  if (p === "30") return { since: at0(addDays(today, -29)) };
  return { since: at0(p.from), until: at0(addDays(p.until, 1)) };
}
const shortDay = (day: string) => `${Number(day.slice(5, 7))}.${Number(day.slice(8, 10))}`;
export function PeriodPills({ value, onChange }: { value: PeriodV; onChange: (v: PeriodV) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); setOpen(false); } };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); window.removeEventListener("keydown", onKey); };
  }, [open]);
  const custom = typeof value === "object" ? value : null;
  // 📌 2026-11-15 상자 걷기 — 테 묶음 · 검정 칸 대신 글자 고르기(고른 것 검정 + 밑줄, 굵기 같게)
  const seg = "h-8 text-[13px] font-extrabold whitespace-nowrap outline-none transition-colors focus-visible:underline";
  return (
    <div ref={wrap} className="relative inline-flex shrink-0">
      <div role="group" aria-label="기간" className="inline-flex items-center gap-x-3.5">
        {(["all", "today", "7", "30"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => { onChange(v); setOpen(false); }}
            className={`${seg} ${value === v ? "text-[#131313] shadow-[inset_0_-2px_0_#131313]" : "text-[#5a5a5a] hover:text-[#131313]"}`}>
            {{ all: "전체", today: "오늘", "7": "7일", "30": "30일" }[v]}
          </button>
        ))}
        <button type="button" aria-pressed={!!custom} aria-expanded={open} onClick={() => setOpen((o) => !o)}
          className={`${seg} tabular-nums ${custom ? "text-[#131313] shadow-[inset_0_-2px_0_#131313]" : "text-[#5a5a5a] hover:text-[#131313]"}`}>
          {custom ? (custom.from === custom.until ? shortDay(custom.from) : `${shortDay(custom.from)}~${shortDay(custom.until)}`) : "기간"} <span aria-hidden className="text-[10px] opacity-70">▾</span>
        </button>
      </div>
      {open && (
        <div data-admin-layer className="absolute right-0 top-full mt-2 z-[70] w-[min(320px,calc(100vw-32px))] rounded-2xl border border-[#ededed] bg-white p-3 shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)] overlay-in">
          <DateRangePicker inline label="내역 기간" value={custom} onChange={(v) => { onChange(v); setOpen(false); }} />
        </div>
      )}
    </div>
  );
}

// ── 줄 ──
// 📌 2026-11-15 상자 걷기(운영자 "박스 UI 남발") — 줄마다 붙던 색 칩 대신 색 글자
const KIND_CLS: Record<string, string> = {
  xp: "text-[#131313]",
  point: "text-[#2d7f75]",
  item: "text-[#3157c8]",
  wait: "text-[#a66400]",
  bot: "text-[#8a8a8a]",
};
function KindChip({ r }: { r: LRow }) {
  const k = r.src === "manual" ? (r.unit === "빙옥" ? "point" : "xp") : r.src === "item" ? "item" : r.src === "pending" ? "wait" : "bot";
  const l = r.src === "manual" ? (r.unit === "빙옥" ? "빙옥" : "XP") : r.kind;
  return <span className={`shrink-0 w-[42px] text-[12px] font-black whitespace-nowrap ${KIND_CLS[k]}`}>{l}</span>;
}
function AmountText({ rows, className = "" }: { rows: LRow[]; className?: string }) {
  const r0 = rows[0];
  if (r0.src === "item") return <b className={`font-black tabular-nums whitespace-nowrap ${className}`}>×{(r0.qty || 1).toLocaleString()}</b>;
  if (r0.amount == null) return null;
  const amts = rows.map((r) => r.amount || 0);
  const same = amts.every((a) => a === amts[0]);
  const v = same ? amts[0] : amts.reduce((a, b) => a + b, 0);
  const pt = r0.unit === "빙옥";
  return (
    <b className={`font-black tabular-nums whitespace-nowrap ${pt ? "text-[#2d7f75]" : v < 0 ? "text-[#b45309]" : "text-[#e91e3f]"} ${className}`}>
      {!same && <small className="mr-1 text-[11px] font-extrabold text-[#8a8a8a]">합</small>}
      {signedText(v)}
      {pt && <small className="ml-0.5 text-[11px]">빙옥</small>}
    </b>
  );
}
// 줄 단추 — PC 는 줄에 올리면 오른쪽에 단추로, 폰은 ⋮ 메뉴로
function HoverActions({ items }: { items: MenuItem[] }) {
  return (
    <div className="hidden md:flex absolute top-0 h-[52px] right-[164px] items-center gap-3.5 pl-6 opacity-0 pointer-events-none group-hover/row:opacity-100 group-hover/row:pointer-events-auto group-focus-within/row:opacity-100 group-focus-within/row:pointer-events-auto transition-opacity bg-[linear-gradient(90deg,rgba(247,247,247,0),#f7f7f7_20px)]">
      {items.map((m, i) => (
        <button key={m.key || i} type="button" disabled={m.disabled} onClick={(e) => { e.stopPropagation(); m.onSelect(); }}
          className={`h-[30px] text-[13px] font-extrabold whitespace-nowrap underline underline-offset-[3px] outline-none transition-colors disabled:opacity-40 ${m.danger ? "text-[#d01634] decoration-[#f3c3cc] hover:decoration-[#d01634]" : "text-[#131313] decoration-[#c4c4c4] hover:decoration-[#131313]"}`}>
          {m.label}
        </button>
      ))}
    </div>
  );
}
const NAME_BTN = "min-w-0 truncate text-left font-black outline-none hover:underline underline-offset-[3px] decoration-[#c4c4c4] focus-visible:underline";

export function LedgerItem({ batch, open, onToggle, onUser, actions, subActions, statusOf, fresh, dim }: {
  batch: LBatch;
  open: boolean;
  onToggle: () => void;
  onUser: (userId: string, name: string) => void;
  actions: MenuItem[];
  subActions: (r: LRow) => MenuItem[];
  statusOf: StatusOf;
  fresh: boolean;
  dim?: boolean;
}) {
  const rows = batch.rows;
  const r0 = rows[0];
  const many = rows.length > 1;
  // 묶음 줄의 상태 — 다 같으면 그 칩, 몇 명만 다르면 「만료 1」처럼 그 수(나머지는 펼친 명단에서)
  let st = statusOf(r0);
  if (many) {
    const cnt = new Map<string, { l: string; tone: NonNullable<ReturnType<StatusOf>>["tone"]; n: number }>();
    for (const r of rows) { const s = statusOf(r); if (s) { const c = cnt.get(s.l) || { ...s, n: 0 }; c.n++; cnt.set(s.l, c); } }
    const top = [...cnt.values()].sort((a, b) => b.n - a.n)[0];
    st = top ? { l: top.n === rows.length ? top.l : `${top.l} ${top.n}`, tone: top.tone } : null;
  }
  const mixed = many && rows.some((r) => r.note !== r0.note);
  const note = [mixed ? r0.base || r0.note : r0.note, r0.error].filter(Boolean).join(", ");
  const batchNote = mixed ? r0.base || r0.note : r0.note;
  const pills = many || st ? (
    <>
      {many && (
        <button type="button" aria-expanded={open} onClick={onToggle}
          className="shrink-0 inline-flex items-center gap-0.5 h-[22px] text-[12px] font-extrabold text-[#5a5a5a] hover:text-[#131313] outline-none focus-visible:underline">
          {rows.length}명<span aria-hidden className={`text-[9px] transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
        </button>
      )}
      {st && <StatusChip tone={st.tone} className="shrink-0">{st.l}</StatusChip>}
    </>
  ) : null;
  return (
    <li className={`group/row relative border-b border-[#f2f2f2] ${dim ? "opacity-60" : ""}`}>
      <div className={`flex items-center gap-3 min-h-[52px] px-2 md:px-2.5 py-2 rounded-xl transition-colors ${fresh ? "bg-[#fff4f6] shadow-[inset_3px_0_0_#e91e3f]" : "md:group-hover/row:bg-[#f7f7f7]"}`}>
        <KindChip r={r0} />
        <div className="min-w-0 flex-1 md:flex-none md:w-[200px]">
          <div className="flex items-center gap-2 min-w-0 text-[14px]">
            {many ? (
              <span className="min-w-0 truncate font-black" title={rows.map((r) => r.name).join(", ")}>
                {rows.slice(0, 3).map((r) => r.name).join(", ")}{rows.length > 3 ? ` 외 ${rows.length - 3}명` : ""}
              </span>
            ) : (
              <button type="button" className={NAME_BTN} title={r0.userId} onClick={() => r0.userId && onUser(r0.userId, r0.name)}>{r0.name}</button>
            )}
            {/* PC 는 이름 옆, 폰은 아래 줄(이름이 알약에 밀려 안 보이지 않게) */}
            <span className="hidden md:contents">{pills}</span>
          </div>
          {(note || pills) && (
            <div className="md:hidden mt-0.5 flex items-center gap-1.5 min-w-0">
              {pills}
              {note && <p className="min-w-0 truncate text-[12px] font-bold text-[#8a8a8a]">{note}</p>}
            </div>
          )}
        </div>
        <span className="hidden md:block min-w-0 flex-1 truncate text-[13px] font-bold text-[#5a5a5a]" title={note}>{note}</span>
        <span className="hidden md:block w-11 shrink-0 text-[12px] font-bold text-[#8a8a8a] tabular-nums">{hhmm(r0.at)}</span>
        <AmountText rows={rows} className="w-[92px] shrink-0 text-right text-[14px]" />
        {actions.length > 0 && <span className="md:hidden -mr-1"><RowMenu label={`${r0.name} 메뉴`} items={actions} /></span>}
      </div>
      {actions.length > 0 && <HoverActions items={actions} />}
      {many && open && (
        <ul className="ml-3 md:ml-[58px] mb-2 border-l-2 border-[#ededed]">
          {rows.map((r) => {
            const s = statusOf(r);
            const acts = subActions(r);
            return (
              <li key={r.k} className="flex items-center gap-3 min-h-10 pl-3 pr-2 md:pr-2.5 text-[13px]">
                <button type="button" className={`${NAME_BTN} md:w-[188px] shrink-0 max-w-[45%] md:max-w-none`} title={r.userId} onClick={() => r.userId && onUser(r.userId, r.name)}>{r.name}</button>
                {s && <StatusChip tone={s.tone} className="shrink-0">{s.l}</StatusChip>}
                {/* 묶음 줄과 사유가 다른 사람만 그 사유를 */}
                <span className="min-w-0 flex-1 truncate text-[12px] font-bold text-[#8a8a8a]" title={r.note !== batchNote ? r.note : undefined}>{r.note !== batchNote ? r.note : ""}</span>
                <span className="hidden md:block w-11 shrink-0 text-[12px] font-bold text-[#8a8a8a] tabular-nums">{hhmm(r.at)}</span>
                <AmountText rows={[r]} className="w-[92px] shrink-0 text-right" />
                {acts.length > 0 ? <RowMenu label={`${r.name} 메뉴`} items={acts} /> : <span className="hidden md:block w-8 shrink-0" />}
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

// ── 대상 칸 — 이름 · ID 를 넣으면 칸 안에 알약(찾음 ✓ · 못 찾음 ✕ · 이름 겹침 ?), Enter · 쉼표 · 붙여 넣기 · 칸 밖 누르기로 확정 ──
//    value 는 예전 칸과 같은 줄바꿈 목록(lib/adminTargetKeys) — 미리 확인(useTargetCheck)과 지급 요청이 같은 키를 쓴다
type CheckShown = {
  found: { userId: string; name: string; username: string; xp?: number; level?: number; point?: number }[];
  missing: string[];
  ambiguous: { key: string; candidates: { userId: string; name: string }[] }[];
} | null;
export function TargetTags({ value, onChange, shown, pending, disabled = false, placeholder = "이름 또는 ID" }: {
  value: string;
  onChange: (v: string) => void;
  shown: CheckShown;
  pending: boolean;
  disabled?: boolean;
  placeholder?: string;
}) {
  const keys: string[] = parseTargetKeys(value);
  const [draft, setDraft] = useState("");
  const [amb, setAmb] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const commit = (text: string) => {
    const add: string[] = parseTargetKeys(text);
    setDraft("");
    if (!add.length) return;
    const next = [...keys];
    for (const k of add) if (!next.includes(k)) next.push(k);
    onChange(next.join("\n"));
  };
  const remove = (k: string) => onChange(keys.filter((x) => x !== k).join("\n"));
  const foundOf = (k: string) => shown?.found.find((f) => f.userId === k || f.username === k || f.name === k);
  const ambOpen = shown?.ambiguous.find((a) => a.key === amb);
  if (disabled) {
    return <div className="flex items-center min-h-10 px-3 rounded-lg border border-[#e0e0e0] bg-[#f2f2f2] text-[14px] font-bold text-[#5a5a5a]">전체 유저</div>;
  }
  return (
    <div>
      <div
        onClick={() => input.current?.focus()}
        className="flex flex-wrap items-center gap-1.5 min-h-10 max-h-[132px] overflow-y-auto px-2 py-1.5 rounded-lg border border-[#a3a3a3] bg-white cursor-text transition-colors focus-within:border-[#131313] focus-within:ring-2 focus-within:ring-[#131313]/10"
      >
        {keys.map((k) => {
          const f = foundOf(k);
          const miss = shown?.missing.includes(k);
          const isAmb = shown?.ambiguous.some((a) => a.key === k);
          const cls = f ? "bg-[#ecf7ef] text-[#1d6b36]" : miss ? "bg-[#fdecef] text-[#b4122d]" : isAmb ? "bg-[#fff4e0] text-[#a66400]" : "bg-[#f2f2f2] text-[#5a5a5a]";
          return (
            <span key={k} className={`inline-flex items-center gap-1 h-[26px] max-w-full pl-2.5 pr-1 rounded-full text-[13px] font-extrabold ${cls} ${pending && !f && !miss && !isAmb ? "animate-pulse" : ""}`}>
              {isAmb ? (
                <button type="button" onClick={(e) => { e.stopPropagation(); setAmb(amb === k ? null : k); }} className="min-w-0 truncate outline-none" title="누가 맞는지 고르기">{k} ?</button>
              ) : (
                <span className="min-w-0 truncate" title={f ? f.userId : k}>{f ? f.name : k}</span>
              )}
              {f && <i aria-hidden className="not-italic shrink-0 inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#1f9d55] text-white text-[9px]">✓</i>}
              {miss && <i aria-hidden className="not-italic shrink-0 text-[10px]">✕</i>}
              <button type="button" aria-label={`${f ? f.name : k} 빼기`} onClick={(e) => { e.stopPropagation(); remove(k); }}
                className="shrink-0 inline-flex items-center justify-center w-[18px] h-[18px] rounded-full text-[11px] opacity-60 hover:opacity-100 hover:bg-black/5 outline-none focus-visible:opacity-100">×</button>
            </span>
          );
        })}
        <input
          ref={input}
          value={draft}
          onChange={(e) => {
            const v = e.target.value;
            if (/[,\n]/.test(v)) commit(v);
            else setDraft(v);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter") { e.preventDefault(); commit(draft); }
            else if (e.key === "Backspace" && !draft && keys.length) remove(keys[keys.length - 1]);
          }}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text");
            if (/[\n\r,]/.test(text)) { e.preventDefault(); commit(`${draft}${text}`); }
          }}
          onBlur={() => commit(draft)}
          spellCheck={false}
          aria-label="지급 대상"
          placeholder={keys.length ? "" : placeholder}
          className="flex-1 min-w-[80px] h-[26px] bg-transparent text-[14px] font-bold outline-none placeholder:text-[#a3a3a3] placeholder:font-medium"
        />
      </div>
      {keys.length > MAX_TARGETS && <p className="mt-1.5 text-[12px] font-bold text-[#d01634]">한 번에 {MAX_TARGETS}명까지</p>}
      {ambOpen && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {ambOpen.candidates.map((c) => (
            <button key={c.userId} type="button" onClick={() => { onChange(keys.map((x) => (x === ambOpen.key ? c.userId : x)).join("\n")); setAmb(null); }}
              className="inline-flex items-center h-7 text-[12px] font-extrabold underline underline-offset-[3px] decoration-[#c4c4c4] hover:decoration-[#131313] outline-none">
              {c.name || "이름 없음"}<span className="ml-1.5 text-[#a3a3a3] tabular-nums">{c.userId}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
