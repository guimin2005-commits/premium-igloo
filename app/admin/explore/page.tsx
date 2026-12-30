"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Dropdown from "../../components/Dropdown";
import ItemPicker, { type PickItem } from "../ItemPicker";
import { RewardChips, UnitInput, type ShownReward } from "../RewardLines";
import RouteMap, { PlanetArt, type RouteSel } from "./RouteMap";
import {
  DateTimeInput,
  AdminPage,
  AdminTabs,
  Panel,
  FieldRow,
  Inline,
  Switch,
  Btn,
  SaveBar,
  EmptyRow,
  FormSheet,
  ConfirmDialog,
  StatusChip,
  ChoiceChip,
  DataTable,
  DetailPane,
  PaneSection,
  Segmented,
  Stepper,
  StatRow,
  inputClass,
  numClass,
  labelClass,
  useAdminGuard,
  useToast,
  type Column,
} from "../ui";
import { normalizePlanets, normalizeWeather, traitText, weatherText, WEEKDAYS } from "@/lib/explorePlanets";
import { FIRST_DEFAULT, ROGUE_NODE, START_NODE, ROGUE_SPOTS, worldOfSpot, travelPlan } from "@/lib/exploreWorld";

// 📌 시즌 3 항해 관리(2026-11-07 → 11/8 운영자 "항해 관리 화면 UI 재배치 / 기능 추가" · "행성별 드는 연료던지 행성별로 설정 가능한 거던지 세부적으로 다 설정 가능하게 하나하나" → 규칙안 "이대로 만들어")
//    탭 여섯:
//    · 현황 — 참여 · 항행 중 · 행성마다 정박 · 오는 중 · 도착한 사람 · 탐사 · 조각, 오늘 · 내일 날씨, 사건마다 만난 수(11/8부터 셈). 읽기만
//    · 행성 — 열두 곳 표 → 줄을 누르면 옆 상세 칸(첫 도착 보상 · 특성(효과 값 조합) · 탐사 · 탐사 지점 보너스 · 기록 조각 · 숙련 · 날씨 · 이 행성의 길 · 사건). 행성마다 저장
//    · 항로 — 고정 항로 · 떠도는 행성 자리 넷의 길과 연료. 길을 끄면(삭제) 갈 수 없는 행성이 생기는지 알려 준다
//    · 사건 — 운영자가 직접 추가 · 편집(장면 문장 + 고르기 + 결과). 나오는 곳으로 거르기 · 복사 · 만난 수
//    · 공통 규칙 — 운영 · 연료 · 탐사 지점 보너스 · 다시 하는 탐사 · 항행 시간 · 날씨 종류 · 도착 기록 보상 · 행성별 보상(숙련 · 기록 조각)
//    · 연습 — 관리자 연습 진행
//    저장은 app/api/admin/explore(저장이 바로 실사이트에 뜬다). 행성 칸에서 비운 값은 공통 규칙 값을 쓴다. 판정 규칙은 lib/explorePlanets · lib/exploreWorld(기본값 = 예전 값)

type Tab = "status" | "planets" | "routes" | "events" | "rules" | "practice";
const TABS: { id: Tab; short: string }[] = [
  { id: "status", short: "현황" },
  { id: "planets", short: "행성" },
  { id: "routes", short: "항로" },
  { id: "events", short: "사건" },
  { id: "rules", short: "공통 규칙" },
  { id: "practice", short: "연습" },
];
const tabOf = (v: string | null): Tab => (TABS.some((t) => t.id === v) ? (v as Tab) : "status");
const tabHref = (id: string) => (id === "status" ? "/admin/explore" : `/admin/explore?tab=${id}`);

type NodeInfo = { key: string; name: string };
type Outcome = { weight: number; text: string; xpMin: number; xpMax: number; point: number; fuel: number; itemId: string; itemName: string; days: number };
type Choice = { label: string; sub: string; outcomes: Outcome[] };
type EventDoc = { _id: string; title: string; text: string; nodes: string[]; weight: number; enabled: boolean; choices: Choice[]; met?: number };
type Fuel = { attend: number; voice: number; voiceMin: number; quest: number; dailyMax: number; tank: number; regenMin: number; booster: number; tankStep: number; tankMax: number; tankPrices: number[] };
// 📌 11/15 fuel 연료 · tank 연료 탱크(늘리는 칸) — 도착 기록 · 탐사 레벨 · 기록 조각 보상(진행 문서에 바로 들어간다)
type RecReward = { kind: "xp" | "point" | "fuel" | "tank" | "item"; amount: number; itemId: string; itemName: string; days: number };
type RecordRow = { need: number; rewards: RecReward[] };
type Travel = { minPerFuel: number; hyperExtra: number; hyperDiv: number };
type Trait = { name: string; text: string; xpMul: number; pointMul: number; weekday: number; dayMul: number; scanFuel: number; spotsAdd: number; fuelSure: boolean; fragMul: number; pointPct: number; pointAmt: number; departFuel: number; departHyperFuel: number; departTimePct: number; noHyperIn: boolean; wxPreview: boolean };
type Opt = number | null;
type PlanetCfg = {
  trait: Trait;
  weather: boolean;
  frag: { chance: number; pity: number; afterAll: boolean };
  mastery: { needs: number[]; xpPct: number };
  scan: { xp: Opt; point: Opt; dailyMax: Opt; extraFuel: Opt; extraPct: Opt };
  bonus: { spots: number; xp: Opt; fuel: Opt; fuelChance: Opt };
};
type WxType = { name: string; text: string; group: "good" | "bad"; on: boolean; xpMul: number; pointMul: number; spotsAdd: number; fragMul: number; fragBlock: boolean; arriveFuel: number; arriveTimePct: number };
type WeatherCfg = { good: number; bad: number; types: Record<string, WxType> };
type Routes = { fixed: { a: string; b: string; cost: number }[]; spots: { to: string; cost: number }[][] };
type First = { xp: number; point: number; items?: RecReward[] };
type Rescan = { xp: number; point: number; dailyMax: number; extraFuel: number; extraPct: number };
// 11/15 기체 효과 — 은빛 날개 항행 시간 −% · 그림자 날개 탐사 XP +%
type Craft = { silverTravel: number; shadowXp: number };
// 11/15 보스 「문지기」 — 도전 연료 · 하루 도전 수(0 = 제한 없음) · 단계 최소 초 · 처음 이긴 보상 · 진 엔딩 보상 / 개기일식 — 시작 · 끝 시(KST) · 코로나 조각 최대
type Boss = { fuel: number; dailyTries: number; minStageSec: number; rewards: RecReward[]; trueRewards: RecReward[] };
type Eclipse = { start: number; end: number; coronaMax: number };
type Landing = { xp: number; fuel: number; fuelChance: number };
type Cfg = {
  enabled: boolean;
  live?: boolean;
  run: string;
  startsAt: string | null;
  endsAt: string | null;
  fuel: Fuel;
  pointWeekly: number;
  landing: Landing;
  travel: Travel;
  rescan: Rescan;
  craft: Craft;
  boss: Boss;
  eclipse: Eclipse;
  first: Record<string, First>;
  records: RecordRow[];
  mastery: { each: RecReward[]; all: RecReward[] };
  frags: { all: RecReward[] };
  planets: Record<string, PlanetCfg>;
  weather: WeatherCfg;
  routes: Routes;
};
type PlanetStat = { docked: number; inbound: number; visited: number; scans: number; frags: number };
type Stats = { players: number; traveling: number; moves: number; events: number; scans: number; per: Record<string, PlanetStat>; today: Record<string, string>; tomorrow: Record<string, string>; day: string };
type RegItem = PickItem;
type AdminData = { cfg: Cfg; events: EventDoc[]; players: number; test: { at: string; fuel: number; count: number } | null; nodes: NodeInfo[]; stats?: Stats };

// 기본값(설정을 비웠을 때 = 예전 코드 값) — 「기본값으로」 · 바꿈 표시
const PLANET_DEFAULT = normalizePlanets(null) as Record<string, PlanetCfg>;
const WEATHER_DEFAULT = normalizeWeather(null) as WeatherCfg;
const WX_KEYS = Object.keys(WEATHER_DEFAULT.types);

