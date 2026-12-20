"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import IconPicker from "../../components/IconPicker";
import { ArtIcon } from "../../components/ItemIcon";
import {
  useAdminGuard,
  AdminPage,
  Toolbar,
  SearchInput,
  Btn,
  MenuBtn,
  PanelSkeleton,
  DetailPane,
  StatusChip,
  ConfirmDialog,
  Switch,
  useToast,
  inputClass,
  numClass,
  labelClass,
  type MenuItem,
} from "../ui";

/* 📌 업적 관리(2026-11-07 운영자 "업적 관련해서 내가 추가할 수 있게 페이지 만들어") — 목록 틀: 머리 → 한 줄 도구 → 표 → 줄을 누르면 상세 칸.
      코드 표 업적도 고칠 수 있고(고친 값만 저장 — 「기본값으로」로 되돌린다), 새 업적은 추가 · 삭제한다.
      테스트 사이트의 저장은 초안 — 머리의 「실사이트 반영」을 눌러야 본 사이트에 뜬다. 규칙은 lib/achievements.js 「관리 화면」
   📌 2026-11-14 개편 6단계 — 45줄 표(모두 「0명 · 기본」)를 분류별 카드 묶음으로. 「기본」 칩은 빼고 고친 업적에만 「수정됨」, 달성 수는 있을 때만.
      분류 거르기 칩 열 개 줄 → 도구 줄의 「분류」 · 「정렬」 작은 메뉴(도너 · 계단). 카드를 누르면 오른쪽 시트(그대로) */

type Row = {
  key: string;
  group: string;
  title: string;
  tpl: string;
  desc: string;
  icon: string;
  stat: string;
  goal: number;
  unit: string;
  xp: number;
  point: number;
  hidden: boolean;
  off: boolean;
  edited: boolean;
  builtin: boolean;
  unlocked: number;
  claimed: number;
};
type StatDef = { stat: string; label: string; unit: string; tpl: string; once?: boolean; cmp?: string; max?: number };
type GroupDef = { g: string; label: string };
type View = { rows: Row[]; groups: GroupDef[]; stats: StatDef[]; draftMode: boolean; draft: boolean };
type Form = {
  key: string; // "" = 새 업적
  builtin: boolean;
  edited: boolean;
  group: string;
  title: string;
  desc: string;
  descTouched: boolean; // 설명을 직접 고쳤으면 조건을 바꿔도 덮어쓰지 않는다
  icon: string;
  stat: string;
  goal: string;
  xp: string;
  point: string;
  off: boolean;
};

const API = "/api/admin/achievements";
const ALL = "all";
const n = (v: number) => (Number(v) || 0).toLocaleString();

const Req = () => <span className="text-[#e91e3f]"> *</span>;

