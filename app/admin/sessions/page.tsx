"use client";

// 📌 SYSTEM : LEVEL 시즌/이벤트(세션) 목록 — 규칙은 lib/levelSessions.js
//    📌 2026-12-23 운영자 "상당히 복잡하고 어렵고 직관적이지 않은" → 승인 시안(.claude/mockups/admin-tidy/draft/1-목록.png · m1-목록.png):
//       카드를 눌러 방 → 부품 카드를 눌러 화면(세 단계)이던 것을, 목록에서 든 것을 바로 연다(두 단계). 공개는 줄마다 스위치 하나.
//       이름 · 기간 고치기와 지우기는 ⋯, 넣기는 「＋ 추가」, 새로 만들기는 네 단계 대신 한 창(../sessionSheets)
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AdminPage, Btn, MoreMenu, PanelSkeleton, PeriodText, Switch, kstToday, sfxTick, useAdminGuard, useToast } from "../ui";
import { alertOf, isRoomPart, partHref, partLabel, roomHref, sessionState } from "@/lib/levelSessions";
import { useSessionStore, type LevelSession, type PartSummary } from "../useAdminRoom";
import { PART_ICON, StateText, sessionStatus } from "../sessionBits";
import { AddPartSheet, BasicsSheet, CreateSheet, addableOf, usePublish, useSessionActions } from "../sessionSheets";
import Icon from "../../components/Icons";

const DAY = 864e5;
const dayNum = (d: string) => Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / DAY);
const GROUPS = ["진행 중", "준비 중", "종료"] as const;

// 든 것 하나 — 눌러서 바로 연다. 상품은 상점 관리로 나간다(↗)
function PartTile({ s, p, sub }: { s: LevelSession; p: LevelSession["parts"][number]; sub: string }) {
  return (
    <Link href={partHref(s, p)} className="flex items-center gap-2.5 md:gap-3 min-h-[60px] rounded-xl bg-[#f5f5f5] hover:bg-[#ebebeb] px-2.5 md:px-3 py-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/30">
      <span aria-hidden className="shrink-0 inline-flex items-center justify-center w-[34px] h-[34px] rounded-[9px] bg-[#131313] text-white">
        <Icon name={PART_ICON[p.type] || "sparkles"} size={18} />
      </span>
      <span className="min-w-0">
        <b className="block text-[14px] font-black break-keep">{partLabel(p)}{!isRoomPart(p) && <span aria-label="다른 화면" className="ml-1 text-[11px] text-[#8a8a8a]">↗</span>}</b>
        <span className="block text-[12px] font-bold leading-[1.35] text-[#737373] break-keep">{sub}</span>
      </span>
    </Link>
  );
}

function Row({ s, summary, today, canAdd, publishing, onPublish, onEdit, onAdd, onDelete }: {
  s: LevelSession; summary: PartSummary; today: string; canAdd: boolean; publishing: boolean;
  onPublish: () => void; onEdit: () => void; onAdd: () => void; onDelete: () => void;
}) {
  const isSeason = s.kind === "season";
  const span = s.start && s.end ? dayNum(s.end) - dayNum(s.start) + 1 : 0;
  const passed = span && sessionState(s) === "진행 중" ? Math.max(0, Math.min(span, dayNum(today) - dayNum(s.start) + 1)) : 0;
  const alert = alertOf(s);
  return (
    <section aria-label={s.title} className="border-t border-[#dcdcdc] pt-[18px] md:pt-5 pb-5 md:pb-6">
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5">
        <Link href={roomHref(s)} className="text-[17px] font-black tracking-tight break-keep hover:underline underline-offset-4 outline-none focus-visible:underline">{s.title}</Link>
        <StateText status={sessionStatus(s, today)} />
        {!!s.start && (
          <span className="order-last md:order-none w-full md:w-auto flex items-center gap-3">
            <PeriodText from={s.start} until={s.end || null} open={!s.end} />
            {!s.end && <span className="-ml-2 text-[12px] font-bold text-[#8a8a8a]">끝 없음</span>}
            {passed > 0 && (
              <span aria-label={`${span}일 중 ${passed}일째`} className="relative flex-1 md:flex-none md:w-[120px] h-1.5 rounded-full bg-[#ededed] overflow-hidden">
                <span className="absolute inset-y-0 left-0 bg-[#131313]" style={{ width: `${Math.round((passed / span) * 100)}%` }} />
              </span>
            )}
          </span>
        )}
        <span className="ml-auto inline-flex items-center gap-2.5">
          {!isSeason && (
            <>
              <span className="text-[13px] font-extrabold text-[#5a5a5a]">공개</span>
              <Switch on={s.published} onChange={onPublish} disabled={publishing} label={`${s.title} 공개`} />
            </>
          )}
          <MoreMenu
            label={`${s.title} 더 보기`}
            align="end"
            width={220}
            items={[
              { key: "edit", label: isSeason ? "이름 수정" : "이름과 기간 수정", onSelect: onEdit },
              { key: "del", label: "지우기", danger: true, disabled: s.parts.length > 0, hint: s.parts.length > 0 ? "비어 있을 때만" : undefined, onSelect: onDelete },
            ]}
          />
        </span>
      </div>
      {alert && <p className="mt-2 text-[12px] font-bold text-[#b45309]">{alert}</p>}
      <div className="mt-3.5 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2">
        {s.parts.map((p) => <PartTile key={p.type} s={s} p={p} sub={summary[p.type] || ""} />)}
        {canAdd && (
          <button type="button" onClick={onAdd} className="justify-self-start min-h-[60px] px-3 text-[13px] font-extrabold text-[#5a5a5a] hover:text-[#131313] hover:underline underline-offset-4 outline-none focus-visible:underline">＋ 추가</button>
        )}
      </div>
    </section>
  );
}

