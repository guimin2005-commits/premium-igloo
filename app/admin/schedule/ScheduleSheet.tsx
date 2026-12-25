"use client";

// 📌 일정 추가 · 고치기 창 — 핫타임 · 부스트 · 이벤트 · 서버 · 서포터즈를 창 하나에서. 오른쪽은 유저가 보는 모습(./previews). 열려 있는 동안만 그린다.
//    핫타임은 기간과 시간대가 둘 다 겹치면 저장하지 않는다(lib/hotTime hotTimeOverlap — 저장 API 도 같은 판정). 시즌/이벤트의 기간은 여기서 고치지 않는다
import { useEffect, useRef, useState } from "react";
import { hotDayEnd, hotDayStart, hotTimeOverlap } from "@/lib/hotTime";
import Dropdown from "../../components/Dropdown";
import { Btn, ConfirmDialog, DateRangePicker, FormSheet, Segmented, Stepper, SwapLabel, Switch, dayLabel, kstToday, sfxTick } from "../ui";
import { PickPills } from "../listParts";
import { atKst, boostDays, dayNum, type Hot, type Item, type Kind } from "./bits";
import { BoostPreview, CalendarPreview, HotPreview, Off, Where } from "./previews";

type Say = (message: string, isError?: boolean) => void;
type Opt = { id: string; name: string; type?: string; color?: string; parentId?: string };
// 창 한 벌 값 — 종류를 바꿔도 이름 · 기간은 그대로
export type Draft = {
  id: string; // 원래 문서 id("" = 새 일정)
  kind: Kind; name: string; from: string; until: string;
  timed: boolean; tFrom: string; tTo: string; // 시간 — 핫타임은 둘 다, 나머지는 시작만
  week: number; end: number; on: boolean; // 핫타임 배수 · 사용
  xp: string; fromHour: number; untilHour: number; roleId: string; roleName: string; chId: string; chName: string; chType: string; // 부스트
  memo: string;
};
export const EMPTY: Draft = {
  id: "", kind: "hot", name: "", from: "", until: "", timed: false, tFrom: "18:00", tTo: "24:00", week: 1.5, end: 2, on: true,
  xp: "", fromHour: 0, untilHour: 24, roleId: "", roleName: "", chId: "", chName: "", chType: "", memo: "",
};
export function draftOf(i: Item): Draft {
  const base = { ...EMPTY, kind: i.kind, name: i.title, from: i.start, until: i.end };
  if (i.hot) return { ...base, id: i.hot.id, timed: !!i.hot.time, tFrom: i.hot.time?.from || "18:00", tTo: i.hot.time?.to || "24:00", week: i.hot.weekdayMult, end: i.hot.weekendMult, on: i.hot.on };
  if (i.boost) { const b = i.boost; return { ...base, id: b.id, ...boostDays(b), xp: String(b.boostXp || ""), roleId: b.targetRoleId, roleName: b.targetRoleName, chId: b.targetChannelId, chName: b.targetChannelName, chType: b.targetChannelType }; }
  if (i.note) return { ...base, id: i.note.id, timed: !!i.note.time, tFrom: i.note.time || "18:00", memo: i.note.memo };
  return base;
}

// ── 저장 — 종류마다 제자리 API. 성공하면 목록에서 고를 id 를 돌려준다 ──
const call = async (url: string, method: string, body?: unknown) => {
  const r = await fetch(url, { method, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) }).catch(() => null);
  const d = await r?.json().catch(() => null);
  if (!r?.ok || !d?.success) throw new Error(d?.message || d?.error || "서버와 통신 중 오류가 발생했습니다.");
  return d;
};
const hotOf = (d: Draft): Hot => ({ id: d.id, name: d.name.trim(), on: d.on, from: d.from, until: d.until, weekdayMult: d.week, weekendMult: d.end, time: d.timed ? { from: d.tFrom, to: d.tTo } : null });
export async function saveDraft(d: Draft): Promise<string> {
  if (d.kind === "hot") return `hot:${(await call("/api/admin/hot-times", "POST", { entry: hotOf(d) })).entry.id}`;
  if (d.kind === "boost") {
    const body = { id: d.id || undefined, name: d.name.trim(), boostXp: Number(d.xp) || 0, startAt: atKst(d.from, d.fromHour), endAt: atKst(d.until, d.untilHour), targetRoleId: d.roleId, targetRoleName: d.roleName, targetChannelId: d.chId, targetChannelName: d.chName, targetChannelType: d.chType };
    return `boost:${(await call("/api/xp-boost", "POST", body)).data._id}`;
  }
  const body = { title: d.name.trim(), kind: d.kind, start: d.from, end: d.until, time: d.timed ? d.tFrom : "", memo: d.memo.trim() };
  return `note:${(await call("/api/admin/supporters/schedule", d.id ? "PATCH" : "POST", d.id ? { id: d.id, ...body } : body)).item.id}`;
}
export const removeItem = (i: Item) => {
  const id = encodeURIComponent(i.hot?.id || i.boost?.id || i.note?.id || "");
  return call(`${i.hot ? "/api/admin/hot-times" : i.boost ? "/api/xp-boost" : "/api/admin/supporters/schedule"}?id=${id}`, "DELETE");
};

