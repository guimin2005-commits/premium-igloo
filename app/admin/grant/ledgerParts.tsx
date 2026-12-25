"use client";

// 📌 관리 › 지급 내역의 줄 · 묶는 계산(2026-11-15 시안 → 2026-12-23 레벨 설정에서 옮기고 쿠폰 · 코인을 더했다 — 시안 .claude/mockups/admin-tidy/draft-grant)
//    · 같은 때(2분 안) 같은 사유로 여러 명에게 준 건 한 줄(펼치면 명단) — batchRows
//    · 줄에서 다시 지급 · 되돌리기(지급 칸을 채운다) · 이름 누르면 그 유저만 · 날짜 묶음 머리에 그날 합계
//    · 이름 · 사유는 자르지 않고 줄을 바꾼다. 상태 · 요청은 page.tsx · useLedger.ts
import React, { useEffect, useRef, useState } from "react";
import { DateRangePicker, MenuBtn, RowMenu, StatusChip, dayLabel, kstToday, type DayRange, type MenuItem } from "../ui";

export type PayoutLite = {
  _id: string; userName?: string; userId?: string; amount?: number; currency?: string; reason?: string;
  status?: string; error?: string; source?: string; kind?: string; createdAt: string;
};
export type GrantLite = {
  _id: string; ids?: string[]; userName?: string; userId?: string; itemRef?: string; itemName?: string; qty?: number;
  days?: number; adminNote?: string; status: string; createdAt: string;
  bundleName?: string; bundleRef?: string; // 세트로 준 건 — 구성을 한 줄로 묶는다(ids 는 구성 전부)
};
// 내역 한 줄 — 봇(XpLog) · 수동(Payout) · 아이템(Purchase 운영진 지급) · 대기열(Payout 대기 · 처리 중 · 실패)
export type CouponLite = { _id: string; userId: string; userName?: string; couponId: string; code: string; couponName?: string; benefit?: string; reason?: string; status?: string; createdAt: string };
export type CoinLite = { _id: string; userId: string; userName?: string; amount: number; reason?: string; eventKey: string; coinName: string; createdAt: string };
export type LRow = {
  k: string;
  src: "bot" | "manual" | "item" | "coupon" | "coin" | "pending";
  kind: string; // 칩 글자 — 채팅 · 음성 · 출석 · 효과 · 퀘스트 …(수동은 XP · 빙옥, 아이템은 「아이템」)
  at: string;
  userId: string;
  name: string;
  amount?: number;
  unit?: string; // XP · 빙옥 · 코인 이름
  qty?: number;
  note: string;
  base?: string; // 아이템 — 사유를 뺀 글(아이템 이름 · 기간). 묶음 안 사유가 서로 다르면(퇴장 초기화 등) 묶음 줄은 이것만
  status?: string | null;
  error?: string | null;
  payout?: PayoutLite;
  grant?: GrantLite;
  coupon?: CouponLite;
  coin?: CoinLite;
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
  : r.grant?.bundleName ? `s|${r.grant.bundleRef || r.grant.bundleName}`
  : r.src === "item" ? `i|${r.grant?.itemRef || r.grant?.itemName || ""}|${r.grant?.days || 0}|${r.qty || 1}`
  : r.src === "coupon" ? `c|${r.coupon?.couponId}|${r.note}`
  : r.src === "coin" ? `e|${r.coin?.eventKey}|${r.note}`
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
// 그날 합계 — 운영진 지급만(XP · 빙옥 · 코인은 더하기, 아이템 · 쿠폰은 건수)
export function daySum(batches: LBatch[]) {
  let xp = 0, pt = 0, coin = 0, items = 0, coupons = 0, hasXp = false, hasPt = false;
  for (const b of batches) {
    for (const r of b.rows) {
      if (r.src === "manual") {
        if (r.unit === "빙옥") { pt += r.amount || 0; hasPt = true; } else { xp += r.amount || 0; hasXp = true; }
      } else if (r.src === "item") items++;
      else if (r.src === "coupon") coupons++;
      else if (r.src === "coin") coin += r.amount || 0;
    }
  }
  return [hasXp ? `${signedText(xp)} XP` : "", hasPt ? `${signedText(pt)} 빙옥` : "", coin ? `코인 ${coin.toLocaleString()}` : "", items ? `아이템 ${items}건` : "", coupons ? `쿠폰 ${coupons}건` : ""].filter(Boolean).join(", ");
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
const PERIODS = [["all", "전체"], ["today", "오늘"], ["7", "7일"], ["30", "30일"]] as const;
// 거르기 알약 — 옅은 이름 + 지금 값
export const FILTER_PILL = "[&>button]:!h-10 [&>button]:!px-4 [&>button]:!border-[#c4c4c4] [&>button]:hover:!border-[#131313] [&>button]:!text-[13px] [&>button]:!font-extrabold";
export const pillLabel = (name: string, value: string) => <><span className="text-[#8a8a8a] font-bold">{name}</span>{value}</>;
export function PeriodMenu({ value, onChange }: { value: PeriodV; onChange: (v: PeriodV) => void }) {
  const [open, setOpen] = useState(false); // 달력
  const [right, setRight] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); setOpen(false); } };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); window.removeEventListener("keydown", onKey); };
  }, [open]);
  const custom = typeof value === "object" ? value : null;
  const text = custom ? (custom.from === custom.until ? shortDay(custom.from) : `${shortDay(custom.from)}~${shortDay(custom.until)}`) : PERIODS.find(([v]) => v === value)?.[1] || "전체";
  const items: MenuItem[] = [
    ...PERIODS.map(([v, l]) => ({ key: v, label: l, on: value === v, onSelect: () => { setOpen(false); onChange(v); } })),
    { key: "custom", label: "직접", on: !!custom, onSelect: () => {
      const r = wrap.current?.getBoundingClientRect();
      setRight(!!r && r.left + 320 > window.innerWidth - 16);
      setOpen(true);
    } },
  ];
  return (
    <div ref={wrap} className="relative shrink-0">
      <MenuBtn size="md" width={160} label={pillLabel("기간", text)} active={value !== "all"} items={items} className={FILTER_PILL} />
      {open && (
        <div data-admin-layer className={`absolute ${right ? "right-0" : "left-0"} top-full mt-2 z-[70] w-[min(320px,calc(100vw-32px))] rounded-2xl border border-[#ededed] bg-white p-3 shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)] overlay-in`}>
          <DateRangePicker inline label="내역 기간" value={custom} onChange={(v) => { onChange(v); setOpen(false); }} />
        </div>
      )}
    </div>
  );
}

