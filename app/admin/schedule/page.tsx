"use client";

// 📌 SYSTEM : LEVEL 「일정」 — 핫타임 일정(2026-11-14 운영자 「ㄱ」 시안 .claude/mockups/admin-level/step2/시안-2단계-핫타임일정.png · hot.mjs)
//    위 달력(이번 달 · 핫타임 검정 줄 · 기간제 부스트 파랑 줄 · 세션 회색 줄, 칩으로 켜고 끔) + 아래 목록(예정 · 진행 중 · 종료 탭).
//    줄 · 달력의 막대를 누르면 오른쪽 시트(여러 칸을 고치는 한 건이라 시트 — 운영자 "시트 남발 금지"), ⋮ 메뉴는 복제 · 끄기/켜기 · 삭제(바로 삭제 → 되돌리기).
//    핫타임 규칙: 기간 · 시간대가 둘 다 겹치면 저장 안 됨(lib/hotTime hotTimeOverlap — API 도 같은 판정), 지금 걸린 한 줄만 적용, 기간이 지나면 저절로 종료.
//    저장은 app/api/admin/hot-times(줄 하나씩).
//    📌 2026-11-14 개편 4단계 — 기간제 부스트도 여기서 고친다(레벨 설정 › 정책에서 옮김). 저장은 app/api/xp-boost. 부스트끼리는 겹쳐도 된다(봇이 더한다).
//       새 일정은 단추 하나 — 시트 맨 위에서 핫타임 | 기간제 부스트를 고른다. 세션은 보기만
//    📌 2026-11-15 운영자 "그냥 평소에도 나오게" — 1280 이상은 오른쪽 칸이 달력 옆에 늘 붙어 있다(DetailPane docked).
//       고르는 줄이 없으면 빈 「새 일정」, 닫기 · 저장 · 삭제 뒤에도 빈 「새 일정」으로 돌아온다(빈 칸이면 닫기 단추 없음 · 머리 「＋ 새 일정」 단추도 없음).
//       고친 게 없으면 저장이 꺼진다(Ctrl+S 로 빈 줄이 저장되지 않게). 1280 미만 · 폰은 예전 그대로(단추 → 시트)
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Dropdown from "../../components/Dropdown";
import {
  AdminPage, Btn, DetailPane, RowMenu, PhaseChip, phaseOf, PeriodText, Stepper, DateRangePicker, PanelSkeleton, TopProgress, UnderlineTabs, Switch, Segmented,
  inputClass, kstToday, useAdminGuard, useMedia, useToast, sfxTick, type TimeWindow, type MenuItem, type Phase,
} from "../ui";
import { hotDayStart, hotDayEnd, hotTimeOverlap } from "@/lib/hotTime";

type Hot = { id: string; name: string; on: boolean; from: string; until: string; weekdayMult: number; weekendMult: number; time: TimeWindow };
type Boost = {
  _id: string; name: string; startAt: string; endAt: string; boostXp: number;
  targetRoleId?: string; targetRoleName?: string; targetChannelId?: string; targetChannelName?: string; targetChannelType?: string;
};
// 부스트 시트 — 날짜(KST) + 시작 · 종료 시(0~24). 24시 = 다음 날 0시
type BForm = { id: string; name: string; targetRoleId: string; targetChannelId: string; boostXp: string; from: string; until: string; fromHour: number; untilHour: number };
type Sess = { key: string; title: string; start: string; end: string };
const EMPTY: Hot = { id: "", name: "", on: true, from: "", until: "", weekdayMult: 1.5, weekendMult: 2, time: null };
const EMPTY_B: BForm = { id: "", name: "", targetRoleId: "", targetChannelId: "", boostXp: "", from: "", until: "", fromHour: 0, untilHour: 24 };
const KST = 9 * 3600e3;
const DAY = 864e5;
const dayOfIso = (v: string, end = false) => (v ? new Date(new Date(v).getTime() - (end ? 1 : 0) + KST).toISOString().slice(0, 10) : "");
// 줄의 기간 → ms(시작일 0시 · 끝나는 날 다음 날 0시) — 상태 칩 · 겹침
const msOf = (h: Hot) => ({ from: h.from ? new Date(hotDayStart(h.from) as string).getTime() : null, until: h.until ? new Date(hotDayEnd(h.until) as string).getTime() : null });
const asStore = (h: Hot) => ({ ...h, from: hotDayStart(h.from), until: hotDayEnd(h.until) });
const multText = (n: number) => `×${Number.isInteger(n) ? n : n.toFixed(1)}`;
const kstHour = (iso: string) => new Date(new Date(iso).getTime() + KST).getUTCHours();
const boostToForm = (b: Boost): BForm => {
  const eh = kstHour(b.endAt);
  return {
    id: b._id, name: b.name || "", targetRoleId: b.targetRoleId || "", targetChannelId: b.targetChannelId || "", boostXp: b.boostXp ? String(b.boostXp) : "",
    from: dayOfIso(b.startAt), fromHour: kstHour(b.startAt), until: eh === 0 ? dayOfIso(b.endAt, true) : dayOfIso(b.endAt), untilHour: eh === 0 ? 24 : eh,
  };
};
const atKst = (day: string, hour: number) => new Date(Date.parse(`${day}T00:00:00+09:00`) + hour * 3600e3).toISOString();
const boostSpan = (f: BForm) => ({ startAt: f.from ? atKst(f.from, f.fromHour) : "", endAt: f.until ? atKst(f.until, f.untilHour) : "" });
const hourText = (f: BForm) => [f.fromHour ? `${f.fromHour}시부터` : "", f.untilHour !== 24 ? `${f.untilHour}시까지` : ""].filter(Boolean).join(" ");
const CH_ICON: Record<string, string> = { text: "#", voice: "🔊", category: "📁" };
const boostTarget = (b: Boost) => `${b.targetRoleName || "전체 유저"}, ${b.targetChannelName ? `${CH_ICON[b.targetChannelType || ""] || "#"}${b.targetChannelName}` : "모든 채널"}`;
const HOURS_FROM = Array.from({ length: 24 }, (_, i) => i);
const HOURS_UNTIL = Array.from({ length: 24 }, (_, i) => i + 1);
type Tab = "soon" | "live" | "done";
const TAB_OF: Record<string, Tab> = { prep: "soon", soon: "soon", live: "live", done: "done" };
type Row =
  | { key: string; kind: "hot"; h: Hot; phase: Phase; dday: number | null; from: string; until: string }
  | { key: string; kind: "boost"; b: Boost; f: BForm; phase: Phase; dday: number | null; from: string; until: string };

