"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import IconPicker from "../../components/IconPicker";
import { ArtIcon } from "../../components/ItemIcon";
import { useAdminGuard, AdminPage, Btn, DefRow, DetailPane, FormSheet, ConfirmDialog, SwapLabel, Switch, useToast, inputClass, sfxTick } from "../ui";
import { AddFab, DayBar, ListBar, ListBody, ListEmpty, ListRow, ListSearch, ListSkeleton, PaneLabel, PillMenu, SHEET_LAB, SheetSplit, WRAP, navOf } from "../listParts";
import AchPreview from "./AchPreview";

/* 📌 업적 관리(2026-11-07 운영자 "업적 관련해서 내가 추가할 수 있게 페이지 만들어") — 목록 틀: 머리 → 한 줄 도구 → 표 → 줄을 누르면 상세 칸.
      코드 표 업적도 고칠 수 있고(고친 값만 저장 — 「기본값으로」로 되돌린다), 새 업적은 추가 · 삭제한다.
      테스트 사이트의 저장은 초안 — 머리의 「실사이트 반영」을 눌러야 본 사이트에 뜬다. 규칙은 lib/achievements.js 「관리 화면」
   📌 2026-11-14 개편 6단계 — 45줄 표(모두 「0명 · 기본」)를 분류별 카드 묶음으로. 「기본」 칩은 빼고 고친 업적에만 「수정됨」, 달성 수는 있을 때만.
      분류 거르기 칩 열 개 줄 → 도구 줄의 「분류」 · 「정렬」 작은 메뉴(도너 · 계단)
   📌 2026-12-24 알림 발송과 같은 틀로(운영자 "알림 발송 시안처럼") — 카드 → 분류마다 묶은 줄(끌어서 순서는 그대로), 줄을 누르면 옆 칸(보기 · 보이기 스위치 · 삭제 · 기본값으로),
      추가 · 수정은 창 하나(칸 | 아이콘 | 유저 화면에서 보이는 모습). 좁은 시트에서 길게 내리던 것을 없앴다 */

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
const SORTS = [{ v: "", l: "기본 순서" }, { v: "xp", l: "보상 큰 순" }, { v: "unlocked", l: "달성 많은 순" }];
const n = (v: number) => (Number(v) || 0).toLocaleString();
const artKey = (icon: string) => (icon.startsWith("art:") ? icon.slice(4) : icon);
const stateOf = (r: Row) => (r.off ? { l: "숨김", c: "text-[#d01634]" } : !r.builtin ? { l: "추가", c: "text-[#0a7d4b]" } : r.edited ? { l: "수정됨", c: "text-[#b45309]" } : null);

