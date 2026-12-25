"use client";

// 📌 관리 › 운영 › 일정(운영자 「이대로 만들기」 — 시안 .claude/mockups/admin-tidy/draft-schedule).
//    서포터즈 「일정」 탭 · LEVEL 「일정」 · 「현황」에 흩어져 있던 것을 한 곳으로. 왼쪽 달력, 오른쪽 진행 중 · 예정 · 지난 일정, 누르면 오른쪽 자리에 상세
//      핫타임 · 부스트 · 이벤트 · 서버 · 서포터즈 일정은 여기서 더하고 고친다(창 ./ScheduleSheet). 시즌/이벤트는 보고 넘어가기만 — 기간은 그 화면에서
//      켜 둔 핫타임과 공개한 이벤트는 서포터즈 달력에 저절로 뜬다(lib/supporterSchedule.js)
//    주소: ?new=1 새 핫타임 · ?new=boost 등 종류
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AdminPage, Btn, DefRow, DetailPane, Switch, dayLabel, kstToday, sfxTick, useAdminGuard, useMedia, useStoredState, useToast } from "../ui";
import { AddFab, DayBar, ListBody, ListEmpty, ListRow, ListSkeleton, PillMenu, WRAP, navOf } from "../listParts";
import { KINDS, KIND_ORDER, boostPeriod, dayNum, daysText, multText, phaseOf, spanText, stateText, type Item, type Kind } from "./bits";
import MonthCalendar from "./MonthCalendar";
import ScheduleSheet, { EMPTY, draftOf, removeItem, saveDraft, type Draft } from "./ScheduleSheet";

const MONTHS = 24; // 이번 달 앞뒤로 넘겨 볼 수 있는 달
const shift = (m: string, k: number) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + k, 1)).toISOString().slice(0, 7);
const inMonth = (i: Item, m: string) => !!i.start && i.start.slice(0, 7) <= m && (!i.end || i.end.slice(0, 7) >= m);
const FAR = "9999";
// 폰에서 날을 눌렀을 때 먼저 열 것 — 그날 시작하는 것, 그다음 짧은 것(긴 이벤트에 하루짜리가 묻히지 않게)
const nearest = (l: Item[], day: string) => [...l].sort((a, b) => Number(b.start === day) - Number(a.start === day) || dayNum(a.end) - dayNum(a.start) - dayNum(b.end) + dayNum(b.start))[0];