// ── 달력 — 주마다 한 줄, 그 주에 걸친 일정을 막대로(겹치면 아래 칸으로) ──
type Bar = { key: string; kind: "hot" | "boost" | "session" | "draft"; label: string; from: string; until: string; hot?: Hot; boost?: Boost; dim?: boolean };
const BAR_CLS: Record<Bar["kind"], string> = {
  hot: "bg-[#131313] text-white",
  boost: "bg-[#e8efff] text-[#3157c8]",
  session: "bg-[#ededed] text-[#5a5a5a]",
  // 시트에서 고르는 중인 기간 — 큰 달력에 빨간 점선으로 미리(저장 전)
  draft: "bg-[#e91e3f]/10 text-[#d01634] outline outline-1 outline-dashed outline-[#e91e3f]/60 -outline-offset-1",
};
function MonthCalendar({ y, m, bars, today, onPickDay, onPickBar }: { y: number; m: number; bars: Bar[]; today: string; onPickDay: (day: string) => void; onPickBar: (b: Bar) => void }) {
  const first = new Date(Date.UTC(y, m, 1));
  const startNum = Math.round(first.getTime() / DAY) - first.getUTCDay(); // 그 주 일요일
  const lastNum = Math.round(Date.UTC(y, m + 1, 0) / DAY);
  const weeks: number[] = [];
  for (let w = startNum; w <= lastNum; w += 7) weeks.push(w);
  const num = (d: string) => Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / DAY);
  const dayStr = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
  const todayN = num(today);
  return (
    <div className="rounded-2xl border border-[#ededed] overflow-hidden">
      <div className="grid grid-cols-7 border-b border-[#ededed] bg-[#fafafa]">
        {"일월화수목금토".split("").map((w) => <span key={w} className="py-1.5 text-center text-[11px] font-extrabold text-[#a3a3a3]">{w}</span>)}
      </div>
      {weeks.map((w) => {
        // 이 주에 걸친 막대 — 칸(줄) 나누기: 앞 막대와 안 겹치는 가장 위 칸
        const segs = bars
          .map((b) => ({ b, s: Math.max(num(b.from), w), e: Math.min(num(b.until || b.from), w + 6) }))
          .filter((x) => x.s <= x.e)
          .sort((a, b) => a.s - b.s || b.e - b.s - (a.e - a.s));
        const lanes: number[] = [];
        const placed = segs.map((x) => {
          let l = lanes.findIndex((end) => end < x.s);
          if (l < 0) { l = lanes.length; lanes.push(x.e); } else lanes[l] = x.e;
          return { ...x, lane: l };
        });
        // 📌 2026-11-15 운영자 "달력 1:1 비율로" — 날짜 칸은 정사각형(줄 높이 = 폭 / 7, 화면이 크면 같이 커진다). 막대가 칸보다 많으면 그만큼만 늘린다
        const need = 30 + lanes.length * 20 + 6;
        return (
          <div key={w} className="relative border-b border-[#ededed] last:border-b-0" style={{ aspectRatio: "7 / 1", minHeight: need }}>
            <div className="absolute inset-0 grid grid-cols-7">
              {Array.from({ length: 7 }, (_, i) => {
                const n = w + i;
                const inMonth = new Date(n * DAY).getUTCMonth() === m;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onPickDay(dayStr(n))}
                    aria-label={`${dayStr(n)} 새 일정`}
                    className={`flex items-start text-left px-2 pt-1.5 border-r border-[#ededed] last:border-r-0 outline-none focus-visible:bg-[#f7f7f7] hover:bg-[#fafafa] ${inMonth ? "" : "bg-[#fcfcfc]"}`}
                  >
                    <span className={`inline-flex items-center justify-center min-w-5 h-5 rounded-full text-[11px] font-extrabold tabular-nums ${n === todayN ? "bg-[#e91e3f] text-white px-1" : !inMonth || n < todayN ? "text-[#c4c4c4]" : "text-[#5a5a5a]"}`}>
                      {new Date(n * DAY).getUTCDate()}
                    </span>
                  </button>
                );
              })}
            </div>
            {placed.map(({ b, s, e, lane }) => {
              const startsHere = num(b.from) === s;
              const endsHere = num(b.until || b.from) === e;
              const style = { left: `calc(${((s - w) / 7) * 100}% + ${startsHere ? 4 : 0}px)`, width: `calc(${((e - s + 1) / 7) * 100}% - ${(startsHere ? 4 : 0) + (endsHere ? 4 : 0)}px)`, top: 28 + lane * 20 };
              const cls = `absolute h-[17px] px-2 text-[10px] font-extrabold leading-[17px] whitespace-nowrap overflow-hidden text-ellipsis ${BAR_CLS[b.kind]} ${startsHere ? "rounded-l-full" : ""} ${endsHere ? "rounded-r-full" : ""} ${b.dim ? "opacity-45" : ""}`;
              return b.hot || b.boost ? (
                <button key={`${b.key}:${w}`} type="button" onClick={() => onPickBar(b)} title={b.label} className={`${cls} text-left outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40`} style={style}>
                  {startsHere || s === w ? b.label : " "}
                </button>
              ) : (
                <span key={`${b.key}:${w}`} title={b.label} className={`${cls} pointer-events-none`} style={style}>{startsHere || s === w ? b.label : " "}</span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

const Label = ({ children }: { children: React.ReactNode }) => <span className="block mb-1.5 text-[12px] font-bold text-[#5a5a5a]">{children}</span>;
const DD = "!px-3 !py-2 min-h-10 !text-[14px] !border-[#a3a3a3]";

export default function AdminSchedulePage() {
  const { gate } = useAdminGuard();
  const { toast, toastEl } = useToast();
  const sp = useSearchParams();
  const [list, setList] = useState<Hot[] | null>(null);
  const [boosts, setBoosts] = useState<Boost[]>([]);
  const [sessions, setSessions] = useState<Sess[]>([]);
  const [busy, setBusy] = useState(true);
  const today = kstToday();
  const [ym, setYm] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }));
  const [show, setShow] = useState({ hot: true, boost: true, session: false });
  const [tab, setTab] = useState<Tab>("soon");
  const [form, setForm] = useState<Hot | null>(null); // 열린 핫타임 시트(새 줄은 id "")
  const [orig, setOrig] = useState<Hot | null>(null);
  const [bform, setBform] = useState<BForm | null>(null); // 열린 부스트 시트
  const [borig, setBorig] = useState<BForm | null>(null);
  const [saving, setSaving] = useState(false);
  // 부스트 대상 고르기 — 디스코드 역할 · 채널(부스트 시트를 처음 열 때 한 번만 부른다)
  const [roles, setRoles] = useState<{ id: string; name: string; color?: string }[]>([]);
  const [channels, setChannels] = useState<{ id: string; name: string; type: string; parentId?: string }[]>([]);
  const metaAsked = useRef(false);
  // 넓은 PC — 오른쪽 칸이 늘 떠 있다(AdminPage 붙는 열 자리와 같은 1280)
  const wide = useMedia("(min-width: 1280px)");

  const loadBoosts = useCallback(async () => {
    const b = await fetch("/api/xp-boost", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: [] }));
    setBoosts(Array.isArray(b?.data) ? b.data : []);
  }, []);
  const load = useCallback(async () => {
    setBusy(true);
    try {
      const [h, , s] = await Promise.all([
        fetch("/api/admin/hot-times", { cache: "no-store" }).then((r) => r.json()),
        loadBoosts(),
        fetch("/api/admin/sessions", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: [] })),
      ]);
      if (!h?.success) throw new Error(h?.message || "불러오지 못했습니다.");
      setList(h.data || []);
      setSessions(Array.isArray(s?.data) ? s.data : []);
    } catch (e: any) {
      toast(e?.message || "불러오지 못했습니다.", true);
      setList((prev) => prev || []);
    } finally {
      setBusy(false);
    }
  }, [toast, loadBoosts]);
  useEffect(() => { if (!gate) load(); }, [gate, load]);
  useEffect(() => {
    if (!bform || metaAsked.current) return;
    metaAsked.current = true;
    Promise.all([
      fetch("/api/discord-roles?includeManaged=1", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: [] })),
      fetch("/api/discord-channels", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: [] })),
    ]).then(([r, c]) => {
      setRoles(Array.isArray(r?.data) ? r.data : []);
      setChannels(Array.isArray(c?.data) ? c.data : []);
    });
  }, [bform]);

  // 기능 검색 「새 핫타임」(?new=1) · 「새 기간제 부스트」(?new=boost) — 들어오면 한 번만 새 줄 시트(저장 뒤 목록이 바뀌어도 다시 열지 않게)
  const newOnce = useRef(false);
  useEffect(() => {
    const n = sp.get("new");
    if (newOnce.current || !n || !list) return;
    newOnce.current = true;
    if (n === "boost") { setBform({ ...EMPTY_B }); setBorig({ ...EMPTY_B }); }
    else { setForm({ ...EMPTY }); setOrig({ ...EMPTY }); }
  }, [sp, list]);

  const rows = useMemo<Row[]>(() => {
    const now = Date.now();
    const out: Row[] = (list || []).map((h) => {
      const t = msOf(h);
      return { key: `h:${h.id}`, kind: "hot" as const, h, ...phaseOf(t.from, t.until, now), from: h.from, until: h.until };
    });
    for (const b of boosts) {
      const f = boostToForm(b);
      out.push({ key: `b:${b._id}`, kind: "boost", b, f, ...phaseOf(new Date(b.startAt).getTime(), new Date(b.endAt).getTime(), now), from: f.from, until: f.until });
    }
    return out;
  }, [list, boosts]);
  const counts = useMemo(() => {
    const c: Record<Tab, number> = { soon: 0, live: 0, done: 0 };
    rows.forEach((r) => { c[TAB_OF[r.phase]]++; });
    return c;
  }, [rows]);
  const shown = rows
    .filter((r) => TAB_OF[r.phase] === tab)
    .sort((a, b) => (tab === "done" ? (b.until || "").localeCompare(a.until || "") : (a.from || "9999").localeCompare(b.from || "9999")));

  const bars: Bar[] = useMemo(() => {
    const out: Bar[] = [];
    if (show.hot) for (const h of list || []) if (h.from) out.push({ key: `h:${h.id}`, kind: "hot", label: `${h.name} ${multText(Math.max(h.weekdayMult, h.weekendMult))}${h.time ? ` ${h.time.from}~${h.time.to}` : ""}`, from: h.from, until: h.until || h.from, hot: h, dim: !h.on });
    if (show.boost) for (const b of boosts) out.push({ key: `b:${b._id}`, kind: "boost", label: `${b.name} +${(b.boostXp || 0).toLocaleString()}`, from: dayOfIso(b.startAt), until: dayOfIso(b.endAt, true), boost: b });
    if (show.session) for (const s of sessions) if (s.start) out.push({ key: `s:${s.key}`, kind: "session", label: s.title, from: s.start, until: s.end || s.start });
    // 📌 2026-11-14 시트에서 고른 기간을 큰 달력에도 — 새 일정이거나 기간을 바꿨을 때만(저장된 막대와 겹쳐 두 번 보이지 않게)
    const d = form || bform;
    const o = form ? orig : borig;
    if (d?.from && (!d.id || d.from !== o?.from || d.until !== o?.until)) out.push({ key: "draft", kind: "draft", label: d.name || (form ? "새 핫타임" : "새 부스트"), from: d.from, until: d.until || d.from });
    return out;
  }, [list, boosts, sessions, show, form, orig, bform, borig]);

  // ── 시트 ──
  const open = (h: Hot) => { setBform(null); setBorig(null); setForm({ ...h }); setOrig({ ...h }); };
  const openBoost = (f: BForm, base: BForm = f) => { setForm(null); setOrig(null); setBform({ ...f }); setBorig({ ...base }); };
  const blank = () => { setBform(null); setBorig(null); setForm({ ...EMPTY }); setOrig({ ...EMPTY }); };
  const shut = () => { setForm(null); setOrig(null); setBform(null); setBorig(null); };
  // 넓은 PC 는 닫아도 빈 「새 일정」으로(칸은 늘 떠 있다)
  const close = () => (wide ? blank() : shut());
  const isNew = form ? !form.id : bform ? !bform.id : false;
  const dirty = form ? JSON.stringify(form) !== JSON.stringify(orig) : bform ? JSON.stringify(bform) !== JSON.stringify(borig) : false;
  const idle = isNew && !dirty; // 빈 새 줄
  useEffect(() => { if (wide && !form && !bform) blank(); }, [wide, form, bform]);
  // 창을 좁히면 빈 새 줄은 접는다(1280 미만은 덮는 시트라 본문을 가린다) — 고치던 건 그대로
  const idleRef = useRef(idle);
  idleRef.current = idle;
  useEffect(() => { if (!wide && idleRef.current) shut(); }, [wide]);
  // 새 일정 — 종류를 바꾸면 고른 기간은 그대로 옮긴다
  const switchKind = (k: string) => {
    if (k === "boost" && form) { const f = { ...EMPTY_B, name: form.name, from: form.from, until: form.until }; openBoost(f, EMPTY_B); }
    else if (k === "hot" && bform) { const h = { ...EMPTY, name: bform.name, from: bform.from, until: bform.until }; setBform(null); setBorig(null); setForm(h); setOrig({ ...EMPTY }); }
  };
  const others = (list || []).filter((h) => h.id !== form?.id);
  const clash = form && form.from && form.until
    ? others.find((h) => hotTimeOverlap({ ...asStore(h), time: h.time }, { ...asStore(form), time: form.time }))
    : undefined;
  const clashText = clash ? `‘${clash.name || "핫타임"}’${clash.time ? `(${clash.time.from}~${clash.time.to})` : ""}과 겹칩니다.` : undefined;
  const bSpan = bform ? boostSpan(bform) : null;
  const bOrderErr = !!bSpan?.startAt && !!bSpan.endAt && bSpan.endAt <= bSpan.startAt ? "종료가 시작보다 앞입니다." : "";
  const bReady = !!bform && !!bSpan?.startAt && !bOrderErr && Number(bform.boostXp) > 0;

  const post = async (entry: Hot) => {
    const r = await fetch("/api/admin/hot-times", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entry }) });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d?.success) throw new Error(d?.message || "저장하지 못했습니다.");
    setList(d.data || []);
    return d.entry as Hot;
  };
  // 부스트 한 건 저장 — 역할 · 채널 이름은 고른 목록에서(목록을 아직 못 불렀으면 원래 이름 그대로)
  const postBoost = async (f: BForm) => {
    const old = boosts.find((b) => b._id === f.id);
    const role = roles.find((r) => r.id === f.targetRoleId);
    const ch = channels.find((c) => c.id === f.targetChannelId);
    const same = (a?: string, b?: string) => (a || "") === (b || "");
    const { startAt, endAt } = boostSpan(f);
    const r = await fetch("/api/xp-boost", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: f.id || undefined,
        name: f.name.trim() || "기간제 부스트",
        targetRoleId: f.targetRoleId,
        targetRoleName: role?.name ?? (f.targetRoleId && same(f.targetRoleId, old?.targetRoleId) ? old?.targetRoleName : "") ?? "",
        targetChannelId: f.targetChannelId,
        targetChannelName: ch?.name ?? (f.targetChannelId && same(f.targetChannelId, old?.targetChannelId) ? old?.targetChannelName : "") ?? "",
        targetChannelType: ch?.type ?? (f.targetChannelId && same(f.targetChannelId, old?.targetChannelId) ? old?.targetChannelType : "") ?? "",
        boostXp: Number(f.boostXp) || 0,
        startAt, endAt,
      }),
    });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d?.success) throw new Error(d?.message || "저장하지 못했습니다.");
    await loadBoosts();
  };
  const canSave = dirty && (form ? !clash : bReady);
  const save = async () => {
    if (saving || !dirty) return;
    if (form) {
      if (clash) { toast(clashText || "다른 핫타임과 겹칩니다.", true); return; }
      setSaving(true);
      try { await post({ ...form, name: form.name.trim() || "핫타임" }); toast("저장했습니다."); close(); }
      catch (e: any) { toast(e?.message || "저장하지 못했습니다.", true); }
      finally { setSaving(false); }
    } else if (bform) {
      if (!bSpan?.startAt) { toast("기간을 고르세요.", true); return; }
      if (bOrderErr) { toast(bOrderErr, true); return; }
      if (!(Number(bform.boostXp) > 0)) { toast("추가 XP를 넣으세요.", true); return; }
      setSaving(true);
      try { await postBoost(bform); toast("저장했습니다."); close(); }
      catch (e: any) { toast(e?.message || "저장하지 못했습니다.", true); }
      finally { setSaving(false); }
    }
  };
  // ⋮ 메뉴 — 복제(기간 없이 · 꺼진 채, 바로 시트) · 끄기/켜기(바로 반영, 실패하면 되돌림) · 삭제(바로 → 되돌리기)
  const duplicate = async (h: Hot) => {
    try {
      const copy = await post({ ...h, id: "", name: `${h.name} 사본`.slice(0, 40), from: "", until: "", on: false });
      sfxTick();
      open(copy);
    } catch (e: any) { toast(e?.message || "복제하지 못했습니다.", true); }
  };
  const toggleOn = async (h: Hot) => {
    const before = list;
    setList((l) => (l || []).map((x) => (x.id === h.id ? { ...x, on: !h.on } : x)));
    try { await post({ ...h, on: !h.on }); toast(h.on ? "껐습니다." : "켰습니다."); }
    catch (e: any) { setList(before); toast(e?.message || "바꾸지 못했습니다.", true); }
  };
  const remove = async (h: Hot) => {
    const before = list;
    setList((l) => (l || []).filter((x) => x.id !== h.id));
    if (form?.id === h.id) close();
    try {
      const r = await fetch(`/api/admin/hot-times?id=${encodeURIComponent(h.id)}`, { method: "DELETE" });
      const d = await r.json().catch(() => null);
      if (!r.ok || !d?.success) throw new Error(d?.message || "지우지 못했습니다.");
      setList(d.data || []);
      toast(`‘${h.name || "핫타임"}’을 삭제했습니다.`, false, {
        action: { label: "되돌리기", onClick: () => { post(h).then(() => toast("되돌렸습니다.")).catch((e) => toast(e?.message || "되돌리지 못했습니다.", true)); } },
      });
    } catch (e: any) {
      setList(before);
      toast(e?.message || "지우지 못했습니다.", true);
    }
  };
  const menuOf = (h: Hot): MenuItem[] => [
    { key: "dup", label: "복제", onSelect: () => duplicate(h) },
    { key: "on", label: h.on ? "끄기" : "켜기", onSelect: () => toggleOn(h) },
    { key: "del", label: "삭제", danger: true, divider: true, onSelect: () => remove(h) },
  ];
  // 부스트 ⋮ — 복제는 저장하지 않고 기간을 비운 새 시트로(같은 기간에 바로 둘이 걸리지 않게) · 삭제(바로 → 되돌리기는 새로 만든다)
  const removeBoost = async (b: Boost) => {
    const before = boosts;
    setBoosts((l) => l.filter((x) => x._id !== b._id));
    if (bform?.id === b._id) close();
    try {
      const r = await fetch(`/api/xp-boost?id=${encodeURIComponent(b._id)}`, { method: "DELETE" });
      if (!r.ok) throw new Error("지우지 못했습니다.");
      toast(`‘${b.name || "기간제 부스트"}’을 삭제했습니다.`, false, {
        action: { label: "되돌리기", onClick: () => { postBoost({ ...boostToForm(b), id: "" }).then(() => toast("되돌렸습니다.")).catch((e) => toast(e?.message || "되돌리지 못했습니다.", true)); } },
      });
    } catch (e: any) {
      setBoosts(before);
      toast(e?.message || "지우지 못했습니다.", true);
    }
  };
  const boostMenuOf = (b: Boost, f: BForm): MenuItem[] => [
    { key: "dup", label: "복제", onSelect: () => { sfxTick(); openBoost({ ...f, id: "", name: `${f.name} 사본`.slice(0, 40), from: "", until: "" }, EMPTY_B); } },
    { key: "del", label: "삭제", danger: true, divider: true, onSelect: () => removeBoost(b) },
  ];
  const newAt = (day?: string) => { const h = { ...EMPTY, from: day || "", until: day || "" }; setBform(null); setBorig(null); setForm(h); setOrig({ ...EMPTY }); };
  const pickBar = (b: Bar) => { if (b.hot) open(b.hot); else if (b.boost) openBoost(boostToForm(b.boost)); };

  const roleOptions = [{ value: "", label: "전체 유저" }, ...roles.map((r) => ({ value: r.id, label: r.name, color: r.color }))];
  const channelOptions = [
    { value: "", label: "모든 채널" },
    ...channels.map((c) => ({ value: c.id, label: `${CH_ICON[c.type] || "#"} ${c.name}`, indent: !!c.parentId })),
  ];
  // 목록을 아직 못 불렀을 때 고른 값의 이름 — 원래 부스트의 이름으로
  const curBoost = bform ? boosts.find((b) => b._id === bform.id) : undefined;
  if (bform?.targetRoleId && !roles.some((r) => r.id === bform.targetRoleId)) roleOptions.push({ value: bform.targetRoleId, label: curBoost?.targetRoleName || bform.targetRoleId, color: undefined });
  if (bform?.targetChannelId && !channels.some((c) => c.id === bform.targetChannelId)) channelOptions.push({ value: bform.targetChannelId, label: curBoost?.targetChannelName || bform.targetChannelId, indent: false });

  if (gate) return gate;
  const sheetName = form ? form.name || "핫타임" : bform ? bform.name || "기간제 부스트" : "";
  return (
    <AdminPage
      section="SYSTEM : LEVEL"
      title="일정"
      // 폰은 오른쪽 아래 떠 있는 단추 하나만(같은 단추 두 개 금지) — Btn 의 inline-flex 가 hidden 을 이겨 감싸서 숨긴다
      // 1280 이상은 오른쪽 칸이 늘 「새 일정」이라 머리 단추를 두지 않는다
      actions={<span className="hidden md:block xl:hidden"><Btn onClick={() => newAt()}>＋ 새 일정</Btn></span>}
    >
      <TopProgress active={busy} />
      {toastEl}
      {list === null ? (
        <div className="space-y-4"><PanelSkeleton lines={[30, 90, 90, 90, 90]} /><PanelSkeleton /></div>
      ) : (
        <div className="space-y-5">
          {/* 달력 머리 — 달 넘기기 · 보이는 것 칩 */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1">
              <b className="text-[17px] font-black tabular-nums mr-1">{ym.y}년 {ym.m + 1}월</b>
              <Btn variant="ghost" size="sm" aria-label="이전 달" onClick={() => setYm((v) => (v.m === 0 ? { y: v.y - 1, m: 11 } : { y: v.y, m: v.m - 1 }))}>‹</Btn>
              <Btn variant="ghost" size="sm" aria-label="다음 달" onClick={() => setYm((v) => (v.m === 11 ? { y: v.y + 1, m: 0 } : { y: v.y, m: v.m + 1 }))}>›</Btn>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {([["hot", "핫타임", "#131313"], ["boost", "기간제 부스트", "#3157c8"], ["session", "세션", "#d4d4d4"]] as const).map(([k, l, c]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={show[k]}
                  onClick={() => { sfxTick(); setShow((s) => ({ ...s, [k]: !s[k] })); }}
                  className={`inline-flex items-center gap-1.5 h-8 text-[12px] font-extrabold transition-colors outline-none focus-visible:underline ${show[k] ? "text-[#131313]" : "text-[#a3a3a3] hover:text-[#5a5a5a]"}`}
                >
                  <i className="w-2 h-2 rounded-full" style={{ background: show[k] ? c : "#d4d4d4" }} />
                  {l}
                </button>
              ))}
            </div>
          </div>
          <MonthCalendar y={ym.y} m={ym.m} bars={bars} today={today} onPickDay={(d) => newAt(d)} onPickBar={pickBar} />

          {/* 목록 — 예정(준비 중 포함) · 진행 중 · 종료. 핫타임 검정 점 · 부스트 파랑 점 */}
          <div>
            <UnderlineTabs
              tabs={[{ id: "soon", l: "예정", n: counts.soon, slot: 2 }, { id: "live", l: "진행 중", n: counts.live, slot: 2 }, { id: "done", l: "종료", n: counts.done, slot: 2 }]}
              value={tab}
              onChange={(id) => setTab(id as Tab)}
            />
            {shown.length === 0 ? (
              <p className="py-10 text-center text-[13px] text-[#8a8a8a]">{tab === "soon" ? "예정된 일정이 없습니다." : tab === "live" ? "진행 중인 일정이 없습니다." : "종료된 일정이 없습니다."}</p>
            ) : (
              <ul>
                {shown.map((r) => {
                  const done = r.phase === "done";
                  const sel = r.kind === "hot" ? !!form?.id && form.id === r.h.id : !!bform?.id && bform.id === r.b._id;
                  const onOpen = () => (r.kind === "hot" ? open(r.h) : openBoost(r.f));
                  const name = r.kind === "hot" ? r.h.name || "핫타임" : r.b.name || "기간제 부스트";
                  return (
                    <li key={r.key} className="border-b border-[#f2f2f2]">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={onOpen}
                        onKeyDown={(e) => { if (e.key === "Enter") onOpen(); }}
                        className={`flex flex-wrap md:flex-nowrap items-center gap-x-4 gap-y-1 min-h-[52px] px-2 md:px-3 py-2 rounded-xl cursor-pointer outline-none transition-colors focus-visible:bg-[#f7f7f7] ${sel ? "bg-[#f2f2f2]" : "hover:bg-[#fafafa]"}`}
                      >
                        <span className="min-w-0 md:w-[180px] md:shrink-0 flex items-center gap-2">
                          <i aria-hidden className="w-2 h-2 rounded-full shrink-0" style={{ background: r.kind === "hot" ? "#131313" : "#3157c8" }} />
                          <span className={`truncate text-[14px] font-black ${done || (r.kind === "hot" && !r.h.on) ? "text-[#a3a3a3]" : ""}`}>{name}</span>
                        </span>
                        <span className={`order-3 md:order-none w-full md:w-auto md:flex-1 min-w-0 pl-4 md:pl-0 ${done ? "opacity-50" : ""}`}>
                          {r.kind === "hot" ? (
                            <PeriodText from={r.h.from} until={r.h.until} time={r.h.time} />
                          ) : (
                            <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
                              <PeriodText from={r.f.from} until={r.f.until} />
                              {hourText(r.f) && <span className="text-[12px] font-bold text-[#5a5a5a]">{hourText(r.f)}</span>}
                              <span className="md:hidden text-[12px] font-bold text-[#8a8a8a]">{boostTarget(r.b)}</span>
                            </span>
                          )}
                        </span>
                        <span className="ml-auto flex items-center gap-2.5">
                          {r.kind === "hot" && !r.h.on && !done && <span className="text-[12px] font-bold text-[#a3a3a3]">꺼짐</span>}
                          {r.kind === "boost" && <span className="hidden lg:inline max-w-[200px] truncate text-[12px] font-bold text-[#8a8a8a]">{boostTarget(r.b)}</span>}
                          <PhaseChip phase={r.phase} dday={r.dday} />
                          {r.kind === "hot" ? (
                            <b className="w-[92px] text-right text-[13px] font-black tabular-nums">{multText(r.h.weekdayMult)} / {multText(r.h.weekendMult)}</b>
                          ) : (
                            <b className="w-[92px] text-right text-[13px] font-black tabular-nums text-[#3157c8]">+{(r.b.boostXp || 0).toLocaleString()} XP</b>
                          )}
                          <RowMenu label={`${name} 메뉴`} items={r.kind === "hot" ? menuOf(r.h) : boostMenuOf(r.b, r.f)} />
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* 폰 — 새 일정은 오른쪽 아래 떠 있는 단추(하단 독 위) */}
      <button type="button" onClick={() => newAt()} className="md:hidden fixed right-4 bottom-[96px] z-30 h-12 px-5 rounded-full bg-[#131313] text-white text-[13px] font-black shadow-[0_18px_44px_-14px_rgba(0,0,0,0.26)] active:scale-95 transition-transform">
        ＋ 새 일정
      </button>

      <DetailPane
        open={!!form || !!bform}
        onClose={close}
        width={460}
        docked
        dockKey="schedule"
        hideClose={wide && idle}
        title={isNew ? "새 일정" : sheetName}
        dirty={dirty}
        onSave={save}
        footer={<Btn className="w-full" busy={saving} disabled={!canSave} onClick={save}>저장</Btn>}
      >
        <div className="space-y-5">
          {isNew && (
            <Segmented options={[{ v: "hot", l: "핫타임" }, { v: "boost", l: "기간제 부스트" }]} value={bform ? "boost" : "hot"} onChange={switchKind} />
          )}
          {form && (
            <>
              <label className="block">
                <Label>이름</Label>
                <input value={form.name} maxLength={40} placeholder="주말 핫타임" onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} />
              </label>
              <div>
                <Label>기간</Label>
                <DateRangePicker
                  inline
                  key={`h:${form.id || "new"}`}
                  value={form.from ? { from: form.from, until: form.until || form.from } : null}
                  onChange={(v) => setForm({ ...form, from: v.from, until: v.until })}
                  busy={others.filter((h) => h.from).map((h) => ({ from: h.from, until: h.until || h.from, label: h.name }))}
                  conflict={clashText}
                  time={form.time}
                  onTimeChange={(t) => setForm({ ...form, time: t })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>평일</Label>
                  <Stepper label="평일 배수" value={form.weekdayMult} step={0.1} min={1} max={5} prefix="×" onChange={(v) => setForm({ ...form, weekdayMult: Number(v) })} />
                </div>
                <div>
                  <Label>금토일</Label>
                  <Stepper label="금토일 배수" value={form.weekendMult} step={0.1} min={1} max={5} prefix="×" onChange={(v) => setForm({ ...form, weekendMult: Number(v) })} />
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#ededed]">
                <span>
                  <b className="block text-[13px] font-black">사용</b>
                  <span className="block text-[11px] font-bold text-[#8a8a8a]">끄면 기간이 와도 적용 안 함</span>
                </span>
                <Switch on={form.on} onChange={(v) => setForm({ ...form, on: v })} label="사용" />
              </div>
            </>
          )}
          {bform && (
            <>
              <label className="block">
                <Label>이름</Label>
                <input value={bform.name} maxLength={40} placeholder="주말 음성 부스트" onChange={(e) => setBform({ ...bform, name: e.target.value })} className={inputClass} />
              </label>
              <div>
                <Label>기간</Label>
                <DateRangePicker
                  inline
                  key={`b:${bform.id || "new"}`}
                  value={bform.from ? { from: bform.from, until: bform.until || bform.from } : null}
                  onChange={(v) => setBform({ ...bform, from: v.from, until: v.until })}
                  busy={boosts.filter((b) => b._id !== bform.id).map((b) => ({ from: dayOfIso(b.startAt), until: dayOfIso(b.endAt, true), label: b.name }))}
                />
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="block mb-1 text-[11px] font-bold text-[#8a8a8a]">첫날 시작</span>
                    <select aria-label="시작 시각" value={bform.fromHour} onChange={(e) => setBform({ ...bform, fromHour: Number(e.target.value) })} className={inputClass}>
                      {HOURS_FROM.map((h) => <option key={h} value={h}>{h}시</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="block mb-1 text-[11px] font-bold text-[#8a8a8a]">마지막 날 종료</span>
                    <select aria-label="종료 시각" value={bform.untilHour} onChange={(e) => setBform({ ...bform, untilHour: Number(e.target.value) })} className={inputClass}>
                      {HOURS_UNTIL.map((h) => <option key={h} value={h}>{h}시</option>)}
                    </select>
                  </label>
                </div>
                {bOrderErr && <p className="mt-1.5 text-[12px] font-bold text-[#d01634]">{bOrderErr}</p>}
              </div>
              <label className="block">
                <Label>추가 XP</Label>
                <span className="relative block">
                  <input type="number" min={1} inputMode="numeric" value={bform.boostXp} placeholder="3000" onChange={(e) => setBform({ ...bform, boostXp: e.target.value })} className={`${inputClass} pr-12 tabular-nums`} />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[12px] font-extrabold text-[#8a8a8a] pointer-events-none">XP</span>
                </span>
                <span className="block mt-1 text-[11px] font-bold text-[#8a8a8a]">지급 1회마다 더합니다</span>
              </label>
              <div>
                <Label>대상 역할</Label>
                <Dropdown theme="light" buttonClassName={DD} value={bform.targetRoleId} onChange={(v) => setBform({ ...bform, targetRoleId: v })} options={roleOptions} />
              </div>
              <div>
                <Label>대상 채널</Label>
                <Dropdown theme="light" buttonClassName={DD} value={bform.targetChannelId} onChange={(v) => setBform({ ...bform, targetChannelId: v })} options={channelOptions} />
              </div>
            </>
          )}
        </div>
      </DetailPane>
    </AdminPage>
  );
}