export default function AdminSessionsPage() {
  const { gate } = useAdminGuard();
  const { toast, toastEl } = useToast();
  const router = useRouter();
  const sp = useSearchParams();
  const { sessions, summaries, loaded, settled } = useSessionStore();
  const today = kstToday();
  const [endedOpen, setEndedOpen] = useState(false);
  const { busy, toggle, dialog } = usePublish(toast);
  const { removeSession } = useSessionActions(toast);
  const [editKey, setEditKey] = useState("");
  const [addKey, setAddKey] = useState("");
  const edit = sessions.find((s) => s.key === editKey) || null;
  const add = sessions.find((s) => s.key === addKey) || null;

  // 새로 만들기 — ?new=1(기능 검색)로도 열린다
  const wantNew = sp.get("new") === "1";
  const [createOpen, setCreateOpen] = useState(false);
  const creating = createOpen || wantNew;
  // ⚠ 같은 화면에서 ?…만 지우는 router.replace 는 되돌아온다(메모 admin-tidy) — 주소만 바꾼다
  const closeCreate = () => {
    setCreateOpen(false);
    if (wantNew) window.history.replaceState(null, "", "/admin/sessions");
  };

  const groups = useMemo(() => {
    const by: Record<string, LevelSession[]> = { "진행 중": [], "준비 중": [], 종료: [] };
    for (const s of sessions) (by[sessionState(s)] || by["준비 중"]).push(s);
    by["진행 중"].sort((a, b) => (a.end || "9999").localeCompare(b.end || "9999"));
    by["준비 중"].sort((a, b) => (a.start || "9999").localeCompare(b.start || "9999"));
    by["종료"].sort((a, b) => (b.end || "").localeCompare(a.end || ""));
    return by;
  }, [sessions]);

  if (gate) return gate;
  return (
    <>
      <AdminPage section="SYSTEM : LEVEL" title="시즌/이벤트" actions={<Btn onClick={() => setCreateOpen(true)}>＋ 새로 만들기</Btn>}>
        {!settled ? (
          <div className="space-y-4"><PanelSkeleton /><PanelSkeleton /></div>
        ) : !loaded ? (
          <p className="py-16 text-center text-[13px] text-[#d01634]">목록을 불러오지 못했습니다.</p>
        ) : sessions.length === 0 ? (
          <p className="py-16 text-center text-[13px] text-[#8a8a8a]">아직 없습니다.</p>
        ) : (
          GROUPS.filter((g) => groups[g].length).map((g, i) => {
            const list = groups[g];
            const folded = g === "종료" && !endedOpen;
            const head = <>{g}<span className="ml-1.5 text-[13px] text-[#8a8a8a] tabular-nums">{list.length}</span></>;
            return (
              <div key={g} className={i > 0 ? "mt-7" : ""}>
                {g === "종료" ? (
                  <button type="button" aria-expanded={!folded} onClick={() => { sfxTick(); setEndedOpen((v) => !v); }} className="mb-2.5 inline-flex items-center text-[14px] font-black text-[#5a5a5a] hover:text-[#131313] outline-none focus-visible:underline">
                    {head}
                    <svg aria-hidden viewBox="0 0 24 24" className={`ml-1.5 w-3.5 h-3.5 text-[#8a8a8a] transition-transform ${folded ? "" : "rotate-180"}`} fill="none" stroke="currentColor" strokeWidth={2.6}><path d="m6 9 6 6 6-6" /></svg>
                  </button>
                ) : (
                  <h2 className="mb-2.5 text-[14px] font-black">{head}</h2>
                )}
                {!folded && list.map((s) => (
                  <Row
                    key={s.key}
                    s={s}
                    summary={summaries[s.key] || {}}
                    today={today}
                    canAdd={addableOf(s, sessions).length > 0}
                    publishing={busy === s.key}
                    onPublish={() => toggle(s)}
                    onEdit={() => setEditKey(s.key)}
                    onAdd={() => setAddKey(s.key)}
                    onDelete={() => void removeSession(s)}
                  />
                ))}
              </div>
            );
          })
        )}
      </AdminPage>
      {edit && <BasicsSheet key={edit.key} session={edit} onClose={() => setEditKey("")} toast={toast} />}
      {add && <AddPartSheet key={add.key} session={add} onClose={() => setAddKey("")} onAdded={() => {}} toast={toast} />}
      {creating && <CreateSheet onClose={closeCreate} toast={toast} onMade={(s) => { setCreateOpen(false); router.push(roomHref(s)); }} />}
      {dialog}
      {toastEl}
    </>
  );
}