export default function SchedulePage() {
  const { isAdmin, gate } = useAdminGuard();
  const { toast, toastEl } = useToast();
  const router = useRouter();
  const sp = useSearchParams();
  const pc = useMedia("(min-width: 768px)");
  const roomy = useMedia("(min-width: 1280px)"); // 이보다 좁으면 상세가 열릴 때 달력이 좁아진다 → 글자 막대 대신 얇은 줄
  const today = kstToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [kind, setKind] = useState("");
  const [selId, setSelId] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    const d = await fetch("/api/admin/schedule", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    setFailed(!d?.success);
    if (d?.success) setItems(d.items);
    else toast("일정을 불러오지 못했습니다.", true);
  }, [toast]);
  useEffect(() => { if (isAdmin) void (async () => { await load(); })(); }, [isAdmin, load]);

  // 기능 검색으로 들어온 「새 핫타임」 등 — 들어올 때마다 한 번
  const want = sp.get("new") || "";
  const [seen, setSeen] = useState("");
  if (want !== seen) {
    setSeen(want);
    if (want) setDraft({ ...EMPTY, kind: KIND_ORDER.includes(want as Kind) && want !== "season" ? (want as Kind) : "hot" });
  }
  const closeSheet = () => {
    setDraft(null);
    if (want) window.history.replaceState(null, "", "/admin/schedule"); // 새로 고침하면 창이 다시 열리지 않게
  };

  // ── 목록 — 진행 중은 먼저 끝나는 것부터, 예정은 가까운 것부터, 지난 일정은 보고 있는 달 것만 ──
  const shown = (items || []).filter((i) => !kind || i.kind === kind);
  const of = (p: string) => shown.filter((i) => phaseOf(i, today) === p);
  const live = of("live").sort((a, b) => (a.end || FAR).localeCompare(b.end || FAR) || a.start.localeCompare(b.start));
  const soon = of("soon").sort((a, b) => (a.start || FAR).localeCompare(b.start || FAR));
  const past = of("past").filter((i) => inMonth(i, month)).sort((a, b) => b.end.localeCompare(a.end));
  const order = [...live, ...soon, ...past];
  const sel = selId ? (items || []).find((i) => i.id === selId) || null : null;
  const at = sel ? order.findIndex((i) => i.id === sel.id) : -1;

  const open = (id: string) => { sfxTick(); setSelId(id); };
  const edit = (d: Draft) => { sfxTick(); setDraft(d); };
  const add = (day = "") => edit({ ...EMPTY, from: day, until: day });
  const go = (k: number) => { sfxTick(); setMonth((m) => shift(m, k)); };
  const far = (k: number) => shift(today.slice(0, 7), k * MONTHS) === month;
  // 저장 뒤 — 다시 읽고 그 일정을 연다. 보고 있는 달에 없으면 그 달로
  const saved = async (id: string, d: Draft) => {
    closeSheet();
    await load();
    setSelId(id);
    if (d.from && (d.from.slice(0, 7) > month || d.until.slice(0, 7) < month)) setMonth(d.from.slice(0, 7));
  };
  const act = async (fn: () => Promise<unknown>, done: string, undo?: () => Promise<unknown>) => {
    if (acting) return;
    setActing(true);
    try {
      await fn();
      toast(done, false, undo && { action: { label: "되돌리기", onClick: () => { undo().then(() => { toast("되돌렸습니다."); return load(); }).catch((e) => toast(e?.message || "되돌리지 못했습니다.", true)); } } });
    } catch (e: any) { toast(e?.message || "처리하지 못했습니다.", true); }
    await load();
    setActing(false);
  };
  const turn = (i: Item, on: boolean) => {
    setItems((l) => (l || []).map((x) => (x.id === i.id && x.hot ? { ...x, on, hot: { ...x.hot, on } } : x)));
    void act(() => saveDraft({ ...draftOf(i), on }), on ? "켰습니다." : "껐습니다.");
  };
  // 바로 지우고 되돌리기 — 핫타임은 같은 id 로, 나머지는 새로 적는다
  const remove = (i: Item) => {
    const d = draftOf(i);
    setSelId("");
    setItems((l) => (l || []).filter((x) => x.id !== i.id));
    void act(() => removeItem(i), "지웠습니다.", () => saveDraft(i.hot ? d : { ...d, id: "" }));
  };

  if (gate || !isAdmin) return gate;
  const row = (i: Item) => {
    const s = stateText(i, today), k = KINDS[i.kind];
    return (
      <ListRow key={i.id} on={sel?.id === i.id} onOpen={() => open(i.id)} className="!items-start">
        <div className="min-w-0 flex-1">
          <p className={`text-[14px] font-extrabold leading-[1.45] ${WRAP} ${s.cls === "text-[#a3a3a3]" && phaseOf(i, today) !== "past" ? "text-[#8a8a8a]" : ""}`}>{i.title}</p>
          <p className="mt-0.5 flex flex-wrap gap-x-2 text-[12px] font-extrabold text-[#8a8a8a] tabular-nums"><span style={{ color: k.text }}>{k.l}</span>{spanText(i) && <span>{spanText(i)}</span>}{i.time && <span>{i.time}</span>}</p>
        </div>
        <span className={`shrink-0 text-[12px] font-black leading-[20px] tabular-nums ${s.cls}`}>{s.t}</span>
      </ListRow>
    );
  };
  const list = !items ? (failed ? <ListEmpty>불러오지 못했습니다.<span className="mt-3 block"><Btn variant="secondary" size="sm" onClick={() => void load()}>다시 불러오기</Btn></span></ListEmpty> : <ListSkeleton />)
    : !order.length ? <ListEmpty>일정이 없습니다.</ListEmpty> : (
      <ListBody paneOpen={!!sel}>
        {live.length > 0 && <section><DayBar title={`진행 중 ${live.length}`} />{live.map(row)}</section>}
        {soon.length > 0 && <section><DayBar title={`예정 ${soon.length}`} />{soon.map(row)}</section>}
        {past.length > 0 && <section><DayBar title={`지난 일정 ${past.length}`} />{past.map(row)}</section>}
      </ListBody>
    );
  return (
    <AdminPage section="운영" title="일정" bodyClass="xl:!py-0 xl:!pr-0 xl:flex" actions={<span className="hidden md:inline-flex"><Btn onClick={() => add()}>일정 추가</Btn></span>}>
      <div className="min-w-0 xl:flex-1 xl:py-6 xl:pr-8">
        <div className="flex items-center gap-1.5 mb-[18px]">
          <Arrow label="이전 달" off={far(-1)} d="M15 5l-7 7 7 7" onClick={() => go(-1)} />
          {/* 폭을 잡아 둔다 — 달을 넘겨도 화살표가 제자리 */}
          <b className="min-w-[128px] text-center text-[18px] font-black tracking-tight tabular-nums">{month.slice(0, 4)}년 {Number(month.slice(5))}월</b>
          <Arrow label="다음 달" off={far(1)} d="M9 5l7 7-7 7" onClick={() => go(1)} />
          <span className="ml-auto md:ml-4">
            <PillMenu name="종류" width={180} value={kind} onChange={setKind} options={[{ v: "", l: "전체" }, ...KIND_ORDER.map((k) => ({ v: k, l: KINDS[k].l }))]} />
          </span>
        </div>
        <MonthCalendar month={month} items={shown} today={today} selId={selId} wide={roomy || (pc && !sel)} onItem={open}
          onDay={(day, on) => (!pc && on.length ? open(nearest(on, day).id) : add(day))} />
      </div>
      {/* 1280 이상 — 상세가 열리면 그 자리를 옆 칸(DetailPane)이 대신한다 */}
      <Side key={sel ? "off" : "on"} off={!!sel}>{list}</Side>

      <DetailPane open={!!sel} onClose={() => setSelId("")} docked dockKey={DOCK} width={440} title={sel?.title || ""} nav={navOf(order, at, (i) => setSelId(i.id))}
        footer={sel ? (sel.room
          ? <Btn className="w-full !h-11" onClick={() => router.push(sel.room!.href)}>시즌/이벤트에서 열기</Btn>
          : <>
            <Btn variant="secondary" className="!h-11" disabled={acting} onClick={() => { sfxTick(); remove(sel); }}>지우기</Btn>
            <Btn variant="secondary" className="!h-11" onClick={() => edit({ ...draftOf(sel), id: "", from: "", until: "" })}>복제</Btn>
            <Btn className="!h-11 ml-auto" onClick={() => edit(draftOf(sel))}>고치기</Btn>
          </>) : undefined}>
        {sel && <Body i={sel} today={today} busy={acting} onTurn={(on) => turn(sel, on)} />}
      </DetailPane>

      <AddFab onClick={() => add()}>일정</AddFab>
      {draft && <ScheduleSheet key={`${draft.kind}:${draft.id}:${draft.from}`} init={draft} items={items || []} toast={toast} onClose={closeSheet} onSaved={(id, d) => void saved(id, d)} />}
      {toastEl}
    </AdminPage>
  );
}