// 목록 끝이 보이면 이어 읽는다 — 끝 줄에 ref 를 붙인다(끝 줄이 나중에 나타나도 걸리게 상태로 쥔다 — 불러오는 동안엔 끝 줄이 없다). n(지금 줄 수)이 바뀔 때마다 다시 봐서, 읽고도 끝이 보이면 또 읽는다
export function useTail(on: boolean, more: () => void, n: number) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const fn = useRef(more);
  useEffect(() => { fn.current = more; });
  useEffect(() => {
    if (!on || !el) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) fn.current(); }, { rootMargin: "240px" });
    io.observe(el);
    return () => io.disconnect();
  }, [el, on, n]);
  return setEl;
}

// ── 줄 ──
// 📌 2026-11-15 상자 걷기(운영자 "박스 UI 남발") — 줄마다 붙던 색 칩 대신 색 글자
const KIND_CLS: Record<string, string> = {
  xp: "text-[#131313]",
  point: "text-[#2d7f75]",
  item: "text-[#3157c8]",
  coupon: "text-[#7a3ea8]",
  coin: "text-[#9a6a00]",
  wait: "text-[#a66400]",
  bot: "text-[#8a8a8a]",
};
function KindChip({ r }: { r: LRow }) {
  const k = r.src === "manual" ? (r.unit === "빙옥" ? "point" : "xp") : r.src === "item" || r.src === "coupon" || r.src === "coin" ? r.src : r.src === "pending" ? "wait" : "bot";
  const l = r.src === "manual" ? (r.unit === "빙옥" ? "빙옥" : "XP") : r.kind;
  return <span className={`shrink-0 w-[42px] text-[12px] font-black whitespace-nowrap ${KIND_CLS[k]}`}>{l}</span>;
}
function AmountText({ rows, className = "" }: { rows: LRow[]; className?: string }) {
  const r0 = rows[0];
  if (r0.src === "item") return <b className={`font-black tabular-nums whitespace-nowrap ${className}`}>×{(r0.qty || 1).toLocaleString()}</b>;
  if (r0.src === "coupon") return <b className={`font-black tabular-nums whitespace-nowrap text-[#7a3ea8] ${className}`}>×1</b>;
  if (r0.amount == null) return null;
  const amts = rows.map((r) => r.amount || 0);
  const same = amts.every((a) => a === amts[0]);
  const v = same ? amts[0] : amts.reduce((a, b) => a + b, 0);
  const pt = r0.unit === "빙옥";
  return (
    <b className={`font-black tabular-nums whitespace-nowrap ${pt ? "text-[#2d7f75]" : r0.src === "coin" ? "text-[#9a6a00]" : v < 0 ? "text-[#b45309]" : "text-[#e91e3f]"} ${className}`}>
      {!same && <small className="mr-1 text-[11px] font-extrabold text-[#8a8a8a]">합</small>}
      {signedText(v)}
      {pt && <small className="ml-0.5 text-[11px]">빙옥</small>}
    </b>
  );
}
// 📌 줄 배치는 화면 폭이 아니라 목록 폭(부르는 쪽의 @container)으로 고른다 — 지급 칸이 열려 목록이 좁아지면 폰과 같은 두 줄 꼴
// 줄 단추 — PC 는 줄에 올리면 오른쪽에 단추로, 폰은 ⋮ 메뉴로
function HoverActions({ items }: { items: MenuItem[] }) {
  return (
    <div className="hidden @2xl:flex absolute inset-y-0 right-[164px] items-center gap-3.5 pl-6 opacity-0 pointer-events-none group-hover/row:opacity-100 group-hover/row:pointer-events-auto group-focus-within/row:opacity-100 group-focus-within/row:pointer-events-auto transition-opacity bg-[linear-gradient(90deg,rgba(247,247,247,0),#f7f7f7_20px)]">
      {items.map((m, i) => (
        <button key={m.key || i} type="button" disabled={m.disabled} onClick={(e) => { e.stopPropagation(); m.onSelect(); }}
          className={`h-[30px] text-[13px] font-extrabold whitespace-nowrap underline underline-offset-[3px] outline-none transition-colors disabled:opacity-40 ${m.danger ? "text-[#d01634] decoration-[#f3c3cc] hover:decoration-[#d01634]" : "text-[#131313] decoration-[#c4c4c4] hover:decoration-[#131313]"}`}>
          {m.label}
        </button>
      ))}
    </div>
  );
}
const WRAP = "break-keep [overflow-wrap:anywhere]";
const NAME_BTN = `min-w-0 ${WRAP} text-left font-black outline-none hover:underline underline-offset-[3px] decoration-[#c4c4c4] focus-visible:underline`;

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
      <div className={`relative flex items-center gap-3 min-h-[52px] px-2 @2xl:px-2.5 py-2 rounded-xl transition-colors ${fresh ? "bg-[#fff4f6] shadow-[inset_3px_0_0_#e91e3f]" : "@2xl:group-hover/row:bg-[#f7f7f7]"}`}>
        <KindChip r={r0} />
        <div className="min-w-0 flex-1 @2xl:flex-none @2xl:w-[200px]">
          <div className="flex items-center gap-2 min-w-0 text-[14px]">
            {many ? (
              <span className={`min-w-0 ${WRAP} font-black`} title={rows.map((r) => r.name).join(", ")}>
                {rows.slice(0, 3).map((r) => r.name).join(", ")}{rows.length > 3 ? ` 외 ${rows.length - 3}명` : ""}
              </span>
            ) : (
              <button type="button" className={NAME_BTN} title={r0.userId} onClick={() => r0.userId && onUser(r0.userId, r0.name)}>{r0.name}</button>
            )}
            {/* PC 는 이름 옆, 폰은 아래 줄(이름이 알약에 밀려 안 보이지 않게) */}
            <span className="hidden @2xl:contents">{pills}</span>
          </div>
          {(note || pills) && (
            <div className="@2xl:hidden mt-0.5 flex items-baseline gap-1.5 min-w-0">
              {pills}
              {note && <p className={`min-w-0 ${WRAP} text-[12px] font-bold text-[#8a8a8a]`}>{note}</p>}
            </div>
          )}
        </div>
        <span className={`hidden @2xl:block min-w-0 flex-1 ${WRAP} text-[13px] font-bold text-[#5a5a5a]`}>{note}</span>
        <span className="hidden @2xl:block w-11 shrink-0 text-[12px] font-bold text-[#8a8a8a] tabular-nums">{hhmm(r0.at)}</span>
        <AmountText rows={rows} className="@2xl:w-[92px] shrink-0 text-right text-[14px]" />
        {actions.length > 0 && <span className="@2xl:hidden -mr-1"><RowMenu label={`${r0.name} 메뉴`} items={actions} /></span>}
        {actions.length > 0 && <HoverActions items={actions} />}
      </div>
      {many && open && (
        <ul className="ml-3 @2xl:ml-[58px] mb-2 border-l-2 border-[#ededed]">
          {rows.map((r) => {
            const s = statusOf(r);
            const acts = subActions(r);
            return (
              <li key={r.k} className="flex items-center gap-3 min-h-10 pl-3 pr-2 @2xl:pr-2.5 text-[13px]">
                <button type="button" className={`${NAME_BTN} @2xl:w-[188px] shrink-0 max-w-[45%] @2xl:max-w-none`} title={r.userId} onClick={() => r.userId && onUser(r.userId, r.name)}>{r.name}</button>
                {s && <StatusChip tone={s.tone} className="shrink-0">{s.l}</StatusChip>}
                {/* 묶음 줄과 사유가 다른 사람만 그 사유를 */}
                <span className={`min-w-0 flex-1 ${WRAP} text-[12px] font-bold text-[#8a8a8a]`}>{r.note !== batchNote ? r.note : ""}</span>
                <span className="hidden @2xl:block w-11 shrink-0 text-[12px] font-bold text-[#8a8a8a] tabular-nums">{hhmm(r.at)}</span>
                <AmountText rows={[r]} className="@2xl:w-[92px] shrink-0 text-right" />
                {acts.length > 0 ? <RowMenu label={`${r.name} 메뉴`} items={acts} /> : <span className="hidden @2xl:block w-8 shrink-0" />}
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}
