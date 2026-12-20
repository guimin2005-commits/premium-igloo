"use client";

// 📌 세션 › 홀리 나이트 「코인」 — 2026-12-17 크리스마스 코인 이벤트(lib/eventCoin.js · 약속 문서 .claude/mockups/xmas-event/SPEC.md).
//    탭: 설정(기간 · 적립 규칙 · 현황) / 퀘스트 / 상점 / 산타 주머니 / 지급. 목록은 표 + 오른쪽 상세 칸에서 고치고, 저장은 그 목록 통째 PUT 한 번.
//    켜기는 세션 「공개」가 한다(lib/levelSessionStore publishSession). 저장은 바로 실사이트 설정에 들어간다(초안 밖).
//    입력칸 · 표 · 상세 칸 · 확인 창은 전부 ../ui 공용 부품.
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AdminPage,
  AdminTabs,
  Panel,
  FieldRow,
  Inline,
  Switch,
  Segmented,
  Btn,
  DataTable,
  DetailPane,
  ConfirmDialog,
  StatusChip,
  StatRow,
  SaveBar,
  DateTimeInput,
  useToast,
  useAdminGuard,
  inputClass,
  numClass,
  type Column,
} from "../ui";
import Dropdown from "../../components/Dropdown";
import ItemPicker, { itemIconOf, type PickItem } from "../ItemPicker";
import { roomKeyOf } from "@/lib/levelSessions";
import { RARITIES } from "@/lib/rarity";

type Rates = Record<string, number>;
type Quest = {
  qid: string; scope: string; name: string; desc: string; reason: string; metric: string; target: number;
  hourFrom: number | null; hourTo: number | null; days: number[]; channelIds: string[]; minPeople: number; live: boolean; micOn: boolean; dayMin: number;
  rewardCoin: number; rewardXp: number; enabled: boolean; order: number;
};
type Part = { itemId: string; itemName: string; value: number };
type Goods = { kind: string; amount: number; itemId: string; itemName: string; days: number; roleId: string; roleName: string; name?: string; parts?: Part[] };
type ShopRow = Goods & { sid: string; price: number; perUser: number; stock: number | null; enabled: boolean; order: number };
type Prize = Goods & { pid: string; name: string; qty: number | null; weight: number; rarity: string; enabled: boolean };
type Cfg = {
  key: string; enabled: boolean; title: string; coinName: string; startsAt: string; endsAt: string; spendUntil: string;
  rates: Rates; quests: Quest[]; shop: ShopRow[]; pouch: { enabled: boolean; price: number; prizes: Prize[] };
  arctic?: { enabled: boolean; price: number; unit?: number; maxPerOrder: number; packs?: number[]; bonus?: Record<string, number> };
};
type Opts = {
  reasons: { v: string; l: string; metrics: string[]; ch: boolean; voice: boolean }[];
  metrics: { v: string; l: string }[];
  scopes: { v: string; l: string }[];
};
type Stats = { wallets: number; earned: number; spent: number; balance: number; given: Record<string, number> };
type Role = { id: string; name: string; managed?: boolean };