// 목록 자리 — 옆 칸 폭을 끌어 바꿨으면 목록도 그 폭(상세를 여닫을 때 달력이 움직이지 않게)
const DOCK = "schedule-list";
function Side({ off, children }: { off: boolean; children: React.ReactNode }) {
  const [w] = useStoredState<number>(`pane:${DOCK}`, 440);
  return <aside style={{ "--side": `${w}px` } as React.CSSProperties} className={`min-w-0 xl:shrink-0 xl:w-[var(--side)] xl:px-5 xl:pb-6 xl:border-l xl:border-[#ededed] ${off ? "xl:hidden" : ""}`}>{children}</aside>;
}

const Arrow = ({ label, off, d, onClick }: { label: string; off: boolean; d: string; onClick: () => void }) => (
  <button type="button" aria-label={label} disabled={off} onClick={onClick} className="w-8 h-8 shrink-0 rounded-full inline-flex items-center justify-center text-[#5a5a5a] outline-none transition-colors hover:bg-[#f2f2f2] hover:text-[#131313] focus-visible:ring-2 focus-visible:ring-[#131313]/30 disabled:opacity-30">
    <svg aria-hidden viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
  </button>
);

// ── 상세 ──
const CH_ICON: Record<string, string> = { text: "#", voice: "🔊", category: "📁" };
function Body({ i, today, busy, onTurn }: { i: Item; today: string; busy: boolean; onTurn: (on: boolean) => void }) {
  const { hot, boost, note, room } = i;
  const p = phaseOf(i, today);
  const period = boost ? boostPeriod(boost) : !i.start ? "" : !i.end ? `${dayLabel(i.start)} ~` : i.end === i.start ? dayLabel(i.start) : `${dayLabel(i.start)} ~ ${dayLabel(i.end)}`;
  const where = [hot?.on && i.start && p !== "past" ? "레벨 화면" : "", boost && p === "live" ? "레벨 안내" : "", i.calendar ? "서포터즈 달력" : ""].filter(Boolean).join(", ");
  return (
    <dl>
      <DefRow k="종류"><span style={{ color: KINDS[i.kind].text }}>{KINDS[i.kind].l}</span></DefRow>
      <DefRow k="기간">{period ? <span className="tabular-nums">{period}{daysText(i) && <span className="ml-2 text-[#8a8a8a]">{daysText(i)}</span>}</span> : "없음"}</DefRow>
      {!boost && !room && <DefRow k="시간"><span className="tabular-nums">{i.time || "하루 종일"}</span></DefRow>}
      {hot && <><DefRow k="평일"><span className="tabular-nums">{multText(hot.weekdayMult)}</span></DefRow><DefRow k="금토일"><span className="tabular-nums">{multText(hot.weekendMult)}</span></DefRow></>}
      {boost && (
        <>
          <DefRow k="추가 XP"><span className="tabular-nums">+{boost.boostXp.toLocaleString()} XP</span></DefRow>
          <DefRow k="받는 역할">{boost.targetRoleName || "전체 유저"}</DefRow>
          <DefRow k="적용 채널">{boost.targetChannelName ? `${CH_ICON[boost.targetChannelType] || "#"} ${boost.targetChannelName}` : "모든 채널"}</DefRow>
        </>
      )}
      {room && p === "live" && i.end && <DefRow k="남은 날"><span className="tabular-nums">{dayNum(i.end) - dayNum(today)}일</span></DefRow>}
      {room && i.kind === "ev" && <DefRow k="공개">{i.on ? "공개 중" : <span className="text-[#8a8a8a]">비공개</span>}</DefRow>}
      {room && <DefRow k="구성">{room.parts}</DefRow>}
      {note?.memo && <DefRow k="메모">{note.memo}</DefRow>}
      {(!room || where) && <DefRow k="보이는 곳">{where || "없음"}</DefRow>}
      {note?.createdBy && <DefRow k="쓴 사람">{note.createdBy}</DefRow>}
      {hot && <div className="flex items-center justify-between min-h-[52px] text-[13px]"><span className="text-[#5a5a5a]">사용</span><Switch on={hot.on} disabled={busy} onChange={onTurn} label="사용" /></div>}
    </dl>
  );
}