// 분 → 「2시간 30분」
const fmtMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ""}` : `${m}분`);
const KST = 9 * 3600000;
const toKst = (v: string | null) => (v ? new Date(new Date(v).getTime() + KST).toISOString().slice(0, 16) : "");
const fromKst = (v: string) => (v ? `${v}:00+09:00` : null);
const intOf = (v: string | number) => {
  const n = Math.floor(Number(String(v).replace(/,/g, "")));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const emptyOutcome = (): Outcome => ({ weight: 1, text: "", xpMin: 0, xpMax: 0, point: 0, fuel: 0, itemId: "", itemName: "", days: 0 });
const emptyChoice = (): Choice => ({ label: "", sub: "", outcomes: [emptyOutcome()] });
const emptyEvent = (): Omit<EventDoc, "_id"> & { _id?: string } => ({ title: "", text: "", nodes: [], weight: 1, enabled: true, choices: [emptyChoice(), emptyChoice()] });

const api = async (url: string, method: string, body?: unknown) => {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, cache: "no-store", body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j?.ok === false) throw new Error(j?.error || "처리하지 못했습니다.");
  return j;
};

// ── 입력 칸 ──
// 📌 2026-11-15 단위는 칸 안 오른쪽(「[2] 칸」 → 「[2 칸]」 — 숫자와 단위가 떨어져 보이던 것). unit 을 주면 폭은 숫자 폭 + 단위만큼
const W_PX: Record<string, number> = { "!w-14": 56, "!w-16": 64, "!w-20": 80, "!w-24": 96, "!w-28": 112, "!w-32": 128 };
const lookOf = (width: string, unit?: string) =>
  unit
    ? { className: `${inputClass} tabular-nums text-right`, style: { width: (W_PX[width] ?? 96) + unit.length * 12 + 6, paddingRight: unit.length * 12 + 16 } }
    : { className: `${numClass} ${width}`, style: undefined };
function Unit({ unit, children }: { unit?: string; children: React.ReactNode }) {
  if (!unit) return <>{children}</>;
  return (
    <span className="relative inline-flex shrink-0">
      {children}
      <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] font-bold text-[#8a8a8a]">{unit}</span>
    </span>
  );
}
// 📌 2026-11-15 운영자 "다시 하는 탐사 하루 최대 횟수 1로 고정 · 수정이 안 됨" — 칸 글자를 부모의 값(최소 · 최대로 자른 값)에서 매 글자마다 다시 그려,
//    지우면 바로 1(최솟값)로 되살아나고 이어 친 숫자는 「13」 → 10(최댓값)이 됐다. 치는 동안은 친 글자를 그대로 두고(값은 그때그때 넘김),
//    칸을 벗어날 때 잘린 값으로 보여 준다
function NumField({ value, onChange, width = "!w-24", label, unit }: { value: number; onChange: (n: number) => void; width?: string; label?: string; unit?: string }) {
  const look = lookOf(width, unit);
  const fmt = (v: number) => (v ? v.toLocaleString() : "");
  const [text, setText] = useState<string | null>(null); // null = 치는 중 아님(값 그대로 보임)
  return (
    <Unit unit={unit}>
      <input
        aria-label={label}
        inputMode="numeric"
        className={look.className}
        style={look.style}
        value={text ?? fmt(value)}
        placeholder="0"
        onFocus={() => setText(fmt(value))}
        onChange={(e) => {
          const t = e.target.value.replace(/[^\d,]/g, "");
          setText(t);
          onChange(intOf(t));
        }}
        onBlur={() => setText(null)}
      />
    </Unit>
  );
}
// 음수도 받는 정수(연료 ±)
function SignedField({ value, onChange, label, width = "!w-20", unit }: { value: number; onChange: (n: number) => void; label?: string; width?: string; unit?: string }) {
  const [s, setS] = useState(String(value || ""));
  useEffect(() => setS((cur) => (Number(cur) === value || (cur === "-" && value === 0) ? cur : String(value || ""))), [value]);
  const look = lookOf(width, unit);
  return (
    <Unit unit={unit}>
      <input
        aria-label={label}
        inputMode="numeric"
        className={look.className}
        style={look.style}
        value={s}
        placeholder="0"
        onChange={(e) => {
          const v = e.target.value.replace(/[^\d-]/g, "").replace(/(?!^)-/g, "");
          setS(v);
          const n = parseInt(v, 10);
          onChange(Number.isFinite(n) ? n : 0);
        }}
      />
    </Unit>
  );
}
// 소수(배수 — 1.5)
function DecField({ value, onChange, label, width = "!w-20", unit }: { value: number; onChange: (n: number) => void; label?: string; width?: string; unit?: string }) {
  const [s, setS] = useState(String(value));
  useEffect(() => setS((cur) => (Number(cur) === value ? cur : String(value))), [value]);
  const look = lookOf(width, unit);
  return (
    <Unit unit={unit}>
      <input
        aria-label={label}
        inputMode="decimal"
        className={look.className}
        style={look.style}
        value={s}
        onChange={(e) => {
          const v = e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");
          setS(v);
          const n = Number(v);
          if (v !== "" && Number.isFinite(n)) onChange(Math.round(n * 100) / 100);
        }}
        onBlur={() => setS(String(value))}
      />
    </Unit>
  );
}
// 비우면 공통값(null) — 자리 글자에 공통값
function OptField({ value, onChange, common, label, width = "!w-28", unit }: { value: Opt; onChange: (n: Opt) => void; common: number; label?: string; width?: string; unit?: string }) {
  const look = lookOf(width, unit);
  return (
    <Unit unit={unit}>
      <input
        aria-label={label}
        inputMode="numeric"
        className={look.className}
        style={look.style}
        value={value === null || value === undefined ? "" : value.toLocaleString()}
        placeholder={`공통 ${common.toLocaleString()}`}
        onChange={(e) => {
          const v = e.target.value.replace(/[^\d]/g, "");
          onChange(v === "" ? null : Number(v));
        }}
      />
    </Unit>
  );
}

// 보상 줄 편집(XP · 빙옥 · 아이템, 최대 4개) — onlyItem 이면 아이템만(첫 도착 아이템)
// 📌 2026-11-15 시즌 패스 보상 줄과 같은 꼴 — [종류 ▾] [아이템 고르기 | 수량 칸] [기간] [×]
const KIND_OPTS = [{ value: "xp", label: "XP" }, { value: "point", label: "빙옥" }, { value: "fuel", label: "연료" }, { value: "tank", label: "탱크" }, { value: "item", label: "아이템" }];
const UNIT_OF: Record<string, string> = { xp: "XP", point: "빙옥", fuel: "연료", tank: "칸" };
const KIND_BTN = "!border-transparent !bg-transparent hover:!border-[#ededed] !px-2 !py-2 min-h-10 !rounded-lg !text-[13px] !gap-1.5";
const XBtn = ({ onClick, label }: { onClick: () => void; label: string }) => (
  <button type="button" aria-label={label} onClick={onClick} className="shrink-0 w-8 h-10 flex items-center justify-center text-[#a3a3a3] hover:text-[#d01634] outline-none focus-visible:text-[#d01634]">
    <svg aria-hidden viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2}><path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
  </button>
);
function RewardRows({ list, onChange, items, onlyItem = false, max = 4 }: { max?: number; list: RecReward[]; onChange: (l: RecReward[]) => void; items: RegItem[]; onlyItem?: boolean }) {
  return (
    <div className="mt-1 flex flex-col gap-2">
      {list.map((x, k) => {
        const setR = (next: RecReward) => onChange(list.map((v, j) => (j === k ? next : v)));
        return (
          <div key={k} className="flex items-center gap-1.5">
            {!onlyItem && (
              <Dropdown theme="light" className="shrink-0 w-[84px]" buttonClassName={KIND_BTN} value={x.kind} options={KIND_OPTS} onChange={(v) => setR({ kind: v as RecReward["kind"], amount: 0, itemId: "", itemName: "", days: 0 })} />
            )}
            {x.kind === "item" ? (
              <>
                <div className="min-w-0 flex-1">
                  <ItemPicker items={items} value={x.itemId} onChange={(id, it) => setR({ ...x, itemId: id, itemName: it?.name || "" })} />
                </div>
                <UnitInput className="shrink-0 w-[92px]" numeric blankUnit value={x.days ? String(x.days) : ""} unit="일" placeholder="무기한" label="아이템 기간(일)" onChange={(v) => setR({ ...x, days: intOf(v) })} />
              </>
            ) : (
              <UnitInput className="min-w-0 flex-1" numeric value={x.amount ? x.amount.toLocaleString() : ""} unit={UNIT_OF[x.kind] || ""} placeholder="0" label="수량" onChange={(v) => setR({ ...x, amount: intOf(v) })} />
            )}
            <XBtn label="보상 지우기" onClick={() => onChange(list.filter((_, j) => j !== k))} />
          </div>
        );
      })}
      {list.length < max && (
        <button type="button" onClick={() => onChange([...list, { kind: "item", amount: 0, itemId: "", itemName: "", days: 0 }])} className="self-start h-8 text-[13px] font-extrabold text-[#131313] hover:underline underline-offset-[3px] outline-none focus-visible:underline">
          ＋ {onlyItem ? "아이템" : "보상"}
        </button>
      )}
    </div>
  );
}
// 표에 보이는 보상 한 줄(첫 도착 · 기록 보상)
const shownOf = (f: { xp?: number; point?: number; items?: RecReward[] }): ShownReward[] => [
  ...(f.xp ? [{ kind: "xp", amount: f.xp }] : []),
  ...(f.point ? [{ kind: "point", amount: f.point }] : []),
  ...(f.items || []).map((x) => ({ kind: x.kind, amount: x.amount, itemId: x.itemId, itemName: x.itemName, days: x.days })),
];

// 상세 칸 안 한 줄(이름 + 칸)
function Row({ label, children, hint }: { label: React.ReactNode; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="py-2.5 border-b border-[#f0f0f0] last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="w-full sm:w-36 shrink-0 text-[13px] font-bold text-[#131313]">{label}</span>
        <div className="min-w-0 flex-1 flex flex-wrap items-center gap-2 text-[13px] text-[#5a5a5a]">{children}</div>
      </div>
      {hint && <p className="mt-1 pl-0 sm:pl-[156px] text-[12px] text-[#8a8a8a] break-keep">{hint}</p>}
    </div>
  );
}

// ═══════════ 현황 ═══════════
function StatusTab({ data }: { data: AdminData }) {
  const st = data.stats;
  const nameOf = (k: string) => data.nodes.find((n) => n.key === k)?.name || k;
  const wxName = (w: string) => data.cfg.weather?.types?.[w]?.name || w;
  if (!st) return <p className="py-20 text-center text-[13px] text-[#8a8a8a]">현황을 불러오지 못했습니다.</p>;
  type PRow = NodeInfo & PlanetStat & { wxToday: string; wxTomorrow: string };
  const rows: PRow[] = data.nodes.map((n) => ({ ...n, ...(st.per[n.key] || { docked: 0, inbound: 0, visited: 0, scans: 0, frags: 0 }), wxToday: st.today[n.key] || "", wxTomorrow: st.tomorrow[n.key] || "" }));
  const num = (v: number) => <span className="tabular-nums">{v.toLocaleString()}</span>;
  const cols: Column<PRow>[] = [
    { key: "name", label: "행성", mobile: "title", render: (r) => <span className="inline-flex items-center gap-2.5"><PlanetArt k={r.key} size={22} /><span className="font-black">{r.name}</span></span> },
    { key: "docked", label: "정박", align: "right", className: "w-20", render: (r) => num(r.docked), sortValue: (r) => r.docked },
    { key: "inbound", label: "오는 중", align: "right", className: "w-20", render: (r) => num(r.inbound), sortValue: (r) => r.inbound },
    { key: "visited", label: "도착한 사람", align: "right", className: "w-24", render: (r) => num(r.visited), sortValue: (r) => r.visited },
    { key: "scans", label: "탐사", align: "right", className: "w-20", render: (r) => num(r.scans), sortValue: (r) => r.scans },
    { key: "frags", label: "조각 찾은 사람", align: "right", className: "w-28", render: (r) => num(r.frags), sortValue: (r) => r.frags },
    { key: "wx", label: "오늘 날씨", className: "w-28", render: (r) => (r.wxToday ? <StatusChip tone="info">{wxName(r.wxToday)}</StatusChip> : <span className="text-[#bdbdbd]">없음</span>) },
    { key: "wx2", label: "내일 날씨", className: "w-28", render: (r) => (r.wxTomorrow ? <StatusChip tone="neutral">{wxName(r.wxTomorrow)}</StatusChip> : <span className="text-[#bdbdbd]">없음</span>) },
  ];
  type ERow = EventDoc;
  const ecols: Column<ERow>[] = [
    { key: "title", label: "사건", mobile: "title", render: (e) => <span className="font-black">{e.title}</span> },
    { key: "nodes", label: "나오는 곳", wrap: true, render: (e) => <span className="text-[#5a5a5a]">{e.nodes.length ? e.nodes.map(nameOf).join(", ") : "모든 곳"}</span> },
    { key: "met", label: "만난 수", align: "right", className: "w-24", render: (e) => num(e.met || 0), sortValue: (e) => e.met || 0 },
    { key: "on", label: "사용", className: "w-20", render: (e) => <StatusChip tone={e.enabled ? "ok" : "neutral"}>{e.enabled ? "켜짐" : "꺼짐"}</StatusChip> },
  ];
  return (
    <div className="flex flex-col" style={{ gap: 20 }}>
      <StatRow
        items={[
          { label: "참여", value: st.players.toLocaleString(), sub: `회차 ${data.cfg.run}` },
          { label: "항행 중", value: st.traveling.toLocaleString() },
          { label: "이동 합계", value: st.moves.toLocaleString() },
          { label: "탐사 합계", value: st.scans.toLocaleString(), sub: `사건 ${st.events.toLocaleString()}회` },
        ]}
      />
      <Panel title="행성별" desc={`${st.day} 기준`} flush>
        <DataTable columns={cols} rows={rows} rowKey={(r) => r.key} empty="행성이 없습니다." />
      </Panel>
      <Panel title="사건" desc="만난 수는 11월 8일부터 셉니다." flush>
        <DataTable columns={ecols} rows={data.events} rowKey={(e) => e._id} empty="등록된 사건이 없습니다." />
      </Panel>
    </div>
  );
}

// ═══════════ 행성 ═══════════
type PlanetDraft = { planet: PlanetCfg; first: First; routes: Routes };
// 이 행성에 닿는 길(고정 항로 + 떠도는 행성 자리) — 고칠 수 있게 위치를 같이
type Link = { kind: "fixed"; i: number; other: string; cost: number } | { kind: "spot"; s: number; i: number; other: string; cost: number };
const linksOf = (routes: Routes, key: string): Link[] => {
  const out: Link[] = [];
  routes.fixed.forEach((e, i) => {
    if (e.a === key) out.push({ kind: "fixed", i, other: e.b, cost: e.cost });
    else if (e.b === key) out.push({ kind: "fixed", i, other: e.a, cost: e.cost });
  });
  routes.spots.forEach((l, s) => l.forEach((x, i) => {
    if (key === ROGUE_NODE) out.push({ kind: "spot", s, i, other: x.to, cost: x.cost });
    else if (x.to === key) out.push({ kind: "spot", s, i, other: ROGUE_NODE, cost: x.cost });
  }));
  return out;
};

function PlanetsTab({ data, items, setData, toast }: { data: AdminData; items: RegItem[]; setData: (d: AdminData) => void; toast: (m: string, e?: boolean) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState<PlanetDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [askReset, setAskReset] = useState(false);
  const cfg = data.cfg;
  const nameOf = (k: string) => data.nodes.find((n) => n.key === k)?.name || k;
  const itemOf = (id: string) => items.find((it) => it._id === id) || null;
  const draftOf = (k: string): PlanetDraft => ({ planet: clone(cfg.planets[k] || PLANET_DEFAULT[k]), first: clone({ items: [], ...(cfg.first[k] || { xp: 0, point: 0 }) }), routes: clone(cfg.routes) });
  const base = open ? draftOf(open) : null;
  const dirty = !!(draft && base && !same(draft, base));
  const openRow = (k: string) => {
    setOpen(k);
    setDraft(draftOf(k));
  };
  const close = () => {
    setOpen(null);
    setDraft(null);
  };
  const changedOf = (k: string) => !same(cfg.planets[k], PLANET_DEFAULT[k]) || !same({ xp: cfg.first[k]?.xp || 0, point: cfg.first[k]?.point || 0, items: cfg.first[k]?.items || [] }, { ...(FIRST_DEFAULT as Record<string, { xp: number; point: number }>)[k], items: [] });
  type PlRow = NodeInfo & { p: PlanetCfg; f: First; links: number; docked: number; changed: boolean };
  const rows: PlRow[] = data.nodes.map((n) => ({ ...n, p: cfg.planets[n.key] || PLANET_DEFAULT[n.key], f: cfg.first[n.key] || { xp: 0, point: 0 }, links: linksOf(cfg.routes, n.key).length, docked: data.stats?.per?.[n.key]?.docked || 0, changed: changedOf(n.key) }));
  // 📌 2026-11-15 행성 그림 · 보상 아이콘. 상세 칸이 열리면 표가 좁아 특성은 한 줄(말줄임) · 길 · 정박 · 첫 도착은 뺀다(세 줄로 꺾이던 것)
  const cols: Column<PlRow>[] = [
    { key: "name", label: "행성", mobile: "title", className: "w-44", render: (r) => <span className="inline-flex items-center gap-2.5"><PlanetArt k={r.key} size={24} /><span className="font-black whitespace-nowrap">{r.name}</span></span> },
    {
      key: "trait",
      label: "특성",
      wrap: !open,
      render: (r) => (
        <span className={open ? "block max-w-[24vw] truncate" : ""}>
          <b className="text-[#131313]">{r.p.trait.name}</b> <span className="text-[#5a5a5a]">{r.p.trait.text}</span>
        </span>
      ),
    },
    ...(open
      ? []
      : ([
          { key: "first", label: "첫 도착 보상", className: "w-60", render: (r) => <RewardChips list={shownOf(r.f)} itemOf={itemOf} empty="없음" /> },
          { key: "links", label: "길", align: "right", className: "w-14", mobile: "hide", render: (r) => <span className="tabular-nums">{r.links}</span>, sortValue: (r) => r.links },
          { key: "docked", label: "정박", align: "right", className: "w-14", mobile: "hide", render: (r) => <span className="tabular-nums">{r.docked}</span>, sortValue: (r) => r.docked },
        ] as Column<PlRow>[])),
    { key: "changed", label: "설정", className: "w-20", render: (r) => <StatusChip tone={r.changed ? "info" : "neutral"}>{r.changed ? "바꿈" : "기본"}</StatusChip> },
  ];
  const save = async () => {
    if (!open || !draft) return;
    setSaving(true);
    try {
      setData(await api("/api/admin/explore", "PUT", { planets: { [open]: draft.planet }, first: { [open]: draft.first }, ...(same(draft.routes, cfg.routes) ? {} : { routes: draft.routes }) }));
      toast(`${nameOf(open)} 설정을 저장했습니다.`);
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setSaving(false);
    }
  };
  const resetToDefault = () => {
    if (!open || !draft) return;
    setDraft({ ...draft, planet: clone(PLANET_DEFAULT[open]), first: { ...(FIRST_DEFAULT as Record<string, { xp: number; point: number }>)[open], items: [] } });
    setAskReset(false);
  };
  const P = draft?.planet;
  const setP = (fn: (p: PlanetCfg) => PlanetCfg) => draft && setDraft({ ...draft, planet: fn(clone(draft.planet)) });
  const setT = (patch: Partial<Trait>) => setP((p) => ({ ...p, trait: { ...p.trait, ...patch } }));
  const links = draft && open ? linksOf(draft.routes, open) : [];
  const setLink = (l: Link, cost: number) => {
    if (!draft) return;
    const r = clone(draft.routes), c = Math.min(12, Math.max(1, cost || 1));
    if (l.kind === "fixed") r.fixed[l.i].cost = c;
    else r.spots[l.s][l.i].cost = c;
    setDraft({ ...draft, routes: r });
  };
  const evHere = open ? data.events.filter((e) => !e.nodes.length || e.nodes.includes(open)) : [];
  const traitChanged = !!(open && P && !same(P.trait, PLANET_DEFAULT[open].trait));
  return (
    <>
      <DataTable columns={cols} rows={rows} rowKey={(r) => r.key} onRowClick={(r) => openRow(r.key)} selectedKey={open} empty="행성이 없습니다." />
      <DetailPane
        open={!!open && !!draft}
        onClose={close}
        dirty={dirty}
        onSave={save}
        docked
        dockKey="explore-planets"
        shaded
        width={520}
        title={open ? nameOf(open) : ""}
        sub={P ? P.trait.name : undefined}
        footer={
          draft && (
            <>
              <Btn variant="ghost" className="!text-[#d01634]" onClick={() => setAskReset(true)} disabled={saving}>기본값으로</Btn>
              <div className="ml-auto flex items-center gap-2">
                <Btn variant="secondary" onClick={close} disabled={saving}>닫기</Btn>
                <Btn onClick={save} disabled={saving || !dirty}>{saving ? "저장 중…" : "저장"}</Btn>
              </div>
            </>
          )
        }
      >
        {open && draft && P && (
          <div className="flex flex-col" style={{ gap: 12 }}>
            <div className="flex items-center gap-4 pt-2">
              <PlanetArt k={open} size={52} />
              <p className="min-w-0 text-[13px] text-[#5a5a5a] break-keep">
                {P.trait.text}
              </p>
            </div>
            <PaneSection title="첫 도착 보상" changed={!same(draft.first, base?.first)}>
              <Row label="XP"><NumField label="첫 도착 XP" unit="XP" value={draft.first.xp} width="!w-32" onChange={(n) => setDraft({ ...draft, first: { ...draft.first, xp: n } })} /></Row>
              <Row label="빙옥"><NumField label="첫 도착 빙옥" unit="빙옥" value={draft.first.point} width="!w-24" onChange={(n) => setDraft({ ...draft, first: { ...draft.first, point: Math.min(1000, n) } })} /></Row>
              <div className="pt-2">
                <RewardRows onlyItem list={draft.first.items || []} onChange={(l) => setDraft({ ...draft, first: { ...draft.first, items: l } })} items={items} />
              </div>
            </PaneSection>

            <PaneSection title="특성" summary={P.trait.name} changed={traitChanged}>
              <Row label="이름"><input className={`${inputClass} !w-56`} maxLength={20} value={P.trait.name} onChange={(e) => setT({ name: e.target.value })} /></Row>
              <Row label="효과 문구" hint="유저 화면에 이 문구가 보입니다.">
                <input className={`${inputClass} flex-1 min-w-[220px]`} maxLength={60} value={P.trait.text} onChange={(e) => setT({ text: e.target.value })} />
                <Btn variant="ghost" onClick={() => setT({ text: traitText(P.trait) || P.trait.text })}>값으로 다시 만들기</Btn>
              </Row>
              <Row label="탐사 XP 배수"><DecField label="탐사 XP 배수" value={P.trait.xpMul} onChange={(n) => setT({ xpMul: n })} unit="배" /></Row>
              <Row label="탐사 빙옥 배수"><DecField label="탐사 빙옥 배수" value={P.trait.pointMul} onChange={(n) => setT({ pointMul: n })} unit="배" /></Row>
              <Row label="요일 보상" hint="그 요일(한국 시각)의 탐사 보상을 곱합니다.">
                <div className="w-28"><Dropdown theme="light" value={String(P.trait.weekday)} options={[{ value: "-1", label: "끔" }, ...WEEKDAYS.map((d: string, i: number) => ({ value: String(i), label: `${d}요일` }))]} onChange={(v) => setT({ weekday: Number(v) })} /></div>
                <DecField label="요일 보상 배수" value={P.trait.dayMul} onChange={(n) => setT({ dayMul: n })} unit="배" />
              </Row>
              <Row label="탐사 시작 연료"><NumField label="탐사 시작 연료" value={P.trait.scanFuel} width="!w-16" onChange={(n) => setT({ scanFuel: Math.min(12, n) })} unit="칸" /></Row>
              <Row label="탐사 빙옥 확률">
                <NumField label="빙옥 확률" value={P.trait.pointPct} width="!w-16" onChange={(n) => setT({ pointPct: Math.min(100, n) })} /><span>%로 빙옥</span>
                <NumField label="빙옥 수량" value={P.trait.pointAmt} width="!w-16" onChange={(n) => setT({ pointAmt: Math.max(1, Math.min(100, n)) })} unit="개" />
              </Row>
              <Row label="보너스 자리 추가"><NumField label="보너스 자리 추가" value={P.trait.spotsAdd} width="!w-16" onChange={(n) => setT({ spotsAdd: Math.min(2, n) })} unit="곳" /></Row>
              <Row label="보너스 연료 확정"><Switch on={P.trait.fuelSure} onChange={(v) => setT({ fuelSure: v })} label="보너스 연료 확정" /></Row>
              <Row label="기록 조각 배수"><DecField label="기록 조각 배수" value={P.trait.fragMul} onChange={(n) => setT({ fragMul: n })} unit="배" /></Row>
              <Row label="떠날 때 연료"><SignedField label="떠날 때 연료" value={P.trait.departFuel} onChange={(n) => setT({ departFuel: Math.max(-12, Math.min(12, n)) })} unit="칸" /></Row>
              <Row label="떠날 때 초고속 연료"><SignedField label="떠날 때 초고속 연료" value={P.trait.departHyperFuel} onChange={(n) => setT({ departHyperFuel: Math.max(-12, Math.min(12, n)) })} unit="칸" /></Row>
              <Row label="떠날 때 항행 시간"><NumField label="떠날 때 항행 시간" value={P.trait.departTimePct} width="!w-20" onChange={(n) => setT({ departTimePct: Math.max(1, Math.min(1000, n)) })} unit="%" /></Row>
              <Row label="초고속 진입 불가"><Switch on={P.trait.noHyperIn} onChange={(v) => setT({ noHyperIn: v })} label="초고속 진입 불가" /></Row>
              <Row label="내일 날씨 보기"><Switch on={P.trait.wxPreview} onChange={(v) => setT({ wxPreview: v })} label="내일 날씨 보기" /></Row>
            </PaneSection>

            <PaneSection title="탐사" summary="비우면 공통 규칙" changed={!same(P.scan, PLANET_DEFAULT[open].scan)}>
              <Row label="XP"><OptField label="탐사 XP" value={P.scan.xp} common={cfg.rescan.xp} onChange={(n) => setP((p) => ({ ...p, scan: { ...p.scan, xp: n } }))} /></Row>
              <Row label="빙옥"><OptField label="탐사 빙옥" value={P.scan.point} common={cfg.rescan.point} width="!w-24" onChange={(n) => setP((p) => ({ ...p, scan: { ...p.scan, point: n === null ? null : Math.min(100, n) } }))} /></Row>
              <Row label="하루 최대"><OptField label="하루 최대" value={P.scan.dailyMax} common={cfg.rescan.dailyMax} width="!w-24" onChange={(n) => setP((p) => ({ ...p, scan: { ...p.scan, dailyMax: n === null ? null : Math.max(1, Math.min(10, n)) } }))} unit="번" /></Row>
              <Row label="두 번째부터 연료"><OptField label="두 번째부터 연료" value={P.scan.extraFuel} common={cfg.rescan.extraFuel} width="!w-24" onChange={(n) => setP((p) => ({ ...p, scan: { ...p.scan, extraFuel: n === null ? null : Math.min(12, n) } }))} unit="칸" /></Row>
              <Row label="두 번째부터 보상"><OptField label="두 번째부터 보상 비율" value={P.scan.extraPct} common={cfg.rescan.extraPct} width="!w-24" onChange={(n) => setP((p) => ({ ...p, scan: { ...p.scan, extraPct: n === null ? null : Math.min(100, n) } }))} unit="%" /></Row>
            </PaneSection>

            <PaneSection title="탐사 지점 보너스" summary="비우면 공통 규칙" changed={!same(P.bonus, PLANET_DEFAULT[open].bonus)}>
              <Row label="보너스 자리" hint="세 곳 중 보너스가 숨는 곳 수입니다. 특성이나 날씨로 늘어나도 최대 3곳입니다.">
                <NumField label="보너스 자리" value={P.bonus.spots} width="!w-16" onChange={(n) => setP((p) => ({ ...p, bonus: { ...p.bonus, spots: Math.max(1, Math.min(3, n)) } }))} unit="곳" />
              </Row>
              <Row label="보너스 XP"><OptField label="보너스 XP" value={P.bonus.xp} common={cfg.landing.xp} onChange={(n) => setP((p) => ({ ...p, bonus: { ...p.bonus, xp: n } }))} /></Row>
              <Row label="보너스 연료"><OptField label="보너스 연료" value={P.bonus.fuel} common={cfg.landing.fuel} width="!w-24" onChange={(n) => setP((p) => ({ ...p, bonus: { ...p.bonus, fuel: n === null ? null : Math.min(12, n) } }))} unit="칸" /></Row>
              <Row label="연료 확률"><OptField label="연료 확률" value={P.bonus.fuelChance} common={cfg.landing.fuelChance} width="!w-24" onChange={(n) => setP((p) => ({ ...p, bonus: { ...p.bonus, fuelChance: n === null ? null : Math.min(100, n) } }))} unit="%" /></Row>
            </PaneSection>

            <PaneSection title="기록 조각" changed={!same(P.frag, PLANET_DEFAULT[open].frag)}>
              <Row label="찾을 확률"><NumField label="찾을 확률" value={P.frag.chance} width="!w-16" onChange={(n) => setP((p) => ({ ...p, frag: { ...p.frag, chance: Math.min(100, n) } }))} unit="%" /></Row>
              <Row label="반드시 찾는 시도"><NumField label="반드시 찾는 시도" value={P.frag.pity} width="!w-16" onChange={(n) => setP((p) => ({ ...p, frag: { ...p.frag, pity: Math.max(1, Math.min(99, n)) } }))} unit="번째" /></Row>
              <Row label="나머지를 모은 뒤 열림"><Switch on={P.frag.afterAll} onChange={(v) => setP((p) => ({ ...p, frag: { ...p.frag, afterAll: v } }))} label="나머지를 모은 뒤 열림" /></Row>
            </PaneSection>

            <PaneSection title="탐사 레벨" changed={!same(P.mastery, PLANET_DEFAULT[open].mastery)}>
              <Row label="레벨별 필요 탐사">
                {P.mastery.needs.map((v, i) => (
                  <span key={i} className="inline-flex items-center gap-1">
                    <span className="text-[12px] text-[#8a8a8a]">Lv.{i + 1}</span>
                    <NumField label={`Lv.${i + 1} 필요 탐사`} value={v} width="!w-16" onChange={(n) => setP((p) => ({ ...p, mastery: { ...p.mastery, needs: p.mastery.needs.map((x, j) => (j === i ? Math.max(1, n) : x)) } }))} />
                  </span>
                ))}
              </Row>
              <Row label="레벨마다 탐사 XP"><NumField label="레벨마다 탐사 XP" value={P.mastery.xpPct} width="!w-16" onChange={(n) => setP((p) => ({ ...p, mastery: { ...p.mastery, xpPct: Math.min(1000, n) } }))} unit="%" /></Row>
            </PaneSection>

            <PaneSection title="날씨" changed={P.weather !== PLANET_DEFAULT[open].weather}>
              <Row label="날씨가 오는 행성"><Switch on={P.weather} onChange={(v) => setP((p) => ({ ...p, weather: v }))} label="날씨가 오는 행성" /></Row>
            </PaneSection>

            <PaneSection title="이 행성의 길" summary={`${links.length}개`} changed={!same(draft.routes, cfg.routes)}>
              {!links.length && <p className="py-2 text-[13px] text-[#8a8a8a]">이어진 길이 없습니다. 항로 탭에서 추가합니다.</p>}
              {links.map((l, i) => (
                <Row key={i} label={<span>{nameOf(l.other)}{l.kind === "spot" && <span className="ml-1 text-[12px] font-bold text-[#8a8a8a]">자리 {l.s + 1}</span>}</span>}>
                  <NumField label={`${nameOf(l.other)} 연료`} value={l.cost} width="!w-16" onChange={(n) => setLink(l, n)} unit="칸" />
                </Row>
              ))}
            </PaneSection>

            <PaneSection title="이 행성 사건" summary={`${evHere.length}개`}>
              {!evHere.length && <p className="py-2 text-[13px] text-[#8a8a8a]">나오는 사건이 없습니다.</p>}
              {evHere.map((e) => (
                <Row key={e._id} label={<span className="truncate">{e.title}</span>}>
                  <span>{e.nodes.length ? "이 행성" : "모든 곳"}</span>
                  <span>만난 수 {(e.met || 0).toLocaleString()}</span>
                  {!e.enabled && <StatusChip tone="neutral">꺼짐</StatusChip>}
                </Row>
              ))}
            </PaneSection>
          </div>
        )}
      </DetailPane>
      <ConfirmDialog open={askReset} title="기본값으로 되돌리시겠습니까?" body="이 행성의 첫 도착 보상과 특성, 탐사, 보너스, 조각, 탐사 레벨, 날씨 칸을 기본값으로 바꿉니다. 저장해야 반영됩니다." confirmLabel="되돌리기" onConfirm={resetToDefault} onCancel={() => setAskReset(false)} />
    </>
  );
}

// ═══════════ 항로 ═══════════
function RoutesTab({ data, setData, toast, onDirty }: { data: AdminData; setData: (d: AdminData) => void; toast: (m: string, e?: boolean) => void; onDirty: (bar: React.ReactNode) => void }) {
  const [routes, setRoutes] = useState<Routes>(clone(data.cfg.routes));
  const [saving, setSaving] = useState(false);
  useEffect(() => setRoutes(clone(data.cfg.routes)), [data.cfg.routes]);
  const dirty = !same(routes, data.cfg.routes);
  const save = useCallback(async () => {
    setSaving(true);
    try {
      setData(await api("/api/admin/explore", "PUT", { routes }));
      toast("항로를 저장했습니다.");
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setSaving(false);
    }
  }, [routes, setData, toast]);
  useEffect(() => {
    onDirty(<SaveBar dirty={dirty} onSave={save} onReset={() => setRoutes(clone(data.cfg.routes))} saving={saving} />);
  }, [dirty, save, saving, data.cfg.routes, onDirty]);
  // 떠도는 행성 자리마다 정거장에서 갈 수 없는 곳
  const cutOff = useMemo(
    () =>
      ROGUE_SPOTS.map((_, s) => {
        const { edges } = worldOfSpot(s, routes);
        const seen = new Set<string>([START_NODE]), q: string[] = [START_NODE];
        while (q.length) {
          const k = q.shift() as string;
          for (const e of edges as { a: string; b: string }[]) {
            const o = e.a === k ? e.b : e.b === k ? e.a : null;
            if (o && !seen.has(o)) {
              seen.add(o);
              q.push(o);
            }
          }
        }
        return data.nodes.filter((n) => !seen.has(n.key)).map((n) => n.name);
      }),
    [routes, data.nodes]
  );
  const setFixed = (i: number, cost: number) => setRoutes({ ...routes, fixed: routes.fixed.map((e, j) => (j === i ? { ...e, cost: Math.min(12, Math.max(1, cost || 1)) } : e)) });
  const setSpotLink = (s: number, i: number, patch: Partial<{ to: string; cost: number }>) =>
    setRoutes({ ...routes, spots: routes.spots.map((l, j) => (j === s ? l.map((x, k) => (k === i ? { ...x, ...patch, cost: Math.min(12, Math.max(1, (patch.cost ?? x.cost) || 1)) } : x)) : l)) });
  // 📌 2026-11-15 지도 — 길(선 · 숫자)을 눌러 고르고, 오른쪽(폰은 아래)에서 연료 · 지우기. 「＋ 항로」 뒤 행성 두 곳을 누르면 잇는다(떠도는 행성이면 고른 자리의 길)
  const [view, setView] = useState(0);
  const [sel, setSel] = useState<RouteSel>(null);
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState("");
  const names = useMemo(() => Object.fromEntries(data.nodes.map((n) => [n.key, n.name])) as Record<string, string>, [data.nodes]);
  const stopAdd = () => {
    setAdding(false);
    setPicked("");
  };
  useEffect(() => {
    if (!adding) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setAdding(false);
      setPicked("");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [adding]);
  const pick = (k: string) => {
    if (!picked || picked === k) {
      setPicked(picked === k ? "" : k);
      return;
    }
    const a = picked, b = k;
    if (a === ROGUE_NODE || b === ROGUE_NODE) {
      const to = a === ROGUE_NODE ? b : a;
      const list = routes.spots[view] || [];
      const at = list.findIndex((x) => x.to === to);
      if (at >= 0) setSel({ kind: "spot", s: view, i: at });
      else {
        setRoutes({ ...routes, spots: routes.spots.map((m, j) => (j === view ? [...m, { to, cost: 2 }] : m)) });
        setSel({ kind: "spot", s: view, i: list.length });
      }
    } else {
      const at = routes.fixed.findIndex((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
      if (at >= 0) setSel({ kind: "fixed", i: at });
      else {
        setRoutes({ ...routes, fixed: [...routes.fixed, { a, b, cost: 2 }] });
        setSel({ kind: "fixed", i: routes.fixed.length });
      }
    }
    stopAdd();
  };
  const selInfo = !sel
    ? null
    : sel.kind === "fixed"
      ? routes.fixed[sel.i]
        ? { a: routes.fixed[sel.i].a, b: routes.fixed[sel.i].b, cost: routes.fixed[sel.i].cost }
        : null
      : routes.spots[sel.s]?.[sel.i]
        ? { a: ROGUE_NODE, b: routes.spots[sel.s][sel.i].to, cost: routes.spots[sel.s][sel.i].cost }
        : null;
  const setCost = (c: number) => {
    if (!sel) return;
    if (sel.kind === "fixed") setFixed(sel.i, c);
    else setSpotLink(sel.s, sel.i, { cost: c });
  };
  const removeSel = () => {
    if (!sel) return;
    if (sel.kind === "fixed") setRoutes({ ...routes, fixed: routes.fixed.filter((_, j) => j !== sel.i) });
    else setRoutes({ ...routes, spots: routes.spots.map((m, j) => (j === sel.s ? m.filter((_, k) => k !== sel.i) : m)) });
    setSel(null);
  };
  const plan = selInfo ? travelPlan(selInfo.cost, data.cfg.travel) : null;
  const hyper = selInfo ? travelPlan(selInfo.cost, data.cfg.travel, "hyper") : null;
  const sameSel = (s: RouteSel) => !!sel && !!s && sel.kind === s.kind && sel.i === s.i && (s.kind === "fixed" || (sel.kind === "spot" && sel.s === s.s));
  const listRow = (key: string, s: RouteSel, a: string, b: string, cost: number, rogue: boolean) => {
    const on = sameSel(s);
    return (
      <button
        key={key}
        type="button"
        aria-pressed={on}
        onClick={() => {
          setSel(on ? null : s);
          stopAdd();
        }}
        className={`w-full flex items-center gap-2 h-9 px-2 rounded-md text-left text-[13px] outline-none focus-visible:underline ${on ? "bg-[#f2f2f2] font-black text-[#131313]" : "font-bold text-[#5a5a5a] hover:bg-[#f7f7f7] hover:text-[#131313]"}`}
      >
        {rogue && <span aria-hidden className="w-1.5 h-1.5 rounded-full bg-[#8b6cf0] shrink-0" />}
        <span className="min-w-0 flex-1 truncate">
          {names[a] || a} <span className="text-[#a3a3a3]">↔</span> {names[b] || b}
        </span>
        <span className="shrink-0 tabular-nums font-black text-[#131313]">{cost}</span>
      </button>
    );
  };
  return (
    <div className="flex flex-col" style={{ gap: 16 }}>
      {cutOff.some((l) => l.length) && (
        <div className="flex flex-col gap-1">
          {cutOff.map((l, s) => (l.length ? <p key={s} className="text-[13px] font-bold text-[#d01634] break-keep">자리 {s + 1} 주에는 갈 수 없는 행성이 있습니다: {l.join(", ")}</p> : null))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-[13px] font-bold text-[#5a5a5a]">떠도는 행성 자리</span>
        <Segmented
          options={ROGUE_SPOTS.map((_, i) => ({ v: String(i), l: String(i + 1) }))}
          value={String(view)}
          onChange={(v) => {
            setView(Number(v));
            setSel((x) => (x?.kind === "spot" ? null : x));
          }}
        />
        <span className="ml-auto inline-flex items-center gap-3">
          {adding && (
            <span className="text-[13px] font-bold text-[#131313]">
              {picked ? (
                <>
                  {names[picked]} <span className="text-[#a3a3a3]">↔ 행성 고르기</span>
                </>
              ) : (
                "행성 두 곳 고르기"
              )}
            </span>
          )}
          <Btn
            variant="secondary"
            size="sm"
            onClick={() => {
              if (adding) stopAdd();
              else {
                setAdding(true);
                setSel(null);
              }
            }}
          >
            {adding ? "취소" : "＋ 항로"}
          </Btn>
        </span>
      </div>
      <div className="flex flex-col lg:flex-row gap-5 lg:items-start">
        <div className="min-w-0 flex-1">
          <RouteMap routes={routes} spot={view} sel={sel} onSelect={setSel} adding={adding} picked={picked} onPick={pick} names={names} />
        </div>
        <aside className="lg:w-[280px] shrink-0">
          {selInfo && sel && (
            <div className="pb-4 mb-3 border-b border-[#ededed]">
              <p className="text-[15px] font-black break-keep">
                {names[selInfo.a]} <span className="text-[#a3a3a3]">↔</span> {names[selInfo.b]}
              </p>
              {sel.kind === "spot" && <p className="mt-0.5 text-[12px] font-bold text-[#7a5ae0]">떠도는 행성 자리 {sel.s + 1}</p>}
              <div className="mt-3">
                <Stepper value={selInfo.cost} min={1} max={12} unit="칸" label="연료" onChange={(v) => setCost(Number(v))} />
              </div>
              {plan && hyper && (
                <p className="mt-2 text-[12px] font-bold text-[#5a5a5a] tabular-nums">
                  항행 {fmtMin(Math.round(plan.ms / 60000))}
                  <span className="ml-3">
                    초고속 {hyper.fuel}칸 {fmtMin(Math.round(hyper.ms / 60000))}
                  </span>
                </p>
              )}
              <button type="button" onClick={removeSel} className="mt-2 h-8 text-[12px] font-extrabold text-[#d01634] hover:underline underline-offset-[3px] outline-none focus-visible:underline">
                항로 지우기
              </button>
            </div>
          )}
          <p className="flex items-baseline gap-2 text-[13px] font-black">
            고정 항로<span className="text-[12px] font-bold text-[#8a8a8a] tabular-nums">{routes.fixed.length}</span>
          </p>
          <div className="mt-1 lg:max-h-[320px] overflow-y-auto overscroll-contain">{routes.fixed.map((e, i) => listRow(`f${i}`, { kind: "fixed", i }, e.a, e.b, e.cost, false))}</div>
          <p className="mt-4 flex items-baseline gap-2 text-[13px] font-black">
            떠도는 행성 자리 {view + 1}
            <span className="text-[12px] font-bold text-[#8a8a8a] tabular-nums">{(routes.spots[view] || []).length}</span>
          </p>
          <div className="mt-1">{(routes.spots[view] || []).map((x, i) => listRow(`s${i}`, { kind: "spot", s: view, i }, ROGUE_NODE, x.to, x.cost, true))}</div>
        </aside>
      </div>
    </div>
  );
}

// ═══════════ 사건 ═══════════
function OutcomeRow({ o, share, items, onChange, onRemove, canRemove }: { o: Outcome; share: number; items: RegItem[]; onChange: (o: Outcome) => void; onRemove: () => void; canRemove: boolean }) {
  return (
    <div className="mt-2 pl-3 py-1 border-l-2 border-[#ededed]">
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-[12px] font-bold text-[#5a5a5a]">비중</label>
        <NumField label="결과 비중" value={o.weight} width="!w-20" onChange={(n) => onChange({ ...o, weight: Math.max(1, n) })} />
        <span className="text-[12px] text-[#5a5a5a] tabular-nums">{share}%</span>
        {canRemove && <button type="button" onClick={onRemove} className="ml-auto text-[12px] font-bold text-[#d01634] outline-none">결과 삭제</button>}
      </div>
      <input aria-label="결과 문장" className={`${inputClass} mt-2`} maxLength={120} value={o.text} placeholder="결과 문장" onChange={(e) => onChange({ ...o, text: e.target.value })} />
      <Inline className="mt-2">
        <span>XP</span>
        <NumField label="XP 최소" value={o.xpMin} onChange={(n) => onChange({ ...o, xpMin: n })} />
        <span>~</span>
        <NumField label="XP 최대" value={o.xpMax} onChange={(n) => onChange({ ...o, xpMax: n })} />
        <span className="ml-2">빙옥</span>
        <NumField label="빙옥" value={o.point} width="!w-16" onChange={(n) => onChange({ ...o, point: n })} />
        <span className="ml-2">연료</span>
        <NumField label="연료" value={o.fuel} width="!w-16" onChange={(n) => onChange({ ...o, fuel: n })} />
      </Inline>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <div className="min-w-[200px] flex-1">
          <ItemPicker items={items} value={o.itemId} emptyLabel="아이템 없음" label="결과 아이템" onChange={(id, it) => onChange({ ...o, itemId: id, itemName: it?.name || "" })} />
        </div>
        {o.itemId && (
          <UnitInput className="shrink-0 w-[92px]" numeric blankUnit value={o.days ? String(o.days) : ""} unit="일" placeholder="무기한" label="아이템 기간(일)" onChange={(v) => onChange({ ...o, days: intOf(v) })} />
        )}
      </div>
    </div>
  );
}

function EventSheet({ open, draft, nodes, items, busy, onChange, onClose, onSave, onDelete }: {
  open: boolean;
  draft: ReturnType<typeof emptyEvent>;
  nodes: NodeInfo[];
  items: RegItem[];
  busy: boolean;
  onChange: (d: ReturnType<typeof emptyEvent>) => void;
  onClose: () => void;
  onSave: () => void;
  onDelete: () => void;
}) {
  const setChoice = (i: number, c: Choice) => onChange({ ...draft, choices: draft.choices.map((x, j) => (j === i ? c : x)) });
  return (
    <FormSheet
      open={open}
      onClose={onClose}
      busy={busy}
      width={720}
      onSubmit={onSave}
      title={draft._id ? "사건 편집" : "사건 추가"}
      footer={
        <div className="flex items-center gap-2 w-full">
          {draft._id && <Btn variant="ghost" onClick={onDelete} disabled={busy}>삭제</Btn>}
          <span className="ml-auto" />
          <Btn variant="ghost" onClick={onClose} disabled={busy}>취소</Btn>
          <Btn onClick={onSave} disabled={busy}>{busy ? "저장 중…" : "저장"}</Btn>
        </div>
      }
    >
      <label className={labelClass}>사건 이름</label>
      <input className={inputClass} maxLength={30} value={draft.title} placeholder="관리용 이름이며 지급 내역에도 표시됩니다" onChange={(e) => onChange({ ...draft, title: e.target.value })} />
      <label className={`${labelClass} mt-4`}>장면 문장</label>
      <textarea className={`${inputClass} !h-20 py-2`} maxLength={140} value={draft.text} placeholder="도착했을 때 글상자에 표시되는 문장" onChange={(e) => onChange({ ...draft, text: e.target.value })} />
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
        <Inline>
          <span className="font-bold text-[#131313]">등장 비중</span>
          <NumField label="등장 비중" value={draft.weight} width="!w-20" onChange={(n) => onChange({ ...draft, weight: Math.max(1, n) })} />
        </Inline>
        <Inline>
          <span className="font-bold text-[#131313]">사용</span>
          <Switch on={draft.enabled} onChange={(v) => onChange({ ...draft, enabled: v })} label="사건 사용" />
        </Inline>
      </div>
      <label className={`${labelClass} mt-4`}>나오는 곳</label>
      <div className="flex flex-wrap gap-1.5">
        <ChoiceChip on={!draft.nodes.length} onClick={() => onChange({ ...draft, nodes: [] })}>모든 곳</ChoiceChip>
        {nodes.map((n) => (
          <ChoiceChip key={n.key} on={draft.nodes.includes(n.key)} onClick={() => onChange({ ...draft, nodes: draft.nodes.includes(n.key) ? draft.nodes.filter((k) => k !== n.key) : [...draft.nodes, n.key] })}>
            {n.name}
          </ChoiceChip>
        ))}
      </div>
      {draft.choices.map((c, i) => {
        const total = c.outcomes.reduce((s, o) => s + (o.weight || 1), 0) || 1;
        return (
          <div key={i} className="mt-5 pt-4 border-t border-[#ededed]">
            <div className="flex items-center">
              <p className="text-[14px] font-black">고르기 {i + 1}</p>
              {draft.choices.length > 1 && <button type="button" onClick={() => onChange({ ...draft, choices: draft.choices.filter((_, j) => j !== i) })} className="ml-auto text-[12px] font-bold text-[#d01634] outline-none">고르기 삭제</button>}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <input aria-label="고르기 이름" className={`${inputClass} !w-auto flex-1 min-w-[180px]`} maxLength={30} value={c.label} placeholder="단추 글자" onChange={(e) => setChoice(i, { ...c, label: e.target.value })} />
              <input aria-label="고르기 부가 문구" className={`${inputClass} !w-auto flex-1 min-w-[180px]`} maxLength={40} value={c.sub} placeholder="부가 문구(선택)" onChange={(e) => setChoice(i, { ...c, sub: e.target.value })} />
            </div>
            {c.outcomes.map((o, k) => (
              <OutcomeRow
                key={k}
                o={o}
                share={Math.round(((o.weight || 1) / total) * 100)}
                items={items}
                canRemove={c.outcomes.length > 1}
                onChange={(next) => setChoice(i, { ...c, outcomes: c.outcomes.map((x, j) => (j === k ? next : x)) })}
                onRemove={() => setChoice(i, { ...c, outcomes: c.outcomes.filter((_, j) => j !== k) })}
              />
            ))}
            {c.outcomes.length < 10 && <button type="button" onClick={() => setChoice(i, { ...c, outcomes: [...c.outcomes, emptyOutcome()] })} className="mt-2 text-[13px] font-bold text-[#131313] outline-none">+ 결과 추가</button>}
          </div>
        );
      })}
      {draft.choices.length < 4 && <button type="button" onClick={() => onChange({ ...draft, choices: [...draft.choices, emptyChoice()] })} className="mt-3 text-[13px] font-bold text-[#131313] outline-none">+ 고르기 추가</button>}
    </FormSheet>
  );
}

function EventsTab({ data, items, setData, toast }: { data: AdminData; items: RegItem[]; setData: (d: AdminData) => void; toast: (m: string, e?: boolean) => void }) {
  const [draft, setDraft] = useState<ReturnType<typeof emptyEvent> | null>(null);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const [only, setOnly] = useState<string>("");
  const nameOf = (k: string) => data.nodes.find((n) => n.key === k)?.name || k;
  const list = only ? data.events.filter((e) => !e.nodes.length || e.nodes.includes(only)) : data.events;
  const save = async () => {
    if (!draft) return;
    setBusy(true);
    try {
      const body = draft._id ? { id: draft._id, event: draft } : { event: draft };
      setData(await api("/api/admin/explore/events", draft._id ? "PUT" : "POST", body));
      setDraft(null);
      toast("사건을 저장했습니다.");
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!draft?._id) return;
    setBusy(true);
    try {
      setData(await api(`/api/admin/explore/events?id=${draft._id}`, "DELETE"));
      setDel(false);
      setDraft(null);
      toast("사건을 삭제했습니다.");
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  const toggle = async (ev: EventDoc, on: boolean) => {
    try {
      setData(await api("/api/admin/explore/events", "PATCH", { id: ev._id, enabled: on }));
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  const copyOf = (ev: EventDoc) => ({ title: `${ev.title} 사본`.slice(0, 30), text: ev.text, nodes: [...ev.nodes], weight: ev.weight, enabled: false, choices: ev.choices.map((c) => ({ ...c, outcomes: c.outcomes.map((o) => ({ ...o })) })) });
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-1.5">
        <ChoiceChip on={!only} onClick={() => setOnly("")} n={data.events.length}>전체</ChoiceChip>
        {data.nodes.map((n) => (
          <ChoiceChip key={n.key} on={only === n.key} onClick={() => setOnly(n.key)} n={data.events.filter((e) => !e.nodes.length || e.nodes.includes(n.key)).length}>
            {n.name}
          </ChoiceChip>
        ))}
      </div>
      <Panel title="사건" right={<Btn onClick={() => setDraft({ ...emptyEvent(), nodes: only ? [only] : [] })}>사건 추가</Btn>} flush>
        {!list.length && <EmptyRow>등록된 사건이 없습니다.</EmptyRow>}
        {list.map((ev) => (
          <div key={ev._id} className="flex items-center gap-3 px-5 py-3.5 border-b border-[#ededed] last:border-b-0">
            <button type="button" onClick={() => setDraft({ ...ev, choices: ev.choices.map((c) => ({ ...c, outcomes: c.outcomes.map((o) => ({ ...o })) })) })} className="min-w-0 flex-1 text-left outline-none">
              <p className="flex items-center gap-2 text-[14px] font-black">
                <span className="truncate">{ev.title}</span>
                {!ev.enabled && <StatusChip tone="neutral">꺼짐</StatusChip>}
              </p>
              <p className="mt-0.5 text-[13px] text-[#5a5a5a] truncate">{ev.text}</p>
              <p className="mt-0.5 text-[12px] text-[#8a8a8a] truncate">
                {ev.nodes.length ? ev.nodes.map(nameOf).join(", ") : "모든 곳"} / 고르기 {ev.choices.length}개 / 비중 {ev.weight} / 만난 수 {(ev.met || 0).toLocaleString()}
              </p>
            </button>
            <Btn variant="ghost" onClick={() => setDraft(copyOf(ev))}>복사</Btn>
            <Switch on={ev.enabled} onChange={(v) => toggle(ev, v)} label={`${ev.title} 사용`} />
          </div>
        ))}
      </Panel>
      {draft && <EventSheet open draft={draft} nodes={data.nodes} items={items} busy={busy} onChange={setDraft} onClose={() => setDraft(null)} onSave={save} onDelete={() => setDel(true)} />}
      <ConfirmDialog open={del} danger title="사건을 삭제하시겠습니까?" body="이미 이 사건을 만난 유저의 사건은 그대로 진행됩니다." confirmLabel="삭제" busy={busy} onConfirm={remove} onCancel={() => setDel(false)} />
    </>
  );
}

// ═══════════ 공통 규칙 ═══════════
function RulesTab({ data, items, setData, toast, onDirty }: { data: AdminData; items: RegItem[]; setData: (d: AdminData) => void; toast: (m: string, e?: boolean) => void; onDirty: (bar: React.ReactNode) => void }) {
  const [cfg, setCfg] = useState<Cfg>(data.cfg);
  const [saving, setSaving] = useState(false);
  useEffect(() => setCfg(data.cfg), [data.cfg]);
  const dirty = !same(cfg, data.cfg);
  const save = useCallback(async () => {
    setSaving(true);
    try {
      setData(await api("/api/admin/explore", "PUT", { enabled: cfg.enabled, run: cfg.run, startsAt: cfg.startsAt, endsAt: cfg.endsAt, fuel: cfg.fuel, pointWeekly: cfg.pointWeekly, landing: cfg.landing, travel: cfg.travel, rescan: cfg.rescan, craft: cfg.craft, boss: cfg.boss, eclipse: cfg.eclipse, records: cfg.records, mastery: cfg.mastery, frags: cfg.frags, weather: cfg.weather }));
      toast("저장했습니다.");
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setSaving(false);
    }
  }, [cfg, setData, toast]);
  useEffect(() => {
    onDirty(<SaveBar dirty={dirty} onSave={save} onReset={() => setCfg(data.cfg)} saving={saving} />);
  }, [dirty, save, saving, data.cfg, onDirty]);
  const setFuel = <K extends keyof Fuel>(k: K, n: Fuel[K]) => setCfg({ ...cfg, fuel: { ...cfg.fuel, [k]: n } });
  const travel = cfg.travel;
  const setTravel = (k: keyof Travel, n: number) => setCfg({ ...cfg, travel: { ...travel, [k]: n } });
  const rs = cfg.rescan;
  const setRescan = (p: Partial<Rescan>) => setCfg({ ...cfg, rescan: { ...rs, ...p } });
  const setCraft = (p: Partial<Craft>) => setCfg({ ...cfg, craft: { ...cfg.craft, ...p } });
  const BO: Boss = cfg.boss || { fuel: 1, dailyTries: 0, minStageSec: 15, rewards: [], trueRewards: [] };
  const setBoss = (p: Partial<Boss>) => setCfg({ ...cfg, boss: { ...BO, ...p } });
  const EC: Eclipse = cfg.eclipse || { start: 21, end: 22, coronaMax: 3 };
  const setEclipse = (p: Partial<Eclipse>) => setCfg({ ...cfg, eclipse: { ...EC, ...p } });
  const L = cfg.landing;
  const setLanding = (p: Partial<Landing>) => setCfg({ ...cfg, landing: { ...L, ...p } });
  const W = cfg.weather;
  const setWx = (k: string, p: Partial<WxType>) => setCfg({ ...cfg, weather: { ...W, types: { ...W.types, [k]: { ...W.types[k], ...p } } } });
  const setRecord = (i: number, r: RecordRow) => setCfg({ ...cfg, records: cfg.records.map((x, j) => (j === i ? r : x)) });
  return (
    <div className="flex flex-col" style={{ gap: 20 }}>
      <Panel title="운영" flush right={<StatusChip tone={data.cfg.live ? "ok" : "neutral"}>{data.cfg.live ? "유저에게 열림" : "닫힘"}</StatusChip>}>
        <FieldRow label="사용" hint="닫혀 있는 동안 유저에게는 입구가 표시되지 않으며, 관리자는 보상 없이 연습할 수 있습니다.">
          <Switch on={cfg.enabled} onChange={(v) => setCfg({ ...cfg, enabled: v })} label="항해 사용" />
        </FieldRow>
        <FieldRow label="시작 시각" hint="비우면 켜는 즉시 시작합니다. 연료는 이 시각부터의 활동으로 계산합니다.">
          <DateTimeInput aria-label="시작 시각" className={`${inputClass} !w-60`} value={toKst(cfg.startsAt)} onChange={(e) => setCfg({ ...cfg, startsAt: fromKst(e.target.value) })} />
        </FieldRow>
        <FieldRow label="끝 시각">
          <DateTimeInput aria-label="끝 시각" placeholder="정하지 않음" className={`${inputClass} !w-60`} value={toKst(cfg.endsAt)} onChange={(e) => setCfg({ ...cfg, endsAt: fromKst(e.target.value) })} />
        </FieldRow>
        <FieldRow label="회차" hint="회차가 바뀌면 진행이 새로 시작됩니다.">
          <input className={`${inputClass} !w-40`} maxLength={20} value={cfg.run} onChange={(e) => setCfg({ ...cfg, run: e.target.value })} />
          <span className="ml-3 text-[13px] text-[#5a5a5a]">참여 {data.players.toLocaleString()}명</span>
        </FieldRow>
      </Panel>

      <Panel title="연료" flush>
        <FieldRow label="출석"><Inline><NumField label="출석 연료" value={cfg.fuel.attend} width="!w-20" onChange={(n) => setFuel("attend", n)} unit="칸" /></Inline></FieldRow>
        <FieldRow label="음성">
          <Inline>
            <NumField label="음성 시간" value={cfg.fuel.voiceMin} width="!w-20" onChange={(n) => setFuel("voiceMin", Math.max(1, n))} />
            <span>분 이상이면</span>
            <NumField label="음성 연료" value={cfg.fuel.voice} width="!w-20" onChange={(n) => setFuel("voice", n)} unit="칸" />
          </Inline>
        </FieldRow>
        <FieldRow label="퀘스트"><Inline><span>1개 이상 받으면</span><NumField label="퀘스트 연료" value={cfg.fuel.quest} width="!w-20" onChange={(n) => setFuel("quest", n)} unit="칸" /></Inline></FieldRow>
        <FieldRow label="하루 최대"><Inline><NumField label="하루 최대" value={cfg.fuel.dailyMax} width="!w-20" onChange={(n) => setFuel("dailyMax", Math.max(1, n))} unit="칸" /></Inline></FieldRow>
        <FieldRow label="시간 충전" hint="0이면 끕니다."><Inline><NumField label="시간 충전 간격" value={cfg.fuel.regenMin} width="!w-20" onChange={(n) => setFuel("regenMin", Math.min(1440, n))} /><span>분마다 1칸</span></Inline></FieldRow>
        <FieldRow label="서버 부스터"><Inline><span>매일</span><NumField label="서버 부스터 연료" value={cfg.fuel.booster} width="!w-20" onChange={(n) => setFuel("booster", Math.min(12, n))} unit="칸" /></Inline></FieldRow>
        <FieldRow label="최대 보유" hint="최대 12칸입니다."><Inline><NumField label="최대 보유" value={cfg.fuel.tank} width="!w-20" onChange={(n) => setFuel("tank", Math.min(12, Math.max(1, n)))} unit="칸" /></Inline></FieldRow>
        <FieldRow label="연료 탱크">
          <Inline>
            <span>한 단계</span>
            <NumField label="탱크 한 단계" value={cfg.fuel.tankStep} width="!w-20" onChange={(n) => setFuel("tankStep", Math.min(6, Math.max(1, n)))} unit="칸" />
            <span className="ml-3">최대</span>
            <NumField label="탱크 최대" value={cfg.fuel.tankMax} width="!w-20" onChange={(n) => setFuel("tankMax", Math.min(30, Math.max(1, n)))} unit="칸" />
          </Inline>
        </FieldRow>
        <FieldRow label="탱크 빙옥" hint="단계마다 값입니다. 비우면 빙옥 업그레이드를 끕니다.">
          <Inline>
            {Array.from({ length: Math.max(0, Math.ceil((cfg.fuel.tankMax - cfg.fuel.tank) / Math.max(1, cfg.fuel.tankStep))) }, (_, i) => (
              <span key={i} className="inline-flex items-center gap-1.5">
                <span className="text-[13px] text-[#5a5a5a]">{i + 1}단계</span>
                <NumField
                  label={`탱크 ${i + 1}단계 빙옥`}
                  value={cfg.fuel.tankPrices[i] || 0}
                  width="!w-20"
                  // 고치는 동안은 빈 칸(0)도 그대로 둔다 — 저장할 때 서버가 첫 빈 칸에서 자르고, 모자란 단계는 마지막 값을 쓴다
                  onChange={(n) => setFuel("tankPrices", Array.from({ length: Math.max(i + 1, cfg.fuel.tankPrices.length) }, (_, j) => (j === i ? Math.min(1000, n) : cfg.fuel.tankPrices[j] || 0)))}
                  unit="빙옥"
                />
              </span>
            ))}
          </Inline>
        </FieldRow>
        <FieldRow label="사건 빙옥 상한" hint="한 사람이 사건으로 한 주에 받을 수 있는 빙옥입니다."><Inline><NumField label="사건 빙옥 상한" value={cfg.pointWeekly} width="!w-20" onChange={(n) => setCfg({ ...cfg, pointWeekly: n })} unit="개" /></Inline></FieldRow>
      </Panel>

      <Panel title="기체" flush>
        <FieldRow label="은빛 날개"><Inline><span>항행 시간</span><NumField label="은빛 날개 항행 시간 줄임" value={cfg.craft?.silverTravel ?? 15} width="!w-20" onChange={(n) => setCraft({ silverTravel: Math.min(90, n) })} unit="%" /><span>줄임</span></Inline></FieldRow>
        <FieldRow label="그림자 날개"><Inline><span>탐사 XP</span><NumField label="그림자 날개 탐사 XP 늘림" value={cfg.craft?.shadowXp ?? 10} width="!w-20" onChange={(n) => setCraft({ shadowXp: Math.min(300, n) })} unit="%" /><span>늘림</span></Inline></FieldRow>
      </Panel>

      <Panel title="문지기" flush>
        <FieldRow label="도전 연료"><Inline><NumField label="문지기 도전 연료" value={BO.fuel} width="!w-20" onChange={(n) => setBoss({ fuel: Math.min(12, n) })} unit="칸" /></Inline></FieldRow>
        <FieldRow label="하루 도전" hint="0이면 제한하지 않습니다."><Inline><NumField label="하루 도전 수" value={BO.dailyTries} width="!w-20" onChange={(n) => setBoss({ dailyTries: Math.min(50, n) })} unit="번" /></Inline></FieldRow>
        <FieldRow label="단계 최소 시간" hint="이보다 빨리 깬 기록은 인정하지 않습니다."><Inline><NumField label="단계 최소 초" value={BO.minStageSec} width="!w-20" onChange={(n) => setBoss({ minStageSec: Math.min(20, n) })} unit="초" /></Inline></FieldRow>
        {([
          ["격파 보상", BO.rewards || [], (l: RecReward[]) => setBoss({ rewards: l })],
          ["진 엔딩 보상", BO.trueRewards || [], (l: RecReward[]) => setBoss({ trueRewards: l })],
        ] as [string, RecReward[], (l: RecReward[]) => void][]).map(([label, list, set]) => (
          <div key={label} className="px-5 py-3.5 border-b border-[#ededed] last:border-b-0">
            <p className="text-[13px] font-bold text-[#131313]">{label}</p>
            <RewardRows list={list} onChange={set} items={items} max={label === "진 엔딩 보상" ? 6 : 4} />
          </div>
        ))}
      </Panel>

      <Panel title="개기일식" flush>
        <FieldRow label="시간" hint="한국 시각입니다."><Inline><NumField label="개기일식 시작 시" value={EC.start} width="!w-20" onChange={(n) => setEclipse({ start: Math.min(23, n) })} unit="시" /><span className="mx-2">~</span><NumField label="개기일식 끝 시" value={EC.end} width="!w-20" onChange={(n) => setEclipse({ end: Math.max(1, Math.min(24, n)) })} unit="시" /></Inline></FieldRow>
        <FieldRow label="코로나 조각" hint="검은 태양 탐사마다 1개씩, 이 수까지 모입니다."><Inline><NumField label="코로나 조각 최대" value={EC.coronaMax} width="!w-20" onChange={(n) => setEclipse({ coronaMax: Math.max(1, Math.min(9, n)) })} unit="개" /></Inline></FieldRow>
      </Panel>

      <Panel title="탐사 지점 보너스" desc="행성 탭에서 비운 행성은 이 값을 씁니다." flush>
        <FieldRow label="연료" hint="최대 칸을 넘어도 쌓이고, 99칸이면 XP로 대신합니다."><Inline><NumField label="보너스 연료" value={L.fuel} width="!w-20" onChange={(n) => setLanding({ fuel: Math.min(12, n) })} unit="칸" /><span className="ml-3">확률</span><NumField label="연료 확률" value={L.fuelChance} width="!w-20" onChange={(n) => setLanding({ fuelChance: Math.min(100, n) })} unit="%" /></Inline></FieldRow>
        <FieldRow label="XP"><Inline><NumField label="보너스 XP" value={L.xp} width="!w-28" onChange={(n) => setLanding({ xp: n })} /></Inline></FieldRow>
      </Panel>

      <Panel title="다시 하는 탐사" desc="행성 탭에서 비운 행성은 이 값을 씁니다." flush>
        <FieldRow label="보상"><Inline><span>XP</span><NumField label="다시 하는 탐사 XP" value={rs.xp} width="!w-28" onChange={(n) => setRescan({ xp: n })} /><span className="ml-3">빙옥</span><NumField label="다시 하는 탐사 빙옥" value={rs.point} width="!w-20" onChange={(n) => setRescan({ point: Math.min(100, n) })} /></Inline></FieldRow>
        <FieldRow label="하루 최대" hint="행성마다 셉니다. 첫 도착 탐사도 1번으로 칩니다."><Inline><NumField label="행성마다 하루 최대" value={rs.dailyMax} width="!w-20" onChange={(n) => setRescan({ dailyMax: Math.min(10, Math.max(1, n)) })} unit="번" /></Inline></FieldRow>
        <FieldRow label="두 번째부터"><Inline><span>연료</span><NumField label="두 번째부터 연료" value={rs.extraFuel} width="!w-20" onChange={(n) => setRescan({ extraFuel: Math.min(12, n) })} unit="칸" /><span className="ml-3">보상</span><NumField label="두 번째부터 보상 비율" value={rs.extraPct} width="!w-20" onChange={(n) => setRescan({ extraPct: Math.min(100, n) })} unit="%" /></Inline></FieldRow>
      </Panel>

      <Panel title="항행 시간" desc={`항로 연료 3칸 기준 기본 ${fmtMin(3 * travel.minPerFuel)}, 초고속 ${fmtMin(Math.max(1, Math.round((3 * travel.minPerFuel) / Math.max(1, travel.hyperDiv))))}입니다.`} flush>
        <FieldRow label="기본 항행" hint="항로 연료 그대로 듭니다."><Inline><span>연료 1칸에</span><NumField label="연료 1칸 시간" value={travel.minPerFuel} width="!w-20" onChange={(n) => setTravel("minPerFuel", Math.min(1440, Math.max(1, n)))} unit="분" /></Inline></FieldRow>
        <FieldRow label="초고속 항행" hint="최소 1분입니다. 항행 중에 전환해도 같은 연료가 들고, 남은 시간만 줄어듭니다."><Inline><span>연료</span><NumField label="초고속 추가 연료" value={travel.hyperExtra} width="!w-20" onChange={(n) => setTravel("hyperExtra", Math.min(12, n))} /><span>칸 더 들고 시간은</span><NumField label="초고속 시간 나눔" value={travel.hyperDiv} width="!w-20" onChange={(n) => setTravel("hyperDiv", Math.min(100, Math.max(1, n)))} /><span>분의 1</span></Inline></FieldRow>
      </Panel>

      <Panel title="우주 날씨" desc="날마다 날씨가 오는 행성 중에서 고릅니다. 날씨가 오는 행성은 행성 탭에서 정합니다." flush>
        <FieldRow label="하루 날씨">
          <Inline>
            <span>긍정</span><NumField label="긍정 날씨 곳 수" value={W.good} width="!w-16" onChange={(n) => setCfg({ ...cfg, weather: { ...W, good: Math.min(12, n) } })} unit="곳" />
            <span className="ml-3">부정</span><NumField label="부정 날씨 곳 수" value={W.bad} width="!w-16" onChange={(n) => setCfg({ ...cfg, weather: { ...W, bad: Math.min(12, n) } })} unit="곳" />
          </Inline>
        </FieldRow>
        {WX_KEYS.map((k) => {
          const w = W.types[k];
          if (!w) return null;
          return (
            <div key={k} className="px-5 py-4 border-b border-[#ededed] last:border-b-0">
              <div className="flex flex-wrap items-center gap-2">
                <Switch on={w.on} onChange={(v) => setWx(k, { on: v })} label={`${w.name} 사용`} />
                <StatusChip tone={w.group === "bad" ? "warn" : "info"}>{w.group === "bad" ? "부정" : "긍정"}</StatusChip>
                <input aria-label="날씨 이름" className={`${inputClass} !w-36`} maxLength={20} value={w.name} onChange={(e) => setWx(k, { name: e.target.value })} />
                <input aria-label="날씨 효과 문구" className={`${inputClass} flex-1 min-w-[220px]`} maxLength={60} value={w.text} onChange={(e) => setWx(k, { text: e.target.value })} />
                <Btn variant="ghost" onClick={() => setWx(k, { text: weatherText(w) || w.text })}>값으로 다시 만들기</Btn>
                {!same(w, WEATHER_DEFAULT.types[k]) && <button type="button" onClick={() => setWx(k, clone(WEATHER_DEFAULT.types[k]))} className="text-[12px] font-bold text-[#d01634] outline-none">기본값</button>}
              </div>
              <Inline className="mt-3 flex-wrap">
                <span>탐사 XP</span><DecField label={`${w.name} 탐사 XP 배수`} value={w.xpMul} onChange={(n) => setWx(k, { xpMul: n })} unit="배" />
                <span className="ml-3">탐사 빙옥</span><DecField label={`${w.name} 탐사 빙옥 배수`} value={w.pointMul} onChange={(n) => setWx(k, { pointMul: n })} unit="배" />
                <span className="ml-3">보너스 자리</span><NumField label={`${w.name} 보너스 자리`} value={w.spotsAdd} width="!w-14" onChange={(n) => setWx(k, { spotsAdd: Math.min(2, n) })} /><span>곳 추가</span>
              </Inline>
              <Inline className="mt-2 flex-wrap">
                <span>기록 조각</span><DecField label={`${w.name} 조각 배수`} value={w.fragMul} onChange={(n) => setWx(k, { fragMul: n })} unit="배" />
                <span className="ml-3">조각 못 찾음</span><Switch on={w.fragBlock} onChange={(v) => setWx(k, { fragBlock: v })} label={`${w.name} 조각 못 찾음`} />
                <span className="ml-3">올 때 연료</span><SignedField label={`${w.name} 올 때 연료`} value={w.arriveFuel} onChange={(n) => setWx(k, { arriveFuel: Math.max(-12, Math.min(12, n)) })} unit="칸" />
                <span className="ml-3">올 때 항행 시간</span><NumField label={`${w.name} 올 때 항행 시간`} value={w.arriveTimePct} width="!w-20" onChange={(n) => setWx(k, { arriveTimePct: Math.max(1, Math.min(1000, n)) })} unit="%" />
              </Inline>
            </div>
          );
        })}
      </Panel>

      <Panel title="도착 기록 보상" flush right={cfg.records.length < 12 ? <Btn variant="ghost" onClick={() => setCfg({ ...cfg, records: [...cfg.records, { need: Math.min(12, (cfg.records[cfg.records.length - 1]?.need || 0) + 1), rewards: [] }] })}>단계 추가</Btn> : undefined}>
        {!cfg.records.length && <EmptyRow>등록된 단계가 없습니다.</EmptyRow>}
        {cfg.records.map((r, i) => (
          <div key={i} className="px-5 py-3.5 border-b border-[#ededed] last:border-b-0">
            <Inline>
              <NumField label="도착 수" value={r.need} width="!w-16" onChange={(n) => setRecord(i, { ...r, need: Math.min(12, n) })} />
              <span>곳 도착</span>
              <button type="button" onClick={() => setCfg({ ...cfg, records: cfg.records.filter((_, j) => j !== i) })} className="ml-auto text-[12px] font-bold text-[#d01634] outline-none">단계 삭제</button>
            </Inline>
            <RewardRows list={r.rewards} onChange={(l) => setRecord(i, { ...r, rewards: l })} items={items} />
          </div>
        ))}
      </Panel>

      {/* 📌 행성별 보상(11/8 운영자 "행성 꾸미기 보상은 이미 만들어져 있는 꾸미기로 대체하자") — 숙련 5단계(행성마다 같은 보상) · 모두 5단계 · 기록 조각 열두 개 */}
      <Panel title="행성별 보상" flush>
        {([
          ["탐사 레벨 5", cfg.mastery?.each || [], (l: RecReward[]) => setCfg({ ...cfg, mastery: { all: cfg.mastery?.all || [], each: l } })],
          ["모든 행성 탐사 레벨 5", cfg.mastery?.all || [], (l: RecReward[]) => setCfg({ ...cfg, mastery: { each: cfg.mastery?.each || [], all: l } })],
          ["기록 조각 12개", cfg.frags?.all || [], (l: RecReward[]) => setCfg({ ...cfg, frags: { all: l } })],
        ] as [string, RecReward[], (l: RecReward[]) => void][]).map(([label, list, set]) => (
          <div key={label} className="px-5 py-3.5 border-b border-[#ededed] last:border-b-0">
            <p className="text-[13px] font-bold text-[#131313]">{label}</p>
            <RewardRows list={list} onChange={set} items={items} />
          </div>
        ))}
      </Panel>
    </div>
  );
}

// ═══════════ 연습 ═══════════
function PracticeTab({ data, setData, toast }: { data: AdminData; setData: (d: AdminData) => void; toast: (m: string, e?: boolean) => void }) {
  const nameOf = (k: string) => data.nodes.find((n) => n.key === k)?.name || k;
  const test = async (action: string) => {
    try {
      setData(await api("/api/admin/explore", "POST", { test: action }));
      toast(action === "reset" ? "연습 진행을 처음으로 되돌렸습니다." : "연습 연료를 채웠습니다.");
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  return (
    <Panel title="관리자 연습" desc="닫혀 있는 동안 LEVEL 항해 창에서 진행되며, 보상은 지급되지 않습니다." flush>
      <FieldRow label="연습 진행">
        <span className="tabular-nums text-[13px]">{data.test ? `${nameOf(data.test.at)} / 도착 ${data.test.count}곳 / 연료 ${data.test.fuel}칸` : "시작 전"}</span>
      </FieldRow>
      <FieldRow label="도구">
        <Inline>
          <Btn variant="ghost" onClick={() => test("fill")}>연료 채우기</Btn>
          <Btn variant="ghost" onClick={() => test("reset")}>처음으로</Btn>
        </Inline>
      </FieldRow>
    </Panel>
  );
}

function ExploreAdmin() {
  const { gate } = useAdminGuard();
  const tab = tabOf(useSearchParams().get("tab"));
  const { toast, toastEl } = useToast();
  const [data, setDataRaw] = useState<AdminData | null>(null);
  const [failed, setFailed] = useState(false);
  const [items, setItems] = useState<RegItem[]>([]);
  const [bar, setBar] = useState<React.ReactNode>(null);
  // 사건 · 연습 응답에는 현황이 없다 — 앞의 현황을 이어 쓴다
  const setData = useCallback((d: AdminData) => setDataRaw((prev) => ({ ...d, stats: d.stats ?? prev?.stats })), []);
  const load = useCallback(() => {
    setFailed(false);
    fetch("/api/admin/explore", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => (j?.ok ? setDataRaw(j) : setFailed(true)))
      .catch(() => setFailed(true));
    fetch("/api/admin/items", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setItems(j?.success && Array.isArray(j?.data) ? j.data : []))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!gate) load();
  }, [gate, load]);
  useEffect(() => setBar(null), [tab]);
  if (gate) return gate;
  return (
    <AdminPage
      section="SYSTEM : LEVEL"
      title="항해"
      tabs={<AdminTabs tabs={TABS} current={tab} hrefOf={tabHref} />}
      actions={tab === "status" ? <Btn variant="ghost" onClick={load}>새로 고침</Btn> : undefined}
      footer={tab === "rules" || tab === "routes" ? bar : undefined}
    >
      {failed && (
        <div className="py-20 text-center">
          <p className="text-[13px] text-[#5a5a5a] mb-3">불러오지 못했습니다.</p>
          <Btn variant="ghost" onClick={load}>다시 불러오기</Btn>
        </div>
      )}
      {!failed && !data && <p className="py-20 text-center text-[13px] text-[#8a8a8a]">불러오는 중…</p>}
      {data && tab === "status" && <StatusTab data={data} />}
      {data && tab === "planets" && <PlanetsTab data={data} items={items} setData={setData} toast={toast} />}
      {data && tab === "routes" && <RoutesTab data={data} setData={setData} toast={toast} onDirty={setBar} />}
      {data && tab === "events" && <EventsTab data={data} items={items} setData={setData} toast={toast} />}
      {data && tab === "rules" && <RulesTab data={data} items={items} setData={setData} toast={toast} onDirty={setBar} />}
      {data && tab === "practice" && <PracticeTab data={data} setData={setData} toast={toast} />}
      {toastEl}
    </AdminPage>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ExploreAdmin />
    </Suspense>
  );
}