const KST = 9 * 60 * 60 * 1000;
const toLocal = (iso: string) => (iso ? new Date(new Date(iso).getTime() + KST).toISOString().slice(0, 16) : "");
const fromLocal = (s: string) => (s ? new Date(Date.parse(`${s}:00Z`) - KST).toISOString() : "");
const int = (v: unknown) => {
  const n = Math.floor(Number(String(v ?? "").replace(/,/g, "")));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const fmt = (n: number) => Math.max(0, Math.floor(Number(n) || 0)).toLocaleString("ko-KR");
const KIND_L: Record<string, string> = { item: "아이템", bundle: "묶음", xp: "XP", point: "빙옥", role: "역할", coin: "코인", none: "꽝" };

const RATE_ROWS: { label: string; hint?: string; fields: { k: string; pre?: string; unit: string }[] }[] = [
  { label: "음성", fields: [{ k: "voiceMin", unit: "분마다" }, { k: "voiceCoin", unit: "개" }, { k: "voiceDayMax", pre: "하루 최대", unit: "개" }] },
  { label: "채팅", hint: "XP 받은 채팅만 셉니다.", fields: [{ k: "chatPer", unit: "번마다" }, { k: "chatCoin", unit: "개" }, { k: "chatDayMax", pre: "하루 최대", unit: "개" }] },
  { label: "출석", fields: [{ k: "attend", unit: "개" }] },
  { label: "퀘스트 받기", fields: [{ k: "questDaily", pre: "일일", unit: "개" }, { k: "questWeekly", pre: "주간", unit: "개" }, { k: "questMonthly", pre: "월간", unit: "개" }] },
];

export default function Page() {
  return (
    <Suspense fallback={null}>
      <EventCoinAdmin />
    </Suspense>
  );
}

function EventCoinAdmin() {
  const { gate } = useAdminGuard();
  const sp = useSearchParams();
  const key = roomKeyOf("/admin/event-coin", sp.get("session")) || "holy-night";
  const api = `/api/admin/event-coin?key=${encodeURIComponent(key)}`;
  const tab = ["set", "quest", "shop", "pouch", "grant"].includes(sp.get("tab") || "") ? (sp.get("tab") as string) : "set";
  const { toast, toastEl } = useToast();

  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [opts, setOpts] = useState<Opts | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [itemStates, setItemStates] = useState<Record<string, string>>({});
  const [items, setItems] = useState<PickItem[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const apply = (j: { cfg?: Cfg; stats?: Stats; itemStates?: Record<string, string>; opts?: Opts }) => {
    if (j.cfg) setCfg(j.cfg);
    if (j.stats) setStats(j.stats);
    if (j.itemStates) setItemStates(j.itemStates);
    if (j.opts) setOpts(j.opts);
  };
  const load = useCallback(() => {
    Promise.all([
      fetch(api, { cache: "no-store" }).then((r) => r.json()).catch(() => null),
      fetch("/api/admin/items", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
      fetch("/api/discord-roles", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
    ]).then(([c, reg, rl]) => {
      if (c?.ok) apply(c);
      else setFailed(true);
      setItems(reg?.success === true && Array.isArray(reg?.data) ? reg.data : []);
      setRoles(rl?.success === true && Array.isArray(rl?.data) ? rl.data.filter((r: Role) => !r.managed) : []);
    });
  }, [api]);
  useEffect(() => {
    load();
  }, [load]);

  // 저장 — 보낸 칸만 덮어쓴다. 성공하면 서버 값으로 바꾼다
  const save = async (body: Partial<Cfg>, ok = "저장했습니다.") => {
    setSaving(true);
    try {
      const r = await fetch(api, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => null);
      if (!j?.ok) {
        toast(j?.error || "저장하지 못했습니다.", true);
        return false;
      }
      apply(j);
      toast(ok);
      return true;
    } finally {
      setSaving(false);
    }
  };

  const itemOf = useCallback((id: string) => items.find((x) => x._id === id) || null, [items]);
  const roleName = useCallback((id: string) => roles.find((r) => r.id === id)?.name || "", [roles]);
  const goodsLabel = useCallback(
    (g: Goods & { name?: string }) => {
      if (g.kind === "item") return `${itemOf(g.itemId)?.name || g.itemName || "아이템 없음"}${g.days > 0 ? ` ${fmt(g.days)}일` : ""}`;
      if (g.kind === "bundle") return g.name || (g.parts || []).map((x) => itemOf(x.itemId)?.name || x.itemName).filter(Boolean).join(" + ") || "묶음";
      if (g.kind === "role") return roleName(g.roleId) || g.roleName || "역할 없음";
      if (g.kind === "none") return g.name || "꽝";
      return `${KIND_L[g.kind] || ""} ${fmt(g.amount)}`;
    },
    [itemOf, roleName]
  );

  if (gate) return gate;
  const tabs = [
    { id: "set", short: "설정" },
    { id: "quest", short: "퀘스트", n: cfg?.quests.length },
    { id: "shop", short: "상점", n: cfg?.shop.length },
    { id: "pouch", short: "산타 주머니", n: cfg?.pouch.prizes.length },
    { id: "grant", short: "지급" },
  ];
  return (
    <AdminPage
      section="SYSTEM : LEVEL"
      title="코인"
      actions={cfg ? <StatusChip tone={cfg.enabled ? "ok" : "neutral"}>{cfg.enabled ? "공개 중" : "공개 전"}</StatusChip> : null}
      tabs={<AdminTabs tabs={tabs} current={tab} hrefOf={(id) => `/admin/event-coin?tab=${id}`} />}
    >
      {toastEl}
      {failed ? (
        <p className="py-20 text-center text-[13px] text-[#d01634]">설정을 불러오지 못했습니다.</p>
      ) : !cfg || !opts ? (
        <p className="py-20 text-center text-[13px] text-[#8a8a8a]">불러오는 중…</p>
      ) : tab === "set" ? (
        <SettingsTab cfg={cfg} stats={stats} saving={saving} onSave={save} />
      ) : tab === "quest" ? (
        <QuestTab cfg={cfg} opts={opts} saving={saving} onSave={save} />
      ) : tab === "shop" ? (
        <ShopTab cfg={cfg} stats={stats} items={items} roles={roles} itemStates={itemStates} goodsLabel={goodsLabel} saving={saving} onSave={save} />
      ) : tab === "pouch" ? (
        <PouchTab cfg={cfg} stats={stats} items={items} roles={roles} itemStates={itemStates} goodsLabel={goodsLabel} saving={saving} onSave={save} />
      ) : (
        <GrantTab api={api} cfg={cfg} onStats={setStats} toast={toast} />
      )}
    </AdminPage>
  );
}

type SaveFn = (body: Partial<Cfg>, ok?: string) => Promise<boolean>;

// ── 설정 ─────────────────────────────────────────
function SettingsTab({ cfg, stats, saving, onSave }: { cfg: Cfg; stats: Stats | null; saving: boolean; onSave: SaveFn }) {
  const init = useMemo(
    () => ({ arcticOn: cfg.arctic?.enabled !== false, arcticPrice: String(cfg.arctic?.price ?? 1000), arcticMax: String(cfg.arctic?.maxPerOrder ?? 99), arcticPacks: [0, 1, 2, 3].map((i) => String(cfg.arctic?.packs?.[i] ?? "")), arcticBonus: [0, 1, 2, 3].map((i) => { const p = cfg.arctic?.packs?.[i]; const b = p ? cfg.arctic?.bonus?.[String(p)] : 0; return b ? String(b) : ""; }), coinName: cfg.coinName, startsAt: toLocal(cfg.startsAt), endsAt: toLocal(cfg.endsAt), spendUntil: toLocal(cfg.spendUntil), rates: Object.fromEntries(Object.entries(cfg.rates).map(([k, v]) => [k, String(v)])) }),
    [cfg]
  );
  const [d, setD] = useState(init);
  // 저장으로 서버 값이 바뀌면 고치던 칸도 그 값으로(렌더 중 맞추기 — effect 로 하면 한 번 더 그린다)
  const [base, setBase] = useState(init);
  if (base !== init) {
    setBase(init);
    setD(init);
  }
  const changes: string[] = [];
  if (d.coinName !== init.coinName) changes.push("코인 이름");
  if (d.startsAt !== init.startsAt || d.endsAt !== init.endsAt || d.spendUntil !== init.spendUntil) changes.push("기간");
  if (Object.keys(d.rates).some((k) => d.rates[k] !== init.rates[k])) changes.push("적립 규칙");
  if (d.arcticOn !== init.arcticOn || d.arcticPrice !== init.arcticPrice || d.arcticMax !== init.arcticMax || d.arcticPacks.join() !== init.arcticPacks.join() || d.arcticBonus.join() !== init.arcticBonus.join()) changes.push("ARCTIC 판매");
  const unit = cfg.arctic?.unit ?? 100;
  const perCoin = Math.max(0, Math.floor(Number(d.arcticPrice) || 0));
  const rate = (k: string) => (
    <input
      inputMode="numeric"
      aria-label={k}
      value={d.rates[k] ?? ""}
      onChange={(e) => setD({ ...d, rates: { ...d.rates, [k]: e.target.value.replace(/[^\d]/g, "") } })}
      className={`${numClass} !w-20`}
    />
  );
  const submit = () =>
    onSave({
      coinName: d.coinName.trim(),
      startsAt: fromLocal(d.startsAt),
      endsAt: fromLocal(d.endsAt),
      spendUntil: fromLocal(d.spendUntil),
      rates: Object.fromEntries(Object.entries(d.rates).map(([k, v]) => [k, Math.max(0, Math.floor(Number(v) || 0))])),
      arctic: { enabled: d.arcticOn, price: Math.max(1, perCoin), unit, maxPerOrder: Math.min(99, Math.max(1, Math.floor(Number(d.arcticMax) || 0))), packs: d.arcticPacks.map((v) => Math.floor(Number(v) || 0)).filter((v) => v > 0), bonus: Object.fromEntries(d.arcticPacks.map((v, i) => [String(Math.floor(Number(v) || 0)), Math.floor(Number(d.arcticBonus[i]) || 0)]).filter(([p, b]) => Number(p) > 0 && Number(b) > 0)) },
    });
  return (
    <>
      {stats && (
        <StatRow
          className="mb-6"
          items={[
            { label: "참여", value: `${fmt(stats.wallets)}명` },
            { label: "받은 코인", value: fmt(stats.earned) },
            { label: "쓴 코인", value: fmt(stats.spent) },
            { label: "남은 코인", value: fmt(stats.balance) },
          ]}
        />
      )}
      <Panel title="기본" flush>
        <FieldRow label="코인 이름">
          <input value={d.coinName} onChange={(e) => setD({ ...d, coinName: e.target.value })} maxLength={20} className={`${inputClass} md:!w-72`} />
        </FieldRow>
        <FieldRow label="적립 시작">
          <DateTimeInput value={d.startsAt} onChange={(e) => setD({ ...d, startsAt: e.target.value })} />
        </FieldRow>
        <FieldRow label="적립 끝" hint="이 시각부터 코인이 쌓이지 않고 퀘스트도 닫힙니다.">
          <DateTimeInput value={d.endsAt} onChange={(e) => setD({ ...d, endsAt: e.target.value })} />
        </FieldRow>
        <FieldRow label="사용 끝" hint="이 시각부터 상점과 산타 주머니가 닫히고 남은 코인은 쓸 수 없습니다.">
          <DateTimeInput value={d.spendUntil} onChange={(e) => setD({ ...d, spendUntil: e.target.value })} />
        </FieldRow>
      </Panel>
      <Panel title="적립 규칙" flush className="mt-8">
        {RATE_ROWS.map((row) => (
          <FieldRow key={row.label} label={row.label} hint={row.hint}>
            <Inline>
              {row.fields.map((f, i) => (
                <span key={f.k} className="inline-flex items-center gap-2">
                  {i > 0 && <span aria-hidden className="text-[#c4c4c4]">/</span>}
                  {f.pre && <span>{f.pre}</span>}
                  {rate(f.k)}
                  <span>{f.unit}</span>
                </span>
              ))}
            </Inline>
          </FieldRow>
        ))}
      </Panel>
      {/* 📌 12/20 ARCTIC 에서 코인 사기(lib/eventCoin coinProductFor) — 상품 문서 없이 이 값으로 ARCTIC 목록 맨 앞에 뜬다(사용 끝까지) */}
      <Panel title="ARCTIC 판매" flush className="mt-8">
        <FieldRow label="판매"><Switch on={d.arcticOn} onChange={(v) => setD({ ...d, arcticOn: v })} label="ARCTIC 판매" /></FieldRow>
        {/* 📌 12/20 "XP와 빙옥 물가를 반영" — 코인 1개 값이 상점 · 주머니 가격 옆 「≈ XP」의 기준. 빙옥은 10,000 XP = 1개 */}
        <FieldRow label="코인 1개" hint={perCoin > 0 ? `${fmt(unit)}개 = ${fmt(perCoin * unit)} XP, 빙옥 ${fmt(Math.ceil((perCoin * unit) / 10000))}개` : undefined}>
          <Inline><input inputMode="numeric" aria-label="코인 1개 값" value={d.arcticPrice} onChange={(e) => setD({ ...d, arcticPrice: e.target.value.replace(/[^\d]/g, "") })} className={`${numClass} !w-28`} /><span>XP</span></Inline>
        </FieldRow>
        <FieldRow label="구매 창 묶음" hint={`이벤트 창 「+」 구매 창의 칸, ${fmt(unit)}개 단위`}>
          <Inline>
            {d.arcticPacks.map((v, i) => (
              <input key={i} inputMode="numeric" aria-label={`묶음 ${i + 1}`} value={v} onChange={(e) => setD({ ...d, arcticPacks: d.arcticPacks.map((x, j) => (j === i ? e.target.value.replace(/[^\d]/g, "") : x)) })} className={`${numClass} !w-20`} placeholder="-" />
            ))}
            <span>개</span>
          </Inline>
        </FieldRow>
        {/* 📌 12/20 운영자 "비싼 걸 살수록 손해 보지 않게" — 묶음마다 덤. 비율(덤 ÷ 묶음)이 앞 묶음보다 낮으면 서버가 끌어올린다 */}
        <FieldRow label="묶음 덤" hint="큰 묶음일수록 덤 비율이 같거나 커야 합니다. 낮게 적으면 앞 묶음 비율로 올려 저장됩니다.">
          <Inline>
            {d.arcticBonus.map((v, i) => (
              <input key={i} inputMode="numeric" aria-label={`묶음 ${i + 1} 덤`} value={v} onChange={(e) => setD({ ...d, arcticBonus: d.arcticBonus.map((x, j) => (j === i ? e.target.value.replace(/[^\d]/g, "") : x)) })} className={`${numClass} !w-20`} placeholder={d.arcticPacks[i] ? "0" : "-"} disabled={!d.arcticPacks[i]} />
            ))}
            <span>개</span>
          </Inline>
        </FieldRow>
        <FieldRow label="한 번에" hint={`ARCTIC 「${cfg.coinName} ${fmt(unit)}개」 상품 수`}>
          <Inline><span>최대</span><input inputMode="numeric" aria-label="한 번에 최대" value={d.arcticMax} onChange={(e) => setD({ ...d, arcticMax: e.target.value.replace(/[^\d]/g, "") })} className={`${numClass} !w-20`} /><span>개</span></Inline>
        </FieldRow>
      </Panel>
      <SaveBar dirty={changes.length > 0} changes={changes} saving={saving} onSave={submit} onReset={() => setD(init)} float />
    </>
  );
}

// ── 퀘스트 ─────────────────────────────────────────
const blankQuest = (order: number): Quest => ({
  qid: "", scope: "daily", name: "", desc: "", reason: "chat", metric: "count", target: 10, hourFrom: null, hourTo: null, days: [], channelIds: [],
  minPeople: 0, live: false, micOn: false, dayMin: 0, rewardCoin: 1, rewardXp: 0, enabled: true, order,
});
function QuestTab({ cfg, opts, saving, onSave }: { cfg: Cfg; opts: Opts; saving: boolean; onSave: SaveFn }) {
  const [edit, setEdit] = useState<{ idx: number; q: Quest } | null>(null);
  const [del, setDel] = useState<number | null>(null);
  const list = cfg.quests;
  const reasonL = (v: string) => opts.reasons.find((r) => r.v === v)?.l || v;
  const metricL = (v: string) => opts.metrics.find((m) => m.v === v)?.l || v;
  const scopeL = (v: string) => opts.scopes.find((s) => s.v === v)?.l || v;
  const cols: Column<Quest>[] = [
    { key: "name", label: "이름", mobile: "title", render: (q) => <b className="font-bold">{q.name || "이름 없음"}</b> },
    { key: "scope", label: "주기", render: (q) => scopeL(q.scope) },
    { key: "cond", label: "조건", wrap: true, render: (q) => `${reasonL(q.reason)} ${metricL(q.metric)} ${fmt(q.target)}` },
    { key: "coin", label: "코인", align: "right", render: (q) => fmt(q.rewardCoin) },
    { key: "xp", label: "XP", align: "right", render: (q) => (q.rewardXp ? fmt(q.rewardXp) : "-") },
    { key: "on", label: "사용", render: (q) => <StatusChip tone={q.enabled ? "ok" : "neutral"}>{q.enabled ? "사용" : "끔"}</StatusChip> },
  ];
  const put = async (next: Quest[]) => onSave({ quests: next.map((q, i) => ({ ...q, order: i })) });
  const submit = async () => {
    if (!edit) return;
    if (!edit.q.name.trim()) return;
    const next = [...list];
    if (edit.idx < 0) next.push(edit.q);
    else next[edit.idx] = edit.q;
    if (await put(next)) setEdit(null);
  };
  const q = edit?.q;
  const reason = q ? opts.reasons.find((r) => r.v === q.reason) : null;
  const set = (p: Partial<Quest>) => edit && setEdit({ ...edit, q: { ...edit.q, ...p } });
  return (
    <>
      <div className="flex items-center mb-3">
        <Btn className="ml-auto" onClick={() => setEdit({ idx: -1, q: blankQuest(list.length) })}>퀘스트 추가</Btn>
      </div>
      <DataTable columns={cols} rows={list} rowKey={(x) => x.qid} onRowClick={(x) => setEdit({ idx: list.indexOf(x), q: { ...x } })} selectedKey={edit && edit.idx >= 0 ? list[edit.idx]?.qid : null} empty="등록된 퀘스트가 없습니다." />
      <DetailPane
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit && edit.idx >= 0 ? "퀘스트 수정" : "퀘스트 추가"}
        docked
        dockKey="event-coin-quest"
        onSave={submit}
        footer={
          <div className="flex items-center gap-2">
            {edit && edit.idx >= 0 && <Btn variant="ghost" onClick={() => setDel(edit.idx)}>삭제</Btn>}
            <Btn className="ml-auto" busy={saving} disabled={!q?.name.trim()} onClick={submit}>저장</Btn>
          </div>
        }
      >
        {q && reason && (
          <div className="flex flex-col">
            <FieldRow label="이름"><input value={q.name} onChange={(e) => set({ name: e.target.value })} maxLength={40} className={inputClass} /></FieldRow>
            <FieldRow label="설명"><input value={q.desc} onChange={(e) => set({ desc: e.target.value })} maxLength={120} className={inputClass} /></FieldRow>
            <FieldRow label="주기" hint={q.scope === "daily" ? "매일 0시에 다시 열립니다." : "기간 동안 한 번 받습니다."}>
              <Segmented options={opts.scopes} value={q.scope} onChange={(v) => set({ scope: v, metric: v === "daily" && q.metric === "run" ? reason.metrics[0] : q.metric })} />
            </FieldRow>
            <FieldRow label="대상">
              <Dropdown theme="light" value={q.reason} options={opts.reasons.map((r) => ({ value: r.v, label: r.l }))} onChange={(v) => { const r = opts.reasons.find((x) => x.v === v); set({ reason: v, metric: r?.metrics.includes(q.metric) ? q.metric : r?.metrics[0] || "count" }); }} />
            </FieldRow>
            <FieldRow label="방식">
              <Dropdown theme="light" value={q.metric} options={reason.metrics.filter((m) => !(q.scope === "daily" && m === "run")).map((m) => ({ value: m, label: metricL(m) }))} onChange={(v) => set({ metric: v })} />
            </FieldRow>
            <FieldRow label="목표">
              <input inputMode="numeric" value={q.target || ""} onChange={(e) => set({ target: int(e.target.value) })} className={numClass} />
            </FieldRow>
            {q.metric === "day" && (
              <FieldRow label="하루 기준" hint="이 값 이상인 날만 셉니다. 비우면 한 번이라도 한 날.">
                <input inputMode="numeric" value={q.dayMin || ""} onChange={(e) => set({ dayMin: int(e.target.value) })} className={numClass} />
              </FieldRow>
            )}
            <FieldRow label="보상 코인"><input inputMode="numeric" value={q.rewardCoin || ""} onChange={(e) => set({ rewardCoin: int(e.target.value) })} className={numClass} /></FieldRow>
            <FieldRow label="보상 XP"><input inputMode="numeric" value={q.rewardXp || ""} onChange={(e) => set({ rewardXp: int(e.target.value) })} className={numClass} placeholder="없음" /></FieldRow>
            <FieldRow label="사용"><Switch on={q.enabled} onChange={(v) => set({ enabled: v })} label="사용" /></FieldRow>
          </div>
        )}
      </DetailPane>
      <ConfirmDialog
        open={del !== null}
        danger
        title="퀘스트 삭제"
        body={del !== null ? `「${list[del]?.name}」을 삭제합니다.` : ""}
        confirmLabel="삭제"
        busy={saving}
        onCancel={() => setDel(null)}
        onConfirm={async () => {
          if (del === null) return;
          if (await put(list.filter((_, i) => i !== del))) {
            setDel(null);
            setEdit(null);
          }
        }}
      />
    </>
  );
}

// ── 상품 편집 칸(상점 · 주머니 공용) ─────────────────────────
function GoodsFields({ g, kinds, items, roles, itemStates, onChange }: { g: Goods; kinds: string[]; items: PickItem[]; roles: Role[]; itemStates: Record<string, string>; onChange: (p: Partial<Goods>) => void }) {
  const st = g.itemId ? itemStates[g.itemId] : "";
  return (
    <>
      <FieldRow label="종류">
        <Segmented options={kinds.map((k) => ({ v: k, l: KIND_L[k] }))} value={g.kind} onChange={(v) => onChange({ kind: v })} />
      </FieldRow>
      {g.kind === "item" && (
        <>
          <FieldRow label="아이템" hint={st === "draft" ? "반영 전 아이템입니다. 반영해야 지급됩니다." : undefined}>
            <ItemPicker items={items} value={g.itemId} onChange={(id, it) => onChange({ itemId: id, itemName: it?.name || "" })} />
          </FieldRow>
          <FieldRow label="기간" hint="비우면 무기한">
            <Inline><input inputMode="numeric" value={g.days || ""} onChange={(e) => onChange({ days: int(e.target.value) })} className={numClass} placeholder="무기한" /><span>일</span></Inline>
          </FieldRow>
        </>
      )}
      {g.kind === "bundle" && <BundleFields g={g} items={items} itemStates={itemStates} onChange={onChange} />}
      {(g.kind === "xp" || g.kind === "point" || g.kind === "coin") && (
        <FieldRow label="수량">
          <Inline><input inputMode="numeric" value={g.amount || ""} onChange={(e) => onChange({ amount: int(e.target.value) })} className={numClass} /><span>{KIND_L[g.kind]}</span></Inline>
        </FieldRow>
      )}
      {g.kind === "role" && (
        <FieldRow label="역할">
          <Dropdown theme="light" value={g.roleId} placeholder="역할 고르기" options={roles.map((r) => ({ value: r.id, label: r.name }))} onChange={(v) => onChange({ roleId: v, roleName: roles.find((r) => r.id === v)?.name || "" })} />
        </FieldRow>
      )}
    </>
  );
}
// 📌 12/20 묶음 — 이름 · 구성 2~4개(무기한) · 구성마다 몸값(코인, 가진 구성을 빼고 값을 깎는 비율)
function BundleFields({ g, items, itemStates, onChange }: { g: Goods; items: PickItem[]; itemStates: Record<string, string>; onChange: (p: Partial<Goods>) => void }) {
  const parts = g.parts?.length ? g.parts : [{ itemId: "", itemName: "", value: 0 }, { itemId: "", itemName: "", value: 0 }];
  const setPart = (i: number, p: Partial<Part>) => onChange({ parts: parts.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const sum = parts.reduce((t, x) => t + (x.value || 0), 0);
  return (
    <>
      <FieldRow label="이름" hint="비우면 구성 이름을 잇습니다">
        <input value={g.name || ""} maxLength={40} onChange={(e) => onChange({ name: e.target.value })} className={inputClass} placeholder={parts.map((x) => x.itemName).filter(Boolean).join(" + ")} />
      </FieldRow>
      {parts.map((x, i) => (
        <FieldRow key={i} label={`구성 ${i + 1}`} hint={x.itemId && itemStates[x.itemId] === "draft" ? "반영 전 아이템입니다. 반영해야 지급됩니다." : undefined}>
          <div className="flex flex-col gap-2">
            <ItemPicker items={items} value={x.itemId} onChange={(id, it) => setPart(i, { itemId: id, itemName: it?.name || "" })} />
            <Inline>
              <span>몸값</span>
              <input inputMode="numeric" value={x.value || ""} onChange={(e) => setPart(i, { value: int(e.target.value) })} className={numClass} placeholder="0" />
              <span>코인</span>
              {parts.length > 2 && <Btn variant="ghost" onClick={() => onChange({ parts: parts.filter((_, j) => j !== i) })}>빼기</Btn>}
            </Inline>
          </div>
        </FieldRow>
      ))}
      <FieldRow label="" hint={sum > 0 ? `가진 구성은 몸값 비율만큼 값에서 뺍니다 (합 ${fmt(sum)})` : "가진 구성은 같은 몫씩 값에서 뺍니다"}>
        {parts.length < 4 && <Btn variant="ghost" onClick={() => onChange({ parts: [...parts, { itemId: "", itemName: "", value: 0 }] })}>구성 추가</Btn>}
      </FieldRow>
    </>
  );
}
const goodsOk = (g: Goods) => (g.kind === "bundle" ? (g.parts || []).length >= 2 && (g.parts || []).every((x) => !!x.itemId) && new Set((g.parts || []).map((x) => x.itemId)).size === (g.parts || []).length : g.kind === "item" ? !!g.itemId : g.kind === "role" ? !!g.roleId : g.kind === "none" ? true : g.amount > 0);
function GoodsCell({ g, label, items }: { g: Goods; label: string; items: PickItem[] }) {
  const its = (g.kind === "item" ? [g.itemId] : g.kind === "bundle" ? (g.parts || []).map((x) => x.itemId) : []).map((id) => items.find((x) => x._id === id)).filter(Boolean) as PickItem[];
  return (
    <span className="inline-flex items-center gap-2 min-w-0">
      {its.map((it) => <span key={it._id} className="shrink-0">{itemIconOf(it, 24)}</span>)}
      <b className="font-bold break-keep">{label}</b>
    </span>
  );
}

// ── 상점 ─────────────────────────────────────────
// 코인 값 → 「≈ N XP」(ARCTIC 코인 1개 값 기준) — 상점 · 주머니 가격을 XP 물가와 견주게
const xpHint = (cfg: Cfg, n: number) => (cfg.arctic?.price && n > 0 ? `≈ ${fmt(n * cfg.arctic.price)} XP` : undefined);
const blankShop = (order: number): ShopRow => ({ sid: "", kind: "item", amount: 0, itemId: "", itemName: "", days: 0, roleId: "", roleName: "", price: 10, perUser: 1, stock: null, enabled: true, order });
function ShopTab({ cfg, stats, items, roles, itemStates, goodsLabel, saving, onSave }: { cfg: Cfg; stats: Stats | null; items: PickItem[]; roles: Role[]; itemStates: Record<string, string>; goodsLabel: (g: Goods) => string; saving: boolean; onSave: SaveFn }) {
  const [edit, setEdit] = useState<{ idx: number; s: ShopRow } | null>(null);
  const [del, setDel] = useState<number | null>(null);
  const list = cfg.shop;
  const given = (sid: string) => stats?.given?.[`shop:${sid}`] || 0;
  const xpOf = (n: number) => xpHint(cfg, n);
  const cols: Column<ShopRow>[] = [
    { key: "g", label: "상품", mobile: "title", render: (s) => <GoodsCell g={s} label={goodsLabel(s)} items={items} /> },
    { key: "price", label: "가격", align: "right", render: (s) => <span className="whitespace-nowrap">{fmt(s.price)} 코인{xpOf(s.price) && <span className="block text-[12px] font-bold text-[#8a8a8a]">{xpOf(s.price)}</span>}</span> },
    { key: "per", label: "1인 한도", align: "right", render: (s) => (s.perUser ? `${fmt(s.perUser)}개` : "없음") },
    { key: "stock", label: "재고", align: "right", render: (s) => (s.stock == null ? `무제한 (${fmt(given(s.sid))} 교환)` : `${fmt(Math.max(0, s.stock - given(s.sid)))} / ${fmt(s.stock)}`) },
    { key: "on", label: "사용", render: (s) => <StatusChip tone={s.enabled ? "ok" : "neutral"}>{s.enabled ? "사용" : "끔"}</StatusChip> },
  ];
  const put = (next: ShopRow[]) => onSave({ shop: next.map((s, i) => ({ ...s, order: i })) });
  const s = edit?.s;
  const set = (p: Partial<ShopRow>) => edit && setEdit({ ...edit, s: { ...edit.s, ...p } });
  const ok = !!s && goodsOk(s) && s.price > 0;
  const submit = async () => {
    if (!edit || !ok) return;
    const next = [...list];
    if (edit.idx < 0) next.push(edit.s);
    else next[edit.idx] = edit.s;
    if (await put(next)) setEdit(null);
  };
  return (
    <>
      <div className="flex items-center mb-3">
        <Btn className="ml-auto" onClick={() => setEdit({ idx: -1, s: blankShop(list.length) })}>상품 추가</Btn>
      </div>
      <DataTable columns={cols} rows={list} rowKey={(x) => x.sid} onRowClick={(x) => setEdit({ idx: list.indexOf(x), s: { ...x } })} selectedKey={edit && edit.idx >= 0 ? list[edit.idx]?.sid : null} empty="등록된 상품이 없습니다." />
      <DetailPane
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit && edit.idx >= 0 ? "상품 수정" : "상품 추가"}
        docked
        dockKey="event-coin-shop"
        onSave={submit}
        footer={
          <div className="flex items-center gap-2">
            {edit && edit.idx >= 0 && <Btn variant="ghost" onClick={() => setDel(edit.idx)}>삭제</Btn>}
            <Btn className="ml-auto" busy={saving} disabled={!ok} onClick={submit}>저장</Btn>
          </div>
        }
      >
        {s && (
          <div className="flex flex-col">
            <GoodsFields g={s} kinds={["item", "bundle", "xp", "point", "role"]} items={items} roles={roles} itemStates={itemStates} onChange={set} />
            <FieldRow label="가격" hint={xpOf(s.price)}><Inline><input inputMode="numeric" value={s.price || ""} onChange={(e) => set({ price: int(e.target.value) })} className={numClass} /><span>코인</span></Inline></FieldRow>
            <FieldRow label="1인 한도" hint="비우면 제한 없음"><Inline><input inputMode="numeric" value={s.perUser || ""} onChange={(e) => set({ perUser: int(e.target.value) })} className={numClass} placeholder="없음" /><span>개</span></Inline></FieldRow>
            <FieldRow label="재고" hint="비우면 무제한"><Inline><input inputMode="numeric" value={s.stock ?? ""} onChange={(e) => set({ stock: e.target.value.trim() === "" ? null : int(e.target.value) })} className={numClass} placeholder="무제한" /><span>개</span></Inline></FieldRow>
            <FieldRow label="사용"><Switch on={s.enabled} onChange={(v) => set({ enabled: v })} label="사용" /></FieldRow>
          </div>
        )}
      </DetailPane>
      <ConfirmDialog
        open={del !== null}
        danger
        title="상품 삭제"
        body={del !== null && list[del] ? `「${goodsLabel(list[del])}」을 상점에서 뺍니다.` : ""}
        confirmLabel="삭제"
        busy={saving}
        onCancel={() => setDel(null)}
        onConfirm={async () => {
          if (del === null) return;
          if (await put(list.filter((_, i) => i !== del))) {
            setDel(null);
            setEdit(null);
          }
        }}
      />
    </>
  );
}

// ── 산타 주머니 ───────────────────────────────────────
const blankPrize = (): Prize => ({ pid: "", kind: "item", name: "", amount: 0, itemId: "", itemName: "", days: 0, roleId: "", roleName: "", qty: null, weight: 10, rarity: "", enabled: true });
function PouchTab({ cfg, stats, items, roles, itemStates, goodsLabel, saving, onSave }: { cfg: Cfg; stats: Stats | null; items: PickItem[]; roles: Role[]; itemStates: Record<string, string>; goodsLabel: (g: Goods & { name?: string }) => string; saving: boolean; onSave: SaveFn }) {
  const [edit, setEdit] = useState<{ idx: number; p: Prize } | null>(null);
  const [del, setDel] = useState<number | null>(null);
  const [price, setPrice] = useState(String(cfg.pouch.price));
  const [basePrice, setBasePrice] = useState(cfg.pouch.price);
  if (basePrice !== cfg.pouch.price) {
    setBasePrice(cfg.pouch.price);
    setPrice(String(cfg.pouch.price));
  }
  const list = cfg.pouch.prizes;
  const sum = list.filter((p) => p.enabled).reduce((a, p) => a + (p.weight || 0), 0);
  const given = (pid: string) => stats?.given?.[`pouch:${pid}`] || 0;
  const rarL = (v: string) => RARITIES.find((r) => r.v === v)?.l || "일반";
  const cols: Column<Prize>[] = [
    { key: "g", label: "상품", mobile: "title", render: (p) => <GoodsCell g={p} label={p.name || goodsLabel(p)} items={items} /> },
    { key: "r", label: "등급", render: (p) => <span style={{ color: RARITIES.find((r) => r.v === (p.rarity || "common"))?.c }} className="font-extrabold">{rarL(p.rarity)}</span> },
    { key: "w", label: "비중", align: "right", render: (p) => fmt(p.weight) },
    { key: "c", label: "확률", align: "right", render: (p) => (p.enabled && sum > 0 ? `${(Math.round((p.weight / sum) * 10000) / 100).toFixed(2)}%` : "-") },
    { key: "q", label: "수량", align: "right", render: (p) => (p.qty == null ? `무제한 (${fmt(given(p.pid))} 당첨)` : `${fmt(Math.max(0, p.qty - given(p.pid)))} / ${fmt(p.qty)}`) },
    { key: "on", label: "사용", render: (p) => <StatusChip tone={p.enabled ? "ok" : "neutral"}>{p.enabled ? "사용" : "끔"}</StatusChip> },
  ];
  const put = (prizes: Prize[], extra: Partial<Cfg["pouch"]> = {}) => onSave({ pouch: { ...cfg.pouch, ...extra, prizes } });
  const p = edit?.p;
  const set = (x: Partial<Prize>) => edit && setEdit({ ...edit, p: { ...edit.p, ...x } });
  const ok = !!p && goodsOk(p) && p.weight > 0;
  const submit = async () => {
    if (!edit || !ok) return;
    const next = [...list];
    if (edit.idx < 0) next.push(edit.p);
    else next[edit.idx] = edit.p;
    if (await put(next)) setEdit(null);
  };
  return (
    <>
      <Panel flush>
        <FieldRow label="뽑기 한 번" hint={xpHint(cfg, int(price))}>
          <Inline>
            <input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))} className={numClass} />
            <span>코인</span>
            {int(price) !== cfg.pouch.price && int(price) > 0 && <Btn size="sm" busy={saving} onClick={() => put(list, { price: int(price) })}>저장</Btn>}
          </Inline>
        </FieldRow>
        <FieldRow label="사용"><Switch on={cfg.pouch.enabled} onChange={(v) => put(list, { enabled: v })} label="산타 주머니 사용" /></FieldRow>
      </Panel>
      <div className="flex items-center mt-6 mb-3">
        <Btn className="ml-auto" onClick={() => setEdit({ idx: -1, p: blankPrize() })}>상품 추가</Btn>
      </div>
      <DataTable columns={cols} rows={list} rowKey={(x) => x.pid} onRowClick={(x) => setEdit({ idx: list.indexOf(x), p: { ...x } })} selectedKey={edit && edit.idx >= 0 ? list[edit.idx]?.pid : null} empty="등록된 상품이 없습니다." />
      <DetailPane
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit && edit.idx >= 0 ? "상품 수정" : "상품 추가"}
        docked
        dockKey="event-coin-pouch"
        onSave={submit}
        footer={
          <div className="flex items-center gap-2">
            {edit && edit.idx >= 0 && <Btn variant="ghost" onClick={() => setDel(edit.idx)}>삭제</Btn>}
            <Btn className="ml-auto" busy={saving} disabled={!ok} onClick={submit}>저장</Btn>
          </div>
        }
      >
        {p && (
          <div className="flex flex-col">
            <GoodsFields g={p} kinds={["item", "xp", "point", "coin", "role", "none"]} items={items} roles={roles} itemStates={itemStates} onChange={set} />
            <FieldRow label="보이는 이름" hint="비우면 상품 이름 그대로"><input value={p.name} onChange={(e) => set({ name: e.target.value })} maxLength={40} className={inputClass} /></FieldRow>
            <FieldRow label="등급">
              <Dropdown theme="light" value={p.rarity || "common"} options={RARITIES.map((r) => ({ value: r.v, label: r.l }))} onChange={(v) => set({ rarity: v === "common" ? "" : v })} />
            </FieldRow>
            <FieldRow label="비중" hint={sum > 0 && p.enabled ? `지금 확률 ${(Math.round(((p.weight || 0) / (sum - (edit && edit.idx >= 0 ? list[edit.idx].weight : 0) + (p.weight || 0))) * 10000) / 100).toFixed(2)}%` : undefined}>
              <input inputMode="numeric" value={p.weight || ""} onChange={(e) => set({ weight: int(e.target.value) })} className={numClass} />
            </FieldRow>
            <FieldRow label="수량" hint="비우면 무제한"><Inline><input inputMode="numeric" value={p.qty ?? ""} onChange={(e) => set({ qty: e.target.value.trim() === "" ? null : int(e.target.value) })} className={numClass} placeholder="무제한" /><span>개</span></Inline></FieldRow>
            <FieldRow label="사용"><Switch on={p.enabled} onChange={(v) => set({ enabled: v })} label="사용" /></FieldRow>
          </div>
        )}
      </DetailPane>
      <ConfirmDialog
        open={del !== null}
        danger
        title="상품 삭제"
        body={del !== null && list[del] ? `「${list[del].name || goodsLabel(list[del])}」을 산타 주머니에서 뺍니다.` : ""}
        confirmLabel="삭제"
        busy={saving}
        onCancel={() => setDel(null)}
        onConfirm={async () => {
          if (del === null) return;
          if (await put(list.filter((_, i) => i !== del))) {
            setDel(null);
            setEdit(null);
          }
        }}
      />
    </>
  );
}