const ADD_KINDS: { v: Kind; l: string }[] = [{ v: "hot", l: "핫타임" }, { v: "boost", l: "부스트" }, { v: "ev", l: "이벤트" }, { v: "srv", l: "서버" }, { v: "sup", l: "서포터즈" }];
const isNote = (k: Kind) => k !== "hot" && k !== "boost";
const NOTE_DAYS = 62, NAME_MAX = 40, MEMO_MAX = 80;
const HOURS = Array.from({ length: 25 }, (_, i) => `${String(i).padStart(2, "0")}:00`);
const HALVES = Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const withNow = (list: string[], v: string) => (list.includes(v) ? list : [...list, v].sort());
const CH_ICON: Record<string, string> = { text: "#", voice: "🔊", category: "📁" };

// 낮은 화면(노트북)은 간격과 칸 높이를 줄여 창 안에 스크롤이 생기지 않게
const LAB = "block mb-2 md:[@media(max-height:760px)]:mb-1 text-[12px] font-bold text-[#8a8a8a]";
const GAP = "mt-5 md:[@media(max-height:860px)]:mt-3.5 md:[@media(max-height:760px)]:!mt-2";
const BOX = "h-11 md:[@media(max-height:760px)]:h-9 rounded-[10px] border border-[#c4c4c4] bg-white text-[14px] font-extrabold text-[#131313] outline-none transition-colors focus:border-[#131313] focus:ring-2 focus:ring-[#131313]/10";
const DD = "!px-3.5 !py-0 !min-h-11 md:[@media(max-height:760px)]:!min-h-9 !rounded-[10px] !border-[#c4c4c4] !text-[14px] !font-extrabold";
function Select({ value, options, onChange, label, disabled }: { value: string; options: { v: string; l: string }[]; onChange: (v: string) => void; label: string; disabled?: boolean }) {
  return (
    <span className={`relative block min-w-0 flex-1 ${disabled ? "opacity-40" : ""}`}>
      <select aria-label={label} disabled={disabled} value={value} onChange={(e) => { sfxTick(); onChange(e.target.value); }} className={`${BOX} block w-full pl-3.5 pr-9 appearance-none tabular-nums`}>
        {options.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
      </select>
      <svg aria-hidden viewBox="0 0 24 24" className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#5a5a5a] pointer-events-none" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M19.5 8.25l-7.5 7.5-7.5-7.5" /></svg>
    </span>
  );
}
const opts = (l: string[]) => l.map((v) => ({ v, l: v }));

export default function ScheduleSheet({ init, items, toast, onClose, onSaved }: {
  init: Draft; items: Item[]; toast: Say; onClose: () => void;
  onSaved: (id: string, d: Draft) => void; // 저장했다 — 부른 쪽이 다시 읽고 그 일정을 연다
}) {
  const [now] = useState(() => Date.now());
  const today = kstToday(now);
  const [d, setD] = useState(init);
  const [busy, setBusy] = useState(false);
  const [leave, setLeave] = useState(false);
  const [roles, setRoles] = useState<Opt[]>([]);
  const [channels, setChannels] = useState<Opt[]>([]);
  const nameRef = useRef<HTMLInputElement>(null);
  const set = (p: Partial<Draft>) => setD((o) => ({ ...o, ...p }));
  const isNew = !init.id;
  const note = isNote(d.kind);

  // 부스트 대상 — 디스코드 역할과 채널(부스트를 처음 고를 때 한 번)
  const boost = d.kind === "boost";
  useEffect(() => {
    if (!boost) return;
    let alive = true;
    const get = (u: string) => fetch(u, { cache: "no-store" }).then((r) => r.json()).then((x) => (Array.isArray(x?.data) ? x.data : [])).catch(() => []);
    void Promise.all([get("/api/discord-roles?includeManaged=1"), get("/api/discord-channels")]).then(([r, c]) => { if (alive) { setRoles(r); setChannels(c); } });
    return () => { alive = false; };
  }, [boost]);
  const roleOptions = [{ value: "", label: "전체 유저" }, ...roles.map((r) => ({ value: r.id, label: r.name, color: r.color })), ...(d.roleId && !roles.some((r) => r.id === d.roleId) ? [{ value: d.roleId, label: d.roleName || d.roleId }] : [])];
  const chOptions = [{ value: "", label: "모든 채널" }, ...channels.map((c) => ({ value: c.id, label: `${CH_ICON[c.type || ""] || "#"} ${c.name}`, indent: !!c.parentId })), ...(d.chId && !channels.some((c) => c.id === d.chId) ? [{ value: d.chId, label: d.chName || d.chId }] : [])];

  // 겹치는 핫타임
  const store = (h: Hot) => ({ from: hotDayStart(h.from), until: hotDayEnd(h.until), time: h.time });
  const hots = items.flatMap((i) => (i.hot && i.hot.id !== d.id && i.hot.from ? [i.hot] : []));
  const clash = d.kind === "hot" && d.from ? hots.find((h) => hotTimeOverlap(store(h), store(hotOf(d)))) : undefined;
  const clashText = clash ? `「${clash.name}」 일정과 겹칩니다.` : "";
  const days = d.from ? dayNum(d.until) - dayNum(d.from) + 1 : 0;

  // 비어 있거나 잘못된 것부터 하나씩 알려 준다
  const missing = () => {
    if (!d.name.trim()) { nameRef.current?.focus(); return "이름을 입력해 주세요."; }
    if (!d.from) return "기간을 골라 주세요.";
    if (note && days > NOTE_DAYS) return `기간은 ${NOTE_DAYS}일까지입니다.`;
    if (d.kind === "hot" && d.timed && d.tFrom === d.tTo) return "시작과 끝 시간이 같습니다.";
    if (clash) return clashText;
    if (boost && atKst(d.until, d.untilHour) <= atKst(d.from, d.fromHour)) return "끝나는 시간이 시작보다 앞입니다.";
    if (boost && !(Number(d.xp) > 0)) return "추가 XP를 입력해 주세요.";
    return "";
  };
  const dirty = JSON.stringify(d) !== JSON.stringify(init);
  const close = () => { if (!busy) { if (dirty) { sfxTick(); setLeave(true); } else onClose(); } };
  const save = async () => {
    if (busy) return;
    if (!isNew && !dirty) return onClose();
    const m = missing();
    if (m) return toast(m, true);
    setBusy(true);
    try { const id = await saveDraft(d); toast(isNew ? "일정을 추가했습니다." : "저장했습니다."); onSaved(id, d); }
    catch (e: any) { toast(e?.message || "저장하지 못했습니다.", true); setBusy(false); }
  };

  const who = [d.roleName, d.chName].filter(Boolean)[0] || "전체";
  const left = !d.until ? "" : `D-${Math.max(0, dayNum(d.until) - dayNum(d.from > today ? d.from : today))}`;
  const time = !d.timed ? "" : d.kind === "hot" ? `${d.tFrom} ~ ${d.tTo}` : d.tFrom;
  const calendar = <><Where dot="#3f83b8">서포터즈 홈</Where><CalendarPreview kind={d.kind} title={d.name.trim()} start={d.from} end={d.until} time={time} memo={note ? d.memo.trim() : ""} today={today} /></>;
  return (
    <>
    <FormSheet open onClose={close} title={isNew ? "일정 추가" : "일정 고치기"} width={1080} flush busy={busy} onSubmit={save}
      footer={
        <>
          <Btn variant="secondary" className="flex-1 md:flex-none" onClick={close}>취소</Btn>
          <Btn type="submit" className="flex-1 md:flex-none md:w-[132px]"><SwapLabel swap={busy} to="저장 중…">{isNew ? "추가" : "저장"}</SwapLabel></Btn>
        </>
      }
    >
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        <div className="flex flex-col md:flex-row md:min-h-[min(556px,calc(84dvh-154px))]">
          <div className="shrink-0 md:w-[420px] min-w-0 px-5 md:px-6 pt-5 pb-6 md:[@media(max-height:860px)]:pt-4 md:[@media(max-height:860px)]:pb-4 md:[@media(max-height:760px)]:!pt-2.5 md:[@media(max-height:760px)]:!pb-2.5">
            {(isNew || note) && (
              <div className="mb-5 md:[@media(max-height:860px)]:mb-3.5 md:[@media(max-height:760px)]:!mb-2">
                <p className={LAB}>종류</p>
                <PickPills options={isNew ? ADD_KINDS : ADD_KINDS.filter((k) => isNote(k.v))} value={d.kind} onChange={(v) => set({ kind: v as Kind })} />
              </div>
            )}
            <label className="block">
              <span className={LAB}>이름</span>
              <input ref={nameRef} type="text" maxLength={NAME_MAX} value={d.name} onChange={(e) => set({ name: e.target.value })} className={`${BOX} block w-full px-3.5`} />
            </label>
            <div className={GAP}>
              {/* 겹침은 이름표 줄에 — 줄이 늘면 낮은 화면에서 창이 넘친다 */}
              <p className={`${LAB} flex flex-wrap justify-between gap-x-3`}>기간{clashText && <span className="text-[#d01634] break-keep">{clashText}</span>}</p>
              <DateRangePicker field value={d.from ? { from: d.from, until: d.until || d.from } : null} onChange={(v) => set({ from: v.from, until: v.until })}
                busy={d.kind === "hot" ? hots.map((h) => ({ from: h.from, until: h.until, label: h.name })) : []} conflict={clashText || undefined} placeholder="날짜 선택" />
            </div>
            {boost ? (
              <div className={`${GAP} flex gap-3`}>
                <div className="min-w-0 flex-1"><p className={LAB}>첫날 시작</p><Select label="첫날 시작" value={String(d.fromHour)} onChange={(v) => set({ fromHour: Number(v) })} options={HOURS.slice(0, 24).map((h, i) => ({ v: String(i), l: h }))} /></div>
                <div className="min-w-0 flex-1"><p className={LAB}>마지막 날 끝</p><Select label="마지막 날 끝" value={String(d.untilHour)} onChange={(v) => set({ untilHour: Number(v) })} options={HOURS.slice(1).map((h, i) => ({ v: String(i + 1), l: h }))} /></div>
              </div>
            ) : (
              <div className={GAP}>
                <p className={`${LAB} !mb-0`}>시간</p>
                <Segmented className="mt-0.5 mb-2.5 md:[@media(max-height:760px)]:!mb-1.5" options={[{ v: "all", l: "하루 종일" }, { v: "set", l: "시간 지정" }]} value={d.timed ? "set" : "all"} onChange={(v) => { sfxTick(); set({ timed: v === "set" }); }} />
                {/* 하루 종일일 때도 칸은 두고 흐리게 — 아래 줄이 오르내리지 않게 */}
                <div className="flex items-center gap-2.5">
                  <Select label="시작 시간" disabled={!d.timed} value={d.tFrom} onChange={(v) => set({ tFrom: v })} options={opts(withNow(d.kind === "hot" ? HOURS.slice(0, 24) : HALVES, d.tFrom))} />
                  {d.kind === "hot" ? <><span aria-hidden className="text-[14px] font-bold text-[#a3a3a3]">~</span><Select label="끝 시간" disabled={!d.timed} value={d.tTo} onChange={(v) => set({ tTo: v })} options={opts(withNow(HOURS.slice(1), d.tTo))} /></> : <span className="flex-1 pl-2.5" />}
                </div>
              </div>
            )}
            {d.kind === "hot" && (
              <>
                <div className={`${GAP} flex gap-3`}>
                  {([["평일", "week"], ["금토일", "end"]] as const).map(([l, k]) => (
                    <div key={k} className="min-w-0 flex-1">
                      <p className={LAB}>{l}</p>
                      <div className="[&>span]:flex [&>span]:justify-between [&>span]:!border-[#c4c4c4] [&>span]:!rounded-[10px] [&>span]:h-11 md:[@media(max-height:760px)]:[&>span]:h-10 [&>span]:!p-[5px]">
                        <Stepper label={`${l} 배수`} value={d[k]} step={0.1} min={1} max={5} prefix="×" onChange={(v) => set({ [k]: Number(v) })} />
                      </div>
                    </div>
                  ))}
                </div>
                <div className={`${GAP} flex items-center justify-between min-h-8`}>
                  <span className="text-[14px] font-black">사용</span>
                  <Switch on={d.on} onChange={(v) => { sfxTick(); set({ on: v }); }} label="사용" />
                </div>
              </>
            )}
            {boost && (
              <>
                <label className={`${GAP} block`}>
                  <span className={LAB}>추가 XP</span>
                  <span className="relative block">
                    <input type="text" inputMode="numeric" value={d.xp ? Number(d.xp).toLocaleString() : ""} onChange={(e) => set({ xp: e.target.value.replace(/\D/g, "").slice(0, 7) })} className={`${BOX} block w-full pl-3.5 pr-12 tabular-nums`} />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[13px] font-bold text-[#8a8a8a] pointer-events-none">XP</span>
                  </span>
                </label>
                <div className={`${GAP} flex gap-3`}>
                  <div className="min-w-0 flex-1"><p className={LAB}>받는 역할</p><Dropdown theme="light" up buttonClassName={DD} value={d.roleId} onChange={(v) => set({ roleId: v, roleName: roles.find((r) => r.id === v)?.name || "" })} options={roleOptions} /></div>
                  <div className="min-w-0 flex-1"><p className={LAB}>적용 채널</p><Dropdown theme="light" up buttonClassName={DD} value={d.chId} onChange={(v) => { const c = channels.find((x) => x.id === v); set({ chId: v, chName: c?.name || "", chType: c?.type || "" }); }} options={chOptions} /></div>
                </div>
              </>
            )}
            {note && (
              <label className={`${GAP} block`}>
                <span className={LAB}>메모</span>
                <textarea rows={2} maxLength={MEMO_MAX} value={d.memo} onChange={(e) => set({ memo: e.target.value.replace(/\n/g, " ") })} className={`${BOX} !h-auto block w-full px-3.5 py-2.5 !font-semibold leading-relaxed resize-none`} />
              </label>
            )}
          </div>

          <div className="flex-1 min-w-0 px-5 md:px-6 pt-5 pb-6 md:[@media(max-height:760px)]:!py-3 bg-[#fafafa] border-t md:border-t-0 md:border-l border-[#ededed]">
            <p className="mb-4 md:[@media(max-height:760px)]:mb-2.5 text-[12px] font-bold text-[#8a8a8a]">유저가 보는 모습</p>
            {d.kind === "hot" && !d.on ? <Off>꺼 두면 유저에게 보이지 않습니다.</Off>
              : d.kind === "hot" ? <><Where dot="#e91e3f">레벨 화면</Where><HotPreview hot={hotOf(d)} now={now} /><div className="mt-7 md:[@media(max-height:760px)]:mt-4">{calendar}</div></>
              : boost ? <><Where dot="#17a566">레벨 안내</Where><BoostPreview name={d.name.trim()} who={who} xp={Number(d.xp) || 0} left={left} /><p className="mt-2.5 text-[12px] font-bold text-[#8a8a8a] break-keep">{d.from > today ? `${dayLabel(d.from)}부터 보입니다.` : ""}</p></>
              : calendar}
          </div>
        </div>
      </div>
    </FormSheet>
    <ConfirmDialog open={leave} title="저장하지 않고 닫기" body="쓰던 내용이 사라집니다." cancelLabel="계속 쓰기" confirmLabel="닫기" onCancel={() => setLeave(false)} onConfirm={onClose} />
    </>
  );
}