export default function AdminAchievementsPage() {
  const { gate } = useAdminGuard();
  const [view, setView] = useState<View | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState(ALL);
  const [sort, setSort] = useState<"order" | "xp" | "unlocked">("order");
  // 📌 2026-11-14 끌어서 순서(PC) — 같은 분류 안에서만. 「기본 순서」이고 검색이 비었을 때만 끈다(보이는 차례 = 저장 차례)
  const [dragA, setDragA] = useState<string | null>(null);
  const [overA, setOverA] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  // 📌 2026-12-20 운영자 "삭제버튼도 좀 만들어주고" — 「삭제」(코드 표 업적도) · 「기본값으로」(고친 코드 표 업적) 두 가지
  const [confirmDel, setConfirmDel] = useState<"" | "reset" | "remove">("");
  const [confirmPublish, setConfirmPublish] = useState(false);
  // 저장 안 한 입력 보호 — 연 순간의 값과 비교해, 다른 줄 · 업적 추가 · 닫기를 누르면 한 번 묻는다(상점 관리 leaveAsk 와 같다)
  const [formBase, setFormBase] = useState("");
  const [leaveAsk, setLeaveAsk] = useState<{ go: () => void } | null>(null);
  const { toast: notify, toastEl } = useToast();

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const r = await fetch(API, { cache: "no-store" });
      const j = await r.json().catch(() => null);
      if (j?.ok) setView(j);
      else setFailed(true);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const stats = view?.stats || [];
  const statOf = useCallback((k: string) => stats.find((s) => s.stat === k), [stats]);
  const groupLabel = useCallback((g: string) => view?.groups.find((x) => x.g === g)?.label || g, [view]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (view?.rows || []).filter((r) => {
      if (group !== ALL && r.group !== group) return false;
      if (!q) return true;
      return r.title.toLowerCase().includes(q) || r.desc.toLowerCase().includes(q) || groupLabel(r.group).toLowerCase().includes(q);
    });
  }, [view, query, group, groupLabel]);

  const groupItems: MenuItem[] = useMemo(() => {
    const all = view?.rows || [];
    return [
      { key: ALL, label: "전체", hint: String(all.length), on: group === ALL, onSelect: () => setGroup(ALL) },
      ...(view?.groups || []).map((g) => ({ key: g.g, label: g.label, hint: String(all.filter((r) => r.group === g.g).length), on: group === g.g, onSelect: () => setGroup(g.g) })),
    ];
  }, [view, group]);
  const SORTS = { order: "기본 순서", xp: "보상 큰 순", unlocked: "달성 많은 순" } as const;
  const sortItems: MenuItem[] = (Object.keys(SORTS) as (keyof typeof SORTS)[]).map((k) => ({ key: k, label: SORTS[k], on: sort === k, onSelect: () => setSort(k) }));
  // 분류마다 묶는다(분류 차례는 코드 표 그대로) — 정렬은 묶음 안에서
  const sections = useMemo(() => {
    const order = (view?.groups || []).map((g) => g.g);
    const by = new Map<string, Row[]>();
    for (const r of rows) {
      if (!by.has(r.group)) by.set(r.group, []);
      by.get(r.group)!.push(r);
    }
    const keys = [...by.keys()].sort((a, b) => (order.indexOf(a) + 1 || 999) - (order.indexOf(b) + 1 || 999));
    return keys.map((g) => {
      const list = [...(by.get(g) || [])];
      if (sort === "xp") list.sort((a, b) => b.xp - a.xp || b.point - a.point);
      else if (sort === "unlocked") list.sort((a, b) => b.unlocked - a.unlocked);
      return { g, list };
    });
  }, [rows, view, sort]);

  const canDrag = sort === "order" && !query.trim() && !saving;
  const dragGroup = dragA ? view?.rows.find((r) => r.key === dragA)?.group || "" : "";
  const dropAch = async (from: string, to: string) => {
    if (!view || from === to) return;
    const all = view.rows;
    const a = all.find((r) => r.key === from);
    const b = all.find((r) => r.key === to);
    if (!a || !b || a.group !== b.group) return;
    const down = all.indexOf(a) < all.indexOf(b);
    const next = all.filter((r) => r.key !== from);
    next.splice(next.indexOf(b) + (down ? 1 : 0), 0, a);
    const prev = view;
    setView({ ...view, rows: next });
    try {
      const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "order", keys: next.map((x) => x.key) }) });
      const j = await r.json().catch(() => null);
      if (j?.ok) {
        setView(j);
        notify("순서를 바꿨습니다.");
      } else {
        setView(prev);
        notify(j?.error || "순서를 바꾸지 못했습니다.", true);
      }
    } catch {
      setView(prev);
      notify("서버 통신 오류가 발생했습니다.", true);
    }
  };
  const endDrag = () => {
    setDragA(null);
    setOverA(null);
  };

  const showForm = (next: Form) => {
    setForm(next);
    setFormBase(JSON.stringify(next));
  };
  const dirty = !!form && JSON.stringify(form) !== formBase;
  const guard = (go: () => void) => {
    if (dirty) setLeaveAsk({ go });
    else go();
  };
  const openNew = () => {
    const first = stats[0];
    showForm({
      key: "",
      builtin: false,
      edited: false,
      group: group !== ALL ? group : view?.groups[0]?.g || "",
      title: "",
      desc: first?.tpl || "",
      descTouched: false,
      icon: "",
      stat: first?.stat || "",
      goal: "",
      xp: "",
      point: "",
      off: false,
    });
  };
  const openRow = (r: Row) => {
    showForm({
      key: r.key,
      builtin: r.builtin,
      edited: r.edited,
      group: r.group,
      title: r.title,
      desc: r.tpl,
      // 조건의 기본 글 그대로인 설명만 조건을 따라 바뀐다 — 직접 쓴 설명(「골드 등급 도달」 등)은 그대로
      descTouched: r.tpl !== statOf(r.stat)?.tpl,
      icon: r.icon ? `art:${r.icon}` : "",
      stat: r.stat,
      // 한 번이면 되는 조건의 목표 1 이 다른 조건으로 넘어가지 않게 — 비워 두면 다시 입력하게 된다
      goal: statOf(r.stat)?.once ? "" : String(r.goal),
      xp: String(r.xp),
      point: String(r.point),
      off: r.off,
    });
  };
  const patch = (p: Partial<Form>) => setForm((f) => (f ? { ...f, ...p } : f));
  const pickStat = (k: string) =>
    setForm((f) => {
      if (!f) return f;
      const s = statOf(k);
      // 목표는 덮어쓰지 않는다(한 번이면 되는 조건은 서버가 1 로 저장) — 지나가며 1 이 남아 대량 달성이 되지 않게. 이상 ↔ 순위가 바뀌면 뜻이 달라 비운다
      const cmpChanged = (statOf(f.stat)?.cmp === "le") !== (s?.cmp === "le");
      return { ...f, stat: k, desc: f.descTouched ? f.desc : s?.tpl || "", goal: cmpChanged ? "" : f.goal };
    });

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!form || saving) return;
    setSaving(true);
    try {
      const creating = !form.key;
      const r = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          item: {
            ...(creating ? {} : { key: form.key }),
            group: form.group,
            title: form.title,
            desc: form.desc,
            icon: form.icon,
            stat: form.stat,
            goal: form.goal === "" ? null : form.goal,
            xp: form.xp === "" ? 0 : form.xp,
            point: form.point === "" ? 0 : form.point,
            off: form.off,
          },
        }),
      });
      const j = await r.json().catch(() => null);
      if (j?.ok) {
        setView(j);
        setForm(null);
        notify(creating ? "업적을 추가했습니다." : "업적을 수정했습니다.");
      } else {
        notify(j?.error || "저장하지 못했습니다.", true);
      }
    } catch {
      notify("서버 통신 오류가 발생했습니다.", true);
    }
    setSaving(false);
  };

  const removeOrReset = async () => {
    if (!form || saving) return;
    setSaving(true);
    try {
      const remove = confirmDel === "remove";
      const r = await fetch(`${API}?key=${encodeURIComponent(form.key)}${remove && form.builtin ? "&mode=remove" : ""}`, { method: "DELETE" });
      const j = await r.json().catch(() => null);
      if (j?.ok) {
        setView(j);
        const reset = !remove;
        setForm(null);
        notify(reset ? "기본값으로 되돌렸습니다." : "업적을 삭제했습니다.");
      } else {
        notify(j?.error || "처리하지 못했습니다.", true);
      }
    } catch {
      notify("서버 통신 오류가 발생했습니다.", true);
    }
    setConfirmDel("");
    setSaving(false);
  };

  const publish = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "publish" }) });
      const j = await r.json().catch(() => null);
      if (j?.ok) {
        setView(j);
        notify("실사이트에 반영했습니다.");
      } else {
        notify(j?.error || "반영하지 못했습니다.", true);
      }
    } catch {
      notify("서버 통신 오류가 발생했습니다.", true);
    }
    setConfirmPublish(false);
    setSaving(false);
  };

  if (gate) return gate;

  const curStat = form ? statOf(form.stat) : undefined;
  const canRemove = !!form?.key;
  const canReset = !!form?.key && !!form.builtin && !!form.edited;

  return (
    <AdminPage
      section="SYSTEM : LEVEL"
      title="업적"
      actions={
        <>
          {view?.draft && (
            <Btn variant="secondary" onClick={() => setConfirmPublish(true)} disabled={saving}>
              실사이트 반영
            </Btn>
          )}
          <Btn onClick={() => guard(openNew)} disabled={!view}>
            업적 추가
          </Btn>
        </>
      }
    >
      <Toolbar>
        <SearchInput value={query} onChange={setQuery} placeholder="이름, 조건 검색" />
        <MenuBtn label={group === ALL ? "분류" : groupLabel(group)} active={group !== ALL} items={groupItems} width={220} />
        <MenuBtn label={SORTS[sort]} active={sort !== "order"} items={sortItems} width={180} />
      </Toolbar>

      {failed ? (
        <div className="py-16 text-center">
          <p className="text-[13px] font-bold text-[#131313]">불러오지 못했습니다</p>
          <Btn variant="secondary" size="sm" className="mt-4" onClick={load}>
            다시 시도
          </Btn>
        </div>
      ) : !view ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mt-4"><PanelSkeleton /><PanelSkeleton /><PanelSkeleton /></div>
      ) : rows.length === 0 ? (
        <p className="py-16 text-center text-[13px] text-[#8a8a8a]">{query.trim() ? "검색 결과가 없습니다." : "업적이 없습니다."}</p>
      ) : (
        <div className="mt-5 space-y-8">
          {sections.map(({ g, list }) => (
            <section key={g}>
              <h2 className="mb-3 text-[13px] font-black text-[#5a5a5a]">{groupLabel(g)}<span className="ml-1.5 text-[#a3a3a3] tabular-nums">{list.length}</span></h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
                {list.map((r) => {
                  const sel = form?.key === r.key;
                  const over = overA === r.key && !!dragA && dragA !== r.key;
                  return (
                    <button
                      key={r.key}
                      type="button"
                      draggable={canDrag}
                      onDragStart={(e) => { setDragA(r.key); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", r.key); }}
                      onDragOver={(e) => { if (!dragA || dragGroup !== r.group) return; e.preventDefault(); if (overA !== r.key) setOverA(r.key); }}
                      onDrop={(e) => { e.preventDefault(); const from = dragA; endDrag(); if (from) dropAch(from, r.key); }}
                      onDragEnd={endDrag}
                      onClick={() => { if (!saving && form?.key !== r.key) guard(() => openRow(r)); }}
                      className={`group relative text-left flex flex-col min-h-[116px] rounded-2xl border bg-white p-4 transition-[border-color,opacity] outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/20 ${dragA === r.key ? "opacity-40" : ""} ${over ? "border-[#e91e3f] shadow-[inset_0_0_0_1px_#e91e3f]" : sel ? "border-[#131313] shadow-[inset_0_0_0_1px_#131313]" : "border-[#ededed] hover:border-[#131313]"}`}
                    >
                      {canDrag && (
                        <svg aria-hidden viewBox="0 0 20 20" className="hidden md:block absolute left-1 top-1/2 -translate-y-1/2 w-3 h-3 text-[#d4d4d4] opacity-0 group-hover:opacity-100 cursor-grab" fill="currentColor">
                          <circle cx="7" cy="5" r="1.4" /><circle cx="13" cy="5" r="1.4" /><circle cx="7" cy="10" r="1.4" /><circle cx="13" cy="10" r="1.4" /><circle cx="7" cy="15" r="1.4" /><circle cx="13" cy="15" r="1.4" />
                        </svg>
                      )}
                      <span className="flex items-start gap-3 w-full">
                        {r.icon ? <ArtIcon k={r.icon} size={36} className={`shrink-0 ${r.off ? "opacity-40" : ""}`} /> : <span aria-hidden className="w-9 h-9 shrink-0 rounded-lg bg-[#f2f2f2]" />}
                        <span className="min-w-0 flex-1">
                          <b className={`block truncate text-[14px] font-black ${r.off ? "text-[#a3a3a3]" : "text-[#131313]"}`}>{r.title}</b>
                          <span className="block text-[12px] font-bold text-[#8a8a8a] break-keep line-clamp-2">{r.desc}</span>
                        </span>
                        {r.off ? <StatusChip tone="neutral">꺼짐</StatusChip> : !r.builtin ? <StatusChip tone="ok">추가</StatusChip> : r.edited ? <StatusChip tone="warn">수정됨</StatusChip> : null}
                      </span>
                      <span className="mt-auto pt-3 w-full flex items-baseline justify-between gap-2">
                        <span className="text-[13px] font-black tabular-nums text-[#e91e3f]">
                          +{n(r.xp)} XP{r.point > 0 ? <span className="text-[#3f9e93]"> +{n(r.point)} 빙옥</span> : null}
                        </span>
                        {r.unlocked > 0 && <span className="text-[12px] font-bold text-[#8a8a8a] tabular-nums">{n(r.unlocked)}명 달성</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <DetailPane
        open={!!form}
        onClose={() => guard(() => setForm(null))}
        dirty={dirty}
        title={form?.key ? "업적 수정" : "업적 추가"}
        sub={form?.key ? form.title : undefined}
        footer={
          form && (
            <>
              {canRemove && (
                <Btn variant="ghost" className="!text-[#d01634]" onClick={() => setConfirmDel("remove")} disabled={saving}>
                  삭제
                </Btn>
              )}
              {canReset && (
                <Btn variant="ghost" onClick={() => setConfirmDel("reset")} disabled={saving}>
                  기본값으로
                </Btn>
              )}
              <div className="ml-auto flex items-center gap-2">
                <Btn variant="secondary" onClick={() => setForm(null)} disabled={saving}>
                  취소
                </Btn>
                <Btn onClick={() => save()} disabled={saving}>
                  {saving ? "저장 중…" : "저장"}
                </Btn>
              </div>
            </>
          )
        }
      >
        {form && (
          <form onSubmit={save} className="grid grid-cols-1" style={{ rowGap: 16 }}>
            <div>
              <label className={labelClass}>
                이름
                <Req />
              </label>
              <input className={inputClass} value={form.title} maxLength={40} onChange={(e) => patch({ title: e.target.value })} />
            </div>
            <div>
              <label className={labelClass}>
                분류
                <Req />
              </label>
              <select className={inputClass} value={form.group} onChange={(e) => patch({ group: e.target.value })}>
                {view?.groups.map((g) => (
                  <option key={g.g} value={g.g}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>
                조건
                <Req />
              </label>
              <select className={inputClass} value={form.stat} onChange={(e) => pickStat(e.target.value)}>
                {stats.map((s) => (
                  <option key={s.stat} value={s.stat}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            {!curStat?.once && (
              <div>
                <label className={labelClass}>
                  {curStat?.cmp === "le" ? "목표 순위" : "목표"}
                  <Req />
                </label>
                <div className="flex items-center gap-2">
                  <input
                    className={numClass}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={curStat?.max}
                    value={form.goal}
                    onChange={(e) => patch({ goal: e.target.value })}
                  />
                  {curStat?.unit && <span className="text-[13px] font-bold text-[#5a5a5a]">{curStat.unit}</span>}
                  {curStat?.cmp === "le" && <span className="text-[13px] font-bold text-[#5a5a5a]">위 안</span>}
                </div>
              </div>
            )}
            <div>
              <label className={labelClass}>
                설명
                <Req />
              </label>
              <input className={inputClass} value={form.desc} maxLength={60} onChange={(e) => patch({ desc: e.target.value, descTouched: true })} />
              <p className="mt-1.5 text-[12px] text-[#5a5a5a]">{"{n} 자리에 목표 숫자가 들어갑니다."}</p>
            </div>
            <div className="flex flex-wrap" style={{ columnGap: 16, rowGap: 16 }}>
              <div>
                <label className={labelClass}>보상 XP</label>
                <input className={numClass} type="number" inputMode="numeric" min={0} max={1000000} value={form.xp} onChange={(e) => patch({ xp: e.target.value })} />
              </div>
              <div>
                <label className={labelClass}>보상 빙옥</label>
                <input className={numClass} type="number" inputMode="numeric" min={0} max={1000} value={form.point} onChange={(e) => patch({ point: e.target.value })} />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className={`${labelClass} !mb-0`}>유저 화면에 보이기</span>
              <Switch on={!form.off} onChange={(v) => patch({ off: !v })} label="유저 화면에 보이기" />
            </div>
            <div>
              <label className={labelClass}>
                아이콘
                <Req />
              </label>
              <IconPicker artOnly value={form.icon} onChange={(v) => patch({ icon: v })} />
            </div>
          </form>
        )}
      </DetailPane>

      <ConfirmDialog
        open={!!confirmDel}
        title={confirmDel === "reset" ? "기본값으로 되돌릴까요?" : "이 업적을 삭제할까요?"}
        confirmLabel={confirmDel === "reset" ? "되돌리기" : "삭제"}
        danger
        busy={saving}
        onConfirm={removeOrReset}
        onCancel={() => setConfirmDel("")}
      />
      <ConfirmDialog
        open={!!leaveAsk}
        title="저장하지 않은 수정"
        confirmLabel="버리기"
        cancelLabel="계속 수정"
        danger
        onConfirm={() => {
          const go = leaveAsk?.go;
          setLeaveAsk(null);
          go?.();
        }}
        onCancel={() => setLeaveAsk(null)}
      />
      <ConfirmDialog
        open={confirmPublish}
        title="업적 변경을 실사이트에 반영할까요?"
        confirmLabel="반영"
        busy={saving}
        onConfirm={publish}
        onCancel={() => setConfirmPublish(false)}
      />
      {toastEl}
    </AdminPage>
  );
}