// ── 지급 ─────────────────────────────────────────
function GrantTab({ api, cfg, onStats, toast }: { api: string; cfg: Cfg; onStats: (s: Stats) => void; toast: (m: string, err?: boolean) => void }) {
  const [user, setUser] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const r = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "grant", user: user.trim(), amount: int(amount), note: note.trim() }) });
      const j = await r.json().catch(() => null);
      if (!j?.ok) return toast(j?.error || "지급하지 못했습니다.", true);
      if (j.stats) onStats(j.stats);
      toast(`${j.user}님에게 ${fmt(int(amount))} 코인을 지급했습니다.`);
      setAmount("");
      setNote("");
      setAsk(false);
    } finally {
      setBusy(false);
    }
  };
  const ok = !!user.trim() && int(amount) > 0;
  return (
    <>
      <Panel flush>
        <FieldRow label="받는 사람" hint="계정 이름, 서버 별명 또는 디스코드 ID">
          <input value={user} onChange={(e) => setUser(e.target.value)} className={`${inputClass} md:!w-72`} />
        </FieldRow>
        <FieldRow label="코인"><Inline><input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))} className={numClass} /><span>{cfg.coinName}</span></Inline></FieldRow>
        <FieldRow label="사유"><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={60} placeholder="운영진 지급" className={`${inputClass} md:!w-72`} /></FieldRow>
      </Panel>
      <div className="mt-4 flex"><Btn className="ml-auto" disabled={!ok} onClick={() => setAsk(true)}>지급</Btn></div>
      <ConfirmDialog
        open={ask}
        title="코인 지급"
        body={`${user.trim()}님에게 ${fmt(int(amount))} 코인을 지급합니다.`}
        confirmLabel="지급"
        busy={busy}
        onCancel={() => setAsk(false)}
        onConfirm={go}
      />
    </>
  );
}