export default function AdminAchievementsPage() {
  const { gate } = useAdminGuard();
  const [view, setView] = useState<View | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState(""); // "" = 전체
  const [sort, setSort] = useState(""); // "" = 기본 순서
  const [selKey, setSelKey] = useState("");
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
      if (group && r.group !== group) return false;
      if (!q) return true;
      return r.title.toLowerCase().includes(q) || r.desc.toLowerCase().includes(q) || groupLabel(r.group).toLowerCase().includes(q);
    });
  }, [view, query, group, groupLabel]);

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
  const order = sections.flatMap((s) => s.list);
  const sel = order.find((r) => r.key === selKey) || null;

  const canDrag = !sort && !query.trim() && !saving;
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
      group: group || view?.groups[0]?.g || "",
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

  const save = async () => {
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
        if (creating && j.key) setSelKey(j.key);
        notify(creating ? "업적을 추가했습니다." : "업적을 수정했습니다.");
      } else {
        notify(j?.error || "저장하지 못했습니다.", true);
      }
    } catch {
      notify("서버 통신 오류가 발생했습니다.", true);
    }
    setSaving(false);
  };

  // 옆 칸의 보이기 스위치 — 다른 칸은 지금 값 그대로, 숨김만 바꿔 저장한다
  const setOff = async (r: Row, off: boolean) => {
    if (saving) return;
    setSaving(true);
    const res = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item: { key: r.key, group: r.group, title: r.title, desc: r.tpl, icon: r.icon, stat: r.stat, goal: r.goal, xp: r.xp, point: r.point, off } }),
    }).catch(() => null);
    const j = await res?.json().catch(() => null);
    setSaving(false);
    if (!j?.ok) return notify(j?.error || "바꾸지 못했습니다.", true);
    setView(j);
    notify(off ? "유저 화면에서 숨겼습니다." : "유저 화면에 보입니다.");
  };

  const removeOrReset = async () => {
    if (!sel || saving) return;
    setSaving(true);
    try {
      const remove = confirmDel === "remove";
      const r = await fetch(`${API}?key=${encodeURIComponent(sel.key)}${remove && sel.builtin ? "&mode=remove" : ""}`, { method: "DELETE" });
      const j = await r.json().catch(() => null);
      if (j?.ok) {
        setView(j);
        const reset = !remove;
        if (remove) setSelKey("");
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
  const reward = (r: Row) => (
    <>
      <span>+{n(r.xp)} XP</span>
      {r.point > 0 && <span className="text-[#2d7f75]"> +{n(r.point)} 빙옥</span>}
    </>
  );
  const row = (r: Row) => {
    const st = stateOf(r);
    const over = overA === r.key && !!dragA && dragA !== r.key;
    return (
      <ListRow key={r.key} on={sel?.key === r.key} onOpen={() => { sfxTick(); setSelKey(r.key); }}
        className={`group relative ${dragA === r.key ? "opacity-40" : ""} ${over ? "!bg-[#fdf1f3]" : ""}`}
        draggable={canDrag}
        onDragStart={(e) => { setDragA(r.key); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", r.key); }}
        onDragOver={(e) => { if (!dragA || dragGroup !== r.group) return; e.preventDefault(); if (overA !== r.key) setOverA(r.key); }}
        onDrop={(e) => { e.preventDefault(); const from = dragA; endDrag(); if (from) dropAch(from, r.key); }}
        onDragEnd={endDrag}>
        {canDrag && (
          <svg aria-hidden viewBox="0 0 20 20" className="hidden md:block absolute -left-3 top-1/2 -translate-y-1/2 w-3 h-3 text-[#a3a3a3] opacity-0 group-hover:opacity-100 cursor-grab" fill="currentColor">
            <circle cx="7" cy="5" r="1.4" /><circle cx="13" cy="5" r="1.4" /><circle cx="7" cy="10" r="1.4" /><circle cx="13" cy="10" r="1.4" /><circle cx="7" cy="15" r="1.4" /><circle cx="13" cy="15" r="1.4" />
          </svg>
        )}
        {r.icon ? <ArtIcon k={r.icon} size={36} className={`shrink-0 ${r.off ? "opacity-40" : ""}`} /> : <span aria-hidden className="w-9 h-9 shrink-0 rounded-lg bg-[#f2f2f2]" />}
        <div className="min-w-0 flex-1">
          <p className={`text-[14px] font-black leading-normal ${WRAP} ${r.off ? "text-[#8a8a8a]" : ""}`}>{r.title}{st && <span className={`@2xl:hidden ml-2 text-[12px] font-extrabold whitespace-nowrap ${st.c}`}>{st.l}</span>}</p>
          <p className={`text-[13px] font-bold leading-normal text-[#5a5a5a] ${WRAP}`}>{r.desc}</p>
          <p className="@2xl:hidden mt-0.5 text-[13px] font-black tabular-nums">{reward(r)}{r.unlocked > 0 && <span className="ml-2 text-[12px] font-bold text-[#8a8a8a] whitespace-nowrap">{n(r.unlocked)}명 달성</span>}</p>
        </div>
        <span className={`hidden @2xl:block w-12 shrink-0 text-right text-[12px] font-extrabold ${st?.c || ""}`}>{st?.l}</span>
        <span className="hidden @2xl:block w-20 shrink-0 text-right text-[12px] font-bold text-[#5a5a5a] tabular-nums whitespace-nowrap">{r.unlocked > 0 ? `${n(r.unlocked)}명 달성` : ""}</span>
        <span className="hidden @2xl:block w-[168px] shrink-0 text-right text-[13px] font-black tabular-nums whitespace-nowrap">{reward(r)}</span>
      </ListRow>
    );
  };
  const num = (key: "goal" | "xp" | "point", label: string, max?: number, unit?: string, min = 0) => (
    <label className="block min-w-0 flex-1">
      <span className={SHEET_LAB}>{label}</span>
      <span className="flex items-center gap-2">
        <input className={`${inputClass} tabular-nums`} type="number" inputMode="numeric" min={min} max={max} value={form?.[key] || ""} onChange={(e) => patch({ [key]: e.target.value })} />
        {unit && <span className="shrink-0 text-[13px] font-bold text-[#5a5a5a]">{unit}</span>}
      </span>
    </label>
  );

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
          <span className="hidden md:inline-flex">
            <Btn onClick={() => { sfxTick(); openNew(); }} disabled={!view}>
              업적 추가
            </Btn>
          </span>
        </>
      }
    >
      <ListBar>
        <ListSearch value={query} onChange={setQuery} placeholder="이름 또는 조건" />
        <PillMenu name="분류" width={220} value={group} onChange={setGroup}
          options={[{ v: "", l: "전체" }, ...(view?.groups || []).map((g) => ({ v: g.g, l: g.label, n: (view?.rows || []).filter((r) => r.group === g.g).length }))]} />
        <PillMenu name="정렬" width={180} value={sort} onChange={setSort} options={SORTS} />
      </ListBar>

      {failed ? (
        <ListEmpty>
          업적을 불러오지 못했습니다.
          <span className="mt-3 block"><Btn variant="secondary" size="sm" onClick={load}>다시 불러오기</Btn></span>
        </ListEmpty>
      ) : !view ? <ListSkeleton /> : !rows.length ? <ListEmpty>{query.trim() || group ? "검색 결과가 없습니다." : "업적이 없습니다."}</ListEmpty> : (
        <ListBody paneOpen={!!sel}>
          {sections.map(({ g, list }) => <section key={g}><DayBar title={groupLabel(g)} sum={`${list.length}개`} />{list.map(row)}</section>)}
        </ListBody>
      )}
      {view && <AddFab onClick={() => { sfxTick(); openNew(); }}>업적</AddFab>}

      <DetailPane
        open={!!sel}
        onClose={() => setSelKey("")}
        docked
        dockKey="achievements"
        width={440}
        title={sel?.title || ""}
        nav={sel ? navOf(order, order.indexOf(sel), (r) => setSelKey(r.key)) : undefined}
        footer={sel ? (
          <>
            <Btn variant="ghost" className="!h-11" onClick={() => { sfxTick(); setConfirmDel("remove"); }} disabled={saving}>삭제</Btn>
            {sel.builtin && sel.edited && <Btn variant="ghost" className="!h-11" onClick={() => { sfxTick(); setConfirmDel("reset"); }} disabled={saving}>기본값으로</Btn>}
            <Btn className="!h-11 ml-auto" onClick={() => { sfxTick(); openRow(sel); }} disabled={saving}>수정</Btn>
          </>
        ) : undefined}
      >
        {sel && (
          <>
            <dl>
              <DefRow k="분류">{groupLabel(sel.group)}</DefRow>
              <DefRow k="조건">{sel.desc}</DefRow>
              <DefRow k="보상"><span className="tabular-nums">{reward(sel)}</span></DefRow>
              <DefRow k="달성"><span className="tabular-nums">{n(sel.unlocked)}명</span></DefRow>
              <DefRow k="보상 받음"><span className="tabular-nums">{n(sel.claimed)}명</span></DefRow>
              {(!sel.builtin || sel.edited) && <DefRow k="구분">{sel.builtin ? "기본 업적 수정됨" : "추가한 업적"}</DefRow>}
            </dl>
            <div className="min-h-12 flex items-center justify-between gap-3 border-y border-[#ededed] text-[14px] font-extrabold">
              <span aria-hidden>유저 화면에 보이기</span>
              <Switch on={!sel.off} disabled={saving} onChange={(v) => { sfxTick(); void setOff(sel, !v); }} label="유저 화면에 보이기" />
            </div>
            <PaneLabel>보이는 모습</PaneLabel>
            <AchPreview small achKey={sel.key} icon={sel.icon} title={sel.title} desc={sel.desc} xp={sel.xp} point={sel.point} />
          </>
        )}
      </DetailPane>

      {form && (
        <FormSheet
          open
          onClose={() => guard(() => setForm(null))}
          title={form.key ? "업적 수정" : "업적 추가"}
          width={1080}
          flush
          busy={saving}
          onSubmit={save}
          footer={
            <>
              <Btn variant="secondary" className="flex-1 md:flex-none !h-11" onClick={() => setForm(null)} disabled={saving}>취소</Btn>
              <Btn type="submit" className="flex-1 md:flex-none md:!min-w-[132px] !h-11" disabled={saving}><SwapLabel swap={saving} to="저장 중…">{form.key ? "저장" : "추가"}</SwapLabel></Btn>
            </>
          }
        >
          <SheetSplit
            label="유저 화면에서 보이는 모습"
            left={
              <div className="flex flex-col">
                <label className="block mb-4">
                  <span className={SHEET_LAB}>이름</span>
                  <input className={inputClass} value={form.title} maxLength={40} onChange={(e) => patch({ title: e.target.value })} />
                </label>
                <label className="block mb-4">
                  <span className={SHEET_LAB}>분류</span>
                  <select className={inputClass} value={form.group} onChange={(e) => patch({ group: e.target.value })}>
                    {view?.groups.map((g) => <option key={g.g} value={g.g}>{g.label}</option>)}
                  </select>
                </label>
                <label className="block mb-4">
                  <span className={SHEET_LAB}>조건</span>
                  <select className={inputClass} value={form.stat} onChange={(e) => pickStat(e.target.value)}>
                    {stats.map((s) => <option key={s.stat} value={s.stat}>{s.label}</option>)}
                  </select>
                </label>
                {!curStat?.once && <div className="mb-4 flex">{num("goal", curStat?.cmp === "le" ? "목표 순위" : "목표", curStat?.max, curStat?.cmp === "le" ? "위 안" : curStat?.unit, 1)}</div>}
                <label className="block mb-4">
                  <span className={SHEET_LAB}>설명<span className="ml-2 font-bold text-[#8a8a8a]">{"{n}"} = 목표 숫자</span></span>
                  <input className={inputClass} value={form.desc} maxLength={60} onChange={(e) => patch({ desc: e.target.value, descTouched: true })} />
                </label>
                <div className="mb-3 flex" style={{ columnGap: 12 }}>{num("xp", "보상 XP", 1000000)}{num("point", "보상 빙옥", 1000)}</div>
                <div className="min-h-12 flex items-center justify-between gap-3 text-[13px] font-bold text-[#5a5a5a]">
                  <span aria-hidden>유저 화면에 보이기</span>
                  <Switch on={!form.off} onChange={(v) => { sfxTick(); patch({ off: !v }); }} label="유저 화면에 보이기" />
                </div>
              </div>
            }
            side={<><p className={SHEET_LAB}>아이콘</p><IconPicker artOnly value={form.icon} onChange={(v) => patch({ icon: v })} /></>}
            right={
              <AchPreview achKey={form.key} icon={artKey(form.icon)} title={form.title.trim()}
                desc={form.desc.trim().replace("{n}", curStat?.once ? "1" : form.goal ? n(Number(form.goal)) : "{n}")} xp={Number(form.xp) || 0} point={Number(form.point) || 0} />
            }
          />
        </FormSheet>
      )}

      <ConfirmDialog
        open={!!confirmDel}
        title={confirmDel === "reset" ? "기본값으로 되돌릴까요?" : "업적을 삭제할까요?"}
        body={sel && <p className="font-bold text-[#131313] break-keep">{sel.title}</p>}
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
